// manager/nc_market_fallback_transfer.js
// Fallback Central Market (ลุงโกโก้) transfer engine for Nightcamp Zeny Consolidation.
// Used automatically or on-demand when bidirectional CH transfer between Receiver & Sender fails.

'use strict';

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function defaultUnpackEvalResult(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'no-response' };
  if (raw.result && typeof raw.result === 'object') return raw.result;
  if (raw.error || raw.evalError) return { ok: false, error: String(raw.error || raw.evalError) };
  return raw;
}

/**
 * Pure tax & price-cap planner for Central Market fallback transfer.
 * Calculates exact listing price (gross buyer pays), market tax (10% Premium / 15% Free),
 * 2% upfront listing deposit, and safe net received by Receiver while respecting
 * band[0..1], Receiver deposit capacity, Sender overLeft, and tranche splitting.
 */
function computeMarketTransferPlan({
  targetTransferCoins,
  receiverInfo,
  senderInfo,
  weapon,
  maxTranches = 5,
  stepZeny = 0
}) {
  const step = Math.max(0, Math.floor(Number(stepZeny) || 0));
  const rawBudget = Math.max(0, Math.floor(Number(targetTransferCoins) || 0));
  const budget = step >= 1000 ? (Math.floor(rawBudget / step) * step) : rawBudget;
  const isPrem = Boolean(receiverInfo?.isPrem);
  const taxPct = Number.isFinite(Number(receiverInfo?.taxPct))
    ? Number(receiverInfo.taxPct)
    : (isPrem ? 10 : 15);
  const depositPct = Number.isFinite(Number(receiverInfo?.depositPct))
    ? Math.max(1, Number(receiverInfo.depositPct))
    : 2;

  const bandMin = Math.max(500, Math.floor(Number(weapon?.band?.[0]) || 500));
  const bandMaxRaw = Math.floor(Number(weapon?.band?.[1]) || 9999999);
  const bandMax = Math.max(bandMin, bandMaxRaw);
  const refPrice = Math.max(0, Math.floor(Number(weapon?.refPrice) || 0));

  const recFree = Math.max(0, Number(receiverInfo?.freeGold) || 0);
  const recVault = isPrem ? Math.max(0, Number(receiverInfo?.vaultCoins) || 0) : 0;
  const recSpendableForDeposit = Math.max(0, recFree + recVault - 200);
  // Margin 0.08% extra prevents rounding-edge rejection when deposit === Math.floor(price * 2 / 100)
  const recMaxByDeposit = Math.max(0, Math.floor((recSpendableForDeposit * 100) / Math.max(1, depositPct + 0.08)));

  let overCap = Number.MAX_SAFE_INTEGER;
  if (senderInfo?.overLeft !== null && senderInfo?.overLeft !== undefined && Number.isFinite(Number(senderInfo.overLeft))) {
    overCap = Math.max(0, Math.floor(refPrice + Number(senderInfo.overLeft) - 50));
  }

  const maxCapFirst = Math.min(bandMax, budget, recMaxByDeposit, overCap);
  const minCap = step >= 1000 ? Math.max(bandMin, step) : bandMin;

  if (budget < minCap) {
    return {
      ok: false,
      reason: `ยอดคงเหลือ (${budget.toLocaleString()}g) ต่ำกว่าราคาขั้นต่ำของตลาด (${minCap.toLocaleString()}g)`,
      taxPct,
      depositPct,
      minCap,
      maxCap: maxCapFirst,
      tranches: []
    };
  }
  if (maxCapFirst < minCap) {
    const reasons = [];
    if (recMaxByDeposit < minCap) {
      const needDep = Math.max(1, Math.floor((minCap * depositPct) / 100)) + 200;
      reasons.push(`ตัวรับมีเงินมัดจำไม่พอ (ต้องการ ${needDep.toLocaleString()}g)`);
    }
    if (overCap < minCap) {
      reasons.push(`สิทธิ์ส่วนเกินตลาดผู้ส่งไม่พอ (overCap ${overCap.toLocaleString()}g < ${minCap.toLocaleString()}g)`);
    }
    if (bandMax < minCap) {
      reasons.push(`ช่วงราคาอาวุธไม่รองรับ (${minCap.toLocaleString()}–${bandMax.toLocaleString()}g)`);
    }
    return {
      ok: false,
      reason: reasons.length > 0 ? reasons.join(' · ') : `เพดานราคาตลาดไม่พอ (${maxCapFirst.toLocaleString()}g < ${minCap.toLocaleString()}g)`,
      taxPct,
      depositPct,
      minCap,
      maxCap: maxCapFirst,
      tranches: []
    };
  }

  // Estimate tranche breakdown assuming Receiver claims proceeds between tranches (freeGold grows)
  const tranches = [];
  let remainingBudget = budget;
  let simRecDepositBudget = recSpendableForDeposit;
  let simOverLeft = (senderInfo?.overLeft !== null && senderInfo?.overLeft !== undefined && Number.isFinite(Number(senderInfo.overLeft)))
    ? Number(senderInfo.overLeft)
    : null;
  const maxLoop = Math.max(1, Math.min(10, Number(maxTranches) || 5));

  for (let i = 0; i < maxLoop; i++) {
    if (remainingBudget < minCap) break;
    const simMaxDep = Math.max(0, Math.floor((simRecDepositBudget * 100) / Math.max(1, depositPct + 0.08)));
    const simOverCap = simOverLeft === null ? Number.MAX_SAFE_INTEGER : Math.max(0, Math.floor(refPrice + simOverLeft - 50));
    let cap = Math.min(bandMax, remainingBudget, simMaxDep, simOverCap);
    if (step >= 1000) {
      cap = Math.floor(cap / step) * step;
    }
    if (cap < minCap) break;

    let listPrice = cap;
    // Leave at least minCap if splitting into a subsequent tranche avoids stranding tiny change when cap < remainingBudget
    if (remainingBudget > cap && remainingBudget - cap < minCap && (cap - minCap) >= minCap) {
      listPrice = Math.max(minCap, Math.min(cap, remainingBudget - minCap));
      if (step >= 1000) {
        listPrice = Math.floor(listPrice / step) * step;
      }
    }
    if (listPrice < minCap) break;

    const estDeposit = Math.max(1, Math.floor((listPrice * depositPct) / 100));
    const estTax = Math.round((listPrice * taxPct) / 100);
    const estNet = Math.max(0, listPrice - estTax);

    tranches.push({
      trancheIndex: i + 1,
      listPrice,
      buyerPays: listPrice,
      estDeposit,
      estTax,
      estNet
    });

    remainingBudget -= listPrice;
    simRecDepositBudget += estNet;
    if (simOverLeft !== null && listPrice > refPrice) {
      simOverLeft = Math.max(0, simOverLeft - (listPrice - refPrice));
    }
  }

  const totalGross = tranches.reduce((s, t) => s + t.listPrice, 0);
  const totalTax = tranches.reduce((s, t) => s + t.estTax, 0);
  const totalNet = tranches.reduce((s, t) => s + t.estNet, 0);
  const totalDeposit = tranches.reduce((s, t) => s + t.estDeposit, 0);
  const grossIfNetWanted = taxPct >= 100 ? totalGross : Math.ceil(budget / (1 - taxPct / 100));

  return {
    ok: tranches.length > 0,
    taxPct,
    depositPct,
    minCap,
    maxCap: maxCapFirst,
    listPrice: tranches[0]?.listPrice || 0,
    buyerPays: tranches[0]?.buyerPays || 0,
    estTax: tranches[0]?.estTax || 0,
    estNet: tranches[0]?.estNet || 0,
    estDeposit: tranches[0]?.estDeposit || 0,
    totalGross,
    totalTax,
    totalNet,
    totalDeposit,
    remainingUnplanned: remainingBudget,
    grossIfNetWanted,
    multiTranche: tranches.length > 1,
    tranches
  };
}

/**
 * Compute summary tax estimate for UI/Modal preview before user clicks retry via market.
 */
function estimateMarketTransferSummary(transferCoins, taxPct = 15) {
  const gross = Math.max(0, Math.floor(Number(transferCoins) || 0));
  const rate = Math.max(0, Math.min(99, Number(taxPct) || 0));
  const estTax = Math.round((gross * rate) / 100);
  const estNet = Math.max(0, gross - estTax);
  const estDeposit = Math.max(0, Math.floor((gross * 2) / 100));
  return { gross, taxPct: rate, estTax, estNet, estDeposit };
}

/**
 * Create bound Central Market client-eval helpers over evalProfilePort + unpackEvalResult.
 */
function createMarketClientHelpers({ evalProfilePort, unpackEvalResult = defaultUnpackEvalResult }) {
  async function evalClient(profile, expr, timeoutMs = 15000) {
    if (!profile || !profile.debugPort) return { ok: false, error: 'offline' };
    try {
      const raw = await evalProfilePort(profile.debugPort, expr, timeoutMs);
      return unpackEvalResult(raw);
    } catch (e) {
      return { ok: false, error: String(e?.message || e) };
    }
  }

  async function inspectClientMarketReady(profile, trackedUidsArr = []) {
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

        const freeGold = (typeof NC.Bound?.free === 'function') ? (NC.Bound.free(p, 'gold') | 0) : (p.coins | 0);
        const vault = NC.PremiumOnline?.state?.()?.vault;
        const vaultCoins = (vault && typeof vault.coins === 'number') ? (vault.coins | 0) : (Number(window.__lastKnownVaultCoins) || 0);
        const overLeft = (typeof F.overLeft === 'function') ? F.overLeft() : null;

        const trackedSet = new Set(${JSON.stringify((trackedUidsArr || []).map(Number))});
        const G = NC.GEAR;
        const worn = G?.wornUids ? G.wornUids(p) : new Set(Object.values(p.wu || {}));
        const bag = (typeof G?.bag === 'function' ? G.bag(p) : p.bag) || [];
        const heldGear = (typeof NC.PremiumOnline?.held === 'function') ? (NC.PremiumOnline.held(p, 'item') || []) : null;
        const heldUids = Array.isArray(heldGear) ? new Set(heldGear.map(x => Number(x?.u)).filter(Boolean)) : null;

        const spareWeapons = [];
        for (const c of bag) {
          if (!c || !c.id || !c.u) continue;
          if (worn.has(c.u)) continue;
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
          overLeft: (overLeft === null || overLeft === undefined) ? null : Number(overLeft),
          spareWeapons: spareWeapons.slice(0, 12)
        };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 12000);
  }

  async function moveClientNearCoco(profile) {
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const game = NC?.game;
        const p = game?.player;
        const W = NC?.OnlineWorld;
        if (!NC || !game || !p || !W || !W.ready) return { ok: false, error: 'offline' };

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

        try {
          if (NC.FreeTrade?.ack && !NC.FreeTrade.acked?.()) {
            const k = NC.FreeTrade.ACK_KEY || 'nightcamp.ftack.v1';
            const raw = JSON.parse(localStorage.getItem(k) || '{}');
            raw[String(p.id || p.name || '-')] = Date.now();
            localStorage.setItem(k, JSON.stringify(raw));
          }
        } catch (_) {}

        const coco = NC.Shop?.npc || { x: 1604, y: 2562 };
        const angle = (Math.random() * Math.PI * 1.4) - Math.PI * 0.7;
        const dist = 56 + Math.random() * 52;
        const tx = Math.round(coco.x + Math.cos(angle) * dist);
        const ty = Math.round(coco.y + Math.sin(angle) * dist);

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
              await new Promise(r => setTimeout(r, 1400));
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
          return { ok: false, error: 'วาร์ปกลับค่ายไม่สำเร็จ (ค้างที่แมพ ' + game.mapId + ')' };
        }

        const curDist = Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y);
        if (curDist > 165) {
          const walkDl = Date.now() + 14000;
          try { NC.Travel?.go?.(game, { map: 'camp', x: tx, y: ty, r: 35, name: 'ลุงโกโก้' }); } catch (_) {}
          while (Date.now() < walkDl) {
            await new Promise(r => setTimeout(r, 240));
            const dNow = Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y);
            if (dNow <= 155) break;
            if (!NC.Travel?.on && Date.now() + 11500 < walkDl) {
              try { NC.Travel?.go?.(game, { map: 'camp', x: tx, y: ty, r: 35, name: 'ลุงโกโก้' }); } catch (_) {}
            }
          }
          try { NC.Travel?.stop?.(''); NC.Travel?.cancel?.(game); } catch (_) {}
        }

        const finalDist = Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y);
        if (finalDist > 215) {
          return { ok: false, error: 'เดินเข้าไปใกล้ลุงโกโก้ไม่สำเร็จ (ระยะ ' + Math.round(finalDist) + 'px)' };
        }

        return { ok: true, mapId: game.mapId, dist: Math.round(finalDist) };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 35000);
  }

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
        const resolveItemName = (l, it) => {
          if (l.copy && typeof NC.copyName === 'function') return NC.copyName(l.copy);
          if (it && it.name) return String(it.name);
          return String(l.itemId || '');
        };
        const enriched = (result.list || []).map(l => {
          if (!l || !l.id) return null;
          const it = NC.ITEMS?.[l.itemId] || NC.MATERIALS?.[l.itemId] || {};
          const br = (typeof CM.buyRule === 'function') ? CM.buyRule(l) : { ok: !l.mine, maxN: l.n || 1, why: '' };
          const refPrice = (typeof F.refOf === 'function') ? (Number(F.refOf(l.k, l.itemId, l.copy)) || 0) : 0;
          return {
            id: String(l.id),
            k: String(l.k || 'item'),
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

  async function buyClientMarketListing(profile, listingId, count = 1, expectEquipment = true) {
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
        for (let i = 0; i < 16; i++) {
          await new Promise(r => setTimeout(r, 250));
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

  async function ensureReceiverFreeMarketSlot(profile, protectedListingIds = []) {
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
        if (open0.length < maxSlots) {
          return { ok: true, canceledCount: 0, canceledItems: [], openSlotCount: open0.length, freeSlots: maxSlots - open0.length, maxSlots };
        }

        const nowMs = Date.now();
        const cancelable = open0.filter(l => !protectedSet.has(String(l.id)));
        if (cancelable.length === 0) {
          return { ok: false, error: 'ช่องตลาดกลางเต็ม (' + open0.length + '/' + maxSlots + ')' };
        }

        cancelable.sort((a, b) => {
          const expA = Number(a.expires || a.expiresAt) || 0;
          const expB = Number(b.expires || b.expiresAt) || 0;
          const isExpA = (expA > 0 && expA <= nowMs) ? 1 : 0;
          const isExpB = (expB > 0 && expB <= nowMs) ? 1 : 0;
          if (isExpA !== isExpB) return isExpB - isExpA;
          const valA = (Number(a.price) || 0) * Math.max(1, Number(a.n) || 1);
          const valB = (Number(b.price) || 0) * Math.max(1, Number(b.n) || 1);
          if (valA !== valB) return valA - valB;
          const atA = Number(a.at || a.createdAt) || 0;
          const atB = Number(b.at || b.createdAt) || 0;
          if (atA > 0 && atB > 0 && atA !== atB) return atA - atB;
          return 0;
        });

        const needToCancel = Math.max(1, (open0.length - maxSlots) + 1);
        const targets = cancelable.slice(0, needToCancel);
        const canceledItems = [];
        for (const t of targets) {
          const it = NC.ITEMS?.[t.itemId] || NC.MATERIALS?.[t.itemId] || {};
          const label = (t.copy && typeof NC.copyName === 'function') ? NC.copyName(t.copy) : String(it.name || t.itemId || t.id);
          canceledItems.push({ id: String(t.id), name: label, price: Number(t.price) || 0 });
          try { W.send({ action: 'cmarket', kind: 'unlist', listingId: t.id }); } catch (_) {}
          if (targets.length > 1) await new Promise(r => setTimeout(r, 260));
        }

        let openAfter = open0.length;
        for (let i = 0; i < 10; i++) {
          await new Promise(r => setTimeout(r, 450));
          const mineNow = await fetchMineRows();
          openAfter = mineNow.filter(l => l && l.id && l.state === 'open').length;
          if (openAfter < maxSlots) break;
        }

        const freeSlots = Math.max(0, maxSlots - openAfter);
        return {
          ok: freeSlots > 0,
          canceledCount: canceledItems.length,
          canceledItems,
          openSlotCount: openAfter,
          freeSlots,
          maxSlots,
          error: freeSlots > 0 ? '' : ('ยกเลิกรายการเก่าแล้วยังไม่มีช่องว่าง (' + openAfter + '/' + maxSlots + ')')
        };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 16000);
  }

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

        let mineBefore = await fetchMineRows();
        const openBefore = mineBefore.filter(l => l && l.id && l.state === 'open');
        const autoCanceled = [];
        if (${autoCancelIfFull ? 'true' : 'false'} && openBefore.length >= maxSlots) {
          const cancelable = openBefore.filter(l => !protectedSet.has(String(l.id)));
          const need = Math.max(1, (openBefore.length - maxSlots) + 1);
          for (const t of cancelable.slice(0, need)) {
            const it = NC.ITEMS?.[t.itemId] || NC.MATERIALS?.[t.itemId] || {};
            autoCanceled.push((t.copy && typeof NC.copyName === 'function') ? NC.copyName(t.copy) : String(it.name || t.itemId || t.id));
            try { W.send({ action: 'cmarket', kind: 'unlist', listingId: t.id }); } catch (_) {}
            await new Promise(r => setTimeout(r, 260));
          }
          for (let i = 0; i < 8; i++) {
            await new Promise(r => setTimeout(r, 450));
            mineBefore = await fetchMineRows();
            if (mineBefore.filter(l => l && l.id && l.state === 'open').length < maxSlots) break;
          }
        }
        const prevIds = new Set(mineBefore.map(x => String(x?.id || '')).filter(Boolean));

        W.send({
          action: 'cmarket',
          kind: 'list',
          price,
          thing: { k: 'item', id: ${JSON.stringify(weapon.id)}, u: ${Number(weapon.u)} }
        });

        let created = null;
        for (let i = 0; i < 8; i++) {
          await new Promise(r => setTimeout(r, 450));
          const mineNow = await fetchMineRows();
          created = mineNow.find(l =>
            l && l.id && !prevIds.has(String(l.id)) &&
            l.itemId === ${JSON.stringify(weapon.id)} &&
            Number(l.price) === price &&
            l.state === 'open'
          );
          if (created) break;
        }

        if (!created) {
          return { ok: false, error: 'วางขายอาวุธไม่สำเร็จหรือไม่พบ listingId ใหม่บนชั้นขาย' };
        }
        return {
          ok: true,
          listingId: String(created.id),
          price,
          deposit: dep,
          itemId: created.itemId,
          autoCanceled
        };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 22000);
  }

  async function unlistReceiverListing(profile, listingId) {
    if (!profile || !listingId) return { ok: false };
    const nearRes = await moveClientNearCoco(profile);
    if (!nearRes.ok) return nearRes;
    return await evalClient(profile, `(async () => {
      try {
        const W = window.NC?.OnlineWorld;
        if (!W || !W.ready) return { ok: false, error: 'offline' };
        W.send({ action: 'cmarket', kind: 'unlist', listingId: ${JSON.stringify(listingId)} });
        await new Promise(r => setTimeout(r, 550));
        W.send({ action: 'cmarket', kind: 'mine' });
        return { ok: true };
      } catch (e) { return { ok: false, error: String(e?.message || e) }; }
    })()`, 8000);
  }

  async function claimReceiverMail(profile) {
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

  async function withdrawSenderVaultAll(profile) {
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const p = NC?.game?.player;
        const W = NC?.OnlineWorld;
        if (!NC || !p || !W || !W.ready) return { ok: false };
        if (!Boolean(NC.PremiumOnline?.has?.() || NC.FreeTrade?.premium?.())) return { ok: true, withdrew: 0 };
        W.send({ action: 'vault', kind: 'open' });
        await new Promise(r => setTimeout(r, 700));
        const vault = NC.PremiumOnline?.state?.()?.vault;
        const vCoins = Math.max(0, Number(vault?.coins || 0));
        let withdrew = 0;
        if (vCoins > 0) {
          W.send({ action: 'vault', kind: 'coinsOut', coins: vCoins });
          await new Promise(r => setTimeout(r, 850));
          withdrew = vCoins;
        }
        W.send({ action: 'vault', kind: 'close' });
        return { ok: true, withdrew };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 10000);
  }

  async function walkReceiverToMeetPoint(profile, meetX = 1616, meetY = 2627) {
    return await evalClient(profile, `(async () => {
      try {
        const NC = window.NC;
        const game = NC?.game;
        const p = game?.player;
        if (!NC || !game || !p || game.mapId !== 'camp') return { ok: false };
        const d = Math.hypot((p.x || 0) - ${Number(meetX)}, (p.y || 0) - ${Number(meetY)});
        if (d <= 45) return { ok: true };
        try { NC.Travel?.go?.(game, { map: 'camp', x: ${Number(meetX)}, y: ${Number(meetY)}, r: 28, name: 'จุดรวมเงิน' }); } catch (_) {}
        const dl = Date.now() + 9000;
        while (Date.now() < dl) {
          await new Promise(r => setTimeout(r, 220));
          if (Math.hypot((p.x || 0) - ${Number(meetX)}, (p.y || 0) - ${Number(meetY)}) <= 45) break;
        }
        try { NC.Travel?.stop?.(''); NC.Travel?.cancel?.(game); } catch (_) {}
        return { ok: true };
      } catch (e) { return { ok: false }; }
    })()`, 12000);
  }

  return {
    inspectClientMarketReady,
    moveClientNearCoco,
    searchClientMarket,
    buyClientMarketListing,
    ensureReceiverFreeMarketSlot,
    listReceiverWeapon,
    unlistReceiverListing,
    claimReceiverMail,
    withdrawSenderVaultAll,
    walkReceiverToMeetPoint
  };
}

/**
 * Execute an immediate Central Market fallback transfer from Sender -> Receiver.
 * Supports multi-tranche splits (up to maxTranches), spare weapon auto-acquisition,
 * automatic slot cleanup, tax calculation (10% Prem / 15% Free), mail claim, and abort unlist.
 */
async function executeMarketFallbackTransfer({
  receiverProfile,
  senderProfile,
  keepZeny = 0,
  targetTransferCoins = 0,
  roundHundredK = false,
  ourCharNamesLowerSet = new Set(),
  evalProfilePort,
  unpackEvalResult = defaultUnpackEvalResult,
  isTaskAborted = () => false,
  logTask = () => {},
  maxTranches = 5,
  maxWeaponBuyPrice = 8000,
  autoCancelFullReceiverSlots = true,
  walkReceiverBackTo = null
}) {
  const helpers = createMarketClientHelpers({ evalProfilePort, unpackEvalResult });
  const trackedUids = new Set();
  const activeProtectedIds = [];
  const tranches = [];
  let totalGross = 0;
  let totalTax = 0;
  let totalNet = 0;
  let lastWeaponCost = 0;
  let taxPctUsed = 15;
  let receiverCharName = receiverProfile?.lastCharName || receiverProfile?.name || 'Receiver';
  let senderCharName = senderProfile?.lastCharName || senderProfile?.name || 'Sender';
  let lastError = '';

  const checkAbort = () => {
    if (isTaskAborted && isTaskAborted()) {
      throw new Error('ผู้ใช้สั่งยกเลิกกระบวนการรวมเงิน');
    }
  };

  try {
    checkAbort();

    // 1. Move both Receiver and Sender near Uncle Coco so all market actions succeed cleanly
    const [recNear, sendNear] = await Promise.all([
      helpers.moveClientNearCoco(receiverProfile),
      helpers.moveClientNearCoco(senderProfile)
    ]);
    if (!recNear.ok) {
      return { ok: false, error: `ตัวรับเงินไปลุงโกโก้ไม่สำเร็จ: ${recNear.error || 'unknown'}` };
    }
    if (!sendNear.ok) {
      return { ok: false, error: `ผู้โอนไปลุงโกโก้ไม่สำเร็จ: ${sendNear.error || 'unknown'}` };
    }

    // Ensure Sender's vault coins are also withdrawn if needed (safe if already withdrawn)
    await helpers.withdrawSenderVaultAll(senderProfile).catch(() => {});

    let initialBudget = Math.max(0, Math.floor(Number(targetTransferCoins) || 0));

    for (let trancheIdx = 0; trancheIdx < Math.max(1, maxTranches); trancheIdx++) {
      checkAbort();

      let [recInfo, senderInfo] = await Promise.all([
        helpers.inspectClientMarketReady(receiverProfile, Array.from(trackedUids)),
        helpers.inspectClientMarketReady(senderProfile)
      ]);
      if (!recInfo.ok) {
        lastError = `ตัวรับไม่พร้อมตลาดกลาง: ${recInfo.error || 'unknown'}`;
        break;
      }
      if (!senderInfo.ok) {
        lastError = `ผู้โอนไม่พร้อมตลาดกลาง: ${senderInfo.error || 'unknown'}`;
        break;
      }

      receiverCharName = recInfo.charName || receiverCharName;
      senderCharName = senderInfo.charName || senderCharName;
      taxPctUsed = Number(recInfo.taxPct) || (recInfo.isPrem ? 10 : 15);

      const safeKeep = Math.max(0, Math.floor(Number(keepZeny) || 0));
      const senderFree = Math.max(0, Math.floor(Number(senderInfo.freeGold || 0)));
      const senderVault = Math.max(0, Math.floor(Number(senderInfo.vaultCoins || 0)));
      const liveAvailSpend = Math.min(senderFree, Math.max(0, (senderFree + senderVault) - safeKeep));
      let remainingTarget = trancheIdx === 0 && initialBudget > 0
        ? Math.min(initialBudget, liveAvailSpend)
        : (initialBudget > 0 ? Math.min(Math.max(0, initialBudget - totalGross), liveAvailSpend) : liveAvailSpend);

      if (roundHundredK) {
        remainingTarget = Math.floor(remainingTarget / 100000) * 100000;
      }
      const minStepGate = roundHundredK ? 100000 : 500;
      if (remainingTarget < minStepGate) {
        if (trancheIdx === 0) lastError = `ผู้โอนมียอดพร้อมส่งผ่านตลาดไม่พอ (${remainingTarget.toLocaleString()}g < ${minStepGate.toLocaleString()}g)`;
        break;
      }

      // Free Receiver market slots if full
      if (recInfo.freeSlots <= 0) {
        if (!autoCancelFullReceiverSlots) {
          lastError = `ช่องตลาดกลางของ ${receiverCharName} เต็ม (${recInfo.openSlotCount}/${recInfo.maxSlots})`;
          break;
        }
        const freeRes = await helpers.ensureReceiverFreeMarketSlot(receiverProfile, activeProtectedIds);
        if (!freeRes.ok || !(freeRes.freeSlots > 0)) {
          lastError = `เคลียร์ช่องตลาดกลางของ ${receiverCharName} ไม่สำเร็จ: ${freeRes.error || 'unknown'}`;
          break;
        }
        const recRe = await helpers.inspectClientMarketReady(receiverProfile, Array.from(trackedUids));
        if (recRe.ok) recInfo = recRe;
      }

      // Pick spare weapon or acquire a cheap weapon <= maxWeaponBuyPrice
      let weapon = (Array.isArray(recInfo.spareWeapons) && recInfo.spareWeapons.length > 0)
        ? recInfo.spareWeapons[0]
        : null;

      if (!weapon) {
        const maxWBuy = Math.min(maxWeaponBuyPrice, Math.max(0, recInfo.freeGold - 500));
        if (maxWBuy < 300) {
          lastError = `${receiverCharName} ไม่มีอาวุธว่างในตัว และเงินฝากขายไม่พอซื้ออาวุธตลาด (${recInfo.freeGold.toLocaleString()}g)`;
          break;
        }
        const queries = [
          { k: 'item', slot: 'weapon', lv0: 30, sort: 'price', page: 0, p1: maxWBuy },
          { k: 'item', slot: 'weapon', sort: 'price', page: 0, p1: maxWBuy }
        ];
        let bestWListing = null;
        for (const q of queries) {
          const sr = await helpers.searchClientMarket(receiverProfile, q);
          if (!sr.ok || !Array.isArray(sr.list) || sr.list.length === 0) continue;
          const validW = sr.list.filter(l =>
            l && l.id && !l.mine && l.buyOk &&
            l.slot === 'weapon' &&
            !ourCharNamesLowerSet.has(String(l.seller || '').trim().toLowerCase()) &&
            l.price >= 50 && l.price <= maxWBuy
          );
          if (validW.length > 0) {
            validW.sort((a, b) => {
              const scoreA = (a.lv * 3.2) + (Math.min(a.refPrice, 15000) / 140) - (a.price / 240);
              const scoreB = (b.lv * 3.2) + (Math.min(b.refPrice, 15000) / 140) - (b.price / 240);
              return scoreB - scoreA;
            });
            bestWListing = validW[0];
            break;
          }
          await sleep(300);
        }
        if (!bestWListing) {
          lastError = `ไม่พบอาวุธราคา ≤ ${maxWBuy.toLocaleString()}g ในตลาดให้ ${receiverCharName} ใช้ส่งต่อ`;
          break;
        }
        const wBuy = await helpers.buyClientMarketListing(receiverProfile, bestWListing.id, 1, true);
        if (!wBuy.ok || !wBuy.newWeapon) {
          lastError = `ตัวรับซื้ออาวุธเตรียมส่งต่อไม่สำเร็จ: ${wBuy.error || 'unknown'}`;
          break;
        }
        weapon = wBuy.newWeapon;
        trackedUids.add(weapon.u);
        lastWeaponCost += Number(wBuy.spent || 0);
        logTask(`⚔️ [${receiverCharName}] ซื้ออาวุธ "${weapon.name}" (Lv.${weapon.lv}) ราคา ${(wBuy.spent || 0).toLocaleString()}g เพื่อดึงเงินผ่านตลาด`, 'info');
        const recAfterBuy = await helpers.inspectClientMarketReady(receiverProfile, Array.from(trackedUids));
        if (recAfterBuy.ok) recInfo = recAfterBuy;
        await sleep(350);
      }

      const plan = computeMarketTransferPlan({
        targetTransferCoins: remainingTarget,
        receiverInfo: recInfo,
        senderInfo,
        weapon,
        maxTranches: Math.max(1, maxTranches - trancheIdx),
        stepZeny: roundHundredK ? 100000 : 0
      });

      if (!plan.ok || !plan.listPrice) {
        if (trancheIdx === 0) lastError = plan.reason || 'คำนวณราคาตลาดไม่สำเร็จ';
        break;
      }

      const listPrice = plan.listPrice;
      const estTax = plan.estTax;
      const estNet = plan.estNet;

      logTask(
        `🛒 [ดึงเงินผ่านตลาด #${trancheIdx + 1}] ${receiverCharName} ตั้งขาย "${weapon.name}" ราคา ${listPrice.toLocaleString()}g | ${senderCharName} ซื้อ ${listPrice.toLocaleString()}g (ภาษี ${taxPctUsed}% = -${estTax.toLocaleString()}g ➔ รับสุทธิ ~${estNet.toLocaleString()}g)`,
        'info'
      );

      const listRes = await helpers.listReceiverWeapon(
        receiverProfile,
        weapon,
        listPrice,
        activeProtectedIds,
        autoCancelFullReceiverSlots
      );

      if (!listRes.ok || !listRes.listingId) {
        lastError = listRes.error || 'ตัวรับวางขายอาวุธไม่สำเร็จ';
        break;
      }

      const createdListingId = listRes.listingId;
      activeProtectedIds.push(createdListingId);
      trackedUids.delete(weapon.u);

      // Brief delay so market index reflects new listing + safe abort check
      await sleep(900);
      if (isTaskAborted && isTaskAborted()) {
        await helpers.unlistReceiverListing(receiverProfile, createdListingId).catch(() => {});
        throw new Error('ผู้ใช้สั่งยกเลิกกระบวนการรวมเงิน');
      }

      // Sender browses weapon category & buys the exact listingId
      const browseRes = await helpers.searchClientMarket(senderProfile, { k: 'item', ids: [weapon.id], sort: 'price', page: 0 });
      await sleep(500);

      const matchedOnShelf = (browseRes.list || []).find(l => String(l.id) === String(createdListingId));
      if (matchedOnShelf && !matchedOnShelf.buyOk) {
        await helpers.unlistReceiverListing(receiverProfile, createdListingId).catch(() => {});
        lastError = 'ระบบเกมบล็อกการซื้อรายการตลาดนี้';
        break;
      }

      const buyRes = await helpers.buyClientMarketListing(senderProfile, createdListingId, 1, true);
      if (!buyRes.ok || !(buyRes.spent > 0)) {
        await helpers.unlistReceiverListing(receiverProfile, createdListingId).catch(() => {});
        lastError = buyRes.error || 'ผู้โอนซื้อรายการตลาดไม่สำเร็จ (ถอนสินค้าคืนแล้ว)';
        break;
      }

      // Receiver claims mail proceeds immediately so next tranche & total coins are updated right away
      await sleep(450);
      await helpers.claimReceiverMail(receiverProfile).catch(() => {});

      const actualGross = Number(buyRes.spent) || listPrice;
      const actualTax = Math.round((actualGross * taxPctUsed) / 100);
      const actualNet = Math.max(0, actualGross - actualTax);

      totalGross += actualGross;
      totalTax += actualTax;
      totalNet += actualNet;

      tranches.push({
        trancheIndex: trancheIdx + 1,
        listingId: createdListingId,
        itemName: weapon.name,
        listPrice,
        buyerPays: actualGross,
        taxPct: taxPctUsed,
        taxCoins: actualTax,
        netCoins: actualNet
      });

      logTask(
        `✅ [ตลาดกลางสำเร็จ #${trancheIdx + 1}] ${senderCharName} ซื้อ ${actualGross.toLocaleString()}g ➜ ${receiverCharName} รับสุทธิ ${actualNet.toLocaleString()}g (ภาษี ${taxPctUsed}% = ${actualTax.toLocaleString()}g)`,
        'success'
      );

      // If no meaningful remainder or below minimum market price, done!
      const remAfter = initialBudget > 0 ? (initialBudget - totalGross) : (liveAvailSpend - actualGross);
      if (remAfter < 1000) break;
      await sleep(400);
    }

    if (walkReceiverBackTo && typeof walkReceiverBackTo.x === 'number' && typeof walkReceiverBackTo.y === 'number') {
      await helpers.walkReceiverToMeetPoint(receiverProfile, walkReceiverBackTo.x, walkReceiverBackTo.y).catch(() => {});
    }

    if (tranches.length === 0) {
      return {
        ok: false,
        error: lastError || 'ไม่สามารถโอนเงินผ่านตลาดกลางได้',
        taxPct: taxPctUsed,
        grossCoins: 0,
        taxCoins: 0,
        netCoins: 0,
        tranches: []
      };
    }

    return {
      ok: true,
      senderProfileId: senderProfile.id,
      senderCharName,
      receiverProfileId: receiverProfile.id,
      receiverCharName,
      taxPct: taxPctUsed,
      grossCoins: totalGross,
      taxCoins: totalTax,
      netCoins: totalNet,
      weaponBuyCost: lastWeaponCost,
      trancheCount: tranches.length,
      tranches
    };
  } catch (err) {
    return {
      ok: totalNet > 0,
      partial: totalNet > 0,
      error: String(err?.message || err),
      taxPct: taxPctUsed,
      grossCoins: totalGross,
      taxCoins: totalTax,
      netCoins: totalNet,
      tranches
    };
  }
}

module.exports = {
  computeMarketTransferPlan,
  estimateMarketTransferSummary,
  createMarketClientHelpers,
  executeMarketFallbackTransfer
};
