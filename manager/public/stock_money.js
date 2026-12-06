// manager/public/stock_money.js — "💰 ฝากขายเอม" (Stock Money Consignment & Merchant Cross-Machine Trade UI)
(function initStockMoneyUI() {
  'use strict';

  function loadPlayedBroadcastIds() {
    try {
      const raw = JSON.parse(localStorage.getItem('sm_played_bc_ids') || '[]');
      return new Set(Array.isArray(raw) ? raw.slice(-60) : []);
    } catch (_) {
      return new Set();
    }
  }

  function persistPlayedBroadcastId(bid) {
    if (!bid) return;
    STATE.playedBroadcastIds.add(bid);
    try {
      const merged = new Set([...loadPlayedBroadcastIds(), ...STATE.playedBroadcastIds]);
      const arr = Array.from(merged).slice(-120);
      localStorage.setItem('sm_played_bc_ids', JSON.stringify(arr));
    } catch (_) {}
  }

  function hasBroadcastBeenPlayed(bid) {
    if (!bid) return true;
    if (STATE.playedBroadcastIds.has(bid)) return true;
    const diskSet = loadPlayedBroadcastIds();
    if (diskSet.has(bid)) {
      STATE.playedBroadcastIds.add(bid);
      return true;
    }
    return false;
  }

  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('storage', (ev) => {
      if (ev && ev.key === 'sm_played_bc_ids') {
        for (const id of loadPlayedBroadcastIds()) {
          STATE.playedBroadcastIds.add(id);
        }
      }
    });
  }

  const STATE = {
    open: false,
    loggedIn: false,
    isMerchant: false,
    activeTab: 'my_listings', // my_listings | bank_qr | pull_history | market | settle | sales | broadcast
    me: null,
    badge: {
      unreadNotifyCount: 0,
      unreadPullCount: 0,
      unreadSettlementCount: 0,
      unreadSlipCount: 0,
      unreadBroadcastCount: 0,
      unsettledCount: 0,
      unsettledZeny: 0,
      activeTradeCount: 0
    },
    lastBadgeCount: null,
    pendingSlips: [],
    activeBroadcasts: [],
    broadcastListData: null,
    slipCache: {}, // settlementId -> slipImageDataUrl
    slipFetching: new Set(),
    broadcastAudioCache: {}, // broadcastId -> { audioDataUrl, audioMime, audioDurationSec }
    broadcastAudioFetching: new Set(),
    autoplayBlockedBroadcasts: new Set(),
    notifyMuted: (function () { try { return localStorage.getItem('sm_notify_muted') === '1'; } catch (_) { return false; } })(),
    notifyCollapsed: false,
    announcedSlipIds: new Set(),
    playedBroadcastIds: null, // populated below
    activeAudioEl: null,
    activeAudioKey: '',
    activeAudioProgress: 0,
    broadcastForm: {
      serverKey: 'all',
      wantZenyText: '',
      rateText: '',
      message: '',
      ttlMinutes: '180'
    },
    rec: {
      status: 'idle', // idle | recording | paused | recorded
      recorder: null,
      stream: null,
      audioCtx: null,
      analyser: null,
      rafId: 0,
      timerId: 0,
      chunks: [],
      accumulatedMs: 0,
      startedSegmentAt: 0,
      elapsedSec: 0,
      audioDataUrl: '',
      audioDurationSec: 0,
      audioMime: '',
      levels: new Array(20).fill(18),
      pendingAction: 'preview' // preview | send | discard
    },
    marketServers: null,
    marketServersAt: 0,
    dockMarketServers: null,
    dockMarketServersAt: 0,
    dockFlyoutLoading: false,
    dockFlyoutCloseTimer: null,
    selectedServerKey: '',
    marketServerDetail: null,
    marketServerDetailMap: {}, // serverKey -> { data, at }
    marketSearch: '',
    marketOnlyReady: false,
    unsettledData: null,
    unsettledDataAt: 0,
    settleDrafts: {}, // consignorUsernameNorm -> { slipDataUrl, paidThb, note, selectedIds: Set }
    qrDraftDataUrl: '',
    salesRange: '7d',
    salesDay: '',
    salesData: null,
    salesDataMap: {}, // qs -> { data, at }
    broadcastListData: null,
    broadcastListDataAt: 0,
    tabLoadSeq: 0,
    activeTradeId: '',
    activeTrade: null,
    tradePollTimer: null,
    tradeTrackerSeq: 0,
    tradeTrackerOpen: false,
    tradeTrackerTradeId: '',
    badgePollTimer: null,
    badgePollInFlight: false,
    toastTimer: null,
    listingSearch: '',
    listingDrafts: {}, // profileId -> { keepZeny?: string, note?: string }
    expandedMarketUsers: new Set(), // `${serverKey}::${usernameNorm}` (default collapsed)
    pasteTarget: null // { type: 'qr' } | { type: 'slip', consignorKey }
  };
  STATE.playedBroadcastIds = loadPlayedBroadcastIds();

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtNum(n) {
    return Math.floor(Number(n || 0)).toLocaleString('en-US');
  }

  function fmtShortZ(n) {
    const v = Number(n || 0);
    if (v >= 1e9) return (v / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
    if (v >= 1e6) return (v / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(Math.floor(v));
  }

  const PULL_STEP_ZENY = 100000; // ดึงได้เฉพาะหลักแสน / หลักล้าน (ทีละ 100,000 Z · ไม่ดึงเศษหลักหมื่น)

  function floorToPullStep(raw, step = PULL_STEP_ZENY) {
    const n = Math.max(0, Math.floor(Number(raw) || 0));
    const s = Math.max(1, Math.floor(Number(step) || 1));
    return Math.floor(n / s) * s;
  }

  function computeListingPullableZeny(listing) {
    if (!listing || typeof listing !== 'object') return 0;
    const keepZ = Math.max(0, Math.floor(Number(listing.keepZeny || 0) || 0));
    const hasTotal = listing.totalCoins !== undefined && listing.totalCoins !== null && Number.isFinite(Number(listing.totalCoins));
    const rawSellable = hasTotal
      ? Math.max(0, Math.floor(Number(listing.totalCoins)) - keepZ)
      : Math.max(0, Math.floor(Number(listing.availableZeny || 0) || 0));
    const stepped = floorToPullStep(rawSellable, PULL_STEP_ZENY);
    if (listing.pullableZeny !== undefined && listing.pullableZeny !== null && Number.isFinite(Number(listing.pullableZeny))) {
      return Math.min(stepped, floorToPullStep(listing.pullableZeny, PULL_STEP_ZENY));
    }
    return stepped;
  }

  function roundCleanPullAmount(raw) {
    return floorToPullStep(raw, PULL_STEP_ZENY);
  }

  function renderTransferMethodPickerHtml(prefix, selected = 'p2p') {
    const isCmarket = selected === 'cmarket';
    return `
      <div>
        <label class="sm-muted" style="display:block;margin-bottom:5px;">เลือกรูปแบบการดึง / โอนเงิน</label>
        <div class="sm-xfer-method-grid" id="${esc(prefix)}-xfer-grid">
          <button type="button" class="sm-xfer-method-card ${!isCmarket ? 'is-active' : ''}" data-xfer-method="p2p">
            <div class="sm-xfer-method-top">
              <span class="sm-xfer-method-title">🤝 เทรดปกติ (P2P)</span>
              <span class="sm-xfer-method-pill">ภาษี 0%</span>
            </div>
            <div class="sm-xfer-method-sub">นัดเทรดในค่ายกลางป่า (ย้าย CH อัตโนมัติ) · รับเงินเต็ม 100%</div>
          </button>
          <button type="button" class="sm-xfer-method-card ${isCmarket ? 'is-active' : ''}" data-xfer-method="cmarket">
            <div class="sm-xfer-method-top">
              <span class="sm-xfer-method-title">🛒 เทรดผ่านตลาดกลาง</span>
              <span class="sm-xfer-method-pill">ไม่ต้องย้าย CH</span>
            </div>
            <div class="sm-xfer-method-sub">ดึงไอเทมผ่านตลาดกลางทีเดียว · ไม่ติดคูลดาวน์ย้าย CH (ภาษี 10–15%)</div>
          </button>
        </div>
      </div>
    `;
  }

  function fmtThb(n) {
    const v = Number(n || 0);
    return '฿' + v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
  }

  function fmtTime(ms) {
    if (!ms) return '-';
    try {
      return new Date(Number(ms)).toLocaleString('th-TH', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (_) {
      return '-';
    }
  }

  function fmtClock(ms) {
    if (!ms) return '';
    try {
      return new Date(Number(ms)).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch (_) {
      return '';
    }
  }

  function formatCompactCountdown(ms) {
    const totalSec = Math.max(0, Math.ceil(Number(ms || 0) / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    if (mins > 0) return `${mins}น. ${secs}วิ`;
    return `${secs}วิ`;
  }

  function isChCooldownErrorMessage(msg, code) {
    if (String(code || '').toUpperCase() === 'CH_COOLDOWN_BOTH') return true;
    return /คูลดาวน์|cooling|5\s*นาที|channel.*cool|cooldown/i.test(String(msg || ''));
  }

  function renderChCooldownGuideHtml(btnId) {
    return `
      <div class="sm-cooldown-guide-card" data-sm-cooldown-guide="1">
        <div class="sm-cooldown-guide-title">⏱️ ติดคูลดาวน์ย้าย CH 5 นาทีของเซิร์ฟเวอร์เกม</div>
        <div class="sm-cooldown-guide-body">
          ตัวเกม Nightcamp ล็อกคูลดาวน์ย้าย CH ที่ฝั่งเซิร์ฟเวอร์ครบ <b>5 นาที</b> (การกลับหน้าล็อบบี้หรือเลือกตัวละครใหม่ไม่สามารถข้ามคูลดาวน์นี้ได้ และจะเพิ่มเวลาล็อกออกเกมอีก 1 นาที + เสี่ยงติดคิวเข้าเครื่องเต็ม) — แนะนำสลับไปดึงผ่านตลาดกลางทันทีโดยไม่ต้องย้าย CH
        </div>
        <div class="sm-cooldown-guide-actions">
          <button type="button" class="sm-btn green sm" id="${esc(btnId)}">🏪 สลับไปเทรดผ่านตลาดกลาง (ไม่ต้องย้าย CH)</button>
        </div>
      </div>
    `;
  }

  function resolveListingLiveFields(l, nowMs = Date.now()) {
    const ls = (l && l.liveStatus && typeof l.liveStatus === 'object') ? l.liveStatus : {};
    const screenPhase = String(l?.screenPhase || ls.screenPhase || '').trim();
    const screenPhaseLabel = String(l?.screenPhaseLabel || ls.screenPhaseLabel || '').trim();
    const screenDetail = String(l?.screenDetail || ls.screenDetail || '').trim();
    const activeStep = String(l?.activeTrade?.stepText || l?.jobProgressText || ls.jobProgressText || '').trim();
    const inLoginQueue = Boolean(l?.inLoginQueue || ls.inLoginQueue || screenPhase === 'login_queue');
    const queuePos = Math.max(0, Math.floor(Number(l?.queuePos ?? ls.queuePos ?? 0) || 0));
    const queueMessage = String(l?.queueMessage || ls.queueMessage || '').trim();
    const postTradeHoldUntilMs = Math.max(0, Math.floor(Number(l?.postTradeHoldUntilMs ?? ls.postTradeHoldUntilMs ?? 0) || 0));
    const postTradeHoldLeftMs = postTradeHoldUntilMs > nowMs ? (postTradeHoldUntilMs - nowMs) : 0;
    const chCooldownUntilMs = Math.max(0, Math.floor(Number(l?.chCooldownUntilMs ?? ls.chCooldownUntilMs ?? 0) || 0));
    const rawCdLeft = Math.max(0, Math.floor(Number(l?.chCooldownLeftMs ?? ls.chCooldownLeftMs ?? 0) || 0));
    const chCooldownLeftMs = chCooldownUntilMs > nowMs ? (chCooldownUntilMs - nowMs) : rawCdLeft;
    const machineNo = Number(l?.machineNo ?? ls.machineNo ?? 0) || null;
    const postTradeTargetCh = Number(l?.postTradeTargetCh ?? ls.postTradeTargetCh ?? 0) || null;
    return {
      screenPhase,
      screenPhaseLabel,
      screenDetail,
      activeStep,
      inLoginQueue,
      queuePos,
      queueMessage,
      postTradeHoldUntilMs,
      postTradeHoldLeftMs,
      chCooldownUntilMs,
      chCooldownLeftMs,
      machineNo,
      postTradeTargetCh
    };
  }

  function formatScreenPhaseLabel(phase, customLabel) {
    if (customLabel) return customLabel;
    const p = String(phase || '').toLowerCase();
    if (p === 'loading') return 'กำลังโหลด';
    if (p === 'char_select') return 'อยู่หน้าเลือกตัวละคร';
    if (p === 'disconnected' || p === 'offline') return 'หลุดการเชื่อมต่อ';
    if (p === 'login') return 'อยู่หน้าล็อกอิน';
    if (p === 'lobby') return 'อยู่หน้าล็อบบี้';
    if (p === 'login_queue') return 'ติดคิวเข้าเซิร์ฟ';
    return phase || '';
  }

  function renderListingChannelCell(l, nowMs = Date.now()) {
    const f = resolveListingLiveFields(l, nowMs);
    if (f.inLoginQueue) {
      const qTag = f.queuePos > 0 ? `🚦 คิว #${f.queuePos}` : '🚦 ติดคิว';
      const mTag = f.machineNo ? ` · M${f.machineNo}` : '';
      return `<span class="sm-ch-tag is-queue" title="${esc(f.queueMessage || qTag)}">${esc(qTag + mTag)}</span>`;
    }
    if (f.postTradeHoldLeftMs > 0) {
      const chTag = f.postTradeTargetCh ? ` · CH ${f.postTradeTargetCh}` : '';
      return `<span class="sm-ch-tag is-hold">⏳ ล็อบบี้${esc(chTag)}</span>`;
    }
    if (f.screenPhase && f.screenPhase !== 'in_game') {
      const lbl = formatScreenPhaseLabel(f.screenPhase, f.screenPhaseLabel);
      return `<span class="sm-ch-tag is-phase">🖥️ ${esc(lbl)}</span>`;
    }
    const chText = l?.channel ? `CH ${l.channel}` : '-';
    const mapText = l?.mapName ? ` · ${esc(l.mapName)}` : '';
    return `${chText}${mapText}`;
  }

  function renderListingDetailCell(l, nowMs = Date.now()) {
    const f = resolveListingLiveFields(l, nowMs);
    const note = String(l?.note || '').trim();
    let livePillHtml = '';

    if (f.activeStep && (l?.inTrade || f.activeStep)) {
      livePillHtml = `<span class="sm-live-pill is-trade">🔄 ${esc(f.activeStep)}</span>`;
    } else if (f.inLoginQueue) {
      const posPart = f.queuePos > 0 ? ` · คิวที่ ${f.queuePos}` : '';
      const locPart = [f.machineNo ? `M${f.machineNo}` : '', f.postTradeTargetCh ? `CH ${f.postTradeTargetCh}` : ''].filter(Boolean).join(' ');
      const label = `🚦 ติดคิวเข้าเซิร์ฟ${posPart}${locPart ? ' (' + locPart + ')' : ''}`;
      livePillHtml = `<span class="sm-live-pill is-queue" title="${esc(f.queueMessage || label)}">${esc(label)}</span>`;
    } else if (f.postTradeHoldLeftMs > 0) {
      livePillHtml = `<span class="sm-live-pill is-hold">⏳ พักหน้าล็อบบี้หลังเทรด · เหลือ ${esc(formatCompactCountdown(f.postTradeHoldLeftMs))}</span>`;
    } else if (f.chCooldownLeftMs > 0) {
      livePillHtml = `<span class="sm-live-pill is-cooldown">⏱️ คูลดาวน์ย้าย CH · เหลือ ${esc(formatCompactCountdown(f.chCooldownLeftMs))}</span>`;
    } else if (f.screenPhase && f.screenPhase !== 'in_game') {
      const phaseText = formatScreenPhaseLabel(f.screenPhase, f.screenPhaseLabel);
      livePillHtml = `<span class="sm-live-pill is-phase">ℹ️ ${esc(phaseText)}</span>`;
    }

    if (livePillHtml) {
      return note
        ? `${livePillHtml}<div class="sm-detail-note">${esc(note)}</div>`
        : livePillHtml;
    }
    return note ? `<span class="sm-muted">${esc(note)}</span>` : '<span class="sm-muted">-</span>';
  }

  if (typeof window !== 'undefined') {
    window.__smUiHelpers = {
      formatCompactCountdown,
      isChCooldownErrorMessage,
      renderChCooldownGuideHtml,
      resolveListingLiveFields,
      renderListingChannelCell,
      renderListingDetailCell
    };
  }

  async function apiFetch(url, opts = {}) {
    const timeoutMs = Math.max(2000, Math.min(60000, Number(opts.timeoutMs) || 18000));
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    let timer = null;
    if (ctrl) {
      if (opts.signal) {
        if (opts.signal.aborted) ctrl.abort();
        else opts.signal.addEventListener('abort', () => ctrl.abort(), { once: true });
      }
      timer = setTimeout(() => ctrl.abort(), timeoutMs);
    }
    const init = {
      method: opts.method || (opts.body ? 'POST' : 'GET'),
      headers: { Accept: 'application/json' },
      ...(ctrl ? { signal: ctrl.signal } : {})
    };
    if (opts.body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(opts.body);
    }
    let resp;
    try {
      resp = await fetch(url, init);
    } catch (e) {
      if (e && e.name === 'AbortError') {
        const err = new Error('หมดเวลาการเชื่อมต่อ (Timeout) กรุณาลองใหม่อีกครั้ง');
        err.code = 'REQUEST_TIMEOUT';
        throw err;
      }
      throw e;
    } finally {
      if (timer) clearTimeout(timer);
    }
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.success === false) {
      const err = new Error(data.error || `HTTP ${resp.status}`);
      err.code = data.code || '';
      err.status = resp.status;
      throw err;
    }
    return data;
  }

  function notifyToast(msg, clickToOpen = false) {
    const el = document.getElementById('sm-dock-toast');
    if (el && !STATE.open) {
      el.textContent = msg;
      el.classList.add('is-visible');
      el.onclick = clickToOpen ? () => { hideToast(); openModal('pull_history'); } : () => hideToast();
      clearTimeout(STATE.toastTimer);
      STATE.toastTimer = setTimeout(hideToast, 6500);
    }
    if (typeof window.showToast === 'function' && STATE.open) {
      try { window.showToast(msg); return; } catch (_) {}
    }
    if (STATE.open) {
      let inline = document.getElementById('sm-inline-toast');
      if (!inline) {
        inline = document.createElement('div');
        inline.id = 'sm-inline-toast';
        inline.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:12120;background:rgba(15,23,42,0.97);border:1.5px solid rgba(251,191,36,0.7);color:#fef3c7;padding:10px 18px;border-radius:12px;font-size:13px;font-weight:800;box-shadow:0 12px 32px rgba(0,0,0,0.65);';
        document.body.appendChild(inline);
      }
      inline.textContent = msg;
      inline.style.display = 'block';
      clearTimeout(STATE.toastTimer);
      STATE.toastTimer = setTimeout(() => { inline.style.display = 'none'; }, 3800);
    }
  }

  function hideToast() {
    const el = document.getElementById('sm-dock-toast');
    if (el) el.classList.remove('is-visible');
  }

  function compressImageFileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (!file || !String(file.type || '').startsWith('image/')) {
        return reject(new Error('กรุณาเลือกไฟล์รูปภาพ (PNG / JPG / WEBP)'));
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('อ่านไฟล์รูปไม่สำเร็จ'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('ไฟล์รูปไม่ถูกต้อง'));
        img.onload = () => {
          try {
            const maxDim = 920;
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (w > maxDim || h > maxDim) {
              const ratio = Math.min(maxDim / w, maxDim / h);
              w = Math.max(1, Math.round(w * ratio));
              h = Math.max(1, Math.round(h * ratio));
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            let q = 0.85;
            let out = canvas.toDataURL('image/jpeg', q);
            while (out.length > 680000 && q > 0.42) {
              q -= 0.1;
              out = canvas.toDataURL('image/jpeg', q);
            }
            if (out.length > 760000) {
              return reject(new Error('รูปภาพขนาดใหญ่เกินไป กรุณาลดความละเอียดแล้วลองใหม่'));
            }
            resolve(out);
          } catch (e) {
            reject(e);
          }
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function openLightbox(src, caption = '') {
    const lb = document.getElementById('stock-money-lightbox');
    if (!lb || !src) return;
    lb.querySelector('img').src = src;
    lb.querySelector('.sm-lb-caption').textContent = caption || '';
    lb.classList.add('is-open');
  }

  function closeLightbox() {
    const lb = document.getElementById('stock-money-lightbox');
    if (lb) lb.classList.remove('is-open');
  }

  async function viewSettlementSlip(settlementId) {
    if (!settlementId) return;
    try {
      const res = await apiFetch('/api/stock-money/settlement-slip?id=' + encodeURIComponent(settlementId));
      const s = res.settlement;
      if (!s || !s.slipImageDataUrl) {
        notifyToast('ไม่พบรูปสลิปสำหรับรายการนี้');
        return;
      }
      const cap = `🧾 สลิปโอนเงิน · พ่อค้า ${s.merchantUsername} ➔ ผู้ฝาก ${s.consignorUsername} · ${fmtNum(s.totalZeny)} Z (${fmtThb(s.paidThb)}) · ${fmtTime(s.createdAt)}${s.note ? ' · ' + s.note : ''}`;
      openLightbox(s.slipImageDataUrl, cap);
    } catch (e) {
      notifyToast('⚠️ เปิดสลิปไม่สำเร็จ: ' + e.message);
    }
  }

  // ==================== SOUND, VOICE PLAYER & FLOATING NOTIFY STACK ====================
  function fmtSecDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec || 0)));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${String(rem).padStart(2, '0')}`;
  }

  function playNotifyChime(kind = 'slip') {
    if (STATE.notifyMuted) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      const notes = kind === 'broadcast' ? [587.33, 880] : [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.085);
        gain.gain.setValueAtTime(0.001, now + idx * 0.085);
        gain.gain.exponentialRampToValueAtTime(0.085, now + idx * 0.085 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.085 + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.085);
        osc.stop(now + idx * 0.085 + 0.26);
      });
      setTimeout(() => { try { ctx.close(); } catch (_) {} }, 900);
    } catch (_) {}
  }

  function syncVoicePlayerDom(key) {
    document.querySelectorAll(`[data-sm-voice-key="${CSS.escape(String(key))}"]`).forEach(el => {
      const isPlaying = STATE.activeAudioKey === key && STATE.activeAudioEl && !STATE.activeAudioEl.paused;
      const btn = el.querySelector('.sm-voice-play-btn');
      if (btn) btn.textContent = isPlaying ? '⏸' : '▶';
      const bars = el.querySelectorAll('.sm-wave-bar');
      const activeCnt = isPlaying ? Math.max(1, Math.round((STATE.activeAudioProgress || 0) * bars.length)) : 0;
      bars.forEach((b, i) => {
        if (i < activeCnt) b.classList.add('is-active');
        else b.classList.remove('is-active');
      });
    });
  }

  function stopActiveVoicePlayback() {
    const prevKey = STATE.activeAudioKey;
    if (STATE.activeAudioEl) {
      try { STATE.activeAudioEl.pause(); } catch (_) {}
      try { STATE.activeAudioEl.src = ''; } catch (_) {}
    }
    STATE.activeAudioEl = null;
    STATE.activeAudioKey = '';
    STATE.activeAudioProgress = 0;
    if (prevKey) syncVoicePlayerDom(prevKey);
  }

  async function playVoiceDataUrl(key, dataUrl, { allowBlockedTrackId = '' } = {}) {
    if (!dataUrl) return false;
    if (STATE.activeAudioEl && STATE.activeAudioKey === key && !STATE.activeAudioEl.paused) {
      stopActiveVoicePlayback();
      return true;
    }
    stopActiveVoicePlayback();
    try {
      const audio = new Audio(dataUrl);
      audio.loop = false;
      STATE.activeAudioEl = audio;
      STATE.activeAudioKey = key;
      STATE.activeAudioProgress = 0;
      audio.addEventListener('timeupdate', () => {
        if (STATE.activeAudioEl !== audio) return;
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 1;
        STATE.activeAudioProgress = Math.max(0, Math.min(1, audio.currentTime / dur));
        syncVoicePlayerDom(key);
      });
      audio.addEventListener('ended', () => {
        if (STATE.activeAudioEl === audio) stopActiveVoicePlayback();
      });
      audio.addEventListener('error', () => {
        if (STATE.activeAudioEl === audio) stopActiveVoicePlayback();
      });
      syncVoicePlayerDom(key);
      await audio.play();
      if (allowBlockedTrackId) {
        STATE.autoplayBlockedBroadcasts.delete(allowBlockedTrackId);
      }
      syncVoicePlayerDom(key);
      return true;
    } catch (err) {
      stopActiveVoicePlayback();
      if (allowBlockedTrackId && (err?.name === 'NotAllowedError' || /notallowed|interact/i.test(String(err?.message || '')))) {
        STATE.autoplayBlockedBroadcasts.add(allowBlockedTrackId);
        renderDockNotifyStack();
      }
      return false;
    }
  }

  function ensureSlipThumbnail(settlementId) {
    if (!settlementId || STATE.slipCache[settlementId] || STATE.slipFetching.has(settlementId)) return;
    STATE.slipFetching.add(settlementId);
    apiFetch('/api/stock-money/settlement-slip?id=' + encodeURIComponent(settlementId))
      .then(res => {
        const url = res?.settlement?.slipImageDataUrl || '';
        if (url) {
          STATE.slipCache[settlementId] = url;
          renderDockNotifyStack();
        }
      })
      .catch(() => {})
      .finally(() => STATE.slipFetching.delete(settlementId));
  }

  async function ensureBroadcastAudio(broadcastId) {
    if (!broadcastId) return null;
    if (STATE.broadcastAudioCache[broadcastId]) return STATE.broadcastAudioCache[broadcastId];
    if (STATE.broadcastAudioFetching.has(broadcastId)) return null;
    STATE.broadcastAudioFetching.add(broadcastId);
    try {
      const res = await apiFetch('/api/stock-money/broadcast/audio?id=' + encodeURIComponent(broadcastId));
      const bc = res?.broadcast;
      if (bc && bc.audioDataUrl) {
        STATE.broadcastAudioCache[broadcastId] = bc;
        return bc;
      }
    } catch (_) {
    } finally {
      STATE.broadcastAudioFetching.delete(broadcastId);
    }
    return null;
  }

  async function playBroadcastVoice(broadcastId, isAutoPlay = false) {
    const key = 'bc:' + broadcastId;
    if (STATE.activeAudioEl && STATE.activeAudioKey === key && !STATE.activeAudioEl.paused) {
      stopActiveVoicePlayback();
      return;
    }
    const cached = await ensureBroadcastAudio(broadcastId);
    if (!cached || !cached.audioDataUrl) {
      if (!isAutoPlay) notifyToast('⚠️ ไม่พบไฟล์เสียงของประกาศนี้');
      return;
    }
    const ok = await playVoiceDataUrl(key, cached.audioDataUrl, { allowBlockedTrackId: broadcastId });
    if (ok) renderDockNotifyStack();
  }

  function renderVoicePlayerHtml(key, durationSec, blocked = false, labelHint = '') {
    const heights = [36, 62, 48, 86, 58, 94, 70, 44, 80, 96, 64, 52, 88, 72, 46, 82, 60, 40, 68, 45];
    const isPlaying = STATE.activeAudioKey === key && STATE.activeAudioEl && !STATE.activeAudioEl.paused;
    const activeCnt = isPlaying ? Math.max(1, Math.round((STATE.activeAudioProgress || 0) * heights.length)) : 0;
    return `
      <div class="sm-voice-player ${blocked ? 'is-autoplay-blocked' : ''}" data-sm-voice-key="${esc(key)}">
        <button type="button" class="sm-voice-play-btn" title="${isPlaying ? 'หยุดชั่วคราว' : 'เล่นเสียง'}">${isPlaying ? '⏸' : '▶'}</button>
        <div class="sm-wave-bars">
          ${heights.map((h, i) => `<div class="sm-wave-bar ${i < activeCnt ? 'is-active' : ''}" style="height:${h}%;"></div>`).join('')}
        </div>
        <span class="sm-voice-dur">${blocked ? '🔊 กดฟัง ' : ''}${fmtSecDuration(durationSec)}${labelHint ? ' · ' + esc(labelHint) : ''}</span>
      </div>
    `;
  }

  async function ackSettlementNotification(settlementId) {
    if (!settlementId) return;
    STATE.pendingSlips = STATE.pendingSlips.filter(s => s.settlementId !== settlementId);
    STATE.badge.unreadSlipCount = STATE.pendingSlips.length;
    STATE.badge.unreadSettlementCount = Math.max(0, Number(STATE.badge.unreadSettlementCount || 0) - 1);
    STATE.badge.unreadNotifyCount = Math.max(0, Number(STATE.badge.unreadNotifyCount || 0) - 1);
    updateDockUI();
    renderDockNotifyStack();
    try {
      await apiFetch('/api/stock-money/ack-settlement', {
        method: 'POST',
        body: { settlementId }
      });
      notifyToast('✅ รับทราบสลิปโอนเงินเรียบร้อยแล้ว');
      await pollNotifyBadge();
      if (STATE.open && STATE.activeTab === 'pull_history') {
        const body = document.getElementById('sm-modal-body');
        await loadMeData();
        if (body) renderPullHistoryTab(body);
      }
    } catch (e) {
      notifyToast('⚠️ บันทึกรับทราบไม่สำเร็จ: ' + e.message);
      await pollNotifyBadge();
    }
  }

  async function ackBroadcastNotification(broadcastId) {
    if (!broadcastId) return;
    if (STATE.activeAudioKey === 'bc:' + broadcastId) stopActiveVoicePlayback();
    STATE.activeBroadcasts = STATE.activeBroadcasts.filter(b => b.broadcastId !== broadcastId);
    STATE.badge.unreadBroadcastCount = STATE.activeBroadcasts.length;
    STATE.badge.unreadNotifyCount = Math.max(0, Number(STATE.badge.unreadNotifyCount || 0) - 1);
    updateDockUI();
    renderDockNotifyStack();
    try {
      await apiFetch('/api/stock-money/broadcast/ack', {
        method: 'POST',
        body: { broadcastId }
      });
      await pollNotifyBadge();
    } catch (e) {
      notifyToast('⚠️ รับทราบประกาศไม่สำเร็จ: ' + e.message);
      await pollNotifyBadge();
    }
  }

  function renderDockNotifyStack() {
    const stackEl = document.getElementById('sm-dock-notify-stack');
    if (!stackEl) return;
    const slips = Array.isArray(STATE.pendingSlips) ? STATE.pendingSlips : [];
    const broadcasts = Array.isArray(STATE.activeBroadcasts) ? STATE.activeBroadcasts : [];
    const total = slips.length + broadcasts.length;

    if (!STATE.loggedIn || total === 0) {
      stackEl.hidden = true;
      stackEl.innerHTML = '';
      return;
    }

    stackEl.hidden = false;
    let html = `
      <div class="sm-nstack-head">
        <div class="sm-nstack-title">
          <span>🔔 แจ้งเตือนฝากขายเอม (${total})</span>
        </div>
        <div class="sm-nstack-actions">
          <button type="button" class="sm-nstack-icon-btn" id="sm-nstack-mute-btn" title="${STATE.notifyMuted ? 'เปิดเสียงแจ้งเตือนและเสียงประกาศ' : 'ปิดเสียงแจ้งเตือนอัตโนมัติ'}">${STATE.notifyMuted ? '🔇 ปิดเสียง' : '🔊 เสียง'}</button>
          <button type="button" class="sm-nstack-icon-btn" id="sm-nstack-collapse-btn">${STATE.notifyCollapsed ? '▴ กางดู (' + total + ')' : '▾ ย่อ'}</button>
        </div>
      </div>
    `;

    if (!STATE.notifyCollapsed) {
      for (const s of slips) {
        const thumbUrl = STATE.slipCache[s.settlementId] || '';
        html += `
          <div class="sm-ncard is-slip" data-sm-nslip-id="${esc(s.settlementId)}">
            <div class="sm-ncard-row">
              <div class="sm-nslip-thumb" data-sm-nslip-zoom="${esc(s.settlementId)}" title="คลิกเพื่อดูรูปสลิปขยายใหญ่">
                ${thumbUrl ? `<img src="${thumbUrl}" alt="Slip">` : (s.hasSlip ? '⏳ โหลดรูป' : 'ไม่มีรูป')}
              </div>
              <div class="sm-ncard-body">
                <div class="sm-ncard-title">
                  <span>🧾 พ่อค้าเคลียร์สลิปให้แล้ว</span>
                  <span class="sm-pill online">${fmtThb(s.paidThb)}</span>
                </div>
                <div class="sm-ncard-meta">
                  ร้าน <b style="color:#fde68a;">${esc(s.merchantUsername)}</b> · <span class="sm-zeny">${fmtNum(s.totalZeny)} Z</span> (${s.pullCount} รายการ) · ${fmtTime(s.createdAt)}
                  ${s.note ? `<br><span style="color:#e2e8f0;">📝 ${esc(s.note)}</span>` : ''}
                </div>
              </div>
            </div>
            <div class="sm-ncard-actions">
              ${s.hasSlip ? `<button type="button" class="sm-btn sky sm" data-sm-nslip-view="${esc(s.settlementId)}">🧾 ดูสลิป</button>` : ''}
              <button type="button" class="sm-btn green sm" data-sm-nslip-ack="${esc(s.settlementId)}">✅ รับทราบ</button>
            </div>
          </div>
        `;
      }

      for (const b of broadcasts) {
        const blocked = STATE.autoplayBlockedBroadcasts.has(b.broadcastId);
        html += `
          <div class="sm-ncard is-broadcast" data-sm-nbc-id="${esc(b.broadcastId)}">
            <div class="sm-ncard-body">
              <div class="sm-ncard-title">
                <span>📢 พ่อค้าประกาศรับเอม</span>
                <span class="sm-pill sky">${esc(b.serverName)}</span>
                ${b.wantZenyText ? `<span class="sm-pill warn">รับ ${esc(b.wantZenyText)}</span>` : ''}
                ${b.rateText ? `<span class="sm-pill online">เรท ${esc(b.rateText)}</span>` : ''}
              </div>
              <div class="sm-ncard-meta">
                🏪 <b style="color:#fde68a;">${esc(b.merchantUsername)}</b> · ${fmtTime(b.createdAt)}
                ${b.message ? `<div style="color:#f8fafc;margin-top:2px;">"${esc(b.message)}"</div>` : ''}
              </div>
              ${b.hasAudio ? renderVoicePlayerHtml('bc:' + b.broadcastId, b.audioDurationSec, blocked) : ''}
            </div>
            <div class="sm-ncard-actions">
              <button type="button" class="sm-btn gold sm" data-sm-nbc-list="${esc(b.broadcastId)}">📦 ฝากขายเลย</button>
              <button type="button" class="sm-btn ghost sm" data-sm-nbc-ack="${esc(b.broadcastId)}">✅ รับทราบ</button>
            </div>
          </div>
        `;
      }
    }

    stackEl.innerHTML = html;

    const muteBtn = stackEl.querySelector('#sm-nstack-mute-btn');
    if (muteBtn) {
      muteBtn.onclick = () => {
        STATE.notifyMuted = !STATE.notifyMuted;
        try { localStorage.setItem('sm_notify_muted', STATE.notifyMuted ? '1' : '0'); } catch (_) {}
        if (STATE.notifyMuted) stopActiveVoicePlayback();
        renderDockNotifyStack();
      };
    }
    const collapseBtn = stackEl.querySelector('#sm-nstack-collapse-btn');
    if (collapseBtn) {
      collapseBtn.onclick = () => {
        STATE.notifyCollapsed = !STATE.notifyCollapsed;
        renderDockNotifyStack();
      };
    }

    stackEl.querySelectorAll('[data-sm-nslip-zoom], [data-sm-nslip-view]').forEach(el => {
      el.onclick = () => {
        const sid = el.getAttribute('data-sm-nslip-zoom') || el.getAttribute('data-sm-nslip-view');
        if (sid) viewSettlementSlip(sid);
      };
    });
    stackEl.querySelectorAll('[data-sm-nslip-ack]').forEach(btn => {
      btn.onclick = () => ackSettlementNotification(btn.getAttribute('data-sm-nslip-ack'));
    });
    stackEl.querySelectorAll('[data-sm-nbc-ack]').forEach(btn => {
      btn.onclick = () => ackBroadcastNotification(btn.getAttribute('data-sm-nbc-ack'));
    });
    stackEl.querySelectorAll('[data-sm-nbc-list]').forEach(btn => {
      btn.onclick = () => openModal('my_listings');
    });
    stackEl.querySelectorAll('.sm-ncard.is-broadcast .sm-voice-player').forEach(vp => {
      const card = vp.closest('[data-sm-nbc-id]');
      const bid = card?.getAttribute('data-sm-nbc-id');
      const playBtn = vp.querySelector('.sm-voice-play-btn');
      if (bid && playBtn) {
        playBtn.onclick = () => playBroadcastVoice(bid, false);
      }
    });
  }

  function renderDockServerFlyout() {
    const flyout = document.getElementById('sm-dock-server-flyout');
    if (!flyout) return;
    if (!STATE.loggedIn || !STATE.isMerchant || STATE.open) {
      flyout.classList.remove('is-open');
      flyout.hidden = true;
      flyout.innerHTML = '';
      return;
    }
    const data = STATE.dockMarketServers || STATE.marketServers;
    const servers = Array.isArray(data?.servers) ? data.servers : null;

    let bodyHtml = '';
    if (!servers && STATE.dockFlyoutLoading) {
      bodyHtml = '<div class="sm-dock-flyout-empty">⏳ กำลังโหลดยอดเอมแต่ละเซิร์ฟเวอร์...</div>';
    } else if (!servers || servers.length === 0) {
      bodyHtml = '<div class="sm-dock-flyout-empty">ยังไม่มีรายการฝากขายเอมในระบบขณะนี้</div>';
    } else {
      bodyHtml = `
        <div class="sm-dock-flyout-list">
          ${servers.map(s => {
            const activeCon = s.activeServerConsolidation && s.activeServerConsolidation.status === 'running';
            return `
              <button type="button" class="sm-dock-flyout-item" data-sm-flyout-server="${esc(s.serverKey)}" role="menuitem">
                <div>
                  <div class="sm-dock-flyout-srv">
                    <span>🌐 ${esc(s.serverName)}</span>
                    ${activeCon ? '<span class="sm-pill online" style="font-size:10px;padding:1px 6px;">🔄 กำลังดึง</span>' : ''}
                  </div>
                  <div class="sm-dock-flyout-sub">👤 ${fmtNum(s.consignorCount)} คน · 🟢 พร้อมดึง ${fmtNum(s.onlineCount)}/${fmtNum(s.listingCount)} ตัว</div>
                </div>
                <div class="sm-dock-flyout-right">
                  <div class="sm-dock-flyout-zeny">${fmtNum(s.totalZeny)} Z</div>
                  <div class="sm-dock-flyout-ready">พร้อมดึง ${fmtShortZ(s.onlineZeny)} Z ➔</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    flyout.innerHTML = `
      <div class="sm-dock-flyout-card">
        <div class="sm-dock-flyout-head">
          <span>🏪 ตลาดฝากขายเอม (เลือกเซิร์ฟ)</span>
          <span style="color:#6ee7b7;">รวม ${fmtNum(data?.grandTotalZeny || 0)} Z</span>
        </div>
        ${bodyHtml}
      </div>
    `;

    flyout.querySelectorAll('[data-sm-flyout-server]').forEach(btn => {
      btn.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const sKey = btn.getAttribute('data-sm-flyout-server') || '';
        closeDockServerFlyout(true);
        openModal('market', { serverKey: sKey });
      };
    });
  }

  function openDockServerFlyout() {
    if (!STATE.loggedIn || !STATE.isMerchant || STATE.open) return;
    if (STATE.dockFlyoutCloseTimer) {
      clearTimeout(STATE.dockFlyoutCloseTimer);
      STATE.dockFlyoutCloseTimer = null;
    }
    const flyout = document.getElementById('sm-dock-server-flyout');
    if (!flyout) return;

    renderDockServerFlyout();
    flyout.hidden = false;
    requestAnimationFrame(() => {
      if (STATE.loggedIn && STATE.isMerchant && !STATE.open) {
        flyout.classList.add('is-open');
      }
    });

    const stale = !STATE.dockMarketServers || (Date.now() - Number(STATE.dockMarketServersAt || 0) > 8000);
    if (stale && !STATE.dockFlyoutLoading) {
      STATE.dockFlyoutLoading = true;
      renderDockServerFlyout();
      apiFetch('/api/stock-money/market/servers')
        .then(res => {
          STATE.marketServers = res;
          STATE.dockMarketServers = res;
          STATE.dockMarketServersAt = Date.now();
        })
        .catch(() => {})
        .finally(() => {
          STATE.dockFlyoutLoading = false;
          renderDockServerFlyout();
        });
    }
  }

  function closeDockServerFlyout(immediate = false) {
    const flyout = document.getElementById('sm-dock-server-flyout');
    if (STATE.dockFlyoutCloseTimer) {
      clearTimeout(STATE.dockFlyoutCloseTimer);
      STATE.dockFlyoutCloseTimer = null;
    }
    if (!flyout) return;
    const finishHide = () => {
      flyout.classList.remove('is-open');
      setTimeout(() => {
        if (!flyout.classList.contains('is-open')) {
          flyout.hidden = true;
        }
      }, 220);
    };
    if (immediate) {
      flyout.classList.remove('is-open');
      flyout.hidden = true;
      return;
    }
    STATE.dockFlyoutCloseTimer = setTimeout(finishHide, 180);
  }

  // ==================== BADGE POLLER ====================
  function updateDockUI() {
    const root = document.getElementById('sm-dock-root');
    const badgeEl = document.getElementById('stock-money-notify-badge');
    const roleChip = document.getElementById('sm-dock-role-chip');
    const liveDot = document.getElementById('sm-dock-live-dot');
    const bcBtn = document.getElementById('sm-dock-broadcast-btn');
    if (!root) return;

    root.hidden = !STATE.loggedIn;
    if (roleChip) roleChip.hidden = !STATE.isMerchant;
    if (bcBtn) bcBtn.hidden = !STATE.isMerchant;
    if (!STATE.isMerchant || !STATE.loggedIn) closeDockServerFlyout(true);
    if (liveDot) liveDot.hidden = !(Number(STATE.badge.activeTradeCount || 0) > 0);

    const count = Number(STATE.badge.unreadNotifyCount || 0);
    if (badgeEl) {
      if (count > 0) {
        badgeEl.textContent = count > 99 ? '99+' : String(count);
        badgeEl.hidden = false;
      } else {
        badgeEl.hidden = true;
      }
    }
  }

  async function pollNotifyBadge() {
    if (STATE.badgePollInFlight) return;
    STATE.badgePollInFlight = true;
    try {
      const data = await apiFetch('/api/stock-money/notify-badge');
      STATE.loggedIn = Boolean(data.loggedIn);
      STATE.isMerchant = Boolean(data.isMerchant);
      if (data.merchantServers && Array.isArray(data.merchantServers.servers)) {
        STATE.dockMarketServers = data.merchantServers;
        STATE.dockMarketServersAt = Date.now();
      } else if (!STATE.isMerchant) {
        STATE.dockMarketServers = null;
      }
      const prevCount = STATE.lastBadgeCount;
      const nextCount = Number(data.unreadNotifyCount || 0);
      STATE.pendingSlips = Array.isArray(data.pendingSlips) ? data.pendingSlips : [];
      STATE.activeBroadcasts = Array.isArray(data.activeBroadcasts) ? data.activeBroadcasts : [];
      STATE.badge = {
        unreadNotifyCount: nextCount,
        unreadPullCount: Number(data.unreadPullCount || 0),
        unreadSettlementCount: Number(data.unreadSettlementCount || 0),
        unreadSlipCount: Number(data.unreadSlipCount || STATE.pendingSlips.length),
        unreadBroadcastCount: Number(data.unreadBroadcastCount || STATE.activeBroadcasts.length),
        unsettledCount: Number(data.unsettledCount || 0),
        unsettledZeny: Number(data.unsettledZeny || 0),
        activeTradeCount: Number(data.activeTradeCount || 0)
      };

      for (const s of STATE.pendingSlips) {
        if (s.hasSlip) ensureSlipThumbnail(s.settlementId);
        if (!STATE.announcedSlipIds.has(s.settlementId)) {
          STATE.announcedSlipIds.add(s.settlementId);
          if (prevCount !== null) playNotifyChime('slip');
        }
      }

      let newlyArrivedBroadcast = null;
      for (const b of STATE.activeBroadcasts) {
        if (!b || !b.broadcastId) continue;
        if (b.autoPlayOnce === false) {
          persistPlayedBroadcastId(b.broadcastId);
          continue;
        }
        if (!hasBroadcastBeenPlayed(b.broadcastId)) {
          persistPlayedBroadcastId(b.broadcastId);
          if (!newlyArrivedBroadcast) newlyArrivedBroadcast = b;
        }
      }
      if (newlyArrivedBroadcast) {
        if (newlyArrivedBroadcast.hasAudio && !STATE.notifyMuted) {
          playBroadcastVoice(newlyArrivedBroadcast.broadcastId, true);
        } else {
          playNotifyChime('broadcast');
        }
      }

      updateDockUI();
      renderDockNotifyStack();
      const flyout = document.getElementById('sm-dock-server-flyout');
      if (flyout && flyout.classList.contains('is-open')) {
        renderDockServerFlyout();
      }

      if (prevCount !== null && nextCount > prevCount && !STATE.open) {
        if (STATE.pendingSlips.length === 0 && STATE.activeBroadcasts.length === 0 && STATE.badge.unreadPullCount > 0) {
          notifyToast(`🔔 ตัวละครที่ฝากขายออกแล้ว! มีรายการแจ้งเตือนใหม่ ${nextCount} รายการ — กดเพื่อตรวจสอบ`, true);
        }
      }
      STATE.lastBadgeCount = nextCount;
    } catch (_) {
      // keep silent on background poll
    } finally {
      STATE.badgePollInFlight = false;
    }
  }

  function setRefreshIndicator(refreshing) {
    const btn = document.getElementById('sm-modal-refresh-btn');
    if (!btn) return;
    if (refreshing) {
      btn.dataset.smRefreshing = '1';
      btn.textContent = '⏳ กำลังอัปเดต...';
      btn.style.opacity = '0.78';
    } else {
      delete btn.dataset.smRefreshing;
      btn.textContent = '🔄 รีเฟรช';
      btn.style.opacity = '';
    }
  }

  function isUserEditingInBody(body) {
    try {
      const el = document.activeElement;
      if (!el || !body || !body.contains(el)) return false;
      const tag = String(el.tagName || '').toUpperCase();
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    } catch (_) {
      return false;
    }
  }

  function tryRenderCachedTab(tabId, body) {
    if (!body) return false;
    if (tabId === 'my_listings') {
      if (!STATE.me) return false;
      renderMyListingsTab(body);
      return true;
    }
    if (tabId === 'bank_qr') {
      if (!STATE.me) return false;
      renderBankQrTab(body);
      return true;
    }
    if (tabId === 'pull_history') {
      if (!STATE.me) return false;
      renderPullHistoryTab(body);
      return true;
    }
    if (tabId === 'market') {
      if (STATE.selectedServerKey) {
        const entry = STATE.marketServerDetailMap[STATE.selectedServerKey];
        const cached = entry?.data || (STATE.marketServerDetail?.serverKey === STATE.selectedServerKey ? STATE.marketServerDetail : null);
        if (!cached) return false;
        STATE.marketServerDetail = cached;
        renderMarketServerDetailTab(body);
        return true;
      }
      const cachedServers = STATE.marketServers || STATE.dockMarketServers;
      if (!cachedServers) return false;
      STATE.marketServers = cachedServers;
      renderMarketServersTab(body);
      return true;
    }
    if (tabId === 'settle') {
      if (!STATE.unsettledData) return false;
      renderSettleTab(body);
      return true;
    }
    if (tabId === 'sales') {
      const qs = `?range=${encodeURIComponent(STATE.salesRange)}${STATE.salesRange === 'day' && STATE.salesDay ? '&day=' + encodeURIComponent(STATE.salesDay) : ''}`;
      const cached = STATE.salesDataMap[qs]?.data || STATE.salesData;
      if (!cached) return false;
      STATE.salesData = cached;
      renderSalesTab(body);
      return true;
    }
    if (tabId === 'broadcast') {
      if (!STATE.broadcastListData) return false;
      renderBroadcastTab(body);
      return true;
    }
    return false;
  }

  // ==================== MODAL OPEN / CLOSE & DATA LOAD ====================
  async function openModal(preferredTab = '', opts = {}) {
    hideToast();
    closeDockServerFlyout(true);
    const modal = document.getElementById('stock-money-modal');
    if (!modal) return;
    STATE.open = true;
    document.body.classList.add('sm-modal-open');
    modal.classList.add('is-open');

    if (opts && typeof opts.serverKey === 'string') {
      STATE.selectedServerKey = opts.serverKey;
    }

    if (preferredTab) {
      STATE.activeTab = preferredTab;
    } else if (Number(STATE.badge.unreadNotifyCount || 0) > 0) {
      STATE.activeTab = 'pull_history';
    } else if (STATE.isMerchant && STATE.activeTab === 'my_listings' && !STATE.me) {
      STATE.activeTab = 'market';
    }

    const meTabs = ['my_listings', 'bank_qr', 'pull_history'];
    const targetTab = (!STATE.isMerchant && !STATE.me && !meTabs.includes(STATE.activeTab))
      ? STATE.activeTab
      : ((!STATE.isMerchant && STATE.me && !meTabs.includes(STATE.activeTab)) ? 'my_listings' : STATE.activeTab);
    STATE.activeTab = targetTab;

    if (!STATE.me && !meTabs.includes(targetTab)) {
      // Cold open directly into a merchant tab: fetch /me + tab data in parallel (never serial!)
      const mePromise = loadMeData().then(() => {
        if (STATE.open && !STATE.isMerchant && ['market', 'settle', 'sales', 'broadcast'].includes(STATE.activeTab)) {
          return activateTab('my_listings', { skipMeFetch: true });
        }
      }).catch(() => {});
      await Promise.all([
        activateTab(targetTab, { forceRefresh: opts.forceRefresh }),
        mePromise
      ]);
      return;
    }

    // For meTabs (my_listings / bank_qr / pull_history) or warm cache, activateTab renders cached UI at once and fetches /me ONCE
    await activateTab(targetTab, { forceRefresh: opts.forceRefresh });
  }

  function closeModal() {
    cleanupVoiceRecorder();
    stopActiveVoicePlayback();
    STATE.open = false;
    setRefreshIndicator(false);
    document.body.classList.remove('sm-modal-open');
    const modal = document.getElementById('stock-money-modal');
    if (modal) modal.classList.remove('is-open');
    closeSubModal();
    STATE.pasteTarget = null;
    renderDockNotifyStack();
  }

  async function loadMeData() {
    const data = await apiFetch('/api/stock-money/me');
    STATE.me = data;
    STATE.meAt = Date.now();
    STATE.loggedIn = true;
    STATE.isMerchant = Boolean(data.isMerchant);
    STATE.pendingSlips = Array.isArray(data.pendingSlips) ? data.pendingSlips : STATE.pendingSlips;
    STATE.activeBroadcasts = Array.isArray(data.activeBroadcasts) ? data.activeBroadcasts : STATE.activeBroadcasts;
    STATE.badge.unreadNotifyCount = Number(data.stats?.unreadNotifyCount || 0);
    STATE.badge.unreadPullCount = Number(data.stats?.unreadPullCount || 0);
    STATE.badge.unreadSettlementCount = Number(data.stats?.unreadSettlementCount || 0);
    STATE.badge.unreadSlipCount = Array.isArray(STATE.pendingSlips) ? STATE.pendingSlips.length : 0;
    STATE.badge.unreadBroadcastCount = Number(data.stats?.unreadBroadcastCount || STATE.activeBroadcasts.length || 0);
    STATE.badge.activeTradeCount = Array.isArray(data.activeTrades) ? data.activeTrades.filter(t => t.status === 'running').length : 0;
    if (Array.isArray(data.activeTrades) && STATE.activeTrade) {
      const freshMatch = data.activeTrades.find(t => t.tradeId === STATE.activeTrade.tradeId);
      if (freshMatch) {
        STATE.activeTrade = freshMatch;
      } else if (STATE.activeTrade.status === 'running') {
        STATE.activeTrade = null;
        STATE.activeTradeId = '';
      }
    }
    STATE.lastBadgeCount = STATE.badge.unreadNotifyCount;
    if (!STATE.qrDraftDataUrl && data.bankQr?.qrImageDataUrl) {
      STATE.qrDraftDataUrl = data.bankQr.qrImageDataUrl;
    }
    updateDockUI();
    renderHeaderAndTabs();
    renderDockNotifyStack();
  }

  async function activateTab(tabId, opts = {}) {
    if (!STATE.isMerchant && ['market', 'settle', 'sales', 'broadcast'].includes(tabId) && STATE.me) {
      tabId = 'my_listings';
    }
    if (tabId !== 'broadcast') {
      cleanupVoiceRecorder();
    }
    STATE.activeTab = tabId;
    STATE.pasteTarget = tabId === 'bank_qr' ? { type: 'qr' } : null;
    renderHeaderAndTabs();

    const body = document.getElementById('sm-modal-body');
    if (!body) return;

    const seq = ++STATE.tabLoadSeq;
    const renderedCached = tryRenderCachedTab(tabId, body);
    if (!renderedCached) {
      body.innerHTML = '<div class="sm-empty">⏳ กำลังโหลดข้อมูล...</div>';
    }
    setRefreshIndicator(true);

    try {
      if (tabId === 'my_listings') {
        if (!opts.skipMeFetch || !STATE.me) await loadMeData();
        if (seq !== STATE.tabLoadSeq || !STATE.open || STATE.activeTab !== tabId) return;
        if (renderedCached && isUserEditingInBody(body)) return;
        renderMyListingsTab(body);
      } else if (tabId === 'bank_qr') {
        if (!opts.skipMeFetch || !STATE.me) await loadMeData();
        if (seq !== STATE.tabLoadSeq || !STATE.open || STATE.activeTab !== tabId) return;
        if (renderedCached && isUserEditingInBody(body)) return;
        renderBankQrTab(body);
      } else if (tabId === 'pull_history') {
        if (!opts.skipMeFetch || !STATE.me) await loadMeData();
        if (seq !== STATE.tabLoadSeq || !STATE.open || STATE.activeTab !== tabId) return;
        if (!(renderedCached && isUserEditingInBody(body))) {
          renderPullHistoryTab(body);
        }
        if (Number(STATE.me?.stats?.unreadPullCount || 0) > 0) {
          apiFetch('/api/stock-money/mark-seen', { method: 'POST', body: { includeSettlements: false } }).then(() => {
            const clearedPulls = Number(STATE.badge.unreadPullCount || 0);
            STATE.badge.unreadPullCount = 0;
            STATE.badge.unreadNotifyCount = Math.max(0, Number(STATE.badge.unreadNotifyCount || 0) - clearedPulls);
            STATE.lastBadgeCount = STATE.badge.unreadNotifyCount;
            if (STATE.me && STATE.me.stats) {
              STATE.me.stats.unreadPullCount = 0;
              STATE.me.stats.unreadNotifyCount = STATE.badge.unreadNotifyCount;
            }
            updateDockUI();
            renderHeaderAndTabs();
          }).catch(() => {});
        }
      } else if (tabId === 'market') {
        if (STATE.selectedServerKey) {
          await loadMarketServerDetail(STATE.selectedServerKey);
          if (seq !== STATE.tabLoadSeq || !STATE.open || STATE.activeTab !== tabId) return;
          if (renderedCached && isUserEditingInBody(body)) return;
          renderMarketServerDetailTab(body);
        } else {
          await loadMarketServers();
          if (seq !== STATE.tabLoadSeq || !STATE.open || STATE.activeTab !== tabId) return;
          if (renderedCached && isUserEditingInBody(body)) return;
          renderMarketServersTab(body);
        }
      } else if (tabId === 'settle') {
        STATE.unsettledData = await apiFetch('/api/stock-money/merchant/unsettled');
        STATE.unsettledDataAt = Date.now();
        if (seq !== STATE.tabLoadSeq || !STATE.open || STATE.activeTab !== tabId) return;
        if (renderedCached && isUserEditingInBody(body)) return;
        renderSettleTab(body);
      } else if (tabId === 'sales') {
        await loadSalesSummary();
        if (seq !== STATE.tabLoadSeq || !STATE.open || STATE.activeTab !== tabId) return;
        if (renderedCached && isUserEditingInBody(body)) return;
        renderSalesTab(body);
      } else if (tabId === 'broadcast') {
        STATE.broadcastListData = await apiFetch('/api/stock-money/broadcast/list');
        STATE.broadcastListDataAt = Date.now();
        if (seq !== STATE.tabLoadSeq || !STATE.open || STATE.activeTab !== tabId) return;
        if (renderedCached && isUserEditingInBody(body)) return;
        renderBroadcastTab(body);
      }
    } catch (e) {
      if (seq !== STATE.tabLoadSeq || !STATE.open || STATE.activeTab !== tabId) return;
      if (renderedCached) {
        notifyToast('⚠️ รีเฟรชข้อมูลไม่สำเร็จ: ' + (e.message || 'error'));
      } else {
        body.innerHTML = `<div class="sm-empty" style="color:#fca5a5;">⚠️ โหลดข้อมูลไม่สำเร็จ: ${esc(e.message)}</div>`;
      }
    } finally {
      if (seq === STATE.tabLoadSeq) {
        setRefreshIndicator(false);
      }
    }
  }

  function renderShellLoading() {
    const body = document.getElementById('sm-modal-body');
    if (body) body.innerHTML = '<div class="sm-empty">⏳ กำลังเชื่อมต่อระบบฝากขายเอม...</div>';
  }

  function renderHeaderAndTabs() {
    const userPill = document.getElementById('sm-header-user');
    const rolePill = document.getElementById('sm-header-role');
    const liveBtn = document.getElementById('sm-header-live-trade');
    const tabsEl = document.getElementById('sm-tabs-bar');

    if (userPill) {
      userPill.textContent = STATE.me?.username ? `👤 ${STATE.me.username}` : '';
    }
    if (rolePill) {
      rolePill.className = 'sm-role-badge ' + (STATE.isMerchant ? 'is-merchant' : 'is-user');
      rolePill.textContent = STATE.isMerchant ? '🏪 พ่อค้าแม่ค้า (Merchant)' : '📦 ผู้ฝากขาย';
    }
    const runningTrade = (STATE.me?.activeTrades || []).find(t => t.status === 'running') || (STATE.activeTrade?.status === 'running' ? STATE.activeTrade : null);
    if (liveBtn) {
      if (runningTrade) {
        liveBtn.hidden = false;
        liveBtn.onclick = () => openLiveTradeTracker(runningTrade.tradeId);
      } else {
        liveBtn.hidden = true;
      }
    }

    if (!tabsEl) return;
    const unread = Number(STATE.badge.unreadNotifyCount || 0);
    const mUnsettled = Number(STATE.me?.merchantSummary?.unsettledCount || 0);

    let html = `
      <button type="button" class="sm-tab-btn ${STATE.activeTab === 'my_listings' ? 'is-active' : ''}" data-sm-tab="my_listings">
        📦 ฝากขายของฉัน
      </button>
      <button type="button" class="sm-tab-btn ${STATE.activeTab === 'bank_qr' ? 'is-active' : ''}" data-sm-tab="bank_qr">
        🏦 QR รับเงิน ${STATE.me?.bankQr?.qrImageDataUrl ? '<span style="color:#6ee7b7;">✓</span>' : '<span style="color:#fde68a;">!</span>'}
      </button>
      <button type="button" class="sm-tab-btn ${STATE.activeTab === 'pull_history' ? 'is-active' : ''}" data-sm-tab="pull_history">
        🧾 ประวัติโดนดึง &amp; สลิป
        ${unread > 0 ? `<span class="sm-tab-pill-red">${unread > 99 ? '99+' : unread}</span>` : ''}
      </button>
    `;

    if (STATE.isMerchant) {
      html += `
        <div class="sm-tab-divider"></div>
        <button type="button" class="sm-tab-btn is-merchant-tab ${STATE.activeTab === 'market' ? 'is-active' : ''}" data-sm-tab="market">
          🏪 ตลาดฝากขาย (แยกเซิร์ฟ)
        </button>
        <button type="button" class="sm-tab-btn is-merchant-tab ${STATE.activeTab === 'settle' ? 'is-active' : ''}" data-sm-tab="settle">
          💳 เคลียร์ยอด &amp; สลิป
          ${mUnsettled > 0 ? `<span class="sm-tab-pill-amber">${mUnsettled}</span>` : ''}
        </button>
        <button type="button" class="sm-tab-btn is-merchant-tab ${STATE.activeTab === 'sales' ? 'is-active' : ''}" data-sm-tab="sales">
          📊 สรุปยอดขายพ่อค้า
        </button>
        <button type="button" class="sm-tab-btn is-merchant-tab ${STATE.activeTab === 'broadcast' ? 'is-active' : ''}" data-sm-tab="broadcast">
          📢 ประกาศรับเอม
        </button>
      `;
    }
    tabsEl.innerHTML = html;
    tabsEl.querySelectorAll('[data-sm-tab]').forEach(btn => {
      btn.onclick = () => {
        const t = btn.getAttribute('data-sm-tab');
        if (t === 'market' && STATE.activeTab === 'market') {
          STATE.selectedServerKey = '';
        }
        activateTab(t);
      };
    });
  }

  // ==================== TAB 1: MY LISTINGS (CONSIGNOR) ====================
  function renderMyListingsTab(container) {
    const prevScrollTop = container ? (container.scrollTop || 0) : 0;
    const me = STATE.me || {};
    const stats = me.stats || {};
    const myListings = Array.isArray(me.myListings) ? me.myListings : [];
    const localProfiles = Array.isArray(me.localProfiles) ? me.localProfiles : [];
    const curMachineKey = String(me.currentMachineKey || '');

    const listingByProfileId = new Map();
    const otherMachineListings = [];
    for (const l of myListings) {
      if (l.status === 'active' && l.machineKey === curMachineKey) {
        listingByProfileId.set(String(l.profileId), l);
      } else if (l.status === 'active') {
        otherMachineListings.push(l);
      }
    }

    const computeRowDraftState = (p) => {
      const listed = listingByProfileId.get(p.profileId);
      const savedKeep = listed ? Number(listed.keepZeny || 0) : 0;
      const savedNote = listed ? String(listed.note || '') : '';
      const draft = STATE.listingDrafts[p.profileId] || null;
      const keepStr = (draft && draft.keepZeny !== undefined) ? String(draft.keepZeny) : String(savedKeep);
      const keepVal = Math.max(0, Math.floor(Number(keepStr || 0) || 0));
      const noteVal = (draft && draft.note !== undefined) ? String(draft.note) : savedNote;
      const keepDirty = Boolean(draft && draft.keepZeny !== undefined && keepVal !== savedKeep);
      const noteDirty = Boolean(draft && draft.note !== undefined && noteVal.trim() !== savedNote.trim());
      return {
        listed,
        savedKeep,
        savedNote,
        keepStr,
        keepVal,
        noteVal,
        keepDirty,
        noteDirty,
        isDirty: keepDirty || noteDirty,
        avail: Math.max(0, Number(p.totalCoins || 0) - keepVal)
      };
    };

    const getAllDirtyProfiles = () => localProfiles.filter(p => computeRowDraftState(p).isDirty);
    const dirtyAll = getAllDirtyProfiles();

    const q = STATE.listingSearch.trim().toLowerCase();
    const sortedLocal = localProfiles
      .filter(p => {
        if (!q) return true;
        return `${p.profileName} ${p.charName} ${p.serverName}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aListed = listingByProfileId.has(a.profileId) ? 1 : 0;
        const bListed = listingByProfileId.has(b.profileId) ? 1 : 0;
        if (bListed !== aListed) return bListed - aListed;
        if (b.isOnline !== a.isOnline) return (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0);
        return (b.totalCoins || 0) - (a.totalCoins || 0);
      });

    let html = `
      <div class="sm-kpi-grid">
        <div class="sm-kpi sky">
          <div class="sm-kpi-label">ตัวละครที่ฝากขายอยู่</div>
          <div class="sm-kpi-val">${fmtNum(stats.activeListingCount)} ตัว</div>
          <div class="sm-kpi-sub">ซิงค์ยอดเงินและสถานะอัตโนมัติทุก 25 วิ</div>
        </div>
        <div class="sm-kpi gold">
          <div class="sm-kpi-label">เอมรวมที่ฝากขายพร้อมดึง</div>
          <div class="sm-kpi-val">${fmtNum(stats.activeListedZeny)} Z</div>
          <div class="sm-kpi-sub">หักส่วนที่ตั้ง "เก็บติดตัว" แล้ว</div>
        </div>
        <div class="sm-kpi amber">
          <div class="sm-kpi-label">ยอดโดนดึง (รอพ่อค้าเคลียร์)</div>
          <div class="sm-kpi-val">${fmtNum(stats.unsettledZeny)} Z</div>
          <div class="sm-kpi-sub">${fmtNum(stats.unsettledCount)} รายการที่ยังไม่เคลียร์</div>
        </div>
        <div class="sm-kpi green">
          <div class="sm-kpi-label">เคลียร์ยอดรับเงินแล้ว</div>
          <div class="sm-kpi-val">${fmtThb(stats.totalPaidThb)}</div>
          <div class="sm-kpi-sub">ยอดเอมที่เคลียร์แล้ว ${fmtNum(stats.settledZeny)} Z</div>
        </div>
      </div>
    `;

    if (!me.bankQr || !me.bankQr.qrImageDataUrl) {
      html += `
        <div class="sm-banner warn">
          <span>⚠️ คุณยังไม่ได้อัปโหลด <b>QR Code รับเงินธนาคาร</b> — แนะนำให้อัปโหลดไว้ เพื่อให้พ่อค้าสแกนโอนเงินและส่งสลิปเคลียร์ยอดได้ทันที</span>
          <button type="button" class="sm-btn gold sm" id="sm-go-qr-btn">🏦 ไปอัปโหลด QR รับเงิน</button>
        </div>
      `;
    }

    if (otherMachineListings.length > 0) {
      html += `
        <div class="sm-card">
          <div class="sm-card-header">
            <div class="sm-card-title">🖥️ ตัวละครที่ฝากขายจากเครื่องอื่นของคุณ (${otherMachineListings.length} ตัว)</div>
          </div>
          <div class="sm-table-wrap">
            <table class="sm-table">
              <thead><tr><th>เครื่อง</th><th>เซิร์ฟเวอร์</th><th>ตัวละคร</th><th>ยอดพร้อมดึง</th><th>สถานะ</th><th></th></tr></thead>
              <tbody>
                ${otherMachineListings.map(l => `
                  <tr>
                    <td><span class="sm-pill sky">${esc(l.machineName || l.machineKey)}</span></td>
                    <td>${esc(l.serverName)}</td>
                    <td><b>${esc(l.charName || l.profileName)}</b> <span class="sm-muted">Lv.${l.baseLv}</span></td>
                    <td class="sm-zeny">${fmtNum(l.availableZeny)} Z</td>
                    <td>${l.isOnline ? '<span class="sm-pill online">🟢 ออนไลน์</span>' : '<span class="sm-pill offline">⚫ ออฟไลน์</span>'}</td>
                    <td style="text-align:right;"><button type="button" class="sm-btn danger sm" data-sm-remove-listing="${esc(l.listingId)}">🛑 ถอนออก</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    html += `
      <div class="sm-card">
        <div class="sm-card-header">
          <div>
            <div class="sm-card-title">📦 เลือกตัวละครบนเครื่องนี้วางฝากขาย (${localProfiles.length} โปรไฟล์)</div>
            <div class="sm-muted">เมื่อวางฝากขายแล้ว พ่อค้าแม่ค้าจะเห็นตัวละครของคุณจัดกลุ่มตามเซิร์ฟเวอร์ และสามารถสั่งดึงเอมข้ามเครื่องได้เมื่อจอออนไลน์อยู่</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <button type="button" class="sm-btn gold sm" id="sm-save-all-dirty-btn" ${dirtyAll.length > 0 ? '' : 'hidden'}>💾 บันทึกทั้งหมดที่แก้ (${dirtyAll.length} ตัว)</button>
            <input type="text" class="sm-input" id="sm-listing-search" placeholder="🔍 ค้นหาชื่อตัวละคร / เซิร์ฟ..." value="${esc(STATE.listingSearch)}" style="width:230px;">
          </div>
        </div>
        ${sortedLocal.length === 0 ? '<div class="sm-empty">ไม่พบโปรไฟล์ที่ตรงเงื่อนไข</div>' : `
          <div class="sm-table-wrap">
            <table class="sm-table">
              <thead>
                <tr>
                  <th>สถานะ</th>
                  <th>ตัวละคร / โปรไฟล์</th>
                  <th>เซิร์ฟเวอร์</th>
                  <th>ยอดเอม (ตัว+คลัง)</th>
                  <th>เก็บติดตัว (Keep)</th>
                  <th>หมายเหตุ</th>
                  <th style="text-align:right;">การจัดการ</th>
                </tr>
              </thead>
              <tbody>
                ${sortedLocal.map(p => {
                  const st = computeRowDraftState(p);
                  const listed = st.listed;
                  return `
                    <tr data-sm-row-pid="${esc(p.profileId)}" style="${listed ? 'background:rgba(16,185,129,0.07);' : ''}">
                      <td>
                        ${listed ? '<span class="sm-pill online" style="margin-bottom:4px;">📌 กำลังฝากขาย</span><br>' : ''}
                        ${p.isOnline ? '<span class="sm-pill online">🟢 ออนไลน์</span>' : (p.isRunning ? '<span class="sm-pill warn">🟡 หน้าล็อบบี้</span>' : '<span class="sm-pill offline">⚫ ออฟไลน์</span>')}
                        ${!p.canTrade ? `<div style="font-size:10.5px;color:#fca5a5;margin-top:3px;">🔒 ${esc(p.tradeLockMsg || 'ยังไม่ปลดล็อกเทรด')}</div>` : ''}
                      </td>
                      <td>
                        <div style="font-weight:800;color:#f8fafc;">${esc(p.charName || p.profileName)}</div>
                        <div class="sm-muted">${esc(p.profileName)} · Lv.${p.baseLv} ${p.charClass ? '· ' + esc(p.charClass) : ''} ${p.channel ? '· CH ' + p.channel : ''}</div>
                      </td>
                      <td><span class="sm-pill sky">${esc(p.serverName)}</span></td>
                      <td>
                        <div class="sm-zeny">${fmtNum(p.totalCoins)} Z</div>
                        <div class="sm-muted" style="font-size:11px;">ตัว ${fmtShortZ(p.freeGold)} · คลัง ${fmtShortZ(p.vaultCoins)} <span data-sm-avail-wrap-for="${esc(p.profileId)}" ${(listed || st.isDirty) ? '' : 'hidden'}>· ขายได้ <b style="color:#6ee7b7;" data-sm-avail-for="${esc(p.profileId)}">${fmtShortZ(st.avail)}</b></span></div>
                      </td>
                      <td>
                        <input type="number" class="sm-input ${st.keepDirty ? 'is-dirty' : ''}" min="0" step="10000" value="${esc(st.keepStr)}" data-sm-keep-for="${esc(p.profileId)}" style="width:110px;padding:5px 8px;font-size:12px;">
                      </td>
                      <td>
                        <input type="text" class="sm-input ${st.noteDirty ? 'is-dirty' : ''}" maxlength="80" placeholder="หมายเหตุ (ไม่บังคับ)" value="${esc(st.noteVal)}" data-sm-note-for="${esc(p.profileId)}" style="width:140px;padding:5px 8px;font-size:12px;">
                      </td>
                      <td style="text-align:right;white-space:nowrap;">
                        ${listed ? `
                          <button type="button" class="sm-btn sky sm" data-sm-upsert-profile="${esc(p.profileId)}">💾 อัปเดต</button>
                          <button type="button" class="sm-btn danger sm" data-sm-remove-listing="${esc(listed.listingId)}" data-sm-remove-pid="${esc(p.profileId)}">🛑 ถอน</button>
                        ` : `
                          <button type="button" class="sm-btn green sm" data-sm-upsert-profile="${esc(p.profileId)}">💰 วางฝากขาย</button>
                        `}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    container.innerHTML = html;
    container.scrollTop = prevScrollTop;

    const refreshDirtyHeaderBtn = () => {
      const saveAllBtn = container.querySelector('#sm-save-all-dirty-btn');
      if (!saveAllBtn) return;
      const dirtyList = getAllDirtyProfiles();
      if (dirtyList.length > 0) {
        saveAllBtn.hidden = false;
        saveAllBtn.textContent = `💾 บันทึกทั้งหมดที่แก้ (${dirtyList.length} ตัว)`;
      } else {
        saveAllBtn.hidden = true;
      }
    };

    const profileById = new Map(localProfiles.map(x => [String(x.profileId), x]));
    container.querySelectorAll('[data-sm-keep-for]').forEach(inp => {
      inp.oninput = () => {
        const pid = inp.getAttribute('data-sm-keep-for');
        if (!STATE.listingDrafts[pid]) STATE.listingDrafts[pid] = {};
        STATE.listingDrafts[pid].keepZeny = inp.value;
        const prof = profileById.get(pid);
        if (prof) {
          const st = computeRowDraftState(prof);
          inp.classList.toggle('is-dirty', st.keepDirty);
          const avEl = container.querySelector(`[data-sm-avail-for="${CSS.escape(pid)}"]`);
          const avWrap = container.querySelector(`[data-sm-avail-wrap-for="${CSS.escape(pid)}"]`);
          if (avEl) avEl.textContent = fmtShortZ(st.avail);
          if (avWrap) avWrap.hidden = !(st.listed || st.isDirty);
          if (!st.keepDirty && !st.noteDirty) delete STATE.listingDrafts[pid];
        }
        refreshDirtyHeaderBtn();
      };
    });

    container.querySelectorAll('[data-sm-note-for]').forEach(inp => {
      inp.oninput = () => {
        const pid = inp.getAttribute('data-sm-note-for');
        if (!STATE.listingDrafts[pid]) STATE.listingDrafts[pid] = {};
        STATE.listingDrafts[pid].note = inp.value;
        const prof = profileById.get(pid);
        if (prof) {
          const st = computeRowDraftState(prof);
          inp.classList.toggle('is-dirty', st.noteDirty);
          if (!st.keepDirty && !st.noteDirty) delete STATE.listingDrafts[pid];
        }
        refreshDirtyHeaderBtn();
      };
    });

    const saveAllBtn = container.querySelector('#sm-save-all-dirty-btn');
    if (saveAllBtn) {
      saveAllBtn.onclick = async () => {
        const list = getAllDirtyProfiles();
        if (list.length === 0) return;
        saveAllBtn.disabled = true;
        saveAllBtn.textContent = `⏳ กำลังบันทึก ${list.length} รายการ...`;
        let okCount = 0;
        let lastErr = '';
        for (const p of list) {
          const keepEl = container.querySelector(`[data-sm-keep-for="${CSS.escape(p.profileId)}"]`);
          const noteEl = container.querySelector(`[data-sm-note-for="${CSS.escape(p.profileId)}"]`);
          const st = computeRowDraftState(p);
          const keepZeny = keepEl ? Math.max(0, Math.floor(Number(keepEl.value || 0) || 0)) : st.keepVal;
          const note = noteEl ? String(noteEl.value || '').trim() : st.noteVal.trim();
          try {
            await apiFetch('/api/stock-money/listing/upsert', {
              method: 'POST',
              body: { profileId: p.profileId, keepZeny, note }
            });
            delete STATE.listingDrafts[p.profileId];
            okCount++;
          } catch (e) {
            lastErr = e.message;
          }
        }
        if (okCount > 0) {
          notifyToast(`✅ บันทึกข้อมูลฝากขายสำเร็จ ${okCount}/${list.length} ตัว` + (lastErr ? ` (บางรายการผิดพลาด: ${lastErr})` : '!'));
          await loadMeData();
          renderMyListingsTab(container);
        } else {
          notifyToast('⚠️ บันทึกไม่สำเร็จ: ' + (lastErr || 'unknown'));
          saveAllBtn.disabled = false;
          refreshDirtyHeaderBtn();
        }
      };
    }

    const goQr = container.querySelector('#sm-go-qr-btn');
    if (goQr) goQr.onclick = () => activateTab('bank_qr');

    const searchInput = container.querySelector('#sm-listing-search');
    if (searchInput) {
      searchInput.oninput = () => {
        STATE.listingSearch = searchInput.value;
        renderMyListingsTab(container);
        const refocus = container.querySelector('#sm-listing-search');
        if (refocus) {
          refocus.focus();
          refocus.setSelectionRange(refocus.value.length, refocus.value.length);
        }
      };
    }

    container.querySelectorAll('[data-sm-upsert-profile]').forEach(btn => {
      btn.onclick = async () => {
        const pid = btn.getAttribute('data-sm-upsert-profile');
        const keepEl = container.querySelector(`[data-sm-keep-for="${CSS.escape(pid)}"]`);
        const noteEl = container.querySelector(`[data-sm-note-for="${CSS.escape(pid)}"]`);
        const keepZeny = Math.max(0, Math.floor(Number(keepEl?.value || 0) || 0));
        const note = String(noteEl?.value || '').trim();
        btn.disabled = true;
        try {
          await apiFetch('/api/stock-money/listing/upsert', {
            method: 'POST',
            body: { profileId: pid, keepZeny, note }
          });
          // Only clear draft for the row that was just saved — preserve unsaved edits on ALL other rows!
          delete STATE.listingDrafts[pid];
          notifyToast('✅ บันทึกตัวละครเข้าสู่ระบบฝากขายเอมเรียบร้อย!');
          await loadMeData();
          renderMyListingsTab(container);
        } catch (e) {
          notifyToast('⚠️ ไม่สำเร็จ: ' + e.message);
          btn.disabled = false;
        }
      };
    });

    container.querySelectorAll('[data-sm-remove-listing]').forEach(btn => {
      btn.onclick = async () => {
        const lid = btn.getAttribute('data-sm-remove-listing');
        const pid = btn.getAttribute('data-sm-remove-pid');
        btn.disabled = true;
        try {
          await apiFetch('/api/stock-money/listing/remove', {
            method: 'POST',
            body: { listingId: lid }
          });
          if (pid) delete STATE.listingDrafts[pid];
          notifyToast('🛑 ถอนตัวละครออกจากการฝากขายแล้ว');
          await loadMeData();
          renderMyListingsTab(container);
        } catch (e) {
          notifyToast('⚠️ ถอนออกไม่สำเร็จ: ' + e.message);
          btn.disabled = false;
        }
      };
    });
  }

  // ==================== TAB 2: BANK QR CODE (CONSIGNOR) ====================
  function renderBankQrTab(container) {
    const qr = STATE.me?.bankQr || {};
    const previewUrl = STATE.qrDraftDataUrl || qr.qrImageDataUrl || '';

    container.innerHTML = `
      <div class="sm-card">
        <div class="sm-card-header">
          <div>
            <div class="sm-card-title">🏦 ตั้งค่าบัญชีธนาคาร &amp; อัปโหลด QR Code รับเงิน</div>
            <div class="sm-muted">เมื่อพ่อค้าดึงเอมจากตัวละครของคุณ พ่อค้าจะเห็น QR Code นี้เพื่อสแกนโอนเงินและอัปโหลดสลิปกลับมาให้คุณตรวจสอบ</div>
          </div>
        </div>

        <div class="sm-qr-grid">
          <div style="display:flex;flex-direction:column;gap:11px;">
            <div>
              <label class="sm-muted" style="display:block;margin-bottom:4px;">ธนาคาร / พร้อมเพย์</label>
              <input type="text" class="sm-input" id="sm-qr-bank" list="sm-thai-banks" placeholder="เช่น กสิกรไทย (KBank), พร้อมเพย์" value="${esc(qr.bankName || '')}" style="width:100%;">
              <datalist id="sm-thai-banks">
                <option value="กสิกรไทย (KBank)">
                <option value="ไทยพาณิชย์ (SCB)">
                <option value="กรุงไทย (KTB)">
                <option value="กรุงเทพ (BBL)">
                <option value="กรุงศรีอยุธยา (BAY)">
                <option value="ทหารไทยธนชาต (ttb)">
                <option value="ออมสิน (GSB)">
                <option value="พร้อมเพย์ (PromptPay)">
                <option value="TrueMoney Wallet">
              </datalist>
            </div>
            <div>
              <label class="sm-muted" style="display:block;margin-bottom:4px;">ชื่อบัญชีผู้รับเงิน</label>
              <input type="text" class="sm-input" id="sm-qr-acc-name" placeholder="ชื่อ-นามสกุล เจ้าของบัญชี" value="${esc(qr.accountName || '')}" style="width:100%;">
            </div>
            <div>
              <label class="sm-muted" style="display:block;margin-bottom:4px;">เลขที่บัญชี / เบอร์พร้อมเพย์</label>
              <input type="text" class="sm-input" id="sm-qr-acc-no" placeholder="xxx-x-xxxxx-x" value="${esc(qr.accountNo || '')}" style="width:100%;">
            </div>
            <div>
              <label class="sm-muted" style="display:block;margin-bottom:4px;">หมายเหตุเพิ่มเติม (เช่น ช่องทางติดต่อ / เวลาสะดวก)</label>
              <input type="text" class="sm-input" id="sm-qr-note" placeholder="ระบุเพิ่มเติม (ไม่บังคับ)" value="${esc(qr.note || '')}" style="width:100%;">
            </div>

            <div class="sm-dropzone" id="sm-qr-dropzone">
              <div style="font-size:24px;margin-bottom:4px;">📷</div>
              <div style="font-weight:800;color:#fef3c7;">คลิกเลือกรูป QR Code · ลากไฟล์มาวาง · หรือกด <code>Ctrl+V</code> วางรูปได้เลย</div>
              <div class="sm-muted" style="margin-top:4px;">รองรับ PNG / JPG / WEBP (ระบบบีบอัดรูปให้อัตโนมัติ)</div>
              <input type="file" id="sm-qr-file-input" accept="image/*" style="display:none;">
            </div>

            <div style="display:flex;gap:8px;justify-content:flex-end;">
              <button type="button" class="sm-btn gold" id="sm-qr-save-btn">💾 บันทึกข้อมูล &amp; QR รับเงิน</button>
            </div>
          </div>

          <div class="sm-qr-box" style="justify-content:center;min-height:300px;">
            <div style="font-weight:800;color:#fde68a;font-size:13.5px;">ตัวอย่างที่พ่อค้าจะเห็นเวลาโอนเงิน</div>
            ${previewUrl ? `
              <img src="${previewUrl}" class="sm-qr-preview-img" id="sm-qr-preview-el" alt="Bank QR">
              <div class="sm-muted">คลิกที่รูปเพื่อขยายเต็มจอ</div>
            ` : `
              <div style="padding:40px 14px;color:#64748b;font-size:13px;">ยังไม่มีรูป QR Code<br>กรุณาอัปโหลดหรือกด Ctrl+V วางรูป</div>
            `}
            <div style="font-size:12.5px;color:#cbd5e1;margin-top:4px;">
              <div><b>${esc(qr.bankName || '-')}</b></div>
              <div>${esc(qr.accountName || '')} ${qr.accountNo ? '· ' + esc(qr.accountNo) : ''}</div>
              ${qr.updatedAt ? `<div class="sm-muted" style="font-size:11px;margin-top:3px;">อัปเดตล่าสุด: ${fmtTime(qr.updatedAt)}</div>` : ''}
            </div>
          </div>
        </div>
      </div>
    `;

    const dz = container.querySelector('#sm-qr-dropzone');
    const fileInput = container.querySelector('#sm-qr-file-input');
    const prevImg = container.querySelector('#sm-qr-preview-el');
    if (prevImg) prevImg.onclick = () => openLightbox(previewUrl, '🏦 QR Code รับเงินของคุณ');

    const handleFile = async (file) => {
      try {
        const dataUrl = await compressImageFileToDataUrl(file);
        STATE.qrDraftDataUrl = dataUrl;
        // Preserve typed fields before re-render
        const snap = {
          bankName: container.querySelector('#sm-qr-bank')?.value || '',
          accountName: container.querySelector('#sm-qr-acc-name')?.value || '',
          accountNo: container.querySelector('#sm-qr-acc-no')?.value || '',
          note: container.querySelector('#sm-qr-note')?.value || ''
        };
        if (STATE.me) STATE.me.bankQr = { ...(STATE.me.bankQr || {}), ...snap };
        renderBankQrTab(container);
        notifyToast('📷 โหลดรูป QR แล้ว — กดปุ่ม "💾 บันทึกข้อมูล & QR รับเงิน" เพื่อยืนยัน');
      } catch (e) {
        notifyToast('⚠️ ' + e.message);
      }
    };

    dz.onclick = () => fileInput.click();
    dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('is-drag'); };
    dz.ondragleave = () => dz.classList.remove('is-drag');
    dz.ondrop = (e) => {
      e.preventDefault();
      dz.classList.remove('is-drag');
      const f = e.dataTransfer?.files?.[0];
      if (f) handleFile(f);
    };
    fileInput.onchange = () => {
      const f = fileInput.files?.[0];
      if (f) handleFile(f);
    };

    const saveBtn = container.querySelector('#sm-qr-save-btn');
    saveBtn.onclick = async () => {
      const bankName = container.querySelector('#sm-qr-bank')?.value?.trim() || '';
      const accountName = container.querySelector('#sm-qr-acc-name')?.value?.trim() || '';
      const accountNo = container.querySelector('#sm-qr-acc-no')?.value?.trim() || '';
      const note = container.querySelector('#sm-qr-note')?.value?.trim() || '';
      const qrImageDataUrl = STATE.qrDraftDataUrl || STATE.me?.bankQr?.qrImageDataUrl || '';
      if (!qrImageDataUrl && !accountNo) {
        notifyToast('⚠️ กรุณาอัปโหลดรูป QR Code หรือกรอกเลขบัญชีก่อนบันทึก');
        return;
      }
      saveBtn.disabled = true;
      try {
        await apiFetch('/api/stock-money/bank-qr', {
          method: 'POST',
          body: { bankName, accountName, accountNo, note, qrImageDataUrl }
        });
        notifyToast('✅ บันทึก QR Code รับเงินเรียบร้อยแล้ว!');
        await loadMeData();
        renderBankQrTab(container);
      } catch (e) {
        notifyToast('⚠️ บันทึกไม่สำเร็จ: ' + e.message);
        saveBtn.disabled = false;
      }
    };
  }

  // ==================== TAB 3: PULL HISTORY & SLIPS (CONSIGNOR) ====================
  function renderPullHistoryTab(container) {
    const me = STATE.me || {};
    const stats = me.stats || {};
    const pulls = Array.isArray(me.myPulls) ? me.myPulls : [];
    const settlements = Array.isArray(me.mySettlements) ? me.mySettlements : [];
    const pendingSlips = Array.isArray(me.pendingSlips) ? me.pendingSlips : (Array.isArray(STATE.pendingSlips) ? STATE.pendingSlips : []);

    let html = `
      <div class="sm-kpi-grid">
        <div class="sm-kpi amber">
          <div class="sm-kpi-label">ยอดโดนดึง (รอพ่อค้าเคลียร์)</div>
          <div class="sm-kpi-val">${fmtNum(stats.unsettledZeny)} Z</div>
          <div class="sm-kpi-sub">${fmtNum(stats.unsettledCount)} รายการ</div>
        </div>
        <div class="sm-kpi green">
          <div class="sm-kpi-label">ยอดเอมที่เคลียร์แล้วทั้งหมด</div>
          <div class="sm-kpi-val">${fmtNum(stats.settledZeny)} Z</div>
          <div class="sm-kpi-sub">รับโอนแล้วรวม ${fmtThb(stats.totalPaidThb)}</div>
        </div>
        <div class="sm-kpi sky">
          <div class="sm-kpi-label">จำนวนครั้งที่โดนดึงทั้งหมด</div>
          <div class="sm-kpi-val">${fmtNum(pulls.length)} ครั้ง</div>
          <div class="sm-kpi-sub">ตรวจสอบชื่อพ่อค้าและสลิปโอนเงินได้ทุกครั้ง</div>
        </div>
      </div>

      ${pendingSlips.length > 0 ? `
        <div class="sm-unacked-slip-banner">
          <div style="font-size:13px;font-weight:800;color:#6ee7b7;">🔔 มีสลิปโอนเงินใหม่ที่รอคุณกดรับทราบ (${pendingSlips.length} รอบ)</div>
          ${pendingSlips.map(ps => `
            <div class="sm-unacked-slip-row">
              <div style="font-size:12px;color:#e2e8f0;">
                🏪 <b style="color:#fde68a;">${esc(ps.merchantUsername)}</b> · <span class="sm-zeny">${fmtNum(ps.totalZeny)} Z</span> · <b style="color:#6ee7b7;">${fmtThb(ps.paidThb)}</b> · ${fmtTime(ps.createdAt)}
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${ps.hasSlip ? `<button type="button" class="sm-btn sky sm" data-sm-view-slip="${esc(ps.settlementId)}">🧾 ดูสลิป</button>` : ''}
                <button type="button" class="sm-btn green sm" data-sm-ack-slip-tab="${esc(ps.settlementId)}">✅ รับทราบ</button>
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <div class="sm-card">
        <div class="sm-card-header">
          <div class="sm-card-title">🧾 รายการตัวละครที่โดนดึงเอมออกไป</div>
        </div>
        ${pulls.length === 0 ? '<div class="sm-empty">ยังไม่มีรายการโดนดึงเอมจากตัวละครที่คุณฝากขาย</div>' : `
          <div class="sm-table-wrap">
            <table class="sm-table">
              <thead>
                <tr>
                  <th>เวลา</th>
                  <th>เซิร์ฟเวอร์</th>
                  <th>ตัวละครของเรา</th>
                  <th>พ่อค้าที่ดึงไป</th>
                  <th>จำนวนเอมที่ดึงจริง</th>
                  <th>สถานะเคลียร์ยอด</th>
                  <th style="text-align:right;">สลิป / จัดการ</th>
                </tr>
              </thead>
              <tbody>
                ${pulls.map(p => {
                  const isSelfCleared = String(p.settlementId || '').startsWith('cset_');
                  const paidLabel = Number(p.settlementPaidThb || p.paidThb || 0) > 0 ? fmtThb(p.settlementPaidThb || p.paidThb) + ' · ' : '';
                  return `
                  <tr style="${(p.isNewPull || p.isNewSettlement) ? 'background:rgba(239,68,68,0.09);' : ''}">
                    <td style="white-space:nowrap;">
                      ${(p.isNewPull || p.isNewSettlement) ? '<span class="sm-pill new" style="margin-right:5px;">ใหม่</span>' : ''}
                      ${fmtTime(p.createdAt)}
                    </td>
                    <td><span class="sm-pill sky">${esc(p.serverName)}</span></td>
                    <td><b>${esc(p.consignorCharName)}</b></td>
                    <td>
                      <b style="color:#fde68a;">🏪 ${esc(p.merchantUsername)}</b>
                      <div class="sm-muted" style="font-size:11px;">ตัวรับ: ${esc(p.merchantCharName || '-')}</div>
                    </td>
                    <td class="sm-zeny">${fmtNum(p.actualZeny)} Z</td>
                    <td>
                      ${p.status === 'settled'
                        ? `<span class="sm-pill ${isSelfCleared ? 'sky' : 'online'}">${isSelfCleared ? '✅ เคลียร์เองแล้ว' : '✅ เคลียร์ยอดแล้ว'}</span>
                           <div style="font-size:11px;color:${isSelfCleared ? '#7dd3fc' : '#86efac'};margin-top:2px;">${paidLabel}${fmtTime(p.settledAt)}</div>
                           ${p.settlementNote ? `<div class="sm-note-sub" title="${esc(p.settlementNote)}">📝 ${esc(p.settlementNote)}</div>` : ''}`
                        : '<span class="sm-pill warn">⏳ รอพ่อค้าโอน / เคลียร์</span>'}
                    </td>
                    <td style="text-align:right;">
                      ${p.status !== 'settled'
                        ? `<button type="button" class="sm-btn gold sm" data-sm-force-settle="${esc(p.pullId)}">✅ บังคับเคลียร์เอง</button>`
                        : (p.hasSlip && p.settlementId
                          ? `<button type="button" class="sm-btn sky sm" data-sm-view-slip="${esc(p.settlementId)}">🧾 ดูสลิปโอนเงิน</button>`
                          : (isSelfCleared ? '<span class="sm-pill sky" style="font-size:10.5px;">ผู้ฝากเคลียร์เอง</span>' : '<span class="sm-muted">-</span>'))}
                    </td>
                  </tr>
                `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    if (settlements.length > 0) {
      html += `
        <div class="sm-card">
          <div class="sm-card-header">
            <div class="sm-card-title">💸 ประวัติใบเสร็จ / รอบการโอนเงินจากพ่อค้า (${settlements.length} รอบ)</div>
          </div>
          <div class="sm-table-wrap">
            <table class="sm-table">
              <thead><tr><th>วันที่/เวลา</th><th>พ่อค้า</th><th>จำนวนรายการ</th><th>ยอดเอมรวม</th><th>ยอดโอน (฿)</th><th>หมายเหตุ</th><th></th></tr></thead>
              <tbody>
                ${settlements.map(s => `
                  <tr>
                    <td>${fmtTime(s.createdAt)}</td>
                    <td style="color:#fde68a;font-weight:700;">🏪 ${esc(s.merchantUsername)}</td>
                    <td>${s.pullCount} รายการ</td>
                    <td class="sm-zeny">${fmtNum(s.totalZeny)} Z</td>
                    <td style="color:#6ee7b7;font-weight:800;">${fmtThb(s.paidThb)}</td>
                    <td class="sm-muted">${esc(s.note || '-')}</td>
                    <td style="text-align:right;">
                      ${s.hasSlip
                        ? `<button type="button" class="sm-btn sky sm" data-sm-view-slip="${esc(s.settlementId)}">🧾 ดูสลิป</button>`
                        : (String(s.settlementId || '').startsWith('cset_') ? '<span class="sm-pill sky" style="font-size:10.5px;">ผู้ฝากเคลียร์เอง</span>' : '-')}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    container.innerHTML = html;
    container.querySelectorAll('[data-sm-view-slip]').forEach(btn => {
      btn.onclick = () => viewSettlementSlip(btn.getAttribute('data-sm-view-slip'));
    });
    container.querySelectorAll('[data-sm-ack-slip-tab]').forEach(btn => {
      btn.onclick = () => ackSettlementNotification(btn.getAttribute('data-sm-ack-slip-tab'));
    });
    container.querySelectorAll('[data-sm-force-settle]').forEach(btn => {
      btn.onclick = () => {
        const pid = btn.getAttribute('data-sm-force-settle');
        const pull = pulls.find(x => x.pullId === pid);
        if (pull) openForceSettleSubModal(pull);
      };
    });
  }

  function openForceSettleSubModal(pull) {
    if (!pull || !pull.pullId) return;
    openSubModal(`
      <div class="sm-modal-head">
        <div>
          <div class="sm-modal-title">✅ บังคับเคลียร์ยอดด้วยตัวเอง</div>
          <div class="sm-muted">${esc(pull.serverName)} · ตัวละคร ${esc(pull.consignorCharName)} · พ่อค้า ${esc(pull.merchantUsername)}</div>
        </div>
        <button type="button" class="sm-close-btn" id="sm-fs-close">✕</button>
      </div>
      <div class="sm-modal-body" style="padding:16px;gap:12px;">
        <div class="sm-force-settle-warn">
          <div><b>ยอดเอมรายการนี้:</b> <span style="color:#fef3c7;font-size:13.5px;">${fmtNum(pull.actualZeny)} Z</span> (${fmtTime(pull.createdAt)})</div>
          <div style="margin-top:4px;color:#fcd34d;">เมื่อยืนยันแล้ว รายการนี้จะถูกปิดยอดทันทีทั้งฝั่งคุณและฝั่งพ่อค้า (<b>${esc(pull.merchantUsername)}</b>) เพื่อนำไปใช้กรณีโอนเคลียร์นอกระบบแล้วหรือตกลงปิดยอดกันเอง</div>
        </div>
        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">หมายเหตุการเคลียร์ยอด (ไม่บังคับ · แนะนำให้ระบุ)</label>
          <input type="text" class="sm-input" id="sm-fs-note" maxlength="200" placeholder="เช่น รับโอนผ่านไลน์แล้ว / เคลียร์ยอดนอกระบบแล้ว" style="width:100%;">
        </div>
        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">ยอดเงินที่ได้รับ (บาท · ไม่บังคับ)</label>
          <input type="number" class="sm-input" id="sm-fs-thb" min="0" step="0.01" placeholder="เว้นว่างได้ หรือกรอกจำนวนบาท เช่น 200" style="width:100%;">
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
          <button type="button" class="sm-btn ghost" id="sm-fs-cancel">ยกเลิก</button>
          <button type="button" class="sm-btn gold" id="sm-fs-confirm">✅ ยืนยันบังคับเคลียร์ยอด</button>
        </div>
      </div>
    `);
    const sub = document.getElementById('sm-submodal');
    sub.querySelector('#sm-fs-close').onclick = closeSubModal;
    sub.querySelector('#sm-fs-cancel').onclick = closeSubModal;
    const noteInp = sub.querySelector('#sm-fs-note');
    if (noteInp) setTimeout(() => { try { noteInp.focus(); } catch (_) {} }, 30);

    const confirmBtn = sub.querySelector('#sm-fs-confirm');
    confirmBtn.onclick = async () => {
      confirmBtn.disabled = true;
      confirmBtn.textContent = '⏳ กำลังเคลียร์ยอด...';
      try {
        const paidVal = Math.max(0, Number(sub.querySelector('#sm-fs-thb')?.value || 0) || 0);
        const noteVal = String(sub.querySelector('#sm-fs-note')?.value || '').trim();
        await apiFetch('/api/stock-money/consignor/force-settle', {
          method: 'POST',
          body: {
            pullId: pull.pullId,
            paidThb: paidVal,
            note: noteVal
          }
        });
        closeSubModal();
        notifyToast('✅ บังคับเคลียร์ยอดเรียบร้อยแล้ว!');
        const body = document.getElementById('sm-modal-body');
        const prevScroll = body ? body.scrollTop : 0;
        await loadMeData();
        pollNotifyBadge();
        if (body && STATE.activeTab === 'pull_history') {
          renderPullHistoryTab(body);
          body.scrollTop = prevScroll;
        }
      } catch (e) {
        notifyToast('⚠️ บังคับเคลียร์ยอดไม่สำเร็จ: ' + e.message);
        confirmBtn.disabled = false;
        confirmBtn.textContent = '✅ ยืนยันบังคับเคลียร์ยอด';
      }
    };
  }

  // ==================== TAB 4: MERCHANT MARKET (SERVER LIST -> USER DRILLDOWN) ====================
  function renderMarketServersTab(container) {
    const data = STATE.marketServers || {};
    const servers = Array.isArray(data.servers) ? data.servers : [];

    let html = `
      <div class="sm-kpi-grid">
        <div class="sm-kpi gold">
          <div class="sm-kpi-label">ยอดฝากขายรวมทุกเซิร์ฟเวอร์</div>
          <div class="sm-kpi-val">${fmtNum(data.grandTotalZeny)} Z</div>
          <div class="sm-kpi-sub">คลิกที่เซิร์ฟเวอร์ด้านล่างเพื่อดูรายชื่อผู้ฝากขาย</div>
        </div>
        <div class="sm-kpi green">
          <div class="sm-kpi-label">พร้อมดึงข้ามเครื่องตอนนี้ (ออนไลน์)</div>
          <div class="sm-kpi-val">${fmtNum(data.grandOnlineZeny)} Z</div>
          <div class="sm-kpi-sub">เฉพาะตัวละครที่เปิดจอและปลดล็อกเทรดแล้ว</div>
        </div>
        <div class="sm-kpi sky">
          <div class="sm-kpi-label">เซิร์ฟเวอร์ที่มีสต็อกฝากขาย</div>
          <div class="sm-kpi-val">${servers.length} เซิร์ฟ</div>
          <div class="sm-kpi-sub">อัปเดตสดจากเครื่องของผู้ฝากขายทุกคน</div>
        </div>
      </div>

      <div class="sm-card">
        <div class="sm-card-header">
          <div>
            <div class="sm-card-title">🌐 รายการเซิร์ฟเวอร์ฝากขายเอม (เลือกเซิร์ฟเพื่อเข้าไปดูผู้ฝากขาย)</div>
            <div class="sm-muted">แสดงยอดเงินฝากขายทั้งหมดของแต่ละเซิร์ฟเวอร์อยู่ด้านหลัง</div>
          </div>
          <button type="button" class="sm-btn ghost sm" id="sm-refresh-servers-btn">🔄 รีเฟรชตลาด</button>
        </div>
        ${servers.length === 0 ? '<div class="sm-empty">ยังไม่มีผู้ฝากขายวางตัวละครในระบบขณะนี้</div>' : `
          <div class="sm-server-list">
            ${servers.map(s => {
              const activeSrvHub = (s.activeHubCollectServer && s.activeHubCollectServer.status === 'running')
                ? s.activeHubCollectServer
                : ((s.activeHubCollect && s.activeHubCollect.status === 'running')
                  ? s.activeHubCollect
                  : ((s.activeServerConsolidation && s.activeServerConsolidation.status === 'running' && s.activeServerConsolidation.mode === 'merchant_hub_collect')
                    ? s.activeServerConsolidation
                    : null));
              const activeSrvCon = (!activeSrvHub && s.activeServerConsolidation && s.activeServerConsolidation.status === 'running')
                ? s.activeServerConsolidation
                : null;
              return `
              <div class="sm-server-row" data-sm-open-server="${esc(s.serverKey)}">
                <div>
                  <div class="sm-server-name">🌐 ${esc(s.serverName)}</div>
                  <div class="sm-server-meta">
                    <span class="sm-pill sky">👤 ผู้ฝากขาย ${fmtNum(s.consignorCount)} คน</span>
                    <span class="sm-pill offline">🎮 ทั้งหมด ${fmtNum(s.listingCount)} ตัว</span>
                    <span class="sm-pill online">🟢 ออนไลน์พร้อมดึง ${fmtNum(s.onlineCount)} ตัว</span>
                  </div>
                </div>
                <div class="sm-server-right-wrap">
                  <div class="sm-server-total-box">
                    <div style="font-size:11px;color:#94a3b8;font-weight:700;">ยอดฝากขายรวม</div>
                    <div class="sm-server-total-val">${fmtNum(s.totalZeny)} Z</div>
                    <div class="sm-server-total-sub">🟢 พร้อมดึง ${fmtNum(s.onlineZeny)} Z · กดเข้าไปดู ➔</div>
                  </div>
                  <div class="sm-server-actions">
                    ${activeSrvHub
                      ? `<button type="button" class="sm-btn sm sm-btn-warn" data-sm-open-srv-con-tracker="${esc(activeSrvHub.tradeId)}" style="background:linear-gradient(135deg,#f59e0b,#d97706);border-color:#fbbf24;color:#0b1220;font-weight:800;" title="${esc(activeSrvHub.receiverStatusText || activeSrvHub.stepText || '')}">📡 กำลังรอรับทั้งเซิร์ฟ (CH ${esc(activeSrvHub.targetChannel || 295)} · ${Number(activeSrvHub.completedCount || 0)}/${Number(activeSrvHub.totalSenders || 0)}) · ดูสด</button>`
                      : (activeSrvCon
                        ? `<button type="button" class="sm-btn green sm" data-sm-open-srv-con-tracker="${esc(activeSrvCon.tradeId)}" title="${esc(activeSrvCon.stepText || '')}">🔄 กำลังรวมทั้งเซิร์ฟ (${activeSrvCon.completedCount}/${activeSrvCon.totalSenders}) · ดูสด</button>`
                        : `<button type="button" class="sm-btn gold sm" data-sm-open-srv-con="${esc(s.serverKey)}" ${(s.onlineCount > 0 || s.totalZeny >= PULL_STEP_ZENY) ? '' : 'disabled title="ยังไม่มีตัวละครพร้อมดึงในเซิร์ฟนี้"'}>🌐 รวมเงินทั้งเซิร์ฟ (${fmtNum(s.onlineCount || s.listingCount)} ตัว)</button>`)}
                  </div>
                </div>
              </div>
            `;
            }).join('')}
          </div>
        `}
      </div>
    `;

    container.innerHTML = html;
    const refBtn = container.querySelector('#sm-refresh-servers-btn');
    if (refBtn) refBtn.onclick = () => activateTab('market');
    container.querySelectorAll('[data-sm-open-srv-con-tracker]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tid = btn.getAttribute('data-sm-open-srv-con-tracker');
        if (tid) openLiveTradeTracker(tid);
      };
    });
    container.querySelectorAll('[data-sm-open-srv-con]').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const srvKey = btn.getAttribute('data-sm-open-srv-con') || '';
        if (!srvKey) return;
        const origHtml = btn.innerHTML;
        btn.disabled = true;
        btn.textContent = '⏳ กำลังโหลด...';
        try {
          const detail = await apiFetch('/api/stock-money/market/server?server=' + encodeURIComponent(srvKey));
          STATE.marketServerDetail = detail;
          openServerConsolidateModal(detail);
        } catch (err) {
          notifyToast('⚠️ โหลดข้อมูลเซิร์ฟเวอร์ไม่สำเร็จ: ' + err.message);
        } finally {
          btn.disabled = false;
          btn.innerHTML = origHtml;
        }
      };
    });
    container.querySelectorAll('[data-sm-open-server]').forEach(row => {
      row.onclick = async (e) => {
        if (e.target && e.target.closest('button, a, input, select')) return;
        STATE.selectedServerKey = row.getAttribute('data-sm-open-server') || '';
        await activateTab('market');
      };
    });
  }

  async function loadMarketServers() {
    STATE.marketServers = await apiFetch('/api/stock-money/market/servers');
    STATE.marketServersAt = Date.now();
    STATE.dockMarketServers = STATE.marketServers;
    STATE.dockMarketServersAt = Date.now();
    renderDockServerFlyout();
    return STATE.marketServers;
  }

  async function loadMarketServerDetail(serverKey) {
    const data = await apiFetch('/api/stock-money/market/server?server=' + encodeURIComponent(serverKey));
    STATE.marketServerDetail = data;
    if (serverKey) {
      STATE.marketServerDetailMap[serverKey] = { data, at: Date.now() };
    }
    return data;
  }

  function renderMarketServerDetailTab(container) {
    const prevScrollTop = container ? (container.scrollTop || 0) : 0;
    const d = STATE.marketServerDetail || {};
    const users = Array.isArray(d.users) ? d.users : [];
    const q = STATE.marketSearch.trim().toLowerCase();
    const srvKey = String(d.serverKey || STATE.selectedServerKey || 'srv');

    const filteredUsers = users.map(u => {
      const filteredListings = (u.listings || []).filter(l => {
        if (STATE.marketOnlyReady && !l.canPullNow) return false;
        if (q && !`${u.username} ${l.charName} ${l.profileName} ${l.machineName}`.toLowerCase().includes(q)) return false;
        return true;
      });
      return { ...u, listings: filteredListings };
    }).filter(u => u.listings.length > 0);

    const getUserExpandKey = (u) => `${srvKey}::${String(u.usernameNorm || u.username || '').trim().toLowerCase()}`;
    const isUserExpanded = (u) => {
      if (q && u.listings.some(l => `${l.charName} ${l.profileName} ${l.machineName}`.toLowerCase().includes(q))) {
        return true;
      }
      return STATE.expandedMarketUsers.has(getUserExpandKey(u));
    };
    const anyCollapsed = filteredUsers.some(u => !isUserExpanded(u));
    const allReadyListings = [];
    const allHubEligibleListings = [];
    for (const u of users) {
      for (const l of (u.listings || [])) {
        if (l.canPullNow && !l.inTrade) allReadyListings.push(l);
        if (!l.inTrade && l.machineOnline !== false && l.canTrade !== false && !l.tradeLockMsg && computeListingPullableZeny(l) >= PULL_STEP_ZENY) {
          allHubEligibleListings.push(l);
        }
      }
    }
    const activeSrvHub = (d.activeHubCollectServer && d.activeHubCollectServer.status === 'running')
      ? d.activeHubCollectServer
      : (d.activeServerConsolidation && d.activeServerConsolidation.status === 'running' && d.activeServerConsolidation.mode === 'merchant_hub_collect'
        ? d.activeServerConsolidation
        : null);
    const activeSrvCon = (!activeSrvHub && d.activeServerConsolidation && d.activeServerConsolidation.status === 'running')
      ? d.activeServerConsolidation
      : null;

    let html = `
      <div class="sm-card" style="padding:12px 16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <button type="button" class="sm-btn ghost sm" id="sm-back-servers-btn">⬅️ กลับหน้ารวมเซิร์ฟ</button>
            <div style="font-size:17px;font-weight:900;color:#fef3c7;">🌐 ${esc(d.serverName || STATE.selectedServerKey)}</div>
            <span class="sm-pill warn">💰 รวม ${fmtNum(d.serverTotalZeny)} Z</span>
            <span class="sm-pill online">🟢 พร้อมดึง ${fmtNum(d.serverOnlineZeny)} Z</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${activeSrvHub
              ? `<button type="button" class="sm-btn sm sm-btn-warn" id="sm-open-srv-hub-tracker-btn" style="background:linear-gradient(135deg,#f59e0b,#d97706);border-color:#fbbf24;color:#0b1220;font-weight:800;" title="${esc(activeSrvHub.receiverStatusText || activeSrvHub.stepText || '')}">📡 กำลังรอรับทั้งเซิร์ฟ (CH ${esc(activeSrvHub.targetChannel || 295)} · ${Number(activeSrvHub.completedCount || 0)}/${Number(activeSrvHub.totalSenders || 0)}) · กดดูสด</button>`
              : (activeSrvCon
                ? `<button type="button" class="sm-btn green sm" id="sm-open-srv-con-tracker-btn" title="${esc(activeSrvCon.stepText || '')}">🔄 กำลังรวมทั้งเซิร์ฟ (${activeSrvCon.completedCount}/${activeSrvCon.totalSenders} ตัว) · กดดูสด</button>`
                : `<button type="button" class="sm-btn gold sm" id="sm-open-srv-con-btn" ${(allReadyListings.length > 0 || allHubEligibleListings.length > 0) ? '' : 'disabled title="ยังไม่มีตัวละครพร้อมดึงในเซิร์ฟนี้"'}>🌐 รวมเงินทั้งเซิร์ฟ (${Math.max(allReadyListings.length, allHubEligibleListings.length)} ตัว)</button>`)}
            <button type="button" class="sm-btn ghost sm" id="sm-toggle-expand-all-btn" ${filteredUsers.length === 0 ? 'hidden' : ''}>
              ${anyCollapsed ? '📂 ขยายทั้งหมด' : '📁 ย่อทั้งหมด'}
            </button>
            <input type="text" class="sm-input" id="sm-market-search" placeholder="🔍 ค้นหา User / ตัวละคร..." value="${esc(STATE.marketSearch)}" style="width:190px;padding:6px 10px;">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;color:#cbd5e1;">
              <input type="checkbox" id="sm-market-only-ready" ${STATE.marketOnlyReady ? 'checked' : ''}> เฉพาะพร้อมดึง
            </label>
            <button type="button" class="sm-btn sky sm" id="sm-refresh-server-detail-btn">🔄 รีเฟรช</button>
          </div>
        </div>
      </div>
    `;

    if (filteredUsers.length === 0) {
      html += '<div class="sm-empty">ไม่พบผู้ฝากขายหรือตัวละครที่ตรงเงื่อนไขในเซิร์ฟเวอร์นี้</div>';
    } else {
      html += filteredUsers.map(u => {
        const uKey = getUserExpandKey(u);
        const expanded = isUserExpanded(u);
        const onlineTradable = (u.listings || []).filter(l => l.isOnline && l.canTrade && !l.tradeLockMsg && !l.inTrade);
        const sendableCount = onlineTradable.filter(l => Number(l.availableZeny || 0) > 0).length;
        const canConsolidate = onlineTradable.length >= 2 && sendableCount >= 1;
        const activeCon = u.activeConsolidation && u.activeConsolidation.status === 'running' ? u.activeConsolidation : null;
        const uNormKey = String(u.usernameNorm || u.consignorUsernameNorm || u.username || '').trim().toLowerCase();
        const activeHub = (u.activeHubCollect && u.activeHubCollect.status === 'running' ? u.activeHubCollect : null)
          || (d.activeHubCollectsByUser?.[uNormKey]?.status === 'running' ? d.activeHubCollectsByUser[uNormKey] : null)
          || (u.consignorUsernameNorm && d.activeHubCollectsByUser?.[u.consignorUsernameNorm]?.status === 'running' ? d.activeHubCollectsByUser[u.consignorUsernameNorm] : null);
        const hubEligibleListings = (u.listings || []).filter(l =>
          !l.inTrade &&
          l.machineOnline !== false &&
          l.canTrade !== false &&
          !l.tradeLockMsg &&
          computeListingPullableZeny(l) >= PULL_STEP_ZENY
        );

        return `
        <div class="sm-consignor-card">
          <div class="sm-consignor-head is-collapsible ${expanded ? 'is-expanded' : 'is-collapsed'}" data-sm-toggle-user="${esc(uKey)}" title="คลิกเพื่อ${expanded ? 'ย่อ' : 'ขยาย'}รายชื่อตัวละครของ ${esc(u.username)}">
            <div style="display:flex;align-items:center;gap:9px;flex-wrap:wrap;">
              <span class="sm-consignor-chevron">▸</span>
              <span style="font-size:15px;font-weight:900;color:#f8fafc;">👤 ${esc(u.username)}</span>
              ${u.hasBankQr
                ? `<span class="sm-pill online">🏦 มี QR พร้อมโอน ${u.bankName ? '(' + esc(u.bankName) + ')' : ''}</span>`
                : '<span class="sm-pill offline">⚠️ ยังไม่อัปโหลด QR</span>'}
              ${u.unsettledZeny > 0
                ? `<button type="button" class="sm-btn sm" style="background:rgba(245,158,11,0.18);border-color:rgba(251,191,36,0.5);color:#fde68a;" data-sm-goto-settle="1">⏳ ค้างเคลียร์ ${fmtNum(u.unsettledZeny)} Z (${u.unsettledCount})</button>`
                : ''}
              ${activeCon
                ? `<button type="button" class="sm-btn green sm" data-sm-open-con-tracker="${esc(activeCon.tradeId)}" title="${esc(activeCon.stepText || '')}">🔄 กำลังรวมเงิน (${activeCon.completedCount}/${activeCon.totalSenders} ตัว) · กดดูสด</button>`
                : (u.listings.length >= 2
                  ? `<button type="button" class="sm-btn sky sm" data-sm-consolidate-user="${esc(u.usernameNorm || u.username)}" ${canConsolidate ? '' : 'disabled title="ต้องมีตัวละครออนไลน์พร้อมเทรดอย่างน้อย 2 ตัว และมียอดเกินเก็บติดตัว (Keep)"'}>💰 รวมเงิน User นี้ก่อน (${onlineTradable.length} ตัว)</button>`
                  : '')}
              ${activeHub
                ? `<button type="button" class="sm-btn sm sm-btn-warn" data-sm-open-hub-tracker="${esc(activeHub.tradeId)}" style="background:linear-gradient(135deg,#f59e0b,#d97706);border-color:#fbbf24;color:#0b1220;font-weight:800;" title="${esc(activeHub.receiverStatusText || activeHub.stepText || '')}">📡 กำลังรอรับเข้าพ่อค้า...</button>`
                : `<button type="button" class="sm-btn sm sm-btn-accent" data-sm-hub-collect-user="${esc(uNormKey)}" style="background:linear-gradient(135deg,#0d9488,#059669);border-color:#2dd4bf;color:#fff;font-weight:800;" ${hubEligibleListings.length === 0 ? 'disabled title="ยังไม่มีตัวละครที่มียอดพร้อมดึงตั้งแต่ 100,000 Z ขึ้นไป"' : `title="นัดตัวละครของ ${esc(u.username)} มาเจอที่ Camp CH 290+ (มาถึงก่อน เดลก่อน · รองรับตัวที่อยู่ Lobby)"`}>🧲 รวมเงินเข้าพ่อค้า (${hubEligibleListings.length} ตัว)</button>`}
              <button type="button" class="sm-btn danger sm" data-sm-kick-user="${esc(u.usernameNorm || u.username)}" ${(activeCon || activeHub) ? 'disabled title="กำลังรวมเงินอยู่ ไม่สามารถเตะออกขณะนี้ได้"' : `title="เตะรายการฝากขายทั้งหมดของ ${esc(u.username)} ออกจาก List"`}>🚫 เตะ User</button>
            </div>
            <div style="text-align:right;">
              <span class="sm-zeny" style="font-size:15px;">${fmtNum(u.totalZeny)} Z</span>
              <span class="sm-muted" style="margin-left:8px;">(🟢 พร้อมดึง ${fmtNum(u.onlineZeny)} Z · ${u.onlineCharCount}/${u.listings.length} ตัว)</span>
            </div>
          </div>
          <div class="sm-table-wrap sm-consignor-body" ${expanded ? '' : 'hidden'}>
            <table class="sm-table">
              <thead>
                <tr>
                  <th>สถานะ</th>
                  <th>ตัวละคร</th>
                  <th>เครื่อง / CH</th>
                  <th>เอมพร้อมดึง</th>
                  <th>รายละเอียด</th>
                  <th style="text-align:right;">จัดการ / ดึงเงิน</th>
                </tr>
              </thead>
              <tbody>
                ${u.listings.map(l => {
                  const pullableZ = computeListingPullableZeny(l);
                  const canPullRow = Boolean(l.canPullNow && pullableZ >= PULL_STEP_ZENY);
                  return `
                  <tr>
                    <td>
                      ${l.inTrade ? '<span class="sm-pill warn">🔄 กำลังเทรด</span>'
                        : (canPullRow ? '<span class="sm-pill online">🟢 พร้อมดึง</span>'
                        : (!l.machineOnline ? '<span class="sm-pill offline">⚫ เครื่องออฟไลน์</span>'
                        : (!l.isOnline ? '<span class="sm-pill offline">⚫ จอปิด/ล็อบบี้</span>'
                        : (!l.canTrade ? `<span class="sm-pill danger">🔒 ${esc(l.tradeLockMsg || 'ติดเงื่อนไขเทรด')}</span>`
                        : (Number(l.availableZeny || 0) > 0 && pullableZ < PULL_STEP_ZENY
                          ? '<span class="sm-pill offline" title="ยอดหลังหักเก็บติดตัวยังไม่ถึงขั้นต่ำ 100,000 Z">ไม่ถึง 100K</span>'
                          : '<span class="sm-pill offline">ยอดไม่พอ</span>')))))}
                    </td>
                    <td>
                      <b>${esc(l.charName)}</b> <span class="sm-muted">Lv.${l.baseLv}</span>
                      ${l.charClass ? `<div class="sm-muted" style="font-size:11px;">${esc(l.charClass)}</div>` : ''}
                    </td>
                    <td>
                      <div style="font-size:12px;">🖥️ ${esc(l.machineName)}</div>
                      <div class="sm-muted" style="font-size:11px;">${renderListingChannelCell(l)}</div>
                    </td>
                    <td>
                      <div class="sm-zeny" title="ดึงได้เฉพาะหลักแสน/หลักล้าน (ยอดขายได้ดิบ ${fmtNum(l.availableZeny)} Z)">${fmtNum(pullableZ)} Z</div>
                      <div class="sm-muted" style="font-size:11px;">ตัว ${fmtShortZ(l.freeGold)} · คลัง ${fmtShortZ(l.vaultCoins)}${l.keepZeny > 0 ? ' · เก็บ ' + fmtShortZ(l.keepZeny) : ''}</div>
                    </td>
                    <td class="sm-detail-cell">${renderListingDetailCell(l)}</td>
                    <td style="text-align:right;">
                      <div class="sm-row-actions">
                        ${l.inTrade ? `
                          ${l.activeTrade?.tradeId ? `<button type="button" class="sm-btn sky sm" data-sm-watch-trade="${esc(l.activeTrade.tradeId)}" title="เปิดหน้าต่างดูสถานะการเทรดสด">👁️ ดูสด</button>` : ''}
                          <button type="button" class="sm-btn danger sm" data-sm-force-unlock="${esc(l.listingId)}" data-sm-unlock-trade="${esc(l.activeTrade?.tradeId || '')}" data-sm-unlock-char="${esc(l.charName || '')}" title="ยกเลิกคิวเทรดที่ค้างและปลดล็อกสถานะกำลังเทรดทันที">🛑 ปลดล็อก</button>
                        ` : `
                          <button type="button" class="sm-btn gold sm" data-sm-open-pull="${esc(l.listingId)}" ${canPullRow ? '' : 'disabled'}>
                            🤝 ดึงเงินข้ามเครื่อง
                          </button>
                          <button type="button" class="sm-btn danger sm" data-sm-kick-listing="${esc(l.listingId)}" title="เตะจอ ${esc(l.charName)} ออกจาก List ฝากขาย">
                            🚫 เตะจอ
                          </button>
                        `}
                      </div>
                    </td>
                  </tr>
                `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
      }).join('');
    }

    container.innerHTML = html;
    container.scrollTop = prevScrollTop;

    container.querySelector('#sm-back-servers-btn').onclick = () => {
      STATE.selectedServerKey = '';
      activateTab('market');
    };
    container.querySelector('#sm-refresh-server-detail-btn').onclick = () => activateTab('market');
    const srvConBtn = container.querySelector('#sm-open-srv-con-btn');
    if (srvConBtn) srvConBtn.onclick = () => openServerConsolidateModal(d);
    const srvHubTrackerBtn = container.querySelector('#sm-open-srv-hub-tracker-btn');
    if (srvHubTrackerBtn && activeSrvHub?.tradeId) {
      srvHubTrackerBtn.onclick = () => openLiveTradeTracker(activeSrvHub.tradeId);
    }
    const srvConTrackerBtn = container.querySelector('#sm-open-srv-con-tracker-btn');
    if (srvConTrackerBtn && activeSrvCon?.tradeId) {
      srvConTrackerBtn.onclick = () => openLiveTradeTracker(activeSrvCon.tradeId);
    }
    const toggleAllBtn = container.querySelector('#sm-toggle-expand-all-btn');
    if (toggleAllBtn) {
      toggleAllBtn.onclick = () => {
        if (anyCollapsed) {
          for (const u of filteredUsers) STATE.expandedMarketUsers.add(getUserExpandKey(u));
        } else {
          for (const u of filteredUsers) STATE.expandedMarketUsers.delete(getUserExpandKey(u));
        }
        renderMarketServerDetailTab(container);
      };
    }
    container.querySelector('#sm-market-only-ready').onchange = (e) => {
      STATE.marketOnlyReady = Boolean(e.target.checked);
      renderMarketServerDetailTab(container);
    };
    const searchEl = container.querySelector('#sm-market-search');
    searchEl.oninput = () => {
      STATE.marketSearch = searchEl.value;
      renderMarketServerDetailTab(container);
      const re = container.querySelector('#sm-market-search');
      if (re) { re.focus(); re.setSelectionRange(re.value.length, re.value.length); }
    };
    container.querySelectorAll('[data-sm-toggle-user]').forEach(head => {
      head.onclick = (e) => {
        if (e.target && e.target.closest('button, a, input, select')) return;
        const key = head.getAttribute('data-sm-toggle-user');
        if (!key) return;
        if (STATE.expandedMarketUsers.has(key)) STATE.expandedMarketUsers.delete(key);
        else STATE.expandedMarketUsers.add(key);
        renderMarketServerDetailTab(container);
      };
    });
    container.querySelectorAll('[data-sm-goto-settle]').forEach(btn => {
      btn.onclick = (e) => { e.stopPropagation(); activateTab('settle'); };
    });
    container.querySelectorAll('[data-sm-open-con-tracker]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tid = btn.getAttribute('data-sm-open-con-tracker');
        if (tid) openLiveTradeTracker(tid);
      };
    });
    container.querySelectorAll('[data-sm-consolidate-user]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const uNorm = String(btn.getAttribute('data-sm-consolidate-user') || '').trim().toLowerCase();
        const foundUser = users.find(x => String(x.usernameNorm || x.username || '').trim().toLowerCase() === uNorm);
        if (foundUser) openConsolidateUserModal(foundUser, d);
      };
    });
    container.querySelectorAll('[data-sm-open-hub-tracker]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tid = btn.getAttribute('data-sm-open-hub-tracker');
        if (tid) openLiveTradeTracker(tid);
      };
    });
    container.querySelectorAll('[data-sm-hub-collect-user]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const uNorm = String(btn.getAttribute('data-sm-hub-collect-user') || '').trim().toLowerCase();
        const foundUser = users.find(x => String(x.usernameNorm || x.consignorUsernameNorm || x.username || '').trim().toLowerCase() === uNorm);
        if (foundUser) {
          openHubCollectModal({
            scope: 'user',
            serverKey: srvKey,
            serverName: d.serverName || srvKey,
            consignorUser: foundUser,
            listings: foundUser.listings || [],
            localProfiles: d.localProfiles || STATE.me?.localProfiles || [],
            currentMachineKey: d.currentMachineKey || STATE.me?.currentMachineKey || ''
          });
        }
      };
    });
    container.querySelectorAll('[data-sm-kick-user]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const uNorm = String(btn.getAttribute('data-sm-kick-user') || '').trim().toLowerCase();
        const foundUser = users.find(x => String(x.usernameNorm || x.username || '').trim().toLowerCase() === uNorm);
        if (foundUser) openKickConfirmModal({ mode: 'user', user: foundUser, serverDetail: d });
      };
    });
    container.querySelectorAll('[data-sm-kick-listing]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const lid = btn.getAttribute('data-sm-kick-listing');
        let foundListing = null;
        let foundUser = null;
        for (const u of users) {
          const hit = (u.listings || []).find(x => x.listingId === lid);
          if (hit) { foundListing = hit; foundUser = u; break; }
        }
        if (foundListing) openKickConfirmModal({ mode: 'listing', user: foundUser, listing: foundListing, serverDetail: d });
      };
    });
    container.querySelectorAll('[data-sm-watch-trade]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const tid = btn.getAttribute('data-sm-watch-trade');
        if (tid) openLiveTradeTracker(tid);
      };
    });
    container.querySelectorAll('[data-sm-force-unlock]').forEach(btn => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        const lid = btn.getAttribute('data-sm-force-unlock') || '';
        const tid = btn.getAttribute('data-sm-unlock-trade') || '';
        const charName = btn.getAttribute('data-sm-unlock-char') || 'ตัวละครนี้';
        const confirmed = (window.PmDialog && typeof window.PmDialog.confirm === 'function')
          ? await window.PmDialog.confirm({
              title: '🛑 ปลดล็อกสถานะกำลังเทรด',
              message: `ต้องการยกเลิกและปลดล็อกคิวเทรดที่ค้างอยู่ของ "${charName}" ทันทีหรือไม่? (ใช้เมื่อคิวเทรดค้างหรือไม่ตอบสนอง)`,
              confirmText: '🛑 ปลดล็อกทันที',
              cancelText: 'ยกเลิก',
              tone: 'danger'
            })
          : true;
        if (!confirmed) return;
        const origHtml = btn.innerHTML;
        btn.disabled = true;
        btn.textContent = '⏳ กำลังปลดล็อก...';
        try {
          await apiFetch('/api/stock-money/trade/cancel', {
            method: 'POST',
            body: {
              ...(tid ? { tradeId: tid } : {}),
              listingId: lid,
              force: true
            }
          });
          notifyToast(`🔓 ปลดล็อกสถานะกำลังเทรดของ ${charName} เรียบร้อยแล้ว`);
          await loadMarketServerDetail(srvKey).catch(() => {});
          const bodyEl = document.getElementById('sm-modal-body');
          if (bodyEl && STATE.activeTab === 'market' && STATE.selectedServerKey === srvKey) {
            renderMarketServerDetailTab(bodyEl);
          }
        } catch (err) {
          notifyToast('⚠️ ปลดล็อกไม่สำเร็จ: ' + err.message);
          btn.disabled = false;
          btn.innerHTML = origHtml;
        }
      };
    });
    container.querySelectorAll('[data-sm-open-pull]').forEach(btn => {
      btn.onclick = () => {
        const lid = btn.getAttribute('data-sm-open-pull');
        let foundListing = null;
        let foundUser = null;
        for (const u of users) {
          const hit = (u.listings || []).find(x => x.listingId === lid);
          if (hit) { foundListing = hit; foundUser = u; break; }
        }
        if (foundListing) openPullConfirmModal(foundUser, foundListing, d.localProfiles || []);
      };
    });
  }

  function openConsolidateUserModal(consignorUser, serverDetail) {
    const srvKey = String(serverDetail?.serverKey || STATE.selectedServerKey || '');
    const srvName = String(serverDetail?.serverName || srvKey);
    const candidates = (consignorUser.listings || [])
      .filter(l => l.isOnline && l.canTrade && !l.tradeLockMsg && !l.inTrade)
      .sort((a, b) => (Number(b.totalCoins || 0) - Number(a.totalCoins || 0)) || (Number(b.availableZeny || 0) - Number(a.availableZeny || 0)));

    if (candidates.length < 2) {
      notifyToast('⚠️ ต้องมีตัวละครออนไลน์ที่พร้อมเทรดอย่างน้อย 2 ตัวจึงจะรวมเงินได้');
      return;
    }

    openSubModal(`
      <div class="sm-header" style="padding:13px 16px;">
        <div class="sm-title" style="font-size:15.5px;">💰 รวมเงินในบัญชีผู้ฝากขายให้เหลือตัวถือเงินตัวเดียว</div>
        <button type="button" class="sm-btn ghost sm" id="sm-con-close">✕</button>
      </div>
      <div style="padding:15px 16px 17px;display:flex;flex-direction:column;gap:12px;">
        <div class="sm-banner info" style="display:block;">
          <div><b>ผู้ฝากขาย:</b> 👤 ${esc(consignorUser.username)} · <b>เซิร์ฟเวอร์:</b> ${esc(srvName)}</div>
          <div style="margin-top:4px;"><b>ยอดฝากขายพร้อมดึงรวม:</b> <span style="color:#fde68a;font-weight:900;">${fmtNum(consignorUser.onlineZeny)} Z</span> (ออนไลน์พร้อมเทรด ${candidates.length} ตัว)</div>
        </div>

        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">เลือกตัวถือเงินหลัก (ตัวที่เปิดจอรอรับเงินจากตัวอื่น)</label>
          <select class="sm-select" id="sm-con-holder" style="width:100%;">
            ${candidates.map((c, idx) => `
              <option value="${esc(c.listingId)}" ${idx === 0 ? 'selected' : ''}>
                ${esc(`${c.charName} (Lv.${c.baseLv}) · 🖥️ ${c.machineName}${c.channel ? ' · CH ' + c.channel : ''} · มีรวม ${fmtNum(c.totalCoins)} Z`)}
              </option>
            `).join('')}
          </select>
        </div>

        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">กรองขั้นต่ำยอดส่งต่อตัว (เฉพาะตัวที่มียอดเกิน "เก็บติดตัว" ถึงเกณฑ์นี้ · 0 = รวมทั้งหมด)</label>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            <input type="number" class="sm-input" id="sm-con-min-zeny" min="0" step="10000" value="0" style="flex:1;min-width:140px;font-weight:800;color:#fde68a;">
            <button type="button" class="sm-btn ghost sm" data-sm-con-min="0">ทั้งหมด</button>
            <button type="button" class="sm-btn ghost sm" data-sm-con-min="50000">≥ 50K</button>
            <button type="button" class="sm-btn ghost sm" data-sm-con-min="100000">≥ 100K</button>
            <button type="button" class="sm-btn ghost sm" data-sm-con-min="500000">≥ 500K</button>
          </div>
        </div>

        ${renderTransferMethodPickerHtml('sm-con', 'p2p')}

        <div id="sm-con-preview-box" style="background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.34);border-radius:11px;padding:11px 13px;font-size:12.5px;line-height:1.55;"></div>

        <div id="sm-con-info-box" style="font-size:11.5px;color:#a7f3d0;background:rgba(6,78,59,0.28);border:1px solid rgba(52,211,153,0.42);border-radius:10px;padding:9px 11px;line-height:1.5;">
          🛡️ <b>ปลอดภัย 100% ตามเงื่อนไขผู้ฝากขาย:</b>
          <br>• ระบบจะหัก <b>"เก็บติดตัว (Keep)"</b> ของแต่ละตัวละครตามที่ผู้ฝากขายตั้งไว้ก่อนโอนทุกตัว (หากตัวไหนตั้ง Keep ไว้จะเหลือเงินติดตัวไว้ให้ครบ)
          <br>• เงินถูกโอนรวมเข้าหา <b>ตัวถือเงินหลักของ ${esc(consignorUser.username)} เองเท่านั้น</b> ยังไม่มีการดึงเข้าตัวพ่อค้าและไม่สร้างหนี้ค้างเคลียร์
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:2px;">
          <button type="button" class="sm-btn ghost" id="sm-con-cancel">ยกเลิก</button>
          <button type="button" class="sm-btn gold" id="sm-con-start">🚀 เริ่มสั่งรวมเงินเหลือตัวถือเงินตัวเดียว</button>
        </div>
      </div>
    `);

    const sub = document.getElementById('sm-submodal');
    const holderSel = sub.querySelector('#sm-con-holder');
    const minInp = sub.querySelector('#sm-con-min-zeny');
    const previewBox = sub.querySelector('#sm-con-preview-box');
    const startBtn = sub.querySelector('#sm-con-start');
    let selectedTransferMethod = 'p2p';

    const updatePreview = () => {
      const holderLid = String(holderSel?.value || '');
      const minZ = Math.max(0, Math.floor(Number(minInp?.value || 0) || 0));
      const holder = candidates.find(x => String(x.listingId) === holderLid) || candidates[0];
      const senders = candidates.filter(x => String(x.listingId) !== String(holder.listingId) && x.profileId !== holder.profileId && Number(x.availableZeny || 0) > 0 && Number(x.availableZeny || 0) >= minZ);
      const estMove = senders.reduce((s, x) => s + Number(x.availableZeny || 0), 0);
      const machines = Array.from(new Set([holder, ...senders].map(x => x.machineName).filter(Boolean)));
      const isCmarket = selectedTransferMethod === 'cmarket';
      const estTax10 = Math.round(estMove * 0.10);
      const estNet10 = Math.max(0, estMove - estTax10);
      const estNet15 = Math.max(0, estMove - Math.round(estMove * 0.15));

      startBtn.disabled = senders.length === 0;
      startBtn.classList.toggle('gold', !isCmarket);
      startBtn.classList.toggle('green', isCmarket);
      startBtn.textContent = isCmarket ? '🛒 เริ่มรวมเงินผ่านตลาดกลาง' : '🚀 เริ่มสั่งรวมเงินเหลือตัวถือเงินตัวเดียว';

      if (senders.length === 0) {
        previewBox.innerHTML = `<span style="color:#fca5a5;">⚠️ ไม่มีตัวละครส่งที่มียอดเกินเก็บติดตัว (Keep) และถึงขั้นต่ำ ${fmtNum(minZ)} Z สำหรับรวมเข้า <b>${esc(holder.charName)}</b></span>`;
        return;
      }
      previewBox.innerHTML = `
        <div>🎯 <b>ตัวถือเงินหลัก:</b> <span style="color:#7dd3fc;font-weight:800;">${esc(holder.charName)}</span> (🖥️ ${esc(holder.machineName)}${!isCmarket && holder.channel ? ' · CH ' + holder.channel : ''})</div>
        <div style="margin-top:3px;">📦 <b>ตัวละครที่จะส่งเงินมารวม:</b> <b style="color:#6ee7b7;">${senders.length} ตัว</b> (ครอบคลุม ${machines.length} เครื่อง: ${esc(machines.join(', '))})</div>
        ${isCmarket ? `
          <div style="margin-top:4px;color:#a7f3d0;">🛒 <b>โหมดตลาดกลาง (ไม่ต้องย้าย CH / ไม่ติดคูลดาวน์):</b> ยอดรวม ${fmtNum(estMove)} Z ➔ รับสุทธิ ~<b style="color:#6ee7b7;">${fmtNum(estNet15)} – ${fmtNum(estNet10)} Z</b> (ขึ้นกับสถานะ Premium 10% / ธรรมดา 15%)</div>
        ` : `
          <div style="margin-top:3px;">💵 <b>ยอดเอมที่คาดว่าจะรวมได้เพิ่ม:</b> <b style="color:#fde68a;">+${fmtNum(estMove)} Z</b> ➔ รวมเป็น ~<b style="color:#6ee7b7;">${fmtNum(Number(holder.totalCoins || 0) + estMove)} Z</b></div>
        `}
      `;
    };

    sub.querySelector('#sm-con-close').onclick = closeSubModal;
    sub.querySelector('#sm-con-cancel').onclick = closeSubModal;
    holderSel.onchange = updatePreview;
    minInp.oninput = updatePreview;
    sub.querySelectorAll('[data-sm-con-min]').forEach(b => {
      b.onclick = () => {
        minInp.value = String(b.getAttribute('data-sm-con-min') || 0);
        updatePreview();
      };
    });
    sub.querySelectorAll('#sm-con-xfer-grid [data-xfer-method]').forEach(card => {
      card.onclick = () => {
        selectedTransferMethod = card.getAttribute('data-xfer-method') === 'cmarket' ? 'cmarket' : 'p2p';
        sub.querySelectorAll('#sm-con-xfer-grid [data-xfer-method]').forEach(c => {
          c.classList.toggle('is-active', c.getAttribute('data-xfer-method') === selectedTransferMethod);
        });
        updatePreview();
      };
    });
    updatePreview();

    startBtn.onclick = async () => {
      const holderListingId = String(holderSel?.value || '');
      const minTransferZeny = Math.max(0, Math.floor(Number(minInp?.value || 0) || 0));
      startBtn.disabled = true;
      startBtn.textContent = selectedTransferMethod === 'cmarket'
        ? '⏳ กำลังเริ่มรวมเงินผ่านตลาดกลาง...'
        : '⏳ กำลังส่งคำสั่งรวมเงินไปยังเครื่องผู้ฝากขาย...';
      try {
        const res = await apiFetch('/api/stock-money/consolidate/start', {
          method: 'POST',
          body: {
            serverKey: srvKey,
            serverName: srvName,
            consignorUsernameNorm: consignorUser.usernameNorm || consignorUser.username,
            holderListingId,
            minTransferZeny,
            transferMethod: selectedTransferMethod
          }
        });
        STATE.activeTradeId = res.tradeId;
        STATE.activeTrade = res.trade;
        openLiveTradeTracker(res.tradeId);
      } catch (e) {
        notifyToast('⚠️ สั่งรวมเงินไม่สำเร็จ: ' + e.message);
        startBtn.disabled = false;
        updatePreview();
      }
    };
  }

  function renderHubListingStatusBadge(l) {
    if (!l) return '<span class="sm-pill offline">⚫ ไม่ทราบ</span>';
    if (l.isOnline) {
      return `<span class="sm-pill online" style="font-size:10.5px;">🟢 ออนไลน์${l.channel ? ' CH ' + esc(l.channel) : ''}</span>`;
    }
    const qPos = Number(l.queuePos || l.liveStatus?.queuePos || 0);
    if (l.inLoginQueue || l.liveStatus?.inLoginQueue) {
      return `<span class="sm-pill warn" style="font-size:10.5px;">🟡 คิวล็อบบี้${qPos > 0 ? ' #' + qPos : ''}</span>`;
    }
    return '<span class="sm-pill warn" style="font-size:10.5px;">🟡 อยู่หน้า Lobby/คิว</span>';
  }

  function formatHubMachineHintsHtml(res) {
    const machines = Array.isArray(res?.machines) ? res.machines : [];
    const suggestedCh = Number(res?.suggestedCh || 295);
    if (machines.length === 0) {
      return `<span style="color:#a7f3d0;">✨ แนะนำ <b>CH ${suggestedCh}</b> (แชนแนลท้ายเซิร์ฟ คิวน้อย/เข้าไว)</span>`;
    }
    const top = machines.slice(0, 3).map(m => {
      const no = Number(m?.no || 0);
      const lo = Number(m?.ch?.[0] || 0);
      const hi = Number(m?.ch?.[1] || 0);
      const free = Number.isFinite(Number(m?.free)) ? Number(m.free) : (Number.isFinite(Number(m?.cap)) && Number.isFinite(Number(m?.online)) ? Math.max(0, Number(m.cap) - Number(m.online)) : null);
      const qLen = Number(m?.queue || 0);
      const seatTxt = free !== null ? `ว่าง ${free}` : (qLen > 0 ? `คิว ${qLen}` : 'เปิด');
      return `<span class="sm-pill ${free > 0 || qLen === 0 ? 'online' : 'warn'}" style="font-size:10px;">M${no} (CH ${lo}-${hi} · ${seatTxt})</span>`;
    }).join(' ');
    return `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span style="color:#5eead4;font-weight:700;">📡 สถานะเครื่องสด:</span> ${top} <span style="color:#fde68a;font-weight:700;">➔ แนะนำ CH ${suggestedCh}</span></div>`;
  }

  function openHubCollectModal({ scope = 'user', serverKey = '', serverName = '', consignorUser = null, listings = [], localProfiles = null, currentMachineKey = '' } = {}) {
    const isServerScope = scope === 'server';
    const srvKey = String(serverKey || STATE.selectedServerKey || '');
    const srvName = String(serverName || srvKey || 'ไม่ระบุเซิร์ฟ');
    const srvNorm = srvName.toLowerCase();
    const curMachineKey = String(currentMachineKey || STATE.me?.currentMachineKey || '');
    const profiles = Array.isArray(localProfiles)
      ? localProfiles
      : (Array.isArray(STATE.marketServerDetail?.localProfiles)
        ? STATE.marketServerDetail.localProfiles
        : (Array.isArray(STATE.me?.localProfiles) ? STATE.me.localProfiles : []));

    const eligibleListings = (Array.isArray(listings) ? listings : [])
      .filter(l => l && !l.inTrade && l.machineOnline !== false && l.canTrade !== false && !l.tradeLockMsg && computeListingPullableZeny(l) >= PULL_STEP_ZENY)
      .map(l => ({
        ...l,
        pullableZeny: computeListingPullableZeny(l),
        username: l.username || consignorUser?.username || '',
        usernameNorm: l.usernameNorm || consignorUser?.usernameNorm || consignorUser?.consignorUsernameNorm || consignorUser?.username || ''
      }))
      .sort((a, b) => Number(b.pullableZeny || 0) - Number(a.pullableZeny || 0));

    if (eligibleListings.length === 0) {
      notifyToast('⚠️ ยังไม่มีตัวละครที่มียอดพร้อมดึงหลังหักเก็บติดตัว (Keep) ตั้งแต่ 100,000 Z ขึ้นไป');
      return;
    }

    const receiverCandidates = profiles
      .filter(p => p && p.profileId)
      .sort((a, b) => {
        const aSame = String(a.serverName || '').toLowerCase() === srvNorm ? 1 : 0;
        const bSame = String(b.serverName || '').toLowerCase() === srvNorm ? 1 : 0;
        if (bSame !== aSame) return bSame - aSame;
        if (b.isOnline !== a.isOnline) return (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0);
        if (b.isRunning !== a.isRunning) return (b.isRunning ? 1 : 0) - (a.isRunning ? 1 : 0);
        return (b.baseLv || 0) - (a.baseLv || 0);
      });

    const selectedSet = new Set(eligibleListings.map(l => l.listingId));
    const totalEligibleZeny = eligibleListings.reduce((s, l) => s + Number(l.pullableZeny || 0), 0);
    const defaultQuickChs = [290, 292, 295, 298, 300];

    openSubModal(`
      <div class="sm-header" style="padding:13px 16px;">
        <div class="sm-title" style="font-size:15.5px;color:#5eead4;">
          🧲 รวมเงินเข้าพ่อค้า · ${isServerScope ? `ทั้งเซิร์ฟ ${esc(srvName)}` : `👤 ${esc(consignorUser?.username || '-')}`} (นัดเจอ CH 290+)
        </div>
        <button type="button" class="sm-btn ghost sm" id="sm-hub-close">✕</button>
      </div>
      <div style="padding:15px 16px 17px;display:flex;flex-direction:column;gap:11px;">
        <div class="sm-banner info" style="display:block;border-color:rgba(45,212,191,0.45);background:rgba(13,148,136,0.14);">
          <div>
            ${isServerScope
              ? `<b>ขอบเขต:</b> 🌐 ทั้งเซิร์ฟเวอร์ ${esc(srvName)}`
              : `<b>ผู้ฝากขาย:</b> 👤 ${esc(consignorUser?.username || '-')} · <b>เซิร์ฟเวอร์:</b> ${esc(srvName)}`}
            · <b>ตัวละครพร้อมเรียก:</b> <span style="color:#5eead4;font-weight:900;">${eligibleListings.length} ตัว</span> (รวมตัวที่อยู่ Lobby/คิว)
          </div>
          <div style="margin-top:4px;"><b>ยอดรวมพร้อมดึง (เฉพาะหลักแสน/ล้านหลังหัก Keep):</b> <span style="color:#fde68a;font-weight:900;">${fmtNum(totalEligibleZeny)} Z</span></div>
        </div>

        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">👑 เลือกตัวรับเงินบนเครื่องพ่อค้า (ตัวที่จะไปยืนปักหลักรับที่ Camp CH นัดพบ)</label>
          <select class="sm-select" id="sm-hub-receiver" style="width:100%;">
            ${receiverCandidates.length === 0
              ? '<option value="">-- ไม่พบโปรไฟล์บนเครื่องนี้ --</option>'
              : receiverCandidates.map(p => {
                  const sameSrv = String(p.serverName || '').toLowerCase() === srvNorm;
                  const stateIcon = p.isOnline ? '🟢' : (p.isRunning ? '🟡' : '⚫');
                  const stateNote = p.isOnline ? (p.channel ? ' CH ' + p.channel : ' ออนไลน์') : (p.isRunning ? ' (Lobby/คิว)' : ' (จอปิด)');
                  const tag = `${stateIcon} ${p.charName || p.profileName} [${p.serverName}] Lv.${p.baseLv}${stateNote} · ${fmtShortZ(p.totalCoins)} Z${p.hasPremium ? ' ⭐Prem' : ''}${!sameSrv ? ' (คนละเซิร์ฟ!)' : ''}`;
                  return `<option value="${esc(p.profileId)}" data-char="${esc(p.charName || p.profileName)}" data-running="${(p.isOnline || p.isRunning) ? '1' : '0'}" data-online="${p.isOnline ? '1' : '0'}" data-samesrv="${sameSrv ? '1' : '0'}">${esc(tag)}</option>`;
                }).join('')}
          </select>
        </div>

        <div style="background:rgba(15,23,42,0.82);border:1px solid rgba(45,212,191,0.36);border-radius:11px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <label class="sm-muted" style="font-weight:700;color:#99f6e4;">📍 CH นัดพบ (Meeting CH · แนะนำ 290–300 คิวน้อย)</label>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;" id="sm-hub-ch-pills">
              ${defaultQuickChs.map(ch => `<button type="button" class="sm-btn ghost sm" data-sm-hub-ch="${ch}" style="padding:3px 9px;font-size:11px;">CH ${ch}</button>`).join('')}
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <input type="number" class="sm-input" id="sm-hub-target-ch" min="1" max="999" value="295" style="width:110px;font-weight:900;color:#fde68a;font-size:14px;">
            <div id="sm-hub-machine-hints" class="sm-muted" style="font-size:11.5px;flex:1;">⏳ กำลังตรวจสอบเครื่องที่ว่างที่สุดบนเซิร์ฟ...</div>
          </div>
        </div>

        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:5px;">
            <label class="sm-muted">📋 รายชื่อตัวละครที่จะเรียกมาส่งเงิน (คลิกที่แถวเพื่อเลือก/ยกเลิก)</label>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" class="sm-btn ghost sm" id="sm-hub-select-all">เลือกทั้งหมด</button>
              <button type="button" class="sm-btn ghost sm" id="sm-hub-select-none">ไม่เลือกเลย</button>
            </div>
          </div>
          <div class="sm-srv-con-list" id="sm-hub-list"></div>
        </div>

        <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;">
          <input type="text" class="sm-input" id="sm-hub-note" placeholder="หมายเหตุรอบดึง (เว้นว่างได้)" maxlength="160">
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#cbd5e1;cursor:pointer;white-space:nowrap;">
            <input type="checkbox" id="sm-hub-vault" checked> 🏦 ฝากคลังตัวรับหลังปิดรอบ
          </label>
        </div>

        <div id="sm-hub-preview" style="background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.34);border-radius:11px;padding:10px 12px;font-size:12.5px;line-height:1.5;"></div>

        <div style="font-size:11.5px;color:#a7f3d0;background:rgba(6,78,59,0.28);border:1px solid rgba(45,212,191,0.42);border-radius:10px;padding:9px 11px;line-height:1.55;">
          🧲 <b>กติกาโหมดนัดเจอ CH 290+ (มาถึงก่อน เดลก่อน · ภาษี 0%):</b>
          <br>• ตัวรับพ่อค้าจะไปยืนปักหลักรอที่ <b>Camp CH นัดพบ</b> และสั่งทุกตัวละครที่เลือกย้ายมาพร้อมกัน (รองรับตัวที่อยู่หน้า Lobby / คิว)
          <br>• <b>ตัวไหนถึง Camp ก่อน ระบบรับเดลให้ก่อนทันทีตามคิว</b> ไม่ต้องรอตัวที่ติดคิวหรือติดคูลดาวน์
          <br>• ล็อก <b>เก็บติดตัว (Keep) 2 ชั้น + ดึงเฉพาะทีละ 100,000 Z</b> และบันทึกยอดค้างเคลียร์แยกให้แต่ละตัวอัตโนมัติ
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:2px;">
          <button type="button" class="sm-btn ghost" id="sm-hub-cancel">ยกเลิก</button>
          <button type="button" class="sm-btn sm-btn-accent" id="sm-hub-start" style="background:linear-gradient(135deg,#0d9488,#059669);border-color:#2dd4bf;color:#fff;font-weight:800;">🧲 เริ่มนัดรับเข้าพ่อค้าที่ Camp CH 295</button>
        </div>
      </div>
    `);

    const sub = document.getElementById('sm-submodal');
    const recSel = sub.querySelector('#sm-hub-receiver');
    const chInp = sub.querySelector('#sm-hub-target-ch');
    const chPillsWrap = sub.querySelector('#sm-hub-ch-pills');
    const hintsEl = sub.querySelector('#sm-hub-machine-hints');
    const listEl = sub.querySelector('#sm-hub-list');
    const previewBox = sub.querySelector('#sm-hub-preview');
    const startBtn = sub.querySelector('#sm-hub-start');
    let userEditedCh = false;

    const getVisibleListings = () => {
      const recPid = String(recSel?.value || '');
      return eligibleListings.filter(l => {
        if (recPid && String(l.profileId) === recPid && (!curMachineKey || String(l.machineKey || '') === curMachineKey)) {
          return false;
        }
        return true;
      });
    };

    const syncChPillHighlight = () => {
      const curVal = Math.max(1, Math.min(999, Math.floor(Number(chInp?.value || 295) || 295)));
      chPillsWrap?.querySelectorAll('[data-sm-hub-ch]').forEach(btn => {
        const isActive = Number(btn.getAttribute('data-sm-hub-ch')) === curVal;
        btn.style.background = isActive ? 'rgba(20,184,166,0.32)' : '';
        btn.style.borderColor = isActive ? '#2dd4bf' : '';
        btn.style.color = isActive ? '#99f6e4' : '';
      });
    };

    const bindChPills = () => {
      chPillsWrap?.querySelectorAll('[data-sm-hub-ch]').forEach(btn => {
        btn.onclick = () => {
          userEditedCh = true;
          chInp.value = String(btn.getAttribute('data-sm-hub-ch') || 295);
          syncChPillHighlight();
          refreshUi();
        };
      });
    };

    const refreshUi = () => {
      const recPid = String(recSel?.value || '');
      const selOpt = recSel?.selectedOptions?.[0];
      const recChar = selOpt?.getAttribute('data-char') || recPid || '-';
      const recRunning = selOpt?.getAttribute('data-running') === '1';
      const recSameSrv = selOpt?.getAttribute('data-samesrv') === '1';
      const targetCh = Math.max(1, Math.min(999, Math.floor(Number(chInp?.value || 295) || 295)));
      const visible = getVisibleListings();

      listEl.innerHTML = visible.length === 0
        ? '<div class="sm-muted" style="padding:10px;text-align:center;">ไม่มีตัวละครที่พร้อมดึง</div>'
        : visible.map(l => {
            const checked = selectedSet.has(l.listingId);
            return `
              <div class="sm-srv-con-row ${checked ? 'is-selected' : ''}" data-hub-row="${esc(l.listingId)}" style="grid-template-columns:22px minmax(0,1.25fr) auto auto auto;">
                <input type="checkbox" ${checked ? 'checked' : ''} tabindex="-1">
                <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                  ${isServerScope && l.username ? `<span class="sm-muted" style="font-size:11px;">👤 ${esc(l.username)} · </span>` : ''}
                  <b>${esc(l.charName)}</b> <span class="sm-muted">Lv.${l.baseLv}</span>
                </div>
                <div>${renderHubListingStatusBadge(l)}</div>
                <span class="sm-muted" style="font-size:10.5px;white-space:nowrap;">Keep ${fmtShortZ(l.keepZeny || 0)}</span>
                <div class="sm-zeny" style="font-size:12px;">${fmtNum(l.pullableZeny)} Z</div>
              </div>
            `;
          }).join('');

      listEl.querySelectorAll('[data-hub-row]').forEach(row => {
        row.onclick = () => {
          const lid = row.getAttribute('data-hub-row');
          if (!lid) return;
          if (selectedSet.has(lid)) selectedSet.delete(lid);
          else selectedSet.add(lid);
          refreshUi();
        };
      });

      const chosen = visible.filter(l => selectedSet.has(l.listingId));
      const estTotal = chosen.reduce((s, l) => s + Number(l.pullableZeny || 0), 0);
      const lobbyCnt = chosen.filter(l => !l.isOnline).length;

      let warnHtml = '';
      if (!recPid) warnHtml = '<div style="color:#fca5a5;">⚠️ กรุณาเลือกตัวรับเงินบนเครื่องพ่อค้า</div>';
      else if (!recRunning) warnHtml = `<div style="color:#fca5a5;">⚠️ ตัวรับ <b>${esc(recChar)}</b> ยังไม่ได้เปิดจอ (กรุณาเปิดจอก่อน)</div>`;
      else if (!recSameSrv) warnHtml = `<div style="color:#fca5a5;">⚠️ ตัวรับ <b>${esc(recChar)}</b> อยู่คนละเซิร์ฟกับ ${esc(srvName)}</div>`;
      else if (chosen.length === 0) warnHtml = '<div style="color:#fca5a5;">⚠️ กรุณาเลือกตัวละครที่ต้องการดึงอย่างน้อย 1 ตัว</div>';

      startBtn.disabled = !recPid || !recRunning || !recSameSrv || chosen.length === 0;
      startBtn.textContent = `🧲 เริ่มนัดรับเข้าพ่อค้าที่ Camp CH ${targetCh} (${chosen.length} ตัว)`;
      syncChPillHighlight();

      previewBox.innerHTML = `
        ${warnHtml}
        <div>👑 <b>ตัวรับเงินพ่อค้า:</b> <span style="color:#7dd3fc;font-weight:800;">${esc(recChar)}</span> · 📍 <b>จุดนัดพบ:</b> <span class="sm-pill warn" style="font-size:11px;">Camp CH ${targetCh}</span></div>
        <div style="margin-top:3px;">📦 <b>ตัวละครที่จะเรียกมารวม:</b> <b style="color:#5eead4;">${chosen.length} ตัว</b>${lobbyCnt > 0 ? ` <span style="color:#fde68a;">(รวม ${lobbyCnt} ตัวที่อยู่ Lobby/คิว)</span>` : ''} · 💵 <b>ยอดพร้อมดึงรวม:</b> <b style="color:#fde68a;">+${fmtNum(estTotal)} Z</b></div>
      `;
    };

    const loadMachineSuggestions = async () => {
      try {
        const recPid = String(recSel?.value || '');
        const qs = `?server=${encodeURIComponent(srvName)}${recPid ? '&profileId=' + encodeURIComponent(recPid) : ''}`;
        const res = await apiFetch('/api/stock-money/receiver-machines' + qs);
        if (!document.getElementById('sm-hub-machine-hints')) return;
        const suggested = Number(res?.suggestedCh || 295);
        if (!userEditedCh && suggested >= 1 && suggested <= 999) {
          chInp.value = String(suggested);
        }
        if (Array.isArray(res?.quickChannels) && res.quickChannels.length > 0 && chPillsWrap) {
          chPillsWrap.innerHTML = res.quickChannels
            .map(ch => `<button type="button" class="sm-btn ghost sm" data-sm-hub-ch="${Number(ch)}" style="padding:3px 9px;font-size:11px;">CH ${Number(ch)}</button>`)
            .join('');
          bindChPills();
        }
        if (hintsEl) hintsEl.innerHTML = formatHubMachineHintsHtml(res);
        refreshUi();
      } catch (_) {
        if (hintsEl) hintsEl.innerHTML = '<span style="color:#94a3b8;">✨ แนะนำ <b>CH 295</b> (แชนแนลท้ายเซิร์ฟ 290–300 คิวน้อย)</span>';
      }
    };

    sub.querySelector('#sm-hub-close').onclick = closeSubModal;
    sub.querySelector('#sm-hub-cancel').onclick = closeSubModal;
    recSel.onchange = () => {
      refreshUi();
      loadMachineSuggestions();
    };
    chInp.oninput = () => {
      userEditedCh = true;
      refreshUi();
    };
    sub.querySelector('#sm-hub-select-all').onclick = () => {
      for (const l of getVisibleListings()) selectedSet.add(l.listingId);
      refreshUi();
    };
    sub.querySelector('#sm-hub-select-none').onclick = () => {
      selectedSet.clear();
      refreshUi();
    };
    bindChPills();
    refreshUi();
    loadMachineSuggestions();

    startBtn.onclick = async () => {
      const receiverProfileId = String(recSel?.value || '').trim();
      const receiverCharName = recSel?.selectedOptions?.[0]?.getAttribute('data-char') || receiverProfileId;
      const targetChannel = Math.max(1, Math.min(999, Math.floor(Number(chInp?.value || 295) || 295)));
      const depositReceiverVault = Boolean(sub.querySelector('#sm-hub-vault')?.checked);
      const note = String(sub.querySelector('#sm-hub-note')?.value || '').trim();
      const listingIds = getVisibleListings().filter(l => selectedSet.has(l.listingId)).map(l => l.listingId);
      if (!receiverProfileId || listingIds.length === 0) return;

      startBtn.disabled = true;
      startBtn.textContent = `⏳ กำลังเริ่มนัดรับที่ Camp CH ${targetChannel}...`;
      try {
        const res = await apiFetch('/api/stock-money/hub-collect/start', {
          method: 'POST',
          body: {
            scope: isServerScope ? 'server' : 'user',
            serverKey: srvKey,
            serverName: srvName,
            ...(!isServerScope ? {
              consignorUsername: consignorUser?.username || '',
              consignorUsernameNorm: consignorUser?.usernameNorm || consignorUser?.consignorUsernameNorm || consignorUser?.username || ''
            } : {}),
            receiverProfileId,
            receiverCharName,
            targetChannel,
            listingIds,
            minZeny: PULL_STEP_ZENY,
            depositReceiverVault,
            note
          }
        });
        STATE.activeTradeId = res.tradeId;
        STATE.activeTrade = res.trade;
        openLiveTradeTracker(res.tradeId);
      } catch (e) {
        notifyToast('⚠️ เริ่มรวมเงินเข้าพ่อค้าไม่สำเร็จ: ' + e.message);
        refreshUi();
      }
    };
  }

  function openServerConsolidateModal(serverDetail) {
    const srvKey = String(serverDetail?.serverKey || STATE.selectedServerKey || '');
    const srvName = String(serverDetail?.serverName || srvKey);
    const srvNorm = srvName.toLowerCase();
    const curMachineKey = String(serverDetail?.currentMachineKey || STATE.me?.currentMachineKey || '');
    const users = Array.isArray(serverDetail?.users) ? serverDetail.users : [];
    const localProfiles = Array.isArray(serverDetail?.localProfiles)
      ? serverDetail.localProfiles
      : (Array.isArray(STATE.me?.localProfiles) ? STATE.me.localProfiles : []);

    const allEligibleListings = [];
    for (const u of users) {
      for (const l of (u.listings || [])) {
        const pullableZ = computeListingPullableZeny(l);
        if (!l.inTrade && l.machineOnline !== false && l.canTrade !== false && !l.tradeLockMsg && pullableZ >= PULL_STEP_ZENY) {
          allEligibleListings.push({
            ...l,
            pullableZeny: pullableZ,
            username: u.username,
            usernameNorm: u.usernameNorm || u.username
          });
        }
      }
    }
    allEligibleListings.sort((a, b) => Number(b.pullableZeny || 0) - Number(a.pullableZeny || 0));

    if (allEligibleListings.length === 0) {
      notifyToast('⚠️ ยังไม่มีตัวละครที่มียอดพร้อมดึงตั้งแต่ 100,000 Z ขึ้นไปในเซิร์ฟเวอร์นี้');
      return;
    }

    const receiverCandidates = localProfiles
      .filter(p => p && p.profileId)
      .sort((a, b) => {
        const aSame = String(a.serverName || '').toLowerCase() === srvNorm ? 1 : 0;
        const bSame = String(b.serverName || '').toLowerCase() === srvNorm ? 1 : 0;
        if (bSame !== aSame) return bSame - aSame;
        if (b.isOnline !== a.isOnline) return (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0);
        if (b.isRunning !== a.isRunning) return (b.isRunning ? 1 : 0) - (a.isRunning ? 1 : 0);
        return (b.baseLv || 0) - (a.baseLv || 0);
      });

    const selectedSet = new Set(allEligibleListings.map(l => l.listingId));
    const readyConsignorCount = new Set(allEligibleListings.map(l => l.usernameNorm)).size;
    const readyTotalZeny = allEligibleListings.reduce((s, l) => s + Number(l.pullableZeny || 0), 0);
    const defaultQuickChs = [290, 292, 295, 298, 300];

    openSubModal(`
      <div class="sm-header" style="padding:13px 16px;">
        <div class="sm-title" style="font-size:15.5px;">🌐 รวมเงินทั้งเซิร์ฟเวอร์ (${esc(srvName)})</div>
        <button type="button" class="sm-btn ghost sm" id="sm-srv-con-close">✕</button>
      </div>
      <div style="padding:15px 16px 17px;display:flex;flex-direction:column;gap:11px;">
        <div class="sm-banner info" style="display:block;">
          <div><b>เซิร์ฟเวอร์:</b> 🌐 ${esc(srvName)} · <b>ผู้ฝากขายพร้อมดึง:</b> 👤 ${readyConsignorCount} คน (${allEligibleListings.length} ตัวละคร)</div>
          <div style="margin-top:4px;"><b>ยอดฝากขายพร้อมดึงรวมทั้งเซิร์ฟ:</b> <span style="color:#fde68a;font-weight:900;">${fmtNum(readyTotalZeny)} Z</span></div>
        </div>

        <div>
          <label class="sm-muted" style="display:block;margin-bottom:5px;">เลือกรูปแบบการรวมเงินทั้งเซิร์ฟ</label>
          <div class="sm-xfer-method-grid" id="sm-srv-mode-grid">
            <button type="button" class="sm-xfer-method-card is-active" data-srv-mode="hub">
              <div class="sm-xfer-method-top">
                <span class="sm-xfer-method-title" style="color:#5eead4;">🧲 นัดเจอ CH 290+ (มาถึงก่อน เดลก่อน — แนะนำ)</span>
                <span class="sm-xfer-method-pill" style="background:rgba(20,184,166,0.22);border-color:rgba(45,212,191,0.55);color:#99f6e4;">ภาษี 0% · รองรับ Lobby</span>
              </div>
              <div class="sm-xfer-method-sub">ตัวรับจอดรอ Camp CH ท้ายเซิร์ฟคิวน้อย · สั่งทุกตัวย้ายมาพร้อมกัน ใครถึงก่อนเดลก่อนทันที</div>
            </button>
            <button type="button" class="sm-xfer-method-card" data-srv-mode="legacy">
              <div class="sm-xfer-method-top">
                <span class="sm-xfer-method-title">🔄 โหมดดึงทีละตัว / ตลาดกลาง (แบบเดิม)</span>
                <span class="sm-xfer-method-pill">P2P / ตลาดกลาง</span>
              </div>
              <div class="sm-xfer-method-sub">ดึงทีละตัวแบบเดิม หรือเลือกดึงผ่านตลาดกลางเพื่อเลี่ยงคูลดาวน์ย้าย CH 5 นาที</div>
            </button>
          </div>
        </div>

        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">👑 เลือกตัวรับเงินบนเครื่องพ่อค้า (ต้องอยู่เซิร์ฟ ${esc(srvName)} และเปิดจออยู่)</label>
          <select class="sm-select" id="sm-srv-con-receiver" style="width:100%;">
            ${receiverCandidates.length === 0
              ? '<option value="">-- ไม่พบโปรไฟล์บนเครื่องนี้ --</option>'
              : receiverCandidates.map(p => {
                  const sameSrv = String(p.serverName || '').toLowerCase() === srvNorm;
                  const stateIcon = p.isOnline ? '🟢' : (p.isRunning ? '🟡' : '⚫');
                  const stateNote = p.isOnline ? (p.channel ? ' CH ' + p.channel : '') : (p.isRunning ? ' (Lobby/คิว)' : ' (จอปิด)');
                  const tag = `${stateIcon} ${p.charName || p.profileName} [${p.serverName}] Lv.${p.baseLv}${stateNote} · ${fmtShortZ(p.totalCoins)} Z${p.hasPremium ? ' ⭐Prem' : ''}${!sameSrv ? ' (คนละเซิร์ฟ!)' : ''}`;
                  return `<option value="${esc(p.profileId)}" data-char="${esc(p.charName || p.profileName)}" data-running="${(p.isOnline || p.isRunning) ? '1' : '0'}" data-online="${p.isOnline ? '1' : '0'}" data-samesrv="${sameSrv ? '1' : '0'}" data-prem="${p.hasPremium ? '1' : '0'}">${esc(tag)}</option>`;
                }).join('')}
          </select>
        </div>

        <div id="sm-srv-hub-ch-box" style="background:rgba(15,23,42,0.82);border:1px solid rgba(45,212,191,0.38);border-radius:11px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <label class="sm-muted" style="font-weight:700;color:#99f6e4;">📍 CH นัดพบ (Meeting CH · แนะนำ 290–300)</label>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;" id="sm-srv-hub-ch-pills">
              ${defaultQuickChs.map(ch => `<button type="button" class="sm-btn ghost sm" data-sm-srv-hub-ch="${ch}" style="padding:3px 9px;font-size:11px;">CH ${ch}</button>`).join('')}
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <input type="number" class="sm-input" id="sm-srv-hub-target-ch" min="1" max="999" value="295" style="width:110px;font-weight:900;color:#fde68a;font-size:14px;">
            <div id="sm-srv-hub-machine-hints" class="sm-muted" style="font-size:11.5px;flex:1;">⏳ กำลังตรวจสอบเครื่องที่ว่างที่สุดบนเซิร์ฟ...</div>
          </div>
        </div>

        <div id="sm-srv-legacy-xfer-wrap" style="display:none;">
          ${renderTransferMethodPickerHtml('sm-srv-con', 'p2p')}
        </div>

        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:5px;">
            <label class="sm-muted">กรองขั้นต่ำยอดส่งต่อตัว (0 = ดึงทั้งหมดที่เลือก)</label>
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" class="sm-btn ghost sm" id="sm-srv-con-select-all">เลือกทั้งหมด</button>
              <button type="button" class="sm-btn ghost sm" id="sm-srv-con-select-none">ไม่เลือกเลย</button>
            </div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            <input type="number" class="sm-input" id="sm-srv-con-min-zeny" min="0" step="100000" value="0" style="flex:1;min-width:130px;font-weight:800;color:#fde68a;">
            <button type="button" class="sm-btn ghost sm" data-sm-srv-min="0">ทั้งหมด</button>
            <button type="button" class="sm-btn ghost sm" data-sm-srv-min="100000">≥ 100K</button>
            <button type="button" class="sm-btn ghost sm" data-sm-srv-min="500000">≥ 500K</button>
            <button type="button" class="sm-btn ghost sm" data-sm-srv-min="1000000">≥ 1M</button>
          </div>
        </div>

        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">📋 เลือกรายชื่อตัวละครในเซิร์ฟที่จะดึง (คลิกที่แถวเพื่อเลือก/ยกเลิก)</label>
          <div class="sm-srv-con-list" id="sm-srv-con-list"></div>
        </div>

        <div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;align-items:center;">
          <input type="text" class="sm-input" id="sm-srv-con-note" placeholder="หมายเหตุ (เช่น รวมรอบดึก · เว้นว่างได้)" maxlength="160">
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#cbd5e1;cursor:pointer;white-space:nowrap;">
            <input type="checkbox" id="sm-srv-con-vault" checked> 🏦 ฝากคลังตัวรับหลังเสร็จ
          </label>
        </div>

        <div id="sm-srv-con-preview" style="background:rgba(15,23,42,0.85);border:1px solid rgba(56,189,248,0.34);border-radius:11px;padding:10px 12px;font-size:12.5px;line-height:1.5;"></div>

        <div id="sm-srv-con-rule-box" style="font-size:11.5px;color:#a7f3d0;background:rgba(6,78,59,0.28);border:1px solid rgba(52,211,153,0.42);border-radius:10px;padding:9px 11px;line-height:1.55;"></div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:2px;">
          <button type="button" class="sm-btn ghost" id="sm-srv-con-cancel">ยกเลิก</button>
          <button type="button" class="sm-btn gold" id="sm-srv-con-start">🧲 เริ่มนัดรับทั้งเซิร์ฟ (CH 295)</button>
        </div>
      </div>
    `);

    const sub = document.getElementById('sm-submodal');
    const recSel = sub.querySelector('#sm-srv-con-receiver');
    const minInp = sub.querySelector('#sm-srv-con-min-zeny');
    const listEl = sub.querySelector('#sm-srv-con-list');
    const previewBox = sub.querySelector('#sm-srv-con-preview');
    const ruleBox = sub.querySelector('#sm-srv-con-rule-box');
    const startBtn = sub.querySelector('#sm-srv-con-start');
    const hubChBox = sub.querySelector('#sm-srv-hub-ch-box');
    const hubChInp = sub.querySelector('#sm-srv-hub-target-ch');
    const hubChPillsWrap = sub.querySelector('#sm-srv-hub-ch-pills');
    const hubHintsEl = sub.querySelector('#sm-srv-hub-machine-hints');
    const legacyXferWrap = sub.querySelector('#sm-srv-legacy-xfer-wrap');
    let selectedSrvMode = 'hub'; // 'hub' | 'legacy'
    let selectedSrvTransferMethod = 'p2p';
    let userEditedSrvHubCh = false;

    const getVisibleListings = () => {
      const recPid = String(recSel?.value || '');
      const minZ = Math.max(PULL_STEP_ZENY, Math.floor(Number(minInp?.value || 0) || 0));
      return allEligibleListings.filter(l => {
        if (recPid && String(l.profileId) === recPid && (!curMachineKey || String(l.machineKey || '') === curMachineKey)) {
          return false;
        }
        if (selectedSrvMode === 'legacy' && !l.canPullNow) {
          return false;
        }
        return Number(l.pullableZeny || 0) >= minZ;
      });
    };

    const syncSrvHubChPills = () => {
      const curVal = Math.max(1, Math.min(999, Math.floor(Number(hubChInp?.value || 295) || 295)));
      hubChPillsWrap?.querySelectorAll('[data-sm-srv-hub-ch]').forEach(btn => {
        const isActive = Number(btn.getAttribute('data-sm-srv-hub-ch')) === curVal;
        btn.style.background = isActive ? 'rgba(20,184,166,0.32)' : '';
        btn.style.borderColor = isActive ? '#2dd4bf' : '';
        btn.style.color = isActive ? '#99f6e4' : '';
      });
    };

    const bindSrvHubChPills = () => {
      hubChPillsWrap?.querySelectorAll('[data-sm-srv-hub-ch]').forEach(btn => {
        btn.onclick = () => {
          userEditedSrvHubCh = true;
          hubChInp.value = String(btn.getAttribute('data-sm-srv-hub-ch') || 295);
          syncSrvHubChPills();
          refreshPreviewAndList();
        };
      });
    };

    const refreshPreviewAndList = () => {
      const recPid = String(recSel?.value || '');
      const selOpt = recSel?.selectedOptions?.[0];
      const recChar = selOpt?.getAttribute('data-char') || recPid || '-';
      const recOnline = selOpt?.getAttribute('data-online') === '1';
      const recRunning = selOpt?.getAttribute('data-running') === '1';
      const recSameSrv = selOpt?.getAttribute('data-samesrv') === '1';
      const recIsPrem = selOpt?.getAttribute('data-prem') === '1';
      const isHubMode = selectedSrvMode === 'hub';
      const isCmarket = !isHubMode && selectedSrvTransferMethod === 'cmarket';
      const targetHubCh = Math.max(1, Math.min(999, Math.floor(Number(hubChInp?.value || 295) || 295)));
      const visible = getVisibleListings();

      if (hubChBox) hubChBox.style.display = isHubMode ? 'flex' : 'none';
      if (legacyXferWrap) legacyXferWrap.style.display = isHubMode ? 'none' : 'block';
      syncSrvHubChPills();

      listEl.innerHTML = visible.length === 0
        ? '<div class="sm-muted" style="padding:10px;text-align:center;">ไม่มีตัวละครที่เข้าเกณฑ์ขั้นต่ำ</div>'
        : visible.map(l => {
            const checked = selectedSet.has(l.listingId);
            return `
              <div class="sm-srv-con-row ${checked ? 'is-selected' : ''}" data-srv-con-row="${esc(l.listingId)}">
                <input type="checkbox" ${checked ? 'checked' : ''} tabindex="-1">
                <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"><b>👤 ${esc(l.username)}</b></div>
                <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(l.charName)} <span class="sm-muted">Lv.${l.baseLv}</span></div>
                ${isHubMode ? renderHubListingStatusBadge(l) : `<span class="sm-pill sky" style="font-size:10.5px;">${l.channel ? 'CH ' + l.channel : '-'}</span>`}
                <div class="sm-zeny" style="font-size:12px;">${fmtNum(l.pullableZeny)} Z</div>
              </div>
            `;
          }).join('');

      listEl.querySelectorAll('[data-srv-con-row]').forEach(row => {
        row.onclick = () => {
          const lid = row.getAttribute('data-srv-con-row');
          if (!lid) return;
          if (selectedSet.has(lid)) selectedSet.delete(lid);
          else selectedSet.add(lid);
          refreshPreviewAndList();
        };
      });

      const chosen = visible.filter(l => selectedSet.has(l.listingId));
      const chosenConsignors = new Set(chosen.map(l => l.usernameNorm)).size;
      const estTotal = chosen.reduce((s, l) => s + Number(l.pullableZeny || 0), 0);
      const estTaxPct = recIsPrem ? 10 : 15;
      const estTaxAmt = Math.round((estTotal * estTaxPct) / 100);
      const estNetAmt = Math.max(0, estTotal - estTaxAmt);
      const receiverReadyOk = isHubMode ? recRunning : recOnline;

      startBtn.disabled = !recPid || !receiverReadyOk || !recSameSrv || chosen.length === 0;
      startBtn.classList.toggle('gold', !isCmarket && !isHubMode);
      startBtn.classList.toggle('green', isCmarket);
      if (isHubMode) {
        startBtn.style.background = 'linear-gradient(135deg,#0d9488,#059669)';
        startBtn.style.borderColor = '#2dd4bf';
        startBtn.style.color = '#fff';
        startBtn.textContent = `🧲 เริ่มนัดรับทั้งเซิร์ฟที่ Camp CH ${targetHubCh} (${chosen.length} ตัว)`;
      } else {
        startBtn.style.background = '';
        startBtn.style.borderColor = '';
        startBtn.style.color = '';
        startBtn.textContent = isCmarket ? '🛒 เริ่มรวมเงินทั้งเซิร์ฟผ่านตลาดกลาง' : '🚀 เริ่มรวมเงินทั้งเซิร์ฟ (แบบเดิม)';
      }

      if (ruleBox) {
        ruleBox.innerHTML = isHubMode ? `
          🧲 <b>กติกาโหมดนัดเจอ CH 290+ (มาถึงก่อน เดลก่อน · ภาษี 0%):</b>
          <br>• ตัวรับ <b>${esc(recChar)}</b> จะไปยืนรอที่ <b>Camp CH ${targetHubCh}</b> แล้วเรียกทุกตัวละครที่เลือกย้ายมาพร้อมกัน (รวมตัวที่อยู่หน้า Lobby / คิว)
          <br>• <b>มาถึง Camp ก่อน ได้คิวเดลก่อนทันที</b> ไม่ต้องรอตัวที่ติดคิวหรือคูลดาวน์ย้าย CH
          <br>• ล็อกเก็บติดตัว (Keep) 2 ชั้น + ดึงเฉพาะหลักแสน/ล้าน และแยกลงบัญชี <b>ค้างเคลียร์ราย User</b> อัตโนมัติทุกตัวที่เดลสำเร็จ
        ` : (isCmarket ? `
          🛒 <b>กติการวมเงินทั้งเซิร์ฟผ่านตลาดกลาง (ไม่ต้องย้าย CH / ไม่ติดคูลดาวน์):</b>
          <br>• ดึงตัวละครได้ครบทุก CH <b>โดยไม่ต้องย้าย CH และไม่ถูกข้ามเพราะติดคูลดาวน์ย้าย CH 5 นาที</b>
          <br>• ตัวรับ (${esc(recChar)}) จะตั้งขายไอเทมบนตลาดกลาง แล้วแต่ละตัวส่งจะซื้อให้อัตโนมัติ (ภาษี ${estTaxPct}% ${recIsPrem ? '⭐ Premium' : 'ธรรมดา'})
          <br>• บันทึกยอดดึงจริงแยกบัญชี <b>ค้างเคลียร์ราย User</b> ในหน้าเคลียร์ยอด &amp; สลิปให้อัตโนมัติหลังดึงสำเร็จทุกตัว
        ` : `
          🛡️ <b>กติกาย้าย CH อัตโนมัติ (ตัวรับย้ายไปหาสูงสุด 1 ครั้ง + ข้ามตัวติดคูลดาวน์ทันที):</b>
          <br>• ดึงตัวที่อยู่ CH เดียวกับตัวรับก่อน แล้วค่อยเรียกตัวอื่นมาหา
          <br>• หากตัวส่งตัวใด <b>ย้าย CH ไม่ได้</b> (ติดคูลดาวน์/CH เต็ม) ตัวรับจะ <b>ย้าย CH ไปหาให้ 1 ครั้ง (1/1)</b> — ตัวถัดไปที่ย้าย CH ไม่ได้อีกจะ <b>ข้าม (Skip)</b> ทันที เพื่อให้ตัวที่เหลือเดินมาหาตัวรับต่อได้อย่างต่อเนื่อง
          <br>• ทุกยอดที่ดึงสำเร็จจะแยกลงบัญชี <b>ค้างเคลียร์ราย User</b> ในหน้าเคลียร์ยอด &amp; สลิปให้อัตโนมัติ
        `);
      }

      let warnHtml = '';
      if (!recPid) warnHtml = '<div style="color:#fca5a5;">⚠️ กรุณาเลือกตัวรับเงินบนเครื่องพ่อค้า</div>';
      else if (!receiverReadyOk) warnHtml = `<div style="color:#fca5a5;">⚠️ ตัวรับ <b>${esc(recChar)}</b> ${isHubMode ? 'ยังไม่ได้เปิดจอ' : 'ยังไม่ได้เปิดจอออนไลน์'}</div>`;
      else if (!recSameSrv) warnHtml = `<div style="color:#fca5a5;">⚠️ ตัวรับ <b>${esc(recChar)}</b> อยู่คนละเซิร์ฟกับ ${esc(srvName)}</div>`;
      else if (chosen.length === 0) warnHtml = '<div style="color:#fca5a5;">⚠️ กรุณาเลือกตัวละครที่ต้องการดึงอย่างน้อย 1 ตัว</div>';

      previewBox.innerHTML = `
        ${warnHtml}
        <div>👑 <b>ตัวรับเงินพ่อค้า:</b> <span style="color:#7dd3fc;font-weight:800;">${esc(recChar)}</span> ${isHubMode ? `<span class="sm-pill warn" style="font-size:10.5px;">📍 นัดเจอ Camp CH ${targetHubCh}</span>` : (isCmarket ? `<span class="sm-pill ok" style="font-size:10.5px;">${recIsPrem ? '⭐ Premium ภาษี 10%' : 'ธรรมดา ภาษี 15%'}</span>` : '')}</div>
        <div style="margin-top:3px;">📦 <b>รายการที่จะดึง:</b> <b style="color:#6ee7b7;">${chosen.length} ตัว</b> (จาก <b style="color:#bae6fd;">${chosenConsignors} ผู้ฝากขาย</b>)</div>
        ${isCmarket ? `
          <div style="margin-top:3px;">💰 <b>ยอดที่สั่งดึงรวม:</b> <b style="color:#fde68a;">${fmtNum(estTotal)} Z</b> · <b>ภาษี ${estTaxPct}%:</b> <span style="color:#fca5a5;">-${fmtNum(estTaxAmt)} Z</span> ➔ <b>ตัวรับได้สุทธิ:</b> <b style="color:#6ee7b7;">+${fmtNum(estNetAmt)} Z</b></div>
        ` : `
          <div style="margin-top:3px;">💰 <b>ยอดรวมที่คาดว่าจะดึงได้:</b> <b style="color:#fde68a;">+${fmtNum(estTotal)} Z</b></div>
        `}
      `;
    };

    const loadSrvMachineSuggestions = async () => {
      try {
        const recPid = String(recSel?.value || '');
        const qs = `?server=${encodeURIComponent(srvName)}${recPid ? '&profileId=' + encodeURIComponent(recPid) : ''}`;
        const res = await apiFetch('/api/stock-money/receiver-machines' + qs);
        if (!document.getElementById('sm-srv-hub-machine-hints')) return;
        const suggested = Number(res?.suggestedCh || 295);
        if (!userEditedSrvHubCh && suggested >= 1 && suggested <= 999) {
          hubChInp.value = String(suggested);
        }
        if (Array.isArray(res?.quickChannels) && res.quickChannels.length > 0 && hubChPillsWrap) {
          hubChPillsWrap.innerHTML = res.quickChannels
            .map(ch => `<button type="button" class="sm-btn ghost sm" data-sm-srv-hub-ch="${Number(ch)}" style="padding:3px 9px;font-size:11px;">CH ${Number(ch)}</button>`)
            .join('');
          bindSrvHubChPills();
        }
        if (hubHintsEl) hubHintsEl.innerHTML = formatHubMachineHintsHtml(res);
        refreshPreviewAndList();
      } catch (_) {
        if (hubHintsEl) hubHintsEl.innerHTML = '<span style="color:#94a3b8;">✨ แนะนำ <b>CH 295</b> (แชนแนลท้ายเซิร์ฟ 290–300 คิวน้อย)</span>';
      }
    };

    sub.querySelector('#sm-srv-con-close').onclick = closeSubModal;
    sub.querySelector('#sm-srv-con-cancel').onclick = closeSubModal;
    recSel.onchange = () => {
      refreshPreviewAndList();
      if (selectedSrvMode === 'hub') loadSrvMachineSuggestions();
    };
    minInp.oninput = refreshPreviewAndList;
    hubChInp.oninput = () => {
      userEditedSrvHubCh = true;
      refreshPreviewAndList();
    };
    sub.querySelectorAll('#sm-srv-mode-grid [data-srv-mode]').forEach(card => {
      card.onclick = () => {
        selectedSrvMode = card.getAttribute('data-srv-mode') === 'legacy' ? 'legacy' : 'hub';
        sub.querySelectorAll('#sm-srv-mode-grid [data-srv-mode]').forEach(c => {
          c.classList.toggle('is-active', c.getAttribute('data-srv-mode') === selectedSrvMode);
        });
        refreshPreviewAndList();
      };
    });
    sub.querySelectorAll('#sm-srv-con-xfer-grid [data-xfer-method]').forEach(card => {
      card.onclick = () => {
        selectedSrvTransferMethod = card.getAttribute('data-xfer-method') === 'cmarket' ? 'cmarket' : 'p2p';
        sub.querySelectorAll('#sm-srv-con-xfer-grid [data-xfer-method]').forEach(c => {
          c.classList.toggle('is-active', c.getAttribute('data-xfer-method') === selectedSrvTransferMethod);
        });
        refreshPreviewAndList();
      };
    });
    sub.querySelectorAll('[data-sm-srv-min]').forEach(b => {
      b.onclick = () => {
        minInp.value = String(b.getAttribute('data-sm-srv-min') || 0);
        refreshPreviewAndList();
      };
    });
    sub.querySelector('#sm-srv-con-select-all').onclick = () => {
      for (const l of getVisibleListings()) selectedSet.add(l.listingId);
      refreshPreviewAndList();
    };
    sub.querySelector('#sm-srv-con-select-none').onclick = () => {
      selectedSet.clear();
      refreshPreviewAndList();
    };
    bindSrvHubChPills();
    refreshPreviewAndList();
    loadSrvMachineSuggestions();

    startBtn.onclick = async () => {
      const receiverProfileId = String(recSel?.value || '').trim();
      const receiverCharName = recSel?.selectedOptions?.[0]?.getAttribute('data-char') || receiverProfileId;
      const minTransferZeny = Math.max(0, Math.floor(Number(minInp?.value || 0) || 0));
      const depositReceiverVault = Boolean(sub.querySelector('#sm-srv-con-vault')?.checked);
      const note = String(sub.querySelector('#sm-srv-con-note')?.value || '').trim();
      const listingIds = getVisibleListings().filter(l => selectedSet.has(l.listingId)).map(l => l.listingId);
      if (!receiverProfileId || listingIds.length === 0) return;

      if (selectedSrvMode === 'hub') {
        const targetChannel = Math.max(1, Math.min(999, Math.floor(Number(hubChInp?.value || 295) || 295)));
        startBtn.disabled = true;
        startBtn.textContent = `⏳ กำลังเริ่มนัดรับทั้งเซิร์ฟที่ Camp CH ${targetChannel}...`;
        try {
          const res = await apiFetch('/api/stock-money/hub-collect/start', {
            method: 'POST',
            body: {
              scope: 'server',
              serverKey: srvKey,
              serverName: srvName,
              receiverProfileId,
              receiverCharName,
              targetChannel,
              listingIds,
              minZeny: Math.max(PULL_STEP_ZENY, minTransferZeny),
              depositReceiverVault,
              note
            }
          });
          STATE.activeTradeId = res.tradeId;
          STATE.activeTrade = res.trade;
          openLiveTradeTracker(res.tradeId);
        } catch (e) {
          notifyToast('⚠️ เริ่มนัดรับทั้งเซิร์ฟไม่สำเร็จ: ' + e.message);
          refreshPreviewAndList();
        }
        return;
      }

      startBtn.disabled = true;
      startBtn.textContent = selectedSrvTransferMethod === 'cmarket'
        ? '⏳ กำลังเริ่มรวมเงินทั้งเซิร์ฟผ่านตลาดกลาง...'
        : '⏳ กำลังเริ่มรวมเงินทั้งเซิร์ฟ...';
      try {
        const res = await apiFetch('/api/stock-money/server-consolidate/start', {
          method: 'POST',
          body: {
            serverKey: srvKey,
            serverName: srvName,
            receiverProfileId,
            receiverCharName,
            minTransferZeny,
            listingIds,
            depositReceiverVault,
            note,
            transferMethod: selectedSrvTransferMethod,
            maxReceiverHops: selectedSrvTransferMethod === 'cmarket' ? 0 : 1
          }
        });
        STATE.activeTradeId = res.tradeId;
        STATE.activeTrade = res.trade;
        openLiveTradeTracker(res.tradeId);
      } catch (e) {
        notifyToast('⚠️ เริ่มรวมเงินทั้งเซิร์ฟไม่สำเร็จ: ' + e.message);
        refreshPreviewAndList();
      }
    };
  }

  function openKickConfirmModal({ mode, user, listing, serverDetail }) {
    const isUserMode = mode === 'user';
    const srvKey = String(serverDetail?.serverKey || listing?.serverKey || STATE.selectedServerKey || '');
    const srvName = String(serverDetail?.serverName || listing?.serverName || srvKey || 'ไม่ระบุเซิร์ฟ');
    const targetUser = String(user?.username || listing?.username || '').trim();
    const targetNorm = String(user?.usernameNorm || targetUser || '').trim().toLowerCase();
    const userListings = Array.isArray(user?.listings) ? user.listings : [];

    openSubModal(`
      <div class="sm-header" style="padding:13px 16px;">
        <div class="sm-title" style="font-size:15.5px;color:#fca5a5;">
          ${isUserMode ? `🚫 เตะผู้ฝากขายทั้ง User ออกจาก List` : `🚫 เตะจอออกจาก List ฝากขาย`}
        </div>
        <button type="button" class="sm-btn ghost sm" id="sm-kick-close">✕</button>
      </div>
      <div style="padding:15px 16px 17px;display:flex;flex-direction:column;gap:12px;">
        <div class="sm-banner warn" style="display:block;border-color:rgba(239,68,68,0.48);background:rgba(127,29,29,0.22);color:#fecaca;">
          ${isUserMode ? `
            <div><b>ผู้ฝากขาย:</b> 👤 <span style="color:#fff;">${esc(targetUser)}</span> · <b>เซิร์ฟเวอร์ปัจจุบัน:</b> ${esc(srvName)}</div>
            <div style="margin-top:4px;"><b>จำนวนในเซิร์ฟนี้:</b> <span style="color:#fde68a;font-weight:900;">${userListings.length} จอ</span> · รวม <span style="color:#fde68a;font-weight:900;">${fmtNum(user?.totalZeny || 0)} Z</span></div>
          ` : `
            <div><b>ผู้ฝากขาย:</b> 👤 <span style="color:#fff;">${esc(targetUser)}</span> · <b>ตัวละคร:</b> <span style="color:#fde68a;font-weight:900;">${esc(listing?.charName || '-')}</span> (Lv.${Number(listing?.baseLv || 1)})</div>
            <div style="margin-top:4px;"><b>เครื่อง:</b> 🖥️ ${esc(listing?.machineName || '-')} · <b>เซิร์ฟเวอร์:</b> ${esc(srvName)} · <b>ยอดพร้อมดึง:</b> <span style="color:#fde68a;font-weight:900;">${fmtNum(listing?.availableZeny || 0)} Z</span></div>
          `}
        </div>

        ${isUserMode ? `
          <div>
            <div class="sm-muted" style="margin-bottom:6px;">เลือกขอบเขตการนำออกจาก List ฝากขาย</div>
            <div class="sm-kick-scope-grid">
              <label class="sm-kick-scope-opt">
                <input type="radio" name="sm-kick-scope" value="server" checked>
                <span>
                  <b>เฉพาะเซิร์ฟ ${esc(srvName)}</b>
                  <small class="sm-muted" style="display:block;">นำออก ${userListings.length} จอในเซิร์ฟนี้ (เซิร์ฟอื่นยังอยู่)</small>
                </span>
              </label>
              <label class="sm-kick-scope-opt">
                <input type="radio" name="sm-kick-scope" value="all">
                <span>
                  <b>ทุกเซิร์ฟเวอร์ของ ${esc(targetUser)}</b>
                  <small class="sm-muted" style="display:block;">นำออกทั้งหมดทุกเซิร์ฟเวอร์ใน List</small>
                </span>
              </label>
            </div>
          </div>
        ` : ''}

        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">เหตุผลที่นำออก (ไม่บังคับ · จะแจ้งเตือนถึงผู้ฝากขายทางแชท)</label>
          <input type="text" class="sm-input" id="sm-kick-reason" maxlength="160" placeholder="เช่น ออฟไลน์ค้าง / ยังไม่ได้อัปโหลด QR / จอไม่พร้อมเทรด" style="width:100%;">
        </div>

        <div style="font-size:11.5px;color:#cbd5e1;background:rgba(15,23,42,0.75);border:1px solid rgba(148,163,184,0.22);border-radius:10px;padding:9px 11px;line-height:1.5;">
          ℹ️ รายการที่ถูกเตะออกจะหายจากตลาดฝากขายทันที และระบบซิงค์อัตโนมัติจะไม่ดึงกลับมาเอง (ผู้ฝากขายสามารถกดเพิ่มรายการฝากขายใหม่ได้ภายหลังเมื่อพร้อม)
        </div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:2px;">
          <button type="button" class="sm-btn ghost" id="sm-kick-cancel">ยกเลิก</button>
          <button type="button" class="sm-btn danger" id="sm-kick-confirm" style="background:linear-gradient(135deg,#dc2626,#b91c1c);border-color:#f87171;color:#fff;">
            ${isUserMode ? '🚫 ยืนยันเตะทั้ง User' : '🚫 ยืนยันเตะจอนี้ออก'}
          </button>
        </div>
      </div>
    `);

    const sub = document.getElementById('sm-submodal');
    const confirmBtn = sub.querySelector('#sm-kick-confirm');
    const reasonInp = sub.querySelector('#sm-kick-reason');
    sub.querySelector('#sm-kick-close').onclick = closeSubModal;
    sub.querySelector('#sm-kick-cancel').onclick = closeSubModal;

    confirmBtn.onclick = async () => {
      const scopeVal = isUserMode ? (sub.querySelector('input[name="sm-kick-scope"]:checked')?.value || 'server') : 'listing';
      const allServers = isUserMode && scopeVal === 'all';
      const reason = String(reasonInp?.value || '').trim();
      confirmBtn.disabled = true;
      confirmBtn.textContent = '⏳ กำลังนำออกจาก List...';
      try {
        const res = await apiFetch('/api/stock-money/merchant/kick', {
          method: 'POST',
          body: isUserMode
            ? { mode: 'user', targetUsername: targetNorm, serverKey: srvKey, allServers, reason }
            : { mode: 'listing', listingId: listing.listingId, targetUsername: targetNorm, serverKey: srvKey, reason }
        });
        closeSubModal();
        const rmCnt = Number(res?.removedCount || 1);
        const skipCnt = Number(res?.skippedInTradeCount || 0);
        notifyToast(
          isUserMode
            ? `🚫 นำรายการฝากขายของ ${targetUser} ออกแล้ว ${rmCnt} จอ${skipCnt > 0 ? ` (ข้าม ${skipCnt} จอที่กำลังเทรดอยู่)` : ''}`
            : `🚫 นำจอ ${listing?.charName || ''} ออกจาก List ฝากขายแล้ว`
        );

        // Immediately remove kicked entries from local state and re-render so UI updates instantaneously
        const bodyEl = document.getElementById('sm-modal-body');
        if (STATE.marketServerDetail && Array.isArray(STATE.marketServerDetail.users)) {
          let nextTotalZeny = 0;
          let nextOnlineZeny = 0;
          STATE.marketServerDetail.users = STATE.marketServerDetail.users
            .map(u => {
              const uNorm = String(u.usernameNorm || u.username || '').trim().toLowerCase();
              let nextListings = Array.isArray(u.listings) ? u.listings : [];
              if (isUserMode && uNorm === targetNorm) {
                nextListings = nextListings.filter(l => skipCnt > 0 && l.inTrade);
              } else if (!isUserMode) {
                nextListings = nextListings.filter(l => l.listingId !== listing?.listingId);
              }
              let uTotal = 0;
              let uOnline = 0;
              let uOnlineCnt = 0;
              for (const l of nextListings) {
                const av = Number(l.availableZeny || 0);
                uTotal += av;
                if (l.isOnline && l.canTrade) {
                  uOnline += av;
                  uOnlineCnt++;
                }
              }
              nextTotalZeny += uTotal;
              nextOnlineZeny += uOnline;
              return { ...u, listings: nextListings, totalZeny: uTotal, onlineZeny: uOnline, onlineCharCount: uOnlineCnt };
            })
            .filter(u => u.listings.length > 0);
          STATE.marketServerDetail.serverTotalZeny = nextTotalZeny;
          STATE.marketServerDetail.serverOnlineZeny = nextOnlineZeny;
          if (bodyEl && STATE.activeTab === 'market' && STATE.selectedServerKey === srvKey) {
            renderMarketServerDetailTab(bodyEl);
          }
        }

        try {
          await Promise.all([
            srvKey ? loadMarketServerDetail(srvKey).catch(() => {}) : Promise.resolve(),
            loadMarketServers().catch(() => {})
          ]);
          if (bodyEl && STATE.activeTab === 'market') {
            if (STATE.selectedServerKey === srvKey && STATE.marketServerDetail) {
              renderMarketServerDetailTab(bodyEl);
            } else if (!STATE.selectedServerKey) {
              renderMarketServersTab(bodyEl);
            }
          }
        } catch (_) {}
      } catch (e) {
        notifyToast('⚠️ เตะออกจาก List ไม่สำเร็จ: ' + e.message);
        confirmBtn.disabled = false;
        confirmBtn.textContent = isUserMode ? '🚫 ยืนยันเตะทั้ง User' : '🚫 ยืนยันเตะจอนี้ออก';
      }
    };
  }

  // ==================== CROSS-MACHINE PULL SUB-MODAL & LIVE TRACKER ====================
  function openSubModal(innerHtml, opts = {}) {
    const sub = document.getElementById('sm-submodal');
    if (!sub) return;
    if (!opts || !opts.fromTradeTracker) {
      STATE.tradeTrackerSeq = (STATE.tradeTrackerSeq || 0) + 1;
      STATE.tradeTrackerOpen = false;
      STATE.tradeTrackerTradeId = '';
      if (STATE.tradePollTimer) {
        try { clearTimeout(STATE.tradePollTimer); } catch (_) {}
        try { clearInterval(STATE.tradePollTimer); } catch (_) {}
        STATE.tradePollTimer = null;
      }
    }
    sub.querySelector('.sm-subdialog').innerHTML = innerHtml;
    sub.classList.add('is-open');
  }

  function closeSubModal() {
    STATE.tradeTrackerSeq = (STATE.tradeTrackerSeq || 0) + 1;
    STATE.tradeTrackerOpen = false;
    STATE.tradeTrackerTradeId = '';
    if (STATE.tradePollTimer) {
      try { clearTimeout(STATE.tradePollTimer); } catch (_) {}
      try { clearInterval(STATE.tradePollTimer); } catch (_) {}
      STATE.tradePollTimer = null;
    }
    if (STATE.activeTrade && STATE.activeTrade.status !== 'running') {
      STATE.activeTrade = null;
      STATE.activeTradeId = '';
    }
    const sub = document.getElementById('sm-submodal');
    if (sub) sub.classList.remove('is-open');
  }

  function openPullConfirmModal(consignorUser, listing, localProfiles, initialMode = 'merchant_pull', initialTransferMethod = 'p2p') {
    const serverNorm = String(listing.serverName || '').toLowerCase();
    const candidates = (localProfiles || [])
      .filter(p => p && p.profileId)
      .sort((a, b) => {
        const aSame = String(a.serverName || '').toLowerCase() === serverNorm ? 1 : 0;
        const bSame = String(b.serverName || '').toLowerCase() === serverNorm ? 1 : 0;
        if (bSame !== aSame) return bSame - aSame;
        if (b.isOnline !== a.isOnline) return (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0);
        return (b.baseLv || 0) - (a.baseLv || 0);
      });

    let activeMode = initialMode === 'direct_customer' ? 'direct_customer' : 'merchant_pull';
    let selectedTransferMethod = initialTransferMethod === 'cmarket' ? 'cmarket' : 'p2p';
    const keepZeny = Math.max(0, Math.floor(Number(listing.keepZeny || 0) || 0));
    const maxPullable = computeListingPullableZeny(listing);
    const defaultPullAmt = maxPullable;

    openSubModal(`
      <div class="sm-header" style="padding:13px 16px;">
        <div class="sm-title" style="font-size:15.5px;" id="sm-pull-modal-title">🤝 ดึงเอมข้ามเครื่อง / เทรดตรงให้ลูกค้า</div>
        <button type="button" class="sm-btn ghost sm" id="sm-sub-close">✕</button>
      </div>

      <div class="sm-mode-tabs" role="tablist">
        <button type="button" class="sm-mode-tab ${activeMode === 'merchant_pull' ? 'is-active' : ''}" data-pull-mode="merchant_pull">
          🤝 ดึงเข้าตัวพ่อค้า
        </button>
        <button type="button" class="sm-mode-tab direct ${activeMode === 'direct_customer' ? 'is-active' : ''}" data-pull-mode="direct_customer">
          🎯 เทรดตรงให้ลูกค้า (ยืนยัน 2 ชั้น)
        </button>
      </div>

      <div style="padding:14px 16px 16px;display:flex;flex-direction:column;gap:12px;">
        <div class="sm-banner info" style="display:block;">
          <div><b>ตัวถือเงิน (ผู้ฝากขาย):</b> 👤 ${esc(consignorUser.username)} · ตัวละคร <b>${esc(listing.charName)}</b> (Lv.${listing.baseLv})</div>
          <div style="margin-top:4px;"><b>เซิร์ฟเวอร์:</b> ${esc(listing.serverName)} · <b>เก็บติดตัว (Keep):</b> <span style="color:#a7f3d0;font-weight:800;">${fmtNum(keepZeny)} Z</span> · <b>ดึงได้สูงสุด:</b> <span style="color:#fde68a;font-weight:900;">${fmtNum(maxPullable)} Z</span> ${listing.channel ? '· <span style="color:#7dd3fc;font-weight:800;">CH ' + listing.channel + '</span>' : ''}</div>
          <div class="sm-muted" style="font-size:11px;margin-top:3px;">🔒 ระบบล็อกยอดเก็บติดตัว (Keep) และดึงได้เฉพาะ <b>หลักแสน / หลักล้าน (ทีละ 100,000 Z · ไม่ดึงเศษหลักหมื่น)</b></div>
        </div>

        <!-- MODE 1: MERCHANT CROSS-MACHINE PULL -->
        <div id="sm-mode-panel-merchant" style="${activeMode === 'merchant_pull' ? 'display:flex;flex-direction:column;gap:10px;' : 'display:none;'}">
          <div>
            <label class="sm-muted" style="display:block;margin-bottom:4px;">เลือกตัวละครรับเงินบนเครื่องพ่อค้า (ต้องอยู่เซิร์ฟ ${esc(listing.serverName)} และเปิดจอออนไลน์)</label>
            <select class="sm-select" id="sm-pull-receiver" style="width:100%;">
              ${candidates.length === 0
                ? '<option value="">-- ไม่พบโปรไฟล์บนเครื่องนี้ --</option>'
                : candidates.map(p => {
                    const sameSrv = String(p.serverName || '').toLowerCase() === serverNorm;
                    const tag = `${p.isOnline ? '🟢' : '⚫'} ${p.charName || p.profileName} [${p.serverName}] Lv.${p.baseLv}${p.channel ? ' CH' + p.channel : ''} · ${fmtShortZ(p.totalCoins)} Z${p.hasPremium ? ' ⭐Prem' : ''}${!sameSrv ? ' (คนละเซิร์ฟ!)' : ''}`;
                    return `<option value="${esc(p.profileId)}" data-char="${esc(p.charName || p.profileName)}" data-prem="${p.hasPremium ? '1' : '0'}">${esc(tag)}</option>`;
                  }).join('')}
            </select>
          </div>
          ${renderTransferMethodPickerHtml('sm-pull', selectedTransferMethod)}
          <div id="sm-pull-cmarket-preview" class="sm-cmarket-preview-box" style="display:none;"></div>
        </div>

        <!-- MODE 2: DIRECT CUSTOMER TRADE (2-STAGE OFFER-FIRST CONFIRM) -->
        <div id="sm-mode-panel-direct" class="sm-direct-panel" style="display:${activeMode === 'direct_customer' ? 'flex' : 'none'};flex-direction:column;gap:11px;">
          <div class="sm-direct-inputs-grid">
            <div class="sm-direct-field">
              <label class="sm-muted" style="display:block;color:#a7f3d0;font-weight:700;">🎯 ชื่อตัวละครลูกค้าในเกม (พิมพ์ให้ตรงเป๊ะ) *</label>
              <input type="text" class="sm-input" id="sm-direct-char" placeholder="เช่น Nasuk" style="width:100%;font-weight:800;border-color:rgba(52,211,153,0.5);">
            </div>
            <div class="sm-direct-field">
              <label class="sm-muted" style="display:block;color:#7dd3fc;font-weight:700;">📡 Channel ที่ลูกค้ารอ (เว้นว่าง = CH ตัวถือเงิน)</label>
              <div class="sm-direct-ch-row">
                <input type="number" class="sm-input" id="sm-direct-ch" min="1" max="999" placeholder="${listing.channel ? 'เช่น ' + listing.channel : 'เช่น 1'}" style="font-weight:800;">
                ${listing.channel ? `<button type="button" class="sm-btn ghost sm" id="sm-direct-use-holder-ch" title="ไม่ต้องย้าย CH ให้ลูกค้ามาหาตัวถือเงินที่ CH ${listing.channel}">CH ${listing.channel}</button>` : ''}
              </div>
            </div>
          </div>
          <div class="sm-direct-safety-box">
            🛡️ <b>ระบบปลอดภัย 2 ชั้น (โชว์เงินก่อน ยังไม่กดยืนยัน):</b>
            <br>• ตัวถือเงิน (<b>${esc(listing.charName)}</b>) จะวาร์ปเข้าค่ายและ <b>สแกนเรดาร์หาลูกค้าตลอดเวลา</b> (แม้ระหว่างรอคูลดาวน์ย้าย CH หากลูกค้าเดินมา CH ของตัวถือเงินจะเทรดทันที!)
            <br>• เมื่อเปิดหน้าเทรด ระบบจะ <b>วางเงินโชว์บนโต๊ะอย่างเดียว ยังไม่กดยืนยัน</b> และส่ง <b>สถานะ + ภาพหน้าจอสด</b> กลับมาให้พ่อค้ากดปุ่ม <b>"✅ ยืนยันกดเทรดจริง"</b> บน Manager อีกรอบ!
          </div>
        </div>

        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">ดึงได้เฉพาะหลักแสน / หลักล้าน (ทีละ 100,000 Z · ไม่ดึงเศษหลักหมื่น) · เก็บติดตัว (Keep): ${fmtNum(keepZeny)} Z</label>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
            <input type="number" class="sm-input" id="sm-pull-amount" min="100000" max="${maxPullable}" step="100000" value="${defaultPullAmt}" style="flex:1;min-width:150px;font-weight:800;color:#fde68a;">
            <button type="button" class="sm-btn ghost sm" data-sm-amt="${maxPullable}" title="ดึงเต็มยอดหลักแสน/หลักล้านหลังหักเก็บติดตัว">Max (${fmtShortZ(maxPullable)})</button>
            <button type="button" class="sm-btn ghost sm" data-sm-amt="100000">100K</button>
            <button type="button" class="sm-btn ghost sm" data-sm-amt="500000">500K</button>
            <button type="button" class="sm-btn ghost sm" data-sm-amt="1000000">1M</button>
            <button type="button" class="sm-btn ghost sm" data-sm-amt="5000000">5M</button>
            <button type="button" class="sm-btn ghost sm" data-sm-amt="10000000">10M</button>
          </div>
          <div id="sm-pull-step-hint" class="sm-muted" style="font-size:11px;margin-top:4px;min-height:15px;"></div>
        </div>

        <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;">
          <div>
            <label class="sm-muted" style="display:block;margin-bottom:4px;">🏷️ ชื่อลูกค้าที่ซื้อ (สำหรับสรุปกราฟยอดขาย)</label>
            <input type="text" class="sm-input" id="sm-pull-buyer" placeholder="เช่น คุณต้น / เว้นว่าง = ใช้ชื่อตัวละครลูกค้า" style="width:100%;">
          </div>
          <div>
            <label class="sm-muted" style="display:block;margin-bottom:4px;">💵 ราคาขายลูกค้า (บาท · แก้ทีหลังได้)</label>
            <input type="number" class="sm-input" id="sm-pull-sale-thb" min="0" step="1" placeholder="0" style="width:100%;">
          </div>
        </div>

        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">หมายเหตุ</label>
          <input type="text" class="sm-input" id="sm-pull-note" placeholder="บันทึกช่วยจำ (ไม่บังคับ)" style="width:100%;">
        </div>

        <label id="sm-pull-vault-row" style="display:${activeMode === 'merchant_pull' ? 'flex' : 'none'};align-items:center;gap:8px;font-size:12.5px;color:#cbd5e1;cursor:pointer;">
          <input type="checkbox" id="sm-pull-vault" checked>
          🏦 ฝากเอมที่รับได้เข้าคลัง (Vault) ของตัวรับอัตโนมัติหลังเทรดเสร็จ
        </label>

        <div id="sm-mode-note-merchant" style="${activeMode === 'merchant_pull' ? '' : 'display:none;'}font-size:11.5px;color:#94a3b8;background:rgba(15,23,42,0.8);border:1px solid rgba(148,163,184,0.16);border-radius:10px;padding:9px 11px;line-height:1.5;">
          🛡️ <b>ระบบเทรดอัตโนมัติโดยเซิร์ฟเวอร์กลาง:</b> จัดการ CH และคูลดาวน์ย้าย CH ให้อัตโนมัติ, ยืนยันยอดจากส่วนต่างเงินจริงทั้ง 2 ฝั่ง (ป้องกันยอดเบิ้ล/จอแลค), และบันทึกบัญชีค้างเคลียร์ให้ผู้ฝากขายทราบทันที
        </div>

        <div id="sm-pull-cooldown-guide"></div>

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
          <button type="button" class="sm-btn ghost" id="sm-pull-cancel">ยกเลิก</button>
          <button type="button" class="sm-btn ${activeMode === 'direct_customer' ? 'green' : 'gold'}" id="sm-pull-start">
            ${activeMode === 'direct_customer' ? '🎯 เริ่มเทรดตรง (สแกน & โชว์เงินก่อน)' : '🚀 เริ่มดึงเงินข้ามเครื่อง'}
          </button>
        </div>
      </div>
    `);

    const sub = document.getElementById('sm-submodal');
    sub.querySelector('#sm-sub-close').onclick = closeSubModal;
    sub.querySelector('#sm-pull-cancel').onclick = closeSubModal;
    const recSelPull = sub.querySelector('#sm-pull-receiver');
    const amtInpPull = sub.querySelector('#sm-pull-amount');
    const stepHintEl = sub.querySelector('#sm-pull-step-hint');
    const cmarketPreviewEl = sub.querySelector('#sm-pull-cmarket-preview');
    const mNoteEl = sub.querySelector('#sm-mode-note-merchant');
    const startBtn = sub.querySelector('#sm-pull-start');

    const resolveSteppedPullInput = () => {
      const rawVal = Math.max(0, Math.floor(Number(amtInpPull?.value || 0) || 0));
      const clampedRaw = rawVal > 0 ? Math.min(rawVal, maxPullable) : maxPullable;
      const stepped = floorToPullStep(clampedRaw, PULL_STEP_ZENY);
      return { rawVal, clampedRaw, stepped };
    };

    const updatePullMethodPreview = () => {
      const isMerchantMode = activeMode === 'merchant_pull';
      const isCmarket = isMerchantMode && selectedTransferMethod === 'cmarket';
      const { rawVal, stepped } = resolveSteppedPullInput();
      if (stepHintEl) {
        if (maxPullable < PULL_STEP_ZENY) {
          stepHintEl.innerHTML = `<span style="color:#fca5a5;">⚠️ ยอดพร้อมดึงหลังหักเก็บติดตัว (${fmtNum(keepZeny)} Z) ยังไม่ถึงขั้นต่ำ 100,000 Z</span>`;
        } else if (rawVal > 0 && rawVal < PULL_STEP_ZENY) {
          stepHintEl.innerHTML = `<span style="color:#fca5a5;">⚠️ ยอดดึงขั้นต่ำคือ 100,000 Z (ดึงได้เฉพาะหลักแสน / หลักล้าน)</span>`;
        } else if (rawVal > maxPullable) {
          stepHintEl.innerHTML = `<span style="color:#fde68a;">⚠️ เกินยอดดึงสูงสุด — ระบบจะจำกัดไว้ที่ <b>${fmtNum(maxPullable)} Z</b> เพื่อเหลือเก็บติดตัว ${fmtNum(keepZeny)} Z</span>`;
        } else if (rawVal > 0 && rawVal % PULL_STEP_ZENY !== 0) {
          stepHintEl.innerHTML = `<span style="color:#fde68a;">✂️ ไม่ดึงเศษหลักหมื่น — ระบบจะปัดลงเป็น <b>${fmtNum(stepped)} Z</b> อัตโนมัติ</span>`;
        } else {
          stepHintEl.innerHTML = `<span style="color:#86efac;">✅ ยอดดึงสุทธิ <b>${fmtNum(stepped)} Z</b> (เว้นยอดเก็บติดตัว ${fmtNum(keepZeny)} Z + เศษไว้ให้ตัวละคร)</span>`;
        }
      }
      if (cmarketPreviewEl) {
        if (!isCmarket) {
          cmarketPreviewEl.style.display = 'none';
        } else {
          const selOpt = recSelPull?.selectedOptions?.[0];
          const recChar = selOpt?.getAttribute('data-char') || 'ตัวรับ';
          const recIsPrem = selOpt?.getAttribute('data-prem') === '1';
          const gross = stepped;
          const taxPct = recIsPrem ? 10 : 15;
          const estTax = Math.round((gross * taxPct) / 100);
          const estNet = Math.max(0, gross - estTax);
          cmarketPreviewEl.style.display = 'block';
          cmarketPreviewEl.innerHTML = `
            <div>🛒 <b>ตัวอย่างดึงผ่านตลาดกลาง:</b> ${esc(recChar)} <span class="sm-pill ok" style="font-size:10.5px;">${recIsPrem ? '⭐ Premium ภาษี 10%' : 'ธรรมดา ภาษี 15%'}</span></div>
            <div style="margin-top:3px;">ผู้ฝากขายจ่าย <b style="color:#fde68a;">${fmtNum(gross)} Z</b> · ภาษีตลาด <b style="color:#fca5a5;">-${fmtNum(estTax)} Z</b> ➔ พ่อค้ารับสุทธิ <b style="color:#6ee7b7;">+${fmtNum(estNet)} Z</b></div>
            <div class="sm-muted" style="font-size:11px;margin-top:2px;">* รองรับยอดใหญ่เกิน 10M อัตโนมัติ (ทยอยแบ่งตั้งขายทีละหลักแสน) · ไม่ต้องย้าย CH</div>
          `;
        }
      }
      if (mNoteEl && isMerchantMode) {
        mNoteEl.innerHTML = isCmarket
          ? `🛒 <b>ระบบดึงผ่านตลาดกลางอัตโนมัติ:</b> ตัวรับจะตั้งขายไอเทมที่ลุงโกโก้แล้วตัวส่งซื้อให้ทีเดียว <b>ไม่ต้องย้าย CH และไม่ติดคูลดาวน์ย้าย CH 5 นาที</b> หลังจบกลับฟาร์มทันที`
          : `🛡️ <b>ระบบเทรดอัตโนมัติโดยเซิร์ฟเวอร์กลาง:</b> จัดการ CH และคูลดาวน์ย้าย CH ให้อัตโนมัติ, ยืนยันยอดจากส่วนต่างเงินจริงทั้ง 2 ฝั่ง (ป้องกันยอดเบิ้ล/จอแลค), และบันทึกบัญชีค้างเคลียร์ให้ผู้ฝากขายทราบทันที`;
      }
      if (startBtn) {
        startBtn.disabled = maxPullable < PULL_STEP_ZENY;
        startBtn.classList.toggle('gold', activeMode === 'merchant_pull' && !isCmarket);
        startBtn.classList.toggle('green', activeMode === 'direct_customer' || isCmarket);
        startBtn.textContent = activeMode === 'direct_customer'
          ? '🎯 เริ่มเทรดตรง (สแกน & โชว์เงินก่อน)'
          : (isCmarket ? '🛒 เริ่มดึงเงินผ่านตลาดกลาง' : '🚀 เริ่มดึงเงินข้ามเครื่อง');
      }
    };

    sub.querySelectorAll('[data-sm-amt]').forEach(b => {
      b.onclick = () => {
        const v = floorToPullStep(Math.min(maxPullable, Number(b.getAttribute('data-sm-amt') || 0)), PULL_STEP_ZENY);
        if (amtInpPull) amtInpPull.value = String(v);
        updatePullMethodPreview();
      };
    });
    if (recSelPull) recSelPull.onchange = updatePullMethodPreview;
    if (amtInpPull) amtInpPull.oninput = updatePullMethodPreview;

    sub.querySelectorAll('#sm-pull-xfer-grid [data-xfer-method]').forEach(card => {
      card.onclick = () => {
        selectedTransferMethod = card.getAttribute('data-xfer-method') === 'cmarket' ? 'cmarket' : 'p2p';
        sub.querySelectorAll('#sm-pull-xfer-grid [data-xfer-method]').forEach(c => {
          c.classList.toggle('is-active', c.getAttribute('data-xfer-method') === selectedTransferMethod);
        });
        updatePullMethodPreview();
      };
    });

    const useHolderChBtn = sub.querySelector('#sm-direct-use-holder-ch');
    if (useHolderChBtn) {
      useHolderChBtn.onclick = () => {
        const chInp = sub.querySelector('#sm-direct-ch');
        if (chInp) chInp.value = String(listing.channel || '');
      };
    }

    const syncModeUi = (nextMode) => {
      activeMode = nextMode;
      sub.querySelectorAll('[data-pull-mode]').forEach(btn => {
        btn.classList.toggle('is-active', btn.getAttribute('data-pull-mode') === activeMode);
      });
      const mPanel = sub.querySelector('#sm-mode-panel-merchant');
      const dPanel = sub.querySelector('#sm-mode-panel-direct');
      const vRow = sub.querySelector('#sm-pull-vault-row');
      if (mPanel) mPanel.style.display = activeMode === 'merchant_pull' ? 'flex' : 'none';
      if (dPanel) dPanel.style.display = activeMode === 'direct_customer' ? 'flex' : 'none';
      if (vRow) vRow.style.display = activeMode === 'merchant_pull' ? 'flex' : 'none';
      if (mNoteEl) mNoteEl.style.display = activeMode === 'merchant_pull' ? '' : 'none';
      updatePullMethodPreview();
      if (activeMode === 'direct_customer') {
        setTimeout(() => sub.querySelector('#sm-direct-char')?.focus(), 40);
      }
    };
    sub.querySelectorAll('[data-pull-mode]').forEach(btn => {
      btn.onclick = () => syncModeUi(btn.getAttribute('data-pull-mode'));
    });
    updatePullMethodPreview();

    startBtn.onclick = async () => {
      if (maxPullable < PULL_STEP_ZENY) {
        notifyToast(`⚠️ ยอดพร้อมดึงหลังหักเก็บติดตัว (${fmtNum(keepZeny)} Z) ยังไม่ถึง 100,000 Z (ดึงได้เฉพาะหลักแสน/หลักล้าน)`);
        return;
      }
      const { rawVal, stepped } = resolveSteppedPullInput();
      if (rawVal > 0 && rawVal < PULL_STEP_ZENY) {
        notifyToast('⚠️ ยอดดึงขั้นต่ำคือ 100,000 Z (ดึงได้เฉพาะหลักแสน / หลักล้าน · ไม่ดึงเศษหลักหมื่น)');
        amtInpPull?.focus();
        return;
      }
      const requestedZeny = stepped;
      if (requestedZeny < PULL_STEP_ZENY) {
        notifyToast('⚠️ ยอดดึงหลังตัดเศษหลักหมื่นต้องไม่ต่ำกว่า 100,000 Z');
        return;
      }
      if (amtInpPull && rawVal !== requestedZeny) {
        amtInpPull.value = String(requestedZeny);
        updatePullMethodPreview();
      }
      const buyerName = String(sub.querySelector('#sm-pull-buyer')?.value || '').trim();
      const saleThb = Math.max(0, Number(sub.querySelector('#sm-pull-sale-thb')?.value || 0) || 0);
      const note = String(sub.querySelector('#sm-pull-note')?.value || '').trim();

      if (activeMode === 'direct_customer') {
        const customerCharName = String(sub.querySelector('#sm-direct-char')?.value || '').trim();
        const rawCh = Number(sub.querySelector('#sm-direct-ch')?.value || 0);
        const customerTargetChannel = (Number.isFinite(rawCh) && rawCh > 0) ? Math.floor(rawCh) : 0;
        if (!customerCharName) {
          notifyToast('⚠️ กรุณากรอกชื่อตัวละครลูกค้าที่ต้องการเทรดตรง');
          sub.querySelector('#sm-direct-char')?.focus();
          return;
        }
        startBtn.disabled = true;
        startBtn.textContent = '⏳ กำลังสั่งตัวถือเงินเข้าค่าย & สแกนหาลูกค้า...';
        try {
          const res = await apiFetch('/api/stock-money/trade/start', {
            method: 'POST',
            body: {
              mode: 'direct_customer',
              listingId: listing.listingId,
              customerCharName,
              customerTargetChannel,
              requestedZeny,
              buyerName: buyerName || customerCharName,
              saleThb,
              note
            }
          });
          STATE.activeTradeId = res.tradeId;
          STATE.activeTrade = res.trade;
          openLiveTradeTracker(res.tradeId);
        } catch (e) {
          notifyToast('⚠️ เริ่มเทรดตรงไม่สำเร็จ: ' + e.message);
          startBtn.disabled = false;
          startBtn.textContent = '🎯 เริ่มเทรดตรง (สแกน & โชว์เงินก่อน)';
        }
        return;
      }

      const sel = sub.querySelector('#sm-pull-receiver');
      const receiverProfileId = sel?.value || '';
      const receiverCharName = sel?.selectedOptions?.[0]?.getAttribute('data-char') || receiverProfileId;
      const depositReceiverVault = Boolean(sub.querySelector('#sm-pull-vault')?.checked);

      if (!receiverProfileId) {
        notifyToast('⚠️ กรุณาเลือกตัวละครรับเงินบนเครื่องพ่อค้า');
        return;
      }
      startBtn.disabled = true;
      startBtn.textContent = selectedTransferMethod === 'cmarket'
        ? '⏳ กำลังเริ่มดึงเงินผ่านตลาดกลาง...'
        : '⏳ กำลังเริ่มเซสชันเทรดข้ามเครื่อง...';
      try {
        const res = await apiFetch('/api/stock-money/trade/start', {
          method: 'POST',
          body: {
            mode: 'merchant_pull',
            transferMethod: selectedTransferMethod,
            listingId: listing.listingId,
            receiverProfileId,
            receiverCharName,
            requestedZeny,
            buyerName,
            saleThb,
            note,
            depositReceiverVault
          }
        });
        STATE.activeTradeId = res.tradeId;
        STATE.activeTrade = res.trade;
        openLiveTradeTracker(res.tradeId);
      } catch (e) {
        notifyToast('⚠️ เริ่มเทรดไม่สำเร็จ: ' + e.message);
        const guideEl = sub.querySelector('#sm-pull-cooldown-guide');
        if (guideEl && selectedTransferMethod !== 'cmarket' && isChCooldownErrorMessage(e?.message, e?.code)) {
          guideEl.innerHTML = renderChCooldownGuideHtml('sm-pull-switch-cmarket-btn');
          const swBtn = guideEl.querySelector('#sm-pull-switch-cmarket-btn');
          if (swBtn) {
            swBtn.onclick = () => {
              selectedTransferMethod = 'cmarket';
              sub.querySelectorAll('#sm-pull-xfer-grid [data-xfer-method]').forEach(c => {
                c.classList.toggle('is-active', c.getAttribute('data-xfer-method') === 'cmarket');
              });
              guideEl.innerHTML = '';
              updatePullMethodPreview();
              notifyToast('🏪 สลับเป็นโหมดเทรดผ่านตลาดกลางแล้ว (ไม่ต้องย้าย CH) — กดเริ่มดึงเงินได้ทันที');
            };
          }
        }
        startBtn.disabled = false;
        updatePullMethodPreview();
      }
    };
  }

  function renderHubSenderStatePill(s, targetChannel) {
    const st = String(s?.hubState || s?.status || '').toLowerCase();
    const targetCh = targetChannel || 295;
    if (st === 'completed' || st === 'done') {
      const got = Number(s?.actualZeny ?? s?.transferredZeny ?? 0);
      return `<span class="sm-pill online" style="font-size:10.5px;">✅ สำเร็จ (+${fmtShortZ(got)})</span>`;
    }
    if (st === 'trading') {
      return '<span class="sm-pill warn" style="font-size:10.5px;border-color:rgba(251,191,36,0.75);background:rgba(245,158,11,0.25);color:#fde68a;">🤝 กำลังเดล...</span>';
    }
    if (st === 'arrived_waiting') {
      const qOrd = Number(s?.queueOrder || 0);
      return `<span class="sm-pill sky" style="font-size:10.5px;border-color:rgba(45,212,191,0.65);background:rgba(13,148,136,0.24);color:#99f6e4;">⏳ ถึง Camp แล้ว · รอคิวเดล${qOrd > 0 ? ' (#' + qOrd + ')' : ''}</span>`;
    }
    if (st === 'in_queue' || s?.inLoginQueue) {
      const qPos = Number(s?.queuePos || 0);
      return `<span class="sm-pill warn" style="font-size:10.5px;">🚦 รอคิว CH ${esc(targetCh)}${qPos > 0 ? ' (คิวที่ ' + qPos + ')' : ''}</span>`;
    }
    if (st === 'cooldown') {
      return '<span class="sm-pill warn" style="font-size:10.5px;">⏳ รอคูลดาวน์ย้าย CH</span>';
    }
    if (st === 'skipped') {
      return '<span class="sm-pill offline" style="font-size:10.5px;">⏭️ ข้าม</span>';
    }
    if (st === 'failed' || st === 'cancelled' || st === 'error') {
      return '<span class="sm-pill danger" style="font-size:10.5px;">⚠️ ไม่สำเร็จ</span>';
    }
    return `<span class="sm-pill sky" style="font-size:10.5px;">🔀 กำลังย้าย CH</span>`;
  }

  function renderLiveTradeContent(trade) {
    const isHubCollect = trade?.mode === 'merchant_hub_collect';
    const isDirect = trade?.mode === 'direct_customer';
    const isConsolidate = trade?.mode === 'consignor_consolidate';
    const isServerConsolidate = trade?.mode === 'server_consolidate';
    const isAnyConsolidate = isConsolidate || isServerConsolidate;
    const isCmarket = trade?.transferMethod === 'cmarket';
    const stepLabels = isHubCollect
      ? ['1. พาตัวรับเข้า CH นัดพบ', '2. สั่งตัวส่งย้ายพร้อมกัน', '3. มาถึงก่อน เดลก่อน', '4. บันทึกยอดรายตัว', '5. ปิดรอบ & ฝากคลัง']
      : (isCmarket
        ? (isServerConsolidate
          ? ['1. ตรวจตัวรับ', '2. ไปลุงโกโก้', '3. วางคิวทั้งเซิร์ฟ', '4. ดึงผ่านตลาดกลาง', '5. สรุป & บันทึกยอด']
          : (isConsolidate
            ? ['1. ตรวจตัวถือเงิน', '2. ไปลุงโกโก้', '3. วางคิวตัวส่ง', '4. รวมเงินตลาดกลาง', '5. อัปเดตยอด & คืนบอท']
            : ['1. ตรวจ 2 เครื่อง', '2. ตัวรับไปตลาด', '3. ผู้ส่งไปตลาด', '4. ซื้อ-ขายตลาดกลาง', '5. บันทึก & คืนบอท']))
        : (isServerConsolidate
          ? ['1. ตรวจตัวรับ', '2. ตัวรับเข้าค่าย', '3. วางคิวทั้งเซิร์ฟ', '4. ทยอยดึง & ย้าย CH', '5. สรุป & บันทึกยอด']
          : (isConsolidate
            ? ['1. ตรวจตัวถือเงิน', '2. ค่ายกลางป่า', '3. วางคิวตัวส่ง', '4. ทยอยรวมเงิน', '5. อัปเดตยอด & คืนบอท']
            : (isDirect
              ? ['1. ตรวจตัวถือเงิน', '2. ค่าย & เบิกคลัง', '3. สแกน & โชว์เงิน', '4. พ่อค้ายืนยัน', '5. บันทึก & คืนบอท']
              : ['1. ตรวจ 2 เครื่อง', '2. เตรียมพ่อค้า', '3. เตรียมผู้ฝาก', '4. เทรด P2P', '5. บันทึก & คืนบอท']))));
    const curStep = isHubCollect
      ? (trade?.status === 'completed' ? 5 : (trade?.receiverReady ? (Number(trade?.completedCount || 0) > 0 ? 3 : 2) : 1))
      : Number(trade?.stepIndex || 1);
    const isDone = trade?.status === 'completed';
    const isFail = trade?.status === 'failed' || trade?.status === 'cancelled';
    const awaitingConfirm = Boolean(isDirect && trade?.status === 'running' && trade?.awaitingMerchantConfirm);

    const stepperHtml = stepLabels.map((lbl, idx) => {
      const n = idx + 1;
      let cls = 'sm-step';
      if (isDone || n < curStep) cls += ' is-done';
      else if (n === curStep) cls += isFail ? ' is-fail' : ' is-active';
      return `<div class="${cls}">${lbl}</div>`;
    }).join('');

    const logsHtml = (trade?.logs || []).map(l =>
      `<div class="sm-log-line ${esc(l.level || 'info')}">[${fmtClock(l.time)}] ${esc(l.text)}</div>`
    ).join('') || '<div class="sm-muted">กำลังรอข้อความสถานะจากเซิร์ฟเวอร์กลาง...</div>';

    let hubCollectHtml = '';
    if (isHubCollect) {
      const targetCh = trade?.targetChannel || 295;
      const recCharName = trade?.receiverCharName || trade?.merchantCharName || trade?.consolidateStats?.receiverCharName || '-';
      const senders = Array.isArray(trade?.senders) ? trade.senders : [];
      const totalSenders = Number(trade?.totalSenders || senders.length || 0);
      const completedCount = Number(trade?.completedCount || senders.filter(s => s.hubState === 'completed' || s.hubState === 'done').length || 0);
      const totalCollected = Number(trade?.totalCollectedZeny ?? trade?.verifiedZeny ?? 0);
      const processedCount = senders.filter(s => ['completed', 'done', 'skipped', 'failed', 'cancelled', 'error'].includes(String(s?.hubState || '').toLowerCase())).length;
      const pct = totalSenders > 0 ? Math.min(100, Math.round(((isDone || isFail ? totalSenders : processedCount) / totalSenders) * 100)) : 0;
      const isServerScope = trade?.scope === 'server';
      const receiverBannerText = trade?.receiverReady
        ? `🟢 ตัวรับ ${recCharName} ยืนรอที่ Camp CH ${targetCh} · รับแล้ว ${completedCount}/${totalSenders} ตัว · รวม ${fmtNum(totalCollected)} เหรียญ`
        : (isDone
          ? `✅ ปิดรอบรับเข้าพ่อค้า ${recCharName} (CH ${targetCh}) · รับสำเร็จ ${completedCount}/${totalSenders} ตัว · รวม ${fmtNum(totalCollected)} เหรียญ`
          : (trade?.receiverStatusText || `🔀 กำลังพาตัวรับ ${recCharName} ไป Camp CH ${targetCh}...`));

      hubCollectHtml = `
        <div class="sm-con-progress-box" style="border-color:rgba(45,212,191,0.48);background:linear-gradient(180deg,rgba(13,148,136,0.14),rgba(15,23,42,0.88));">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 11px;border-radius:9px;background:${trade?.receiverReady ? 'rgba(6,78,59,0.52)' : 'rgba(12,74,110,0.45)'};border:1px solid ${trade?.receiverReady ? 'rgba(52,211,153,0.55)' : 'rgba(56,189,248,0.45)'};font-size:13px;font-weight:800;color:${trade?.receiverReady ? '#a7f3d0' : '#bae6fd'};">
            <span>${esc(receiverBannerText)}</span>
            ${trade?.stopRequested && !isDone && !isFail ? '<span class="sm-pill warn" style="font-size:10.5px;">⏹ กำลังปิดรอบอย่างปลอดภัย...</span>' : ''}
          </div>
          <div class="sm-con-progress-track" style="margin-top:6px;"><div class="sm-con-progress-fill" style="width:${pct}%;background:linear-gradient(90deg,#14b8a6,#10b981);"></div></div>
          <div class="sm-table-wrap" style="max-height:240px;overflow-y:auto;margin-top:8px;">
            <table class="sm-table">
              <thead>
                <tr>
                  <th>ตัวละคร${isServerScope ? ' / User' : ''}</th>
                  <th>สถานะสด</th>
                  <th>CH / คิว</th>
                  <th style="text-align:right;">ยอดเงิน (Keep / ดึงจริง)</th>
                </tr>
              </thead>
              <tbody>
                ${senders.length === 0 ? `
                  <tr><td colspan="4" class="sm-muted" style="text-align:center;padding:12px;">⏳ กำลังเตรียมรายชื่อตัวละครส่งเงิน...</td></tr>
                ` : senders.map(s => {
                  const actual = Number(s?.actualZeny ?? s?.transferredZeny ?? 0);
                  const planned = Number(s?.plannedZeny ?? s?.pullZeny ?? 0);
                  const keepZ = Number(s?.keepZeny || 0);
                  const curChTxt = s?.currentCh ? `CH ${s.currentCh}` : '-';
                  const qTxt = s?.queuePos > 0 ? `คิว #${s.queuePos}` : (s?.queueOrder > 0 ? `ลำดับเดล #${s.queueOrder}` : '');
                  return `
                    <tr>
                      <td>
                        <b>${esc(s?.charName || '-')}</b>
                        ${isServerScope && s?.consignorUsername ? `<div class="sm-muted" style="font-size:10.5px;">👤 ${esc(s.consignorUsername)}</div>` : ''}
                      </td>
                      <td>
                        <div>${renderHubSenderStatePill(s, targetCh)}</div>
                        ${(s?.progressText || s?.error) ? `<div class="sm-muted" style="font-size:10.5px;margin-top:2px;color:${s?.error ? '#fca5a5' : '#cbd5e1'};">${esc(s?.error || s?.progressText)}</div>` : ''}
                      </td>
                      <td style="white-space:nowrap;font-size:11.5px;">
                        <div>${esc(curChTxt)}</div>
                        ${qTxt ? `<div class="sm-muted" style="font-size:10.5px;">${esc(qTxt)}</div>` : ''}
                      </td>
                      <td style="text-align:right;white-space:nowrap;">
                        <div class="sm-zeny" style="font-size:12px;color:${actual > 0 ? '#6ee7b7' : '#fde68a'};">${actual > 0 ? ('+' + fmtNum(actual) + ' Z') : (planned > 0 ? (fmtNum(planned) + ' Z') : '-')}</div>
                        ${keepZ > 0 ? `<div class="sm-muted" style="font-size:10.5px;">Keep ${fmtShortZ(keepZ)}</div>` : ''}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    let consolidateProgressHtml = '';
    if (isAnyConsolidate && trade?.consolidateStats) {
      const cs = trade.consolidateStats;
      const total = Math.max(1, Number(cs.totalSenders || 1));
      const processed = Number(cs.completedCount || 0) + Number(cs.skippedCount || 0) + Number(cs.failedCount || 0);
      const pct = Math.min(100, Math.round(((isDone || isFail ? total : processed) / total) * 100));
      const chips = (cs.senderResults || []).map(sr => {
        const icon = sr.status === 'done' ? '✅' : (sr.status === 'skipped' ? '⏭️' : '❌');
        const hopBadge = sr.receiverHopped ? ' · 🔄 ตัวรับไปหา' : (sr.holderHopped ? ' · 🔄 ตัวถือเงินย้ายไปหา' : '');
        const detail = sr.status === 'done'
          ? `+${fmtShortZ(sr.transferredZeny)}${hopBadge}`
          : esc(sr.reason || sr.status);
        const label = isServerConsolidate && sr.consignorUsername
          ? `${sr.consignorUsername} · ${sr.charName}`
          : sr.charName;
        return `<span class="sm-con-chip ${esc(sr.status)}" title="Keep: ${fmtNum(sr.keepZeny || 0)} Z">${icon} ${esc(label)} (${detail})</span>`;
      }).join('');
      const hopsUsed = isServerConsolidate ? Number(cs.receiverHopsUsed || 0) : Number(cs.holderHopsUsed || 0);
      const maxHops = isServerConsolidate ? Number(cs.maxReceiverHops ?? 1) : Number(cs.maxHolderHops ?? 1);
      const hopHistory = isServerConsolidate
        ? (Array.isArray(cs.receiverHopHistory) ? cs.receiverHopHistory : [])
        : (Array.isArray(cs.holderHopHistory) ? cs.holderHopHistory : []);
      const consignorBreakdown = Array.isArray(cs.consignorBreakdown) ? cs.consignorBreakdown : [];
      const hopHtml = isCmarket ? `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;">
          <span class="sm-srv-hop-pill" style="border-color:rgba(52,211,153,0.65);background:rgba(16,185,129,0.18);color:#6ee7b7;">
            🛒 โหมดดึงผ่านตลาดกลาง (ภาษี ${Number(trade?.marketTaxPct || 10)}%) · ไม่ต้องย้าย CH · ไม่ติดคูลดาวน์
          </span>
          ${Number(trade?.marketGrossZeny || 0) > 0 ? `<span class="sm-muted">รวมจ่าย ${fmtNum(trade.marketGrossZeny)} Z · ภาษี -${fmtNum(trade.marketTaxZeny)} Z ➔ รับสุทธิ +${fmtNum(trade.marketNetZeny)} Z</span>` : ''}
        </div>
      ` : ((isServerConsolidate || hopHistory.length > 0) ? `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;">
          <span class="sm-srv-hop-pill ${hopsUsed >= maxHops ? 'is-used' : ''}">
            🔄 ${isServerConsolidate ? 'สิทธิ์ตัวรับย้าย CH' : 'ตัวถือเงินย้ายไปหาแทน'}: ${hopsUsed}/${maxHops}${isServerConsolidate ? (hopsUsed >= maxHops ? ' (ใช้แล้ว · ตัวถัดไปที่ย้าย CH ไม่ได้จะข้ามทันที)' : ' (พร้อมย้ายไปหา 1 ครั้งหากจำเป็น)') : ''}
          </span>
          ${hopHistory.map(h => `<span class="sm-muted">ย้าย CH ${h.fromCh} ➜ CH ${h.toCh} เพื่อรับจาก ${esc(h.triggerCharName)}${h.triggerUsername ? ` (${esc(h.triggerUsername)})` : ''}</span>`).join('')}
        </div>
      ` : '');
      const breakdownHtml = (isServerConsolidate && consignorBreakdown.length > 0) ? `
        <div class="sm-srv-consignor-summary">
          ${consignorBreakdown.map(cb => `<span class="sm-srv-consignor-badge">👤 ${esc(cb.username)}: +${fmtNum(cb.totalZeny)} Z (${cb.completedCount} ตัว)</span>`).join('')}
        </div>
      ` : '';
      consolidateProgressHtml = `
        <div class="sm-con-progress-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:12.5px;">
            <div><b>ความคืบหน้า:</b> สำเร็จ <span style="color:#6ee7b7;font-weight:900;">${cs.completedCount}/${cs.totalSenders} ตัว</span>${cs.skippedCount > 0 ? ` · ข้าม <span style="color:#fde68a;">${cs.skippedCount}</span>` : ''}${cs.failedCount > 0 ? ` · พลาด <span style="color:#fca5a5;">${cs.failedCount}</span>` : ''}</div>
            <div style="color:#fde68a;font-weight:900;">${isServerConsolidate ? 'ยอดดึงเข้าตัวรับแล้ว' : 'ยอดรวมเข้าตัวถือเงิน'}: +${fmtNum(trade.verifiedZeny)} Z</div>
          </div>
          <div class="sm-con-progress-track"><div class="sm-con-progress-fill" style="width:${pct}%;"></div></div>
          ${hopHtml}
          ${cs.currentSenderCharName && !isDone && !isFail ? `<div class="sm-muted" style="font-size:11.5px;">🔄 กำลังดำเนินการตัวที่ ${cs.currentSenderIndex}/${cs.totalSenders}: <b style="color:#7dd3fc;">${esc(cs.currentSenderCharName)}</b>${cs.currentSenderUsername ? ` (${esc(cs.currentSenderUsername)})` : ''}</div>` : ''}
          ${chips ? `<div class="sm-con-results-list">${chips}</div>` : ''}
          ${breakdownHtml}
        </div>
      `;
    }

    // Direct Mode: Live Holder Radar Card (so merchant can tell customer exact holder name & CH!)
    let holderCardHtml = '';
    if (isDirect && trade?.holderInfo) {
      const h = trade.holderInfo;
      const mapDisplay = h.mapId === 'camp' ? 'ค่ายกลางป่า (ลานกองไฟ)' : (h.mapId || 'กำลังโหลด...');
      const canChangeCh = !isDone && !isFail && !awaitingConfirm && curStep <= 3;
      holderCardHtml = `
        <div class="sm-holder-card">
          <div class="sm-holder-row">
            <div style="font-size:12.5px;">
              <b style="color:#7dd3fc;">🧭 ข้อมูลตัวถือเงินสด (แจ้งลูกค้าเดินมาหาได้):</b>
              <div style="margin-top:3px;color:#f8fafc;">
                👤 <b>${esc(h.charName || trade.consignorCharName)}</b> (Lv.${h.lv || '?'}) · 🏕️ ${esc(mapDisplay)} ·
                <span class="sm-pill warn" style="font-size:12px;">CH ${h.channel || '?'}</span>
                ${h.x != null ? `<span class="sm-muted" style="margin-left:4px;">(${h.x}, ${h.y})</span>` : ''}
              </div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="sm-btn ghost sm" id="sm-direct-copy-holder" style="border-color:rgba(56,189,248,0.55);color:#bae6fd;">📋 คัดลอกชื่อ &amp; CH ส่งลูกค้า</button>
            </div>
          </div>
          <div class="sm-holder-radar">
            ${h.customerSpotted
              ? `<span style="color:#6ee7b7;font-weight:800;">🎯 เรดาร์พบ "${esc(trade.customerCharName)}" บน CH ${h.channel || '?'} แล้ว! (ระยะ ${h.customerDist ?? '?'}px)</span>`
              : `<span>🔍 ${esc(h.radarHint || ('กำลังสแกนหา "' + trade.customerCharName + '" ในค่าย...'))}</span>`}
            ${Number(h.chCooldownLeftSec || 0) > 0
              ? `<div style="margin-top:4px;color:#fde68a;font-weight:700;">⏳ คูลดาวน์ย้าย CH ของตัวถือเงินเหลือ ${h.chCooldownLeftSec} วิ — แนะนำแจ้งลูกค้ามาที่ <b>CH ${h.channel || '?'}</b> แทนเพื่อเทรดทันที!</div>`
              : ''}
          </div>
          ${canChangeCh ? `
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11.5px;">
            <span class="sm-muted">เปลี่ยน CH เป้าหมายระหว่างรอ:</span>
            <input type="number" class="sm-input" id="sm-direct-live-ch-input" min="1" max="999" value="${trade.customerTargetChannel || ''}" placeholder="CH" style="width:76px;padding:4px 7px;font-size:12px;">
            <button type="button" class="sm-btn ghost sm" id="sm-direct-live-ch-apply">📡 สลับไป CH นี้</button>
            ${trade.customerTargetChannel ? `<button type="button" class="sm-btn ghost sm" id="sm-direct-live-ch-stay">📍 ไม่ต้องย้าย (รอ CH ${h.channel || '?'})</button>` : ''}
          </div>` : ''}
        </div>
      `;
    }

    // Direct Mode: 2-Stage Merchant Confirmation Panel (Gold offered on table, waiting for Merchant's click!)
    let confirmPanelHtml = '';
    if (awaitingConfirm && trade?.directTradePreview) {
      const pv = trade.directTradePreview;
      const nameOk = pv.partnerExactMatch !== false;
      confirmPanelHtml = `
        <div class="sm-confirm-panel">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <div style="font-size:14.5px;font-weight:900;color:#6ee7b7;">
              💰 เทรดโชว์เงินให้ลูกค้าแล้ว! กรุณาตรวจสอบและกดยืนยันเทรด
            </div>
            <button type="button" class="sm-btn ghost sm" id="sm-direct-refresh-shot" style="border-color:rgba(52,211,153,0.55);color:#a7f3d0;">📸 อัปเดตภาพหน้าจอ</button>
          </div>

          <div class="sm-confirm-grid">
            <div class="sm-confirm-stat">
              <div class="k">คู่เทรดในหน้าต่างจริง</div>
              <div class="v" style="color:${nameOk ? '#6ee7b7' : '#fca5a5'};">${nameOk ? '✅' : '⚠️'} ${esc(pv.partnerName || trade.customerCharName)}</div>
            </div>
            <div class="sm-confirm-stat">
              <div class="k">ยอดเงินที่วางโชว์บนโต๊ะ</div>
              <div class="v" style="color:#fde68a;">${fmtNum(pv.ourOfferedCoins || trade.plannedZeny)} Z</div>
            </div>
            <div class="sm-confirm-stat">
              <div class="k">สถานะฝั่งลูกค้า</div>
              <div class="v" style="color:${pv.partnerOk ? '#6ee7b7' : '#fbbf24'};">${pv.partnerOk ? '✅ กดยืนยันแล้ว' : '⏳ กำลังตรวจดู'}</div>
            </div>
            <div class="sm-confirm-stat">
              <div class="k">สถานะฝั่งตัวถือเงิน</div>
              <div class="v" style="color:#7dd3fc;">🔒 รอพ่อค้ากดยืนยัน</div>
            </div>
          </div>

          ${pv.screenshotDataUrl ? `
            <div class="sm-shot-wrap">
              <img src="${pv.screenshotDataUrl}" id="sm-direct-shot-img" alt="ภาพหน้าต่างเทรดสดจากเครื่องผู้ฝากขาย" title="คลิกเพื่อขยายภาพเต็มจอ">
              <div class="sm-muted" style="font-size:11px;">📸 ภาพหน้าจอสดจากเครื่องผู้ฝากขาย (${fmtClock(pv.screenshotAt)}) · คลิกที่ภาพเพื่อขยายใหญ่</div>
            </div>
          ` : `
            <div class="sm-muted" style="font-size:11.5px;background:rgba(2,6,23,0.5);padding:8px 10px;border-radius:8px;text-align:center;">
              ℹ️ ยืนยันสถานะสดจากเซิร์ฟเวอร์เกมเรียบร้อยแล้ว: หน้าต่างเทรดเปิดกับ <b>${esc(pv.partnerName)}</b> และวางเงินโชว์ <b>${fmtNum(pv.ourOfferedCoins)} Z</b> (ยังไม่กดยืนยัน)
            </div>
          `}

          <div class="sm-confirm-actions">
            <button type="button" class="sm-btn confirm-go" id="sm-direct-confirm-btn">
              ✅ ยืนยันกดเทรดจริง (${fmtNum(pv.ourOfferedCoins || trade.plannedZeny)} Z ➜ ${esc(pv.partnerName || trade.customerCharName)})
            </button>
            <button type="button" class="sm-btn danger" id="sm-direct-cancel-confirm-btn">
              🛑 ยกเลิก &amp; ปิดหน้าเทรด
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="sm-header" style="padding:13px 16px;">
        <div class="sm-title" style="font-size:15.5px;">
          ${isHubCollect
            ? (isDone
              ? `✅ ปิดรอบรับเข้าพ่อค้าสำเร็จ! (CH ${esc(trade?.targetChannel || 295)})`
              : (isFail
                ? '🛑 รอบรับเข้าพ่อค้าสิ้นสุดลง'
                : `🧲 กำลังรับเงินเข้าพ่อค้า · นัดเจอ Camp CH ${esc(trade?.targetChannel || 295)}`))
            : (isServerConsolidate
              ? (isDone ? '✅ รวมเงินทั้งเซิร์ฟเวอร์สำเร็จ!' : (isFail ? '🛑 การรวมเงินทั้งเซิร์ฟสิ้นสุดลง' : `🌐 กำลังรวมเงินทั้งเซิร์ฟ ${esc(trade?.serverName || '')}...`))
              : (isConsolidate
                ? (isDone ? '✅ รวมเงินเข้าตัวถือเงินหลักสำเร็จ!' : (isFail ? '🛑 การรวมเงินสิ้นสุดลง' : `🔄 กำลังรวมเงินให้ ${esc(trade?.consignorUsername || '')} เหลือตัวถือเงินตัวเดียว...`))
                : (isDone
                  ? (isDirect ? '✅ เทรดตรงให้ลูกค้าสำเร็จ!' : '✅ เทรดข้ามเครื่องสำเร็จ!')
                  : (isFail
                    ? '❌ การเทรดสิ้นสุดลง'
                    : (awaitingConfirm ? '💰 โชว์เงินแล้ว — รอพ่อค้ากดยืนยันเทรด!' : (isDirect ? '🎯 กำลังดำเนินการเทรดตรงให้ลูกค้า...' : '🔄 กำลังเทรดข้ามเครื่องอัตโนมัติ...'))))))}
        </div>
        <button type="button" class="sm-btn ghost sm" id="sm-trade-close-btn">✕ ปิดหน้าต่าง</button>
      </div>
      <div style="padding:16px;display:flex;flex-direction:column;gap:12px;">
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;background:rgba(15,23,42,0.82);border:1px solid rgba(148,163,184,0.18);border-radius:11px;padding:10px 12px;font-size:12.5px;">
          <div>
            ${isHubCollect ? `
              <div><b>ขอบเขต:</b> ${trade?.scope === 'server' ? '🌐 ทั้งเซิร์ฟเวอร์' : `👤 ผู้ฝากขาย ${esc(trade?.consignorUsername || '-')}`} · <b>มาถึงก่อน เดลก่อน</b> (${Number(trade?.totalSenders || trade?.senders?.length || 0)} ตัว)</div>
              <div style="margin-top:3px;"><b>ตัวรับเงินพ่อค้า:</b> 👑 <b style="color:#5eead4;">${esc(trade?.receiverCharName || trade?.merchantCharName || '-')}</b> (🏪 ${esc(trade?.merchantUsername || '-')})</div>
            ` : (isServerConsolidate ? `
              <div><b>ขอบเขต:</b> 🌐 ทั้งเซิร์ฟ (${Number(trade?.consolidateStats?.totalConsignors || 0)} ผู้ฝากขาย · ${Number(trade?.consolidateStats?.totalSenders || 0)} ตัว)</div>
              <div style="margin-top:3px;"><b>ตัวรับเงินพ่อค้า:</b> 👑 <b style="color:#7dd3fc;">${esc(trade?.consolidateStats?.receiverCharName || trade?.merchantCharName || '-')}</b> (🏪 ${esc(trade?.merchantUsername || '-')})</div>
            ` : (isConsolidate ? `
              <div><b>ผู้ฝากขาย:</b> 👤 ${esc(trade?.consignorUsername || '-')} · <b>ตัวถือเงินหลัก:</b> <b style="color:#7dd3fc;">${esc(trade?.consolidateStats?.holderCharName || trade?.consignorCharName || '-')}</b></div>
              <div style="margin-top:3px;"><b>พ่อค้าผู้สั่งการ:</b> 🏪 ${esc(trade?.merchantUsername || '-')} · รวมเฉพาะยอดเกิน "เก็บติดตัว (Keep)" ของผู้ฝาก</div>
            ` : `
              <div><b>ผู้ส่ง (ตัวถือเงินฝากขาย):</b> 👤 ${esc(trade?.consignorUsername || '-')} · <b>${esc(trade?.consignorCharName || '-')}</b></div>
              <div style="margin-top:3px;">
                ${isDirect
                  ? `<b>ปลายทาง (ลูกค้าเทรดตรง):</b> 🎯 <b style="color:#6ee7b7;">${esc(trade?.customerCharName || '-')}</b> · พ่อค้าสั่งการ: 🏪 ${esc(trade?.merchantUsername || '-')}`
                  : `<b>ผู้รับ (พ่อค้า):</b> 🏪 ${esc(trade?.merchantUsername || '-')} · <b>${esc(trade?.merchantCharName || '-')}</b>`}
              </div>
            `))}
          </div>
          <div style="text-align:right;">
            <div>
              <span class="sm-pill sky">${esc(trade?.serverName || '-')}</span>
              ${isHubCollect
                ? `<span class="sm-pill warn" style="border-color:rgba(45,212,191,0.6);color:#99f6e4;background:rgba(13,148,136,0.22);">📍 Camp CH ${esc(trade?.targetChannel || 295)}</span>`
                : (isCmarket ? `<span class="sm-pill ok">🛒 ตลาดกลาง (${Number(trade?.marketTaxPct || 10)}%)</span>` : (trade?.targetChannel ? `<span class="sm-pill warn">${isAnyConsolidate ? 'จอดรับ CH' : 'เป้าหมาย CH'} ${trade.targetChannel}</span>` : ''))}
            </div>
            <div class="sm-zeny" style="margin-top:4px;font-size:15px;">
              ${isHubCollect
                ? `รับแล้ว +${fmtNum(trade?.totalCollectedZeny ?? trade?.verifiedZeny ?? 0)} Z`
                : (isAnyConsolidate
                  ? (isCmarket && Number(trade?.marketGrossZeny || 0) > 0
                    ? (isServerConsolidate ? `ดึง ${fmtNum(trade.marketGrossZeny)} Z (รับสุทธิ +${fmtNum(trade.marketNetZeny)} Z)` : `รับสุทธิ +${fmtNum(trade.verifiedZeny)} Z`)
                    : `รวมได้แล้ว +${fmtNum(trade?.verifiedZeny || 0)} Z`)
                  : (isDone
                    ? (isCmarket ? `ดึง ${fmtNum(trade.verifiedZeny)} Z (รับสุทธิ +${fmtNum(trade.marketNetZeny)} Z)` : `ส่งจริง ${fmtNum(trade.verifiedZeny)} Z`)
                    : `${isCmarket ? 'เป้าหมายตลาด' : 'ยอดเทรด'} ${fmtNum(trade?.plannedZeny || trade?.requestedZeny || 0)} Z`))}
            </div>
          </div>
        </div>

        <div class="sm-stepper">${stepperHtml}</div>

        ${hubCollectHtml}
        ${consolidateProgressHtml}
        ${holderCardHtml}
        ${confirmPanelHtml}

        <div style="font-size:13px;font-weight:800;color:${isDone ? '#6ee7b7' : (isFail ? '#fca5a5' : '#fde68a')};">
          ${esc(trade?.stepText || trade?.statusText || '')}
        </div>
        ${trade?.error ? `<div class="sm-banner warn" style="border-color:rgba(239,68,68,0.5);background:rgba(239,68,68,0.12);color:#fecaca;">⚠️ ${esc(trade.error)}</div>` : ''}
        ${(!isCmarket && !isDirect && !isHubCollect && isChCooldownErrorMessage(trade?.error, trade?.code || trade?.errorCode)) ? renderChCooldownGuideHtml('sm-trade-switch-cmarket-btn') : ''}

        <div class="sm-log-box" id="sm-trade-log-box">${logsHtml}</div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="sm-muted">Trade ID: <code>${esc(trade?.tradeId || '')}</code></span>
          <div style="display:flex;gap:8px;">
            ${(isHubCollect && !isDone && !isFail)
              ? `<button type="button" class="sm-btn danger sm" data-sm-stop-hub-collect="${esc(trade?.tradeId || '')}" ${trade?.stopRequested ? 'disabled' : ''}>${trade?.stopRequested ? '⏳ กำลังหยุด & ปิดรอบ...' : '⏹ หยุดรับ & ปิดรอบตอนนี้'}</button>`
              : ((!isDone && !isFail && !awaitingConfirm) ? `<button type="button" class="sm-btn danger sm" id="sm-trade-abort-btn">${isServerConsolidate ? '🛑 หยุดรวมเงินทั้งเซิร์ฟ' : (isConsolidate ? '🛑 หยุดรวมเงิน' : '🛑 ยกเลิกเทรด')}</button>` : '')}
            ${(isDone && !isConsolidate) ? '<button type="button" class="sm-btn gold sm" id="sm-trade-goto-settle-btn">💳 ไปหน้าเคลียร์ยอด &amp; สลิป</button>' : ''}
            ${(isDone && (isAnyConsolidate || isHubCollect)) ? '<button type="button" class="sm-btn gold sm" id="sm-trade-back-market-btn">🏪 กลับตลาดฝากขาย (อัปเดตยอดแล้ว)</button>' : ''}
            <button type="button" class="sm-btn ghost sm" id="sm-trade-done-btn">${isDone || isFail ? 'ปิด' : 'ซ่อนไว้เบื้องหลัง'}</button>
          </div>
        </div>
      </div>
    `;
  }

  function openLiveTradeTracker(tradeId) {
    const mySeq = (STATE.tradeTrackerSeq = (STATE.tradeTrackerSeq || 0) + 1);
    STATE.tradeTrackerOpen = true;
    STATE.tradeTrackerTradeId = tradeId;
    STATE.activeTradeId = tradeId;
    if (STATE.tradePollTimer) {
      try { clearTimeout(STATE.tradePollTimer); } catch (_) {}
      try { clearInterval(STATE.tradePollTimer); } catch (_) {}
      STATE.tradePollTimer = null;
    }

    let trackerDone = false;
    const isTrackerActive = () => Boolean(
      !trackerDone &&
      STATE.tradeTrackerOpen &&
      STATE.tradeTrackerSeq === mySeq &&
      STATE.tradeTrackerTradeId === tradeId
    );
    const isTrackerStillShown = () => Boolean(
      STATE.tradeTrackerOpen &&
      STATE.tradeTrackerSeq === mySeq &&
      STATE.tradeTrackerTradeId === tradeId
    );

    let tickInFlight = false;
    const scheduleNext = (delayMs = 1250) => {
      if (!isTrackerActive()) return;
      if (STATE.tradePollTimer) {
        try { clearTimeout(STATE.tradePollTimer); } catch (_) {}
      }
      STATE.tradePollTimer = setTimeout(tick, delayMs);
    };

    const renderNow = (trade) => {
      if (!isTrackerStillShown()) return;
      // Preserve live CH input value if merchant is actively typing into it
      const existingChInput = document.querySelector('#sm-submodal #sm-direct-live-ch-input');
      const isEditingLiveCh = Boolean(existingChInput && document.activeElement === existingChInput);
      const draftChVal = isEditingLiveCh ? existingChInput.value : null;

      openSubModal(renderLiveTradeContent(trade), { fromTradeTracker: true });
      const sub = document.getElementById('sm-submodal');
      if (isEditingLiveCh) {
        const nextChInput = sub.querySelector('#sm-direct-live-ch-input');
        if (nextChInput) {
          nextChInput.value = draftChVal;
          nextChInput.focus();
        }
      }
      const logBox = sub.querySelector('#sm-trade-log-box');
      if (logBox) logBox.scrollTop = logBox.scrollHeight;
      sub.querySelector('#sm-trade-close-btn').onclick = closeSubModal;
      sub.querySelector('#sm-trade-done-btn').onclick = closeSubModal;

      const wireCancel = (btn) => {
        if (!btn) return;
        btn.onclick = async () => {
          btn.disabled = true;
          btn.textContent = '⏳ กำลังยกเลิก...';
          try {
            await apiFetch('/api/stock-money/trade/cancel', { method: 'POST', body: { tradeId } });
            notifyToast('🛑 ส่งคำสั่งยกเลิกเทรดแล้ว กำลังปิดหน้าต่างเทรดและคืนสถานะ...');
            if (isTrackerActive()) {
              scheduleNext(500);
            }
          } catch (e) {
            notifyToast('⚠️ ยกเลิกไม่สำเร็จ: ' + e.message);
            if (isTrackerStillShown()) {
              btn.disabled = false;
              btn.textContent = '🛑 ยกเลิกเทรด';
            }
          }
        };
      };
      wireCancel(sub.querySelector('#sm-trade-abort-btn'));
      wireCancel(sub.querySelector('#sm-direct-cancel-confirm-btn'));

      const stopHubBtn = sub.querySelector('[data-sm-stop-hub-collect]');
      if (stopHubBtn) {
        stopHubBtn.onclick = async () => {
          const targetTid = stopHubBtn.getAttribute('data-sm-stop-hub-collect') || tradeId;
          stopHubBtn.disabled = true;
          stopHubBtn.textContent = '⏳ กำลังหยุด & ปิดรอบ...';
          try {
            await apiFetch('/api/stock-money/hub-collect/stop', { method: 'POST', body: { tradeId: targetTid } });
            notifyToast('⏹ ส่งคำสั่งหยุดรับและปิดรอบแล้ว — ระบบกำลังสรุปยอดและคืนสถานะทุกตัว...');
            if (isTrackerActive()) {
              scheduleNext(500);
            }
          } catch (e) {
            notifyToast('⚠️ หยุดรอบไม่สำเร็จ: ' + e.message);
            if (isTrackerStillShown()) {
              stopHubBtn.disabled = false;
              stopHubBtn.textContent = '⏹ หยุดรับ & ปิดรอบตอนนี้';
            }
          }
        };
      }

      // Direct trade: Copy holder name & CH for customer
      const copyHolderBtn = sub.querySelector('#sm-direct-copy-holder');
      if (copyHolderBtn && trade?.holderInfo) {
        copyHolderBtn.onclick = () => {
          const h = trade.holderInfo;
          const txt = `${trade.serverName || ''} · ค่ายกลางป่า (ลานกองไฟ) · CH ${h.channel || '?'} · ชื่อตัวส่ง: ${h.charName || trade.consignorCharName}`;
          try { navigator.clipboard.writeText(txt); } catch (_) {}
          notifyToast('📋 คัดลอกแล้ว: ' + txt);
        };
      }

      // Direct trade: Update target CH on the fly
      const applyChBtn = sub.querySelector('#sm-direct-live-ch-apply');
      if (applyChBtn) {
        applyChBtn.onclick = async () => {
          const val = Number(sub.querySelector('#sm-direct-live-ch-input')?.value || 0);
          if (!Number.isFinite(val) || val <= 0 || val > 999) {
            notifyToast('⚠️ กรุณากรอกเลข Channel 1–999');
            return;
          }
          applyChBtn.disabled = true;
          try {
            await apiFetch('/api/stock-money/trade/update-channel', { method: 'POST', body: { tradeId, targetChannel: Math.floor(val) } });
            notifyToast(`📡 เปลี่ยนเป้าหมายเป็น CH ${Math.floor(val)} แล้ว!`);
          } catch (e) {
            notifyToast('⚠️ เปลี่ยน CH ไม่สำเร็จ: ' + e.message);
          }
        };
      }
      const stayChBtn = sub.querySelector('#sm-direct-live-ch-stay');
      if (stayChBtn) {
        stayChBtn.onclick = async () => {
          stayChBtn.disabled = true;
          try {
            await apiFetch('/api/stock-money/trade/update-channel', { method: 'POST', body: { tradeId, targetChannel: 0 } });
            notifyToast('📍 ยกเลิกการย้าย CH แล้ว — รอสแกนลูกค้าที่ CH ปัจจุบันของตัวถือเงิน');
          } catch (e) {
            notifyToast('⚠️ ไม่สำเร็จ: ' + e.message);
          }
        };
      }

      // Direct trade: Zoom live screenshot in Lightbox
      const shotImg = sub.querySelector('#sm-direct-shot-img');
      if (shotImg) {
        shotImg.onclick = () => openLightbox(
          shotImg.src,
          `ภาพหน้าต่างเทรดสด: ${trade.consignorCharName} ➜ ${trade.directTradePreview?.partnerName || trade.customerCharName} (${fmtNum(trade.directTradePreview?.ourOfferedCoins || trade.plannedZeny)} Z)`
        );
      }

      // Direct trade: Refresh screenshot on demand
      const refShotBtn = sub.querySelector('#sm-direct-refresh-shot');
      if (refShotBtn) {
        refShotBtn.onclick = async () => {
          refShotBtn.disabled = true;
          refShotBtn.textContent = '📸 กำลังถ่ายภาพ...';
          try {
            await apiFetch('/api/stock-money/trade/snapshot', { method: 'POST', body: { tradeId } });
          } catch (_) {}
        };
      }

      // Direct trade: 2-STAGE FINAL CONFIRM BUTTON!
      const confirmBtn = sub.querySelector('#sm-direct-confirm-btn');
      if (confirmBtn) {
        confirmBtn.onclick = async () => {
          confirmBtn.disabled = true;
          confirmBtn.textContent = '⏳ กำลังส่งคำสั่งกดยืนยันในหน้าต่างเทรด...';
          try {
            const res = await apiFetch('/api/stock-money/trade/confirm', { method: 'POST', body: { tradeId } });
            if (res?.trade && isTrackerStillShown()) {
              STATE.activeTrade = res.trade;
              renderNow(res.trade);
            }
            notifyToast('✅ ยืนยันแล้ว! ตัวถือเงินกำลังกดยืนยันในเกมให้ลูกค้า...');
          } catch (e) {
            notifyToast('⚠️ กดยืนยันไม่สำเร็จ: ' + e.message);
            if (isTrackerStillShown()) {
              confirmBtn.disabled = false;
              confirmBtn.textContent = '✅ ยืนยันกดเทรดจริง';
            }
          }
        };
      }

      const goSettle = sub.querySelector('#sm-trade-goto-settle-btn');
      if (goSettle) {
        goSettle.onclick = () => {
          closeSubModal();
          activateTab('settle');
        };
      }
      const backMarket = sub.querySelector('#sm-trade-back-market-btn');
      if (backMarket) {
        backMarket.onclick = () => {
          closeSubModal();
          activateTab('market');
        };
      }
      const switchCmarketBtn = sub.querySelector('#sm-trade-switch-cmarket-btn');
      if (switchCmarketBtn && trade) {
        switchCmarketBtn.onclick = async () => {
          switchCmarketBtn.disabled = true;
          switchCmarketBtn.textContent = '⏳ กำลังสลับไปดึงผ่านตลาดกลาง...';
          try {
            if (trade.mode === 'consignor_consolidate' && trade.holderListingId) {
              const res = await apiFetch('/api/stock-money/consolidate/start', {
                method: 'POST',
                body: {
                  serverKey: trade.serverKey,
                  serverName: trade.serverName,
                  consignorUsernameNorm: trade.consignorUsernameNorm || trade.consignorUsername,
                  holderListingId: trade.holderListingId,
                  minTransferZeny: Number(trade.minTransferZeny || 0),
                  transferMethod: 'cmarket'
                }
              });
              STATE.activeTradeId = res.tradeId;
              STATE.activeTrade = res.trade;
              openLiveTradeTracker(res.tradeId);
              return;
            }
            if (trade.mode === 'server_consolidate' && trade.receiverProfileId) {
              const res = await apiFetch('/api/stock-money/server-consolidate/start', {
                method: 'POST',
                body: {
                  serverKey: trade.serverKey,
                  serverName: trade.serverName,
                  receiverProfileId: trade.receiverProfileId,
                  receiverCharName: trade.consolidateStats?.receiverCharName || trade.merchantCharName || '',
                  minTransferZeny: Number(trade.minTransferZeny || 0),
                  listingIds: Array.isArray(trade.listingIds) ? trade.listingIds : undefined,
                  depositReceiverVault: trade.depositReceiverVault !== false,
                  note: trade.note || '',
                  transferMethod: 'cmarket',
                  maxReceiverHops: 0
                }
              });
              STATE.activeTradeId = res.tradeId;
              STATE.activeTrade = res.trade;
              openLiveTradeTracker(res.tradeId);
              return;
            }
            if (trade.listingId && trade.receiverProfileId) {
              const res = await apiFetch('/api/stock-money/trade/start', {
                method: 'POST',
                body: {
                  mode: 'merchant_pull',
                  transferMethod: 'cmarket',
                  listingId: trade.listingId,
                  receiverProfileId: trade.receiverProfileId,
                  receiverCharName: trade.merchantCharName || '',
                  requestedZeny: Number(trade.requestedZeny || trade.plannedZeny || 0),
                  buyerName: trade.buyerName || '',
                  saleThb: Number(trade.saleThb || 0),
                  note: trade.note || '',
                  depositReceiverVault: trade.depositReceiverVault !== false
                }
              });
              STATE.activeTradeId = res.tradeId;
              STATE.activeTrade = res.trade;
              openLiveTradeTracker(res.tradeId);
              return;
            }
            // Fallback: reopen Pull modal pre-selected to Central Market
            const detail = STATE.marketServerDetail;
            if (detail && Array.isArray(detail.users) && trade.listingId) {
              for (const u of detail.users) {
                const hit = (u.listings || []).find(x => x.listingId === trade.listingId);
                if (hit) {
                  openPullConfirmModal(u, hit, detail.localProfiles || [], 'merchant_pull', 'cmarket');
                  return;
                }
              }
            }
            closeSubModal();
            notifyToast('🏪 กรุณาเปิดรายการที่ต้องการและเลือก "เทรดผ่านตลาดกลาง"');
          } catch (err) {
            notifyToast('⚠️ สลับไปตลาดกลางไม่สำเร็จ: ' + err.message);
            switchCmarketBtn.disabled = false;
            switchCmarketBtn.textContent = '🏪 สลับไปเทรดผ่านตลาดกลาง (ไม่ต้องย้าย CH)';
          }
        };
      }
    };

    if (STATE.activeTrade && STATE.activeTrade.tradeId === tradeId) {
      renderNow(STATE.activeTrade);
    } else {
      openSubModal('<div class="sm-empty">⏳ กำลังโหลดสถานะการเทรด...</div>', { fromTradeTracker: true });
    }

    async function tick() {
      if (!isTrackerActive() || tickInFlight) return;
      tickInFlight = true;
      try {
        const res = await apiFetch('/api/stock-money/trade/status?tradeId=' + encodeURIComponent(tradeId));
        if (!isTrackerActive()) return;
        if (res.trade) {
          STATE.activeTrade = res.trade;
          if (res.trade.status !== 'running') {
            trackerDone = true;
            if (STATE.tradePollTimer) {
              try { clearTimeout(STATE.tradePollTimer); } catch (_) {}
              STATE.tradePollTimer = null;
            }
            if (isTrackerStillShown()) {
              renderNow(res.trade);
            }
            loadMeData().catch(() => {});
            if (STATE.activeTab === 'market') {
              if (STATE.selectedServerKey) {
                loadMarketServerDetail(STATE.selectedServerKey).then(() => {
                  const body = document.getElementById('sm-modal-body');
                  if (body && STATE.activeTab === 'market' && STATE.selectedServerKey) renderMarketServerDetailTab(body);
                }).catch(() => {});
              } else {
                loadMarketServers().then(() => {
                  const body = document.getElementById('sm-modal-body');
                  if (body && STATE.activeTab === 'market' && !STATE.selectedServerKey) renderMarketServersTab(body);
                }).catch(() => {});
              }
            }
            return;
          }
          renderNow(res.trade);
        }
      } catch (_) {
        // Keep silent and retry on next poll tick if still open
      } finally {
        tickInFlight = false;
        if (isTrackerActive()) {
          scheduleNext(1250);
        }
      }
    }

    tick();
  }

  // ==================== TAB 5: MERCHANT SETTLEMENT & SLIP CLEARANCE ====================
  function formatAmountInputValue(num) {
    const n = Math.round((Number(num) || 0) * 100) / 100;
    if (!(n > 0)) return '';
    return Number.isInteger(n) ? String(n) : n.toFixed(2);
  }

  function ensureSettleDraft(key, pullList) {
    if (!STATE.settleDrafts[key]) {
      STATE.settleDrafts[key] = {
        slipDataUrl: '',
        paidThb: '',
        paidThbManual: false,
        lastAutoFilledPaidThb: '',
        note: '',
        ocrStatus: 'idle',
        ocrAmount: null,
        ocrSource: '',
        ocrSeq: 0,
        selectedIds: new Set((pullList || []).map(p => p.pullId))
      };
    }
    return STATE.settleDrafts[key];
  }

  function renderOcrThbHintHtml(key, draft) {
    if (!draft) return '';
    if (draft.ocrStatus === 'scanning') {
      return '<span class="sm-ocr-pill is-scanning">🔍 กำลังอ่านยอดโอนจากสลิป...</span>';
    }
    if (draft.ocrStatus === 'found' && Number(draft.ocrAmount) > 0) {
      const ocrAmt = Number(draft.ocrAmount);
      const curAmt = Number(draft.paidThb || 0);
      if (Math.abs(curAmt - ocrAmt) < 0.005) {
        return `<span class="sm-ocr-pill is-found">✨ อ่านจากสลิปอัตโนมัติ: ${fmtThb(ocrAmt)} (แก้ไขได้)</span>`;
      }
      return `<span class="sm-ocr-pill is-warn">✨ สลิปอ่านได้ ${fmtThb(ocrAmt)}</span><button type="button" class="sm-btn sky sm" style="padding:2px 8px;font-size:10.5px;" data-sm-apply-ocr="${esc(key)}">ใช้ยอดนี้</button>`;
    }
    if (draft.ocrStatus === 'not_found' && draft.slipDataUrl) {
      return '<span class="sm-ocr-pill is-muted">ℹ️ อ่านยอดจากรูปไม่พบ — กรุณากรอกยอดโอนเอง</span>';
    }
    return '';
  }

  function renderOcrDropzoneStatusHtml(key, draft) {
    if (!draft || !draft.slipDataUrl) return '';
    if (draft.ocrStatus === 'scanning') {
      return '<div style="margin-top:4px;"><span class="sm-ocr-pill is-scanning">🔍 กำลังอ่านยอดเงินจากสลิป...</span></div>';
    }
    if (draft.ocrStatus === 'found' && Number(draft.ocrAmount) > 0) {
      return `<div style="margin-top:4px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span class="sm-ocr-pill is-found">✨ อ่านยอด: ${fmtThb(draft.ocrAmount)}</span><button type="button" class="sm-btn ghost sm" style="padding:2px 8px;font-size:10.5px;" data-sm-rescan-slip="${esc(key)}">🔍 อ่านยอดใหม่</button></div>`;
    }
    return `<div style="margin-top:4px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span class="sm-ocr-pill is-muted">${draft.ocrStatus === 'not_found' ? 'อ่านยอดอัตโนมัติไม่พบ' : 'พร้อมอ่านยอด'}</span><button type="button" class="sm-btn ghost sm" style="padding:2px 8px;font-size:10.5px;" data-sm-rescan-slip="${esc(key)}">🔍 อ่านยอดใหม่</button></div>`;
  }

  function bindSettleCardOcrActions(container, card, key) {
    if (!card) return;
    card.querySelectorAll('[data-sm-apply-ocr]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const draft = STATE.settleDrafts[key];
        if (!draft || !(Number(draft.ocrAmount) > 0)) return;
        const formatted = formatAmountInputValue(draft.ocrAmount);
        draft.paidThb = formatted;
        draft.lastAutoFilledPaidThb = formatted;
        draft.paidThbManual = false;
        syncSettleCardOcrUi(container, key);
        notifyToast('✨ ใช้ยอดจากสลิป ' + fmtThb(draft.ocrAmount) + ' แล้ว');
      };
    });
    card.querySelectorAll('[data-sm-rescan-slip]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const draft = STATE.settleDrafts[key];
        if (!draft || !draft.slipDataUrl) return;
        draft.ocrSeq = (draft.ocrSeq || 0) + 1;
        draft.ocrStatus = 'scanning';
        draft.ocrAmount = null;
        draft.paidThbManual = false;
        syncSettleCardOcrUi(container, key);
        runSlipOcrForDraft(key, draft.slipDataUrl, container, draft.ocrSeq, { isRescan: true });
      };
    });
  }

  function syncSettleCardOcrUi(container, key) {
    if (!container) return;
    const draft = STATE.settleDrafts[key];
    if (!draft) return;
    const card = container.querySelector(`[data-sm-settle-card="${CSS.escape(key)}"]`);
    if (!card) return;
    const thbInp = card.querySelector(`[data-sm-settle-thb="${CSS.escape(key)}"]`);
    if (thbInp && String(thbInp.value) !== String(draft.paidThb)) {
      thbInp.value = String(draft.paidThb || '');
    }
    const hintEl = card.querySelector(`[data-sm-thb-hint="${CSS.escape(key)}"]`);
    if (hintEl) {
      hintEl.innerHTML = renderOcrThbHintHtml(key, draft);
    }
    const dzStatusEl = card.querySelector(`[data-sm-ocr-status="${CSS.escape(key)}"]`);
    if (dzStatusEl) {
      dzStatusEl.innerHTML = renderOcrDropzoneStatusHtml(key, draft);
    }
    bindSettleCardOcrActions(container, card, key);
  }

  async function runSlipOcrForDraft(key, dataUrl, container, seq, { isRescan = false } = {}) {
    try {
      const res = await apiFetch('/api/stock-money/ocr-slip', {
        method: 'POST',
        body: { imageDataUrl: dataUrl }
      });
      const draft = STATE.settleDrafts[key];
      if (!draft || draft.ocrSeq !== seq) return;
      if (res && res.detected && Number(res.amount) > 0) {
        const amt = Math.round(Number(res.amount) * 100) / 100;
        const formatted = formatAmountInputValue(amt);
        draft.ocrStatus = 'found';
        draft.ocrAmount = amt;
        draft.ocrSource = String(res.source || '');
        const shouldAutoFill =
          !draft.paidThbManual ||
          !(Number(draft.paidThb || 0) > 0) ||
          String(draft.paidThb || '') === String(draft.lastAutoFilledPaidThb || '');
        if (shouldAutoFill) {
          draft.paidThb = formatted;
          draft.lastAutoFilledPaidThb = formatted;
          draft.paidThbManual = false;
        }
        syncSettleCardOcrUi(container, key);
        notifyToast('✨ อ่านยอดโอนจากสลิปอัตโนมัติ: ' + fmtThb(amt));
      } else {
        draft.ocrStatus = 'not_found';
        draft.ocrAmount = null;
        syncSettleCardOcrUi(container, key);
        if (isRescan) {
          notifyToast('ℹ️ อ่านยอดจากสลิปไม่พบ กรุณากรอกยอดโอนเอง');
        }
      }
    } catch (_) {
      const draft = STATE.settleDrafts[key];
      if (!draft || draft.ocrSeq !== seq) return;
      draft.ocrStatus = 'not_found';
      draft.ocrAmount = null;
      syncSettleCardOcrUi(container, key);
    }
  }

  async function handleSlipFileSelected(key, file, container, fromPaste = false) {
    if (!file) return;
    try {
      const url = await compressImageFileToDataUrl(file);
      const draft = ensureSettleDraft(key, []);
      draft.slipDataUrl = url;
      draft.ocrSeq = (draft.ocrSeq || 0) + 1;
      const mySeq = draft.ocrSeq;
      draft.ocrStatus = 'scanning';
      draft.ocrAmount = null;
      const prevScroll = container ? container.scrollTop : 0;
      if (container) {
        renderSettleTab(container);
        container.scrollTop = prevScroll;
      }
      if (fromPaste) {
        notifyToast('📋 วางรูปสลิปแล้ว · กำลังอ่านยอดโอนอัตโนมัติ...');
      }
      runSlipOcrForDraft(key, url, container, mySeq);
    } catch (e) {
      notifyToast('⚠️ ' + e.message);
    }
  }

  function renderSettleTab(container) {
    const data = STATE.unsettledData || {};
    const consignors = Array.isArray(data.consignors) ? data.consignors : [];
    const settledHistory = Array.isArray(data.settledHistory) ? data.settledHistory : [];

    let html = `
      <div class="sm-kpi-grid">
        <div class="sm-kpi amber">
          <div class="sm-kpi-label">ยอดเอมค้างเคลียร์ทั้งหมด</div>
          <div class="sm-kpi-val">${fmtNum(data.totalUnsettledZeny)} Z</div>
          <div class="sm-kpi-sub">${fmtNum(data.totalUnsettledCount)} รายการ จากผู้ฝาก ${consignors.length} คน</div>
        </div>
        <div class="sm-kpi green">
          <div class="sm-kpi-label">ประวัติการโอนเคลียร์ยอดแล้ว</div>
          <div class="sm-kpi-val">${fmtNum(settledHistory.length)} รอบ</div>
          <div class="sm-kpi-sub">สแกน QR โอนเงิน ➔ แนบ/วางสลิป (อ่านยอดให้อัตโนมัติ) ➔ กดเคลียร์ยอด</div>
        </div>
      </div>
    `;

    if (consignors.length === 0) {
      html += '<div class="sm-card"><div class="sm-empty">🎉 ยอดเยี่ยม! ไม่มีรายการค้างเคลียร์เงินให้ผู้ฝากขายในขณะนี้</div></div>';
    } else {
      for (const c of consignors) {
        const key = c.consignorUsernameNorm;
        const draft = ensureSettleDraft(key, c.pulls);
        const selectedPulls = c.pulls.filter(p => draft.selectedIds.has(p.pullId));
        const selectedZeny = selectedPulls.reduce((s, x) => s + Number(x.actualZeny || 0), 0);
        const qr = c.bankQr || {};

        html += `
          <div class="sm-card" data-sm-settle-card="${esc(key)}">
            <div class="sm-card-header">
              <div class="sm-card-title">👤 ผู้ฝากขาย: ${esc(c.consignorUsername)} <span class="sm-pill warn">ค้างเคลียร์ ${fmtNum(c.totalZeny)} Z (${c.pullCount} รายการ)</span></div>
            </div>
            <div class="sm-settle-grid">
              <div class="sm-qr-box">
                <div style="font-size:12.5px;font-weight:800;color:#fde68a;">🏦 QR รับเงินของผู้ฝากขาย</div>
                ${qr.qrImageDataUrl ? `
                  <img src="${qr.qrImageDataUrl}" class="sm-qr-preview-img" style="max-width:210px;max-height:230px;" data-sm-zoom-qr="${esc(key)}" alt="Consignor QR">
                  <div class="sm-muted" style="font-size:11px;">คลิกที่รูป QR เพื่อขยายสแกน</div>
                ` : '<div style="padding:26px 8px;color:#fca5a5;font-size:12px;">⚠️ ผู้ฝากขายนี้ยังไม่ได้อัปโหลดรูป QR Code</div>'}
                <div style="font-size:12px;color:#e2e8f0;line-height:1.45;">
                  <div><b>${esc(qr.bankName || 'ยังไม่ระบุธนาคาร')}</b></div>
                  <div>${esc(qr.accountName || '')}</div>
                  ${qr.accountNo ? `<div style="margin-top:3px;"><code style="color:#7dd3fc;">${esc(qr.accountNo)}</code> <button type="button" class="sm-btn ghost sm" style="padding:2px 7px;font-size:10.5px;" data-sm-copy="${esc(qr.accountNo)}">📋 คัดลอก</button></div>` : ''}
                  ${qr.note ? `<div class="sm-muted" style="font-size:11px;margin-top:3px;">${esc(qr.note)}</div>` : ''}
                </div>
              </div>

              <div style="display:flex;flex-direction:column;gap:10px;">
                <div class="sm-table-wrap" style="max-height:220px;overflow-y:auto;">
                  <table class="sm-table">
                    <thead>
                      <tr>
                        <th style="width:28px;">✓</th>
                        <th>เวลา</th>
                        <th>เซิร์ฟ / ตัวละคร</th>
                        <th>ยอดเอมจริง</th>
                        <th>ลูกค้า</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${c.pulls.map(p => `
                        <tr>
                          <td><input type="checkbox" data-sm-settle-chk="${esc(key)}" value="${esc(p.pullId)}" ${draft.selectedIds.has(p.pullId) ? 'checked' : ''}></td>
                          <td style="white-space:nowrap;">${fmtTime(p.createdAt)}</td>
                          <td><b>${esc(p.consignorCharName)}</b> <span class="sm-muted">(${esc(p.serverName)})</span></td>
                          <td class="sm-zeny">${fmtNum(p.actualZeny)} Z</td>
                          <td class="sm-muted">${esc(p.buyerName || '-')}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>

                <div style="display:grid;grid-template-columns:1fr 1.2fr;gap:10px;">
                  <div>
                    <label class="sm-muted" style="display:block;margin-bottom:4px;">ยอดเงินที่โอนให้ผู้ฝาก (บาท)</label>
                    <input type="number" class="sm-input" min="0" step="0.01" placeholder="แนบสลิปเพื่ออ่านยอดอัตโนมัติ" value="${esc(draft.paidThb)}" data-sm-settle-thb="${esc(key)}" style="width:100%;">
                    <div class="sm-ocr-hint" data-sm-thb-hint="${esc(key)}">${renderOcrThbHintHtml(key, draft)}</div>
                  </div>
                  <div>
                    <label class="sm-muted" style="display:block;margin-bottom:4px;">หมายเหตุการโอน</label>
                    <input type="text" class="sm-input" placeholder="เช่น โอนครบตามยอด" value="${esc(draft.note)}" data-sm-settle-note="${esc(key)}" style="width:100%;">
                  </div>
                </div>

                <div class="sm-dropzone" data-sm-slip-dz="${esc(key)}" style="padding:12px;">
                  ${draft.slipDataUrl ? `
                    <div style="display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;">
                      <img src="${draft.slipDataUrl}" style="max-height:96px;border-radius:8px;border:1px solid #fbbf24;" alt="Slip">
                      <div style="text-align:left;">
                        <div style="color:#6ee7b7;font-weight:800;font-size:12.5px;">✅ แนบสลิปเรียบร้อยแล้ว</div>
                        <div class="sm-muted">คลิกเพื่อเปลี่ยนรูป หรือกด Ctrl+V วางใหม่</div>
                        <div data-sm-ocr-status="${esc(key)}">${renderOcrDropzoneStatusHtml(key, draft)}</div>
                      </div>
                    </div>
                  ` : `
                    <div style="font-weight:800;color:#fef3c7;font-size:12.5px;">🧾 คลิกอัปโหลดสลิปโอนเงิน · ลากวาง · หรือคลิกช่องนี้แล้วกด Ctrl+V (อ่านยอดอัตโนมัติ)</div>
                  `}
                  <input type="file" accept="image/*" style="display:none;" data-sm-slip-file="${esc(key)}">
                </div>

                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                  <div style="font-size:12.5px;">เลือกเคลียร์ <b style="color:#fde68a;">${selectedPulls.length} รายการ · ${fmtNum(selectedZeny)} Z</b></div>
                  <button type="button" class="sm-btn green" data-sm-do-settle="${esc(key)}" ${selectedPulls.length === 0 ? 'disabled' : ''}>
                    ✅ อัปโหลดสลิป &amp; กดเคลียร์ยอด
                  </button>
                </div>
              </div>
            </div>
          </div>
        `;
      }
    }

    if (settledHistory.length > 0) {
      html += `
        <div class="sm-card">
          <div class="sm-card-header">
            <div class="sm-card-title">📜 ประวัติการเคลียร์ยอดที่ผ่านมา (${settledHistory.length} รายการล่าสุด)</div>
          </div>
          <div class="sm-table-wrap">
            <table class="sm-table">
              <thead><tr><th>เวลา</th><th>ผู้ฝากขาย</th><th>รายการ</th><th>ยอดเอม</th><th>ยอดโอน (฿)</th><th>หมายเหตุ</th><th></th></tr></thead>
              <tbody>
                ${settledHistory.map(s => `
                  <tr>
                    <td>${fmtTime(s.createdAt)}</td>
                    <td><b>${esc(s.consignorUsername)}</b></td>
                    <td>${s.pullCount} รายการ</td>
                    <td class="sm-zeny">${fmtNum(s.totalZeny)} Z</td>
                    <td style="color:#6ee7b7;font-weight:800;">${fmtThb(s.paidThb)}</td>
                    <td class="sm-muted">${esc(s.note || '-')}</td>
                    <td style="text-align:right;">
                      ${s.hasSlip
                        ? `<button type="button" class="sm-btn sky sm" data-sm-view-slip="${esc(s.settlementId)}">🧾 ดูสลิป</button>`
                        : (String(s.settlementId || '').startsWith('cset_') ? '<span class="sm-pill sky" style="font-size:10.5px;">ผู้ฝากเคลียร์เอง</span>' : '-')}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    container.innerHTML = html;

    // Bindings
    container.querySelectorAll('[data-sm-zoom-qr]').forEach(img => {
      img.onclick = () => {
        const key = img.getAttribute('data-sm-zoom-qr');
        const c = consignors.find(x => x.consignorUsernameNorm === key);
        if (c?.bankQr?.qrImageDataUrl) {
          openLightbox(c.bankQr.qrImageDataUrl, `🏦 QR รับเงินของ ${c.consignorUsername} · ${c.bankQr.bankName} ${c.bankQr.accountName} ${c.bankQr.accountNo}`);
        }
      };
    });
    container.querySelectorAll('[data-sm-copy]').forEach(btn => {
      btn.onclick = () => {
        const txt = btn.getAttribute('data-sm-copy');
        navigator.clipboard?.writeText(txt).then(() => notifyToast('📋 คัดลอกเลขบัญชีแล้ว: ' + txt)).catch(() => {});
      };
    });
    container.querySelectorAll('[data-sm-settle-chk]').forEach(chk => {
      chk.onchange = () => {
        const key = chk.getAttribute('data-sm-settle-chk');
        const draft = STATE.settleDrafts[key];
        if (!draft) return;
        if (chk.checked) draft.selectedIds.add(chk.value);
        else draft.selectedIds.delete(chk.value);
        const prevScroll = container.scrollTop;
        renderSettleTab(container);
        container.scrollTop = prevScroll;
      };
    });
    container.querySelectorAll('[data-sm-settle-thb]').forEach(inp => {
      inp.oninput = () => {
        const key = inp.getAttribute('data-sm-settle-thb');
        const draft = STATE.settleDrafts[key];
        if (!draft) return;
        draft.paidThb = inp.value;
        draft.paidThbManual = String(inp.value || '') !== '' && String(inp.value || '') !== String(draft.lastAutoFilledPaidThb || '');
        const card = container.querySelector(`[data-sm-settle-card="${CSS.escape(key)}"]`);
        const hintEl = card?.querySelector(`[data-sm-thb-hint="${CSS.escape(key)}"]`);
        if (hintEl) {
          hintEl.innerHTML = renderOcrThbHintHtml(key, draft);
          bindSettleCardOcrActions(container, card, key);
        }
      };
    });
    container.querySelectorAll('[data-sm-settle-note]').forEach(inp => {
      inp.oninput = () => {
        const key = inp.getAttribute('data-sm-settle-note');
        if (STATE.settleDrafts[key]) STATE.settleDrafts[key].note = inp.value;
      };
    });
    container.querySelectorAll('[data-sm-settle-card]').forEach(card => {
      const key = card.getAttribute('data-sm-settle-card');
      bindSettleCardOcrActions(container, card, key);
    });
    container.querySelectorAll('[data-sm-slip-dz]').forEach(dz => {
      const key = dz.getAttribute('data-sm-slip-dz');
      const fileInp = container.querySelector(`[data-sm-slip-file="${CSS.escape(key)}"]`);
      dz.onclick = () => {
        STATE.pasteTarget = { type: 'slip', consignorKey: key };
        fileInp.click();
      };
      dz.onmouseenter = () => { STATE.pasteTarget = { type: 'slip', consignorKey: key }; };
      dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('is-drag'); };
      dz.ondragleave = () => dz.classList.remove('is-drag');
      dz.ondrop = (e) => {
        e.preventDefault();
        dz.classList.remove('is-drag');
        const f = e.dataTransfer?.files?.[0];
        if (f) handleSlipFileSelected(key, f, container, false);
      };
      fileInp.onchange = () => {
        const f = fileInp.files?.[0];
        if (f) handleSlipFileSelected(key, f, container, false);
      };
    });

    container.querySelectorAll('[data-sm-do-settle]').forEach(btn => {
      btn.onclick = async () => {
        const key = btn.getAttribute('data-sm-do-settle');
        const draft = STATE.settleDrafts[key];
        if (!draft || !draft.slipDataUrl) {
          notifyToast('⚠️ กรุณาอัปโหลดรูปสลิปการโอนเงินก่อนกดเคลียร์ยอด');
          return;
        }
        const pullIds = Array.from(draft.selectedIds);
        if (!pullIds.length) {
          notifyToast('⚠️ กรุณาเลือกรายการที่ต้องการเคลียร์อย่างน้อย 1 รายการ');
          return;
        }
        btn.disabled = true;
        btn.textContent = '⏳ กำลังบันทึกสลิป & เคลียร์ยอด...';
        try {
          const res = await apiFetch('/api/stock-money/merchant/settle', {
            method: 'POST',
            body: {
              consignorUsernameNorm: key,
              pullIds,
              paidThb: Math.max(0, Number(draft.paidThb || 0) || 0),
              note: String(draft.note || '').trim(),
              slipImageDataUrl: draft.slipDataUrl
            }
          });
          const recordedPaid = Number(res?.settlement?.paidThb ?? draft.paidThb ?? 0) || 0;
          delete STATE.settleDrafts[key];
          notifyToast(`✅ เคลียร์ยอดและส่งหลักฐานสลิปให้ผู้ฝากขายเรียบร้อยแล้ว! (${fmtThb(recordedPaid)})`);
          await loadMeData();
          await activateTab('settle');
        } catch (e) {
          notifyToast('⚠️ เคลียร์ยอดไม่สำเร็จ: ' + e.message);
          btn.disabled = false;
          btn.textContent = '✅ อัปโหลดสลิป & กดเคลียร์ยอด';
        }
      };
    });

    container.querySelectorAll('[data-sm-view-slip]').forEach(btn => {
      btn.onclick = () => viewSettlementSlip(btn.getAttribute('data-sm-view-slip'));
    });
  }

  // ==================== TAB 6: MERCHANT SALES SUMMARY & CHARTS ====================
  async function loadSalesSummary() {
    const qs = `?range=${encodeURIComponent(STATE.salesRange)}${STATE.salesRange === 'day' && STATE.salesDay ? '&day=' + encodeURIComponent(STATE.salesDay) : ''}`;
    const data = await apiFetch('/api/stock-money/merchant/sales-summary' + qs);
    STATE.salesData = data;
    STATE.salesDataMap[qs] = { data, at: Date.now() };
    if (!STATE.salesDay && STATE.salesData?.today) {
      STATE.salesDay = STATE.salesData.today;
    }
    return data;
  }

  function buildDailySvgChart(series) {
    if (!series || series.length === 0) {
      return '<div class="sm-empty" style="padding:24px;">ยังไม่มีข้อมูลยอดขายในช่วงเวลานี้</div>';
    }
    const maxZ = Math.max(1, ...series.map(d => Number(d.zeny || 0)));
    const barW = Math.max(26, Math.min(54, Math.floor(560 / Math.max(1, series.length)) - 10));
    const gap = 12;
    const padL = 16;
    const padR = 16;
    const padT = 26;
    const padB = 34;
    const chartH = 148;
    const totalW = Math.max(360, padL + padR + series.length * (barW + gap));
    const svgH = padT + chartH + padB;

    const bars = series.map((d, idx) => {
      const x = padL + idx * (barW + gap);
      const h = Math.max(4, Math.round((Number(d.zeny || 0) / maxZ) * chartH));
      const y = padT + (chartH - h);
      const shortDay = String(d.day || '').slice(5); // MM-DD
      return `
        <g>
          <title>${esc(d.day)} · ดึงขาย ${fmtNum(d.zeny)} Z (${d.count} รอบ) · ยอดขาย ${fmtThb(d.saleThb)}</title>
          <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="6" fill="url(#smGoldBarGrad)" />
          <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" fill="#fde68a" font-size="10.5" font-weight="800">${esc(fmtShortZ(d.zeny))}</text>
          <text x="${x + barW / 2}" y="${padT + chartH + 16}" text-anchor="middle" fill="#94a3b8" font-size="10.5" font-weight="700">${esc(shortDay)}</text>
          ${d.saleThb > 0 ? `<text x="${x + barW / 2}" y="${padT + chartH + 29}" text-anchor="middle" fill="#6ee7b7" font-size="9.5" font-weight="700">${esc(fmtThb(d.saleThb))}</text>` : ''}
        </g>
      `;
    }).join('');

    return `
      <div style="overflow-x:auto;">
        <svg viewBox="0 0 ${totalW} ${svgH}" style="width:100%;min-width:${Math.min(totalW, 420)}px;height:${svgH}px;display:block;">
          <defs>
            <linearGradient id="smGoldBarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#fde047"/>
              <stop offset="100%" stop-color="#d97706"/>
            </linearGradient>
          </defs>
          <line x1="${padL}" y1="${padT + chartH}" x2="${totalW - padR}" y2="${padT + chartH}" stroke="rgba(148,163,184,0.28)" stroke-width="1"/>
          ${bars}
        </svg>
      </div>
    `;
  }

  function renderSalesTab(container) {
    const d = STATE.salesData || {};
    const k = d.kpis || {};
    const byBuyer = Array.isArray(d.byBuyer) ? d.byBuyer : [];
    const byConsignor = Array.isArray(d.byConsignor) ? d.byConsignor : [];
    const pulls = Array.isArray(d.pulls) ? d.pulls : [];
    const maxBuyerZ = Math.max(1, ...byBuyer.map(x => Number(x.zeny || 0)));
    const maxConsignorZ = Math.max(1, ...byConsignor.map(x => Number(x.totalZeny || 0)));
    const medals = ['🥇', '🥈', '🥉'];

    const rangeBtn = (id, label) =>
      `<button type="button" class="sm-btn sm ${STATE.salesRange === id ? 'gold' : 'ghost'}" data-sm-sales-range="${id}">${label}</button>`;

    let html = `
      <div class="sm-card" style="padding:12px 16px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span style="font-weight:800;color:#fef3c7;margin-right:4px;">📅 ช่วงเวลาสรุปยอด:</span>
            ${rangeBtn('today', 'วันนี้')}
            ${rangeBtn('7d', '7 วันล่าสุด')}
            ${rangeBtn('30d', '30 วันล่าสุด')}
            ${rangeBtn('all', 'ทั้งหมด')}
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <span class="sm-muted">เลือกวันเจาะจง:</span>
            <input type="date" class="sm-input" id="sm-sales-date" value="${esc(STATE.salesDay || d.today || '')}" style="padding:5px 9px;">
          </div>
        </div>
      </div>

      <div class="sm-kpi-grid">
        <div class="sm-kpi gold">
          <div class="sm-kpi-label">ยอดเอมที่ดึงขายรวม</div>
          <div class="sm-kpi-val">${fmtNum(k.totalZeny)} Z</div>
          <div class="sm-kpi-sub">${fmtNum(k.tradeCount)} รายการ · เคลียร์แล้ว ${fmtShortZ(k.settledZeny)} / ค้าง ${fmtShortZ(k.unsettledZeny)}</div>
        </div>
        <div class="sm-kpi green">
          <div class="sm-kpi-label">ยอดขายลูกค้า (฿)</div>
          <div class="sm-kpi-val">${fmtThb(k.totalSaleThb)}</div>
          <div class="sm-kpi-sub">กรอก/แก้ราคาขายได้ในตารางด้านล่าง</div>
        </div>
        <div class="sm-kpi amber">
          <div class="sm-kpi-label">ต้นทุนโอนเคลียร์ผู้ฝาก (฿)</div>
          <div class="sm-kpi-val">${fmtThb(k.totalCostThb)}</div>
          <div class="sm-kpi-sub">คำนวณอัตโนมัติจากยอดที่กดเคลียร์สลิป</div>
        </div>
        <div class="sm-kpi sky">
          <div class="sm-kpi-label">กำไรสุทธิโดยประมาณ (฿)</div>
          <div class="sm-kpi-val" style="color:${Number(k.netProfitThb || 0) >= 0 ? '#6ee7b7' : '#fca5a5'};">${fmtThb(k.netProfitThb)}</div>
          <div class="sm-kpi-sub">ยอดขายลูกค้า − ต้นทุนเคลียร์ผู้ฝาก</div>
        </div>
      </div>

      <div class="sm-card">
        <div class="sm-card-header">
          <div class="sm-card-title">📈 กราฟยอดขายเอมรายวัน</div>
          <span class="sm-muted">ชี้ที่แท่งกราฟเพื่อดูรายละเอียดแต่ละวัน</span>
        </div>
        ${buildDailySvgChart(d.dailySeries)}
      </div>

      <div class="sm-chart-grid">
        <div class="sm-card">
          <div class="sm-card-header">
            <div class="sm-card-title">🏆 กราฟขายให้ใครเยอะสุด (Top Buyers)</div>
            <span class="sm-muted">${byBuyer.length} ลูกค้า</span>
          </div>
          ${byBuyer.length === 0 ? '<div class="sm-empty" style="padding:20px;">ยังไม่มีข้อมูลลูกค้าในช่วงเวลานี้</div>' : `
            <div class="sm-bar-list">
              ${byBuyer.slice(0, 10).map((b, idx) => {
                const pct = Math.max(3, Math.round((Number(b.zeny || 0) / maxBuyerZ) * 100));
                return `
                  <div>
                    <div class="sm-bar-item-top">
                      <span><b>${medals[idx] || '#' + (idx + 1)} ${esc(b.buyerName)}</b> <span class="sm-muted">(${b.count} รอบ · ${b.sharePct}%)</span></span>
                      <span class="sm-zeny">${fmtNum(b.zeny)} Z ${b.saleThb > 0 ? `<span style="color:#6ee7b7;font-size:11.5px;">(${fmtThb(b.saleThb)})</span>` : ''}</span>
                    </div>
                    <div class="sm-bar-track"><div class="sm-bar-fill-gold" style="width:${pct}%;"></div></div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <div class="sm-card">
          <div class="sm-card-header">
            <div class="sm-card-title">📦 เอามาจาก User ไหนเท่าไหร่บ้าง (Top Consignors)</div>
            <span class="sm-muted">🟢 เคลียร์แล้ว · 🟠 รอเคลียร์</span>
          </div>
          ${byConsignor.length === 0 ? '<div class="sm-empty" style="padding:20px;">ยังไม่มีรายการดึงจากผู้ฝากขาย</div>' : `
            <div class="sm-bar-list">
              ${byConsignor.slice(0, 10).map((c, idx) => {
                const totalW = Math.max(3, Math.round((Number(c.totalZeny || 0) / maxConsignorZ) * 100));
                const settledRatio = c.totalZeny > 0 ? (Number(c.settledZeny || 0) / Number(c.totalZeny)) : 0;
                const greenW = Math.round(totalW * settledRatio);
                const amberW = Math.max(0, totalW - greenW);
                return `
                  <div>
                    <div class="sm-bar-item-top">
                      <span><b>#${idx + 1} 👤 ${esc(c.consignorUsername)}</b> <span class="sm-muted">(${c.count} รอบ · ${c.sharePct}%)</span></span>
                      <span class="sm-zeny">${fmtNum(c.totalZeny)} Z ${c.unsettledZeny > 0 ? `<span style="color:#fdba74;font-size:11px;">(ค้าง ${fmtShortZ(c.unsettledZeny)})</span>` : '<span style="color:#6ee7b7;font-size:11px;">(ครบ)</span>'}</span>
                    </div>
                    <div class="sm-bar-track">
                      <div class="sm-bar-fill-green" style="width:${greenW}%;"></div>
                      <div class="sm-bar-fill-amber" style="width:${amberW}%;"></div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>
      </div>

      <div class="sm-card">
        <div class="sm-card-header">
          <div class="sm-card-title">📋 รายการดึงขายทั้งหมดในช่วงเวลา (${pulls.length} รายการ)</div>
          <span class="sm-muted">กดปุ่ม ✏️ เพื่อระบุ/แก้ไขชื่อลูกค้าและราคาขายได้ตลอดเวลา</span>
        </div>
        ${pulls.length === 0 ? '<div class="sm-empty">ยังไม่มีรายการในช่วงเวลานี้</div>' : `
          <div class="sm-table-wrap">
            <table class="sm-table">
              <thead>
                <tr>
                  <th>เวลา</th>
                  <th>เซิร์ฟ</th>
                  <th>ดึงจาก User / ตัวละคร</th>
                  <th>ยอดเอม</th>
                  <th>ลูกค้า (Buyer)</th>
                  <th>ราคาขาย</th>
                  <th>สถานะเคลียร์</th>
                  <th style="text-align:right;">แก้ไข</th>
                </tr>
              </thead>
              <tbody>
                ${pulls.map(p => `
                  <tr>
                    <td style="white-space:nowrap;">${fmtTime(p.createdAt)}</td>
                    <td><span class="sm-pill sky">${esc(p.serverName)}</span></td>
                    <td><b>${esc(p.consignorUsername)}</b> <span class="sm-muted">(${esc(p.consignorCharName)})</span></td>
                    <td class="sm-zeny">${fmtNum(p.actualZeny)} Z</td>
                    <td>${p.buyerName ? `<b style="color:#fef3c7;">${esc(p.buyerName)}</b>` : '<span class="sm-muted">(ยังไม่ระบุ)</span>'}</td>
                    <td style="color:#6ee7b7;font-weight:700;">${p.saleThb > 0 ? fmtThb(p.saleThb) : '-'}</td>
                    <td>${p.status === 'settled' ? '<span class="sm-pill online">✅ เคลียร์แล้ว</span>' : '<span class="sm-pill warn">⏳ รอเคลียร์</span>'}</td>
                    <td style="text-align:right;">
                      <button type="button" class="sm-btn ghost sm" data-sm-edit-pull="${esc(p.pullId)}">✏️ ลูกค้า/ราคา</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;

    container.innerHTML = html;

    container.querySelectorAll('[data-sm-sales-range]').forEach(btn => {
      btn.onclick = () => {
        STATE.salesRange = btn.getAttribute('data-sm-sales-range');
        activateTab('sales');
      };
    });
    const dateInp = container.querySelector('#sm-sales-date');
    if (dateInp) {
      dateInp.onchange = () => {
        if (dateInp.value) {
          STATE.salesDay = dateInp.value;
          STATE.salesRange = 'day';
          activateTab('sales');
        }
      };
    }
    container.querySelectorAll('[data-sm-edit-pull]').forEach(btn => {
      btn.onclick = () => {
        const pid = btn.getAttribute('data-sm-edit-pull');
        const row = pulls.find(x => x.pullId === pid);
        if (row) openEditPullMetaModal(row);
      };
    });
  }

  function openEditPullMetaModal(pull) {
    openSubModal(`
      <div class="sm-header" style="padding:13px 16px;">
        <div class="sm-title" style="font-size:15px;">✏️ แก้ไขข้อมูลลูกค้า / ราคาขาย</div>
        <button type="button" class="sm-btn ghost sm" id="sm-edit-close">✕</button>
      </div>
      <div style="padding:16px;display:flex;flex-direction:column;gap:11px;">
        <div class="sm-muted">รายการดึงจาก <b>${esc(pull.consignorUsername)}</b> (${esc(pull.consignorCharName)}) · <b style="color:#fde68a;">${fmtNum(pull.actualZeny)} Z</b></div>
        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">ชื่อลูกค้าที่ซื้อ</label>
          <input type="text" class="sm-input" id="sm-ep-buyer" value="${esc(pull.buyerName || '')}" placeholder="ระบุชื่อลูกค้า" style="width:100%;">
        </div>
        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">ราคาขาย (บาท)</label>
          <input type="number" class="sm-input" id="sm-ep-thb" min="0" step="0.01" value="${esc(pull.saleThb || 0)}" style="width:100%;">
        </div>
        <div>
          <label class="sm-muted" style="display:block;margin-bottom:4px;">หมายเหตุ</label>
          <input type="text" class="sm-input" id="sm-ep-note" value="${esc(pull.note || '')}" style="width:100%;">
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
          <button type="button" class="sm-btn ghost" id="sm-edit-cancel">ยกเลิก</button>
          <button type="button" class="sm-btn gold" id="sm-edit-save">💾 บันทึก</button>
        </div>
      </div>
    `);
    const sub = document.getElementById('sm-submodal');
    sub.querySelector('#sm-edit-close').onclick = closeSubModal;
    sub.querySelector('#sm-edit-cancel').onclick = closeSubModal;
    const saveBtn = sub.querySelector('#sm-edit-save');
    saveBtn.onclick = async () => {
      saveBtn.disabled = true;
      try {
        await apiFetch('/api/stock-money/merchant/pull/update', {
          method: 'POST',
          body: {
            pullId: pull.pullId,
            buyerName: sub.querySelector('#sm-ep-buyer')?.value?.trim() || '',
            saleThb: Math.max(0, Number(sub.querySelector('#sm-ep-thb')?.value || 0) || 0),
            note: sub.querySelector('#sm-ep-note')?.value?.trim() || ''
          }
        });
        closeSubModal();
        notifyToast('✅ อัปเดตข้อมูลการขายเรียบร้อยแล้ว');
        await activateTab('sales');
      } catch (e) {
        notifyToast('⚠️ อัปเดตไม่สำเร็จ: ' + e.message);
        saveBtn.disabled = false;
      }
    };
  }

  // ==================== TAB 7: MERCHANT BROADCASTS & IG/FB VOICE RECORDER ====================
  function pickRecorderMimeType() {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return '';
    for (const mime of ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']) {
      try {
        if (MediaRecorder.isTypeSupported(mime)) return mime;
      } catch (_) {}
    }
    return '';
  }

  function cleanupVoiceRecorder({ keepRecordedData = false } = {}) {
    const rec = STATE.rec;
    if (rec.rafId) {
      try { cancelAnimationFrame(rec.rafId); } catch (_) {}
      rec.rafId = 0;
    }
    if (rec.timerId) {
      clearInterval(rec.timerId);
      rec.timerId = 0;
    }
    if (rec.recorder && rec.recorder.state !== 'inactive') {
      rec.pendingAction = 'discard';
      try { rec.recorder.stop(); } catch (_) {}
    }
    if (rec.stream) {
      try { rec.stream.getTracks().forEach(t => t.stop()); } catch (_) {}
      rec.stream = null;
    }
    if (rec.audioCtx) {
      try { rec.audioCtx.close(); } catch (_) {}
      rec.audioCtx = null;
      rec.analyser = null;
    }
    rec.recorder = null;
    rec.chunks = [];
    if (!keepRecordedData) {
      rec.status = 'idle';
      rec.accumulatedMs = 0;
      rec.startedSegmentAt = 0;
      rec.elapsedSec = 0;
      rec.audioDataUrl = '';
      rec.audioDurationSec = 0;
      rec.audioMime = '';
      rec.levels = new Array(20).fill(18);
    }
  }

  function syncRecorderUiDom() {
    const rec = STATE.rec;
    const timerEl = document.getElementById('sm-rec-timer-el');
    if (timerEl) {
      const sec = rec.status === 'recorded' ? rec.audioDurationSec : rec.elapsedSec;
      timerEl.textContent = `${fmtSecDuration(sec)} / 0:30`;
    }
    const waveEl = document.getElementById('sm-rec-live-wave');
    if (waveEl) {
      const bars = waveEl.querySelectorAll('.sm-wave-bar');
      bars.forEach((b, i) => {
        const val = rec.levels[i] ?? 18;
        b.style.height = `${val}%`;
        if (rec.status === 'recording') b.classList.add('is-active');
        else b.classList.remove('is-active');
      });
    }
  }

  function startRecorderMeterAndTimer(container) {
    const rec = STATE.rec;
    if (rec.timerId) clearInterval(rec.timerId);
    rec.timerId = setInterval(() => {
      if (rec.status !== 'recording') return;
      const elapsedMs = rec.accumulatedMs + (Date.now() - rec.startedSegmentAt);
      rec.elapsedSec = Math.min(30, elapsedMs / 1000);
      syncRecorderUiDom();
      if (rec.elapsedSec >= 30) {
        stopVoiceRecordingForPreview(container);
      }
    }, 120);

    if (rec.analyser) {
      const data = new Uint8Array(rec.analyser.frequencyBinCount);
      const tickWave = () => {
        if (rec.status !== 'recording' && rec.status !== 'paused') return;
        if (rec.status === 'recording' && rec.analyser) {
          rec.analyser.getByteFrequencyData(data);
          let sum = 0;
          const bins = Math.min(24, data.length);
          for (let i = 0; i < bins; i++) sum += data[i];
          const avg = bins > 0 ? sum / bins : 0;
          const pct = Math.max(14, Math.min(100, Math.round((avg / 145) * 100)));
          rec.levels.shift();
          rec.levels.push(pct);
          syncRecorderUiDom();
        }
        rec.rafId = requestAnimationFrame(tickWave);
      };
      rec.rafId = requestAnimationFrame(tickWave);
    }
  }

  async function startVoiceRecording(container) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      notifyToast('⚠️ อุปกรณ์/เบราว์เซอร์นี้ไม่รองรับการอัดเสียงไมโครโฟน — สามารถแนบไฟล์เสียงแทนได้');
      return;
    }
    stopActiveVoicePlayback();
    cleanupVoiceRecorder();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      const mime = pickRecorderMimeType();
      const opts = { audioBitsPerSecond: 28000 };
      if (mime) opts.mimeType = mime;
      let recorder;
      try {
        recorder = new MediaRecorder(stream, opts);
      } catch (_) {
        recorder = new MediaRecorder(stream);
      }

      const rec = STATE.rec;
      rec.stream = stream;
      rec.recorder = recorder;
      rec.chunks = [];
      rec.accumulatedMs = 0;
      rec.startedSegmentAt = Date.now();
      rec.elapsedSec = 0;
      rec.audioMime = recorder.mimeType || mime || 'audio/webm';
      rec.pendingAction = 'preview';
      rec.levels = new Array(20).fill(20);
      rec.status = 'recording';

      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) {
          rec.audioCtx = new Ctx();
          const src = rec.audioCtx.createMediaStreamSource(stream);
          rec.analyser = rec.audioCtx.createAnalyser();
          rec.analyser.fftSize = 64;
          src.connect(rec.analyser);
        }
      } catch (_) {}

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) rec.chunks.push(ev.data);
      };

      recorder.onstop = () => {
        const action = rec.pendingAction;
        const chunks = rec.chunks.slice();
        const usedMime = rec.audioMime || recorder.mimeType || 'audio/webm';
        const durSec = Math.max(0.5, Math.round((rec.elapsedSec || (rec.accumulatedMs / 1000) || 1) * 10) / 10);

        if (rec.rafId) { try { cancelAnimationFrame(rec.rafId); } catch (_) {} rec.rafId = 0; }
        if (rec.timerId) { clearInterval(rec.timerId); rec.timerId = 0; }
        if (rec.stream) { try { rec.stream.getTracks().forEach(t => t.stop()); } catch (_) {} rec.stream = null; }
        if (rec.audioCtx) { try { rec.audioCtx.close(); } catch (_) {} rec.audioCtx = null; rec.analyser = null; }
        rec.recorder = null;
        rec.chunks = [];

        if (action === 'discard' || chunks.length === 0) {
          rec.status = 'idle';
          if (STATE.activeTab === 'broadcast' && container) renderBroadcastTab(container);
          return;
        }

        const blob = new Blob(chunks, { type: usedMime });
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          if (dataUrl.length > 1180000) {
            notifyToast('⚠️ ไฟล์เสียงยาว/ใหญ่เกินกำหนด กรุณาอัดให้สั้นลง (~30 วินาที)');
            rec.status = 'idle';
            if (STATE.activeTab === 'broadcast' && container) renderBroadcastTab(container);
            return;
          }
          rec.audioDataUrl = dataUrl;
          rec.audioDurationSec = durSec;
          rec.audioMime = usedMime;
          rec.status = 'recorded';
          if (action === 'send') {
            submitBroadcast(container);
          } else if (STATE.activeTab === 'broadcast' && container) {
            renderBroadcastTab(container);
          }
        };
        reader.onerror = () => {
          rec.status = 'idle';
          notifyToast('⚠️ ประมวลผลไฟล์เสียงไม่สำเร็จ');
          if (STATE.activeTab === 'broadcast' && container) renderBroadcastTab(container);
        };
        reader.readAsDataURL(blob);
      };

      recorder.start(250);
      renderBroadcastTab(container);
      startRecorderMeterAndTimer(container);
    } catch (err) {
      cleanupVoiceRecorder();
      notifyToast('⚠️ เปิดไมโครโฟนไม่สำเร็จ: ' + (err?.message || 'กรุณาอนุญาตการใช้ไมโครโฟนในเบราว์เซอร์'));
    }
  }

  function togglePauseVoiceRecording(container) {
    const rec = STATE.rec;
    if (!rec.recorder) return;
    if (rec.status === 'recording' && rec.recorder.state === 'recording') {
      rec.accumulatedMs += (Date.now() - rec.startedSegmentAt);
      rec.elapsedSec = Math.min(30, rec.accumulatedMs / 1000);
      rec.status = 'paused';
      try { rec.recorder.pause(); } catch (_) {}
      renderBroadcastTab(container);
    } else if (rec.status === 'paused' && rec.recorder.state === 'paused') {
      rec.startedSegmentAt = Date.now();
      rec.status = 'recording';
      try { rec.recorder.resume(); } catch (_) {}
      renderBroadcastTab(container);
      startRecorderMeterAndTimer(container);
    }
  }

  function stopVoiceRecordingForPreview(container) {
    const rec = STATE.rec;
    if (rec.recorder && rec.recorder.state !== 'inactive') {
      if (rec.status === 'recording') {
        rec.accumulatedMs += (Date.now() - rec.startedSegmentAt);
        rec.elapsedSec = Math.min(30, rec.accumulatedMs / 1000);
      }
      rec.pendingAction = 'preview';
      try { rec.recorder.stop(); } catch (_) {}
    }
  }

  function stopVoiceRecordingAndSend(container) {
    const rec = STATE.rec;
    if (rec.recorder && rec.recorder.state !== 'inactive') {
      if (rec.status === 'recording') {
        rec.accumulatedMs += (Date.now() - rec.startedSegmentAt);
        rec.elapsedSec = Math.min(30, rec.accumulatedMs / 1000);
      }
      rec.pendingAction = 'send';
      try { rec.recorder.stop(); } catch (_) {}
    } else {
      submitBroadcast(container);
    }
  }

  function discardVoiceRecording(container) {
    stopActiveVoicePlayback();
    cleanupVoiceRecorder();
    if (container && STATE.activeTab === 'broadcast') renderBroadcastTab(container);
  }

  async function submitBroadcast(container) {
    const f = STATE.broadcastForm;
    const rec = STATE.rec;
    const msg = String(f.message || '').trim();
    const audioDataUrl = rec.status === 'recorded' ? String(rec.audioDataUrl || '') : '';
    if (!msg && !audioDataUrl) {
      notifyToast('⚠️ กรุณาพิมพ์ข้อความประกาศหรืออัดเสียงอย่างน้อย 1 อย่าง');
      return;
    }
    const sendBtn = container?.querySelector('#sm-bc-send-btn');
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = '⏳ กำลังส่งประกาศ...';
    }
    try {
      const created = await apiFetch('/api/stock-money/broadcast/create', {
        method: 'POST',
        body: {
          serverKey: f.serverKey || 'all',
          wantZenyText: String(f.wantZenyText || '').trim(),
          rateText: String(f.rateText || '').trim(),
          message: msg,
          ttlMinutes: Number(f.ttlMinutes || 180) || 180,
          audioDataUrl,
          audioDurationSec: audioDataUrl ? Number(rec.audioDurationSec || 0) : 0
        }
      });
      const createdBid = created?.broadcast?.broadcastId || created?.broadcastId || '';
      if (createdBid) persistPlayedBroadcastId(createdBid);
      notifyToast('📢 ส่งประกาศรับเอมไปยังเครื่องทั้งหมดเรียบร้อยแล้ว!');
      cleanupVoiceRecorder();
      STATE.broadcastForm.message = '';
      STATE.broadcastListData = await apiFetch('/api/stock-money/broadcast/list');
      if (container && STATE.activeTab === 'broadcast') renderBroadcastTab(container);
      pollNotifyBadge();
    } catch (e) {
      notifyToast('⚠️ ส่งประกาศไม่สำเร็จ: ' + e.message);
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = '📢 ส่งประกาศรับเอมทันที';
      }
    }
  }

  function renderBroadcastTab(container) {
    const f = STATE.broadcastForm;
    const rec = STATE.rec;
    const listData = STATE.broadcastListData || {};
    const activeBroadcasts = Array.isArray(listData.activeBroadcasts) ? listData.activeBroadcasts : [];
    const myBroadcasts = Array.isArray(listData.myBroadcasts) ? listData.myBroadcasts : [];

    let recBodyHtml = '';
    if (rec.status === 'idle') {
      recBodyHtml = `
        <div class="sm-rec-bar">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <div>
              <div style="font-size:13px;font-weight:800;color:#bae6fd;">🎙️ แนบเสียงพูดในประกาศ</div>
              <div class="sm-muted">กดปุ่ม "กดอัดเสียง" 1 ครั้งเพื่ออัด · สามารถกดพัก · ฟังซ้ำ · หรือกดส่งได้เลย (สูงสุด 30 วิ)</div>
            </div>
            <div class="sm-rec-controls">
              <button type="button" class="sm-btn sky" id="sm-rec-start-btn">🎙️ กดอัดเสียง</button>
              <button type="button" class="sm-btn ghost sm" id="sm-rec-upload-btn">📁 แนบไฟล์เสียง</button>
              <input type="file" accept="audio/*" id="sm-rec-file-inp" style="display:none;">
            </div>
          </div>
        </div>
      `;
    } else if (rec.status === 'recording' || rec.status === 'paused') {
      const isPaused = rec.status === 'paused';
      recBodyHtml = `
        <div class="sm-rec-bar ${isPaused ? 'is-paused' : 'is-recording'}">
          <div class="sm-rec-live-row">
            <span class="sm-rec-dot ${isPaused ? 'is-paused' : ''}"></span>
            <span style="font-size:12.5px;font-weight:800;color:${isPaused ? '#fde68a' : '#fecaca'};">
              ${isPaused ? '⏸️ พักการอัดเสียงอยู่' : '🔴 กำลังอัดเสียงพูด...'}
            </span>
            <span class="sm-rec-timer" id="sm-rec-timer-el">${fmtSecDuration(rec.elapsedSec)} / 0:30</span>
            <div class="sm-wave-bars" id="sm-rec-live-wave" style="min-width:120px;">
              ${rec.levels.map(h => `<div class="sm-wave-bar ${isPaused ? '' : 'is-active'}" style="height:${h}%;"></div>`).join('')}
            </div>
          </div>
          <div class="sm-rec-controls">
            <button type="button" class="sm-btn gold sm" id="sm-rec-pause-btn">${isPaused ? '▶️ อัดต่อ' : '⏸️ พัก'}</button>
            <button type="button" class="sm-btn sky sm" id="sm-rec-stop-btn">⏹️ หยุดเพื่อฟัง</button>
            <button type="button" class="sm-btn danger sm" id="sm-rec-discard-btn">🗑️ ยกเลิก</button>
            <button type="button" class="sm-btn green sm" id="sm-rec-send-now-btn" style="margin-left:auto;">📤 หยุด &amp; ส่งประกาศเลย</button>
          </div>
        </div>
      `;
    } else if (rec.status === 'recorded') {
      recBodyHtml = `
        <div class="sm-rec-bar is-recorded">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span style="font-size:12.5px;font-weight:800;color:#6ee7b7;">✅ อัดเสียงพร้อมส่งแล้ว (${fmtSecDuration(rec.audioDurationSec)})</span>
            <button type="button" class="sm-btn danger sm" id="sm-rec-discard-btn">🗑️ ลบ / อัดใหม่</button>
          </div>
          ${renderVoicePlayerHtml('rec:preview', rec.audioDurationSec, false, 'กดฟังตัวอย่าง')}
        </div>
      `;
    }

    let html = `
      <div class="sm-card">
        <div class="sm-card-header">
          <div>
            <div class="sm-card-title">📢 ส่งประกาศหารับเอม (เด้งแจ้งเตือนพร้อมเสียงที่ปุ่มฝากขายเอมทุกเครื่อง)</div>
            <div class="sm-muted">ประกาศจะเด้งแจ้งเตือนตำแหน่งเดียวกับสลิป เพื่อให้ผู้ฝากขายเห็นเรท กดฝากขาย และฟังเสียงประกาศได้ทันที</div>
          </div>
        </div>

        <div class="sm-broadcast-form-grid">
          <div>
            <label class="sm-muted" style="display:block;margin-bottom:4px;">เซิร์ฟเวอร์ที่รับ</label>
            <select class="sm-select" id="sm-bc-server" style="width:100%;">
              <option value="all" ${f.serverKey === 'all' ? 'selected' : ''}>🌐 ทุกเซิร์ฟเวอร์</option>
              <option value="moonlight" ${f.serverKey === 'moonlight' ? 'selected' : ''}>S1 · Moonlight</option>
              <option value="stardust" ${f.serverKey === 'stardust' ? 'selected' : ''}>S2 · Stardust</option>
              <option value="nightfall" ${f.serverKey === 'nightfall' ? 'selected' : ''}>S3 · Nightfall</option>
              <option value="sunflare" ${f.serverKey === 'sunflare' ? 'selected' : ''}>S4 · Sunflare</option>
            </select>
          </div>
          <div>
            <label class="sm-muted" style="display:block;margin-bottom:4px;">จำนวนที่ต้องการรับ</label>
            <input type="text" class="sm-input" id="sm-bc-want" maxlength="48" placeholder="เช่น 50M+ / เหมาหมด" value="${esc(f.wantZenyText)}" style="width:100%;">
          </div>
          <div>
            <label class="sm-muted" style="display:block;margin-bottom:4px;">เรทราคารับ (ไม่บังคับ)</label>
            <input type="text" class="sm-input" id="sm-bc-rate" maxlength="48" placeholder="เช่น 180 / 1M" value="${esc(f.rateText)}" style="width:100%;">
          </div>
          <div>
            <label class="sm-muted" style="display:block;margin-bottom:4px;">ระยะเวลาประกาศอยู่</label>
            <select class="sm-select" id="sm-bc-ttl" style="width:100%;">
              <option value="60" ${String(f.ttlMinutes) === '60' ? 'selected' : ''}>1 ชั่วโมง</option>
              <option value="180" ${String(f.ttlMinutes) === '180' ? 'selected' : ''}>3 ชั่วโมง</option>
              <option value="360" ${String(f.ttlMinutes) === '360' ? 'selected' : ''}>6 ชั่วโมง</option>
              <option value="720" ${String(f.ttlMinutes) === '720' ? 'selected' : ''}>12 ชั่วโมง</option>
              <option value="1440" ${String(f.ttlMinutes) === '1440' ? 'selected' : ''}>24 ชั่วโมง</option>
            </select>
          </div>
        </div>

        <div style="margin-top:10px;">
          <label class="sm-muted" style="display:block;margin-bottom:4px;">ข้อความประกาศรับเอม</label>
          <textarea class="sm-input" id="sm-bc-msg" rows="2" maxlength="400" placeholder="เช่น ด่วน! ต้องการรับเอม Nightfall 50M โอนไวภายใน 2 นาที หรือฝากตัวไว้ได้เลยครับ" style="width:100%;resize:vertical;">${esc(f.message)}</textarea>
        </div>

        <div style="margin-top:10px;">${recBodyHtml}</div>

        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:12px;">
          <button type="button" class="sm-btn gold" id="sm-bc-send-btn">📢 ส่งประกาศรับเอมทันที</button>
        </div>
      </div>

      <div class="sm-card">
        <div class="sm-card-header">
          <div class="sm-card-title">📋 ประกาศรับเอมที่กำลังออนไลน์อยู่ (${activeBroadcasts.length} รายการ)</div>
          <button type="button" class="sm-btn ghost sm" id="sm-bc-refresh-btn">🔄 รีเฟรช</button>
        </div>
        ${activeBroadcasts.length === 0 && myBroadcasts.length === 0 ? '<div class="sm-empty" style="padding:24px;">ยังไม่มีประกาศรับเอมในขณะนี้</div>' : `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${(myBroadcasts.length > 0 ? myBroadcasts : activeBroadcasts).map(b => `
              <div class="sm-broadcast-card">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <b style="color:#fde68a;">🏪 ${esc(b.merchantUsername)}</b>
                    <span class="sm-pill sky">${esc(b.serverName)}</span>
                    ${b.wantZenyText ? `<span class="sm-pill warn">รับ ${esc(b.wantZenyText)}</span>` : ''}
                    ${b.rateText ? `<span class="sm-pill online">เรท ${esc(b.rateText)}</span>` : ''}
                    ${(b.status === 'active' || b.status === undefined) && !b.isExpired ? '<span class="sm-pill online">🟢 กำลังประกาศ</span>' : '<span class="sm-pill off">หมดอายุ</span>'}
                  </div>
                  <div style="display:flex;align-items:center;gap:8px;">
                    <span class="sm-muted">${fmtTime(b.createdAt)}</span>
                    ${(myBroadcasts.length > 0 || b.isMine) ? `<button type="button" class="sm-btn danger sm" data-sm-bc-del="${esc(b.broadcastId)}">🗑️ ปิดประกาศ</button>` : ''}
                  </div>
                </div>
                ${b.message ? `<div style="font-size:12.5px;color:#f1f5f9;">${esc(b.message)}</div>` : ''}
                ${b.hasAudio ? renderVoicePlayerHtml('bclist:' + b.broadcastId, b.audioDurationSec, false) : ''}
              </div>
            `).join('')}
          </div>
        `}
      </div>
    `;

    container.innerHTML = html;

    const srvEl = container.querySelector('#sm-bc-server');
    const wantEl = container.querySelector('#sm-bc-want');
    const rateEl = container.querySelector('#sm-bc-rate');
    const ttlEl = container.querySelector('#sm-bc-ttl');
    const msgEl = container.querySelector('#sm-bc-msg');
    if (srvEl) srvEl.onchange = () => { STATE.broadcastForm.serverKey = srvEl.value; };
    if (wantEl) wantEl.oninput = () => { STATE.broadcastForm.wantZenyText = wantEl.value; };
    if (rateEl) rateEl.oninput = () => { STATE.broadcastForm.rateText = rateEl.value; };
    if (ttlEl) ttlEl.onchange = () => { STATE.broadcastForm.ttlMinutes = ttlEl.value; };
    if (msgEl) msgEl.oninput = () => { STATE.broadcastForm.message = msgEl.value; };

    const startBtn = container.querySelector('#sm-rec-start-btn');
    if (startBtn) startBtn.onclick = () => startVoiceRecording(container);
    const pauseBtn = container.querySelector('#sm-rec-pause-btn');
    if (pauseBtn) pauseBtn.onclick = () => togglePauseVoiceRecording(container);
    const stopBtn = container.querySelector('#sm-rec-stop-btn');
    if (stopBtn) stopBtn.onclick = () => stopVoiceRecordingForPreview(container);
    const discardBtn = container.querySelector('#sm-rec-discard-btn');
    if (discardBtn) discardBtn.onclick = () => discardVoiceRecording(container);
    const sendNowBtn = container.querySelector('#sm-rec-send-now-btn');
    if (sendNowBtn) sendNowBtn.onclick = () => stopVoiceRecordingAndSend(container);

    const uploadBtn = container.querySelector('#sm-rec-upload-btn');
    const fileInp = container.querySelector('#sm-rec-file-inp');
    if (uploadBtn && fileInp) {
      uploadBtn.onclick = () => fileInp.click();
      fileInp.onchange = () => {
        const file = fileInp.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          if (dataUrl.length > 1180000) {
            notifyToast('⚠️ ไฟล์เสียงใหญ่เกินกำหนด (~850KB)');
            return;
          }
          STATE.rec.status = 'recorded';
          STATE.rec.audioDataUrl = dataUrl;
          STATE.rec.audioDurationSec = 0;
          STATE.rec.audioMime = file.type || 'audio/webm';
          const probe = new Audio(dataUrl);
          probe.addEventListener('loadedmetadata', () => {
            if (Number.isFinite(probe.duration) && probe.duration > 0) {
              STATE.rec.audioDurationSec = Math.round(probe.duration * 10) / 10;
              if (STATE.activeTab === 'broadcast') renderBroadcastTab(container);
            }
          });
          renderBroadcastTab(container);
        };
        reader.readAsDataURL(file);
      };
    }

    const previewVp = container.querySelector('[data-sm-voice-key="rec:preview"] .sm-voice-play-btn');
    if (previewVp) {
      previewVp.onclick = () => playVoiceDataUrl('rec:preview', STATE.rec.audioDataUrl);
    }

    const sendBtn = container.querySelector('#sm-bc-send-btn');
    if (sendBtn) sendBtn.onclick = () => {
      if (STATE.rec.status === 'recording' || STATE.rec.status === 'paused') {
        stopVoiceRecordingAndSend(container);
      } else {
        submitBroadcast(container);
      }
    };

    const refBtn = container.querySelector('#sm-bc-refresh-btn');
    if (refBtn) refBtn.onclick = () => activateTab('broadcast');

    container.querySelectorAll('[data-sm-bc-del]').forEach(btn => {
      btn.onclick = async () => {
        const bid = btn.getAttribute('data-sm-bc-del');
        btn.disabled = true;
        try {
          await apiFetch('/api/stock-money/broadcast/delete', { method: 'POST', body: { broadcastId: bid } });
          notifyToast('🗑️ ปิดประกาศรับเอมเรียบร้อยแล้ว');
          STATE.broadcastListData = await apiFetch('/api/stock-money/broadcast/list');
          renderBroadcastTab(container);
          pollNotifyBadge();
        } catch (e) {
          notifyToast('⚠️ ปิดประกาศไม่สำเร็จ: ' + e.message);
          btn.disabled = false;
        }
      };
    });

    container.querySelectorAll('[data-sm-voice-key^="bclist:"]').forEach(vp => {
      const k = vp.getAttribute('data-sm-voice-key') || '';
      const bid = k.slice('bclist:'.length);
      const pbtn = vp.querySelector('.sm-voice-play-btn');
      if (bid && pbtn) {
        pbtn.onclick = async () => {
          if (STATE.activeAudioEl && STATE.activeAudioKey === k && !STATE.activeAudioEl.paused) {
            stopActiveVoicePlayback();
            return;
          }
          const cached = await ensureBroadcastAudio(bid);
          if (!cached || !cached.audioDataUrl) {
            notifyToast('⚠️ ไม่พบไฟล์เสียงของประกาศนี้');
            return;
          }
          await playVoiceDataUrl(k, cached.audioDataUrl);
        };
      }
    });
  }

  // ==================== GLOBAL PASTE HANDLER (Ctrl+V FOR QR / SLIPS) ====================
  document.addEventListener('paste', async (e) => {
    if (!STATE.open) return;
    let target = STATE.pasteTarget;
    if (!target && STATE.activeTab === 'settle' && STATE.unsettledData?.consignors?.length === 1) {
      target = { type: 'slip', consignorKey: STATE.unsettledData.consignors[0].consignorUsernameNorm };
    }
    if (!target) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.kind === 'file' && String(item.type || '').startsWith('image/')) {
        const file = item.getAsFile();
        if (!file) continue;
        e.preventDefault();
        try {
          const body = document.getElementById('sm-modal-body');
          if (target.type === 'qr' && STATE.activeTab === 'bank_qr') {
            const dataUrl = await compressImageFileToDataUrl(file);
            STATE.qrDraftDataUrl = dataUrl;
            if (body) renderBankQrTab(body);
            notifyToast('📋 วางรูป QR จากคลิปบอร์ดแล้ว — กดปุ่มบันทึกเพื่อยืนยัน');
          } else if (target.type === 'slip' && STATE.activeTab === 'settle') {
            const key = target.consignorKey;
            if (key && body) {
              await handleSlipFileSelected(key, file, body, true);
            }
          }
        } catch (err) {
          notifyToast('⚠️ ' + err.message);
        }
        break;
      }
    }
  });

  // ==================== BOOTSTRAP DOM ====================
  function mount() {
    const dockWrap = document.getElementById('sm-dock-btn-wrap');
    const dockBtn = document.getElementById('stock-money-dock-btn');
    const dockBcBtn = document.getElementById('sm-dock-broadcast-btn');
    const modal = document.getElementById('stock-money-modal');
    const closeBtn = document.getElementById('sm-modal-close-btn');
    const refreshBtn = document.getElementById('sm-modal-refresh-btn');
    const lightbox = document.getElementById('stock-money-lightbox');
    const submodal = document.getElementById('sm-submodal');

    if (dockWrap) {
      dockWrap.addEventListener('mouseenter', () => openDockServerFlyout());
      dockWrap.addEventListener('mouseleave', () => closeDockServerFlyout(false));
    }
    if (dockBtn) dockBtn.onclick = () => openModal();
    if (dockBcBtn) dockBcBtn.onclick = () => openModal('broadcast');
    if (closeBtn) closeBtn.onclick = closeModal;
    if (refreshBtn) refreshBtn.onclick = () => activateTab(STATE.activeTab, { forceRefresh: true });
    function bindBackdropClickClose(overlayEl, onClose, allowCloseCheck) {
      if (!overlayEl) return;
      let downOnOverlay = false;
      let downX = 0;
      let downY = 0;
      const onDown = (e) => {
        downOnOverlay = (e.target === overlayEl);
        downX = Number(e.clientX) || 0;
        downY = Number(e.clientY) || 0;
      };
      overlayEl.addEventListener('pointerdown', onDown);
      overlayEl.addEventListener('mousedown', onDown);
      overlayEl.addEventListener('click', (e) => {
        const startedOnOverlay = downOnOverlay;
        const dist = Math.hypot((Number(e.clientX) || 0) - downX, (Number(e.clientY) || 0) - downY);
        downOnOverlay = false;
        if (typeof allowCloseCheck === 'function' && allowCloseCheck(e, startedOnOverlay, dist)) {
          onClose(e);
        } else if (!allowCloseCheck && e.target === overlayEl && startedOnOverlay && dist <= 6) {
          onClose(e);
        }
      });
    }

    bindBackdropClickClose(modal, closeModal);
    bindBackdropClickClose(lightbox, closeLightbox, (e, startedOnOverlay, dist) => (
      e.target.id === 'sm-lb-close' || (e.target === lightbox && startedOnOverlay && dist <= 6)
    ));
    bindBackdropClickClose(submodal, closeSubModal, (e, startedOnOverlay, dist) => (
      e.target === submodal && startedOnOverlay && dist <= 6 && !(STATE.activeTrade && STATE.activeTrade.status === 'running')
    ));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (lightbox && lightbox.classList.contains('is-open')) return closeLightbox();
        if (submodal && submodal.classList.contains('is-open')) return closeSubModal();
        if (STATE.open) closeModal();
      }
    });

    pollNotifyBadge();
    STATE.badgePollTimer = setInterval(pollNotifyBadge, 10000);
    window.openStockMoneyModal = openModal;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
