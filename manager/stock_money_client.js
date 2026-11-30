// manager/stock_money_client.js — Local Nightcamp Manager client & resilient Cross-Machine Trade Actor for "ฝากขายเอม" (Stock Money)
'use strict';

const os = require('os');
const crypto = require('crypto');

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
  let syncTimer = null;
  let lastSyncAt = 0;

  function pruneOldJobs() {
    const now = Date.now();
    for (const [jid, j] of activeJobs.entries()) {
      if (j.status !== 'running' && (now - (j.finishedAt || j.startedAt) > 10 * 60 * 1000)) {
        activeJobs.delete(jid);
      }
    }
    // Auto-expire stale local locks > 4 min so a crashed server can never leave a local char wedged
    for (const [pid, lock] of lockedProfiles.entries()) {
      if (now - Number(lock.lockedAt || 0) > 240000) {
        lockedProfiles.delete(pid);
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
    const profiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
    const out = [];
    for (const p of profiles) {
      if (!p || !p.id) continue;
      const running = typeof isProfileRunning === 'function' ? Boolean(isProfileRunning(p)) : false;
      const st = (typeof getClientLiveState === 'function' ? getClientLiveState(p) : null) || null;
      const freeGold = Math.max(0, Math.floor(Number(st?.freeGold ?? st?.zeny ?? p.lastZeny ?? 0) || 0));
      const vaultCoins = Math.max(0, Math.floor(Number(st?.vaultCoins ?? p.lastVaultCoins ?? 0) || 0));
      const totalCoins = Math.max(0, Math.floor(Number(st?.totalCoins ?? (freeGold + vaultCoins)) || 0));
      const baseLv = Math.max(1, Math.floor(Number(st?.baseLv ?? p.lastBaseLv ?? 1) || 1));
      const rawReqLv = Number(st?.tradeLevel || 31);
      const reqLv = rawReqLv === 45 ? 31 : rawReqLv;
      const tradeLockMsg = String(st?.tradeLockMsg || '').trim();
      const canTrade = Boolean(!tradeLockMsg && baseLv >= reqLv);
      const isOnline = Boolean(running && st && (!st.screenPhase || st.screenPhase === 'in_game'));
      const srvRaw = st?.serverName || st?.server || p.serverName || p.lastServerName || '';
      out.push({
        profileId: String(p.id),
        profileName: String(p.name || p.lastCharName || p.id),
        charName: String(st?.charName || p.lastCharName || p.charName || p.name || ''),
        charClass: String(st?.charClass || p.lastCharClass || ''),
        serverName: normalizeServerLabel(srvRaw),
        baseLv,
        freeGold,
        vaultCoins,
        totalCoins,
        channel: Number(st?.channel || 0) || null,
        mapName: String(st?.map || st?.mapId || ''),
        isRunning: running,
        isOnline,
        isBotRunning: Boolean(st?.isBotRunning),
        canTrade,
        tradeLockMsg: tradeLockMsg || (baseLv < reqLv ? `เลเวล ${baseLv} ต่ำกว่าเกณฑ์เทรด Lv.${reqLv}` : ''),
        inStockTrade: lockedProfiles.has(String(p.id))
      });
    }
    return out;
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

  async function evalPreflightOnProfile(profile) {
    const raw = await evalProfilePort(
      profile.debugPort,
      `(() => {
        try {
          const G = window.NC?.game;
          const p = G?.player;
          if (!G || !p || window.NC?.OnlineLobby?.entered === false) {
            return { ok: false, error: 'ตัวละครยังไม่ได้เข้าโลกเกม (อยู่หน้าล็อกอินหรือหน้าเลือกตัวละคร)' };
          }
          if (window.__isConsolidating) {
            return { ok: false, error: 'ตัวละครนี้กำลังอยู่ในระบบรวมเงินอยู่' };
          }
          if (p.dead || (Number(p.hp) <= 0 && Number(p.maxHp) > 0)) {
            return { ok: false, error: 'ตัวละครกำลังตายอยู่ (กรุณารอเกิดใหม่ก่อน)' };
          }
          const mapId = String(G.mapId || '');
          if (/prison|jail/i.test(mapId)) {
            return { ok: false, error: 'ตัวละครอยู่ในคุก ไม่สามารถเทรดได้' };
          }
          const liveVault = window.NC?.PremiumOnline?.state?.()?.vault;
          const freeGold = Math.max(0, Math.floor(Number(p.coins ?? p.gold ?? 0) || 0));
          const vaultCoins = Math.max(0, Math.floor(Number(liveVault?.coins ?? window.__lastKnownVaultCoins ?? 0) || 0));
          const totalCoins = freeGold + vaultCoins;
          const lv = Math.max(1, Math.floor(Number(p.lv || 1)));
          const rawReq = Number(window.NC?.OnlineTrade?.minLevel || window.NC?.Online?.tradeLevel || 31);
          const tradeLevel = rawReq === 45 ? 31 : rawReq;
          if (lv < tradeLevel) {
            return { ok: false, error: 'เลเวล ' + lv + ' ต่ำกว่าเกณฑ์เทรด Lv.' + tradeLevel };
          }
          const ch = Number(window.NC?.OnlineChannels?.current?.() || window.NC?.Online?.snap?.channelId || 0) || null;
          const chCd = (typeof window.getChannelSwitchCooldownLeftMs === 'function')
            ? Math.max(0, Number(window.getChannelSwitchCooldownLeftMs() || 0))
            : 0;
          const srv = String(window.NC?.Online?.server?.name || window.NC?.Online?.server?.id || window.__authConfig?.serverName || '').trim();
          const hasHelpers = Boolean(window.__ncConsolidationPrepare && window.__ncConsolidationTradeReceive && window.__ncConsolidationTradeSend);
          if (!hasHelpers) {
            return { ok: false, error: 'จอเกมใช้สคริปต์เวอร์ชันเก่า กรุณารีโหลดหน้าเกมก่อน' };
          }
          return {
            ok: true,
            charName: String(p.name || window.getCharacterName?.() || '').trim(),
            serverName: srv,
            lv,
            tradeLevel,
            mapId,
            channel: ch,
            chCooldownLeftMs: chCd,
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
          const freeGold = Math.max(0, Math.floor(Number(p.coins ?? p.gold ?? 0) || 0));
          const vaultCoins = Math.max(0, Math.floor(Number(liveVault?.coins ?? window.__lastKnownVaultCoins ?? 0) || 0));
          return {
            ok: true,
            charName: String(p.name || '').trim(),
            freeGold,
            vaultCoins,
            totalCoins: freeGold + vaultCoins,
            channel: Number(window.NC?.OnlineChannels?.current?.() || window.NC?.Online?.snap?.channelId || 0) || null
          };
        } catch (e) {
          return { ok: false, error: String(e?.message || e) };
        }
      })()`,
      10000
    );
    return unpackEvalResult(raw);
  }

  async function executeActorJob(jobAction, params, job) {
    const found = findOnlineProfile(params?.profileId);
    if (!found.ok) throw new Error(found.error);
    const prof = found.profile;
    const pid = String(prof.id);

    if (jobAction === 'prepare_receiver') {
      lockedProfiles.set(pid, { tradeId: job.tradeId, role: 'receiver', lockedAt: Date.now() });
      const meetX = Number(params?.meetX) || 1616;
      const meetY = Number(params?.meetY) || 2627;
      const raw = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: true, claimMail: true, meetX, meetY, warpTimeoutMs: 42000 })}) : { ok: false, error: 'bot-too-old-reload-required' }`,
        48000
      );
      const prep = unpackEvalResult(raw);
      if (!prep || !prep.ok) throw new Error(prep?.error || 'prepare-receiver-failed');

      let curCh = Number(prep.channel) || 1;
      let movedChannel = false;
      const wantCh = Number(params?.targetChannel) || 0;
      if (wantCh > 0 && curCh !== wantCh) {
        let mv = null;
        for (let a = 0; a < 2; a++) {
          const rawMv = await evalProfilePort(
            prof.debugPort,
            `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${wantCh}, 30000) : { ok: false, error: 'no-ch-helper' }`,
            36000
          ).catch(e => ({ ok: false, error: e.message }));
          mv = unpackEvalResult(rawMv);
          if (mv && mv.ok) break;
          if (a === 0 && !/คูลดาวน์|cooldown|cooling/i.test(String(mv?.error || ''))) await sleep(1500);
          else break;
        }
        if (!mv || !mv.ok) throw new Error(`ย้ายตัวรับไป CH ${wantCh} ไม่สำเร็จ: ${mv?.error || 'unknown'}`);
        curCh = Number(mv.channel) || wantCh;
        movedChannel = true;
      }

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
      const raw = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: false, claimMail: true, meetX, meetY, warpTimeoutMs: 42000 })}) : { ok: false, error: 'bot-too-old-reload-required' }`,
        48000
      );
      const prep = unpackEvalResult(raw);
      if (!prep || !prep.ok) throw new Error(prep?.error || 'prepare-sender-failed');

      const totalAvail = Math.max(0, Number(prep.totalCoins ?? ((prep.freeGold || 0) + (prep.vaultCoins || 0))));
      const keepZeny = Math.max(0, Math.floor(Number(params?.keepZeny || 0)));
      const maxAllow = Math.max(0, totalAvail - keepZeny);
      const reqZeny = Math.max(0, Math.floor(Number(params?.requestedZeny || 0)));
      const wantTransfer = reqZeny > 0 ? Math.min(reqZeny, maxAllow) : maxAllow;
      if (wantTransfer <= 0) {
        throw new Error(`ยอดพร้อมโอนเป็น 0 g (มีรวม ${totalAvail.toLocaleString()} g / เก็บติดตัว ${keepZeny.toLocaleString()} g)`);
      }

      // Withdraw shortfall from Shared Vault if needed
      const rawW = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationWithdrawForTrade ? window.__ncConsolidationWithdrawForTrade(${wantTransfer}, ${keepZeny}, []) : { ok: false, error: 'no-withdraw-helper' }`,
        26000
      );
      const wRes = unpackEvalResult(rawW);
      if (!wRes || !wRes.ok) throw new Error(`เบิกเงินจากคลังร่วมไม่สำเร็จ: ${wRes?.error || 'unknown'}`);
      const finalTransferCoins = Math.min(wantTransfer, Math.max(0, Number(wRes.freeGold || 0)));
      if (finalTransferCoins <= 0) {
        throw new Error('เงินไม่ผูกตัวพร้อมโอนเป็น 0 g');
      }

      // Move to Receiver's CH (with 1 automatic retry for lag!)
      let curCh = Number(prep.channel) || 1;
      let movedChannel = false;
      const targetCh = Number(params?.targetChannel) || 0;
      if (targetCh > 0 && curCh !== targetCh) {
        let mv = null;
        for (let a = 0; a < 2; a++) {
          const rawMv = await evalProfilePort(
            prof.debugPort,
            `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${targetCh}, 30000) : { ok: false, error: 'no-ch-helper' }`,
            36000
          ).catch(e => ({ ok: false, error: e.message }));
          mv = unpackEvalResult(rawMv);
          if (mv && mv.ok) break;
          if (a === 0 && !/คูลดาวน์|cooldown|cooling/i.test(String(mv?.error || ''))) await sleep(1500);
          else break;
        }
        if (!mv || !mv.ok) throw new Error(`ย้ายผู้ฝากขายมา CH ${targetCh} ไม่สำเร็จ: ${mv?.error || 'unknown'}`);
        curCh = Number(mv.channel) || targetCh;
        movedChannel = true;
      }

      const bal = await evalVerifyBalance(prof).catch(() => null);
      return {
        ok: true,
        charName: prep.name || bal?.charName || prof.lastCharName || prof.name,
        channel: curCh,
        movedChannel,
        transferCoins: finalTransferCoins,
        freeGold: bal?.ok ? bal.freeGold : Number(wRes.freeGold || 0),
        vaultCoins: bal?.ok ? bal.vaultCoins : Number(prep.vaultCoins || 0),
        totalCoins: bal?.ok ? bal.totalCoins : totalAvail
      };
    }

    if (jobAction === 'trade_receive') {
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
      const receiverCharName = String(params?.receiverCharName || '').trim();
      const transferCoins = Math.max(0, Math.floor(Number(params?.transferCoins || 0)));
      const timeoutMs = Math.min(48000, Math.max(15000, Number(params?.timeoutMs) || 42000));
      const raw = await evalProfilePort(
        prof.debugPort,
        `window.__ncConsolidationTradeSend ? window.__ncConsolidationTradeSend(${JSON.stringify(receiverCharName)}, ${transferCoins}, []) : { ok: false, error: 'no-send-helper' }`,
        timeoutMs + 8000
      );
      return unpackEvalResult(raw);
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
      return await evalPreflightOnProfile(found.profile);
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
      return {
        ok: true,
        status: j.status,
        result: j.result,
        error: j.error
      };
    }

    if (action === 'cancel_job') {
      const j = activeJobs.get(String(payload?.jobId || '').trim());
      if (j) j.cancelled = true;
      return { ok: true };
    }

    if (action === 'verify_balance') {
      const found = findOnlineProfile(payload?.profileId);
      if (!found.ok) return found;
      return await evalVerifyBalance(found.profile);
    }

    if (action === 'finish') {
      const pid = String(payload?.profileId || '').trim();
      const found = findOnlineProfile(pid);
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
          await evalProfilePort(
            prof.debugPort,
            `window.__ncConsolidationFinish ? window.__ncConsolidationFinish(${JSON.stringify(finishOpts)}) : { ok: true }`,
            15000
          ).catch(() => {});
        }
      } finally {
        const curLock = lockedProfiles.get(pid);
        if (!curLock || !tradeId || curLock.tradeId === tradeId) {
          lockedProfiles.delete(pid);
        }
      }
      // Trigger immediate background stock balance sync after trade finishes
      setTimeout(() => syncListingsNow().catch(() => {}), 1500);
      return { ok: true };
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

  function start() {
    if (syncTimer) return;
    syncTimer = setInterval(() => {
      syncListingsNow().catch(() => {});
    }, 25000);
    if (typeof syncTimer.unref === 'function') syncTimer.unref();
    setTimeout(() => syncListingsNow().catch(() => {}), 6000);
  }

  function stop() {
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = null;
    }
  }

  function hasActiveTradeLock() {
    pruneOldJobs();
    return lockedProfiles.size > 0;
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
        // Sync latest balances first (fast best-effort) so Consignor sees up-to-date numbers immediately
        if (Date.now() - lastSyncAt > 4000) {
          await syncListingsNow().catch(() => {});
        }
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/me', null, { timeoutMs: 15000 });
        sendJSON({
          ...data,
          localProfiles: buildLocalProfilesSnapshot(),
          currentMachineKey: getMachineKey(),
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
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/notify-badge', null, { timeoutMs: 10000 });
        sendJSON({ ...data, loggedIn: true });
        return true;
      }

      if (sub === '/mark-seen' && req.method === 'POST') {
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/mark-seen', {}, { timeoutMs: 10000 });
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
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/market/servers', null, { timeoutMs: 15000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/market/server' && req.method === 'GET') {
        const srv = String(parsedUrl?.searchParams?.get('server') || '').trim();
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/market/server?server=' + encodeURIComponent(srv), null, { timeoutMs: 15000 });
        sendJSON({
          ...data,
          localProfiles: buildLocalProfilesSnapshot(),
          currentMachineKey: getMachineKey()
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
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/trade/cancel', body, { timeoutMs: 12000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/merchant/unsettled' && req.method === 'GET') {
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/merchant/unsettled', null, { timeoutMs: 18000 });
        sendJSON(data);
        return true;
      }

      if (sub === '/merchant/settle' && req.method === 'POST') {
        const body = await readJsonBody(req, 1800000);
        const data = await humanCheckSolver.stockMoneyRequest('/v1/aetheria/pmheenc/machine/stock-money/merchant/settle', body, { timeoutMs: 22000 });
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
    handleRoute
  };
}

module.exports = { createStockMoneyClient };
