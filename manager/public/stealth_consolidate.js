// manager/public/stealth_consolidate.js — UI for "🛡️ Newรวมเงิน (Beta)" Stealth Market Consolidation
(function initStealthConsolidateUI() {
  'use strict';

  const UI = {
    mounted: false,
    state: null,
    pollTimer: null,
    dirtyForm: false,
    saving: false,
    pickerOpen: false,
    pickerQuery: '',
    pickerServer: 'all',
    pickerMode: 'all', // all | online | selected
    senderQuery: '',
    overviewTab: 'receivers' // receivers | decoys | transfers
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtNum(n) {
    return Math.floor(Number(n || 0)).toLocaleString('en-US');
  }

  function fmtClock(ms) {
    if (!ms) return '';
    try {
      return new Date(Number(ms)).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch (_) { return ''; }
  }

  function fmtCountdown(targetMs) {
    const leftSec = Math.ceil((Number(targetMs || 0) - Date.now()) / 1000);
    if (leftSec <= 0) return 'กำลังดำเนินการ...';
    const m = Math.floor(leftSec / 60);
    const s = leftSec % 60;
    return m > 0 ? `อีก ${m}น. ${s}วิ` : `อีก ${s}วิ`;
  }

  function toast(msg) {
    if (typeof window.showToast === 'function') {
      try { window.showToast(msg); return; } catch (_) {}
    }
    console.log('[StealthConsolidate]', msg);
  }

  async function api(path, body = null) {
    const init = {
      method: body !== null ? 'POST' : 'GET',
      headers: { Accept: 'application/json' }
    };
    if (body !== null) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const resp = await fetch('/api/stealth-consolidate' + path, init);
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || data.success === false) {
      throw new Error(data.error || `HTTP ${resp.status}`);
    }
    return data;
  }

  function isTabVisible() {
    const pane = document.getElementById('stealth-zeny-pane');
    return Boolean(pane && pane.classList.contains('active'));
  }

  function updateTabBadge(st) {
    const badge = document.getElementById('tab-badge-stealth-zeny');
    if (!badge || !st) return;
    const running = Number(st.runningCyclesCount || 0);
    const qLen = Array.isArray(st.queue) ? st.queue.length : 0;
    const startedSenders = Number(st.startedSendersCount || 0);
    const reqBot = st.config?.requireStartBot !== false;
    if (running > 0) {
      badge.textContent = `🟢 ${running}${qLen ? '+' + qLen : ''}`;
      badge.style.background = 'rgba(16,185,129,0.32)';
      badge.style.color = '#a7f3d0';
    } else if (st.config?.enabled) {
      if (reqBot && startedSenders === 0) {
        badge.textContent = 'รอ Bot';
        badge.style.background = 'rgba(245,158,11,0.24)';
        badge.style.color = '#fde68a';
      } else {
        badge.textContent = 'AUTO';
        badge.style.background = 'rgba(16,185,129,0.26)';
        badge.style.color = '#6ee7b7';
      }
    } else {
      badge.textContent = 'Beta';
      badge.style.background = 'rgba(16,185,129,0.22)';
      badge.style.color = '#6ee7b7';
    }
  }

  async function toggleReceiverProfile(profileId, forceState = null) {
    const cur = new Set(UI.state?.config?.receiverProfileIds || []);
    const willSelect = forceState !== null ? Boolean(forceState) : !cur.has(profileId);
    if (willSelect) cur.add(profileId);
    else cur.delete(profileId);
    try {
      const res = await api('/config', { receiverProfileIds: Array.from(cur) });
      UI.state = res.state;
      renderDynamicState();
      if (UI.pickerOpen) renderPickerModalList();
    } catch (e) {
      toast('⚠️ ' + e.message);
    }
  }

  async function clearAllReceivers() {
    const count = (UI.state?.config?.receiverProfileIds || []).length;
    if (count === 0) return;
    try {
      const res = await api('/config', { receiverProfileIds: [] });
      UI.state = res.state;
      renderDynamicState();
      if (UI.pickerOpen) renderPickerModalList();
      toast('🧹 ล้างรายชื่อตัวรับเงินทั้งหมดแล้ว');
    } catch (e) {
      toast('⚠️ ' + e.message);
    }
  }

  function openReceiverPicker() {
    UI.pickerOpen = true;
    const modal = document.getElementById('sz-picker-modal');
    if (modal) {
      modal.classList.add('is-open');
      renderPickerModalList();
      const inp = document.getElementById('sz-picker-search');
      if (inp) setTimeout(() => inp.focus(), 40);
    }
  }

  function closeReceiverPicker() {
    UI.pickerOpen = false;
    const modal = document.getElementById('sz-picker-modal');
    if (modal) modal.classList.remove('is-open');
  }

  function mountShell() {
    const pane = document.getElementById('stealth-zeny-pane');
    if (!pane || UI.mounted) return;
    UI.mounted = true;

    pane.innerHTML = `
      <div class="sz-wrap">
        <!-- HERO CONTROL BAR -->
        <div class="sz-hero">
          <div class="sz-hero-top">
            <div style="min-width:0;flex:1;">
              <div class="sz-title-row">
                <span style="font-size:22px;">🛡️</span>
                <h2 class="sz-title">Newรวมเงิน (Beta) — ระบบทยอยโยกเงินเนียนผ่านตลาดกลาง</h2>
                <span id="sz-engine-pill" class="sz-status-pill">⏸️ ปิดระบบอยู่</span>
              </div>
              <p class="sz-subtitle">
                เปิดค้างไว้ได้เลย ระบบจะ<b>ทำงานออโต้อัตโนมัติทันทีที่กด Start Bot</b> จนกว่าจะกดปิด · เลือกตัวรับเงินจากปุ่มด้านบนได้ทันที · หากช่องตลาดตัวรับเต็ม ระบบจะ<b>ยกเลิกของเก่าทิ้งให้ก่อนลงขายอัตโนมัติ</b>
              </p>
            </div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:7px;">
              <div class="sz-actions">
                <button type="button" class="sz-btn green" id="sz-btn-start">🚀 เปิดระบบออโต้ (ค้างไว้จนกว่าจะปิด)</button>
                <button type="button" class="sz-btn danger" id="sz-btn-stop" style="display:none;">⏹️ ปิดระบบออโต้ &amp; ล้างคิว</button>
                <button type="button" class="sz-btn royal" id="sz-btn-pick-receiver">👑 + เลือกตัวรับเงิน <span id="sz-btn-pick-count" class="sz-btn-count">0</span></button>
                <button type="button" class="sz-btn gold" id="sz-btn-queue-all">➕ ดึงตัวที่ครบเงื่อนไขเข้าคิวทันที</button>
                <button type="button" class="sz-btn ghost" id="sz-btn-refresh">🔄 รีเฟรช</button>
              </div>
              <label id="sz-burst-toggle-wrap" title="เปิดโหมดดึงเงินทันทีเมื่อเงินถึงเกณฑ์ (ไม่ต้องรอคูลดาวน์ ไม่ต้องซื้อสุ่ม ไม่ต้องรอ Start Bot)" style="display:inline-flex;align-items:center;gap:7px;padding:4px 11px;border-radius:8px;background:rgba(245,158,11,0.10);border:1px solid rgba(245,158,11,0.38);cursor:pointer;font-size:11.5px;font-weight:700;color:#fde68a;user-select:none;">
                <input type="checkbox" id="sz-cfg-burst-mode" style="accent-color:#f59e0b;width:14px;height:14px;cursor:pointer;">
                <span>⚡ โหมด Burst (ดึงรวดเดียว ไม่ต้องเนียน · ไม่ซื้อสุ่ม · ไม่รอคูลดาวน์/Start Bot)</span>
              </label>
            </div>
          </div>

          <!-- SELECTED RECEIVERS LIST AT TOP -->
          <div class="sz-top-rec-panel" id="sz-top-rec-panel">
            <div class="sz-top-rec-head">
              <div class="sz-top-rec-title">
                <span>👑 รายชื่อตัวรับเงินที่เลือก</span>
                <span id="sz-rec-count-pill" class="sz-pill green">เลือกแล้ว 0 ตัว</span>
                <span class="sz-pill sky">🗑️ ช่องเต็มจะยกเลิกของเก่าให้อัตโนมัติ</span>
                <span id="sz-startbot-gate-pill" class="sz-pill gold">🤖 เริ่มทำงานเมื่อกด Start Bot</span>
              </div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                <button type="button" class="sz-btn royal sm" id="sz-btn-add-rec-inline">➕ เพิ่ม / จัดการตัวรับเงิน</button>
                <button type="button" class="sz-btn ghost sm" id="sz-btn-clear-recs" style="display:none;">🧹 ล้างทั้งหมด</button>
              </div>
            </div>
            <div id="sz-selected-receivers-list" class="sz-top-rec-list">
              <div class="sz-muted">กำลังโหลดรายชื่อตัวรับเงิน...</div>
            </div>
          </div>
        </div>

        <!-- KPI STRIP -->
        <div class="sz-kpi-grid" id="sz-kpi-grid"></div>

        <!-- OVERVIEW SUMMARY CARD: NET RECEIVED · TOTAL TAX · RANDOM DECOY PURCHASES -->
        <div class="sz-card sz-overview-card" id="sz-overview-card">
          <div class="sz-card-head">
            <div>
              <div class="sz-card-title">📊 ภาพรวมสรุปยอด — เงินที่ได้สุทธิ · ภาษีที่เสียทั้งหมด · ของที่ซื้อแบบสุ่ม</div>
              <div class="sz-muted">สรุปยอดจริงสะสมทั้งหมดแบบเรียลไทม์ พร้อมสัดส่วนภาษี ต้นทุนซื้อสุ่ม และยอดรับสุทธิแยกตามตัวรับเงิน</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
              <div class="sz-ov-tabs" id="sz-ov-tabs">
                <button type="button" class="sz-filter-chip is-active" data-sz-ovtab="receivers">👑 สรุปแยกตัวรับ</button>
                <button type="button" class="sz-filter-chip" data-sz-ovtab="decoys">🎭 ของที่ซื้อแบบสุ่ม <span id="sz-ov-decoy-cnt">(0)</span></button>
                <button type="button" class="sz-filter-chip" data-sz-ovtab="transfers">⚔️ ประวัติโอนอาวุธ <span id="sz-ov-tr-cnt">(0)</span></button>
              </div>
              <button type="button" class="sz-btn ghost sm" id="sz-btn-reset-stats" title="รีเซ็ตตัวเลขยอดสะสมทั้งหมดกลับเป็น 0">🔄 รีเซ็ตยอดสะสม</button>
            </div>
          </div>
          <div id="sz-overview-bar"></div>
          <div id="sz-overview-body" style="margin-top:10px;"></div>
        </div>

        <!-- 2-COLUMN WORKSPACE -->
        <div class="sz-main-grid">
          <!-- LEFT COLUMN: SENDERS TABLE -->
          <div class="sz-col">
            <div class="sz-card">
              <div class="sz-card-head">
                <div>
                  <div class="sz-card-title">🚜 รายชื่อ "ตัวเด็ก" (Senders) &amp; ความคืบหน้าสู่เงื่อนไข</div>
                  <div class="sz-muted">ตัวละครที่ไม่ได้อยู่ในรายชื่อตัวรับด้านบน จะทยอยโยกเงินเข้าตัวรับในเซิร์ฟเดียวกันให้อัตโนมัติเมื่อกด Start Bot และเงินครบเงื่อนไข</div>
                </div>
                <div id="sz-senders-summary-pills" style="display:flex;gap:5px;flex-wrap:wrap;"></div>
              </div>
              <div class="sz-search-row">
                <input type="text" class="sz-input sz-search-inp" id="sz-sender-search" placeholder="🔍 ค้นหาชื่อตัวเด็ก / เซิร์ฟเวอร์ / ชื่อจอ...">
              </div>
              <div id="sz-senders-box"><div class="sz-muted">กำลังโหลด...</div></div>
            </div>
          </div>

          <!-- RIGHT COLUMN: SETTINGS + LIVE QUEUE / TIMELINE + LOGS -->
          <div class="sz-col">
            <div class="sz-card">
              <div class="sz-card-head">
                <div>
                  <div class="sz-card-title">⚙️ ตั้งค่าเงื่อนไข, ความเนียน &amp; กรอบเวลา</div>
                  <div class="sz-muted">ปรับแล้วกด "💾 บันทึกการตั้งค่า" ได้ตลอดเวลา (ระบบจำสถานะเปิด-ปิดอัตโนมัติ)</div>
                </div>
                <button type="button" class="sz-btn sky sm" id="sz-btn-save-cfg">💾 บันทึกการตั้งค่า</button>
              </div>

              <div class="sz-form-grid">
                <div class="sz-field">
                  <label>💰 เริ่มทยอยโยกเมื่อเงินตัวเด็กครบ (g)</label>
                  <input type="number" class="sz-input" id="sz-cfg-trigger" min="15000" step="10000" value="200000">
                </div>
                <div class="sz-field">
                  <label>🛡️ เงินที่ต้องเหลือติดตัวเด็กไว้ (g)</label>
                  <input type="number" class="sz-input" id="sz-cfg-keep" min="0" step="5000" value="30000">
                </div>
                <div class="sz-field">
                  <label>⏱️ กรอบเวลาจบรอบ (นาที: ต่ำสุด – สูงสุด, 1–30)</label>
                  <div class="sz-field-row">
                    <input type="number" class="sz-input" id="sz-cfg-dur-min" min="1" max="30" value="5">
                    <span class="sz-muted">ถึง</span>
                    <input type="number" class="sz-input" id="sz-cfg-dur-max" min="1" max="30" value="15">
                  </div>
                </div>
                <div class="sz-field">
                  <label>🎭 ซื้อสุ่มของคนอื่นเนียนๆ (ชิ้น/รอบ · ราคาไม่เกิน g)</label>
                  <div class="sz-field-row">
                    <input type="number" class="sz-input" id="sz-cfg-dec-min" min="0" max="10" value="3" style="width:60px;">
                    <span class="sz-muted">–</span>
                    <input type="number" class="sz-input" id="sz-cfg-dec-max" min="0" max="10" value="5" style="width:60px;">
                    <span class="sz-muted">≤</span>
                    <input type="number" class="sz-input" id="sz-cfg-dec-price" min="100" step="500" value="2500">
                  </div>
                </div>
                <div class="sz-field">
                  <label>👑 แบ่งกระจายไปตัวรับ (กี่ตัว/รอบ)</label>
                  <div class="sz-field-row">
                    <input type="number" class="sz-input" id="sz-cfg-rec-min" min="1" max="10" value="1">
                    <span class="sz-muted">ถึง</span>
                    <input type="number" class="sz-input" id="sz-cfg-rec-max" min="1" max="10" value="3">
                  </div>
                </div>
                <div class="sz-field">
                  <label>⚔️ จำนวนอาวุธที่ตัวรับตั้งขาย (ชิ้น/ตัวรับ · 1–3)</label>
                  <div class="sz-field-row">
                    <input type="number" class="sz-input" id="sz-cfg-wp-min" min="1" max="3" value="1">
                    <span class="sz-muted">ถึง</span>
                    <input type="number" class="sz-input" id="sz-cfg-wp-max" min="1" max="3" value="2">
                  </div>
                </div>
                <div class="sz-field">
                  <label>🗡️ งบให้ตัวรับสุ่มซื้ออาวุธตลาดมาตั้งขาย (ไม่เกิน g)</label>
                  <input type="number" class="sz-input" id="sz-cfg-wp-price" min="300" step="500" value="5000">
                </div>
                <div class="sz-field">
                  <label>⚡ คิวทำพร้อมกันสูงสุด (ตัว) · พักคูลดาวน์ (นาที)</label>
                  <div class="sz-field-row">
                    <input type="number" class="sz-input" id="sz-cfg-conc" min="1" max="6" value="2" style="width:74px;">
                    <span class="sz-muted">พัก</span>
                    <input type="number" class="sz-input" id="sz-cfg-cd" min="2" max="240" value="20">
                  </div>
                </div>
              </div>

              <div class="sz-check-list">
                <label class="sz-check-item">
                  <input type="checkbox" id="sz-cfg-require-bot" checked>
                  <span>🤖 <b>เริ่มทำงานเฉพาะเมื่อกด Start Bot แล้วเท่านั้น</b> (ตัวเด็กที่ยังไม่กด Start Bot หรือถูก Stop Bot จะไม่ถูกดึงเข้าคิว)</span>
                </label>
                <label class="sz-check-item">
                  <input type="checkbox" id="sz-cfg-cancel-full" checked>
                  <span>🗑️ <b>หากช่องวางขายตลาดของตัวรับเงินเต็ม ให้ยกเลิกของเก่าทิ้งก่อนอัตโนมัติ</b> (เลือกถอนของหมดเวลา/รายการเก่าสุดก่อน)</span>
                </label>
                <label class="sz-check-item">
                  <input type="checkbox" id="sz-cfg-highlv" checked>
                  <span>⚔️ ให้ตัวรับเน้นสุ่มซื้อ/หยิบ <b>อาวุธเลเวลสูงและราคาถูก</b> เป็นอันดับแรก (ค่า Ref สูง ดูสมเหตุสมผลเวลาตั้งราคา)</span>
                </label>
                <label class="sz-check-item">
                  <input type="checkbox" id="sz-cfg-claim" checked>
                  <span>📬 ให้ตัวรับกดรับเงินจากกล่องจดหมายอัตโนมัติหลังขายออก (หน่วงเวลาสุ่ม 18–55 วิ ทำได้จากแมพฟาร์มเลย)</span>
                </label>
                <label class="sz-check-item">
                  <input type="checkbox" id="sz-cfg-clean" checked>
                  <span>🧹 เคลียร์อาวุธที่ตัวเด็กซื้อรับมาขายร้านอัตโนมัติเมื่อกระเป๋าตัวเด็กใกล้เต็ม (เฉพาะชิ้นที่ระบบนี้ซื้อเท่านั้น)</span>
                </label>
                <label class="sz-check-item">
                  <input type="checkbox" id="sz-cfg-vault" checked>
                  <span>🏦 นับรวมและเบิกเงินจากคลังร่วมของตัวเด็กด้วย (เฉพาะ Premium · ค่าเริ่มต้น: เปิด)</span>
                </label>
              </div>

              <!-- Live Tax & Split Simulator -->
              <div class="sz-sim-box" id="sz-sim-box"></div>
            </div>

            <!-- ACTIVE CYCLES & QUEUE -->
            <div class="sz-card">
              <div class="sz-card-head">
                <div class="sz-card-title">⏳ คิวรอ &amp; ไทม์ไลน์การทยอยซื้อแบบสด</div>
                <span id="sz-queue-pill" class="sz-pill sky">กำลังทำ 0 · รอคิว 0</span>
              </div>
              <div id="sz-cycles-box"><div class="sz-muted">ยังไม่มีคิวกำลังทำงาน</div></div>
            </div>

            <!-- RECENT TRANSFERS & LOGS -->
            <div class="sz-card">
              <div class="sz-card-head">
                <div class="sz-card-title">📜 บันทึกการทำงานสด &amp; ประวัติโยกเงินผ่านตลาด</div>
                <button type="button" class="sz-btn ghost sm" id="sz-btn-clear-logs">🧹 ล้างประวัติ</button>
              </div>
              <div class="sz-log-box" id="sz-logs-box"></div>
              <div id="sz-transfers-box" style="margin-top:12px;"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- QUICK RECEIVER PICKER MODAL -->
      <div id="sz-picker-modal" class="sz-picker-backdrop" role="dialog" aria-modal="true" aria-label="เลือกตัวรับเงิน">
        <div class="sz-picker-dialog">
          <div class="sz-picker-head">
            <div>
              <div class="sz-picker-title">👑 เลือกตัวรับเงิน (Receivers)</div>
              <div class="sz-muted">กดเลือกได้ทันทีหลายตัว แยกตามเซิร์ฟเวอร์อัตโนมัติ — ตัวที่เลือกจะขึ้นไปอยู่ในรายชื่อด้านบนทันที</div>
            </div>
            <button type="button" class="sz-btn ghost sm" id="sz-picker-close">✕ ปิด</button>
          </div>
          <div class="sz-picker-controls">
            <input type="text" class="sz-input" id="sz-picker-search" placeholder="🔍 พิมพ์ชื่อตัวละคร / ชื่อจอ / เซิร์ฟเวอร์ เพื่อค้นหาทันที...">
            <div class="sz-picker-filters">
              <div id="sz-picker-srv-pills" class="sz-picker-pill-row"></div>
              <div class="sz-picker-pill-row">
                <button type="button" class="sz-filter-chip is-active" data-sz-pmode="all">ทั้งหมด</button>
                <button type="button" class="sz-filter-chip" data-sz-pmode="online">🟢 ออนไลน์</button>
                <button type="button" class="sz-filter-chip" data-sz-pmode="selected">👑 เฉพาะที่เลือกแล้ว</button>
              </div>
            </div>
          </div>
          <div id="sz-picker-list" class="sz-picker-list"></div>
          <div class="sz-picker-foot">
            <span id="sz-picker-foot-summary" class="sz-pill green">เลือกแล้ว 0 ตัว</span>
            <button type="button" class="sz-btn green" id="sz-picker-done">✅ เสร็จสิ้น</button>
          </div>
        </div>
      </div>
    `;

    // Bind static buttons
    document.getElementById('sz-btn-start').onclick = handleStart;
    document.getElementById('sz-btn-stop').onclick = handleStop;
    document.getElementById('sz-btn-pick-receiver').onclick = openReceiverPicker;
    document.getElementById('sz-btn-add-rec-inline').onclick = openReceiverPicker;
    document.getElementById('sz-btn-clear-recs').onclick = clearAllReceivers;
    document.getElementById('sz-btn-queue-all').onclick = () => handleQueueNow(null);
    document.getElementById('sz-btn-refresh').onclick = () => fetchState(true);
    document.getElementById('sz-btn-save-cfg').onclick = handleSaveConfig;
    document.getElementById('sz-btn-clear-logs').onclick = handleClearHistory;
    document.getElementById('sz-btn-reset-stats').onclick = handleResetStats;

    pane.querySelectorAll('[data-sz-ovtab]').forEach(btn => {
      btn.onclick = () => {
        UI.overviewTab = btn.getAttribute('data-sz-ovtab') || 'receivers';
        pane.querySelectorAll('[data-sz-ovtab]').forEach(b => b.classList.toggle('is-active', b === btn));
        renderOverviewPanel();
      };
    });

    // Sender search
    const senderSearch = document.getElementById('sz-sender-search');
    if (senderSearch) {
      senderSearch.addEventListener('input', () => {
        UI.senderQuery = String(senderSearch.value || '').trim().toLowerCase();
        renderSendersTable();
      });
    }

    // Picker modal controls
    const pickerModal = document.getElementById('sz-picker-modal');
    document.getElementById('sz-picker-close').onclick = closeReceiverPicker;
    document.getElementById('sz-picker-done').onclick = closeReceiverPicker;
    if (pickerModal) {
      pickerModal.addEventListener('click', (ev) => {
        if (ev.target === pickerModal) closeReceiverPicker();
      });
    }
    const pickerSearch = document.getElementById('sz-picker-search');
    if (pickerSearch) {
      pickerSearch.addEventListener('input', () => {
        UI.pickerQuery = String(pickerSearch.value || '').trim().toLowerCase();
        renderPickerModalList();
      });
    }
    pane.querySelectorAll('[data-sz-pmode]').forEach(btn => {
      btn.onclick = () => {
        UI.pickerMode = btn.getAttribute('data-sz-pmode') || 'all';
        pane.querySelectorAll('[data-sz-pmode]').forEach(b => b.classList.toggle('is-active', b === btn));
        renderPickerModalList();
      };
    });
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && UI.pickerOpen) closeReceiverPicker();
    });

    const formIds = [
      'sz-cfg-trigger', 'sz-cfg-keep', 'sz-cfg-dur-min', 'sz-cfg-dur-max',
      'sz-cfg-dec-min', 'sz-cfg-dec-max', 'sz-cfg-dec-price',
      'sz-cfg-rec-min', 'sz-cfg-rec-max', 'sz-cfg-wp-min', 'sz-cfg-wp-max',
      'sz-cfg-wp-price', 'sz-cfg-conc', 'sz-cfg-cd',
      'sz-cfg-require-bot', 'sz-cfg-cancel-full',
      'sz-cfg-highlv', 'sz-cfg-claim', 'sz-cfg-clean', 'sz-cfg-vault'
    ];
    formIds.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => { UI.dirtyForm = true; renderSimulatorPreview(); });
      el.addEventListener('change', () => { UI.dirtyForm = true; renderSimulatorPreview(); });
    });

    const burstChk = document.getElementById('sz-cfg-burst-mode');
    if (burstChk) {
      burstChk.addEventListener('change', async () => {
        const nextBurst = Boolean(burstChk.checked);
        renderSimulatorPreview();
        try {
          const res = await api('/config', { burstMode: nextBurst });
          UI.state = res.state;
          renderDynamicState();
          toast(nextBurst
            ? '⚡ เปิดโหมด Burst แล้ว — เงินถึงเกณฑ์เมื่อไรดึงรวดเดียวทันที!'
            : '🛡️ ปิดโหมด Burst — กลับสู่โหมดทยอยโยกเงินแบบเนียนปกติ');
        } catch (e) {
          toast('⚠️ เปลี่ยนโหมด Burst ไม่สำเร็จ: ' + e.message);
        }
      });
    }
  }

  function readFormConfig() {
    const num = (id, def) => Number(document.getElementById(id)?.value ?? def);
    const chk = (id) => Boolean(document.getElementById(id)?.checked);
    return {
      triggerCoins: num('sz-cfg-trigger', 200000),
      keepCoins: num('sz-cfg-keep', 30000),
      durationMinMinutes: num('sz-cfg-dur-min', 5),
      durationMaxMinutes: num('sz-cfg-dur-max', 15),
      decoysMin: num('sz-cfg-dec-min', 3),
      decoysMax: num('sz-cfg-dec-max', 5),
      decoyMaxPrice: num('sz-cfg-dec-price', 2500),
      receiversPerCycleMin: num('sz-cfg-rec-min', 1),
      receiversPerCycleMax: num('sz-cfg-rec-max', 3),
      weaponsPerReceiverMin: num('sz-cfg-wp-min', 1),
      weaponsPerReceiverMax: num('sz-cfg-wp-max', 2),
      weaponMaxBuyPrice: num('sz-cfg-wp-price', 5000),
      maxConcurrentCycles: num('sz-cfg-conc', 2),
      senderCooldownMinutes: num('sz-cfg-cd', 20),
      requireStartBot: chk('sz-cfg-require-bot'),
      autoCancelFullReceiverSlots: chk('sz-cfg-cancel-full'),
      preferHighLvWeapon: chk('sz-cfg-highlv'),
      autoClaimReceiverMail: chk('sz-cfg-claim'),
      autoCleanSenderWeapons: chk('sz-cfg-clean'),
      withdrawSenderVault: chk('sz-cfg-vault'),
      burstMode: chk('sz-cfg-burst-mode')
    };
  }

  function applyConfigToForm(cfg) {
    if (!cfg || UI.dirtyForm) return;
    const setVal = (id, v) => { const el = document.getElementById(id); if (el && document.activeElement !== el) el.value = String(v); };
    const setChk = (id, v) => { const el = document.getElementById(id); if (el) el.checked = Boolean(v); };
    setVal('sz-cfg-trigger', cfg.triggerCoins);
    setVal('sz-cfg-keep', cfg.keepCoins);
    setVal('sz-cfg-dur-min', cfg.durationMinMinutes);
    setVal('sz-cfg-dur-max', cfg.durationMaxMinutes);
    setVal('sz-cfg-dec-min', cfg.decoysMin);
    setVal('sz-cfg-dec-max', cfg.decoysMax);
    setVal('sz-cfg-dec-price', cfg.decoyMaxPrice);
    setVal('sz-cfg-rec-min', cfg.receiversPerCycleMin);
    setVal('sz-cfg-rec-max', cfg.receiversPerCycleMax);
    setVal('sz-cfg-wp-min', cfg.weaponsPerReceiverMin);
    setVal('sz-cfg-wp-max', cfg.weaponsPerReceiverMax);
    setVal('sz-cfg-wp-price', cfg.weaponMaxBuyPrice);
    setVal('sz-cfg-conc', cfg.maxConcurrentCycles);
    setVal('sz-cfg-cd', cfg.senderCooldownMinutes);
    setChk('sz-cfg-require-bot', cfg.requireStartBot !== false);
    setChk('sz-cfg-cancel-full', cfg.autoCancelFullReceiverSlots !== false);
    setChk('sz-cfg-highlv', cfg.preferHighLvWeapon);
    setChk('sz-cfg-claim', cfg.autoClaimReceiverMail);
    setChk('sz-cfg-clean', cfg.autoCleanSenderWeapons);
    setChk('sz-cfg-vault', cfg.withdrawSenderVault !== false);
    setChk('sz-cfg-burst-mode', Boolean(cfg.burstMode));
  }

  function renderSimulatorPreview() {
    const box = document.getElementById('sz-sim-box');
    if (!box) return;
    const f = readFormConfig();
    const spendable = Math.max(0, f.triggerCoins - f.keepCoins);
    const avgDecoys = Math.round(((f.decoysMin || 0) + (f.decoysMax || 0)) / 2);
    const estDecoyCost = Math.min(Math.floor(spendable * 0.25), Math.round(avgDecoys * (f.decoyMaxPrice || 2500) * 0.65));
    const forReceivers = Math.max(0, spendable - estDecoyCost);
    const recSelected = (UI.state?.profiles || []).filter(p => p.isReceiver);
    const avgTax = recSelected.length > 0
      ? Math.round(recSelected.reduce((s, p) => s + (p.taxPct || 15), 0) / recSelected.length)
      : 15;
    const estTax = Math.round((forReceivers * avgTax) / 100);
    const estNet = Math.max(0, forReceivers - estTax);
    const estRecSplit = Math.max(1, Math.min(Math.max(1, recSelected.length), Math.round(((f.receiversPerCycleMin || 1) + (f.receiversPerCycleMax || 3)) / 2)));
    const avgWeaponPerRec = Math.max(1, Math.round(((f.weaponsPerReceiverMin || 1) + (f.weaponsPerReceiverMax || 2)) / 2));
    const avgPerWeapon = Math.round(forReceivers / Math.max(1, estRecSplit * avgWeaponPerRec));
    const estDepositPerWeapon = Math.max(1, Math.floor((avgPerWeapon * 2) / 100));

    box.innerHTML = f.burstMode
      ? `
        <div>⚡ <b style="color:#fde68a;">จำลองโหมด Burst (ดึงรวดเดียว ไม่ต้องเนียน):</b></div>
        <div style="margin-top:4px;color:#e2e8f0;">
          • ตัวเด็กครบ <b style="color:#fde68a;">${fmtNum(f.triggerCoins)}g</b> − เหลือติดตัว <b>${fmtNum(f.keepCoins)}g</b> = ดึงรวดเดียว <b style="color:#7dd3fc;">${fmtNum(spendable)}g</b> ทันที (อาวุธ 1 ชิ้น · ซื้อสุ่ม <b>0g</b> · ไม่รอคูลดาวน์/Start Bot)<br>
          • หักภาษีตลาดกลาง (${avgTax}% · VIP 10% / Free 15%) ≈ <span style="color:#fca5a5;">-${fmtNum(Math.round((spendable * avgTax) / 100))}g</span> ➔ ตัวรับได้รับสุทธิรวม ≈ <b style="color:#6ee7b7;">${fmtNum(Math.max(0, spendable - Math.round((spendable * avgTax) / 100)))}g</b>
        </div>
      `
      : `
        <div>🧮 <b>จำลองสูตรคำนวณภาษี &amp; การกระจายยอดต่อ 1 รอบของตัวเด็ก:</b></div>
        <div style="margin-top:4px;color:#e2e8f0;">
          • ตัวเด็กครบ <b style="color:#fde68a;">${fmtNum(f.triggerCoins)}g</b> − เหลือติดตัว <b>${fmtNum(f.keepCoins)}g</b> = งบโยก <b style="color:#7dd3fc;">${fmtNum(spendable)}g</b><br>
          • ซื้อสุ่มเนียนๆ ~<b>${avgDecoys} ชิ้น</b> (~${fmtNum(estDecoyCost)}g) ➔ เหลือซื้ออาวุธตัวรับ ~<b style="color:#fde68a;">${fmtNum(forReceivers)}g</b> แบ่งไป ~<b>${estRecSplit} ตัวรับ</b> (~${fmtNum(avgPerWeapon)}g/ชิ้น · มัดจำวางขาย 2% ≈ ${fmtNum(estDepositPerWeapon)}g/ชิ้น)<br>
          • หักภาษีตลาดกลาง (${avgTax}% · VIP 10% / Free 15%) ≈ <span style="color:#fca5a5;">-${fmtNum(estTax)}g</span> ➔ ตัวรับได้รับสุทธิรวม ≈ <b style="color:#6ee7b7;">${fmtNum(estNet)}g</b> · ทยอยจบใน <b>${f.durationMinMinutes}–${f.durationMaxMinutes} นาที</b>
        </div>
      `;
  }

  function renderPickerModalList() {
    const st = UI.state;
    const listEl = document.getElementById('sz-picker-list');
    const srvRow = document.getElementById('sz-picker-srv-pills');
    const footEl = document.getElementById('sz-picker-foot-summary');
    if (!st || !listEl) return;

    const profiles = Array.isArray(st.profiles) ? st.profiles : [];
    const selectedCount = profiles.filter(p => p.isReceiver).length;
    if (footEl) footEl.textContent = `เลือกตัวรับเงินแล้ว ${selectedCount} ตัว`;

    // Server filter pills
    if (srvRow) {
      const srvMap = new Map();
      for (const p of profiles) {
        if (!srvMap.has(p.serverKey)) srvMap.set(p.serverKey, p.serverLabel);
      }
      const servers = Array.from(srvMap.entries()).sort((a, b) => a[1].localeCompare(b[1]));
      if (UI.pickerServer !== 'all' && !srvMap.has(UI.pickerServer)) UI.pickerServer = 'all';
      srvRow.innerHTML = `
        <button type="button" class="sz-filter-chip ${UI.pickerServer === 'all' ? 'is-active' : ''}" data-sz-psrv="all">🌐 ทุกเซิร์ฟ (${profiles.length})</button>
        ${servers.map(([k, lbl]) => {
          const cnt = profiles.filter(p => p.serverKey === k).length;
          return `<button type="button" class="sz-filter-chip ${UI.pickerServer === k ? 'is-active' : ''}" data-sz-psrv="${esc(k)}">${esc(lbl)} (${cnt})</button>`;
        }).join('')}
      `;
      srvRow.querySelectorAll('[data-sz-psrv]').forEach(btn => {
        btn.onclick = () => {
          UI.pickerServer = btn.getAttribute('data-sz-psrv') || 'all';
          renderPickerModalList();
        };
      });
    }

    const q = UI.pickerQuery;
    const filtered = profiles
      .filter(p => {
        if (UI.pickerServer !== 'all' && p.serverKey !== UI.pickerServer) return false;
        if (UI.pickerMode === 'online' && !p.isOnline) return false;
        if (UI.pickerMode === 'selected' && !p.isReceiver) return false;
        if (q) {
          const hay = `${p.charName} ${p.profileName} ${p.serverLabel} ${p.profileId}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) =>
        (b.isReceiver ? 1 : 0) - (a.isReceiver ? 1 : 0) ||
        (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0) ||
        (b.freeGold - a.freeGold)
      );

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="sz-muted" style="text-align:center;padding:22px 10px;">ไม่พบตัวละครที่ตรงกับเงื่อนไขการค้นหา</div>';
      return;
    }

    listEl.innerHTML = filtered.map(p => `
      <div class="sz-picker-item ${p.isReceiver ? 'is-selected' : ''}" data-sz-pick-row="${esc(p.profileId)}">
        <div class="sz-picker-item-main">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span style="font-weight:800;color:#f8fafc;font-size:13px;">${p.isOnline ? '🟢' : '⚫'} ${esc(p.charName)}</span>
            <span class="sz-muted">Lv.${p.baseLv}</span>
            <span class="sz-pill sky">${esc(p.serverLabel)}</span>
            <span class="sz-pill ${p.hasPremium ? 'gold' : 'muted'}">${p.hasPremium ? `VIP 10% · ${p.maxMarketSlots} ช่อง` : `Free 15% · ${p.maxMarketSlots} ช่อง`}</span>
            ${p.isBotStarted ? '<span class="sz-pill green">🤖 Start Bot</span>' : (p.isOnline ? '<span class="sz-pill muted">🏕️ สแตนด์บาย</span>' : '')}
            ${!p.canMarket && p.isOnline ? `<span class="sz-pill red">🔒 ${esc(p.tradeLockMsg)}</span>` : ''}
          </div>
          <div style="font-size:11.5px;color:#94a3b8;margin-top:3px;">
            จอ: <b>${esc(p.profileName)}</b> · เงินติดตัว: <b style="color:#fde68a;font-family:monospace;">${fmtNum(p.freeGold)} g</b>${p.vaultCoins > 0 ? ` · คลังร่วม: <b style="color:#7dd3fc;font-family:monospace;">${fmtNum(p.vaultCoins)} g</b>` : ''}
          </div>
        </div>
        <button type="button" class="sz-btn sm ${p.isReceiver ? 'danger' : 'green'}" data-sz-pick-toggle="${esc(p.profileId)}">
          ${p.isReceiver ? '✓ เลือกแล้ว · นำออก' : '➕ เพิ่มเป็นตัวรับ'}
        </button>
      </div>
    `).join('');

    listEl.querySelectorAll('[data-sz-pick-toggle]').forEach(btn => {
      btn.onclick = (ev) => {
        ev.stopPropagation();
        toggleReceiverProfile(btn.getAttribute('data-sz-pick-toggle'));
      };
    });
    listEl.querySelectorAll('[data-sz-pick-row]').forEach(row => {
      row.onclick = () => {
        toggleReceiverProfile(row.getAttribute('data-sz-pick-row'));
      };
    });
  }

  function renderSendersTable() {
    const st = UI.state;
    const sndBox = document.getElementById('sz-senders-box');
    const summaryPills = document.getElementById('sz-senders-summary-pills');
    if (!st || !sndBox) return;

    const cfg = st.config || {};
    const profiles = Array.isArray(st.profiles) ? st.profiles : [];
    const reqBot = cfg.requireStartBot !== false && !cfg.burstMode;
    const q = UI.senderQuery;

    const allSenders = profiles.filter(p => !p.isReceiver);
    const startedCnt = allSenders.filter(p => !p.isExcluded && p.isBotStarted).length;
    const readyCnt = allSenders.filter(p => p.meetsTrigger).length;
    const waitBotCnt = allSenders.filter(p => !p.isExcluded && p.canMarket && !p.isBotStarted && p.spendableCoins >= cfg.triggerCoins).length;

    if (summaryPills) {
      summaryPills.innerHTML = `
        <span class="sz-pill green">🤖 Start Bot ${startedCnt}</span>
        <span class="sz-pill gold">✨ พร้อมเข้าคิว ${readyCnt}</span>
        ${reqBot && waitBotCnt > 0 ? `<span class="sz-pill amber">⏸️ เงินครบแต่รอ Start Bot ${waitBotCnt}</span>` : ''}
      `;
    }

    const senders = allSenders
      .filter(p => {
        if (!q) return true;
        return `${p.charName} ${p.profileName} ${p.serverLabel}`.toLowerCase().includes(q);
      })
      .sort((a, b) =>
        (b.meetsTrigger ? 1 : 0) - (a.meetsTrigger ? 1 : 0) ||
        (b.isBotStarted ? 1 : 0) - (a.isBotStarted ? 1 : 0) ||
        (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0) ||
        (b.spendableCoins - a.spendableCoins)
      );

    if (allSenders.length === 0) {
      sndBox.innerHTML = '<div class="sz-muted">ไม่มีตัวเด็กเหลืออยู่ (ทุกจอถูกเลือกเป็นตัวรับเงินหมดแล้ว)</div>';
      return;
    }
    if (senders.length === 0) {
      sndBox.innerHTML = '<div class="sz-muted" style="padding:14px;text-align:center;">ไม่พบตัวเด็กที่ตรงกับคำค้นหา</div>';
      return;
    }

    sndBox.innerHTML = `
      <div class="sz-table-wrap">
        <table class="sz-table">
          <thead>
            <tr>
              <th>ตัวเด็ก / เซิร์ฟ</th>
              <th>เงินพร้อมโยก</th>
              <th>สถานะ</th>
              <th style="text-align:right;">จัดการ</th>
            </tr>
          </thead>
          <tbody>
            ${senders.map(p => {
              const pct = Math.min(100, Math.round((p.spendableCoins / Math.max(1, cfg.triggerCoins)) * 100));
              const hasEnoughForManual = p.spendableCoins >= (cfg.keepCoins + 10000);
              const blockedByBotGate = reqBot && !p.isBotStarted;
              let stHtml = '<span class="sz-pill muted">รอเงินครบ</span>';
              if (p.isExcluded) stHtml = '<span class="sz-pill muted">🚫 ยกเว้น</span>';
              else if (p.activeCycleId) stHtml = '<span class="sz-pill green">🔄 กำลังทยอยซื้อ</span>';
              else if (p.queuePos > 0) stHtml = `<span class="sz-pill sky">⏳ คิวที่ #${p.queuePos}</span>`;
              else if (p.cooldownLeftSec > 0) stHtml = `<span class="sz-pill muted">🧊 พัก ${Math.ceil(p.cooldownLeftSec / 60)}น.</span>`;
              else if (!p.isOnline) stHtml = '<span class="sz-pill muted">⚫ ออฟไลน์</span>';
              else if (!p.canMarket) stHtml = `<span class="sz-pill red">🔒 ${esc(p.tradeLockMsg)}</span>`;
              else if (blockedByBotGate && p.spendableCoins >= cfg.triggerCoins) stHtml = '<span class="sz-pill amber">⏸️ รอ Start Bot (เงินครบแล้ว)</span>';
              else if (blockedByBotGate) stHtml = '<span class="sz-pill muted">⏸️ รอ Start Bot</span>';
              else if (p.meetsTrigger) stHtml = '<span class="sz-pill gold">✨ ครบเงื่อนไขพร้อมเข้าคิว</span>';
              return `
                <tr>
                  <td>
                    <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                      <span style="font-weight:800;color:#f8fafc;">${p.isOnline ? '🟢' : '⚫'} ${esc(p.charName)}</span>
                      <span class="sz-muted">Lv.${p.baseLv}</span>
                      ${p.isBotStarted ? '<span class="sz-pill green" style="padding:1px 6px;font-size:9.5px;">🤖 Bot</span>' : ''}
                    </div>
                    <div class="sz-muted" style="font-size:10.5px;">${esc(p.serverLabel)} · ${esc(p.profileName)}</div>
                  </td>
                  <td>
                    <div style="font-family:monospace;font-weight:800;color:${p.meetsTrigger ? '#fde68a' : '#e2e8f0'};">${fmtNum(p.spendableCoins)} g</div>
                    ${p.vaultCoins > 0
                      ? (cfg.withdrawSenderVault !== false && p.hasPremium
                        ? `<div class="sz-muted" style="font-size:10px;">ติดตัว ${fmtNum(p.freeGold)}g + 🏦 คลัง ${fmtNum(p.vaultCoins)}g</div>`
                        : (!cfg.withdrawSenderVault
                          ? `<div style="font-size:10px;color:#fbbf24;">🏦 คลัง ${fmtNum(p.vaultCoins)}g (ยังไม่เปิดเบิกคลัง)</div>`
                          : `<div class="sz-muted" style="font-size:10px;">🏦 คลัง ${fmtNum(p.vaultCoins)}g (ไม่มี Premium)</div>`))
                      : ''}
                    <div class="sz-prog-bar"><div class="sz-prog-fill ${pct >= 100 ? 'is-ready' : ''}" style="width:${pct}%;"></div></div>
                  </td>
                  <td>${stHtml}</td>
                  <td style="text-align:right;white-space:nowrap;">
                    <button type="button" class="sz-btn gold sm" data-sz-qnow="${esc(p.profileId)}" ${(!p.canMarket || blockedByBotGate || p.activeCycleId || p.queuePos > 0 || !hasEnoughForManual) ? 'disabled' : ''} title="${blockedByBotGate ? 'กรุณากด Start Bot ตัวนี้ก่อน' : 'ส่งเข้าคิวโยกเงินทันที'}">➕ เข้าคิว</button>
                    <button type="button" class="sz-btn royal sm" data-sz-promote="${esc(p.profileId)}" title="เพิ่มตัวนี้ขึ้นไปในรายชื่อตัวรับเงินด้านบน">👑</button>
                    <button type="button" class="sz-btn ghost sm" data-sz-excl="${esc(p.profileId)}" title="${p.isExcluded ? 'ยกเลิกการยกเว้น' : 'ยกเว้นตัวนี้ไม่ให้ดึงเงิน'}">${p.isExcluded ? '✅' : '🚫'}</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;

    sndBox.querySelectorAll('[data-sz-qnow]').forEach(btn => {
      btn.onclick = () => handleQueueNow(btn.getAttribute('data-sz-qnow'));
    });
    sndBox.querySelectorAll('[data-sz-promote]').forEach(btn => {
      btn.onclick = () => toggleReceiverProfile(btn.getAttribute('data-sz-promote'), true);
    });
    sndBox.querySelectorAll('[data-sz-excl]').forEach(btn => {
      btn.onclick = async () => {
        const pid = btn.getAttribute('data-sz-excl');
        const cur = new Set(UI.state?.config?.excludedSenderProfileIds || []);
        if (cur.has(pid)) cur.delete(pid);
        else cur.add(pid);
        try {
          const res = await api('/config', { excludedSenderProfileIds: Array.from(cur) });
          UI.state = res.state;
          renderDynamicState();
        } catch (e) { toast('⚠️ ' + e.message); }
      };
    });
  }

  function renderDynamicState() {
    const st = UI.state;
    if (!st) return;
    const cfg = st.config || {};
    const stats = st.stats || {};
    const profiles = Array.isArray(st.profiles) ? st.profiles : [];
    const queue = Array.isArray(st.queue) ? st.queue : [];
    const cycles = Array.isArray(st.activeCycles) ? st.activeCycles : [];
    const reqBot = cfg.requireStartBot !== false && !cfg.burstMode;
    const startedSenders = Number(st.startedSendersCount || 0);

    updateTabBadge(st);
    applyConfigToForm(cfg);
    renderSimulatorPreview();

    const burstWrap = document.getElementById('sz-burst-toggle-wrap');
    if (burstWrap) {
      const isB = Boolean(cfg.burstMode);
      burstWrap.style.background = isB ? 'rgba(245,158,11,0.22)' : 'rgba(245,158,11,0.08)';
      burstWrap.style.borderColor = isB ? 'rgba(251,191,36,0.85)' : 'rgba(245,158,11,0.32)';
      burstWrap.style.boxShadow = isB ? '0 0 12px rgba(245,158,11,0.22)' : 'none';
    }

    // Hero status & buttons
    const pill = document.getElementById('sz-engine-pill');
    const btnStart = document.getElementById('sz-btn-start');
    const btnStop = document.getElementById('sz-btn-stop');
    const gatePill = document.getElementById('sz-startbot-gate-pill');
    const waitingForStartBot = Boolean(cfg.enabled && reqBot && startedSenders === 0 && st.runningCyclesCount === 0);

    if (pill) {
      pill.className = 'sz-status-pill' + (cfg.enabled ? (waitingForStartBot ? ' is-waiting' : ' is-running') : (st.runningCyclesCount > 0 ? ' is-waiting' : ''));
      if (cfg.enabled) {
        pill.textContent = waitingForStartBot
          ? '🟡 เปิดออโต้ค้างไว้แล้ว · รอกด Start Bot เพื่อเริ่มทำงาน'
          : `🟢 เปิดออโต้ค้างไว้ · กำลังทำงานอัตโนมัติ (กำลังทำ ${st.runningCyclesCount} · คิวรอ ${queue.length} · บอทวิ่ง ${startedSenders} จอ)`;
      } else {
        pill.textContent = st.runningCyclesCount > 0
          ? `🟡 กำลังทำรอบค้าง (${st.runningCyclesCount})`
          : '⏸️ ปิดระบบอยู่';
      }
    }
    if (btnStart) btnStart.style.display = cfg.enabled ? 'none' : '';
    if (btnStop) btnStop.style.display = (cfg.enabled || st.runningCyclesCount > 0 || queue.length > 0) ? '' : 'none';
    if (gatePill) {
      gatePill.style.display = reqBot ? '' : 'none';
      gatePill.textContent = startedSenders > 0
        ? `🤖 กด Start Bot แล้ว ${startedSenders} ตัวเด็ก`
        : '🤖 เริ่มทำงานอัตโนมัติเมื่อกด Start Bot';
      gatePill.className = 'sz-pill ' + (startedSenders > 0 ? 'green' : 'gold');
    }

    // Selected Receivers list RIGHT AT THE TOP
    const selectedRecs = profiles
      .filter(p => p.isReceiver)
      .sort((a, b) => a.serverLabel.localeCompare(b.serverLabel) || (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0) || a.charName.localeCompare(b.charName));
    const recCountPill = document.getElementById('sz-rec-count-pill');
    const pickCountEl = document.getElementById('sz-btn-pick-count');
    const clearRecBtn = document.getElementById('sz-btn-clear-recs');
    if (recCountPill) recCountPill.textContent = `เลือกแล้ว ${selectedRecs.length} ตัว`;
    if (pickCountEl) pickCountEl.textContent = String(selectedRecs.length);
    if (clearRecBtn) clearRecBtn.style.display = selectedRecs.length > 0 ? '' : 'none';

    const topRecList = document.getElementById('sz-selected-receivers-list');
    if (topRecList) {
      if (selectedRecs.length === 0) {
        topRecList.innerHTML = `
          <div class="sz-top-rec-empty" id="sz-top-rec-empty-cta">
            <span>👑 ยังไม่ได้เลือกตัวรับเงิน — <b>คลิกที่นี่</b> หรือกดปุ่ม <b>"👑 + เลือกตัวรับเงิน"</b> ด้านบนเพื่อเลือกได้ทันที (ไม่ต้องไล่ติ๊กด้านล่าง)</span>
          </div>
        `;
        const cta = document.getElementById('sz-top-rec-empty-cta');
        if (cta) cta.onclick = openReceiverPicker;
      } else {
        topRecList.innerHTML = selectedRecs.map(p => `
          <div class="sz-top-rec-card ${p.isOnline ? 'is-online' : 'is-offline'}">
            <div class="sz-top-rec-card-body">
              <div class="sz-top-rec-card-top">
                <span class="sz-top-rec-name">${p.isOnline ? '🟢' : '⚫'} ${esc(p.charName)} <span class="sz-muted">Lv.${p.baseLv}</span></span>
                <span class="sz-pill sky" style="padding:1px 7px;font-size:10px;">${esc(p.serverLabel)}</span>
              </div>
              <div class="sz-top-rec-card-meta">
                <span style="color:#fde68a;font-family:monospace;font-weight:800;">${fmtNum(p.freeGold)} g${p.vaultCoins > 0 ? ` <span class="sz-muted" style="font-size:10px;font-weight:500;">(🏦 +${fmtNum(p.vaultCoins)}g)</span>` : ''}</span>
                <span class="sz-pill ${p.hasPremium ? 'gold' : 'muted'}" style="padding:1px 6px;font-size:10px;">${p.hasPremium ? `VIP 10% · ${p.maxMarketSlots} ช่อง` : `Free 15% · ${p.maxMarketSlots} ช่อง`}</span>
                ${!p.canMarket && p.isOnline ? `<span class="sz-pill red" style="padding:1px 6px;font-size:10px;">🔒 ${esc(p.tradeLockMsg)}</span>` : ''}
              </div>
            </div>
            <button type="button" class="sz-top-rec-rm" data-sz-rm-rec="${esc(p.profileId)}" title="นำออกจากรายชื่อตัวรับเงิน">✕</button>
          </div>
        `).join('');

        topRecList.querySelectorAll('[data-sz-rm-rec]').forEach(btn => {
          btn.onclick = () => toggleReceiverProfile(btn.getAttribute('data-sz-rm-rec'), false);
        });
      }
    }

    // KPIs (Net Received · Total Tax Paid · Random Decoy Purchases · Total Cost & Live Queue)
    const kpiGrid = document.getElementById('sz-kpi-grid');
    if (kpiGrid) {
      const gross = Math.max(0, Number(stats.totalGrossTransferred || 0));
      const tax = Math.max(0, Number(stats.totalEstimatedTax || 0));
      const net = Math.max(0, Number(stats.totalNetReceived || 0));
      const decoyCnt = Math.max(0, Number(stats.totalDecoysBought || 0));
      const decoySpent = Math.max(0, Number(stats.totalDecoySpent || 0));
      const wpCost = Math.max(0, Number(stats.totalWeaponCost || 0));
      const cancelLost = Math.max(0, Number(stats.totalCancelDepositLost || 0));
      const totalOutflow = gross + decoySpent + wpCost + cancelLost;
      const totalCost = tax + decoySpent + wpCost + cancelLost;
      const netEffPct = totalOutflow > 0 ? ((net / totalOutflow) * 100).toFixed(1) : '0.0';
      const avgTaxPct = gross > 0 ? ((tax / gross) * 100).toFixed(1) : '0.0';
      const avgDecoyPrice = decoyCnt > 0 ? Math.round(decoySpent / decoyCnt) : 0;

      kpiGrid.innerHTML = `
        <div class="sz-kpi green">
          <div class="sz-kpi-lbl">💰 เงินที่ได้สุทธิทั้งหมด (Net Received)</div>
          <div class="sz-kpi-val">${fmtNum(net)} g</div>
          <div class="sz-kpi-sub">สุทธิ ${netEffPct}% จากยอดจ่ายรวม ${fmtNum(totalOutflow)}g · สำเร็จ ${fmtNum(stats.totalCyclesCompleted)} รอบ</div>
        </div>
        <div class="sz-kpi red">
          <div class="sz-kpi-lbl">🧾 ภาษีตลาดที่เสียทั้งหมด (Total Tax)</div>
          <div class="sz-kpi-val">-${fmtNum(tax)} g</div>
          <div class="sz-kpi-sub">เฉลี่ย ${avgTaxPct}% จากยอดตั้งขาย ${fmtNum(gross)}g${cancelLost > 0 ? ` · มัดจำยกเลิก -${fmtNum(cancelLost)}g` : ''}</div>
        </div>
        <div class="sz-kpi gold">
          <div class="sz-kpi-lbl">🎭 ของที่ซื้อแบบสุ่มทั้งหมด (Decoys)</div>
          <div class="sz-kpi-val">${fmtNum(decoyCnt)} ชิ้น · ${fmtNum(decoySpent)} g</div>
          <div class="sz-kpi-sub">เฉลี่ย ${fmtNum(avgDecoyPrice)}g/ชิ้น · ซื้ออาวุธสำรอง ${fmtNum(stats.totalWeaponsAcquired)} ชิ้น (${fmtNum(wpCost)}g)</div>
        </div>
        <div class="sz-kpi sky">
          <div class="sz-kpi-lbl">⚡ ต้นทุนรวมทั้งหมด / คิวทำงานสด</div>
          <div class="sz-kpi-val">-${fmtNum(totalCost)} g</div>
          <div class="sz-kpi-sub">กำลังทำ ${st.runningCyclesCount} · รอคิว ${queue.length} · ตัวรับ ${selectedRecs.length} · บอทวิ่ง ${startedSenders} จอ</div>
        </div>
      `;
    }

    // Overview Summary Card (Proportion Bar + Per-Receiver / Decoy Purchases / Transfers tabs)
    renderOverviewPanel();

    // Senders table
    renderSendersTable();

    // Update Picker Modal list if currently open (keeps search input focus intact!)
    if (UI.pickerOpen) {
      renderPickerModalList();
    }

    // Active Cycles & Queue box
    const qPill = document.getElementById('sz-queue-pill');
    if (qPill) qPill.textContent = `กำลังทำ ${st.runningCyclesCount} · รอคิว ${queue.length}`;

    const cyclesBox = document.getElementById('sz-cycles-box');
    if (cyclesBox) {
      let cHtml = '';
      if (queue.length > 0) {
        cHtml += `
          <div style="margin-bottom:10px;padding:9px 11px;border-radius:10px;background:rgba(14,165,233,0.1);border:1px solid rgba(56,189,248,0.32);">
            <div style="font-size:12px;font-weight:800;color:#bae6fd;margin-bottom:6px;">📥 คิวรอเริ่มทำงาน (${queue.length} ตัว)</div>
            <div style="display:flex;flex-direction:column;gap:5px;">
              ${queue.map((q, idx) => `
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;">
                  <span><b>#${idx + 1} ${esc(q.senderCharName)}</b> <span class="sz-muted">(${esc(q.serverLabel)} · ${fmtNum(q.snapshotCoins)}g)</span></span>
                  <button type="button" class="sz-btn danger sm" data-sz-cancel-q="${esc(q.queueId)}">✕ ถอดคิว</button>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      }

      if (cycles.length === 0 && queue.length === 0) {
        cHtml = waitingForStartBot
          ? '<div class="sz-muted" style="padding:14px 4px;text-align:center;color:#fde68a;">🟡 เปิดระบบออโต้ค้างไว้เรียบร้อยแล้ว — ระบบจะเริ่มทยอยดึงคิวอัตโนมัติทันทีเมื่อคุณกด <b>Start Bot</b></div>'
          : '<div class="sz-muted" style="padding:14px 4px;text-align:center;">ยังไม่มีรอบกำลังทำงาน — เลือกตัวรับเงินจากปุ่ม <b>👑 + เลือกตัวรับเงิน</b> ด้านบน แล้วกด <b>🚀 เปิดระบบออโต้</b> ได้เลย</div>';
      } else {
        cHtml += cycles.map(c => {
          const doneSteps = c.steps.filter(s => s.status === 'done').length;
          const isRun = c.status === 'running';
          return `
            <div class="sz-cycle-card ${isRun ? '' : 'is-done'}">
              <div class="sz-cycle-head">
                <div>
                  <span style="font-weight:900;color:#f8fafc;font-size:13px;">🚜 ${esc(c.senderCharName)}</span>
                  <span class="sz-pill sky" style="margin-left:5px;">${esc(c.serverLabel)}</span>
                  <span class="sz-pill ${isRun ? 'green' : (c.status === 'completed' ? 'gold' : 'red')}" style="margin-left:4px;">
                    ${isRun ? `🔄 ${doneSteps}/${c.steps.length} · ~${c.durationMinutes}น.` : (c.status === 'completed' ? '✅ จบรอบแล้ว' : '🛑 ยกเลิก')}
                  </span>
                </div>
                <div style="display:flex;align-items:center;gap:6px;">
                  <span style="font-size:11.5px;color:#6ee7b7;font-weight:800;">สุทธิ ${fmtNum(c.totalNetReceived)}g</span>
                  ${isRun ? `<button type="button" class="sz-btn danger sm" data-sz-cancel-c="${esc(c.cycleId)}">🛑 ยกเลิก</button>` : ''}
                </div>
              </div>
              <div class="sz-muted" style="font-size:11px;">
                กระจายไปตัวรับ: <b>${c.receiversSummary.map(r => esc(r.charName) + ' (' + r.taxPct + '%)').join(', ')}</b> · ซื้อสุ่มแล้ว ${c.decoysBought} ชิ้น (${fmtNum(c.totalDecoySpent)}g)
              </div>
              <div class="sz-timeline">
                ${c.steps.map(s => {
                  const icon = s.type === 'decoy' ? '🎭' : '⚔️';
                  const title = s.type === 'decoy'
                    ? `ซื้อสุ่มเนียน #${s.stepIdx}`
                    : `ซื้ออาวุธจาก <b>${esc(s.receiverCharName)}</b> (~${fmtNum(s.estimatedPrice)}g)`;
                  const rightTxt = s.status === 'pending'
                    ? `<span class="sz-pill muted">${fmtCountdown(s.scheduledAt)}</span>`
                    : (s.status === 'running'
                      ? '<span class="sz-pill gold">⚡ กำลังทำ...</span>'
                      : (s.status === 'done'
                        ? `<span style="color:#6ee7b7;font-weight:700;">${esc(s.resultText)}</span>`
                        : `<span class="sz-muted">${esc(s.resultText || s.status)}</span>`));
                  return `
                    <div class="sz-step-row is-${esc(s.status)}">
                      <span>${icon} ${title}</span>
                      <span style="text-align:right;">${rightTxt}</span>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          `;
        }).join('');
      }
      cyclesBox.innerHTML = cHtml;

      cyclesBox.querySelectorAll('[data-sz-cancel-q]').forEach(b => {
        b.onclick = async () => {
          try {
            const res = await api('/cancel-cycle', { queueId: b.getAttribute('data-sz-cancel-q') });
            UI.state = res.state;
            renderDynamicState();
          } catch (e) { toast('⚠️ ' + e.message); }
        };
      });
      cyclesBox.querySelectorAll('[data-sz-cancel-c]').forEach(b => {
        b.onclick = async () => {
          try {
            const res = await api('/cancel-cycle', { cycleId: b.getAttribute('data-sz-cancel-c') });
            UI.state = res.state;
            renderDynamicState();
            toast('🛑 สั่งยกเลิกรอบแล้ว (ระบบจะถอนรายการค้างคืนให้ตัวรับอัตโนมัติ)');
          } catch (e) { toast('⚠️ ' + e.message); }
        };
      });
    }

    // Logs
    const logsBox = document.getElementById('sz-logs-box');
    if (logsBox) {
      const logArr = Array.isArray(st.logs) ? st.logs : [];
      logsBox.innerHTML = logArr.length === 0
        ? '<div class="sz-muted">ยังไม่มีบันทึกกิจกรรม</div>'
        : logArr.map(l => `<div class="sz-log-line ${esc(l.level || 'info')}">[${fmtClock(l.time)}] ${esc(l.text)}</div>`).join('');
    }

    // Recent Transfers Table (quick mirror inside logs card)
    const trBox = document.getElementById('sz-transfers-box');
    if (trBox) {
      const trs = Array.isArray(stats.recentTransfers) ? stats.recentTransfers.slice(0, 12) : [];
      if (trs.length === 0) {
        trBox.innerHTML = '';
      } else {
        trBox.innerHTML = `
          <div style="font-size:12px;font-weight:800;color:#fde68a;margin-bottom:6px;">📊 ประวัติการซื้ออาวุธโอนเงินล่าสุด (${trs.length} รายการ)</div>
          <div class="sz-table-wrap" style="max-height:180px;">
            <table class="sz-table">
              <thead><tr><th>เวลา</th><th>ตัวเด็ก ➔ ตัวรับ</th><th>อาวุธ</th><th>ราคาตั้ง</th><th>ภาษี</th><th>รับสุทธิ</th></tr></thead>
              <tbody>
                ${trs.map(t => `
                  <tr>
                    <td style="white-space:nowrap;">${fmtClock(t.time)}</td>
                    <td><b>${esc(t.senderCharName)}</b> ➔ <b style="color:#6ee7b7;">${esc(t.receiverCharName)}</b></td>
                    <td>${esc(t.itemName)} <span class="sz-muted">Lv.${t.weaponLv || 0}</span></td>
                    <td style="font-family:monospace;color:#fde68a;">${fmtNum(t.grossCoins)}g</td>
                    <td style="color:#fca5a5;">-${fmtNum(t.taxCoins)}g (${t.taxPct}%)</td>
                    <td style="font-family:monospace;color:#6ee7b7;font-weight:800;">+${fmtNum(t.netCoins)}g</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `;
      }
    }
  }

  function renderOverviewPanel() {
    const st = UI.state;
    const barEl = document.getElementById('sz-overview-bar');
    const bodyEl = document.getElementById('sz-overview-body');
    if (!st || !barEl || !bodyEl) return;

    const stats = st.stats || {};
    const gross = Math.max(0, Number(stats.totalGrossTransferred || 0));
    const tax = Math.max(0, Number(stats.totalEstimatedTax || 0));
    const net = Math.max(0, Number(stats.totalNetReceived || 0));
    const decoyCnt = Math.max(0, Number(stats.totalDecoysBought || 0));
    const decoySpent = Math.max(0, Number(stats.totalDecoySpent || 0));
    const wpCost = Math.max(0, Number(stats.totalWeaponCost || 0));
    const cancelLost = Math.max(0, Number(stats.totalCancelDepositLost || 0));
    const otherCost = wpCost + cancelLost;
    const totalOutflow = net + tax + decoySpent + otherCost;

    const pct = (v) => totalOutflow > 0 ? Math.max(0, (v / totalOutflow) * 100) : 0;
    const netPct = pct(net);
    const taxPct = pct(tax);
    const decPct = pct(decoySpent);
    const othPct = pct(otherCost);

    const recentDecoys = Array.isArray(stats.recentDecoys) ? stats.recentDecoys : [];
    const recentTransfers = Array.isArray(stats.recentTransfers) ? stats.recentTransfers : [];
    const decCntEl = document.getElementById('sz-ov-decoy-cnt');
    const trCntEl = document.getElementById('sz-ov-tr-cnt');
    if (decCntEl) decCntEl.textContent = `(${decoyCnt})`;
    if (trCntEl) trCntEl.textContent = `(${recentTransfers.length})`;

    barEl.innerHTML = `
      <div class="sz-ov-summary-strip">
        <div class="sz-ov-bar">
          ${totalOutflow > 0 ? `
            <div class="sz-ov-seg is-net" style="width:${netPct.toFixed(2)}%;" title="เงินที่ได้สุทธิ ${fmtNum(net)}g (${netPct.toFixed(1)}%)"></div>
            <div class="sz-ov-seg is-tax" style="width:${taxPct.toFixed(2)}%;" title="ภาษีตลาดที่เสีย ${fmtNum(tax)}g (${taxPct.toFixed(1)}%)"></div>
            <div class="sz-ov-seg is-decoy" style="width:${Math.max(decoySpent > 0 ? 0.6 : 0, decPct).toFixed(2)}%;" title="ซื้อของสุ่มพรางตัว ${fmtNum(decoySpent)}g (${decPct.toFixed(2)}%)"></div>
            ${otherCost > 0 ? `<div class="sz-ov-seg is-other" style="width:${Math.max(0.5, othPct).toFixed(2)}%;" title="ต้นทุนอื่นๆ ${fmtNum(otherCost)}g"></div>` : ''}
          ` : '<div class="sz-ov-seg is-empty" style="width:100%;"></div>'}
        </div>
        <div class="sz-ov-legend">
          <span class="sz-ov-leg-item"><i class="sz-dot is-net"></i> เงินที่ได้สุทธิ: <b style="color:#6ee7b7;font-family:monospace;">+${fmtNum(net)} g</b> <span class="sz-muted">(${netPct.toFixed(1)}%)</span></span>
          <span class="sz-ov-leg-item"><i class="sz-dot is-tax"></i> ภาษีตลาดที่เสียทั้งหมด: <b style="color:#fca5a5;font-family:monospace;">-${fmtNum(tax)} g</b> <span class="sz-muted">(${taxPct.toFixed(1)}%)</span></span>
          <span class="sz-ov-leg-item"><i class="sz-dot is-decoy"></i> ของที่ซื้อแบบสุ่ม: <b style="color:#fde68a;font-family:monospace;">${fmtNum(decoyCnt)} ชิ้น · -${fmtNum(decoySpent)} g</b> <span class="sz-muted">(${decPct.toFixed(2)}%)</span></span>
          ${otherCost > 0 ? `<span class="sz-ov-leg-item"><i class="sz-dot is-other"></i> อาวุธ/มัดจำยกเลิก: <b style="color:#c4b5fd;font-family:monospace;">-${fmtNum(otherCost)} g</b></span>` : ''}
        </div>
      </div>
    `;

    if (UI.overviewTab === 'receivers') {
      const byRecObj = (stats.byReceiver && typeof stats.byReceiver === 'object') ? stats.byReceiver : {};
      const rows = Object.values(byRecObj)
        .filter(r => r && r.receiverCharName)
        .sort((a, b) => (Number(b.netCoins || 0) - Number(a.netCoins || 0)));

      if (rows.length === 0) {
        bodyEl.innerHTML = '<div class="sz-muted" style="text-align:center;padding:14px;">ยังไม่มีประวัติการโอนเงินเข้าตัวรับ</div>';
        return;
      }

      const totCount = rows.reduce((s, r) => s + Number(r.count || 0), 0);
      const totGross = rows.reduce((s, r) => s + Number(r.grossCoins || 0), 0);
      const totTax = rows.reduce((s, r) => s + Number(r.taxCoins || 0), 0);
      const totNet = rows.reduce((s, r) => s + Number(r.netCoins || 0), 0);

      bodyEl.innerHTML = `
        <div class="sz-table-wrap" style="max-height:220px;">
          <table class="sz-table">
            <thead>
              <tr>
                <th>👑 ตัวรับเงิน</th>
                <th style="text-align:right;">จำนวนครั้ง</th>
                <th style="text-align:right;">ยอดตั้งขาย (Gross)</th>
                <th style="text-align:right;">ภาษีตลาดที่เสีย</th>
                <th style="text-align:right;">เงินที่ได้สุทธิ</th>
                <th style="text-align:right;">สัดส่วน</th>
              </tr>
            </thead>
            <tbody>
              ${rows.map(r => {
                const share = totNet > 0 ? ((Number(r.netCoins || 0) / totNet) * 100).toFixed(1) : '0.0';
                return `
                  <tr>
                    <td><b style="color:#f8fafc;">👑 ${esc(r.receiverCharName)}</b></td>
                    <td style="text-align:right;font-family:monospace;">${fmtNum(r.count)} ครั้ง</td>
                    <td style="text-align:right;font-family:monospace;color:#fde68a;">${fmtNum(r.grossCoins)} g</td>
                    <td style="text-align:right;font-family:monospace;color:#fca5a5;">-${fmtNum(r.taxCoins)} g</td>
                    <td style="text-align:right;font-family:monospace;color:#6ee7b7;font-weight:900;">+${fmtNum(r.netCoins)} g</td>
                    <td style="text-align:right;"><span class="sz-pill green">${share}%</span></td>
                  </tr>
                `;
              }).join('')}
              <tr class="sz-total-row">
                <td><b>รวมทั้งหมด (${rows.length} ตัวรับ)</b></td>
                <td style="text-align:right;font-family:monospace;"><b>${fmtNum(totCount)} ครั้ง</b></td>
                <td style="text-align:right;font-family:monospace;color:#fde68a;"><b>${fmtNum(totGross)} g</b></td>
                <td style="text-align:right;font-family:monospace;color:#fca5a5;"><b>-${fmtNum(totTax)} g</b></td>
                <td style="text-align:right;font-family:monospace;color:#6ee7b7;"><b>+${fmtNum(totNet)} g</b></td>
                <td style="text-align:right;"><b>100%</b></td>
              </tr>
            </tbody>
          </table>
        </div>
      `;
    } else if (UI.overviewTab === 'decoys') {
      const avgPrice = decoyCnt > 0 ? Math.round(decoySpent / decoyCnt) : 0;
      bodyEl.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <span class="sz-pill gold">🎭 ซื้อสุ่มสะสมทั้งหมด ${fmtNum(decoyCnt)} ชิ้น</span>
          <span class="sz-pill sky">💸 ยอดจ่ายซื้อสุ่มรวม ${fmtNum(decoySpent)} g</span>
          <span class="sz-pill muted">⚖️ เฉลี่ย ${fmtNum(avgPrice)} g/ชิ้น</span>
        </div>
        ${recentDecoys.length === 0
          ? '<div class="sz-muted" style="text-align:center;padding:14px;">ยังไม่มีรายละเอียดรายการซื้อสุ่มรอบใหม่ (รายการซื้อสุ่มถัดไปจะถูกบันทึกแสดงชื่อไอเทมและราคาที่นี่ครบถ้วน)</div>'
          : `
            <div class="sz-table-wrap" style="max-height:220px;">
              <table class="sz-table">
                <thead>
                  <tr>
                    <th>เวลา</th>
                    <th>ตัวเด็กที่ซื้อ</th>
                    <th>ของที่ซื้อแบบสุ่ม</th>
                    <th style="text-align:right;">จำนวน</th>
                    <th style="text-align:right;">ราคาที่จ่าย</th>
                    <th>ซื้อจากผู้เล่น</th>
                  </tr>
                </thead>
                <tbody>
                  ${recentDecoys.map(d => `
                    <tr>
                      <td style="white-space:nowrap;">${fmtClock(d.time)}</td>
                      <td><b>${esc(d.senderCharName)}</b></td>
                      <td style="color:#fef3c7;font-weight:700;">🎭 ${esc(d.itemName)}</td>
                      <td style="text-align:right;font-family:monospace;">×${fmtNum(d.qty || 1)}</td>
                      <td style="text-align:right;font-family:monospace;color:#fde68a;font-weight:800;">-${fmtNum(d.totalSpent)} g</td>
                      <td class="sz-muted">${esc(d.sellerName || 'ผู้เล่นอื่น')}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `
        }
      `;
    } else {
      if (recentTransfers.length === 0) {
        bodyEl.innerHTML = '<div class="sz-muted" style="text-align:center;padding:14px;">ยังไม่มีประวัติการซื้ออาวุธโอนเงิน</div>';
        return;
      }
      bodyEl.innerHTML = `
        <div class="sz-table-wrap" style="max-height:220px;">
          <table class="sz-table">
            <thead>
              <tr>
                <th>เวลา</th>
                <th>ตัวเด็ก ➔ ตัวรับ</th>
                <th>อาวุธ</th>
                <th style="text-align:right;">ราคาตั้ง</th>
                <th style="text-align:right;">ภาษีที่เสีย</th>
                <th style="text-align:right;">รับสุทธิ</th>
              </tr>
            </thead>
            <tbody>
              ${recentTransfers.map(t => `
                <tr>
                  <td style="white-space:nowrap;">${fmtClock(t.time)}</td>
                  <td><b>${esc(t.senderCharName)}</b> ➔ <b style="color:#6ee7b7;">${esc(t.receiverCharName)}</b></td>
                  <td>${esc(t.itemName)} <span class="sz-muted">Lv.${t.weaponLv || 0}</span></td>
                  <td style="text-align:right;font-family:monospace;color:#fde68a;">${fmtNum(t.grossCoins)} g</td>
                  <td style="text-align:right;font-family:monospace;color:#fca5a5;">-${fmtNum(t.taxCoins)} g (${t.taxPct}%)</td>
                  <td style="text-align:right;font-family:monospace;color:#6ee7b7;font-weight:800;">+${fmtNum(t.netCoins)} g</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
  }

  async function fetchState(force = false) {
    try {
      const st = await api('/state');
      UI.state = st;
      updateTabBadge(st);
      if (isTabVisible() || force) {
        mountShell();
        renderDynamicState();
      }
    } catch (_) {}
  }

  async function handleSaveConfig() {
    const btn = document.getElementById('sz-btn-save-cfg');
    if (btn) btn.disabled = true;
    try {
      const payload = readFormConfig();
      const res = await api('/config', payload);
      UI.dirtyForm = false;
      UI.state = res.state;
      renderDynamicState();
      toast('💾 บันทึกการตั้งค่า Newรวมเงิน (Beta) เรียบร้อยแล้ว');
    } catch (e) {
      toast('⚠️ บันทึกไม่สำเร็จ: ' + e.message);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function handleStart() {
    try {
      const payload = readFormConfig();
      const res = await api('/start', payload);
      UI.dirtyForm = false;
      UI.state = res.state;
      renderDynamicState();
      toast('🚀 เปิดระบบออโต้ค้างไว้เรียบร้อย! ระบบจะทำงานอัตโนมัติทันทีที่กด Start Bot จนกว่าจะกดปิด');
    } catch (e) {
      toast('⚠️ ' + e.message);
    }
  }

  async function handleStop() {
    try {
      const res = await api('/stop', {});
      UI.state = res.state;
      renderDynamicState();
      toast('⏹️ ปิดระบบออโต้และล้างคิวเรียบร้อยแล้ว');
    } catch (e) {
      toast('⚠️ ' + e.message);
    }
  }

  async function handleQueueNow(profileId) {
    try {
      if (UI.dirtyForm) {
        await api('/config', readFormConfig());
        UI.dirtyForm = false;
      }
      const res = await api('/queue-now', profileId ? { profileId } : {});
      UI.state = res.state;
      renderDynamicState();
      toast(`📥 เพิ่มเข้าคิวเรียบร้อย ${res.added} ตัวละคร!`);
    } catch (e) {
      toast('⚠️ ' + e.message);
    }
  }

  async function handleClearHistory() {
    try {
      const res = await api('/clear-history', {});
      UI.state = res.state;
      renderDynamicState();
      toast('🧹 ล้างบันทึกประวัติแล้ว');
    } catch (e) {
      toast('⚠️ ' + e.message);
    }
  }

  async function handleResetStats() {
    if (!window.confirm('ต้องการรีเซ็ตตัวเลขยอดสรุปสะสมทั้งหมด (เงินสุทธิ, ภาษี, ของที่ซื้อสุ่ม, แยกตัวรับ) กลับเป็น 0 ใช่หรือไม่?')) return;
    try {
      const res = await api('/reset-stats', {});
      UI.state = res.state;
      renderDynamicState();
      toast('🔄 รีเซ็ตยอดสรุปสะสมทั้งหมดเป็น 0 เรียบร้อยแล้ว');
    } catch (e) {
      toast('⚠️ ' + e.message);
    }
  }

  function onTabShown() {
    mountShell();
    fetchState(true);
  }
  window.StealthConsolidate = { onTabShown };

  function boot() {
    window.addEventListener('pm-main-tab-changed', (ev) => {
      if (ev?.detail?.tabName === 'stealth-zeny') {
        onTabShown();
      }
    });
    if (isTabVisible()) {
      onTabShown();
    } else {
      fetchState(false);
    }
    UI.pollTimer = setInterval(() => {
      fetchState(false);
    }, 3000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
