/* ============================================================================
 * Nightcamp Live Idle Camp (live_camp.js)
 * Flagship 60fps Canvas 2D Interactive RPG Camp Dashboard for Nightcamp Manager
 * 100% Local Assets (/assets/camp/camp_*.webp, /wiki/data.json, /wiki/atlases/*.webp)
 * ============================================================================ */
(function (global) {
  'use strict';

  const WORLD_W = 1920;
  const WORLD_H = 1020;
  const ISLAND_LEFT = 24;
  const ISLAND_RIGHT = 1896;
  const ISLAND_TOP = 24;
  const ISLAND_BOTTOM = 996;
  const ISLAND_W = ISLAND_RIGHT - ISLAND_LEFT; // 1872
  const ISLAND_H = ISLAND_BOTTOM - ISLAND_TOP; // 972
  const PLAZA_CX = 982;
  const PLAZA_CY = 536;

  // Wide primary slot spacing prevents overhead pills from touching horizontally
  const WIDE_DX = 88;
  const WIDE_DY = 70;
  // Tighter overflow spacing guarantees minDist >= 56px even with 70+ bots in ONE zone
  const MIN_SLOT_DIST = 56;
  const OVERFLOW_DX = 68;
  const OVERFLOW_DY = 59;

  // ==========================================================================
  // 1. Static Fallback Job Table (all 46 Nightcamp jobs from /wiki/data.json)
  // ==========================================================================
  const STATIC_JOBS = [
    ['traveler', 'Traveler', 'นักเดินทาง', 0],
    ['knight', 'Knight', 'อัศวิน', 1],
    ['mage', 'Mage', 'นักเวท', 2],
    ['archer', 'Archer', 'นักธนู', 3],
    ['rogue', 'Rogue', 'โจร', 4],
    ['priest', 'Priest', 'นักบวช', 5],
    ['paladin', 'Paladin', 'พาลาดิน', 6],
    ['dragonknight', 'Dragon Knight', 'อัศวินมังกร', 7],
    ['archmage', 'Archmage', 'อาร์คเมจ', 8],
    ['warlock', 'Lantern Warlock', 'จอมขมังเวทตะเกียง', 9],
    ['ranger', 'Ranger', 'เรนเจอร์', 10],
    ['wolfhunter', 'Wolf Hunter', 'พรานหมาป่า', 11],
    ['assassin', 'Assassin', 'นักฆ่า', 12],
    ['shinobi', 'Shinobi', 'นินจา', 13],
    ['bishop', 'Bishop', 'บิชอป', 14],
    ['monk', 'Monk', 'นักพรต', 15],
    ['swordmaster', 'Swordmaster', 'นักดาบ', 16],
    ['berserker', 'Berserker', 'เบอร์เซิร์กเกอร์', 17],
    ['firemage', 'Fire Mage', 'นักเวทไฟ', 18],
    ['icemage', 'Ice Mage', 'นักเวทน้ำแข็ง', 19],
    ['bard', 'Bard', 'นักกวี', 20],
    ['gunslinger', 'Gunslinger', 'มือปืน', 21],
    ['reaper', 'Reaper', 'ยมทูต', 22],
    ['puppeteer', 'Puppeteer', 'นักเชิดหุ่น', 23],
    ['lightkeeper', 'Lightkeeper', 'ผู้จุดตะเกียง', 24],
    ['wisp', 'Wisp Shepherd', 'ผู้เลี้ยงดวงไฟ', 25],
    ['dawnwarden', 'Dawn Warden', 'ผู้พิทักษ์รุ่งอรุณ', 26],
    ['dragonbound', 'Dragonbound', 'ผูกพันมังกร', 27],
    ['starblade', 'Star Blade', 'ดาบดารา', 28],
    ['starcore', 'Star Core', 'แกนดาว', 29],
    ['winterlord', 'Winter Lord', 'จ้าวเหมันต์', 30],
    ['astral', 'Astral Mage', 'นักเวทดวงดาว', 31],
    ['hexlord', 'Dark Moon Lord', 'จ้าวจันทร์มืด', 32],
    ['bloodmoon', 'Blood Moon', 'จันทร์เลือด', 33],
    ['moonsniper', 'Silent Moon Hunter', 'พรานจันทร์เงียบ', 34],
    ['packalpha', 'Full Moon Alpha', 'จ่าฝูงจันทร์เต็มดวง', 35],
    ['maestro', 'Forest Maestro', 'วาทยกรแห่งป่า', 36],
    ['outlaw', 'Midnight Gunslinger', 'มือปืนเที่ยงคืน', 37],
    ['eclipse', 'Eclipse Assassin', 'นักฆ่าสุริยคราส', 38],
    ['shadowlord', 'Lord of Shadows', 'จอมเงา', 39],
    ['harvester', 'Moon Harvester', 'ผู้เก็บเกี่ยวจันทร์', 40],
    ['showmaster', 'Night Showmaster', 'เจ้าโชว์ราตรี', 41],
    ['starsaint', 'Star Saint', 'นักบุญดารา', 42],
    ['meteorfist', 'Meteor Fist', 'หมัดดาวตก', 43],
    ['beacon', 'Beacon Keeper', 'ผู้เฝ้าไฟสัญญาณ', 44],
    ['starshepherd', 'Star Shepherd', 'ผู้เลี้ยงดาว', 45]
  ];

  const JOB_ALIASES = {
    novice: 0,
    swordsman: 1,
    swordman: 1,
    magician: 2,
    wizard: 8,
    hunter: 10,
    thief: 4,
    acolyte: 5,
    cleric: 5,
    ninja: 13,
    gunner: 21,
    'lantern warlock': 9,
    'dragon knight': 7,
    'wolf hunter': 11,
    'fire mage': 18,
    'ice mage': 19
  };

  // Ambient cute Nightcamp monsters for the Hunting Meadow (from wiki_mons.webp)
  const DEFAULT_FARM_MONSTERS = [
    { id: 'slime_green', name: 'Leaf Slime', idx: 0, hp: 100 },
    { id: 'slime_blue', name: 'Clearwater Slime', idx: 1, hp: 100 },
    { id: 'slime_stone', name: 'Mossy Rock Slime', idx: 2, hp: 100 },
    { id: 'slime_honey', name: 'Honey Slime', idx: 3, hp: 100 },
    { id: 'boar', name: 'Stubtusk Boar', idx: 9, hp: 100 },
    { id: 'bee', name: 'Giant Bee', idx: 7, hp: 100 },
    { id: 'moth', name: 'Glowing Night Moth', idx: 8, hp: 100 },
    { id: 'bat', name: 'Nightfall Bat', idx: 6, hp: 100 }
  ];

  // ==========================================================================
  // 2. 6-Zone Widescreen Island Geometry & Interactive Landmarks (1920 x 1020)
  // ==========================================================================
  const ZONES = {
    farm: {
      id: 'farm',
      label: 'ลานฟาร์ม',
      icon: '⚔️',
      title: '⚔️ ลานฟาร์มมอนสเตอร์',
      accent: '#34d399',
      camX: 430,
      camY: 400,
      camZoom: 1.18,
      slotCx: 430,
      slotCy: 415,
      aspectX: 1.48,
      aspectY: 1.0,
      bounds: { minX: 68, maxX: 785, minY: 165, maxY: 635 }
    },
    market: {
      id: 'market',
      label: 'ตลาด/คลัง',
      icon: '🏪',
      title: '🏪 ตลาดกลาง & 🏦 คลังลุงโกโก้',
      accent: '#fbbf24',
      camX: 1535,
      camY: 315,
      camZoom: 1.25,
      slotCx: 1535,
      slotCy: 365,
      aspectX: 1.42,
      aspectY: 0.85,
      bounds: { minX: 1245, maxX: 1845, minY: 235, maxY: 505 }
    },
    renew: {
      id: 'renew',
      label: 'สวรรค์',
      icon: '🕊️',
      title: '🕊️ บันไดสวรรค์ & แท่น Renew',
      accent: '#fcd34d',
      camX: 985,
      camY: 255,
      camZoom: 1.28,
      slotCx: 985,
      slotCy: 335,
      aspectX: 1.2,
      aspectY: 0.95,
      bounds: { minX: 805, maxX: 1165, minY: 195, maxY: 475 }
    },
    rest: {
      id: 'rest',
      label: 'พัก',
      icon: '🔥',
      title: '🔥 กองไฟพักผ่อน',
      accent: '#fb923c',
      camX: 980,
      camY: 760,
      camZoom: 1.25,
      slotCx: 980,
      slotCy: 775,
      aspectX: 1.38,
      aspectY: 0.92,
      bounds: { minX: 700, maxX: 1260, minY: 585, maxY: 945 }
    },
    pond: {
      id: 'pond',
      label: 'บ่อน้ำ',
      icon: '🌊',
      title: '🌊 บ่อน้ำตะเกียดตะกาย (มีปัญหา/โหลด/ปิดจอ)',
      accent: '#38bdf8',
      camX: 1560,
      camY: 775,
      camZoom: 1.22,
      slotCx: 1565,
      slotCy: 790,
      aspectX: 1.4,
      aspectY: 0.88,
      bounds: { minX: 1295, maxX: 1850, minY: 645, maxY: 945 }
    },
    jail: {
      id: 'jail',
      label: 'แจ้งเตือน',
      icon: '🔒',
      title: '🔒 มุมคุก / แจ้งเตือนหนัก',
      accent: '#f87171',
      camX: 375,
      camY: 815,
      camZoom: 1.25,
      slotCx: 405,
      slotCy: 825,
      aspectX: 1.4,
      aspectY: 0.85,
      bounds: { minX: 85, maxX: 650, minY: 710, maxY: 945 }
    }
  };

  const ZONE_ORDER = ['farm', 'market', 'renew', 'rest', 'pond', 'jail'];

  // 8 clickable landmarks across the 6 zones + Central Crossroads Treasury Pouch Hub
  const BUILDINGS = [
    {
      id: 'farm_board',
      zone: 'farm',
      spriteKey: 'farm_board',
      x: 205,
      y: 122,
      w: 194,
      h: 112,
      spriteMaxW: 204,
      spriteMaxH: 136,
      anchorOffsetY: 46,
      shadowRx: 86,
      shadowRy: 22,
      labelPlacement: 'bottom',
      labelGap: 8,
      icon: '⚔️',
      label: 'ลานฟาร์ม',
      accent: '#34d399',
      excludePad: 24
    },
    {
      id: 'renew_shrine',
      zone: 'renew',
      spriteKey: 'renew_shrine',
      x: 985,
      y: 124,
      w: 244,
      h: 124,
      spriteMaxW: 240,
      spriteMaxH: 158,
      anchorOffsetY: 70,
      shadowRx: 94,
      shadowRy: 22,
      labelPlacement: 'top',
      labelGap: 5,
      icon: '🕊️',
      label: 'แท่นสวรรค์ (Renew)',
      accent: '#fcd34d',
      excludePad: 22
    },
    {
      id: 'market_stall',
      zone: 'market',
      spriteKey: 'market_stall',
      x: 1385,
      y: 162,
      w: 196,
      h: 118,
      spriteMaxW: 206,
      spriteMaxH: 146,
      anchorOffsetY: 56,
      shadowRx: 84,
      shadowRy: 22,
      labelPlacement: 'top',
      labelGap: 6,
      icon: '🏪',
      label: 'ตลาดกลาง',
      accent: '#f59e0b',
      excludePad: 24
    },
    {
      id: 'coco_vault',
      zone: 'market',
      spriteKey: 'coco_vault',
      x: 1675,
      y: 162,
      w: 202,
      h: 122,
      spriteMaxW: 214,
      spriteMaxH: 150,
      anchorOffsetY: 58,
      shadowRx: 90,
      shadowRy: 23,
      labelPlacement: 'top',
      labelGap: 6,
      icon: '🏦',
      label: 'คลังลุงโกโก้',
      accent: '#fbbf24',
      excludePad: 24
    },
    {
      id: 'campfire',
      zone: 'rest',
      spriteKey: 'campfire',
      x: 980,
      y: 748,
      w: 196,
      h: 138,
      spriteMaxW: 216,
      spriteMaxH: 148,
      anchorOffsetY: 56,
      shadowRx: 94,
      shadowRy: 24,
      labelPlacement: 'top',
      labelGap: 6,
      icon: '🔥',
      label: 'กองไฟพักผ่อน',
      accent: '#fb923c',
      excludePad: 28
    },
    {
      id: 'rescue_pond',
      zone: 'pond',
      spriteKey: 'rescue_pond',
      x: 1412,
      y: 636,
      w: 196,
      h: 106,
      spriteMaxW: 208,
      spriteMaxH: 136,
      anchorOffsetY: 48,
      shadowRx: 82,
      shadowRy: 20,
      labelPlacement: 'top',
      labelGap: 6,
      icon: '🌊',
      label: 'บ่อน้ำ (ปัญหา/โหลด)',
      accent: '#38bdf8',
      excludePad: 22
    },
    {
      id: 'jail_cell',
      zone: 'jail',
      spriteKey: 'jail_cell',
      x: 192,
      y: 748,
      w: 188,
      h: 114,
      spriteMaxW: 196,
      spriteMaxH: 144,
      anchorOffsetY: 50,
      shadowRx: 84,
      shadowRy: 22,
      labelPlacement: 'top',
      labelGap: 6,
      icon: '🔒',
      label: 'มุมแจ้งเตือน/คุก',
      accent: '#f87171',
      excludePad: 22
    },
    {
      id: 'treasury_hub',
      zone: 'treasury',
      spriteKey: 'treasury_pouch',
      x: PLAZA_CX,
      y: 516,
      w: 118,
      h: 110,
      spriteMaxW: 114,
      spriteMaxH: 110,
      anchorOffsetY: 44,
      shadowRx: 54,
      shadowRy: 16,
      labelPlacement: 'bottom',
      labelGap: 4,
      icon: '💰',
      label: 'ถุงเงินรวมกลางหมู่บ้าน (แยกเซิร์ฟเวอร์)',
      accent: '#fbbf24',
      excludePad: 16
    }
  ];

  // ==========================================================================
  // 3. Pure Testable Helpers (exported on _internals)
  // ==========================================================================
  function normalizeKey(str) {
    return String(str || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\u0E00-\u0E7F]+/g, '');
  }

  function hashString(str) {
    const s = String(str || '');
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function isProblemNotInGameLocal(p) {
    if (!p || !p.isRunning) return false;
    const st = p.liveState;
    if (!st || st.error || st._syntheticLoading) return true;
    const screenPhase = st.screenPhase || 'in_game';
    if (screenPhase !== 'in_game') return true;
    if (st.accountBanned || p.isBanned) return true;
    return false;
  }

  function isBotStoppedLocal(p) {
    if (!p || isProblemNotInGameLocal(p)) return false;
    const st = p.isRunning ? p.liveState : null;
    if (Boolean(st?.postSellOverweightStop || p.postSellOverweightStop)) return true;
    if (!p.isRunning || !st) return false;
    const screenPhase = st.screenPhase || 'in_game';
    if (screenPhase !== 'in_game') return false;
    return !st.isBotRunning;
  }

  /**
   * Exact priority classifier:
   * jail -> renew -> pond -> market -> rest -> farm
   */
  function classifyProfileZone(p) {
    if (!p || typeof p !== 'object') return 'pond';
    const st = p.isRunning ? p.liveState : null;

    // 1. Jail / Ban / IP Block / Trash-Death Alert
    if (
      Boolean(
        p.isJailed ||
        p.isBanned ||
        p.isIpDeviceBlocked ||
        st?.accountBanned ||
        p.trashState?.marked
      )
    ) {
      return 'jail';
    }

    // 2. Heaven's Stairs / Renew Shrine
    if (Boolean(p.renewState?.active || p.renewState?.celebrating)) {
      return 'renew';
    }

    // 3. Rescue Pond: offline, problem/not-in-game, or active humanCheck captcha
    const problemNotInGame =
      typeof global.isProfileProblemNotInGame === 'function'
        ? Boolean(global.isProfileProblemNotInGame(p))
        : isProblemNotInGameLocal(p);
    if (!p.isRunning || problemNotInGame || Boolean(st?.humanCheck?.active)) {
      return 'pond';
    }

    // 4. Market / Uncle Coco Vault Plaza
    const botStatus = String(st?.botStatus || '');
    if (
      Boolean(p.vaultWithdrawState?.active) ||
      /ขาย|ตลาด|ซื้อ|คลัง|ซ่อม/.test(botStatus)
    ) {
      return 'market';
    }

    // 5. Warm Campfire Rest (online in-game, bot stopped or post-sell overweight stop)
    const stopped =
      typeof global.isProfileBotStopped === 'function'
        ? Boolean(global.isProfileBotStopped(p))
        : isBotStoppedLocal(p);
    if (stopped) {
      return 'rest';
    }

    // 6. Active Hunting / Farming Meadow
    return 'farm';
  }

  function pointInsideBuilding(x, y, b) {
    const pad = b.excludePad || 18;
    return (
      x >= b.x - b.w / 2 - pad &&
      x <= b.x + b.w / 2 + pad &&
      y >= b.y - b.h / 2 - pad &&
      y <= b.y + b.h / 2 + pad
    );
  }

  function pointHitsAnyBuilding(x, y) {
    for (let i = 0; i < BUILDINGS.length; i++) {
      if (pointInsideBuilding(x, y, BUILDINGS[i])) return true;
    }
    return false;
  }

  /**
   * Deterministic wide-hex slot allocator:
   * - Primary pass uses WIDE_DX=88px, WIDE_DY=70px inside each zone so overhead pills never touch!
   * - Overflow pass smoothly expands outward with MIN_SLOT_DIST >= 56px so 70+ bots in ONE zone have 0 overlap!
   */
  const _slotCache = new Map();
  function computeZoneSlots(zoneId, count) {
    const n = Math.max(0, Math.floor(Number(count) || 0));
    if (n === 0) return [];
    const zone = ZONES[zoneId] || ZONES.farm;
    const cacheKey = `${zone.id}:${n}`;
    if (_slotCache.has(cacheKey)) {
      return _slotCache.get(cacheKey);
    }

    const slots = [];
    const minXWorld = ISLAND_LEFT + 38;
    const maxXWorld = ISLAND_RIGHT - 38;
    const minYWorld = ISLAND_TOP + 52;
    const maxYWorld = ISLAND_BOTTOM - 36;

    function canPlace(x, y, ignoreBuildings, minDistOverride) {
      if (x < minXWorld || x > maxXWorld || y < minYWorld || y > maxYWorld) {
        return false;
      }
      if (!ignoreBuildings && pointHitsAnyBuilding(x, y)) return false;
      const md = minDistOverride || MIN_SLOT_DIST;
      const minSq = md * md;
      for (let i = 0; i < slots.length; i++) {
        const dx = x - slots[i].x;
        const dy = y - slots[i].y;
        if (dx * dx + dy * dy < minSq) return false;
      }
      return true;
    }

    // Special Heaven's Stairs ascending choreography for first 6 renewing bots!
    if (zone.id === 'renew') {
      const stairAnchors = [
        { x: 946, y: 222 },
        { x: 1024, y: 256 },
        { x: 946, y: 294 },
        { x: 1024, y: 328 },
        { x: 946, y: 366 },
        { x: 1024, y: 400 }
      ];
      for (let i = 0; i < stairAnchors.length && slots.length < n; i++) {
        const pt = stairAnchors[i];
        if (canPlace(pt.x, pt.y, false, MIN_SLOT_DIST)) {
          slots.push({ x: pt.x, y: pt.y, onStairs: true, stairStep: stairAnchors.length - i });
        }
      }
    }

    const cx = zone.slotCx;
    const cy = zone.slotCy;
    const ax = zone.aspectX || 1.3;
    const ay = zone.aspectY || 1.0;
    const bnd = zone.bounds;

    function buildCandidates(dxStep, dyStep, maxRing, restrictToBounds, ignoreBuildings) {
      const cands = [];
      for (let r = -maxRing; r <= maxRing; r++) {
        const rowOffset = (Math.abs(r) % 2 === 1) ? 0.5 : 0;
        const py = cy + r * dyStep;
        if (py < minYWorld || py > maxYWorld) continue;
        for (let q = -maxRing; q <= maxRing; q++) {
          const px = cx + (q + rowOffset) * dxStep;
          if (px < minXWorld || px > maxXWorld) continue;
          const inZoneBounds =
            px >= bnd.minX && px <= bnd.maxX && py >= bnd.minY && py <= bnd.maxY;
          if (restrictToBounds && !inZoneBounds) continue;
          if (!ignoreBuildings && pointHitsAnyBuilding(px, py)) continue;
          const dx = (px - cx) / ax;
          const dy = (py - cy) / ay;
          const dist = Math.hypot(dx, dy);
          cands.push({ x: Math.round(px * 10) / 10, y: Math.round(py * 10) / 10, dist });
        }
      }
      cands.sort((a, b) => a.dist - b.dist || a.y - b.y || a.x - b.x);
      return cands;
    }

    // Pass 1: Wide airy spacing (88x70) inside preferred zone — ZERO touching overhead pills!
    if (slots.length < n) {
      const pass1 = buildCandidates(WIDE_DX, WIDE_DY, 10, true, false);
      for (let i = 0; i < pass1.length && slots.length < n; i++) {
        if (canPlace(pass1[i].x, pass1[i].y, false, 72)) {
          slots.push({ x: pass1[i].x, y: pass1[i].y });
        }
      }
    }

    // Pass 2: Medium-wide overflow around zone (keeps labels clean up to ~55 bots)
    if (slots.length < n) {
      const pass2 = buildCandidates(OVERFLOW_DX, OVERFLOW_DY, 16, true, false);
      for (let i = 0; i < pass2.length && slots.length < n; i++) {
        if (canPlace(pass2[i].x, pass2[i].y, false, MIN_SLOT_DIST)) {
          slots.push({ x: pass2[i].x, y: pass2[i].y });
        }
      }
    }

    // Pass 3: Expanding island-wide overflow for 70+ bots crammed into a single zone
    if (slots.length < n) {
      const pass3 = buildCandidates(OVERFLOW_DX, OVERFLOW_DY, 24, false, false);
      for (let i = 0; i < pass3.length && slots.length < n; i++) {
        if (canPlace(pass3[i].x, pass3[i].y, false, MIN_SLOT_DIST)) {
          slots.push({ x: pass3[i].x, y: pass3[i].y });
        }
      }
    }

    // Pass 4: Ultimate fallback ignoring building exclusion if >150 bots in one zone
    if (slots.length < n) {
      const pass4 = buildCandidates(OVERFLOW_DX, OVERFLOW_DY, 28, false, true);
      for (let i = 0; i < pass4.length && slots.length < n; i++) {
        if (canPlace(pass4[i].x, pass4[i].y, true, MIN_SLOT_DIST)) {
          slots.push({ x: pass4[i].x, y: pass4[i].y });
        }
      }
    }

    if (_slotCache.size > 80) _slotCache.clear();
    _slotCache.set(cacheKey, slots);
    return slots;
  }

  function formatCompactZeny(val, shortOverview) {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) return '0';
    if (n >= 1e9) return (n / 1e9).toFixed(shortOverview ? 1 : 2).replace(/\.?0+$/, '') + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(shortOverview || n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(shortOverview || n >= 1e5 ? 0 : 1).replace(/\.?0+$/, '') + 'k';
    return String(Math.floor(n));
  }

  function formatFullNumber(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return '0';
    return Math.floor(n).toLocaleString('en-US');
  }

  /**
   * Dynamic scale curve for the Central Giant Gold Coin Pouch based on grandTotalZeny.
   * Capped log10 curve:
   * - <= 200k z  -> 0.76x (~84px tall)
   * - 5M-10M z   -> ~1.07x-1.15x (~118-126px tall)
   * - >= 100M z  -> 1.42x (~156px tall, never colliding with Heaven's Stairs or Campfire)
   */
  function computeTreasuryPouchScale(grandTotalZeny) {
    const z = Math.max(0, Number(grandTotalZeny) || 0);
    const MIN_Z = 200000;
    const MAX_Z = 100000000;
    const MIN_SCALE = 0.76;
    const MAX_SCALE = 1.42;
    if (z <= MIN_Z) return MIN_SCALE;
    if (z >= MAX_Z) return MAX_SCALE;
    const lo = Math.log10(MIN_Z);
    const hi = Math.log10(MAX_Z);
    const rawT = Math.max(0, Math.min(1, (Math.log10(z) - lo) / (hi - lo)));
    const curved = Math.pow(rawT, 1.15);
    return Number((MIN_SCALE + curved * (MAX_SCALE - MIN_SCALE)).toFixed(4));
  }

  const FALLBACK_SERVER_CATALOG = [
    { key: 'moonlight', order: 1, code: 'S1', name: 'Moonlight', label: 'S1 · Moonlight' },
    { key: 'stardust', order: 2, code: 'S2', name: 'Stardust', label: 'S2 · Stardust' },
    { key: 'nightfall', order: 3, code: 'S3', name: 'Nightfall', label: 'S3 · Nightfall' },
    { key: 'sunflare', order: 4, code: 'S4', name: 'Sunflare', label: 'S4 · Sunflare' }
  ];

  function resolveServerBucketMeta(p) {
    if (typeof global.resolveProfileServerInfo === 'function') {
      try {
        const info = global.resolveProfileServerInfo(p);
        if (info && typeof info === 'object') {
          const isAuto = info.key === 'auto' || !info.code || info.code === 'AUTO';
          if (isAuto) {
            return {
              key: 'unknown',
              order: 999,
              code: 'Unknown',
              shortLabel: 'Unknown',
              label: 'Unknown'
            };
          }
          const code = String(info.code || info.shortLabel || info.name || info.label || 'Unknown').trim();
          const label = String(info.label || info.shortLabel || code).trim();
          const shortLabel = /^S\d+$/i.test(code) ? code.toUpperCase() : code.slice(0, 12);
          return {
            key: String(info.key || code.toLowerCase()),
            order: Number.isFinite(info.order) ? info.order : 50,
            code,
            shortLabel,
            label
          };
        }
      } catch (_) {}
    }

    const st = p?.isRunning ? p.liveState : null;
    const raw = String(p?.serverName || st?.serverName || p?.lastServerName || '').trim();
    if (!raw) {
      return {
        key: 'unknown',
        order: 999,
        code: 'Unknown',
        shortLabel: 'Unknown',
        label: 'Unknown'
      };
    }

    const low = raw.toLowerCase();
    for (let i = 0; i < FALLBACK_SERVER_CATALOG.length; i++) {
      const m = FALLBACK_SERVER_CATALOG[i];
      if (
        low === m.key ||
        low.includes(m.key) ||
        low === m.code.toLowerCase() ||
        low.startsWith(m.code.toLowerCase() + ' ') ||
        low.startsWith(m.code.toLowerCase() + '·') ||
        low.startsWith(m.code.toLowerCase() + '-')
      ) {
        return {
          key: m.key,
          order: m.order,
          code: m.code,
          shortLabel: m.code,
          label: m.label
        };
      }
    }

    const sNumMatch = raw.match(/^S(\d+)\b/i);
    if (sNumMatch) {
      const num = parseInt(sNumMatch[1], 10);
      const code = `S${num}`;
      return {
        key: `s${num}`,
        order: num,
        code,
        shortLabel: code,
        label: raw
      };
    }

    const safeKey = low.replace(/[^a-z0-9_-]+/g, '_') || 'custom';
    return {
      key: `srv_${safeKey}`,
      order: 50,
      code: raw,
      shortLabel: raw.slice(0, 12),
      label: raw
    };
  }

  /**
   * Pure helper: aggregates hand Zeny, vault Zeny, total Zeny, GP/H & bot counts per server.
   */
  function summarizeZenyByServer(profiles) {
    const list = Array.isArray(profiles) ? profiles : [];
    const byKey = new Map();
    let totalCount = 0;
    let onlineCount = 0;
    let grandHandZeny = 0;
    let grandVaultZeny = 0;
    let grandTotalZeny = 0;
    let grandGph = 0;

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || typeof p !== 'object') continue;
      const meta = resolveServerBucketMeta(p);
      let row = byKey.get(meta.key);
      if (!row) {
        row = {
          key: meta.key,
          code: meta.code,
          shortLabel: meta.shortLabel,
          label: meta.label,
          order: meta.order,
          count: 0,
          onlineCount: 0,
          handZeny: 0,
          vaultZeny: 0,
          totalZeny: 0,
          gph: 0
        };
        byKey.set(meta.key, row);
      }

      const hand = Math.max(0, getProfileZeny(p));
      const vault = Math.max(0, getProfileVaultZeny(p));
      const tot = hand + vault;
      const gph = Math.max(0, getProfileGph(p));
      const isOnline = Boolean(p.isRunning);

      row.count += 1;
      if (isOnline) row.onlineCount += 1;
      row.handZeny += hand;
      row.vaultZeny += vault;
      row.totalZeny += tot;
      row.gph += gph;

      totalCount += 1;
      if (isOnline) onlineCount += 1;
      grandHandZeny += hand;
      grandVaultZeny += vault;
      grandTotalZeny += tot;
      grandGph += gph;
    }

    const servers = Array.from(byKey.values()).sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return String(a.label).localeCompare(String(b.label), undefined, { numeric: true });
    });

    return {
      servers,
      totalCount,
      onlineCount,
      grandHandZeny,
      grandVaultZeny,
      grandTotalZeny,
      grandGph
    };
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // ==========================================================================
  // 4. Local Atlas & Hand-Painted Camp Sprite Loader (Zero External CDN)
  // ==========================================================================
  const CAMP_SPRITE_PATHS = {
    market_stall: '/assets/camp/camp_market_stall.webp',
    coco_vault: '/assets/camp/camp_coco_vault.webp',
    renew_shrine: '/assets/camp/camp_heaven_shrine.webp',
    farm_board: '/assets/camp/camp_hunting_tent.webp',
    campfire: '/assets/camp/camp_campfire_lounge.webp',
    jail_cell: '/assets/camp/camp_jail_cage.webp',
    rescue_pond: '/assets/camp/camp_pier_buoy.webp',
    pine_tree: '/assets/camp/camp_pine_tree.webp',
    lantern_post: '/assets/camp/camp_lantern_post.webp',
    treasury_pouch: '/assets/camp/camp_treasury_pouch.webp'
  };

  const campAssets = {
    started: false,
    loadedCount: 0,
    totalCount: Object.keys(CAMP_SPRITE_PATHS).length,
    sprites: Object.create(null)
  };

  function getCampSprite(key) {
    const entry = campAssets.sprites[key];
    if (entry && entry.ready && entry.img && (entry.img.naturalWidth || entry.img.width) > 0) {
      return entry.img;
    }
    return null;
  }

  function ensureCampAssetsLoaded() {
    if (campAssets.started || typeof Image === 'undefined') return;
    campAssets.started = true;
    const keys = Object.keys(CAMP_SPRITE_PATHS);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const src = CAMP_SPRITE_PATHS[key];
      const entry = { img: null, ready: false, failed: false, src };
      campAssets.sprites[key] = entry;
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if ((img.naturalWidth || img.width) > 0) {
          entry.img = img;
          entry.ready = true;
          campAssets.loadedCount++;
          if (state.active && state.mounted) renderFrame();
        }
      };
      img.onerror = () => {
        entry.failed = true;
      };
      img.src = src;
    }
  }

  const atlas = {
    started: false,
    dataLoaded: false,
    jobsImg: null,
    jobsReady: false,
    jobsSpec: { cols: 22, cell: 180, n: 46 },
    monsImg: null,
    monsReady: false,
    monsSpec: { cols: 36, cell: 112, n: 482 },
    jobLookup: Object.create(null),
    jobByIdx: Object.create(null),
    monsterCatalog: DEFAULT_FARM_MONSTERS.slice()
  };

  function seedStaticJobs() {
    for (let i = 0; i < STATIC_JOBS.length; i++) {
      const [id, en, th, idx] = STATIC_JOBS[i];
      atlas.jobLookup[normalizeKey(id)] = idx;
      atlas.jobLookup[normalizeKey(en)] = idx;
      atlas.jobLookup[normalizeKey(th)] = idx;
      atlas.jobByIdx[idx] = { id, en, th, idx };
    }
    const aliasKeys = Object.keys(JOB_ALIASES);
    for (let i = 0; i < aliasKeys.length; i++) {
      atlas.jobLookup[normalizeKey(aliasKeys[i])] = JOB_ALIASES[aliasKeys[i]];
    }
  }
  seedStaticJobs();

  function resolveJobSpriteIndex(profile) {
    if (!profile) return null;
    const st = profile.isRunning ? profile.liveState : null;
    const candidates = [
      st?.jobId,
      st?.charClass,
      profile.lastCharClass,
      profile.charClass,
      profile.liveState?.jobId,
      profile.liveState?.charClass
    ];
    for (let i = 0; i < candidates.length; i++) {
      const raw = candidates[i];
      if (raw == null || raw === '') continue;
      if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw < atlas.jobsSpec.n) {
        return Math.floor(raw);
      }
      const key = normalizeKey(raw);
      if (!key) continue;
      if (atlas.jobLookup[key] !== undefined) return atlas.jobLookup[key];
      const keys = Object.keys(atlas.jobLookup);
      for (let k = 0; k < keys.length; k++) {
        if (keys[k].length >= 4 && key.includes(keys[k])) {
          return atlas.jobLookup[keys[k]];
        }
      }
    }
    return null;
  }

  function ensureAtlasLoaded() {
    if (atlas.started || typeof Image === 'undefined' || typeof fetch === 'undefined') return;
    atlas.started = true;

    let dataFetchStarted = false;
    const startWikiDataFetch = () => {
      if (dataFetchStarted) return;
      dataFetchStarted = true;
      fetch('/wiki/data.json')
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data || typeof data !== 'object') return;
          atlas.dataLoaded = true;
          if (data.meta?.atlas?.jobs) {
            atlas.jobsSpec = {
              cols: data.meta.atlas.jobs.cols || 22,
              cell: data.meta.atlas.jobs.cell || 180,
              n: data.meta.atlas.jobs.n || 46
            };
          }
          if (data.meta?.atlas?.mons) {
            atlas.monsSpec = {
              cols: data.meta.atlas.mons.cols || 36,
              cell: data.meta.atlas.mons.cell || 112,
              n: data.meta.atlas.mons.n || 482
            };
          }
          if (Array.isArray(data.jobs)) {
            for (let i = 0; i < data.jobs.length; i++) {
              const j = data.jobs[i];
              const idx = Array.isArray(j.ic) ? j.ic[1] : i;
              if (typeof idx !== 'number') continue;
              if (j.id) atlas.jobLookup[normalizeKey(j.id)] = idx;
              if (j.n?.en) atlas.jobLookup[normalizeKey(j.n.en)] = idx;
              if (j.n?.th) atlas.jobLookup[normalizeKey(j.n.th)] = idx;
              atlas.jobByIdx[idx] = {
                id: j.id || '',
                en: j.n?.en || j.id || '',
                th: j.n?.th || j.n?.en || '',
                idx
              };
            }
          }
          if (Array.isArray(data.monsters) && data.monsters.length > 0) {
            const picked = data.monsters
              .filter((m) => !m.boss && Array.isArray(m.ic) && m.ic[0] === 'mons' && (m.lv || 1) <= 45)
              .slice(0, 14)
              .map((m) => ({
                id: m.id,
                name: m.n?.th || m.n?.en || m.id,
                idx: m.ic[1],
                hp: 100
              }));
            if (picked.length >= 6) {
              atlas.monsterCatalog = picked;
              syncFarmMonstersCatalog();
            }
          }
        })
        .catch(() => {});
    };

    // Load compact WebP sprite atlases FIRST (367KB + 239KB) before 6.25MB /wiki/data.json
    const jobsImg = new Image();
    jobsImg.decoding = 'async';
    jobsImg.onload = () => {
      atlas.jobsImg = jobsImg;
      atlas.jobsReady = true;
      startWikiDataFetch();
    };
    jobsImg.onerror = startWikiDataFetch;
    jobsImg.src = '/wiki/atlases/wiki_jobs.webp';

    const monsImg = new Image();
    monsImg.decoding = 'async';
    monsImg.onload = () => {
      atlas.monsImg = monsImg;
      atlas.monsReady = true;
    };
    monsImg.src = '/wiki/atlases/wiki_mons.webp';

    setTimeout(startWikiDataFetch, 900);
  }

  // ==========================================================================
  // 5. Search & Filter Matching (mirrors app.js #profiles-filter-bar)
  // ==========================================================================
  function matchesSearchAndFilter(p, opts) {
    const search = String(opts?.search || '').trim().toLowerCase();
    const filter = String(opts?.filter || 'all').trim().toLowerCase();
    const hasFilter = filter !== '' && filter !== 'all';
    const hasSearch = search.length > 0;
    if (!hasFilter && !hasSearch) return { active: false, matched: true };

    const st = p.isRunning ? p.liveState : null;
    const zone = classifyProfileZone(p);
    let passFilter = true;

    if (hasFilter) {
      if (filter === 'farming') {
        passFilter = Boolean(
          p.isRunning &&
          st &&
          st.isBotRunning &&
          (!st.screenPhase || st.screenPhase === 'in_game') &&
          !p.isBanned
        );
      } else if (filter === 'alert') {
        passFilter =
          zone === 'jail' ||
          (zone === 'pond' && p.isRunning) ||
          Boolean(st?.humanCheck?.active || st?.postSellOverweightStop || p.postSellOverweightStop);
      } else if (filter === 'stopped') {
        passFilter = isBotStoppedLocal(p);
      } else if (filter === 'online') {
        passFilter = Boolean(p.isRunning);
      }
    }

    let passSearch = true;
    if (hasSearch) {
      const srv =
        typeof global.resolveProfileServerInfo === 'function'
          ? global.resolveProfileServerInfo(p)
          : null;
      const haystack = [
        p.name,
        p.id,
        st?.charName,
        p.lastCharName,
        st?.charClass,
        p.lastCharClass,
        p.charClass,
        st?.map,
        st?.mapName,
        p.targetMap,
        p.account,
        p.email,
        srv?.label,
        srv?.shortLabel,
        srv?.name,
        p.notes
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      passSearch = haystack.includes(search);
    }

    return { active: true, matched: passFilter && passSearch };
  }

  // ==========================================================================
  // 6. Live Engine State
  // ==========================================================================
  const state = {
    mounted: false,
    active: false,
    reducedMotion: false,
    containerEl: null,
    canvasEl: null,
    ctx: null,
    hudTopEl: null,
    hudBottomEl: null,
    modalHostEl: null,
    resizeObserver: null,
    rafId: 0,
    lastFrameTs: 0,
    simTime: 0,
    dpr: 1,
    viewW: 1200,
    viewH: 680,

    // Camera (world coords at viewport center + zoom)
    cam: {
      x: (ISLAND_LEFT + ISLAND_RIGHT) / 2,
      y: (ISLAND_TOP + ISLAND_BOTTOM) / 2,
      zoom: 0.75,
      tx: (ISLAND_LEFT + ISLAND_RIGHT) / 2,
      ty: (ISLAND_TOP + ISLAND_BOTTOM) / 2,
      tzoom: 0.75,
      userControlled: false
    },

    // Pointer interaction
    pointer: {
      down: false,
      dragging: false,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      worldX: 0,
      worldY: 0,
      hoveredActorId: null,
      hoveredBuildingId: null
    },

    // Profiles & Actors
    profiles: [],
    profilesById: new Map(),
    filterOpts: { search: '', filter: 'all' },
    actorsById: new Map(),
    zoneCounts: { farm: 0, market: 0, renew: 0, rest: 0, pond: 0, jail: 0 },
    pondProblemCount: 0,
    selectedActorId: null,
    openDialog: null, // { type: 'char', id } | { type: 'building', id }
    farmOnlyFocus: false,

    // Ambient entities & particles
    monsters: [],
    particles: [],
    coinPops: [],
    slashArcs: [],
    treasuryCoins: [],
    treasury: {
      summary: {
        servers: [],
        totalCount: 0,
        onlineCount: 0,
        grandHandZeny: 0,
        grandVaultZeny: 0,
        grandTotalZeny: 0,
        grandGph: 0
      },
      displayScale: 0.92,
      targetScale: 0.92,
      lastGrandTotalZeny: null,
      bounceTimer: 1.35,
      bouncePhase: -1,
      bounceDuration: 0.72,
      bounceStrength: 1.0,
      burstCount: 7,
      burstFiredForHop: false,
      hopY: 0,
      sx: 1,
      sy: 1
    },
    fireflies: [],
    waterRipples: [],
    lilyPads: [],
    grassTufts: [],
    trees: [],
    lanterns: [],
    terrainCanvas: null,
    terrainBaked: false
  };

  function initWorldProps() {
    if (state.trees.length > 0) return;

    // Warm wrought-iron lantern posts flanking the curved cobblestone footpaths & crossroads
    state.lanterns = [
      { x: 912, y: 472, phase: 0.4 },
      { x: 1054, y: 472, phase: 1.9 },
      { x: 910, y: 604, phase: 3.1 },
      { x: 1056, y: 604, phase: 4.5 },
      { x: 774, y: 478, phase: 2.2 },
      { x: 1178, y: 396, phase: 0.9 },
      { x: 1252, y: 586, phase: 5.1 },
      { x: 722, y: 668, phase: 3.8 }
    ];

    // Hand-painted RPG pine trees framing the organic island coastline (zero building/slot overlap)
    const treeCoords = [
      [76, 108, 1.12], [358, 78, 0.96], [534, 84, 1.06], [696, 98, 0.98],
      [1198, 86, 1.02], [1846, 102, 1.08], [1866, 266, 0.96],
      [56, 308, 1.04], [52, 486, 1.08], [58, 628, 0.98], [56, 926, 0.92],
      [698, 948, 0.98], [1258, 952, 0.96], [1868, 558, 1.02], [1852, 926, 0.94]
    ];
    state.trees = treeCoords.map(([x, y, s], i) => ({
      x,
      y,
      scale: s,
      hue: i % 3 === 0 ? '#113338' : i % 3 === 1 ? '#143a33' : '#173142',
      seed: i * 1.73
    }));

    // Curated swaying foreground meadow grass tufts (avoiding plazas, pond, jail & crossroads)
    for (let i = 0; i < 36; i++) {
      const h1 = hashString('grass_x_' + i);
      const h2 = hashString('grass_y_' + i);
      const x = 96 + (h1 % 1710);
      const y = 112 + (h2 % 810);
      if (x > 1210 && y < 535) continue; // Market stone plaza
      if (x > 1250 && y > 580) continue; // Pond
      if (x < 680 && y > 660) continue; // Jail yard
      if (x > 790 && x < 1185 && y < 465) continue; // Heaven terrace & stairs
      if (Math.hypot(x - 982, y - 536) < 92) continue; // Crossroads
      state.grassTufts.push({ x, y, phase: (h1 % 628) / 100 });
    }

    // Twilight fireflies
    for (let i = 0; i < 18; i++) {
      const h1 = hashString('ff_x_' + i);
      const h2 = hashString('ff_y_' + i);
      state.fireflies.push({
        baseX: 120 + (h1 % 1660),
        baseY: 110 + (h2 % 800),
        r: 22 + (h1 % 45),
        speed: 0.45 + ((h2 % 60) / 100),
        phase: (h1 % 628) / 100
      });
    }

    // Ambient pond caustic ripple rings
    for (let i = 0; i < 7; i++) {
      state.waterRipples.push({
        x: 1368 + (i % 3) * 155 + ((i * 23) % 48),
        y: 696 + Math.floor(i / 3) * 112 + ((i * 19) % 34),
        phase: i / 7
      });
    }

    // Floating lily pads with occasional lotus buds inside the lush pond
    state.lilyPads = [
      { x: 1762, y: 696, r: 15, rot: 0.35, phase: 0.2, flower: '#fbcfe8' },
      { x: 1796, y: 748, r: 12, rot: 1.85, phase: 1.4, flower: null },
      { x: 1732, y: 888, r: 14, rot: 2.6, phase: 2.7, flower: '#fef08a' },
      { x: 1344, y: 856, r: 15, rot: 0.9, phase: 3.9, flower: '#fbcfe8' },
      { x: 1396, y: 896, r: 11.5, rot: 4.1, phase: 5.1, flower: null },
      { x: 1656, y: 648, r: 12.5, rot: 3.1, phase: 2.1, flower: null }
    ];

    // Spawn 8 ambient Nightcamp monsters roaming the expanded Hunting Meadow
    const monSpots = [
      [180, 295], [370, 245], [585, 275], [715, 360],
      [245, 455], [470, 435], [655, 515], [345, 585]
    ];
    state.monsters = monSpots.map(([x, y], i) => {
      const entry = atlas.monsterCatalog[i % atlas.monsterCatalog.length];
      return {
        homeX: x,
        homeY: y,
        x,
        y,
        tx: x,
        ty: y,
        idx: entry.idx,
        name: entry.name,
        facing: i % 2 === 0 ? 1 : -1,
        hopPhase: i * 0.9,
        wanderTimer: 1.2 + (i % 4) * 0.8,
        hitFlash: 0
      };
    });
  }

  function syncFarmMonstersCatalog() {
    for (let i = 0; i < state.monsters.length; i++) {
      const entry = atlas.monsterCatalog[i % atlas.monsterCatalog.length];
      state.monsters[i].idx = entry.idx;
      state.monsters[i].name = entry.name;
    }
  }

  // ==========================================================================
  // 7. Profile Sync & Actor Target Allocation
  // ==========================================================================
  function getProfileGph(p) {
    if (!p || !p.isRunning) return 0;
    try {
      if (typeof global.getProfileZenyRate === 'function') {
        const r = global.getProfileZenyRate(p);
        if (r && Number.isFinite(r.gph)) return Math.max(0, r.gph);
      }
    } catch (_) {}
    return 0;
  }

  function getProfileZeny(p) {
    const st = p?.isRunning ? p.liveState : null;
    if (st && typeof st.zeny === 'number' && Number.isFinite(st.zeny)) return st.zeny;
    if (st && typeof st.coins === 'number' && Number.isFinite(st.coins)) return st.coins;
    if (typeof p?.lastZeny === 'number' && Number.isFinite(p.lastZeny)) return p.lastZeny;
    return 0;
  }

  function getProfileVaultZeny(p) {
    const st = p?.isRunning ? p.liveState : null;
    if (st && typeof st.vaultCoins === 'number' && Number.isFinite(st.vaultCoins)) return st.vaultCoins;
    if (typeof p?.lastVaultCoins === 'number' && Number.isFinite(p.lastVaultCoins)) return p.lastVaultCoins;
    return 0;
  }

  function getProfileClassHue(p) {
    const st = p?.isRunning ? p.liveState : null;
    const cls = st?.charClass || p?.lastCharClass || p?.charClass || '';
    if (typeof global.getClassHue === 'function') {
      const h = global.getClassHue(cls);
      if (Number.isFinite(h)) return h;
    }
    return hashString(cls || p?.id || 'nc') % 360;
  }

  function getProfileAvatarUrl(p) {
    if (!p) return '';
    try {
      if (typeof global.getNightcampProfileAvatarUrl === 'function') {
        const u = global.getNightcampProfileAvatarUrl(p.id);
        if (u) return u;
      }
      if (typeof global.getPortraitSrc === 'function') {
        const u = global.getPortraitSrc(p, p.isRunning ? p.liveState : null);
        if (u) return u;
      }
    } catch (_) {}
    return p.liveState?.portrait || p.lastPortrait || '';
  }

  function updateProfiles(profiles, opts) {
    const list = Array.isArray(profiles) ? profiles : [];
    state.profiles = list;
    state.profilesById.clear();
    if (opts && typeof opts === 'object') {
      state.filterOpts = {
        search: String(opts.search || ''),
        filter: String(opts.filter || 'all')
      };
    }

    const buckets = { farm: [], market: [], renew: [], rest: [], pond: [], jail: [] };
    let pondProblems = 0;

    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || p.id == null) continue;
      const id = String(p.id);
      state.profilesById.set(id, p);
      const zone = classifyProfileZone(p);
      buckets[zone].push(p);
      if (zone === 'pond' && (p.isRunning || p.liveState?.humanCheck?.active)) {
        pondProblems++;
      }
    }

    // Active problem/captcha screens get prominent inner-pond slots before offline screens
    buckets.pond.sort((a, b) => {
      const ap = a.liveState?.humanCheck?.active ? 0 : a.isRunning ? 1 : 2;
      const bp = b.liveState?.humanCheck?.active ? 0 : b.isRunning ? 1 : 2;
      if (ap !== bp) return ap - bp;
      return String(a.id).localeCompare(String(b.id));
    });

    state.pondProblemCount = pondProblems;

    const aliveIds = new Set();

    for (let z = 0; z < ZONE_ORDER.length; z++) {
      const zoneId = ZONE_ORDER[z];
      const members = buckets[zoneId];
      state.zoneCounts[zoneId] = members.length;
      const slots = computeZoneSlots(zoneId, members.length);

      for (let i = 0; i < members.length; i++) {
        const p = members[i];
        const id = String(p.id);
        aliveIds.add(id);
        const slot = slots[i] || { x: ZONES[zoneId].slotCx, y: ZONES[zoneId].slotCy };
        const filterRes = matchesSearchAndFilter(p, state.filterOpts);
        const jobIdx = resolveJobSpriteIndex(p);
        const hue = getProfileClassHue(p);
        const st = p.isRunning ? p.liveState : null;

        let actor = state.actorsById.get(id);
        if (!actor) {
          const seed = hashString(id);
          actor = {
            id,
            x: slot.x,
            y: slot.y,
            tx: slot.x,
            ty: slot.y,
            zone: zoneId,
            prevZone: zoneId,
            onStairs: Boolean(slot.onStairs),
            facing: (seed % 2 === 0) ? 1 : -1,
            walkPhase: (seed % 628) / 100,
            idleSeed: (seed % 1000) / 1000,
            moving: false,
            attackCooldown: 0.7 + ((seed % 140) / 100),
            attackAnim: 0,
            slashAngle: 0,
            targetAlpha: 1,
            alpha: 1,
            highlighted: false,
            jobIdx,
            hue,
            profile: p,
            lastZenyShown: getProfileZeny(p),
            isProblemPond: zoneId === 'pond' && Boolean(p.isRunning || st?.humanCheck?.active)
          };
          state.actorsById.set(id, actor);
        } else {
          actor.prevZone = actor.zone;
          actor.zone = zoneId;
          actor.tx = slot.x;
          actor.ty = slot.y;
          actor.onStairs = Boolean(slot.onStairs);
          actor.jobIdx = jobIdx;
          actor.hue = hue;
          actor.profile = p;
          actor.isProblemPond = zoneId === 'pond' && Boolean(p.isRunning || st?.humanCheck?.active);
        }

        if (state.farmOnlyFocus) {
          const isFarm = zoneId === 'farm';
          actor.targetAlpha = isFarm ? 1 : 0.25;
          actor.highlighted = isFarm;
        } else if (filterRes.active) {
          actor.targetAlpha = filterRes.matched ? 1 : 0.25;
          actor.highlighted = filterRes.matched;
        } else {
          actor.targetAlpha = 1;
          actor.highlighted = false;
        }
      }
    }

    for (const key of Array.from(state.actorsById.keys())) {
      if (!aliveIds.has(key)) state.actorsById.delete(key);
    }

    // Update Central Treasury Hub per-server summary & dynamic pouch scale
    const treasurySummary = summarizeZenyByServer(list);
    const tr = state.treasury;
    tr.summary = treasurySummary;
    tr.targetScale = computeTreasuryPouchScale(treasurySummary.grandTotalZeny);
    if (tr.lastGrandTotalZeny === null) {
      tr.displayScale = tr.targetScale;
      tr.lastGrandTotalZeny = treasurySummary.grandTotalZeny;
    } else {
      if (treasurySummary.grandTotalZeny > tr.lastGrandTotalZeny) {
        triggerTreasuryBounce(1.22, 9);
      }
      tr.lastGrandTotalZeny = treasurySummary.grandTotalZeny;
    }

    updateHudCounters();
    refreshOpenDialogLive();
  }

  // ==========================================================================
  // 8. Camera Helpers (Big Bold Fit, Strict Island Clamping, Smart Zoom Anchor)
  // ==========================================================================
  function computeFitZoom(viewW, viewH) {
    const vw = viewW || state.viewW || 1200;
    const vh = viewH || state.viewH || 680;
    const availW = Math.max(260, vw - 24);
    const availH = Math.max(200, vh - 84);
    return Math.max(0.45, Math.min(1.45, Math.min(availW / ISLAND_W, availH / ISLAND_H)));
  }

  /**
   * Strict camera bounds clamping:
   * - minZoom = fitZoom (never shrink island smaller than viewport fit)
   * - viewport edges NEVER leave playable island bounds (zero scrolling/zooming into black void)
   * - keeps island smoothly centered horizontally/vertically when viewport >= island span
   */
  function clampCameraState(x, y, zoom, viewW, viewH) {
    const vw = viewW || state.viewW || 1200;
    const vh = viewH || state.viewH || 680;
    const minZ = computeFitZoom(vw, vh);
    const z = Math.max(minZ, Math.min(2.4, Number.isFinite(zoom) ? zoom : minZ));

    const halfVisW = vw / (2 * z);
    const halfVisH = vh / (2 * z);

    const minBoundX = ISLAND_LEFT - 16;
    const maxBoundX = ISLAND_RIGHT + 16;
    const minBoundY = ISLAND_TOP - 52;
    const maxBoundY = ISLAND_BOTTOM + 40;

    let cx = Number.isFinite(x) ? x : (ISLAND_LEFT + ISLAND_RIGHT) / 2;
    let cy = Number.isFinite(y) ? y : (ISLAND_TOP + ISLAND_BOTTOM) / 2;

    if (halfVisW * 2 >= maxBoundX - minBoundX) {
      cx = (ISLAND_LEFT + ISLAND_RIGHT) / 2;
    } else {
      cx = Math.max(minBoundX + halfVisW, Math.min(maxBoundX - halfVisW, cx));
    }

    if (halfVisH * 2 >= maxBoundY - minBoundY) {
      cy = (ISLAND_TOP + ISLAND_BOTTOM) / 2;
    } else {
      cy = Math.max(minBoundY + halfVisH, Math.min(maxBoundY - halfVisH, cy));
    }

    return { x: cx, y: cy, zoom: z, minZoom: minZ };
  }

  function clampCamera(clampLiveToo) {
    const tClamped = clampCameraState(state.cam.tx, state.cam.ty, state.cam.tzoom);
    state.cam.tx = tClamped.x;
    state.cam.ty = tClamped.y;
    state.cam.tzoom = tClamped.zoom;
    if (clampLiveToo) {
      const lClamped = clampCameraState(state.cam.x, state.cam.y, state.cam.zoom);
      state.cam.x = lClamped.x;
      state.cam.y = lClamped.y;
      state.cam.zoom = lClamped.zoom;
    }
  }

  function fitCamera(immediate) {
    const z = computeFitZoom();
    const clamped = clampCameraState(
      (ISLAND_LEFT + ISLAND_RIGHT) / 2,
      (ISLAND_TOP + ISLAND_BOTTOM) / 2,
      z
    );
    state.cam.tx = clamped.x;
    state.cam.ty = clamped.y;
    state.cam.tzoom = clamped.zoom;
    state.cam.userControlled = false;
    if (immediate) {
      state.cam.x = clamped.x;
      state.cam.y = clamped.y;
      state.cam.zoom = clamped.zoom;
    }
  }

  function jumpToZone(zoneId) {
    const zone = ZONES[zoneId];
    if (!zone) return;
    const minZ = computeFitZoom();
    const targetZoom = Math.max(minZ * 1.15, zone.camZoom);
    const clamped = clampCameraState(zone.camX, zone.camY, targetZoom);
    state.cam.tx = clamped.x;
    state.cam.ty = clamped.y;
    state.cam.tzoom = clamped.zoom;
    state.cam.userControlled = true;
    highlightActiveZonePill(zoneId);
  }

  function focusProfile(id) {
    const key = String(id);
    const actor = state.actorsById.get(key);
    if (!actor) return;
    state.selectedActorId = key;
    const targetZoom = Math.max(1.38, state.cam.tzoom);
    const clamped = clampCameraState(actor.x, actor.y, targetZoom);
    state.cam.tx = clamped.x;
    state.cam.ty = clamped.y;
    state.cam.tzoom = clamped.zoom;
    state.cam.userControlled = true;
  }

  function screenToWorld(sx, sy) {
    const wx = (sx - state.viewW / 2) / state.cam.zoom + state.cam.x;
    const wy = (sy - state.viewH / 2) / state.cam.zoom + state.cam.y;
    return { x: wx, y: wy };
  }

  // ==========================================================================
  // 9. Simulation Tick (60fps smooth walk, combat, particles, reduced-motion)
  // ==========================================================================
  function spawnParticle(p) {
    if (state.reducedMotion) return;
    if (state.particles.length >= 64) state.particles.shift();
    state.particles.push(p);
  }

  function spawnCoinPop(x, y, text, color) {
    if (state.reducedMotion) return;
    if (state.coinPops.length >= 26) state.coinPops.shift();
    state.coinPops.push({ x, y, text, color: color || '#fde047', life: 0, maxLife: 1.35 });
  }

  function spawnSlashArc(x, y, angle, hue) {
    if (state.reducedMotion) return;
    if (state.slashArcs.length >= 20) state.slashArcs.shift();
    state.slashArcs.push({ x, y, angle, hue, life: 0, maxLife: 0.28 });
  }

  function triggerTreasuryBounce(strength, coinCount) {
    if (state.reducedMotion) return;
    const tr = state.treasury;
    const s = Number.isFinite(strength) ? Math.max(0.8, Math.min(1.4, strength)) : 1.0;
    const c = Number.isFinite(coinCount) ? Math.max(6, Math.min(10, Math.round(coinCount))) : 7;
    if (tr.bouncePhase >= 0 && tr.bouncePhase < tr.bounceDuration * 0.55) {
      // Already mid-launch: only boost strength slightly and spawn a few bonus coins
      tr.bounceStrength = Math.max(tr.bounceStrength, s);
      if (s > 1.08) spawnTreasuryCoinBurst(Math.min(6, c));
      return;
    }
    tr.bouncePhase = 0;
    tr.bounceStrength = s;
    tr.burstCount = c;
    tr.burstFiredForHop = false;
    tr.bounceTimer = 2.6 + Math.random() * 0.45;
  }

  function spawnTreasuryCoinBurst(count) {
    if (state.reducedMotion) return;
    const b = BUILDINGS.find((x) => x.id === 'treasury_hub');
    const cx = b ? b.x : PLAZA_CX;
    const bottomY = b ? b.y + (b.anchorOffsetY || 44) : 560;
    const dh = (b ? b.spriteMaxH : 110) * (state.treasury.displayScale || 1);
    const originY = bottomY - dh * 0.76 + (state.treasury.hopY || 0);
    const n = Math.max(6, Math.min(10, Math.round(count || 7)));
    const MAX_COINS = 28;

    for (let i = 0; i < n; i++) {
      if (state.treasuryCoins.length >= MAX_COINS) {
        state.treasuryCoins.shift();
      }
      // Spread coins evenly left & right in a celebratory fountain fan
      const fanFrac = n > 1 ? i / (n - 1) - 0.5 : 0;
      const side = fanFrac === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(fanFrac);
      const vx = fanFrac * 170 + side * (22 + Math.random() * 28) + (Math.random() - 0.5) * 18;
      const vy = -(122 + Math.random() * 78);
      state.treasuryCoins.push({
        x: cx + (Math.random() - 0.5) * 26,
        y: originY + (Math.random() - 0.5) * 10,
        vx,
        vy,
        gravity: 465 + Math.random() * 65,
        floorY: bottomY - 6 + (Math.random() - 0.5) * 22,
        bounced: false,
        spin: Math.random() * Math.PI * 2,
        spinSpeed: (10 + Math.random() * 8) * (Math.random() < 0.5 ? 1 : -1),
        radius: 3.7 + Math.random() * 1.4,
        life: 0,
        maxLife: 0.86 + Math.random() * 0.22
      });
    }
  }

  function stepSimulation(dt) {
    const motion = !state.reducedMotion;
    state.simTime += motion ? dt : 0;

    // 1. Smooth damped camera + strict island clamping every frame
    const camEase = state.reducedMotion ? 1 : Math.min(1, dt * 10);
    state.cam.x += (state.cam.tx - state.cam.x) * camEase;
    state.cam.y += (state.cam.ty - state.cam.y) * camEase;
    state.cam.zoom += (state.cam.tzoom - state.cam.zoom) * camEase;
    clampCamera(true);

    // 2. Ambient Farm Monsters wandering
    for (let i = 0; i < state.monsters.length; i++) {
      const m = state.monsters[i];
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt * 3.5);
      if (!motion) continue;
      m.hopPhase += dt * 4.2;
      m.wanderTimer -= dt;
      if (m.wanderTimer <= 0) {
        m.wanderTimer = 2.2 + Math.random() * 2.8;
        const ang = Math.random() * Math.PI * 2;
        const rad = 20 + Math.random() * 48;
        m.tx = Math.max(115, Math.min(760, m.homeX + Math.cos(ang) * rad));
        m.ty = Math.max(200, Math.min(620, m.homeY + Math.sin(ang) * rad));
      }
      const dx = m.tx - m.x;
      const dy = m.ty - m.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 2) {
        const spd = 28 * dt;
        const step = Math.min(dist, spd);
        m.x += (dx / dist) * step;
        m.y += (dy / dist) * step;
        if (Math.abs(dx) > 1) m.facing = dx >= 0 ? 1 : -1;
      }
    }

    // 3. Actors smooth movement, alpha lerp & zone behaviors
    state.actorsById.forEach((actor) => {
      actor.alpha += (actor.targetAlpha - actor.alpha) * Math.min(1, dt * 10);

      const dx = actor.tx - actor.x;
      const dy = actor.ty - actor.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.5) {
        actor.moving = true;
        const speed = state.reducedMotion ? 2000 : (dist > 320 ? 340 : 215);
        const step = Math.min(dist, speed * dt);
        actor.x += (dx / dist) * step;
        actor.y += (dy / dist) * step;
        if (Math.abs(dx) > 1.2) actor.facing = dx >= 0 ? 1 : -1;
        if (motion) actor.walkPhase += dt * 12;
      } else {
        actor.x = actor.tx;
        actor.y = actor.ty;
        actor.moving = false;
        if (motion) actor.walkPhase += dt * 2.6;
      }

      if (actor.attackAnim > 0) actor.attackAnim = Math.max(0, actor.attackAnim - dt * 3.8);

      if (!motion || actor.moving) return;

      if (actor.zone === 'farm') {
        actor.attackCooldown -= dt;
        if (actor.attackCooldown <= 0) {
          actor.attackCooldown = 1.6 + Math.random() * 1.9;
          let bestMon = null;
          let bestD = Infinity;
          for (let i = 0; i < state.monsters.length; i++) {
            const m = state.monsters[i];
            const d = Math.hypot(m.x - actor.x, m.y - actor.y);
            if (d < bestD) {
              bestD = d;
              bestMon = m;
            }
          }
          let ang = actor.facing >= 0 ? 0 : Math.PI;
          if (bestMon) {
            ang = Math.atan2(bestMon.y - actor.y, bestMon.x - actor.x);
            actor.facing = bestMon.x >= actor.x ? 1 : -1;
            if (bestD < 210) bestMon.hitFlash = 1.0;
          }
          actor.attackAnim = 1.0;
          actor.slashAngle = ang;
          spawnSlashArc(
            actor.x + Math.cos(ang) * 26,
            actor.y - 18 + Math.sin(ang) * 16,
            ang,
            actor.hue
          );
          if (Math.random() < 0.42) {
            const gain = 25 + Math.floor(Math.random() * 180);
            spawnCoinPop(actor.x + (Math.random() - 0.5) * 14, actor.y - 50, `+${gain}z`, '#fde047');
          }
        }
      } else if (actor.zone === 'market' && Math.random() < dt * 0.75) {
        spawnParticle({
          kind: 'sparkle',
          x: actor.x + (Math.random() - 0.5) * 26,
          y: actor.y - 16 - Math.random() * 24,
          vx: (Math.random() - 0.5) * 12,
          vy: -18 - Math.random() * 16,
          life: 0,
          maxLife: 1.0 + Math.random() * 0.5,
          color: '#fde047',
          size: 2.6
        });
      } else if (actor.zone === 'pond' && actor.isProblemPond && Math.random() < dt * 2.2) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        spawnParticle({
          kind: 'splash',
          x: actor.x + dir * (10 + Math.random() * 10),
          y: actor.y - 4,
          vx: dir * (18 + Math.random() * 22),
          vy: -28 - Math.random() * 26,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.25,
          color: '#7dd3fc',
          size: 2.8
        });
      }
    });

    if (!motion) {
      // Respect prefers-reduced-motion: keep dynamic scale, disable hop & coin burst
      const tr = state.treasury;
      tr.displayScale = tr.targetScale;
      tr.hopY = 0;
      tr.sx = 1;
      tr.sy = 1;
      tr.bouncePhase = -1;
      if (state.treasuryCoins.length > 0) state.treasuryCoins.length = 0;
      return;
    }

    // 3b. Central Giant Gold Coin Pouch dynamic scale lerp + squash-and-stretch bounce + coin burst
    {
      const tr = state.treasury;
      tr.displayScale += (tr.targetScale - tr.displayScale) * Math.min(1, dt * 4.5);

      if (tr.bouncePhase < 0) {
        tr.bounceTimer -= dt;
        if (tr.bounceTimer <= 0) {
          triggerTreasuryBounce(1.0, 6 + Math.floor(Math.random() * 4));
        }
      }

      if (tr.bouncePhase >= 0) {
        tr.bouncePhase += dt;
        const u = tr.bouncePhase / tr.bounceDuration;
        if (u >= 1) {
          tr.bouncePhase = -1;
          tr.hopY = 0;
          tr.sx = 1;
          tr.sy = 1;
          tr.burstFiredForHop = false;
        } else if (u < 0.18) {
          // Anticipation squash: sx -> 1.11, sy -> 0.89
          const a = Math.sin((u / 0.18) * Math.PI);
          tr.hopY = 0;
          tr.sx = 1 + 0.11 * a;
          tr.sy = 1 - 0.11 * a;
        } else if (u < 0.72) {
          // Launch coin burst right at takeoff!
          if (!tr.burstFiredForHop) {
            tr.burstFiredForHop = true;
            spawnTreasuryCoinBurst(tr.burstCount || 7);
          }
          // Springy upward hop: hopY -> -16px, sx -> 0.92, sy -> 1.10
          const a = (u - 0.18) / 0.54;
          const arc = Math.sin(a * Math.PI);
          tr.hopY = -16 * tr.bounceStrength * arc;
          tr.sx = 1 - 0.08 * arc;
          tr.sy = 1 + 0.10 * arc;
        } else if (u < 0.90) {
          // Cushioned landing squash: sx -> 1.07, sy -> 0.94
          const l = (u - 0.72) / 0.18;
          const sq = Math.sin(l * Math.PI);
          tr.hopY = 0;
          tr.sx = 1 + 0.07 * sq;
          tr.sy = 1 - 0.06 * sq;
        } else {
          // Gentle settle back to (1, 1)
          const r = (u - 0.90) / 0.10;
          const damp = (1 - r) * Math.sin(r * Math.PI);
          tr.hopY = 0;
          tr.sx = 1 - 0.015 * damp;
          tr.sy = 1 + 0.015 * damp;
        }
      } else {
        tr.hopY = 0;
        tr.sx = 1;
        tr.sy = 1;
      }

      // Subtle floating golden coin sparkles around the Central Treasury Pouch
      if (Math.random() < dt * 2.8) {
        spawnParticle({
          kind: 'sparkle',
          x: PLAZA_CX + (Math.random() - 0.5) * 84,
          y: 515 + (Math.random() - 0.5) * 58,
          vx: (Math.random() - 0.5) * 10,
          vy: -16 - Math.random() * 14,
          life: 0,
          maxLife: 0.85 + Math.random() * 0.45,
          color: Math.random() < 0.65 ? '#fde047' : '#fef9c3',
          size: 2.3 + Math.random() * 1.4
        });
      }

      // Step physics gold coins (parabolic gravity + 1 mini floor bounce + fade-out)
      for (let i = state.treasuryCoins.length - 1; i >= 0; i--) {
        const c = state.treasuryCoins[i];
        c.life += dt;
        if (c.life >= c.maxLife) {
          state.treasuryCoins.splice(i, 1);
          continue;
        }
        c.vy += c.gravity * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.spin += c.spinSpeed * dt;
        if (c.y >= c.floorY && c.vy > 0) {
          c.y = c.floorY;
          if (!c.bounced) {
            c.bounced = true;
            c.vy = -Math.abs(c.vy) * 0.36;
            c.vx *= 0.62;
          } else {
            c.vy = 0;
            c.vx *= 0.82;
          }
        }
      }
    }

    // 4. Ambient landmark particles (Campfire embers + Heaven's golden feathers + Market/Vault coin sparkles)
    if (Math.random() < dt * 10) {
      spawnParticle({
        kind: 'ember',
        x: 980 + (Math.random() - 0.5) * 34,
        y: 742 + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 18,
        vy: -28 - Math.random() * 32,
        life: 0,
        maxLife: 1.25 + Math.random() * 0.95,
        color: Math.random() < 0.45 ? '#fb923c' : Math.random() < 0.75 ? '#fde047' : '#fed7aa',
        size: 2.2 + Math.random() * 1.9
      });
    }

    if (Math.random() < dt * 4.8) {
      spawnParticle({
        kind: 'feather',
        x: 985 + (Math.random() - 0.5) * 195,
        y: 195 + Math.random() * 135,
        vx: (Math.random() - 0.5) * 14,
        vy: -16 - Math.random() * 14,
        life: 0,
        maxLife: 2.2 + Math.random() * 1.3,
        color: '#fef08a',
        size: 4.8,
        phase: Math.random() * 6.28
      });
    }

    if (Math.random() < dt * 3.2) {
      const atVault = Math.random() < 0.52;
      spawnParticle({
        kind: 'sparkle',
        x: (atVault ? 1675 : 1385) + (Math.random() - 0.5) * 124,
        y: (atVault ? 172 : 170) + (Math.random() - 0.5) * 58,
        vx: (Math.random() - 0.5) * 8,
        vy: -12 - Math.random() * 14,
        life: 0,
        maxLife: 0.95 + Math.random() * 0.55,
        color: Math.random() < 0.65 ? '#fde047' : '#fef9c3',
        size: 2.4 + Math.random() * 1.4
      });
    }

    // 5. Update particles, coin pops, slash arcs, water ripples
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        state.particles.splice(i, 1);
        continue;
      }
      if (pt.kind === 'splash') {
        pt.vy += 110 * dt;
      } else if (pt.kind === 'feather') {
        pt.x += Math.sin(state.simTime * 2.5 + (pt.phase || 0)) * 12 * dt;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    for (let i = state.coinPops.length - 1; i >= 0; i--) {
      const cp = state.coinPops[i];
      cp.life += dt;
      cp.y -= 24 * dt;
      if (cp.life >= cp.maxLife) state.coinPops.splice(i, 1);
    }

    for (let i = state.slashArcs.length - 1; i >= 0; i--) {
      const sa = state.slashArcs[i];
      sa.life += dt;
      if (sa.life >= sa.maxLife) state.slashArcs.splice(i, 1);
    }

    for (let i = 0; i < state.waterRipples.length; i++) {
      state.waterRipples[i].phase = (state.waterRipples[i].phase + dt * 0.28) % 1;
    }
  }

  // ==========================================================================
  // 10. Canvas 2D Handcrafted RPG Island, Offscreen Terrain & Sprite Renderer
  // ==========================================================================
  function drawRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // Organic rounded fantasy island coastline control points (encloses all 6 zones safely)
  const ISLAND_COAST_PTS = [
    [98, 28], [265, 22], [470, 29], [685, 24], [885, 20], [1085, 20],
    [1290, 26], [1510, 22], [1710, 26], [1844, 42],
    [1892, 118], [1900, 265], [1890, 425], [1898, 590], [1892, 765], [1876, 916],
    [1812, 984], [1635, 996], [1425, 990], [1220, 996], [1000, 992],
    [780, 996], [565, 990], [345, 994], [142, 986],
    [48, 932], [26, 785], [32, 615], [22, 440], [30, 270], [42, 116]
  ];

  // Organic natural pond silhouette centered around (1568, 782) with gentle top-left dock cove
  const POND_COAST_PTS = [
    [1425, 622], [1545, 598], [1680, 608], [1795, 648],
    [1854, 725], [1862, 818], [1815, 902], [1715, 954],
    [1575, 966], [1435, 954], [1325, 908], [1274, 834],
    [1276, 742], [1326, 666]
  ];

  function traceOrganicClosedPath(ctx, pts, expand, centerX, centerY, shiftY) {
    const n = pts.length;
    if (n < 3) return;
    const ox = centerX != null ? centerX : 960;
    const oy = centerY != null ? centerY : 510;
    const dyShift = shiftY || 0;
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      let px = pts[i][0];
      let py = pts[i][1];
      if (expand) {
        const dx = px - ox;
        const dy = py - oy;
        const len = Math.hypot(dx, dy) || 1;
        px += (dx / len) * expand;
        py += (dy / len) * expand;
      }
      out[i] = [px, py + dyShift];
    }
    ctx.beginPath();
    const firstMidX = (out[n - 1][0] + out[0][0]) * 0.5;
    const firstMidY = (out[n - 1][1] + out[0][1]) * 0.5;
    ctx.moveTo(firstMidX, firstMidY);
    for (let i = 0; i < n; i++) {
      const cur = out[i];
      const next = out[(i + 1) % n];
      ctx.quadraticCurveTo(cur[0], cur[1], (cur[0] + next[0]) * 0.5, (cur[1] + next[1]) * 0.5);
    }
    ctx.closePath();
  }

  function evalQuadBezier(p0, p1, p2, u) {
    const inv = 1 - u;
    const x = inv * inv * p0[0] + 2 * inv * u * p1[0] + u * u * p2[0];
    const y = inv * inv * p0[1] + 2 * inv * u * p1[1] + u * u * p2[1];
    const tx = 2 * inv * (p1[0] - p0[0]) + 2 * u * (p2[0] - p1[0]);
    const ty = 2 * inv * (p1[1] - p0[1]) + 2 * u * (p2[1] - p1[1]);
    return { x, y, ang: Math.atan2(ty, tx) };
  }

  function drawCobbleStoneTile(ctx, x, y, rx, ry, rot, fillHex, strokeAlpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fillHex;
    ctx.fill();
    // Subtle top-left bevel highlight
    ctx.beginPath();
    ctx.ellipse(-rx * 0.16, -ry * 0.2, rx * 0.62, ry * 0.44, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 248, 225, 0.10)';
    ctx.fill();
    // Warm recessed mortar outline
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(9, 13, 22, ${strokeAlpha != null ? strokeAlpha : 0.48})`;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Pre-renders the entire static RPG island terrain, multi-tone twilight meadows,
   * wildflowers, cobblestone plazas, marble stairway, pond shoreline & hand-laid
   * curved cobblestone footpaths onto an offscreen canvas ONCE (0% extra per-frame CPU).
   */
  function bakeStaticTerrain(tctx) {
    tctx.clearRect(0, 0, WORLD_W, WORLD_H);

    // 1. Shallow Turquoise Coastal Shelf Glow
    tctx.save();
    traceOrganicClosedPath(tctx, ISLAND_COAST_PTS, 18, 960, 510, 4);
    tctx.fillStyle = 'rgba(34, 152, 184, 0.16)';
    tctx.fill();

    // Rocky twilight cliff rim under the southern/outer island edge
    traceOrganicClosedPath(tctx, ISLAND_COAST_PTS, 3, 960, 510, 14);
    const cliffGrad = tctx.createLinearGradient(0, 80, 0, 1010);
    cliffGrad.addColorStop(0, '#16212f');
    cliffGrad.addColorStop(1, '#0c1420');
    tctx.fillStyle = cliffGrad;
    tctx.fill();

    // Subtle sandy-pebble & rocky shoreline rim
    traceOrganicClosedPath(tctx, ISLAND_COAST_PTS, 4, 960, 510, 2);
    const shoreGrad = tctx.createLinearGradient(0, 20, 0, 995);
    shoreGrad.addColorStop(0, '#3a4a45');
    shoreGrad.addColorStop(0.5, '#33423f');
    shoreGrad.addColorStop(1, '#263435');
    tctx.fillStyle = shoreGrad;
    tctx.fill();
    tctx.restore();

    // 2. Main Clipped Island Meadow Surface
    tctx.save();
    traceOrganicClosedPath(tctx, ISLAND_COAST_PTS, 0, 960, 510, 0);
    const turfGrad = tctx.createRadialGradient(940, 490, 90, 960, 510, 1080);
    turfGrad.addColorStop(0, '#1f4238');
    turfGrad.addColorStop(0.48, '#173530');
    turfGrad.addColorStop(0.82, '#122a2c');
    turfGrad.addColorStop(1, '#0e2226');
    tctx.fillStyle = turfGrad;
    tctx.fill();
    tctx.clip();

    // 2a. Multi-tone painterly twilight meadow grass patches
    const grassPatchColors = [
      'rgba(46, 114, 82, 0.24)',
      'rgba(34, 96, 74, 0.22)',
      'rgba(22, 74, 66, 0.24)',
      'rgba(58, 126, 86, 0.16)',
      'rgba(18, 56, 58, 0.26)'
    ];
    for (let i = 0; i < 58; i++) {
      const hx = hashString('mp_x_' + i);
      const hy = hashString('mp_y_' + i);
      const hr = hashString('mp_r_' + i);
      const px = 70 + (hx % 1780);
      const py = 58 + (hy % 900);
      const rx = 58 + (hr % 125);
      const ry = 36 + ((hr >>> 4) % 72);
      const ang = ((hr % 314) / 100) - 1.57;
      const g = tctx.createRadialGradient(px, py, rx * 0.1, px, py, rx);
      g.addColorStop(0, grassPatchColors[i % grassPatchColors.length]);
      g.addColorStop(1, 'rgba(20, 60, 50, 0)');
      tctx.save();
      tctx.translate(px, py);
      tctx.rotate(ang);
      tctx.scale(1, ry / rx);
      tctx.fillStyle = g;
      tctx.beginPath();
      tctx.arc(0, 0, rx, 0, Math.PI * 2);
      tctx.fill();
      tctx.restore();
    }

    // 2b. Hunting Meadow lush emerald glade (Left-Center)
    tctx.save();
    const farmGrad = tctx.createRadialGradient(435, 412, 35, 435, 412, 410);
    farmGrad.addColorStop(0, 'rgba(46, 146, 100, 0.34)');
    farmGrad.addColorStop(0.62, 'rgba(28, 102, 76, 0.20)');
    farmGrad.addColorStop(1, 'rgba(20, 74, 60, 0)');
    tctx.fillStyle = farmGrad;
    tctx.beginPath();
    tctx.ellipse(435, 412, 410, 278, 0, 0, Math.PI * 2);
    tctx.fill();

    // Subtle worn dirt clearing trail in front of Hunting Outpost Tent
    const campDirt = tctx.createRadialGradient(225, 168, 16, 225, 168, 145);
    campDirt.addColorStop(0, 'rgba(72, 62, 48, 0.34)');
    campDirt.addColorStop(0.65, 'rgba(54, 58, 46, 0.14)');
    campDirt.addColorStop(1, 'rgba(40, 52, 46, 0)');
    tctx.fillStyle = campDirt;
    tctx.beginPath();
    tctx.ellipse(225, 168, 145, 76, -0.1, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();

    // 2c. Micro hand-painted meadow grass strokes, wildflowers & mossy pebbles
    const flowerPalette = ['#fde68a', '#bae6fd', '#fbcfe8', '#f8fafc', '#a7f3d0'];
    for (let i = 0; i < 240; i++) {
      const h1 = hashString('mg_x_' + i);
      const h2 = hashString('mg_y_' + i);
      const gx = 56 + (h1 % 1808);
      const gy = 54 + (h2 % 912);
      // Skip Market courtyard, Pond, Jail yard, Heaven terrace/stairs
      if (gx > 1205 && gy < 528) continue;
      if (gx > 1255 && gy > 588) continue;
      if (gx < 678 && gy > 664) continue;
      if (gx > 785 && gx < 1185 && gy < 455) continue;
      if (Math.hypot(gx - 982, gy - 536) < 76) continue;

      tctx.strokeStyle = i % 3 === 0 ? 'rgba(74, 178, 128, 0.22)' : 'rgba(45, 134, 96, 0.24)';
      tctx.lineWidth = 1.25;
      tctx.beginPath();
      tctx.moveTo(gx - 2, gy);
      tctx.lineTo(gx - 4, gy - 5.5);
      tctx.moveTo(gx + 1, gy + 0.5);
      tctx.lineTo(gx + 3, gy - 6);
      tctx.stroke();

      if (i % 6 === 0) {
        const fc = flowerPalette[(h1 >>> 3) % flowerPalette.length];
        tctx.fillStyle = fc;
        tctx.globalAlpha = 0.65;
        tctx.beginPath();
        tctx.arc(gx + 4, gy - 4, 2.0, 0, Math.PI * 2);
        tctx.arc(gx - 3, gy - 2, 1.5, 0, Math.PI * 2);
        tctx.fill();
        tctx.globalAlpha = 1;
      } else if (i % 9 === 0) {
        tctx.fillStyle = 'rgba(116, 132, 140, 0.34)';
        tctx.beginPath();
        tctx.ellipse(gx, gy + 2, 3.6 + (h1 % 3), 2.1, (h2 % 10) * 0.2, 0, Math.PI * 2);
        tctx.fill();
      }
    }

    // 3. Hand-Laid Curved Cobblestone Footpaths & Central Village Crossroads (982, 536)
    const roadCurves = [
      [[985, 446], [984, 492], [982, 536]], // Heaven stairs -> Center
      [[982, 536], [981, 598], [980, 668]], // Center -> Campfire clearing
      [[982, 536], [838, 512], [685, 466]], // Center -> Hunting meadow
      [[982, 536], [1124, 464], [1238, 386]], // Center -> Market plaza
      [[982, 536], [1158, 588], [1316, 636]], // Center -> Pond pier
      [[982, 536], [810, 638], [656, 738]] // Center -> Jail yard
    ];

    // 3a. Soft feathered warm-dirt roadbed shoulder
    tctx.save();
    tctx.lineCap = 'round';
    tctx.lineJoin = 'round';
    for (let i = 0; i < roadCurves.length; i++) {
      const [p0, p1, p2] = roadCurves[i];
      tctx.beginPath();
      tctx.moveTo(p0[0], p0[1]);
      tctx.quadraticCurveTo(p1[0], p1[1], p2[0], p2[1]);
      tctx.strokeStyle = 'rgba(42, 48, 44, 0.52)';
      tctx.lineWidth = 54;
      tctx.stroke();
      tctx.strokeStyle = 'rgba(30, 36, 46, 0.72)';
      tctx.lineWidth = 40;
      tctx.stroke();
    }
    // Central Village Crossroads mortar base
    const hubBed = tctx.createRadialGradient(982, 536, 18, 982, 536, 74);
    hubBed.addColorStop(0, 'rgba(34, 41, 54, 0.94)');
    hubBed.addColorStop(0.78, 'rgba(30, 37, 48, 0.86)');
    hubBed.addColorStop(1, 'rgba(30, 37, 48, 0)');
    tctx.fillStyle = hubBed;
    tctx.beginPath();
    tctx.arc(982, 536, 74, 0, Math.PI * 2);
    tctx.fill();
    tctx.restore();

    // 3b. Individually placed hand-laid cobblestones along every curved road
    const roadStonePalette = ['#3f495d', '#384255', '#495469', '#424b5d', '#343e50', '#4f596e'];
    for (let i = 0; i < roadCurves.length; i++) {
      const [p0, p1, p2] = roadCurves[i];
      const approxLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const steps = Math.max(10, Math.floor(approxLen / 13.5));
      for (let s = 1; s < steps; s++) {
        const u = s / steps;
        const pt = evalQuadBezier(p0, p1, p2, u);
        if (Math.hypot(pt.x - 982, pt.y - 536) < 46) continue;
        const nx = -Math.sin(pt.ang);
        const ny = Math.cos(pt.ang);
        // Two staggered inner paving stones + subtle outer border stones
        const lateralOffsets = s % 2 === 0 ? [-9.5, 9.5] : [-13.5, 0, 13.5];
        for (let k = 0; k < lateralOffsets.length; k++) {
          const hk = hashString(`rs_${i}_${s}_${k}`);
          const off = lateralOffsets[k] + ((hk % 5) - 2) * 0.65;
          const sx = pt.x + nx * off;
          const sy = pt.y + ny * off;
          const rx = 8.0 + (hk % 28) / 10;
          const ry = 5.8 + ((hk >>> 3) % 22) / 10;
          const col = roadStonePalette[(hk >>> 5) % roadStonePalette.length];
          drawCobbleStoneTile(tctx, sx, sy, rx, ry, pt.ang + ((hk % 7) - 3) * 0.05, col, 0.54);
        }
        // Subtle cobblestone curb pebbles along both edges
        if (s % 2 === 0) {
          for (const side of [-1, 1]) {
            const hb = hashString(`rb_${i}_${s}_${side}`);
            const bx = pt.x + nx * side * (21 + (hb % 4));
            const by = pt.y + ny * side * (21 + (hb % 4));
            drawCobbleStoneTile(tctx, bx, by, 4.6, 3.4, pt.ang, '#313b4b', 0.48);
          }
        }
      }
    }

    // 3c. Central Crossroads Circular Cobblestone Plaza (concentric rings + inlaid star compass)
    tctx.save();
    for (let ring = 3; ring >= 1; ring--) {
      const r = ring * 16;
      const count = ring * 8;
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + ring * 0.22;
        const hx = hashString(`hub_${ring}_${k}`);
        const sx = 982 + Math.cos(a) * r;
        const sy = 536 + Math.sin(a) * r * 0.88;
        const col = roadStonePalette[hx % roadStonePalette.length];
        drawCobbleStoneTile(tctx, sx, sy, 8.2, 6.0, a + Math.PI / 2, col, 0.46);
      }
    }
    // Center medallion stone
    drawCobbleStoneTile(tctx, 982, 536, 13, 11.5, 0, '#5a6477', 0.55);
    tctx.strokeStyle = 'rgba(251, 191, 36, 0.34)';
    tctx.lineWidth = 1.4;
    tctx.beginPath();
    tctx.ellipse(982, 536, 9, 7.8, 0, 0, Math.PI * 2);
    tctx.stroke();
    tctx.restore();

    // 4. Heaven's Celestial Marble Terrace & Sweeping Golden Stairway (Top-Center)
    tctx.save();
    // Outer stone shadow & raised terrace rim
    drawRoundRect(tctx, 792, 42, 386, 174, 36);
    tctx.fillStyle = 'rgba(8, 12, 24, 0.52)';
    tctx.fill();

    drawRoundRect(tctx, 796, 40, 378, 168, 34);
    const marbGrad = tctx.createLinearGradient(796, 40, 796, 208);
    marbGrad.addColorStop(0, '#3e385b');
    marbGrad.addColorStop(0.55, '#312c4b');
    marbGrad.addColorStop(1, '#26233d');
    tctx.fillStyle = marbGrad;
    tctx.fill();

    // Subtle inlaid marble tile seams inside terrace
    tctx.save();
    drawRoundRect(tctx, 800, 44, 370, 160, 31);
    tctx.clip();
    tctx.strokeStyle = 'rgba(226, 232, 240, 0.08)';
    tctx.lineWidth = 1.2;
    for (let mx = 834; mx < 1165; mx += 44) {
      tctx.beginPath();
      tctx.moveTo(mx, 44);
      tctx.lineTo(mx, 204);
      tctx.stroke();
    }
    for (let my = 82; my < 204; my += 40) {
      tctx.beginPath();
      tctx.moveTo(800, my);
      tctx.lineTo(1170, my);
      tctx.stroke();
    }
    // Celestial golden rune circle etched onto the terrace floor
    tctx.strokeStyle = 'rgba(253, 224, 71, 0.30)';
    tctx.lineWidth = 1.6;
    tctx.beginPath();
    tctx.ellipse(985, 146, 126, 48, 0, 0, Math.PI * 2);
    tctx.stroke();
    tctx.strokeStyle = 'rgba(253, 224, 71, 0.18)';
    tctx.beginPath();
    tctx.ellipse(985, 146, 102, 36, 0, 0, Math.PI * 2);
    tctx.stroke();
    tctx.restore();

    drawRoundRect(tctx, 796, 40, 378, 168, 34);
    tctx.strokeStyle = 'rgba(252, 211, 77, 0.56)';
    tctx.lineWidth = 2.6;
    tctx.stroke();
    drawRoundRect(tctx, 802, 46, 366, 156, 30);
    tctx.strokeStyle = 'rgba(254, 240, 138, 0.22)';
    tctx.lineWidth = 1.1;
    tctx.stroke();

    // Sweeping Golden Marble Stairway (y=204 down to y=444)
    const stepCount = 9;
    for (let s = 0; s < stepCount; s++) {
      const sy = 204 + s * 27;
      const sw = 142 + s * 9.5;
      // Step drop shadow
      drawRoundRect(tctx, 985 - sw / 2, sy + 3, sw, 24, 5);
      tctx.fillStyle = 'rgba(7, 10, 20, 0.45)';
      tctx.fill();
      // Sculpted marble tread
      drawRoundRect(tctx, 985 - sw / 2, sy, sw, 24, 5);
      const stepGrad = tctx.createLinearGradient(985 - sw / 2, sy, 985 + sw / 2, sy);
      stepGrad.addColorStop(0, s % 2 === 0 ? '#3a3456' : '#312c4a');
      stepGrad.addColorStop(0.5, s % 2 === 0 ? '#4d466d' : '#423c5f');
      stepGrad.addColorStop(1, s % 2 === 0 ? '#3a3456' : '#312c4a');
      tctx.fillStyle = stepGrad;
      tctx.fill();
      tctx.strokeStyle = 'rgba(253, 224, 71, 0.46)';
      tctx.lineWidth = 1.5;
      tctx.stroke();
      // Golden stair runner lip highlight
      tctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
      tctx.fillRect(985 - sw / 2 + 8, sy + 2.5, sw - 16, 3);
    }
    // Twin sculpted golden marble balustrades & finial caps
    tctx.strokeStyle = '#d97706';
    tctx.lineWidth = 7.5;
    tctx.lineCap = 'round';
    tctx.beginPath();
    tctx.moveTo(985 - 73, 204);
    tctx.lineTo(985 - 114, 444);
    tctx.moveTo(985 + 73, 204);
    tctx.lineTo(985 + 114, 444);
    tctx.stroke();
    tctx.strokeStyle = '#fde047';
    tctx.lineWidth = 3.2;
    tctx.beginPath();
    tctx.moveTo(985 - 73, 204);
    tctx.lineTo(985 - 114, 444);
    tctx.moveTo(985 + 73, 204);
    tctx.lineTo(985 + 114, 444);
    tctx.stroke();
    const finials = [[985 - 73, 204], [985 + 73, 204], [985 - 114, 444], [985 + 114, 444]];
    for (let f = 0; f < finials.length; f++) {
      tctx.fillStyle = '#fef08a';
      tctx.beginPath();
      tctx.arc(finials[f][0], finials[f][1], 6.5, 0, Math.PI * 2);
      tctx.fill();
      tctx.strokeStyle = '#b45309';
      tctx.lineWidth = 1.8;
      tctx.stroke();
    }
    tctx.restore();

    // 5. Market & Uncle Coco Hand-Laid Cobblestone Courtyard (Top-Right)
    tctx.save();
    // Subtle outer courtyard drop shadow
    drawRoundRect(tctx, 1212, 70, 654, 452, 46);
    tctx.fillStyle = 'rgba(7, 11, 20, 0.42)';
    tctx.fill();

    drawRoundRect(tctx, 1215, 68, 648, 448, 44);
    tctx.fillStyle = '#1d2433';
    tctx.fill();

    // Individually shaded staggered flagstones clipped inside the courtyard
    tctx.save();
    drawRoundRect(tctx, 1217, 70, 644, 444, 42);
    tctx.clip();
    const plazaTiles = ['#2a3346', '#252e40', '#30394d', '#283042', '#343d50'];
    const tileW = 42;
    const tileH = 30;
    for (let row = 0; row < 16; row++) {
      const py = 68 + row * tileH;
      const xShift = (row % 2) * (tileW * 0.5);
      for (let col = -1; col < 17; col++) {
        const px = 1215 + col * tileW + xShift;
        const ht = hashString(`mkt_${row}_${col}`);
        const fill = plazaTiles[ht % plazaTiles.length];
        drawRoundRect(tctx, px + 2, py + 2, tileW - 4, tileH - 4, 6);
        tctx.fillStyle = fill;
        tctx.fill();
        tctx.fillStyle = 'rgba(255, 248, 220, 0.045)';
        tctx.fillRect(px + 4, py + 3.5, tileW - 10, 3);
      }
    }
    // Decorative inlaid courtyard medallion at (1540, 360)
    tctx.strokeStyle = 'rgba(251, 191, 36, 0.20)';
    tctx.lineWidth = 2;
    tctx.beginPath();
    tctx.ellipse(1540, 360, 92, 54, 0, 0, Math.PI * 2);
    tctx.stroke();
    tctx.strokeStyle = 'rgba(251, 191, 36, 0.12)';
    tctx.lineWidth = 1.2;
    tctx.beginPath();
    tctx.ellipse(1540, 360, 66, 38, 0, 0, Math.PI * 2);
    tctx.stroke();
    tctx.restore();

    // Warm sandstone & amber curbstone frame
    drawRoundRect(tctx, 1215, 68, 648, 448, 44);
    tctx.strokeStyle = 'rgba(245, 196, 81, 0.36)';
    tctx.lineWidth = 2.8;
    tctx.stroke();
    drawRoundRect(tctx, 1221, 74, 636, 436, 39);
    tctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    tctx.lineWidth = 1.2;
    tctx.stroke();
    tctx.restore();

    // 6. Warm Campfire Rest Clearing (Bottom-Center worn earth & border pebbles)
    tctx.save();
    const dirtGrad = tctx.createRadialGradient(980, 760, 26, 980, 768, 248);
    dirtGrad.addColorStop(0, 'rgba(92, 66, 46, 0.56)');
    dirtGrad.addColorStop(0.52, 'rgba(66, 54, 42, 0.34)');
    dirtGrad.addColorStop(0.84, 'rgba(38, 52, 44, 0.16)');
    dirtGrad.addColorStop(1, 'rgba(24, 46, 42, 0)');
    tctx.fillStyle = dirtGrad;
    tctx.beginPath();
    tctx.ellipse(980, 768, 248, 166, 0, 0, Math.PI * 2);
    tctx.fill();

    // Ring of small warm hearth border stones around clearing edge
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + 0.12;
      const hs = hashString('hearth_s_' + i);
      const sx = 980 + Math.cos(a) * (152 + (hs % 26));
      const sy = 762 + Math.sin(a) * (102 + (hs % 18));
      drawCobbleStoneTile(tctx, sx, sy, 5.2 + (hs % 3), 3.6 + (hs % 2), a, '#4c5460', 0.42);
    }
    tctx.restore();

    // 7. Lush Natural Pond (Bottom-Right mossy/sandy bank, pebbles, reeds & cerulean water)
    tctx.save();
    // Outer soft mossy-sandy bank
    traceOrganicClosedPath(tctx, POND_COAST_PTS, 14, 1568, 782, 0);
    const bankGrad = tctx.createRadialGradient(1568, 782, 160, 1568, 782, 325);
    bankGrad.addColorStop(0.75, '#3b4f45');
    bankGrad.addColorStop(0.92, '#4f5d4b');
    bankGrad.addColorStop(1, '#273f39');
    tctx.fillStyle = bankGrad;
    tctx.fill();

    // Inner damp sand rim
    traceOrganicClosedPath(tctx, POND_COAST_PTS, 4, 1568, 782, 0);
    tctx.fillStyle = '#2d4752';
    tctx.fill();

    // Main pond water basin
    traceOrganicClosedPath(tctx, POND_COAST_PTS, -5, 1568, 782, 0);
    const pondGrad = tctx.createRadialGradient(1548, 756, 26, 1568, 782, 295);
    pondGrad.addColorStop(0, '#18799e');
    pondGrad.addColorStop(0.52, '#115475');
    pondGrad.addColorStop(0.84, '#0c3a57');
    pondGrad.addColorStop(1, '#092b44');
    tctx.fillStyle = pondGrad;
    tctx.fill();

    // Subtle shallow-water highlight rim
    tctx.strokeStyle = 'rgba(125, 211, 252, 0.34)';
    tctx.lineWidth = 2.6;
    tctx.stroke();

    // Scattered smooth river pebbles & reed tufts around the natural pond bank
    const pondStoneColors = ['#5b6672', '#4c5864', '#69727b', '#44505c'];
    for (let i = 0; i < POND_COAST_PTS.length; i++) {
      const p1 = POND_COAST_PTS[i];
      const p2 = POND_COAST_PTS[(i + 1) % POND_COAST_PTS.length];
      for (let sub = 0; sub < 2; sub++) {
        const u = sub === 0 ? 0.25 : 0.72;
        const bx = p1[0] + (p2[0] - p1[0]) * u;
        const by = p1[1] + (p2[1] - p1[1]) * u;
        // Skip directly under the fishing pier dock
        if (bx > 1300 && bx < 1475 && by > 580 && by < 690) continue;
        const dx = bx - 1568;
        const dy = by - 782;
        const len = Math.hypot(dx, dy) || 1;
        const ox = bx + (dx / len) * 6;
        const oy = by + (dy / len) * 6;
        const hp = hashString(`pstone_${i}_${sub}`);
        drawCobbleStoneTile(
          tctx,
          ox,
          oy,
          5.6 + (hp % 42) / 10,
          4.0 + ((hp >>> 3) % 24) / 10,
          (hp % 314) / 100,
          pondStoneColors[hp % pondStoneColors.length],
          0.45
        );
        if ((i + sub) % 3 === 0) {
          // Small lakeside reed blades
          tctx.strokeStyle = 'rgba(52, 168, 122, 0.56)';
          tctx.lineWidth = 1.8;
          for (let r = -1; r <= 1; r++) {
            tctx.beginPath();
            tctx.moveTo(ox + r * 3.5, oy + 1);
            tctx.quadraticCurveTo(ox + r * 6, oy - 7, ox + r * 7.5, oy - 13 - (hp % 5));
            tctx.stroke();
          }
        }
      }
    }
    tctx.restore();

    // 8. Stone Guard / Jail Courtyard (Bottom-Left rugged slate flagstones)
    tctx.save();
    drawRoundRect(tctx, 62, 672, 606, 292, 30);
    tctx.fillStyle = 'rgba(7, 8, 16, 0.45)';
    tctx.fill();

    drawRoundRect(tctx, 64, 670, 602, 288, 28);
    tctx.fillStyle = '#1b1826';
    tctx.fill();

    tctx.save();
    drawRoundRect(tctx, 66, 672, 598, 284, 26);
    tctx.clip();
    const jailTiles = ['#242032', '#201c2d', '#292438', '#1e1a2a'];
    for (let row = 0; row < 10; row++) {
      const py = 672 + row * 30;
      const xShift = (row % 2) * 20;
      for (let col = -1; col < 16; col++) {
        const px = 66 + col * 40 + xShift;
        const hj = hashString(`jl_${row}_${col}`);
        drawRoundRect(tctx, px + 2, py + 2, 36, 26, 5);
        tctx.fillStyle = jailTiles[hj % jailTiles.length];
        tctx.fill();
      }
    }
    // Subtle crimson guard hazard strip along northern yard lip
    tctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
    tctx.fillRect(82, 678, 566, 8);
    tctx.restore();

    drawRoundRect(tctx, 64, 670, 602, 288, 28);
    tctx.strokeStyle = 'rgba(248, 113, 113, 0.36)';
    tctx.lineWidth = 2.5;
    tctx.stroke();

    // Corner iron bollards around the guard yard
    const bollards = [[78, 684], [652, 684], [78, 944], [652, 944]];
    for (let i = 0; i < bollards.length; i++) {
      tctx.fillStyle = '#334155';
      tctx.beginPath();
      tctx.arc(bollards[i][0], bollards[i][1], 5.5, 0, Math.PI * 2);
      tctx.fill();
      tctx.strokeStyle = '#94a3b8';
      tctx.lineWidth = 1.4;
      tctx.stroke();
    }
    tctx.restore();

    tctx.restore(); // end main clipped island turf

    // Crisp organic shoreline inner rim highlight
    tctx.save();
    traceOrganicClosedPath(tctx, ISLAND_COAST_PTS, 0, 960, 510, 0);
    tctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
    tctx.lineWidth = 2.2;
    tctx.stroke();
    tctx.restore();
  }

  function ensureTerrainCanvas() {
    if (state.terrainBaked && state.terrainCanvas) return state.terrainCanvas;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    try {
      const off = document.createElement('canvas');
      off.width = WORLD_W;
      off.height = WORLD_H;
      const octx = off.getContext && off.getContext('2d');
      if (!octx) return null;
      bakeStaticTerrain(octx);
      state.terrainCanvas = off;
      state.terrainBaked = true;
      return off;
    } catch (_) {
      return null;
    }
  }

  function drawOceanAndIsland(ctx) {
    const t = state.simTime;
    const motion = !state.reducedMotion;

    // 1. Deep Obsidian-Twilight Ocean
    const seaGrad = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    seaGrad.addColorStop(0, '#050c19');
    seaGrad.addColorStop(0.5, '#081629');
    seaGrad.addColorStop(1, '#061120');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(-420, -320, WORLD_W + 840, WORLD_H + 640);

    // Subtle ocean wave glints
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      const wx = ((i * 211) % (WORLD_W + 260)) - 130 + (motion ? Math.sin(t * 0.7 + i) * 12 : 0);
      const wy = ((i * 139) % (WORLD_H + 140)) - 70;
      ctx.beginPath();
      ctx.moveTo(wx - 24, wy);
      ctx.quadraticCurveTo(wx, wy - 4, wx + 24, wy);
      ctx.stroke();
    }

    // Animated soft coastal sea foam breathing gently around the organic island shore
    const foamExpand = 8 + (motion ? Math.sin(t * 1.45) * 4.5 : 0);
    const foamAlpha = 0.14 + (motion ? Math.sin(t * 1.45) * 0.05 : 0);
    traceOrganicClosedPath(ctx, ISLAND_COAST_PTS, foamExpand, 960, 510, 4);
    ctx.strokeStyle = `rgba(186, 230, 253, ${foamAlpha.toFixed(3)})`;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    const foamExpand2 = 16 + (motion ? Math.cos(t * 1.1) * 5 : 0);
    traceOrganicClosedPath(ctx, ISLAND_COAST_PTS, foamExpand2, 960, 510, 5);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.09)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 2. Blit Pre-Baked Static Terrain Canvas (0% extra per-frame CPU!)
    const terrain = ensureTerrainCanvas();
    if (terrain) {
      ctx.drawImage(terrain, 0, 0);
    }

    // 3. Lightweight Dynamic Environmental Overlays
    // 3a. Radiant Golden Marble Stairway Shimmer & Celestial Halo Pulse
    ctx.save();
    const shrinePulse = motion ? Math.sin(t * 2.2) * 0.06 : 0;
    const haloGrad = ctx.createRadialGradient(985, 128, 16, 985, 128, 210);
    haloGrad.addColorStop(0, `rgba(253, 224, 71, ${(0.30 + shrinePulse).toFixed(3)})`);
    haloGrad.addColorStop(0.52, 'rgba(251, 191, 36, 0.10)');
    haloGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(985, 128, 210, 0, Math.PI * 2);
    ctx.fill();

    if (motion) {
      const shimmerStep = ((t * 2.4) % 9);
      for (let s = 0; s < 9; s++) {
        const dist = Math.abs((8 - s) - shimmerStep);
        if (dist < 1.8) {
          const sy = 204 + s * 27;
          const sw = 142 + s * 9.5;
          const a = (1 - dist / 1.8) * 0.24;
          ctx.fillStyle = `rgba(254, 249, 195, ${a.toFixed(3)})`;
          drawRoundRect(ctx, 985 - sw / 2 + 5, sy + 2, sw - 10, 18, 4);
          ctx.fill();
        }
      }
    }
    ctx.restore();

    // 3b. Dynamic Flickering Warm Firelight Pool on Campfire Clearing Floor
    ctx.save();
    const firePulse = motion ? Math.sin(t * 5.6) * 0.05 + Math.cos(t * 9.1) * 0.025 : 0;
    const hearthGrad = ctx.createRadialGradient(980, 748, 18, 980, 764, 275);
    hearthGrad.addColorStop(0, `rgba(251, 146, 60, ${(0.34 + firePulse).toFixed(3)})`);
    hearthGrad.addColorStop(0.45, `rgba(234, 88, 12, ${(0.15 + firePulse * 0.4).toFixed(3)})`);
    hearthGrad.addColorStop(1, 'rgba(120, 53, 15, 0)');
    ctx.fillStyle = hearthGrad;
    ctx.beginPath();
    ctx.ellipse(980, 766, 275, 190, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3c. Animated Pond Caustic Ripples, Shimmer Glints & Bobbing Lily Pads
    ctx.save();
    for (let i = 0; i < state.waterRipples.length; i++) {
      const rp = state.waterRipples[i];
      const rad = 14 + rp.phase * 54;
      const alpha = (1 - rp.phase) * 0.30;
      ctx.strokeStyle = `rgba(186, 230, 253, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rad, rad * 0.54, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Subtle shimmering specular water glints
    if (motion) {
      ctx.fillStyle = 'rgba(224, 242, 254, 0.24)';
      for (let i = 0; i < 8; i++) {
        const gx = 1365 + ((i * 67) % 415);
        const gy = 675 + ((i * 53) % 210);
        const pulse = 0.2 + 0.8 * Math.max(0, Math.sin(t * 2.2 + i * 1.3));
        ctx.globalAlpha = pulse * 0.35;
        ctx.beginPath();
        ctx.ellipse(gx, gy, 10 * pulse, 2.2, -0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Animated Lily Pads & Lotus Buds
    for (let i = 0; i < state.lilyPads.length; i++) {
      const lp = state.lilyPads[i];
      const bobX = motion ? Math.sin(t * 1.2 + lp.phase) * 2.2 : 0;
      const bobY = motion ? Math.cos(t * 1.5 + lp.phase) * 1.4 : 0;
      const lx = lp.x + bobX;
      const ly = lp.y + bobY;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(lp.rot + (motion ? Math.sin(t * 0.8 + lp.phase) * 0.08 : 0));
      ctx.fillStyle = 'rgba(5, 24, 38, 0.35)';
      ctx.beginPath();
      ctx.ellipse(1.5, 3, lp.r, lp.r * 0.82, 0, 0.28, Math.PI * 1.9);
      ctx.lineTo(1.5, 3);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1b7a5a';
      ctx.beginPath();
      ctx.ellipse(0, 0, lp.r, lp.r * 0.82, 0, 0.28, Math.PI * 1.9);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.36)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      if (lp.flower) {
        ctx.fillStyle = lp.flower;
        ctx.beginPath();
        ctx.arc(-2, -1, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(-2, -1, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();

    // 3d. Gentle Swaying Foreground Meadow Grass Tufts
    ctx.save();
    for (let i = 0; i < state.grassTufts.length; i++) {
      const g = state.grassTufts[i];
      const sway = motion ? Math.sin(t * 2.0 + g.phase) * 2.2 : 0;
      ctx.strokeStyle = 'rgba(74, 222, 160, 0.26)';
      ctx.lineWidth = 1.5;
      for (let b = -1; b <= 1; b++) {
        ctx.beginPath();
        ctx.moveTo(g.x + b * 3, g.y);
        ctx.lineTo(g.x + b * 5 + sway, g.y - 8);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * Draws a grounded, aspect-ratio-preserving hand-painted WebP sprite with a soft
   * elliptical contact shadow and optional hover lift + luminous outline glow.
   */
  function drawGroundedSprite(ctx, img, cx, bottomY, maxW, maxH, opts) {
    const o = opts || {};
    const nw = img.naturalWidth || img.width || 1;
    const nh = img.naturalHeight || img.height || 1;
    const scale = Math.min(maxW / nw, maxH / nh);
    const dw = nw * scale;
    const dh = nh * scale;
    const liftY = o.hover ? -4 : 0;
    const drawX = cx - dw / 2;
    const drawY = bottomY - dh + liftY;

    // 1. Soft Grounded Contact Shadow underneath sprite footprint
    const shRx = o.shadowRx || Math.max(24, dw * 0.42);
    const shRy = o.shadowRy || Math.max(9, dh * 0.14);
    const shY = bottomY - (o.shadowLift || 6);
    ctx.save();
    const shGrad = ctx.createRadialGradient(cx, shY, shRx * 0.12, cx, shY, shRx);
    shGrad.addColorStop(0, o.hover ? 'rgba(3, 7, 16, 0.56)' : 'rgba(3, 7, 16, 0.50)');
    shGrad.addColorStop(0.68, 'rgba(3, 7, 16, 0.24)');
    shGrad.addColorStop(1, 'rgba(3, 7, 16, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(cx, shY, shRx * (o.hover ? 1.05 : 1), shRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle crisp hover ground selection ring
    if (o.hover && o.accent) {
      ctx.strokeStyle = o.accent;
      ctx.globalAlpha = 0.62;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, shY, shRx * 0.96, shRy * 1.08, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // 2. Draw crisp WebP sprite (optional gentle breeze sway or hover glow)
    ctx.save();
    if (o.hover && o.accent) {
      ctx.shadowColor = o.accent;
      ctx.shadowBlur = 22;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (o.swayRad) {
      ctx.translate(cx, bottomY);
      ctx.rotate(o.swayRad);
      ctx.drawImage(img, -dw / 2, -dh + liftY, dw, dh);
    } else {
      ctx.drawImage(img, drawX, drawY, dw, dh);
    }
    ctx.restore();

    return { x: drawX, y: drawY, w: dw, h: dh };
  }

  function drawTreeItem(ctx, tr) {
    const t = state.simTime;
    const motion = !state.reducedMotion;
    const s = tr.scale;
    const pineImg = getCampSprite('pine_tree');
    if (pineImg) {
      const sway = motion ? Math.sin(t * 1.45 + tr.seed) * 0.016 : 0;
      drawGroundedSprite(ctx, pineImg, tr.x, tr.y + 10 * s, 78 * s, 96 * s, {
        shadowRx: 28 * s,
        shadowRy: 11 * s,
        shadowLift: 5 * s,
        swayRad: sway
      });
      return;
    }
    // Crisp fallback pine silhouette while camp_pine_tree.webp loads
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.ellipse(tr.x, tr.y + 8 * s, 24 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2820';
    ctx.fillRect(tr.x - 4.5 * s, tr.y - 8 * s, 9 * s, 17 * s);
    ctx.fillStyle = tr.hue;
    ctx.beginPath();
    ctx.moveTo(tr.x, tr.y - 48 * s);
    ctx.lineTo(tr.x - 24 * s, tr.y - 10 * s);
    ctx.lineTo(tr.x + 24 * s, tr.y - 10 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(52, 211, 153, 0.15)';
    ctx.beginPath();
    ctx.moveTo(tr.x, tr.y - 48 * s);
    ctx.lineTo(tr.x - 16 * s, tr.y - 25 * s);
    ctx.lineTo(tr.x + 16 * s, tr.y - 25 * s);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawLanternItem(ctx, l) {
    const t = state.simTime;
    const motion = !state.reducedMotion;
    const flicker = motion ? Math.sin(t * 4.4 + (l.phase || 0)) * 0.06 : 0;

    // 1. Warm amber ambient ground light pool around the lantern base
    ctx.save();
    const pool = ctx.createRadialGradient(l.x, l.y + 2, 4, l.x, l.y + 2, 62);
    pool.addColorStop(0, `rgba(251, 191, 36, ${(0.24 + flicker).toFixed(3)})`);
    pool.addColorStop(0.55, 'rgba(245, 158, 11, 0.08)');
    pool.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(l.x, l.y + 2, 62, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Wrought-iron street lantern sprite (or clean fallback while loading)
    const lanternImg = getCampSprite('lantern_post');
    let lampHeadY = l.y - 36;
    if (lanternImg) {
      const box = drawGroundedSprite(ctx, lanternImg, l.x, l.y + 5, 42, 62, {
        shadowRx: 15,
        shadowRy: 6.5,
        shadowLift: 3
      });
      lampHeadY = box.y + box.h * 0.25;
    } else {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(l.x, l.y + 3, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.fillRect(l.x - 2.2, l.y - 24, 4.4, 26);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(l.x, l.y - 24, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      lampHeadY = l.y - 24;
    }

    // 3. Soft flickering amber-gold glass lamp halo layered ON TOP of lantern post
    ctx.save();
    const lampHeadX = l.x + 7;
    const haloY = lanternImg ? lampHeadY + 4 : lampHeadY;
    const halo = ctx.createRadialGradient(lampHeadX, haloY, 2, lampHeadX, haloY, 34);
    halo.addColorStop(0, `rgba(254, 240, 138, ${(0.44 + flicker * 1.4).toFixed(3)})`);
    halo.addColorStop(0.45, `rgba(251, 191, 36, ${(0.18 + flicker * 0.6).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(lampHeadX, haloY, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBuildingVectorFallback(ctx, b, isHover) {
    const t = state.simTime;
    const cx = b.x;
    const cy = b.y;
    ctx.save();
    if (isHover) {
      ctx.shadowColor = b.accent;
      ctx.shadowBlur = 24;
    }

    if (b.id === 'farm_board') {
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 34, 80, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1f5f4d';
      ctx.beginPath();
      ctx.moveTo(cx - 48, cy - 28);
      ctx.lineTo(cx - 84, cy + 30);
      ctx.lineTo(cx - 12, cy + 30);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#5c3a21';
      ctx.fillRect(cx + 8, cy - 18, 7, 48);
      ctx.fillRect(cx + 66, cy - 18, 7, 48);
      drawRoundRect(ctx, cx + 2, cy - 30, 76, 44, 6);
      ctx.fillStyle = '#3f2817';
      ctx.fill();
      ctx.strokeStyle = isHover ? '#6ee7b7' : '#a16207';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(cx + 12, cy - 22, 20, 24);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(cx + 40, cy - 19, 24, 19);
    } else if (b.id === 'renew_shrine') {
      const pulse = state.reducedMotion ? 0 : Math.sin(t * 2.4) * 0.14;
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(cx - 98, cy - 26, 17, 66);
      ctx.fillRect(cx + 81, cy - 26, 17, 66);
      ctx.fillStyle = '#f5c451';
      ctx.fillRect(cx - 102, cy - 30, 25, 9);
      ctx.fillRect(cx + 77, cy - 30, 25, 9);
      ctx.save();
      ctx.fillStyle = `rgba(254, 240, 138, ${(0.75 + pulse).toFixed(2)})`;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx, cy + 4);
        ctx.quadraticCurveTo(cx + side * 56, cy - 52, cx + side * 78, cy - 18);
        ctx.quadraticCurveTo(cx + side * 46, cy + 8, cx, cy + 17);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      drawRoundRect(ctx, cx - 38, cy + 8, 76, 30, 8);
      ctx.fillStyle = '#4c3f6e';
      ctx.fill();
      ctx.strokeStyle = '#fcd34d';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy - 28, 22, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(cx, cy - 6, 13, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.id === 'market_stall') {
      ctx.fillStyle = 'rgba(0,0,0,0.40)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 38, 82, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6b4226';
      ctx.fillRect(cx - 68, cy - 12, 9, 50);
      ctx.fillRect(cx + 59, cy - 12, 9, 50);
      drawRoundRect(ctx, cx - 74, cy + 6, 148, 32, 6);
      ctx.fillStyle = '#78350f';
      ctx.fill();
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.stroke();
      const stripes = 6;
      const sw = 160 / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#fef3c7';
        ctx.fillRect(cx - 80 + i * sw, cy - 38, sw + 0.5, 30);
      }
      ctx.strokeStyle = isHover ? '#fde047' : '#991b1b';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(cx - 80, cy - 38, 160, 30);
    } else if (b.id === 'coco_vault') {
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 40, 86, 21, 0, 0, Math.PI * 2);
      ctx.fill();
      drawRoundRect(ctx, cx - 74, cy - 24, 148, 64, 9);
      ctx.fillStyle = '#2b3245';
      ctx.fill();
      ctx.strokeStyle = isHover ? '#fde047' : '#d97706';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 84, cy - 22);
      ctx.lineTo(cx, cy - 56);
      ctx.lineTo(cx + 84, cy - 22);
      ctx.closePath();
      ctx.fillStyle = '#475569';
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(cx, cy + 10, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    } else if (b.id === 'campfire') {
      const flicker = state.reducedMotion ? 0 : Math.sin(t * 11) * 4.5;
      const flicker2 = state.reducedMotion ? 0 : Math.cos(t * 8.5) * 3.5;
      const benches = [
        { x: cx - 105, y: cy - 32, a: -0.45 },
        { x: cx + 105, y: cy - 32, a: 0.45 }
      ];
      for (let i = 0; i < benches.length; i++) {
        ctx.save();
        ctx.translate(benches[i].x, benches[i].y);
        ctx.rotate(benches[i].a);
        drawRoundRect(ctx, -34, -9, 68, 18, 7);
        ctx.fillStyle = '#5c3a21';
        ctx.fill();
        ctx.restore();
      }
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.fillStyle = i % 2 === 0 ? '#475569' : '#64748b';
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * 38, cy + 12 + Math.sin(a) * 20, 10, 6.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(cx - 24, cy + 12);
      ctx.quadraticCurveTo(cx - 18, cy - 25 + flicker, cx, cy - 40 - flicker);
      ctx.quadraticCurveTo(cx + 20, cy - 22 - flicker2, cx + 24, cy + 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(cx, cy + 2, 10 + flicker * 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.id === 'rescue_pond') {
      drawRoundRect(ctx, cx - 78, cy - 12, 156, 44, 6);
      ctx.fillStyle = '#6b4226';
      ctx.fill();
      ctx.strokeStyle = isHover ? '#7dd3fc' : '#92400e';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      const bx = cx + 42;
      const by = cy + 6;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.arc(bx, by, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 8.5;
      for (let q = 0; q < 4; q++) {
        ctx.beginPath();
        ctx.arc(bx, by, 15, q * (Math.PI / 2) + 0.15, q * (Math.PI / 2) + 0.8);
        ctx.stroke();
      }
    } else if (b.id === 'jail_cell') {
      drawRoundRect(ctx, cx - 74, cy - 28, 148, 62, 9);
      ctx.fillStyle = '#272434';
      ctx.fill();
      ctx.strokeStyle = isHover ? '#fca5a5' : '#64748b';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 3.2;
      for (let ix = cx - 48; ix <= cx + 48; ix += 16) {
        ctx.beginPath();
        ctx.moveTo(ix, cy - 19);
        ctx.lineTo(ix, cy + 30);
        ctx.stroke();
      }
    } else if (b.id === 'treasury_hub') {
      // Crisp vector leather coin pouch fallback while camp_treasury_pouch.webp loads
      const scale = state.treasury?.displayScale || 1;
      const r = 34 * scale;
      ctx.fillStyle = '#5c4b3a';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 28, r * 1.15, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8b5a2b';
      ctx.strokeStyle = isHover ? '#fde047' : '#3b2412';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 6, r * 0.92, r * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.ellipse(cx, cy - r * 0.52, r * 0.52, r * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return { x: cx - b.w / 2, y: cy - b.h / 2, w: b.w, h: b.h };
  }

  function drawBuildingLayeredVfx(ctx, b, box) {
    const t = state.simTime;
    const motion = !state.reducedMotion;
    const cx = b.x;
    const cy = b.y;

    ctx.save();
    if (b.id === 'campfire') {
      // Flickering warm flame glow + additive radiance layered over camp_campfire_lounge.webp
      const flick = motion ? Math.sin(t * 10.5) * 0.09 + Math.cos(t * 7.2) * 0.05 : 0;
      const fy = box.y + box.h * 0.54;
      const fireGlow = ctx.createRadialGradient(cx, fy, 4, cx, fy, 64);
      fireGlow.addColorStop(0, `rgba(254, 240, 138, ${(0.44 + flick).toFixed(3)})`);
      fireGlow.addColorStop(0.38, `rgba(251, 146, 60, ${(0.26 + flick * 0.6).toFixed(3)})`);
      fireGlow.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = fireGlow;
      ctx.beginPath();
      ctx.arc(cx, fy, 64, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.id === 'renew_shrine') {
      // Celestial golden aura & gentle twinkling star motes over camp_heaven_shrine.webp
      const pulse = motion ? Math.sin(t * 2.6) * 0.09 : 0;
      const sy = box.y + box.h * 0.42;
      const aura = ctx.createRadialGradient(cx, sy, 8, cx, sy, 88);
      aura.addColorStop(0, `rgba(254, 249, 195, ${(0.34 + pulse).toFixed(3)})`);
      aura.addColorStop(0.5, `rgba(253, 224, 71, ${(0.14 + pulse * 0.4).toFixed(3)})`);
      aura.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, sy, 88, 0, Math.PI * 2);
      ctx.fill();

      if (motion) {
        for (let k = 0; k < 4; k++) {
          const ang = t * 0.8 + k * (Math.PI / 2);
          const mx = cx + Math.cos(ang) * 58;
          const my = sy + Math.sin(ang) * 26;
          const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 3.1 + k * 1.4));
          ctx.fillStyle = `rgba(254, 249, 195, ${(tw * 0.85).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(mx, my, 2.3 * tw + 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (b.id === 'market_stall' || b.id === 'coco_vault') {
      // Warm golden coin shimmer & cozy lantern spill
      const ly = box.y + box.h * 0.56;
      const warm = ctx.createRadialGradient(cx, ly, 6, cx, ly, 76);
      warm.addColorStop(0, 'rgba(253, 224, 71, 0.18)');
      warm.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = warm;
      ctx.beginPath();
      ctx.arc(cx, ly, 76, 0, Math.PI * 2);
      ctx.fill();

      if (motion) {
        const glintOffsets = b.id === 'coco_vault'
          ? [[-34, 26], [36, 22], [4, -6]]
          : [[-42, 18], [28, 22], [-8, 12]];
        for (let k = 0; k < glintOffsets.length; k++) {
          const tw = Math.max(0, Math.sin(t * 3.4 + k * 2.1 + (b.id === 'coco_vault' ? 1 : 0)));
          if (tw < 0.2) continue;
          const gx = cx + glintOffsets[k][0];
          const gy = cy + glintOffsets[k][1];
          ctx.strokeStyle = `rgba(254, 249, 195, ${(tw * 0.85).toFixed(2)})`;
          ctx.lineWidth = 1.6;
          const r = 4.2 * tw;
          ctx.beginPath();
          ctx.moveTo(gx - r, gy);
          ctx.lineTo(gx + r, gy);
          ctx.moveTo(gx, gy - r);
          ctx.lineTo(gx, gy + r);
          ctx.stroke();
        }
      }
    } else if (b.id === 'jail_cell') {
      // Pulsing red warning lantern halo aligned to the hanging left-corner red lantern on camp_jail_cage.webp
      const alertOn = state.zoneCounts.jail > 0;
      const blink = alertOn && motion ? 0.55 + 0.45 * Math.sin(t * 6.5) : alertOn ? 0.8 : 0.30;
      const lx = box.x + box.w * 0.16;
      const ly = box.y + box.h * 0.50;
      const rad = alertOn ? 46 : 26;
      const redGlow = ctx.createRadialGradient(lx, ly, 2, lx, ly, rad);
      redGlow.addColorStop(0, `rgba(248, 113, 113, ${(0.56 * blink).toFixed(3)})`);
      redGlow.addColorStop(0.5, `rgba(239, 68, 68, ${(0.22 * blink).toFixed(3)})`);
      redGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = redGlow;
      ctx.beginPath();
      ctx.arc(lx, ly, rad, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.id === 'rescue_pond') {
      // Warm dock lantern glow aligned to the pier post lantern beside the lifebuoy on camp_pier_buoy.webp
      const lx = box.x + box.w * 0.79;
      const ly = box.y + box.h * 0.42;
      const pierGlow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 38);
      pierGlow.addColorStop(0, 'rgba(254, 240, 138, 0.38)');
      pierGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = pierGlow;
      ctx.beginPath();
      ctx.arc(lx, ly, 38, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.id === 'farm_board') {
      // Cozy hanging outpost lantern glow on camp_hunting_tent.webp
      const lx = box.x + box.w * 0.30;
      const ly = box.y + box.h * 0.56;
      const tentGlow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 40);
      tentGlow.addColorStop(0, 'rgba(253, 224, 71, 0.30)');
      tentGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = tentGlow;
      ctx.beginPath();
      ctx.arc(lx, ly, 40, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.id === 'treasury_hub') {
      // Twinkling golden glints above the overflowing gold coins in the Central Treasury Pouch
      if (motion) {
        const glints = [
          [box.x + box.w * 0.54, box.y + box.h * 0.16],
          [box.x + box.w * 0.72, box.y + box.h * 0.72],
          [box.x + box.w * 0.28, box.y + box.h * 0.74]
        ];
        for (let k = 0; k < glints.length; k++) {
          const tw = Math.max(0, Math.sin(t * 3.8 + k * 2.15));
          if (tw < 0.22) continue;
          const gx = glints[k][0];
          const gy = glints[k][1];
          const r = 4.6 * tw;
          ctx.strokeStyle = `rgba(254, 249, 195, ${(tw * 0.92).toFixed(2)})`;
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.moveTo(gx - r, gy);
          ctx.lineTo(gx + r, gy);
          ctx.moveTo(gx, gy - r);
          ctx.lineTo(gx, gy + r);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawTreasuryHubBuilding(ctx, b, isHover) {
    const t = state.simTime;
    const motion = !state.reducedMotion;
    const tr = state.treasury;
    const dynScale = tr.displayScale || 1;
    const hopY = motion ? tr.hopY || 0 : 0;
    const sx = motion ? tr.sx || 1 : 1;
    const sy = motion ? tr.sy || 1 : 1;
    const bottomY = b.y + (b.anchorOffsetY || 44);
    const shY = bottomY - 10;

    // 1. Warm breathing golden light pool on the circular cobblestone crossroads plaza
    ctx.save();
    const pulse = motion ? 0.06 * Math.sin(t * 2.4) : 0;
    const poolRx = (58 + (isHover ? 10 : 0)) * Math.max(0.88, Math.min(1.22, dynScale));
    const poolRy = poolRx * 0.52;
    const pool = ctx.createRadialGradient(b.x, shY, 8, b.x, shY, poolRx);
    pool.addColorStop(0, `rgba(254, 240, 138, ${(isHover ? 0.34 : 0.22 + pulse).toFixed(3)})`);
    pool.addColorStop(0.55, `rgba(251, 191, 36, ${(isHover ? 0.16 : 0.10 + pulse * 0.5).toFixed(3)})`);
    pool.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(b.x, shY, poolRx, poolRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Grounded soft contact shadow — scales down & softens proportionally with hopY!
    const hopFrac = Math.min(1, Math.abs(hopY) / 20);
    const shScale = (1 - hopFrac * 0.24) * Math.max(0.82, Math.min(1.28, dynScale));
    const shRx = (b.shadowRx || 54) * shScale * (isHover ? 1.05 : 1);
    const shRy = (b.shadowRy || 16) * shScale;
    const shAlpha = (isHover ? 0.56 : 0.50) * (1 - hopFrac * 0.42);
    const shGrad = ctx.createRadialGradient(b.x, shY, shRx * 0.12, b.x, shY, shRx);
    shGrad.addColorStop(0, `rgba(3, 7, 16, ${shAlpha.toFixed(3)})`);
    shGrad.addColorStop(0.68, `rgba(3, 7, 16, ${(shAlpha * 0.46).toFixed(3)})`);
    shGrad.addColorStop(1, 'rgba(3, 7, 16, 0)');
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.ellipse(b.x, shY, shRx, shRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Golden hover selection ring on the stone plaza
    if (isHover) {
      ctx.strokeStyle = b.accent || '#fbbf24';
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(b.x, shY, shRx * 1.04, shRy * 1.15, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // 3. Draw camp_treasury_pouch.webp with dynamic scale + playful squash-and-stretch hop
    const sprite = getCampSprite(b.spriteKey || 'treasury_pouch');
    const maxW = (b.spriteMaxW || 114) * dynScale;
    const maxH = (b.spriteMaxH || 110) * dynScale;
    const liftY = isHover ? -3 : 0;
    let dw = maxW;
    let dh = maxH;

    if (sprite) {
      const nw = sprite.naturalWidth || sprite.width || 1;
      const nh = sprite.naturalHeight || sprite.height || 1;
      const fit = Math.min(maxW / nw, maxH / nh);
      dw = nw * fit;
      dh = nh * fit;

      ctx.save();
      if (isHover) {
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 24;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(b.x, bottomY + hopY + liftY);
      ctx.scale(sx, sy);
      ctx.drawImage(sprite, -dw / 2, -dh, dw, dh);
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(b.x, bottomY + hopY + liftY);
      ctx.scale(sx, sy);
      ctx.translate(-b.x, -bottomY);
      drawBuildingVectorFallback(ctx, b, isHover);
      ctx.restore();
    }

    const box = {
      x: b.x - (dw * sx) / 2,
      y: bottomY + hopY + liftY - dh * sy,
      w: dw * sx,
      h: dh * sy,
      groundBottomY: bottomY
    };
    b._lastBox = box;
    drawBuildingLayeredVfx(ctx, b, box);
  }

  function drawBuilding(ctx, b) {
    const isHover = state.pointer.hoveredBuildingId === b.id;
    if (b.id === 'treasury_hub') {
      drawTreasuryHubBuilding(ctx, b, isHover);
      return;
    }
    const sprite = getCampSprite(b.spriteKey || b.id);
    let box;

    if (sprite) {
      const bottomY = b.y + (b.anchorOffsetY || b.h * 0.45);
      box = drawGroundedSprite(
        ctx,
        sprite,
        b.x,
        bottomY,
        b.spriteMaxW || b.w,
        b.spriteMaxH || b.h * 1.25,
        {
          hover: isHover,
          accent: b.accent,
          shadowRx: b.shadowRx,
          shadowRy: b.shadowRy,
          shadowLift: 8
        }
      );
    } else {
      box = drawBuildingVectorFallback(ctx, b, isHover);
    }

    b._lastBox = box;
    drawBuildingLayeredVfx(ctx, b, box);
  }

  function drawTreasuryZenyPlaque(ctx, b, isHover) {
    const summary = state.treasury?.summary || summarizeZenyByServer(state.profiles);
    const totalTxt = `💰 รวม ${formatCompactZeny(summary.grandTotalZeny, false)} z`;
    const servers = summary.servers || [];

    // Build compact per-server mini-chips (max 4 inline, or 3 + "+N" if > 4)
    const chips = [];
    const maxInline = servers.length > 4 ? 3 : 4;
    for (let i = 0; i < Math.min(servers.length, maxInline); i++) {
      const s = servers[i];
      chips.push({
        code: s.shortLabel || s.code || s.label,
        val: formatCompactZeny(s.totalZeny, true),
        isMore: false
      });
    }
    if (servers.length > maxInline) {
      chips.push({
        code: `+${servers.length - maxInline}`,
        val: '',
        isMore: true
      });
    }

    ctx.save();
    ctx.font = '800 13px "Kanit", "Sarabun", system-ui, sans-serif';
    const line1W = ctx.measureText(totalTxt).width;

    ctx.font = '700 10.5px ui-monospace, SFMono-Regular, "Kanit", sans-serif';
    let chipsTotalW = 0;
    const chipMetrics = [];
    for (let i = 0; i < chips.length; i++) {
      const c = chips[i];
      const txt = c.isMore ? c.code : `${c.code} · ${c.val}`;
      const cw = Math.ceil(ctx.measureText(txt).width) + 12;
      chipMetrics.push({ txt, w: cw, isMore: c.isMore });
      chipsTotalW += cw + (i > 0 ? 5 : 0);
    }

    const hasChips = chipMetrics.length > 0;
    const pillW = Math.max(138, Math.min(352, Math.max(line1W + 24, chipsTotalW + 18)));
    const pillH = hasChips ? 44 : 26;
    const px = Math.max(ISLAND_LEFT + 12, Math.min(ISLAND_RIGHT - pillW - 12, b.x - pillW / 2));
    // Anchor plaque cleanly beneath the grounded stone pedestal (y = 564..608, well clear of Campfire at 621!)
    const groundBottomY = b._lastBox?.groundBottomY || (b.y + (b.anchorOffsetY || 44));
    const py = groundBottomY + (b.labelGap != null ? b.labelGap : 4);

    ctx.shadowColor = 'rgba(2, 6, 23, 0.72)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;
    drawRoundRect(ctx, px, py, pillW, pillH, 12);
    ctx.fillStyle = isHover ? 'rgba(18, 24, 40, 0.98)' : 'rgba(9, 14, 26, 0.92)';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = isHover ? '#fde047' : 'rgba(251, 191, 36, 0.56)';
    ctx.lineWidth = isHover ? 2.2 : 1.4;
    ctx.stroke();

    // Line 1: Grand Total Zeny (Gold bold)
    ctx.font = '800 13px "Kanit", "Sarabun", system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(totalTxt, px + pillW / 2, hasChips ? py + 12.5 : py + pillH / 2 + 0.5);

    // Line 2: Compact Per-Server Mini-Chips
    if (hasChips) {
      let cx = px + (pillW - chipsTotalW) / 2;
      const cy = py + 23.5;
      const ch = 16;
      ctx.font = '700 10.5px ui-monospace, SFMono-Regular, "Kanit", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < chipMetrics.length; i++) {
        const cm = chipMetrics[i];
        drawRoundRect(ctx, cx, cy, cm.w, ch, 6.5);
        ctx.fillStyle = cm.isMore ? 'rgba(148, 163, 184, 0.22)' : 'rgba(251, 191, 36, 0.14)';
        ctx.fill();
        ctx.strokeStyle = cm.isMore ? 'rgba(148, 163, 184, 0.35)' : 'rgba(251, 191, 36, 0.36)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = cm.isMore ? '#cbd5e1' : '#fef3c7';
        ctx.fillText(cm.txt, cx + cm.w / 2, cy + ch / 2 + 0.5);
        cx += cm.w + 5;
      }
    }

    b._lastPlaque = { x: px, y: py, w: pillW, h: pillH };
    ctx.restore();
  }

  function drawBuildingSignplate(ctx, b, isHover) {
    if (b.id === 'treasury_hub') {
      drawTreasuryZenyPlaque(ctx, b, isHover);
      return;
    }
    const count = getBuildingBadgeCount(b);
    const labelText = `${b.icon} ${b.label}`;
    const badgeText = String(count);

    ctx.save();
    ctx.font = '700 13.5px "Kanit", "Sarabun", system-ui, sans-serif';
    const textW = ctx.measureText(labelText).width;
    const badgeW = Math.max(26, ctx.measureText(badgeText).width + 14);
    const pillW = textW + badgeW + 26;
    const pillH = 29;
    const px = Math.max(ISLAND_LEFT + 12, Math.min(ISLAND_RIGHT - pillW - 12, b.x - pillW / 2));

    const box = b._lastBox || { x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h };
    const gap = b.labelGap != null ? b.labelGap : 6;
    let py;
    if (b.labelPlacement === 'bottom') {
      py = box.y + box.h + gap;
    } else {
      py = box.y - pillH - gap;
      if (py < ISLAND_TOP + 2) py = ISLAND_TOP + 2;
    }

    // Subtle soft drop shadow for clean legibility over painterly ground
    ctx.shadowColor = 'rgba(2, 6, 23, 0.65)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    drawRoundRect(ctx, px, py, pillW, pillH, 14.5);
    ctx.fillStyle = isHover ? 'rgba(15, 23, 42, 0.98)' : 'rgba(9, 14, 26, 0.90)';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = isHover ? b.accent : 'rgba(148, 163, 184, 0.38)';
    ctx.lineWidth = isHover ? 2.2 : 1.3;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, px + 11, py + pillH / 2 + 0.5);

    const bx = px + textW + 17;
    drawRoundRect(ctx, bx, py + 4, badgeW, pillH - 8, 10.5);
    ctx.fillStyle = count > 0 ? b.accent : 'rgba(100, 116, 139, 0.35)';
    ctx.fill();
    ctx.fillStyle = count > 0 ? '#090d16' : '#cbd5e1';
    ctx.font = '800 12px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, bx + badgeW / 2, py + pillH / 2 + 0.5);
    ctx.restore();
  }

  function getBuildingBadgeCount(b) {
    if (b.id === 'market_stall') {
      let openListings = 0;
      for (let i = 0; i < state.profiles.length; i++) {
        openListings += Number(state.profiles[i]?.liveState?.cmarketSummary?.openSlotCount || 0);
      }
      return openListings > 0 ? openListings : state.zoneCounts.market;
    }
    if (b.id === 'coco_vault') {
      let withdrawing = 0;
      for (let i = 0; i < state.profiles.length; i++) {
        if (state.profiles[i]?.vaultWithdrawState?.active) withdrawing++;
      }
      return withdrawing > 0 ? withdrawing : state.zoneCounts.market;
    }
    if (b.id === 'treasury_hub') {
      return state.treasury?.summary?.servers?.length || 0;
    }
    return state.zoneCounts[b.zone] || 0;
  }

  function drawMonster(ctx, m) {
    const hop = state.reducedMotion ? 0 : Math.abs(Math.sin(m.hopPhase)) * 5.5;
    const size = 46;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.beginPath();
    ctx.ellipse(m.x, m.y + 4, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(m.x, m.y - hop);
    if (m.facing < 0) ctx.scale(-1, 1);

    if (atlas.monsReady && atlas.monsImg) {
      const cols = atlas.monsSpec.cols;
      const cell = atlas.monsSpec.cell;
      const col = m.idx % cols;
      const row = Math.floor(m.idx / cols);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        atlas.monsImg,
        col * cell,
        row * cell,
        cell,
        cell,
        -size / 2,
        -size + 6,
        size,
        size
      );
    } else {
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(0, -11, 14, Math.PI, 0);
      ctx.lineTo(14, 2);
      ctx.quadraticCurveTo(0, 6, -14, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-5, -13, 3, 4);
      ctx.fillRect(3, -13, 3, 4);
    }

    if (m.hitFlash > 0.05) {
      ctx.globalAlpha = m.hitFlash * 0.65;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -15, 17, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawChibiFallback(ctx, hue, isOffline) {
    const cloakColor = isOffline ? '#475569' : `hsl(${hue}, 72%, 52%)`;
    const trimColor = isOffline ? '#94a3b8' : `hsl(${(hue + 36) % 360}, 85%, 72%)`;

    ctx.fillStyle = cloakColor;
    ctx.beginPath();
    ctx.moveTo(-13, 0);
    ctx.lineTo(-10, -24);
    ctx.lineTo(10, -24);
    ctx.lineTo(13, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.fillStyle = '#fde6d2';
    ctx.beginPath();
    ctx.arc(0, -32, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = cloakColor;
    ctx.beginPath();
    ctx.arc(0, -35, 11.5, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-4.5, -33, 2.8, 3.8);
    ctx.fillRect(2, -33, 2.8, 3.8);

    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(11, -11);
    ctx.lineTo(20, -28);
    ctx.stroke();
  }

  function drawActor(ctx, actor) {
    const p = actor.profile;
    const st = p.isRunning ? p.liveState : null;
    const t = state.simTime;
    const motion = !state.reducedMotion;
    const isHover = state.pointer.hoveredActorId === actor.id;
    const isSelected = state.selectedActorId === actor.id;
    const isOffline = !p.isRunning;

    let bobY = 0;
    let swayRad = 0;
    let attackLunge = 0;

    if (actor.moving && motion) {
      bobY = Math.abs(Math.sin(actor.walkPhase)) * 6.5;
    } else if (actor.zone === 'pond' && motion) {
      if (actor.isProblemPond) {
        bobY = Math.sin(t * 7.5 + actor.idleSeed * 10) * 4.8;
        swayRad = Math.sin(t * 9.5 + actor.idleSeed * 12) * 0.22;
      } else {
        bobY = Math.sin(t * 2.2 + actor.idleSeed * 10) * 2.4;
      }
    } else if (actor.zone === 'renew' && motion) {
      bobY = 3 + Math.sin(t * 3.4 + actor.idleSeed * 8) * 3.2;
    } else if (motion) {
      bobY = Math.sin(t * 2.5 + actor.idleSeed * 9) * 1.5;
    }

    if (actor.attackAnim > 0 && motion) {
      attackLunge = Math.sin(actor.attackAnim * Math.PI) * 7.5 * actor.facing;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0.18, Math.min(1, actor.alpha * (isOffline ? 0.78 : 1)));

    // 1. Focus / Search / Hover / Captcha Ground Ring
    const hasCaptcha = Boolean(st?.humanCheck?.active);
    if (isSelected || isHover || actor.highlighted || hasCaptcha) {
      const pulse = motion ? 1 + Math.sin(t * 6) * 0.08 : 1;
      ctx.save();
      ctx.strokeStyle = hasCaptcha
        ? '#f43f5e'
        : isSelected
          ? '#fde047'
          : actor.highlighted
            ? '#38bdf8'
            : '#94a3b8';
      ctx.lineWidth = isSelected || hasCaptcha ? 3.2 : 2.4;
      ctx.beginPath();
      ctx.ellipse(actor.x, actor.y + 4, 26 * pulse, 12 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Ground Shadow (or Water Ripple Ring in Pond)
    if (actor.zone === 'pond') {
      const rPulse = motion ? Math.sin(t * 6 + actor.idleSeed * 9) * 3.2 : 0;
      ctx.strokeStyle = actor.isProblemPond
        ? 'rgba(125, 211, 252, 0.74)'
        : 'rgba(125, 211, 252, 0.36)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(actor.x, actor.y + 1, 23 + rPulse, 9 + rPulse * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.44)';
      ctx.beginPath();
      ctx.ellipse(actor.x, actor.y + 5, 19, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Angel Wings + Halo for Renew Zone Characters
    if (actor.zone === 'renew') {
      const wingFlap = motion ? Math.sin(t * 7 + actor.idleSeed * 6) * 4.2 : 0;
      ctx.save();
      ctx.translate(actor.x, actor.y - 24 - bobY);
      ctx.fillStyle = 'rgba(254, 240, 138, 0.88)';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(side * 24, -18 + wingFlap, side * 28, -2 + wingFlap);
        ctx.quadraticCurveTo(side * 18, 9, 0, 5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -37, 12, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Character Sprite (rich 58px scale from local wiki_jobs.webp or crisp chibi fallback)
    ctx.save();
    if (actor.zone === 'pond') {
      ctx.beginPath();
      ctx.rect(actor.x - 46, actor.y - 84, 92, 85);
      ctx.clip();
    }

    const spriteSize = 58;
    const submersionOffset = actor.zone === 'pond' ? 13 : 0;
    ctx.translate(actor.x + attackLunge, actor.y - bobY + submersionOffset);
    if (swayRad) ctx.rotate(swayRad);
    if (actor.facing < 0) ctx.scale(-1, 1);

    if (atlas.jobsReady && atlas.jobsImg && actor.jobIdx !== null && actor.jobIdx >= 0) {
      const cols = atlas.jobsSpec.cols;
      const cell = atlas.jobsSpec.cell;
      const col = actor.jobIdx % cols;
      const row = Math.floor(actor.jobIdx / cols);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        atlas.jobsImg,
        col * cell,
        row * cell,
        cell,
        cell,
        -spriteSize / 2,
        -spriteSize + 6,
        spriteSize,
        spriteSize
      );
    } else {
      drawChibiFallback(ctx, actor.hue, isOffline);
    }
    ctx.restore();

    // 5. Pond foreground water crest & Jail foreground mini iron bars
    if (actor.zone === 'pond') {
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.80)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(actor.x, actor.y + 1, 20, 0.12 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
    } else if (actor.zone === 'jail') {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.68)';
      ctx.lineWidth = 2.4;
      for (let bx = -18; bx <= 18; bx += 9) {
        ctx.beginPath();
        ctx.moveTo(actor.x + bx, actor.y - 48);
        ctx.lineTo(actor.x + bx, actor.y + 4);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(actor.x - 21, actor.y - 48);
      ctx.lineTo(actor.x + 21, actor.y - 48);
      ctx.stroke();
      ctx.restore();
    }

    drawActorStatusBubble(ctx, actor, bobY);
    ctx.restore();
  }

  function drawActorStatusBubble(ctx, actor, bobY) {
    const p = actor.profile;
    const st = p.isRunning ? p.liveState : null;
    const floatY = state.reducedMotion ? 0 : Math.sin(state.simTime * 3.5 + actor.idleSeed * 8) * 2.5;
    let badge = '';
    let bg = '';

    if (st?.humanCheck?.active) {
      badge = '🤖 Captcha!';
      bg = '#e11d48';
    } else if (actor.zone === 'jail') {
      badge = p.isBanned || p.isIpDeviceBlocked ? '⛔ แบน' : p.isJailed ? '🔒 คุก' : '💀 ตายถี่';
      bg = '#dc2626';
    } else if (actor.zone === 'pond') {
      if (!p.isRunning) {
        badge = '💤 ปิดจอ';
        bg = '#334155';
      } else if (st?.error || st?.screenPhase === 'disconnected' || st?.screenPhase === 'reconnecting') {
        badge = '⚠️ หลุด';
        bg = '#dc2626';
      } else {
        badge = '⏳ โหลด';
        bg = '#d97706';
      }
    } else if (actor.zone === 'rest') {
      badge = '💤';
      bg = 'rgba(30, 41, 59, 0.88)';
    } else if (actor.zone === 'renew') {
      badge = '🕊️ Renew';
      bg = '#b45309';
    }

    if (!badge) return;
    ctx.save();
    ctx.font = '700 10px "Kanit", system-ui, sans-serif';
    const w = ctx.measureText(badge).width + 10;
    const bx = actor.x + 15;
    const by = actor.y - 50 - bobY + floatY;
    drawRoundRect(ctx, bx, by, w, 17, 8);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, bx + w / 2, by + 9);
    ctx.restore();
  }

  function drawActorOverheadLabel(ctx, actor, expanded) {
    const p = actor.profile;
    const st = p.isRunning ? p.liveState : null;
    const lv = st?.baseLv || p.lastBaseLv || '';
    const zeny = getProfileZeny(p);

    const hp = Number(st?.hp ?? 0);
    const hpMax = Number(st?.hpMax ?? st?.maxHp ?? 0);
    const hpPct = p.isRunning && hpMax > 0 ? Math.max(0, Math.min(1, hp / hpMax)) : -1;

    ctx.save();
    ctx.globalAlpha = Math.max(0.22, Math.min(1, actor.alpha));

    if (!expanded) {
      // Ultra-crisp compact overview pill ("Lv42 · 55k") — guaranteed non-overlapping at 88px spacing!
      const shortZ = formatCompactZeny(zeny, true);
      const compactLine = lv ? `Lv${lv} · ${shortZ}` : (p.isRunning ? `${shortZ}z` : `ปิด · ${shortZ}`);
      ctx.font = '700 10px ui-monospace, SFMono-Regular, "Kanit", sans-serif';
      const tw = ctx.measureText(compactLine).width;
      const pw = Math.max(48, Math.min(74, tw + 10));
      const ph = 16;
      const px = actor.x - pw / 2;
      const py = actor.y - 69;

      drawRoundRect(ctx, px, py, pw, ph, 5.5);
      ctx.fillStyle = 'rgba(7, 13, 25, 0.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = p.isRunning ? '#e2e8f0' : '#94a3b8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(compactLine, actor.x, py + ph / 2 + 0.5);

      const bw = Math.min(46, pw - 4);
      const bx = actor.x - bw / 2;
      const by = py + ph + 2;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(bx, by, bw, 3.2);
      if (hpPct >= 0) {
        ctx.fillStyle = hpPct >= 0.6 ? '#22c55e' : hpPct >= 0.3 ? '#f59e0b' : '#ef4444';
        ctx.fillRect(bx, by, Math.max(2, bw * hpPct), 3.2);
      } else {
        ctx.fillStyle = '#475569';
        ctx.fillRect(bx, by, bw * 0.35, 3.2);
      }
    } else {
      // Expanded Detail Card (hover / selected / search-match / zoom >= 1.15)
      const zenyTxt = `${formatCompactZeny(zeny, false)} z`;
      const primaryLine = lv ? `Lv.${lv} · ${zenyTxt}` : (p.isRunning ? zenyTxt : `ปิดจอ · ${zenyTxt}`);
      const charName = st?.charName || p.lastCharName || '';
      const headerLine = charName ? `${p.name} · ${charName}` : String(p.name || p.id);
      const gph = getProfileGph(p);
      const subLine = gph > 0 ? `${primaryLine} · +${formatCompactZeny(gph, false)}/ชม.` : primaryLine;

      ctx.font = '700 11.5px "Kanit", system-ui, sans-serif';
      const w1 = ctx.measureText(headerLine).width;
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, "Kanit", sans-serif';
      const w2 = ctx.measureText(subLine).width;
      const pw = Math.max(98, Math.min(234, Math.max(w1, w2) + 18));
      const ph = 38;
      const px = actor.x - pw / 2;
      const py = actor.y - 92;

      drawRoundRect(ctx, px, py, pw, ph, 8);
      ctx.fillStyle = 'rgba(9, 15, 29, 0.95)';
      ctx.fill();
      ctx.strokeStyle =
        state.selectedActorId === actor.id
          ? '#fde047'
          : actor.highlighted
            ? '#38bdf8'
            : 'rgba(148, 163, 184, 0.48)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 11px "Kanit", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(headerLine.slice(0, 28), actor.x, py + 11.5);

      ctx.fillStyle = '#fde047';
      ctx.font = '600 10px ui-monospace, SFMono-Regular, "Kanit", sans-serif';
      ctx.fillText(subLine, actor.x, py + 24.5);

      const bw = pw - 12;
      const bx = px + 6;
      const by = py + ph - 5.5;
      ctx.fillStyle = 'rgba(30, 41, 59, 0.95)';
      ctx.fillRect(bx, by, bw, 3.2);
      if (hpPct >= 0) {
        ctx.fillStyle = hpPct >= 0.6 ? '#22c55e' : hpPct >= 0.3 ? '#f59e0b' : '#ef4444';
        ctx.fillRect(bx, by, Math.max(2, bw * hpPct), 3.2);
      }
    }

    ctx.restore();
  }

  function drawEffectsLayer(ctx) {
    const t = state.simTime;

    for (let i = 0; i < state.slashArcs.length; i++) {
      const sa = state.slashArcs[i];
      const prog = sa.life / sa.maxLife;
      ctx.save();
      ctx.translate(sa.x, sa.y);
      ctx.rotate(sa.angle);
      ctx.globalAlpha = (1 - prog) * 0.92;
      ctx.strokeStyle = `hsl(${sa.hue}, 90%, 72%)`;
      ctx.lineWidth = 4.8 * (1 - prog * 0.5);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, 19 + prog * 11, -0.95, 0.95);
      ctx.stroke();
      ctx.restore();
    }

    for (let i = 0; i < state.particles.length; i++) {
      const pt = state.particles[i];
      const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      if (pt.kind === 'feather') {
        ctx.translate(pt.x, pt.y);
        ctx.rotate(Math.sin(t * 3 + (pt.phase || 0)) * 0.5);
        ctx.beginPath();
        ctx.ellipse(0, 0, pt.size, pt.size * 0.42, 0.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * (0.5 + 0.5 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (!state.reducedMotion && state.treasuryCoins.length > 0) {
      // Physics gold coins bursting & scattering from Central Treasury Pouch
      for (let i = 0; i < state.treasuryCoins.length; i++) {
        const c = state.treasuryCoins[i];
        const prog = c.life / c.maxLife;
        const alpha = prog < 0.65 ? 1 : Math.max(0, 1 - (prog - 0.65) / 0.35);
        const spinCos = Math.cos(c.spin);
        const rx = Math.max(1.2, c.radius * Math.abs(spinCos));
        const ry = c.radius;

        ctx.save();
        ctx.globalAlpha = alpha;
        // Soft tiny shadow when coin is near stone plaza floor
        const hAbove = Math.max(0, c.floorY - c.y);
        if (hAbove < 46) {
          ctx.fillStyle = `rgba(3, 7, 16, ${(0.34 * (1 - hAbove / 46) * alpha).toFixed(2)})`;
          ctx.beginPath();
          ctx.ellipse(c.x, c.floorY + 2, c.radius * 0.85, c.radius * 0.32, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        // Metallic spinning gold coin
        ctx.translate(c.x, c.y);
        ctx.fillStyle = '#b45309';
        ctx.beginPath();
        ctx.ellipse(0, 0.8, rx + 0.7, ry + 0.6, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = Math.abs(spinCos) > 0.78 ? '#fef08a' : '#fbbf24';
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        if (rx > 2.2) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.beginPath();
          ctx.ellipse(-rx * 0.25, -ry * 0.25, rx * 0.35, ry * 0.28, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    if (!state.reducedMotion) {
      for (let i = 0; i < state.fireflies.length; i++) {
        const f = state.fireflies[i];
        const fx = f.baseX + Math.cos(t * f.speed + f.phase) * f.r;
        const fy = f.baseY + Math.sin(t * f.speed * 1.3 + f.phase) * (f.r * 0.6);
        const blink = 0.25 + 0.65 * Math.abs(Math.sin(t * 2.2 + f.phase));
        ctx.fillStyle = `rgba(190, 242, 100, ${blink.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.save();
    ctx.font = '800 12.5px ui-monospace, SFMono-Regular, sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < state.coinPops.length; i++) {
      const cp = state.coinPops[i];
      const alpha = Math.max(0, 1 - cp.life / cp.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#090d16';
      ctx.fillText(cp.text, cp.x + 1, cp.y + 1);
      ctx.fillStyle = cp.color;
      ctx.fillText(cp.text, cp.x, cp.y);
    }
    ctx.restore();
  }

  function renderFrame() {
    const ctx = state.ctx;
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, state.viewW, state.viewH);

    ctx.translate(state.viewW / 2, state.viewH / 2);
    ctx.scale(state.cam.zoom, state.cam.zoom);
    ctx.translate(-state.cam.x, -state.cam.y);

    drawOceanAndIsland(ctx);

    // True 2D RPG Y-sorted render pass: trees, lanterns, buildings, monsters & characters
    const renderables = [];
    for (let i = 0; i < state.trees.length; i++) {
      const tr = state.trees[i];
      renderables.push({ kind: 'tree', y: tr.y + 8 * tr.scale, ref: tr });
    }
    for (let i = 0; i < state.lanterns.length; i++) {
      const l = state.lanterns[i];
      renderables.push({ kind: 'lantern', y: l.y + 4, ref: l });
    }
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      const baseY = b.y + (b.anchorOffsetY || b.h * 0.45) - 10;
      renderables.push({ kind: 'building', y: baseY, ref: b });
    }
    for (let i = 0; i < state.monsters.length; i++) {
      renderables.push({ kind: 'monster', y: state.monsters[i].y, ref: state.monsters[i] });
    }
    state.actorsById.forEach((actor) => {
      renderables.push({ kind: 'actor', y: actor.y, ref: actor });
    });
    renderables.sort((a, b) => a.y - b.y);

    for (let i = 0; i < renderables.length; i++) {
      const item = renderables[i];
      if (item.kind === 'tree') drawTreeItem(ctx, item.ref);
      else if (item.kind === 'lantern') drawLanternItem(ctx, item.ref);
      else if (item.kind === 'building') drawBuilding(ctx, item.ref);
      else if (item.kind === 'monster') drawMonster(ctx, item.ref);
      else drawActor(ctx, item.ref);
    }

    // Animated VFX layered cleanly ON TOP of sprites (embers, golden feathers, coin sparkles, slashes, fireflies)
    drawEffectsLayer(ctx);

    // Floating Thai landmark nameplate badges (unobstructed above/below each building sprite)
    for (let i = 0; i < BUILDINGS.length; i++) {
      const b = BUILDINGS[i];
      drawBuildingSignplate(ctx, b, state.pointer.hoveredBuildingId === b.id);
    }

    const expandedActors = [];
    const zoomedIn = state.cam.zoom >= 1.15;
    const hasSearch = Boolean(state.filterOpts.search && state.filterOpts.search.trim().length > 0);

    for (let i = 0; i < renderables.length; i++) {
      if (renderables[i].kind !== 'actor') continue;
      const actor = renderables[i].ref;
      const shouldExpand =
        state.pointer.hoveredActorId === actor.id ||
        state.selectedActorId === actor.id ||
        (hasSearch && actor.highlighted) ||
        zoomedIn;
      if (shouldExpand) {
        expandedActors.push(actor);
      } else {
        drawActorOverheadLabel(ctx, actor, false);
      }
    }
    for (let i = 0; i < expandedActors.length; i++) {
      drawActorOverheadLabel(ctx, expandedActors[i], true);
    }

    ctx.restore();
    updateZoomReadout();
  }

  // ==========================================================================
  // 11. Animation Loop Lifecycle (0% CPU when hidden or inactive!)
  // ==========================================================================
  function stopLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
  }

  function startLoop() {
    if (state.rafId || !state.mounted || !state.active) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    ensureAtlasLoaded();
    ensureCampAssetsLoaded();
    state.lastFrameTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const tick = (now) => {
      if (!state.active || !state.mounted || (typeof document !== 'undefined' && document.hidden)) {
        state.rafId = 0;
        return;
      }
      const ts = typeof now === 'number' ? now : Date.now();
      const dt = Math.min(0.05, Math.max(0.001, (ts - state.lastFrameTs) / 1000));
      state.lastFrameTs = ts;
      stepSimulation(dt);
      renderFrame();
      state.rafId = requestAnimationFrame(tick);
    };
    state.rafId = requestAnimationFrame(tick);
  }

  function handleVisibilityChange() {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      stopLoop();
    } else if (state.active && state.mounted) {
      startLoop();
    }
  }

  // ==========================================================================
  // 12. Hit Testing & Pointer/Wheel Interaction (Smart Island-Anchored Zoom)
  // ==========================================================================
  function hitTestWorld(wx, wy) {
    let bestActor = null;
    let bestY = -Infinity;
    state.actorsById.forEach((actor) => {
      const dx = wx - actor.x;
      const dy = wy - (actor.y - 26);
      if (dx * dx + dy * dy <= 32 * 32 && actor.y > bestY) {
        bestY = actor.y;
        bestActor = actor;
      }
    });
    if (bestActor) return { kind: 'actor', id: bestActor.id };

    for (let i = BUILDINGS.length - 1; i >= 0; i--) {
      const b = BUILDINGS[i];
      const plaque = b._lastPlaque;
      if (
        plaque &&
        wx >= plaque.x - 4 &&
        wx <= plaque.x + plaque.w + 4 &&
        wy >= plaque.y - 4 &&
        wy <= plaque.y + plaque.h + 4
      ) {
        return { kind: 'building', id: b.id };
      }
      const box = b._lastBox;
      const topExtra = b.labelPlacement === 'bottom' ? 10 : 36;
      const bottomExtra = b.id === 'treasury_hub' ? 54 : (b.labelPlacement === 'bottom' ? 38 : 12);
      const minX = box ? Math.min(box.x, b.x - b.w / 2) - 12 : b.x - b.w / 2 - 14;
      const maxX = box ? Math.max(box.x + box.w, b.x + b.w / 2) + 12 : b.x + b.w / 2 + 14;
      const minY = box ? Math.min(box.y, b.y - b.h / 2) - topExtra : b.y - b.h / 2 - 28;
      const maxY = box ? Math.max(box.y + box.h, b.y + b.h / 2) + bottomExtra : b.y + b.h / 2 + 14;
      if (wx >= minX && wx <= maxX && wy >= minY && wy <= maxY) {
        return { kind: 'building', id: b.id };
      }
    }
    return null;
  }

  function bindCanvasEvents(canvas) {
    const getCanvasPos = (ev) => {
      const rect = canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    };

    const onPointerDown = (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      const pt = getCanvasPos(ev);
      state.pointer.down = true;
      state.pointer.dragging = false;
      state.pointer.startX = pt.x;
      state.pointer.startY = pt.y;
      state.pointer.lastX = pt.x;
      state.pointer.lastY = pt.y;
      if (canvas.setPointerCapture && ev.pointerId !== undefined) {
        try { canvas.setPointerCapture(ev.pointerId); } catch (_) {}
      }
    };

    const onPointerMove = (ev) => {
      const pt = getCanvasPos(ev);
      if (state.pointer.down) {
        const dx = pt.x - state.pointer.lastX;
        const dy = pt.y - state.pointer.lastY;
        const movedTotal = Math.hypot(pt.x - state.pointer.startX, pt.y - state.pointer.startY);
        if (movedTotal > 5) {
          state.pointer.dragging = true;
          canvas.classList.add('is-dragging');
          canvas.classList.remove('is-hovering');
        }
        if (state.pointer.dragging) {
          const clamped = clampCameraState(
            state.cam.tx - dx / state.cam.zoom,
            state.cam.ty - dy / state.cam.zoom,
            state.cam.tzoom
          );
          state.cam.tx = clamped.x;
          state.cam.ty = clamped.y;
          state.cam.x = clamped.x;
          state.cam.y = clamped.y;
          state.cam.userControlled = clamped.zoom > clamped.minZoom + 0.005;
        }
        state.pointer.lastX = pt.x;
        state.pointer.lastY = pt.y;
        return;
      }

      const w = screenToWorld(pt.x, pt.y);
      state.pointer.worldX = w.x;
      state.pointer.worldY = w.y;
      const hit = hitTestWorld(w.x, w.y);
      const prevHoveredBldg = state.pointer.hoveredBuildingId;
      state.pointer.hoveredActorId = hit?.kind === 'actor' ? hit.id : null;
      state.pointer.hoveredBuildingId = hit?.kind === 'building' ? hit.id : null;
      if (state.pointer.hoveredBuildingId === 'treasury_hub' && prevHoveredBldg !== 'treasury_hub') {
        triggerTreasuryBounce(1.06, 7);
      }
      canvas.classList.toggle('is-hovering', Boolean(hit));
    };

    const onPointerUp = (ev) => {
      if (!state.pointer.down) return;
      const wasDragging = state.pointer.dragging;
      state.pointer.down = false;
      state.pointer.dragging = false;
      canvas.classList.remove('is-dragging');
      if (canvas.releasePointerCapture && ev.pointerId !== undefined) {
        try { canvas.releasePointerCapture(ev.pointerId); } catch (_) {}
      }
      if (!wasDragging) {
        const pt = getCanvasPos(ev);
        const w = screenToWorld(pt.x, pt.y);
        const hit = hitTestWorld(w.x, w.y);
        if (hit?.kind === 'actor') {
          state.selectedActorId = hit.id;
          openCharDialog(hit.id);
        } else if (hit?.kind === 'building') {
          if (hit.id === 'treasury_hub') triggerTreasuryBounce(1.18, 9);
          openBuildingDialog(hit.id);
        } else {
          state.selectedActorId = null;
        }
      }
    };

    const onWheel = (ev) => {
      ev.preventDefault();
      const pt = getCanvasPos(ev);
      const rawBefore = screenToWorld(pt.x, pt.y);
      const minZ = computeFitZoom();
      const factor = ev.deltaY < 0 ? 1.15 : 1 / 1.15;
      const nextZoom = Math.max(minZ, Math.min(2.4, state.cam.tzoom * factor));

      // Clamp zoom anchor strictly inside playable island — NEVER zoom into empty black void!
      const inIsland =
        rawBefore.x >= ISLAND_LEFT + 20 &&
        rawBefore.x <= ISLAND_RIGHT - 20 &&
        rawBefore.y >= ISLAND_TOP + 20 &&
        rawBefore.y <= ISLAND_BOTTOM - 20;

      let anchorX = Math.max(ISLAND_LEFT + 60, Math.min(ISLAND_RIGHT - 60, rawBefore.x));
      let anchorY = Math.max(ISLAND_TOP + 60, Math.min(ISLAND_BOTTOM - 60, rawBefore.y));

      if (!inIsland) {
        const centerX = (ISLAND_LEFT + ISLAND_RIGHT) / 2;
        const centerY = (ISLAND_TOP + ISLAND_BOTTOM) / 2;
        anchorX = anchorX * 0.72 + centerX * 0.28;
        anchorY = anchorY * 0.72 + centerY * 0.28;
      }

      const targetScreenX = inIsland ? pt.x : state.viewW / 2;
      const targetScreenY = inIsland ? pt.y : state.viewH / 2;
      const rawTx = anchorX - (targetScreenX - state.viewW / 2) / nextZoom;
      const rawTy = anchorY - (targetScreenY - state.viewH / 2) / nextZoom;

      const clamped = clampCameraState(rawTx, rawTy, nextZoom);
      state.cam.tx = clamped.x;
      state.cam.ty = clamped.y;
      state.cam.tzoom = clamped.zoom;
      state.cam.userControlled = clamped.zoom > minZ + 0.005;
    };

    const onDblClick = (ev) => {
      const pt = getCanvasPos(ev);
      const w = screenToWorld(pt.x, pt.y);
      if (!hitTestWorld(w.x, w.y)) {
        state.farmOnlyFocus = false;
        fitCamera(false);
        updateProfiles(state.profiles);
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDblClick);

    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('dblclick', onDblClick);
    };
  }

  // ==========================================================================
  // 13. Floating HUD & Interactive Dialogs (#camp-char-dialog / #camp-building-dialog)
  // ==========================================================================
  function buildHudTopInnerHtml() {
    const pills = ZONE_ORDER.map((zId) => {
      const z = ZONES[zId];
      return `<button type="button" class="camp-zone-pill zone-${zId}" data-zone="${zId}" title="ไปยังโซน ${escapeHtml(z.title)}">
        <span>${z.icon} ${escapeHtml(z.label)}</span>
        <span class="camp-zone-count" data-zone-count="${zId}">0</span>
      </button>`;
    }).join('');

    return `
      <div class="camp-zone-pills">${pills}</div>
      <div class="camp-cam-controls">
        <button type="button" class="camp-cam-btn" data-cam-action="fit" title="ดูแคมป์ทั้งหมด (Fit All)">Fit All</button>
        <button type="button" class="camp-cam-btn" data-cam-action="out" title="ซูมออก">−</button>
        <span class="camp-cam-zoom" data-camp-zoom>100%</span>
        <button type="button" class="camp-cam-btn" data-cam-action="in" title="ซูมเข้า">+</button>
      </div>
    `;
  }

  function buildHudBottomInnerHtml() {
    return `
      <div class="camp-hud-hint" data-camp-hint>
        <span data-camp-hint-text>ลากเพื่อเลื่อน · เลื่อนล้อเพื่อซูม · คลิกตัวละครหรือสิ่งปลูกสร้าง</span>
        <button type="button" class="camp-hud-toggle-hint" data-toggle-hint title="ซ่อน/แสดงคำแนะนำ">✕</button>
      </div>
      <div class="camp-hud-summary" data-camp-summary></div>
    `;
  }

  function highlightActiveZonePill(zoneId) {
    if (!state.hudTopEl) return;
    const pills = state.hudTopEl.querySelectorAll('.camp-zone-pill');
    for (let i = 0; i < pills.length; i++) {
      const match = pills[i].getAttribute('data-zone') === zoneId;
      pills[i].classList.toggle('is-active', match);
      pills[i].classList.toggle('active', match);
    }
  }

  function updateZoomReadout() {
    if (!state.hudTopEl) return;
    const el = state.hudTopEl.querySelector('[data-camp-zoom]');
    if (!el) return;
    const pct = Math.round((state.cam.zoom || 1) * 100);
    if (el._lastPct !== pct) {
      el._lastPct = pct;
      el.textContent = `${pct}%`;
    }
  }

  function updateHudCounters() {
    if (!state.hudTopEl) return;
    for (let i = 0; i < ZONE_ORDER.length; i++) {
      const zId = ZONE_ORDER[i];
      const count = state.zoneCounts[zId] || 0;
      const badge = state.hudTopEl.querySelector(`[data-zone-count="${zId}"]`);
      if (badge) badge.textContent = String(count);
      const pill = state.hudTopEl.querySelector(`.camp-zone-pill[data-zone="${zId}"]`);
      if (pill) {
        const isAlert =
          (zId === 'pond' && state.pondProblemCount > 0) ||
          (zId === 'jail' && count > 0);
        pill.classList.toggle('has-alert', isAlert);
      }
    }

    const summaryEl = state.hudBottomEl?.querySelector('[data-camp-summary]');
    if (summaryEl) {
      let online = 0;
      let totalGph = 0;
      let totalZeny = 0;
      for (let i = 0; i < state.profiles.length; i++) {
        const p = state.profiles[i];
        if (p?.isRunning) online++;
        totalGph += getProfileGph(p);
        totalZeny += getProfileZeny(p);
      }
      summaryEl.innerHTML = `ออนไลน์ <b>${online}/${state.profiles.length}</b> · รวม <b>${escapeHtml(formatCompactZeny(totalZeny, false))} z</b>${totalGph > 0 ? ` · <b>+${escapeHtml(formatCompactZeny(totalGph, false))}/ชม.</b>` : ''}`;
    }
  }

  function closeOpenDialog(immediate) {
    if (!state.modalHostEl) return;
    const backdrop = state.modalHostEl.querySelector('.camp-modal-backdrop');
    state.openDialog = null;
    if (!backdrop) return;
    if (immediate || state.reducedMotion) {
      state.modalHostEl.innerHTML = '';
      return;
    }
    backdrop.classList.add('is-closing');
    setTimeout(() => {
      if (!state.openDialog && state.modalHostEl) {
        state.modalHostEl.innerHTML = '';
      }
    }, 170);
  }

  function renderCharDialogInnerHtml(p) {
    const st = p.isRunning ? p.liveState : null;
    const zone = classifyProfileZone(p);
    const zInfo = ZONES[zone] || ZONES.farm;
    const avatarUrl = getProfileAvatarUrl(p);
    const charName = st?.charName || p.lastCharName || 'ยังไม่ได้เข้าตัวละคร';
    const charClass = st?.charClass || p.lastCharClass || p.charClass || 'Adventurer';
    const baseLv = st?.baseLv || '';
    const jobLv = st?.jobLv || '-';
    const srvInfo =
      typeof global.resolveProfileServerInfo === 'function'
        ? global.resolveProfileServerInfo(p)
        : null;
    const serverLabel = srvInfo?.shortLabel || srvInfo?.label || st?.serverName || p.serverName || '-';
    const mapLabel = String(st?.map || st?.mapName || p.targetMap || '-');
    // Deduplicate channel if mapLabel already includes "CH X"
    const hasChInMap = /\bch\.?\s*\d+/i.test(mapLabel);
    const chLabel = st?.channel && !hasChInMap ? `CH ${st.channel}` : '';

    const hp = Number(st?.hp || 0);
    const hpMax = Number(st?.hpMax || st?.maxHp || 0);
    const hpPct = hpMax > 0 ? Math.max(0, Math.min(100, Math.round((hp / hpMax) * 100))) : 0;
    const hpTone = hpPct < 30 ? ' is-low' : hpPct < 60 ? ' is-mid' : '';
    const sp = Number(st?.sp || 0);
    const spMax = Number(st?.spMax || st?.maxSp || 0);
    const spPct = spMax > 0 ? Math.max(0, Math.min(100, Math.round((sp / spMax) * 100))) : 0;

    const zeny = getProfileZeny(p);
    const vaultZeny = getProfileVaultZeny(p);
    const gph = getProfileGph(p);
    const weight = st?.weight || '-';
    const marketSlots = st?.cmarketSummary
      ? `${st.cmarketSummary.openSlotCount || 0}/${st.cmarketSummary.maxSlots || 0}`
      : '-';

    const statusLine = String(
      p.isBanned
        ? `⛔ บัญชีถูกระงับ${p.banReason ? ': ' + p.banReason : ''}`
        : p.isIpDeviceBlocked
          ? '⛔ ติดล็อก IP / อุปกรณ์'
          : p.isJailed
            ? `🔒 อยู่ในคุก (${p.jailedMap || 'Jail'})`
            : p.trashState?.marked
              ? `💀 แจ้งเตือนตายถี่ (${p.trashState.deathCount || 0}/${p.trashState.threshold || 0})`
              : p.renewState?.active || p.renewState?.celebrating
                ? `🕊️ กำลัง Renew: ${p.renewState.statusText || p.renewState.planName || 'ดำเนินการ'}`
                : !p.isRunning
                  ? '💤 จอปิดอยู่ (ออฟไลน์)'
                  : st?.humanCheck?.active
                    ? `🤖 ติด HumanCheck: ${st.humanCheck.prompt || 'กรุณาตอบคำถาม'}`
                    : st?.screenPhase && st.screenPhase !== 'in_game'
                      ? `⏳ ${st.screenPhaseLabel || st.screenPhase}${st.screenDetail ? ' · ' + st.screenDetail : ''}`
                      : st?.botStatus || (st?.isBotRunning ? '⚔️ บอทกำลังทำงาน' : '🔥 บอทหยุดพัก')
    ).trim();

    // Avoid duplicating leading icon (e.g. "⚔️ ⚔️ Plan...")
    const startsWithSymbol = /^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}]/u.test(statusLine);
    const statusPillText = startsWithSymbol ? statusLine : `${zInfo.icon} ${statusLine}`;

    const ringClass =
      zone === 'jail' || st?.humanCheck?.active
        ? ' is-alert'
        : zone === 'renew'
          ? ' is-renew'
          : !p.isRunning
            ? ' is-offline'
            : '';

    const pillClass =
      zone === 'jail' || st?.humanCheck?.active
        ? ' is-danger'
        : zone === 'pond'
          ? ' is-warn'
          : ` zone-${zone}`;

    let hcHtml = '';
    if (st?.humanCheck?.active && Array.isArray(st.humanCheck.options) && st.humanCheck.options.length > 0) {
      const optsHtml = st.humanCheck.options
        .map(
          (opt, idx) =>
            `<button type="button" class="camp-act-btn is-danger is-sm" data-char-action="hc" data-hc-idx="${idx}">${escapeHtml(String(opt))}</button>`
        )
        .join('');
      hcHtml = `
        <div class="camp-humancheck-box">
          <div class="camp-humancheck-title">🤖 ตอบคำถาม HumanCheck ทันที: ${escapeHtml(st.humanCheck.prompt || '')}</div>
          <div class="camp-humancheck-options">${optsHtml}</div>
        </div>
      `;
    }

    const isBotRunning = Boolean(p.isRunning && st?.isBotRunning);
    const isRenewing = Boolean(p.renewState?.active || p.renewState?.celebrating);
    const clearBtns = [];
    if (p.isJailed) {
      clearBtns.push(`<button type="button" class="camp-act-btn is-warn" data-char-action="clear-jail">✓ ล้างสถานะคุก</button>`);
    }
    if (p.isBanned || p.isIpDeviceBlocked) {
      clearBtns.push(`<button type="button" class="camp-act-btn is-warn" data-char-action="clear-ban">✓ ล้างสถานะแบน</button>`);
    }
    if (p.trashState?.marked) {
      clearBtns.push(`<button type="button" class="camp-act-btn is-warn" data-char-action="clear-trash">✓ ล้างป้ายตายถี่</button>`);
    }

    return `
      <div class="camp-dialog-header">
        <div class="camp-dialog-title-wrap">
          <div class="camp-portrait-ring${ringClass}">
            ${avatarUrl ? `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(charName)}" class="camp-char-portrait" />` : `<span class="camp-char-portrait" style="display:flex;align-items:center;justify-content:center;font-size:22px;">${zInfo.icon}</span>`}
            ${baseLv ? `<span class="camp-char-lv-badge">Lv.${escapeHtml(baseLv)}</span>` : ''}
          </div>
          <div style="min-width:0;flex:1;">
            <h3 class="camp-dialog-title">${escapeHtml(p.name || p.id)} · ${escapeHtml(charName)}</h3>
            <div class="camp-dialog-subtitle">${escapeHtml(charClass)} · JLv.${escapeHtml(jobLv)} · ${escapeHtml(serverLabel)} · ${escapeHtml(mapLabel)}${chLabel ? ' · ' + escapeHtml(chLabel) : ''}</div>
          </div>
        </div>
        <button type="button" class="camp-dialog-close" data-close-dialog aria-label="ปิด">✕</button>
      </div>

      <div class="camp-dialog-body">
        <div>
          <span class="camp-status-pill${pillClass}">${escapeHtml(statusPillText)}</span>
        </div>

        ${hcHtml}

        <div class="camp-bars">
          <div class="camp-bar-row">
            <div class="camp-bar-head"><span>HP</span><span class="camp-bar-val">${hpMax > 0 ? `${formatFullNumber(hp)} / ${formatFullNumber(hpMax)} (${hpPct}%)` : '-'}</span></div>
            <div class="camp-bar-track"><div class="camp-bar-fill is-hp${hpTone}" style="width:${hpPct}%;"></div></div>
          </div>
          <div class="camp-bar-row">
            <div class="camp-bar-head"><span>SP</span><span class="camp-bar-val">${spMax > 0 ? `${formatFullNumber(sp)} / ${formatFullNumber(spMax)} (${spPct}%)` : '-'}</span></div>
            <div class="camp-bar-track"><div class="camp-bar-fill is-sp" style="width:${spPct}%;"></div></div>
          </div>
        </div>

        <div class="camp-stat-grid">
          <div class="camp-stat-cell">
            <div class="camp-stat-label">Zeny ติดตัว</div>
            <div class="camp-stat-val is-gold">${formatFullNumber(zeny)} z</div>
          </div>
          <div class="camp-stat-cell">
            <div class="camp-stat-label">คลังลุงโกโก้</div>
            <div class="camp-stat-val is-sky">${formatFullNumber(vaultZeny)} z</div>
          </div>
          <div class="camp-stat-cell">
            <div class="camp-stat-label">รายได้ / ชม.</div>
            <div class="camp-stat-val is-ok">${gph > 0 ? `+${formatCompactZeny(gph, false)}/ชม.` : '-'}</div>
          </div>
          <div class="camp-stat-cell">
            <div class="camp-stat-label">น้ำหนักกระเป๋า</div>
            <div class="camp-stat-val">${escapeHtml(String(weight))}</div>
          </div>
          <div class="camp-stat-cell">
            <div class="camp-stat-label">ช่องตลาดกลาง</div>
            <div class="camp-stat-val">${escapeHtml(marketSlots)}</div>
          </div>
          <div class="camp-stat-cell">
            <div class="camp-stat-label">โซนปัจจุบัน</div>
            <div class="camp-stat-val">${zInfo.icon} ${escapeHtml(zInfo.label)}</div>
          </div>
        </div>

        <div class="camp-action-grid">
          <button type="button" class="camp-act-btn ${isBotRunning ? 'is-warn' : 'is-success'}" data-char-action="toggle-bot" ${!p.isRunning ? 'disabled' : ''}>
            ${isBotRunning ? '⏹ หยุดบอท' : '▶ เริ่มบอท'}
          </button>
          <button type="button" class="camp-act-btn ${p.isRunning ? 'is-danger' : 'is-primary'}" data-char-action="toggle-client">
            ${p.isRunning ? '⛔ ปิดจอ' : '🚀 เปิดจอ'}
          </button>
          <button type="button" class="camp-act-btn" data-char-action="focus" ${!p.isRunning ? 'disabled' : ''}>🎯 โฟกัสจอ</button>
          <button type="button" class="camp-act-btn" data-char-action="reload" ${!p.isRunning ? 'disabled' : ''}>🔄 รีเฟรช</button>
          <button type="button" class="camp-act-btn" data-char-action="hud" ${!p.isRunning ? 'disabled' : ''}>🧭 เมนู HUD</button>
          <button type="button" class="camp-act-btn" data-char-action="plan">📋 Plan</button>
          <button type="button" class="camp-act-btn ${isRenewing ? 'is-warn' : 'is-gold'}" data-char-action="renew">
            ${isRenewing ? '❌ ยกเลิก Renew' : '🕊️ Renew'}
          </button>
          <button type="button" class="camp-act-btn" data-char-action="bag">🎒 กระเป๋า</button>
          <button type="button" class="camp-act-btn ${clearBtns.length === 0 ? 'is-full' : ''}" data-char-action="market">🏪 ตลาด</button>
          ${clearBtns.join('')}
        </div>
      </div>
    `;
  }

  function renderCharDialogHtml(p) {
    return `
      <div class="camp-modal-backdrop" data-close-backdrop>
        <div id="camp-char-dialog" class="camp-char-dialog" role="dialog" aria-modal="true" data-profile-id="${escapeHtml(p.id)}">
          ${renderCharDialogInnerHtml(p)}
        </div>
      </div>
    `;
  }

  function renderBuildingDialogInnerHtml(b) {
    const members = state.profiles.filter((p) => classifyProfileZone(p) === b.zone);
    let summaryHtml = '';
    let primaryActionsHtml = '';
    let listHtml = '';

    if (b.id === 'farm_board') {
      let totalGph = 0;
      let totalZeny = 0;
      for (let i = 0; i < members.length; i++) {
        totalGph += getProfileGph(members[i]);
        totalZeny += getProfileZeny(members[i]);
      }
      summaryHtml = `
        <div class="camp-building-summary">
          <div class="camp-stat-cell"><div class="camp-stat-label">ตัวกำลังฟาร์ม</div><div class="camp-stat-val is-ok">${members.length} จอ</div></div>
          <div class="camp-stat-cell"><div class="camp-stat-label">รายได้รวม / ชม.</div><div class="camp-stat-val is-gold">+${formatCompactZeny(totalGph, false)}/ชม.</div></div>
          <div class="camp-stat-cell"><div class="camp-stat-label">Zeny ในลานฟาร์ม</div><div class="camp-stat-val is-sky">${formatCompactZeny(totalZeny, false)} z</div></div>
        </div>
      `;
      primaryActionsHtml = `
        <button type="button" class="camp-act-btn is-success" data-bldg-action="start-all-bots">▶ เริ่มบอททุกจอ</button>
        <button type="button" class="camp-act-btn is-warn" data-bldg-action="stop-all-bots">⏹ หยุดบอททุกจอ</button>
        <button type="button" class="camp-act-btn ${state.farmOnlyFocus ? 'is-primary' : ''}" data-bldg-action="focus-farm-only">🎯 ${state.farmOnlyFocus ? 'แสดงทุกโซนปกติ' : 'โฟกัสเฉพาะตัวฟาร์ม'}</button>
      `;
      listHtml = buildCompactProfileRows(members, (p) => {
        const g = getProfileGph(p);
        return `Lv.${p.liveState?.baseLv || '-'} · ${p.liveState?.map || '-'} ${g > 0 ? `· +${formatCompactZeny(g, false)}/ชม.` : ''}`;
      });
    } else if (b.id === 'market_stall') {
      let openListings = 0;
      let maxListings = 0;
      const listingProfiles = [];
      for (let i = 0; i < state.profiles.length; i++) {
        const p = state.profiles[i];
        const cm = p.liveState?.cmarketSummary;
        if (cm && Number(cm.openSlotCount || 0) > 0) {
          openListings += Number(cm.openSlotCount || 0);
          maxListings += Number(cm.maxSlots || 0);
          listingProfiles.push(p);
        }
      }
      summaryHtml = `
        <div class="camp-building-summary">
          <div class="camp-stat-cell"><div class="camp-stat-label">กำลังตั้งขายในตลาด</div><div class="camp-stat-val is-gold">${openListings}${maxListings > 0 ? '/' + maxListings : ''} ช่อง</div></div>
          <div class="camp-stat-cell"><div class="camp-stat-label">ตัวอยู่ในโซนตลาด</div><div class="camp-stat-val is-sky">${members.length} จอ</div></div>
        </div>
      `;
      primaryActionsHtml = `
        <button type="button" class="camp-act-btn is-primary" data-bldg-action="open-market-tab">🏪 เปิดหน้าตลาดกลาง</button>
        <button type="button" class="camp-act-btn is-gold" data-bldg-action="open-cloud-market">☁️ เปิด Cloud Market</button>
      `;
      const showList = members.length > 0 ? members : listingProfiles;
      listHtml = buildCompactProfileRows(showList, (p) => {
        const cm = p.liveState?.cmarketSummary;
        return cm ? `ตั้งขาย ${cm.openSlotCount || 0}/${cm.maxSlots || 0} ช่อง · ${p.liveState?.botStatus || ''}` : (p.liveState?.botStatus || 'โซนตลาด');
      });
    } else if (b.id === 'coco_vault') {
      let totalVault = 0;
      let activeWithdraws = 0;
      for (let i = 0; i < state.profiles.length; i++) {
        totalVault += getProfileVaultZeny(state.profiles[i]);
        if (state.profiles[i]?.vaultWithdrawState?.active) activeWithdraws++;
      }
      const topVault = state.profiles
        .filter((p) => getProfileVaultZeny(p) > 0 || p.vaultWithdrawState?.active)
        .sort((a, b2) => getProfileVaultZeny(b2) - getProfileVaultZeny(a))
        .slice(0, 20);
      summaryHtml = `
        <div class="camp-building-summary">
          <div class="camp-stat-cell"><div class="camp-stat-label">Zeny ในคลังรวมทุกจอ</div><div class="camp-stat-val is-gold">${formatFullNumber(totalVault)} z</div></div>
          <div class="camp-stat-cell"><div class="camp-stat-label">กำลังดึงคลังอยู่</div><div class="camp-stat-val is-ok">${activeWithdraws} จอ</div></div>
        </div>
      `;
      primaryActionsHtml = `
        <button type="button" class="camp-act-btn is-gold" data-bldg-action="open-bulk-vault">💰 ดึงคลังหลายจอ</button>
        <button type="button" class="camp-act-btn is-primary" data-bldg-action="open-inventory-tab">🎒 เปิดกระเป๋ารวม</button>
      `;
      listHtml = buildCompactProfileRows(topVault, (p) => {
        const tag = p.vaultWithdrawState?.active ? '⚡ กำลังดึงคลัง · ' : '';
        return `${tag}คลัง ${formatFullNumber(getProfileVaultZeny(p))} z`;
      });
    } else if (b.id === 'renew_shrine') {
      summaryHtml = `
        <div class="camp-building-summary">
          <div class="camp-stat-cell"><div class="camp-stat-label">กำลังขึ้นบันไดสวรรค์ (Renew)</div><div class="camp-stat-val is-gold">${members.length} ตัว</div></div>
        </div>
      `;
      primaryActionsHtml = `
        <button type="button" class="camp-act-btn is-gold" data-bldg-action="open-bulk-renew">🕊️ เลือกตัวละครเพื่อ Renew (Bulk Renew)</button>
      `;
      listHtml = members.length
        ? members
            .map((p) => {
              const rs = p.renewState || {};
              return `
                <div class="camp-list-row">
                  <div class="camp-list-meta" data-inspect-id="${escapeHtml(p.id)}" style="cursor:pointer;">
                    <div class="camp-list-name">${escapeHtml(p.name)} · ${escapeHtml(p.liveState?.charName || p.lastCharName || '-')}</div>
                    <div class="camp-list-sub">🕊️ ${escapeHtml(rs.statusText || rs.planName || 'กำลัง Renew')}</div>
                  </div>
                  <div class="camp-list-actions">
                    <button type="button" class="camp-act-btn is-warn is-sm" data-row-action="cancel-renew" data-row-id="${escapeHtml(p.id)}">ยกเลิก</button>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="camp-list-empty">ยังไม่มีตัวละครกำลัง Renew ในขณะนี้ — กดปุ่มด้านบนเพื่อเลือกตัวละครได้เลย</div>`;
    } else if (b.id === 'campfire') {
      summaryHtml = `
        <div class="camp-building-summary">
          <div class="camp-stat-cell"><div class="camp-stat-label">ตัวออนไลน์ที่บอทหยุดพัก</div><div class="camp-stat-val is-gold">${members.length} จอ</div></div>
        </div>
      `;
      primaryActionsHtml = `
        <button type="button" class="camp-act-btn is-success" data-bldg-action="start-all-stopped">▶ เริ่มบอทที่หยุดอยู่ทั้งหมด (${members.length})</button>
      `;
      listHtml = members.length
        ? members
            .map((p) => {
              const over = Boolean(p.liveState?.postSellOverweightStop || p.postSellOverweightStop);
              return `
                <div class="camp-list-row">
                  <div class="camp-list-meta" data-inspect-id="${escapeHtml(p.id)}" style="cursor:pointer;">
                    <div class="camp-list-name">${escapeHtml(p.name)} · ${escapeHtml(p.liveState?.charName || p.lastCharName || '-')}</div>
                    <div class="camp-list-sub">${over ? '⚖️ หยุดเพราะน้ำหนักเกิน' : '💤 หยุดพักรอบกองไฟ'}</div>
                  </div>
                  <div class="camp-list-actions">
                    <button type="button" class="camp-act-btn is-success is-sm" data-row-action="start-bot" data-row-id="${escapeHtml(p.id)}">▶ เริ่ม</button>
                    <button type="button" class="camp-act-btn is-sm" data-row-action="focus" data-row-id="${escapeHtml(p.id)}">โฟกัส</button>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="camp-list-empty">ทุกจอที่ออนไลน์กำลังทำงานอยู่ ไม่มีตัวหยุดพักรอบกองไฟ</div>`;
    } else if (b.id === 'rescue_pond') {
      const problemList = members.filter((p) => p.isRunning || p.liveState?.humanCheck?.active);
      const offlineList = members.filter((p) => !p.isRunning && !p.liveState?.humanCheck?.active);
      summaryHtml = `
        <div class="camp-building-summary">
          <div class="camp-stat-cell"><div class="camp-stat-label">มีปัญหา / โหลด / Captcha</div><div class="camp-stat-val" style="color:#fca5a5;">${problemList.length} จอ</div></div>
          <div class="camp-stat-cell"><div class="camp-stat-label">จอปิดอยู่ (ออฟไลน์)</div><div class="camp-stat-val">${offlineList.length} จอ</div></div>
        </div>
      `;
      primaryActionsHtml = `
        <button type="button" class="camp-act-btn is-primary" data-bldg-action="refresh-all-problem">🔄 รีเฟรชจอมีปัญหาทั้งหมด (${problemList.length})</button>
      `;
      const ordered = problemList.concat(offlineList);
      listHtml = ordered.length
        ? ordered
            .map((p) => {
              const st = p.liveState;
              const reason = !p.isRunning
                ? '💤 ปิดจออยู่'
                : st?.humanCheck?.active
                  ? `🤖 Captcha: ${st.humanCheck.prompt || 'ต้องตอบคำถาม'}`
                  : `⏳ ${st?.screenPhaseLabel || st?.screenPhase || st?.error || 'กำลังโหลด/ค้าง'}`;
              return `
                <div class="camp-list-row">
                  <div class="camp-list-meta" data-inspect-id="${escapeHtml(p.id)}" style="cursor:pointer;">
                    <div class="camp-list-name">${escapeHtml(p.name)} · ${escapeHtml(st?.charName || p.lastCharName || '-')}</div>
                    <div class="camp-list-sub">${escapeHtml(reason)}</div>
                  </div>
                  <div class="camp-list-actions">
                    ${
                      p.isRunning
                        ? `<button type="button" class="camp-act-btn is-sm" data-row-action="focus" data-row-id="${escapeHtml(p.id)}">โฟกัส</button>
                           <button type="button" class="camp-act-btn is-warn is-sm" data-row-action="reload" data-row-id="${escapeHtml(p.id)}">รีเฟรช</button>`
                        : `<button type="button" class="camp-act-btn is-primary is-sm" data-row-action="launch" data-row-id="${escapeHtml(p.id)}">เปิดจอ</button>`
                    }
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="camp-list-empty">บ่อน้ำสงบดี ไม่มีจอค้างหรือออฟไลน์ในขณะนี้!</div>`;
    } else if (b.id === 'jail_cell') {
      summaryHtml = `
        <div class="camp-building-summary">
          <div class="camp-stat-cell"><div class="camp-stat-label">จอติดแจ้งเตือนหนัก / คุก / แบน</div><div class="camp-stat-val" style="color:#fca5a5;">${members.length} จอ</div></div>
        </div>
      `;
      listHtml = members.length
        ? members
            .map((p) => {
              const reason = p.isBanned
                ? `⛔ โดนแบน${p.banReason ? ': ' + p.banReason : ''}`
                : p.isIpDeviceBlocked
                  ? '⛔ ล็อก IP / เครื่อง'
                  : p.isJailed
                    ? `🔒 คุก (${p.jailedMap || 'Jail'})`
                    : `💀 ตายถี่ (${p.trashState?.deathCount || 0}/${p.trashState?.threshold || 0})`;
              return `
                <div class="camp-list-row">
                  <div class="camp-list-meta" data-inspect-id="${escapeHtml(p.id)}" style="cursor:pointer;">
                    <div class="camp-list-name">${escapeHtml(p.name)} · ${escapeHtml(p.liveState?.charName || p.lastCharName || '-')}</div>
                    <div class="camp-list-sub">${escapeHtml(reason)}</div>
                  </div>
                  <div class="camp-list-actions">
                    <button type="button" class="camp-act-btn is-gold is-sm" data-row-action="renew" data-row-id="${escapeHtml(p.id)}">Renew</button>
                    <button type="button" class="camp-act-btn is-warn is-sm" data-row-action="clear-alert" data-row-id="${escapeHtml(p.id)}">ล้างป้าย</button>
                    <button type="button" class="camp-act-btn is-sm" data-row-action="focus" data-row-id="${escapeHtml(p.id)}">โฟกัส</button>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="camp-list-empty">ไม่มีจอติดคุก แบน หรือแจ้งเตือนตายถี่ในขณะนี้</div>`;
    } else if (b.id === 'treasury_hub') {
      const summary = summarizeZenyByServer(state.profiles);
      state.treasury.summary = summary;
      summaryHtml = `
        <div class="camp-building-summary camp-treasury-kpis">
          <div class="camp-stat-cell"><div class="camp-stat-label">ยอดเงินรวมทั้งหมด</div><div class="camp-stat-val is-gold">${formatCompactZeny(summary.grandTotalZeny, false)} z</div></div>
          <div class="camp-stat-cell"><div class="camp-stat-label">ติดตัว</div><div class="camp-stat-val">${formatCompactZeny(summary.grandHandZeny, false)} z</div></div>
          <div class="camp-stat-cell"><div class="camp-stat-label">คลังร่วม</div><div class="camp-stat-val is-sky">${formatCompactZeny(summary.grandVaultZeny, false)} z</div></div>
          <div class="camp-stat-cell"><div class="camp-stat-label">รายได้ / ชม.</div><div class="camp-stat-val is-ok">${summary.grandGph > 0 ? `+${formatCompactZeny(summary.grandGph, false)}/ชม.` : '-'}</div></div>
        </div>
      `;
      primaryActionsHtml = `
        <button type="button" class="camp-act-btn is-gold" data-bldg-action="open-zeny-tab">💰 เปิดระบบรวมเงิน</button>
        <button type="button" class="camp-act-btn is-primary" data-bldg-action="open-stealth-zeny-tab">🛡️ เปิด Newรวมเงิน</button>
        <button type="button" class="camp-act-btn" data-bldg-action="open-market-tab">🏪 เปิดตลาดกลาง</button>
      `;
      listHtml = summary.servers.length
        ? summary.servers
            .map((srv) => {
              const sharePct =
                summary.grandTotalZeny > 0
                  ? Math.max(0, Math.min(100, Math.round((srv.totalZeny / summary.grandTotalZeny) * 100)))
                  : 0;
              return `
                <div class="camp-treasury-srv-card">
                  <div class="camp-treasury-srv-head">
                    <div class="camp-treasury-srv-title">
                      <span class="camp-treasury-srv-code">${escapeHtml(srv.shortLabel || srv.code)}</span>
                      <span class="camp-treasury-srv-name">${escapeHtml(srv.label)}</span>
                    </div>
                    <div class="camp-treasury-srv-total">${formatFullNumber(srv.totalZeny)} z</div>
                  </div>
                  <div class="camp-treasury-srv-meta">
                    <span>🤖 ออนไลน์ <b>${srv.onlineCount}/${srv.count}</b> จอ</span>
                    <span>ติดตัว <b>${formatCompactZeny(srv.handZeny, false)} z</b></span>
                    <span>คลัง <b>${formatCompactZeny(srv.vaultZeny, false)} z</b></span>
                    <span class="is-gph">${srv.gph > 0 ? `+${formatCompactZeny(srv.gph, false)}/ชม.` : '0/ชม.'}</span>
                  </div>
                  <div class="camp-treasury-srv-bar">
                    <div class="camp-treasury-srv-fill" style="width:${sharePct}%;"></div>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="camp-list-empty">ยังไม่มีข้อมูลยอดเงินในเซิร์ฟเวอร์ใดๆ</div>`;
    }

    const dialogSubtitle =
      b.id === 'treasury_hub'
        ? 'ศูนย์รวมยอดเงินทุกเซิร์ฟเวอร์ (ติดตัว + คลังร่วม) อัปเดตเรียลไทม์'
        : (ZONES[b.zone]?.title || '');

    return `
      <div class="camp-dialog-header">
        <div class="camp-dialog-title-wrap">
          <span style="font-size:24px;line-height:1;">${b.icon}</span>
          <div style="min-width:0;flex:1;">
            <h3 class="camp-dialog-title">${escapeHtml(b.label)}</h3>
            <div class="camp-dialog-subtitle">${escapeHtml(dialogSubtitle)}</div>
          </div>
        </div>
        <button type="button" class="camp-dialog-close" data-close-dialog aria-label="ปิด">✕</button>
      </div>

      <div class="camp-dialog-body">
        ${summaryHtml}
        ${primaryActionsHtml ? `<div class="camp-building-cta-row">${primaryActionsHtml}</div>` : ''}
        <div class="camp-building-list">${listHtml}</div>
      </div>
    `;
  }

  function renderBuildingDialogHtml(buildingId) {
    const b = BUILDINGS.find((x) => x.id === buildingId);
    if (!b) return '';
    return `
      <div class="camp-modal-backdrop" data-close-backdrop>
        <div id="camp-building-dialog" class="camp-building-dialog" role="dialog" aria-modal="true" data-building-id="${escapeHtml(b.id)}">
          ${renderBuildingDialogInnerHtml(b)}
        </div>
      </div>
    `;
  }

  function buildCompactProfileRows(list, subFn) {
    if (!list || list.length === 0) {
      return `<div class="camp-list-empty">ยังไม่มีตัวละครในโซนนี้</div>`;
    }
    return list
      .slice(0, 35)
      .map(
        (p) => `
          <div class="camp-list-row">
            <div class="camp-list-meta" data-inspect-id="${escapeHtml(p.id)}" style="cursor:pointer;">
              <div class="camp-list-name">${escapeHtml(p.name)} · ${escapeHtml(p.liveState?.charName || p.lastCharName || '-')}</div>
              <div class="camp-list-sub">${escapeHtml(subFn(p))}</div>
            </div>
            <div class="camp-list-actions">
              <button type="button" class="camp-act-btn is-sm" data-inspect-id="${escapeHtml(p.id)}">จัดการ</button>
            </div>
          </div>
        `
      )
      .join('');
  }

  function openCharDialog(profileId) {
    const p = state.profilesById.get(String(profileId));
    if (!p || !state.modalHostEl) return;
    state.openDialog = { type: 'char', id: String(profileId) };
    state.modalHostEl.innerHTML = renderCharDialogHtml(p);
  }

  function openBuildingDialog(buildingId) {
    if (!state.modalHostEl) return;
    state.openDialog = { type: 'building', id: String(buildingId) };
    state.modalHostEl.innerHTML = renderBuildingDialogHtml(buildingId);
  }

  function refreshOpenDialogLive() {
    if (!state.openDialog || !state.modalHostEl) return;
    const prevList = state.modalHostEl.querySelector('.camp-building-list');
    const prevScroll = prevList ? prevList.scrollTop : 0;

    if (state.openDialog.type === 'char') {
      const p = state.profilesById.get(state.openDialog.id);
      if (!p) {
        closeOpenDialog(true);
        return;
      }
      // Update existing dialog innerHTML in-place so .camp-modal-backdrop stays mounted (zero @starting-style blink!)
      const existingDlg = state.modalHostEl.querySelector('#camp-char-dialog');
      if (existingDlg) {
        existingDlg.innerHTML = renderCharDialogInnerHtml(p);
      } else {
        state.modalHostEl.innerHTML = renderCharDialogHtml(p);
      }
    } else if (state.openDialog.type === 'building') {
      const b = BUILDINGS.find((x) => x.id === state.openDialog.id);
      if (!b) {
        closeOpenDialog(true);
        return;
      }
      const existingDlg = state.modalHostEl.querySelector('#camp-building-dialog');
      if (existingDlg) {
        existingDlg.innerHTML = renderBuildingDialogInnerHtml(b);
      } else {
        state.modalHostEl.innerHTML = renderBuildingDialogHtml(state.openDialog.id);
      }
      const nextList = state.modalHostEl.querySelector('.camp-building-list');
      if (nextList && prevScroll > 0) nextList.scrollTop = prevScroll;
    }
  }

  let modalDownOnBackdrop = false;
  let modalDownX = 0;
  let modalDownY = 0;

  function handleModalPointerDown(ev) {
    const target = ev && ev.target;
    modalDownOnBackdrop = Boolean(target && target.hasAttribute?.('data-close-backdrop'));
    modalDownX = Number(ev && ev.clientX) || 0;
    modalDownY = Number(ev && ev.clientY) || 0;
  }

  function handleModalClick(ev) {
    const target = ev.target;
    const startedOnBackdrop = modalDownOnBackdrop;
    const dist = Math.hypot((Number(ev && ev.clientX) || 0) - modalDownX, (Number(ev && ev.clientY) || 0) - modalDownY);
    modalDownOnBackdrop = false;
    if (!target) return;

    if (target.closest?.('[data-close-dialog]')) {
      closeOpenDialog(false);
      return;
    }
    if (target.hasAttribute?.('data-close-backdrop')) {
      if (startedOnBackdrop && dist <= 6) {
        closeOpenDialog(false);
      }
      return;
    }

    const inspectBtn = target.closest?.('[data-inspect-id]');
    if (inspectBtn) {
      const id = inspectBtn.getAttribute('data-inspect-id');
      focusProfile(id);
      openCharDialog(id);
      return;
    }

    const charBtn = target.closest?.('[data-char-action]');
    if (charBtn && state.openDialog?.type === 'char') {
      const id = state.openDialog.id;
      const p = state.profilesById.get(id);
      if (!p) return;
      const act = charBtn.getAttribute('data-char-action');
      if (act === 'toggle-bot') {
        const nextRun = !(p.isRunning && p.liveState?.isBotRunning);
        global.toggleBotExecution?.(id, nextRun, charBtn);
      } else if (act === 'toggle-client') {
        if (p.isRunning) global.stopClient?.(id);
        else global.launchClient?.(id);
      } else if (act === 'focus') {
        global.focusClientWindow?.(id, charBtn);
      } else if (act === 'reload') {
        global.reloadClientPage?.(id, ev, charBtn);
      } else if (act === 'hud') {
        closeOpenDialog(true);
        global.openWebBotHUD?.(id);
      } else if (act === 'plan') {
        closeOpenDialog(true);
        if (typeof global.openClientQuickPlanPicker === 'function') global.openClientQuickPlanPicker(id);
        else global.openScriptPlanModal?.(id);
      } else if (act === 'renew') {
        if (p.renewState?.active || p.renewState?.celebrating) {
          global.cancelProfileRenew?.(id, ev);
        } else {
          closeOpenDialog(true);
          global.openProfileRenewModal?.(id, ev);
        }
      } else if (act === 'bag') {
        closeOpenDialog(true);
        global.openNightcampCharacterModal?.(id, 'bag', 'autosell');
      } else if (act === 'market') {
        closeOpenDialog(true);
        global.openNightcampCharacterModal?.(id, 'market', 'sell');
      } else if (act === 'hc') {
        const idx = Number(charBtn.getAttribute('data-hc-idx'));
        global.answerHumanCheckQuick?.(id, idx);
      } else if (act === 'clear-jail') {
        global.clearProfileJail?.(id, ev);
      } else if (act === 'clear-ban') {
        global.clearProfileBan?.(id, ev);
      } else if (act === 'clear-trash') {
        global.dismissProfileTrash?.(id, ev);
      }
      return;
    }

    const bldgBtn = target.closest?.('[data-bldg-action]');
    if (bldgBtn) {
      const act = bldgBtn.getAttribute('data-bldg-action');
      if (act === 'start-all-bots') {
        if (typeof global.setBotOnAllClients === 'function') global.setBotOnAllClients(true, bldgBtn);
        else document.getElementById('btn-start-bot-all')?.click();
      } else if (act === 'stop-all-bots') {
        if (typeof global.setBotOnAllClients === 'function') global.setBotOnAllClients(false, bldgBtn);
        else document.getElementById('btn-stop-bot-all')?.click();
      } else if (act === 'focus-farm-only') {
        state.farmOnlyFocus = !state.farmOnlyFocus;
        closeOpenDialog(true);
        if (state.farmOnlyFocus) jumpToZone('farm');
        else fitCamera(false);
        updateProfiles(state.profiles);
      } else if (act === 'open-market-tab') {
        closeOpenDialog(true);
        global.switchMainTab?.('market');
      } else if (act === 'open-zeny-tab') {
        closeOpenDialog(true);
        global.switchMainTab?.('zeny');
      } else if (act === 'open-stealth-zeny-tab') {
        closeOpenDialog(true);
        global.switchMainTab?.('stealth-zeny');
      } else if (act === 'open-cloud-market') {
        closeOpenDialog(true);
        global.switchMainTab?.('cloud-market');
      } else if (act === 'open-inventory-tab') {
        closeOpenDialog(true);
        global.switchMainTab?.('inventory');
      } else if (act === 'open-bulk-vault') {
        closeOpenDialog(true);
        if (typeof global.GlobalInventory?.openBulkVaultDialog === 'function') {
          global.GlobalInventory.openBulkVaultDialog();
        } else {
          global.switchMainTab?.('inventory');
          setTimeout(() => document.getElementById('gi-btn-bulk-vault')?.click(), 120);
        }
      } else if (act === 'open-bulk-renew') {
        closeOpenDialog(true);
        if (typeof global.openBulkRenewModal === 'function') global.openBulkRenewModal();
        else document.getElementById('btn-bulk-renew')?.click();
      } else if (act === 'start-all-stopped') {
        global.startAllStoppedBots?.(ev);
      } else if (act === 'refresh-all-problem') {
        global.refreshAllProblemScreens?.(ev, bldgBtn);
      }
      return;
    }

    const rowBtn = target.closest?.('[data-row-action]');
    if (rowBtn) {
      const act = rowBtn.getAttribute('data-row-action');
      const id = rowBtn.getAttribute('data-row-id');
      const p = state.profilesById.get(String(id));
      if (!p) return;
      if (act === 'focus') global.focusClientWindow?.(id, rowBtn);
      else if (act === 'reload') global.reloadClientPage?.(id, ev, rowBtn);
      else if (act === 'launch') global.launchClient?.(id);
      else if (act === 'start-bot') global.toggleBotExecution?.(id, true, rowBtn);
      else if (act === 'cancel-renew') global.cancelProfileRenew?.(id, ev);
      else if (act === 'renew') {
        closeOpenDialog(true);
        global.openProfileRenewModal?.(id, ev);
      } else if (act === 'clear-alert') {
        if (p.isJailed) global.clearProfileJail?.(id, ev);
        else if (p.isBanned || p.isIpDeviceBlocked) global.clearProfileBan?.(id, ev);
        else if (p.trashState?.marked) global.dismissProfileTrash?.(id, ev);
      }
    }
  }

  function handleKeyDown(ev) {
    if (ev.key === 'Escape' && state.openDialog) {
      closeOpenDialog(false);
    }
  }

  // ==========================================================================
  // 14. Mount / Resize / SetActive / Destroy Lifecycle
  // ==========================================================================
  let _unbindCanvas = null;
  let _motionQuery = null;
  let _onMotionChange = null;

  function resizeCanvas() {
    if (!state.containerEl || !state.canvasEl) return;
    const rect = state.containerEl.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 1200));
    const h = Math.max(320, Math.round(rect.height || 680));
    const dpr = Math.min(global.devicePixelRatio || 1, 2);
    state.viewW = w;
    state.viewH = h;
    state.dpr = dpr;
    state.canvasEl.width = Math.round(w * dpr);
    state.canvasEl.height = Math.round(h * dpr);
    if (!state.cam.userControlled) {
      fitCamera(true);
    } else {
      clampCamera(true);
    }
    if (state.active) renderFrame();
  }

  function mount(containerEl) {
    if (!containerEl) return;
    if (state.mounted && state.containerEl === containerEl) {
      resizeCanvas();
      return;
    }
    if (state.mounted) destroy();

    initWorldProps();
    ensureCampAssetsLoaded();
    state.containerEl = containerEl;
    state.mounted = true;

    if (typeof global.matchMedia === 'function') {
      _motionQuery = global.matchMedia('(prefers-reduced-motion: reduce)');
      state.reducedMotion = Boolean(_motionQuery.matches);
      _onMotionChange = (e) => {
        state.reducedMotion = Boolean(e.matches);
      };
      _motionQuery.addEventListener?.('change', _onMotionChange);
    }

    containerEl.innerHTML = '';
    if (Array.isArray(containerEl.children)) {
      while (containerEl.children.length > 0 && typeof containerEl.removeChild === 'function') {
        containerEl.removeChild(containerEl.children[0]);
      }
    }

    const canvas = document.createElement('canvas');
    canvas.className = 'camp-canvas';
    canvas.setAttribute('aria-label', 'Nightcamp Live Idle Camp');
    containerEl.appendChild(canvas);

    const hudTop = document.createElement('div');
    hudTop.className = 'camp-hud-top';
    hudTop.innerHTML = buildHudTopInnerHtml();
    containerEl.appendChild(hudTop);

    const hudBottom = document.createElement('div');
    hudBottom.className = 'camp-hud-bottom';
    hudBottom.innerHTML = buildHudBottomInnerHtml();
    containerEl.appendChild(hudBottom);

    const modalHost = document.createElement('div');
    modalHost.className = 'camp-modal-host';
    containerEl.appendChild(modalHost);

    state.canvasEl = canvas;
    state.ctx = canvas.getContext('2d');
    state.hudTopEl = hudTop;
    state.hudBottomEl = hudBottom;
    state.modalHostEl = modalHost;

    _unbindCanvas = bindCanvasEvents(canvas);

    hudTop.addEventListener('click', (ev) => {
      const pill = ev.target?.closest?.('.camp-zone-pill');
      if (pill) {
        jumpToZone(pill.getAttribute('data-zone'));
        return;
      }
      const camBtn = ev.target?.closest?.('[data-cam-action]');
      if (camBtn) {
        const act = camBtn.getAttribute('data-cam-action');
        if (act === 'fit') {
          state.farmOnlyFocus = false;
          fitCamera(false);
          highlightActiveZonePill('');
          updateProfiles(state.profiles);
        } else if (act === 'in') {
          const clamped = clampCameraState(state.cam.tx, state.cam.ty, state.cam.tzoom * 1.22);
          state.cam.tx = clamped.x;
          state.cam.ty = clamped.y;
          state.cam.tzoom = clamped.zoom;
          state.cam.userControlled = clamped.zoom > clamped.minZoom + 0.005;
        } else if (act === 'out') {
          const clamped = clampCameraState(state.cam.tx, state.cam.ty, state.cam.tzoom / 1.22);
          state.cam.tx = clamped.x;
          state.cam.ty = clamped.y;
          state.cam.tzoom = clamped.zoom;
          state.cam.userControlled = clamped.zoom > clamped.minZoom + 0.005;
        }
      }
    });

    hudBottom.addEventListener('click', (ev) => {
      const toggleBtn = ev.target?.closest?.('[data-toggle-hint]');
      if (!toggleBtn) return;
      const hintText = hudBottom.querySelector('[data-camp-hint-text]');
      if (!hintText) return;
      const collapsed = hintText.style.display === 'none';
      hintText.style.display = collapsed ? '' : 'none';
      toggleBtn.textContent = collapsed ? '✕' : 'ⓘ';
    });

    modalHost.addEventListener('pointerdown', handleModalPointerDown);
    modalHost.addEventListener('mousedown', handleModalPointerDown);
    modalHost.addEventListener('click', handleModalClick);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
      document.addEventListener('keydown', handleKeyDown);
    }

    if (typeof ResizeObserver !== 'undefined') {
      state.resizeObserver = new ResizeObserver(() => resizeCanvas());
      state.resizeObserver.observe(containerEl);
    }

    resizeCanvas();
    fitCamera(true);
    updateHudCounters();
    if (state.active) startLoop();
  }

  function setActive(bool) {
    const next = Boolean(bool);
    state.active = next;
    if (next) {
      ensureAtlasLoaded();
      ensureCampAssetsLoaded();
      if (state.mounted) {
        resizeCanvas();
        startLoop();
      }
    } else {
      stopLoop();
    }
  }

  function destroy() {
    stopLoop();
    if (_unbindCanvas) {
      _unbindCanvas();
      _unbindCanvas = null;
    }
    if (state.resizeObserver) {
      state.resizeObserver.disconnect();
      state.resizeObserver = null;
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('keydown', handleKeyDown);
    }
    if (_motionQuery && _onMotionChange) {
      _motionQuery.removeEventListener?.('change', _onMotionChange);
      _motionQuery = null;
      _onMotionChange = null;
    }
    if (state.containerEl) state.containerEl.innerHTML = '';
    state.mounted = false;
    state.active = false;
    state.containerEl = null;
    state.canvasEl = null;
    state.ctx = null;
    state.hudTopEl = null;
    state.hudBottomEl = null;
    state.modalHostEl = null;
    state.openDialog = null;
  }

  // ==========================================================================
  // 15. Public Export
  // ==========================================================================
  const NightcampLiveCamp = {
    mount,
    updateProfiles,
    setActive,
    focusProfile,
    jumpToZone,
    destroy,
    _internals: {
      WORLD_W,
      WORLD_H,
      ISLAND_LEFT,
      ISLAND_RIGHT,
      ISLAND_TOP,
      ISLAND_BOTTOM,
      PLAZA_CX,
      PLAZA_CY,
      MIN_SLOT_DIST,
      ZONES,
      BUILDINGS,
      CAMP_SPRITE_PATHS,
      campAssets,
      ensureCampAssetsLoaded,
      classifyProfileZone,
      computeZoneSlots,
      computeFitZoom,
      clampCameraState,
      resolveJobSpriteIndex,
      formatCompactZeny,
      summarizeZenyByServer,
      computeTreasuryPouchScale,
      triggerTreasuryBounce,
      matchesSearchAndFilter,
      getState: () => state
    }
  };

  global.NightcampLiveCamp = NightcampLiveCamp;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = NightcampLiveCamp;
  }
})(typeof window !== 'undefined' ? window : globalThis);
