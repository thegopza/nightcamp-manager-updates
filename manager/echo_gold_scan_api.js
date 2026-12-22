'use strict';

const fs = require('fs');
const path = require('path');

const MAX_CONCURRENCY = 2;
const FAST_QUEUE_THRESHOLD = 15;

function isEchoGoldRune(runeLike) {
  if (!runeLike || typeof runeLike !== 'object') {
    return { isEcho: false, isCorrode: false, isTarget: false, isGold: false, runeKind: '', tier: 1, pctNum: 0, pctText: '', grade: 'grey' };
  }
  const kind = String(runeLike.kind || '').trim().toLowerCase();
  const id = String(runeLike.id || runeLike.itemId || '').trim();
  const name = String(runeLike.name || runeLike.baseName || '').trim();
  const isEcho = Boolean(
    kind === 'echo' ||
    /^bl_rune_echo(?:_\d+)?$/i.test(id) ||
    /รูนก้อง/.test(name)
  );
  const isCorrode = Boolean(
    kind === 'corrode' ||
    /^bl_rune_corrode(?:_\d+)?$/i.test(id) ||
    /รูนกัดกร่อน/.test(name)
  );
  const isTarget = Boolean(isEcho || isCorrode);
  const runeKind = isCorrode ? 'corrode' : (isEcho ? 'echo' : kind);
  const tierFromId = /_(\d+)$/.exec(id);
  const tier = Math.max(1, Number(runeLike.tier) || (tierFromId ? Number(tierFromId[1]) : 1) || 1);
  const qb = Number(runeLike.qb) || 0;
  const qd = Number(runeLike.qd) || 0;
  const q = (qb !== 0 || qd === 0) ? qb : qd;
  const rawGrade = String(runeLike.grade || '').trim().toLowerCase();
  const grade = rawGrade === 'gold' || q >= 0.05 - 1e-9
    ? 'gold'
    : (rawGrade === 'plain' || q >= 0 ? 'plain' : 'grey');
  const isGold = Boolean(isTarget && grade === 'gold');
  const pctNum = Math.round(q * 1000) / 10;
  const pctText = (rawGrade === 'gold' && qb === 0 && qd === 0)
    ? '+5%+'
    : `${pctNum >= 0 ? '+' : ''}${pctNum.toFixed(1)}%`;
  return { isEcho, isCorrode, isTarget, isGold, runeKind, tier, pctNum, pctText, grade };
}

const isTargetGoldRune = isEchoGoldRune;

function filterEligibleAltSlots(slots, origCharName) {
  if (!Array.isArray(slots)) return [];
  const origNorm = String(origCharName || '').trim().toLowerCase();
  const out = [];
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (!s || s.empty) continue;
    const lv = Number(s.lv || 0) || 0;
    if (lv <= 1) continue;
    const nm = String(s.name || '').trim();
    if (!nm) continue;
    if (origNorm && nm.toLowerCase() === origNorm) continue;
    out.push({
      slot: Number.isFinite(Number(s.slot)) ? Number(s.slot) : i,
      name: nm,
      lv,
      job: String(s.job || '')
    });
  }
  return out;
}

function normalizeOpenMachinesList(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(m => m && m.open !== false && Number.isInteger(Number(m.no)) && Number(m.no) >= 1 && Array.isArray(m.ch) && m.ch.length >= 2)
    .map(m => ({
      ...m,
      no: Number(m.no),
      path: typeof m.path === 'string' ? m.path : '',
      ch: [Number(m.ch[0]) || 1, Number(m.ch[1]) || Number(m.ch[0]) || 1],
      cap: Math.max(1, Number(m.cap) || 1000),
      online: Math.max(0, Number(m.online) || 0)
    }))
    .sort((a, b) => a.no - b.no);
}

function pickBestMachineForScan(machines, excludeNos = [], queuesByNo = {}) {
  const normalized = normalizeOpenMachinesList(machines);
  if (normalized.length === 0) return null;
  const exSet = new Set(Array.from(excludeNos || []).map(Number).filter(n => Number.isFinite(n)));
  let candidates = normalized.filter(m => !exSet.has(m.no));
  if (candidates.length === 0) return null;

  const scored = candidates.map(m => {
    const qRec = queuesByNo && queuesByNo[m.no];
    const qPos = typeof qRec === 'number'
      ? qRec
      : (qRec && Number.isFinite(Number(qRec.pos)) ? Number(qRec.pos) : Infinity);
    return {
      m,
      free: Math.max(0, m.cap - m.online),
      ratio: m.cap > 0 ? (m.online / m.cap) : 1,
      qPos: qPos > 0 ? qPos : Infinity
    };
  });

  const nonFull = scored.filter(x => x.free >= 2);
  if (nonFull.length > 0) {
    nonFull.sort((a, b) => a.ratio - b.ratio);
    const minRatio = nonFull[0].ratio;
    const tier = nonFull.filter(x => x.ratio <= minRatio + 0.03);
    return tier[Math.floor(Math.random() * tier.length)].m;
  }

  const withQ = scored.filter(x => Number.isFinite(x.qPos));
  if (withQ.length > 0) {
    withQ.sort((a, b) => (a.qPos - b.qPos) || (a.ratio - b.ratio));
    return withQ[0].m;
  }

  scored.sort((a, b) => a.ratio - b.ratio);
  return scored[0].m;
}

function unpackEvalResult(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.success === false && !('ok' in raw) && !('result' in raw)) {
    return {
      ok: false,
      error: String(raw.error || 'eval_failed'),
      message: String(raw.error || 'เชื่อมต่อจอเกมไม่สำเร็จ')
    };
  }
  if ('result' in raw) {
    const r = raw.result;
    if (r && typeof r === 'object') {
      if ('value' in r && r.value && typeof r.value === 'object') {
        return r.value;
      }
      if ('result' in r && r.result && typeof r.result === 'object') {
        return r.result;
      }
      return r;
    }
    return r;
  }
  return raw;
}

function buildPrepareAndReviveExpr() {
  return `(async () => {
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const NC = window.NC;
    const W = NC && NC.OnlineWorld;
    const game = NC && NC.game;
    const p = game && game.player;

    const origAuthEnabled = window.__authConfig ? (window.__authConfig.enabled !== false) : true;
    const wasBotRunning = Boolean(window.__isBotRunning);
    window.__isBotRunning = false;
    window.__ncExternalCharSwitchUntil = Date.now() + 600000;
    window.__ncExternalCharSwitchMsg = '✨ กำลังสลับตัวละครเช็ครูนก้อง/กัดกร่อนทอง...';
    try { sessionStorage.setItem('nc_echo_gold_hold_until', String(Date.now() + 600000)); } catch (_) {}
    if (window.__authConfig && typeof window.__authConfig === 'object') {
      window.__authConfig.enabled = false;
    }

    const rawCached = Array.isArray(NC?.OnlineLobby?.slots?.slots) ? NC.OnlineLobby.slots.slots : [];
    const cachedSlots = rawCached.map((s, idx) => s ? ({
      slot: Number.isFinite(Number(s.slot)) ? Number(s.slot) : idx,
      empty: Boolean(s.empty),
      name: String(s.name || ''),
      lv: Number(s.lv || 0) || 0,
      job: String(s.job || '')
    }) : { slot: idx, empty: true });
    const serverName = String(W?.serverName || NC?.OnlineServers?.current?.name || localStorage.getItem('nightcamp.online.serverName') || '').trim();

    if (!W || !W.ready || !p) {
      const filled = cachedSlots.filter(s => !s.empty && s.name);
      if (filled.length > 0) {
        const activeIdx = Number(NC?.OnlineLobby?.slots?.active);
        const activeSlot = (Number.isInteger(activeIdx) && cachedSlots[activeIdx] && !cachedSlots[activeIdx].empty)
          ? cachedSlots[activeIdx]
          : filled.slice().sort((a, b) => b.lv - a.lv)[0];
        const qTxt = (
          document.querySelector('body > .cs-root:not([hidden]) .cs-msg')?.textContent ||
          document.querySelector('#sq [data-f="msg"]')?.textContent ||
          document.getElementById('ncnote')?.textContent ||
          ''
        ).trim();
        return {
          ok: true,
          startedInLobby: true,
          isQueued: /เซิร์ฟเวอร์เต็ม|server\s*full|คิวที่|กำลังเข้าเกม/i.test(qTxt),
          charName: activeSlot.name,
          origLv: activeSlot.lv,
          origSlot: activeSlot.slot,
          serverName,
          wasBotRunning: false,
          origAuthEnabled,
          cachedSlots
        };
      }
      return { ok: false, reason: 'not_in_world', message: 'จอนี้ยังไม่ล็อกอินเข้าหน้าเลือกตัวละครหรือโลกเกม' };
    }

    const charName = String(p.name || (typeof window.getCharacterName === 'function' ? window.getCharacterName() : '') || '').trim();
    if (!charName) {
      return { ok: false, reason: 'no_char_name', message: 'ไม่พบชื่อตัวละครปัจจุบัน' };
    }
    const origLv = Number(p.lv || 1) || 1;

    try { if (NC.QuestAuto?.on) NC.QuestAuto.stop?.('เช็ครูนก้องทอง'); } catch (_) {}
    try {
      if (NC.Auto?.on) {
        if (typeof NC.Auto.stop === 'function') NC.Auto.stop(game);
        else NC.Auto.toggle?.(game);
      }
    } catch (_) {}
    try { if (NC.Travel?.on) NC.Travel.stop?.(''); } catch (_) {}

    const isDeadNow = () => {
      const snapDead = Boolean(W?.snap?.self && Number(W.snap.self.dead || 0) > 0);
      const fallenOpen = Boolean(NC.P3Fallen?.isOpen && NC.P3Fallen.isOpen());
      const goBtn = document.querySelector('#p3f-go:not([disabled])');
      return Boolean((Number(p.dead || 0) > 0) || snapDead || fallenOpen || (goBtn && goBtn.offsetWidth > 0));
    };

    let revivedCount = 0;
    const deadDeadline = Date.now() + 8000;
    while (isDeadNow() && Date.now() < deadDeadline) {
      revivedCount++;
      try {
        const goBtn = document.querySelector('#p3f-go:not([disabled])');
        if (typeof NC.P3Fallen?.go === 'function') NC.P3Fallen.go();
        else if (goBtn) goBtn.click();
        else if (typeof NC.Online?.action === 'function') NC.Online.action({ action: 'revive' });
        else W.send({ action: 'revive' });
      } catch (_) {}
      await sleep(900);
    }

    return {
      ok: true,
      startedInLobby: false,
      stillDead: isDeadNow(),
      revivedCount,
      charName,
      origLv,
      serverName,
      wasBotRunning,
      origAuthEnabled,
      mapId: String(game.mapId || ''),
      cachedSlots
    };
  })()`;
}

function buildGoCampStepExpr() {
  return `(async () => {
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const NC = window.NC;
    const W = NC && NC.OnlineWorld;
    const game = NC && NC.game;
    const p = game && game.player;
    window.__isBotRunning = false;
    window.__ncExternalCharSwitchUntil = Date.now() + 600000;
    try { sessionStorage.setItem('nc_echo_gold_hold_until', String(Date.now() + 600000)); } catch (_) {}
    if (!W || !W.ready || !p) return { ok: false, state: 'not_in_world' };

    try { if (NC.Auto?.on) { if (typeof NC.Auto.stop === 'function') NC.Auto.stop(game); else NC.Auto.toggle?.(game); } } catch (_) {}
    try { if (NC.QuestAuto?.on) NC.QuestAuto.stop?.('เช็ครูนก้องทอง'); } catch (_) {}

    const snapDead = Boolean(W?.snap?.self && Number(W.snap.self.dead || 0) > 0);
    const fallenOpen = Boolean(NC.P3Fallen?.isOpen && NC.P3Fallen.isOpen());
    const goBtn = document.querySelector('#p3f-go:not([disabled])');
    if ((Number(p.dead || 0) > 0) || snapDead || fallenOpen || (goBtn && goBtn.offsetWidth > 0)) {
      try {
        if (typeof NC.P3Fallen?.go === 'function') NC.P3Fallen.go();
        else if (goBtn) goBtn.click();
        else if (typeof NC.Online?.action === 'function') NC.Online.action({ action: 'revive' });
        else W.send({ action: 'revive' });
      } catch (_) {}
      await sleep(900);
      return { ok: false, state: 'reviving' };
    }

    const fl = (NC.OnlineFlow && typeof NC.OnlineFlow.fightLeft === 'function') ? Number(NC.OnlineFlow.fightLeft() || 0) : 0;
    if (fl > 0) {
      if (game.mapId !== 'camp' && game.mapId !== 'homefarm') {
        try { NC.Econ?.warp?.(game, 'camp', { auto: true }); } catch (_) {}
      }
      return { ok: false, state: 'in_combat', fightLeft: fl, mapId: String(game.mapId || '') };
    }

    if (game.mapId !== 'camp') {
      try { NC.Econ?.warp?.(game, 'camp', { auto: true }); } catch (_) {}
      return { ok: false, state: 'warping_camp', mapId: String(game.mapId || '') };
    }

    const coco = (NC.Shop && NC.Shop.npc) || { x: 1604, y: 2562 };
    const dist = Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y);
    if (dist > 155) {
      if (!NC.Travel?.on) {
        try { NC.Travel?.go?.(game, { map: 'camp', x: coco.x + 50, y: coco.y + 35, r: 35, name: 'ลุงโกโก้' }); } catch (_) {}
      }
      return { ok: false, state: 'walking_coco', dist: Math.round(dist) };
    }
    try { NC.Travel?.stop?.(''); NC.Travel?.cancel?.(game); } catch (_) {}
    return { ok: true, state: 'at_coco', dist: Math.round(dist), mapId: 'camp' };
  })()`;
}

function buildScanVaultEchoGoldExpr() {
  return `(async () => {
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const NC = window.NC;
    const W = NC && NC.OnlineWorld;
    if (!W || !W.ready) return { ok: false, reason: 'not_in_world', findings: [] };

    const checkIsEchoGold = (it) => {
      if (!it || it.k !== 'rune') return null;
      const id = String(it.id || '').trim();
      const r = it.rune && typeof it.rune === 'object' ? it.rune : null;
      const kind = String(r?.kind || '').trim().toLowerCase();
      const idM = /^bl_rune_(echo|corrode)(?:_(\d+))?$/i.exec(id);
      const isTarget = kind === 'echo' || kind === 'corrode' || Boolean(idM);
      if (!isTarget) return null;
      const runeKind = (kind === 'echo' || kind === 'corrode') ? kind : (idM ? idM[1].toLowerCase() : 'echo');
      const qb = Number(r?.qb) || 0;
      const qd = Number(r?.qd) || 0;
      const q = (qb !== 0 || qd === 0) ? qb : qd;
      let grade = 'grey';
      try {
        if (r && typeof NC.RuneProto?.grade === 'function') grade = String(NC.RuneProto.grade(r) || 'grey').toLowerCase();
        else grade = q >= 0.05 - 1e-9 ? 'gold' : (q >= 0 ? 'plain' : 'grey');
      } catch (_) {
        grade = q >= 0.05 - 1e-9 ? 'gold' : (q >= 0 ? 'plain' : 'grey');
      }
      if (grade !== 'gold' && q < 0.05 - 1e-9) return null;
      const tier = Math.max(1, Number(r?.tier) || Number(idM?.[2]) || 1);
      const pctNum = Math.round(q * 1000) / 10;
      const fallbackLabel = runeKind === 'corrode' ? 'รูนกัดกร่อน' : 'รูนก้อง';
      const baseName = (r && typeof NC.RunePouch?.name === 'function' ? NC.RunePouch.name(r) : '') || ((NC.BL?.RUNES?.[runeKind]?.n || fallbackLabel) + ' ' + (['', 'I', 'II', 'III'][tier] || tier));
      return {
        location: 'vault',
        locationTh: 'คลังร่วมไอดี',
        runeKind,
        id,
        uid: r?.id != null ? String(r.id) : String(it.u || ''),
        tier,
        pctNum,
        pctText: (pctNum >= 0 ? '+' : '') + pctNum.toFixed(1) + '%',
        name: baseName,
        locked: Boolean(r?.lk),
        bound: Boolean((it.b | 0) > 0 || r?.bd)
      };
    };

    try { W.send({ action: 'vault', kind: 'open' }); } catch (_) {}
    let vault = null;
    const end = Date.now() + 6500;
    await sleep(300);
    while (Date.now() < end) {
      const v = NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function' ? NC.PremiumOnline.state()?.vault : null;
      if (v && (v.premium === false || Array.isArray(v.items) || typeof v.coins === 'number')) {
        vault = v;
        break;
      }
      await sleep(220);
    }
    if (!vault) {
      try { W.send({ action: 'vault', kind: 'close' }); } catch (_) {}
      return { ok: false, skipped: true, reason: 'vault_timeout', message: 'เปิดคลังร่วมไม่สำเร็จ', findings: [] };
    }
    if (vault.premium === false) {
      try { W.send({ action: 'vault', kind: 'close' }); } catch (_) {}
      return { ok: true, skipped: true, reason: 'no_premium', message: 'ไม่มีคลังร่วม (ไม่เป็น Premium)', findings: [] };
    }

    const findings = [];
    for (const it of (Array.isArray(vault.items) ? vault.items : [])) {
      const hit = checkIsEchoGold(it);
      if (hit) findings.push(hit);
    }
    try { W.send({ action: 'vault', kind: 'close' }); } catch (_) {}
    return {
      ok: true,
      skipped: false,
      vaultItemCount: Array.isArray(vault.items) ? vault.items.length : 0,
      findings
    };
  })()`;
}

function buildStepLeaveWorldExpr(allowSendLeave = true) {
  return `(async () => {
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const NC = window.NC;
    const W = NC && NC.OnlineWorld;
    const game = NC && NC.game;
    const p = game && game.player;

    window.__isBotRunning = false;
    window.__ncExternalCharSwitchUntil = Date.now() + 600000;
    window.__ncExternalCharSwitchMsg = '✨ กำลังสลับตัวละครเช็ครูนก้อง/กัดกร่อนทอง...';
    try { sessionStorage.setItem('nc_echo_gold_hold_until', String(Date.now() + 600000)); } catch (_) {}
    if (window.__authConfig && typeof window.__authConfig === 'object') {
      window.__authConfig.enabled = false;
    }

    const rawSlots = Array.isArray(NC?.OnlineLobby?.slots?.slots) ? NC.OnlineLobby.slots.slots : [];
    const mapped = rawSlots.map((s, idx) => s ? ({
      slot: Number.isFinite(Number(s.slot)) ? Number(s.slot) : idx,
      empty: Boolean(s.empty),
      name: String(s.name || ''),
      lv: Number(s.lv || 0) || 0,
      job: String(s.job || '')
    }) : { slot: idx, empty: true });
    const inWorld = Boolean(W && W.ready && p && p.name);
    if (!inWorld && mapped.some(s => !s.empty && s.name)) {
      return { ok: true, state: 'in_lobby', ready: true, slots: mapped };
    }
    if (!inWorld) {
      return { ok: false, state: 'waiting_lobby', ready: false, slots: [] };
    }

    try { if (NC?.QuestAuto?.on) NC.QuestAuto.stop?.('สลับตัวเช็ครูน'); } catch (_) {}
    try {
      if (NC?.Auto?.on) {
        if (typeof NC.Auto.stop === 'function') NC.Auto.stop(game);
        else NC.Auto.toggle?.(game);
      }
    } catch (_) {}
    try { if (NC?.Travel?.on) NC.Travel.stop?.(''); } catch (_) {}

    const snapDead = Boolean(W?.snap?.self && Number(W.snap.self.dead || 0) > 0);
    const fallenOpen = Boolean(NC.P3Fallen?.isOpen && NC.P3Fallen.isOpen());
    const goBtn = document.querySelector('#p3f-go:not([disabled])');
    if ((Number(p.dead || 0) > 0) || snapDead || fallenOpen || (goBtn && goBtn.offsetWidth > 0)) {
      try {
        if (typeof NC.P3Fallen?.go === 'function') NC.P3Fallen.go();
        else if (goBtn) goBtn.click();
        else if (typeof NC.Online?.action === 'function') NC.Online.action({ action: 'revive' });
        else W.send({ action: 'revive' });
      } catch (_) {}
      await sleep(900);
      return { ok: false, state: 'reviving', ready: false };
    }

    const fl = (NC.OnlineFlow && typeof NC.OnlineFlow.fightLeft === 'function') ? Number(NC.OnlineFlow.fightLeft() || 0) : 0;
    if (fl > 0) {
      if (game.mapId !== 'camp' && game.mapId !== 'homefarm' && NC.Econ?.warp) {
        try { NC.Econ.warp(game, 'camp', { auto: true }); } catch (_) {}
      }
      return { ok: false, state: 'in_combat', fightLeft: fl, ready: false };
    }

    if (${allowSendLeave ? 'true' : 'false'}) {
      try {
        const O = NC?.Online;
        if (O?.socket && O.socket.open && O.matchId && typeof O.socket.leaveMatch === 'function') {
          await O.socket.leaveMatch(O.matchId);
        }
      } catch (_) {}
      try { NC?.Online?.forgetMachine?.(); } catch (_) {}
      try { NC?.Online?.stop?.(); } catch (_) {}
      try {
        const U = NC?.OnlineUpdate;
        if (U && typeof U.leave === 'function') U.leave();
        else window.location.reload();
      } catch (_) {
        window.location.reload();
      }
      return { ok: false, state: 'leaving_sent', ready: false };
    }
    return { ok: false, state: 'waiting_leave', ready: false };
  })()`;
}

function buildCancelQueueExpr() {
  return `(() => {
    try { window.NC?.OnlineLobby?.restart?.(); } catch (_) {}
    return { ok: true };
  })()`;
}

function buildPollLobbyExpr() {
  return `(() => {
    const NC = window.NC;
    window.__ncExternalCharSwitchUntil = Date.now() + 600000;
    try { sessionStorage.setItem('nc_echo_gold_hold_until', String(Date.now() + 600000)); } catch (_) {}
    if (window.__authConfig && typeof window.__authConfig === 'object') {
      window.__authConfig.enabled = false;
    }
    const inWorld = Boolean(NC?.OnlineWorld?.ready && NC?.game?.player);
    const slotsObj = NC?.OnlineLobby?.slots;
    const rawSlots = Array.isArray(slotsObj?.slots) ? slotsObj.slots : [];
    const mapped = rawSlots.map((s, idx) => s ? ({
      slot: Number.isFinite(Number(s.slot)) ? Number(s.slot) : idx,
      empty: Boolean(s.empty),
      name: String(s.name || ''),
      lv: Number(s.lv || 0) || 0,
      job: String(s.job || '')
    }) : { slot: idx, empty: true });
    const hasChars = mapped.some(s => !s.empty && s.name);
    const csRoot = document.querySelector('body > .cs-root:not([hidden])');
    return {
      ready: Boolean(!inWorld && hasChars),
      inWorld,
      csVisible: Boolean(csRoot),
      slots: mapped,
      active: slotsObj?.active ?? null
    };
  })()`;
}

function buildEnterCharSlotExpr(slotIdx, targetCharName, preferredMachineNo = null) {
  const safeIdx = Math.max(0, Math.floor(Number(slotIdx) || 0));
  const safeNameJson = JSON.stringify(String(targetCharName || ''));
  const prefNoVal = Number.isInteger(Number(preferredMachineNo)) && Number(preferredMachineNo) >= 1
    ? Number(preferredMachineNo)
    : 'null';
  return `(async () => {
    const NC = window.NC;
    const O = NC?.Online;
    const L = NC?.OnlineLobby;
    window.__ncExternalCharSwitchUntil = Date.now() + 600000;
    window.__ncExternalCharSwitchMsg = '✨ กำลังสลับตัวละครเช็ครูนก้องทอง...';
    try { sessionStorage.setItem('nc_echo_gold_hold_until', String(Date.now() + 600000)); } catch (_) {}
    if (window.__authConfig && typeof window.__authConfig === 'object') {
      window.__authConfig.enabled = false;
    }

    const slotsArr = Array.isArray(L?.slots?.slots) ? L.slots.slots : [];
    let chosenIdx = ${safeIdx};
    const wantName = ${safeNameJson}.trim().toLowerCase();
    if (wantName && slotsArr.length > 0) {
      const found = slotsArr.find(s => s && !s.empty && String(s.name || '').trim().toLowerCase() === wantName);
      if (found && Number.isFinite(Number(found.slot))) chosenIdx = Number(found.slot);
    }

    // Fetch open machines to pre-pick the lightest machine/CH before clicking Play
    let chosenMachineNo = null;
    let chosenCh = null;
    try {
      const norm = (raw) => Array.isArray(raw)
        ? raw.filter(m => m && m.open !== false && Number.isInteger(Number(m.no)) && Array.isArray(m.ch) && m.ch.length >= 2)
             .map(m => ({ ...m, no: Number(m.no), path: typeof m.path === 'string' ? m.path : '', ch: [Number(m.ch[0]) || 1, Number(m.ch[1]) || 1], cap: Math.max(1, Number(m.cap) || 1000), online: Math.max(0, Number(m.online) || 0) }))
        : [];
      let machines = norm(O?.serverStatus?.channels?.machines);
      if (O?.origin && typeof fetch === 'function') {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const t = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 2200) : null;
        try {
          const res = await fetch(String(O.origin).replace(/\\/+$/, '') + '/nc/machines', { cache: 'no-store', ...(ctrl ? { signal: ctrl.signal } : {}) });
          if (res && res.ok) {
            const j = await res.json();
            const fresh = norm(j && j.machines);
            if (fresh.length > 0) {
              machines = fresh;
              if (O.serverStatus && O.serverStatus.channels) O.serverStatus.channels.machines = fresh;
            }
          }
        } catch (_) {} finally { if (t) clearTimeout(t); }
      }
      if (machines.length > 0) {
        const prefNo = ${prefNoVal};
        let targetM = prefNo ? machines.find(m => m.no === prefNo) : null;
        if (!targetM) {
          const scored = machines.map(m => ({ m, free: Math.max(0, m.cap - m.online), ratio: m.online / m.cap }));
          const nonFull = scored.filter(x => x.free >= 2);
          if (nonFull.length > 0) {
            nonFull.sort((a, b) => a.ratio - b.ratio);
            const tier = nonFull.filter(x => x.ratio <= nonFull[0].ratio + 0.03);
            targetM = tier[Math.floor(Math.random() * tier.length)].m;
          } else {
            scored.sort((a, b) => a.ratio - b.ratio);
            targetM = scored[0].m;
          }
        }
        if (targetM && O) {
          chosenMachineNo = targetM.no;
          const uid = (O.session && O.session.userId) || '';
          O.machine = { no: targetM.no, path: targetM.path, origin: O.origin, uid };
          try {
            const key = 'nightcamp.online.machine:' + O.origin;
            if (targetM.path) sessionStorage.setItem(key, JSON.stringify({ machine: targetM.no, path: targetM.path, uid }));
            else sessionStorage.removeItem(key);
          } catch (_) {}

          // Set select.cs-ch if populated so game's own channel selector aligns cleanly
          const csChSel = document.querySelector('body > .cs-root select.cs-ch');
          if (csChSel && csChSel.options && csChSel.options.length > 1) {
            const opts = Array.from(csChSel.options)
              .map(o => ({ val: o.value, num: Number(o.value), disabled: o.disabled }))
              .filter(o => Number.isInteger(o.num) && o.num >= targetM.ch[0] && o.num <= targetM.ch[1] && !o.disabled);
            if (opts.length > 0) {
              const pickOpt = opts[Math.floor(Math.random() * opts.length)];
              chosenCh = pickOpt.num;
              csChSel.value = String(pickOpt.val);
              csChSel.dispatchEvent(new Event('change', { bubbles: true }));
            }
          }
        }
      }
    } catch (_) {}

    try { if (typeof L?.pick === 'function') L.pick(chosenIdx); } catch (_) {}
    if (typeof L?.act === 'function') {
      L.act(chosenIdx);
      return { ok: true, slot: chosenIdx, chosenMachineNo, chosenCh };
    }
    const playBtn = document.querySelector('body > .cs-root:not([hidden]) .cs-play');
    if (playBtn && !playBtn.disabled) {
      playBtn.click();
      return { ok: true, slot: chosenIdx, clickedPlay: true, chosenMachineNo, chosenCh };
    }
    return { ok: false, reason: 'no_lobby_act' };
  })()`;
}

function buildPollWorldAndQueueExpr(expectedName) {
  const expJson = JSON.stringify(String(expectedName || ''));
  return `(async () => {
    const NC = window.NC;
    const W = NC?.OnlineWorld;
    const game = NC?.game;
    const p = game?.player;
    const O = NC?.Online;

    window.__ncExternalCharSwitchUntil = Date.now() + 600000;
    try { sessionStorage.setItem('nc_echo_gold_hold_until', String(Date.now() + 600000)); } catch (_) {}
    if (window.__authConfig && typeof window.__authConfig === 'object') {
      window.__authConfig.enabled = false;
    }

    const ready = Boolean(W && W.ready && p && p.name);
    const curName = ready ? String(p.name || '').trim() : '';
    const exp = ${expJson}.trim().toLowerCase();
    const matched = Boolean(ready && (!exp || curName.toLowerCase() === exp));
    if (matched) {
      return { ready, matched, charName: curName, lv: Number(p?.lv || 0) || 0, mapId: String(game?.mapId || '') };
    }

    const csRoot = document.querySelector('body > .cs-root:not([hidden])');
    const playBtn = csRoot?.querySelector('.cs-play');
    const queueText = (
      csRoot?.querySelector('.cs-msg')?.textContent ||
      document.querySelector('#sq [data-f="msg"]')?.textContent ||
      document.getElementById('ncnote')?.textContent ||
      ''
    ).trim();
    const qMatch = /คิวที่\\s*(\\d+)/.exec(queueText);
    const queuePos = qMatch ? Number(qMatch[1]) : (/เซิร์ฟเวอร์เต็ม|server\\s*full|คิวที่/i.test(queueText) ? 999 : 0);
    const curMachineNo = Number(O?.machine?.no) || 1;

    let machines = Array.isArray(O?.serverStatus?.channels?.machines) ? O.serverStatus.channels.machines : [];
    const nowMs = Date.now();
    if (O?.origin && typeof fetch === 'function' && (!window.__ncEchoMachinesAt || (nowMs - window.__ncEchoMachinesAt) > 10000 || machines.length < 2)) {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const t = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 1800) : null;
      try {
        const res = await fetch(String(O.origin).replace(/\\/+$/, '') + '/nc/machines', { cache: 'no-store', ...(ctrl ? { signal: ctrl.signal } : {}) });
        if (res && res.ok) {
          const j = await res.json();
          if (Array.isArray(j?.machines) && j.machines.length > 0) {
            machines = j.machines;
            window.__ncEchoMachinesAt = nowMs;
            if (O.serverStatus && O.serverStatus.channels) O.serverStatus.channels.machines = j.machines;
          }
        }
      } catch (_) {} finally { if (t) clearTimeout(t); }
    }

    return {
      ready,
      matched: false,
      charName: curName,
      inLobby: Boolean(csRoot && NC?.OnlineLobby?.slots?.slots?.some(s => s && !s.empty)),
      playBtnEnabled: Boolean(playBtn && !playBtn.disabled),
      queueText,
      queuePos,
      curMachineNo,
      machines
    };
  })()`;
}

function buildSwitchQueueMachineExpr(targetM, slotIdx) {
  const mJson = JSON.stringify({
    no: Number(targetM.no),
    path: String(targetM.path || ''),
    ch: Array.isArray(targetM.ch) ? targetM.ch : [1, 1]
  });
  const safeIdx = Math.max(0, Math.floor(Number(slotIdx) || 0));
  return `(() => {
    const NC = window.NC;
    const O = NC?.Online;
    const tM = ${mJson};
    window.__ncExternalCharSwitchUntil = Date.now() + 600000;
    try { sessionStorage.setItem('nc_echo_gold_hold_until', String(Date.now() + 600000)); } catch (_) {}
    if (window.__authConfig && typeof window.__authConfig === 'object') {
      window.__authConfig.enabled = false;
    }
    if (!O) return { ok: false, reason: 'no_online' };
    const uid = (O.session && O.session.userId) || '';
    O.machine = { no: tM.no, path: tM.path, origin: O.origin, uid };
    try {
      const key = 'nightcamp.online.machine:' + O.origin;
      if (tM.path) sessionStorage.setItem(key, JSON.stringify({ machine: tM.no, path: tM.path, uid }));
      else sessionStorage.removeItem(key);
    } catch (_) {}

    const csChSel = document.querySelector('body > .cs-root select.cs-ch');
    let pickedCh = null;
    if (csChSel && csChSel.options && csChSel.options.length > 1) {
      const opts = Array.from(csChSel.options)
        .map(o => ({ val: o.value, num: Number(o.value), disabled: o.disabled }))
        .filter(o => Number.isInteger(o.num) && o.num >= tM.ch[0] && o.num <= tM.ch[1] && !o.disabled);
      if (opts.length > 0) {
        const pickOpt = opts[Math.floor(Math.random() * opts.length)];
        pickedCh = pickOpt.num;
        csChSel.value = String(pickOpt.val);
        csChSel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    if (typeof O.play === 'function') {
      O.play('');
      return { ok: true, machineNo: tM.no, pickedCh };
    }
    if (typeof NC?.OnlineLobby?.act === 'function') {
      NC.OnlineLobby.act(${safeIdx});
      return { ok: true, machineNo: tM.no, pickedCh, viaAct: true };
    }
    return { ok: false, reason: 'no_play_fn' };
  })()`;
}

function buildReviveAndScanCharEchoGoldExpr() {
  return `(async () => {
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const NC = window.NC;
    const W = NC?.OnlineWorld;
    const game = NC?.game;
    const p = game?.player;
    if (!W || !W.ready || !p) return { ok: false, reason: 'not_in_world', findings: [] };

    window.__isBotRunning = false;
    const isDeadNow = () => {
      const snapDead = Boolean(W?.snap?.self && Number(W.snap.self.dead || 0) > 0);
      const fallenOpen = Boolean(NC.P3Fallen?.isOpen && NC.P3Fallen.isOpen());
      const goBtn = document.querySelector('#p3f-go:not([disabled])');
      return Boolean((Number(p.dead || 0) > 0) || snapDead || fallenOpen || (goBtn && goBtn.offsetWidth > 0));
    };
    let revivedCount = 0;
    const deadEnd = Date.now() + 10000;
    while (isDeadNow() && Date.now() < deadEnd) {
      revivedCount++;
      try {
        const goBtn = document.querySelector('#p3f-go:not([disabled])');
        if (typeof NC.P3Fallen?.go === 'function') NC.P3Fallen.go();
        else if (goBtn) goBtn.click();
        else if (typeof NC.Online?.action === 'function') NC.Online.action({ action: 'revive' });
        else W.send({ action: 'revive' });
      } catch (_) {}
      await sleep(1000);
    }

    await sleep(650);
    try { W.send({ action: 'cmarket', kind: 'mine' }); } catch (_) {}
    await sleep(300);

    const classify = (rLike, loc, locTh, extra = {}) => {
      if (!rLike) return null;
      const kind = String(rLike.kind || '').trim().toLowerCase();
      const id = String(extra.id || (kind ? ('bl_rune_' + kind + '_' + (rLike.tier || 1)) : '')).trim();
      const idM = /^bl_rune_(echo|corrode)(?:_(\d+))?$/i.exec(id);
      const isTarget = kind === 'echo' || kind === 'corrode' || Boolean(idM);
      if (!isTarget) return null;
      const runeKind = (kind === 'echo' || kind === 'corrode') ? kind : (idM ? idM[1].toLowerCase() : 'echo');
      const qb = Number(rLike.qb) || 0;
      const qd = Number(rLike.qd) || 0;
      const q = (qb !== 0 || qd === 0) ? qb : qd;
      let grade = 'grey';
      try {
        if (typeof NC.RuneProto?.grade === 'function') grade = String(NC.RuneProto.grade(rLike) || 'grey').toLowerCase();
        else grade = q >= 0.05 - 1e-9 ? 'gold' : (q >= 0 ? 'plain' : 'grey');
      } catch (_) {
        grade = q >= 0.05 - 1e-9 ? 'gold' : (q >= 0 ? 'plain' : 'grey');
      }
      if (grade !== 'gold' && q < 0.05 - 1e-9) return null;
      const tier = Math.max(1, Number(rLike.tier) || Number(idM?.[2]) || 1);
      const pctNum = Math.round(q * 1000) / 10;
      const RP = NC.RunePouch;
      const fallbackLabel = runeKind === 'corrode' ? 'รูนกัดกร่อน' : 'รูนก้อง';
      const baseName = (RP && typeof RP.name === 'function' ? RP.name(rLike) : '') || ((NC.BL?.RUNES?.[runeKind]?.n || fallbackLabel) + ' ' + (['', 'I', 'II', 'III'][tier] || tier));
      return {
        location: loc,
        locationTh: locTh,
        runeKind,
        charName: String(p.name || ''),
        charLv: Number(p.lv || 1) || 1,
        id,
        uid: rLike.id != null ? String(rLike.id) : String(extra.uid || ''),
        tier,
        pctNum,
        pctText: (pctNum >= 0 ? '+' : '') + pctNum.toFixed(1) + '%',
        name: baseName,
        locked: Boolean(rLike.lk),
        bound: Boolean(rLike.bd || extra.bound)
      };
    };

    const findings = [];
    try {
      const RP = NC.RunePouch;
      for (const r of (RP && typeof RP.list === 'function' ? (RP.list() || []) : [])) {
        const hit = classify(r, 'alt_bag', 'กระเป๋าตัวรอง');
        if (hit) findings.push(hit);
      }
    } catch (_) {}

    try {
      const parseSock = (raw) => {
        if (!raw) return null;
        if (typeof raw === 'string') {
          const pts = raw.split(':');
          return pts[0] ? { kind: pts[0], tier: Number(pts[1]) || 1, qb: Number(pts[2]) || 0, qd: Number(pts[3]) || 0 } : null;
        }
        return (typeof raw === 'object' && raw.kind) ? raw : null;
      };
      const skillIds = new Set(['bl_basic']);
      if (NC.OnlineS2?.builds?.basicId) skillIds.add(NC.OnlineS2.builds.basicId);
      if (p.skills && typeof p.skills === 'object') {
        for (const k of Object.keys(p.skills)) skillIds.add(k);
      }
      if (NC.SKILLS && typeof NC.SKILLS === 'object') {
        for (const k of Object.keys(NC.SKILLS)) skillIds.add(k);
      }
      if (typeof NC.BL?.runesOf === 'function') {
        for (const sid of skillIds) {
          const arr = NC.BL.runesOf(sid) || [];
          for (const rawR of arr) {
            const parsed = parseSock(rawR);
            const hit = classify(parsed, 'alt_socket', 'ฝังในสกิล (' + sid + ')');
            if (hit) findings.push(hit);
          }
        }
      }
    } catch (_) {}

    try {
      const cmState = typeof NC.CMarket?.state === 'function' ? NC.CMarket.state() : null;
      for (const l of (Array.isArray(cmState?.mine) ? cmState.mine : [])) {
        if (!l || l.state !== 'open' || !(Number(l.n) > 0) || l.k !== 'rune') continue;
        const mK = /^bl_rune_(echo|corrode)/i.exec(String(l.itemId || ''));
        const r = l.rune && typeof l.rune === 'object' ? l.rune : { kind: mK ? mK[1].toLowerCase() : '', qb: l.qb, qd: l.qd, tier: l.tier };
        const hit = classify(r, 'alt_market', 'วางขายในตลาดกลาง', { id: l.itemId, uid: l.id });
        if (hit) findings.push(hit);
      }
    } catch (_) {}

    return {
      ok: true,
      stillDead: isDeadNow(),
      revivedCount,
      charName: String(p.name || ''),
      lv: Number(p.lv || 1) || 1,
      findings
    };
  })()`;
}

function buildHoldOnCampExpr() {
  return `(async () => {
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const NC = window.NC;
    const W = NC?.OnlineWorld;
    const game = NC?.game;
    const p = game?.player;
    window.__isBotRunning = false;
    window.__ncExternalCharSwitchUntil = 0;
    try { sessionStorage.removeItem('nc_echo_gold_hold_until'); } catch (_) {}
    if (W && W.ready && p) {
      if ((Number(p.dead || 0) > 0) || (W?.snap?.self && Number(W.snap.self.dead || 0) > 0) || NC.P3Fallen?.isOpen?.()) {
        try { NC.P3Fallen?.go?.() || document.querySelector('#p3f-go')?.click() || W.send({ action: 'revive' }); } catch (_) {}
        await sleep(1000);
      }
      if (game.mapId !== 'camp' && NC.Econ?.warp) {
        try { NC.Econ.warp(game, 'camp', { auto: true }); } catch (_) {}
        await sleep(600);
      }
    }
    return { ok: true, mapId: String(game?.mapId || ''), charName: String(p?.name || '') };
  })()`;
}

function buildFinishOriginExpr({ restoreAuthEnabled = true, resumeBot = false } = {}) {
  return `(async () => {
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const NC = window.NC;
    const W = NC?.OnlineWorld;
    const game = NC?.game;
    const p = game?.player;

    window.__ncExternalCharSwitchUntil = 0;
    window.__ncExternalCharSwitchMsg = '';
    try { sessionStorage.removeItem('nc_echo_gold_hold_until'); } catch (_) {}
    if (window.__authConfig && typeof window.__authConfig === 'object') {
      window.__authConfig.enabled = ${restoreAuthEnabled ? 'true' : 'false'};
    }

    if (W && W.ready && p) {
      const deadEnd = Date.now() + 9000;
      while (Date.now() < deadEnd) {
        const isD = Boolean((Number(p.dead || 0) > 0) || (W?.snap?.self && Number(W.snap.self.dead || 0) > 0) || NC.P3Fallen?.isOpen?.() || document.querySelector('#p3f-go:not([disabled])'));
        if (!isD) break;
        try { NC.P3Fallen?.go?.() || document.querySelector('#p3f-go:not([disabled])')?.click() || W.send({ action: 'revive' }); } catch (_) {}
        await sleep(900);
      }
    }

    const shouldResume = ${resumeBot ? 'true' : 'false'};
    if (shouldResume && W && W.ready && p && !window.__isBotRunning && typeof window.startMasterBot === 'function') {
      try { window.startMasterBot('resume'); } catch (_) {}
    } else if (!shouldResume) {
      window.__isBotRunning = false;
    }
    return { ok: true, charName: String(p?.name || ''), resumed: Boolean(shouldResume && window.__isBotRunning) };
  })()`;
}

function createEchoGoldScanService({
  loadProfiles,
  evalProfilePort,
  isProfileWindowOpen,
  ensureProfileInjected = null,
  dataDir,
  sleepFn,
  pollIntervalMs = 750,
  queueSwitchCooldownMs = 4500,
  campTimeoutMs = 120000,
  lobbyTimeoutMs = 120000,
  worldTimeoutMs = 360000
} = {}) {
  const sleep = typeof sleepFn === 'function' ? sleepFn : ((ms) => new Promise(r => setTimeout(r, ms)));
  const stateFile = dataDir ? path.join(dataDir, 'echo_gold_scan_state.json') : '';

  let byProfile = {};
  if (stateFile) {
    try {
      if (fs.existsSync(stateFile)) {
        const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
        if (parsed && typeof parsed === 'object' && parsed.byProfile && typeof parsed.byProfile === 'object') {
          byProfile = parsed.byProfile;
        }
      }
    } catch (_) {
      byProfile = {};
    }
  }

  function persistState() {
    if (!stateFile) return;
    try {
      const dir = path.dirname(stateFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const tmp = `${stateFile}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify({ updatedAt: Date.now(), byProfile }, null, 2), 'utf8');
      fs.renameSync(tmp, stateFile);
    } catch (_) {}
  }

  const runState = {
    active: false,
    cancelled: false,
    startedAt: 0,
    finishedAt: 0,
    concurrency: MAX_CONCURRENCY,
    total: 0,
    completed: 0,
    passedCount: 0,
    foundCount: 0,
    failedCount: 0,
    queue: [],
    activeProfileIds: [],
    activeProgressByProfile: {}
  };

  function setProgress(pid, phaseText) {
    runState.activeProgressByProfile[String(pid)] = {
      profileId: String(pid),
      text: String(phaseText || ''),
      updatedAt: Date.now()
    };
  }

  function updateEntry(pid, patch) {
    const key = String(pid);
    const prev = byProfile[key] && typeof byProfile[key] === 'object' ? byProfile[key] : { profileId: key };
    byProfile[key] = { ...prev, ...patch, profileId: key, updatedAt: Date.now() };
    persistState();
    return byProfile[key];
  }

  function getFreshProfile(pid) {
    const list = typeof loadProfiles === 'function' ? loadProfiles() : [];
    return (Array.isArray(list) ? list : []).find(p => p && String(p.id) === String(pid)) || null;
  }

  async function safeEval(pid, code, timeoutMs = 20000) {
    const prof = getFreshProfile(pid);
    if (!prof || !prof.debugPort) {
      throw new Error('จอถูกปิดหรือไม่มี debugPort');
    }
    const raw = await evalProfilePort(prof.debugPort, code, timeoutMs);
    return unpackEvalResult(raw);
  }

  async function ensureBotScriptReady(pid, maxWaitMs = 18000) {
    if (typeof ensureProfileInjected !== 'function') return true;
    const deadline = Date.now() + Math.max(2000, Number(maxWaitMs) || 18000);
    let lastTriggerAt = 0;
    while (Date.now() < deadline) {
      if (runState.cancelled) return false;
      try {
        const probe = await safeEval(
          pid,
          `({ loaded: Boolean((window.__nightcampBotVersion || window.__pelicanBotVersion) && typeof window.startMasterBot === 'function' && typeof window.__getClientLiveState === 'function'), version: window.__nightcampBotVersion || null })`,
          5000
        );
        if (probe && probe.loaded) return true;
      } catch (_) {}
      if (typeof ensureProfileInjected === 'function' && (Date.now() - lastTriggerAt) >= 6000) {
        lastTriggerAt = Date.now();
        await ensureProfileInjected(pid).catch(() => {});
      }
      await sleep(800);
    }
    return false;
  }

  async function ensureInCampPatiently(pid, label) {
    const deadline = Date.now() + campTimeoutMs;
    while (Date.now() < deadline) {
      if (runState.cancelled) throw new Error('ถูกยกเลิกโดยผู้ใช้');
      try {
        const res = await safeEval(pid, buildGoCampStepExpr(), 15000);
        if (res && res.ok) return res;
        if (res?.state === 'reviving') {
          setProgress(pid, `${label} (กดเกิดอัตโนมัติ...)`);
        } else if (res?.state === 'in_combat') {
          setProgress(pid, `${label} (รอพ้นต่อสู้ ${Math.ceil(Number(res.fightLeft) || 1)} วิ...)`);
        } else if (res?.state === 'warping_camp') {
          setProgress(pid, `${label} (กำลังวาร์ปเข้าค่าย...)`);
        } else if (res?.state === 'walking_coco') {
          setProgress(pid, `${label} (กำลังเดินหาลุงโกโก้...)`);
        }
      } catch (_) {}
      await sleep(Math.min(900, Math.max(pollIntervalMs, 200)));
    }
    throw new Error('รอตัวละครกลับค่ายไปหาลุงโกโก้นานเกินไป');
  }

  async function leaveToLobbyCleanly(pid, label) {
    const deadline = Date.now() + lobbyTimeoutMs;
    let lastLeaveSentAt = 0;
    while (Date.now() < deadline) {
      if (runState.cancelled) throw new Error('ถูกยกเลิก');
      const allowSend = (Date.now() - lastLeaveSentAt) >= 6000;
      try {
        const res = await safeEval(pid, buildStepLeaveWorldExpr(allowSend), 15000);
        if (res && res.ready) return res;
        if (res?.state === 'reviving') {
          setProgress(pid, `${label} (กดเกิดก่อนออกจากโลก...)`);
        } else if (res?.state === 'in_combat') {
          setProgress(pid, `${label} (รอพ้นต่อสู้ ${Math.ceil(Number(res.fightLeft) || 1)} วิ...)`);
        } else if (res?.state === 'leaving_sent') {
          lastLeaveSentAt = Date.now();
          setProgress(pid, `${label} (ส่งคำสั่งออกหน้าเลือกตัวละคร...)`);
        } else {
          setProgress(pid, `${label} (กำลังรอโหลดหน้าเลือกตัวละคร...)`);
        }
      } catch (_) {
        // Page reload/navigation can transiently disconnect CDP briefly — keep waiting patiently!
        setProgress(pid, `${label} (กำลังโหลดหน้าเลือกตัวละคร...)`);
      }
      await sleep(pollIntervalMs);
    }
    throw new Error('หมดเวลารอหน้าเลือกตัวละคร');
  }

  async function waitLobbyReady(pid) {
    const deadline = Date.now() + lobbyTimeoutMs;
    while (Date.now() < deadline) {
      if (runState.cancelled) return { ready: false, cancelled: true, slots: [] };
      try {
        const res = await safeEval(pid, buildPollLobbyExpr(), 6000);
        if (res && res.ready) return res;
      } catch (_) {}
      await sleep(pollIntervalMs);
    }
    return { ready: false, timeout: true, slots: [] };
  }

  async function enterCharAndWaitWorld(pid, slotIdx, expectedName, progressPrefix) {
    const entRes = await safeEval(pid, buildEnterCharSlotExpr(slotIdx, expectedName), 12000);
    if (!entRes || !entRes.ok) {
      return { ok: false, matched: false, reason: entRes?.reason || 'เข้าตัวละครไม่ได้' };
    }

    const deadline = Date.now() + worldTimeoutMs;
    const triedMachineNos = new Set();
    const queuesByNo = {};
    let bestMachineNo = entRes.chosenMachineNo || null;
    let bestQueuePos = Infinity;
    let lastSwitchAt = Date.now();
    let lastReclickAt = Date.now();

    while (Date.now() < deadline) {
      if (runState.cancelled) return { ok: false, matched: false, cancelled: true };
      try {
        const res = await safeEval(pid, buildPollWorldAndQueueExpr(expectedName), 8000);
        if (res && res.matched) {
          return { ok: true, matched: true, charName: res.charName, lv: res.lv };
        }
        if (res) {
          const curNo = Number(res.curMachineNo) || 1;
          const qPos = Number(res.queuePos) || 0;
          if (qPos > 0) {
            queuesByNo[curNo] = qPos;
            triedMachineNos.add(curNo);
            if (qPos < bestQueuePos) {
              bestQueuePos = qPos;
              bestMachineNo = curNo;
            }
            if (qPos > FAST_QUEUE_THRESHOLD && (Date.now() - lastSwitchAt) >= queueSwitchCooldownMs) {
              const machines = Array.isArray(res.machines) ? res.machines : [];
              const nextM = pickBestMachineForScan(machines, triedMachineNos, queuesByNo);
              if (nextM && nextM.no !== curNo) {
                lastSwitchAt = Date.now();
                triedMachineNos.add(nextM.no);
                setProgress(pid, `${progressPrefix} ⚡ เครื่อง ${curNo} คิว ${qPos} ➔ เปลี่ยนไปเครื่อง ${nextM.no} (CH ${nextM.ch[0]}-${nextM.ch[1]})...`);
                await safeEval(pid, buildSwitchQueueMachineExpr(nextM, slotIdx), 8000).catch(() => {});
              } else if (bestMachineNo && bestMachineNo !== curNo && qPos > bestQueuePos + 5) {
                const bestM = normalizeOpenMachinesList(machines).find(m => m.no === bestMachineNo);
                if (bestM) {
                  lastSwitchAt = Date.now();
                  setProgress(pid, `${progressPrefix} ↩️ กลับเครื่อง ${bestM.no} (คิวสั้นสุด ${bestQueuePos})...`);
                  await safeEval(pid, buildSwitchQueueMachineExpr(bestM, slotIdx), 8000).catch(() => {});
                } else {
                  setProgress(pid, `${progressPrefix} ⏳ รอคิวเข้าเกม (คิวที่ ${qPos} · เครื่อง ${curNo})...`);
                }
              } else {
                setProgress(pid, `${progressPrefix} ⏳ รอคิวเข้าเกม (คิวที่ ${qPos} · เครื่อง ${curNo})...`);
              }
            } else {
              setProgress(pid, `${progressPrefix} ⏳ รอคิวเข้าเกม (คิวที่ ${qPos} · เครื่อง ${curNo})...`);
            }
          } else if (res.inLobby && res.playBtnEnabled && (Date.now() - lastReclickAt) >= Math.max(4500, queueSwitchCooldownMs)) {
            lastReclickAt = Date.now();
            setProgress(pid, `${progressPrefix} กำลังกดเข้าเกมอีกครั้ง...`);
            await safeEval(pid, buildEnterCharSlotExpr(slotIdx, expectedName), 10000).catch(() => {});
          }
        }
      } catch (_) {}
      await sleep(pollIntervalMs);
    }
    return { ok: false, matched: false, timeout: true, reason: `รอเข้าตัวละคร "${expectedName}" นานเกินกำหนด` };
  }

  async function processOneProfile(prof) {
    const pid = String(prof.id);
    const profName = String(prof.name || pid);
    let leftWorld = false;
    let origCharName = '';
    let origWasBotRunning = false;
    let origAuthEnabled = true;
    let origLv = 1;
    let serverName = '';
    let vaultChecked = false;
    let vaultSkippedReason = '';
    let vaultFindings = [];
    const checkedAlts = [];

    try {
      setProgress(pid, 'ตรวจสอบสถานะจอ & กดเกิด (ถ้าตายอยู่)...');
      const prep = await safeEval(pid, buildPrepareAndReviveExpr(), 20000);
      if (!prep || !prep.ok) {
        throw new Error(prep?.message || prep?.error || 'ตัวละครไม่อยู่ในโลกหรือยังตายค้าง');
      }
      origCharName = prep.charName;
      origLv = Number(prep.origLv || 1);
      origWasBotRunning = Boolean(prep.wasBotRunning);
      origAuthEnabled = prep.origAuthEnabled !== false;
      serverName = String(prep.serverName || '');

      if (prep.startedInLobby) {
        setProgress(pid, `จออยู่หน้าเลือกตัวละคร -> กำลังเข้า "${origCharName}" (เลือก CH ว่าง)...`);
        if (prep.isQueued) {
          await safeEval(pid, buildCancelQueueExpr(), 6000).catch(() => {});
          await sleep(600);
        }
        const entOrig = await enterCharAndWaitWorld(pid, prep.origSlot || 0, origCharName, `เข้าตัว "${origCharName}"`);
        if (!entOrig.matched) {
          throw new Error(entOrig.reason || `เข้าตัวละคร "${origCharName}" ไม่สำเร็จ`);
        }
      }

      if (runState.cancelled) throw new Error('ถูกยกเลิกโดยผู้ใช้');

      // Step 2: Patiently wait/revive/warp to camp & Coco and inspect Shared Vault
      await ensureInCampPatiently(pid, `พากลับค่ายไปเช็คคลังร่วม (${origCharName})`);
      if (runState.cancelled) throw new Error('ถูกยกเลิกโดยผู้ใช้');

      setProgress(pid, 'กำลังเปิดตรวจรูนก้อง/กัดกร่อนทองในคลังร่วม...');
      const vRes = await safeEval(pid, buildScanVaultEchoGoldExpr(), 15000);
      vaultChecked = Boolean(vRes && vRes.ok && !vRes.skipped);
      vaultSkippedReason = vRes && vRes.skipped ? String(vRes.message || vRes.reason || '') : '';
      vaultFindings = Array.isArray(vRes?.findings) ? vRes.findings : [];

      if (runState.cancelled) throw new Error('ถูกยกเลิกโดยผู้ใช้');

      // Step 3: Check cachedLobbySlots first — if account already knows it has NO eligible Lv>1 alts, skip leaving world!
      const cachedSlots = Array.isArray(prep.cachedSlots) ? prep.cachedSlots : [];
      const cachedHasOrig = cachedSlots.some(s => s && !s.empty && String(s.name || '').trim().toLowerCase() === origCharName.toLowerCase());
      const cachedAltSlots = filterEligibleAltSlots(cachedSlots, origCharName);

      if (cachedHasOrig && cachedAltSlots.length === 0) {
        setProgress(pid, 'ไม่มีตัวรอง Lv>1 · สรุปผลและคืนสถานะบอท...');
      } else {
        setProgress(pid, 'กำลังรอออกไปหน้าเลือกตัวละคร...');
        const lobby = await leaveToLobbyCleanly(pid, 'ออกหน้าเลือกตัวละคร');
        leftWorld = true;
        await ensureBotScriptReady(pid, 18000).catch(() => {});

        const altSlots = filterEligibleAltSlots(lobby.slots, origCharName);

        // Step 4: Check each eligible alt character (Lv > 1)
        for (let i = 0; i < altSlots.length; i++) {
          const alt = altSlots[i];
          if (runState.cancelled) break;

          const stepLabel = `ตัวรอง ${i + 1}/${altSlots.length}: ${alt.name} (Lv.${alt.lv})`;
          setProgress(pid, `กำลังเข้า ${stepLabel}...`);
          const wReady = await enterCharAndWaitWorld(pid, alt.slot, alt.name, stepLabel);
          if (!wReady.matched) {
            if (wReady.cancelled) break;
            checkedAlts.push({ slot: alt.slot, name: alt.name, lv: alt.lv, skipped: true, reason: wReady.reason || 'เข้าไม่ได้', findings: [] });
            continue;
          }

          setProgress(pid, `กำลังตรวจรูนในตัว ${alt.name} (Lv.${alt.lv})...`);
          const altScan = await safeEval(pid, buildReviveAndScanCharEchoGoldExpr(), 25000);
          const altFindings = Array.isArray(altScan?.findings) ? altScan.findings : [];
          checkedAlts.push({
            slot: alt.slot,
            name: alt.name,
            lv: Number(altScan?.lv || alt.lv),
            revivedCount: Number(altScan?.revivedCount || 0),
            findings: altFindings
          });

          if (altFindings.length > 0) {
            await safeEval(pid, buildHoldOnCampExpr(), 15000).catch(() => {});
            const allFindings = [...vaultFindings, ...altFindings];
            const firstHit = altFindings[0];
            updateEntry(pid, {
              profileName: profName,
              serverName,
              status: 'found_hold',
              passed: false,
              lastRunAt: Date.now(),
              origCharName,
              origLv,
              origWasBotRunning,
              origAuthEnabled,
              heldCharName: alt.name,
              heldLocation: 'alt',
              vaultChecked,
              vaultSkippedReason,
              checkedAlts,
              findings: allFindings,
              message: `🌟 พบ ${firstHit.name} (ทอง ${firstHit.pctText})${allFindings.length > 1 ? ` +${allFindings.length - 1} ชิ้น` : ''} บนตัวรอง "${alt.name}" — หยุดจอไว้ให้แล้ว!`
            });
            runState.foundCount++;
            return;
          }

          setProgress(pid, `ไม่พบใน ${alt.name} · กลับหน้าเลือกตัวละคร...`);
          await leaveToLobbyCleanly(pid, `ออกจาก ${alt.name}`);
        }
      }

      // Step 5: Restore original character (only reached if no alt triggered hold)
      if (leftWorld) {
        setProgress(pid, `กำลังสลับกลับตัวละครเดิม "${origCharName}"...`);
        const lobbyNow = await waitLobbyReady(pid);
        const origSlotObj = (lobbyNow?.slots || []).find(s => s && !s.empty && String(s.name || '').trim().toLowerCase() === origCharName.toLowerCase());
        const targetSlot = origSlotObj ? origSlotObj.slot : 0;
        const backOk = await enterCharAndWaitWorld(pid, targetSlot, origCharName, `กลับตัวเดิม "${origCharName}"`);
        if (!backOk.matched) {
          throw new Error(backOk.reason || `สลับกลับตัวละครเดิม "${origCharName}" ไม่สำเร็จ`);
        }
      }

      if (vaultFindings.length > 0 && !runState.cancelled) {
        await ensureBotScriptReady(pid, 18000).catch(() => {});
        await safeEval(pid, buildFinishOriginExpr({ restoreAuthEnabled: origAuthEnabled, resumeBot: false }), 15000);
        const firstHit = vaultFindings[0];
        updateEntry(pid, {
          profileName: profName,
          serverName,
          status: 'found_hold',
          passed: false,
          lastRunAt: Date.now(),
          origCharName,
          origLv,
          origWasBotRunning,
          origAuthEnabled,
          heldCharName: origCharName,
          heldLocation: 'vault',
          vaultChecked,
          vaultSkippedReason,
          checkedAlts,
          findings: vaultFindings,
          message: `🌟 พบ ${firstHit.name} (ทอง ${firstHit.pctText}) ในคลังร่วมไอดี (${vaultFindings.length} ชิ้น) — หยุดจอรอหยิบแล้ว!`
        });
        runState.foundCount++;
        return;
      }

      const wasCancelled = Boolean(runState.cancelled);
      await ensureBotScriptReady(pid, 18000).catch(() => {});
      await safeEval(pid, buildFinishOriginExpr({ restoreAuthEnabled: origAuthEnabled, resumeBot: origWasBotRunning }), 15000);

      if (wasCancelled) {
        updateEntry(pid, {
          profileName: profName,
          serverName,
          status: 'cancelled',
          passed: false,
          lastRunAt: Date.now(),
          origCharName,
          origLv,
          heldCharName: '',
          heldLocation: '',
          vaultChecked,
          vaultSkippedReason,
          checkedAlts,
          findings: [],
          message: '⏹️ ยกเลิกการเช็คระหว่างทาง (กลับตัวเดิมแล้ว)'
        });
        return;
      }

      updateEntry(pid, {
        profileName: profName,
        serverName,
        status: 'pass',
        passed: true,
        passedAt: Date.now(),
        lastRunAt: Date.now(),
        origCharName,
        origLv,
        origWasBotRunning,
        origAuthEnabled,
        heldCharName: '',
        heldLocation: '',
        vaultChecked,
        vaultSkippedReason,
        checkedAlts,
        findings: [],
        message: `✅ Pass · เช็คคลังร่วม${vaultSkippedReason ? ' (ข้าม)' : ''} + ${checkedAlts.length} ตัวรอง (Lv>1) ไม่พบรูนก้อง/กัดกร่อนทอง`
      });
      runState.passedCount++;
    } catch (err) {
      try {
        if (origWasBotRunning) {
          await ensureBotScriptReady(pid, 18000).catch(() => {});
        }
        await safeEval(pid, `(async () => {
          window.__ncExternalCharSwitchUntil = 0;
          try { sessionStorage.removeItem('nc_echo_gold_hold_until'); } catch (_) {}
          if (window.__authConfig && typeof window.__authConfig === 'object') {
            window.__authConfig.enabled = ${origAuthEnabled ? 'true' : 'false'};
          }
          if (window.NC?.OnlineWorld?.ready && window.NC?.game?.player) {
            const curNm = String(window.NC.game.player.name || '').trim().toLowerCase();
            if (${origWasBotRunning ? 'true' : 'false'} && curNm === ${JSON.stringify(origCharName.toLowerCase())} && typeof window.startMasterBot === 'function' && !window.__isBotRunning) {
              window.startMasterBot('resume');
            }
          }
        })()`, 6000).catch(() => {});
      } catch (_) {}

      updateEntry(pid, {
        profileName: profName,
        serverName,
        status: 'error',
        passed: false,
        lastRunAt: Date.now(),
        origCharName,
        origLv,
        heldCharName: '',
        heldLocation: '',
        vaultChecked,
        vaultSkippedReason,
        checkedAlts,
        findings: vaultFindings,
        message: `⚠️ ${err?.message || 'เกิดข้อผิดพลาดระหว่างเช็ค'}`
      });
      runState.failedCount++;
    } finally {
      runState.completed++;
      runState.activeProfileIds = runState.activeProfileIds.filter(id => id !== pid);
      delete runState.activeProgressByProfile[pid];
    }
  }

  async function runWorkerLoop() {
    while (runState.queue.length > 0 && !runState.cancelled) {
      const nextProf = runState.queue.shift();
      if (!nextProf) break;
      const pid = String(nextProf.id);
      runState.activeProfileIds.push(pid);
      await processOneProfile(nextProf);
    }
  }

  function startScan(profileIds) {
    if (runState.active) {
      return { success: false, error: 'กำลังเช็ครูนก้องทองอยู่แล้ว กรุณารอสักครู่หรือกดยกเลิกก่อน' };
    }
    const wantIds = Array.from(new Set((Array.isArray(profileIds) ? profileIds : []).map(x => String(x || '').trim()).filter(Boolean)));
    if (wantIds.length === 0) {
      return { success: false, error: 'กรุณาเลือกอย่างน้อย 1 จอที่ต้องการเช็ค' };
    }
    const profiles = typeof loadProfiles === 'function' ? loadProfiles() : [];
    const byId = new Map((Array.isArray(profiles) ? profiles : []).map(p => [String(p.id), p]));
    const selected = [];
    for (const id of wantIds) {
      const p = byId.get(id);
      if (!p || !p.debugPort) continue;
      if (typeof isProfileWindowOpen === 'function' && !isProfileWindowOpen(id)) continue;
      selected.push(p);
    }
    if (selected.length === 0) {
      return { success: false, error: 'ไม่พบจอออนไลน์ที่พร้อมเช็คในรายการที่เลือก' };
    }

    runState.active = true;
    runState.cancelled = false;
    runState.startedAt = Date.now();
    runState.finishedAt = 0;
    runState.total = selected.length;
    runState.completed = 0;
    runState.passedCount = 0;
    runState.foundCount = 0;
    runState.failedCount = 0;
    runState.queue = selected.slice();
    runState.activeProfileIds = [];
    runState.activeProgressByProfile = {};

    const workerCount = Math.min(MAX_CONCURRENCY, selected.length);
    Promise.all(Array.from({ length: workerCount }, () => runWorkerLoop()))
      .catch(() => {})
      .finally(() => {
        runState.active = false;
        runState.finishedAt = Date.now();
        runState.queue = [];
        runState.activeProfileIds = [];
        runState.activeProgressByProfile = {};
      });

    return { success: true, status: getStatus() };
  }

  function cancelScan() {
    if (!runState.active) return getStatus();
    runState.cancelled = true;
    runState.queue = [];
    return getStatus();
  }

  async function resolveProfile({ profileId, action } = {}) {
    const act = String(action || 'mark_pass').trim();
    if (act === 'reset_all_pass') {
      byProfile = {};
      persistState();
      return { success: true, status: getStatus() };
    }
    const pid = String(profileId || '').trim();
    if (!pid) return { success: false, error: 'missing profileId' };

    if (act === 'reset_pass') {
      delete byProfile[pid];
      persistState();
      return { success: true, status: getStatus() };
    }

    const existing = byProfile[pid] || {};
    if (act === 'return_origin_and_pass') {
      const prof = getFreshProfile(pid);
      if (prof && prof.debugPort && existing.origCharName) {
        try {
          const curWorld = await safeEval(pid, buildPollWorldAndQueueExpr(''), 6000);
          const curName = String(curWorld?.charName || '').trim();
          if (!curWorld?.ready || (curName && curName.toLowerCase() !== String(existing.origCharName).trim().toLowerCase())) {
            let lobbyNow;
            if (curWorld?.ready) {
              lobbyNow = await leaveToLobbyCleanly(pid, 'กลับหน้าเลือกตัวละคร');
            } else {
              lobbyNow = await waitLobbyReady(pid);
            }
            const origSlotObj = (lobbyNow.slots || []).find(s => s && !s.empty && String(s.name || '').trim().toLowerCase() === String(existing.origCharName).trim().toLowerCase());
            if (origSlotObj) {
              await enterCharAndWaitWorld(pid, origSlotObj.slot, existing.origCharName, `กลับตัวเดิม "${existing.origCharName}"`);
            }
          }
          await ensureBotScriptReady(pid, 18000).catch(() => {});
          await safeEval(pid, buildFinishOriginExpr({
            restoreAuthEnabled: existing.origAuthEnabled !== false,
            resumeBot: Boolean(existing.origWasBotRunning)
          }), 15000);
        } catch (err) {
          return { success: false, error: err?.message || 'กลับตัวเดิมไม่สำเร็จ', status: getStatus() };
        }
      }
      updateEntry(pid, {
        status: 'pass',
        passed: true,
        passedAt: Date.now(),
        heldCharName: '',
        heldLocation: '',
        message: '✅ กลับตัวเดิม & มาร์ค Pass แล้ว'
      });
      return { success: true, status: getStatus() };
    }

    const prof = getFreshProfile(pid);
    if (prof && prof.debugPort) {
      await safeEval(pid, `(() => {
        window.__ncExternalCharSwitchUntil = 0;
        try { sessionStorage.removeItem('nc_echo_gold_hold_until'); } catch (_) {}
        if (window.__authConfig && typeof window.__authConfig === 'object') {
          window.__authConfig.enabled = ${existing.origAuthEnabled !== false ? 'true' : 'false'};
        }
      })()`, 5000).catch(() => {});
    }
    updateEntry(pid, {
      status: 'pass',
      passed: true,
      passedAt: Date.now(),
      heldCharName: '',
      heldLocation: '',
      message: '✅ มาร์ค Pass แล้ว'
    });
    return { success: true, status: getStatus() };
  }

  function getStatus() {
    return {
      active: runState.active,
      cancelled: runState.cancelled,
      startedAt: runState.startedAt,
      finishedAt: runState.finishedAt,
      concurrency: runState.concurrency,
      total: runState.total,
      completed: runState.completed,
      passedCount: runState.passedCount,
      foundCount: runState.foundCount,
      failedCount: runState.failedCount,
      remainingQueueIds: runState.queue.map(p => String(p.id)),
      activeProfileIds: runState.activeProfileIds.slice(),
      activeProgressByProfile: Object.assign({}, runState.activeProgressByProfile),
      byProfile: Object.assign({}, byProfile)
    };
  }

  return {
    startScan,
    cancelScan,
    resolveProfile,
    getStatus
  };
}

module.exports = {
  MAX_CONCURRENCY,
  isEchoGoldRune,
  isTargetGoldRune,
  filterEligibleAltSlots,
  pickBestMachineForScan,
  unpackEvalResult,
  createEchoGoldScanService
};
