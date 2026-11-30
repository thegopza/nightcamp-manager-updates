// manager/public/stealth_consolidate.js — UI for "🛡️ Newรวมเงิน (Beta)" Stealth Market Consolidation
(function initStealthConsolidateUI() {
  'use strict';

  const UI = {
    mounted: false,
    state: null,
    pollTimer: null,
    dirtyForm: false,
    saving: false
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
    if (running > 0) {
      badge.textContent = `🟢 ${running}${qLen ? '+' + qLen : ''}`;
      badge.style.background = 'rgba(16,185,129,0.32)';
      badge.style.color = '#a7f3d0';
    } else if (st.config?.enabled) {
      badge.textContent = 'ON';
      badge.style.background = 'rgba(16,185,129,0.24)';
      badge.style.color = '#6ee7b7';
    } else {
      badge.textContent = 'Beta';
      badge.style.background = 'rgba(16,185,129,0.22)';
      badge.style.color = '#6ee7b7';
    }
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
            <div>
              <div class="sz-title-row">
                <span style="font-size:22px;">🛡️</span>
                <h2 class="sz-title">Newรวมเงิน (Beta) — ระบบทยอยโยกเงินเนียนผ่านตลาดกลาง</h2>
                <span id="sz-engine-pill" class="sz-status-pill">⏸️ หยุดพัก</span>
              </div>
              <p class="sz-subtitle">
                โยกเงินข้ามแชนเนลโดย<b>ไม่ต้องเทรดตรง (P2P) และไม่ต้องย้าย CH</b>: เมื่อตัวเด็กเงินครบตามเงื่อนไข ระบบจะจัดคิวค่อยๆ ซื้อของสุ่มราคาถูกจากผู้เล่นอื่นสลับกับซื้อ<b>อาวุธเวลสูงราคาถูก</b>ที่ตัวรับเงินหลายตัวทยอยตั้งขาย (JIT Listing) พร้อมคำนวณภาษี 10%/15% และแบ่งยอดแบบสุ่มไม่ซ้ำกันในกรอบ 1–30 นาที ระหว่างรอตัวละครจะกลับไปฟาร์มต่อตามปกติ!
              </p>
            </div>
            <div class="sz-actions">
              <button type="button" class="sz-btn green" id="sz-btn-start">🚀 เปิดระบบ Auto-Queue</button>
              <button type="button" class="sz-btn danger" id="sz-btn-stop" style="display:none;">⏹️ หยุด &amp; ล้างคิว</button>
              <button type="button" class="sz-btn gold" id="sz-btn-queue-all">➕ ดึงตัวที่ครบเงื่อนไขเข้าคิวทันที</button>
              <button type="button" class="sz-btn ghost" id="sz-btn-refresh">🔄 รีเฟรช</button>
            </div>
          </div>
        </div>

        <!-- KPI STRIP -->
        <div class="sz-kpi-grid" id="sz-kpi-grid"></div>

        <!-- 2-COLUMN WORKSPACE -->
        <div class="sz-main-grid">
          <!-- LEFT COLUMN: RECEIVERS & SENDERS -->
          <div class="sz-col">
            <div class="sz-card">
              <div class="sz-card-head">
                <div>
                  <div class="sz-card-title">👑 เลือก "ตัวรับเงิน" (เลือกได้กี่ตัวก็ได้ · แยกเซิร์ฟอัตโนมัติ)</div>
                  <div class="sz-muted">ตัวละครที่ไม่ได้ติ๊กเป็นตัวรับเงิน จะทำหน้าที่เป็น "ตัวเด็ก" ทยอยโยกเงินเข้าตัวรับในเซิร์ฟเดียวกันให้อัตโนมัติ</div>
                </div>
                <span id="sz-rec-count-pill" class="sz-pill green">เลือกแล้ว 0 ตัว</span>
              </div>
              <div id="sz-receivers-box"><div class="sz-muted">กำลังโหลดรายชื่อตัวละคร...</div></div>
            </div>

            <div class="sz-card">
              <div class="sz-card-head">
                <div>
                  <div class="sz-card-title">🚜 รายชื่อ "ตัวเด็ก" (Senders) &amp; ความคืบหน้าสู่เงื่อนไข</div>
                  <div class="sz-muted">เมื่อเงินติดตัว (ไม่ผูกตัว) ถึงเงื่อนไข ระบบจะจัดเข้าคิวทยอยโยกเงินโดยอัตโนมัติ หรือกด ➕ เข้าคิวเองได้</div>
                </div>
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
                  <div class="sz-muted">ปรับแล้วกด "💾 บันทึกการตั้งค่า" ได้ตลอดเวลา</div>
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
                  <input type="checkbox" id="sz-cfg-vault">
                  <span>🏦 นับรวมและเบิกเงินจากคลังร่วมของตัวเด็กด้วย (เฉพาะตัวเด็กที่มี Premium)</span>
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
    `;

    // Bind static buttons
    document.getElementById('sz-btn-start').onclick = handleStart;
    document.getElementById('sz-btn-stop').onclick = handleStop;
    document.getElementById('sz-btn-queue-all').onclick = () => handleQueueNow(null);
    document.getElementById('sz-btn-refresh').onclick = () => fetchState(true);
    document.getElementById('sz-btn-save-cfg').onclick = handleSaveConfig;
    document.getElementById('sz-btn-clear-logs').onclick = handleClearHistory;

    const formIds = [
      'sz-cfg-trigger', 'sz-cfg-keep', 'sz-cfg-dur-min', 'sz-cfg-dur-max',
      'sz-cfg-dec-min', 'sz-cfg-dec-max', 'sz-cfg-dec-price',
      'sz-cfg-rec-min', 'sz-cfg-rec-max', 'sz-cfg-wp-min', 'sz-cfg-wp-max',
      'sz-cfg-wp-price', 'sz-cfg-conc', 'sz-cfg-cd',
      'sz-cfg-highlv', 'sz-cfg-claim', 'sz-cfg-clean', 'sz-cfg-vault'
    ];
    formIds.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => { UI.dirtyForm = true; renderSimulatorPreview(); });
      el.addEventListener('change', () => { UI.dirtyForm = true; renderSimulatorPreview(); });
    });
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
      preferHighLvWeapon: chk('sz-cfg-highlv'),
      autoClaimReceiverMail: chk('sz-cfg-claim'),
      autoCleanSenderWeapons: chk('sz-cfg-clean'),
      withdrawSenderVault: chk('sz-cfg-vault')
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
    setChk('sz-cfg-highlv', cfg.preferHighLvWeapon);
    setChk('sz-cfg-claim', cfg.autoClaimReceiverMail);
    setChk('sz-cfg-clean', cfg.autoCleanSenderWeapons);
    setChk('sz-cfg-vault', cfg.withdrawSenderVault);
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

    box.innerHTML = `
      <div>🧮 <b>จำลองสูตรคำนวณภาษี &amp; การกระจายยอดต่อ 1 รอบของตัวเด็ก:</b></div>
      <div style="margin-top:4px;color:#e2e8f0;">
        • ตัวเด็กครบ <b style="color:#fde68a;">${fmtNum(f.triggerCoins)}g</b> − เหลือติดตัว <b>${fmtNum(f.keepCoins)}g</b> = งบโยก <b style="color:#7dd3fc;">${fmtNum(spendable)}g</b><br>
        • ซื้อสุ่มเนียนๆ ~<b>${avgDecoys} ชิ้น</b> (~${fmtNum(estDecoyCost)}g) ➔ เหลือซื้ออาวุธตัวรับ ~<b style="color:#fde68a;">${fmtNum(forReceivers)}g</b> แบ่งไป ~<b>${estRecSplit} ตัวรับ</b> (~${fmtNum(avgPerWeapon)}g/ชิ้น · มัดจำวางขาย 2% ≈ ${fmtNum(estDepositPerWeapon)}g/ชิ้น)<br>
        • หักภาษีตลาดกลาง (${avgTax}% · VIP 10% / Free 15%) ≈ <span style="color:#fca5a5;">-${fmtNum(estTax)}g</span> ➔ ตัวรับได้รับสุทธิรวม ≈ <b style="color:#6ee7b7;">${fmtNum(estNet)}g</b> · ทยอยจบใน <b>${f.durationMinMinutes}–${f.durationMaxMinutes} นาที</b>
      </div>
    `;
  }

  function renderDynamicState() {
    const st = UI.state;
    if (!st) return;
    const cfg = st.config || {};
    const stats = st.stats || {};
    const profiles = Array.isArray(st.profiles) ? st.profiles : [];
    const queue = Array.isArray(st.queue) ? st.queue : [];
    const cycles = Array.isArray(st.activeCycles) ? st.activeCycles : [];

    updateTabBadge(st);
    applyConfigToForm(cfg);
    renderSimulatorPreview();

    // Hero status & buttons
    const pill = document.getElementById('sz-engine-pill');
    const btnStart = document.getElementById('sz-btn-start');
    const btnStop = document.getElementById('sz-btn-stop');
    const isActive = Boolean(cfg.enabled || st.runningCyclesCount > 0);
    if (pill) {
      pill.className = 'sz-status-pill' + (isActive ? ' is-running' : '');
      pill.textContent = cfg.enabled
        ? `🟢 กำลังเฝ้าคิวอัตโนมัติ (กำลังทำ ${st.runningCyclesCount} · คิวรอ ${queue.length})`
        : (st.runningCyclesCount > 0 ? `🟡 กำลังทำรอบค้าง (${st.runningCyclesCount})` : '⏸️ หยุดพัก');
    }
    if (btnStart) btnStart.style.display = cfg.enabled ? 'none' : '';
    if (btnStop) btnStop.style.display = (cfg.enabled || st.runningCyclesCount > 0 || queue.length > 0) ? '' : 'none';

    // KPIs
    const kpiGrid = document.getElementById('sz-kpi-grid');
    if (kpiGrid) {
      kpiGrid.innerHTML = `
        <div class="sz-kpi green">
          <div class="sz-kpi-lbl">ยอดรับสุทธิสะสม (หลังหักภาษี)</div>
          <div class="sz-kpi-val">${fmtNum(stats.totalNetReceived)} g</div>
          <div class="sz-kpi-sub">Gross ${fmtNum(stats.totalGrossTransferred)}g · ภาษีรวม -${fmtNum(stats.totalEstimatedTax)}g</div>
        </div>
        <div class="sz-kpi gold">
          <div class="sz-kpi-lbl">จำนวนรอบสำเร็จ / ซื้อสุ่มเนียนๆ</div>
          <div class="sz-kpi-val">${fmtNum(stats.totalCyclesCompleted)} รอบ · ${fmtNum(stats.totalDecoysBought)} ชิ้น</div>
          <div class="sz-kpi-sub">ยอดซื้อสุ่มเนียนรวม ${fmtNum(stats.totalDecoySpent)}g · ซื้ออาวุธ ${fmtNum(stats.totalWeaponsAcquired)} ชิ้น</div>
        </div>
        <div class="sz-kpi sky">
          <div class="sz-kpi-lbl">คิวกำลังทยอยทำงาน / คิวรอ</div>
          <div class="sz-kpi-val">${st.runningCyclesCount} / ${queue.length}</div>
          <div class="sz-kpi-sub">รายการวางขายค้าง ${st.activeListingsCount} · รอรับจดหมาย ${st.pendingMailClaimsCount}</div>
        </div>
        <div class="sz-kpi amber">
          <div class="sz-kpi-lbl">ตัวรับเงินที่เลือก / ตัวเด็กที่เข้าเงื่อนไข</div>
          <div class="sz-kpi-val">${profiles.filter(p => p.isReceiver).length} ตัวรับ · ${profiles.filter(p => p.meetsTrigger).length} พร้อม</div>
          <div class="sz-kpi-sub">เงื่อนไขเริ่ม ${fmtNum(cfg.triggerCoins)}g · เหลือติดตัว ${fmtNum(cfg.keepCoins)}g</div>
        </div>
      `;
    }

    // Group profiles by server
    const byServer = new Map();
    for (const p of profiles) {
      if (!byServer.has(p.serverKey)) byServer.set(p.serverKey, { key: p.serverKey, label: p.serverLabel, items: [] });
      byServer.get(p.serverKey).items.push(p);
    }
    const serverGroups = Array.from(byServer.values()).sort((a, b) => a.label.localeCompare(b.label));

    // Receivers multi-select box
    const recCountPill = document.getElementById('sz-rec-count-pill');
    const selectedRecCount = profiles.filter(p => p.isReceiver).length;
    if (recCountPill) recCountPill.textContent = `เลือกแล้ว ${selectedRecCount} ตัว`;

    const recBox = document.getElementById('sz-receivers-box');
    if (recBox) {
      if (profiles.length === 0) {
        recBox.innerHTML = '<div class="sz-muted">ยังไม่มีโปรไฟล์ในหน้า Manager</div>';
      } else {
        recBox.innerHTML = serverGroups.map(g => `
          <div class="sz-server-group">
            <div class="sz-server-tag">🌐 ${esc(g.label)} (${g.items.filter(x => x.isReceiver).length} ตัวรับ / ${g.items.length} จอ)</div>
            <div class="sz-rec-grid">
              ${g.items.map(p => `
                <label class="sz-rec-chip ${p.isReceiver ? 'is-selected' : ''}">
                  <input type="checkbox" data-sz-toggle-rec="${esc(p.profileId)}" ${p.isReceiver ? 'checked' : ''}>
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:800;color:#f8fafc;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                      ${p.isOnline ? '🟢' : '⚫'} ${esc(p.charName)} <span class="sz-muted">Lv.${p.baseLv}</span>
                    </div>
                    <div style="font-size:11px;color:#fde68a;font-family:monospace;margin-top:2px;">${fmtNum(p.freeGold)} g</div>
                    <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:3px;">
                      <span class="sz-pill ${p.hasPremium ? 'gold' : 'muted'}">${p.hasPremium ? 'VIP ภาษี 10%' : 'Free ภาษี 15%'}</span>
                      ${!p.canMarket && p.isOnline ? `<span class="sz-pill red">🔒 ${esc(p.tradeLockMsg)}</span>` : ''}
                    </div>
                  </div>
                </label>
              `).join('')}
            </div>
          </div>
        `).join('');

        recBox.querySelectorAll('[data-sz-toggle-rec]').forEach(chk => {
          chk.onchange = async () => {
            const pid = chk.getAttribute('data-sz-toggle-rec');
            const cur = new Set(UI.state?.config?.receiverProfileIds || []);
            if (chk.checked) cur.add(pid);
            else cur.delete(pid);
            try {
              const res = await api('/config', { receiverProfileIds: Array.from(cur) });
              UI.state = res.state;
              renderDynamicState();
            } catch (e) { toast('⚠️ ' + e.message); }
          };
        });
      }
    }

    // Senders box (all non-receivers)
    const sndBox = document.getElementById('sz-senders-box');
    if (sndBox) {
      const senders = profiles
        .filter(p => !p.isReceiver)
        .sort((a, b) => (b.meetsTrigger ? 1 : 0) - (a.meetsTrigger ? 1 : 0) || (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0) || (b.spendableCoins - a.spendableCoins));

      if (senders.length === 0) {
        sndBox.innerHTML = '<div class="sz-muted">ไม่มีตัวเด็กเหลืออยู่ (ทุกจอถูกเลือกเป็นตัวรับเงินหมดแล้ว)</div>';
      } else {
        sndBox.innerHTML = `
          <div class="sz-table-wrap">
            <table class="sz-table">
              <thead>
                <tr>
                  <th>ตัวเด็ก / เซิร์ฟ</th>
                  <th>เงินพร้อมโยก</th>
                  <th>สถานะ</th>
                  <th style="text-align:right;">คิว / ยกเว้น</th>
                </tr>
              </thead>
              <tbody>
                ${senders.map(p => {
                  const pct = Math.min(100, Math.round((p.spendableCoins / Math.max(1, cfg.triggerCoins)) * 100));
                  let stHtml = '<span class="sz-pill muted">รอเงินครบ</span>';
                  if (p.isExcluded) stHtml = '<span class="sz-pill muted">🚫 ยกเว้น</span>';
                  else if (p.activeCycleId) stHtml = '<span class="sz-pill green">🔄 กำลังทยอยซื้อ</span>';
                  else if (p.queuePos > 0) stHtml = `<span class="sz-pill sky">⏳ คิวที่ #${p.queuePos}</span>`;
                  else if (p.cooldownLeftSec > 0) stHtml = `<span class="sz-pill muted">🧊 พัก ${Math.ceil(p.cooldownLeftSec / 60)}น.</span>`;
                  else if (!p.isOnline) stHtml = '<span class="sz-pill muted">⚫ ออฟไลน์</span>';
                  else if (!p.canMarket) stHtml = `<span class="sz-pill red">🔒 ${esc(p.tradeLockMsg)}</span>`;
                  else if (p.meetsTrigger) stHtml = '<span class="sz-pill gold">✨ ครบเงื่อนไขพร้อมเข้าคิว</span>';
                  return `
                    <tr>
                      <td>
                        <div style="font-weight:800;color:#f8fafc;">${p.isOnline ? '🟢' : '⚫'} ${esc(p.charName)} <span class="sz-muted">Lv.${p.baseLv}</span></div>
                        <div class="sz-muted" style="font-size:10.5px;">${esc(p.serverLabel)} · ${esc(p.profileName)}</div>
                      </td>
                      <td>
                        <div style="font-family:monospace;font-weight:800;color:${p.meetsTrigger ? '#fde68a' : '#e2e8f0'};">${fmtNum(p.spendableCoins)} g</div>
                        <div class="sz-prog-bar"><div class="sz-prog-fill ${pct >= 100 ? 'is-ready' : ''}" style="width:${pct}%;"></div></div>
                      </td>
                      <td>${stHtml}</td>
                      <td style="text-align:right;white-space:nowrap;">
                        <button type="button" class="sz-btn gold sm" data-sz-qnow="${esc(p.profileId)}" ${(!p.canMarket || p.activeCycleId || p.queuePos > 0 || p.spendableCoins < (cfg.keepCoins + 10000)) ? 'disabled' : ''}>➕ เข้าคิว</button>
                        <button type="button" class="sz-btn ghost sm" data-sz-excl="${esc(p.profileId)}" title="${p.isExcluded ? 'ยกเลิกการยกเว้น' : 'ยกเว้นตัวนี้ไม่ให้ดึงเงิน'}">${p.isExcluded ? '✅ เปิดใช้' : '🚫'}</button>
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
        cHtml = '<div class="sz-muted" style="padding:14px 4px;text-align:center;">ยังไม่มีรอบกำลังทำงาน — เลือกตัวรับเงินด้านซ้าย แล้วกด <b>🚀 เปิดระบบ Auto-Queue</b> หรือ <b>➕ เข้าคิว</b> ได้เลย</div>';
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

    // Recent Transfers Table
    const trBox = document.getElementById('sz-transfers-box');
    if (trBox) {
      const trs = Array.isArray(stats.recentTransfers) ? stats.recentTransfers.slice(0, 25) : [];
      if (trs.length === 0) {
        trBox.innerHTML = '';
      } else {
        trBox.innerHTML = `
          <div style="font-size:12px;font-weight:800;color:#fde68a;margin-bottom:6px;">📊 ประวัติการซื้ออาวุธโอนเงินล่าสุด (${trs.length} รายการ)</div>
          <div class="sz-table-wrap" style="max-height:200px;">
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
      toast('🚀 เปิดระบบ Newรวมเงิน (Beta) แล้ว! ระบบจะทยอยจัดคิวตัวเด็กให้อัตโนมัติ');
    } catch (e) {
      toast('⚠️ ' + e.message);
    }
  }

  async function handleStop() {
    try {
      const res = await api('/stop', {});
      UI.state = res.state;
      renderDynamicState();
      toast('⏹️ หยุดระบบและล้างคิวเรียบร้อยแล้ว');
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
