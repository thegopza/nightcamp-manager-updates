'use strict';

function buildVaultWithdrawEvalExpr({
  targetLevel = 1,
  includeSharedVault = true,
  includeCampStorage = true,
  autoStartBotAfter = false
} = {}) {
  const safeTargetLevel = Math.max(1, Math.min(120, Math.floor(Number(targetLevel) || 1)));
  const doShared = includeSharedVault !== false;
  const doCamp = includeCampStorage !== false;
  const doAutoStartBotAfter = Boolean(autoStartBotAfter);
  return `(async () => {
    const TARGET_LV = ${safeTargetLevel};
    const DO_SHARED = ${doShared ? 'true' : 'false'};
    const DO_CAMP = ${doCamp ? 'true' : 'false'};
    const AUTO_START_BOT_AFTER = ${doAutoStartBotAfter ? 'true' : 'false'};
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    let wasBotRunning = false;
    let acquiredLock = false;
    let withdrawCompletedRun = false;
    try {
      const NC = window.NC;
      const W = NC && NC.OnlineWorld;
      const game = NC && NC.game;
      const p = game && game.player;
      if (!W || !W.ready || !p) {
        return { ok: false, done: false, reason: 'not_in_world', message: 'ตัวละครยังไม่ได้อยู่ในแมพเกม' };
      }
      if (game.mapId === 'puppetroom') {
        return { ok: false, done: false, reason: 'in_puppetroom', message: 'ตัวละครยังอยู่ในห้องหุ่นไม้ (รอออกค่ายก่อน)' };
      }
      const curLv = Number(p.lv || 0) || 0;
      if (curLv < TARGET_LV) {
        return { ok: false, done: false, reason: 'level_too_low', curLv, targetLevel: TARGET_LV, message: 'เลเวลยังไม่ถึง Lv.' + TARGET_LV };
      }
      if (window.__pmVaultWithdrawBusy) {
        return { ok: false, done: false, reason: 'busy', message: 'กำลังดึงของจากคลังอยู่' };
      }
      window.__pmVaultWithdrawBusy = true;
      acquiredLock = true;

      wasBotRunning = Boolean(window.__isBotRunning);
      window.__isBotRunning = false;
      try { if (NC.QuestAuto && NC.QuestAuto.on) NC.QuestAuto.stop && NC.QuestAuto.stop('Auto Withdraw Lv.' + TARGET_LV); } catch (_) {}
      try {
        if (NC.Auto && NC.Auto.on) {
          if (typeof NC.Auto.stop === 'function') NC.Auto.stop(game);
          else if (typeof NC.Auto.toggle === 'function') NC.Auto.toggle(game);
        }
      } catch (_) {}
      try { if (NC.Travel && NC.Travel.on) NC.Travel.stop && NC.Travel.stop(''); } catch (_) {}
      if (typeof window.setPlanTaskStatus === 'function') {
        window.setPlanTaskStatus('🏦 [Lv.' + curLv + '] กำลังกลับค่ายเพื่อดึงของจากคลังทั้งหมด...');
      }

      // Wait up to 16s to respawn or exit combat before warping to camp
      const safeWaitEnd = Date.now() + 16000;
      while (Date.now() < safeWaitEnd) {
        const snapDead = Boolean(W?.snap?.self && W.snap.self.dead > 0);
        const fallenOpen = Boolean(NC.P3Fallen?.isOpen && NC.P3Fallen.isOpen());
        const goBtn = document.querySelector('#p3f-go:not([disabled])');
        if ((p.dead || 0) > 0 || snapDead || fallenOpen || (goBtn && goBtn.offsetWidth > 0)) {
          try {
            if (typeof NC.P3Fallen?.go === 'function') NC.P3Fallen.go();
            else if (goBtn) goBtn.click();
            else if (typeof NC.Online?.action === 'function') NC.Online.action({ action: 'revive' });
            else W.send({ action: 'revive' });
          } catch (_) {}
          await sleep(1300);
          continue;
        }
        const fightLeft = (NC.OnlineFlow && typeof NC.OnlineFlow.fightLeft === 'function') ? Number(NC.OnlineFlow.fightLeft() || 0) : 0;
        if (fightLeft > 0) {
          if (game.mapId && game.mapId !== 'camp' && game.mapId !== 'homefarm') {
            try { NC.Econ && NC.Econ.warp && NC.Econ.warp(game, 'camp', { auto: true }); } catch (_) {}
          }
          await sleep(1000);
          continue;
        }
        break;
      }

      // Warp / walk to camp
      if (game.mapId !== 'camp') {
        const warpDeadline = Date.now() + 26000;
        let lastWarpAt = 0;
        let warpTries = 0;
        while (game.mapId !== 'camp' && Date.now() < warpDeadline) {
          const snapDead = Boolean(W?.snap?.self && W.snap.self.dead > 0);
          const fallenOpen = Boolean(NC.P3Fallen?.isOpen && NC.P3Fallen.isOpen());
          const goBtn = document.querySelector('#p3f-go:not([disabled])');
          if ((p.dead || 0) > 0 || snapDead || fallenOpen || (goBtn && goBtn.offsetWidth > 0)) {
            try {
              if (typeof NC.P3Fallen?.go === 'function') NC.P3Fallen.go();
              else if (goBtn) goBtn.click();
              else if (typeof NC.Online?.action === 'function') NC.Online.action({ action: 'revive' });
              else W.send({ action: 'revive' });
            } catch (_) {}
            await sleep(1300);
            continue;
          }
          if (warpTries < 3 && Date.now() - lastWarpAt > 2000 && NC.Econ && typeof NC.Econ.warp === 'function') {
            lastWarpAt = Date.now();
            warpTries++;
            try { NC.Econ.warp(game, 'camp', { auto: true }); } catch (_) {}
          } else if (warpTries >= 3 && (!NC.Travel?.on || NC.Travel?.target?.map !== 'camp')) {
            const cocoFallback = (NC.Shop && NC.Shop.npc) || { x: 1604, y: 2562 };
            try { NC.Travel && NC.Travel.go && NC.Travel.go(game, { map: 'camp', x: cocoFallback.x + 50, y: cocoFallback.y + 40, r: 40, name: 'ลุงโกโก้' }); } catch (_) {}
          }
          await sleep(400);
        }
        try { NC.Travel && NC.Travel.stop && NC.Travel.stop(''); } catch (_) {}
      }

      if (game.mapId !== 'camp') {
        return { ok: false, done: false, reason: 'not_in_camp', message: 'กลับค่ายไม่สำเร็จ เพื่อดึงของจากคลัง' };
      }

      // Walk within 150px of Uncle Coco
      const coco = (NC.Shop && NC.Shop.npc) || { x: 1604, y: 2562 };
      if (Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y) > 155) {
        const walkDeadline = Date.now() + 14000;
        try { NC.Travel && NC.Travel.go && NC.Travel.go(game, { map: 'camp', x: coco.x + 55, y: coco.y + 35, r: 35, name: 'ลุงโกโก้' }); } catch (_) {}
        while (Date.now() < walkDeadline && Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y) > 150) {
          await sleep(240);
        }
        try {
          NC.Travel && NC.Travel.stop && NC.Travel.stop('');
          NC.Travel && NC.Travel.cancel && NC.Travel.cancel(game);
        } catch (_) {}
      }

      let withdrawnItems = 0;
      let withdrawnCoins = 0;
      let remainingItems = 0;
      let remainingCoins = 0;
      let sharedVaultSkipped = false;

      // Part 1: Shared Account Vault (คลังร่วมไอดี)
      if (DO_SHARED) {
        try { W.send({ action: 'vault', kind: 'open' }); } catch (_) {}
        let vault = null;
        const openDeadline = Date.now() + 5000;
        await sleep(300);
        while (Date.now() < openDeadline) {
          const stVault = NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function' ? NC.PremiumOnline.state()?.vault : null;
          if (stVault && (stVault.premium === false || Array.isArray(stVault.items) || typeof stVault.coins === 'number')) {
            vault = stVault;
            break;
          }
          await sleep(250);
        }
        if (!vault || vault.premium === false) {
          sharedVaultSkipped = true;
          try { W.send({ action: 'vault', kind: 'close' }); } catch (_) {}
          if (!DO_CAMP) {
            return { ok: false, done: false, reason: 'vault_open_timeout', message: vault?.premium === false ? 'บัญชีนี้ไม่มีสิทธิ์ใช้งานคลังร่วม (Premium)' : 'เปิดคลังร่วมไม่สำเร็จ (หมดเวลารอข้อมูลคลัง)' };
          }
        } else {
          let takeSent = 0;
          const MAX_TAKES = 120;
          for (let pass = 0; pass < 3 && takeSent < MAX_TAKES; pass++) {
            const curVault = (NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function' ? NC.PremiumOnline.state()?.vault : null) || vault;
            const items = Array.isArray(curVault.items) ? curVault.items.slice() : [];
            if (items.length === 0) break;
            const beforeCount = items.length;
            let passSent = 0;
            for (const it of items) {
              if (!it || !it.k || !it.id) continue;
              if (takeSent >= MAX_TAKES) break;
              let thing = null;
              if (it.k === 'item') {
                const u = it.copy && it.copy.u;
                if (u == null || u === '') continue;
                thing = { k: 'item', id: it.id, u };
              } else if (it.k === 'rune') {
                const u = (it.rune && (it.rune.id !== undefined ? it.rune.id : it.rune.u)) !== undefined
                  ? (it.rune.id !== undefined ? it.rune.id : it.rune.u)
                  : it.u;
                if (u == null || u === '') continue;
                thing = { k: 'rune', id: it.id, u };
              } else {
                thing = {
                  k: it.k,
                  id: it.id,
                  n: Math.max(1, Math.floor(Number(it.n) || 1)),
                  st: (it.b | 0) > 0 ? 'b' : 'o'
                };
              }
              try {
                W.send({ action: 'vault', kind: 'take', thing });
                takeSent++;
                passSent++;
                await sleep(260);
              } catch (_) {}
            }
            await sleep(450);
            const afterVault = (NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function' ? NC.PremiumOnline.state()?.vault : null) || curVault;
            const afterCount = Array.isArray(afterVault.items) ? afterVault.items.length : 0;
            const delta = Math.max(0, beforeCount - afterCount);
            withdrawnItems += delta > 0 ? delta : passSent;
            if (afterCount === 0 || (passSent > 0 && afterCount >= beforeCount)) {
              break;
            }
          }

          const vaultBeforeCoins = (NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function' ? NC.PremiumOnline.state()?.vault : null) || vault;
          const vCoins = Math.max(0, Math.floor(Number(vaultBeforeCoins.coins) || 0));
          if (vCoins > 0) {
            const coinsBefore = Number(p.coins || 0);
            try { W.send({ action: 'vault', kind: 'coinsOut', coins: vCoins }); } catch (_) {}
            const cDeadline = Date.now() + 3000;
            while (Date.now() < cDeadline) {
              const vNow = NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function' ? NC.PremiumOnline.state()?.vault : null;
              const vNowCoins = vNow && typeof vNow.coins === 'number' ? vNow.coins : vCoins;
              if ((Number(p.coins || 0) > coinsBefore) || vNowCoins < vCoins) {
                break;
              }
              await sleep(200);
            }
            const coinsDelta = Math.max(0, Number(p.coins || 0) - coinsBefore);
            const vAfterCoinsObj = NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function' ? NC.PremiumOnline.state()?.vault : null;
            const vAfterCoins = vAfterCoinsObj && typeof vAfterCoinsObj.coins === 'number' ? Math.max(0, Math.floor(vAfterCoinsObj.coins)) : 0;
            withdrawnCoins = coinsDelta > 0 ? coinsDelta : Math.max(0, vCoins - vAfterCoins);
          }

          await sleep(250);
          const finalVault = (NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function' ? NC.PremiumOnline.state()?.vault : null) || {};
          remainingItems = Array.isArray(finalVault.items) ? finalVault.items.length : 0;
          remainingCoins = Math.max(0, Math.floor(Number(finalVault.coins) || 0));
          try { W.send({ action: 'vault', kind: 'close' }); } catch (_) {}
          await sleep(300);
        }
      }

      // Part 2: Personal Camp Storage (คลังค่ายตัวละคร)
      let withdrawnStoreItems = 0;
      let remainingStoreItems = 0;
      if (DO_CAMP) {
        try {
          const G = NC.GEAR || {};
          const bagCap = Number(NC.BAG_CAP || p.bagCap || 40);
          const rawStoreGear = ((typeof G.store === 'function' ? G.store(p) : p.store) || []).slice();
          for (const g of rawStoreGear) {
            if (!g || !g.u) continue;
            const curBagLen = ((typeof G.bag === 'function' ? G.bag(p) : p.bag) || []).length;
            if (curBagLen >= bagCap) break;
            if (typeof G.withdraw === 'function') {
              try {
                G.withdraw(game, g.u);
                withdrawnStoreItems++;
                await sleep(220);
              } catch (_) {}
            }
          }
        } catch (_) {}

        try {
          const rawStoreMats = p.matStore || p.storeMats || {};
          const entries = Object.entries(rawStoreMats);
          let matSent = 0;
          for (const [mid, rawQ] of entries) {
            if (matSent >= 80) break;
            const qty = typeof rawQ === 'object' ? ((Number(rawQ.f) || 0) + (Number(rawQ.b) || 0)) : (Number(rawQ) || 0);
            if (qty <= 0) continue;
            if (typeof NC.MatStore?.send === 'function') {
              try {
                NC.MatStore.send('take', mid, qty);
                withdrawnStoreItems++;
                matSent++;
                await sleep(180);
              } catch (_) {}
            }
          }
        } catch (_) {}

        await sleep(350);
        try {
          const afterGearLen = ((typeof NC.GEAR?.store === 'function' ? NC.GEAR.store(p) : p.store) || []).length;
          const afterMatsLen = Object.values(p.matStore || p.storeMats || {}).filter(v => {
            const q = typeof v === 'object' ? ((Number(v.f) || 0) + (Number(v.b) || 0)) : (Number(v) || 0);
            return q > 0;
          }).length;
          remainingStoreItems = afterGearLen + afterMatsLen;
        } catch (_) {}
      }

      const emptyVault = withdrawnItems === 0 && withdrawnCoins === 0 && withdrawnStoreItems === 0 && remainingItems === 0 && remainingCoins === 0 && remainingStoreItems === 0;
      const done = remainingItems === 0 && remainingCoins === 0 && remainingStoreItems === 0;
      const parts = [];
      if (withdrawnItems > 0) parts.push('ดึงคลังร่วม ' + withdrawnItems + ' รายการ');
      if (withdrawnCoins > 0) parts.push('ถอนเงิน ' + withdrawnCoins.toLocaleString() + ' g');
      if (withdrawnStoreItems > 0) parts.push('ดึงคลังค่าย ' + withdrawnStoreItems + ' รายการ');
      if (remainingItems > 0 || remainingCoins > 0 || remainingStoreItems > 0) {
        parts.push('คงค้างในคลัง ' + (remainingItems + remainingStoreItems) + ' รายการ / ' + remainingCoins.toLocaleString() + ' g');
      }
      const summary = parts.length
        ? ('🏦 ' + parts.join(' · '))
        : (sharedVaultSkipped ? '🏦 คลังค่ายว่างเปล่า (ข้ามคลังร่วม)' : '🏦 คลังว่างเปล่า ไม่มีของหรือเงินค้าง');

      try { NC.HUD && NC.HUD.log && NC.HUD.log(summary, done ? 'item' : 'sys'); } catch (_) {}
      if (typeof window.setPlanTaskStatus === 'function') window.setPlanTaskStatus(summary);

      withdrawCompletedRun = true;
      return {
        ok: true,
        done,
        emptyVault,
        sharedVaultSkipped,
        charName: String(p.name || ''),
        curLv,
        withdrawnItems,
        withdrawnStoreItems,
        withdrawnCoins,
        remainingItems,
        remainingStoreItems,
        remainingCoins,
        summary
      };
    } catch (e) {
      return { ok: false, done: false, error: String((e && e.message) || e) };
    } finally {
      if (acquiredLock) window.__pmVaultWithdrawBusy = false;
      if (wasBotRunning || (AUTO_START_BOT_AFTER && withdrawCompletedRun)) {
        try {
          if (typeof window.startMasterBot === 'function') window.startMasterBot('bot');
          else window.__isBotRunning = true;
        } catch (_) {}
      }
    }
  })()`;
}

function unpackEvalResult(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.result && typeof raw.result === 'object') {
    if ('value' in raw.result && raw.result.value && typeof raw.result.value === 'object') {
      return raw.result.value;
    }
    if ('result' in raw.result && raw.result.result && typeof raw.result.result === 'object') {
      return raw.result.result;
    }
    return raw.result;
  }
  return raw;
}

/**
 * Coordinates automatic Shared Vault & Camp Storage withdrawal after Renew
 * plus sequential bulk withdrawals across multiple screens.
 */
function createVaultWithdrawService({
  loadProfiles,
  saveProfiles,
  evalProfilePort,
  staggerMs = 1800
} = {}) {
  const inFlightByProfile = new Set();
  const cleanStaggerMs = Math.max(0, Number(staggerMs) || 0);

  const bulkState = {
    active: false,
    cancelled: false,
    total: 0,
    completed: 0,
    failed: 0,
    currentProfileId: null,
    currentProfileName: '',
    currentCharName: '',
    queue: [],
    results: [],
    options: { includeSharedVault: true, includeCampStorage: true },
    startedAt: 0,
    updatedAt: 0
  };
  let bulkDrainPromise = null;

  function mutateProfile(profileId, mutator) {
    const pid = String(profileId || '');
    if (!pid || typeof loadProfiles !== 'function' || typeof saveProfiles !== 'function') return null;
    const list = loadProfiles() || [];
    const idx = list.findIndex(p => p && String(p.id) === pid);
    if (idx < 0) return null;
    const updated = mutator(list[idx]);
    if (updated === false) return list[idx];
    saveProfiles(list);
    return list[idx];
  }

  function armPendingWithdraw(profileId, {
    targetLevel = 1,
    newCharName = '',
    oldCharName = '',
    depositedSummary = '',
    autoStartBotAfter = false
  } = {}) {
    const cleanTarget = Math.max(1, Math.min(120, Math.floor(Number(targetLevel) || 1)));
    return mutateProfile(profileId, p => {
      p.pendingVaultWithdrawAfterRenew = {
        enabled: true,
        targetLevel: cleanTarget,
        newCharName: String(newCharName || '').trim(),
        oldCharName: String(oldCharName || '').trim(),
        depositedSummary: String(depositedSummary || '').trim(),
        autoStartBotAfter: Boolean(autoStartBotAfter),
        renewedAt: Date.now(),
        attempts: 0,
        lastAttemptAt: 0,
        lastStatus: cleanTarget <= 1
          ? 'รอตัวละครใหม่ออกจากห้องหุ่นไม้เพื่อดึงของและเงินจากคลังอัตโนมัติ'
          : `รอครบ Lv.${cleanTarget} เพื่อดึงของและเงินจากคลังร่วม`
      };
    });
  }

  function clearPendingWithdraw(profileId, summaryObj = null) {
    return mutateProfile(profileId, p => {
      delete p.pendingVaultWithdrawAfterRenew;
      if (summaryObj && typeof summaryObj === 'object') {
        p.lastVaultWithdrawSummary = summaryObj;
      }
    });
  }

  function isWithdrawing(profileId) {
    return inFlightByProfile.has(String(profileId || ''));
  }

  async function triggerVaultWithdraw(profileOrId, opts = {}) {
    const pid = String(typeof profileOrId === 'object' ? (profileOrId?.id || '') : (profileOrId || ''));
    if (!pid) return { success: false, error: 'ไม่พบรหัสโปรไฟล์' };
    if (inFlightByProfile.has(pid)) {
      return { success: false, busy: true, error: 'กำลังดึงของจากคลังอยู่แล้ว' };
    }
    const list = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
    const profile = list.find(p => p && String(p.id) === pid) || (typeof profileOrId === 'object' ? profileOrId : null);
    if (!profile || !profile.debugPort) {
      return { success: false, error: 'ไม่พบจอเกมหรือยังไม่เปิดจอ' };
    }
    const pending = profile.pendingVaultWithdrawAfterRenew || {};
    const targetLevel = Math.max(1, Math.min(120, Math.floor(Number(opts.targetLevel ?? pending.targetLevel ?? 1) || 1)));
    const force = Boolean(opts.force);
    const includeSharedVault = opts.includeSharedVault !== false;
    const includeCampStorage = opts.includeCampStorage !== false;
    const autoStartBotAfter = opts.autoStartBotAfter !== undefined
      ? Boolean(opts.autoStartBotAfter)
      : Boolean(pending.autoStartBotAfter);

    inFlightByProfile.add(pid);
    try {
      mutateProfile(pid, p => {
        if (p.pendingVaultWithdrawAfterRenew && typeof p.pendingVaultWithdrawAfterRenew === 'object') {
          p.pendingVaultWithdrawAfterRenew.attempts = (Number(p.pendingVaultWithdrawAfterRenew.attempts) || 0) + 1;
          p.pendingVaultWithdrawAfterRenew.lastAttemptAt = Date.now();
          p.pendingVaultWithdrawAfterRenew.lastStatus = 'กำลังดึงของและเงินจากคลังทั้งหมด...';
        }
      });

      const rawRes = await evalProfilePort(
        profile.debugPort,
        buildVaultWithdrawEvalExpr({
          targetLevel: force ? 1 : targetLevel,
          includeSharedVault,
          includeCampStorage,
          autoStartBotAfter
        }),
        90000
      );
      const data = unpackEvalResult(rawRes);
      if (!data || data.ok !== true) {
        const msg = String(data?.message || data?.error || rawRes?.error || 'ดึงของจากคลังไม่สำเร็จ');
        mutateProfile(pid, p => {
          if (p.pendingVaultWithdrawAfterRenew && typeof p.pendingVaultWithdrawAfterRenew === 'object') {
            p.pendingVaultWithdrawAfterRenew.lastStatus = `⚠️ ${msg}`;
          }
        });
        return { success: false, error: msg, data };
      }

      if (data.done) {
        const summaryObj = {
          at: Date.now(),
          charName: String(data.charName || profile.lastCharName || '').trim(),
          withdrawnItems: Number(data.withdrawnItems) || 0,
          withdrawnStoreItems: Number(data.withdrawnStoreItems) || 0,
          withdrawnCoins: Number(data.withdrawnCoins) || 0,
          emptyVault: Boolean(data.emptyVault),
          summary: String(data.summary || '')
        };
        clearPendingWithdraw(pid, summaryObj);
        console.log(`[VaultWithdraw] ✅ ${profile.name || pid}: ${summaryObj.summary}`);
      } else {
        mutateProfile(pid, p => {
          if (p.pendingVaultWithdrawAfterRenew && typeof p.pendingVaultWithdrawAfterRenew === 'object') {
            p.pendingVaultWithdrawAfterRenew.lastStatus = String(data.summary || 'ยังมีของค้างในคลัง — จะลองดึงต่ออัตโนมัติ');
          }
        });
        console.log(`[VaultWithdraw] ⏳ ${profile.name || pid}: ${data.summary || 'ยังมีของค้างในคลัง'}`);
      }
      return { success: true, ...data };
    } catch (err) {
      const msg = String(err?.message || err || 'เกิดข้อผิดพลาดในการดึงของจากคลัง');
      mutateProfile(pid, p => {
        if (p.pendingVaultWithdrawAfterRenew && typeof p.pendingVaultWithdrawAfterRenew === 'object') {
          p.pendingVaultWithdrawAfterRenew.lastStatus = `⚠️ ${msg}`;
        }
      });
      return { success: false, error: msg };
    } finally {
      inFlightByProfile.delete(pid);
    }
  }

  function maybeTriggerVaultWithdraw(profile, liveState, isOnline, settings = {}) {
    if (!profile || !profile.id) return false;
    const pid = String(profile.id);
    if (settings.vaultWithdrawAtLv31Enabled === false) return false;
    if (!isOnline || !liveState || liveState.screenPhase !== 'in_game') return false;
    const curMap = String(liveState.mapId || liveState.map || '').toLowerCase();
    if (curMap === 'puppetroom' || curMap.includes('หุ่นไม้')) return false;
    const pending = profile.pendingVaultWithdrawAfterRenew;
    if (!pending || pending.enabled !== true) return false;
    // Sequential guard: only run 1 withdrawal across the whole manager at a time
    if (inFlightByProfile.size > 0 || bulkState.active) return false;
    if (profile.isBanned || profile.isJailed || profile.isIpDeviceBlocked) return false;
    if (liveState.isDead || liveState.consolidationReceiverMode || liveState.stealthMarketBusy || liveState.gemRush?.enabled) {
      return false;
    }

    const targetLevel = Math.max(1, Math.min(120, Math.floor(Number(pending.targetLevel ?? settings.vaultWithdrawLevel ?? 1) || 1)));
    const curLevel = Number(liveState.baseLv ?? liveState.lv ?? liveState.level ?? 0) || 0;
    if (curLevel < targetLevel) return false;

    const curChar = String(liveState.charName || '').trim();
    if (
      pending.oldCharName &&
      pending.newCharName &&
      curChar &&
      curChar.toLowerCase() === String(pending.oldCharName).trim().toLowerCase() &&
      curChar.toLowerCase() !== String(pending.newCharName).trim().toLowerCase()
    ) {
      return false;
    }

    const now = Date.now();
    const lastAttemptAt = Number(pending.lastAttemptAt) || 0;
    const attempts = Number(pending.attempts) || 0;
    if (attempts >= 8 || (lastAttemptAt > 0 && now - lastAttemptAt < 45000)) {
      return false;
    }

    const autoStartBotAfter = Boolean(pending.autoStartBotAfter);
    setImmediate(() => {
      triggerVaultWithdraw(pid, {
        targetLevel,
        includeSharedVault: true,
        includeCampStorage: true,
        autoStartBotAfter
      }).catch(() => {});
    });
    return true;
  }

  async function drainBulkQueue() {
    if (bulkDrainPromise) return bulkDrainPromise;
    bulkDrainPromise = (async () => {
      bulkState.active = true;
      bulkState.updatedAt = Date.now();
      while (bulkState.queue.length > 0 && !bulkState.cancelled) {
        const pid = bulkState.queue.shift();
        const allProfs = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
        const prof = allProfs.find(p => p && String(p.id) === String(pid)) || null;
        bulkState.currentProfileId = pid;
        bulkState.currentProfileName = String(prof?.name || pid);
        bulkState.currentCharName = String(prof?.charName || prof?.lastCharName || '');
        bulkState.updatedAt = Date.now();

        let res = null;
        try {
          res = await triggerVaultWithdraw(pid, {
            force: true,
            includeSharedVault: bulkState.options.includeSharedVault !== false,
            includeCampStorage: bulkState.options.includeCampStorage !== false
          });
        } catch (err) {
          res = { success: false, error: err?.message || String(err) };
        }

        if (res && res.success) {
          bulkState.completed++;
        } else {
          bulkState.failed++;
        }
        bulkState.results.unshift({
          profileId: pid,
          profileName: bulkState.currentProfileName,
          charName: res?.charName || bulkState.currentCharName,
          ok: Boolean(res && res.success),
          withdrawnItems: Number(res?.withdrawnItems) || 0,
          withdrawnStoreItems: Number(res?.withdrawnStoreItems) || 0,
          withdrawnCoins: Number(res?.withdrawnCoins) || 0,
          summary: String(res?.summary || res?.error || ''),
          at: Date.now()
        });
        if (bulkState.results.length > 100) bulkState.results.length = 100;
        bulkState.updatedAt = Date.now();

        if (bulkState.queue.length > 0 && !bulkState.cancelled && cleanStaggerMs > 0) {
          await new Promise(r => setTimeout(r, cleanStaggerMs));
        }
      }
      bulkState.active = false;
      bulkState.currentProfileId = null;
      bulkState.currentProfileName = '';
      bulkState.currentCharName = '';
      bulkState.updatedAt = Date.now();
    })().finally(() => {
      bulkDrainPromise = null;
    });
    return bulkDrainPromise;
  }

  function startBulkWithdraw(profileIds = [], opts = {}) {
    const cleanIds = [];
    const seen = new Set();
    for (const rawId of (Array.isArray(profileIds) ? profileIds : [])) {
      const pid = String(rawId || '').trim();
      if (!pid || seen.has(pid)) continue;
      seen.add(pid);
      cleanIds.push(pid);
    }
    if (cleanIds.length === 0) {
      return getBulkWithdrawStatus();
    }

    const incShared = opts.includeSharedVault !== false;
    const incCamp = opts.includeCampStorage !== false;

    if (!bulkState.active) {
      bulkState.cancelled = false;
      bulkState.total = cleanIds.length;
      bulkState.completed = 0;
      bulkState.failed = 0;
      bulkState.results = [];
      bulkState.queue = cleanIds.slice();
      bulkState.options = { includeSharedVault: incShared, includeCampStorage: incCamp };
      bulkState.startedAt = Date.now();
      bulkState.updatedAt = Date.now();
      bulkState.active = true;
    } else {
      const existing = new Set([bulkState.currentProfileId, ...bulkState.queue].filter(Boolean));
      for (const pid of cleanIds) {
        if (!existing.has(pid)) {
          bulkState.queue.push(pid);
          bulkState.total++;
        }
      }
      bulkState.updatedAt = Date.now();
    }

    void drainBulkQueue();
    return getBulkWithdrawStatus();
  }

  function getBulkWithdrawStatus() {
    return {
      active: Boolean(bulkState.active),
      cancelled: Boolean(bulkState.cancelled),
      total: Number(bulkState.total) || 0,
      completed: Number(bulkState.completed) || 0,
      failed: Number(bulkState.failed) || 0,
      pending: bulkState.queue.length,
      currentProfileId: bulkState.currentProfileId || null,
      currentProfileName: bulkState.currentProfileName || '',
      currentCharName: bulkState.currentCharName || '',
      options: { ...bulkState.options },
      results: bulkState.results.slice(0, 30),
      startedAt: bulkState.startedAt || 0,
      updatedAt: bulkState.updatedAt || 0
    };
  }

  function cancelBulkWithdraw() {
    bulkState.cancelled = true;
    bulkState.queue = [];
    bulkState.updatedAt = Date.now();
    return getBulkWithdrawStatus();
  }

  return {
    armPendingWithdraw,
    clearPendingWithdraw,
    isWithdrawing,
    triggerVaultWithdraw,
    maybeTriggerVaultWithdraw,
    startBulkWithdraw,
    getBulkWithdrawStatus,
    cancelBulkWithdraw,
    _internal: { inFlightByProfile, bulkState }
  };
}

module.exports = {
  createVaultWithdrawService,
  buildVaultWithdrawEvalExpr
};
