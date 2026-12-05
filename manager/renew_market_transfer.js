// manager/renew_market_transfer.js
// Pre-Renew Central Market (ลุงโกโก้) Gold Rescue for Non-Premium ("ไม่มีกองไฟ") Characters.
// When a character being Renewed lacks Premium/Campfire and cannot deposit gold into Shared Vault,
// selects the richest eligible Lv.31+ online character on our screens on the same server,
// lists an item via Central Market fallback engine, buys it with the renewing character,
// claims proceeds + resumes bot farming on the richest character, and then proceeds with Renew.

'use strict';

const { executeMarketFallbackTransfer } = require('./nc_market_fallback_transfer');

function defaultUnpackEvalResult(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'no-response' };
  if (raw.result && typeof raw.result === 'object') return raw.result;
  if (raw.error || raw.evalError) return { ok: false, error: String(raw.error || raw.evalError) };
  return raw;
}

/**
 * Pick & sort eligible online Lv.31+ characters on the same server, richest first.
 * Tie-breakers prioritize candidates able to cover listing deposit (>= 500g) and Premium accounts (10% tax / 20 slots).
 */
function pickBestRichestMarketReceivers({
  senderProfile,
  senderLiveState = null,
  allProfiles = [],
  getLiveState = () => null,
  isProfileOpen = () => false,
  activeRenewIds = new Set(),
  normalizeServerName = (s) => String(s || '').trim(),
  excludeIds = new Set()
} = {}) {
  const senderId = String(senderProfile?.id || '');
  const senderLs = senderLiveState || (senderId ? getLiveState(senderProfile) : null) || {};
  const senderServer = normalizeServerName(
    senderLs.serverName || senderProfile?.serverName || senderProfile?.lastServerName || ''
  );
  const senderCharLower = String(senderLs.charName || senderProfile?.lastCharName || '').trim().toLowerCase();

  const candidates = [];
  const now = Date.now();

  for (const p of (allProfiles || [])) {
    if (!p || !p.id) continue;
    const pid = String(p.id);
    if (pid === senderId) continue;
    if (excludeIds && excludeIds.has(pid)) continue;
    if (activeRenewIds && activeRenewIds.has(pid)) continue;
    if (!p.debugPort || !isProfileOpen(pid)) continue;
    if (p.isBanned || p.isJailed || p.isIpDeviceBlocked) continue;

    const ls = getLiveState(p);
    if (!ls || ls.error || ls._syntheticLoading) continue;
    if (ls.screenPhase && ls.screenPhase !== 'in_game') continue;
    if (ls.isOnline === false) continue;
    if (ls.gemRush?.enabled || ls.consolidationReceiverMode || ls.stealthMarketBusy) continue;

    const hasPremium = Boolean(ls.hasPremium || (Number(ls.premiumUntil || p.lastPremiumUntil || 0) > now));
    const lv = Number(ls.baseLv ?? ls.lv ?? ls.level ?? p.lastLevel ?? 0) || 0;
    if (!hasPremium && lv < 31) continue;

    const candServer = normalizeServerName(ls.serverName || p.serverName || p.lastServerName || '');
    if (senderServer && candServer && candServer !== senderServer) continue;
    if (senderServer && !candServer) continue;

    const charName = String(ls.charName || p.lastCharName || p.name || '').trim();
    const candCharLower = charName.toLowerCase();
    if (senderCharLower && candCharLower && candCharLower === senderCharLower) continue;

    const freeGold = Math.max(0, Math.floor(Number(ls.zeny ?? ls.coins ?? p.lastZeny ?? 0) || 0));
    const vaultCoins = hasPremium ? Math.max(0, Math.floor(Number(ls.vaultCoins ?? p.lastVaultCoins ?? 0) || 0)) : 0;
    const totalWealth = freeGold + vaultCoins;
    const canPayDeposit = totalWealth >= 500;

    candidates.push({
      profile: p,
      liveState: ls,
      profileId: pid,
      profileName: String(p.name || pid),
      charName: charName || String(p.name || pid),
      lv,
      serverName: candServer || senderServer || '',
      freeGold,
      vaultCoins,
      totalWealth,
      hasPremium,
      canPayDeposit,
      taxPct: hasPremium ? 10 : 15
    });
  }

  candidates.sort((a, b) => {
    if (a.canPayDeposit !== b.canPayDeposit) return a.canPayDeposit ? -1 : 1;
    if (b.totalWealth !== a.totalWealth) return b.totalWealth - a.totalWealth;
    if (a.hasPremium !== b.hasPremium) return a.hasPremium ? -1 : 1;
    return b.lv - a.lv;
  });

  return candidates;
}

/**
 * Create the Pre-Renew Market Transfer service with per-Receiver queue serialization
 * so Bulk Renew and concurrent Auto Renew jobs never conflict on the same Receiver.
 */
function createRenewMarketTransferService({
  evalProfilePort,
  loadProfiles,
  getLiveState = () => null,
  isProfileOpen = () => false,
  isProfileRenewing = () => false,
  normalizeServerName = (s) => String(s || '').trim(),
  executeMarketTransfer = executeMarketFallbackTransfer
} = {}) {
  const receiverQueueTail = new Map(); // receiverProfileId -> Promise
  const receiverPendingCount = new Map(); // receiverProfileId -> number
  const receiverSavedBotState = new Map(); // receiverProfileId -> boolean

  async function inspectSenderForNoPremTransfer(senderProfile) {
    if (!senderProfile || !senderProfile.debugPort) {
      return { ok: false, inWorld: false, error: 'offline' };
    }
    try {
      const raw = await evalProfilePort(senderProfile.debugPort, `(() => {
        try {
          const NC = window.NC;
          const game = NC?.game;
          const p = game?.player;
          const W = NC?.OnlineWorld;
          if (!NC || !game || !p || !W || !W.ready || !NC.Online?.on || !NC.OnlineLobby?.entered) {
            return { ok: true, inWorld: false };
          }
          const F = NC.FreeTrade || {};
          const hasPremium = Boolean(NC.PremiumOnline?.has?.() || (typeof F.premium === 'function' && F.premium()));
          const lv = Number(p.lv || 1);
          const freeGold = (typeof NC.Bound?.free === 'function')
            ? Math.max(0, NC.Bound.free(p, 'gold') | 0)
            : Math.max(0, p.coins | 0);
          const mktLock = (typeof F.marketLock === 'function' ? String(F.marketLock() || '') : '') ||
                          (typeof F.lock === 'function' ? String(F.lock() || '') : '');
          const marketBlocked = Boolean(typeof F.blocked === 'function' && F.blocked('market'));
          const serverName = String(NC.Online?.server?.name || NC.Online?.serverName || window.__authConfig?.serverName || '').trim();
          const charName = String(p.name || '').trim();
          return {
            ok: true,
            inWorld: true,
            hasPremium,
            lv,
            freeGold,
            mktLock,
            marketBlocked,
            serverName,
            charName
          };
        } catch (e) {
          return { ok: false, inWorld: false, error: String(e && e.message || e) };
        }
      })()`, 6000);
      return defaultUnpackEvalResult(raw);
    } catch (e) {
      return { ok: false, inWorld: false, error: String(e?.message || e) };
    }
  }

  async function snapshotReceiverBotRunning(receiverProfile) {
    if (!receiverProfile?.debugPort) return false;
    try {
      const raw = await evalProfilePort(receiverProfile.debugPort, `(() => {
        try {
          return { ok: true, wasRunning: Boolean(window.__isBotRunning || window.NC?.Auto?.on) };
        } catch (_) {
          return { ok: false, wasRunning: false };
        }
      })()`, 3500);
      const res = defaultUnpackEvalResult(raw);
      return Boolean(res?.wasRunning);
    } catch (_) {
      return false;
    }
  }

  async function resumeReceiverBotIfNeeded(receiverProfile) {
    if (!receiverProfile?.debugPort) return;
    try {
      await evalProfilePort(receiverProfile.debugPort, `(() => {
        try {
          if (typeof window.startMasterBot === 'function' && !window.__isBotRunning) {
            window.startMasterBot('bot');
          }
        } catch (_) {}
        return true;
      })()`, 4000);
    } catch (_) {}
  }

  function runSerializedOnReceiver(receiverProfile, fn, onWait = () => {}) {
    const recId = String(receiverProfile?.id || '');
    const currentPending = receiverPendingCount.get(recId) || 0;
    receiverPendingCount.set(recId, currentPending + 1);
    if (currentPending > 0) {
      try { onWait(); } catch (_) {}
    }

    const prevTail = receiverQueueTail.get(recId) || Promise.resolve();
    const runPromise = prevTail.catch(() => {}).then(async () => {
      if (!receiverSavedBotState.has(recId)) {
        const wasRunning = await snapshotReceiverBotRunning(receiverProfile);
        receiverSavedBotState.set(recId, wasRunning);
      }
      try {
        return await fn();
      } finally {
        const left = Math.max(0, (receiverPendingCount.get(recId) || 1) - 1);
        if (left === 0) {
          receiverPendingCount.delete(recId);
          const shouldResume = Boolean(receiverSavedBotState.get(recId));
          receiverSavedBotState.delete(recId);
          if (shouldResume) {
            await resumeReceiverBotIfNeeded(receiverProfile);
          }
        } else {
          receiverPendingCount.set(recId, left);
        }
      }
    });

    const cleanupTail = runPromise.catch(() => {});
    receiverQueueTail.set(recId, cleanupTail);
    cleanupTail.then(() => {
      if (receiverQueueTail.get(recId) === cleanupTail) {
        receiverQueueTail.delete(recId);
      }
    });
    return runPromise;
  }

  function previewBestReceiverForProfile(senderProfile, senderLiveState = null) {
    const allProfiles = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
    const activeRenewIds = new Set();
    for (const p of allProfiles) {
      if (p?.id && isProfileRenewing(String(p.id))) {
        activeRenewIds.add(String(p.id));
      }
    }
    const ranked = pickBestRichestMarketReceivers({
      senderProfile,
      senderLiveState,
      allProfiles,
      getLiveState,
      isProfileOpen,
      activeRenewIds,
      normalizeServerName
    });
    if (ranked.length === 0) return null;
    const top = ranked[0];
    return {
      profileId: top.profileId,
      profileName: top.profileName,
      charName: top.charName,
      lv: top.lv,
      serverName: top.serverName,
      freeGold: top.freeGold,
      vaultCoins: top.vaultCoins,
      totalWealth: top.totalWealth,
      hasPremium: top.hasPremium,
      taxPct: top.taxPct,
      candidateCount: ranked.length
    };
  }

  async function transferNonPremiumCoinsBeforeRenew({
    senderProfile,
    minCoins = 2000,
    keepZeny = 0,
    maxTranches = 5,
    isAborted = () => false,
    onStatus = () => {}
  } = {}) {
    if (isAborted()) {
      return { ok: false, aborted: true, skipped: true, reason: 'cancelled' };
    }

    const senderInfo = await inspectSenderForNoPremTransfer(senderProfile);
    if (!senderInfo?.ok || !senderInfo.inWorld) {
      return { ok: true, skipped: true, reason: 'not_in_world' };
    }
    if (senderInfo.hasPremium) {
      return { ok: true, skipped: true, reason: 'has_premium' };
    }
    if (Number(senderInfo.lv || 0) < 31) {
      return { ok: true, skipped: true, reason: 'below_lv31', freeGold: senderInfo.freeGold };
    }
    const minNeeded = Math.max(500, Math.floor(Number(minCoins) || 2000));
    if (Number(senderInfo.freeGold || 0) < minNeeded) {
      return { ok: true, skipped: true, reason: 'below_min_coins', freeGold: senderInfo.freeGold };
    }
    if (senderInfo.mktLock || senderInfo.marketBlocked) {
      return {
        ok: true,
        skipped: true,
        reason: 'market_locked',
        error: senderInfo.mktLock || 'ตัวละครนี้ติดเงื่อนไขไม่สามารถใช้ตลาดกลางได้'
      };
    }

    const allProfiles = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
    const activeRenewIds = new Set();
    for (const p of allProfiles) {
      if (p?.id && isProfileRenewing(String(p.id))) {
        activeRenewIds.add(String(p.id));
      }
    }

    const senderCachedLs = getLiveState(senderProfile) || {};
    const ranked = pickBestRichestMarketReceivers({
      senderProfile,
      senderLiveState: {
        ...senderCachedLs,
        serverName: senderInfo.serverName || senderCachedLs.serverName,
        charName: senderInfo.charName || senderCachedLs.charName
      },
      allProfiles,
      getLiveState,
      isProfileOpen,
      activeRenewIds,
      normalizeServerName
    });

    if (ranked.length === 0) {
      return {
        ok: false,
        skipped: false,
        reason: 'no_eligible_receiver',
        freeGold: senderInfo.freeGold,
        error: 'ไม่พบจออื่นบนเซิร์ฟเดียวกันที่ออนไลน์ (Lv.31+) สำหรับตั้งขายของรับเงิน'
      };
    }

    const ourCharNamesLowerSet = new Set();
    for (const p of allProfiles) {
      const ls = getLiveState(p);
      const cn1 = String(p?.lastCharName || '').trim().toLowerCase();
      const cn2 = String(ls?.charName || '').trim().toLowerCase();
      if (cn1) ourCharNamesLowerSet.add(cn1);
      if (cn2) ourCharNamesLowerSet.add(cn2);
    }

    const maxTries = Math.min(3, ranked.length);
    const targetTransferCoins = Math.max(0, Math.floor(Number(senderInfo.freeGold || 0) - Math.max(0, Number(keepZeny) || 0)));
    let lastErr = '';

    for (let i = 0; i < maxTries; i++) {
      if (isAborted()) {
        return { ok: false, aborted: true, skipped: false, error: 'ยกเลิกการ Renew' };
      }
      const cand = ranked[i];
      onStatus(
        `🛒 ไม่มีกองไฟ: ให้ "${cand.charName}" (${cand.profileName}, เงินรวม ${cand.totalWealth.toLocaleString()}g) ตั้งขายตลาดรับ ${targetTransferCoins.toLocaleString()}g...`
      );

      const transferRes = await runSerializedOnReceiver(
        cand.profile,
        async () => {
          if (isAborted()) {
            return { ok: false, aborted: true, error: 'ยกเลิกการ Renew' };
          }
          return await executeMarketTransfer({
            receiverProfile: cand.profile,
            senderProfile,
            evalProfilePort,
            targetTransferCoins,
            keepZeny: Math.max(0, Math.floor(Number(keepZeny) || 0)),
            roundHundredK: false,
            ourCharNamesLowerSet,
            isTaskAborted: isAborted,
            logTask: (msg) => {
              if (msg) onStatus(String(msg));
            },
            maxTranches: Math.max(1, Number(maxTranches) || 5),
            maxWeaponBuyPrice: 8000,
            autoCancelFullReceiverSlots: true
          });
        },
        () => {
          onStatus(`⏳ รอคิวโอนเงินผ่านตลาดให้ "${cand.charName}" (${cand.profileName})...`);
        }
      );

      if (transferRes?.aborted || isAborted()) {
        return { ok: false, aborted: true, skipped: false, error: transferRes?.error || 'ยกเลิกการ Renew' };
      }

      if (transferRes && transferRes.ok && Number(transferRes.grossCoins || 0) > 0) {
        const recName = transferRes.receiverCharName || cand.charName;
        const taxPct = Number(transferRes.taxPct || cand.taxPct || 15);
        const grossCoins = Number(transferRes.grossCoins || 0);
        const netCoins = Number(transferRes.netCoins || 0);
        return {
          ok: true,
          skipped: false,
          receiverProfileId: cand.profileId,
          receiverCharName: recName,
          grossCoins,
          taxCoins: Number(transferRes.taxCoins || 0),
          netCoins,
          taxPct,
          trancheCount: Number(transferRes.trancheCount || 1),
          summaryText: `🛒 ไม่มีกองไฟ: ให้ "${recName}" ตั้งขายตลาดรับเงิน ${grossCoins.toLocaleString()}g (รับสุทธิ ${netCoins.toLocaleString()}g · ภาษี ${taxPct}%)`
        };
      }

      lastErr = transferRes?.error || `ส่งเงินผ่านตลาดให้ "${cand.charName}" ไม่สำเร็จ`;
    }

    return {
      ok: false,
      skipped: false,
      reason: 'transfer_failed',
      freeGold: senderInfo.freeGold,
      error: lastErr || 'ไม่สามารถตั้งขายตลาดรับเงินจากตัวไม่มีกองไฟได้'
    };
  }

  return {
    inspectSenderForNoPremTransfer,
    previewBestReceiverForProfile,
    transferNonPremiumCoinsBeforeRenew
  };
}

module.exports = {
  pickBestRichestMarketReceivers,
  createRenewMarketTransferService
};
