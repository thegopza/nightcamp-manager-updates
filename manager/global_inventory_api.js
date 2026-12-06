// manager/global_inventory_api.js — Global Multi-Screen Inventory API for Nightcamp Manager
'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_CACHE_FILE = path.join(__dirname, 'data', 'global_inventory_cache.json');

const CATEGORY_DEFS = [
  { key: 'all', label: 'ทั้งหมด', icon: '📦' },
  { key: 'weapon', label: 'อาวุธ', icon: '⚔️' },
  { key: 'armor', label: 'ชุดเกราะ', icon: '🛡️' },
  { key: 'acc', label: 'ประดับ', icon: '💍' },
  { key: 'fashion', label: 'แฟชั่น', icon: '✨' },
  { key: 'potion', label: 'ยา/กล่อง', icon: '🧪' },
  { key: 'card', label: 'การ์ด', icon: '🃏' },
  { key: 'rune', label: 'รูน', icon: '💎' },
  { key: 'mat', label: 'วัตถุดิบ', icon: '🪨' }
];

function classifyNightcampItemCategory({ kind = 'mat', id = '', slot = '', itemMeta = null, name = '' } = {}) {
  const k = String(kind || '').toLowerCase();
  const rawId = String(id || '').trim();
  const sl = String(slot || '').toLowerCase();
  const meta = (itemMeta && typeof itemMeta === 'object') ? itemMeta : {};
  const metaKind = String(meta.kind || '').toLowerCase();
  const metaKindTh = String(meta.kindTh || '');
  const metaRarity = String(meta.rarity || '').toLowerCase();
  const dispName = String(name || meta.name || rawId);

  if (k === 'gear') {
    if (sl === 'weapon' || sl === 'shield' || sl === 'offhand') return 'weapon';
    if (sl === 'acc' || sl === 'acc1' || sl === 'acc2') return 'acc';
    if (sl === 'fhat' || sl === 'frobe' || metaRarity === 'fashion' || meta.isFashion) return 'fashion';
    return 'armor';
  }
  if (k === 'rune' || k === 'rune_pouch') return 'rune';
  if (k === 'builtin_potion' || k === 'potion') return 'potion';

  if (metaRarity === 'fashion' || /^lk_/i.test(rawId) || metaKindTh === 'หาง' || metaKindTh === 'แฟชั่น') {
    return 'fashion';
  }
  if (/^bl_card_|^card_|^mc_/i.test(rawId) || metaKind === 'card' || metaKindTh === 'การ์ดวิชา' || /การ์ด/.test(dispName)) {
    return 'card';
  }
  if (/^bl_rune_/i.test(rawId) || metaKind === 'rune' || metaKindTh === 'รูน') {
    return 'rune';
  }
  if (
    rawId === 'bl_runebox' ||
    /^(box_|pk_|wb_|mb_|fd_|gx_|bp_|th_|ap_|tk_|bl_oil_|bl_ammo_)/i.test(rawId) ||
    (/^si_/i.test(rawId) && metaKind !== 'guild') ||
    ['food', 'box', 'potion', 'consumable', 'boost'].includes(metaKind) ||
    metaKindTh === 'กล่องสุ่ม' ||
    Boolean(meta.food) ||
    /กล่อง/.test(dispName)
  ) {
    return 'potion';
  }
  return 'mat';
}

function loadInventoryCache(cacheFile = DEFAULT_CACHE_FILE) {
  try {
    if (fs.existsSync(cacheFile)) {
      const parsed = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (parsed && typeof parsed === 'object' && parsed.profiles && typeof parsed.profiles === 'object') {
        return {
          version: Number(parsed.version) || 1,
          updatedAt: Number(parsed.updatedAt) || 0,
          profiles: parsed.profiles
        };
      }
    }
  } catch (_) {}
  return { version: 1, updatedAt: 0, profiles: {} };
}

function saveInventoryCache(cacheObj, cacheFile = DEFAULT_CACHE_FILE) {
  try {
    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    const tmpFile = `${cacheFile}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(cacheObj), 'utf8');
    fs.renameSync(tmpFile, cacheFile);
    return true;
  } catch (_) {
    return false;
  }
}

async function runWithConcurrency(items, limit, worker) {
  const list = Array.isArray(items) ? items : [];
  const concurrency = Math.max(1, Math.min(Number(limit) || 6, list.length || 1));
  const results = new Array(list.length);
  let cursor = 0;
  async function next() {
    while (cursor < list.length) {
      const idx = cursor++;
      results[idx] = await worker(list[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => next()));
  return results;
}

function buildGlobalInventoryScanCode() {
  return `(() => {
    const NC = window.NC;
    const game = NC?.game;
    const p = game?.player;
    if (!NC || !game || !p) {
      return { ok: false, inWorld: false, error: 'ตัวละครยังไม่เข้าสู่โลกเกม' };
    }
    const inWorld = Boolean(
      NC.Online?.inWorld ||
      (typeof window.isEnteredWorld === 'function' ? window.isEnteredWorld() : Boolean(p.name || p.lv))
    );
    if (!inWorld) {
      return { ok: false, inWorld: false, error: 'อยู่หน้าเลือกตัวละครหรือยังไม่ได้เข้าโลกเกม' };
    }

    const G = NC.GEAR || {};
    const BD = NC.Bound || null;
    const FT = NC.FreeTrade || {};
    const RP = NC.RunePouch || null;
    const cmMed = (typeof NC.CMarket?.state === 'function' ? NC.CMarket.state()?.med : null) || {};
    const OPT = NC.GEAROPT?.OPT || {};
    const STAT_TH = { str: 'STR', agi: 'AGI', vit: 'VIT', int: 'INT', dex: 'DEX', luk: 'LUK' };

    const resolveSrv = () => {
      try {
        const origin = String(NC.Online?.origin || '').replace(/\\/+$/, '').toLowerCase();
        const dyn = Array.isArray(NC.ServerSelect?.list) ? NC.ServerSelect.list : [];
        const hit = origin ? dyn.find(s => String(s?.url || '').replace(/\\/+$/, '').toLowerCase() === origin) : null;
        if (hit?.name) return String(hit.name).trim();
        const rawSrv = NC.Online?.server?.name || NC.Online?.serverName || window.__authConfig?.serverName || '';
        if (rawSrv) return String(rawSrv).trim();
        const domTxt = (document.querySelector('#sq [data-f="srvn"]')?.textContent || '').replace(/^เซิร์ฟเวอร์\\s*:\\s*/i, '').trim();
        if (domTxt && !/cloudfront\\.net/i.test(domTxt)) return domTxt;
      } catch (_) {}
      return String(window.__authConfig?.serverName || '').trim();
    };

    const resolveIcon = (id, kind) => {
      try {
        if (kind === 'gear' && typeof NC.itemIconURL === 'function') {
          const u = NC.itemIconURL(id, 44);
          if (u) return String(u);
        }
        if (typeof NC.matIcon === 'function') {
          const m = NC.matIcon(id);
          if (typeof m === 'string' && m.trim()) {
            const raw = (typeof NC.casOf === 'function') ? NC.casOf(m.trim()) : m.trim();
            return raw;
          }
          if (m && typeof m.src === 'string' && m.src) return m.src;
        }
        if (typeof NC.itemIconURL === 'function') {
          const u2 = NC.itemIconURL(id, 40);
          if (u2) return String(u2);
        }
        if (NC.ASSET_MANIFEST?.[id]?.src) {
          const s = String(NC.ASSET_MANIFEST[id].src);
          return (typeof NC.casOf === 'function') ? NC.casOf(s) : s;
        }
        if (NC.PackItems?.ITEMS?.[id]?.pic) {
          const s2 = String(NC.PackItems.ITEMS[id].pic);
          return (typeof NC.casOf === 'function') ? NC.casOf(s2) : s2;
        }
        if (typeof NC.BL?.icon === 'function' && /^bl_/.test(String(id))) {
          const s3 = String(NC.BL.icon(String(id).replace(/_\\d+$/, '')) || '');
          if (s3) return (typeof NC.casOf === 'function') ? NC.casOf(s3) : s3;
        }
      } catch (_) {}
      return '';
    };

    const absolutizeUrl = (u) => {
      if (!u) return '';
      if (/^(https?:|data:|blob:)/i.test(u)) return u;
      try {
        return new URL(u, window.location.origin).href;
      } catch (_) {
        return u;
      }
    };

    const resolveMarketKey = (kindHint, rawId) => {
      const raw = String(rawId || '').trim();
      if (!raw) return '';
      if (/^(item|mat|pot|rune):/.test(raw)) return raw;
      const k = String(kindHint || '').toLowerCase();
      if (k === 'rune' || /^bl_rune_/.test(raw)) return 'rune:' + raw;
      if (k === 'pot' || k === 'potion' || ['red', 'red_m', 'red_l', 'blue', 'blue_m', 'blue_l'].includes(raw)) return 'pot:' + raw;
      const itDef = NC.ITEMS?.[raw];
      if (k === 'item' || itDef) {
        if (itDef && itDef.slot === 'glasses') return 'mat:fc_' + raw;
        return 'item:' + raw;
      }
      return 'mat:' + raw;
    };

    const getKnownPrice = (mk, fallbackRef = 0) => {
      if (!mk) return Math.max(0, Number(fallbackRef) || 0);
      try {
        const uiC = (typeof window.__getCachedNightcampMarketPrice === 'function')
          ? window.__getCachedNightcampMarketPrice('', mk)
          : null;
        if (uiC) {
          const pVal = Number(uiC.last || uiC.median7d || uiC.avg24h || uiC.avg1h || 0);
          if (pVal > 0) return Math.round(pVal);
        }
      } catch (_) {}
      const rec = cmMed[mk];
      if (rec) {
        const pVal = Number(rec.median || rec.last || rec.med7d || rec.avg24h || 0);
        if (pVal > 0) return Math.round(pVal);
      }
      return Math.max(0, Math.round(Number(fallbackRef) || 0));
    };

    const formatGearOpts = (c) => {
      if (!c || !Array.isArray(c.rows)) return [];
      const out = [];
      for (const r of c.rows) {
        if (!r || !r.k) continue;
        const def = OPT[r.k] || {};
        let lbl = def.th || r.k;
        if (r.k === 'stat' && r.sub) lbl = STAT_TH[r.sub] || String(r.sub).toUpperCase();
        else if (r.sub) lbl = lbl + ' (' + r.sub + ')';
        const isPct = !['stat', 'atk', 'matk', 'def', 'mdef', 'hp', 'sp', 'hit', 'flee'].includes(r.k);
        out.push(lbl + ' +' + r.v + (isPct ? '%' : ''));
      }
      return out;
    };

    const classifyCat = (kind, rawId, slot, itMeta, nm) => {
      const k = String(kind || '').toLowerCase();
      const id = String(rawId || '');
      const sl = String(slot || '').toLowerCase();
      const meta = itMeta || {};
      const mk = String(meta.kind || '').toLowerCase();
      const mkTh = String(meta.kindTh || '');
      const mr = String(meta.rarity || '').toLowerCase();
      if (k === 'gear') {
        if (sl === 'weapon' || sl === 'shield' || sl === 'offhand') return 'weapon';
        if (sl === 'acc' || sl === 'acc1' || sl === 'acc2') return 'acc';
        if (sl === 'fhat' || sl === 'frobe' || mr === 'fashion' || meta.isFashion) return 'fashion';
        return 'armor';
      }
      if (k === 'rune') return 'rune';
      if (k === 'potion') return 'potion';
      if (mr === 'fashion' || /^lk_/i.test(id) || mkTh === 'หาง' || mkTh === 'แฟชั่น') return 'fashion';
      if (/^bl_card_|^card_|^mc_/i.test(id) || mk === 'card' || mkTh === 'การ์ดวิชา' || /การ์ด/.test(nm || '')) return 'card';
      if (/^bl_rune_/i.test(id) || mk === 'rune' || mkTh === 'รูน') return 'rune';
      if (
        id === 'bl_runebox' ||
        /^(box_|pk_|wb_|mb_|fd_|gx_|bp_|th_|ap_|tk_|bl_oil_|bl_ammo_)/i.test(id) ||
        (/^si_/i.test(id) && mk !== 'guild') ||
        ['food', 'box', 'potion', 'consumable', 'boost'].includes(mk) ||
        mkTh === 'กล่องสุ่ม' ||
        Boolean(meta.food) ||
        /กล่อง/.test(nm || '')
      ) return 'potion';
      return 'mat';
    };

    const items = [];
    const wornUids = new Set();
    const EQUIP_SLOTS = ['weapon', 'shield', 'hat', 'glasses', 'top', 'pants', 'cape', 'robe', 'acc1', 'acc2', 'fhat', 'frobe'];

    const pushGearCopy = (c, source, wornSlotKey) => {
      if (!c || !c.id) return;
      const it = NC.ITEMS?.[c.id] || {};
      const baseName = String(it.name || c.id);
      const dispName = (typeof NC.copyName === 'function')
        ? String(NC.copyName(c))
        : (String(c.sh ? '✦ ' : '') + baseName + (c.ref ? ' +' + c.ref : ''));
      const slot = String(it.slot || wornSlotKey || '');
      const locked = Boolean(
        (typeof NC.GearKeep?.kept === 'function' && NC.GearKeep.kept(c)) ||
        (typeof G.kept === 'function' && G.kept(c)) ||
        (typeof NC.invLocked === 'function' && c.u && NC.invLocked(c.u))
      );
      const bound = Boolean(c.bd || (NC.isKitPiece && NC.isKitPiece(c.id)) || (NC.isHeroBound && NC.isHeroBound(c.id)));
      const tradable = !bound && !locked && source !== 'equipped';
      const mk = resolveMarketKey('item', c.id);
      const refPrice = (typeof FT.refOf === 'function') ? (Number(FT.refOf('item', c.id, c)) || 0) : 0;
      const unitPrice = bound ? 0 : getKnownPrice(mk, refPrice);
      items.push({
        uid: c.u ? String(c.u) : '',
        id: String(c.id),
        source,
        wornSlot: wornSlotKey || '',
        kind: 'gear',
        category: classifyCat('gear', c.id, slot, it, dispName),
        name: dispName,
        baseName,
        rarity: String(it.rarity || 'common').toLowerCase(),
        qty: 1,
        freeQty: bound ? 0 : 1,
        boundQty: bound ? 1 : 0,
        locked,
        bound,
        tradable,
        refine: Number(c.ref) || 0,
        grade: Number(c.g) || 0,
        starshine: Boolean(c.sh),
        slot,
        options: formatGearOpts(c),
        desc: String(it.abilText || it.desc || ''),
        icon: absolutizeUrl(resolveIcon(c.id, 'gear')),
        marketKey: mk,
        unitPrice,
        npcPrice: Number(it.price || 0)
      });
    };

    // 1. Equipped Gear
    try {
      for (const sk of EQUIP_SLOTS) {
        let copy = (typeof G.wornIn === 'function') ? G.wornIn(p, sk) : null;
        const rawId = p.equip?.[sk];
        if (!copy && rawId && NC.ITEMS?.[rawId]) {
          copy = { u: 0, id: rawId, ref: 0, sh: 0, g: 0, rows: [] };
        }
        if (copy) {
          if (copy.u) wornUids.add(Number(copy.u));
          pushGearCopy(copy, 'equipped', sk);
        }
      }
    } catch (_) {}

    // 2. Bag Gear
    try {
      const rawBag = (typeof G.bag === 'function' ? G.bag(p) : p.bag) || [];
      for (const c of rawBag) {
        if (!c || !c.id) continue;
        if (c.u && wornUids.has(Number(c.u))) continue;
        pushGearCopy(c, 'bag', '');
      }
    } catch (_) {}

    // 3. Built-in Potions in Bag
    try {
      const pots = [
        { id: 'red', f: 'potions', nm: 'ยาแดงขวดเล็ก' },
        { id: 'red_m', f: 'potionsM', nm: 'ยาแดงขวดกลาง' },
        { id: 'red_l', f: 'potionsL', nm: 'ยาแดงขวดใหญ่' },
        { id: 'blue', f: 'spPotions', nm: 'ยาฟ้าขวดเล็ก' },
        { id: 'blue_m', f: 'spPotionsM', nm: 'ยาฟ้าขวดกลาง' },
        { id: 'blue_l', f: 'spPotionsL', nm: 'ยาฟ้าขวดใหญ่' }
      ];
      for (const bp of pots) {
        const qty = Math.max(0, Number(p[bp.f] || 0) | 0);
        if (qty <= 0) continue;
        const it = NC.ITEMS?.[bp.id] || NC.MATERIALS?.[bp.id] || {};
        const nm = String(it.name || bp.nm);
        const mk = resolveMarketKey('pot', bp.id);
        const refP = (typeof FT.refOf === 'function') ? (Number(FT.refOf('pot', bp.id)) || 0) : Number(it.price || 0);
        items.push({
          uid: '',
          id: bp.id,
          source: 'bag',
          kind: 'builtin_potion',
          category: 'potion',
          name: nm,
          baseName: nm,
          rarity: String(it.rarity || 'common').toLowerCase(),
          qty,
          freeQty: qty,
          boundQty: 0,
          locked: false,
          bound: false,
          tradable: true,
          desc: String(it.desc || ''),
          icon: absolutizeUrl(resolveIcon(bp.id, 'mat')),
          marketKey: mk,
          unitPrice: getKnownPrice(mk, refP),
          npcPrice: Number(it.price || 0)
        });
      }
    } catch (_) {}

    // 4. Bag Mats, Cards, Boxes, Food, Fashion
    const hasRP = Boolean(RP && typeof RP.list === 'function');
    try {
      for (const [mid, rawQ] of Object.entries(p.mats || {})) {
        const qty = Math.max(0, Number(rawQ) || 0);
        if (qty <= 0) continue;
        const isRuneBox = mid === 'bl_runebox' || mid === (NC.RuneBox?.ID || 'bl_runebox');
        const isRuneMat = !isRuneBox && Boolean((typeof NC.BL?.isRune === 'function' && NC.BL.isRune(mid)) || /^bl_rune_/.test(mid));
        if (isRuneMat && hasRP) continue;
        const it = NC.MATERIALS?.[mid] || NC.ITEMS?.[mid] || {};
        const nm = String(it.name || mid);
        const locked = Boolean(typeof NC.invLocked === 'function' && NC.invLocked(mid));
        const unit = 'mat:' + mid;
        const freeQty = (BD && typeof BD.free === 'function') ? Math.max(0, Math.min(qty, BD.free(p, unit) | 0)) : qty;
        const boundQty = Math.max(0, qty - freeQty);
        const cat = classifyCat('mat', mid, '', it, nm);
        const mk = resolveMarketKey(isRuneMat ? 'rune' : 'mat', mid);
        const refP = (typeof FT.refOf === 'function') ? (Number(FT.refOf(isRuneMat ? 'rune' : 'mat', mid)) || 0) : 0;
        items.push({
          uid: '',
          id: mid,
          source: 'bag',
          kind: 'mat',
          category: cat,
          name: nm,
          baseName: nm,
          rarity: String(it.rarity || (cat === 'card' || cat === 'rune' ? 'epic' : (it.rare ? 'rare' : 'common'))).toLowerCase(),
          qty,
          freeQty,
          boundQty,
          locked,
          bound: freeQty <= 0,
          tradable: freeQty > 0 && !locked,
          desc: String(it.abilText || it.desc || it.line || ''),
          icon: absolutizeUrl(resolveIcon(mid, 'mat')),
          marketKey: mk,
          unitPrice: freeQty > 0 ? getKnownPrice(mk, refP) : 0,
          npcPrice: Number(it.sell || it.price || 0)
        });
      }
    } catch (_) {}

    // 5. Rolled Runes in Online RunePouch
    try {
      const pouchList = hasRP ? (RP.list() || []) : [];
      for (const r of pouchList) {
        if (!r || !r.id || !r.kind) continue;
        const tier = Math.max(1, Number(r.tier) || 1);
        const kindId = 'bl_rune_' + r.kind;
        const mkId = kindId + '_' + tier;
        const baseName = String((typeof RP.name === 'function' ? RP.name(r) : '') || NC.BL?.RUNES?.[r.kind]?.n || r.kind);
        const dispName = String((typeof RP.nameQ === 'function' ? RP.nameQ(r) : '') || baseName);
        const grade = typeof RP.grade === 'function' ? String(RP.grade(r) || '') : '';
        const rarity = grade === 'gold' ? 'legendary' : (grade === 'plain' ? 'epic' : 'rare');
        const locked = Boolean(r.lk || (typeof NC.invLocked === 'function' && NC.invLocked('r:' + r.id)));
        const bound = Boolean(r.bd);
        const mk = 'rune:' + mkId;
        const refP = (typeof FT.refOf === 'function') ? (Number(FT.refOf('rune', mkId)) || 0) : 0;
        const words = typeof RP.words === 'function' ? String(RP.words(r) || '') : '';
        const fits = typeof RP.fitsWords === 'function' ? String(RP.fitsWords(r) || '') : '';
        items.push({
          uid: String(r.id),
          id: 'r:' + r.id,
          source: 'bag',
          kind: 'rune',
          category: 'rune',
          name: dispName,
          baseName,
          rarity,
          tier,
          grade,
          qty: 1,
          freeQty: bound ? 0 : 1,
          boundQty: bound ? 1 : 0,
          locked,
          bound,
          tradable: !bound && !locked,
          desc: [words, fits].filter(Boolean).join(' · '),
          icon: absolutizeUrl(resolveIcon(kindId, 'mat') || resolveIcon(mkId, 'mat')),
          marketKey: mk,
          unitPrice: bound ? 0 : getKnownPrice(mk, refP),
          npcPrice: typeof RP.priceOf === 'function' ? Number(RP.priceOf(r) || 0) : 0
        });
      }
    } catch (_) {}

    // 6. Camp Storage Gear & Mats
    try {
      const storeGear = (typeof G.store === 'function' ? G.store(p) : p.store) || [];
      for (const c of storeGear) {
        if (!c || !c.id) continue;
        pushGearCopy(c, 'storage', '');
      }
    } catch (_) {}
    try {
      const rawStoreMats = p.matStore || p.storeMats || {};
      for (const [mid, rawQ] of Object.entries(rawStoreMats)) {
        const qty = typeof rawQ === 'object' ? ((Number(rawQ.f) || 0) + (Number(rawQ.b) || 0)) : (Number(rawQ) || 0);
        if (qty <= 0) continue;
        const freeQty = typeof rawQ === 'object' ? Math.max(0, Number(rawQ.f) || 0) : qty;
        const boundQty = Math.max(0, qty - freeQty);
        const it = NC.MATERIALS?.[mid] || NC.ITEMS?.[mid] || {};
        const nm = String(it.name || mid);
        const isRuneMat = /^bl_rune_/i.test(mid);
        const cat = classifyCat('mat', mid, '', it, nm);
        const mk = resolveMarketKey(isRuneMat ? 'rune' : 'mat', mid);
        const refP = (typeof FT.refOf === 'function') ? (Number(FT.refOf(isRuneMat ? 'rune' : 'mat', mid)) || 0) : 0;
        items.push({
          uid: '',
          id: mid,
          source: 'storage',
          kind: 'mat',
          category: cat,
          name: nm,
          baseName: nm,
          rarity: String(it.rarity || (cat === 'card' ? 'epic' : (it.rare ? 'rare' : 'common'))).toLowerCase(),
          qty,
          freeQty,
          boundQty,
          locked: false,
          bound: freeQty <= 0,
          tradable: freeQty > 0,
          desc: String(it.abilText || it.desc || it.line || ''),
          icon: absolutizeUrl(resolveIcon(mid, 'mat')),
          marketKey: mk,
          unitPrice: freeQty > 0 ? getKnownPrice(mk, refP) : 0,
          npcPrice: Number(it.sell || it.price || 0)
        });
      }
    } catch (_) {}

    const rawBagArr = (typeof G.bag === 'function' ? G.bag(p) : p.bag) || [];
    const bagSlotCount = rawBagArr.length + Object.values(p.mats || {}).filter(v => Number(v) > 0).length;
    const vaultSnap = (NC.PremiumOnline && typeof NC.PremiumOnline.state === 'function') ? NC.PremiumOnline.state()?.vault : null;
    const vaultItemsCount = Array.isArray(vaultSnap?.items) ? vaultSnap.items.length : null;
    const vaultCoins = (vaultSnap && typeof vaultSnap.coins === 'number') ? Math.max(0, Math.floor(vaultSnap.coins)) : (typeof window.__lastKnownVaultCoins === 'number' ? window.__lastKnownVaultCoins : null);
    return {
      ok: true,
      inWorld: true,
      charName: String(p.name || 'นักเดินทาง'),
      baseLv: Number(p.lv) || 1,
      jobName: String(NC.JOBS?.[p.job]?.name || p.job || 'นักเดินทาง'),
      serverName: resolveSrv(),
      coins: Math.max(0, Number(p.coins || 0) | 0),
      freeGold: BD && typeof BD.free === 'function' ? Math.max(0, BD.free(p, 'gold') | 0) : Math.max(0, Number(p.coins || 0) | 0),
      bagUsed: bagSlotCount,
      bagCap: Number(NC.BAG_CAP || p.bagCap || 40),
      storeUsed: Array.isArray(p.store) ? p.store.length : 0,
      storeCap: Number(NC.STORE_CAP || 60),
      vaultItemsCount,
      vaultCoins,
      items
    };
  })()`;
}

function normalizeProfileInventorySnapshot(profile, scanRes, prevCached = null, isOnline = false) {
  const pid = String(profile?.id || '');
  const now = Date.now();
  const baseMeta = {
    profileId: pid,
    profileName: String(profile?.name || pid),
    serverName: String(
      (scanRes && scanRes.ok && scanRes.serverName) ||
      profile?.serverName ||
      prevCached?.serverName ||
      ''
    ).trim(),
    charName: String(
      (scanRes && scanRes.ok && scanRes.charName) ||
      profile?.charName ||
      profile?.lastCharName ||
      prevCached?.charName ||
      profile?.name ||
      pid
    ).trim(),
    baseLv: Number((scanRes && scanRes.ok ? scanRes.baseLv : null) ?? prevCached?.baseLv ?? profile?.baseLv ?? 1) || 1,
    jobName: String((scanRes && scanRes.ok ? scanRes.jobName : null) || prevCached?.jobName || profile?.charClass || ''),
    online: Boolean(isOnline),
    debugPort: Number(profile?.debugPort) || null
  };

  if (scanRes && scanRes.ok && Array.isArray(scanRes.items)) {
    const items = scanRes.items.map(it => {
      const cat = CATEGORY_DEFS.some(c => c.key === it.category)
        ? it.category
        : classifyNightcampItemCategory({
          kind: it.kind,
          id: it.id,
          slot: it.slot,
          itemMeta: { rarity: it.rarity, kind: it.kind },
          name: it.name
        });
      const qty = Math.max(1, Number(it.qty) || 1);
      const unitPrice = Math.max(0, Math.round(Number(it.unitPrice) || 0));
      return {
        uid: String(it.uid || ''),
        id: String(it.id || ''),
        source: it.source === 'storage' || it.source === 'equipped' ? it.source : 'bag',
        wornSlot: String(it.wornSlot || ''),
        kind: String(it.kind || 'mat'),
        category: cat,
        name: String(it.name || it.id || 'Item'),
        baseName: String(it.baseName || it.name || it.id || 'Item'),
        rarity: String(it.rarity || 'common').toLowerCase(),
        tier: Number(it.tier) || 0,
        grade: String(it.grade || ''),
        refine: Number(it.refine) || 0,
        starshine: Boolean(it.starshine),
        slot: String(it.slot || ''),
        qty,
        freeQty: Number.isFinite(Number(it.freeQty)) ? Math.max(0, Number(it.freeQty)) : (it.bound ? 0 : qty),
        boundQty: Number.isFinite(Number(it.boundQty)) ? Math.max(0, Number(it.boundQty)) : (it.bound ? qty : 0),
        locked: Boolean(it.locked),
        bound: Boolean(it.bound),
        tradable: it.tradable !== undefined ? Boolean(it.tradable) : (!it.bound && !it.locked && it.source !== 'equipped'),
        options: Array.isArray(it.options) ? it.options.slice(0, 8) : [],
        desc: String(it.desc || ''),
        icon: String(it.icon || ''),
        marketKey: String(it.marketKey || ''),
        unitPrice,
        totalPrice: unitPrice * (it.tradable === false && it.freeQty > 0 ? it.freeQty : (it.bound ? 0 : qty)),
        npcPrice: Math.max(0, Math.round(Number(it.npcPrice) || 0))
      };
    });
    return {
      ...baseMeta,
      hasData: true,
      fromCache: false,
      stale: false,
      inWorld: true,
      scanError: null,
      coins: Number(scanRes.coins) || 0,
      freeGold: Number(scanRes.freeGold) || 0,
      bagUsed: Number(scanRes.bagUsed) || 0,
      bagCap: Number(scanRes.bagCap) || 40,
      storeUsed: Number(scanRes.storeUsed) || 0,
      storeCap: Number(scanRes.storeCap) || 60,
      storageItemCount: items.filter(it => it.source === 'storage').length,
      vaultItemsCount: scanRes.vaultItemsCount !== undefined ? scanRes.vaultItemsCount : null,
      vaultCoins: scanRes.vaultCoins !== undefined ? scanRes.vaultCoins : null,
      lastScannedAt: now,
      items
    };
  }

  if (prevCached && Array.isArray(prevCached.items)) {
    return {
      ...prevCached,
      ...baseMeta,
      hasData: true,
      fromCache: true,
      stale: true,
      inWorld: Boolean(scanRes && scanRes.inWorld),
      scanError: scanRes && !scanRes.ok ? (scanRes.error || 'ไม่สามารถอ่านกระเป๋าได้') : (isOnline ? null : 'จอเกมออฟไลน์อยู่ (แสดงข้อมูลล่าสุดจากแคช)'),
      items: prevCached.items
    };
  }

  return {
    ...baseMeta,
    hasData: false,
    fromCache: false,
    stale: false,
    inWorld: false,
    scanError: isOnline ? ((scanRes && scanRes.error) || 'ตัวละครยังไม่ได้เข้าโลกเกม') : 'ยังไม่มีข้อมูลแคชของจอนี้ (เปิดจอเพื่อสแกนครั้งแรก)',
    coins: 0,
    freeGold: 0,
    bagUsed: 0,
    bagCap: 40,
    storeUsed: 0,
    storeCap: 60,
    lastScannedAt: 0,
    items: []
  };
}

function mergeCacheWithLiveSnapshots(existingCache, profiles, liveEntriesByProfileId) {
  const validIds = new Set((profiles || []).map(p => String(p?.id || '')).filter(Boolean));
  const prevProfiles = (existingCache && existingCache.profiles && typeof existingCache.profiles === 'object')
    ? existingCache.profiles
    : {};
  const nextProfiles = {};

  for (const [pid, cachedEntry] of Object.entries(prevProfiles)) {
    if (validIds.has(pid) && cachedEntry && Array.isArray(cachedEntry.items)) {
      nextProfiles[pid] = cachedEntry;
    }
  }
  if (liveEntriesByProfileId) {
    for (const [pid, entry] of Object.entries(liveEntriesByProfileId)) {
      if (validIds.has(pid) && entry && entry.hasData && !entry.fromCache) {
        nextProfiles[pid] = entry;
      }
    }
  }
  return {
    version: 1,
    updatedAt: Date.now(),
    profiles: nextProfiles
  };
}

async function fetchMissingServerMarketPrices(clients, onlineProfileById, evalProfilePort) {
  const keysByServer = new Map();
  for (const c of clients) {
    if (!c || !c.online || !c.inWorld || !Array.isArray(c.items)) continue;
    const srv = String(c.serverName || 'default').trim() || 'default';
    if (!keysByServer.has(srv)) keysByServer.set(srv, { providerPid: c.profileId, keys: new Set() });
    const bucket = keysByServer.get(srv);
    for (const it of c.items) {
      if (it && it.marketKey && !(Number(it.unitPrice) > 0) && !it.bound && bucket.keys.size < 120) {
        bucket.keys.add(it.marketKey);
      }
    }
  }
  if (keysByServer.size === 0) return;

  const priceByServerKey = new Map();
  await runWithConcurrency(Array.from(keysByServer.entries()), 4, async ([srv, bucket]) => {
    const keys = Array.from(bucket.keys);
    const prof = onlineProfileById.get(bucket.providerPid);
    if (!prof || !prof.debugPort || keys.length === 0) return;
    try {
      const code = `(async () => {
        const NC = window.NC;
        if (!NC?.Online?.rpc) return { ok: false, prices: [] };
        const keys = ${JSON.stringify(keys)};
        const out = [];
        for (let i = 0; i < keys.length; i += 40) {
          try {
            const res = await Promise.race([
              NC.Online.rpc('nc_market', { op: 'prices', keys: keys.slice(i, i + 40) }),
              new Promise(r => setTimeout(() => r(null), 3500))
            ]);
            for (const rec of (Array.isArray(res?.prices) ? res.prices : [])) {
              if (rec && rec.key) out.push(rec);
            }
          } catch (_) {}
        }
        return { ok: true, prices: out };
      })()`;
      const evalRes = await evalProfilePort(prof.debugPort, code, 5500);
      const payload = evalRes?.result?.result || evalRes?.result || evalRes;
      if (payload && payload.ok && Array.isArray(payload.prices)) {
        const map = new Map();
        for (const rec of payload.prices) {
          const v = Math.round(Number(rec.last || rec.median || rec.med7d || rec.avg24h || 0));
          if (rec.key && v > 0) map.set(rec.key, v);
        }
        if (map.size > 0) priceByServerKey.set(srv, map);
      }
    } catch (_) {}
  });

  if (priceByServerKey.size === 0) return;
  for (const c of clients) {
    if (!c || !Array.isArray(c.items)) continue;
    const srv = String(c.serverName || 'default').trim() || 'default';
    const map = priceByServerKey.get(srv);
    if (!map) continue;
    for (const it of c.items) {
      if (!it || it.bound || !it.marketKey) continue;
      const fetched = map.get(it.marketKey);
      if (fetched && fetched > 0 && !(Number(it.unitPrice) > 0)) {
        it.unitPrice = fetched;
        it.totalPrice = fetched * (it.freeQty > 0 ? it.freeQty : it.qty);
      }
    }
  }
}

async function handleGlobalInventoryRoute(req, res, pathname, ctx) {
  if (pathname !== '/api/inventory/overview') return false;
  const { loadProfiles, evalProfilePort, sendJSON, isProfileWindowOpen } = ctx;
  const cacheFile = ctx.cacheFile || DEFAULT_CACHE_FILE;

  if (req.method !== 'GET') {
    sendJSON({ success: false, error: 'Method not allowed' }, 405);
    return true;
  }

  const urlObj = new URL(req.url, 'http://127.0.0.1');
  const cachedOnly = urlObj.searchParams.get('cachedOnly') === '1';
  const singleId = String(urlObj.searchParams.get('profileId') || '').trim();
  const skipMarketRpc = urlObj.searchParams.get('skipMarketRpc') === '1';

  const profiles = (loadProfiles() || []).filter(Boolean);
  const diskCache = loadInventoryCache(cacheFile);
  const checkOnline = (p) => {
    if (typeof isProfileWindowOpen === 'function') return Boolean(isProfileWindowOpen(p.id));
    return Boolean(p.debugPort && p.isRunning !== false);
  };

  const targetProfiles = singleId ? profiles.filter(p => String(p.id) === singleId) : profiles;

  if (cachedOnly) {
    const clients = targetProfiles.map(p => {
      const pid = String(p.id);
      const online = checkOnline(p);
      return normalizeProfileInventorySnapshot(p, null, diskCache.profiles[pid] || null, online);
    });
    sendJSON({
      success: true,
      fromCache: true,
      timestamp: diskCache.updatedAt || Date.now(),
      categories: CATEGORY_DEFS,
      onlineCount: clients.filter(c => c.online).length,
      scannedCount: 0,
      clients
    });
    return true;
  }

  const scanCode = buildGlobalInventoryScanCode();
  const onlineProfileById = new Map();
  const liveById = {};
  let scannedCount = 0;

  const clients = await runWithConcurrency(targetProfiles, 8, async (p) => {
    const pid = String(p.id);
    const online = checkOnline(p);
    const prev = diskCache.profiles[pid] || null;
    if (!online || !p.debugPort) {
      return normalizeProfileInventorySnapshot(p, null, prev, false);
    }
    onlineProfileById.set(pid, p);
    let evalOut = null;
    try {
      const r = await evalProfilePort(p.debugPort, scanCode, 4500);
      evalOut = (r && typeof r === 'object' && 'result' in r) ? r.result : r;
      if (evalOut && typeof evalOut === 'object' && !('ok' in evalOut) && evalOut.result) {
        evalOut = evalOut.result;
      }
      if (!evalOut && r && r.success === false) {
        evalOut = { ok: false, inWorld: false, error: r.error || 'ไม่สามารถอ่านกระเป๋าได้' };
      }
      if (evalOut && evalOut.ok) scannedCount++;
    } catch (err) {
      evalOut = { ok: false, inWorld: false, error: err?.message || 'ประเมินผลหน้าจอไม่สำเร็จ' };
    }
    const snap = normalizeProfileInventorySnapshot(p, evalOut, prev, true);
    if (snap.hasData && !snap.fromCache) {
      liveById[pid] = snap;
    }
    return snap;
  });

  if (!skipMarketRpc && scannedCount > 0) {
    await fetchMissingServerMarketPrices(clients, onlineProfileById, evalProfilePort).catch(() => {});
    for (const c of clients) {
      if (c && c.hasData && !c.fromCache) liveById[c.profileId] = c;
    }
  }

  const nextCache = mergeCacheWithLiveSnapshots(diskCache, profiles, liveById);
  saveInventoryCache(nextCache, cacheFile);

  sendJSON({
    success: true,
    fromCache: false,
    timestamp: Date.now(),
    categories: CATEGORY_DEFS,
    onlineCount: clients.filter(c => c.online).length,
    scannedCount,
    clients
  });
  return true;
}

module.exports = {
  CATEGORY_DEFS,
  DEFAULT_CACHE_FILE,
  classifyNightcampItemCategory,
  loadInventoryCache,
  saveInventoryCache,
  buildGlobalInventoryScanCode,
  normalizeProfileInventorySnapshot,
  mergeCacheWithLiveSnapshots,
  handleGlobalInventoryRoute
};
