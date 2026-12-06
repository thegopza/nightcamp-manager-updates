// manager/stock_money_client.js — Local Nightcamp Manager client & resilient Cross-Machine Trade Actor for "ฝากขายเอม" (Stock Money)
'use strict';

const os = require('os');
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { extractSlipAmountFromDataUrl } = require('./slip_ocr');
const { computeMarketTransferPlan, createMarketClientHelpers } = require('./nc_market_fallback_transfer');

const PULL_STEP_ZENY = 100000; // ดึงได้เฉพาะหลักแสน / หลักล้าน (ทีละ 100,000 Z · ไม่ดึงเศษหลักหมื่น)

function floorToPullStep(amount, step = PULL_STEP_ZENY) {
  const n = Math.max(0, Math.floor(Number(amount) || 0));
  const s = Math.max(1, Math.floor(Number(step) || 1));
  return Math.floor(n / s) * s;
}

function computeLocalSafePull({
  freeGold,
  vaultCoins,
  totalCoins,
  keepZeny = 0,
  requestedCoins = 0,
  stepZeny = PULL_STEP_ZENY,
  budgetCap = null
} = {}) {
  const hasFree = freeGold !== undefined && freeGold !== null && Number.isFinite(Number(freeGold));
  const hasVault = vaultCoins !== undefined && vaultCoins !== null && Number.isFinite(Number(vaultCoins));
  const hasTotal = totalCoins !== undefined && totalCoins !== null && Number.isFinite(Number(totalCoins));
  const liveFree = hasFree ? Math.max(0, Math.floor(Number(freeGold))) : 0;
  const liveVault = hasVault ? Math.max(0, Math.floor(Number(vaultCoins))) : 0;
  let liveTotal = 0;
  if (hasFree && hasVault && hasTotal) {
    liveTotal = Math.min(liveFree + liveVault, Math.max(0, Math.floor(Number(totalCoins))));
  } else if (hasFree && hasVault) {
    liveTotal = liveFree + liveVault;
  } else if (hasTotal) {
    liveTotal = Math.max(0, Math.floor(Number(totalCoins)));
  } else {
    liveTotal = liveFree + liveVault;
  }
  const safeKeep = Math.max(0, Math.floor(Number(keepZeny) || 0));
  const rawMaxSafe = Math.max(0, liveTotal - safeKeep);
  const step = Math.max(1, Math.floor(Number(stepZeny) || 1));
  let maxSafe = floorToPullStep(rawMaxSafe, step);
  if (budgetCap !== null && budgetCap !== undefined && Number.isFinite(Number(budgetCap))) {
    maxSafe = Math.min(maxSafe, floorToPullStep(Math.max(0, Math.floor(Number(budgetCap))), step));
  }
  const req = Math.max(0, Math.floor(Number(requestedCoins) || 0));
  const safeAmount = req > 0
    ? floorToPullStep(Math.min(req, maxSafe), step)
    : maxSafe;
  return {
    liveFree,
    liveVault,
    liveTotal,
    keepZeny: safeKeep,
    rawMaxSafe,
    maxSafe,
    safeAmount,
    stepZeny: step
  };
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function unpackEvalResult(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'no-response' };
  if (raw.result && typeof raw.result === 'object') return raw.result;
  if (raw.error || raw.evalError) return { ok: false, error: String(raw.error || raw.evalError) };
  return raw;
}

function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    let settled = false;
    req.on('data', chunk => {
      if (settled) return;
      const str = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk || '');
      size += Buffer.byteLength(str, 'utf8');
      if (size > maxBytes) {
        settled = true;
        const err = new Error('ขนาดไฟล์/ข้อมูลใหญ่เกินกำหนด');
        err.status = 413;
        try { req.destroy(); } catch (_) {}
        return reject(err);
      }
      body += str;
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        e.status = 400;
        reject(e);
      }
    });
    req.on('error', err => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

function normalizeServerLabel(raw) {
  const s = String(raw || '').trim();
  const low = s.toLowerCase();
  if (low.includes('moonlight') || /^s1\b/i.test(s)) return 'S1 · Moonlight';
  if (low.includes('stardust') || /^s2\b/i.test(s)) return 'S2 · Stardust';
  if (low.includes('nightfall') || /^s3\b/i.test(s)) return 'S3 · Nightfall';
  if (low.includes('sunflare') || /^s4\b/i.test(s)) return 'S4 · Sunflare';
  return s || 'ไม่ระบุเซิร์ฟ';
}

function createStockMoneyClient(deps = {}) {
  const {
    humanCheckSolver,
    loadProfiles,
    evalProfilePort,
    isProfileRunning,
    getClientLiveState,
    getEffectiveDeviceNickname,
    getOccupiedChannelsForServer,
    isLocalConsolidating
  } = deps;

  const activeJobs = new Map(); // jobId -> { jobId, tradeId, action, profileId, status, result, error, startedAt, finishedAt, cancelled }
  const lockedProfiles = new Map(); // profileId -> { tradeId, role, lockedAt }
  const senderTradeBudgets = new Map(); // `${tradeId}::${profileId}` -> { keepZeny, pullStepZeny, maxAllowedSpend, spentSoFar, createdAt }
  const marketHelpers = createMarketClientHelpers({ evalProfilePort, unpackEvalResult });
  const keepZenyFile = deps.keepZenyFile || path.join(__dirname, 'data', 'stock_money_keep_zeny.json');
  const localKeepZenyByProfile = (() => {
    const m = new Map();
    try {
      if (keepZenyFile && fs.existsSync(keepZenyFile)) {
        const parsed = JSON.parse(fs.readFileSync(keepZenyFile, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            const pid = String(k || '').trim();
            const val = Math.max(0, Math.floor(Number(v || 0) || 0));
            if (pid) m.set(pid, val);
          }
        }
      }
    } catch (_) {}
    return m;
  })();

  function persistLocalKeepZeny() {
    if (!keepZenyFile) return;
    try {
      const obj = {};
      for (const [k, v] of localKeepZenyByProfile.entries()) {
        if (v > 0) obj[k] = v;
      }
      fs.mkdirSync(path.dirname(keepZenyFile), { recursive: true });
      const tmp = keepZenyFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
      fs.renameSync(tmp, keepZenyFile);
    } catch (_) {}
  }

  function getLocalKeepZeny(profileId) {
    const pid = String(profileId || '').trim();
    if (!pid) return 0;
    return Math.max(0, Math.floor(Number(localKeepZenyByProfile.get(pid) || 0)));
  }

  function setLocalKeepZeny(profileId, keepZeny) {
    const pid = String(profileId || '').trim();
    if (!pid) return;
    const val = Math.max(0, Math.floor(Number(keepZeny || 0) || 0));
    const prev = localKeepZenyByProfile.get(pid);
    if (prev === val) return;
    if (val > 0) localKeepZenyByProfile.set(pid, val);
    else localKeepZenyByProfile.delete(pid);
    persistLocalKeepZeny();
  }

  function syncLocalKeepZenyFromListings(listings, curMachineKey) {
    if (!Array.isArray(listings) || listings.length === 0) return;
    let changed = false;
    for (const l of listings) {
      if (!l || typeof l !== 'object') continue;
      if (l.status && l.status !== 'active') continue;
      const lmKey = String(l.machineKey || '').trim();
      if (curMachineKey && lmKey && lmKey !== curMachineKey) continue;
      const pid = String(l.profileId || '').trim();
      if (!pid) continue;
      const val = Math.max(0, Math.floor(Number(l.keepZeny || 0) || 0));
      const prev = localKeepZenyByProfile.get(pid) || 0;
      if (prev !== val) {
        if (val > 0) localKeepZenyByProfile.set(pid, val);
        else localKeepZenyByProfile.delete(pid);
        changed = true;
      }
    }
    if (changed) persistLocalKeepZeny();
  }

  function resolveEffectiveKeepZeny(profileId, cmdKeepZeny = 0, budgetKeepZeny = 0) {
    return Math.max(
      Math.max(0, Math.floor(Number(cmdKeepZeny || 0) || 0)),
      Math.max(0, Math.floor(Number(budgetKeepZeny || 0) || 0)),
      getLocalKeepZeny(profileId)
    );
  }

  function resolveEffectivePullStep(cmdPullStep, budgetPullStep) {
    const c = Number(cmdPullStep);
    if (Number.isFinite(c) && c >= 1) return Math.floor(c);
    const b = Number(budgetPullStep);
    if (Number.isFinite(b) && b >= 1) return Math.floor(b);
    return PULL_STEP_ZENY;
  }

  function getSenderBudgetKey(tradeId, profileId) {
    return `${String(tradeId || '').trim()}::${String(profileId || '').trim()}`;
  }
  const inFlightGetCache = new Map();
  function dedupStockMoneyGet(key, fn) {
    const k = String(key || '');
    const existing = inFlightGetCache.get(k);
    if (existing) return existing;
    const p = Promise.resolve().then(fn).finally(() => {
      if (inFlightGetCache.get(k) === p) inFlightGetCache.delete(k);
    });
    inFlightGetCache.set(k, p);
    return p;
  }
  const playedBroadcastsFile = deps.playedBroadcastsFile || path.join(__dirname, 'data', 'stock_money_played_broadcasts.json');
  const playedBroadcastIds = (() => {
    try {
      if (fs.existsSync(playedBroadcastsFile)) {
        const arr = JSON.parse(fs.readFileSync(playedBroadcastsFile, 'utf8'));
        if (Array.isArray(arr)) return new Set(arr.map(x => String(x || '').trim()).filter(Boolean).slice(-250));
      }
    } catch (_) {}
    return new Set();
  })();

  function markBroadcastPlayed(bid) {
    const cleanId = String(bid || '').trim();
    if (!cleanId) return;
    const isNew = !playedBroadcastIds.has(cleanId);
    playedBroadcastIds.add(cleanId);
    if (!isNew) return;
    try {
      const trimmed = Array.from(playedBroadcastIds).slice(-250);
      playedBroadcastIds.clear();
      for (const id of trimmed) playedBroadcastIds.add(id);
      fs.mkdirSync(path.dirname(playedBroadcastsFile), { recursive: true });
      const tmp = playedBroadcastsFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(trimmed), 'utf8');
      fs.renameSync(tmp, playedBroadcastsFile);
    } catch (_) {}
  }

  function annotateBroadcastAutoPlayOnce(list) {
    if (!Array.isArray(list)) return [];
    let claimedOne = false;
    return list.map(b => {
      if (!b || typeof b !== 'object') return b;
      const bid = String(b.broadcastId || '').trim();
      if (!bid) return { ...b, autoPlayOnce: false };
      if (!playedBroadcastIds.has(bid)) {
        markBroadcastPlayed(bid);
        if (!claimedOne) {
          claimedOne = true;
          return { ...b, autoPlayOnce: true };
        }
        return { ...b, autoPlayOnce: false };
      }
      return { ...b, autoPlayOnce: false };
    });
  }

  let syncTimer = null;
  let staleLockTimer = null;
  let lastSyncAt = 0;

  const STALE_LOCK_MAX_IDLE_MS = 4 * 60 * 1000; // 4 minutes without a running local job -> auto-release

  function hasRunningJobForProfile(profileId) {
    const pid = String(profileId || '');
    if (!pid) return false;
    for (const j of activeJobs.values()) {
      if (j && j.status === 'running' && String(j.profileId || '') === pid) {
        return true;
      }
    }
    return false;
  }

  function getRunningJobProgressForProfile(profileId) {
    const pid = String(profileId || '');
    if (!pid) return '';
    for (const j of activeJobs.values()) {
      if (j && j.status === 'running' && String(j.profileId || '') === pid && j.progressText) {
        return String(j.progressText).trim();
      }
    }
    return '';
  }

  function bestEffortClearClientConsolidating(profileId) {
    const found = findOnlineProfile(profileId);
    if (!found.ok || !found.profile?.debugPort || typeof evalProfilePort !== 'function') return;
    evalProfilePort(
      found.profile.debugPort,
      `(() => {
        try {
          window.__isConsolidating = false;
          window.__consolidationPending = false;
          window.__consolidationReceiverMode = false;
          window.__consolidatingStartedAt = 0;
          window.__consolidatingHeartbeatAt = 0;
          window.__ncStockTradeProgressText = '';
          try { window.__ncHubClearTargetGuard?.(); } catch (_) {}
          window.NC?.Travel?.stop?.('');
        } catch (_) {}
        return true;
      })()`,
      4000
    ).catch(() => {});
  }

  function pruneOldJobs() {
    const now = Date.now();
    for (const [jid, j] of activeJobs.entries()) {
      if (j.status !== 'running' && (now - (j.finishedAt || j.startedAt) > 10 * 60 * 1000)) {
        activeJobs.delete(jid);
      }
    }
    for (const [bk, b] of senderTradeBudgets.entries()) {
      if (now - Number(b?.createdAt || 0) > 20 * 60 * 1000) {
        senderTradeBudgets.delete(bk);
      }
    }
    // Stale-lock watchdog: if a lock has NO running local job and is older than 4 minutes, auto-release & clear client consolidating flag
    for (const [pid, lock] of lockedProfiles.entries()) {
      const ageMs = now - Number(lock?.lockedAt || 0);
      if (ageMs > STALE_LOCK_MAX_IDLE_MS && !hasRunningJobForProfile(pid)) {
        lockedProfiles.delete(pid);
        bestEffortClearClientConsolidating(pid);
      }
    }
  }

  function getMachineKey() {
    try {
      if (typeof humanCheckSolver?.getMachineHwidShort === 'function') {
        return String(humanCheckSolver.getMachineHwidShort() || '').trim();
      }
    } catch (_) {}
    return '';
  }

  function getMachineName() {
    try {
      if (typeof getEffectiveDeviceNickname === 'function') {
        const n = String(getEffectiveDeviceNickname() || '').trim();
        if (n) return n;
      }
    } catch (_) {}
    return os.hostname();
  }

  function buildLocalProfilesSnapshot() {
    pruneOldJobs();
    const profiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
    const nowMs = Date.now();
    const out = [];
    for (const p of profiles) {
      if (!p || !p.id) continue;
      const pid = String(p.id);
      const running = typeof isProfileRunning === 'function' ? Boolean(isProfileRunning(p)) : false;
      const st = (typeof getClientLiveState === 'function' ? getClientLiveState(p) : null) || null;
      const freeGold = Math.max(0, Math.floor(Number(st?.freeGold ?? st?.zeny ?? p.lastZeny ?? 0) || 0));
      const vaultCoins = Math.max(0, Math.floor(Number(st?.vaultCoins ?? p.lastVaultCoins ?? 0) || 0));
      const totalCoins = Math.max(0, Math.floor(Number(st?.totalCoins ?? (freeGold + vaultCoins)) || 0));
      const baseLv = Math.max(1, Math.floor(Number(st?.baseLv ?? p.lastBaseLv ?? 1) || 1));
      const hasPremium = Boolean(st?.hasPremium || (Number(st?.premiumUntil || p.lastPremiumUntil || 0) > nowMs));
      const rawReqLv = Number(st?.tradeLevel || (hasPremium ? 1 : 31));
      const reqLv = hasPremium ? 1 : (rawReqLv === 45 ? 31 : rawReqLv);
      const tradeLockMsg = String(st?.tradeLockMsg || '').trim();
      const canTrade = Boolean(!tradeLockMsg && (hasPremium || baseLv >= reqLv));

      const screenPhase = running ? String(st?.screenPhase || '').trim() : '';
      const screenPhaseLabel = running ? String(st?.screenPhaseLabel || '').trim() : '';
      const screenDetail = running ? String(st?.screenDetail || '').trim() : '';
      const botStatus = running ? String(st?.botStatus || '').trim() : '';
      const inLoginQueue = Boolean(running && (st?.inLoginQueue || screenPhase === 'login_queue'));
      const queuePos = inLoginQueue ? Math.max(0, Math.floor(Number(st?.queuePos || 0) || 0)) : 0;
      const queueMessage = inLoginQueue ? String(st?.queueMessage || '').trim() : '';

      const rawCdLeft = Math.max(0, Math.floor(Number(st?.chCooldownLeftMs || 0) || 0));
      const rawCdUntil = Math.max(0, Math.floor(Number(st?.chCooldownUntilMs || 0) || 0));
      const chCooldownUntilMs = running
        ? (rawCdUntil > nowMs ? rawCdUntil : (rawCdLeft > 0 ? nowMs + rawCdLeft : 0))
        : 0;
      const chCooldownLeftMs = chCooldownUntilMs > nowMs ? (chCooldownUntilMs - nowMs) : (running ? rawCdLeft : 0);

      const rawHoldUntil = Math.max(0, Math.floor(Number(st?.postTradeHoldUntilMs || 0) || 0));
      const rawHoldLeft = Math.max(0, Math.floor(Number(st?.postTradeHoldLeftMs || 0) || 0));
      const postTradeHoldUntilMs = running
        ? (rawHoldUntil > nowMs ? rawHoldUntil : (rawHoldLeft > 0 ? nowMs + rawHoldLeft : 0))
        : 0;
      const isPostTradeLobbyHold = Boolean(running && (st?.isPostTradeLobbyHold || postTradeHoldUntilMs > nowMs));
      const postTradeTargetCh = running ? (Number(st?.postTradeTargetCh || st?.targetChannel || 0) || null) : null;
      const machineNo = running ? (Number(st?.machineNo || 0) || null) : null;
      const jobProgressText = running
        ? String(getRunningJobProgressForProfile(pid) || st?.stockTradeProgressText || st?.jobProgressText || '').trim()
        : '';

      const isInLobbyOrQueue = Boolean(
        inLoginQueue ||
        isPostTradeLobbyHold ||
        (screenPhase && screenPhase !== 'in_game')
      );
      const isOnline = Boolean(running && st && !isInLobbyOrQueue);
      const channel = isOnline ? (Number(st?.channel || 0) || null) : null;
      const mapName = isOnline ? String(st?.map || st?.mapId || '') : '';
      const srvRaw = st?.serverName || st?.server || p.serverName || p.lastServerName || '';
      out.push({
        profileId: pid,
        profileName: String(p.name || p.lastCharName || pid),
        charName: String(st?.charName || p.lastCharName || p.charName || p.name || ''),
        charClass: String(st?.charClass || p.lastCharClass || ''),
        serverName: normalizeServerLabel(srvRaw),
        baseLv,
        freeGold,
        vaultCoins,
        totalCoins,
        channel,
        mapName,
        isRunning: running,
        isOnline,
        isBotRunning: Boolean(st?.isBotRunning),
        hasPremium,
        canTrade,
        tradeLockMsg: tradeLockMsg || ((!hasPremium && baseLv < reqLv) ? `เลเวล ${baseLv} ต่ำกว่าเกณฑ์เทรด Lv.${reqLv} (ต้อง Lv.${reqLv}+ หรือมี Premium)` : ''),
        inStockTrade: lockedProfiles.has(pid),
        screenPhase,
        screenPhaseLabel,
        screenDetail,
        botStatus,
        inLoginQueue,
        queuePos,
        queueMessage,
        chCooldownLeftMs,
        chCooldownUntilMs,
        postTradeHoldUntilMs,
        postTradeTargetCh,
        machineNo,
        jobProgressText
      });
    }
    return out;
  }

  function overlayLocalTelemetryOnListing(listing, localByPid, curMachineKey) {
    if (!listing || typeof listing !== 'object') return listing;
    const pid = String(listing.profileId || '');
    if (!pid || !localByPid.has(pid)) return listing;
    const lmKey = String(listing.machineKey || '').trim();
    if (curMachineKey && lmKey && lmKey !== curMachineKey) return listing;
    const lp = localByPid.get(pid);
    const prevLive = (listing.liveStatus && typeof listing.liveStatus === 'object') ? listing.liveStatus : {};
    const mergedProgress = lp.jobProgressText || String(prevLive.jobProgressText || listing.jobProgressText || '').trim();
    const liveStatus = {
      ...prevLive,
      screenPhase: lp.screenPhase,
      screenPhaseLabel: lp.screenPhaseLabel,
      screenDetail: lp.screenDetail,
      botStatus: lp.botStatus,
      inLoginQueue: lp.inLoginQueue,
      queuePos: lp.queuePos,
      queueMessage: lp.queueMessage,
      chCooldownLeftMs: lp.chCooldownLeftMs,
      chCooldownUntilMs: lp.chCooldownUntilMs,
      postTradeHoldUntilMs: lp.postTradeHoldUntilMs,
      postTradeTargetCh: lp.postTradeTargetCh,
      machineNo: lp.machineNo,
      jobProgressText: mergedProgress
    };
    const isInLobbyOrQueue = Boolean(
      lp.inLoginQueue ||
      (lp.postTradeHoldUntilMs > Date.now()) ||
      (lp.screenPhase && lp.screenPhase !== 'in_game')
    );
    const nextChannel = isInLobbyOrQueue ? null : (lp.isOnline ? (lp.channel ?? listing.channel ?? null) : null);
    const nextMapName = isInLobbyOrQueue ? '' : (lp.isOnline ? (lp.mapName || listing.mapName || '') : '');
    const nextOnline = lp.isOnline;
    return {
      ...listing,
      isOnline: nextOnline,
      channel: nextChannel,
      mapName: nextMapName,
      screenPhase: lp.screenPhase,
      screenPhaseLabel: lp.screenPhaseLabel,
      screenDetail: lp.screenDetail,
      botStatus: lp.botStatus,
      inLoginQueue: lp.inLoginQueue,
      queuePos: lp.queuePos,
      queueMessage: lp.queueMessage,
      chCooldownLeftMs: lp.chCooldownLeftMs,
      chCooldownUntilMs: lp.chCooldownUntilMs,
      postTradeHoldUntilMs: lp.postTradeHoldUntilMs,
      postTradeTargetCh: lp.postTradeTargetCh,
      machineNo: lp.machineNo,
      jobProgressText: mergedProgress,
      liveStatus
    };
  }

  function overlayLocalTelemetryOnResponse(data, localProfiles, curMachineKey) {
    if (!data || typeof data !== 'object' || !Array.isArray(localProfiles) || localProfiles.length === 0) return data;
    const localByPid = new Map(localProfiles.map(p => [String(p.profileId), p]));
    const next = { ...data };
    if (Array.isArray(next.users)) {
      next.users = next.users.map(u => {
        if (!u || !Array.isArray(u.listings)) return u;
        return {
          ...u,
          listings: u.listings.map(l => overlayLocalTelemetryOnListing(l, localByPid, curMachineKey))
        };
      });
    }
    if (Array.isArray(next.myListings)) {
      next.myListings = next.myListings.map(l => overlayLocalTelemetryOnListing(l, localByPid, curMachineKey));
    }
    if (Array.isArray(next.listings)) {
      next.listings = next.listings.map(l => overlayLocalTelemetryOnListing(l, localByPid, curMachineKey));
    }
    return next;
  }

  function findOnlineProfile(profileId) {
    const profiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
    const p = profiles.find(x => x && String(x.id) === String(profileId));
    if (!p) return { ok: false, error: 'ไม่พบโปรไฟล์นี้บนเครื่อง' };
    const running = typeof isProfileRunning === 'function' ? Boolean(isProfileRunning(p)) : false;
    if (!running || !p.debugPort) {
      return { ok: false, error: `จอ "${p.name || profileId}" ไม่ได้เปิดอยู่` };
    }
    return { ok: true, profile: p };
  }

  async function evalPreflightOnProfile(profile, opts = {}) {
    const canAutoClearStaleConsolidating = Boolean(opts && opts.canAutoClearStaleConsolidating);
    const allowLobby = Boolean(opts && opts.allowLobby);
    const raw = await evalProfilePort(
      profile.debugPort,
      `(async () => {
        try {
          const NC = window.NC;
          const G = NC?.game;
          const p = G?.player;
          const liveSt = (typeof window.__getClientLiveState === 'function') ? (window.__getClientLiveState() || {}) : {};
          const inLoginQueue = Boolean(liveSt.inLoginQueue || liveSt.screenPhase === 'login_queue');
          const queuePos = Math.max(0, Math.floor(Number(liveSt.queuePos || 0) || 0));
          const machineNo = Number(NC?.Online?.machine?.no || liveSt.machineNo || 0) || null;
          if (!G || !p || NC?.OnlineLobby?.entered === false) {
            if (${JSON.stringify(allowLobby)}) {
              const curChLobby = Number(NC?.Online?.channelId || NC?.Online?.channel || liveSt.channel || 0) || null;
              const freeLobby = Math.max(0, Math.floor(Number(liveSt.freeGold ?? liveSt.zeny ?? 0) || 0));
              const vaultLobby = Math.max(0, Math.floor(Number(liveSt.vaultCoins ?? window.__lastKnownVaultCoins ?? 0) || 0));
              return {
                ok: true,
                inLobby: true,
                inLoginQueue,
                queuePos,
                machineNo,
                currentCh: curChLobby,
                channel: curChLobby,
                charName: String(p?.name || liveSt.charName || window.getCharacterName?.() || '').trim(),
                serverName: String(NC?.Online?.server?.name || NC?.Online?.server?.id || liveSt.serverName || window.__authConfig?.serverName || '').trim(),
                lv: Math.max(1, Math.floor(Number(liveSt.baseLv || 1) || 1)),
                hasPremium: Boolean(liveSt.hasPremium || NC?.PremiumOnline?.has?.()),
                freeGold: freeLobby,
                vaultCoins: vaultLobby,
                totalCoins: Math.max(0, Math.floor(Number(liveSt.totalCoins ?? (freeLobby + vaultLobby)) || 0)),
                wasBotRunning: Boolean(window.__isBotRunning)
              };
            }
            return {
              ok: false,
              inLoginQueue,
              queuePos,
              machineNo,
              error: inLoginQueue
                ? ('ตัวละครกำลังติดคิวเข้าเซิร์ฟ' + (queuePos > 0 ? (' (คิวที่ ' + queuePos + ')') : ''))
                : 'ตัวละครยังไม่ได้เข้าโลกเกม (อยู่หน้าล็อกอินหรือหน้าเลือกตัวละคร)'
            };
          }
          let healedStaleLock = false;
          if (window.__isConsolidating) {
            const hasLiveOpenXTrade = Boolean(
              window.__ncBotXTrade?.latest?.state === 'open' &&
              (Date.now() - Number(window.__ncBotXTrade.latest.updatedAt || 0) < 15000)
            );
            if (${JSON.stringify(canAutoClearStaleConsolidating)} && !hasLiveOpenXTrade) {
              window.__isConsolidating = false;
              window.__consolidationPending = false;
              window.__consolidationReceiverMode = false;
              window.__consolidatingStartedAt = 0;
              window.__consolidatingHeartbeatAt = 0;
              window.__consolidationSavedBotRunning = undefined;
              try { NC?.SQ?.close?.('xtrade'); } catch (_) {}
              healedStaleLock = true;
            } else {
              return { ok: false, error: 'ตัวละครนี้กำลังอยู่ในระบบรวมเงินอยู่' };
            }
          }
          if (p.dead || (Number(p.hp) <= 0 && Number(p.maxHp) > 0)) {
            return { ok: false, error: 'ตัวละครกำลังตายอยู่ (กรุณารอเกิดใหม่ก่อน)' };
          }
          const mapId = String(G.mapId || '');
          if (/prison|jail/i.test(mapId)) {
            return { ok: false, error: 'ตัวละครอยู่ในคุก ไม่สามารถเทรดได้' };
          }
          const liveVault = NC?.PremiumOnline?.state?.()?.vault;
          const freeGold = Math.max(0, Math.floor(Number(NC?.Bound?.free ? NC.Bound.free(p, 'gold') : (p.coins ?? p.gold ?? 0)) || 0));
          const vaultCoins = Math.max(0, Math.floor(Number(liveVault?.coins ?? window.__lastKnownVaultCoins ?? 0) || 0));
          const totalCoins = freeGold + vaultCoins;
          const lv = Math.max(1, Math.floor(Number(p.lv || 1)));
          const F = NC?.FreeTrade;
          const hasPremium = Boolean(F?.premium?.() || NC?.PremiumOnline?.has?.());
          const ftTradeLv = typeof F?.tradeLevel === 'function' ? Number(F.tradeLevel()) : 0;
          const rawReq = (Number.isFinite(ftTradeLv) && ftTradeLv >= 1)
            ? Math.floor(ftTradeLv)
            : (hasPremium ? 1 : 31);
          const tradeLevel = hasPremium ? 1 : (rawReq === 45 ? 31 : rawReq);
          const ftLock = typeof F?.lock === 'function' ? String(F.lock() || '').trim() : '';
          const ftBlocked = typeof F?.blocked === 'function' ? Boolean(F.blocked('trade')) : false;
          if (ftLock) {
            return { ok: false, error: ftLock };
          }
          if (ftBlocked) {
            const conds = typeof F?.conds === 'function' ? F.conds('trade') : null;
            const failRow = Array.isArray(conds?.rows) ? conds.rows.find(r => r && r.state === 'fail') : null;
            return { ok: false, error: failRow?.need ? ('ยังไม่ผ่านเงื่อนไขเทรด: ' + failRow.need) : 'ยังไม่ผ่านเงื่อนไขการเทรดของเกม' };
          }
          if (!hasPremium && lv < tradeLevel) {
            return { ok: false, error: 'เลเวล ' + lv + ' ต่ำกว่าเกณฑ์เทรด Lv.' + tradeLevel + ' (ต้อง Lv.' + tradeLevel + '+ หรือมี Premium)' };
          }
          const ch = Number((typeof window.getCurrentChannel === 'function' ? window.getCurrentChannel() : 0) || NC?.OnlineChannels?.current?.() || NC?.Online?.snap?.channelId || NC?.Online?.channel || 0) || null;
          const nowMs = Date.now();
          const chCdFn = (typeof window.getChannelSwitchCooldownLeftMs === 'function')
            ? Math.max(0, Number(window.getChannelSwitchCooldownLeftMs() || 0))
            : 0;
          const selfSnapMoveAt = Number(NC?.Online?.snap?.self?.channelMoveAt || 0);
          const chCdSnap = selfSnapMoveAt > 0 ? Math.max(0, (selfSnapMoveAt + 300000) - nowMs) : 0;
          const chCdRefused = Math.max(0, Number(window.__ncLastServerChCoolUntil || 0) - nowMs);
          let chCdWhy = 0;
          try {
            const probeTarget = String((ch || 1) === 1 ? 2 : 1);
            const whyStr = (typeof NC?.OnlineChannels?.why === 'function') ? String(NC.OnlineChannels.why(probeTarget) || '') : '';
            const mThai = /รออีก\\s*(?:(\\d+)\\s*นาที)?\\s*(?:(\\d+)\\s*วินาที)?/.exec(whyStr);
            if (mThai && (mThai[1] || mThai[2])) {
              chCdWhy = ((Number(mThai[1] || 0) * 60) + Number(mThai[2] || 0)) * 1000;
            }
          } catch (_) {}
          const chCd = Math.max(chCdFn, chCdSnap, chCdRefused, chCdWhy);
          const srv = String(NC?.Online?.server?.name || NC?.Online?.server?.id || window.__authConfig?.serverName || '').trim();
          const hasHelpers = Boolean(window.__ncConsolidationPrepare && window.__ncConsolidationTradeReceive && window.__ncConsolidationTradeSend);
          if (!hasHelpers) {
            return { ok: false, error: 'จอเกมใช้สคริปต์เวอร์ชันเก่า กรุณารีโหลดหน้าเกมก่อน' };
          }
          let machineLoad = null;
          try {
            if (typeof window.__ncPickBestTradeChannel === 'function') {
              const pick = await Promise.race([
                Promise.resolve(window.__ncPickBestTradeChannel(ch)),
                new Promise(resolve => setTimeout(() => resolve(null), 2500))
              ]);
              if (pick && typeof pick === 'object') {
                machineLoad = {
                  preferredIsFull: Boolean(pick.preferredIsFull),
                  bestCh: Number(pick.bestCh || 0) || null,
                  bestMachineNo: Number(pick.bestMachineNo || 0) || null,
                  bestMachineFree: Number.isFinite(Number(pick.bestMachineFree)) ? Number(pick.bestMachineFree) : null,
                  ...(Array.isArray(pick.machines) ? { machines: pick.machines } : {})
                };
              }
            }
          } catch (_) {}
          return {
            ok: true,
            charName: String(p.name || window.getCharacterName?.() || '').trim(),
            serverName: srv,
            lv,
            hasPremium,
            tradeLevel,
            mapId,
            channel: ch,
            chCooldownLeftMs: chCd,
            chBusy: Boolean(NC?.OnlineChannels?.busy),
            inLoginQueue,
            queuePos,
            machineNo,
            machineLoad,
            healedStaleLock,
            freeGold,
            vaultCoins,
            totalCoins,
            wasBotRunning: Boolean(window.__isBotRunning)
          };
        } catch (e) {
          return { ok: false, error: String(e?.message || e) };
        }
      })()`,
      12000
    );
    return unpackEvalResult(raw);
  }

  async function evalVerifyBalance(profile) {
    const raw = await evalProfilePort(
      profile.debugPort,
      `(async () => {
        try {
          const G = window.NC?.game;
          const p = G?.player;
          if (!G || !p) return { ok: false, error: 'not-in-world' };
          try {
            if (window.NC?.PremiumOnline?.openVault) {
              await Promise.race([
                window.NC.PremiumOnline.refreshVault?.() || Promise.resolve(),
                new Promise(r => setTimeout(r, 1200))
              ]);
            }
          } catch (_) {}
          const liveVault = window.NC?.PremiumOnline?.state?.()?.vault;
          const freeGold = Math.max(0, Math.floor(Number(window.NC?.Bound?.free ? window.NC.Bound.free(p, 'gold') : (p.coins ?? p.gold ?? 0)) || 0));
          const vaultCoins = Math.max(0, Math.floor(Number(liveVault?.coins ?? window.__lastKnownVaultCoins ?? 0) || 0));
          return {
            ok: true,
            charName: String(p.name || '').trim(),
            freeGold,
            vaultCoins,
            totalCoins: freeGold + vaultCoins,
            channel: Number((typeof window.getCurrentChannel === 'function' ? window.getCurrentChannel() : 0) || window.NC?.OnlineChannels?.current?.() || window.NC?.Online?.snap?.channelId || window.NC?.Online?.channel || 0) || null
          };
        } catch (e) {
          return { ok: false, error: String(e?.message || e) };
        }
      })()`,
      10000
    );
    return unpackEvalResult(raw);
  }

  function captureProfileScreenshot(debugPort, crop = 'xtrade', timeoutMs = 5500) {
    if (!debugPort) return Promise.resolve('');
    return new Promise((resolve) => {
      const qs = crop ? ('?crop=' + encodeURIComponent(crop)) : '';
      const req = http.get({
        hostname: '127.0.0.1',
        port: Number(debugPort),
        path: '/api/screenshot' + qs,
        timeout: timeoutMs
      }, (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', c => { raw += c; });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw || '{}');
            const dUrl = String(parsed?.dataUrl || '');
            // Cap screenshot at ~450KB to keep cross-machine relay fast and lightweight
            if (parsed?.success && dUrl.startsWith('data:image/') && dUrl.length <= 620000) {
              return resolve(dUrl);
            }
          } catch (_) {}
          resolve('');
        });
      });
      req.on('timeout', () => { try { req.destroy(); } catch (_) {} resolve(''); });
      req.on('error', () => resolve(''));
    });
  }

  // Self-contained Nightcamp xtrade hook installer (works even on clients that haven't reloaded bot.js!)
  const DIRECT_XTRADE_HOOK_SNIPPET = `
    const __toTradeSnap = (t) => {
      if (!t || !t.id) return null;
      const snap = {
        id: t.id,
        state: t.state,
        a: t.a,
        b: t.b,
        names: Object.assign({}, t.names || {}),
        sides: {},
        why: t.why || '',
        updatedAt: Date.now()
      };
      if (t.sides && typeof t.sides === 'object') {
        for (const k of Object.keys(t.sides)) {
          const sd = t.sides[k] || {};
          snap.sides[k] = {
            things: Array.isArray(sd.things) ? sd.things.slice() : [],
            coins: Number(sd.coins) || 0,
            ok: Boolean(sd.ok)
          };
        }
      }
      return snap;
    };
    const __syncLiveTrade = (st) => {
      try {
        const lt = window.NC?.PremiumOnline?.state?.()?.trade;
        const snap = __toTradeSnap(lt);
        if (!snap) return null;
        const prev = st.tradesById[snap.id];
        if (prev && (prev.state === 'done' || prev.state === 'ended') && (Date.now() - Number(prev.updatedAt || 0) < 15000)) {
          return prev;
        }
        st.tradesById[snap.id] = snap;
        if (snap.state === 'open' || snap.state === 'asked') {
          st.latest = snap;
        }
        return snap;
      } catch (_) {
        return null;
      }
    };
    const __ensureDirectHook = () => {
      const W = window.NC?.OnlineWorld;
      const st = window.__smDirectXTrade || (window.__smDirectXTrade = { tradesById: {}, latest: null, lastError: null, lastAskAt: 0, lastAskPeer: '', hookInstalled: false });
      window.__smDirectXTradeHandler = (ev) => {
        try {
          if (!ev) return;
          if (ev.type === 'error') {
            st.lastError = { at: Date.now(), message: String(ev.message || ''), action: String(ev.action || '') };
            return;
          }
          if (ev.type !== 'xtrade' || !ev.trade) return;
          const snap = __toTradeSnap(ev.trade);
          if (!snap) return;
          st.tradesById[snap.id] = snap;
          st.latest = snap;
        } catch (_) {}
      };
      if (W && Array.isArray(W.eventHooks) && !st.hookInstalled) {
        st.hookInstalled = true;
        W.eventHooks.push((ev) => { try { window.__smDirectXTradeHandler?.(ev); } catch (_) {} });
      }
      __syncLiveTrade(st);
      return st;
    };
  `;

  async function evalDirectScanAndOffer(profile, { customerCharName, transferCoins, targetChannel }) {
    const raw = await evalProfilePort(
      profile.debugPort,
      `(async () => {
        try {
          const NC = window.NC;
          const game = NC?.game;
          const p = game?.player;
          const W = NC?.OnlineWorld;
          if (!NC || !game || !p || !W || !NC.Online?.on) return { ok: false, fatal: true, error: 'ตัวถือเงินออฟไลน์หรือหลุดจากเกม' };
          ${DIRECT_XTRADE_HOOK_SNIPPET}
          const st = __ensureDirectHook();
          try { NC.FreeTrade?.ack?.(p); } catch (_) {}
          // Clear any leftover blockers before scanning/walking
          try {
            if (p.sit) NC.Rest?.standUp?.(game);
            if (NC.QuestAuto?.on) NC.QuestAuto.stop?.('เทรดตรง');
            if (NC.Auto?.on) {
              if (typeof NC.Auto.stop === 'function') NC.Auto.stop(game, 'เทรดตรง');
              else NC.Auto.toggle?.(game);
            }
            const hcOpen = Boolean(document.querySelector('[data-hc-modal], #nc-human-check-overlay'));
            if (game.paused && !hcOpen) game.paused = false;
          } catch (_) {}

          const custName = ${JSON.stringify(String(customerCharName || '').trim())};
          const custLow = custName.toLowerCase();
          const wantCh = ${Math.max(0, Math.floor(Number(targetChannel || 0)))};
          const reqCoins = ${Math.max(0, Math.floor(Number(transferCoins || 0)))};
          const meId = NC.Online?.userId || p.id;

          const readCh = () => Number((typeof window.getCurrentChannel === 'function' ? window.getCurrentChannel() : 0) || NC.OnlineChannels?.current?.() || NC.Online?.snap?.channelId || NC.Online?.channel || 0) || 0;
          const readFreeGold = () => Math.max(0, Math.floor(Number(NC?.Bound?.free ? NC.Bound.free(p, 'gold') : (p.coins ?? p.gold ?? 0)) || 0));
          const readChCdSec = () => {
            const selfSnap = NC.Online?.snap?.self || {};
            const left1 = Math.max(0, ((+selfSnap.channelMoveAt || 0) + 300000) - Date.now());
            const left2 = (typeof window.getChannelSwitchCooldownLeftMs === 'function') ? Math.max(0, Number(window.getChannelSwitchCooldownLeftMs() || 0)) : 0;
            return Math.ceil(Math.max(left1, left2) / 1000);
          };
          const findCustomer = () => {
            if (!NC.Net?.remotes) return null;
            for (const [peerId, r] of NC.Net.remotes.entries()) {
              if (r && r.name && String(r.name).trim().toLowerCase() === custLow) {
                return {
                  peerId: String(r.peer || peerId || ''),
                  r,
                  dist: Math.round(Math.hypot((r.x || 0) - (p.x || 0), (r.y || 0) - (p.y || 0)))
                };
              }
            }
            return null;
          };
          const buildHolder = (foundObj, hint) => ({
            charName: String(p.name || '').trim(),
            lv: Math.max(1, Math.floor(Number(p.lv || 1))),
            mapId: String(game.mapId || ''),
            channel: readCh(),
            x: Math.round(p.x || 0),
            y: Math.round(p.y || 0),
            chCooldownLeftSec: readChCdSec(),
            radarOnlineCount: NC.Net?.remotes ? NC.Net.remotes.size : 0,
            customerSpotted: Boolean(foundObj),
            customerDist: foundObj ? foundObj.dist : null,
            radarHint: String(hint || '')
          });
          const syncXTradeUi = (coinsVal) => {
            try {
              const pState = NC.PremiumOnline?.state?.();
              if (pState && pState.tmine) pState.tmine.coins = coinsVal;
              const inp = document.querySelector('#sq [data-sq="xtrade"] [data-tc]');
              if (inp && document.activeElement !== inp) inp.value = String(coinsVal);
              NC.SQ?.refresh?.('xtrade');
            } catch (_) {}
          };

          // Make sure holder stays in Camp
          if (game.mapId !== 'camp') {
            try { NC.Econ?.warp?.(game, 'camp', { auto: true }); } catch (_) {}
            return { ok: true, stage: 'scanning', holderInfo: buildHolder(null, 'กำลังวาร์ปกลับค่ายกลางป่า...') };
          }

          const freeGold = readFreeGold();
          const sendCoins = Math.min(reqCoins, freeGold);
          if (sendCoins <= 0) {
            return { ok: false, fatal: true, error: 'ยอดเงินไม่ผูกตัวของตัวถือเงินเป็น 0 Z', holderInfo: buildHolder(null, 'ยอดเงินไม่พอ') };
          }

          // Helper: once an xtrade with customer is OPEN, offer exact coins WITHOUT sending 'ok' and NEVER claim 'offered' until confirmed on table!
          const offerOnlyAndReturn = async (tObj) => {
            const xid = tObj.id;
            const partnerId = (tObj.a === meId) ? tObj.b : tObj.a;
            const partnerName = String(tObj.names?.[partnerId] || custName).trim();
            if (partnerName.toLowerCase() !== custLow) {
              // Safety: NEVER offer gold to someone whose name doesn't match target customer!
              try { W.send({ action: 'xtrade', kind: 'cancel', id: xid }); } catch (_) {}
              return { ok: true, stage: 'scanning', holderInfo: buildHolder(findCustomer(), 'ยกเลิกหน้าต่างเทรดที่ชื่อไม่ตรง') };
            }
            const offerStartAt = Date.now();
            let offerErr = '';
            const mySide0 = tObj.sides?.[meId];
            if (!mySide0 || Number(mySide0.coins || 0) !== sendCoins) {
              let attempts = 0;
              let lastSendAt = 0;
              const t0 = Date.now();
              while (Date.now() - t0 < 4200) {
                if (attempts < 3 && (Date.now() - lastSendAt >= 1300 || lastSendAt === 0)) {
                  attempts++;
                  lastSendAt = Date.now();
                  W.send({ action: 'xtrade', kind: 'offer', id: xid, things: [], coins: sendCoins });
                }
                await new Promise(r => setTimeout(r, 150));
                __syncLiveTrade(st);
                const cur = st.tradesById[xid];
                if (st.lastError && st.lastError.at >= offerStartAt) {
                  offerErr = String(st.lastError.message || '');
                }
                if (!cur || cur.state === 'ended') {
                  return { ok: true, stage: 'scanning', holderInfo: buildHolder(findCustomer(), 'หน้าเทรดถูกปิดก่อนวางเงิน กำลังสแกนใหม่...') };
                }
                if (cur.state === 'done') {
                  return { ok: true, stage: 'done', xtradeId: xid, tradedCoins: sendCoins, holderInfo: buildHolder(findCustomer(), 'เทรดสำเร็จแล้ว') };
                }
                const ms = cur.sides?.[meId];
                if (ms && Number(ms.coins || 0) === sendCoins) break;
              }
            }
            __syncLiveTrade(st);
            const finalT = st.tradesById[xid] || tObj;
            if (finalT.state === 'done') {
              return { ok: true, stage: 'done', xtradeId: xid, tradedCoins: sendCoins, holderInfo: buildHolder(findCustomer(), 'เทรดสำเร็จแล้ว') };
            }
            if (finalT.state === 'ended') {
              return { ok: true, stage: 'scanning', holderInfo: buildHolder(findCustomer(), 'หน้าเทรดถูกปิด กำลังสแกนใหม่...') };
            }
            const myS = finalT.sides?.[meId] || {};
            const partS = finalT.sides?.[partnerId] || {};
            const confirmedCoins = Number(myS.coins || 0);
            if (confirmedCoins !== sendCoins || confirmedCoins <= 0) {
              return {
                ok: true,
                stage: 'offering',
                xtradeId: xid,
                partnerName,
                ourOfferedCoins: confirmedCoins,
                expectedCoins: sendCoins,
                holderInfo: buildHolder(findCustomer(), offerErr ? ('⚠️ วางเงินยังไม่ติด: ' + offerErr) : ('⏳ เปิดหน้าเทรดแล้ว กำลังวางเงินโชว์ ' + sendCoins.toLocaleString() + ' Z...'))
              };
            }
            st.expectedCoinsByTradeId = st.expectedCoinsByTradeId || {};
            st.expectedCoinsByTradeId[xid] = sendCoins;
            syncXTradeUi(confirmedCoins);
            await new Promise(r => setTimeout(r, 220));
            return {
              ok: true,
              stage: 'offered',
              xtradeId: xid,
              partnerName,
              partnerExactMatch: partnerName.toLowerCase() === custLow,
              ourOfferedCoins: confirmedCoins,
              partnerCoins: Number(partS.coins || 0),
              ourOk: Boolean(myS.ok),
              partnerOk: Boolean(partS.ok),
              tradeState: String(finalT.state || 'open'),
              holderInfo: buildHolder(findCustomer(), '💰 วางเงินโชว์ให้ "' + partnerName + '" แล้ว (' + confirmedCoins.toLocaleString() + ' Z — รอพ่อค้ากดยืนยัน)')
            };
          };

          // 1. Check if we ALREADY have an OPEN or INCOMING ASK trade with target customer!
          __syncLiveTrade(st);
          const nowMs = Date.now();
          let openWithCust = null;
          let incomingAskFromCust = null;
          for (const t of Object.values(st.tradesById || {})) {
            if (!t || (nowMs - Number(t.updatedAt || 0) > 120000)) continue;
            if (t.a !== meId && t.b !== meId) continue;
            const partId = (t.a === meId) ? t.b : t.a;
            const partNm = String(t.names?.[partId] || '').trim().toLowerCase();
            if (t.state === 'open') {
              if (partNm === custLow) { openWithCust = t; break; }
              else { try { W.send({ action: 'xtrade', kind: 'cancel', id: t.id }); } catch (_) {} }
            } else if (t.state === 'asked' && t.b === meId && partNm === custLow) {
              incomingAskFromCust = t;
            }
          }
          if (openWithCust) {
            return await offerOnlyAndReturn(openWithCust);
          }
          if (incomingAskFromCust) {
            try { NC.Travel?.stop?.(''); NC.Travel?.cancel?.(game); } catch (_) {}
            W.send({ action: 'xtrade', kind: 'accept', id: incomingAskFromCust.id });
            const a0 = Date.now();
            while (Date.now() - a0 < 3200) {
              await new Promise(r => setTimeout(r, 150));
              __syncLiveTrade(st);
              const cur = st.tradesById[incomingAskFromCust.id];
              if (cur && cur.state === 'open') return await offerOnlyAndReturn(cur);
              if (cur && cur.state === 'ended') break;
            }
          }

          // 2. CONTINUOUS RADAR SCAN across current CH Camp map (even if CH switch was requested or on cooldown!)
          let found = findCustomer();
          if (found) {
            // Walk close to customer if > 95px away, re-tracking moving customers
            if (found.dist > 95 && NC.Travel?.go) {
              let lastTargetX = Number(found.r.x || 0);
              let lastTargetY = Number(found.r.y || 0);
              try { NC.Travel.go(game, { map: 'camp', x: lastTargetX, y: lastTargetY, r: 36, name: custName }); } catch (_) {}
              const wt0 = Date.now();
              while (Date.now() - wt0 < 2800) {
                await new Promise(r => setTimeout(r, 180));
                const f2 = findCustomer();
                if (!f2) return { ok: true, stage: 'scanning', holderInfo: buildHolder(null, 'ลูกค้าเดินออกจากแมพ กำลังสแกนต่อ...') };
                found = f2;
                if (found.dist <= 95) break;
                const movedDist = Math.hypot((found.r.x || 0) - lastTargetX, (found.r.y || 0) - lastTargetY);
                if (!NC.Travel.on || movedDist > 55) {
                  lastTargetX = Number(found.r.x || 0);
                  lastTargetY = Number(found.r.y || 0);
                  try { NC.Travel.go(game, { map: 'camp', x: lastTargetX, y: lastTargetY, r: 36, name: custName }); } catch (_) {}
                }
              }
              if (found.dist > 98) {
                return {
                  ok: true,
                  stage: 'walking',
                  holderInfo: buildHolder(found, '🏃 พบ "' + custName + '" ระยะ ' + found.dist + 'px กำลังเดินไปหา...')
                };
              }
              try { NC.Travel?.stop?.(''); NC.Travel?.cancel?.(game); } catch (_) {}
              // Wait briefly so Go server receives our settled coordinates before sending ask
              await new Promise(r => setTimeout(r, 380));
              const fSettled = findCustomer();
              if (!fSettled) return { ok: true, stage: 'scanning', holderInfo: buildHolder(null, 'ลูกค้าหายไปจากระยะ กำลังสแกนต่อ...') };
              found = fSettled;
              if (found.dist > 108) {
                try { NC.Travel?.go?.(game, { map: 'camp', x: found.r.x, y: found.r.y, r: 30, name: custName }); } catch (_) {}
                return {
                  ok: true,
                  stage: 'walking',
                  holderInfo: buildHolder(found, '🏃 ลูกค้าขยับห่าง ' + found.dist + 'px กำลังเดินตามเข้าไปใกล้...')
                };
              }
            } else {
              try { NC.Travel?.stop?.(''); NC.Travel?.cancel?.(game); } catch (_) {}
            }

            // Within trade proximity -> send trade ask (spaced every 5.0s so we don't spam)
            let askSentAt = 0;
            if (Date.now() - Number(st.lastAskAt || 0) >= 5000 || st.lastAskPeer !== found.peerId) {
              askSentAt = Date.now();
              st.lastAskAt = askSentAt;
              st.lastAskPeer = found.peerId;
              W.send({ action: 'xtrade', kind: 'ask', targetId: String(found.r.peer || found.peerId || '') });
            }

            // Wait briefly (2.6s) for customer to accept right away or server error feedback
            const w0 = Date.now();
            while (Date.now() - w0 < 2600) {
              await new Promise(r => setTimeout(r, 180));
              __syncLiveTrade(st);
              if (askSentAt > 0 && st.lastError && st.lastError.at >= askSentAt) {
                const errMsg = String(st.lastError.message || '');
                if (/ใกล้|ห่าง|ระยะ|far|close/i.test(errMsg)) {
                  st.lastAskAt = 0;
                  try { NC.Travel?.go?.(game, { map: 'camp', x: found.r.x, y: found.r.y, r: 22, name: custName }); } catch (_) {}
                  return {
                    ok: true,
                    stage: 'walking',
                    holderInfo: buildHolder(found, '🏃 เซิร์ฟเวอร์แจ้งให้เข้าใกล้อีกนิด (' + errMsg + ') — กำลังเดินชิดตัว...')
                  };
                }
                if (/เลเวล|level|เงื่อนไข|กำลังแลกเปลี่ยน|busy|ผูก|โควตา/i.test(errMsg)) {
                  return {
                    ok: true,
                    stage: 'asking',
                    holderInfo: buildHolder(found, '⚠️ ' + errMsg)
                  };
                }
              }
              for (const t of Object.values(st.tradesById || {})) {
                if (!t || (Date.now() - Number(t.updatedAt || 0) > 60000)) continue;
                if (t.a !== meId && t.b !== meId) continue;
                const pId = (t.a === meId) ? t.b : t.a;
                const pNm = String(t.names?.[pId] || '').trim().toLowerCase();
                if (pNm === custLow && t.state === 'open') {
                  return await offerOnlyAndReturn(t);
                }
                if (t.b === meId && pNm === custLow && t.state === 'asked') {
                  W.send({ action: 'xtrade', kind: 'accept', id: t.id });
                }
              }
            }
            return {
              ok: true,
              stage: 'asking',
              holderInfo: buildHolder(found, '📨 ส่งคำขอเทรดให้ "' + custName + '" แล้ว (รออีกฝั่งกดรับเทรด)...')
            };
          }

          // 3. Customer NOT found on current CH -> If merchant set a targetChannel different from current CH, move there if off cooldown!
          const curCh = readCh();
          if (wantCh > 0 && curCh > 0 && curCh !== wantCh) {
            const cdSec = readChCdSec();
            if (cdSec > 0) {
              return {
                ok: true,
                stage: 'cooldown_scanning',
                holderInfo: buildHolder(null, '⏳ รอคูลดาวน์ย้ายไป CH ' + wantCh + ' อีก ' + cdSec + ' วิ (กำลังสแกนบน CH ' + curCh + ' ไปด้วย — แจ้งลูกค้ามา CH ' + curCh + ' ได้ทันที!)')
              };
            }
            if (typeof window.__ncConsolidationMoveChannel === 'function') {
              const mv = await window.__ncConsolidationMoveChannel(wantCh, 10500);
              if (mv && mv.ok) {
                const afterFound = findCustomer();
                return {
                  ok: true,
                  movedChannel: true,
                  stage: afterFound ? 'walking' : 'scanning',
                  holderInfo: buildHolder(afterFound, afterFound ? ('🎯 ย้ายมา CH ' + wantCh + ' และพบ "' + custName + '" ทันที!') : ('📡 ย้ายมา CH ' + wantCh + ' แล้ว กำลังสแกนหา "' + custName + '"...'))
                };
              }
              return {
                ok: true,
                stage: 'cooldown_scanning',
                holderInfo: buildHolder(null, '⚠️ ' + (mv?.error || 'กำลังรอจังหวะย้ายไป CH ' + wantCh) + ' (สแกนบน CH ' + (readCh() || '?') + ' ต่อเนื่อง)')
              };
            }
          }

          return {
            ok: true,
            stage: 'scanning',
            holderInfo: buildHolder(null, '🔍 กำลังสแกนหา "' + custName + '" ในค่าย CH ' + (curCh || '?') + ' (ผู้เล่นในค่าย ' + (NC.Net?.remotes ? NC.Net.remotes.size : 0) + ' คน)...')
          };
        } catch (e) {
          return { ok: false, error: String(e?.message || e) };
        }
      })()`,
      16500
    );
    const out = unpackEvalResult(raw);
    if (out && out.ok && out.stage === 'offered') {
      const shot = await captureProfileScreenshot(profile.debugPort, 'xtrade', 3500);
      if (shot) out.screenshotDataUrl = shot;
    }
    return out;
  }

  async function evalDirectPollXTrade(profile, { xtradeId, expectedCoins = 0, wantScreenshot }) {
    const raw = await evalProfilePort(
      profile.debugPort,
      `(async () => {
        try {
          const NC = window.NC;
          const game = NC?.game;
          const p = game?.player;
          const W = NC?.OnlineWorld;
          if (!NC || !game || !p) return { ok: false, error: 'not-in-world' };
          ${DIRECT_XTRADE_HOOK_SNIPPET}
          const st = __ensureDirectHook();
          __syncLiveTrade(st);
          const meId = NC.Online?.userId || p.id;
          const xid = ${JSON.stringify(String(xtradeId || ''))};
          const expectCoins = (${Math.max(0, Math.floor(Number(expectedCoins || 0)))}) || Math.max(0, Math.floor(Number(st.expectedCoinsByTradeId?.[xid] || 0)));
          let cur = (xid && st.tradesById?.[xid]) ? st.tradesById[xid] : null;
          if (cur && cur.state === 'open' && expectCoins > 0 && W && Number(cur.sides?.[meId]?.coins || 0) !== expectCoins) {
            try { W.send({ action: 'xtrade', kind: 'offer', id: cur.id, things: [], coins: expectCoins }); } catch (_) {}
            const t0 = Date.now();
            while (Date.now() - t0 < 1200) {
              await new Promise(r => setTimeout(r, 150));
              __syncLiveTrade(st);
              cur = st.tradesById?.[cur.id] || cur;
              if (cur.state !== 'open' || Number(cur.sides?.[meId]?.coins || 0) === expectCoins) break;
            }
            try {
              const pState = NC.PremiumOnline?.state?.();
              if (pState && pState.tmine) pState.tmine.coins = Number(cur.sides?.[meId]?.coins || 0);
              NC.SQ?.refresh?.('xtrade');
            } catch (_) {}
          }
          const curCh = Number((typeof window.getCurrentChannel === 'function' ? window.getCurrentChannel() : 0) || NC.OnlineChannels?.current?.() || NC.Online?.snap?.channelId || NC.Online?.channel || 0) || 0;
          const holderInfo = {
            charName: String(p.name || '').trim(),
            lv: Math.max(1, Math.floor(Number(p.lv || 1))),
            mapId: String(game.mapId || ''),
            channel: curCh,
            x: Math.round(p.x || 0),
            y: Math.round(p.y || 0),
            radarOnlineCount: NC.Net?.remotes ? NC.Net.remotes.size : 0
          };
          if (!cur) return { ok: true, tradeState: 'missing', why: 'not-tracked', holderInfo };
          const partnerId = (cur.a === meId) ? cur.b : cur.a;
          const myS = cur.sides?.[meId] || {};
          const partS = cur.sides?.[partnerId] || {};
          return {
            ok: true,
            xtradeId: cur.id,
            tradeState: String(cur.state || 'open'),
            why: String(cur.why || ''),
            partnerName: String(cur.names?.[partnerId] || '').trim(),
            ourOfferedCoins: Number(myS.coins || 0),
            partnerCoins: Number(partS.coins || 0),
            ourOk: Boolean(myS.ok),
            partnerOk: Boolean(partS.ok),
            holderInfo
          };
        } catch (e) {
          return { ok: false, error: String(e?.message || e) };
        }
      })()`,
      9000
    );
    const out = unpackEvalResult(raw);
    if (out && out.ok && wantScreenshot && out.tradeState === 'open') {
      const shot = await captureProfileScreenshot(profile.debugPort, 'xtrade', 4500);
      if (shot) out.screenshotDataUrl = shot;
    }
    return out;
  }

  async function evalDirectCancelXTrade(profile, { xtradeId }) {
    const raw = await evalProfilePort(
      profile.debugPort,
      `(() => {
        try {
          const NC = window.NC;
          const W = NC?.OnlineWorld;
          const xid = ${JSON.stringify(String(xtradeId || ''))};
          if (W && xid) {
            try { W.send({ action: 'xtrade', kind: 'cancel', id: xid }); } catch (_) {}
          } else if (W && window.__smDirectXTrade?.latest?.id) {
            const lat = window.__smDirectXTrade.latest;
            if (lat.state === 'open' || lat.state === 'asked') {
              try { W.send({ action: 'xtrade', kind: 'cancel', id: lat.id }); } catch (_) {}
            }
          }
          try { NC?.SQ?.close?.('xtrade'); } catch (_) {}
          try { NC?.Travel?.stop?.(''); } catch (_) {}
          return { ok: true };
        } catch (e) {
          return { ok: false, error: String(e?.message || e) };
        }
      })()`,
      6000
    );
    return unpackEvalResult(raw);
  }

  async function evalDirectConfirmXTrade(profile, { xtradeId, expectedPartnerName, expectedCoins, timeoutMs = 45000 }) {
    const waitCap = Math.min(60000, Math.max(15000, Number(timeoutMs) || 45000));
    const raw = await evalProfilePort(
      profile.debugPort,
      `(async () => {
        try {
          const NC = window.NC;
          const game = NC?.game;
          const p = game?.player;
          const W = NC?.OnlineWorld;
          if (!NC || !game || !p || !W || !NC.Online?.on) return { ok: false, error: 'offline' };
          ${DIRECT_XTRADE_HOOK_SNIPPET}
          const st = __ensureDirectHook();
          __syncLiveTrade(st);
          const meId = NC.Online?.userId || p.id;
          const xid = ${JSON.stringify(String(xtradeId || ''))};
          const expectPartLow = ${JSON.stringify(String(expectedPartnerName || '').trim().toLowerCase())};
          const expectCoins = ${Math.max(0, Math.floor(Number(expectedCoins || 0)))};
          const readFreeGold = () => Math.max(0, Math.floor(Number(NC?.Bound?.free ? NC.Bound.free(p, 'gold') : (p.coins ?? p.gold ?? 0)) || 0));
          const readRawGold = () => Math.max(0, Math.floor(Number(p.coins ?? p.gold ?? 0) || 0));

          const cur0 = st.tradesById?.[xid];
          if (!cur0) return { ok: false, error: 'ไม่พบหน้าต่างเทรดที่เปิดไว้แล้ว' };
          if (cur0.state === 'done') return { ok: true, tradeId: xid, tradedCoins: expectCoins, actualCoinDelta: expectCoins };
          if (cur0.state !== 'open') return { ok: false, error: 'หน้าต่างเทรดถูกปิดไปก่อน (' + (cur0.why || cur0.state) + ')' };

          const partnerId = (cur0.a === meId) ? cur0.b : cur0.a;
          const partNm = String(cur0.names?.[partnerId] || '').trim().toLowerCase();
          if (expectPartLow && partNm !== expectPartLow) {
            W.send({ action: 'xtrade', kind: 'cancel', id: xid });
            return { ok: false, error: 'ชื่อคู่เทรดไม่ตรงกับที่ยืนยันไว้ (' + partNm + ' != ' + expectPartLow + ') — ยกเลิกอัตโนมัติ!' };
          }

          // Pre-OK Gold Verification Gate: ensure server has confirmed exact expectedCoins before sending 'ok'
          const ensureCoinsOnTable = async () => {
            __syncLiveTrade(st);
            let curT = st.tradesById?.[xid];
            if (!curT || curT.state !== 'open') return curT;
            if (Number(curT.sides?.[meId]?.coins || 0) === expectCoins) return curT;
            let tries = 0;
            let lastSend = 0;
            const t0 = Date.now();
            while (Date.now() - t0 < 4200) {
              if (tries < 2 && (lastSend === 0 || Date.now() - lastSend >= 1800)) {
                tries++;
                lastSend = Date.now();
                W.send({ action: 'xtrade', kind: 'offer', id: xid, things: [], coins: expectCoins });
              }
              await new Promise(r => setTimeout(r, 150));
              __syncLiveTrade(st);
              curT = st.tradesById?.[xid];
              if (!curT || curT.state !== 'open' || Number(curT.sides?.[meId]?.coins || 0) === expectCoins) break;
            }
            return curT;
          };

          const curNow = await ensureCoinsOnTable();
          if (!curNow) return { ok: false, error: 'ไม่พบหน้าต่างเทรดระหว่างเตรียมยืนยัน' };
          if (curNow.state === 'done') return { ok: true, tradeId: xid, tradedCoins: expectCoins, actualCoinDelta: expectCoins };
          if (curNow.state !== 'open') return { ok: false, error: 'หน้าต่างเทรดถูกปิดไปก่อน (' + (curNow.why || curNow.state) + ')' };
          if (Number(curNow.sides?.[meId]?.coins || 0) !== expectCoins) {
            return {
              ok: false,
              error: 'ยอดเงินบนโต๊ะเทรดไม่ตรง (' + Number(curNow.sides?.[meId]?.coins || 0) + ' != ' + expectCoins + ') — ยังไม่กดยืนยัน!'
            };
          }

          const coinsBefore = readFreeGold();
          const rawCoinsBefore = readRawGold();
          const confirmStartAt = Date.now();
          W.send({ action: 'xtrade', kind: 'ok', id: xid });
          let lastOkAt = Date.now();
          let okTries = 1;
          const deadline = Date.now() + ${waitCap};

          while (Date.now() < deadline) {
            await new Promise(r => setTimeout(r, 200));
            __syncLiveTrade(st);
            const cur = st.tradesById?.[xid];
            if (!cur) continue;
            if (cur.state === 'done') {
              await new Promise(r => setTimeout(r, 400));
              try { NC.SQ?.close?.('xtrade'); } catch (_) {}
              const actualDelta = Math.max(0, coinsBefore - readFreeGold()) || Math.max(0, rawCoinsBefore - readRawGold());
              try { NC.HUD?.log?.('🎯 เทรดตรงให้ลูกค้า ' + (cur.names?.[partnerId] || '') + ': ' + expectCoins.toLocaleString() + 'g สำเร็จ!', 'item'); } catch (_) {}
              return {
                ok: true,
                tradeId: xid,
                tradedCoins: expectCoins,
                actualCoinDelta: actualDelta
              };
            }
            if (cur.state === 'ended') {
              const dropNow = Math.max(0, coinsBefore - readFreeGold(), rawCoinsBefore - readRawGold());
              if (expectCoins > 0 && dropNow >= expectCoins) {
                try { NC.SQ?.close?.('xtrade'); } catch (_) {}
                return { ok: true, tradeId: xid, tradedCoins: expectCoins, actualCoinDelta: dropNow };
              }
              return { ok: false, error: 'หน้าต่างเทรดถูกยกเลิกโดยอีกฝั่ง (' + (cur.why || 'cancelled') + ')' };
            }
            if (st.lastError && st.lastError.at >= confirmStartAt && /เงื่อนไข|โควตา|ผูกตัว|ไม่พอ|tradeRule/i.test(String(st.lastError.message || ''))) {
              return { ok: false, error: 'เซิร์ฟเวอร์ปฏิเสธการเทรด: ' + st.lastError.message };
            }
            const ms = cur.sides?.[meId];
            if (cur.state === 'open' && ms && !ms.ok && okTries < 15 && (Date.now() - lastOkAt >= 1500)) {
              const curPartnerId = (cur.a === meId) ? cur.b : cur.a;
              const curPartNm = String(cur.names?.[curPartnerId] || '').trim().toLowerCase();
              if (expectPartLow && curPartNm !== expectPartLow) {
                W.send({ action: 'xtrade', kind: 'cancel', id: xid });
                return { ok: false, error: 'ชื่อคู่เทรดเปลี่ยนระหว่างรอ (' + curPartNm + ' != ' + expectPartLow + ') — ยกเลิกอัตโนมัติ!' };
              }
              if (Number(ms.coins || 0) !== expectCoins) {
                W.send({ action: 'xtrade', kind: 'offer', id: xid, things: [], coins: expectCoins });
                await new Promise(r => setTimeout(r, 500));
                __syncLiveTrade(st);
              }
              const msAfter = (st.tradesById?.[xid] || cur).sides?.[meId];
              if (msAfter && Number(msAfter.coins || 0) === expectCoins && !msAfter.ok) {
                lastOkAt = Date.now();
                okTries++;
                W.send({ action: 'xtrade', kind: 'ok', id: xid });
              }
            }
          }
          return { ok: false, error: 'หมดเวลารอลูกค้ากดยืนยันเทรด (' + Math.round(${waitCap} / 1000) + ' วินาที)' };
        } catch (e) {
          return { ok: false, error: String(e?.message || e) };
        }
      })()`,
      waitCap + 6000
    );
    return unpackEvalResult(raw);
  }

  async function evalHubMoveStatus(profile, targetCh) {
    const wantCh = Math.max(1, Math.floor(Number(targetCh) || 295));
    const wantChStr = String(wantCh);
    const raw = await evalProfilePort(
      profile.debugPort,
      `(() => {
        try {
          if (typeof window.__ncHubGetMoveStatus === 'function') {
            return window.__ncHubGetMoveStatus(${wantCh});
          }
          window.__consolidatingHeartbeatAt = Date.now();
          const NC = window.NC;
          const O = NC?.Online;
          const OC = NC?.OnlineChannels;
          const G = NC?.game;
          const p = G?.player;
          const entered = NC?.OnlineLobby?.entered !== false;
          const inGame = Boolean(G && p && entered && O?.on !== false);
          const currentCh = String((typeof window.getCurrentChannel === 'function' ? window.getCurrentChannel() : '') || OC?.current?.() || O?.snap?.channelId || O?.channelId || O?.channel || '').trim();
          const map = String(G?.mapId || G?.map?.id || G?.currentMap || '').trim();
          const ocBusy = Boolean(OC?.busy);
          const cd1 = Number(OC?.cooldownLeft?.() || OC?.cdLeft?.() || 0);
          const cd2 = (typeof window.getChannelSwitchCooldownLeftMs === 'function') ? Number(window.getChannelSwitchCooldownLeftMs() || 0) : 0;
          const selfMoveAt = Number(O?.snap?.self?.channelMoveAt || 0);
          const cd3 = selfMoveAt > 0 ? Math.max(0, (selfMoveAt + 300000) - Date.now()) : 0;
          const cooldownLeftMs = Math.max(0, cd1, cd2, cd3);
          const liveSt = (typeof window.__getClientLiveState === 'function') ? (window.__getClientLiveState() || {}) : {};
          const inQueue = Boolean(!inGame && (liveSt.inLoginQueue || liveSt.screenPhase === 'login_queue'));
          const queuePos = inQueue ? Math.max(0, Math.floor(Number(liveSt.queuePos || 0) || 0)) : 0;
          return {
            ok: true,
            inGame,
            entered,
            currentCh,
            map,
            ocBusy,
            cooldownLeftMs,
            inQueue,
            queuePos,
            machineNo: Number(O?.machine?.no || liveSt.machineNo || 0) || 0,
            playerName: String(p?.name || liveSt.charName || '').trim(),
            lastErr: String(window.__ncHubLastMoveErr || ''),
            arrivedAtTarget: Boolean(inGame && currentCh === ${JSON.stringify(wantChStr)})
          };
        } catch (e) {
          return { ok: false, error: String(e?.message || e) };
        }
      })()`,
      6000
    ).catch(e => ({ ok: false, error: e?.message || 'status-eval-err' }));
    return unpackEvalResult(raw);
  }

  async function runHubMoveToChannelLoop(profile, targetCh, { maxWaitMs = 300000, job = null, role = 'sender', isCancelled = null } = {}) {
    const pid = String(profile.id);
    const wantCh = Math.max(1, Math.floor(Number(targetCh) || 295));
    const wantChStr = String(wantCh);
    const waitBudgetMs = Math.max(30000, Number(maxWaitMs) || 300000);
    const deadline = Date.now() + waitBudgetMs;
    const holdMs = waitBudgetMs + 60000;
    let lastKickAt = 0;
    let kickedTargetInQueue = false;

    const checkCancelled = () => {
      if ((typeof isCancelled === 'function' && isCancelled()) || (job && job.cancelled)) {
        throw new Error('JOB_CANCELLED');
      }
    };

    const kickMove = async () => {
      lastKickAt = Date.now();
      const rawKick = await evalProfilePort(
        profile.debugPort,
        `(async () => {
          try {
            if (typeof window.__ncHubKickMoveToChannel === 'function') {
              return await window.__ncHubKickMoveToChannel(${wantCh}, ${JSON.stringify({ holdMs, clearLobbyHold: true })});
            }
            window.__isConsolidating = true;
            window.__consolidatingHeartbeatAt = Date.now();
            window.__ncTradeTargetMachineCh = { ch: ${JSON.stringify(wantChStr)}, until: Date.now() + ${holdMs} };
            const O = window.NC?.Online;
            const OC = window.NC?.OnlineChannels;
            if (!O?.on || window.NC?.OnlineLobby?.entered === false) {
              if (typeof O?.play === 'function') {
                O.play('', ${JSON.stringify(wantChStr)});
                return { ok: true, kickedFromLobby: true, targetCh: ${JSON.stringify(wantChStr)} };
              }
              return { ok: false, error: 'lobby-play-unavailable' };
            }
            if (OC?.busy) return { ok: true, busy: true };
            if (typeof OC?.to === 'function') {
              Promise.resolve(OC.to(${JSON.stringify(wantChStr)})).catch(e => { window.__ncHubLastMoveErr = String(e?.message || e || 'move_err'); });
              return { ok: true, kickedInGame: true, targetCh: ${JSON.stringify(wantChStr)} };
            }
            return { ok: false, error: 'channel-move-unavailable' };
          } catch (e) {
            return { ok: false, error: String(e?.message || e) };
          }
        })()`,
        7500
      ).catch(e => ({ ok: false, error: e?.message || 'kick-eval-err' }));
      return unpackEvalResult(rawKick);
    };

    while (Date.now() < deadline) {
      checkCancelled();
      const curLock = lockedProfiles.get(pid);
      if (curLock) {
        curLock.lockedAt = Date.now();
      } else {
        lockedProfiles.set(pid, { tradeId: job?.tradeId || '', role, lockedAt: Date.now() });
      }

      const st = await evalHubMoveStatus(profile, wantCh);
      checkCancelled();

      if (st && st.ok !== false) {
        const curChStr = String(st.currentCh || '').trim();
        const curChNum = Number(curChStr || 0) || null;
        const qPos = Math.max(0, Math.floor(Number(st.queuePos || 0) || 0));
        const cdLeftMs = Math.max(0, Math.floor(Number(st.cooldownLeftMs || 0) || 0));

        if (job) {
          job.currentCh = curChNum;
          job.inLoginQueue = Boolean(st.inQueue);
          job.queuePos = qPos;
        }

        if (st.arrivedAtTarget && st.inGame) {
          if (job) {
            job.hubState = 'arrived_ch';
            job.inLoginQueue = false;
            job.queuePos = 0;
            job.currentCh = wantCh;
            job.progressText = `✅ ถึง CH ${wantCh} แล้ว`;
          }
          return {
            ok: true,
            currentCh: wantChStr,
            map: String(st.map || ''),
            charName: String(st.playerName || '').trim(),
            arrivedAt: Date.now()
          };
        }

        if (st.inQueue) {
          if (!kickedTargetInQueue && curChStr !== wantChStr && (Date.now() - lastKickAt >= 8000)) {
            kickedTargetInQueue = true;
            await kickMove();
          }
          if (job) {
            job.hubState = 'in_queue';
            job.inLoginQueue = true;
            job.queuePos = qPos;
            job.progressText = '🚦 รอคิวเข้า CH ' + wantCh + (qPos > 0 ? (' (คิวที่ ' + qPos + ')') : '') + '...';
          }
        } else if (st.inGame && cdLeftMs > 0) {
          if (job) {
            job.hubState = 'cooldown';
            job.progressText = '⏳ รอคูลดาวน์ย้ายไป CH ' + wantCh + ' (เหลือ ' + Math.ceil(cdLeftMs / 1000) + ' วิ)...';
          }
        } else if (st.ocBusy) {
          if (job) {
            job.hubState = 'moving_channel';
            job.progressText = '🔀 กำลังย้ายไป CH ' + wantCh + '...';
          }
        } else {
          if (job) {
            job.hubState = 'moving_channel';
            job.progressText = '🔀 กำลังย้ายไป CH ' + wantCh + '...';
          }
          if (Date.now() - lastKickAt >= 8000) {
            const kRes = await kickMove();
            if (kRes && (kRes.kickedFromLobby || kRes.alreadyQueuing)) {
              kickedTargetInQueue = true;
            }
          }
        }
      }

      // Poll every 2500ms while staying responsive to cancellation within 500ms
      for (let i = 0; i < 5; i++) {
        checkCancelled();
        await sleep(500);
      }
    }

    return {
      ok: false,
      timeout: true,
      error: `หมดเวลาย้ายไป CH ${wantCh} (${Math.round(waitBudgetMs / 1000)} วินาที)`
    };
  }

  async function executeActorJob(jobAction, params, job) {
    const checkCancelled = () => {
      if (job.cancelled) throw new Error('JOB_CANCELLED');
    };
    checkCancelled();
    const found = findOnlineProfile(params?.profileId);
    if (!found.ok) throw new Error(found.error);
    const prof = found.profile;
    const pid = String(prof.id);

    if (jobAction === 'hub_prepare_receiver') {
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'receiver', lockedAt: Date.now() });
      const targetCh = Math.max(1, Math.floor(Number(params?.targetChannel) || 295));
      const maxWaitMs = Math.max(30000, Number(params?.maxWaitMs) || 300000);
      const meetX = Number(params?.meetX) || 1616;
      const meetY = Number(params?.meetY) || 2627;

      job.subStep = 'hub_check_status';
      job.hubState = 'preparing';
      job.progressText = `🧭 กำลังตรวจสถานะตัวรับเพื่อไปจอดที่ Camp CH ${targetCh}...`;
      checkCancelled();

      const st0 = await evalHubMoveStatus(prof, targetCh);
      if (!st0 || !st0.inGame || st0.entered === false) {
        job.subStep = 'hub_enter_target_ch';
        const mvLobby = await runHubMoveToChannelLoop(prof, targetCh, {
          maxWaitMs,
          job,
          role: 'receiver',
          isCancelled: () => Boolean(job.cancelled)
        });
        if (!mvLobby || !mvLobby.ok) {
          return { ok: false, error: mvLobby?.error || `ตัวรับเข้า CH ${targetCh} จากหน้า Lobby ไม่สำเร็จ` };
        }
      }

      checkCancelled();
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'receiver', lockedAt: Date.now() });
      job.subStep = 'warp_camp';
      job.hubState = 'warping_camp';
      job.progressText = '🏕️ กำลังพาตัวรับเข้าค่ายกลางป่า (Camp)...';
      const rawPrep = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: true, claimMail: true, meetX, meetY, warpTimeoutMs: 28000 })}) : { ok: false, error: 'bot-too-old-reload-required' }`,
        38000
      );
      const prep = unpackEvalResult(rawPrep);
      if (!prep || !prep.ok) throw new Error(prep?.error || 'hub-prepare-receiver-failed');

      checkCancelled();
      job.subStep = 'hub_move_channel';
      const mv = await runHubMoveToChannelLoop(prof, targetCh, {
        maxWaitMs,
        job,
        role: 'receiver',
        isCancelled: () => Boolean(job.cancelled)
      });
      if (!mv || !mv.ok) {
        return { ok: false, error: mv?.error || `ย้ายตัวรับไป CH ${targetCh} ไม่สำเร็จ` };
      }

      if (String(mv.map || '').toLowerCase() !== 'camp') {
        checkCancelled();
        lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'receiver', lockedAt: Date.now() });
        job.subStep = 'warp_camp_confirm';
        job.hubState = 'warping_camp';
        job.progressText = `🏕️ ตัวรับถึง CH ${targetCh} แล้ว · กำลังวาร์ปเข้า Camp...`;
        const rawPrep2 = await evalProfilePort(
          prof.debugPort,
          `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: true, claimMail: false, meetX, meetY, warpTimeoutMs: 28000 })}) : { ok: true }`,
          36000
        );
        const prep2 = unpackEvalResult(rawPrep2);
        if (prep2 && prep2.ok === false) {
          throw new Error(prep2.error || 'hub-receiver-camp-warp-failed');
        }
      }

      checkCancelled();
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'receiver', lockedAt: Date.now() });
      const bal = await evalVerifyBalance(prof).catch(() => null);
      const charName = String(bal?.charName || mv.charName || prep.name || prof.lastCharName || prof.name || '').trim();
      job.hubState = 'receiver_ready';
      job.currentCh = targetCh;
      job.inLoginQueue = false;
      job.queuePos = 0;
      job.progressText = `🟢 ตัวรับ ${charName} ยืนรอที่ Camp CH ${targetCh} แล้ว`;
      return {
        ok: true,
        currentCh: String(targetCh),
        channel: targetCh,
        map: 'camp',
        charName,
        freeGold: bal?.ok ? bal.freeGold : Number(prep.freeGold || 0),
        vaultCoins: bal?.ok ? bal.vaultCoins : Number(prep.vaultCoins || 0),
        totalCoins: bal?.ok ? bal.totalCoins : Number(prep.totalCoins ?? ((prep.freeGold || 0) + (prep.vaultCoins || 0))),
        arrivedAt: Date.now()
      };
    }

    if (jobAction === 'hub_prepare_sender') {
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'sender', lockedAt: Date.now() });
      const targetCh = Math.max(1, Math.floor(Number(params?.targetChannel) || 295));
      const maxWaitMs = Math.max(30000, Number(params?.maxWaitMs) || 300000);
      const meetX = Number(params?.meetX) || 1598;
      const meetY = Number(params?.meetY) || 2627;

      const effectiveKeepZeny = resolveEffectiveKeepZeny(pid, params?.keepZeny, 0);
      const effectiveStep = resolveEffectivePullStep(params?.stepZeny ?? params?.pullStepZeny, null);
      const minRequired = effectiveStep >= PULL_STEP_ZENY ? PULL_STEP_ZENY : 1;
      const reqZeny = Math.max(0, Math.floor(Number(params?.requestedZeny || 0)));

      job.subStep = 'hub_check_status';
      job.hubState = 'preparing';
      job.progressText = `🧭 เตรียมตัวละครเพื่อไปนัดพบ Camp CH ${targetCh}...`;
      checkCancelled();

      const st0 = await evalHubMoveStatus(prof, targetCh);
      if (!st0 || !st0.inGame || st0.entered === false) {
        job.subStep = 'hub_enter_target_ch';
        const mvLobby = await runHubMoveToChannelLoop(prof, targetCh, {
          maxWaitMs,
          job,
          role: 'sender',
          isCancelled: () => Boolean(job.cancelled)
        });
        if (!mvLobby || !mvLobby.ok) {
          return { ok: false, error: mvLobby?.error || `เข้าเกม CH ${targetCh} จากหน้า Lobby ไม่สำเร็จ` };
        }
      }

      checkCancelled();
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'sender', lockedAt: Date.now() });
      job.subStep = 'warp_camp';
      job.hubState = 'preparing';
      job.progressText = '🏕️ วาร์ปเข้าค่ายกลางป่า & เปิดคลังตรวจสอบยอด...';
      const rawPrep = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: false, claimMail: true, meetX, meetY, warpTimeoutMs: 28000 })}) : { ok: false, error: 'bot-too-old-reload-required' }`,
        38000
      );
      const prep = unpackEvalResult(rawPrep);
      if (!prep || !prep.ok) throw new Error(prep?.error || 'hub-prepare-sender-failed');

      const prePlan = computeLocalSafePull({
        freeGold: prep.freeGold,
        vaultCoins: prep.vaultCoins,
        totalCoins: prep.totalCoins,
        keepZeny: effectiveKeepZeny,
        requestedCoins: reqZeny,
        stepZeny: effectiveStep
      });
      const wantTransfer = prePlan.safeAmount;
      if (wantTransfer < minRequired) {
        job.hubState = 'skipped';
        job.progressText = '⏭️ ยอดพร้อมดึงหลังหัก Keep ไม่ถึง 100,000 Z';
        return {
          ok: false,
          skipped: true,
          reason: 'below_100k',
          error: 'ยอดพร้อมดึงหลังหัก Keep ไม่ถึง 100,000 Z',
          keepZeny: effectiveKeepZeny,
          pullZeny: 0,
          cashZeny: prePlan.liveFree,
          vaultZeny: prePlan.liveVault,
          charName: String(prep.name || prof.lastCharName || prof.name || '').trim()
        };
      }

      senderTradeBudgets.set(getSenderBudgetKey(job.tradeId, pid), {
        keepZeny: effectiveKeepZeny,
        pullStepZeny: effectiveStep,
        maxAllowedSpend: wantTransfer,
        spentSoFar: 0,
        createdAt: Date.now()
      });

      checkCancelled();
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'sender', lockedAt: Date.now() });
      job.subStep = 'withdraw_vault';
      job.hubState = 'preparing';
      job.progressText = '🏦 เบิกเงินจากคลังร่วมตามยอดที่ปลอดภัย...';
      const rawW = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationWithdrawForTrade ? window.__ncConsolidationWithdrawForTrade(${wantTransfer}, ${effectiveKeepZeny}, []) : { ok: false, error: 'no-withdraw-helper' }`,
        24000
      );
      const wRes = unpackEvalResult(rawW);
      if (!wRes || !wRes.ok) throw new Error(`เบิกเงินจากคลังร่วมไม่สำเร็จ: ${wRes?.error || 'unknown'}`);

      const postWFree = Math.max(0, Math.floor(Number(wRes.freeGold ?? prep.freeGold ?? 0)));
      const postWVault = Math.max(0, Math.floor(Number(wRes.vaultCoins ?? 0)));
      const postWPlan = computeLocalSafePull({
        freeGold: postWFree,
        vaultCoins: postWVault,
        totalCoins: wRes.totalCoins !== undefined ? wRes.totalCoins : (postWFree + postWVault),
        keepZeny: effectiveKeepZeny,
        requestedCoins: wantTransfer,
        stepZeny: effectiveStep
      });
      let finalPullZeny = floorToPullStep(Math.min(wantTransfer, postWFree, postWPlan.maxSafe), effectiveStep);
      if (finalPullZeny < minRequired) {
        job.hubState = 'skipped';
        job.progressText = '⏭️ ยอดพร้อมดึงหลังหัก Keep ไม่ถึง 100,000 Z';
        return {
          ok: false,
          skipped: true,
          reason: 'below_100k',
          error: 'ยอดพร้อมดึงหลังหัก Keep ไม่ถึง 100,000 Z',
          keepZeny: effectiveKeepZeny,
          pullZeny: 0,
          cashZeny: postWFree,
          vaultZeny: postWVault,
          charName: String(prep.name || prof.lastCharName || prof.name || '').trim()
        };
      }

      senderTradeBudgets.set(getSenderBudgetKey(job.tradeId, pid), {
        keepZeny: effectiveKeepZeny,
        pullStepZeny: effectiveStep,
        maxAllowedSpend: finalPullZeny,
        spentSoFar: 0,
        createdAt: Date.now()
      });

      checkCancelled();
      job.subStep = 'hub_move_channel';
      const mv = await runHubMoveToChannelLoop(prof, targetCh, {
        maxWaitMs,
        job,
        role: 'sender',
        isCancelled: () => Boolean(job.cancelled)
      });
      if (!mv || !mv.ok) {
        return { ok: false, error: mv?.error || `ย้ายไป CH ${targetCh} ไม่สำเร็จ` };
      }

      if (String(mv.map || '').toLowerCase() !== 'camp') {
        checkCancelled();
        lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'sender', lockedAt: Date.now() });
        job.subStep = 'warp_camp_confirm';
        job.hubState = 'warping_camp';
        job.progressText = `🏕️ ถึง CH ${targetCh} แล้ว · กำลังวาร์ปเข้า Camp...`;
        const rawPrep2 = await evalProfilePort(
          prof.debugPort,
          `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: false, claimMail: false, meetX, meetY, warpTimeoutMs: 28000 })}) : { ok: true }`,
          36000
        );
        const prep2 = unpackEvalResult(rawPrep2);
        if (prep2 && prep2.ok === false) {
          throw new Error(prep2.error || 'hub-sender-camp-warp-failed');
        }
      }

      checkCancelled();
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'sender', lockedAt: Date.now() });
      job.subStep = 'verify_balance';
      job.progressText = 'ตรวจสอบยอดพร้อมโอนล่าสุดที่ Camp...';
      const bal = await evalVerifyBalance(prof).catch(() => null);
      const liveFree = bal?.ok ? Math.max(0, Math.floor(Number(bal.freeGold || 0))) : postWFree;
      const liveVault = bal?.ok ? Math.max(0, Math.floor(Number(bal.vaultCoins || 0))) : postWVault;
      const finalPlan = computeLocalSafePull({
        freeGold: liveFree,
        vaultCoins: liveVault,
        totalCoins: bal?.ok ? bal.totalCoins : (liveFree + liveVault),
        keepZeny: effectiveKeepZeny,
        requestedCoins: finalPullZeny,
        stepZeny: effectiveStep
      });
      finalPullZeny = floorToPullStep(Math.min(finalPullZeny, liveFree, finalPlan.maxSafe), effectiveStep);
      const charName = String(bal?.charName || mv.charName || prep.name || prof.lastCharName || prof.name || '').trim();
      if (finalPullZeny < minRequired) {
        job.hubState = 'skipped';
        job.progressText = '⏭️ ยอดพร้อมดึงหลังหัก Keep ไม่ถึง 100,000 Z';
        return {
          ok: false,
          skipped: true,
          reason: 'below_100k',
          error: 'ยอดพร้อมดึงหลังหัก Keep ไม่ถึง 100,000 Z',
          keepZeny: effectiveKeepZeny,
          pullZeny: 0,
          cashZeny: liveFree,
          vaultZeny: liveVault,
          charName
        };
      }

      senderTradeBudgets.set(getSenderBudgetKey(job.tradeId, pid), {
        keepZeny: effectiveKeepZeny,
        pullStepZeny: effectiveStep,
        maxAllowedSpend: finalPullZeny,
        spentSoFar: 0,
        createdAt: Date.now()
      });

      const arrivedAt = Date.now();
      job.hubState = 'arrived_waiting';
      job.currentCh = targetCh;
      job.inLoginQueue = false;
      job.queuePos = 0;
      job.progressText = `⏳ ถึง Camp CH ${targetCh} แล้ว · รอคิวเดล`;
      return {
        ok: true,
        arrivedAt,
        currentCh: String(targetCh),
        channel: targetCh,
        map: 'camp',
        pullZeny: finalPullZeny,
        transferCoins: finalPullZeny,
        keepZeny: effectiveKeepZeny,
        cashZeny: liveFree,
        freeGold: liveFree,
        vaultZeny: liveVault,
        vaultCoins: liveVault,
        totalCoins: finalPlan.liveTotal,
        charName
      };
    }

    if (jobAction === 'prepare_receiver') {
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'receiver', lockedAt: Date.now() });
      const meetX = Number(params?.meetX) || 1616;
      const meetY = Number(params?.meetY) || 2627;
      job.subStep = 'warp_camp';
      job.progressText = 'วาร์ปตัวรับเข้าค่ายกลางป่า...';
      checkCancelled();
      const raw = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: true, claimMail: true, meetX, meetY, warpTimeoutMs: 28000 })}) : { ok: false, error: 'bot-too-old-reload-required' }`,
        38000
      );
      const prep = unpackEvalResult(raw);
      if (!prep || !prep.ok) throw new Error(prep?.error || 'prepare-receiver-failed');

      let curCh = Number(prep.channel) || 1;
      let movedChannel = false;
      const wantCh = Number(params?.targetChannel) || 0;
      if (wantCh > 0 && curCh !== wantCh) {
        job.subStep = 'move_channel';
        job.progressText = `กำลังย้ายตัวรับจาก CH ${curCh} ➜ CH ${wantCh}...`;
        let mv = null;
        for (let a = 0; a < 2; a++) {
          checkCancelled();
          const rawMv = await evalProfilePort(
            prof.debugPort,
            `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${wantCh}, 26000) : { ok: false, error: 'no-ch-helper' }`,
            34000
          ).catch(e => ({ ok: false, error: e.message }));
          mv = unpackEvalResult(rawMv);
          if (mv && mv.ok) break;
          const mvErrStr = String(mv?.error || '');
          if (mv?.blockedCooldown || mv?.blockedFull || /รออีก|คูลดาวน์|cooldown|cooling|เต็ม|full|ไม่มีแชนแนล/i.test(mvErrStr)) {
            break;
          }
          if (a === 0) await sleep(1200);
        }
        if (!mv || !mv.ok) {
          const mvErrStr = String(mv?.error || 'unknown');
          return {
            ok: false,
            channelMoveFailed: true,
            blockedCooldown: Boolean(mv?.blockedCooldown || /รออีก|คูลดาวน์|cooldown|cooling/i.test(mvErrStr)),
            blockedFull: Boolean(mv?.blockedFull || /เต็ม|full/i.test(mvErrStr)),
            cooldownLeftSec: Number(mv?.cooldownLeftSec || 0),
            channel: Number(mv?.channel || curCh) || curCh,
            error: `ย้ายตัวรับไป CH ${wantCh} ไม่สำเร็จ: ${mvErrStr}`
          };
        }
        curCh = Number(mv.channel) || wantCh;
        movedChannel = true;
      }

      checkCancelled();
      job.subStep = 'verify_balance';
      job.progressText = 'ตรวจสอบยอดเงินตั้งต้นตัวรับ...';
      const bal = await evalVerifyBalance(prof).catch(() => null);
      return {
        ok: true,
        charName: prep.name || bal?.charName || prof.lastCharName || prof.name,
        channel: curCh,
        movedChannel,
        freeGold: bal?.ok ? bal.freeGold : Number(prep.freeGold || 0),
        vaultCoins: bal?.ok ? bal.vaultCoins : Number(prep.vaultCoins || 0),
        totalCoins: bal?.ok ? bal.totalCoins : Number(prep.totalCoins ?? ((prep.freeGold || 0) + (prep.vaultCoins || 0)))
      };
    }

    if (jobAction === 'prepare_sender') {
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'sender', lockedAt: Date.now() });
      const meetX = Number(params?.meetX) || 1598;
      const meetY = Number(params?.meetY) || 2627;
      job.subStep = 'warp_camp';
      job.progressText = 'วาร์ปผู้ฝากขายเข้าค่ายกลางป่า...';
      checkCancelled();
      const raw = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: false, claimMail: true, meetX, meetY, warpTimeoutMs: 28000 })}) : { ok: false, error: 'bot-too-old-reload-required' }`,
        38000
      );
      const prep = unpackEvalResult(raw);
      if (!prep || !prep.ok) throw new Error(prep?.error || 'prepare-sender-failed');

      const effectiveKeepZeny = resolveEffectiveKeepZeny(pid, params?.keepZeny, 0);
      const effectiveStep = resolveEffectivePullStep(params?.pullStepZeny, null);
      const minRequired = effectiveStep >= PULL_STEP_ZENY ? PULL_STEP_ZENY : 1;
      const reqZeny = Math.max(0, Math.floor(Number(params?.requestedZeny || 0)));

      const prePlan = computeLocalSafePull({
        freeGold: prep.freeGold,
        vaultCoins: prep.vaultCoins,
        totalCoins: prep.totalCoins,
        keepZeny: effectiveKeepZeny,
        requestedCoins: reqZeny,
        stepZeny: effectiveStep
      });
      const wantTransfer = prePlan.safeAmount;
      if (wantTransfer < minRequired) {
        throw new Error(
          effectiveStep >= PULL_STEP_ZENY
            ? `ยอดพร้อมดึงหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z) ไม่ถึง 100,000 Z (มีรวม ${prePlan.liveTotal.toLocaleString()} Z · ขายได้ ${prePlan.rawMaxSafe.toLocaleString()} Z)`
            : `ยอดพร้อมโอนเป็น 0 g (มีรวม ${prePlan.liveTotal.toLocaleString()} g / เก็บติดตัว ${effectiveKeepZeny.toLocaleString()} g)`
        );
      }

      // Withdraw shortfall from Shared Vault if needed (NEVER draining below effectiveKeepZeny!)
      checkCancelled();
      job.subStep = 'withdraw_vault';
      job.progressText = 'ตรวจสอบ & เบิกเงินจากคลังร่วม...';
      const rawW = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationWithdrawForTrade ? window.__ncConsolidationWithdrawForTrade(${wantTransfer}, ${effectiveKeepZeny}, []) : { ok: false, error: 'no-withdraw-helper' }`,
        24000
      );
      const wRes = unpackEvalResult(rawW);
      if (!wRes || !wRes.ok) throw new Error(`เบิกเงินจากคลังร่วมไม่สำเร็จ: ${wRes?.error || 'unknown'}`);

      // CRITICAL POST-WITHDRAW RE-CLAMP: re-verify using live post-vault freeGold + vaultCoins so stale vault cache can NEVER drain Keep Gold!
      const postWFree = Math.max(0, Math.floor(Number(wRes.freeGold ?? prep.freeGold ?? 0)));
      const postWVault = Math.max(0, Math.floor(Number(wRes.vaultCoins ?? 0)));
      const postWPlan = computeLocalSafePull({
        freeGold: postWFree,
        vaultCoins: postWVault,
        totalCoins: wRes.totalCoins !== undefined ? wRes.totalCoins : (postWFree + postWVault),
        keepZeny: effectiveKeepZeny,
        requestedCoins: wantTransfer,
        stepZeny: effectiveStep
      });
      let finalTransferCoins = floorToPullStep(Math.min(wantTransfer, postWFree, postWPlan.maxSafe), effectiveStep);
      if (finalTransferCoins < minRequired) {
        throw new Error(
          effectiveStep >= PULL_STEP_ZENY
            ? `ยอดเงินหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z) ไม่พอหรือไม่ถึง 100,000 Z (มีรวม ${postWPlan.liveTotal.toLocaleString()} Z)`
            : `ยอดเงินหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z) ไม่พอ`
        );
      }

      // Move to Receiver's CH (do NOT retry on cooldown / full — fail fast so server can swap Receiver's CH!)
      let curCh = Number(prep.channel) || 1;
      let movedChannel = false;
      const targetCh = Number(params?.targetChannel) || 0;
      if (targetCh > 0 && curCh !== targetCh) {
        job.subStep = 'move_channel';
        job.progressText = `กำลังย้ายผู้ฝากขายจาก CH ${curCh} ➜ CH ${targetCh}...`;
        let mv = null;
        for (let a = 0; a < 2; a++) {
          checkCancelled();
          const rawMv = await evalProfilePort(
            prof.debugPort,
            `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${targetCh}, 26000) : { ok: false, error: 'no-ch-helper' }`,
            34000
          ).catch(e => ({ ok: false, error: e.message }));
          mv = unpackEvalResult(rawMv);
          if (mv && mv.ok) break;
          const mvErrStr = String(mv?.error || '');
          if (mv?.blockedCooldown || mv?.blockedFull || /รออีก|คูลดาวน์|cooldown|cooling|เต็ม|full|ไม่มีแชนแนล/i.test(mvErrStr)) {
            break;
          }
          if (a === 0) await sleep(1200);
        }
        if (!mv || !mv.ok) {
          const mvErrStr = String(mv?.error || 'unknown');
          senderTradeBudgets.set(getSenderBudgetKey(job.tradeId, pid), {
            keepZeny: effectiveKeepZeny,
            pullStepZeny: effectiveStep,
            maxAllowedSpend: finalTransferCoins,
            spentSoFar: 0,
            createdAt: Date.now()
          });
          return {
            ok: false,
            channelMoveFailed: true,
            blockedCooldown: Boolean(mv?.blockedCooldown || /รออีก|คูลดาวน์|cooldown|cooling/i.test(mvErrStr)),
            blockedFull: Boolean(mv?.blockedFull || /เต็ม|full/i.test(mvErrStr)),
            cooldownLeftSec: Number(mv?.cooldownLeftSec || 0),
            senderInCamp: true,
            senderChannel: Number(mv?.channel || curCh) || curCh,
            charName: prep.name || prof.lastCharName || prof.name,
            transferCoins: finalTransferCoins,
            keepZeny: effectiveKeepZeny,
            freeGold: postWFree,
            vaultCoins: postWVault,
            totalCoins: postWPlan.liveTotal,
            error: `ย้ายผู้ฝากขายมา CH ${targetCh} ไม่สำเร็จ: ${mvErrStr}`
          };
        }
        curCh = Number(mv.channel) || targetCh;
        movedChannel = true;
      }

      checkCancelled();
      job.subStep = 'verify_balance';
      job.progressText = 'ตรวจสอบยอดพร้อมโอนล่าสุด...';
      const bal = await evalVerifyBalance(prof).catch(() => null);
      const liveFree = bal?.ok ? Math.max(0, Math.floor(Number(bal.freeGold || 0))) : postWFree;
      const liveVault = bal?.ok ? Math.max(0, Math.floor(Number(bal.vaultCoins || 0))) : postWVault;
      const finalPlan = computeLocalSafePull({
        freeGold: liveFree,
        vaultCoins: liveVault,
        totalCoins: bal?.ok ? bal.totalCoins : (liveFree + liveVault),
        keepZeny: effectiveKeepZeny,
        requestedCoins: finalTransferCoins,
        stepZeny: effectiveStep
      });
      finalTransferCoins = floorToPullStep(Math.min(finalTransferCoins, liveFree, finalPlan.maxSafe), effectiveStep);
      if (finalTransferCoins < minRequired) {
        throw new Error(
          effectiveStep >= PULL_STEP_ZENY
            ? `ยอดเงินหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z) ไม่ถึง 100,000 Z`
            : `ยอดเงินหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z) ไม่พอ`
        );
      }
      senderTradeBudgets.set(getSenderBudgetKey(job.tradeId, pid), {
        keepZeny: effectiveKeepZeny,
        pullStepZeny: effectiveStep,
        maxAllowedSpend: finalTransferCoins,
        spentSoFar: 0,
        createdAt: Date.now()
      });
      return {
        ok: true,
        charName: prep.name || bal?.charName || prof.lastCharName || prof.name,
        channel: curCh,
        movedChannel,
        transferCoins: finalTransferCoins,
        keepZeny: effectiveKeepZeny,
        freeGold: liveFree,
        vaultCoins: liveVault,
        totalCoins: finalPlan.liveTotal
      };
    }

    if (jobAction === 'trade_receive') {
      checkCancelled();
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: lockedProfiles.get(pid)?.role || 'receiver', lockedAt: Date.now() });
      job.subStep = 'trade_receive';
      job.progressText = 'รอรับคำขอเทรด P2P ในค่าย...';
      const senderCharName = String(params?.senderCharName || '').trim();
      const timeoutMs = Math.min(48000, Math.max(15000, Number(params?.timeoutMs) || 42000));
      const raw = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationTradeReceive ? window.__ncConsolidationTradeReceive(${JSON.stringify(senderCharName)}, ${timeoutMs}) : { ok: false, error: 'no-recv-helper' }`,
        timeoutMs + 8000
      );
      return unpackEvalResult(raw);
    }

    if (jobAction === 'trade_send') {
      checkCancelled();
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: lockedProfiles.get(pid)?.role || 'sender', lockedAt: Date.now() });
      job.subStep = 'trade_send';
      job.progressText = 'กำลังตรวจสอบยอดเก็บติดตัวและส่งคำขอเทรด P2P...';
      const receiverCharName = String(params?.receiverCharName || '').trim();
      const requestedCoins = Math.max(0, Math.floor(Number(params?.transferCoins ?? params?.amount ?? 0)));
      const timeoutMs = Math.min(48000, Math.max(15000, Number(params?.timeoutMs) || 42000));
      const budget = senderTradeBudgets.get(getSenderBudgetKey(job.tradeId, pid)) || null;
      const effectiveKeepZeny = resolveEffectiveKeepZeny(pid, params?.keepZeny, budget?.keepZeny || 0);
      const effectiveStep = resolveEffectivePullStep(params?.pullStepZeny, budget?.pullStepZeny);
      const minRequired = effectiveStep >= PULL_STEP_ZENY ? PULL_STEP_ZENY : 1;

      const bal = await evalVerifyBalance(prof).catch(() => null);
      let safeTransferCoins = floorToPullStep(requestedCoins, effectiveStep);
      if (bal && bal.ok) {
        const sendPlan = computeLocalSafePull({
          freeGold: bal.freeGold,
          vaultCoins: bal.vaultCoins,
          totalCoins: bal.totalCoins,
          keepZeny: effectiveKeepZeny,
          requestedCoins: requestedCoins,
          stepZeny: effectiveStep,
          budgetCap: budget ? Math.max(0, budget.maxAllowedSpend - budget.spentSoFar) : null
        });
        safeTransferCoins = floorToPullStep(Math.min(sendPlan.safeAmount, bal.freeGold), effectiveStep);
      } else if (budget) {
        safeTransferCoins = floorToPullStep(Math.min(safeTransferCoins, Math.max(0, budget.maxAllowedSpend - budget.spentSoFar)), effectiveStep);
      }
      if (safeTransferCoins < minRequired) {
        return {
          ok: false,
          error: effectiveStep >= PULL_STEP_ZENY
            ? `ยอดเงินหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z) ไม่พอหรือไม่ถึงขั้นต่ำ 100,000 Z`
            : `ยอดเงินหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z) ไม่พอ`
        };
      }
      const raw = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationTradeSend ? window.__ncConsolidationTradeSend(${JSON.stringify(receiverCharName)}, ${safeTransferCoins}, [], ${effectiveKeepZeny}) : { ok: false, error: 'no-send-helper' }`,
        timeoutMs + 8000
      );
      return unpackEvalResult(raw);
    }

    if (jobAction === 'direct_confirm_xtrade') {
      checkCancelled();
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'sender', lockedAt: Date.now() });
      job.subStep = 'direct_confirm_xtrade';
      job.progressText = 'กำลังตรวจสอบยอดเก็บติดตัวและกดยืนยันเทรดตรงให้ลูกค้า...';
      const budget = senderTradeBudgets.get(getSenderBudgetKey(job.tradeId, pid)) || null;
      const effectiveKeepZeny = resolveEffectiveKeepZeny(pid, params?.keepZeny, budget?.keepZeny || 0);
      const effectiveStep = resolveEffectivePullStep(params?.pullStepZeny, budget?.pullStepZeny);
      const expectedCoins = Math.max(0, Math.floor(Number(params?.expectedCoins || 0)));
      const bal = await evalVerifyBalance(prof).catch(() => null);
      if (bal && bal.ok) {
        const confirmPlan = computeLocalSafePull({
          freeGold: bal.freeGold,
          vaultCoins: bal.vaultCoins,
          totalCoins: bal.totalCoins,
          keepZeny: effectiveKeepZeny,
          requestedCoins: 0,
          stepZeny: effectiveStep,
          budgetCap: budget ? budget.maxAllowedSpend : null
        });
        if (expectedCoins <= 0 || expectedCoins > confirmPlan.maxSafe || (effectiveStep >= PULL_STEP_ZENY && expectedCoins % effectiveStep !== 0)) {
          return {
            ok: false,
            error: `บล็อกยืนยันเทรดตรง: ยอด ${expectedCoins.toLocaleString()} Z เกินยอดปลอดภัยหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z · สูงสุด ${confirmPlan.maxSafe.toLocaleString()} Z)`
          };
        }
      }
      return await evalDirectConfirmXTrade(prof, {
        xtradeId: String(params?.xtradeId || ''),
        expectedPartnerName: String(params?.expectedPartnerName || ''),
        expectedCoins,
        timeoutMs: Number(params?.timeoutMs || 45000)
      });
    }

    const markClientConsolidatingLock = async (isReceiver) => {
      try {
        await evalProfilePort(
          prof.debugPort,
          `(() => {
            try {
              window.__ncConsolidationRunSeq = (Number(window.__ncConsolidationRunSeq || 0) + 1);
              window.__isConsolidating = true;
              window.__consolidationPending = false;
              window.__consolidationReceiverMode = ${isReceiver ? 'true' : 'false'};
              window.__consolidatingStartedAt = Date.now();
              window.__consolidatingHeartbeatAt = Date.now();
              if (window.__isBotRunning && typeof window.stopMasterBot === 'function') window.stopMasterBot();
              if (window.NC?.Auto?.on) window.NC.Auto.stop?.(window.NC.game, 'ตลาดกลาง');
              if (window.NC?.Travel?.on) window.NC.Travel.stop?.('');
            } catch (_) {}
            return true;
          })()`,
          5000
        );
      } catch (_) {}
    };

    if (jobAction === 'cmarket_prepare_receiver') {
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'receiver', lockedAt: Date.now() });
      job.subStep = 'cmarket_prepare_receiver';
      job.progressText = 'วาร์ปตัวรับเข้าค่าย & เดินไปลุงโกโก้ (ไม่ต้องย้าย CH)...';
      checkCancelled();
      await markClientConsolidatingLock(true);
      const nearRes = await marketHelpers.moveClientNearCoco(prof);
      if (!nearRes || !nearRes.ok) {
        throw new Error(nearRes?.error || 'ตัวรับเดินไปลุงโกโก้ไม่สำเร็จ');
      }
      await marketHelpers.claimReceiverMail(prof).catch(() => {});
      const info = await marketHelpers.inspectClientMarketReady(prof, Array.isArray(params?.trackedUids) ? params.trackedUids : []);
      if (!info || !info.ok) {
        throw new Error(info?.error || 'ตัวรับไม่พร้อมใช้งานตลาดกลาง');
      }
      const bal = await evalVerifyBalance(prof).catch(() => null);
      const freeGold = Number(bal?.ok ? bal.freeGold : info.freeGold || 0);
      const vaultCoins = Number(bal?.ok ? bal.vaultCoins : info.vaultCoins || 0);
      return {
        ok: true,
        charName: info.charName || bal?.charName || prof.lastCharName || prof.name,
        channel: Number(bal?.channel || 1),
        mapId: info.mapId || 'camp',
        isPrem: Boolean(info.isPrem),
        taxPct: Number(info.taxPct || (info.isPrem ? 10 : 15)),
        depositPct: Number(info.depositPct || 2),
        freeGold,
        vaultCoins,
        totalCoins: freeGold + vaultCoins,
        freeSlots: Number(info.freeSlots || 0),
        openSlotCount: Number(info.openSlotCount || 0),
        maxSlots: Number(info.maxSlots || 3),
        spareWeaponsCount: Array.isArray(info.spareWeapons) ? info.spareWeapons.length : 0
      };
    }

    if (jobAction === 'cmarket_prepare_sender') {
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'sender', lockedAt: Date.now() });
      job.subStep = 'cmarket_prepare_sender';
      job.progressText = 'วาร์ปผู้ส่งเข้าค่าย, เบิกคลัง & เตรียมซื้อผ่านตลาดกลาง...';
      checkCancelled();
      await markClientConsolidatingLock(false);
      const nearRes = await marketHelpers.moveClientNearCoco(prof);
      if (!nearRes || !nearRes.ok) {
        throw new Error(nearRes?.error || 'ผู้ส่งเดินไปลุงโกโก้ไม่สำเร็จ');
      }
      await marketHelpers.claimReceiverMail(prof).catch(() => {});
      const bal0 = await evalVerifyBalance(prof);
      if (!bal0 || !bal0.ok) {
        throw new Error(bal0?.error || 'ตรวจสอบยอดเงินผู้ส่งไม่สำเร็จ');
      }
      const effectiveKeepZeny = resolveEffectiveKeepZeny(pid, params?.keepZeny, 0);
      const effectiveStep = resolveEffectivePullStep(params?.pullStepZeny, null);
      const minRequired = effectiveStep >= PULL_STEP_ZENY ? PULL_STEP_ZENY : 500;
      const reqZeny = Math.max(0, Math.floor(Number(params?.requestedZeny || 0)));

      const prePlan = computeLocalSafePull({
        freeGold: bal0.freeGold,
        vaultCoins: bal0.vaultCoins,
        totalCoins: bal0.totalCoins,
        keepZeny: effectiveKeepZeny,
        requestedCoins: reqZeny,
        stepZeny: effectiveStep
      });
      const wantTransfer = prePlan.safeAmount;
      if (wantTransfer < minRequired) {
        throw new Error(
          effectiveStep >= PULL_STEP_ZENY
            ? `ยอดพร้อมดึงผ่านตลาดกลางหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z) ไม่ถึง 100,000 Z (มีรวม ${prePlan.liveTotal.toLocaleString()} Z)`
            : `ยอดพร้อมโอนเป็น 0 g (มีรวม ${prePlan.liveTotal.toLocaleString()} g / เก็บติดตัว ${effectiveKeepZeny.toLocaleString()} g)`
        );
      }

      checkCancelled();
      job.progressText = 'เบิกเงินจากคลังร่วมเพื่อซื้อผ่านตลาดกลาง...';
      const rawW = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationWithdrawForTrade ? window.__ncConsolidationWithdrawForTrade(${wantTransfer}, ${effectiveKeepZeny}, []) : null`,
        24000
      ).catch(() => null);
      const wRes = rawW ? unpackEvalResult(rawW) : null;
      const needVaultAmt = Math.max(0, wantTransfer + Math.min(effectiveKeepZeny, 10000) - Number(bal0.freeGold || 0));
      if (needVaultAmt > 0 && (!wRes || wRes.ok === false)) {
        const safeWithdrawAmt = Math.min(Math.max(0, Number(bal0.vaultCoins || 0)), needVaultAmt);
        if (safeWithdrawAmt > 0) {
          await evalProfilePort(
            prof.debugPort,
            `(async () => {
              const W = window.NC?.OnlineWorld;
              if (!W || !W.ready) return false;
              W.send({ action: 'vault', kind: 'open' });
              await new Promise(r => setTimeout(r, 650));
              W.send({ action: 'vault', kind: 'coinsOut', coins: ${safeWithdrawAmt} });
              await new Promise(r => setTimeout(r, 750));
              W.send({ action: 'vault', kind: 'close' });
              return true;
            })()`,
            9000
          ).catch(() => {});
        }
      }

      const info = await marketHelpers.inspectClientMarketReady(prof);
      if (!info || !info.ok) {
        throw new Error(info?.error || 'ผู้ส่งไม่พร้อมใช้งานตลาดกลาง');
      }
      const bal = await evalVerifyBalance(prof).catch(() => null);
      const freeGold = Math.max(0, Math.floor(Number(bal?.ok ? bal.freeGold : info.freeGold || 0)));
      const vaultCoins = Math.max(0, Math.floor(Number(bal?.ok ? bal.vaultCoins : info.vaultCoins || 0)));
      const postPlan = computeLocalSafePull({
        freeGold,
        vaultCoins,
        totalCoins: freeGold + vaultCoins,
        keepZeny: effectiveKeepZeny,
        requestedCoins: wantTransfer,
        stepZeny: effectiveStep
      });
      const finalTransferCoins = floorToPullStep(Math.min(wantTransfer, freeGold, postPlan.maxSafe), effectiveStep);
      if (finalTransferCoins < minRequired) {
        throw new Error(
          effectiveStep >= PULL_STEP_ZENY
            ? `ยอดพร้อมส่งผ่านตลาดกลางหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z) ไม่ถึง 100,000 Z (${finalTransferCoins.toLocaleString()} g)`
            : `ยอดพร้อมส่งผ่านตลาดกลางต่ำกว่า 500 g (${finalTransferCoins.toLocaleString()} g)`
        );
      }
      senderTradeBudgets.set(getSenderBudgetKey(job.tradeId, pid), {
        keepZeny: effectiveKeepZeny,
        pullStepZeny: effectiveStep,
        maxAllowedSpend: finalTransferCoins,
        spentSoFar: 0,
        createdAt: Date.now()
      });
      return {
        ok: true,
        charName: info.charName || bal?.charName || prof.lastCharName || prof.name,
        channel: Number(bal?.channel || bal0.channel || 1),
        transferCoins: finalTransferCoins,
        keepZeny: effectiveKeepZeny,
        freeGold,
        vaultCoins,
        totalCoins: freeGold + vaultCoins,
        overLeft: info.overLeft,
        isPrem: Boolean(info.isPrem)
      };
    }

    if (jobAction === 'cmarket_receiver_list') {
      checkCancelled();
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'receiver', lockedAt: Date.now() });
      job.subStep = 'cmarket_receiver_list';
      job.progressText = 'ตัวรับเตรียมไอเทม & ตั้งขายบนตลาดกลาง...';
      const nearRes = await marketHelpers.moveClientNearCoco(prof);
      if (!nearRes || !nearRes.ok) {
        return { ok: false, error: nearRes?.error || 'ตัวรับเดินไปลุงโกโก้ไม่สำเร็จ' };
      }

      const trackedUids = Array.isArray(params?.trackedUids) ? params.trackedUids.map(Number).filter(Boolean) : [];
      const protectedIds = Array.isArray(params?.protectedListingIds) ? params.protectedListingIds.map(String) : [];
      let recInfo = await marketHelpers.inspectClientMarketReady(prof, trackedUids);
      if (!recInfo || !recInfo.ok) {
        return { ok: false, error: recInfo?.error || 'ตัวรับไม่พร้อมตลาดกลาง' };
      }

      if (recInfo.freeSlots <= 0) {
        const freeRes = await marketHelpers.ensureReceiverFreeMarketSlot(prof, protectedIds);
        if (!freeRes || !freeRes.ok || !(freeRes.freeSlots > 0)) {
          return { ok: false, error: `ช่องตลาดกลางของ ${recInfo.charName || 'ตัวรับ'} เต็มและไม่สามารถเคลียร์ได้: ${freeRes?.error || ''}` };
        }
        const reInfo = await marketHelpers.inspectClientMarketReady(prof, trackedUids);
        if (reInfo && reInfo.ok) recInfo = reInfo;
      }

      let weapon = (Array.isArray(recInfo.spareWeapons) && recInfo.spareWeapons.length > 0) ? recInfo.spareWeapons[0] : null;
      let weaponBuyCost = 0;

      if (!weapon) {
        if (recInfo.isPrem && recInfo.freeGold < 9000 && recInfo.vaultCoins > 0) {
          const needW = Math.min(recInfo.vaultCoins, 10000);
          await evalProfilePort(
            prof.debugPort,
            `(async () => {
              const W = window.NC?.OnlineWorld;
              if (!W || !W.ready) return false;
              W.send({ action: 'vault', kind: 'open' });
              await new Promise(r => setTimeout(r, 650));
              W.send({ action: 'vault', kind: 'coinsOut', coins: ${needW} });
              await new Promise(r => setTimeout(r, 750));
              W.send({ action: 'vault', kind: 'close' });
              return true;
            })()`,
            9000
          ).catch(() => {});
          const reAfterVault = await marketHelpers.inspectClientMarketReady(prof, trackedUids);
          if (reAfterVault && reAfterVault.ok) recInfo = reAfterVault;
        }

        const maxWeaponBuyPrice = Math.min(Number(params?.maxWeaponBuyPrice) || 8000, Math.max(0, Number(recInfo.freeGold || 0) - 500));
        if (maxWeaponBuyPrice < 300) {
          return { ok: false, error: `${recInfo.charName || 'ตัวรับ'} ไม่มีอาวุธว่างในตัว และเงินไม่พอซื้ออาวุธตลาด (${Number(recInfo.freeGold || 0).toLocaleString()} g)` };
        }

        const excludeSellers = new Set((Array.isArray(params?.excludeSellers) ? params.excludeSellers : []).map(s => String(s || '').trim().toLowerCase()).filter(Boolean));
        const queries = [
          { k: 'item', slot: 'weapon', lv0: 30, sort: 'price', page: 0, p1: maxWeaponBuyPrice },
          { k: 'item', slot: 'weapon', sort: 'price', page: 0, p1: maxWeaponBuyPrice }
        ];
        let bestW = null;
        for (const q of queries) {
          checkCancelled();
          const sr = await marketHelpers.searchClientMarket(prof, q);
          if (!sr.ok || !Array.isArray(sr.list) || sr.list.length === 0) continue;
          const valid = sr.list.filter(l =>
            l && l.id && !l.mine && l.buyOk &&
            l.slot === 'weapon' &&
            !excludeSellers.has(String(l.seller || '').trim().toLowerCase()) &&
            l.price >= 50 && l.price <= maxWeaponBuyPrice
          );
          if (valid.length > 0) {
            valid.sort((a, b) => {
              const scoreA = (a.lv * 3.2) + (Math.min(a.refPrice, 15000) / 140) - (a.price / 240);
              const scoreB = (b.lv * 3.2) + (Math.min(b.refPrice, 15000) / 140) - (b.price / 240);
              return scoreB - scoreA;
            });
            bestW = valid[0];
            break;
          }
          await sleep(280);
        }
        if (!bestW) {
          return { ok: false, error: `ไม่พบอาวุธราคา ≤ ${maxWeaponBuyPrice.toLocaleString()} g ในตลาดให้ตัวรับใช้ตั้งขายดึงเงิน` };
        }
        job.progressText = `ซื้ออาวุธ "${bestW.name}" (${Number(bestW.price).toLocaleString()} g) เตรียมตั้งขาย...`;
        const wBuy = await marketHelpers.buyClientMarketListing(prof, bestW.id, 1, true);
        if (!wBuy.ok || !wBuy.newWeapon) {
          return { ok: false, error: `ตัวรับซื้ออาวุธเตรียมส่งต่อไม่สำเร็จ: ${wBuy?.error || 'unknown'}` };
        }
        weapon = wBuy.newWeapon;
        weaponBuyCost = Number(wBuy.spent || 0);
        if (weapon.u) trackedUids.push(Number(weapon.u));
        const reAfterBuy = await marketHelpers.inspectClientMarketReady(prof, trackedUids);
        if (reAfterBuy && reAfterBuy.ok) recInfo = reAfterBuy;
        await sleep(300);
      }

      const plan = computeMarketTransferPlan({
        targetTransferCoins: Number(params?.targetTransferCoins || 0),
        receiverInfo: recInfo,
        senderInfo: params?.senderInfo || {},
        weapon,
        maxTranches: Math.max(1, Math.min(10, Number(params?.maxTranchesRemaining || 8))),
        stepZeny: Math.max(0, Math.floor(Number(params?.stepZeny || 0)))
      });
      if (!plan.ok || !plan.listPrice) {
        return { ok: false, error: plan.reason || 'คำนวณราคาตลาดกลางไม่สำเร็จ' };
      }

      job.progressText = `วางขาย "${weapon.name}" ราคา ${plan.listPrice.toLocaleString()} g...`;
      const listRes = await marketHelpers.listReceiverWeapon(prof, weapon, plan.listPrice, protectedIds, true);
      if (!listRes || !listRes.ok || !listRes.listingId) {
        return { ok: false, error: listRes?.error || 'ตัวรับวางขายอาวุธบนตลาดกลางไม่สำเร็จ' };
      }
      return {
        ok: true,
        listingId: String(listRes.listingId),
        itemId: String(weapon.id),
        itemName: String(weapon.name || weapon.id),
        weaponUid: Number(weapon.u || 0),
        listPrice: plan.listPrice,
        estTax: plan.estTax,
        estNet: plan.estNet,
        taxPct: plan.taxPct,
        deposit: Number(listRes.deposit || plan.estDeposit || 0),
        weaponBuyCost,
        multiTranche: Boolean(plan.multiTranche),
        remainingUnplanned: Number(plan.remainingUnplanned || 0)
      };
    }

    if (jobAction === 'cmarket_sender_buy') {
      checkCancelled();
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'sender', lockedAt: Date.now() });
      job.subStep = 'cmarket_sender_buy';
      const listingId = String(params?.listingId || '').trim();
      const itemId = String(params?.itemId || '').trim();
      const expectedPrice = Math.max(0, Math.floor(Number(params?.expectedPrice || 0)));
      job.progressText = `กำลังตรวจสอบเก็บติดตัว & ซื้อรายการตลาด (${expectedPrice.toLocaleString()} g)...`;
      await sleep(450);
      checkCancelled();

      let matchedPrice = 0;
      if (itemId) {
        const browseRes = await marketHelpers.searchClientMarket(prof, { k: 'item', ids: [itemId], sort: 'price', page: 0 });
        await sleep(350);
        const matched = (browseRes.list || []).find(l => String(l.id) === listingId);
        if (matched && matched.buyOk === false) {
          return { ok: false, error: 'ระบบเกมบล็อกการซื้อรายการตลาดนี้' };
        }
        if (matched && Number(matched.price || 0) > 0) {
          matchedPrice = Math.floor(Number(matched.price));
        }
      }

      // LOCAL HOLDER DEFENSE-IN-DEPTH: Verify live balance & Keep Gold & 100k step cap BEFORE clicking Buy!
      const budgetKey = getSenderBudgetKey(job.tradeId, pid);
      const budget = senderTradeBudgets.get(budgetKey) || null;
      const effectiveKeepZeny = resolveEffectiveKeepZeny(pid, params?.keepZeny, budget?.keepZeny || 0);
      const effectiveStep = resolveEffectivePullStep(params?.pullStepZeny, budget?.pullStepZeny);
      const buyPrice = Math.max(expectedPrice, matchedPrice);
      const bal = await evalVerifyBalance(prof).catch(() => null);
      if (bal && bal.ok) {
        const liveFree = Math.max(0, Math.floor(Number(bal.freeGold || 0)));
        const liveVault = Math.max(0, Math.floor(Number(bal.vaultCoins || 0)));
        const liveTotal = liveFree + liveVault;
        const liveMaxSafeByKeep = Math.max(0, liveTotal - effectiveKeepZeny);
        const spentSoFar = Math.max(0, Math.floor(Number(budget?.spentSoFar || params?.spentSoFar || 0)));
        let remainingTradeCap = budget
          ? Math.max(0, budget.maxAllowedSpend - spentSoFar)
          : floorToPullStep(liveMaxSafeByKeep, effectiveStep);
        if (Number(params?.maxAllowedSpend || 0) > 0) {
          const cmdCap = floorToPullStep(Number(params.maxAllowedSpend), effectiveStep);
          remainingTradeCap = Math.min(remainingTradeCap, Math.max(0, cmdCap - spentSoFar));
        }
        if (buyPrice <= 0) {
          return { ok: false, error: 'บล็อกการซื้อตลาดกลาง: ไม่ทราบราคาสินค้าที่ชัดเจน' };
        }
        if (buyPrice > liveMaxSafeByKeep) {
          return {
            ok: false,
            error: `ยอดเงินหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z) ไม่พอซื้อรายการ ${buyPrice.toLocaleString()} Z (สูงสุด ${liveMaxSafeByKeep.toLocaleString()} Z)`
          };
        }
        if (buyPrice > remainingTradeCap) {
          return {
            ok: false,
            error: `บล็อกการซื้อตลาดกลาง: ราคา ${buyPrice.toLocaleString()} Z เกินเพดานที่อนุญาต (${remainingTradeCap.toLocaleString()} Z · เฉพาะหลักแสน/หลักล้าน)`
          };
        }
        if (buyPrice > liveFree) {
          return {
            ok: false,
            error: `เงินติดตัว (${liveFree.toLocaleString()} Z) ไม่พอซื้อรายการ ${buyPrice.toLocaleString()} Z`
          };
        }
        if (
          effectiveStep >= PULL_STEP_ZENY &&
          spentSoFar === 0 &&
          buyPrice < 9999999 &&
          remainingTradeCap <= 9999999 &&
          (buyPrice % effectiveStep !== 0)
        ) {
          return {
            ok: false,
            error: `บล็อกการซื้อตลาดกลาง: ราคา ${buyPrice.toLocaleString()} Z ไม่ใช่หลักแสน/หลักล้าน (ทีละ 100,000 Z)`
          };
        }
      }

      const buyRes = await marketHelpers.buyClientMarketListing(prof, listingId, 1, true);
      if (buyRes.ok && buyRes.spent > 0 && budget) {
        budget.spentSoFar = Math.max(0, Number(budget.spentSoFar || 0)) + Math.floor(Number(buyRes.spent || 0));
      }
      return {
        ok: Boolean(buyRes.ok && buyRes.spent > 0),
        spent: Number(buyRes.spent || 0),
        beforeGold: Number(buyRes.beforeGold || 0),
        afterGold: Number(buyRes.afterGold || 0),
        error: buyRes.error || ''
      };
    }

    throw new Error('Unknown actor jobAction: ' + jobAction);
  }

  async function handleTradeActor(payload = {}) {
    pruneOldJobs();
    const action = String(payload?.action || '').trim();
    const tradeId = String(payload?.tradeId || '').trim();

    if (action === 'preflight') {
      if (typeof isLocalConsolidating === 'function' && isLocalConsolidating()) {
        return { ok: false, error: 'เครื่องนี้กำลังรันระบบรวมเงินอยู่ กรุณารอให้เสร็จก่อน' };
      }
      const found = findOnlineProfile(payload?.profileId);
      if (!found.ok) return found;
      const pid = String(found.profile.id);
      const curLock = lockedProfiles.get(pid);
      if (curLock && curLock.tradeId !== tradeId) {
        return { ok: false, error: 'ตัวละครนี้กำลังอยู่ในคิวเทรดฝากขายอื่นอยู่' };
      }
      const canAutoClearStaleConsolidating = Boolean(!curLock && !(typeof isLocalConsolidating === 'function' && isLocalConsolidating()));
      return await evalPreflightOnProfile(found.profile, {
        canAutoClearStaleConsolidating,
        allowLobby: Boolean(payload?.allowLobby)
      });
    }

    if (action === 'start_job') {
      const jobAction = String(payload?.jobAction || '').trim();
      const params = (payload?.params && typeof payload.params === 'object') ? payload.params : {};
      const jobId = 'smj_' + crypto.randomUUID().replace(/-/g, '').slice(0, 14);
      const job = {
        jobId,
        tradeId,
        action: jobAction,
        profileId: String(params.profileId || ''),
        status: 'running',
        subStep: '',
        progressText: '',
        hubState: '',
        inLoginQueue: false,
        queuePos: 0,
        currentCh: null,
        result: null,
        error: '',
        cancelled: false,
        startedAt: Date.now(),
        finishedAt: 0
      };
      activeJobs.set(jobId, job);
      (async () => {
        try {
          const res = await executeActorJob(jobAction, params, job);
          if (res && res.ok) {
            job.status = 'done';
            job.result = res;
          } else {
            job.status = 'error';
            job.result = res || { ok: false };
            job.error = String(res?.error || 'actor-step-failed');
          }
        } catch (e) {
          job.status = 'error';
          job.error = String(e?.message || e);
          job.result = { ok: false, error: job.error };
        } finally {
          job.finishedAt = Date.now();
        }
      })();
      return { ok: true, jobId };
    }

    if (action === 'poll_job') {
      const j = activeJobs.get(String(payload?.jobId || '').trim());
      if (!j) return { ok: false, status: 'error', error: 'JOB_NOT_FOUND' };
      if (j.status === 'running' && j.profileId) {
        const curLock = lockedProfiles.get(j.profileId);
        if (curLock && (!j.tradeId || curLock.tradeId === j.tradeId)) {
          curLock.lockedAt = Date.now();
        }
      }
      return {
        ok: true,
        status: j.status,
        subStep: j.subStep || '',
        progressText: j.progressText || '',
        hubState: j.hubState || '',
        inLoginQueue: Boolean(j.inLoginQueue),
        queuePos: Number(j.queuePos || 0) || 0,
        currentCh: j.currentCh ?? null,
        result: j.result,
        error: j.error
      };
    }

    if (action === 'hub_receiver_keepalive') {
      const found = findOnlineProfile(payload?.profileId);
      if (!found.ok) return { ok: false, error: found.error };
      const pid = String(found.profile.id);
      const curLock = lockedProfiles.get(pid);
      if (curLock) {
        curLock.lockedAt = Date.now();
      } else {
        lockedProfiles.set(pid, { tradeId, role: 'receiver', lockedAt: Date.now() });
      }
      const raw = await evalProfilePort(
        found.profile.debugPort,
        `(() => {
          try {
            window.__consolidatingHeartbeatAt = Date.now();
            const NC = window.NC;
            const G = NC?.game;
            const p = G?.player;
            const entered = NC?.OnlineLobby?.entered !== false;
            const inGame = Boolean(G && p && entered && NC?.Online?.on !== false);
            const currentCh = String((typeof window.getCurrentChannel === 'function' ? window.getCurrentChannel() : '') || NC?.OnlineChannels?.current?.() || NC?.Online?.snap?.channelId || NC?.Online?.channelId || NC?.Online?.channel || '').trim();
            const map = String(G?.mapId || G?.map?.id || G?.currentMap || '').trim();
            return { ok: true, currentCh, map, inGame };
          } catch (e) {
            return { ok: false, error: String(e?.message || e) };
          }
        })()`,
        4000
      ).catch(e => ({ ok: false, error: e?.message || 'keepalive-err' }));
      return unpackEvalResult(raw);
    }

    if (action === 'cancel_job') {
      const j = activeJobs.get(String(payload?.jobId || '').trim());
      if (j) {
        j.cancelled = true;
        const found = j.profileId ? findOnlineProfile(j.profileId) : null;
        if (found && found.ok) {
          evalProfilePort(
            found.profile.debugPort,
            `(() => { try { window.__ncConsolidationAbortRunId = Math.max(Number(window.__ncConsolidationAbortRunId || 0), Number(window.__ncConsolidationRunSeq || 0)); window.NC?.Travel?.stop?.(''); } catch (_) {} return true; })()`,
            3000
          ).catch(() => {});
        }
      }
      return { ok: true };
    }

    if (action === 'verify_balance') {
      const found = findOnlineProfile(payload?.profileId);
      if (!found.ok) return found;
      return await evalVerifyBalance(found.profile);
    }

    if (action === 'direct_scan_and_offer') {
      const found = findOnlineProfile(payload?.profileId);
      if (!found.ok) return { ok: false, fatal: true, error: found.error };
      const dPid = String(found.profile.id);
      lockedProfiles.set(dPid, { tradeId, role: 'sender', lockedAt: Date.now() });
      const budget = senderTradeBudgets.get(getSenderBudgetKey(tradeId, dPid)) || null;
      const effectiveKeepZeny = resolveEffectiveKeepZeny(dPid, payload?.keepZeny, budget?.keepZeny || 0);
      const effectiveStep = resolveEffectivePullStep(payload?.pullStepZeny, budget?.pullStepZeny);
      const minRequired = effectiveStep >= PULL_STEP_ZENY ? PULL_STEP_ZENY : 1;
      const reqCoins = Math.max(0, Math.floor(Number(payload?.transferCoins || 0)));
      let safeCoins = floorToPullStep(reqCoins, effectiveStep);
      const bal = await evalVerifyBalance(found.profile).catch(() => null);
      if (bal && bal.ok) {
        const plan = computeLocalSafePull({
          freeGold: bal.freeGold,
          vaultCoins: bal.vaultCoins,
          totalCoins: bal.totalCoins,
          keepZeny: effectiveKeepZeny,
          requestedCoins: reqCoins,
          stepZeny: effectiveStep,
          budgetCap: budget ? budget.maxAllowedSpend : null
        });
        safeCoins = floorToPullStep(Math.min(plan.safeAmount, bal.freeGold), effectiveStep);
      } else if (budget) {
        safeCoins = floorToPullStep(Math.min(safeCoins, budget.maxAllowedSpend), effectiveStep);
      }
      if (safeCoins < minRequired) {
        return {
          ok: false,
          fatal: true,
          error: `ยอดเงินหลังหักเก็บติดตัว (Keep ${effectiveKeepZeny.toLocaleString()} Z) ไม่พอหรือไม่ถึงขั้นต่ำ 100,000 Z`
        };
      }
      return await evalDirectScanAndOffer(found.profile, {
        customerCharName: String(payload?.customerCharName || '').trim(),
        transferCoins: safeCoins,
        targetChannel: Number(payload?.targetChannel || 0)
      });
    }

    if (action === 'direct_poll_xtrade') {
      const found = findOnlineProfile(payload?.profileId);
      if (!found.ok) return { ok: false, error: found.error };
      lockedProfiles.set(String(found.profile.id), { tradeId, role: 'sender', lockedAt: Date.now() });
      return await evalDirectPollXTrade(found.profile, {
        xtradeId: String(payload?.xtradeId || ''),
        expectedCoins: Math.max(0, Math.floor(Number(payload?.expectedCoins || 0))),
        wantScreenshot: Boolean(payload?.wantScreenshot)
      });
    }

    if (action === 'direct_cancel_xtrade') {
      const found = findOnlineProfile(payload?.profileId);
      if (!found.ok) return { ok: true };
      return await evalDirectCancelXTrade(found.profile, {
        xtradeId: String(payload?.xtradeId || '')
      });
    }

    if (action === 'cmarket_receiver_claim') {
      const found = findOnlineProfile(payload?.profileId);
      if (!found.ok) return { ok: false, error: found.error };
      lockedProfiles.set(String(found.profile.id), { tradeId, role: 'receiver', lockedAt: Date.now() });
      const claimRes = await marketHelpers.claimReceiverMail(found.profile).catch(e => ({ ok: false, error: e?.message || 'claim-failed' }));
      const bal = await evalVerifyBalance(found.profile).catch(() => null);
      return {
        ok: Boolean(claimRes?.ok),
        deltaCoins: Number(claimRes?.deltaCoins || 0),
        freeGold: bal?.ok ? bal.freeGold : Number(claimRes?.coinsAfter || 0),
        vaultCoins: bal?.ok ? bal.vaultCoins : 0,
        totalCoins: bal?.ok ? bal.totalCoins : Number(claimRes?.coinsAfter || 0),
        error: claimRes?.error || ''
      };
    }

    if (action === 'cmarket_receiver_unlist') {
      const found = findOnlineProfile(payload?.profileId);
      if (!found.ok) return { ok: false, error: found.error };
      const res = await marketHelpers.unlistReceiverListing(found.profile, String(payload?.listingId || '')).catch(e => ({ ok: false, error: e?.message || 'unlist-failed' }));
      return { ok: Boolean(res?.ok), error: res?.error || '' };
    }

    if (action === 'finish') {
      const pid = String(payload?.profileId || '').trim();
      if (pid) {
        senderTradeBudgets.delete(getSenderBudgetKey(tradeId, pid));
      }
      // Cancel any running local actor jobs for this trade/profile immediately so CDP lock drains fast
      for (const j of activeJobs.values()) {
        if (j && j.status === 'running' && ((tradeId && j.tradeId === tradeId) || (pid && j.profileId === pid))) {
          j.cancelled = true;
        }
      }
      const found = findOnlineProfile(pid);
      let finishConfirmed = false;
      let finishOptsSaved = null;
      try {
        if (found.ok) {
          const prof = found.profile;
          const occupied = (typeof getOccupiedChannelsForServer === 'function' && payload?.lobbyWaitAfterTrade)
            ? getOccupiedChannelsForServer(prof, prof.id)
            : [];
          const avoidChs = Array.from(new Set([Number(payload?.consolidatedOnChannel) || 0, ...(occupied || [])].map(Number).filter(n => Number.isInteger(n) && n > 0)));
          const finishOpts = {
            depositToVault: Boolean(payload?.depositToVault),
            keepOnHand: Number(payload?.keepOnHand) || 2000,
            resumeBot: Boolean(payload?.resumeBot),
            lobbyWaitAfterTrade: Boolean(payload?.lobbyWaitAfterTrade),
            lobbyWaitMs: 306000,
            movedFromChannel: Number(payload?.movedFromChannel) || null,
            consolidatedOnChannel: Number(payload?.consolidatedOnChannel) || null,
            avoidChannels: avoidChs,
            waitReturnToFarm: !payload?.lobbyWaitAfterTrade && Boolean(payload?.resumeBot),
            returnTimeoutMs: 12000
          };
          finishOptsSaved = finishOpts;
          // Best-effort instant signal to abort ONLY any currently running sequence before finish eval
          try {
            await evalProfilePort(
              prof.debugPort,
              `(() => { try { window.__ncConsolidationAbortRunId = Math.max(Number(window.__ncConsolidationAbortRunId || 0), Number(window.__ncConsolidationRunSeq || 0)); try { window.__ncHubClearTargetGuard?.(); } catch (_) {} } catch (_) {} return true; })()`,
              2500
            ).catch(() => {});
          } catch (_) {}
          for (let attempt = 0; attempt < 3; attempt++) {
            const rawFin = await evalProfilePort(
              prof.debugPort,
              `window.__ncConsolidationFinish ? window.__ncConsolidationFinish(${JSON.stringify(finishOpts)}) : { ok: true }`,
              12000
            ).catch(e => ({ success: false, error: e?.message || 'finish-eval-failed' }));
            const fin = unpackEvalResult(rawFin);
            if (fin && fin.ok !== false && rawFin?.success !== false) {
              finishConfirmed = true;
              break;
            }
            if (attempt < 2) await sleep(1200);
          }
        }
      } finally {
        const curLock = lockedProfiles.get(pid);
        if (!curLock || !tradeId || curLock.tradeId === tradeId) {
          lockedProfiles.delete(pid);
        }
      }
      if (!finishConfirmed && found.ok && finishOptsSaved) {
        const healCode = `window.__ncConsolidationFinish ? window.__ncConsolidationFinish(${JSON.stringify({ ...finishOptsSaved, waitReturnToFarm: false })}) : (window.__isConsolidating = false, window.__consolidationPending = false, window.__consolidationReceiverMode = false, window.__consolidatingStartedAt = 0, window.__consolidatingHeartbeatAt = 0, { ok: true })`;
        const scheduleSelfHeal = (delayMs) => {
          const t = setTimeout(() => {
            if (lockedProfiles.has(pid)) return;
            const live = findOnlineProfile(pid);
            if (!live.ok) return;
            evalProfilePort(live.profile.debugPort, healCode, 9000).catch(() => {});
          }, delayMs);
          if (typeof t.unref === 'function') t.unref();
        };
        scheduleSelfHeal(3000);
        scheduleSelfHeal(8000);
      }
      // Trigger immediate background stock balance sync after trade finishes
      setTimeout(() => syncListingsNow().catch(() => {}), 1500);
      return { ok: true, finishConfirmed };
    }

    return { ok: false, error: 'Unknown action: ' + action };
  }

  async function syncListingsNow() {
    const access = typeof humanCheckSolver?.getAccessState === 'function' ? humanCheckSolver.getAccessState() : {};
    if (!access.isUserAccount || !access.username || access.requiresLogin || access.accessStatus !== 'approved') {
      return { skipped: true };
    }
    const mKey = getMachineKey();
    if (!mKey) return { skipped: true };
    const profiles = buildLocalProfilesSnapshot();
    if (profiles.length === 0) return { skipped: true };
    lastSyncAt = Date.now();
    return await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/sync-listings', {
      machineKey: mKey,
      machineName: getMachineName(),
      profiles
    }, { timeoutMs: 12000 }).catch(() => ({ skipped: true }));
  }

  function releaseLocalLocksForCancel({ tradeId = '', listingId = '', profileId = '' } = {}) {
    const tid = String(tradeId || '').trim();
    const lid = String(listingId || '').trim();
    const pidArg = String(profileId || '').trim();
    const releasedPids = new Set();

    for (const [pid, lock] of lockedProfiles.entries()) {
      const matchTrade = Boolean(tid && String(lock?.tradeId || '') === tid);
      const matchProfile = Boolean(pidArg && pid === pidArg);
      const matchListing = Boolean(lid && (pid === lid || lid.endsWith(':' + pid) || lid.endsWith('_' + pid)));
      if (matchTrade || matchProfile || matchListing) {
        lockedProfiles.delete(pid);
        releasedPids.add(pid);
      }
    }
    for (const j of activeJobs.values()) {
      if (!j || j.status !== 'running') continue;
      const matchTrade = Boolean(tid && String(j.tradeId || '') === tid);
      const matchPid = Boolean(j.profileId && (releasedPids.has(String(j.profileId)) || (pidArg && String(j.profileId) === pidArg)));
      if (matchTrade || matchPid) {
        j.cancelled = true;
        if (j.profileId) releasedPids.add(String(j.profileId));
      }
    }
    for (const pid of releasedPids) {
      bestEffortClearClientConsolidating(pid);
    }
    return Array.from(releasedPids);
  }

  function start() {
    if (!syncTimer) {
      syncTimer = setInterval(() => {
        syncListingsNow().catch(() => {});
      }, 25000);
      if (typeof syncTimer.unref === 'function') syncTimer.unref();
      setTimeout(() => syncListingsNow().catch(() => {}), 6000);
    }
    if (!staleLockTimer) {
      staleLockTimer = setInterval(() => {
        pruneOldJobs();
      }, 30000);
      if (typeof staleLockTimer.unref === 'function') staleLockTimer.unref();
    }
  }

  function stop() {
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = null;
    }
    if (staleLockTimer) {
      clearInterval(staleLockTimer);
      staleLockTimer = null;
    }
  }

  function hasActiveTradeLock() {
    pruneOldJobs();
    return lockedProfiles.size > 0;
  }

  function isProfileLocked(profileId) {
    pruneOldJobs();
    return lockedProfiles.has(String(profileId || ''));
  }

  async function handleRoute(req, res, pathname, parsedUrl, sendJSON) {
    if (!pathname.startsWith('/api/stock-money/')) return false;

    // 1. Server-relayed cross-machine trade actor (strictly requires x-pmhee-remote-relay: 1!)
    if (pathname === '/api/stock-money/trade-actor' && req.method === 'POST') {
      if (String(req.headers['x-pmhee-remote-relay'] || '') !== '1') {
        sendJSON({ ok: false, error: 'FORBIDDEN_ACTOR_CALL' }, 403);
        return true;
      }
      try {
        const body = await readJsonBody(req, 131072);
        const out = await handleTradeActor(body);
        sendJSON(out, 200);
      } catch (e) {
        sendJSON({ ok: false, error: e?.message || String(e) }, e?.status || 500);
      }
      return true;
    }

    const sub = pathname.slice('/api/stock-money'.length);

    try {
      if (sub === '/me' && req.method === 'GET') {
        // Trigger balance/listing sync in background so UI responds immediately in 1 RTT
        if (Date.now() - lastSyncAt > 8000) {
          syncListingsNow().catch(() => {});
        }
        const data = await dedupStockMoneyGet('GET:/me', () =>
          humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/me', null, { timeoutMs: 15000 })
        );
        const localProfiles = buildLocalProfilesSnapshot();
        const curMachineKey = getMachineKey();
        syncLocalKeepZenyFromListings(data?.myListings, curMachineKey);
        const overlaid = overlayLocalTelemetryOnResponse(data, localProfiles, curMachineKey);
        sendJSON({
          ...overlaid,
          localProfiles,
          currentMachineKey: curMachineKey,
          currentMachineName: getMachineName()
        });
        return true;
      }

      if (sub === '/notify-badge' && req.method === 'GET') {
        const access = typeof humanCheckSolver?.getAccessState === 'function' ? humanCheckSolver.getAccessState() : {};
        if (!access.isUserAccount || !access.username || access.requiresLogin || access.accessStatus !== 'approved') {
          sendJSON({ success: true, loggedIn: false, isMerchant: false, unreadNotifyCount: 0, activeTradeCount: 0 });
          return true;
        }
        const data = await dedupStockMoneyGet('GET:/notify-badge', () =>
          humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/notify-badge', null, { timeoutMs: 10000 })
        );
        const activeBroadcasts = annotateBroadcastAutoPlayOnce(data?.activeBroadcasts);
        sendJSON({ ...data, activeBroadcasts, loggedIn: true });
        return true;
      }

      if (sub === '/mark-seen' && req.method === 'POST') {
        const body = await readJsonBody(req, 8192).catch(() => ({}));
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/mark-seen', body, { timeoutMs: 10000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/ack-settlement' && req.method === 'POST') {
        const body = await readJsonBody(req, 32768);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/ack-settlement', body, { timeoutMs: 12000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/broadcast/create' && req.method === 'POST') {
        const body = await readJsonBody(req, 1800000);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/broadcast/create', body, { timeoutMs: 25000 });
        const createdBid = data?.broadcast?.broadcastId || data?.broadcastId || '';
        if (createdBid) markBroadcastPlayed(createdBid);
        sendJSON(data);
        return true;
      }

      if (sub === '/broadcast/list' && req.method === 'GET') {
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/broadcast/list', null, { timeoutMs: 15000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/broadcast/audio' && req.method === 'GET') {
        const bid = String(parsedUrl?.searchParams?.get('id') || '').trim();
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/broadcast/audio?id=' + encodeURIComponent(bid), null, { timeoutMs: 20000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/broadcast/ack' && req.method === 'POST') {
        const body = await readJsonBody(req, 16384);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/broadcast/ack', body, { timeoutMs: 12000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/broadcast/delete' && req.method === 'POST') {
        const body = await readJsonBody(req, 16384);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/broadcast/delete', body, { timeoutMs: 12000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/listing/upsert' && req.method === 'POST') {
        const body = await readJsonBody(req, 65536);
        const locals = buildLocalProfilesSnapshot();
        const localProf = locals.find(p => p.profileId === String(body?.profileId || ''));
        const payload = {
          ...(localProf || {}),
          ...body,
          machineKey: String(body?.machineKey || getMachineKey()),
          machineName: String(body?.machineName || getMachineName())
        };
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/listing/upsert', payload, { timeoutMs: 15000 });
        if (payload.profileId && body?.keepZeny !== undefined && body?.keepZeny !== null && body?.keepZeny !== '') {
          setLocalKeepZeny(payload.profileId, body.keepZeny);
        }
        sendJSON(data);
        return true;
      }

      if (sub === '/listing/remove' && req.method === 'POST') {
        const body = await readJsonBody(req, 32768);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/listing/remove', body, { timeoutMs: 12000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/bank-qr' && req.method === 'POST') {
        const body = await readJsonBody(req, 1800000);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/bank-qr', body, { timeoutMs: 20000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/settlement-slip' && req.method === 'GET') {
        const sid = String(parsedUrl?.searchParams?.get('id') || '').trim();
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/settlement-slip?id=' + encodeURIComponent(sid), null, { timeoutMs: 15000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/market/servers' && req.method === 'GET') {
        const data = await dedupStockMoneyGet('GET:/market/servers', () =>
          humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/market/servers', null, { timeoutMs: 15000 })
        );
        sendJSON({
          ...data,
          localProfiles: buildLocalProfilesSnapshot(),
          currentMachineKey: getMachineKey()
        });
        return true;
      }

      if ((sub === '/market/server' || sub === '/market/server-detail') && req.method === 'GET') {
        const srv = String(parsedUrl?.searchParams?.get('server') || '').trim();
        const data = await dedupStockMoneyGet('GET:/market/server:' + srv, () =>
          humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/market/server?server=' + encodeURIComponent(srv), null, { timeoutMs: 15000 })
        );
        const localProfiles = buildLocalProfilesSnapshot();
        const curMachineKey = getMachineKey();
        syncLocalKeepZenyFromListings(data?.myListings, curMachineKey);
        const overlaid = overlayLocalTelemetryOnResponse(data, localProfiles, curMachineKey);
        sendJSON({
          ...overlaid,
          localProfiles,
          currentMachineKey: curMachineKey
        });
        return true;
      }

      if (sub === '/trade/start' && req.method === 'POST') {
        const body = await readJsonBody(req, 65536);
        const payload = {
          ...body,
          receiverMachineKey: String(body?.receiverMachineKey || getMachineKey())
        };
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/trade/start', payload, { timeoutMs: 20000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/trade/status' && req.method === 'GET') {
        const tid = String(parsedUrl?.searchParams?.get('tradeId') || '').trim();
        const qs = tid ? ('?tradeId=' + encodeURIComponent(tid)) : '';
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/trade/status' + qs, null, { timeoutMs: 12000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/trade/cancel' && req.method === 'POST') {
        const body = await readJsonBody(req, 16384);
        const force = Boolean(body?.force);
        const cancelPayload = {
          ...body,
          ...(force ? { force: true } : {})
        };
        let releasedLocal = [];
        try {
          const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/trade/cancel', cancelPayload, { timeoutMs: 12000 });
          if (force || data?.success !== false) {
            releasedLocal = releaseLocalLocksForCancel({
              tradeId: body?.tradeId || data?.tradeId,
              listingId: body?.listingId,
              profileId: body?.profileId || data?.profileId
            });
          }
          sendJSON({
            ...data,
            ...(releasedLocal.length > 0 ? { releasedLocalProfiles: releasedLocal } : {})
          });
          return true;
        } catch (err) {
          if (force) {
            releasedLocal = releaseLocalLocksForCancel({
              tradeId: body?.tradeId,
              listingId: body?.listingId,
              profileId: body?.profileId
            });
          }
          throw err;
        }
      }

      if (sub === '/trade/confirm' && req.method === 'POST') {
        const body = await readJsonBody(req, 16384);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/trade/confirm', body, { timeoutMs: 15000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/trade/snapshot' && req.method === 'POST') {
        const body = await readJsonBody(req, 16384);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/trade/snapshot', body, { timeoutMs: 12000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/trade/update-channel' && req.method === 'POST') {
        const body = await readJsonBody(req, 16384);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/trade/update-channel', body, { timeoutMs: 12000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/consolidate/start' && req.method === 'POST') {
        const body = await readJsonBody(req, 32768);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/consolidate/start', body, { timeoutMs: 20000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/receiver-machines' && req.method === 'GET') {
        const fallback = { ok: true, suggestedCh: 295, quickChannels: [290, 292, 295, 298, 300], machines: [] };
        try {
          const wantServer = String(parsedUrl?.searchParams?.get('server') || '').trim();
          const wantServerNorm = wantServer ? normalizeServerLabel(wantServer).toLowerCase() : '';
          const wantProfileId = String(parsedUrl?.searchParams?.get('profileId') || '').trim();
          const rawProfiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
          const snapshots = buildLocalProfilesSnapshot();
          const snapByPid = new Map(snapshots.map(s => [String(s.profileId), s]));
          const runningProfiles = rawProfiles.filter(p => p && p.debugPort && (typeof isProfileRunning === 'function' ? Boolean(isProfileRunning(p)) : false));

          let targetProf = null;
          if (wantProfileId) {
            targetProf = runningProfiles.find(p => String(p.id) === wantProfileId) || null;
          }
          if (!targetProf && runningProfiles.length > 0) {
            const scored = runningProfiles.map(p => {
              const snap = snapByPid.get(String(p.id)) || {};
              const srvNorm = String(snap.serverName || normalizeServerLabel(p.serverName || p.lastServerName || '')).toLowerCase();
              const sameSrv = wantServerNorm
                ? (srvNorm === wantServerNorm || srvNorm.includes(wantServer.toLowerCase()) || wantServerNorm.includes(srvNorm))
                : false;
              const score = (sameSrv ? 10 : 0) + (snap.isOnline ? 4 : 0);
              return { p, score };
            }).sort((a, b) => b.score - a.score);
            targetProf = scored[0]?.p || null;
          }

          if (targetProf && typeof evalProfilePort === 'function') {
            const raw = await evalProfilePort(
              targetProf.debugPort,
              `window.__ncGetHubChannelSuggestions ? window.__ncGetHubChannelSuggestions() : null`,
              5000
            ).catch(() => null);
            const res = raw ? unpackEvalResult(raw) : null;
            if (res && res.ok && (Number(res.suggestedCh) > 0 || Array.isArray(res.machines))) {
              sendJSON({
                ok: true,
                suggestedCh: Number(res.suggestedCh) || 295,
                quickChannels: (Array.isArray(res.quickChannels) && res.quickChannels.length > 0)
                  ? res.quickChannels.map(n => Number(n)).filter(n => Number.isFinite(n) && n >= 1 && n <= 999)
                  : [290, 292, 295, 298, 300],
                machines: Array.isArray(res.machines) ? res.machines : [],
                currentCh: res.currentCh ?? null,
                profileId: String(targetProf.id)
              });
              return true;
            }
          }
        } catch (_) {}
        sendJSON(fallback);
        return true;
      }

      if (sub === '/server-consolidate/start' && req.method === 'POST') {
        const body = await readJsonBody(req, 65536);
        const payload = {
          ...body,
          receiverMachineKey: String(body?.receiverMachineKey || getMachineKey())
        };
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/server-consolidate/start', payload, { timeoutMs: 20000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/hub-collect/start' && req.method === 'POST') {
        const body = await readJsonBody(req, 65536);
        const payload = {
          ...body,
          receiverMachineKey: String(body?.receiverMachineKey || getMachineKey())
        };
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/hub-collect/start', payload, { timeoutMs: 20000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/hub-collect/stop' && req.method === 'POST') {
        const body = await readJsonBody(req, 16384);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/hub-collect/stop', body, { timeoutMs: 15000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/merchant/unsettled' && req.method === 'GET') {
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/merchant/unsettled', null, { timeoutMs: 18000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/ocr-slip' && req.method === 'POST') {
        const body = await readJsonBody(req, 1800000);
        const imgUrl = String(body?.imageDataUrl || body?.slipImageDataUrl || '').trim();
        if (!imgUrl.startsWith('data:image/') || imgUrl.length > 780000) {
          sendJSON({ success: false, error: 'รูปภาพสลิปไม่ถูกต้องหรือขนาดใหญ่เกินกำหนด' }, 400);
          return true;
        }
        try {
          const localRes = await extractSlipAmountFromDataUrl(imgUrl, { timeoutMs: 7000 });
          if (localRes && localRes.engineAvailable) {
            sendJSON({
              success: true,
              detected: Boolean(localRes.detected && localRes.amount > 0),
              amount: localRes.detected ? localRes.amount : null,
              confidence: Number(localRes.confidence || 0),
              rawMatch: String(localRes.rawMatch || ''),
              source: 'local-winrt'
            });
            return true;
          }
        } catch (_) {}
        try {
          const remoteRes = await humanCheckSolver.stockMoneyRequest(
            '/v1/aetheria/pmheenc/machine/stock-money/ocr-slip',
            { imageDataUrl: imgUrl },
            { timeoutMs: 12000 }
          );
          sendJSON(remoteRes);
          return true;
        } catch (_) {
          sendJSON({ success: true, detected: false, amount: null, confidence: 0, rawMatch: '', source: 'unavailable' });
          return true;
        }
      }

      if (sub === '/merchant/settle' && req.method === 'POST') {
        const body = await readJsonBody(req, 1800000);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/merchant/settle', body, { timeoutMs: 22000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/consignor/force-settle' && req.method === 'POST') {
        const body = await readJsonBody(req, 32768);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/consignor/force-settle', body, { timeoutMs: 18000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/merchant/pull/update' && req.method === 'POST') {
        const body = await readJsonBody(req, 32768);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/merchant/pull/update', body, { timeoutMs: 12000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/merchant/sales-summary' && req.method === 'GET') {
        const range = String(parsedUrl?.searchParams?.get('range') || '7d');
        const day = String(parsedUrl?.searchParams?.get('day') || '');
        const qs = `?range=${encodeURIComponent(range)}${day ? '&day=' + encodeURIComponent(day) : ''}`;
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/merchant/sales-summary' + qs, null, { timeoutMs: 18000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/merchant/kick' && req.method === 'POST') {
        const body = await readJsonBody(req, 16384);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/merchant/kick', body, { timeoutMs: 12000 });
        sendJSON(data);
        return true;
      }

      sendJSON({ success: false, error: 'NOT_FOUND' }, 404);
      return true;
    } catch (e) {
      const status = (e && Number(e.status) >= 400 && Number(e.status) < 600) ? Number(e.status) : 502;
      sendJSON({ success: false, code: e?.code || 'STOCK_MONEY_ERROR', error: e?.message || 'เชื่อมต่อระบบฝากขายเอมไม่สำเร็จ' }, status);
      return true;
    }
  }

  return {
    start,
    stop,
    syncListingsNow,
    hasActiveTradeLock,
    isProfileLocked,
    buildLocalProfilesSnapshot,
    overlayLocalTelemetryOnResponse,
    pruneOldJobs,
    releaseLocalLocksForCancel,
    handleRoute,
    handleTradeActor,
    getLocalKeepZeny,
    setLocalKeepZeny,
    _lockedProfiles: lockedProfiles,
    _activeJobs: activeJobs,
    _senderTradeBudgets: senderTradeBudgets
  };
}

module.exports = {
  createStockMoneyClient,
  PULL_STEP_ZENY,
  floorToPullStep,
  computeLocalSafePull
};
