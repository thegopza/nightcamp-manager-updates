// manager/stealth_market_consolidator.js — "Newรวมเงิน (Beta)" Stealth Market Consolidation Engine
// Organically consolidates Zeny from farming accounts ("ตัวเด็ก") to multiple selected Receivers ("ตัวรับเงิน")
// via Nightcamp's server-wide Central Market (ตลาดกลาง — ลุงโกโก้):
//   - Zero channel switching, zero direct P2P trade logs
//   - Interleaves random low-cost decoy purchases from unrelated players with JIT high-level cheap weapon purchases
//   - Splits budgets asymmetrically across multiple selected Receivers with natural non-round prices
//   - Auto-computes Nightcamp tax (10% Premium / 15% Free), 2% listing deposit, price band, and overLeft limits
//   - Queue-based with randomized 1–30 min pacing; resumes farming between spaced steps (> 75s gap)
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SLOT_FULL_ERROR_RE = /ลงขายได้พร้อมกัน\s*\d+\s*รายการ|ถอนรายการเก่าก่อน|ช่อง(?:ตลาด|วางขาย).*เต็ม|listing\s*limit|max\s*listings|too\s*many\s*listings|slot(?:s)?\s*full/i;

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function randInt(min, max) {
  const lo = Math.ceil(Math.min(min, max));
  const hi = Math.floor(Math.max(min, max));
  if (hi <= lo) return lo;
  return lo + Math.floor(Math.random() * (hi - lo + 1));
}

function shuffleArray(arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function isDomainLikeServerString(raw) {
  const s = String(raw || '').trim();
  if (!s) return true;
  if (/^https?:\/\//i.test(s)) return true;
  if (/cloudfront\.net|nightcamp\.online|amazonaws\.com|localhost|127\.0\.0\.1/i.test(s)) return true;
  if (/^[a-z0-9.-]+\.[a-z]{2,}(:\d+)?(\/.*)?$/i.test(s)) return true;
  return false;
}

function normalizeServerInfo(raw) {
  const s = String(raw || '').trim();
  const low = s.toLowerCase();
  if (low.includes('moonlight') || /^s1\b/i.test(s)) return { key: 'moonlight', label: 'S1 · Moonlight' };
  if (low.includes('stardust') || /^s2\b/i.test(s)) return { key: 'stardust', label: 'S2 · Stardust' };
  if (low.includes('nightfall') || /^s3\b/i.test(s)) return { key: 'nightfall', label: 'S3 · Nightfall' };
  if (low.includes('sunflare') || /^s4\b/i.test(s)) return { key: 'sunflare', label: 'S4 · Sunflare' };
  if (!s || isDomainLikeServerString(s)) return { key: 'unknown', label: 'ไม่ระบุเซิร์ฟ' };
  return { key: low.replace(/[^a-z0-9_-]+/g, '_'), label: s };
}

function resolveBestServerInfo(candidates = []) {
  for (const raw of candidates) {
    const info = normalizeServerInfo(raw);
    if (info.key !== 'unknown') return info;
  }
  return { key: 'unknown', label: 'ไม่ระบุเซิร์ฟ' };
}

// Convert a raw target transfer amount into a natural human-looking market price (e.g. 47,800 / 63,500 / 51,900)
function makeOrganicPrice(rawTarget, minAllowed, maxAllowed) {
  const lo = Math.max(100, Math.floor(Number(minAllowed) || 100));
  const hi = Math.max(lo, Math.floor(Number(maxAllowed) || 9999999));
  let v = Math.max(lo, Math.min(hi, Math.floor(Number(rawTarget) || lo)));
  // Apply +-3.5% jitter then snap to realistic market endings (100/200/500/800/900)
  const jitter = 0.965 + Math.random() * 0.07;
  v = Math.floor(v * jitter);
  if (v >= 20000) {
    const endings = [100, 200, 300, 400, 500, 700, 800, 900];
    const baseK = Math.floor(v / 1000) * 1000;
    v = baseK + endings[Math.floor(Math.random() * endings.length)];
  } else if (v >= 3000) {
    v = Math.floor(v / 100) * 100;
  } else {
    v = Math.floor(v / 10) * 10;
  }
  return Math.max(lo, Math.min(hi, v));
}

// Asymmetric randomized split weights summing to 1.0 (avoids suspicious equal splits)
function makeOrganicWeights(count) {
  if (count <= 1) return [1];
  const raw = [];
  for (let i = 0; i < count; i++) {
    raw.push(0.55 + Math.random() * 1.15);
  }
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  return raw.map(x => x / sum);
}

// Distribute N steps across totalDurationMs with organic human jitter (not robotic equal spacing)
function buildJitteredSchedule(stepCount, totalDurationMs, startMs) {
  if (stepCount <= 0) return [];
  if (stepCount === 1) return [startMs + randInt(4000, 14000)];
  const safeDur = Math.max(30000, totalDurationMs);
  const weights = [];
  for (let i = 0; i < stepCount - 1; i++) {
    weights.push(0.45 + Math.random() * 1.25);
  }
  const wSum = weights.reduce((a, b) => a + b, 0) || 1;
  const times = [startMs + randInt(3000, 12000)];
  let cursor = times[0];
  for (let i = 0; i < stepCount - 1; i++) {
    const gap = Math.max(12000, Math.round((weights[i] / wSum) * safeDur));
    cursor += gap;
    times.push(cursor);
  }
  return times;
}

function unpackEval(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'no-response' };
  if (raw.result && typeof raw.result === 'object') return raw.result;
  if (raw.error || raw.evalError) return { ok: false, error: String(raw.error || raw.evalError) };
  return raw;
}

const DEFAULT_CONFIG = {
  enabled: false,
  receiverProfileIds: [],
  excludedSenderProfileIds: [],
  triggerCoins: 200000,
  keepCoins: 30000,
  withdrawSenderVault: true,
  vaultDefaultMigratedV2: true,
  durationMinMinutes: 5,
  durationMaxMinutes: 15,
  decoysMin: 3,
  decoysMax: 5,
  decoyMaxPrice: 2500,
  receiversPerCycleMin: 1,
  receiversPerCycleMax: 3,
  weaponsPerReceiverMin: 1,
  weaponsPerReceiverMax: 2,
  weaponMaxBuyPrice: 5000,
  preferHighLvWeapon: true,
  maxConcurrentCycles: 2,
  senderCooldownMinutes: 20,
  autoClaimReceiverMail: true,
  depositReceiverVault: false,
  autoCleanSenderWeapons: true,
  autoCancelFullReceiverSlots: true,
  requireStartBot: true,
  burstMode: false
};

function sanitizeConfig(raw, base = DEFAULT_CONFIG) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const b = base || DEFAULT_CONFIG;
  const clamp = (v, lo, hi, def) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return def;
    return Math.max(lo, Math.min(hi, Math.round(n)));
  };
  const triggerCoins = clamp(src.triggerCoins ?? b.triggerCoins, 15000, 50000000, DEFAULT_CONFIG.triggerCoins);
  const keepCoins = clamp(src.keepCoins ?? b.keepCoins, 0, Math.max(0, triggerCoins - 5000), DEFAULT_CONFIG.keepCoins);
  const durMin = clamp(src.durationMinMinutes ?? b.durationMinMinutes, 1, 30, DEFAULT_CONFIG.durationMinMinutes);
  const durMax = Math.max(durMin, clamp(src.durationMaxMinutes ?? b.durationMaxMinutes, 1, 30, DEFAULT_CONFIG.durationMaxMinutes));
  const decMin = clamp(src.decoysMin ?? b.decoysMin, 0, 10, DEFAULT_CONFIG.decoysMin);
  const decMax = Math.max(decMin, clamp(src.decoysMax ?? b.decoysMax, 0, 10, DEFAULT_CONFIG.decoysMax));
  const recMin = clamp(src.receiversPerCycleMin ?? b.receiversPerCycleMin, 1, 10, DEFAULT_CONFIG.receiversPerCycleMin);
  const recMax = Math.max(recMin, clamp(src.receiversPerCycleMax ?? b.receiversPerCycleMax, 1, 10, DEFAULT_CONFIG.receiversPerCycleMax));
  const wMin = clamp(src.weaponsPerReceiverMin ?? b.weaponsPerReceiverMin, 1, 3, DEFAULT_CONFIG.weaponsPerReceiverMin);
  const wMax = Math.max(wMin, clamp(src.weaponsPerReceiverMax ?? b.weaponsPerReceiverMax, 1, 3, DEFAULT_CONFIG.weaponsPerReceiverMax));

  const recIds = Array.isArray(src.receiverProfileIds)
    ? Array.from(new Set(src.receiverProfileIds.map(x => String(x || '').trim()).filter(Boolean)))
    : (Array.isArray(b.receiverProfileIds) ? b.receiverProfileIds.slice() : []);
  const recSet = new Set(recIds);
  const exclIds = Array.isArray(src.excludedSenderProfileIds)
    ? Array.from(new Set(src.excludedSenderProfileIds.map(x => String(x || '').trim()).filter(id => id && !recSet.has(id))))
    : (Array.isArray(b.excludedSenderProfileIds) ? b.excludedSenderProfileIds.filter(id => !recSet.has(id)) : []);

  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : Boolean(b.enabled),
    receiverProfileIds: recIds,
    excludedSenderProfileIds: exclIds,
    triggerCoins,
    keepCoins,
    withdrawSenderVault: src.withdrawSenderVault !== undefined ? Boolean(src.withdrawSenderVault) : Boolean(b.withdrawSenderVault),
    vaultDefaultMigratedV2: src.vaultDefaultMigratedV2 !== undefined ? Boolean(src.vaultDefaultMigratedV2) : Boolean(b.vaultDefaultMigratedV2),
    durationMinMinutes: durMin,
    durationMaxMinutes: durMax,
    decoysMin: decMin,
    decoysMax: decMax,
    decoyMaxPrice: clamp(src.decoyMaxPrice ?? b.decoyMaxPrice, 100, 30000, DEFAULT_CONFIG.decoyMaxPrice),
    receiversPerCycleMin: recMin,
    receiversPerCycleMax: recMax,
    weaponsPerReceiverMin: wMin,
    weaponsPerReceiverMax: wMax,
    weaponMaxBuyPrice: clamp(src.weaponMaxBuyPrice ?? b.weaponMaxBuyPrice, 300, 80000, DEFAULT_CONFIG.weaponMaxBuyPrice),
    preferHighLvWeapon: src.preferHighLvWeapon !== undefined ? Boolean(src.preferHighLvWeapon) : Boolean(b.preferHighLvWeapon),
    maxConcurrentCycles: clamp(src.maxConcurrentCycles ?? b.maxConcurrentCycles, 1, 6, DEFAULT_CONFIG.maxConcurrentCycles),
    senderCooldownMinutes: clamp(src.senderCooldownMinutes ?? b.senderCooldownMinutes, 2, 240, DEFAULT_CONFIG.senderCooldownMinutes),
    autoClaimReceiverMail: src.autoClaimReceiverMail !== undefined ? Boolean(src.autoClaimReceiverMail) : Boolean(b.autoClaimReceiverMail),
    depositReceiverVault: src.depositReceiverVault !== undefined ? Boolean(src.depositReceiverVault) : Boolean(b.depositReceiverVault),
    autoCleanSenderWeapons: src.autoCleanSenderWeapons !== undefined ? Boolean(src.autoCleanSenderWeapons) : Boolean(b.autoCleanSenderWeapons),
    autoCancelFullReceiverSlots: src.autoCancelFullReceiverSlots !== undefined ? Boolean(src.autoCancelFullReceiverSlots) : (b.autoCancelFullReceiverSlots !== false),
    requireStartBot: src.requireStartBot !== undefined ? Boolean(src.requireStartBot) : (b.requireStartBot !== false),
    burstMode: src.burstMode !== undefined ? Boolean(src.burstMode) : Boolean(b.burstMode)
  };
}

function createStealthMarketConsolidator(deps = {}) {
  const {
    dataDir,
    loadProfiles,
    evalProfilePort,
    isProfileRunning,
    getClientLiveState,
    isExternalBusyForProfile
  } = deps;

  const CONFIG_FILE = path.join(dataDir || path.join(__dirname, 'data'), 'stealth_market_consolidator.json');
  const STATS_FILE = path.join(dataDir || path.join(__dirname, 'data'), 'stealth_market_consolidator_stats.json');

  let config = loadPersistedConfig();
  let stats = loadPersistedStats();

  // Runtime state (in-memory)
  const queue = [];                 // [{ queueId, senderProfileId, serverKey, serverLabel, queuedAt, manual }]
  const activeCycles = new Map();   // cycleId -> cycle object
  const activeBurstProfiles = new Set(); // profileIds currently in an active Coco market operation
  const activeBurstLockAt = new Map(); // profileId -> lockedAtMs (self-heal watchdog)
  const burstParkedReceivers = new Set(); // receiverProfileIds staying parked at Coco during active Burst drain
  const activeListings = new Map(); // listingId -> { listingId, receiverProfileId, itemId, itemName, price, cycleId, createdAt }
  const senderCooldownUntil = new Map(); // profileId -> timestamp
  const receiverCooldownUntil = new Map(); // receiverProfileId -> timestamp
  const receiverFailStreak = new Map(); // receiverProfileId -> consecutive failures
  const receiverLastFailAt = new Map(); // receiverProfileId -> last fail timestamp (auto-decay)
  const receiverLastUsedAt = new Map();  // profileId -> timestamp (load-balancing across receivers)
  const trackedReceiverWeapons = new Map(); // receiverProfileId -> Set<uid>
  const failedReceiverWeaponUids = new Map(); // receiverProfileId -> Map<uid, expiresAtMs>
  const trackedSenderBoughtWeapons = new Map(); // senderProfileId -> Set<uid>
  const lastCooldownWaitLogByServer = new Map(); // serverKey -> timestamp
  const pendingMailClaims = [];     // [{ receiverProfileId, dueAt, cycleId, charName }]
  const logs = [];                  // [{ time, level, text }]
  let tickTimer = null;
  let tickInFlight = false;
  let tickStartedAt = 0;
  let burstTickScheduled = false;

  function lockBurstProfile(profileId) {
    const pid = String(profileId || '').trim();
    if (!pid) return;
    activeBurstProfiles.add(pid);
    activeBurstLockAt.set(pid, Date.now());
  }

  function unlockBurstProfile(profileId) {
    const pid = String(profileId || '').trim();
    if (!pid) return;
    activeBurstProfiles.delete(pid);
    activeBurstLockAt.delete(pid);
  }

  function scheduleImmediateBurstTick() {
    if (!config.burstMode || burstTickScheduled) return;
    burstTickScheduled = true;
    setTimeout(() => {
      burstTickScheduled = false;
      tick().catch(() => {});
    }, 80);
  }

  function hasMoreBurstWorkForReceiver(receiverProfileId, excludeCycleId = '') {
    if (!config.enabled || !config.burstMode) return false;
    const rid = String(receiverProfileId || '').trim();
    if (!rid) return false;
    for (const c of activeCycles.values()) {
      if (!c || c.status !== 'running' || c.aborted) continue;
      if (excludeCycleId && c.cycleId === excludeCycleId) continue;
      if (!(c.burstMode || config.burstMode)) continue;
      if (Array.isArray(c.steps) && c.steps.some(s =>
        s && s.type === 'receiver_buy' &&
        String(s.receiverProfileId || '') === rid &&
        (s.status === 'pending' || s.status === 'running')
      )) {
        return true;
      }
    }
    if (queue.length > 0) {
      const rp = findProfile(rid);
      const rSnap = rp ? getProfileSnapshot(rp) : null;
      const rSrv = rSnap?.serverKey || '';
      if (!rSrv || queue.some(q => q && q.serverKey === rSrv)) return true;
    }
    return false;
  }

  async function releaseAllParkedBurstReceivers() {
    const parkedIds = Array.from(burstParkedReceivers);
    burstParkedReceivers.clear();
    for (const rid of parkedIds) {
      if (activeBurstProfiles.has(rid)) continue;
      const rp = findProfile(rid);
      if (rp) await releaseClientToFarm(rp).catch(() => {});
    }
  }

  function loadPersistedConfig() {
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
        const sanitized = sanitizeConfig(parsed, DEFAULT_CONFIG);
        // One-time migration: turn ON withdrawSenderVault by default for existing configs so vault-stored Zeny isn't invisible
        if (!parsed || parsed.vaultDefaultMigratedV2 !== true) {
          sanitized.withdrawSenderVault = true;
          sanitized.vaultDefaultMigratedV2 = true;
          try {
            fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
            fs.writeFileSync(CONFIG_FILE, JSON.stringify(sanitized, null, 2), 'utf8');
          } catch (_) {}
        }
        // Persist enabled state across restarts: once turned ON, keep working automatically until user explicitly turns it OFF!
        return sanitized;
      }
    } catch (_) {}
    return sanitizeConfig({}, DEFAULT_CONFIG);
  }

  function savePersistedConfig() {
    try {
      fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true });
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
    } catch (_) {}
  }

  function loadPersistedStats() {
    const blank = {
      totalCyclesCompleted: 0,
      totalGrossTransferred: 0,
      totalEstimatedTax: 0,
      totalNetReceived: 0,
      totalDecoysBought: 0,
      totalDecoySpent: 0,
      totalWeaponsAcquired: 0,
      totalWeaponCost: 0,
      totalCancelDepositLost: 0,
      byReceiver: {},
      recentTransfers: [],
      recentDecoys: []
    };
    try {
      if (fs.existsSync(STATS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
        const recentTransfers = (Array.isArray(parsed?.recentTransfers) ? parsed.recentTransfers.slice(0, 120) : []).map(t => {
          if (!t || typeof t !== 'object') return t;
          if (isDomainLikeServerString(t.serverLabel)) {
            return Object.assign({}, t, { serverLabel: 'ไม่ระบุเซิร์ฟ' });
          }
          return t;
        });
        const recentDecoys = Array.isArray(parsed?.recentDecoys) ? parsed.recentDecoys.slice(0, 120) : [];
        let byReceiver = (parsed?.byReceiver && typeof parsed.byReceiver === 'object' && !Array.isArray(parsed.byReceiver))
          ? parsed.byReceiver
          : null;
        if (!byReceiver) {
          byReceiver = {};
          for (const t of recentTransfers) {
            const rn = String(t?.receiverCharName || '').trim();
            if (!rn) continue;
            if (!byReceiver[rn]) byReceiver[rn] = { receiverCharName: rn, count: 0, grossCoins: 0, taxCoins: 0, netCoins: 0, lastAt: 0 };
            byReceiver[rn].count += 1;
            byReceiver[rn].grossCoins += Number(t.grossCoins || 0);
            byReceiver[rn].taxCoins += Number(t.taxCoins || 0);
            byReceiver[rn].netCoins += Number(t.netCoins || 0);
            byReceiver[rn].lastAt = Math.max(byReceiver[rn].lastAt || 0, Number(t.time || 0));
          }
        }
        return Object.assign(blank, parsed || {}, {
          byReceiver,
          recentTransfers,
          recentDecoys
        });
      }
    } catch (_) {}
    return blank;
  }

  function savePersistedStats() {
    try {
      fs.mkdirSync(path.dirname(STATS_FILE), { recursive: true });
      fs.writeFileSync(STATS_FILE, JSON.stringify(stats, null, 2), 'utf8');
    } catch (_) {}
  }

  function addLog(text, level = 'info') {
    const entry = { time: Date.now(), level, text: String(text || '') };
    logs.unshift(entry);
    if (logs.length > 160) logs.length = 160;
  }

  function markWeaponUnlistable(receiverProfileId, uid, ttlMs = 30 * 60 * 1000) {
    const rid = String(receiverProfileId || '').trim();
    const numUid = Number(uid);
    if (!rid || !Number.isFinite(numUid) || numUid <= 0) return;
    let m = failedReceiverWeaponUids.get(rid);
    if (!m) {
      m = new Map();
      failedReceiverWeaponUids.set(rid, m);
    }
    m.set(numUid, Date.now() + ttlMs);
  }

  function getUnlistableWeaponUids(receiverProfileId) {
    const rid = String(receiverProfileId || '').trim();
    const m = rid ? failedReceiverWeaponUids.get(rid) : null;
    if (!m || m.size === 0) return [];
    const now = Date.now();
    const active = [];
    for (const [u, exp] of m.entries()) {
      if (now >= exp) m.delete(u);
      else active.push(u);
    }
    if (m.size === 0) failedReceiverWeaponUids.delete(rid);
    return active;
  }

  function countOnlineReceiversOnServer(serverKey) {
    const recSet = new Set(config.receiverProfileIds);
    let count = 0;
    for (const p of getProfilesList()) {
      if (!p || !recSet.has(String(p.id))) continue;
      if (!isProfileAvailableForStealth(p)) continue;
      const snap = getProfileSnapshot(p);
      if (snap.serverKey === serverKey) count++;
    }
    return count;
  }

  function recordReceiverFailure(receiverProfileId, charName, reason, immediateCooldown = false, serverKey = '') {
    const rid = String(receiverProfileId || '').trim();
    if (!rid) return;
    const now = Date.now();
    const existingCd = receiverCooldownUntil.get(rid) || 0;
    if (!immediateCooldown && now < existingCd) return;
    const streak = Number(receiverFailStreak.get(rid) || 0) + 1;
    receiverFailStreak.set(rid, streak);
    receiverLastFailAt.set(rid, now);
    if (immediateCooldown || streak >= 2) {
      const onlineRecCount = serverKey ? countOnlineReceiversOnServer(serverKey) : 2;
      const cdMinutes = onlineRecCount <= 1 ? 2 : 5;
      receiverCooldownUntil.set(rid, now + cdMinutes * 60 * 1000);
      addLog(`🚫 [ตัวรับ ${charName || rid}] พักคิวชั่วคราว ${cdMinutes} นาที เนื่องจาก: ${reason}`, 'warn');
    }
  }

  function clearReceiverFailure(receiverProfileId) {
    const rid = String(receiverProfileId || '').trim();
    if (!rid) return;
    receiverFailStreak.delete(rid);
    receiverLastFailAt.delete(rid);
    receiverCooldownUntil.delete(rid);
  }

  function getProfilesList() {
    return (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
  }

  function findProfile(profileId) {
    return getProfilesList().find(p => p && String(p.id) === String(profileId)) || null;
  }

  function getOurCharNamesLowerSet() {
    const set = new Set();
    for (const p of getProfilesList()) {
      if (!p) continue;
      const st = typeof getClientLiveState === 'function' ? getClientLiveState(p) : null;
      const names = [st?.charName, p.lastCharName, p.charName, p.name];
      for (const n of names) {
        const clean = String(n || '').trim().toLowerCase();
        if (clean) set.add(clean);
      }
    }
    return set;
  }

  function isProfileAvailableForStealth(profile) {
    if (!profile || !profile.id || !profile.debugPort) return false;
    if (typeof isProfileRunning === 'function' && !isProfileRunning(profile)) return false;
    if (typeof isExternalBusyForProfile === 'function' && isExternalBusyForProfile(profile.id)) return false;
    const st = typeof getClientLiveState === 'function' ? getClientLiveState(profile) : null;
    if (!st || st.error) return false;
    if (st.screenPhase && st.screenPhase !== 'in_game') return false;
    if (st.isJailed || st.isBanned) return false;
    const lv = Number(st.baseLv || profile.lastBaseLv || 1);
    const reqLv = Number(st.tradeLevel || 31) === 45 ? 31 : Number(st.tradeLevel || 31);
    if (lv < reqLv) return false;
    if (st.tradeLockMsg && String(st.tradeLockMsg).trim()) return false;
    return true;
  }

  function getProfileSnapshot(p) {
    const running = typeof isProfileRunning === 'function' ? Boolean(isProfileRunning(p)) : false;
    const st = typeof getClientLiveState === 'function' ? getClientLiveState(p) : null;
    const isOnline = Boolean(running && st && (!st.screenPhase || st.screenPhase === 'in_game'));
    const srv = resolveBestServerInfo([st?.serverName, st?.server, p.serverName, p.lastServerName]);
    const freeGold = Math.max(0, Math.floor(Number(st?.freeGold ?? st?.zeny ?? p.lastZeny ?? 0) || 0));
    const vaultCoins = Math.max(0, Math.floor(Number(st?.vaultCoins ?? p.lastVaultCoins ?? 0) || 0));
    const baseLv = Math.max(1, Math.floor(Number(st?.baseLv ?? p.lastBaseLv ?? 1) || 1));
    const hasPremium = Boolean(st?.hasPremium || Number(p.lastPremiumUntil) > Date.now());
    const usableVaultCoins = hasPremium ? vaultCoins : 0;
    const reqLv = Number(st?.tradeLevel || 31) === 45 ? 31 : Number(st?.tradeLevel || 31);
    const tradeLockMsg = String(st?.tradeLockMsg || '').trim() || (baseLv < reqLv ? `ต้อง Lv.${reqLv}+ (ตอนนี้ Lv.${baseLv})` : '');
    const canMarket = Boolean(isOnline && !tradeLockMsg && !st?.isJailed && !st?.isBanned);
    const pidStr = String(p.id);
    const isBotStarted = Boolean(
      isOnline && (
        st?.isBotRunning ||
        st?.autoLoop ||
        st?.stealthMarketBusy ||
        st?.stealthSavedBotRunning ||
        activeBurstProfiles.has(pidStr)
      )
    );
    return {
      profileId: pidStr,
      profileName: String(p.name || p.lastCharName || p.id),
      charName: String(st?.charName || p.lastCharName || p.charName || p.name || p.id),
      charClass: String(st?.charClass || p.lastCharClass || ''),
      debugPort: p.debugPort || 0,
      serverKey: srv.key,
      serverLabel: srv.label,
      baseLv,
      freeGold,
      vaultCoins,
      usableVaultCoins,
      spendableCoins: config.withdrawSenderVault ? (freeGold + usableVaultCoins) : freeGold,
      hasPremium,
      taxPct: hasPremium ? 10 : 15,
      maxMarketSlots: hasPremium ? 20 : 3,
      channel: Number(st?.channel || 0) || null,
      mapName: String(st?.map || st?.mapId || ''),
      isRunning: running,
      isOnline,
      isBotStarted,
      canMarket,
      tradeLockMsg
    };
  }

  // ==================== IN-CLIENT SAFE MARKET PRIMITIVES (EVAL VIA DEBUG PORT) ====================

  async function evalClient(profile, code, timeoutMs = 15000) {
    if (!profile || !profile.debugPort) return { ok: false, error: 'profile-offline' };
    const hardTimeoutMs = Math.max(3000, Number(timeoutMs) || 15000) + 4000;
    let hardTimer = null;
    try {
      const raw = await Promise.race([
        evalProfilePort(profile.debugPort, code, timeoutMs),
        new Promise((resolve) => {
          hardTimer = setTimeout(() => {
            resolve({ ok: false, error: 'eval-timeout' });
          }, hardTimeoutMs);
        })
      ]);
      return unpackEval(raw);
    } catch (e) {
      return { ok: false, error: e?.message || String(e) };
    } finally {
      if (hardTimer) {
        clearTimeout(hardTimer);
        hardTimer = null;
      }
    }
  }

  // Inspect live freeGold, vault, overLeft, taxPct, open market slots, and safe spare weapons in bag
  async function inspectClientMarketReady(profile, trackedUidsArr = [], blockedUidsArr = []) {
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const game = NC?.game;
        const p = game?.player;
        const W = NC?.OnlineWorld;
        if (!NC || !game || !p || !W || !W.ready || !NC.Online?.on) {
          return { ok: false, error: 'ตัวละครออฟไลน์หรือยังไม่ได้เข้าเกม' };
        }
        const F = NC.FreeTrade || {};
        const isPrem = Boolean(NC.PremiumOnline?.has?.() || (F.premium && F.premium()));
        const rules = NC.Premium?.RULES?.market || {};
        const maxSlots = isPrem ? (Number(rules.listings) || 20) : (Number(rules.listingsFree) || 3);
        const taxPct = isPrem ? (Number(rules.taxPct) || 10) : (Number(rules.taxPctFree) || 15);
        const depositPct = Number(rules.depositPct) || 2;
        const mktLock = (typeof F.marketLock === 'function' ? String(F.marketLock() || '') : '') ||
                        (typeof F.lock === 'function' ? String(F.lock() || '') : '');
        const blocked = Boolean(typeof F.blocked === 'function' && F.blocked('market'));
        if (mktLock || blocked) {
          return { ok: false, error: mktLock || 'ติดเงื่อนไขไม่สามารถใช้งานตลาดกลางได้' };
        }

        // Refresh active listings from server reliably via eventHooks + NC.CMarket.state().mine
        const mine = await new Promise((resolve) => {
          let done = false;
          const hook = (ev) => {
            if (done || !ev || ev.type !== 'cmarket' || ev.kind !== 'mine') return;
            const arr = Array.isArray(ev.mine) ? ev.mine : (Array.isArray(ev.listings) ? ev.listings : null);
            if (arr) { done = true; cleanup(); resolve(arr); }
          };
          const cleanup = () => {
            if (Array.isArray(W.eventHooks)) {
              const i = W.eventHooks.indexOf(hook);
              if (i >= 0) W.eventHooks.splice(i, 1);
            }
            clearTimeout(tm);
          };
          const tm = setTimeout(() => {
            if (!done) {
              done = true;
              cleanup();
              const cmState = typeof NC.CMarket?.state === 'function' ? NC.CMarket.state() : null;
              resolve(Array.isArray(cmState?.mine) ? cmState.mine : []);
            }
          }, 1200);
          if (Array.isArray(W.eventHooks)) W.eventHooks.push(hook);
          try { W.send({ action: 'cmarket', kind: 'mine' }); } catch (_) {}
        });
        const openListings = mine.filter(l => l && l.id && l.state === 'open');
        const freeSlots = Math.max(0, maxSlots - openListings.length);
        const botRunning = Boolean(window.__isBotRunning || window.__autoLoopEnabled || window.__stealthSavedBotRunning);

        const freeGold = (typeof NC.Bound?.free === 'function') ? (NC.Bound.free(p, 'gold') | 0) : (p.coins | 0);
        const vault = NC.PremiumOnline?.state?.()?.vault;
        const vaultCoins = (vault && typeof vault.coins === 'number') ? (vault.coins | 0) : (Number(window.__lastKnownVaultCoins) || 0);
        const overLeft = (typeof F.overLeft === 'function') ? F.overLeft() : null;

        // Safe spare weapons in bag (NEVER worn, NEVER kept/locked, NEVER bound/set/kit, NEVER upgraded/high-grade unless tracked)
        const trackedSet = new Set(${JSON.stringify(trackedUidsArr.map(Number))});
        const blockedSet = new Set(${JSON.stringify((blockedUidsArr || []).map(Number))});
        const G = NC.GEAR;
        const worn = G?.wornUids ? G.wornUids(p) : new Set(Object.values(p.wu || {}));
        const bag = (typeof G?.bag === 'function' ? G.bag(p) : p.bag) || [];
        const heldGear = (typeof NC.PremiumOnline?.held === 'function') ? (NC.PremiumOnline.held(p, 'item') || []) : null;
        const heldUids = Array.isArray(heldGear) ? new Set(heldGear.map(x => Number(x?.u)).filter(Boolean)) : null;

        const spareWeapons = [];
        for (const c of bag) {
          if (!c || !c.id || !c.u) continue;
          if (blockedSet.has(Number(c.u))) continue;
          if (worn.has(c.u)) continue;
          if (NC.SetKeep?.piece && NC.SetKeep.piece(p, c)) continue;
          if (c.lk || (NC.isBound && NC.isBound(c.id)) || (NC.isKitPiece && NC.isKitPiece(c.id)) || (NC.isHeroBound && NC.isHeroBound(c.id))) continue;
          const it = NC.ITEMS?.[c.id];
          if (!it || it.slot !== 'weapon') continue;
          const isTracked = trackedSet.has(Number(c.u));
          const locked = Boolean(
            (typeof NC.GearKeep?.kept === 'function' && NC.GearKeep.kept(c)) ||
            (typeof G?.kept === 'function' && G.kept(c)) ||
            (typeof NC.invLocked === 'function' && NC.invLocked(c.u))
          );
          if (locked) continue;
          const isFree = heldUids ? heldUids.has(Number(c.u)) : (!c.bd && !(G?.noSale && G.noSale(c)));
          if (!isFree) continue;
          // Unless explicitly bought by this consolidator, only allow plain unupgraded spare weapons (ref===0, g<=1, !sh, no socketed runes)
          const hasRunes = Array.isArray(c.runes) && c.runes.some(Boolean);
          if (!isTracked) {
            if ((Number(c.ref) || 0) > 0 || (Number(c.g) || 0) > 1 || c.sh || hasRunes) continue;
            if (it.rarity === 'legend' || it.rarity === 'mythic') continue;
          }
          const refPrice = (typeof F.refOf === 'function') ? (Number(F.refOf('item', c.id, c)) || 100) : 100;
          const bKind = (typeof F.kindOf === 'function') ? F.kindOf('item', c.id) : 'gear';
          const band = (typeof F.band === 'function' ? F.band(refPrice, bKind) : null) || [Math.max(1, Math.floor(refPrice * 0.5)), 9999999];
          spareWeapons.push({
            id: c.id,
            u: Number(c.u),
            name: (typeof NC.copyName === 'function') ? NC.copyName(c) : (it.name || c.id),
            lv: Number(it.lvReq || it.wc?.lv || 0),
            rarity: String(it.rarity || 'common'),
            refPrice,
            band,
            isTracked
          });
        }
        // Prefer tracked weapons first, then highest level / highest refPrice weapons!
        spareWeapons.sort((a, b) => (b.isTracked ? 1 : 0) - (a.isTracked ? 1 : 0) || (b.lv - a.lv) || (b.refPrice - a.refPrice));

        return {
          ok: true,
          charName: String(p.name || ''),
          lv: Number(p.lv || 1),
          mapId: String(game.mapId || ''),
          freeGold,
          vaultCoins,
          isPrem,
          taxPct,
          depositPct,
          maxSlots,
          openSlotCount: openListings.length,
          freeSlots,
          mineTruncated: mine.length >= 200,
          botRunning,
          overLeft: (overLeft === null || overLeft === undefined) ? null : Number(overLeft),
          bagCount: bag.length,
          spareWeapons: spareWeapons.slice(0, 12)
        };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 12000);
  }

  // Move character safely to Camp beside Uncle Coco (pausing combat/auto-farm cleanly for this short burst)
  async function moveClientNearCoco(profile) {
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const game = NC?.game;
        const p = game?.player;
        const W = NC?.OnlineWorld;
        if (!NC || !game || !p || !W || !W.ready) return { ok: false, error: 'offline' };

        if (window.__stealthSavedBotRunning === undefined) {
          window.__stealthSavedBotRunning = Boolean(window.__isBotRunning);
        }
        window.__stealthMarketBusy = true;

        const restoreControl = () => {
          try {
            window.__stealthMarketBusy = false;
            const shouldResume = Boolean(window.__stealthSavedBotRunning);
            window.__stealthSavedBotRunning = undefined;
            if (shouldResume && !window.__isBotRunning && typeof window.startMasterBot === 'function') {
              window.startMasterBot('resume');
            }
          } catch (_) {}
        };

        // Pause auto-farm cleanly while shopping at Uncle Coco
        try {
          if (NC.QuestAuto?.on) NC.QuestAuto.stop?.('ตลาดกลาง');
          if (NC.Auto?.on) {
            if (typeof NC.Auto.stop === 'function') NC.Auto.stop(game, 'ตลาดกลาง');
            else NC.Auto.toggle?.(game);
          }
          if (NC.Travel?.on) NC.Travel.stop?.('');
        } catch (_) {}
        if (window.__isBotRunning) {
          try { window.stopMasterBot?.(); } catch (_) {}
        }

        // Ack free trade rules silently if needed
        try {
          if (NC.FreeTrade?.ack && !NC.FreeTrade.acked?.()) {
            const k = NC.FreeTrade.ACK_KEY || 'nightcamp.ftack.v1';
            const raw = JSON.parse(localStorage.getItem(k) || '{}');
            raw[String(p.id || p.name || '-')] = Date.now();
            localStorage.setItem(k, JSON.stringify(raw));
          }
        } catch (_) {}

        const coco = NC.Shop?.npc || { x: 1604, y: 2562 };
        const talkR = Math.min(115, Math.max(60, Number(NC.Shop?.talk) || 95));
        const startedNearCoco = Boolean(
          game.mapId === 'camp' &&
          Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y) <= talkR
        );
        const angle = (Math.random() * Math.PI * 1.4) - Math.PI * 0.7;
        const dist = 32 + Math.random() * 38;
        const tx = Math.round(coco.x + Math.cos(angle) * dist);
        const ty = Math.round(coco.y + Math.sin(angle) * dist);

        // Warp to camp if outside camp (uses official NC.Econ.warp first, fallback to NC.Travel.go!)
        if (game.mapId !== 'camp') {
          const dl = Date.now() + 28000;
          let warpSentAt = 0;
          let warpAttempts = 0;
          while (game.mapId !== 'camp' && Date.now() < dl) {
            const snapDead = Boolean(W?.snap?.self && W.snap.self.dead > 0);
            const fallenOpen = Boolean(NC.P3Fallen?.isOpen && NC.P3Fallen.isOpen());
            const goBtn = document.querySelector('#p3f-go:not([disabled])');
            if (p.dead > 0 || snapDead || fallenOpen || (goBtn && goBtn.offsetWidth > 0)) {
              try {
                if (typeof NC.P3Fallen?.go === 'function') NC.P3Fallen.go();
                else if (goBtn) goBtn.click();
                else if (typeof NC.Online?.action === 'function') NC.Online.action({ action: 'revive' });
                else W.send({ action: 'revive' });
              } catch (_) {}
              await new Promise(r => setTimeout(r, 1500));
              continue;
            }
            if (warpAttempts < 3 && Date.now() - warpSentAt > 2000 && typeof NC.Econ?.warp === 'function') {
              warpSentAt = Date.now();
              warpAttempts++;
              try { NC.Econ.warp(game, 'camp', { auto: true }); } catch (_) {}
            } else if (warpAttempts >= 3 && (!NC.Travel?.on || NC.Travel?.target?.map !== 'camp')) {
              try { NC.Travel?.go?.(game, { map: 'camp', x: tx, y: ty, r: 40, name: 'ลุงโกโก้' }); } catch (_) {}
            }
            await new Promise(r => setTimeout(r, 400));
          }
          try { NC.Travel?.stop?.(''); } catch (_) {}
        }

        if (game.mapId !== 'camp') {
          const stuckMap = game.mapId;
          restoreControl();
          return { ok: false, error: 'วาร์ปกลับค่ายไม่สำเร็จ (ค้างที่แมพ ' + stuckMap + ')' };
        }

        // Walk strictly inside Uncle Coco talk radius (Sh.talk + 40 in sq/cmarket.js)
        const curDist = Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y);
        const targetStopDist = Math.max(55, talkR - 10);
        if (curDist > talkR) {
          const walkDl = Date.now() + 14000;
          try { NC.Travel?.go?.(game, { map: 'camp', x: tx, y: ty, r: 35, name: 'ลุงโกโก้' }); } catch (_) {}
          while (Date.now() < walkDl) {
            await new Promise(r => setTimeout(r, 240));
            const dNow = Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y);
            if (dNow <= targetStopDist) break;
            if (!NC.Travel?.on && Date.now() + 11500 < walkDl) {
              try { NC.Travel?.go?.(game, { map: 'camp', x: tx, y: ty, r: 35, name: 'ลุงโกโก้' }); } catch (_) {}
            }
          }
          try { NC.Travel?.stop?.(''); NC.Travel?.cancel?.(game); } catch (_) {}
        }

        const finalDist = Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y);
        if (finalDist > talkR + 30) {
          restoreControl();
          return { ok: false, error: 'เดินเข้าไปใกล้ลุงโกโก้ไม่สำเร็จ (ระยะ ' + Math.round(finalDist) + 'px)' };
        }

        return { ok: true, mapId: game.mapId, dist: Math.round(finalDist), alreadyNearCoco: startedNearCoco };
      } catch (e) {
        try {
          window.__stealthMarketBusy = false;
          const shouldResume = Boolean(window.__stealthSavedBotRunning);
          window.__stealthSavedBotRunning = undefined;
          if (shouldResume && !window.__isBotRunning && typeof window.startMasterBot === 'function') {
            window.startMasterBot('resume');
          }
        } catch (_) {}
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 35000);
  }

  // Resume normal farming after a Coco market burst (so character farms organically during multi-minute waits!)
  async function releaseClientToFarm(profile) {
    return await evalClient(profile, `(() => {
      try {
        window.__stealthMarketBusy = false;
        const shouldResume = Boolean(window.__stealthSavedBotRunning);
        window.__stealthSavedBotRunning = undefined;
        if (shouldResume && !window.__isBotRunning && typeof window.startMasterBot === 'function') {
          window.startMasterBot('resume');
        }
        return { ok: true, resumed: shouldResume };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 6000);
  }

  // Query Central Market via a temporary 1-shot eventHook on NC.OnlineWorld (never disturbs bot.js!)
  async function searchClientMarket(profile, findObj) {
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const W = NC?.OnlineWorld;
        if (!NC || !W || !W.ready || !Array.isArray(W.eventHooks)) return { ok: false, error: 'offline' };
        const cmd = { action: 'cmarket', kind: 'find', find: ${JSON.stringify(findObj)} };
        const result = await new Promise((resolve) => {
          let done = false;
          let targetSeq = null;
          const sentAt = Date.now();
          const hook = (ev) => {
            if (done || !ev || ev.type !== 'cmarket' || ev.kind !== 'find') return;
            if (targetSeq && ev.seq && ev.seq !== targetSeq) return;
            if (Date.now() - sentAt > 6500) return;
            done = true;
            cleanup();
            const list = Array.isArray(ev.listings?.list) ? ev.listings.list : [];
            resolve({ ok: true, total: Number(ev.listings?.total || list.length), list });
          };
          const cleanup = () => {
            const idx = W.eventHooks.indexOf(hook);
            if (idx >= 0) W.eventHooks.splice(idx, 1);
            clearTimeout(timer);
          };
          const timer = setTimeout(() => {
            if (!done) { done = true; cleanup(); resolve({ ok: true, total: 0, list: [], timeout: true }); }
          }, 5200);
          W.eventHooks.push(hook);
          W.send(cmd);
          try { if (typeof W.commandSeq === 'function') targetSeq = W.commandSeq(cmd); } catch (_) {}
        });
        const F = NC.FreeTrade || {};
        const CM = NC.CMarket || {};
        const POT_FALLBACK = {
          red: 'ยาแดงขวดเล็ก',
          red_m: 'ยาแดงขวดกลาง',
          red_l: 'ยาแดงขวดใหญ่',
          blue: 'ยาฟ้าขวดเล็ก',
          blue_m: 'ยาฟ้าขวดกลาง',
          blue_l: 'ยาฟ้าขวดใหญ่'
        };
        const resolveItemName = (l, it) => {
          if (l.copy && typeof NC.copyName === 'function') return NC.copyName(l.copy);
          if (it && it.name) return String(it.name);
          const id = String(l.itemId || '');
          const potDef = (Array.isArray(NC.POT?.LIST) ? NC.POT.LIST.find(x => x && x.id === id) : null)
            || (Array.isArray(NC.Shop?.POTIONS) ? NC.Shop.POTIONS.find(x => x && x.id === id) : null);
          if (potDef && potDef.name) return String(potDef.name);
          if (POT_FALLBACK[id]) return POT_FALLBACK[id];
          return id;
        };
        const enriched = (result.list || []).map(l => {
          if (!l || !l.id) return null;
          const it = NC.ITEMS?.[l.itemId] || NC.MATERIALS?.[l.itemId] || {};
          const br = (typeof CM.buyRule === 'function') ? CM.buyRule(l) : { ok: !l.mine, maxN: l.n || 1, why: '' };
          const refPrice = (typeof F.refOf === 'function') ? (Number(F.refOf(l.k, l.itemId, l.copy)) || 0) : 0;
          return {
            id: String(l.id),
            k: String(l.k || 'mat'),
            itemId: String(l.itemId || ''),
            name: resolveItemName(l, it),
            slot: String(it.slot || ''),
            lv: Number(it.lvReq || it.wc?.lv || 0),
            rarity: String(it.rarity || 'common'),
            price: Number(l.price) || 0,
            n: Number(l.n) || 1,
            seller: String(l.seller || ''),
            mine: Boolean(l.mine),
            buyOk: Boolean(br && br.ok),
            maxBuyN: Number(br?.maxN ?? l.n ?? 1),
            refPrice,
            band: Array.isArray(l.band) ? l.band : null
          };
        }).filter(Boolean);
        return { ok: true, total: result.total, list: enriched };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 9000);
  }

  // Buy a specific Central Market listing & verify freeGold drop (+ capture newly arrived weapon UID if equipment!)
  async function buyClientMarketListing(profile, listingId, count = 1, expectEquipment = false) {
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const p = NC?.game?.player;
        const W = NC?.OnlineWorld;
        if (!NC || !p || !W || !W.ready) return { ok: false, error: 'offline' };
        const G = NC.GEAR;
        const getBag = () => (typeof G?.bag === 'function' ? G.bag(p) : p.bag) || [];
        const beforeGold = (typeof NC.Bound?.free === 'function') ? (NC.Bound.free(p, 'gold') | 0) : (p.coins | 0);
        const beforeUids = new Set(getBag().map(c => Number(c?.u)).filter(Boolean));

        W.send({ action: 'cmarket', kind: 'buy', listingId: ${JSON.stringify(listingId)}, count: ${Math.max(1, Math.floor(count))} });

        let afterGold = beforeGold;
        let newWeapon = null;
        for (let i = 0; i < 24; i++) {
          await new Promise(r => setTimeout(r, 150));
          afterGold = (typeof NC.Bound?.free === 'function') ? (NC.Bound.free(p, 'gold') | 0) : (p.coins | 0);
          if (${expectEquipment ? 'true' : 'false'}) {
            const added = getBag().find(c => c && c.u && !beforeUids.has(Number(c.u)));
            if (added) {
              const it = NC.ITEMS?.[added.id] || {};
              const F = NC.FreeTrade || {};
              const refPrice = (typeof F.refOf === 'function') ? (Number(F.refOf('item', added.id, added)) || 100) : 100;
              const bKind = (typeof F.kindOf === 'function') ? F.kindOf('item', added.id) : 'gear';
              const band = (typeof F.band === 'function' ? F.band(refPrice, bKind) : null) || [Math.max(1, Math.floor(refPrice * 0.5)), 9999999];
              newWeapon = {
                id: added.id,
                u: Number(added.u),
                name: (typeof NC.copyName === 'function') ? NC.copyName(added) : (it.name || added.id),
                lv: Number(it.lvReq || it.wc?.lv || 0),
                refPrice,
                band
              };
            }
          }
          if (afterGold < beforeGold && (!${expectEquipment ? 'true' : 'false'} || newWeapon)) break;
        }

        // Fallback: if gold was spent for equipment and item went to mail instead of bag, claim mail once
        if (afterGold < beforeGold && ${expectEquipment ? 'true' : 'false'} && !newWeapon && typeof NC.Online?.rpc === 'function') {
          try { await NC.Online.rpc('nc_mail_claim_all', {}); } catch (_) {}
          await new Promise(r => setTimeout(r, 650));
          const added = getBag().find(c => c && c.u && !beforeUids.has(Number(c.u)));
          if (added) {
            const it = NC.ITEMS?.[added.id] || {};
            const F = NC.FreeTrade || {};
            const refPrice = (typeof F.refOf === 'function') ? (Number(F.refOf('item', added.id, added)) || 100) : 100;
            const bKind = (typeof F.kindOf === 'function') ? F.kindOf('item', added.id) : 'gear';
            const band = (typeof F.band === 'function' ? F.band(refPrice, bKind) : null) || [Math.max(1, Math.floor(refPrice * 0.5)), 9999999];
            newWeapon = {
              id: added.id,
              u: Number(added.u),
              name: (typeof NC.copyName === 'function') ? NC.copyName(added) : (it.name || added.id),
              lv: Number(it.lvReq || it.wc?.lv || 0),
              refPrice,
              band
            };
          }
        }

        const spent = Math.max(0, beforeGold - afterGold);
        return {
          ok: spent > 0,
          spent,
          beforeGold,
          afterGold,
          newWeapon,
          error: spent > 0 ? '' : 'ซื้อไม่สำเร็จ (อาจถูกผู้เล่นอื่นซื้อตัดหน้าหรือติดเงื่อนไขตลาด)'
        };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 12000);
  }

  // If Receiver's Central Market listing slots are full, automatically cancel oldest/expired non-active listing(s) first (must already be near Uncle Coco!)
  async function ensureReceiverFreeMarketSlot(profile, protectedListingIds = [], options = {}) {
    const forceCancelCount = Math.max(0, Math.floor(Number(options && options.forceCancelCount) || 0));
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const p = NC?.game?.player;
        const W = NC?.OnlineWorld;
        if (!NC || !p || !W || !W.ready) return { ok: false, error: 'offline' };

        const F = NC.FreeTrade || {};
        const isPrem = Boolean(NC.PremiumOnline?.has?.() || (F.premium && F.premium()));
        const rules = NC.Premium?.RULES?.market || {};
        const maxSlots = isPrem ? (Number(rules.listings) || 20) : (Number(rules.listingsFree) || 3);
        const protectedSet = new Set(${JSON.stringify((protectedListingIds || []).map(String))});
        const forceCancelCount = ${forceCancelCount};

        const fetchMineRows = () => new Promise((resolve) => {
          let done = false;
          const hook = (ev) => {
            if (done || !ev || ev.type !== 'cmarket' || ev.kind !== 'mine') return;
            const arr = Array.isArray(ev.mine) ? ev.mine : (Array.isArray(ev.listings) ? ev.listings : null);
            if (arr) { done = true; cleanup(); resolve(arr); }
          };
          const cleanup = () => {
            if (Array.isArray(W.eventHooks)) {
              const i = W.eventHooks.indexOf(hook);
              if (i >= 0) W.eventHooks.splice(i, 1);
            }
            clearTimeout(tm);
          };
          const tm = setTimeout(() => {
            if (!done) {
              done = true;
              cleanup();
              const st = typeof NC.CMarket?.state === 'function' ? NC.CMarket.state() : null;
              resolve(Array.isArray(st?.mine) ? st.mine : []);
            }
          }, 1200);
          if (Array.isArray(W.eventHooks)) W.eventHooks.push(hook);
          try { W.send({ action: 'cmarket', kind: 'mine' }); } catch (_) {}
        });

        const mine0 = await fetchMineRows();
        const open0 = mine0.filter(l => l && l.id && l.state === 'open');
        if (forceCancelCount <= 0 && open0.length < maxSlots) {
          return { ok: true, canceledCount: 0, canceledItems: [], openSlotCount: open0.length, freeSlots: maxSlots - open0.length, maxSlots };
        }

        const nowMs = Date.now();
        const cancelable = open0.filter(l => !protectedSet.has(String(l.id)));
        if (cancelable.length === 0) {
          return {
            ok: false,
            canceledCount: 0,
            canceledItems: [],
            openSlotCount: open0.length,
            freeSlots: 0,
            maxSlots,
            error: open0.length === 0
              ? 'เซิร์ฟเวอร์แจ้งว่าช่องตลาดเต็ม แต่ไม่พบรายการเปิดขายในหน้าล่าสุดสำหรับยกเลิกอัตโนมัติ'
              : ('ช่องตลาดกลางเต็มด้วยรายการที่ระบบกำลังรอซื้ออยู่ตอนนี้ (' + open0.length + '/' + maxSlots + ')')
          };
        }

        // Prioritize expired listings first (0 extra deposit loss), then non-fresh (<60s old kept for other queue steps), then CHEAPEST total value first, tie-break by oldest!
        cancelable.sort((a, b) => {
          const expA = Number(a.expires || a.expiresAt) || 0;
          const expB = Number(b.expires || b.expiresAt) || 0;
          const isExpA = (expA > 0 && expA <= nowMs) ? 1 : 0;
          const isExpB = (expB > 0 && expB <= nowMs) ? 1 : 0;
          if (isExpA !== isExpB) return isExpB - isExpA;
          const atA = Number(a.at || a.createdAt) || 0;
          const atB = Number(b.at || b.createdAt) || 0;
          const isFreshA = (atA > 0 && (nowMs - atA) < 60000) ? 1 : 0;
          const isFreshB = (atB > 0 && (nowMs - atB) < 60000) ? 1 : 0;
          if (isFreshA !== isFreshB) return isFreshA - isFreshB;
          const valA = (Number(a.price) || 0) * Math.max(1, Number(a.n) || 1);
          const valB = (Number(b.price) || 0) * Math.max(1, Number(b.n) || 1);
          if (valA !== valB) return valA - valB;
          if (atA > 0 && atB > 0 && atA !== atB) return atA - atB;
          if (expA > 0 && expB > 0 && expA !== expB) return expA - expB;
          return 0;
        });

        const targetCancels = forceCancelCount > 0 ? Math.min(forceCancelCount, cancelable.length) : 0;
        const maxAttempts = forceCancelCount > 0
          ? Math.min(Math.max(4, targetCancels + 2), cancelable.length)
          : Math.min(4, cancelable.length);
        const canceledItems = [];
        let openAfter = open0.length;
        let lastUnlistErr = '';

        for (let attempt = 0; attempt < maxAttempts && (forceCancelCount > 0 ? canceledItems.length < targetCancels : openAfter >= maxSlots); attempt++) {
          const t = cancelable[attempt];
          const it = NC.ITEMS?.[t.itemId] || NC.MATERIALS?.[t.itemId] || {};
          const label = (t.copy && typeof NC.copyName === 'function') ? NC.copyName(t.copy) : String(it.name || t.itemId || t.id);
          const expT = Number(t.expires || t.expiresAt) || 0;
          const wasExpired = Boolean(expT > 0 && expT <= nowMs);
          const totalVal = (Number(t.price) || 0) * Math.max(1, Number(t.n) || 1);

          let unlistErr = '';
          const errHook = (ev) => {
            if (!ev) return;
            if (ev.type === 'error') {
              const rawMsg = ev.message || ev.error || 'unlist rejected';
              unlistErr = String((!/[ก-๙]/.test(rawMsg) && typeof W.thaiError === 'function' ? W.thaiError(ev) : rawMsg) || rawMsg);
              return;
            }
            if (ev.type === 'cmarket' && (ev.ok === false || ev.error)) {
              unlistErr = String(ev.error || ev.msg || 'unlist rejected');
            }
          };
          if (Array.isArray(W.eventHooks)) W.eventHooks.push(errHook);
          try { W.send({ action: 'cmarket', kind: 'unlist', listingId: t.id }); } catch (e) { unlistErr = String(e?.message || e); }

          const prevOpen = openAfter;
          let stillPresent = true;
          for (let poll = 0; poll < 5; poll++) {
            await new Promise(r => setTimeout(r, 450));
            const mineNow = await fetchMineRows();
            openAfter = mineNow.filter(l => l && l.id && l.state === 'open').length;
            stillPresent = mineNow.some(l => l && String(l.id) === String(t.id) && l.state === 'open');
            if (!stillPresent || unlistErr || (forceCancelCount <= 0 && openAfter < maxSlots)) break;
          }
          if (Array.isArray(W.eventHooks)) {
            const hi = W.eventHooks.indexOf(errHook);
            if (hi >= 0) W.eventHooks.splice(hi, 1);
          }

          if (!unlistErr && (!stillPresent || openAfter < prevOpen)) {
            canceledItems.push({ id: String(t.id), name: label, price: Number(t.price) || 0, totalVal, wasExpired });
          } else if (unlistErr) {
            lastUnlistErr = unlistErr;
          }
        }

        const freeSlots = Math.max(0, maxSlots - openAfter);
        const ok = forceCancelCount > 0 ? canceledItems.length > 0 : freeSlots > 0;
        const finalFreeSlots = forceCancelCount > 0 ? Math.max(canceledItems.length, freeSlots) : freeSlots;
        return {
          ok,
          canceledCount: canceledItems.length,
          canceledItems,
          openSlotCount: openAfter,
          freeSlots: finalFreeSlots,
          maxSlots,
          error: ok ? '' : ('ยกเลิกรายการเก่าแล้วยังไม่มีช่องว่าง (' + openAfter + '/' + maxSlots + (lastUnlistErr ? ': ' + lastUnlistErr : '') + ')')
        };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 18000);
  }

  // Receiver lists a specific weapon (auto-cancelling oldest listing if full + auto-withdrawing 2% deposit from Shared Vault if needed) & returns exact listingId!
  async function listReceiverWeapon(profile, weapon, listPrice, protectedListingIds = [], autoCancelIfFull = true) {
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const p = NC?.game?.player;
        const W = NC?.OnlineWorld;
        if (!NC || !p || !W || !W.ready) return { ok: false, error: 'offline' };

        const F = NC.FreeTrade || {};
        const isPrem = Boolean(NC.PremiumOnline?.has?.() || (F.premium && F.premium()));
        const rules = NC.Premium?.RULES?.market || {};
        const maxSlots = isPrem ? (Number(rules.listings) || 20) : (Number(rules.listingsFree) || 3);
        const protectedSet = new Set(${JSON.stringify((protectedListingIds || []).map(String))});

        const price = Math.floor(Number(${Number(listPrice)}) || 0);
        const dep = Math.max(1, Math.floor((price * 2) / 100));
        let freeGold = (typeof NC.Bound?.free === 'function') ? (NC.Bound.free(p, 'gold') | 0) : (p.coins | 0);

        // If short on 2% deposit and has Premium Vault, withdraw deposit automatically
        if (freeGold < dep && isPrem) {
          try { W.send({ action: 'vault', kind: 'open' }); } catch (_) {}
          await new Promise(r => setTimeout(r, 700));
          const vault = NC.PremiumOnline?.state?.()?.vault;
          const vCoins = Number(vault?.coins || 0);
          if (freeGold + vCoins >= dep) {
            const wAmt = Math.min(vCoins, Math.max(200, dep + 400 - freeGold));
            try { W.send({ action: 'vault', kind: 'coinsOut', coins: wAmt }); } catch (_) {}
            await new Promise(r => setTimeout(r, 850));
            freeGold = (typeof NC.Bound?.free === 'function') ? (NC.Bound.free(p, 'gold') | 0) : (p.coins | 0);
          }
          try { W.send({ action: 'vault', kind: 'close' }); } catch (_) {}
        }

        if (freeGold < dep) {
          return { ok: false, error: 'ตัวรับเงินมีเหรียญไม่พอจ่ายค่ามัดจำลงขาย 2% (ต้องการ ' + dep.toLocaleString() + 'g · มี ' + freeGold.toLocaleString() + 'g)' };
        }

        // Snapshot existing listing IDs before posting (supports both eventHook and NC.CMarket.state().mine)
        const fetchMineRows = () => new Promise((resolve) => {
          let done = false;
          const hook = (ev) => {
            if (done || !ev || ev.type !== 'cmarket' || ev.kind !== 'mine') return;
            const arr = Array.isArray(ev.mine) ? ev.mine : (Array.isArray(ev.listings) ? ev.listings : null);
            if (arr) { done = true; cleanup(); resolve(arr); }
          };
          const cleanup = () => {
            if (Array.isArray(W.eventHooks)) {
              const i = W.eventHooks.indexOf(hook);
              if (i >= 0) W.eventHooks.splice(i, 1);
            }
            clearTimeout(tm);
          };
          const tm = setTimeout(() => {
            if (!done) {
              done = true;
              cleanup();
              const st = typeof NC.CMarket?.state === 'function' ? NC.CMarket.state() : null;
              resolve(Array.isArray(st?.mine) ? st.mine : []);
            }
          }, 1200);
          if (Array.isArray(W.eventHooks)) W.eventHooks.push(hook);
          try { W.send({ action: 'cmarket', kind: 'mine' }); } catch (_) {}
        });

        const slotFullRe = /ลงขายได้พร้อมกัน\s*\d+\s*รายการ|ถอนรายการเก่าก่อน|ช่อง(?:ตลาด|วางขาย).*เต็ม|listing\s*limit|max\s*listings|too\s*many\s*listings|slot(?:s)?\s*full/i;
        const sortCancelableListings = (list, nowMs) => {
          return list.slice().sort((a, b) => {
            const expA = Number(a.expires || a.expiresAt) || 0;
            const expB = Number(b.expires || b.expiresAt) || 0;
            const isExpA = (expA > 0 && expA <= nowMs) ? 1 : 0;
            const isExpB = (expB > 0 && expB <= nowMs) ? 1 : 0;
            if (isExpA !== isExpB) return isExpB - isExpA;
            const atA = Number(a.at || a.createdAt) || 0;
            const atB = Number(b.at || b.createdAt) || 0;
            const isFreshA = (atA > 0 && (nowMs - atA) < 60000) ? 1 : 0;
            const isFreshB = (atB > 0 && (nowMs - atB) < 60000) ? 1 : 0;
            if (isFreshA !== isFreshB) return isFreshA - isFreshB;
            const valA = (Number(a.price) || 0) * Math.max(1, Number(a.n) || 1);
            const valB = (Number(b.price) || 0) * Math.max(1, Number(b.n) || 1);
            if (valA !== valB) return valA - valB;
            if (atA > 0 && atB > 0 && atA !== atB) return atA - atB;
            if (expA > 0 && expB > 0 && expA !== expB) return expA - expB;
            return 0;
          });
        };

        let mineBefore = await fetchMineRows();
        const openBefore = mineBefore.filter(l => l && l.id && l.state === 'open');
        const autoCanceled = [];
        const autoCanceledDetails = [];
        if (${autoCancelIfFull ? 'true' : 'false'} && openBefore.length >= maxSlots) {
          const nowMs = Date.now();
          const cancelable = sortCancelableListings(
            openBefore.filter(l => !protectedSet.has(String(l.id))),
            nowMs
          );
          const need = Math.max(1, (openBefore.length - maxSlots) + 1);
          for (const t of cancelable.slice(0, need)) {
            const it = NC.ITEMS?.[t.itemId] || NC.MATERIALS?.[t.itemId] || {};
            const label = (t.copy && typeof NC.copyName === 'function') ? NC.copyName(t.copy) : String(it.name || t.itemId || t.id);
            const expT = Number(t.expires || t.expiresAt) || 0;
            const wasExpired = Boolean(expT > 0 && expT <= nowMs);
            const totalVal = (Number(t.price) || 0) * Math.max(1, Number(t.n) || 1);
            autoCanceled.push(label);
            autoCanceledDetails.push({ id: String(t.id), name: label, price: Number(t.price) || 0, totalVal, wasExpired });
            try { W.send({ action: 'cmarket', kind: 'unlist', listingId: t.id }); } catch (_) {}
            await new Promise(r => setTimeout(r, 260));
          }
          for (let i = 0; i < 8; i++) {
            await new Promise(r => setTimeout(r, 450));
            mineBefore = await fetchMineRows();
            if (mineBefore.filter(l => l && l.id && l.state === 'open').length < maxSlots) break;
          }
        }
        let prevIds = new Set(mineBefore.map(x => String(x?.id || '')).filter(Boolean));
        const targetUid = Number(${Number(weapon.u)});
        const curBagList = (typeof NC.GEAR?.bag === 'function' ? NC.GEAR.bag(p) : p.bag) || [];
        const curItemObj = curBagList.find(x => x && Number(x.u) === targetUid);
        const curWorn = NC.GEAR?.wornUids ? NC.GEAR.wornUids(p) : new Set(Object.values(p.wu || {}));
        if (!curItemObj) {
          return { ok: false, itemRejected: true, error: 'ไม่พบอาวุธในกระเป๋าตัวรับแล้ว (u:' + targetUid + ')' };
        }
        if (curWorn.has(targetUid) || (NC.SetKeep?.piece && NC.SetKeep.piece(p, curItemObj))) {
          return { ok: false, itemRejected: true, error: 'อาวุธถูกสวมใส่อยู่หรือติดอยู่ในเซตอาวุธ (u:' + targetUid + ')' };
        }
        if (curItemObj.bd || curItemObj.lk || (NC.GEAR?.kept && NC.GEAR.kept(curItemObj))) {
          return { ok: false, itemRejected: true, error: 'อาวุธติดสถานะผูกมัดหรือล็อกอยู่ (u:' + targetUid + ')' };
        }
        if (NC.Shop?.npc && NC.game?.world && NC.dist && Number.isFinite(p.x) && Number.isFinite(p.y)) {
          const sh = NC.Shop;
          const dCoco = NC.dist(p.x, p.y, sh.npc.x, sh.npc.y);
          if (dCoco >= (Number(sh.talk) || 95) + 40) {
            return { ok: false, distanceError: true, error: 'ยืนห่างจากร้านลุงโกโก้เกินไป (' + Math.round(dCoco) + 'px)' };
          }
        }

        const attemptListOnce = async (prevIdsSet) => {
          let listServerErr = '';
          let listAcked = false;
          let ackListingId = '';
          const listEventHook = (ev) => {
            if (!ev) return;
            if (ev.type === 'error') {
              const rawMsg = ev.message || ev.error || 'server error';
              listServerErr = String((!/[ก-๙]/.test(rawMsg) && typeof W.thaiError === 'function' ? W.thaiError(ev) : rawMsg) || rawMsg);
              return;
            }
            if (ev.type === 'cmarket') {
              if (ev.ok === false || ev.error) {
                listServerErr = String(ev.error || ev.msg || 'listing rejected');
              } else if (ev.kind === 'list') {
                listAcked = true;
                const candId = ev.listingId || ev.listing?.id || ev.id;
                if (candId) ackListingId = String(candId);
              }
            }
          };
          if (Array.isArray(W.eventHooks)) W.eventHooks.push(listEventHook);

          let created = null;
          try {
            W.send({
              action: 'cmarket',
              kind: 'list',
              price,
              thing: { k: 'item', id: ${JSON.stringify(weapon.id)}, u: targetUid }
            });

            for (let i = 0; i < (listAcked ? 14 : 16); i++) {
              if (listServerErr) break;
              if (ackListingId && !prevIdsSet.has(ackListingId)) {
                created = {
                  id: ackListingId,
                  itemId: ${JSON.stringify(weapon.id)},
                  price,
                  state: 'open'
                };
                break;
              }
              await new Promise(r => setTimeout(r, 220));
              if (listServerErr) break;
              if (ackListingId && !prevIdsSet.has(ackListingId)) {
                created = {
                  id: ackListingId,
                  itemId: ${JSON.stringify(weapon.id)},
                  price,
                  state: 'open'
                };
                break;
              }
              const mineNow = await fetchMineRows();
              created = mineNow.find(l =>
                l && l.id && !prevIdsSet.has(String(l.id)) &&
                l.itemId === ${JSON.stringify(weapon.id)} &&
                Number(l.price) === price &&
                l.state === 'open'
              );
              if (created) break;
            }
          } finally {
            if (Array.isArray(W.eventHooks)) {
              const hi = W.eventHooks.indexOf(listEventHook);
              if (hi >= 0) W.eventHooks.splice(hi, 1);
            }
          }
          return {
            created,
            listServerErr,
            slotFullRejected: Boolean(listServerErr && slotFullRe.test(listServerErr))
          };
        };

        let attempt = await attemptListOnce(prevIds);
        let reactiveAttempted = false;
        let reactiveUnlisted = false;

        // Reactive auto-unlist fallback: even if local 'mine' cache had < maxSlots visible 'open' rows
        // (e.g. server 'mine' truncated at 200 history items leaving 18 open visible while 20/20 are active),
        // when server explicitly rejects 'cmarket list' due to slot limit, unlist cheapest/oldest open item and retry!
        if (!attempt.created && attempt.slotFullRejected && ${autoCancelIfFull ? 'true' : 'false'}) {
          reactiveAttempted = true;
          const triedUnlistIds = new Set();
          let successfulUnlists = 0;
          for (let candLoop = 0; candLoop < 3 && successfulUnlists < 2 && !attempt.created && attempt.slotFullRejected; candLoop++) {
            const mineNow = await fetchMineRows();
            const nowMs = Date.now();
            const cancelable = sortCancelableListings(
              mineNow.filter(l =>
                l && l.id && l.state === 'open' &&
                !protectedSet.has(String(l.id)) &&
                !triedUnlistIds.has(String(l.id))
              ),
              nowMs
            );
            if (cancelable.length === 0) break;

            const t = cancelable[0];
            triedUnlistIds.add(String(t.id));
            const it = NC.ITEMS?.[t.itemId] || NC.MATERIALS?.[t.itemId] || {};
            const label = (t.copy && typeof NC.copyName === 'function') ? NC.copyName(t.copy) : String(it.name || t.itemId || t.id);
            const expT = Number(t.expires || t.expiresAt) || 0;
            const wasExpired = Boolean(expT > 0 && expT <= nowMs);
            const totalVal = (Number(t.price) || 0) * Math.max(1, Number(t.n) || 1);

            let unlistErr = '';
            const unlistErrHook = (ev) => {
              if (!ev) return;
              if (ev.type === 'error') {
                const rawMsg = ev.message || ev.error || 'unlist rejected';
                unlistErr = String((!/[ก-๙]/.test(rawMsg) && typeof W.thaiError === 'function' ? W.thaiError(ev) : rawMsg) || rawMsg);
                return;
              }
              if (ev.type === 'cmarket' && (ev.ok === false || ev.error)) {
                unlistErr = String(ev.error || ev.msg || 'unlist rejected');
              }
            };
            if (Array.isArray(W.eventHooks)) W.eventHooks.push(unlistErrHook);
            let latestMine = mineNow;
            let stillPresent = true;
            try {
              try { W.send({ action: 'cmarket', kind: 'unlist', listingId: t.id }); } catch (e) { unlistErr = String(e?.message || e); }
              for (let poll = 0; poll < 5; poll++) {
                await new Promise(r => setTimeout(r, 400));
                latestMine = await fetchMineRows();
                stillPresent = latestMine.some(l => l && String(l.id) === String(t.id) && l.state === 'open');
                if (!stillPresent || unlistErr) break;
              }
            } finally {
              if (Array.isArray(W.eventHooks)) {
                const hi = W.eventHooks.indexOf(unlistErrHook);
                if (hi >= 0) W.eventHooks.splice(hi, 1);
              }
            }
            if (unlistErr || stillPresent) continue;

            successfulUnlists++;
            reactiveUnlisted = true;
            autoCanceled.push(label);
            autoCanceledDetails.push({ id: String(t.id), name: label, price: Number(t.price) || 0, totalVal, wasExpired });
            prevIds = new Set(latestMine.map(x => String(x?.id || '')).filter(Boolean));
            const stillHasWeapon = ((typeof NC.GEAR?.bag === 'function' ? NC.GEAR.bag(p) : p.bag) || []).some(x => x && Number(x.u) === targetUid);
            if (!stillHasWeapon) break;
            attempt = await attemptListOnce(prevIds);
          }
        }

        const created = attempt.created;
        const listServerErr = attempt.listServerErr;
        if (!created) {
          const slotFullRejected = Boolean(attempt.slotFullRejected);
          const itemRejected = Boolean(
            !slotFullRejected && (
              !listServerErr ||
              /สวมอยู่|ผูก|ล็อก|ไม่อยู่ในกระเป๋า|ขายไม่ได้|วางขายไม่ได้|ชุด|เซต|bound|worn|locked|not found/i.test(listServerErr)
            )
          );
          return {
            ok: false,
            serverError: listServerErr || '',
            slotFullRejected,
            itemRejected,
            reactiveAttempted,
            autoCanceled,
            autoCanceledDetails,
            error: listServerErr
              ? ('เซิร์ฟเวอร์ปฏิเสธการวางขาย: ' + listServerErr)
              : 'วางขายอาวุธไม่สำเร็จหรือไม่พบ listingId ใหม่บนชั้นขาย'
          };
        }
        return {
          ok: true,
          listingId: String(created.id),
          price,
          deposit: dep,
          itemId: created.itemId,
          autoCanceled,
          autoCanceledDetails,
          reactiveUnlisted
        };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 30000);
  }

  // Safely unlist an active JIT listing if cycle aborts/fails
  async function unlistReceiverListing(profile, listingId) {
    if (!profile || !listingId) return { ok: false };
    const nearRes = await moveClientNearCoco(profile);
    if (!nearRes.ok) return nearRes;
    try {
      const res = await evalClient(profile, `(async () => {
        try {
          const W = window.NC?.OnlineWorld;
          if (!W || !W.ready) return { ok: false, error: 'offline' };
          W.send({ action: 'cmarket', kind: 'unlist', listingId: ${JSON.stringify(listingId)} });
          await new Promise(r => setTimeout(r, 550));
          W.send({ action: 'cmarket', kind: 'mine' });
          return { ok: true };
        } catch (e) { return { ok: false, error: String(e?.message || e) }; }
      })()`, 8000);
      return res;
    } finally {
      await releaseClientToFarm(profile).catch(() => {});
    }
  }

  // Receiver claims sold proceeds via nc_mail_claim_all (works from ANY map!) + optional vault deposit
  async function claimReceiverMail(profile, depositVault = false) {
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const p = NC?.game?.player;
        if (!NC || !p || typeof NC.Online?.rpc !== 'function') return { ok: false, error: 'offline' };
        const before = Number(p.coins || 0);
        const rpcRes = await NC.Online.rpc('nc_mail_claim_all', {});
        let after = before;
        for (let i = 0; i < 6; i++) {
          await new Promise(r => setTimeout(r, 240));
          after = Number(p.coins || 0);
          if (after > before) break;
        }
        const rpcCoins = Number(rpcRes?.gold || rpcRes?.coins || rpcRes?.claimedGold || rpcRes?.totalGold || 0) || 0;
        const delta = Math.max(0, after - before, rpcCoins);
        return { ok: true, coinsBefore: before, coinsAfter: after, deltaCoins: delta, claimedCount: Number(rpcRes?.claimed || rpcRes?.count || 0) || 0 };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 12000);
  }

  // Optional: auto-withdraw Sender vault coins at Uncle Coco if user enabled withdrawSenderVault
  async function withdrawSenderVaultIfNeeded(profile, keepCoins) {
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const p = NC?.game?.player;
        const W = NC?.OnlineWorld;
        if (!NC || !p || !W || !W.ready) return { ok: false };
        if (!Boolean(NC.PremiumOnline?.has?.() || NC.FreeTrade?.premium?.())) {
          const fg = (typeof NC.Bound?.free === 'function') ? (NC.Bound.free(p, 'gold') | 0) : (p.coins | 0);
          return { ok: true, withdrew: 0, freeGold: Math.max(0, fg) };
        }
        const readFree = () => Math.max(0, (typeof NC.Bound?.free === 'function') ? (NC.Bound.free(p, 'gold') | 0) : (p.coins | 0));
        const freeBefore = readFree();
        W.send({ action: 'vault', kind: 'open' });
        const openDl = Date.now() + 2400;
        while (Date.now() < openDl) {
          await new Promise(r => setTimeout(r, 150));
          const st = NC.PremiumOnline?.state?.();
          if (st && st.vault && typeof st.vault.coins === 'number') break;
        }
        const vault = NC.PremiumOnline?.state?.()?.vault;
        const vCoins = Math.max(0, Number(vault?.coins || 0));
        if (vCoins > 0) {
          W.send({ action: 'vault', kind: 'coinsOut', coins: vCoins });
          const outDl = Date.now() + 2400;
          while (Date.now() < outDl) {
            await new Promise(r => setTimeout(r, 150));
            const curVault = NC.PremiumOnline?.state?.()?.vault;
            const curFree = readFree();
            if (curFree > freeBefore || (curVault && typeof curVault.coins === 'number' && curVault.coins < vCoins)) break;
          }
          await new Promise(r => setTimeout(r, 200));
        }
        const freeAfter = readFree();
        const vaultAfterObj = NC.PremiumOnline?.state?.()?.vault;
        const vaultAfter = (vaultAfterObj && typeof vaultAfterObj.coins === 'number')
          ? Math.max(0, Number(vaultAfterObj.coins))
          : (vCoins > 0 && freeAfter > freeBefore ? Math.max(0, vCoins - (freeAfter - freeBefore)) : vCoins);
        window.__lastKnownVaultCoins = vaultAfter;
        const withdrew = Math.max(0, freeAfter - freeBefore) || (vaultAfter < vCoins ? (vCoins - vaultAfter) : 0);
        try { W.send({ action: 'vault', kind: 'close' }); } catch (_) {}
        return { ok: true, withdrew, freeGold: freeAfter, vaultCoins: vaultAfter };
      } catch (e) { return { ok: false, error: String(e?.message || e) }; }
    })()`, 12000);
  }

  // Optional safe bag cleanup: sell ONLY tracked bought sacrificial weapon UIDs to Uncle Coco if bag is getting full (> 32 gear pieces)
  async function cleanupSenderBoughtWeaponsIfFull(profile, uidList) {
    if (!Array.isArray(uidList) || uidList.length === 0) return { ok: true, sold: 0 };
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const p = NC?.game?.player;
        const W = NC?.OnlineWorld;
        if (!NC || !p || !W || !W.ready || NC.game?.mapId !== 'camp') return { ok: true, sold: 0 };
        const G = NC.GEAR;
        const bag = (typeof G?.bag === 'function' ? G.bag(p) : p.bag) || [];
        if (bag.length < 28) return { ok: true, sold: 0, bagCount: bag.length };
        const worn = G?.wornUids ? G.wornUids(p) : new Set(Object.values(p.wu || {}));
        const uids = new Set(${JSON.stringify(uidList.map(Number))});
        const toSell = bag
          .filter(c => c && c.u && !worn.has(c.u) && uids.has(Number(c.u)))
          .map(c => Number(c.u));
        let sold = 0;
        if (toSell.length > 0 && typeof G?.sellMany === 'function') {
          try {
            const r = G.sellMany(NC.game, toSell) || {};
            sold = (r.n | 0) || toSell.length;
          } catch (_) {}
        }
        return { ok: true, sold, bagCount: bag.length };
      } catch (e) { return { ok: false, error: String(e?.message || e) }; }
    })()`, 10000);
  }

  // ==================== CYCLE BUILDER & QUEUE SCHEDULER ====================

  function isSenderAlreadyActiveOrQueued(senderProfileId) {
    const sid = String(senderProfileId);
    if (queue.some(q => q.senderProfileId === sid)) return true;
    for (const c of activeCycles.values()) {
      if (c.senderProfileId === sid && c.status === 'running') return true;
    }
    return false;
  }

  function getReceiverPoolStatusForServer(serverKey) {
    const recSet = new Set(config.receiverProfileIds);
    const now = Date.now();
    const eligible = [];
    const coolingDown = [];
    let earliestReadyAt = Infinity;
    for (const p of getProfilesList()) {
      if (!p || !recSet.has(String(p.id))) continue;
      if (!isProfileAvailableForStealth(p)) continue;
      const snap = getProfileSnapshot(p);
      if (snap.serverKey !== serverKey) continue;
      const cdUntil = receiverCooldownUntil.get(String(p.id)) || 0;
      if (now < cdUntil) {
        coolingDown.push({ profile: p, snap, readyAt: cdUntil });
        if (cdUntil < earliestReadyAt) earliestReadyAt = cdUntil;
        continue;
      }
      eligible.push({ profile: p, snap, lastUsedAt: receiverLastUsedAt.get(snap.profileId) || 0 });
    }
    // Sort by least-recently-used + light random shuffle so transfers scatter organically across receivers
    eligible.sort((a, b) => (a.lastUsedAt - b.lastUsedAt) + (Math.random() - 0.5) * 60000);
    return { eligible, coolingDown, earliestReadyAt: coolingDown.length > 0 ? earliestReadyAt : 0 };
  }

  function getEligibleReceiversForServer(serverKey) {
    return getReceiverPoolStatusForServer(serverKey).eligible;
  }

  function enqueueEligibleSenders(manualOnlyProfileId = null) {
    const recSet = new Set(config.receiverProfileIds);
    const exclSet = new Set(config.excludedSenderProfileIds);
    const now = Date.now();
    let added = 0;

    for (const p of getProfilesList()) {
      if (!p || !p.id) continue;
      const pid = String(p.id);
      if (manualOnlyProfileId && pid !== String(manualOnlyProfileId)) continue;
      if (recSet.has(pid)) continue;
      if (!manualOnlyProfileId && exclSet.has(pid)) continue;
      if (isSenderAlreadyActiveOrQueued(pid)) continue;

      if (!manualOnlyProfileId && !config.burstMode) {
        const cdUntil = senderCooldownUntil.get(pid) || 0;
        if (now < cdUntil) continue;
      } else if (!manualOnlyProfileId && config.burstMode) {
        // Tiny 10s guard only if a recent burst attempt failed cleanly so it doesn't spin in a tight loop
        const cdUntil = senderCooldownUntil.get(pid) || 0;
        if (now < cdUntil) continue;
      }

      if (!isProfileAvailableForStealth(p)) continue;
      const snap = getProfileSnapshot(p);
      if (!snap.canMarket) continue;
      if (!config.burstMode && config.requireStartBot && !snap.isBotStarted) continue;

      const minNeeded = manualOnlyProfileId
        ? Math.max(config.keepCoins + 10000, 15000)
        : config.triggerCoins;
      if (snap.spendableCoins < minNeeded) continue;

      // Must have at least 1 online eligible Receiver on the SAME server!
      const serverReceivers = getEligibleReceiversForServer(snap.serverKey);
      if (serverReceivers.length === 0) continue;

      queue.push({
        queueId: 'sq_' + crypto.randomBytes(4).toString('hex'),
        senderProfileId: pid,
        senderCharName: snap.charName,
        serverKey: snap.serverKey,
        serverLabel: snap.serverLabel,
        snapshotCoins: snap.spendableCoins,
        queuedAt: now,
        manual: Boolean(manualOnlyProfileId)
      });
      added++;
      addLog(`📥 เข้าคิวตัวเด็ก "${snap.charName}" (${snap.serverLabel} · มี ${snap.spendableCoins.toLocaleString()}g)`, 'info');
    }
    if (config.burstMode && added > 0 && queue.length > 1) {
      queue.sort((a, b) => (b.manual ? 1 : 0) - (a.manual ? 1 : 0) || (Number(b.snapshotCoins) || 0) - (Number(a.snapshotCoins) || 0));
    }
    return added;
  }

  function startQueuedCycle(qItem) {
    const senderProf = findProfile(qItem.senderProfileId);
    if (!senderProf || !isProfileAvailableForStealth(senderProf)) {
      addLog(`⏭️ ข้ามคิว "${qItem.senderCharName}" เนื่องจากตัวละครออฟไลน์หรือติดภารกิจอื่น`, 'warn');
      return null;
    }
    const senderSnap = getProfileSnapshot(senderProf);
    const isBurst = Boolean(config.burstMode);
    if (!isBurst && config.requireStartBot && !senderSnap.isBotStarted) {
      addLog(`⏸️ ข้ามคิว "${senderSnap.charName}" เนื่องจากยังไม่ได้กด Start Bot`, 'warn');
      return null;
    }
    const recPool = getReceiverPoolStatusForServer(senderSnap.serverKey);
    const availReceivers = recPool.eligible;
    if (availReceivers.length === 0) {
      if (recPool.coolingDown.length > 0) {
        const remSec = Math.max(1, Math.ceil((recPool.earliestReadyAt - Date.now()) / 1000));
        const recNames = recPool.coolingDown.map(x => x.snap.charName).join(', ');
        addLog(`⏳ เลื่อนคิว "${senderSnap.charName}" ชั่วคราวเนื่องจากตัวรับ [${recNames}] กำลังพักคิว (เหลือ ${remSec} วิ)`, 'warn');
        return 'COOLING';
      }
      addLog(`⏭️ ข้ามคิว "${senderSnap.charName}" เนื่องจากไม่มีตัวรับเงินออนไลน์ในเซิร์ฟ ${senderSnap.serverLabel}`, 'warn');
      return null;
    }

    const totalSpendable = Math.max(0, senderSnap.spendableCoins - config.keepCoins);
    if (totalSpendable < 8000) {
      addLog(`⏭️ ข้ามคิว "${senderSnap.charName}" เงินส่วนเกินหลังหักเก็บติดตัวน้อยเกินไป (${totalSpendable.toLocaleString()}g)`, 'warn');
      return null;
    }

    const numDecoys = isBurst ? 0 : randInt(config.decoysMin, config.decoysMax);
    const estDecoyReserve = isBurst ? 0 : Math.min(Math.floor(totalSpendable * 0.25), numDecoys * config.decoyMaxPrice);
    const estForReceivers = isBurst ? totalSpendable : Math.max(5000, totalSpendable - estDecoyReserve);

    // Pick random subset of Receivers on this server (or single receiver in Burst mode for instant 1-shot pull)
    const recCount = isBurst
      ? 1
      : Math.max(1, Math.min(availReceivers.length, randInt(config.receiversPerCycleMin, config.receiversPerCycleMax)));
    const pickedReceivers = availReceivers.slice(0, recCount);

    // Build Receiver weapon transfer slots (Burst mode uses a single immediate 1-shot weapon step)
    const weaponSteps = [];
    if (isBurst) {
      const r = pickedReceivers[0];
      weaponSteps.push({
        type: 'receiver_buy',
        receiverProfileId: r.snap.profileId,
        receiverCharName: r.snap.charName,
        receiverTaxPct: r.snap.taxPct,
        receiverHasPremium: r.snap.hasPremium,
        slotIdx: 1
      });
    } else {
      for (const r of pickedReceivers) {
        const maxWeaponsBySlots = Math.max(1, Math.min(config.weaponsPerReceiverMax, r.snap.maxMarketSlots));
        const wCount = randInt(Math.min(config.weaponsPerReceiverMin, maxWeaponsBySlots), maxWeaponsBySlots);
        for (let wi = 0; wi < wCount; wi++) {
          weaponSteps.push({
            type: 'receiver_buy',
            receiverProfileId: r.snap.profileId,
            receiverCharName: r.snap.charName,
            receiverTaxPct: r.snap.taxPct,
            receiverHasPremium: r.snap.hasPremium,
            slotIdx: wi + 1
          });
        }
      }
      // Cap total weapon steps so average transfer per weapon >= 8,000g
      const maxAffordableWeaponSteps = Math.max(1, Math.floor(estForReceivers / 8000));
      while (weaponSteps.length > maxAffordableWeaponSteps && weaponSteps.length > 1) {
        weaponSteps.pop();
      }
    }

    // Assign organic asymmetric weights across all weapon steps (or weight 1 for Burst single-shot)
    const weights = isBurst ? [1] : makeOrganicWeights(weaponSteps.length);
    weaponSteps.forEach((ws, idx) => {
      ws.weight = weights[idx];
      ws.estimatedPrice = Math.max(1000, Math.round(estForReceivers * ws.weight));
    });

    // Build Decoy steps
    const decoySteps = [];
    for (let di = 0; di < numDecoys; di++) {
      decoySteps.push({
        type: 'decoy',
        decoyIdx: di + 1
      });
    }

    // Interleave decoys and receiver weapon buys organically:
    // Cap pre-transfer decoys to at most 1 before the first receiver_buy so an unreachable receiver never triggers repeated decoy purchases!
    const totalWeaponStepsCount = weaponSteps.length;
    const combined = [];
    if (decoySteps.length > 0) combined.push(decoySteps.shift());
    if (weaponSteps.length > 0) combined.push(weaponSteps.shift());
    const middlePool = shuffleArray([...decoySteps, ...weaponSteps]);
    combined.push(...middlePool);

    const durationMinutes = isBurst ? 0 : randInt(config.durationMinMinutes, config.durationMaxMinutes);
    const totalDurationMs = durationMinutes * 60 * 1000;
    const now = Date.now();
    const scheduleTimes = isBurst
      ? combined.map(() => now)
      : buildJitteredSchedule(combined.length, totalDurationMs, now);

    const steps = combined.map((st, idx) => ({
      stepIdx: idx + 1,
      ...st,
      scheduledAt: scheduleTimes[idx],
      status: 'pending', // pending | running | done | skipped | failed
      resultText: '',
      actualSpent: 0,
      actualNet: 0,
      actualTax: 0,
      itemName: '',
      listingId: ''
    }));

    const cycleId = 'sc_' + crypto.randomBytes(5).toString('hex');
    const cycle = {
      cycleId,
      status: 'running', // running | completed | cancelled | failed
      senderProfileId: senderSnap.profileId,
      senderCharName: senderSnap.charName,
      serverKey: senderSnap.serverKey,
      serverLabel: senderSnap.serverLabel,
      startCoins: senderSnap.spendableCoins,
      keepCoins: config.keepCoins,
      durationMinutes,
      burstMode: isBurst,
      startedAt: now,
      estimatedEndAt: scheduleTimes[scheduleTimes.length - 1] || (now + totalDurationMs),
      finishedAt: 0,
      stepBusy: false,
      stepStartedAt: 0,
      _stepToken: 0,
      stayingInCamp: false,
      aborted: false,
      usedDecoyItemIds: new Set(),
      receiversSummary: pickedReceivers.map(r => ({
        profileId: r.snap.profileId,
        charName: r.snap.charName,
        taxPct: r.snap.taxPct,
        hasPremium: r.snap.hasPremium
      })),
      totalGrossSent: 0,
      totalEstimatedTax: 0,
      totalNetReceived: 0,
      totalDecoySpent: 0,
      decoysBought: 0,
      steps
    };

    activeCycles.set(cycleId, cycle);
    for (const r of pickedReceivers) {
      receiverLastUsedAt.set(r.snap.profileId, now);
    }

    const recNames = pickedReceivers.map(r => r.snap.charName).join(', ');
    addLog(
      isBurst
        ? `⚡ [โหมด Burst] เริ่มดึงเงินรวดเดียว "${senderSnap.charName}" (${senderSnap.serverLabel} · มี ${senderSnap.spendableCoins.toLocaleString()}g) ➔ ตัวรับ [${recNames}] (ไม่ซื้อสุ่ม · ไม่รอเวลา)`
        : `🚀 เริ่มคิวเนียน "${senderSnap.charName}" (${senderSnap.serverLabel}) ➔ แบ่งไปตัวรับ [${recNames}] · ซื้อสุ่ม ${numDecoys} ชิ้น + อาวุธ ${totalWeaponStepsCount} ชิ้น · จบใน ~${durationMinutes} นาที`,
      'info'
    );
    return cycle;
  }

  // ==================== STEP EXECUTOR (DECOY BUY & JIT RECEIVER WEAPON BUY) ====================

  function deferStepIfRetryable(step, reason, maxRetries = 3) {
    const usedRetries = Number(step.retries || 0);
    if (usedRetries >= maxRetries) return false;
    step.retries = usedRetries + 1;
    step.status = 'pending';
    step.scheduledAt = Date.now() + randInt(18000, 32000);
    step.resultText = `⏳ ${reason} — เลื่อนลองใหม่ครั้งที่ ${step.retries}/${maxRetries}`;
    return true;
  }

  async function executeDecoyStep(cycle, step) {
    const now = Date.now();
    const hasPendingOrDoneWeapon = cycle.totalGrossSent > 0 || cycle.steps.some(
      s => s.type === 'receiver_buy' &&
        (s.status === 'running' || s.status === 'done' ||
          (s.status === 'pending' && now >= (receiverCooldownUntil.get(String(s.receiverProfileId || '')) || 0)))
    );
    if (!hasPendingOrDoneWeapon) {
      step.status = 'skipped';
      step.resultText = 'ข้ามซื้อสุ่ม (ตัวรับกำลังพักคิวหรือไม่มีรายการโยกเงิน)';
      return;
    }

    const senderProf = findProfile(cycle.senderProfileId);
    if (!senderProf || !isProfileAvailableForStealth(senderProf)) {
      step.status = 'skipped';
      step.resultText = 'ตัวเด็กออฟไลน์หรือติดภารกิจอื่น';
      return;
    }
    const senderSnapPre = getProfileSnapshot(senderProf);
    const isBurstNow = Boolean(cycle.burstMode || config.burstMode);
    if (!isBurstNow && config.requireStartBot && !cycle.stayingInCamp && !senderSnapPre.isBotStarted) {
      cycle.aborted = true;
      step.status = 'skipped';
      step.resultText = 'ตัวเด็กถูกกด Stop Bot — หยุดรอบอัตโนมัติ';
      addLog(`⏸️ [${cycle.senderCharName}] ถูกกด Stop Bot — หยุดคิวเนียนของตัวนี้อัตโนมัติ`, 'warn');
      return;
    }

    let senderMoveFailed = false;
    lockBurstProfile(cycle.senderProfileId);
    try {
      const inspect0 = await inspectClientMarketReady(senderProf);
      if (!inspect0.ok) {
        step.status = 'skipped';
        step.resultText = inspect0.error || 'ไม่สามารถเช็กสถานะตลาด';
        return;
      }
      if (config.requireStartBot && !inspect0.botRunning) {
        cycle.aborted = true;
        step.status = 'skipped';
        step.resultText = 'ตัวเด็กถูกกด Stop Bot — หยุดรอบอัตโนมัติ';
        addLog(`⏸️ [${cycle.senderCharName}] ถูกกด Stop Bot — หยุดคิวเนียนของตัวนี้อัตโนมัติ`, 'warn');
        return;
      }
      const spendable0 = inspect0.freeGold + ((config.withdrawSenderVault && inspect0.isPrem) ? (inspect0.vaultCoins || 0) : 0);
      if (spendable0 - config.keepCoins < 150) {
        step.status = 'skipped';
        step.resultText = `เงินส่วนเกินไม่พอซื้อสุ่ม (มี ${inspect0.freeGold.toLocaleString()}g)`;
        return;
      }

      const near = await moveClientNearCoco(senderProf);
      if (!near.ok) {
        senderMoveFailed = true;
        step.status = 'skipped';
        step.resultText = near.error || 'เดินไปหาลุงโกโก้ไม่สำเร็จ';
        addLog(`⚠️ [${cycle.senderCharName}] ซื้อสุ่มไม่สำเร็จ: ${step.resultText}`, 'warn');
        return;
      }

      if (config.withdrawSenderVault && inspect0.isPrem && (inspect0.vaultCoins || 0) > 0 && (inspect0.freeGold - config.keepCoins < Math.max(config.decoyMaxPrice, 1500))) {
        const wd = await withdrawSenderVaultIfNeeded(senderProf, config.keepCoins).catch(() => null);
        if (wd && wd.ok && wd.withdrew > 0) {
          addLog(`🏦 [ตัวเด็ก ${cycle.senderCharName}] เบิกเงินจากคลังร่วม +${wd.withdrew.toLocaleString()}g ก่อนซื้อสุ่มตลาดกลาง`, 'info');
        }
        if (wd && typeof wd.freeGold === 'number') {
          inspect0.freeGold = wd.freeGold;
        } else {
          const ref0 = await inspectClientMarketReady(senderProf);
          if (ref0 && ref0.ok) inspect0.freeGold = ref0.freeGold;
        }
      }

      const ourNames = getOurCharNamesLowerSet();
      const maxSpendNow = Math.min(config.decoyMaxPrice, Math.max(0, inspect0.freeGold - config.keepCoins));
      if (maxSpendNow < 50) {
        step.status = 'skipped';
        step.resultText = 'งบซื้อสุ่มไม่พอ';
        return;
      }

      // Rotate random market categories & realistic mid-price bands (300g–decoyMaxPrice) so decoys look genuinely natural instead of only 50g junk!
      const preferMinPrice = maxSpendNow >= 600
        ? randInt(250, Math.min(1100, Math.max(300, Math.floor(maxSpendNow * 0.48))))
        : 20;
      const primaryPlans = shuffleArray([
        { k: 'mat', sort: 'new', page: randInt(0, 2), p0: preferMinPrice, p1: maxSpendNow },
        { k: 'mat', sort: 'price', page: randInt(0, 3), p0: preferMinPrice, p1: maxSpendNow },
        { k: 'pot', sort: 'new', page: 0, p0: Math.min(preferMinPrice, 400), p1: maxSpendNow },
        { k: 'item', slot: 'armor', sort: 'new', page: 0, p0: preferMinPrice, p1: maxSpendNow },
        { k: 'item', slot: 'hat', sort: 'new', page: 0, p0: preferMinPrice, p1: maxSpendNow },
        { k: 'item', slot: 'shoes', sort: 'new', page: 0, p0: preferMinPrice, p1: maxSpendNow },
        { k: 'item', slot: 'weapon', sort: 'new', page: 0, p0: preferMinPrice, p1: maxSpendNow }
      ]);
      const fallbackPlans = shuffleArray([
        { k: 'mat', sort: 'new', page: 0, p1: maxSpendNow },
        { k: 'item', slot: 'armor', sort: 'price', page: 0, p1: maxSpendNow },
        { k: 'pot', sort: 'price', page: 0, p1: maxSpendNow }
      ]);

      let picked = null;
      const tryPlans = [...primaryPlans.slice(0, 3), ...fallbackPlans.slice(0, 2)];
      for (const plan of tryPlans) {
        if (cycle.aborted) break;
        const sr = await searchClientMarket(senderProf, plan);
        if (!sr.ok || !Array.isArray(sr.list) || sr.list.length === 0) continue;
        const minAllow = Number(plan.p0) > 0 ? Number(plan.p0) : 20;
        const candidates = sr.list.filter(l => {
          if (!l || !l.id || l.mine || !l.buyOk) return false;
          if (activeListings.has(String(l.id))) return false;
          if (ourNames.has(String(l.seller || '').trim().toLowerCase())) return false;
          if (!(l.price >= minAllow && l.price <= maxSpendNow)) return false;
          if (cycle.usedDecoyItemIds.has(l.itemId)) return false;
          return true;
        });
        if (candidates.length > 0) {
          // Prefer organic spread across the candidate list (not always cheapest index 0)
          const pool = candidates.slice(0, 18);
          picked = pool[Math.floor(Math.random() * pool.length)];
          break;
        }
        await sleep(randInt(450, 1100));
      }

      if (!picked) {
        step.status = 'skipped';
        step.resultText = `ไม่พบไอเทมสุ่มราคา <= ${maxSpendNow.toLocaleString()}g ในตลาดตอนนี้`;
        return;
      }

      // Small human browsing pause before buying
      await sleep(randInt(900, 2400));
      let maxQty = 1;
      if (picked.k === 'mat' || picked.k === 'pot') {
        const capByBudget = Math.max(1, Math.floor(maxSpendNow / Math.max(1, picked.price)));
        const capAll = Math.max(1, Math.min(picked.maxBuyN || 1, picked.n || 1, capByBudget));
        // If unit price is modest (< 600g), buy a realistic small bundle (2–6) so total decoy spend feels authentic (~500–2,000g)
        const targetBundle = picked.price < 250 ? randInt(3, 8) : (picked.price < 700 ? randInt(2, 4) : randInt(1, 2));
        maxQty = Math.max(1, Math.min(capAll, targetBundle));
      }

      const buyRes = await buyClientMarketListing(senderProf, picked.id, maxQty, false);
      if (buyRes.ok && buyRes.spent > 0) {
        cycle.usedDecoyItemIds.add(picked.itemId);
        cycle.decoysBought++;
        cycle.totalDecoySpent += buyRes.spent;
        stats.totalDecoysBought++;
        stats.totalDecoySpent += buyRes.spent;
        if (!Array.isArray(stats.recentDecoys)) stats.recentDecoys = [];
        stats.recentDecoys.unshift({
          time: Date.now(),
          serverLabel: cycle.serverLabel,
          senderCharName: cycle.senderCharName,
          sellerName: picked.seller || 'ผู้เล่นอื่น',
          itemName: picked.name,
          category: picked.k || 'mat',
          qty: maxQty,
          unitPrice: picked.price,
          totalSpent: buyRes.spent
        });
        if (stats.recentDecoys.length > 120) stats.recentDecoys.length = 120;
        savePersistedStats();
        step.status = 'done';
        step.actualSpent = buyRes.spent;
        step.itemName = `${picked.name}${maxQty > 1 ? ' ×' + maxQty : ''}`;
        step.resultText = `🛒 ซื้อสุ่มเนียนๆ "${step.itemName}" (${buyRes.spent.toLocaleString()}g)`;
        addLog(`🎭 [${cycle.senderCharName}] ซื้อสุ่มเนียน "${step.itemName}" ราคา ${buyRes.spent.toLocaleString()}g (จาก ${picked.seller || 'ผู้เล่นอื่น'})`, 'info');
      } else {
        step.status = 'skipped';
        step.resultText = buyRes.error || 'ซื้อสุ่มไม่สำเร็จ (อาจโดนซื้อตัดหน้า)';
      }
    } finally {
      unlockBurstProfile(cycle.senderProfileId);
      const nextPending = cycle.steps.find(s => s.status === 'pending');
      const gapToNextMs = nextPending ? (nextPending.scheduledAt - Date.now()) : Infinity;
      if (senderMoveFailed || !nextPending || gapToNextMs > 75000 || cycle.aborted) {
        cycle.stayingInCamp = false;
        await releaseClientToFarm(senderProf).catch(() => {});
      } else {
        cycle.stayingInCamp = true;
      }
    }
  }

  async function executeReceiverWeaponStep(cycle, step) {
    const senderProf = findProfile(cycle.senderProfileId);
    const receiverProf = findProfile(step.receiverProfileId);
    if (!senderProf || !isProfileAvailableForStealth(senderProf)) {
      if (senderProf && typeof isProfileRunning === 'function' && isProfileRunning(senderProf) &&
          deferStepIfRetryable(step, 'ตัวเด็กรีโหลดหรือติดภารกิจชั่วคราว')) {
        addLog(`⏳ [${cycle.senderCharName}] เลื่อนโยกเงินให้ "${step.receiverCharName}": ${step.resultText}`, 'info');
        return;
      }
      step.status = 'failed';
      step.resultText = 'ตัวเด็กออฟไลน์หรือติดภารกิจอื่น';
      return;
    }
    if (!receiverProf || !isProfileAvailableForStealth(receiverProf)) {
      if (receiverProf && typeof isProfileRunning === 'function' && isProfileRunning(receiverProf) &&
          deferStepIfRetryable(step, `ตัวรับ "${step.receiverCharName}" ไม่ว่างหรือกำลังโหลดชั่วคราว`)) {
        addLog(`⏳ [${cycle.senderCharName}] ${step.resultText}`, 'info');
        return;
      }
      step.status = 'skipped';
      step.resultText = `ตัวรับ "${step.receiverCharName}" ออฟไลน์หรือติดภารกิจอื่น`;
      return;
    }
    const senderSnapPre = getProfileSnapshot(senderProf);
    const isBurstNow = Boolean(cycle.burstMode || config.burstMode);
    if (!isBurstNow && config.requireStartBot && !cycle.stayingInCamp && !senderSnapPre.isBotStarted) {
      cycle.aborted = true;
      step.status = 'skipped';
      step.resultText = 'ตัวเด็กถูกกด Stop Bot — หยุดรอบอัตโนมัติ';
      addLog(`⏸️ [${cycle.senderCharName}] ถูกกด Stop Bot — หยุดคิวเนียนของตัวนี้อัตโนมัติ`, 'warn');
      return;
    }

    if (receiverCooldownUntil.get(String(step.receiverProfileId)) > Date.now()) {
      if (deferStepIfRetryable(step, `ตัวรับ "${step.receiverCharName}" กำลังพักคิวชั่วคราว`)) {
        addLog(`⏳ [${cycle.senderCharName}] ${step.resultText}`, 'info');
        return;
      }
      step.status = 'skipped';
      step.resultText = `ตัวรับ "${step.receiverCharName}" กำลังพักคิวชั่วคราว`;
      return;
    }

    lockBurstProfile(cycle.senderProfileId);
    let receiverLockHeld = false;
    if (!isBurstNow) {
      lockBurstProfile(step.receiverProfileId);
      receiverLockHeld = true;
    }

    const acquireReceiverForBurst = async (alreadyPreMoved = false) => {
      if (!receiverLockHeld) {
        const waitDl = Date.now() + 25000;
        while (activeBurstProfiles.has(step.receiverProfileId) && Date.now() < waitDl && !cycle.aborted) {
          await sleep(120);
        }
        if (cycle.aborted) return { ok: false, aborted: true };
        if (activeBurstProfiles.has(step.receiverProfileId)) {
          return { ok: false, lockTimeout: true, error: `ตัวรับ "${step.receiverCharName}" กำลังลงขายให้จออื่นอยู่` };
        }
        lockBurstProfile(step.receiverProfileId);
        receiverLockHeld = true;
      }
      if (!alreadyPreMoved) {
        receiverMovedToCoco = true;
        const rNear = await moveClientNearCoco(receiverProf);
        if (!rNear.ok) return { ok: false, moveError: true, error: rNear.error || 'ไปลุงโกโก้ไม่สำเร็จ' };
      }
      return { ok: true };
    };

    const buyFallbackWeaponForReceiver = async (recInfoNow) => {
      const ourNames = getOurCharNamesLowerSet();
      const maxWBuy = Math.min(config.weaponMaxBuyPrice, Math.max(0, recInfoNow.freeGold - 500));
      if (maxWBuy < 300) {
        return {
          ok: false,
          reason: `ตัวรับ "${step.receiverCharName}" ไม่มีอาวุธว่างที่ขายได้ และมีเหรียญไม่พอซื้ออาวุธตลาด (${recInfoNow.freeGold.toLocaleString()}g)`
        };
      }
      const queries = config.preferHighLvWeapon
        ? [
            { k: 'item', slot: 'weapon', lv0: 30, sort: 'price', page: 0, p1: maxWBuy },
            { k: 'item', slot: 'weapon', sort: 'price', page: 0, p1: maxWBuy }
          ]
        : [{ k: 'item', slot: 'weapon', sort: 'price', page: 0, p1: maxWBuy }];

      let bestWListing = null;
      for (const q of queries) {
        const sr = await searchClientMarket(receiverProf, q);
        if (!sr.ok || !Array.isArray(sr.list) || sr.list.length === 0) continue;
        const validW = sr.list.filter(l =>
          l && l.id && !l.mine && l.buyOk &&
          l.slot === 'weapon' &&
          !activeListings.has(String(l.id)) &&
          !ourNames.has(String(l.seller || '').trim().toLowerCase()) &&
          l.price >= 50 && l.price <= maxWBuy
        );
        if (validW.length > 0) {
          validW.sort((a, b) => {
            const scoreA = (a.lv * 3.2) + (Math.min(a.refPrice, 15000) / 140) - (a.price / 240) + (Math.random() * 14);
            const scoreB = (b.lv * 3.2) + (Math.min(b.refPrice, 15000) / 140) - (b.price / 240) + (Math.random() * 14);
            return scoreB - scoreA;
          });
          bestWListing = validW[0];
          break;
        }
        await sleep(450);
      }

      if (!bestWListing) {
        return { ok: false, reason: `ไม่พบอาวุธราคา <= ${maxWBuy.toLocaleString()}g ให้ตัวรับซื้อในตลาดตอนนี้` };
      }

      const wBuy = await buyClientMarketListing(receiverProf, bestWListing.id, 1, true);
      if (!wBuy.ok || !wBuy.newWeapon) {
        return { ok: false, noCooldown: true, reason: `ตัวรับซื้ออาวุธไม่สำเร็จ: ${wBuy.error || 'ไม่พบอาวุธเข้ากระเป๋า'}` };
      }
      const bought = wBuy.newWeapon;
      recInfoNow.freeGold = Math.max(0, recInfoNow.freeGold - (wBuy.spent || 0));
      if (!trackedReceiverWeapons.has(step.receiverProfileId)) {
        trackedReceiverWeapons.set(step.receiverProfileId, new Set());
      }
      trackedReceiverWeapons.get(step.receiverProfileId).add(bought.u);
      stats.totalWeaponsAcquired++;
      stats.totalWeaponCost += wBuy.spent;
      savePersistedStats();
      addLog(
        `⚔️ [${step.receiverCharName}] สุ่มซื้ออาวุธ "${bought.name}" (Lv.${bought.lv}) ราคา ${wBuy.spent.toLocaleString()}g จากตลาดเตรียมตั้งขาย`,
        'info'
      );
      await sleep(cycle.burstMode || config.burstMode ? 300 : randInt(1100, 2600));
      return { ok: true, weapon: bought };
    };

    const computeSafeListingQuote = (w, sInfo, rInfo, availSpend, rawShare) => {
      const recMaxByDeposit = Math.floor(((rInfo.freeGold + (rInfo.isPrem ? rInfo.vaultCoins : 0)) - 200) * 48);
      let maxCap = Math.min(
        Number(w.band?.[1] || 9999999),
        availSpend,
        Math.max(0, recMaxByDeposit)
      );
      if (sInfo.overLeft !== null && Number.isFinite(sInfo.overLeft)) {
        const overCap = Math.max(0, Math.floor((w.refPrice || 0) + sInfo.overLeft - 50));
        maxCap = Math.min(maxCap, overCap);
      }
      const minCap = Math.max(500, Number(w.band?.[0] || 500));
      if (maxCap < minCap) {
        return { ok: false, reason: `ช่วงราคาปลอดภัยไม่พอ (ต้องการ >= ${minCap.toLocaleString()}g · เพดานได้ ${maxCap.toLocaleString()}g)` };
      }
      const listPrice = makeOrganicPrice(Math.min(rawShare, maxCap), minCap, maxCap);
      const estTax = Math.round((listPrice * rInfo.taxPct) / 100);
      const estNet = Math.max(0, listPrice - estTax);
      return { ok: true, listPrice, estTax, estNet };
    };

    let createdListingId = '';
    let receiverMovedToCoco = false;
    let senderMoveFailed = false;
    try {
      // 1. Move Sender to Uncle Coco (in Burst mode, pre-move Receiver in parallel if free, or pre-walk Sender while Receiver finishes another queue!)
      let senderNear = null;
      let burstPreMovedRecNear = null;
      if (isBurstNow && !activeBurstProfiles.has(step.receiverProfileId)) {
        lockBurstProfile(step.receiverProfileId);
        receiverLockHeld = true;
        receiverMovedToCoco = true;
        [senderNear, burstPreMovedRecNear] = await Promise.all([
          moveClientNearCoco(senderProf),
          moveClientNearCoco(receiverProf)
        ]);
      } else {
        senderNear = await moveClientNearCoco(senderProf);
      }
      if (!senderNear.ok) {
        senderMoveFailed = true;
        step.status = 'failed';
        step.resultText = `ตัวเด็กไปลุงโกโก้ไม่สำเร็จ: ${senderNear.error}`;
        addLog(`⚠️ [${cycle.senderCharName}] ${step.resultText}`, 'warn');
        return;
      }
      const senderSnapPre = getProfileSnapshot(senderProf);
      if (config.withdrawSenderVault && senderSnapPre.hasPremium && senderSnapPre.vaultCoins > 0) {
        const wd = await withdrawSenderVaultIfNeeded(senderProf, config.keepCoins).catch(() => null);
        if (wd && wd.ok && wd.withdrew > 0) {
          addLog(`🏦 [ตัวเด็ก ${cycle.senderCharName}] เบิกเงินจากคลังร่วม +${wd.withdrew.toLocaleString()}g พร้อมโยกตลาดกลาง`, 'info');
        }
      }

      // 2. Inspect Sender live (in Stealth mode also inspect Receiver pre-move in parallel; in Burst mode inspect Receiver once beside Coco!)
      const recTracked = Array.from(trackedReceiverWeapons.get(step.receiverProfileId) || []);
      const recBlocked = getUnlistableWeaponUids(step.receiverProfileId);
      let senderInfo = null;
      let recInfo = null;
      if (isBurstNow) {
        senderInfo = await inspectClientMarketReady(senderProf);
      } else {
        [senderInfo, recInfo] = await Promise.all([
          inspectClientMarketReady(senderProf),
          inspectClientMarketReady(receiverProf, recTracked, recBlocked)
        ]);
      }
      if (!senderInfo.ok) {
        step.status = 'failed';
        step.resultText = `ตัวเด็กไม่พร้อม: ${senderInfo.error}`;
        return;
      }
      if (config.withdrawSenderVault && senderInfo.isPrem && (senderInfo.vaultCoins || 0) > 0 && !(senderSnapPre.hasPremium && senderSnapPre.vaultCoins > 0)) {
        const wdLate = await withdrawSenderVaultIfNeeded(senderProf, config.keepCoins).catch(() => null);
        if (wdLate && wdLate.ok && wdLate.withdrew > 0) {
          addLog(`🏦 [ตัวเด็ก ${cycle.senderCharName}] เบิกเงินจากคลังร่วม +${wdLate.withdrew.toLocaleString()}g พร้อมโยกตลาดกลาง`, 'info');
          if (typeof wdLate.freeGold === 'number') {
            senderInfo.freeGold = wdLate.freeGold;
            senderInfo.vaultCoins = Number(wdLate.vaultCoins || 0);
          } else {
            const refS = await inspectClientMarketReady(senderProf);
            if (refS && refS.ok) senderInfo = refS;
          }
        }
      }
      if (!cycle.burstMode && !config.burstMode && config.requireStartBot && !senderInfo.botRunning) {
        cycle.aborted = true;
        step.status = 'skipped';
        step.resultText = 'ตัวเด็กถูกกด Stop Bot — หยุดรอบอัตโนมัติ';
        addLog(`⏸️ [${cycle.senderCharName}] ถูกกด Stop Bot — หยุดคิวเนียนของตัวนี้อัตโนมัติ`, 'warn');
        return;
      }
      if (!isBurstNow && !recInfo.ok) {
        step.status = 'skipped';
        step.resultText = `ตัวรับ "${step.receiverCharName}" ไม่พร้อม: ${recInfo.error}`;
        addLog(`⚠️ [${cycle.senderCharName}] ${step.resultText}`, 'warn');
        recordReceiverFailure(step.receiverProfileId, step.receiverCharName, recInfo.error || 'ตัวรับไม่พร้อม', false, cycle.serverKey);
        return;
      }

      // 3. Calculate exact live remaining budget & organic split for THIS weapon step!
      const remainingDecoys = cycle.steps.filter(s => s.status === 'pending' && s.type === 'decoy').length;
      const decoyReserveNow = remainingDecoys * config.decoyMaxPrice;
      const availSpend = Math.max(0, senderInfo.freeGold - config.keepCoins - decoyReserveNow);
      if (availSpend < 3000) {
        step.status = 'skipped';
        step.resultText = `ตัวเด็กเหลือเงินส่วนเกินไม่พอโยกรอบนี้ (${availSpend.toLocaleString()}g)`;
        return;
      }

      const remainingWeaponSteps = cycle.steps.filter(s => (s.status === 'pending' || s.stepIdx === step.stepIdx) && s.type === 'receiver_buy');
      const remWeightSum = remainingWeaponSteps.reduce((acc, s) => acc + (Number(s.weight) || 0.5), 0) || 1;
      const rawShare = remainingWeaponSteps.length <= 1
        ? availSpend
        : Math.round(availSpend * ((Number(step.weight) || 0.5) / remWeightSum));

      // 4. Move Receiver to Uncle Coco — arm receiverMovedToCoco BEFORE moving so finally ALWAYS restores Receiver bot!
      if (isBurstNow) {
        if (burstPreMovedRecNear && !burstPreMovedRecNear.ok) {
          step.status = 'skipped';
          step.resultText = `ตัวรับ "${step.receiverCharName}" ไปลุงโกโก้ไม่สำเร็จ: ${burstPreMovedRecNear.error}`;
          addLog(`⚠️ [${cycle.senderCharName}] ${step.resultText}`, 'warn');
          recordReceiverFailure(step.receiverProfileId, step.receiverCharName, burstPreMovedRecNear.error || 'ไปลุงโกโก้ไม่สำเร็จ', true, cycle.serverKey);
          return;
        }
        const acq = await acquireReceiverForBurst(Boolean(burstPreMovedRecNear && burstPreMovedRecNear.ok));
        if (!acq.ok) {
          if (acq.aborted) {
            step.status = 'skipped';
            step.resultText = 'ถูกยกเลิกระหว่างรอตัวรับ';
            return;
          }
          if (acq.lockTimeout) {
            if (deferStepIfRetryable(step, acq.error, 6)) {
              step.scheduledAt = Date.now() + 1500;
              return;
            }
            step.status = 'skipped';
            step.resultText = acq.error;
            return;
          }
          step.status = 'skipped';
          step.resultText = `ตัวรับ "${step.receiverCharName}" ไปลุงโกโก้ไม่สำเร็จ: ${acq.error}`;
          addLog(`⚠️ [${cycle.senderCharName}] ${step.resultText}`, 'warn');
          recordReceiverFailure(step.receiverProfileId, step.receiverCharName, acq.error || 'ไปลุงโกโก้ไม่สำเร็จ', true, cycle.serverKey);
          return;
        }
      } else {
        receiverMovedToCoco = true;
        const recNear = await moveClientNearCoco(receiverProf);
        if (!recNear.ok) {
          step.status = 'skipped';
          step.resultText = `ตัวรับ "${step.receiverCharName}" ไปลุงโกโก้ไม่สำเร็จ: ${recNear.error}`;
          addLog(`⚠️ [${cycle.senderCharName}] ${step.resultText}`, 'warn');
          recordReceiverFailure(step.receiverProfileId, step.receiverCharName, recNear.error || 'ไปลุงโกโก้ไม่สำเร็จ', true, cycle.serverKey);
          return;
        }
      }

      // Inspect Receiver after arriving beside Uncle Coco so bag weapons & slots are fresh!
      const recFresh = await inspectClientMarketReady(
        receiverProf,
        Array.from(trackedReceiverWeapons.get(step.receiverProfileId) || []),
        getUnlistableWeaponUids(step.receiverProfileId)
      );
      if (recFresh && recFresh.ok) {
        recInfo = recFresh;
      } else if (!recInfo || !recInfo.ok) {
        step.status = 'skipped';
        step.resultText = `ตัวรับ "${step.receiverCharName}" ไม่พร้อม: ${recFresh?.error || 'offline'}`;
        addLog(`⚠️ [${cycle.senderCharName}] ${step.resultText}`, 'warn');
        recordReceiverFailure(step.receiverProfileId, step.receiverCharName, recFresh?.error || 'ตัวรับไม่พร้อม', false, cycle.serverKey);
        return;
      }

      if (recInfo.freeSlots <= 0) {
        if (!config.autoCancelFullReceiverSlots) {
          step.status = 'skipped';
          step.resultText = `ตัวรับ "${step.receiverCharName}" ช่องวางขายตลาดกลางเต็ม (${recInfo.openSlotCount}/${recInfo.maxSlots})`;
          await releaseClientToFarm(receiverProf).catch(() => {});
          receiverMovedToCoco = false;
          return;
        }
        const freeRes = await ensureReceiverFreeMarketSlot(receiverProf, Array.from(activeListings.keys()));
        if (!freeRes.ok || !(freeRes.freeSlots > 0)) {
          await releaseClientToFarm(receiverProf).catch(() => {});
          receiverMovedToCoco = false;
          if (deferStepIfRetryable(step, `ตัวรับ "${step.receiverCharName}" ช่องเต็ม/เคลียร์ไม่สำเร็จ`)) {
            addLog(`⏳ [${cycle.senderCharName}] ${step.resultText}`, 'warn');
            return;
          }
          step.status = 'skipped';
          step.resultText = `ตัวรับ "${step.receiverCharName}" ช่องเต็มและเคลียร์ไม่สำเร็จ: ${freeRes.error || 'unknown'}`;
          addLog(`⚠️ [${step.receiverCharName}] ช่องวางขายตลาดเต็ม (${recInfo.openSlotCount}/${recInfo.maxSlots}) แต่ยกเลิกของเก่าไม่สำเร็จ: ${freeRes.error || ''}`, 'warn');
          return;
        }
        const namesTxt = (freeRes.canceledItems || []).map(x => `${x.name}${x.price ? ' (' + x.price.toLocaleString() + 'g)' : ''}`).join(', ');
        const estCancelDepLost = (freeRes.canceledItems || []).reduce((sum, x) => sum + (x.wasExpired ? 0 : Math.floor((Number(x.totalVal || x.price || 0) * 2) / 100)), 0);
        if (estCancelDepLost > 0) {
          stats.totalCancelDepositLost = Number(stats.totalCancelDepositLost || 0) + estCancelDepLost;
          savePersistedStats();
        }
        addLog(
          `🗑️ [${step.receiverCharName}] ช่องตลาดเต็ม (${recInfo.openSlotCount}/${recInfo.maxSlots}) — ยกเลิกของเก่า [${namesTxt || (freeRes.canceledCount + ' รายการ')}] ทิ้งอัตโนมัติแล้ว (ว่าง ${freeRes.freeSlots} ช่อง)`,
          'info'
        );
        const recRe = await inspectClientMarketReady(
          receiverProf,
          Array.from(trackedReceiverWeapons.get(step.receiverProfileId) || []),
          getUnlistableWeaponUids(step.receiverProfileId)
        );
        if (recRe && recRe.ok) recInfo = recRe;
        else recInfo.freeSlots = freeRes.freeSlots;
      }

      let usedExistingBagWeapon = Boolean(Array.isArray(recInfo.spareWeapons) && recInfo.spareWeapons.length > 0);
      let weapon = usedExistingBagWeapon ? recInfo.spareWeapons[0] : null;

      if (!weapon) {
        const boughtRes = await buyFallbackWeaponForReceiver(recInfo);
        if (!boughtRes.ok) {
          step.status = 'skipped';
          step.resultText = boughtRes.reason;
          addLog(`⚠️ [${cycle.senderCharName}] ${step.resultText}`, 'warn');
          if (!boughtRes.noCooldown) {
            recordReceiverFailure(step.receiverProfileId, step.receiverCharName, step.resultText, false, cycle.serverKey);
          }
          await releaseClientToFarm(receiverProf).catch(() => {});
          receiverMovedToCoco = false;
          return;
        }
        weapon = boughtRes.weapon;
      }

      let quote = computeSafeListingQuote(weapon, senderInfo, recInfo, availSpend, rawShare);
      if (!quote.ok) {
        step.status = 'skipped';
        step.resultText = quote.reason;
        await releaseClientToFarm(receiverProf).catch(() => {});
        receiverMovedToCoco = false;
        return;
      }
      let listPrice = quote.listPrice;
      let estTax = quote.estTax;
      let estNet = quote.estNet;

      // 6. Receiver posts JIT weapon listing on Central Market (with reactive slot-full auto-unlist + 1-shot blacklist fallback retry!)
      let listRes = await listReceiverWeapon(
        receiverProf,
        weapon,
        listPrice,
        Array.from(activeListings.keys()),
        config.autoCancelFullReceiverSlots !== false
      );

      // Node-side safety-net fallback: if `listReceiverWeapon` failed due to server slot limit without running reactive unlist in-eval,
      // force-cancel 1 oldest/cheapest non-protected open listing right before releasing Receiver and retry listing immediately!
      const isListSlotFull = Boolean(
        (!listRes.ok || !listRes.listingId) &&
        (listRes.slotFullRejected || SLOT_FULL_ERROR_RE.test(String(listRes.serverError || listRes.error || '')))
      );
      if (isListSlotFull && config.autoCancelFullReceiverSlots !== false && !listRes.reactiveAttempted) {
        const freeRes = await ensureReceiverFreeMarketSlot(
          receiverProf,
          Array.from(activeListings.keys()),
          { forceCancelCount: 1 }
        );
        if (freeRes.ok && freeRes.canceledCount > 0) {
          const namesTxt = (freeRes.canceledItems || []).map(x => `${x.name}${x.price ? ' (' + x.price.toLocaleString() + 'g)' : ''}`).join(', ');
          const estCancelDepLost = (freeRes.canceledItems || []).reduce((sum, x) => sum + (x.wasExpired ? 0 : Math.floor((Number(x.totalVal || x.price || 0) * 2) / 100)), 0);
          if (estCancelDepLost > 0) {
            stats.totalCancelDepositLost = Number(stats.totalCancelDepositLost || 0) + estCancelDepLost;
            savePersistedStats();
          }
          addLog(
            `🗑️ [${step.receiverCharName}] เซิร์ฟเวอร์แจ้งช่องตลาดเต็ม — ถอนรายการเก่า [${namesTxt || (freeRes.canceledCount + ' รายการ')}] ทิ้งอัตโนมัติแล้ว กำลังลงขายใหม่ทันที`,
            'info'
          );
          listRes = await listReceiverWeapon(
            receiverProf,
            weapon,
            listPrice,
            Array.from(activeListings.keys()),
            config.autoCancelFullReceiverSlots !== false
          );
        }
      }

      if ((!listRes.ok || !listRes.listingId) && usedExistingBagWeapon && listRes.itemRejected && !listRes.slotFullRejected) {
        markWeaponUnlistable(step.receiverProfileId, weapon.u);
        addLog(
          `⏭️ [${step.receiverCharName}] อาวุธ "${weapon.name}" วางขายไม่ได้ (${listRes.error}) — ข้ามชิ้นนี้และเปลี่ยนไปใช้อาวุธอื่นในรอบเดียว`,
          'warn'
        );
        const nextBagWeapon = (recInfo.spareWeapons || []).find(w => w && Number(w.u) !== Number(weapon.u));
        let fallbackWeapon = nextBagWeapon || null;
        if (!fallbackWeapon) {
          const boughtRetry = await buyFallbackWeaponForReceiver(recInfo);
          if (boughtRetry.ok) {
            fallbackWeapon = boughtRetry.weapon;
            usedExistingBagWeapon = false;
          }
        }
        if (fallbackWeapon) {
          const retryQuote = computeSafeListingQuote(fallbackWeapon, senderInfo, recInfo, availSpend, rawShare);
          if (retryQuote.ok) {
            weapon = fallbackWeapon;
            listPrice = retryQuote.listPrice;
            estTax = retryQuote.estTax;
            estNet = retryQuote.estNet;
            listRes = await listReceiverWeapon(
              receiverProf,
              weapon,
              listPrice,
              Array.from(activeListings.keys()),
              config.autoCancelFullReceiverSlots !== false
            );
          }
        }
      }

      // Receiver can immediately stay parked in Burst pipeline or go back to farming right after posting!
      const keepReceiverParked = Boolean(
        isBurstNow &&
        listRes.ok &&
        listRes.listingId &&
        hasMoreBurstWorkForReceiver(step.receiverProfileId, cycle.cycleId)
      );
      if (keepReceiverParked) {
        burstParkedReceivers.add(step.receiverProfileId);
        receiverMovedToCoco = false;
      } else {
        burstParkedReceivers.delete(step.receiverProfileId);
        await releaseClientToFarm(receiverProf).catch(() => {});
        receiverMovedToCoco = false;
      }
      if (receiverLockHeld) {
        unlockBurstProfile(step.receiverProfileId);
        receiverLockHeld = false;
      }
      if (isBurstNow) scheduleImmediateBurstTick();

      if (Array.isArray(listRes.autoCanceledDetails) && listRes.autoCanceledDetails.length > 0) {
        const estListCancelDepLost = listRes.autoCanceledDetails.reduce(
          (sum, x) => sum + (x.wasExpired ? 0 : Math.floor((Number(x.totalVal || x.price || 0) * 2) / 100)),
          0
        );
        if (estListCancelDepLost > 0) {
          stats.totalCancelDepositLost = Number(stats.totalCancelDepositLost || 0) + estListCancelDepLost;
          savePersistedStats();
        }
      }
      if (Array.isArray(listRes.autoCanceled) && listRes.autoCanceled.length > 0) {
        const detailTxt = Array.isArray(listRes.autoCanceledDetails) && listRes.autoCanceledDetails.length > 0
          ? listRes.autoCanceledDetails.map(x => `${x.name}${x.price ? ' (' + x.price.toLocaleString() + 'g)' : ''}`).join(', ')
          : listRes.autoCanceled.join(', ');
        addLog(
          listRes.reactiveUnlisted
            ? `🗑️ [${step.receiverCharName}] เซิร์ฟเวอร์แจ้งช่องตลาดเต็ม — ถอนรายการเก่า [${detailTxt}] อัตโนมัติแล้วลงขายใหม่สำเร็จ`
            : `🗑️ [${step.receiverCharName}] ช่องตลาดเต็มระหว่างลงขาย — ยกเลิกของเก่า [${detailTxt}] อัตโนมัติแล้ว`,
          'info'
        );
      }

      if (!listRes.ok || !listRes.listingId) {
        if (usedExistingBagWeapon && listRes.itemRejected && !listRes.slotFullRejected) {
          markWeaponUnlistable(step.receiverProfileId, weapon.u);
        }
        step.status = 'skipped';
        step.resultText = listRes.error || 'ตัวรับวางขายอาวุธไม่สำเร็จ';
        addLog(`⚠️ [${cycle.senderCharName}] ${step.resultText}`, 'warn');
        recordReceiverFailure(step.receiverProfileId, step.receiverCharName, step.resultText, false, cycle.serverKey);
        return;
      }

      createdListingId = listRes.listingId;
      step.listingId = createdListingId;
      step.itemName = weapon.name;
      activeListings.set(createdListingId, {
        listingId: createdListingId,
        receiverProfileId: step.receiverProfileId,
        receiverCharName: step.receiverCharName,
        itemId: weapon.id,
        itemName: weapon.name,
        price: listPrice,
        cycleId: cycle.cycleId,
        createdAt: Date.now()
      });
      // Remove from Receiver's tracked bag set (it is now listed on market)
      trackedReceiverWeapons.get(step.receiverProfileId)?.delete(weapon.u);

      addLog(
        `🏷️ [${step.receiverCharName}] วางขาย "${weapon.name}" (Lv.${weapon.lv}) ราคา ${listPrice.toLocaleString()}g (ภาษี ${recInfo.taxPct}% · รับสุทธิ ~${estNet.toLocaleString()}g)`,
        'info'
      );

      // 7. Delay before Sender buys (Burst mode: fast ~120ms & skip fake browse; Stealth mode: natural 8–22s + organic browse)
      const pauseMs = isBurstNow ? 120 : randInt(8000, 22000);
      const pauseUntil = Date.now() + pauseMs;
      while (Date.now() < pauseUntil && !cycle.aborted) {
        await sleep(isBurstNow ? 60 : 250);
      }

      if (cycle.aborted) {
        step.status = 'skipped';
        step.resultText = 'ถูกยกเลิกระหว่างรอซื้อ (กำลังถอนรายการคืนให้ตัวรับ)';
        await unlistReceiverListing(receiverProf, createdListingId).catch(() => {});
        activeListings.delete(createdListingId);
        return;
      }

      if (!isBurstNow) {
        // 8. Sender organically browses that weapon itemId first, waits briefly, then buys the exact listingId!
        const browseRes = await searchClientMarket(senderProf, { k: 'item', ids: [weapon.id], sort: 'price', page: 0 });
        await sleep(randInt(1400, 3400));

        const matchedOnShelf = (browseRes.list || []).find(l => String(l.id) === String(createdListingId));
        if (matchedOnShelf && !matchedOnShelf.buyOk) {
          step.status = 'failed';
          step.resultText = 'ระบบเกมบล็อกการซื้อรายการนี้ (กำลังถอนรายการคืนให้ตัวรับ)';
          await unlistReceiverListing(receiverProf, createdListingId).catch(() => {});
          activeListings.delete(createdListingId);
          return;
        }
      }

      const buyRes = await buyClientMarketListing(senderProf, createdListingId, 1, true);
      if (buyRes.ok && buyRes.spent > 0) {
        activeListings.delete(createdListingId);
        if (buyRes.newWeapon?.u) {
          if (!trackedSenderBoughtWeapons.has(cycle.senderProfileId)) {
            trackedSenderBoughtWeapons.set(cycle.senderProfileId, new Set());
          }
          trackedSenderBoughtWeapons.get(cycle.senderProfileId).add(buyRes.newWeapon.u);
        }

        const actualGross = buyRes.spent;
        const actualTax = Math.round((actualGross * recInfo.taxPct) / 100);
        const actualNet = Math.max(0, actualGross - actualTax);

        cycle.totalGrossSent += actualGross;
        cycle.totalEstimatedTax += actualTax;
        cycle.totalNetReceived += actualNet;

        stats.totalGrossTransferred += actualGross;
        stats.totalEstimatedTax += actualTax;
        stats.totalNetReceived += actualNet;
        if (!stats.byReceiver || typeof stats.byReceiver !== 'object') stats.byReceiver = {};
        const rKey = String(step.receiverCharName || step.receiverProfileId || 'unknown');
        if (!stats.byReceiver[rKey]) {
          stats.byReceiver[rKey] = { receiverCharName: rKey, count: 0, grossCoins: 0, taxCoins: 0, netCoins: 0, lastAt: 0 };
        }
        stats.byReceiver[rKey].count += 1;
        stats.byReceiver[rKey].grossCoins += actualGross;
        stats.byReceiver[rKey].taxCoins += actualTax;
        stats.byReceiver[rKey].netCoins += actualNet;
        stats.byReceiver[rKey].lastAt = Date.now();
        stats.recentTransfers.unshift({
          time: Date.now(),
          serverLabel: cycle.serverLabel,
          senderCharName: cycle.senderCharName,
          receiverCharName: step.receiverCharName,
          itemName: weapon.name,
          weaponLv: weapon.lv,
          grossCoins: actualGross,
          taxPct: recInfo.taxPct,
          taxCoins: actualTax,
          netCoins: actualNet
        });
        if (stats.recentTransfers.length > 120) stats.recentTransfers.length = 120;
        savePersistedStats();

        step.status = 'done';
        step.actualSpent = actualGross;
        step.actualTax = actualTax;
        step.actualNet = actualNet;
        step.resultText = `✅ ซื้อ "${weapon.name}" จาก ${step.receiverCharName} (${actualGross.toLocaleString()}g ➔ สุทธิ ${actualNet.toLocaleString()}g)`;

        clearReceiverFailure(step.receiverProfileId);
        addLog(
          `✅ [${cycle.senderCharName}] ➔ [${step.receiverCharName}] สำเร็จ! "${weapon.name}" ${actualGross.toLocaleString()}g (ภาษี ${recInfo.taxPct}% = -${actualTax.toLocaleString()}g · รับสุทธิ ${actualNet.toLocaleString()}g)`,
          'success'
        );

        // Optional: keep Sender bag from overflowing by NPC-selling tracked bought sacrificial weapons ONLY when bag >= 28 items
        if (config.autoCleanSenderWeapons) {
          const senderTracked = Array.from(trackedSenderBoughtWeapons.get(cycle.senderProfileId) || []);
          await cleanupSenderBoughtWeaponsIfFull(senderProf, senderTracked).catch(() => {});
        }

        // Schedule Receiver mail claim (Burst mode: fast 2s + coalesced per Receiver; Stealth mode: organic 18–55s)
        if (config.autoClaimReceiverMail) {
          if (isBurstNow) {
            const targetDue = Date.now() + 2000;
            const existingClaim = pendingMailClaims.find(mc => String(mc.receiverProfileId || '') === String(step.receiverProfileId));
            if (existingClaim) {
              existingClaim.dueAt = Math.min(Number(existingClaim.dueAt) || targetDue, targetDue);
              existingClaim.burst = true;
            } else {
              pendingMailClaims.push({
                receiverProfileId: step.receiverProfileId,
                charName: step.receiverCharName,
                cycleId: cycle.cycleId,
                dueAt: targetDue,
                retries: 0,
                burst: true
              });
            }
          } else {
            pendingMailClaims.push({
              receiverProfileId: step.receiverProfileId,
              charName: step.receiverCharName,
              cycleId: cycle.cycleId,
              dueAt: Date.now() + randInt(18000, 55000),
              retries: 0
            });
          }
        }
      } else {
        // Buy failed — safely unlist Receiver's weapon so it doesn't linger on market!
        step.status = 'failed';
        step.resultText = `ซื้ออาวุธไม่สำเร็จ: ${buyRes.error || 'unknown'} (ถอนรายการคืนแล้ว)`;
        addLog(`⚠️ [${cycle.senderCharName}] ซื้อ "${weapon.name}" ไม่สำเร็จ (${buyRes.error}) — กำลังถอนรายการคืนให้ ${step.receiverCharName}`, 'warn');
        await unlistReceiverListing(receiverProf, createdListingId).catch(() => {});
        activeListings.delete(createdListingId);
      }
    } finally {
      if (receiverMovedToCoco) {
        receiverMovedToCoco = false;
        burstParkedReceivers.delete(step.receiverProfileId);
        await releaseClientToFarm(receiverProf).catch(() => {});
      }
      unlockBurstProfile(cycle.senderProfileId);
      if (receiverLockHeld) {
        unlockBurstProfile(step.receiverProfileId);
        receiverLockHeld = false;
      }
      const nextPending = cycle.steps.find(s => s.status === 'pending');
      const gapToNextMs = nextPending ? (nextPending.scheduledAt - Date.now()) : Infinity;
      if (senderMoveFailed || !nextPending || gapToNextMs > 75000 || cycle.aborted) {
        cycle.stayingInCamp = false;
        await releaseClientToFarm(senderProf).catch(() => {});
      } else {
        cycle.stayingInCamp = true;
      }
    }
  }

  // ==================== MAIN BACKGROUND TICK LOOP ====================

  async function processMailClaims() {
    const now = Date.now();
    for (let i = pendingMailClaims.length - 1; i >= 0; i--) {
      const mc = pendingMailClaims[i];
      if (now < mc.dueAt) continue;
      const prof = findProfile(mc.receiverProfileId);
      const isBusyNow = Boolean(!prof || !isProfileAvailableForStealth(prof) || activeBurstProfiles.has(String(mc.receiverProfileId)));
      if (isBusyNow) {
        mc.retries = Number(mc.retries || 0) + 1;
        if (mc.retries <= 3) {
          mc.dueAt = now + ((mc.burst || config.burstMode) ? 2500 : 15000);
        } else {
          pendingMailClaims.splice(i, 1);
        }
        continue;
      }
      pendingMailClaims.splice(i, 1);
      const res = await claimReceiverMail(prof, config.depositReceiverVault).catch(() => null);
      if (res && res.ok && res.deltaCoins > 0) {
        addLog(`📬 [${mc.charName}] กดรับเงินจากการขายตลาดในกล่องจดหมายอัตโนมัติ +${res.deltaCoins.toLocaleString()}g`, 'success');
      } else if ((!res || !res.ok) && Number(mc.retries || 0) < 2) {
        pendingMailClaims.push(Object.assign({}, mc, { retries: Number(mc.retries || 0) + 1, dueAt: now + ((mc.burst || config.burstMode) ? 3000 : 18000) }));
      }
    }
  }

  function healStuckRuntimeState(now = Date.now()) {
    const HUNG_STEP_MS = 150000; // 2.5 minutes max for any single decoy/receiver step
    const ORPHAN_LOCK_MS = 180000; // 3 minutes max for an unowned activeBurstProfiles lock
    const STALE_LISTING_MS = 30 * 60 * 1000;
    const STREAK_DECAY_MS = 15 * 60 * 1000;
    let healed = 0;

    // Helper: check if another healthy running cycle is actively using profileId
    const isOwnedByHealthyStep = (pid, excludeCid = '') => {
      for (const c of activeCycles.values()) {
        if (!c || c.status !== 'running' || !c.stepBusy) continue;
        if (excludeCid && c.cycleId === excludeCid) continue;
        if (String(c.senderProfileId || '') === pid) return true;
        if (Array.isArray(c.steps) && c.steps.some(s => s && s.status === 'running' && String(s.receiverProfileId || '') === pid)) {
          return true;
        }
      }
      return false;
    };

    // A & B. Recover hung stepBusy steps and zombie running cycles
    for (const cycle of activeCycles.values()) {
      if (!cycle || cycle.status !== 'running') continue;

      if (cycle.stepBusy && Number(cycle.stepStartedAt) > 0 && (now - Number(cycle.stepStartedAt)) > HUNG_STEP_MS) {
        const runningStep = Array.isArray(cycle.steps) ? cycle.steps.find(s => s && s.status === 'running') : null;
        if (runningStep) {
          runningStep.status = 'failed';
          runningStep.resultText = 'ขั้นตอนค้างเกินเวลา (รีเซ็ตอัตโนมัติ)';
        }
        cycle._stepToken = (Number(cycle._stepToken) || 0) + 1;
        cycle.stepBusy = false;
        cycle.stepStartedAt = 0;
        healed++;

        const sPid = String(cycle.senderProfileId || '');
        if (sPid && !isOwnedByHealthyStep(sPid, cycle.cycleId)) {
          unlockBurstProfile(sPid);
          const sp = findProfile(sPid);
          if (sp) releaseClientToFarm(sp).catch(() => {});
        }
        const rPid = runningStep ? String(runningStep.receiverProfileId || '') : '';
        if (rPid && !isOwnedByHealthyStep(rPid, cycle.cycleId)) {
          unlockBurstProfile(rPid);
          burstParkedReceivers.delete(rPid);
          const rp = findProfile(rPid);
          if (rp) releaseClientToFarm(rp).catch(() => {});
        }
        addLog(`🩺 [Self-Heal] ตรวจพบขั้นตอนของ "${cycle.senderCharName}" ค้างเกิน 2.5 นาที — ปลดล็อกและเดินคิวต่อให้อัตโนมัติแล้ว`, 'warn');
      }

      const maxCycleMs = Math.max(40, (Number(cycle.durationMinutes) || 15) + 25) * 60 * 1000;
      if ((now - (Number(cycle.startedAt) || now)) > maxCycleMs) {
        cycle.aborted = true;
        cycle._stepToken = (Number(cycle._stepToken) || 0) + 1;
        cycle.stepBusy = false;
        cycle.stepStartedAt = 0;
        cycle.status = 'cancelled';
        cycle.finishedAt = now;
        healed++;
        const sPid = String(cycle.senderProfileId || '');
        if (sPid && !isOwnedByHealthyStep(sPid, cycle.cycleId)) {
          unlockBurstProfile(sPid);
          const sp = findProfile(sPid);
          if (sp) releaseClientToFarm(sp).catch(() => {});
        }
        addLog(`🩺 [Self-Heal] ยกเลิกรอบค้างเกินเวลาของ "${cycle.senderCharName}" เพื่อคืนช่องคิวอัตโนมัติ`, 'warn');
      }
    }

    // C. Clear orphan activeBurstProfiles locks (> 3 min without healthy running step owner)
    for (const pid of Array.from(activeBurstProfiles)) {
      const lockedAt = Number(activeBurstLockAt.get(pid) || 0);
      if (lockedAt > 0 && (now - lockedAt) <= ORPHAN_LOCK_MS) continue;
      if (isOwnedByHealthyStep(pid)) continue;
      if (lockedAt === 0) {
        // Legacy/un-timestamped lock: stamp once so it can still heal after ORPHAN_LOCK_MS if truly orphaned
        activeBurstLockAt.set(pid, now);
        continue;
      }
      unlockBurstProfile(pid);
      burstParkedReceivers.delete(pid);
      healed++;
      addLog(`🩺 [Self-Heal] ปลดล็อกค้างอัตโนมัติให้โปรไฟล์ ${pid}`, 'warn');
    }

    // D. Decay receiverFailStreak after 15 minutes cleanly outside active cooldown
    for (const [rid, lastAt] of Array.from(receiverLastFailAt.entries())) {
      if ((now - lastAt) > STREAK_DECAY_MS && now >= (receiverCooldownUntil.get(rid) || 0)) {
        receiverFailStreak.delete(rid);
        receiverLastFailAt.delete(rid);
      }
    }

    // E. Prune stale activeListings older than 30 minutes
    for (const [lid, l] of Array.from(activeListings.entries())) {
      if ((now - (Number(l?.createdAt) || 0)) > STALE_LISTING_MS) {
        activeListings.delete(lid);
      }
    }

    return healed;
  }

  async function tick() {
    if (tickInFlight) {
      if (tickStartedAt > 0 && (Date.now() - tickStartedAt) >= 45000) {
        addLog('🩺 [Self-Heal] ตรวจพบรอบตรวจคิวค้างเกิน 45 วินาที — รีเซ็ตตัวทำงานอัตโนมัติแล้ว', 'warn');
        tickInFlight = false;
        tickStartedAt = 0;
      } else {
        return;
      }
    }
    tickInFlight = true;
    tickStartedAt = Date.now();
    try {
      const now = Date.now();

      // 0. 24/7 Self-Healing Watchdog: recover hung steps, zombie cycles, orphan locks & stale state
      healStuckRuntimeState(now);

      // 1. Process due Receiver mail claims (runs even if user paused new cycles so sold coins are always claimed!)
      await processMailClaims();

      // 2. If enabled, auto-scan eligible Senders into queue
      if (config.enabled) {
        enqueueEligibleSenders(null);
      }

      // 3. Promote queued Senders into activeCycles (Burst mode pipelines up to 4 concurrent Senders!)
      // Never drain/discard queued Senders while an online Receiver on their server is only cooling down!
      const effectiveMaxConcurrent = config.burstMode ? Math.max(config.maxConcurrentCycles, 4) : config.maxConcurrentCycles;
      const runningCount = Array.from(activeCycles.values()).filter(c => c.status === 'running').length;
      if (queue.length > 0 && runningCount < effectiveMaxConcurrent) {
        let slotsLeft = effectiveMaxConcurrent - runningCount;
        let idx = 0;
        while (idx < queue.length && slotsLeft > 0) {
          const item = queue[idx];
          // Skip auto-queued items if master engine was turned off, but still allow manually queued items
          if (!config.enabled && !item.manual) {
            queue.splice(idx, 1);
            continue;
          }
          const recPool = getReceiverPoolStatusForServer(item.serverKey);
          if (recPool.eligible.length === 0 && recPool.coolingDown.length > 0) {
            const lastWarnAt = lastCooldownWaitLogByServer.get(item.serverKey) || 0;
            if (now - lastWarnAt >= 60000) {
              lastCooldownWaitLogByServer.set(item.serverKey, now);
              const remSec = Math.max(1, Math.ceil((recPool.earliestReadyAt - now) / 1000));
              const recNames = recPool.coolingDown.map(x => x.snap.charName).join(', ');
              const sameSrvCount = queue.filter(q => q.serverKey === item.serverKey).length;
              addLog(`⏳ ตัวรับเงิน [${recNames}] กำลังพักคิวอีก ${remSec} วิ — เก็บคิวตัวเด็ก (${sameSrvCount} จอ) รอไว้ จะเริ่มรวมเงินต่อให้อัตโนมัติเมื่อครบเวลา`, 'warn');
            }
            idx++;
            continue;
          }
          queue.splice(idx, 1);
          const started = startQueuedCycle(item);
          if (started === 'COOLING') {
            queue.splice(idx, 0, item);
            idx++;
            continue;
          }
          if (started && typeof started === 'object') {
            slotsLeft--;
          }
        }
      }

      // 4. Advance due steps in activeCycles (non-blocking per cycle)
      for (const cycle of activeCycles.values()) {
        if (cycle.status !== 'running' || cycle.stepBusy) continue;

        if (cycle.aborted) {
          cycle.status = 'cancelled';
          cycle.finishedAt = now;
          const sp = findProfile(cycle.senderProfileId);
          if (sp) await releaseClientToFarm(sp).catch(() => {});
          continue;
        }

        const nextStep = cycle.steps.find(s => s.status === 'pending');
        if (!nextStep) {
          cycle.status = 'completed';
          cycle.finishedAt = now;
          const noTransfer = Number(cycle.totalGrossSent || 0) <= 0;
          const wasBurst = Boolean(cycle.burstMode || config.burstMode);
          if (wasBurst) {
            if (noTransfer) {
              senderCooldownUntil.set(cycle.senderProfileId, now + 10 * 1000);
            } else {
              senderCooldownUntil.delete(cycle.senderProfileId);
            }
            if (queue.length > 0) scheduleImmediateBurstTick();
          } else {
            const retryCooldownMin = noTransfer ? Math.min(3, config.senderCooldownMinutes) : config.senderCooldownMinutes;
            senderCooldownUntil.set(cycle.senderProfileId, now + retryCooldownMin * 60 * 1000);
          }
          stats.totalCyclesCompleted++;
          savePersistedStats();
          const sp = findProfile(cycle.senderProfileId);
          if (sp) await releaseClientToFarm(sp).catch(() => {});
          if (noTransfer) {
            const retryTxt = wasBurst ? '10 วินาที' : `${Math.min(3, config.senderCooldownMinutes)} นาที`;
            addLog(
              `⚠️ จบรอบ${wasBurst ? ' Burst' : 'เนียน'} "${cycle.senderCharName}" แต่ยังโยกเงินไม่สำเร็จ (0g) · ซื้อสุ่ม ${cycle.decoysBought} ชิ้น (${cycle.totalDecoySpent.toLocaleString()}g) · จะลองใหม่อีกครั้งใน ${retryTxt}`,
              'warn'
            );
          } else {
            addLog(
              wasBurst
                ? `⚡ จบรอบ Burst "${cycle.senderCharName}" · ดึงรวดเดียว Gross ${cycle.totalGrossSent.toLocaleString()}g (สุทธิ ${cycle.totalNetReceived.toLocaleString()}g)`
                : `🏁 จบรอบเนียน "${cycle.senderCharName}" · โยก Gross ${cycle.totalGrossSent.toLocaleString()}g (สุทธิ ${cycle.totalNetReceived.toLocaleString()}g) · ซื้อสุ่ม ${cycle.decoysBought} ชิ้น (${cycle.totalDecoySpent.toLocaleString()}g) · พักคูลดาวน์ ${config.senderCooldownMinutes} นาที`,
              'success'
            );
          }
          continue;
        }

        if (now >= nextStep.scheduledAt) {
          const isCycleBurst = Boolean(cycle.burstMode || config.burstMode);
          // Burst pipelines Receiver acquisition inside executeReceiverWeaponStep after Sender pre-walks; Stealth defers cleanly 7-14s!
          const senderLocked = activeBurstProfiles.has(cycle.senderProfileId);
          const receiverLocked = !isCycleBurst && nextStep.type === 'receiver_buy' && activeBurstProfiles.has(nextStep.receiverProfileId);
          if (senderLocked || receiverLocked) {
            nextStep.scheduledAt = now + (isCycleBurst ? 350 : randInt(7000, 14000));
            continue;
          }
          const runToken = (Number(cycle._stepToken) || 0) + 1;
          cycle._stepToken = runToken;
          cycle.stepBusy = true;
          cycle.stepStartedAt = now;
          nextStep.status = 'running';
          const runner = nextStep.type === 'decoy'
            ? executeDecoyStep(cycle, nextStep)
            : executeReceiverWeaponStep(cycle, nextStep);
          runner
            .catch(err => {
              if (cycle._stepToken !== runToken) return;
              nextStep.status = 'failed';
              nextStep.resultText = err?.message || String(err);
              addLog(`⚠️ [${cycle.senderCharName}] ขั้นตอน #${nextStep.stepIdx} ขัดข้อง: ${nextStep.resultText}`, 'warn');
            })
            .finally(() => {
              if (cycle._stepToken === runToken) {
                cycle.stepBusy = false;
                cycle.stepStartedAt = 0;
              }
              if (isCycleBurst) scheduleImmediateBurstTick();
            });
        }
      }

      // 5. Prune finished cycles older than 40 minutes
      for (const [cid, c] of activeCycles.entries()) {
        if (c.status !== 'running' && (now - (c.finishedAt || c.startedAt) > 40 * 60 * 1000)) {
          activeCycles.delete(cid);
        }
      }

      // 5b. Auto-release parked Burst Receivers once no more Burst work remains for them
      for (const rid of Array.from(burstParkedReceivers)) {
        if (!activeBurstProfiles.has(rid) && !hasMoreBurstWorkForReceiver(rid)) {
          burstParkedReceivers.delete(rid);
          const rp = findProfile(rid);
          if (rp) await releaseClientToFarm(rp).catch(() => {});
        }
      }
    } finally {
      tickInFlight = false;
      tickStartedAt = 0;
    }
  }

  async function stopAllAndCleanup() {
    config.enabled = false;
    savePersistedConfig();
    queue.length = 0;
    const stopNow = Date.now();
    for (const c of activeCycles.values()) {
      if (c.status === 'running') {
        c.aborted = true;
        c._stepToken = (Number(c._stepToken) || 0) + 1;
        c.stepBusy = false;
        c.stepStartedAt = 0;
        c.status = 'cancelled';
        c.finishedAt = stopNow;
      }
    }
    // Unlist any active JIT listings left open
    const toUnlist = Array.from(activeListings.values());
    for (const l of toUnlist) {
      const rp = findProfile(l.receiverProfileId);
      if (rp) await unlistReceiverListing(rp, l.listingId).catch(() => {});
      activeListings.delete(l.listingId);
    }
    await releaseAllParkedBurstReceivers();
    activeBurstProfiles.clear();
    activeBurstLockAt.clear();
    burstParkedReceivers.clear();
    failedReceiverWeaponUids.clear();
    senderCooldownUntil.clear();
    receiverCooldownUntil.clear();
    receiverFailStreak.clear();
    receiverLastFailAt.clear();
    tickInFlight = false;
    tickStartedAt = 0;
    addLog('⏹️ หยุดระบบ Newรวมเงิน (Beta) และล้างคิวรอเรียบร้อยแล้ว', 'warn');
  }

  function buildUiState() {
    const now = Date.now();
    const recSet = new Set(config.receiverProfileIds);
    const exclSet = new Set(config.excludedSenderProfileIds);
    const profiles = getProfilesList().map(p => {
      const snap = getProfileSnapshot(p);
      const isReceiver = recSet.has(snap.profileId);
      const isExcluded = exclSet.has(snap.profileId);
      const qIdx = queue.findIndex(q => q.senderProfileId === snap.profileId);
      let activeCycleId = '';
      for (const c of activeCycles.values()) {
        if (c.status === 'running' && c.senderProfileId === snap.profileId) {
          activeCycleId = c.cycleId;
          break;
        }
      }
      const cdUntil = senderCooldownUntil.get(snap.profileId) || 0;
      const cooldownLeftSec = Math.max(0, Math.ceil((cdUntil - now) / 1000));
      return {
        ...snap,
        isReceiver,
        isExcluded,
        queuePos: qIdx >= 0 ? qIdx + 1 : 0,
        activeCycleId,
        cooldownLeftSec,
        inBurst: activeBurstProfiles.has(snap.profileId),
        meetsTrigger: !isReceiver && !isExcluded && snap.canMarket && (!config.requireStartBot || snap.isBotStarted) && snap.spendableCoins >= config.triggerCoins
      };
    });

    const startedBotsCount = profiles.filter(p => p.isBotStarted).length;
    const startedSendersCount = profiles.filter(p => !p.isReceiver && !p.isExcluded && p.isBotStarted).length;
    const waitingStartBotCount = profiles.filter(p => !p.isReceiver && !p.isExcluded && p.canMarket && !p.isBotStarted && p.spendableCoins >= config.triggerCoins).length;

    const cyclesList = Array.from(activeCycles.values())
      .sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0))
      .slice(0, 20)
      .map(c => ({
        cycleId: c.cycleId,
        status: c.status,
        senderProfileId: c.senderProfileId,
        senderCharName: c.senderCharName,
        serverKey: c.serverKey,
        serverLabel: c.serverLabel,
        startCoins: c.startCoins,
        keepCoins: c.keepCoins,
        durationMinutes: c.durationMinutes,
        startedAt: c.startedAt,
        estimatedEndAt: c.estimatedEndAt,
        finishedAt: c.finishedAt,
        stayingInCamp: c.stayingInCamp,
        receiversSummary: c.receiversSummary,
        totalGrossSent: c.totalGrossSent,
        totalEstimatedTax: c.totalEstimatedTax,
        totalNetReceived: c.totalNetReceived,
        totalDecoySpent: c.totalDecoySpent,
        decoysBought: c.decoysBought,
        steps: c.steps.map(s => ({
          stepIdx: s.stepIdx,
          type: s.type,
          receiverCharName: s.receiverCharName || '',
          receiverTaxPct: s.receiverTaxPct || 15,
          estimatedPrice: s.estimatedPrice || 0,
          scheduledAt: s.scheduledAt,
          status: s.status,
          resultText: s.resultText,
          actualSpent: s.actualSpent,
          actualNet: s.actualNet,
          itemName: s.itemName
        }))
      }));

    return {
      success: true,
      config,
      stats,
      profiles,
      queue: queue.slice(),
      activeCycles: cyclesList,
      activeListingsCount: activeListings.size,
      runningCyclesCount: cyclesList.filter(c => c.status === 'running').length,
      pendingMailClaimsCount: pendingMailClaims.length,
      startedBotsCount,
      startedSendersCount,
      waitingStartBotCount,
      logs: logs.slice(0, 80),
      serverTime: now
    };
  }

  function start() {
    if (tickTimer) return;
    if (config.enabled) {
      addLog(
        `🟢 โหลดสถานะเปิดระบบ Newรวมเงิน (Beta) ออโต้ค้างไว้ (ตัวรับ ${config.receiverProfileIds.length} ตัว) — จะเริ่มทำงานอัตโนมัติทันทีเมื่อกด Start Bot`,
        'success'
      );
    }
    tickTimer = setInterval(() => { tick().catch(() => {}); }, 4000);
  }

  function notifyBotStarted() {
    if (config.enabled) {
      setTimeout(() => { tick().catch(() => {}); }, 1200);
    }
  }

  function stop() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function hasActiveBurstLock() {
    return activeBurstProfiles.size > 0;
  }

  function isProfileLocked(profileId) {
    return activeBurstProfiles.has(String(profileId || ''));
  }

  function readJson(req, maxBytes = 65536) {
    return new Promise((resolve, reject) => {
      let body = '';
      req.on('data', c => {
        body += c;
        if (Buffer.byteLength(body, 'utf8') > maxBytes) {
          reject(new Error('Body too large'));
          try { req.destroy(); } catch (_) {}
        }
      });
      req.on('end', () => {
        try { resolve(body ? JSON.parse(body) : {}); } catch (e) { reject(e); }
      });
      req.on('error', reject);
    });
  }

  async function handleRoute(req, res, pathname, parsedUrl, sendJSON) {
    if (!pathname || !pathname.startsWith('/api/stealth-consolidate')) return false;
    const sub = pathname.slice('/api/stealth-consolidate'.length);

    try {
      if (sub === '/state' && req.method === 'GET') {
        sendJSON(buildUiState());
        return true;
      }

      if (sub === '/config' && req.method === 'POST') {
        const body = await readJson(req);
        const wasBurst = Boolean(config.burstMode);
        config = sanitizeConfig(Object.assign({}, body, { vaultDefaultMigratedV2: true }), config);
        savePersistedConfig();
        if (config.burstMode && !wasBurst) {
          senderCooldownUntil.clear();
          addLog('⚡ เปิดใช้งานโหมด Burst — ดึงเงินรวดเดียวเมื่อเงินถึงเกณฑ์ (ไม่ซื้อสุ่ม · ไม่รอคูลดาวน์)', 'success');
          if (config.enabled) tick().catch(() => {});
        } else if (!config.burstMode && wasBurst) {
          await releaseAllParkedBurstReceivers();
        }
        sendJSON({ success: true, config, state: buildUiState() });
        return true;
      }

      if (sub === '/start' && req.method === 'POST') {
        const body = await readJson(req).catch(() => ({}));
        if (body && Object.keys(body).length > 0) {
          config = sanitizeConfig(Object.assign({}, body, { enabled: true, vaultDefaultMigratedV2: true }), config);
        } else {
          config.enabled = true;
          config.vaultDefaultMigratedV2 = true;
        }
        if (config.receiverProfileIds.length === 0) {
          sendJSON({ success: false, error: 'กรุณาเลือก "ตัวรับเงิน" อย่างน้อย 1 ตัวละครก่อนเปิดระบบ' }, 400);
          return true;
        }
        receiverCooldownUntil.clear();
        receiverFailStreak.clear();
        if (config.burstMode) senderCooldownUntil.clear();
        savePersistedConfig();
        addLog(`🟢 เปิดระบบ Newรวมเงิน (Beta) ออโต้ค้างไว้จนกว่าจะปิด — ตัวรับ ${config.receiverProfileIds.length} ตัว · เงื่อนไขเริ่ม ${config.triggerCoins.toLocaleString()}g เหลือติดตัว ${config.keepCoins.toLocaleString()}g · ทำงานเมื่อกด Start Bot`, 'success');
        tick().catch(() => {});
        sendJSON({ success: true, state: buildUiState() });
        return true;
      }

      if (sub === '/stop' && req.method === 'POST') {
        await stopAllAndCleanup();
        sendJSON({ success: true, state: buildUiState() });
        return true;
      }

      if (sub === '/queue-now' && req.method === 'POST') {
        const body = await readJson(req);
        const profileId = body?.profileId ? String(body.profileId).trim() : null;
        if (config.receiverProfileIds.length === 0) {
          sendJSON({ success: false, error: 'กรุณาเลือก "ตัวรับเงิน" อย่างน้อย 1 ตัวละครก่อนเพิ่มเข้าคิว' }, 400);
          return true;
        }
        receiverCooldownUntil.clear();
        receiverFailStreak.clear();
        if (config.burstMode) {
          if (profileId) senderCooldownUntil.delete(profileId);
          else senderCooldownUntil.clear();
        }
        const added = enqueueEligibleSenders(profileId);
        if (added === 0) {
          sendJSON({
            success: false,
            error: profileId
              ? 'ตัวละครนี้ยังไม่พร้อมเข้าคิว (ต้องกด Start Bot แล้ว · ออนไลน์ · เงินถึงเงื่อนไข · มีตัวรับออนไลน์ในเซิร์ฟเดียวกัน)'
              : 'ไม่พบตัวเด็กที่กด Start Bot และเงินครบเงื่อนไขในขณะนี้ (ระบบจะเริ่มทำงานเมื่อกด Start Bot แล้วเท่านั้น)'
          }, 400);
          return true;
        }
        tick().catch(() => {});
        sendJSON({ success: true, added, state: buildUiState() });
        return true;
      }

      if (sub === '/cancel-cycle' && req.method === 'POST') {
        const body = await readJson(req);
        const cid = String(body?.cycleId || '').trim();
        const qid = String(body?.queueId || '').trim();
        if (qid) {
          const idx = queue.findIndex(x => x.queueId === qid);
          if (idx >= 0) {
            const removed = queue.splice(idx, 1)[0];
            addLog(`🗑️ ถอด "${removed.senderCharName}" ออกจากคิวรอแล้ว`, 'warn');
          }
        }
        if (cid && activeCycles.has(cid)) {
          const c = activeCycles.get(cid);
          c.aborted = true;
          addLog(`🛑 สั่งยกเลิกรอบของ "${c.senderCharName}" (หากมีรายการวางขายค้าง ระบบจะถอนคืนให้ตัวรับอัตโนมัติ)`, 'warn');
        }
        sendJSON({ success: true, state: buildUiState() });
        return true;
      }

      if (sub === '/clear-history' && req.method === 'POST') {
        stats.recentTransfers = [];
        stats.recentDecoys = [];
        logs.length = 0;
        savePersistedStats();
        sendJSON({ success: true, state: buildUiState() });
        return true;
      }

      if (sub === '/reset-stats' && req.method === 'POST') {
        stats = {
          totalCyclesCompleted: 0,
          totalGrossTransferred: 0,
          totalEstimatedTax: 0,
          totalNetReceived: 0,
          totalDecoysBought: 0,
          totalDecoySpent: 0,
          totalWeaponsAcquired: 0,
          totalWeaponCost: 0,
          totalCancelDepositLost: 0,
          byReceiver: {},
          recentTransfers: [],
          recentDecoys: []
        };
        savePersistedStats();
        addLog('🧹 รีเซ็ตยอดสรุปภาพรวมสะสมทั้งหมดเป็น 0 เรียบร้อยแล้ว', 'info');
        sendJSON({ success: true, state: buildUiState() });
        return true;
      }

      sendJSON({ success: false, error: 'NOT_FOUND' }, 404);
      return true;
    } catch (e) {
      sendJSON({ success: false, error: e?.message || String(e) }, 500);
      return true;
    }
  }

  return {
    start,
    stop,
    notifyBotStarted,
    hasActiveBurstLock,
    isProfileLocked,
    handleRoute,
    getState: buildUiState,
    _tickForTest: tick,
    _healStuckForTest: (nowMs) => healStuckRuntimeState(nowMs),
    _lockBurstProfileForTest: (pid, ts) => {
      const key = String(pid || '').trim();
      if (!key) return;
      activeBurstProfiles.add(key);
      activeBurstLockAt.set(key, Number(ts) || Date.now());
    },
    _getCycleForTest: (cid) => activeCycles.get(cid),
    _getCooldownUntil: (pid) => senderCooldownUntil.get(String(pid || '')) || 0
  };
}

module.exports = { createStealthMarketConsolidator };
