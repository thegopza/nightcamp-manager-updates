'use strict';

function buildVaultWithdrawEvalExpr({ targetLevel = 31 } = {}) {
  const safeTargetLevel = Math.max(1, Math.min(120, Math.floor(Number(targetLevel) || 31)));
  return `(async () => {
    const TARGET_LV = ${safeTargetLevel};
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    let wasBotRunning = false;
    try {
      const NC = window.NC;
      const W = NC && NC.OnlineWorld;
      const game = NC && NC.game;
      const p = game && game.player;
      if (!W || !W.ready || !p) {
        return { ok: false, done: false, reason: 'not_in_world', message: 'ตัวละครยังไม่ได้อยู่ในแมพเกม' };
      }
      const curLv = Number(p.lv || 0) || 0;
      if (curLv < TARGET_LV) {
        return { ok: false, done: false, reason: 'level_too_low', curLv, targetLevel: TARGET_LV, message: 'เลเวลยังไม่ถึง Lv.' + TARGET_LV };
      }
      if (window.__pmVaultWithdrawBusy) {
        return { ok: false, done: false, reason: 'busy', message: 'กำลังถอนของจากคลังร่วมอยู่' };
      }
      window.__pmVaultWithdrawBusy = true;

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
        window.setPlanTaskStatus('🏦 [Lv.' + curLv + '] กำลังกลับค่ายเพื่อถอนของที่ฝากคลัง + เงินคืน...');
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
        return { ok: false, done: false, reason: 'not_in_camp', message: 'กลับค่ายไม่สำเร็จ เพื่อถอนของจากคลังร่วม' };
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

      // Open shared vault
      try { W.send({ action: 'vault', kind: 'open' }); } catch (_) {}
      let vault = null;
      const openDeadline = Date.now() + 5000;
      await sleep(300);
      while (Date.now() < openDeadline) {
        const stVault = NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function' ? NC.PremiumOnline.state()?.vault : null;
        if (stVault && (Array.isArray(stVault.items) || typeof stVault.coins === 'number')) {
          vault = stVault;
          break;
        }
        await sleep(250);
      }
      if (!vault) {
        return { ok: false, done: false, reason: 'vault_open_timeout', message: 'เปิดคลังร่วมไม่สำเร็จ (หมดเวลารอข้อมูลคลัง)' };
      }

      let withdrawnItems = 0;
      let takeSent = 0;
      const MAX_TAKES = 120;

      // Withdraw all stored items across up to 3 passes (handles server refresh / pagination)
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
            await sleep(280);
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

      // Withdraw all coins from shared vault
      const vaultBeforeCoins = (NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function' ? NC.PremiumOnline.state()?.vault : null) || vault;
      const vCoins = Math.max(0, Math.floor(Number(vaultBeforeCoins.coins) || 0));
      let withdrawnCoins = 0;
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

      await sleep(300);
      const finalVault = (NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function' ? NC.PremiumOnline.state()?.vault : null) || {};
      const remainingItems = Array.isArray(finalVault.items) ? finalVault.items.length : 0;
      const remainingCoins = Math.max(0, Math.floor(Number(finalVault.coins) || 0));

      try { W.send({ action: 'vault', kind: 'close' }); } catch (_) {}
      await sleep(400);

      const emptyVault = withdrawnItems === 0 && withdrawnCoins === 0 && remainingItems === 0 && remainingCoins === 0;
      const done = remainingItems === 0 && remainingCoins === 0;
      const parts = [];
      if (withdrawnItems > 0) parts.push('ดึงของคืน ' + withdrawnItems + ' รายการ');
      if (withdrawnCoins > 0) parts.push('ถอนเงิน ' + withdrawnCoins.toLocaleString() + ' g');
      if (remainingItems > 0 || remainingCoins > 0) parts.push('คงค้างในคลัง ' + remainingItems + ' ชิ้น / ' + remainingCoins.toLocaleString() + ' g');
      const summary = parts.length
        ? ('🏦 ' + parts.join(' · '))
        : '🏦 คลังร่วมว่างเปล่า ไม่มีของหรือเงินค้าง';

      try { NC.HUD && NC.HUD.log && NC.HUD.log(summary, done ? 'item' : 'sys'); } catch (_) {}
      if (typeof window.setPlanTaskStatus === 'function') window.setPlanTaskStatus(summary);

      return {
        ok: true,
        done,
        emptyVault,
        charName: String(p.name || ''),
        curLv,
        withdrawnItems,
        withdrawnCoins,
        remainingItems,
        remainingCoins,
        summary
      };
    } catch (e) {
      return { ok: false, done: false, error: String((e && e.message) || e) };
    } finally {
      window.__pmVaultWithdrawBusy = false;
      if (wasBotRunning) {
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
    return raw.result;
  }
  return raw;
}

/**
 * Coordinates automatic Shared Vault item + coin withdrawal after a renewed hero reaches Lv.31.
 */
function createVaultWithdrawService({
  loadProfiles,
  saveProfiles,
  evalProfilePort
} = {}) {
  const inFlightByProfile = new Set();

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
    targetLevel = 31,
    newCharName = '',
    oldCharName = '',
    depositedSummary = ''
  } = {}) {
    const cleanTarget = Math.max(1, Math.min(120, Math.floor(Number(targetLevel) || 31)));
    return mutateProfile(profileId, p => {
      p.pendingVaultWithdrawAfterRenew = {
        enabled: true,
        targetLevel: cleanTarget,
        newCharName: String(newCharName || '').trim(),
        oldCharName: String(oldCharName || '').trim(),
        depositedSummary: String(depositedSummary || '').trim(),
        renewedAt: Date.now(),
        attempts: 0,
        lastAttemptAt: 0,
        lastStatus: `รอครบ Lv.${cleanTarget} เพื่อดึงของและเงินจากคลังร่วม`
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
      return { success: false, busy: true, error: 'กำลังดึงของจากคลังร่วมอยู่แล้ว' };
    }
    const list = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
    const profile = list.find(p => p && String(p.id) === pid) || (typeof profileOrId === 'object' ? profileOrId : null);
    if (!profile || !profile.debugPort) {
      return { success: false, error: 'ไม่พบจอเกมหรือยังไม่เปิดจอ' };
    }
    const pending = profile.pendingVaultWithdrawAfterRenew || {};
    const targetLevel = Math.max(1, Math.min(120, Math.floor(Number(opts.targetLevel ?? pending.targetLevel ?? 31) || 31)));
    const force = Boolean(opts.force);

    inFlightByProfile.add(pid);
    try {
      mutateProfile(pid, p => {
        if (p.pendingVaultWithdrawAfterRenew && typeof p.pendingVaultWithdrawAfterRenew === 'object') {
          p.pendingVaultWithdrawAfterRenew.attempts = (Number(p.pendingVaultWithdrawAfterRenew.attempts) || 0) + 1;
          p.pendingVaultWithdrawAfterRenew.lastAttemptAt = Date.now();
          p.pendingVaultWithdrawAfterRenew.lastStatus = 'กำลังดึงของและเงินจากคลังร่วม...';
        }
      });

      const rawRes = await evalProfilePort(profile.debugPort, buildVaultWithdrawEvalExpr({ targetLevel: force ? 1 : targetLevel }), 90000);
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
    const pending = profile.pendingVaultWithdrawAfterRenew;
    if (!pending || pending.enabled !== true) return false;
    if (inFlightByProfile.has(pid)) return false;
    if (profile.isBanned || profile.isJailed || profile.isIpDeviceBlocked) return false;
    if (liveState.isDead || liveState.consolidationReceiverMode || liveState.stealthMarketBusy || liveState.gemRush?.enabled) {
      return false;
    }

    const targetLevel = Math.max(1, Math.min(120, Math.floor(Number(pending.targetLevel ?? settings.vaultWithdrawLevel ?? 31) || 31)));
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

    setImmediate(() => {
      triggerVaultWithdraw(pid, { targetLevel }).catch(() => {});
    });
    return true;
  }

  return {
    armPendingWithdraw,
    clearPendingWithdraw,
    isWithdrawing,
    triggerVaultWithdraw,
    maybeTriggerVaultWithdraw,
    _internal: { inFlightByProfile }
  };
}

module.exports = {
  createVaultWithdrawService,
  buildVaultWithdrawEvalExpr
};
