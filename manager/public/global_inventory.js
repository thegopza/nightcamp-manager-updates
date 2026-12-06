// manager/public/global_inventory.js — Global Multi-Screen Inventory Tab (🎒 กระเป๋ารวมทุกจอ)
// Works both in browser (window.GlobalInventory) and in Node tests (module.exports pure helpers).
(function (root) {
  'use strict';

  const CATEGORY_META = [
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

  const RARITY_RANK = {
    common: 1,
    uncommon: 2,
    rare: 3,
    epic: 4,
    legendary: 5,
    mythic: 6,
    fashion: 4
  };

  const RARITY_LABEL = {
    common: { text: 'ทั่วไป', color: '#cbd5e1' },
    uncommon: { text: 'ไม่ธรรมดา', color: '#4ade80' },
    rare: { text: 'แรร์', color: '#38bdf8' },
    epic: { text: 'อีปิค', color: '#c084fc' },
    legendary: { text: 'ตำนาน', color: '#fbbf24' },
    mythic: { text: 'เทวตำนาน', color: '#fb7185' },
    fashion: { text: 'แฟชั่น', color: '#f472b6' }
  };

  const MAX_TILES_COLLAPSED = 36;

  function matchesRarityFilter(rarityRaw, filter) {
    if (!filter || filter === 'all') return true;
    const r = String(rarityRaw || 'common').toLowerCase();
    if (filter === 'fashion') return r === 'fashion';
    const rank = RARITY_RANK[r] || 1;
    if (filter === 'rare+') return rank >= 3 && r !== 'fashion';
    if (filter === 'epic+') return rank >= 4 && r !== 'fashion';
    if (filter === 'legendary+') return rank >= 5;
    return r === filter;
  }

  function itemSearchHaystack(it) {
    const opts = Array.isArray(it?.options) ? it.options.join(' ') : '';
    return `${it?.name || ''} ${it?.baseName || ''} ${it?.id || ''} ${it?.slot || ''} ${it?.desc || ''} ${opts}`.toLowerCase();
  }

  function filterInventoryData(clients, filters = {}) {
    const f = {
      query: String(filters.query || '').trim().toLowerCase(),
      category: String(filters.category || 'all'),
      server: String(filters.server || 'all'),
      rarity: String(filters.rarity || 'all'),
      trade: String(filters.trade || 'all'), // 'all' | 'tradable' | 'bound'
      sort: String(filters.sort || 'screen_asc'), // 'screen_asc' | 'match_desc' | 'value_desc'
      includeBag: filters.includeBag !== false,
      includeStorage: Boolean(filters.includeStorage),
      includeEquipped: Boolean(filters.includeEquipped),
      onlineOnly: Boolean(filters.onlineOnly),
      showEmptyScreens: Boolean(filters.showEmptyScreens)
    };

    const enabledSources = new Set();
    if (f.includeBag) enabledSources.add('bag');
    if (f.includeStorage) enabledSources.add('storage');
    if (f.includeEquipped) enabledSources.add('equipped');
    if (enabledSources.size === 0) enabledSources.add('bag');

    const hasItemFilter = Boolean(
      f.query !== '' ||
      f.category !== 'all' ||
      f.rarity !== 'all' ||
      f.trade !== 'all'
    );

    const catCounts = {};
    for (const c of CATEGORY_META) catCounts[c.key] = 0;

    const allList = Array.isArray(clients) ? clients : [];
    const serverScoped = [];

    for (const cl of allList) {
      if (!cl) continue;
      if (f.onlineOnly && !cl.online) continue;
      if (f.server !== 'all' && String(cl.serverName || '') !== f.server) continue;
      serverScoped.push(cl);
    }

    const filteredClients = [];
    let hiddenEmptyScreens = 0;
    let totalQty = 0;
    let totalValue = 0;
    const distinctKeys = new Set();
    let matchedScreens = 0;

    for (const cl of serverScoped) {
      const charHay = `${cl.profileName || ''} ${cl.charName || ''} ${cl.serverName || ''} ${cl.profileId || ''}`.toLowerCase();
      const charNameMatchesQuery = Boolean(f.query && charHay.includes(f.query));

      const sourceItems = (Array.isArray(cl.items) ? cl.items : []).filter(it => it && enabledSources.has(it.source || 'bag'));

      // Count category totals matching current non-category filters (source + query + rarity + trade)
      const matchedItems = [];
      for (const it of sourceItems) {
        if (!matchesRarityFilter(it.rarity, f.rarity)) continue;
        if (f.trade === 'tradable' && !it.tradable) continue;
        if (f.trade === 'bound' && it.tradable) continue;
        if (f.query) {
          const itemMatches = itemSearchHaystack(it).includes(f.query);
          if (!itemMatches && !charNameMatchesQuery) continue;
        }
        const qty = Math.max(1, Number(it.qty) || 1);
        catCounts.all += qty;
        if (catCounts[it.category] !== undefined) catCounts[it.category] += qty;

        if (f.category !== 'all' && it.category !== f.category) continue;
        matchedItems.push(it);
      }

      // Sort items inside each ID card: highest value/rarity/qty first
      matchedItems.sort((a, b) => {
        const va = Number(a.totalPrice || 0);
        const vb = Number(b.totalPrice || 0);
        if (vb !== va) return vb - va;
        const ra = RARITY_RANK[a.rarity] || 1;
        const rb = RARITY_RANK[b.rarity] || 1;
        if (rb !== ra) return rb - ra;
        return (Number(b.qty) || 1) - (Number(a.qty) || 1);
      });

      let cardQty = 0;
      let cardValue = 0;
      for (const it of matchedItems) {
        const q = Math.max(1, Number(it.qty) || 1);
        cardQty += q;
        cardValue += Math.max(0, Number(it.totalPrice) || (Number(it.unitPrice) || 0) * q);
        distinctKeys.add(it.marketKey || `${it.category}:${it.baseName || it.name}`);
      }

      if (hasItemFilter && matchedItems.length === 0 && !f.showEmptyScreens) {
        hiddenEmptyScreens++;
        continue;
      }

      if (matchedItems.length > 0) matchedScreens++;
      totalQty += cardQty;
      totalValue += cardValue;

      filteredClients.push({
        ...cl,
        matchedItems,
        matchedCount: matchedItems.length,
        matchedQty: cardQty,
        matchedValue: cardValue
      });
    }

    filteredClients.sort((a, b) => {
      if (f.sort === 'match_desc') {
        if (b.matchedQty !== a.matchedQty) return b.matchedQty - a.matchedQty;
      } else if (f.sort === 'value_desc') {
        if (b.matchedValue !== a.matchedValue) return b.matchedValue - a.matchedValue;
      }
      if (a.online !== b.online) return a.online ? -1 : 1;
      const na = parseInt(String(a.profileName || '').match(/\d+/)?.[0] || '99999', 10);
      const nb = parseInt(String(b.profileName || '').match(/\d+/)?.[0] || '99999', 10);
      if (na !== nb) return na - nb;
      return String(a.profileName || '').localeCompare(String(b.profileName || ''), 'th');
    });

    return {
      hasItemFilter,
      clients: filteredClients,
      summary: {
        totalQty,
        distinctItemCount: distinctKeys.size,
        matchedScreens,
        totalScreens: serverScoped.length,
        onlineScreens: serverScoped.filter(c => c.online).length,
        hiddenEmptyScreens,
        totalValue,
        categoryCounts: catCounts
      }
    };
  }

  function aggregateFilteredItems(filteredClients, sortBy = 'value_desc') {
    const groups = new Map();
    for (const cl of (filteredClients || [])) {
      const items = Array.isArray(cl.matchedItems) ? cl.matchedItems : [];
      if (items.length === 0) continue;
      for (const it of items) {
        const key = `${it.category}|${String(it.baseName || it.name || it.id).trim().toLowerCase()}`;
        let g = groups.get(key);
        if (!g) {
          g = {
            key,
            category: it.category,
            name: it.baseName || it.name || it.id,
            rarity: it.rarity || 'common',
            icon: it.icon || '',
            unitPrice: Number(it.unitPrice) || 0,
            totalQty: 0,
            tradableQty: 0,
            totalValue: 0,
            holdersMap: new Map(),
            sampleItem: it
          };
          groups.set(key, g);
        }
        const qty = Math.max(1, Number(it.qty) || 1);
        const freeQty = Number.isFinite(Number(it.freeQty)) ? Number(it.freeQty) : (it.tradable ? qty : 0);
        const val = Math.max(0, Number(it.totalPrice) || (Number(it.unitPrice) || 0) * qty);
        g.totalQty += qty;
        g.tradableQty += it.locked ? 0 : freeQty;
        g.totalValue += val;
        if (!g.icon && it.icon) g.icon = it.icon;
        if ((Number(it.unitPrice) || 0) > g.unitPrice) g.unitPrice = Number(it.unitPrice) || 0;
        if ((RARITY_RANK[it.rarity] || 1) > (RARITY_RANK[g.rarity] || 1)) g.rarity = it.rarity;

        let h = g.holdersMap.get(cl.profileId);
        if (!h) {
          h = {
            profileId: cl.profileId,
            profileName: cl.profileName,
            charName: cl.charName,
            baseLv: cl.baseLv,
            serverName: cl.serverName,
            online: cl.online,
            qty: 0,
            tradableQty: 0,
            value: 0,
            bestRefine: Number(it.refine) || 0,
            sources: new Set(),
            sampleItem: it
          };
          g.holdersMap.set(cl.profileId, h);
        }
        h.qty += qty;
        h.tradableQty += it.locked ? 0 : freeQty;
        h.value += val;
        if ((Number(it.refine) || 0) > h.bestRefine) h.bestRefine = Number(it.refine) || 0;
        h.sources.add(it.source || 'bag');
      }
    }

    const out = Array.from(groups.values()).map(g => {
      const holders = Array.from(g.holdersMap.values()).map(h => ({
        ...h,
        sources: Array.from(h.sources)
      })).sort((a, b) => b.qty - a.qty || b.value - a.value);
      return {
        key: g.key,
        category: g.category,
        name: g.name,
        rarity: g.rarity,
        icon: g.icon,
        unitPrice: g.unitPrice,
        totalQty: g.totalQty,
        tradableQty: g.tradableQty,
        totalValue: g.totalValue,
        holderCount: holders.length,
        holders,
        sampleItem: g.sampleItem
      };
    });

    out.sort((a, b) => {
      if (sortBy === 'match_desc') {
        if (b.totalQty !== a.totalQty) return b.totalQty - a.totalQty;
      } else if (sortBy === 'screen_asc') {
        if (b.holderCount !== a.holderCount) return b.holderCount - a.holderCount;
      }
      if (b.totalValue !== a.totalValue) return b.totalValue - a.totalValue;
      return b.totalQty - a.totalQty || a.name.localeCompare(b.name, 'th');
    });

    return out;
  }

  function normalizeTradeTermsFromQuery(rawQuery) {
    const q = String(rawQuery || '').trim();
    if (!q) return [];
    if (q === '__all_runes__' || q.toLowerCase() === 'รูนทั้งหมด') return ['__all_runes__'];
    if (q === '__all_cards__' || q.toLowerCase() === 'การ์ดทั้งหมด') return ['__all_cards__'];
    return q.split(/[,;]+/).map(s => s.trim()).filter(Boolean);
  }

  function itemMatchesTradeQuery(it, terms) {
    if (!it || !terms || terms.length === 0) return false;
    const hay = `${it.name || ''} ${it.baseName || ''} ${it.id || ''} ${it.marketKey || ''}`.toLowerCase();
    for (const t of terms) {
      const low = String(t || '').trim().toLowerCase();
      if (!low) continue;
      if (low === '__all_runes__' || low === 'รูนทั้งหมด') {
        if (it.category === 'rune' || /^bl_rune_/i.test(String(it.id || '')) || /^rune:bl_rune_/i.test(String(it.marketKey || ''))) return true;
        continue;
      }
      if (low === '__all_cards__' || low === 'การ์ดทั้งหมด') {
        if (it.category === 'card' || /^bl_card_/i.test(String(it.id || '')) || /^mat:bl_card_/i.test(String(it.marketKey || ''))) return true;
        continue;
      }
      if (hay.includes(low)) return true;
    }
    return false;
  }

  function findTradeCandidatesForReceiver(clients, receiverProfileId, rawQuery, opts = {}) {
    const list = Array.isArray(clients) ? clients : [];
    const recId = String(receiverProfileId || '').trim();
    const receiver = list.find(c => c && String(c.profileId) === recId) || null;
    if (!receiver) {
      return { receiver: null, terms: [], candidates: [], totalSenders: 0, totalTradableQty: 0, serverMismatchSkipped: 0 };
    }
    const recSrv = String(receiver.serverName || '').trim().toLowerCase();
    const terms = normalizeTradeTermsFromQuery(rawQuery);
    const requireOnline = opts.onlineOnly !== false;
    const candidates = [];
    let serverMismatchSkipped = 0;
    let totalTradableQty = 0;

    for (const cl of list) {
      if (!cl || String(cl.profileId) === recId) continue;
      if (requireOnline && !cl.online) continue;
      const clSrv = String(cl.serverName || '').trim().toLowerCase();
      if (recSrv && clSrv && clSrv !== recSrv) {
        serverMismatchSkipped++;
        continue;
      }
      const rawItems = Array.isArray(cl.items) ? cl.items : [];
      const matchedTradable = [];
      let boundOrLockedCount = 0;
      let senderTradableQty = 0;
      let senderValue = 0;

      for (const it of rawItems) {
        if (!it || it.source === 'equipped') continue;
        if (!itemMatchesTradeQuery(it, terms)) continue;
        if (it.bound || it.locked || it.tradable === false || (Number(it.freeQty ?? it.qty) <= 0)) {
          boundOrLockedCount += Math.max(1, Number(it.qty) || 1);
          continue;
        }
        const q = Math.max(1, Number(it.freeQty ?? it.qty) || 1);
        senderTradableQty += q;
        senderValue += Math.max(0, Number(it.totalPrice) || (Number(it.unitPrice) || 0) * q);
        matchedTradable.push({ ...it, tradableQty: q });
      }

      if (matchedTradable.length > 0) {
        totalTradableQty += senderTradableQty;
        candidates.push({
          profileId: cl.profileId,
          profileName: cl.profileName,
          charName: cl.charName,
          baseLv: cl.baseLv,
          serverName: cl.serverName,
          online: cl.online,
          matchedItems: matchedTradable,
          tradableQty: senderTradableQty,
          boundOrLockedCount,
          totalValue: senderValue
        });
      }
    }

    candidates.sort((a, b) => b.tradableQty - a.tradableQty || b.totalValue - a.totalValue);
    return {
      receiver,
      terms,
      candidates,
      totalSenders: candidates.length,
      totalTradableQty,
      serverMismatchSkipped
    };
  }

  function formatCompactBadgeCount(num) {
    const n = Math.max(0, Math.round(Number(num) || 0));
    if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
    if (n >= 10000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
    return n.toLocaleString();
  }

  // Export pure helpers immediately if running under Node tests (no DOM)
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      CATEGORY_META,
      filterInventoryData,
      aggregateFilteredItems,
      formatCompactBadgeCount,
      normalizeTradeTermsFromQuery,
      findTradeCandidatesForReceiver
    };
  }
  if (typeof document === 'undefined') return;

  // ============================================================================
  // BROWSER UI RUNTIME
  // ============================================================================
  const AUTOSYNC_LS_KEY = 'nightcamp.globalInventory.autoSync';
  const FALLBACK_CACHE_LS_KEY = 'nightcamp.globalInventory.fallbackCache.v1';
  const CLIENT_FALLBACK_SCAN_CODE = `(() => {
    const NC = window.NC, game = NC?.game, p = game?.player;
    if (!NC || !game || !p) return { ok: false, inWorld: false, error: 'ตัวละครยังไม่เข้าสู่โลกเกม' };
    const inWorld = Boolean(NC.Online?.inWorld || (typeof window.isEnteredWorld === 'function' ? window.isEnteredWorld() : Boolean(p.name || p.lv)));
    if (!inWorld) return { ok: false, inWorld: false, error: 'อยู่หน้าเลือกตัวละครหรือยังไม่ได้เข้าโลกเกม' };
    const G = NC.GEAR || {}, BD = NC.Bound || null, FT = NC.FreeTrade || {}, RP = NC.RunePouch || null;
    const cmMed = (typeof NC.CMarket?.state === 'function' ? NC.CMarket.state()?.med : null) || {};
    const OPT = NC.GEAROPT?.OPT || {}, STAT_TH = { str: 'STR', agi: 'AGI', vit: 'VIT', int: 'INT', dex: 'DEX', luk: 'LUK' };
    const resolveSrv = () => {
      try {
        const origin = String(NC.Online?.origin || '').replace(/\\/+$/, '').toLowerCase();
        const dyn = Array.isArray(NC.ServerSelect?.list) ? NC.ServerSelect.list : [];
        const hit = origin ? dyn.find(s => String(s?.url || '').replace(/\\/+$/, '').toLowerCase() === origin) : null;
        if (hit?.name) return String(hit.name).trim();
        const rawSrv = NC.Online?.server?.name || NC.Online?.serverName || window.__authConfig?.serverName || '';
        if (rawSrv) return String(rawSrv).trim();
      } catch (_) {}
      return String(window.__authConfig?.serverName || '').trim();
    };
    const abs = (u) => { if (!u) return ''; if (/^(https?:|data:|blob:)/i.test(u)) return u; try { return new URL(u, window.location.origin).href; } catch (_) { return u; } };
    const iconOf = (id, kind) => {
      try {
        if (kind === 'gear' && typeof NC.itemIconURL === 'function') { const u = NC.itemIconURL(id, 44); if (u) return abs(String(u)); }
        if (typeof NC.matIcon === 'function') { const m = NC.matIcon(id); if (typeof m === 'string' && m.trim()) return abs(NC.casOf ? NC.casOf(m.trim()) : m.trim()); if (m?.src) return abs(m.src); }
        if (typeof NC.itemIconURL === 'function') { const u2 = NC.itemIconURL(id, 40); if (u2) return abs(String(u2)); }
        if (NC.ASSET_MANIFEST?.[id]?.src) { const s = String(NC.ASSET_MANIFEST[id].src); return abs(NC.casOf ? NC.casOf(s) : s); }
        if (NC.PackItems?.ITEMS?.[id]?.pic) { const s2 = String(NC.PackItems.ITEMS[id].pic); return abs(NC.casOf ? NC.casOf(s2) : s2); }
        if (typeof NC.BL?.icon === 'function' && /^bl_/.test(String(id))) { const s3 = String(NC.BL.icon(String(id).replace(/_\\d+$/, '')) || ''); if (s3) return abs(NC.casOf ? NC.casOf(s3) : s3); }
      } catch (_) {}
      return '';
    };
    const mkOf = (k, id) => {
      const raw = String(id || '').trim();
      if (!raw) return '';
      if (/^(item|mat|pot|rune):/.test(raw)) return raw;
      if (k === 'rune' || /^bl_rune_/.test(raw)) return 'rune:' + raw;
      if (k === 'pot' || ['red', 'red_m', 'red_l', 'blue', 'blue_m', 'blue_l'].includes(raw)) return 'pot:' + raw;
      const itDef = NC.ITEMS?.[raw];
      if (k === 'item' || itDef) return (itDef && itDef.slot === 'glasses') ? ('mat:fc_' + raw) : ('item:' + raw);
      return 'mat:' + raw;
    };
    const priceOf = (mk, ref = 0) => {
      try {
        const uiC = typeof window.__getCachedNightcampMarketPrice === 'function' ? window.__getCachedNightcampMarketPrice('', mk) : null;
        if (uiC) { const pv = Number(uiC.last || uiC.median7d || uiC.avg24h || 0); if (pv > 0) return Math.round(pv); }
      } catch (_) {}
      const rec = cmMed[mk];
      if (rec) { const pv = Number(rec.median || rec.last || rec.med7d || 0); if (pv > 0) return Math.round(pv); }
      return Math.max(0, Math.round(Number(ref) || 0));
    };
    const optsOf = (c) => (!c || !Array.isArray(c.rows)) ? [] : c.rows.filter(r => r && r.k).map(r => {
      const def = OPT[r.k] || {};
      let lbl = def.th || r.k;
      if (r.k === 'stat' && r.sub) lbl = STAT_TH[r.sub] || String(r.sub).toUpperCase();
      else if (r.sub) lbl = lbl + ' (' + r.sub + ')';
      const pct = !['stat', 'atk', 'matk', 'def', 'mdef', 'hp', 'sp', 'hit', 'flee'].includes(r.k);
      return lbl + ' +' + r.v + (pct ? '%' : '');
    });
    const catOf = (kind, rawId, slot, meta, nm) => {
      const id = String(rawId || ''), sl = String(slot || '').toLowerCase(), mk = String(meta?.kind || '').toLowerCase(), mkTh = String(meta?.kindTh || ''), mr = String(meta?.rarity || '').toLowerCase();
      if (kind === 'gear') { if (sl === 'weapon' || sl === 'shield' || sl === 'offhand') return 'weapon'; if (sl === 'acc' || sl === 'acc1' || sl === 'acc2') return 'acc'; if (sl === 'fhat' || sl === 'frobe' || mr === 'fashion' || meta?.isFashion) return 'fashion'; return 'armor'; }
      if (kind === 'rune') return 'rune';
      if (kind === 'potion') return 'potion';
      if (mr === 'fashion' || /^lk_/i.test(id) || mkTh === 'หาง' || mkTh === 'แฟชั่น') return 'fashion';
      if (/^bl_card_|^card_|^mc_/i.test(id) || mk === 'card' || mkTh === 'การ์ดวิชา' || /การ์ด/.test(nm || '')) return 'card';
      if (/^bl_rune_/i.test(id) || mk === 'rune' || mkTh === 'รูน') return 'rune';
      if (id === 'bl_runebox' || /^(box_|pk_|wb_|mb_|fd_|gx_|bp_|th_|ap_|tk_|bl_oil_|bl_ammo_)/i.test(id) || (/^si_/i.test(id) && mk !== 'guild') || ['food', 'box', 'potion', 'consumable', 'boost'].includes(mk) || mkTh === 'กล่องสุ่ม' || Boolean(meta?.food) || /กล่อง/.test(nm || '')) return 'potion';
      return 'mat';
    };
    const items = [], wornUids = new Set();
    const pushGear = (c, source, wornSlotKey) => {
      if (!c || !c.id) return;
      const it = NC.ITEMS?.[c.id] || {}, baseName = String(it.name || c.id);
      const dispName = typeof NC.copyName === 'function' ? String(NC.copyName(c)) : (String(c.sh ? '✦ ' : '') + baseName + (c.ref ? ' +' + c.ref : ''));
      const locked = Boolean((typeof NC.GearKeep?.kept === 'function' && NC.GearKeep.kept(c)) || (typeof G.kept === 'function' && G.kept(c)) || (typeof NC.invLocked === 'function' && c.u && NC.invLocked(c.u)));
      const bound = Boolean(c.bd || (NC.isKitPiece && NC.isKitPiece(c.id)) || (NC.isHeroBound && NC.isHeroBound(c.id)));
      const mk = mkOf('item', c.id), unitPrice = bound ? 0 : priceOf(mk, typeof FT.refOf === 'function' ? Number(FT.refOf('item', c.id, c)) || 0 : 0);
      items.push({ uid: String(c.u || ''), id: String(c.id), source, wornSlot: wornSlotKey || '', kind: 'gear', category: catOf('gear', c.id, it.slot || wornSlotKey, it, dispName), name: dispName, baseName, rarity: String(it.rarity || 'common').toLowerCase(), qty: 1, freeQty: bound ? 0 : 1, boundQty: bound ? 1 : 0, locked, bound, tradable: !bound && !locked && source !== 'equipped', refine: Number(c.ref) || 0, options: optsOf(c), desc: String(it.abilText || it.desc || ''), icon: iconOf(c.id, 'gear'), marketKey: mk, unitPrice, totalPrice: bound ? 0 : unitPrice, npcPrice: Number(it.price || 0) });
    };
    try { for (const sk of ['weapon','shield','hat','glasses','top','pants','cape','robe','acc1','acc2','fhat','frobe']) { let copy = typeof G.wornIn === 'function' ? G.wornIn(p, sk) : null; const rawId = p.equip?.[sk]; if (!copy && rawId && NC.ITEMS?.[rawId]) copy = { u: 0, id: rawId, ref: 0, sh: 0, g: 0, rows: [] }; if (copy) { if (copy.u) wornUids.add(Number(copy.u)); pushGear(copy, 'equipped', sk); } } } catch (_) {}
    try { for (const c of ((typeof G.bag === 'function' ? G.bag(p) : p.bag) || [])) { if (!c || !c.id || (c.u && wornUids.has(Number(c.u)))) continue; pushGear(c, 'bag', ''); } } catch (_) {}
    try {
      for (const bp of [{ id: 'red', f: 'potions', nm: 'ยาแดงขวดเล็ก' }, { id: 'red_m', f: 'potionsM', nm: 'ยาแดงขวดกลาง' }, { id: 'red_l', f: 'potionsL', nm: 'ยาแดงขวดใหญ่' }, { id: 'blue', f: 'spPotions', nm: 'ยาฟ้าขวดเล็ก' }, { id: 'blue_m', f: 'spPotionsM', nm: 'ยาฟ้าขวดกลาง' }, { id: 'blue_l', f: 'spPotionsL', nm: 'ยาฟ้าขวดใหญ่' }]) {
        const qty = Math.max(0, Number(p[bp.f] || 0) | 0); if (qty <= 0) continue;
        const it = NC.ITEMS?.[bp.id] || NC.MATERIALS?.[bp.id] || {}, nm = String(it.name || bp.nm), mk = mkOf('pot', bp.id), up = priceOf(mk, Number(it.price || 0));
        items.push({ id: bp.id, source: 'bag', kind: 'builtin_potion', category: 'potion', name: nm, baseName: nm, rarity: String(it.rarity || 'common').toLowerCase(), qty, freeQty: qty, boundQty: 0, tradable: true, desc: String(it.desc || ''), icon: iconOf(bp.id, 'mat'), marketKey: mk, unitPrice: up, totalPrice: up * qty, npcPrice: Number(it.price || 0) });
      }
    } catch (_) {}
    const hasRP = Boolean(RP && typeof RP.list === 'function');
    try {
      for (const [mid, rawQ] of Object.entries(p.mats || {})) {
        const qty = Math.max(0, Number(rawQ) || 0); if (qty <= 0) continue;
        const isRuneBox = mid === 'bl_runebox' || mid === (NC.RuneBox?.ID || 'bl_runebox');
        const isRuneMat = !isRuneBox && Boolean((typeof NC.BL?.isRune === 'function' && NC.BL.isRune(mid)) || /^bl_rune_/.test(mid)); if (isRuneMat && hasRP) continue;
        const it = NC.MATERIALS?.[mid] || NC.ITEMS?.[mid] || {}, nm = String(it.name || mid), locked = Boolean(typeof NC.invLocked === 'function' && NC.invLocked(mid));
        const freeQty = BD?.free ? Math.max(0, Math.min(qty, BD.free(p, 'mat:' + mid) | 0)) : qty, boundQty = Math.max(0, qty - freeQty), cat = catOf('mat', mid, '', it, nm), mk = mkOf(isRuneMat ? 'rune' : 'mat', mid);
        const up = freeQty > 0 ? priceOf(mk, typeof FT.refOf === 'function' ? Number(FT.refOf(isRuneMat ? 'rune' : 'mat', mid)) || 0 : 0) : 0;
        items.push({ id: mid, source: 'bag', kind: 'mat', category: cat, name: nm, baseName: nm, rarity: String(it.rarity || (cat === 'card' || cat === 'rune' ? 'epic' : (it.rare ? 'rare' : 'common'))).toLowerCase(), qty, freeQty, boundQty, locked, bound: freeQty <= 0, tradable: freeQty > 0 && !locked, desc: String(it.abilText || it.desc || it.line || ''), icon: iconOf(mid, 'mat'), marketKey: mk, unitPrice: up, totalPrice: up * freeQty, npcPrice: Number(it.sell || it.price || 0) });
      }
    } catch (_) {}
    try {
      for (const r of (hasRP ? (RP.list() || []) : [])) {
        if (!r || !r.id || !r.kind) continue;
        const tier = Math.max(1, Number(r.tier) || 1), kindId = 'bl_rune_' + r.kind, mkId = kindId + '_' + tier;
        const baseName = String((typeof RP.name === 'function' ? RP.name(r) : '') || NC.BL?.RUNES?.[r.kind]?.n || r.kind), dispName = String((typeof RP.nameQ === 'function' ? RP.nameQ(r) : '') || baseName);
        const grade = typeof RP.grade === 'function' ? String(RP.grade(r) || '') : '', rarity = grade === 'gold' ? 'legendary' : (grade === 'plain' ? 'epic' : 'rare');
        const locked = Boolean(r.lk || (typeof NC.invLocked === 'function' && NC.invLocked('r:' + r.id))), bound = Boolean(r.bd), mk = 'rune:' + mkId;
        const up = bound ? 0 : priceOf(mk, typeof FT.refOf === 'function' ? Number(FT.refOf('rune', mkId)) || 0 : 0);
        items.push({ uid: String(r.id), id: 'r:' + r.id, source: 'bag', kind: 'rune', category: 'rune', name: dispName, baseName, rarity, tier, grade, qty: 1, freeQty: bound ? 0 : 1, boundQty: bound ? 1 : 0, locked, bound, tradable: !bound && !locked, desc: [typeof RP.words === 'function' ? RP.words(r) : '', typeof RP.fitsWords === 'function' ? RP.fitsWords(r) : ''].filter(Boolean).join(' · '), icon: iconOf(kindId, 'mat') || iconOf(mkId, 'mat'), marketKey: mk, unitPrice: up, totalPrice: up, npcPrice: typeof RP.priceOf === 'function' ? Number(RP.priceOf(r) || 0) : 0 });
      }
    } catch (_) {}
    try { for (const c of ((typeof G.store === 'function' ? G.store(p) : p.store) || [])) { if (c && c.id) pushGear(c, 'storage', ''); } } catch (_) {}
    try {
      for (const [mid, rawQ] of Object.entries(p.matStore || p.storeMats || {})) {
        const qty = typeof rawQ === 'object' ? ((Number(rawQ.f) || 0) + (Number(rawQ.b) || 0)) : (Number(rawQ) || 0); if (qty <= 0) continue;
        const freeQty = typeof rawQ === 'object' ? Math.max(0, Number(rawQ.f) || 0) : qty, it = NC.MATERIALS?.[mid] || NC.ITEMS?.[mid] || {}, nm = String(it.name || mid), cat = catOf('mat', mid, '', it, nm), mk = mkOf('mat', mid);
        const up = freeQty > 0 ? priceOf(mk, typeof FT.refOf === 'function' ? Number(FT.refOf('mat', mid)) || 0 : 0) : 0;
        items.push({ id: mid, source: 'storage', kind: 'mat', category: cat, name: nm, baseName: nm, rarity: String(it.rarity || (cat === 'card' ? 'epic' : (it.rare ? 'rare' : 'common'))).toLowerCase(), qty, freeQty, boundQty: Math.max(0, qty - freeQty), bound: freeQty <= 0, tradable: freeQty > 0, desc: String(it.abilText || it.desc || it.line || ''), icon: iconOf(mid, 'mat'), marketKey: mk, unitPrice: up, totalPrice: up * freeQty, npcPrice: Number(it.sell || it.price || 0) });
      }
    } catch (_) {}
    return { ok: true, inWorld: true, charName: String(p.name || 'นักเดินทาง'), baseLv: Number(p.lv) || 1, serverName: resolveSrv(), items };
  })()`;
  const state = {
    clients: [],
    loading: false,
    fromCache: false,
    fallbackMode: false,
    lastUpdated: 0,
    viewMode: 'chars', // 'chars' | 'items'
    autoSync: (() => {
      try { return localStorage.getItem(AUTOSYNC_LS_KEY) === '1'; } catch (_) { return false; }
    })(),
    autoSyncTimer: null,
    expandedProfiles: new Set(),
    expandedAggKeys: new Set(),
    withdrawingProfileIds: new Set(),
    bulkStatus: null,
    bulkPollTimer: null,
    localBulkCancel: false,
    tradeStatus: null,
    tradePollTimer: null,
    localTradeCancel: false,
    echoGoldStatus: null,
    echoGoldPollTimer: null,
    echoGoldModalRenderFn: null,
    echoGoldAlertedIds: new Set(),
    filters: {
      query: '',
      category: 'all',
      server: 'all',
      rarity: 'all',
      trade: 'all',
      sort: 'screen_asc',
      includeBag: true,
      includeStorage: false,
      includeEquipped: false,
      onlineOnly: false,
      showEmptyScreens: false
    }
  };

  let shellBuilt = false;
  let searchDebounce = null;
  let activeTipEl = null;
  let lastServerListSig = '';
  let lastCatBarSig = '';
  let lastSummaryHtml = '';
  let lastResultsFingerprint = '';

  function computeResultsFingerprint(clients, summary) {
    const expP = Array.from(state.expandedProfiles).sort().join(',');
    const expA = Array.from(state.expandedAggKeys).sort().join(',');
    const wdP = Array.from(state.withdrawingProfileIds).sort().join(',');
    const f = state.filters;
    const head = [
      state.viewMode,
      f.query, f.category, f.server, f.rarity, f.trade, f.sort,
      f.includeBag ? 1 : 0, f.includeStorage ? 1 : 0, f.includeEquipped ? 1 : 0,
      f.onlineOnly ? 1 : 0, f.showEmptyScreens ? 1 : 0,
      summary.hiddenEmptyScreens,
      expP, expA, wdP
    ].join('|');
    const body = clients.map(cl => {
      const expanded = state.expandedProfiles.has(cl.profileId);
      const vis = state.viewMode === 'items'
        ? cl.matchedItems
        : (expanded ? cl.matchedItems : cl.matchedItems.slice(0, MAX_TILES_COLLAPSED));
      const itemsSig = vis.map(it =>
        `${it.uid || ''}:${it.id || ''}:${it.source || ''}:${it.qty || 0}:${it.refine || 0}:${it.tier || 0}:${it.bound ? 1 : 0}:${it.locked ? 1 : 0}:${it.totalPrice || it.unitPrice || 0}`
      ).join(',');
      return `${cl.profileId}#${cl.online ? 1 : 0}#${cl.charName}#${cl.baseLv}#${cl.serverName}#${cl.matchedCount}#${cl.matchedQty}#${cl.matchedValue}#${cl.scanError || ''}#${itemsSig}`;
    }).join(';;');
    return head + '||' + body;
  }

  function esc(str) {
    if (typeof escapeHTML === 'function') return escapeHTML(str == null ? '' : String(str));
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtG(n) {
    return `${Math.round(Number(n) || 0).toLocaleString()} g`;
  }

  function fmtAgo(ts) {
    const t = Number(ts) || 0;
    if (!t) return 'ยังไม่เคยสแกน';
    const sec = Math.max(0, Math.floor((Date.now() - t) / 1000));
    if (sec < 10) return 'เมื่อสักครู่';
    if (sec < 60) return `${sec} วิก่อน`;
    const min = Math.floor(sec / 60);
    if (min < 60) return `${min} นาทีก่อน`;
    const hr = Math.floor(min / 60);
    return `${hr} ชม.ก่อน`;
  }

  function isTabVisible() {
    const pane = document.getElementById('global-inventory-pane');
    return Boolean(pane && pane.classList.contains('active'));
  }

  function catIcon(cat) {
    const found = CATEGORY_META.find(c => c.key === cat);
    return found ? found.icon : '📦';
  }

  function sourceLabel(src) {
    if (src === 'storage') return 'คลัง';
    if (src === 'equipped') return 'ใส่อยู่';
    return 'กระเป๋า';
  }

  function ensureTooltipEl() {
    let tip = document.getElementById('gi-hover-tooltip');
    if (tip) return tip;
    tip = document.createElement('div');
    tip.id = 'gi-hover-tooltip';
    tip.className = 'gi-tooltip';
    document.body.appendChild(tip);
    return tip;
  }

  function positionTooltip(x, y) {
    const tip = document.getElementById('gi-hover-tooltip');
    if (!tip || tip.style.display === 'none') return;
    const rect = tip.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const tw = rect.width || 310;
    const th = rect.height || 160;
    let left = x + 14;
    let top = y + 14;
    if (left + tw > vw - 10) left = Math.max(10, x - tw - 14);
    if (top + th > vh - 10) top = Math.max(10, y - th - 14);
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  function hideTooltip() {
    activeTipEl = null;
    const tip = document.getElementById('gi-hover-tooltip');
    if (tip) tip.style.display = 'none';
  }

  function showTooltip(el, x, y) {
    const pid = el.getAttribute('data-gi-pid');
    const idx = Number(el.getAttribute('data-gi-idx'));
    const cl = state.clients.find(c => String(c.profileId) === String(pid));
    if (!cl || !Number.isFinite(idx)) return;
    const result = filterInventoryData([cl], state.filters);
    const matched = result.clients[0]?.matchedItems?.[idx];
    if (!matched) return;

    activeTipEl = el;
    const tip = ensureTooltipEl();
    const rMeta = RARITY_LABEL[matched.rarity] || RARITY_LABEL.common;
    const optsHtml = Array.isArray(matched.options) && matched.options.length > 0
      ? `<div style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.18);display:flex;flex-direction:column;gap:2px;">
          ${matched.options.map(o => `<div style="font-size:11px;color:#7dd3fc;">• ${esc(o)}</div>`).join('')}
         </div>`
      : '';
    const descHtml = matched.desc
      ? `<div style="margin-top:5px;font-size:11px;color:#cbd5e1;line-height:1.4;">${esc(matched.desc)}</div>`
      : '';

    tip.innerHTML = `
      <div style="display:flex;align-items:center;gap:9px;">
        <div style="width:36px;height:36px;border-radius:8px;background:#020617;border:1px solid rgba(148,163,184,0.3);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
          ${matched.icon ? `<img src="${esc(matched.icon)}" alt="" style="width:30px;height:30px;object-fit:contain;">` : `<span>${catIcon(matched.category)}</span>`}
        </div>
        <div style="min-width:0;flex:1;">
          <div style="font-size:13px;font-weight:800;color:${rMeta.color};">${esc(matched.name)}</div>
          <div style="font-size:10.5px;color:#94a3b8;display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;">
            <span>${esc(rMeta.text)}</span>
            <span>· 📍 ${esc(sourceLabel(matched.source))}</span>
            <span>· ${esc(cl.charName)}</span>
          </div>
        </div>
      </div>
      ${descHtml}
      ${optsHtml}
      <div style="margin-top:7px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.18);display:flex;justify-content:space-between;gap:8px;font-size:11px;">
        <span>จำนวน: <b style="color:#fde68a;">${(Number(matched.qty) || 1).toLocaleString()}</b>${matched.bound ? ' <span style="color:#f87171;">(ผูกมัด)</span>' : (matched.locked ? ' <span style="color:#fbbf24;">(🔒 ล็อค)</span>' : ' <span style="color:#6ee7b7;">(เทรดได้)</span>')}</span>
        <span>${matched.unitPrice > 0 ? `<b style="color:#fbbf24;">~${fmtG(matched.totalPrice || matched.unitPrice)}</b>` : (matched.npcPrice > 0 ? `ร้าน ${fmtG(matched.npcPrice)}` : '')}</span>
      </div>
      <div style="margin-top:4px;font-size:10px;color:#7dd3fc;">👆 คลิกเพื่อเปิดหน้าต่างกระเป๋าของ ${esc(cl.charName)}</div>
    `;
    tip.style.display = 'block';
    positionTooltip(x, y);
  }

  function ensureShell(pane) {
    if (shellBuilt && pane.querySelector('.gi-wrap')) return;
    shellBuilt = true;
    pane.innerHTML = `
      <div class="gi-wrap">
        <div class="gi-toolbar">
          <div class="gi-row">
            <div class="gi-search-wrap">
              <span class="gi-search-icon">🔍</span>
              <input type="text" id="gi-search-input" class="gi-search-input" placeholder="ค้นหาชื่อไอเทม, การ์ด, รูน, ออปชัน หรือชื่อตัวละคร..." autocomplete="off">
              <button type="button" id="gi-search-clear" class="gi-search-clear" title="ล้างคำค้นหา" style="display:none;">✕</button>
            </div>
            <select id="gi-filter-server" class="gi-select" title="กรองตามเซิร์ฟเวอร์">
              <option value="all">🌐 ทุกเซิร์ฟเวอร์</option>
            </select>
            <select id="gi-filter-rarity" class="gi-select" title="กรองระดับความหายาก">
              <option value="all">⭐ ทุกระดับ</option>
              <option value="legendary+">🟨 ตำนาน+</option>
              <option value="epic+">🟪 อีปิค+</option>
              <option value="rare+">🟦 แรร์+</option>
              <option value="fashion">🌸 แฟชั่น</option>
            </select>
            <select id="gi-filter-trade" class="gi-select" title="กรองสถานะการเทรด">
              <option value="all">🏷️ เทรดได้ & ผูกมัด</option>
              <option value="tradable">✅ เฉพาะเทรดได้</option>
              <option value="bound">🔒 ผูกมัด / ล็อค</option>
            </select>
            <select id="gi-sort-select" class="gi-select" title="เรียงลำดับ">
              <option value="screen_asc">🖥️ เรียงตามจอ / ผู้ถือ</option>
              <option value="match_desc">📦 จำนวนมาก → น้อย</option>
              <option value="value_desc">💰 มูลค่าสูงสุด</option>
            </select>
            <div class="gi-sync-box">
              <label class="gi-toggle-pill ${state.autoSync ? 'active' : ''}" id="gi-autosync-lbl" title="อัปเดตกระเป๋าทุกจอออนไลน์อัตโนมัติทุก 30 วินาทีเฉพาะตอนเปิดแท็บนี้">
                <input type="checkbox" id="gi-chk-autosync" ${state.autoSync ? 'checked' : ''}> Auto 30 วิ
              </label>
              <button type="button" id="gi-btn-echo-gold" class="gi-btn-echo-gold" title="เช็ครูนก้องสีทอง และ รูนกัดกร่อนสีทอง (+5% ขึ้นไป) ในคลังร่วมและตัวรอง Lv>1 ทีละ 2 จอ">✨ เช็ครูนก้อง/กัดกร่อนทอง</button>
              <button type="button" id="gi-btn-item-trade" class="gi-btn-trade" title="เลือกตัวละครผู้รับ แล้วค้นหาไอเทมจากทุกจอมาเทรดรวมที่ตัวเดียว">🤝 เทรดรวมไอเทม</button>
              <button type="button" id="gi-btn-bulk-vault" class="gi-btn-vault" title="เลือกหลายจอเพื่อทยอยกลับค่ายไปดึงของจากคลังทั้งหมดทีละ 1 ตัวตามลำดับ">🏦 ดึงคลังหลายจอ</button>
              <button type="button" id="gi-btn-refresh" class="gi-btn-sync">🔄 สแกนใหม่</button>
            </div>
          </div>

          <div class="gi-cat-bar" id="gi-cat-bar"></div>

          <div class="gi-row gi-row-between">
            <div class="gi-view-switch" role="group" aria-label="สลับมุมมองกระเป๋ารวม">
              <button type="button" class="gi-view-btn active" data-gi-view="chars">👥 แยกตามตัวละคร (ราย ID)</button>
              <button type="button" class="gi-view-btn" data-gi-view="items">📦 รวมตามชื่อไอเทม</button>
            </div>
            <div class="gi-row">
              <label class="gi-toggle-pill active" id="gi-src-bag-lbl">
                <input type="checkbox" id="gi-src-bag" checked> 🎒 กระเป๋า
              </label>
              <label class="gi-toggle-pill" id="gi-src-storage-lbl">
                <input type="checkbox" id="gi-src-storage"> 🏦 คลังค่าย
              </label>
              <label class="gi-toggle-pill" id="gi-src-equipped-lbl">
                <input type="checkbox" id="gi-src-equipped"> 👕 ของสวมใส่
              </label>
              <label class="gi-toggle-pill" id="gi-src-online-lbl">
                <input type="checkbox" id="gi-src-online"> 🟢 ออนไลน์เท่านั้น
              </label>
            </div>
          </div>
        </div>

        <div class="gi-summary-strip" id="gi-summary-strip">⏳ กำลังโหลดข้อมูลกระเป๋าทุกจอ...</div>
        <div id="gi-echo-gold-progress-bar"></div>
        <div id="gi-item-trade-progress-bar"></div>
        <div id="gi-bulk-progress-bar"></div>
        <div id="gi-results-body"></div>
      </div>
    `;

    const searchInput = pane.querySelector('#gi-search-input');
    const clearBtn = pane.querySelector('#gi-search-clear');
    searchInput.addEventListener('input', () => {
      const v = searchInput.value || '';
      clearBtn.style.display = v ? 'flex' : 'none';
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        state.filters.query = v;
        renderResults();
      }, 100);
    });
    clearBtn.addEventListener('click', () => {
      searchInput.value = '';
      clearBtn.style.display = 'none';
      state.filters.query = '';
      renderResults();
    });

    pane.querySelector('#gi-filter-server').addEventListener('change', (e) => {
      state.filters.server = e.target.value || 'all';
      renderResults();
    });
    pane.querySelector('#gi-filter-rarity').addEventListener('change', (e) => {
      state.filters.rarity = e.target.value || 'all';
      renderResults();
    });
    pane.querySelector('#gi-filter-trade').addEventListener('change', (e) => {
      state.filters.trade = e.target.value || 'all';
      renderResults();
    });
    pane.querySelector('#gi-sort-select').addEventListener('change', (e) => {
      state.filters.sort = e.target.value || 'screen_asc';
      renderResults();
    });

    pane.querySelector('#gi-btn-refresh').addEventListener('click', () => fetchOverview(true));
    pane.querySelector('#gi-btn-echo-gold').addEventListener('click', () => openEchoGoldScanDialog());
    pane.querySelector('#gi-btn-item-trade').addEventListener('click', () => openItemTradeDialog());
    pane.querySelector('#gi-btn-bulk-vault').addEventListener('click', () => openBulkVaultDialog());

    const bindSourceCb = (id, lblId, key) => {
      const cb = pane.querySelector(id);
      const lbl = pane.querySelector(lblId);
      cb.addEventListener('change', () => {
        state.filters[key] = cb.checked;
        if (!state.filters.includeBag && !state.filters.includeStorage && !state.filters.includeEquipped && key !== 'onlineOnly') {
          state.filters.includeBag = true;
          pane.querySelector('#gi-src-bag').checked = true;
          pane.querySelector('#gi-src-bag-lbl').classList.add('active');
        }
        lbl.classList.toggle('active', cb.checked);
        renderResults();
      });
    };
    bindSourceCb('#gi-src-bag', '#gi-src-bag-lbl', 'includeBag');
    bindSourceCb('#gi-src-storage', '#gi-src-storage-lbl', 'includeStorage');
    bindSourceCb('#gi-src-equipped', '#gi-src-equipped-lbl', 'includeEquipped');
    bindSourceCb('#gi-src-online', '#gi-src-online-lbl', 'onlineOnly');

    const autoCb = pane.querySelector('#gi-chk-autosync');
    const autoLbl = pane.querySelector('#gi-autosync-lbl');
    autoCb.addEventListener('change', () => {
      state.autoSync = autoCb.checked;
      autoLbl.classList.toggle('active', state.autoSync);
      try { localStorage.setItem(AUTOSYNC_LS_KEY, state.autoSync ? '1' : '0'); } catch (_) {}
      syncAutoSyncTimer();
    });

    pane.querySelectorAll('[data-gi-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.viewMode = btn.getAttribute('data-gi-view') || 'chars';
        pane.querySelectorAll('[data-gi-view]').forEach(b => b.classList.toggle('active', b === btn));
        renderResults();
      });
    });

    const bodyEl = pane.querySelector('#gi-results-body');
    bodyEl.addEventListener('mouseover', (e) => {
      const tile = e.target?.closest?.('[data-gi-tip]');
      if (!tile) {
        if (activeTipEl) hideTooltip();
        return;
      }
      if (tile !== activeTipEl) showTooltip(tile, e.clientX, e.clientY);
    });
    bodyEl.addEventListener('mousemove', (e) => {
      if (!activeTipEl) return;
      positionTooltip(e.clientX, e.clientY);
    });
    bodyEl.addEventListener('mouseleave', hideTooltip);
    pane.addEventListener('scroll', hideTooltip, true);

    bodyEl.addEventListener('click', (e) => {
      const actBtn = e.target?.closest?.('[data-gi-action]');
      if (actBtn) {
        const action = actBtn.getAttribute('data-gi-action');
        const pid = actBtn.getAttribute('data-gi-pid');
        if (action === 'bag' && pid && typeof window.openNightcampCharacterModal === 'function') {
          window.openNightcampCharacterModal(pid, 'bag');
        } else if (action === 'withdraw-vault' && pid) {
          withdrawSingleProfileVault(pid);
        } else if (action === 'open-item' && pid && typeof window.openNightcampCharacterModal === 'function') {
          const src = actBtn.getAttribute('data-gi-src') || 'bag';
          const cat = actBtn.getAttribute('data-gi-cat') || 'all';
          const q = actBtn.getAttribute('data-gi-q') || '';
          hideTooltip();
          window.openNightcampCharacterModal(
            pid,
            src === 'storage' ? 'storage' : 'bag',
            undefined,
            { searchQuery: q, bagSubCat: src === 'storage' ? 'all' : cat }
          );
        } else if (action === 'market' && pid && typeof window.openNightcampCharacterModal === 'function') {
          window.openNightcampCharacterModal(pid, 'cmarket', 'sell');
        } else if (action === 'focus' && pid) {
          fetch(`/api/profiles/${encodeURIComponent(pid)}/focus-window`, { method: 'POST' }).catch(() => {});
        } else if (action === 'expand-card' && pid) {
          if (state.expandedProfiles.has(pid)) state.expandedProfiles.delete(pid);
          else state.expandedProfiles.add(pid);
          renderResults();
        } else if (action === 'toggle-agg') {
          const key = actBtn.getAttribute('data-gi-agg-key');
          if (key) {
            if (state.expandedAggKeys.has(key)) state.expandedAggKeys.delete(key);
            else state.expandedAggKeys.add(key);
            renderResults();
          }
        } else if (action === 'show-empty') {
          state.filters.showEmptyScreens = !state.filters.showEmptyScreens;
          renderResults();
        }
        return;
      }

      const tile = e.target?.closest?.('[data-gi-tip]');
      if (tile && typeof window.openNightcampCharacterModal === 'function') {
        const pid = tile.getAttribute('data-gi-pid');
        const src = tile.getAttribute('data-gi-src') || 'bag';
        const cat = tile.getAttribute('data-gi-cat') || 'all';
        const q = tile.getAttribute('data-gi-q') || '';
        hideTooltip();
        window.openNightcampCharacterModal(
          pid,
          src === 'storage' ? 'storage' : 'bag',
          undefined,
          { searchQuery: q, bagSubCat: src === 'storage' ? 'all' : cat }
        );
      }
    });
  }

  function updateServerDropdown() {
    const sel = document.getElementById('gi-filter-server');
    if (!sel) return;
    const prev = state.filters.server;
    const servers = Array.from(new Set(state.clients.map(c => String(c.serverName || '').trim()).filter(Boolean))).sort();
    const sig = servers.join('|');
    if (sig !== lastServerListSig || sel.options.length === 0) {
      sel.innerHTML = `<option value="all">🌐 ทุกเซิร์ฟเวอร์</option>` +
        servers.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
      lastServerListSig = sig;
    }
    const nextVal = servers.includes(prev) ? prev : 'all';
    if (sel.value !== nextVal) sel.value = nextVal;
    state.filters.server = nextVal;
  }

  function renderCategoryBar(catCounts) {
    const bar = document.getElementById('gi-cat-bar');
    if (!bar) return;
    const sig = state.filters.category + '|' + CATEGORY_META.map(c => `${c.key}:${Number(catCounts?.[c.key] || 0)}`).join(',');
    if (sig === lastCatBarSig && bar.children.length > 0) return;
    lastCatBarSig = sig;
    bar.innerHTML = CATEGORY_META.map(c => {
      const cnt = Number(catCounts?.[c.key] || 0);
      const active = state.filters.category === c.key;
      return `<button type="button" class="gi-cat-btn ${active ? 'active' : ''}" data-gi-cat-btn="${c.key}">
        <span>${c.icon}</span><span>${esc(c.label)}</span><span class="gi-cat-count">${cnt.toLocaleString()}</span>
      </button>`;
    }).join('');
    bar.querySelectorAll('[data-gi-cat-btn]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.filters.category = btn.getAttribute('data-gi-cat-btn') || 'all';
        renderResults();
      });
    });
  }

  function renderItemTileHtml(pid, it, idx) {
    const rCls = `rarity-${esc(it.rarity || 'common')}`;
    const showSrc = it.source === 'storage' || it.source === 'equipped';
    return `
      <div class="gi-item-tile ${rCls}" data-gi-tip="1" data-gi-pid="${esc(pid)}" data-gi-idx="${idx}" data-gi-src="${esc(it.source || 'bag')}" data-gi-cat="${esc(it.category || 'all')}" data-gi-q="${esc(it.baseName || it.name || '')}">
        ${it.refine > 0 ? `<span class="gi-tile-ref">+${it.refine}</span>` : (it.tier > 0 ? `<span class="gi-tile-ref">T${it.tier}</span>` : '')}
        ${Number(it.qty) > 1 ? `<span class="gi-tile-qty">×${Number(it.qty).toLocaleString()}</span>` : ''}
        ${showSrc ? `<span class="gi-tile-src ${esc(it.source)}">${sourceLabel(it.source)}</span>` : ''}
        ${it.bound ? `<span class="gi-tile-lock" title="ผูกมัดตัวละคร">⛔</span>` : (it.locked ? `<span class="gi-tile-lock" title="ล็อคไว้">🔒</span>` : '')}
        <div class="gi-tile-icon-box">
          ${it.icon ? `<img src="${esc(it.icon)}" alt="" loading="lazy">` : `<span class="gi-tile-emoji">${catIcon(it.category)}</span>`}
        </div>
        <div class="gi-tile-name">${esc(it.name)}</div>
        ${it.unitPrice > 0 ? `<div class="gi-tile-price">~${fmtG(it.totalPrice || it.unitPrice)}</div>` : ''}
      </div>
    `;
  }

  function replaceBodyPreservingScroll(pane, bodyEl, html) {
    const prevPaneTop = pane ? pane.scrollTop : 0;
    const prevBodyTop = bodyEl ? bodyEl.scrollTop : 0;
    const prevWinY = typeof window !== 'undefined' ? (window.scrollY || document.documentElement?.scrollTop || 0) : 0;
    bodyEl.innerHTML = html;
    if (pane && prevPaneTop > 0) pane.scrollTop = prevPaneTop;
    if (bodyEl && prevBodyTop > 0) bodyEl.scrollTop = prevBodyTop;
    if (typeof window !== 'undefined' && prevWinY > 0 && Math.abs((window.scrollY || 0) - prevWinY) > 4) {
      try { window.scrollTo(0, prevWinY); } catch (_) {}
    }
  }

  function renderResults() {
    const pane = document.getElementById('global-inventory-pane');
    if (!pane) return;
    ensureShell(pane);

    const { hasItemFilter, clients, summary } = filterInventoryData(state.clients, state.filters);
    renderCategoryBar(summary.categoryCounts);

    const tabBadge = document.getElementById('tab-count-inventory');
    if (tabBadge) {
      const compactCount = formatCompactBadgeCount(summary.totalQty);
      if (tabBadge.textContent !== compactCount) tabBadge.textContent = compactCount;
      tabBadge.title = `${summary.totalQty.toLocaleString()} ชิ้น`;
    }

    const strip = document.getElementById('gi-summary-strip');
    if (strip) {
      strip.classList.toggle('filtered', hasItemFilter);
      const syncTag = state.loading
        ? `<span style="color:#7dd3fc;">⏳ กำลังสแกนสดทุกจอออนไลน์...</span>`
        : `<span style="color:#94a3b8;">${state.fallbackMode ? '⚡ โหมดสำรอง (รีสตาร์ท Manager เพื่อใช้สแกนเร็วเต็มรูปแบบ) · ' : ''}อัปเดต ${fmtAgo(state.lastUpdated)}</span>`;
      const stripHtml = `
        <div class="gi-kpis">
          <span>${hasItemFilter ? '🎯 ผลที่กรอง:' : '🎒 แสดงไอเทมทั้งหมด:'}</span>
          <span class="gi-kpi-pill">รวม ${summary.totalQty.toLocaleString()} ชิ้น (${summary.distinctItemCount.toLocaleString()} ชนิด)</span>
          <span class="gi-kpi-pill">พบใน ${summary.matchedScreens}/${summary.totalScreens} จอ (ออนไลน์ ${summary.onlineScreens})</span>
          ${summary.totalValue > 0 ? `<span class="gi-kpi-pill gold">💰 มูลค่าตลาดประเมิน ~${fmtG(summary.totalValue)}</span>` : ''}
          ${hasItemFilter ? `<button type="button" id="gi-btn-reset-all" class="gi-btn-reset">✕ ล้างฟิลเตอร์</button>` : ''}
        </div>
        <div>${syncTag}</div>
      `;
      if (stripHtml !== lastSummaryHtml) {
        strip.innerHTML = stripHtml;
        lastSummaryHtml = stripHtml;
        const rstBtn = strip.querySelector('#gi-btn-reset-all');
        if (rstBtn) {
          rstBtn.addEventListener('click', () => {
            state.filters.query = '';
            state.filters.category = 'all';
            state.filters.rarity = 'all';
            state.filters.trade = 'all';
            state.filters.showEmptyScreens = false;
            const inp = document.getElementById('gi-search-input');
            const clr = document.getElementById('gi-search-clear');
            if (inp) inp.value = '';
            if (clr) clr.style.display = 'none';
            const rr = document.getElementById('gi-filter-rarity');
            const tr = document.getElementById('gi-filter-trade');
            if (rr) rr.value = 'all';
            if (tr) tr.value = 'all';
            renderResults();
          });
        }
      }
    }

    const bodyEl = document.getElementById('gi-results-body');
    if (!bodyEl) return;

    if (state.clients.length === 0 && state.loading) {
      if (lastResultsFingerprint !== '__loading__') {
        lastResultsFingerprint = '__loading__';
        bodyEl.innerHTML = (typeof window !== 'undefined' && window.PmSkeleton && typeof window.PmSkeleton.renderRows === 'function')
          ? `<div class="gi-skeleton-list">${window.PmSkeleton.renderRows(8)}</div>`
          : `<div class="gi-empty-state"><div style="font-size:28px;">⏳</div><div>กำลังสแกนกระเป๋าจากทุกจอที่ออนไลน์...</div></div>`;
      }
      return;
    }

    if (clients.length === 0) {
      const emptyKey = `__empty__:${summary.hiddenEmptyScreens}`;
      if (lastResultsFingerprint !== emptyKey) {
        lastResultsFingerprint = emptyKey;
        bodyEl.innerHTML = `
          <div class="gi-empty-state">
            <div style="font-size:32px;">🎒</div>
            <div style="font-size:14px;font-weight:700;color:#e2e8f0;">ไม่พบไอเทมที่ตรงกับเงื่อนไขที่เลือก</div>
            <div style="font-size:12px;">${summary.hiddenEmptyScreens > 0 ? `ซ่อน ${summary.hiddenEmptyScreens} จอที่ไม่มีไอเทมตรงกับเงื่อนไข` : 'ลองเปลี่ยนหมวดหมู่หรือกด "🔄 สแกนใหม่" เพื่ออัปเดตข้อมูล'}</div>
          </div>
        `;
      }
      return;
    }

    const fingerprint = computeResultsFingerprint(clients, summary);
    if (fingerprint === lastResultsFingerprint && bodyEl.children.length > 0) {
      return;
    }

    if (state.viewMode === 'items') {
      const agg = aggregateFilteredItems(clients, state.filters.sort);
      if (agg.length === 0) {
        lastResultsFingerprint = '__agg_empty__';
        bodyEl.innerHTML = `<div class="gi-empty-state"><div style="font-size:28px;">📦</div><div>ยังไม่มีไอเทมสำหรับรวมรายการในเงื่อนไขนี้</div></div>`;
        return;
      }
      const aggHtml = `<div class="gi-agg-list">` + agg.map(g => {
        const expanded = state.expandedAggKeys.has(g.key);
        const rMeta = RARITY_LABEL[g.rarity] || RARITY_LABEL.common;
        return `
          <div class="gi-agg-card">
            <div class="gi-agg-head" data-gi-action="toggle-agg" data-gi-agg-key="${esc(g.key)}">
              <div class="gi-agg-left">
                <div style="width:36px;height:36px;border-radius:8px;background:#020617;border:1px solid rgba(148,163,184,0.3);display:flex;align-items:center;justify-content:center;flex-shrink:0;">
                  ${g.icon ? `<img src="${esc(g.icon)}" alt="" style="width:30px;height:30px;object-fit:contain;">` : `<span>${catIcon(g.category)}</span>`}
                </div>
                <div>
                  <div style="font-size:13.5px;font-weight:800;color:${rMeta.color};">${esc(g.name)}</div>
                  <div style="font-size:11px;color:#94a3b8;">${catIcon(g.category)} ${esc(CATEGORY_META.find(c => c.key === g.category)?.label || '')}${g.unitPrice > 0 ? ` · ตลาด ~${fmtG(g.unitPrice)}/ชิ้น` : ''}</div>
                </div>
              </div>
              <div class="gi-agg-right">
                <span class="gi-kpi-pill">รวม ×${g.totalQty.toLocaleString()} ชิ้น</span>
                <span class="gi-kpi-pill">👥 ${g.holderCount} จอ</span>
                ${g.totalValue > 0 ? `<span class="gi-kpi-pill gold">~${fmtG(g.totalValue)}</span>` : ''}
                <span style="color:#7dd3fc;font-size:12px;font-weight:700;">${expanded ? '▲ ซ่อนรายจอ' : '▼ ดูรายจอ'}</span>
              </div>
            </div>
            ${expanded ? `
              <div class="gi-agg-holders">
                ${g.holders.map(h => `
                  <div class="gi-holder-row">
                    <div class="gi-char-title-row">
                      <span class="gi-screen-badge">${esc(h.profileName)}</span>
                      <span style="font-weight:700;color:#f8fafc;">${esc(h.charName)}</span>
                      <span class="gi-lv-pill">Lv.${h.baseLv}</span>
                      ${h.serverName ? `<span class="gi-srv-pill">${esc(h.serverName)}</span>` : ''}
                      <span class="gi-status-pill ${h.online ? 'online' : 'cached'}">${h.online ? '🟢 ออนไลน์' : '⚪ ออฟไลน์'}</span>
                    </div>
                    <div class="gi-char-actions">
                      <span class="gi-match-badge">×${h.qty.toLocaleString()} (${h.sources.map(sourceLabel).join(', ')})</span>
                      ${h.value > 0 ? `<span class="gi-kpi-pill gold">~${fmtG(h.value)}</span>` : ''}
                      <button type="button" class="gi-act-btn" data-gi-action="open-item" data-gi-pid="${esc(h.profileId)}" data-gi-src="${esc(h.sources[0] || 'bag')}" data-gi-cat="${esc(g.category)}" data-gi-q="${esc(g.name)}">🎒 เปิดกระเป๋า</button>
                      ${h.online ? `<button type="button" class="gi-act-btn" data-gi-action="focus" data-gi-pid="${esc(h.profileId)}">🪟 โฟกัสจอ</button>` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        `;
      }).join('') + `</div>`;
      lastResultsFingerprint = fingerprint;
      replaceBodyPreservingScroll(pane, bodyEl, aggHtml);
      return;
    }

    // Per-ID view (Draft A default)
    let html = `<div class="gi-char-list">` + clients.map(cl => {
      const expanded = state.expandedProfiles.has(cl.profileId);
      const visibleItems = expanded ? cl.matchedItems : cl.matchedItems.slice(0, MAX_TILES_COLLAPSED);
      const remaining = Math.max(0, cl.matchedItems.length - visibleItems.length);
      return `
        <div class="gi-char-card ${cl.online ? 'online' : 'offline'}">
          <div class="gi-char-head">
            <div class="gi-char-title-row">
              <span class="gi-screen-badge">${esc(cl.profileName)}</span>
              <span class="gi-char-name">${esc(cl.charName)}</span>
              <span class="gi-lv-pill">Lv.${cl.baseLv}</span>
              ${cl.serverName ? `<span class="gi-srv-pill">${esc(cl.serverName)}</span>` : ''}
              <span class="gi-status-pill ${cl.online ? 'online' : 'cached'}">${cl.online ? '🟢 ออนไลน์' : `⚪ แคช (${fmtAgo(cl.lastScannedAt)})`}</span>
            </div>
            <div class="gi-char-actions">
              <span class="gi-match-badge">พบ ${cl.matchedCount} รายการ (${cl.matchedQty.toLocaleString()} ชิ้น)${cl.matchedValue > 0 ? ` · ~${fmtG(cl.matchedValue)}` : ''}</span>
              ${cl.online ? `<button type="button" class="gi-act-btn vault" data-gi-action="withdraw-vault" data-gi-pid="${esc(cl.profileId)}" ${state.withdrawingProfileIds.has(cl.profileId) ? 'disabled' : ''} title="ให้ตัวละครกลับค่ายไปดึงของทั้งหมดจากคลังร่วม + คลังค่าย">${state.withdrawingProfileIds.has(cl.profileId) ? '⏳ กำลังดึงคลัง...' : '🏦 ดึงคลังทั้งหมด'}</button>` : ''}
              <button type="button" class="gi-act-btn" data-gi-action="bag" data-gi-pid="${esc(cl.profileId)}">🎒 กระเป๋า</button>
              <button type="button" class="gi-act-btn" data-gi-action="market" data-gi-pid="${esc(cl.profileId)}">🏪 ตลาดกลาง</button>
              ${cl.online ? `<button type="button" class="gi-act-btn" data-gi-action="focus" data-gi-pid="${esc(cl.profileId)}">🪟 โฟกัสจอ</button>` : ''}
            </div>
          </div>
          ${visibleItems.length > 0 ? `
            <div class="gi-item-grid">
              ${visibleItems.map((it, idx) => renderItemTileHtml(cl.profileId, it, idx)).join('')}
            </div>
            ${cl.matchedItems.length > MAX_TILES_COLLAPSED ? `
              <button type="button" class="gi-show-more-btn" data-gi-action="expand-card" data-gi-pid="${esc(cl.profileId)}">
                ${expanded ? '▲ ย่อรายการลง' : `▼ ดูเพิ่มอีก ${remaining} รายการ (ทั้งหมด ${cl.matchedItems.length})`}
              </button>
            ` : ''}
          ` : `
            <div style="font-size:12px;color:#64748b;padding:4px 2px;">${esc(cl.scanError || 'ไม่มีไอเทมในเงื่อนไขที่เลือก')}</div>
          `}
        </div>
      `;
    }).join('') + `</div>`;

    if (summary.hiddenEmptyScreens > 0) {
      html += `
        <div class="gi-hidden-footer">
          <span>ซ่อน ${summary.hiddenEmptyScreens} จอที่ไม่มีไอเทมตรงกับตัวกรองอยู่</span>
          <button type="button" class="gi-act-btn" data-gi-action="show-empty">👁️ แสดงจอที่ไม่มีของด้วย</button>
        </div>
      `;
    }
    lastResultsFingerprint = fingerprint;
    replaceBodyPreservingScroll(pane, bodyEl, html);
  }

  async function fetchOverviewViaClientFallback(cachedOnly = false) {
    let profiles = Array.isArray(window.currentProfiles) && window.currentProfiles.length > 0 ? window.currentProfiles : [];
    if (profiles.length === 0) {
      const pRes = await fetch('/api/profiles');
      const pJson = await pRes.json();
      profiles = Array.isArray(pJson) ? pJson : (Array.isArray(pJson?.profiles) ? pJson.profiles : []);
    }
    let stored = {};
    try { stored = JSON.parse(localStorage.getItem(FALLBACK_CACHE_LS_KEY) || '{}') || {}; } catch (_) { stored = {}; }

    if (cachedOnly) {
      state.clients = profiles.map(p => {
        const pid = String(p.id);
        const c = stored[pid];
        return {
          profileId: pid,
          profileName: p.name || pid,
          charName: c?.charName || p.charName || p.lastCharName || p.name || pid,
          serverName: c?.serverName || p.serverName || '',
          baseLv: Number(c?.baseLv ?? p.liveState?.baseLv ?? p.baseLv ?? 1) || 1,
          online: Boolean(p.isRunning),
          hasData: Boolean(c && Array.isArray(c.items)),
          fromCache: true,
          lastScannedAt: Number(c?.lastScannedAt || 0),
          items: Array.isArray(c?.items) ? c.items : []
        };
      });
      state.fromCache = true;
      state.fallbackMode = true;
      updateServerDropdown();
      renderResults();
      return;
    }

    const out = new Array(profiles.length);
    let cursor = 0;
    const worker = async () => {
      while (cursor < profiles.length) {
        const idx = cursor++;
        const p = profiles[idx];
        const pid = String(p.id);
        const prev = stored[pid];
        const online = Boolean(p.isRunning);
        let live = null;
        if (online) {
          try {
            const evRes = await fetch(`/api/profiles/${encodeURIComponent(pid)}/client-action`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ type: 'eval', code: CLIENT_FALLBACK_SCAN_CODE })
            });
            if (evRes.ok) {
              const evJson = await evRes.json();
              const candidate = evJson?.result?.result || evJson?.result || evJson;
              if (candidate && candidate.ok && Array.isArray(candidate.items)) live = candidate;
            }
          } catch (_) {}
        }
        if (live) {
          const snap = {
            profileId: pid,
            profileName: p.name || pid,
            charName: live.charName || p.charName || p.lastCharName || p.name || pid,
            serverName: live.serverName || p.serverName || '',
            baseLv: Number(live.baseLv) || 1,
            online: true,
            hasData: true,
            fromCache: false,
            lastScannedAt: Date.now(),
            items: live.items
          };
          stored[pid] = snap;
          out[idx] = snap;
        } else if (prev && Array.isArray(prev.items)) {
          out[idx] = Object.assign({}, prev, {
            profileName: p.name || prev.profileName || pid,
            online,
            fromCache: true
          });
        } else {
          out[idx] = {
            profileId: pid,
            profileName: p.name || pid,
            charName: p.charName || p.lastCharName || p.name || pid,
            serverName: p.serverName || '',
            baseLv: Number(p.liveState?.baseLv ?? p.baseLv ?? 1) || 1,
            online,
            hasData: false,
            fromCache: false,
            lastScannedAt: 0,
            scanError: online ? 'ตัวละครยังไม่ได้เข้าโลกเกม' : 'ยังไม่มีข้อมูลแคชของจอนี้',
            items: []
          };
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, Math.max(1, profiles.length)) }, () => worker()));
    try { localStorage.setItem(FALLBACK_CACHE_LS_KEY, JSON.stringify(stored)); } catch (_) {}
    state.clients = out;
    state.fromCache = false;
    state.fallbackMode = true;
    state.lastUpdated = Date.now();
    updateServerDropdown();
    renderResults();
  }

  async function fetchOverview(forceRefresh = true, cachedOnly = false) {
    if (state.loading && !cachedOnly) return;
    if (!cachedOnly) {
      state.loading = true;
      if (state.clients.length === 0 && isTabVisible()) renderResults();
    }
    const btn = document.getElementById('gi-btn-refresh');
    if (btn && !cachedOnly) {
      btn.disabled = true;
      btn.textContent = '⏳ กำลังสแกน...';
    }
    try {
      const qs = cachedOnly ? '?cachedOnly=1' : `?refresh=${forceRefresh ? '1' : '0'}`;
      const res = await fetch(`/api/inventory/overview${qs}`);
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !ct.includes('application/json')) {
        await fetchOverviewViaClientFallback(cachedOnly);
        return;
      }
      const data = await res.json();
      if (data && data.success && Array.isArray(data.clients)) {
        state.clients = data.clients;
        state.fromCache = Boolean(data.fromCache);
        state.fallbackMode = false;
        state.lastUpdated = Number(data.timestamp) || Date.now();
        updateServerDropdown();
        renderResults();
      }
    } catch (_) {
      try { await fetchOverviewViaClientFallback(cachedOnly); } catch (__) {}
    } finally {
      if (!cachedOnly) {
        state.loading = false;
        if (btn) {
          btn.disabled = false;
          btn.textContent = '🔄 สแกนใหม่';
        }
        renderResults();
      }
    }
  }

  function toast(msg, kind = 'info') {
    if (typeof showToast === 'function') showToast(msg, kind);
  }

  async function withdrawCampStorageFallback(pid) {
    const code = `(async () => {
      const NC = window.NC, game = NC?.game, p = game?.player;
      if (!NC || !game || !p) return { ok: false, withdrawnStoreItems: 0 };
      if (game.mapId === 'puppetroom') return { ok: false, withdrawnStoreItems: 0 };
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      let count = 0;
      try {
        const G = NC.GEAR || {};
        const cap = Number(NC.BAG_CAP || p.bagCap || 40);
        for (const g of ((typeof G.store === 'function' ? G.store(p) : p.store) || []).slice()) {
          if (!g || !g.u) continue;
          if (((typeof G.bag === 'function' ? G.bag(p) : p.bag) || []).length >= cap) break;
          if (typeof G.withdraw === 'function') { G.withdraw(game, g.u); count++; await sleep(200); }
        }
      } catch (_) {}
      try {
        for (const [mid, rawQ] of Object.entries(p.matStore || p.storeMats || {})) {
          const qty = typeof rawQ === 'object' ? ((Number(rawQ.f) || 0) + (Number(rawQ.b) || 0)) : (Number(rawQ) || 0);
          if (qty <= 0) continue;
          if (typeof NC.MatStore?.send === 'function') { NC.MatStore.send('take', mid, qty); count++; await sleep(160); }
        }
      } catch (_) {}
      return { ok: true, withdrawnStoreItems: count };
    })()`;
    try {
      const r = await fetch(`/api/profiles/${encodeURIComponent(pid)}/client-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'eval', code })
      });
      if (!r.ok) return 0;
      const j = await r.json();
      const out = j?.result?.result || j?.result || j;
      return Number(out?.withdrawnStoreItems) || 0;
    } catch (_) {
      return 0;
    }
  }

  async function withdrawSingleProfileVault(pid, opts = {}, silent = false) {
    if (!pid || state.withdrawingProfileIds.has(pid)) return { success: false, error: 'กำลังดึงของอยู่' };
    state.withdrawingProfileIds.add(pid);
    renderResults();
    const cl = state.clients.find(c => String(c.profileId) === String(pid));
    const label = cl ? `${cl.profileName} (${cl.charName})` : pid;
    if (!silent) toast(`🏦 กำลังให้ ${label} กลับค่ายดึงของจากคลังทั้งหมด...`, 'info');
    try {
      const includeSharedVault = opts.includeSharedVault !== false;
      const includeCampStorage = opts.includeCampStorage !== false;
      const res = await fetch(`/api/profiles/${encodeURIComponent(pid)}/withdraw-vault`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ includeSharedVault, includeCampStorage })
      });
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      let data = ct.includes('application/json') ? await res.json() : { success: false };
      if (data && data.success && data.withdrawnStoreItems === undefined && includeCampStorage) {
        const extraStore = await withdrawCampStorageFallback(pid);
        data.withdrawnStoreItems = extraStore;
        if (extraStore > 0) {
          data.summary = `${data.summary || '🏦 ดึงคลังร่วมสำเร็จ'} · ดึงคลังค่าย ${extraStore} รายการ`;
        }
      }
      if (!silent) {
        if (data && data.success) {
          toast(`${label}: ${data.summary || 'ดึงของจากคลังเรียบร้อย'}`, 'success');
          fetchOverview(true, false);
        } else {
          toast(`⚠️ ${label}: ${data?.error || 'ดึงของจากคลังไม่สำเร็จ'}`, 'error');
        }
      }
      return data;
    } catch (err) {
      if (!silent) toast(`⚠️ ${label}: ${err?.message || 'เกิดข้อผิดพลาด'}`, 'error');
      return { success: false, error: err?.message || 'failed' };
    } finally {
      state.withdrawingProfileIds.delete(pid);
      renderResults();
    }
  }

  function renderBulkProgressBanner() {
    const host = document.getElementById('gi-bulk-progress-bar');
    if (!host) return;
    const st = state.bulkStatus;
    if (!st || (!st.active && st.total === 0)) {
      host.innerHTML = '';
      return;
    }
    const doneCount = (Number(st.completed) || 0) + (Number(st.failed) || 0);
    const total = Math.max(1, Number(st.total) || 1);
    const pct = Math.min(100, Math.round((doneCount / total) * 100));
    const latest = Array.isArray(st.results) ? st.results.slice(0, 4) : [];
    host.innerHTML = `
      <div class="gi-bulk-progress ${st.active ? '' : 'done'}">
        <div class="gi-row gi-row-between">
          <div style="font-size:12.5px;font-weight:700;color:${st.active ? '#fde68a' : '#6ee7b7'};">
            ${st.active
              ? `⏳ กำลังทยอยดึงของจากคลังทีละจอ (${doneCount + 1}/${total}) · ตอนนี้: <b>${esc(st.currentProfileName)}${st.currentCharName ? ` (${esc(st.currentCharName)})` : ''}</b>`
              : (st.cancelled ? `⏹️ หยุดคิวดึงคลังแล้ว (${doneCount}/${total} จอ)` : `✅ ทยอยดึงของจากคลังครบแล้ว ${st.completed}/${total} จอ${st.failed > 0 ? ` (ข้าม/ไม่สำเร็จ ${st.failed})` : ''}`)}
          </div>
          <div class="gi-row">
            ${st.active
              ? `<button type="button" id="gi-btn-cancel-bulk" class="gi-btn-reset">⏹ หยุดคิวที่เหลือ</button>`
              : `<button type="button" id="gi-btn-dismiss-bulk" class="gi-act-btn">✕ ซ่อนแถบนี้</button>`}
          </div>
        </div>
        <div class="gi-bulk-bar-track"><div class="gi-bulk-bar-fill" style="width:${pct}%"></div></div>
        ${latest.length > 0 ? `
          <div class="gi-row" style="gap:6px;">
            ${latest.map(r => `<span class="gi-kpi-pill" style="font-size:11px;border-color:${r.ok ? 'rgba(52,211,153,0.4)' : 'rgba(248,113,113,0.4)'};color:${r.ok ? '#a7f3d0' : '#fca5a5'};">${r.ok ? '✅' : '⚠️'} ${esc(r.profileName)}: ${esc(r.summary || (r.ok ? 'สำเร็จ' : 'ไม่สำเร็จ'))}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
    const cancelBtn = host.querySelector('#gi-btn-cancel-bulk');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', async () => {
        state.localBulkCancel = true;
        try {
          const r = await fetch('/api/inventory/withdraw-vault-cancel', { method: 'POST' });
          const ct = String(r.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('application/json')) {
            const j = await r.json();
            if (j?.status) state.bulkStatus = j.status;
          }
        } catch (_) {}
        renderBulkProgressBanner();
      });
    }
    const dismissBtn = host.querySelector('#gi-btn-dismiss-bulk');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => {
        state.bulkStatus = null;
        renderBulkProgressBanner();
      });
    }
  }

  async function pollBulkVaultStatus(onceOnly = false) {
    if (state.bulkPollTimer && !onceOnly) {
      clearTimeout(state.bulkPollTimer);
      state.bulkPollTimer = null;
    }
    try {
      const res = await fetch('/api/inventory/withdraw-vault-status');
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !ct.includes('application/json')) return;
      const data = await res.json();
      if (data && data.success && data.status) {
        const wasActive = Boolean(state.bulkStatus?.active);
        state.bulkStatus = data.status;
        renderBulkProgressBanner();
        if (data.status.active && isTabVisible()) {
          state.bulkPollTimer = setTimeout(() => pollBulkVaultStatus(false), 2000);
        } else if (wasActive && !data.status.active) {
          fetchOverview(true, false);
        }
      }
    } catch (_) {}
  }

  async function runLocalSequentialBulkWithdraw(profileIds, opts) {
    state.localBulkCancel = false;
    state.bulkStatus = {
      active: true,
      cancelled: false,
      total: profileIds.length,
      completed: 0,
      failed: 0,
      currentProfileId: null,
      currentProfileName: '',
      currentCharName: '',
      options: { ...opts },
      results: []
    };
    renderBulkProgressBanner();
    for (let i = 0; i < profileIds.length; i++) {
      if (state.localBulkCancel) {
        state.bulkStatus.cancelled = true;
        break;
      }
      const pid = profileIds[i];
      const cl = state.clients.find(c => String(c.profileId) === String(pid));
      state.bulkStatus.currentProfileId = pid;
      state.bulkStatus.currentProfileName = cl?.profileName || pid;
      state.bulkStatus.currentCharName = cl?.charName || '';
      renderBulkProgressBanner();

      const r = await withdrawSingleProfileVault(pid, opts, true);
      if (r && r.success) state.bulkStatus.completed++;
      else state.bulkStatus.failed++;
      state.bulkStatus.results.unshift({
        profileId: pid,
        profileName: state.bulkStatus.currentProfileName,
        charName: r?.charName || state.bulkStatus.currentCharName,
        ok: Boolean(r && r.success),
        summary: String(r?.summary || r?.error || '')
      });
      renderBulkProgressBanner();
      if (i < profileIds.length - 1 && !state.localBulkCancel) {
        await new Promise(resolve => setTimeout(resolve, 1800));
      }
    }
    state.bulkStatus.active = false;
    state.bulkStatus.currentProfileId = null;
    renderBulkProgressBanner();
    fetchOverview(true, false);
  }

  function openBulkVaultDialog() {
    const existing = document.getElementById('gi-bulk-vault-modal');
    if (existing) existing.remove();

    const getClientsList = () => {
      if (Array.isArray(state.clients) && state.clients.length > 0) return state.clients;
      if (Array.isArray(window.currentProfiles) && window.currentProfiles.length > 0) {
        return window.currentProfiles.map(p => {
          const st = p && p.isRunning ? p.liveState : null;
          return {
            profileId: String(p.id),
            profileName: p.name || String(p.id),
            charName: (st && st.charName) || p.lastCharName || p.name || String(p.id),
            serverName: (st && st.serverName) || p.serverName || '',
            baseLv: Number((st && st.baseLv) ?? p.baseLv ?? 1) || 1,
            online: Boolean(p.isRunning),
            vaultCoins: Number((st && st.vaultCoins) ?? p.lastVaultCoins ?? 0) || 0,
            storageItemCount: 0,
            items: []
          };
        });
      }
      return [];
    };

    const initialClients = getClientsList();
    const onlineClients = initialClients.filter(c => c && c.online);
    const selectedIds = new Set(onlineClients.map(c => c.profileId));
    let searchQ = '';
    let srvFilter = state.filters.server || 'all';

    const modal = document.createElement('div');
    modal.id = 'gi-bulk-vault-modal';
    modal.className = 'gi-bulk-modal-backdrop';
    const servers = Array.from(new Set(initialClients.map(c => String(c.serverName || '').trim()).filter(Boolean))).sort();

    modal.innerHTML = `
      <div class="gi-bulk-modal-card">
        <div style="padding:13px 16px;border-bottom:1px solid rgba(148,163,184,0.18);display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div style="font-size:15px;font-weight:800;color:#fde68a;">🏦 ดึงของจากคลังหลายจอ (ทยอยกลับเมืองทีละตัว)</div>
            <div style="font-size:11.5px;color:#94a3b8;margin-top:2px;">เลือกจอที่ต้องการ ระบบจะให้ตัวละครค่อยๆ กลับค่ายไปดึงของทีละ 1 จอตามลำดับ ไม่กลับพร้อมกัน</div>
          </div>
          <button type="button" id="gi-bm-close" class="gi-act-btn">✕ ปิด</button>
        </div>

        <div style="padding:10px 16px;border-bottom:1px solid rgba(148,163,184,0.14);display:flex;flex-direction:column;gap:8px;background:rgba(2,6,23,0.45);">
          <div class="gi-row">
            <label class="gi-toggle-pill active"><input type="checkbox" id="gi-bm-shared" checked> 🏦 ดึงคลังร่วมไอดี + เงินจาก Renew</label>
            <label class="gi-toggle-pill active"><input type="checkbox" id="gi-bm-camp" checked> 📦 ดึงคลังค่ายตัวละครด้วย</label>
          </div>
          <div class="gi-row">
            <input type="text" id="gi-bm-search" class="gi-search-input" style="flex:1 1 200px;padding-left:10px;" placeholder="🔍 ค้นหาชื่อจอ / ชื่อตัวละคร...">
            <select id="gi-bm-server" class="gi-select">
              <option value="all">🌐 ทุกเซิร์ฟเวอร์</option>
              ${servers.map(s => `<option value="${esc(s)}" ${srvFilter === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
            <button type="button" id="gi-bm-sel-online" class="gi-act-btn">✅ เลือกทุกจอออนไลน์</button>
            <button type="button" id="gi-bm-sel-storage" class="gi-act-btn">📦 จอที่มีของในคลัง</button>
            <button type="button" id="gi-bm-sel-none" class="gi-act-btn">☐ ล้าง</button>
          </div>
        </div>

        <div id="gi-bm-list" class="gi-bulk-modal-list"></div>

        <div style="padding:11px 16px;border-top:1px solid rgba(148,163,184,0.18);display:flex;justify-content:space-between;align-items:center;gap:10px;background:rgba(2,6,23,0.6);">
          <span id="gi-bm-count" style="font-size:12px;font-weight:700;color:#7dd3fc;">เลือก 0 จอ</span>
          <div class="gi-row">
            <button type="button" id="gi-bm-cancel" class="gi-act-btn">ยกเลิก</button>
            <button type="button" id="gi-bm-start" class="gi-btn-vault" style="padding:8px 16px;">🚀 เริ่มทยอยดึงคลังทีละจอ</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const listEl = modal.querySelector('#gi-bm-list');
    const countEl = modal.querySelector('#gi-bm-count');
    const startBtn = modal.querySelector('#gi-bm-start');

    const getVisibleList = () => getClientsList().filter(c => {
      if (!c) return false;
      if (srvFilter !== 'all' && String(c.serverName || '') !== srvFilter) return false;
      if (searchQ) {
        const hay = `${c.profileName || ''} ${c.charName || ''} ${c.serverName || ''}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    }).sort((a, b) => (a.online === b.online ? 0 : (a.online ? -1 : 1)));

    const renderList = () => {
      const rows = getVisibleList();
      const onlineTotal = getClientsList().filter(c => c && c.online).length;
      countEl.textContent = `เลือกแล้ว ${selectedIds.size} จอ (ออนไลน์ทั้งหมด ${onlineTotal} จอ)`;
      startBtn.disabled = selectedIds.size === 0;
      startBtn.textContent = `🚀 เริ่มทยอยดึงคลัง (${selectedIds.size} จอ)`;
      if (rows.length === 0) {
        listEl.innerHTML = `<div style="padding:20px;text-align:center;color:#94a3b8;">ไม่พบจอที่ตรงกับเงื่อนไข</div>`;
        return;
      }
      listEl.innerHTML = rows.map(c => {
        const checked = c.online && selectedIds.has(c.profileId);
        const stCnt = Number(c.storageItemCount) || (Array.isArray(c.items) ? c.items.filter(x => x.source === 'storage').length : 0);
        const vCnt = c.vaultItemsCount;
        return `
          <label class="gi-bulk-pick-row ${c.online ? '' : 'disabled'}">
            <div class="gi-char-title-row">
              <input type="checkbox" data-gi-bm-pid="${esc(c.profileId)}" ${checked ? 'checked' : ''} ${c.online ? '' : 'disabled'} style="accent-color:#f59e0b;">
              <span class="gi-screen-badge">${esc(c.profileName)}</span>
              <span style="font-weight:700;color:#f8fafc;">${esc(c.charName)}</span>
              <span class="gi-lv-pill">Lv.${c.baseLv}</span>
              ${c.serverName ? `<span class="gi-srv-pill">${esc(c.serverName)}</span>` : ''}
            </div>
            <div class="gi-row">
              ${stCnt > 0 ? `<span class="gi-kpi-pill">คลังค่าย ${stCnt}</span>` : ''}
              ${typeof vCnt === 'number' && vCnt > 0 ? `<span class="gi-kpi-pill gold">คลังร่วม ${vCnt}</span>` : ''}
              <span class="gi-status-pill ${c.online ? 'online' : 'cached'}">${c.online ? '🟢 ออนไลน์' : '⚪ ออฟไลน์'}</span>
            </div>
          </label>
        `;
      }).join('');

      listEl.querySelectorAll('[data-gi-bm-pid]').forEach(cb => {
        cb.addEventListener('change', () => {
          const pid = cb.getAttribute('data-gi-bm-pid');
          if (cb.checked) selectedIds.add(pid);
          else selectedIds.delete(pid);
          countEl.textContent = `เลือกแล้ว ${selectedIds.size} จอ (ออนไลน์ทั้งหมด ${onlineClients.length} จอ)`;
          startBtn.disabled = selectedIds.size === 0;
          startBtn.textContent = `🚀 เริ่มทยอยดึงคลัง (${selectedIds.size} จอ)`;
        });
      });
    };

    modal.querySelector('#gi-bm-search').addEventListener('input', (e) => {
      searchQ = String(e.target.value || '').trim().toLowerCase();
      renderList();
    });
    modal.querySelector('#gi-bm-server').addEventListener('change', (e) => {
      srvFilter = e.target.value || 'all';
      renderList();
    });
    modal.querySelector('#gi-bm-sel-online').addEventListener('click', () => {
      for (const c of getVisibleList()) if (c.online) selectedIds.add(c.profileId);
      renderList();
    });
    modal.querySelector('#gi-bm-sel-storage').addEventListener('click', () => {
      selectedIds.clear();
      for (const c of getVisibleList()) {
        if (!c.online) continue;
        const stCnt = Number(c.storageItemCount) || (Array.isArray(c.items) ? c.items.filter(x => x.source === 'storage').length : 0);
        const hasV = typeof c.vaultItemsCount === 'number' && c.vaultItemsCount > 0;
        const hasVc = typeof c.vaultCoins === 'number' && c.vaultCoins > 0;
        if (stCnt > 0 || hasV || hasVc) selectedIds.add(c.profileId);
      }
      renderList();
    });
    modal.querySelector('#gi-bm-sel-none').addEventListener('click', () => {
      selectedIds.clear();
      renderList();
    });

    const close = () => modal.remove();
    modal.querySelector('#gi-bm-close').addEventListener('click', close);
    modal.querySelector('#gi-bm-cancel').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    startBtn.addEventListener('click', async () => {
      const ids = Array.from(selectedIds);
      if (ids.length === 0) return;
      const includeSharedVault = modal.querySelector('#gi-bm-shared').checked;
      const includeCampStorage = modal.querySelector('#gi-bm-camp').checked;
      if (!includeSharedVault && !includeCampStorage) {
        toast('⚠️ กรุณาเลือกอย่างน้อย 1 คลัง (คลังร่วม หรือ คลังค่าย)', 'error');
        return;
      }
      close();
      try {
        const res = await fetch('/api/inventory/withdraw-vault-bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ profileIds: ids, includeSharedVault, includeCampStorage })
        });
        const ct = String(res.headers.get('content-type') || '').toLowerCase();
        if (!res.ok || !ct.includes('application/json')) {
          runLocalSequentialBulkWithdraw(ids, { includeSharedVault, includeCampStorage });
          return;
        }
        const data = await res.json();
        if (data && data.success && data.status) {
          state.bulkStatus = data.status;
          renderBulkProgressBanner();
          pollBulkVaultStatus(false);
          toast(`🏦 เริ่มคิวทยอยดึงของจากคลัง ${ids.length} จอ (ทีละ 1 ตัว)`, 'info');
        } else {
          toast(`⚠️ ${data?.error || 'เริ่มคิวดึงคลังไม่สำเร็จ'}`, 'error');
        }
      } catch (_) {
        runLocalSequentialBulkWithdraw(ids, { includeSharedVault, includeCampStorage });
      }
    });

    renderList();
    if (!Array.isArray(state.clients) || state.clients.length === 0) {
      fetchOverview(false, true).then(() => {
        if (document.body.contains(modal)) renderList();
      }).catch(() => {});
    }
  }

  function renderItemTradeProgressBanner() {
    const host = document.getElementById('gi-item-trade-progress-bar');
    if (!host) return;
    const st = state.tradeStatus;
    if (!st || (!st.active && st.total === 0 && !st.stepText)) {
      host.innerHTML = '';
      return;
    }
    const doneCount = (Number(st.completed) || 0) + (Number(st.failed) || 0) + (Number(st.skipped) || 0);
    const total = Math.max(1, Number(st.total) || 1);
    const pct = st.active ? Math.min(99, Math.round((doneCount / total) * 100)) : 100;
    const latest = Array.isArray(st.results) ? st.results.slice(0, 5) : [];
    host.innerHTML = `
      <div class="gi-trade-progress">
        <div class="gi-row gi-row-between">
          <div style="font-size:12.5px;font-weight:700;color:${st.active ? '#6ee7b7' : '#a7f3d0'};">
            🤝 เทรดรวม "${esc(st.displayQuery || (st.itemTerms || []).join(', '))}" ➜ <b>${esc(st.receiverCharName || st.receiverProfileName)}</b> · ${esc(st.stepText || '')}
          </div>
          <div class="gi-row">
            <span class="gi-kpi-pill gold">รวมส่งแล้ว ${(Number(st.totalItemsTraded) || 0).toLocaleString()} ชิ้น (${doneCount}/${total} จอ)</span>
            ${st.active
              ? `<button type="button" id="gi-btn-cancel-trade" class="gi-btn-reset">⏹ ยกเลิกการเทรด</button>`
              : `<button type="button" id="gi-btn-dismiss-trade" class="gi-act-btn">✕ ซ่อนแถบนี้</button>`}
          </div>
        </div>
        <div class="gi-bulk-bar-track"><div class="gi-bulk-bar-fill" style="width:${pct}%"></div></div>
        ${latest.length > 0 ? `
          <div class="gi-row" style="gap:6px;">
            ${latest.map(r => `<span class="gi-kpi-pill" style="font-size:11px;border-color:${r.ok ? 'rgba(52,211,153,0.45)' : 'rgba(248,113,113,0.45)'};color:${r.ok ? '#a7f3d0' : '#fca5a5'};">${r.ok ? '✅' : '⚠️'} ${esc(r.charName || r.profileName)}: ${esc(r.message || '')}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
    const cancelBtn = host.querySelector('#gi-btn-cancel-trade');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', async () => {
        state.localTradeCancel = true;
        try {
          const r = await fetch('/api/inventory/item-trade-cancel', { method: 'POST' });
          const ct = String(r.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('application/json')) {
            const j = await r.json();
            if (j?.status) state.tradeStatus = j.status;
          }
        } catch (_) {}
        renderItemTradeProgressBanner();
      });
    }
    const dismissBtn = host.querySelector('#gi-btn-dismiss-trade');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', () => {
        state.tradeStatus = null;
        renderItemTradeProgressBanner();
      });
    }
  }

  async function pollItemTradeStatus() {
    if (state.tradePollTimer) {
      clearTimeout(state.tradePollTimer);
      state.tradePollTimer = null;
    }
    try {
      const res = await fetch('/api/inventory/item-trade-status');
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !ct.includes('application/json')) return;
      const data = await res.json();
      if (data && data.success && data.status) {
        const wasActive = Boolean(state.tradeStatus?.active);
        state.tradeStatus = data.status;
        renderItemTradeProgressBanner();
        if (data.status.active && isTabVisible()) {
          state.tradePollTimer = setTimeout(() => pollItemTradeStatus(), 1800);
        } else if (wasActive && !data.status.active) {
          fetchOverview(true, false);
        }
      }
    } catch (_) {}
  }

  async function evalClientActionJson(pid, code) {
    const res = await fetch(`/api/profiles/${encodeURIComponent(pid)}/client-action`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'eval', code })
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const j = await res.json();
    return j?.result?.result || j?.result || j || { ok: false, error: 'no-result' };
  }

  async function runLocalSequentialItemTradeFallback({ receiverProfileId, senderProfileIds, itemTerms, displayQuery, withdrawFromVault }) {
    const recCl = state.clients.find(c => String(c.profileId) === String(receiverProfileId));
    const senders = senderProfileIds.map(id => state.clients.find(c => String(c.profileId) === String(id))).filter(Boolean);
    state.localTradeCancel = false;
    state.tradeStatus = {
      active: true,
      cancelled: false,
      receiverProfileId,
      receiverProfileName: recCl?.profileName || receiverProfileId,
      receiverCharName: recCl?.charName || receiverProfileId,
      itemTerms,
      displayQuery,
      stepText: '🏕️ กำลังเรียกตัวรับกลับค่ายตั้งจุดนัดพบ...',
      total: senders.length,
      completed: 0,
      failed: 0,
      skipped: 0,
      totalItemsTraded: 0,
      results: []
    };
    renderItemTradeProgressBanner();
    const meetX = 1616, meetY = 2627;
    try {
      const recPrep = await evalClientActionJson(receiverProfileId, `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: true, claimMail: false, meetX, meetY, warpTimeoutMs: 36000 })}) : { ok: false, error: 'no-helper' }`);
      if (!recPrep || !recPrep.ok) throw new Error(`เตรียมตัวรับไม่สำเร็จ: ${recPrep?.error || 'offline'}`);
      const recChar = recPrep.name || state.tradeStatus.receiverCharName;
      state.tradeStatus.receiverCharName = recChar;
      let targetCh = Number(recPrep.channel) || 1;
      let hopped = false, anyDone = false;

      for (let i = 0; i < senders.length; i++) {
        if (state.localTradeCancel) break;
        const sp = senders[i];
        let sChar = sp.charName || sp.profileName;
        state.tradeStatus.stepText = `🤝 [${i + 1}/${senders.length}] เรียก ${sp.profileName} (${sChar}) กลับค่าย...`;
        renderItemTradeProgressBanner();
        let ok = false, skipped = false, traded = 0, msg = '';
        try {
          const sPrep = await evalClientActionJson(sp.profileId, `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: false, claimMail: false, meetX: meetX - 18, meetY, warpTimeoutMs: 36000 })}) : { ok: false, error: 'offline' }`);
          if (!sPrep || !sPrep.ok) throw new Error(sPrep?.error || 'กลับค่ายไม่สำเร็จ');
          sChar = sPrep.name || sChar;
          const oCh = Number(sPrep.channel) || 0;
          if (withdrawFromVault) {
            await evalClientActionJson(sp.profileId, `window.__ncConsolidationWithdrawForTrade ? window.__ncConsolidationWithdrawForTrade(0, 0, ${JSON.stringify(itemTerms)}) : { ok: true }`);
          }
          if (oCh !== targetCh) {
            const mv = await evalClientActionJson(sp.profileId, `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${targetCh}, 28000) : { ok: false, error: 'no-ch' }`);
            if (!mv || !mv.ok) {
              if (!hopped && !anyDone && oCh > 0) {
                const rmv = await evalClientActionJson(receiverProfileId, `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${oCh}, 28000) : { ok: false }`);
                if (rmv && rmv.ok) { targetCh = Number(rmv.channel) || oCh; hopped = true; }
                else throw new Error(mv?.error || 'ย้าย CH ไม่สำเร็จ');
              } else throw new Error(mv?.error || 'ย้าย CH ไม่สำเร็จ');
            }
          }
          for (let round = 0; round < 5 && !state.localTradeCancel; round++) {
            state.tradeStatus.stepText = `🤝 [${i + 1}/${senders.length}] เทรด ${sChar} ➜ ${recChar}...`;
            renderItemTradeProgressBanner();
            const recP = evalClientActionJson(receiverProfileId, `window.__ncConsolidationTradeReceive ? window.__ncConsolidationTradeReceive(${JSON.stringify(sChar)}, 28000) : { ok: false }`);
            await new Promise(r => setTimeout(r, 400));
            const sndP = evalClientActionJson(sp.profileId, `window.__ncConsolidationTradeSend ? window.__ncConsolidationTradeSend(${JSON.stringify(recChar)}, 0, ${JSON.stringify(itemTerms)}) : { ok: false }`);
            const [rRes, sRes] = await Promise.all([recP, sndP]);
            if (sRes?.skipped) { if (round === 0) { skipped = true; msg = 'ไม่มีของที่เทรดได้'; } break; }
            if (sRes?.ok && rRes?.ok) {
              const cnt = Number(rRes.receivedItemsCount || sRes.tradedItemsCount || 0);
              traded += cnt; ok = true; anyDone = true;
              if (cnt < 12) break;
            } else {
              if (round === 0) throw new Error(sRes?.error || rRes?.error || 'เทรดไม่สำเร็จ');
              break;
            }
          }
          if (skipped) state.tradeStatus.skipped++;
          else if (ok) { state.tradeStatus.completed++; state.tradeStatus.totalItemsTraded += traded; msg = `เทรดสำเร็จ ${traded} ชิ้น`; }
        } catch (err) {
          state.tradeStatus.failed++;
          msg = String(err?.message || err);
        } finally {
          await evalClientActionJson(sp.profileId, `window.__ncConsolidationFinish ? window.__ncConsolidationFinish({ resumeBot: true, waitReturnToFarm: true, returnTimeoutMs: 12000 }) : { ok: true }`).catch(() => {});
        }
        state.tradeStatus.results.unshift({ profileId: sp.profileId, profileName: sp.profileName, charName: sChar, ok: ok || skipped, skipped, itemsTraded: traded, message: msg });
        renderItemTradeProgressBanner();
      }
      state.tradeStatus.stepText = state.localTradeCancel
        ? `⏹️ หยุดคิวเทรดแล้ว · รวมส่ง ${state.tradeStatus.totalItemsTraded} ชิ้น`
        : `✅ เทรดรวมไอเทมเสร็จสิ้น! ส่งเข้า ${recChar} รวม ${state.tradeStatus.totalItemsTraded} ชิ้น`;
    } catch (e) {
      state.tradeStatus.stepText = `⚠️ ${e?.message || e}`;
    } finally {
      await evalClientActionJson(receiverProfileId, `window.__ncConsolidationFinish ? window.__ncConsolidationFinish({ resumeBot: true, waitReturnToFarm: false }) : { ok: true }`).catch(() => {});
      state.tradeStatus.active = false;
      renderItemTradeProgressBanner();
      fetchOverview(true, false);
    }
  }

  function resolveSubmitTradeTerms(rawQuery, candidates) {
    const q = String(rawQuery || '').trim();
    if (!q) return [];
    if (q === '__all_runes__' || q.toLowerCase() === 'รูนทั้งหมด') return ['__all_runes__'];
    if (q === '__all_cards__' || q.toLowerCase() === 'การ์ดทั้งหมด') return ['__all_cards__'];
    if (/\s+(i|ii|iii|iv)$/i.test(q) || /^\+/.test(q)) {
      const ids = new Set();
      for (const c of (candidates || [])) {
        for (const it of (c.matchedItems || [])) {
          const mkId = String(it.marketKey || '').replace(/^(rune|mat|item|pot):/i, '').trim();
          if (mkId) ids.add(mkId);
          else if (it.id && !/^r:\d+$/.test(it.id)) ids.add(it.id);
        }
      }
      if (ids.size > 0) return Array.from(ids);
    }
    return normalizeTradeTermsFromQuery(q);
  }

  function openItemTradeDialog() {
    const existing = document.getElementById('gi-item-trade-modal');
    if (existing) existing.remove();

    const onlineClients = state.clients.filter(c => c && c.online);
    if (onlineClients.length < 2) {
      toast('⚠️ ต้องมีจอเกมออนไลน์อย่างน้อย 2 จอ (ตัวรับ 1 + ตัวส่งอย่างน้อย 1)', 'error');
      return;
    }

    let step = 1; // 1 = Pick Receiver | 2 = Search Item & Confirm Senders
    let receiverId = '';
    let recSearch = '';
    let itemSearch = String(state.filters.query || '').trim();
    const selectedSenders = new Set();
    let lastSyncedQuery = '__init__';

    const modal = document.createElement('div');
    modal.id = 'gi-item-trade-modal';
    modal.className = 'gi-bulk-modal-backdrop';
    modal.innerHTML = `<div class="gi-bulk-modal-card" id="gi-it-card" style="width:760px;"></div>`;
    document.body.appendChild(modal);

    const card = modal.querySelector('#gi-it-card');
    const close = () => modal.remove();
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });

    const renderStep = () => {
      if (step === 1) {
        const recList = onlineClients.filter(c => {
          if (!recSearch) return true;
          const hay = `${c.profileName || ''} ${c.charName || ''} ${c.serverName || ''}`.toLowerCase();
          return hay.includes(recSearch);
        });
        card.innerHTML = `
          <div style="padding:13px 16px;border-bottom:1px solid rgba(148,163,184,0.18);display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <div>
              <div style="font-size:15.5px;font-weight:800;color:#6ee7b7;">🤝 เทรดรวมไอเทมจากทุกจอมาตัวเดียว</div>
              <div style="font-size:11.5px;color:#94a3b8;margin-top:2px;">เลือกตัวละครที่จะเป็น "ผู้รับไอเทม" ก่อน แล้วค่อยพิมพ์ค้นหาไอเทมที่จะเทรดรวม</div>
            </div>
            <button type="button" id="gi-it-close" class="gi-act-btn">✕ ปิด</button>
          </div>
          <div class="gi-trade-step-bar">
            <span class="gi-trade-step-pill active">1. เลือกตัวละครผู้รับ</span>
            <span style="color:#475569;">➔</span>
            <span class="gi-trade-step-pill">2. ค้นหาไอเทม &amp; เทรดรวมจากทุกจอ</span>
          </div>
          <div style="padding:10px 16px;border-bottom:1px solid rgba(148,163,184,0.14);background:rgba(2,6,23,0.45);">
            <input type="text" id="gi-it-rec-search" class="gi-search-input" style="padding-left:12px;" value="${esc(recSearch)}" placeholder="🔍 ค้นหาชื่อตัวละคร หรือ ชื่อจอที่ต้องการรับของ...">
          </div>
          <div class="gi-bulk-modal-list">
            ${recList.map(c => `
              <div class="gi-bulk-pick-row" data-gi-pick-rec="${esc(c.profileId)}">
                <div class="gi-char-title-row">
                  <span class="gi-screen-badge">${esc(c.profileName)}</span>
                  <span style="font-weight:800;color:#f8fafc;">👑 ${esc(c.charName)}</span>
                  <span class="gi-lv-pill">Lv.${c.baseLv}</span>
                  ${c.serverName ? `<span class="gi-srv-pill">${esc(c.serverName)}</span>` : ''}
                </div>
                <span class="gi-btn-trade" style="padding:4px 10px;font-size:11.5px;">เลือกเป็นตัวรับ ➔</span>
              </div>
            `).join('')}
          </div>
        `;
        card.querySelector('#gi-it-close').addEventListener('click', close);
        const rInp = card.querySelector('#gi-it-rec-search');
        rInp.addEventListener('input', (e) => {
          recSearch = String(e.target.value || '').trim().toLowerCase();
          renderStep();
        });
        card.querySelectorAll('[data-gi-pick-rec]').forEach(row => {
          row.addEventListener('click', () => {
            receiverId = row.getAttribute('data-gi-pick-rec');
            lastSyncedQuery = '__init__';
            step = 2;
            renderStep();
          });
        });
        return;
      }

      // Step 2: Search Item & Confirm Senders
      const { receiver, candidates, totalSenders, totalTradableQty } = findTradeCandidatesForReceiver(state.clients, receiverId, itemSearch, { onlineOnly: true });
      if (!receiver) { step = 1; renderStep(); return; }

      if (lastSyncedQuery !== itemSearch) {
        selectedSenders.clear();
        for (const cand of candidates) selectedSenders.add(cand.profileId);
        lastSyncedQuery = itemSearch;
      }

      // Quick top item suggestions across same-server screens
      const topFreq = new Map();
      const recSrv = String(receiver.serverName || '').trim().toLowerCase();
      for (const cl of onlineClients) {
        if (cl.profileId === receiver.profileId) continue;
        if (recSrv && cl.serverName && cl.serverName.trim().toLowerCase() !== recSrv) continue;
        for (const it of (cl.items || [])) {
          if (!it || !it.tradable || it.bound || it.locked || it.source === 'equipped') continue;
          const nm = String(it.baseName || it.name || '').trim();
          if (!nm) continue;
          topFreq.set(nm, (topFreq.get(nm) || 0) + Math.max(1, Number(it.freeQty ?? it.qty) || 1));
        }
      }
      const quickSuggestions = Array.from(topFreq.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([nm]) => nm);

      card.innerHTML = `
        <div style="padding:13px 16px;border-bottom:1px solid rgba(148,163,184,0.18);display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div style="font-size:15.5px;font-weight:800;color:#6ee7b7;">🤝 เทรดรวมไอเทม ➜ ${esc(receiver.charName)} (${esc(receiver.profileName)})</div>
            <div style="font-size:11.5px;color:#94a3b8;margin-top:2px;">พิมพ์ชื่อไอเทมที่ต้องการ (เช่น <b>รูนก้อง</b>) ระบบจะแสดงเฉพาะจอในเซิร์ฟ <b>${esc(receiver.serverName || 'เดียวกัน')}</b> ที่มีของเทรดได้</div>
          </div>
          <div class="gi-row">
            <button type="button" id="gi-it-back" class="gi-act-btn">← เปลี่ยนตัวรับ</button>
            <button type="button" id="gi-it-close" class="gi-act-btn">✕ ปิด</button>
          </div>
        </div>
        <div class="gi-trade-step-bar">
          <span class="gi-trade-step-pill">1. ตัวรับ: 👑 ${esc(receiver.charName)}</span>
          <span style="color:#475569;">➔</span>
          <span class="gi-trade-step-pill active">2. ค้นหาไอเทมที่จะเทรดรวม</span>
        </div>
        <div style="padding:10px 16px;border-bottom:1px solid rgba(148,163,184,0.14);display:flex;flex-direction:column;gap:8px;background:rgba(2,6,23,0.45);">
          <div class="gi-row">
            <input type="text" id="gi-it-item-search" class="gi-search-input" style="flex:1 1 260px;padding-left:12px;" value="${esc(itemSearch)}" placeholder="พิมพ์ชื่อไอเทม เช่น รูนก้อง, การ์ดก้อนหิน, หินออปชัน...">
            <button type="button" id="gi-it-sel-all" class="gi-act-btn">✅ เลือกทั้งหมด</button>
            <button type="button" id="gi-it-sel-none" class="gi-act-btn">☐ ล้าง</button>
          </div>
          <div class="gi-row" style="gap:5px;">
            <span style="font-size:11px;color:#94a3b8;">ค้นหาด่วน:</span>
            <button type="button" class="gi-trade-chip" data-gi-qpreset="รูนทั้งหมด">💎 รูนทั้งหมด</button>
            <button type="button" class="gi-trade-chip" data-gi-qpreset="การ์ดทั้งหมด">🃏 การ์ดทั้งหมด</button>
            ${quickSuggestions.map(nm => `<button type="button" class="gi-trade-chip" data-gi-qpreset="${esc(nm)}">${esc(nm)}</button>`).join('')}
          </div>
          <div class="gi-row">
            <label class="gi-toggle-pill active"><input type="checkbox" id="gi-it-vault" checked> 🏦 ดึงของที่ตรงชื่อจากคลังร่วมตัวส่งด้วย</label>
            <label class="gi-toggle-pill"><input type="checkbox" id="gi-it-lobby"> ⏸️ พักรอหน้าเลือกตัว 5 นาทีหลังย้าย CH</label>
          </div>
        </div>
        <div id="gi-it-senders" class="gi-bulk-modal-list">
          ${!itemSearch.trim()
            ? `<div style="padding:28px;text-align:center;color:#94a3b8;">พิมพ์ชื่อไอเทมในช่องด้านบน หรือกดปุ่มค้นหาด่วน (เช่น <b style="color:#fde68a;">รูนก้อง</b> / <b style="color:#7dd3fc;">รูนทั้งหมด</b>) เพื่อแสดงรายชื่อจอที่มีของครับ</div>`
            : (candidates.length === 0
                ? `<div style="padding:28px;text-align:center;color:#fca5a5;">ไม่พบจออื่นในเซิร์ฟเวอร์เดียวกันที่มี "${esc(itemSearch)}" ที่เทรดได้</div>`
                : candidates.map(c => `
                    <label class="gi-bulk-pick-row">
                      <div style="display:flex;flex-direction:column;gap:4px;min-width:0;flex:1;">
                        <div class="gi-char-title-row">
                          <input type="checkbox" data-gi-it-sid="${esc(c.profileId)}" ${selectedSenders.has(c.profileId) ? 'checked' : ''} style="accent-color:#10b981;">
                          <span class="gi-screen-badge">${esc(c.profileName)}</span>
                          <span style="font-weight:700;color:#f8fafc;">${esc(c.charName)}</span>
                          <span class="gi-lv-pill">Lv.${c.baseLv}</span>
                        </div>
                        <div class="gi-row" style="gap:5px;padding-left:22px;">
                          ${c.matchedItems.slice(0, 6).map(m => `<span class="gi-kpi-pill" style="font-size:10.5px;">${catIcon(m.category)} ${esc(m.name)} ×${m.tradableQty}</span>`).join('')}
                          ${c.matchedItems.length > 6 ? `<span style="font-size:10.5px;color:#94a3b8;">+${c.matchedItems.length - 6} ชนิด</span>` : ''}
                          ${c.boundOrLockedCount > 0 ? `<span style="font-size:10.5px;color:#fca5a5;">(ข้ามผูกมัด/ล็อค ${c.boundOrLockedCount})</span>` : ''}
                        </div>
                      </div>
                      <span class="gi-match-badge" style="color:#6ee7b7;border-color:rgba(52,211,153,0.45);background:rgba(16,185,129,0.14);">ส่ง ${c.tradableQty} ชิ้น</span>
                    </label>
                  `).join(''))}
        </div>
        <div style="padding:11px 16px;border-top:1px solid rgba(148,163,184,0.18);display:flex;justify-content:space-between;align-items:center;gap:10px;background:rgba(2,6,23,0.6);">
          <span id="gi-it-summary" style="font-size:12px;font-weight:700;color:#7dd3fc;">พบ ${totalSenders} จอ (${totalTradableQty} ชิ้น) · เลือกเทรด ${selectedSenders.size} จอ</span>
          <div class="gi-row">
            <button type="button" id="gi-it-cancel" class="gi-act-btn">ยกเลิก</button>
            <button type="button" id="gi-it-start" class="gi-btn-trade" style="padding:8px 16px;" ${selectedSenders.size === 0 ? 'disabled' : ''}>🤝 เริ่มเทรดรวมไอเทม (${selectedSenders.size} จอ)</button>
          </div>
        </div>
      `;

      const updateFooter = () => {
        const startBtn = card.querySelector('#gi-it-start');
        const sumEl = card.querySelector('#gi-it-summary');
        if (startBtn) {
          startBtn.disabled = selectedSenders.size === 0;
          startBtn.textContent = `🤝 เริ่มเทรดรวมไอเทม (${selectedSenders.size} จอ)`;
        }
        if (sumEl) {
          sumEl.textContent = `พบ ${totalSenders} จอ (${totalTradableQty} ชิ้น) · เลือกเทรด ${selectedSenders.size} จอ`;
        }
      };

      card.querySelector('#gi-it-close').addEventListener('click', close);
      card.querySelector('#gi-it-cancel').addEventListener('click', close);
      card.querySelector('#gi-it-back').addEventListener('click', () => { step = 1; renderStep(); });

      const itemInp = card.querySelector('#gi-it-item-search');
      itemInp.focus();
      const len = itemInp.value.length;
      try { itemInp.setSelectionRange(len, len); } catch (_) {}
      itemInp.addEventListener('input', (e) => {
        itemSearch = String(e.target.value || '');
        renderStep();
      });

      card.querySelectorAll('[data-gi-qpreset]').forEach(btn => {
        btn.addEventListener('click', () => {
          itemSearch = btn.getAttribute('data-gi-qpreset') || '';
          renderStep();
        });
      });

      card.querySelectorAll('[data-gi-it-sid]').forEach(cb => {
        cb.addEventListener('change', () => {
          const sid = cb.getAttribute('data-gi-it-sid');
          if (cb.checked) selectedSenders.add(sid);
          else selectedSenders.delete(sid);
          updateFooter();
        });
      });

      card.querySelector('#gi-it-sel-all').addEventListener('click', () => {
        for (const c of candidates) selectedSenders.add(c.profileId);
        renderStep();
      });
      card.querySelector('#gi-it-sel-none').addEventListener('click', () => {
        selectedSenders.clear();
        renderStep();
      });

      card.querySelector('#gi-it-start').addEventListener('click', async () => {
        const senderIds = Array.from(selectedSenders);
        if (senderIds.length === 0) return;
        const itemTerms = resolveSubmitTradeTerms(itemSearch, candidates.filter(c => selectedSenders.has(c.profileId)));
        if (itemTerms.length === 0) return;
        const withdrawFromVault = card.querySelector('#gi-it-vault').checked;
        const lobbyWaitAfterTrade = card.querySelector('#gi-it-lobby').checked;
        const payload = {
          receiverProfileId: receiver.profileId,
          senderProfileIds: senderIds,
          itemTerms,
          displayQuery: itemSearch.trim(),
          withdrawFromVault,
          lobbyWaitAfterTrade
        };
        close();
        try {
          const res = await fetch('/api/inventory/item-trade-start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const ct = String(res.headers.get('content-type') || '').toLowerCase();
          if (!res.ok || !ct.includes('application/json')) {
            if (res.status === 400 && ct.includes('application/json')) {
              const errData = await res.json();
              toast(`⚠️ ${errData?.error || 'เริ่มเทรดไม่สำเร็จ'}`, 'error');
              return;
            }
            runLocalSequentialItemTradeFallback(payload);
            return;
          }
          const data = await res.json();
          if (data && data.success && data.status) {
            state.tradeStatus = data.status;
            renderItemTradeProgressBanner();
            pollItemTradeStatus();
            toast(`🤝 เริ่มคิวเทรด "${itemSearch.trim()}" จาก ${senderIds.length} จอ ➜ ${receiver.charName}`, 'info');
          } else {
            toast(`⚠️ ${data?.error || 'เริ่มเทรดไม่สำเร็จ'}`, 'error');
          }
        } catch (_) {
          runLocalSequentialItemTradeFallback(payload);
        }
      });
    };

    renderStep();
  }

  function playEchoGoldFoundChime() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      [659.25, 880, 1174.66].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.11);
        gain.gain.setValueAtTime(0.08, now + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.11);
        osc.stop(now + i * 0.11 + 0.36);
      });
    } catch (_) {}
  }

  function updateEchoGoldToolbarButton() {
    const btn = document.getElementById('gi-btn-echo-gold');
    if (!btn) return;
    const st = state.echoGoldStatus;
    const byProf = st?.byProfile && typeof st.byProfile === 'object' ? Object.values(st.byProfile) : [];
    const heldCount = byProf.filter(e => e && e.status === 'found_hold').length;
    if (st?.active) {
      btn.innerHTML = `⏳ เช็คก้อง/กัดกร่อน (${st.completed}/${st.total})`;
    } else if (heldCount > 0) {
      btn.innerHTML = `✨ เช็ครูนก้อง/กัดกร่อนทอง <span class="gi-echo-dot">${heldCount}</span>`;
    } else {
      btn.innerHTML = `✨ เช็ครูนก้อง/กัดกร่อนทอง`;
    }
  }

  async function resolveEchoGoldProfile(profileId, action) {
    try {
      const res = await fetch('/api/inventory/echo-gold-scan-resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileId, action })
      });
      const data = await res.json();
      if (data && data.status) {
        state.echoGoldStatus = data.status;
        if (action === 'mark_pass' || action === 'return_origin_and_pass' || action === 'reset_all_pass' || action === 'reset_pass') {
          if (profileId) state.echoGoldAlertedIds.delete(String(profileId));
          else state.echoGoldAlertedIds.clear();
        }
        renderEchoGoldProgressBanner();
        updateEchoGoldToolbarButton();
        if (typeof state.echoGoldModalRenderFn === 'function') state.echoGoldModalRenderFn();
      }
      if (data && !data.success) {
        toast(`⚠️ ${data.error || 'ดำเนินการไม่สำเร็จ'}`, 'error');
      } else if (action === 'return_origin_and_pass') {
        toast('✅ กลับตัวละครเดิมและติดป้าย Pass แล้ว', 'success');
      } else if (action === 'mark_pass') {
        toast('✅ ติดป้าย Pass แล้ว', 'success');
      }
      return data;
    } catch (err) {
      toast(`⚠️ ${err?.message || 'เชื่อมต่อไม่สำเร็จ'}`, 'error');
      return null;
    }
  }

  function renderEchoGoldProgressBanner() {
    const host = document.getElementById('gi-echo-gold-progress-bar');
    if (!host) return;
    const st = state.echoGoldStatus;
    const entries = st?.byProfile && typeof st.byProfile === 'object' ? Object.values(st.byProfile) : [];
    const foundEntries = entries.filter(e => e && e.status === 'found_hold');

    if (!st || (!st.active && foundEntries.length === 0)) {
      host.innerHTML = '';
      return;
    }

    const doneCount = Number(st.completed || 0);
    const total = Math.max(1, Number(st.total || 0) || foundEntries.length || 1);
    const pct = Math.min(100, Math.round((doneCount / total) * 100));
    const activeIds = Array.isArray(st.activeProfileIds) ? st.activeProfileIds : [];
    const activeHtml = activeIds.map(pid => {
      const cl = state.clients.find(c => String(c.profileId) === String(pid));
      const prog = st.activeProgressByProfile?.[pid]?.text || 'กำลังตรวจสอบ...';
      return `<div style="font-size:11.5px;color:#e0f2fe;background:rgba(2,6,23,0.65);border:1px solid rgba(56,189,248,0.4);border-radius:7px;padding:4px 9px;">
        ⚙️ <b>${esc(cl?.profileName || pid)}</b>: ${esc(prog)}
      </div>`;
    }).join('');

    const foundHtml = foundEntries.map(e => {
      const chips = (Array.isArray(e.findings) ? e.findings : []).slice(0, 4).map(f =>
        `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;background:rgba(251,191,36,0.2);border:1px solid rgba(251,191,36,0.65);color:#fef08a;font-size:11px;font-weight:800;">
          ✨ ${esc(f.name || 'รูนก้อง')} ${esc(f.pctText || '')} · ${esc(f.locationTh || (f.location === 'vault' ? 'คลังร่วม' : 'ตัวรอง'))}${f.charName ? ` (${esc(f.charName)})` : ''}
        </span>`
      ).join('');
      return `
        <div class="gi-echo-found-row">
          <div style="display:flex;flex-direction:column;gap:5px;min-width:240px;flex:1;">
            <div style="font-size:12.5px;font-weight:800;color:#fde047;">
              🌟 ${esc(e.profileName || e.profileId)} ${e.heldCharName ? `— ค้างอยู่ที่ตัว "${esc(e.heldCharName)}"` : ''} (${esc(e.heldLocation === 'vault' ? 'พบในคลังร่วมไอดี' : 'พบในตัวรอง')})
            </div>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">${chips}</div>
          </div>
          <div class="gi-row" style="gap:6px;">
            <button type="button" class="gi-act-btn" data-echo-focus="${esc(e.profileId)}">🎯 โฟกัสจอ</button>
            <button type="button" class="gi-btn-trade" style="padding:4px 10px;font-size:11px;" data-echo-return="${esc(e.profileId)}">↩️ กลับตัวเดิม &amp; Pass</button>
            <button type="button" class="gi-act-btn" data-echo-pass="${esc(e.profileId)}">✅ มาร์ค Pass</button>
          </div>
        </div>
      `;
    }).join('');

    host.innerHTML = `
      <div class="gi-echo-alert-banner">
        <div class="gi-row gi-row-between">
          <div style="font-size:13px;font-weight:800;color:${foundEntries.length > 0 ? '#fde047' : '#bae6fd'};">
            ${st.active
              ? `✨ กำลังเช็ครูนก้อง &amp; กัดกร่อนทองทีละ 2 จอ (${doneCount}/${total} จอ · Pass ${st.passedCount || 0} · 🌟 พบของ ${st.foundCount || 0})`
              : `🌟 พบ "รูนก้อง / กัดกร่อนสีทอง" ${foundEntries.length} จอ! ระบบหยุดจอรอให้เข้าไปหยิบแล้ว`}
          </div>
          <div class="gi-row">
            ${st.active ? `<button type="button" id="gi-btn-cancel-echo-gold" class="gi-btn-reset">⏹ หยุดคิวที่เหลือ</button>` : ''}
            <button type="button" id="gi-btn-open-echo-gold-from-bar" class="gi-act-btn">📋 เปิดหน้าต่างเช็ค</button>
          </div>
        </div>
        ${st.active ? `<div class="gi-bulk-bar-track"><div class="gi-bulk-bar-fill" style="width:${pct}%;background:linear-gradient(90deg,#f59e0b,#eab308);"></div></div>` : ''}
        ${activeHtml ? `<div class="gi-row" style="gap:8px;flex-wrap:wrap;">${activeHtml}</div>` : ''}
        ${foundHtml ? `<div style="display:flex;flex-direction:column;gap:6px;">${foundHtml}</div>` : ''}
      </div>
    `;

    host.querySelector('#gi-btn-cancel-echo-gold')?.addEventListener('click', async () => {
      try {
        const r = await fetch('/api/inventory/echo-gold-scan-cancel', { method: 'POST' });
        const d = await r.json();
        if (d?.status) {
          state.echoGoldStatus = d.status;
          renderEchoGoldProgressBanner();
          updateEchoGoldToolbarButton();
        }
      } catch (_) {}
    });
    host.querySelector('#gi-btn-open-echo-gold-from-bar')?.addEventListener('click', () => openEchoGoldScanDialog());
    host.querySelectorAll('[data-echo-focus]').forEach(b => {
      b.addEventListener('click', () => {
        const pid = b.getAttribute('data-echo-focus');
        if (pid) fetch(`/api/profiles/${encodeURIComponent(pid)}/focus-window`, { method: 'POST' }).catch(() => {});
      });
    });
    host.querySelectorAll('[data-echo-return]').forEach(b => {
      b.addEventListener('click', async () => {
        const pid = b.getAttribute('data-echo-return');
        if (!pid) return;
        b.disabled = true;
        b.textContent = '⏳ กำลังกลับ...';
        await resolveEchoGoldProfile(pid, 'return_origin_and_pass');
      });
    });
    host.querySelectorAll('[data-echo-pass]').forEach(b => {
      b.addEventListener('click', async () => {
        const pid = b.getAttribute('data-echo-pass');
        if (!pid) return;
        await resolveEchoGoldProfile(pid, 'mark_pass');
      });
    });
  }

  async function pollEchoGoldScanStatus() {
    if (state.echoGoldPollTimer) {
      clearTimeout(state.echoGoldPollTimer);
      state.echoGoldPollTimer = null;
    }
    try {
      const res = await fetch('/api/inventory/echo-gold-scan-status');
      const ct = String(res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !ct.includes('application/json')) return;
      const data = await res.json();
      if (data && data.success && data.status) {
        const wasActive = Boolean(state.echoGoldStatus?.active);
        state.echoGoldStatus = data.status;

        const entries = data.status.byProfile && typeof data.status.byProfile === 'object'
          ? Object.values(data.status.byProfile)
          : [];
        for (const e of entries) {
          if (e && e.status === 'found_hold' && !state.echoGoldAlertedIds.has(String(e.profileId))) {
            state.echoGoldAlertedIds.add(String(e.profileId));
            playEchoGoldFoundChime();
            const firstHitName = e.findings?.[0]?.name || 'รูนก้อง/กัดกร่อนทอง';
            toast(`🌟 พบ ${firstHitName} สีทอง ใน ${e.profileName || e.profileId} (${e.heldLocation === 'vault' ? 'คลังร่วม' : e.heldCharName}) — หยุดจอรอหยิบแล้ว!`, 'warning');
          }
        }

        renderEchoGoldProgressBanner();
        updateEchoGoldToolbarButton();
        if (typeof state.echoGoldModalRenderFn === 'function') state.echoGoldModalRenderFn();

        if (data.status.active && (isTabVisible() || document.getElementById('gi-echo-gold-modal'))) {
          state.echoGoldPollTimer = setTimeout(() => pollEchoGoldScanStatus(), 1800);
        } else if (wasActive && !data.status.active) {
          fetchOverview(true, false);
        }
      }
    } catch (_) {}
  }

  async function openEchoGoldScanDialog() {
    const existing = document.getElementById('gi-echo-gold-modal');
    if (existing) existing.remove();

    await pollEchoGoldScanStatus();

    const clients = state.clients.slice();
    const byProf = () => (state.echoGoldStatus?.byProfile && typeof state.echoGoldStatus.byProfile === 'object'
      ? state.echoGoldStatus.byProfile
      : {});

    const selectedIds = new Set(
      clients
        .filter(c => c && c.online && !byProf()[c.profileId]?.passed && byProf()[c.profileId]?.status !== 'found_hold')
        .map(c => c.profileId)
    );
    let searchQ = '';
    let srvFilter = state.filters.server || 'all';
    const servers = Array.from(new Set(clients.map(c => String(c.serverName || '').trim()).filter(Boolean))).sort();

    const modal = document.createElement('div');
    modal.id = 'gi-echo-gold-modal';
    modal.className = 'gi-bulk-modal-backdrop';

    const renderModal = () => {
      const prevScroll = modal.querySelector('.gi-bulk-modal-list')?.scrollTop || 0;
      const st = state.echoGoldStatus || {};
      const map = byProf();
      const filtered = clients.filter(c => {
        if (!c) return false;
        if (srvFilter !== 'all' && String(c.serverName || '') !== srvFilter) return false;
        if (searchQ) {
          const h = `${c.profileName || ''} ${c.charName || ''} ${c.serverName || ''}`.toLowerCase();
          if (!h.includes(searchQ)) return false;
        }
        return true;
      });
      const onlineCount = clients.filter(c => c && c.online).length;
      const passCount = clients.filter(c => c && map[c.profileId]?.passed).length;
      const foundCount = clients.filter(c => c && map[c.profileId]?.status === 'found_hold').length;
      const activeSet = new Set(Array.isArray(st.activeProfileIds) ? st.activeProfileIds.map(String) : []);
      const canStart = !st.active && selectedIds.size > 0;

      modal.innerHTML = `
        <div class="gi-bulk-modal-card" style="width:790px;">
          <div style="padding:13px 16px;border-bottom:1px solid rgba(251,191,36,0.28);display:flex;justify-content:space-between;align-items:center;gap:10px;background:linear-gradient(135deg,rgba(120,53,15,0.34),rgba(15,23,42,0.95));">
            <div>
              <div style="font-size:15.5px;font-weight:800;color:#fde047;">✨ เช็ครูนก้องทอง &amp; กัดกร่อนทอง (ตัวรอง Lv&gt;1 + คลังร่วม · ทีละ 2 จอ)</div>
              <div style="font-size:11.5px;color:#cbd5e1;margin-top:2px;">
                เช็คพร้อมกันทั้ง <b>รูนก้อง</b> และ <b>รูนกัดกร่อน</b> สีทอง (+5%+) ในคลังร่วม + ตัวรอง Lv&gt;1 (ข้าม Lv.1 · กดเกิดให้อัตโนมัติ) · เจอแล้วหยุดจอรอหยิบ
              </div>
            </div>
            <button type="button" id="gi-eg-close" class="gi-act-btn">✕ ปิด</button>
          </div>

          <div style="padding:10px 16px;border-bottom:1px solid rgba(148,163,184,0.14);display:flex;flex-direction:column;gap:8px;background:rgba(2,6,23,0.5);">
            <div class="gi-row gi-row-between">
              <div class="gi-row" style="gap:6px;">
                <span class="gi-kpi-pill">🖥️ ออนไลน์ <b>${onlineCount}/${clients.length}</b></span>
                <span class="gi-echo-pass-badge">✅ Pass <b>${passCount}</b></span>
                ${foundCount > 0 ? `<span class="gi-echo-found-badge">🌟 พบของ ${foundCount} จอ</span>` : ''}
                ${st.active ? `<span class="gi-echo-run-badge">⏳ กำลังเช็ค ${st.completed || 0}/${st.total || 0}</span>` : ''}
              </div>
              <div class="gi-row" style="gap:6px;">
                <button type="button" id="gi-eg-sel-unpassed" class="gi-act-btn">⬜ เลือกเฉพาะยังไม่ Pass</button>
                <button type="button" id="gi-eg-sel-all" class="gi-act-btn">☑️ เลือกทั้งหมด</button>
                <button type="button" id="gi-eg-sel-none" class="gi-act-btn">❌ ไม่เลือกเลย</button>
                <button type="button" id="gi-eg-reset-pass" class="gi-act-btn" style="border-color:rgba(248,113,113,0.45);color:#fca5a5;">🔄 ล้าง Pass</button>
              </div>
            </div>
            <div class="gi-row" style="gap:8px;">
              <input type="text" id="gi-eg-search" class="gi-search-input" style="padding-left:10px;flex:1;" placeholder="🔍 กรองชื่อจอ / ตัวละคร..." value="${esc(searchQ)}">
              <select id="gi-eg-srv" class="gi-select">
                <option value="all">🌐 ทุกเซิร์ฟเวอร์</option>
                ${servers.map(s => `<option value="${esc(s)}" ${srvFilter === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
              </select>
            </div>
          </div>

          <div class="gi-bulk-modal-list" style="max-height:48vh;">
            ${filtered.map(c => {
              const entry = map[c.profileId] || null;
              const isRunningNow = activeSet.has(String(c.profileId));
              const isFound = entry?.status === 'found_hold';
              const isPass = Boolean(entry?.passed);
              const disabled = !c.online || Boolean(st.active);
              const checked = selectedIds.has(c.profileId) && c.online;
              const progText = st.activeProgressByProfile?.[c.profileId]?.text || '';
              let statusBadge = `<span style="font-size:10.5px;color:#64748b;">รอเช็ค</span>`;
              if (isRunningNow) {
                statusBadge = `<span class="gi-echo-run-badge">⏳ ${esc(progText || 'กำลังเช็ค')}</span>`;
              } else if (isFound) {
                statusBadge = `<span class="gi-echo-found-badge">🌟 พบของ! รอหยิบ (${esc(entry.heldLocation === 'vault' ? 'คลังร่วม' : entry.heldCharName)})</span>`;
              } else if (isPass) {
                statusBadge = `<span class="gi-echo-pass-badge">✅ Pass</span>`;
              } else if (entry?.status === 'error') {
                statusBadge = `<span style="font-size:10.5px;color:#fca5a5;">⚠️ ผิดพลาด</span>`;
              }
              return `
                <div class="gi-bulk-pick-row ${!c.online ? 'disabled' : ''}" style="${isFound ? 'border-color:rgba(251,191,36,0.7);background:rgba(120,53,15,0.22);' : ''}">
                  <label style="display:flex;align-items:center;gap:9px;min-width:0;flex:1;cursor:${disabled ? 'default' : 'pointer'};">
                    <input type="checkbox" class="gi-eg-chk" value="${esc(c.profileId)}" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
                    <div style="min-width:0;flex:1;">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <b style="font-size:12.5px;color:${c.online ? '#f8fafc' : '#64748b'};">${esc(c.profileName)}</b>
                        <span style="font-size:11.5px;color:#93c5fd;">${esc(c.charName)} Lv.${Number(c.baseLv || 1)}</span>
                        <span class="gi-srv-tag" style="font-size:10px;padding:1px 6px;">${esc(c.serverName || 'ไม่ระบุ')}</span>
                      </div>
                      ${entry?.message ? `<div style="font-size:10.5px;color:${isFound ? '#fde68a' : (isPass ? '#86efac' : '#94a3b8')};margin-top:2px;">${esc(entry.message)}</div>` : ''}
                    </div>
                  </label>
                  <div class="gi-row" style="gap:5px;flex-shrink:0;">
                    ${statusBadge}
                    ${isFound ? `
                      <button type="button" class="gi-act-btn" data-eg-focus="${esc(c.profileId)}" title="โฟกัสหน้าจอเกมนี้">🎯</button>
                      <button type="button" class="gi-btn-trade" style="padding:3px 8px;font-size:10.5px;" data-eg-return="${esc(c.profileId)}" title="กลับตัวละครเดิมแล้วมาร์ค Pass">↩️ กลับตัวเดิม &amp; Pass</button>
                    ` : ''}
                    ${!c.online ? `<span style="font-size:10px;color:#64748b;">ออฟไลน์</span>` : ''}
                  </div>
                </div>
              `;
            }).join('') || `<div class="gi-empty-state" style="padding:24px;">ไม่พบจอที่ตรงกับตัวกรอง</div>`}
          </div>

          <div style="padding:12px 16px;border-top:1px solid rgba(148,163,184,0.18);display:flex;justify-content:space-between;align-items:center;gap:8px;background:rgba(15,23,42,0.95);flex-wrap:wrap;">
            <span style="font-size:11.5px;color:#cbd5e1;">เลือกแล้ว <b style="color:#fde047;">${selectedIds.size}</b> จอ · รันพร้อมกันสูงสุด <b>2 จอ</b></span>
            <div class="gi-row">
              <button type="button" id="gi-eg-cancel-btn" class="gi-act-btn">${st.active ? '⏹ หยุดเช็ค' : 'ปิด'}</button>
              <button type="button" id="gi-eg-start-btn" class="gi-btn-echo-gold" style="padding:7px 14px;" ${canStart ? '' : 'disabled'}>
                ✨ เริ่มเช็คก้อง &amp; กัดกร่อนทอง (${selectedIds.size} จอ)
              </button>
            </div>
          </div>
        </div>
      `;

      const closeModal = () => {
        state.echoGoldModalRenderFn = null;
        modal.remove();
      };
      const newListEl = modal.querySelector('.gi-bulk-modal-list');
      if (newListEl && prevScroll > 0) newListEl.scrollTop = prevScroll;
      modal.querySelector('#gi-eg-close').addEventListener('click', closeModal);
      modal.querySelector('#gi-eg-cancel-btn').addEventListener('click', async () => {
        if (state.echoGoldStatus?.active) {
          await fetch('/api/inventory/echo-gold-scan-cancel', { method: 'POST' }).catch(() => {});
          pollEchoGoldScanStatus();
        } else {
          closeModal();
        }
      });
      modal.querySelector('#gi-eg-sel-unpassed').addEventListener('click', () => {
        selectedIds.clear();
        const m = byProf();
        filtered.forEach(c => {
          if (c.online && !m[c.profileId]?.passed && m[c.profileId]?.status !== 'found_hold') selectedIds.add(c.profileId);
        });
        renderModal();
      });
      modal.querySelector('#gi-eg-sel-all').addEventListener('click', () => {
        filtered.forEach(c => { if (c.online) selectedIds.add(c.profileId); });
        renderModal();
      });
      modal.querySelector('#gi-eg-sel-none').addEventListener('click', () => {
        selectedIds.clear();
        renderModal();
      });
      modal.querySelector('#gi-eg-reset-pass').addEventListener('click', async () => {
        await resolveEchoGoldProfile('', 'reset_all_pass');
      });
      modal.querySelector('#gi-eg-search').addEventListener('input', (e) => {
        searchQ = String(e.target.value || '').trim().toLowerCase();
        renderModal();
        const inp = modal.querySelector('#gi-eg-search');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      });
      modal.querySelector('#gi-eg-srv').addEventListener('change', (e) => {
        srvFilter = e.target.value || 'all';
        renderModal();
      });
      modal.querySelectorAll('.gi-eg-chk').forEach(cb => {
        cb.addEventListener('change', () => {
          if (cb.checked) selectedIds.add(cb.value);
          else selectedIds.delete(cb.value);
          renderModal();
        });
      });
      modal.querySelectorAll('[data-eg-focus]').forEach(b => {
        b.addEventListener('click', () => {
          const pid = b.getAttribute('data-eg-focus');
          if (pid) fetch(`/api/profiles/${encodeURIComponent(pid)}/focus-window`, { method: 'POST' }).catch(() => {});
        });
      });
      modal.querySelectorAll('[data-eg-return]').forEach(b => {
        b.addEventListener('click', async () => {
          const pid = b.getAttribute('data-eg-return');
          if (!pid) return;
          b.disabled = true;
          b.textContent = '⏳...';
          await resolveEchoGoldProfile(pid, 'return_origin_and_pass');
        });
      });
      modal.querySelector('#gi-eg-start-btn').addEventListener('click', async () => {
        const ids = Array.from(selectedIds);
        if (ids.length === 0) return;
        try {
          const res = await fetch('/api/inventory/echo-gold-scan-start', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ profileIds: ids })
          });
          const data = await res.json();
          if (data && data.success && data.status) {
            state.echoGoldStatus = data.status;
            renderEchoGoldProgressBanner();
            updateEchoGoldToolbarButton();
            pollEchoGoldScanStatus();
            renderModal();
            toast(`✨ เริ่มเช็ครูนก้อง/กัดกร่อนทอง ${ids.length} จอ (ทีละ 2 จอ)`, 'info');
          } else {
            toast(`⚠️ ${data?.error || 'เริ่มเช็คไม่สำเร็จ'}`, 'error');
          }
        } catch (err) {
          toast(`⚠️ ${err?.message || 'เริ่มเช็คไม่สำเร็จ'}`, 'error');
        }
      });
    };

    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        state.echoGoldModalRenderFn = null;
        modal.remove();
      }
    });
    document.body.appendChild(modal);
    state.echoGoldModalRenderFn = renderModal;
    renderModal();
  }

  function syncAutoSyncTimer() {
    if (state.autoSyncTimer) {
      clearInterval(state.autoSyncTimer);
      state.autoSyncTimer = null;
    }
    if (state.autoSync && isTabVisible()) {
      state.autoSyncTimer = setInterval(() => {
        if (!isTabVisible()) {
          syncAutoSyncTimer();
          return;
        }
        fetchOverview(true, false);
      }, 30000);
    }
  }

  async function onTabShown() {
    const pane = document.getElementById('global-inventory-pane');
    if (!pane) return;
    ensureShell(pane);
    syncAutoSyncTimer();
    pollBulkVaultStatus(false);
    pollItemTradeStatus();
    pollEchoGoldScanStatus();
    if (state.clients.length === 0) {
      await fetchOverview(false, true);
    } else {
      renderResults();
    }
    // Kick off fresh scan when tab opens (respecting short cooldown 8s so tab-switching doesn't spam)
    if (!state.lastUpdated || state.fromCache || (Date.now() - state.lastUpdated) > 8000) {
      fetchOverview(true, false);
    }
  }

  window.addEventListener('pm-main-tab-changed', (e) => {
    if (e?.detail?.tabName !== 'inventory') {
      hideTooltip();
      syncAutoSyncTimer();
      if (state.bulkPollTimer) {
        clearTimeout(state.bulkPollTimer);
        state.bulkPollTimer = null;
      }
      if (state.tradePollTimer) {
        clearTimeout(state.tradePollTimer);
        state.tradePollTimer = null;
      }
      if (state.echoGoldPollTimer && !document.getElementById('gi-echo-gold-modal')) {
        clearTimeout(state.echoGoldPollTimer);
        state.echoGoldPollTimer = null;
      }
    }
  });

  root.GlobalInventory = {
    onTabShown,
    refresh: () => fetchOverview(true, false),
    getState: () => state,
    openBulkVaultDialog,
    filterInventoryData,
    aggregateFilteredItems,
    formatCompactBadgeCount,
    normalizeTradeTermsFromQuery,
    findTradeCandidatesForReceiver,
    CATEGORY_META
  };
})(typeof window !== 'undefined' ? window : globalThis);
