// manager/public/nc_item_sniper.js — Access-Only Market Item & Rune Sniper Tab
(function () {
  'use strict';

  const API = '/api/nc-item-sniper';
  let unlocked = Boolean(window.__secretItemSniperUnlocked);
  let stateData = null;
  let catalog = null;
  let pollTimer = null;
  let activeSubTab = 'rules'; // 'rules' | 'matches' | 'history'
  let busyScan = false;
  let draftRule = null;
  let showBuyerPicker = false;

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtZ(n) {
    return (Number(n) || 0).toLocaleString('en-US') + ' z';
  }

  function fmtTime(ts) {
    if (!ts) return '-';
    const d = new Date(Number(ts));
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function toast(msg, type = 'info') {
    if (typeof window.showToast === 'function') {
      window.showToast(msg, type);
    }
  }

  function playAlertSound() {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
    } catch (_) {}
  }

  function isTabVisible() {
    const pane = document.getElementById('item-sniper-pane');
    return Boolean(pane && pane.classList.contains('active'));
  }

  async function apiCall(subPath, opts = {}) {
    const res = await fetch(`${API}${subPath}`, {
      headers: { 'Content-Type': 'application/json' },
      ...opts
    });
    const data = await res.json().catch(() => ({ success: false, error: 'invalid_json' }));
    if (res.status === 403) {
      unlocked = false;
      stopPolling();
      throw new Error(data.message || 'ไม่มีสิทธิ์เข้าถึงหน้านี้');
    }
    return data;
  }

  async function ensureCatalog() {
    if (catalog) return catalog;
    const res = await apiCall('/catalog');
    if (res && res.success && res.catalog) {
      catalog = res.catalog;
    }
    return catalog;
  }

  async function refreshState() {
    if (!unlocked) return;
    try {
      const prevCount = Number(stateData?.stats?.totalBoughtCount || 0);
      const res = await apiCall('/state');
      if (res && res.success) {
        stateData = res;
        const tabCnt = document.getElementById('tab-count-item-sniper');
        if (tabCnt) {
          const activeRules = (res.config?.rules || []).filter(r => r.enabled).length;
          tabCnt.textContent = String(activeRules);
        }
        const nextCount = Number(res.stats?.totalBoughtCount || 0);
        if (nextCount > prevCount && prevCount > 0 && res.config?.soundAlert) {
          playAlertSound();
        }
        render();
      }
    } catch (e) {
      render();
    }
  }

  function startPolling() {
    if (pollTimer || !unlocked) return;
    pollTimer = setInterval(() => {
      if (unlocked && isTabVisible()) {
        refreshState();
      }
    }, 3000);
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function makeBlankRule(preset = '') {
    if (preset === 'echo_gold') {
      return {
        id: '',
        enabled: true,
        name: 'รูนก้อง I ทอง',
        category: 'rune',
        itemId: '',
        itemQuery: '',
        server: '',
        mode: 'inherit',
        maxPrice: 1000000,
        targetQty: 0,
        boughtQty: 0,
        runeKind: 'echo',
        runeTiers: [1],
        runeGrade: 'gold',
        minRollPct: 5,
        maxRollPct: 10,
        minDrawbackRollPct: null,
        slot: '',
        minGrade: -1,
        minRefine: 0,
        minScore: 0,
        luck: '',
        taint: '',
        minDurability: 0,
        optMatchMode: 'all',
        optMinCount: 1,
        optionRules: [],
        baseStatRules: []
      };
    }
    return {
      id: '',
      enabled: true,
      name: '',
      category: 'rune',
      itemId: '',
      itemQuery: '',
      server: '',
      mode: 'inherit',
      maxPrice: 500000,
      targetQty: 0,
      boughtQty: 0,
      runeKind: 'echo',
      runeTiers: [1],
      runeGrade: 'gold',
      minRollPct: 5,
      maxRollPct: 10,
      minDrawbackRollPct: null,
      slot: '',
      minGrade: -1,
      minRefine: 0,
      minScore: 0,
      luck: '',
      taint: '',
      minDurability: 0,
      optMatchMode: 'all',
      optMinCount: 1,
      optionRules: [],
      baseStatRules: []
    };
  }

  function getRunePreviewText(rule) {
    if (!catalog || !Array.isArray(catalog.runes)) return '';
    const r = catalog.runes.find(x => x.k === rule.runeKind);
    if (!r) return 'เลือกรูนเพื่อดูช่วงค่าสุ่ม';
    if (!r.hasRoll) {
      return `<strong>${esc(r.name)}</strong> ไม่มีค่าสุ่ม % (ใช้ค่าคงที่ของแต่ละขั้น)`;
    }
    const tiers = (rule.runeTiers && rule.runeTiers.length) ? rule.runeTiers : [1, 2, 3];
    const minQ = (rule.minRollPct !== null && rule.minRollPct !== '' && rule.minRollPct !== undefined)
      ? Number(rule.minRollPct) / 100
      : (rule.runeGrade === 'gold' ? 0.05 : rule.runeGrade === 'plain' ? 0 : -0.25);
    const maxQ = (rule.maxRollPct !== null && rule.maxRollPct !== '' && rule.maxRollPct !== undefined)
      ? Number(rule.maxRollPct) / 100
      : 0.10;

    const lines = tiers.map(t => {
      const roman = ['', 'I', 'II', 'III'][t] || t;
      if (Array.isArray(r.base) && r.base[t - 1] !== undefined) {
        const b = r.base[t - 1];
        const vMin = Math.round(b * (1 + minQ) * 100) / 100;
        const vGold = Math.round(b * 1.05 * 100) / 100;
        const vCap = Math.round(b * 1.10 * 100) / 100;
        const vRuleMax = Math.round(b * (1 + maxQ) * 100) / 100;
        return `• ขั้น ${roman} (พื้นฐาน ${b}${r.unit}): ช่วงที่รับ <b>${vMin}${r.unit} – ${vRuleMax}${r.unit}</b> | 🟡 ทองเริ่ม <b>${vGold}${r.unit}</b> · 👑 ตัน <b>${vCap}${r.unit}</b>`;
      }
      return `• ขั้น ${roman}: รับ Roll <b>${Math.round(minQ * 1000) / 10}% – ${Math.round(maxQ * 1000) / 10}%</b>`;
    });
    return `<div><b>📐 คำนวณค่า ${esc(r.name)} (${esc(r.rollLabel || 'โบนัส')})</b> — ช่วงสุ่มเกม −25% ถึง +10% (ทองเริ่ม +5%, ตัน +10%)</div>${lines.join('<br>')}`;
  }

  function summarizeRuleBadges(r) {
    const tags = [];
    if (r.category === 'rune') {
      tags.push(`<span class="ncis-tag ncis-tag-cyan">💎 รูน</span>`);
      const tiers = (r.runeTiers || []).map(t => ['', 'I', 'II', 'III'][t]).join('/');
      if (tiers) tags.push(`<span class="ncis-tag">ขั้น ${tiers}</span>`);
      if (r.runeGrade === 'gold') tags.push(`<span class="ncis-tag ncis-tag-gold">🟡 ทอง (+5%+)</span>`);
      else if (r.runeGrade === 'plain') tags.push(`<span class="ncis-tag ncis-tag-green">🟢 ปกติ (0–4.9%)</span>`);
      if (r.minRollPct !== null && r.minRollPct !== undefined) {
        const maxStr = (r.maxRollPct !== null && r.maxRollPct !== undefined) ? `..${r.maxRollPct}%` : '+';
        tags.push(`<span class="ncis-tag ncis-tag-gold">Roll ≥ ${r.minRollPct}%${maxStr === '+' ? '' : ` (ถึง ${r.maxRollPct}%)`}</span>`);
      }
    } else if (r.category === 'item') {
      tags.push(`<span class="ncis-tag ncis-tag-pink">⚔️ อุปกรณ์</span>`);
      if (r.slot) {
        const sObj = (catalog?.slots || []).find(s => s.id === r.slot);
        tags.push(`<span class="ncis-tag">${esc(sObj?.name || r.slot)}</span>`);
      }
      if (r.minGrade >= 0 && catalog?.grades?.[r.minGrade]) {
        const g = catalog.grades[r.minGrade];
        tags.push(`<span class="ncis-tag" style="color:${g.color};border-color:${g.color}66;">เกรด ≥ ${esc(g.name)}</span>`);
      }
      if (r.minRefine > 0) tags.push(`<span class="ncis-tag">ตีบวก ≥ +${r.minRefine}</span>`);
      if (r.minScore > 0) tags.push(`<span class="ncis-tag">คะแนน ≥ ${r.minScore}</span>`);
      if (r.luck) tags.push(`<span class="ncis-tag ncis-tag-green">โชค ${esc(r.luck)}</span>`);
      if (r.taint === 'none') tags.push(`<span class="ncis-tag">ไม่มีแปดเปื้อน</span>`);
      else if (r.taint) tags.push(`<span class="ncis-tag">แปดเปื้อน: ${esc(r.taint)}</span>`);
      if (Array.isArray(r.optionRules) && r.optionRules.length > 0) {
        for (const op of r.optionRules) {
          const meta = (catalog?.options || []).find(o => o.k === op.k);
          const lbl = meta?.th || op.k;
          const vPart = (op.minVal !== null && op.minVal !== undefined) ? ` ≥ ${op.minVal}` : '';
          const subPart = op.sub ? ` (${op.sub})` : '';
          tags.push(`<span class="ncis-tag ncis-tag-cyan">${esc(lbl + subPart + vPart)}</span>`);
        }
      }
    } else {
      const catNames = { mat: '📦 วัสดุ/การ์ด', pot: '🧪 ยา/ของใช้', pet: '🐾 สัตว์เลี้ยง', look: '👗 แฟชั่น' };
      tags.push(`<span class="ncis-tag ncis-tag-cyan">${catNames[r.category] || r.category}</span>`);
      if (r.itemQuery || r.itemId) tags.push(`<span class="ncis-tag">${esc(r.itemQuery || r.itemId)}</span>`);
    }

    tags.push(`<span class="ncis-tag ncis-tag-gold">งบ ≤ ${fmtZ(r.maxPrice)}</span>`);
    tags.push(`<span class="ncis-tag">รับแล้ว ${r.boughtQty || 0}${r.targetQty > 0 ? ' / ' + r.targetQty : ' (ไม่จำกัด)'}</span>`);
    if (r.server) tags.push(`<span class="ncis-tag">เซิร์ฟ ${esc(r.server)}</span>`);
    return tags.join('');
  }

  function renderMainContent() {
    const pane = document.getElementById('item-sniper-pane');
    if (!pane) return;

    if (!unlocked) {
      pane.innerHTML = `
        <div class="ncis-panel" style="text-align:center;padding:40px 20px;">
          <div style="font-size:34px;margin-bottom:8px;">🔒</div>
          <h3 style="margin:0 0 6px;color:#fef08a;">หน้านี้เปิดให้เฉพาะสิทธิ์ Access เท่านั้น</h3>
          <p style="margin:0;color:#94a3b8;font-size:13px;">พิมพ์โค้ดขอสิทธิ์ในช่องแชทแจ้งปัญหา แล้วรอแอดมินกดยืนยันอนุมัติ</p>
        </div>`;
      return;
    }

    const cfg = stateData?.config || {};
    const stats = stateData?.stats || {};
    const rules = Array.isArray(cfg.rules) ? cfg.rules : [];
    const matches = Array.isArray(stateData?.recentMatches) ? stateData.recentMatches : [];
    const history = Array.isArray(stateData?.history) ? stateData.history : [];
    const online = Array.isArray(stateData?.onlineScreens) ? stateData.onlineScreens : [];
    const selectedBuyers = Array.isArray(cfg.buyerProfileIds) ? cfg.buyerProfileIds : [];

    const activeRulesCount = rules.filter(r => r.enabled).length;
    const isAutoBuy = cfg.mode === 'auto_buy';

    const heroHtml = `
      <div class="ncis-hero">
        <div class="ncis-hero-top">
          <div>
            <div class="ncis-title-row">
              <span style="font-size:22px;">🎯</span>
              <h2 class="ncis-title">Snipe ไอเทม &amp; รูนตลาดกลาง (Access Mode)</h2>
              <span class="ncis-pill ${cfg.enabled ? 'ncis-pill-on' : 'ncis-pill-off'}">
                ${cfg.enabled ? '🟢 กำลังเฝ้าตลาด' : '⏸ พักการทำงาน'}
              </span>
              <span class="ncis-pill ${isAutoBuy ? 'ncis-pill-gold' : 'ncis-pill-dry'}">
                ${isAutoBuy ? '⚡ ซื้ออัตโนมัติ (ตัวที่เงินพอ)' : '🧪 ทดสอบ / แจ้งเตือนอย่างเดียว'}
              </span>
            </div>
            <div style="font-size:12px;color:#94a3b8;margin-top:5px;">
              ตั้งรับรูน (เช่น รูนก้อง ทอง +5% ถึง +10% ตัน) หรืออุปกรณ์เลือกเกรด/ตีบวก/ออฟชัน/สเตตัส · เจอแล้วสั่งจอที่ยืนลุงโกโก้ซื้อก่อน ถ้าไม่มีจะวาร์ปจอที่เงินพอไปซื้อแล้วกลับฟาร์มต่ออัตโนมัติ
            </div>
          </div>
          <div class="ncis-actions">
            <button type="button" class="ncis-btn ${cfg.enabled ? 'ncis-btn-danger' : 'ncis-btn-green'}" id="ncis-btn-toggle-master">
              ${cfg.enabled ? '⏹ หยุดระบบ Snipe' : '▶ เปิดทำงาน Snipe'}
            </button>
            <button type="button" class="ncis-btn" id="ncis-btn-scan-now" ${busyScan ? 'disabled' : ''}>
              ${busyScan ? '⏳ กำลังสแกน...' : '🔍 สแกนทันที'}
            </button>
            <button type="button" class="ncis-btn ncis-btn-gold" id="ncis-btn-add-rule">
              ➕ เพิ่มเงื่อนไขตั้งรับ
            </button>
          </div>
        </div>

        <div class="ncis-cfg-grid">
          <div class="ncis-field">
            <label>โหมดการทำงานหลัก</label>
            <select class="ncis-select" id="ncis-cfg-mode">
              <option value="dry_run" ${cfg.mode !== 'auto_buy' ? 'selected' : ''}>🧪 ทดสอบ / แจ้งเตือน (ยังไม่หักเงินซื้อ)</option>
              <option value="auto_buy" ${cfg.mode === 'auto_buy' ? 'selected' : ''}>⚡ ซื้ออัตโนมัติทันทีที่เจอตรงเงื่อนไข</option>
            </select>
          </div>
          <div class="ncis-field">
            <label>รอบการสแกน (วินาที)</label>
            <input type="number" class="ncis-input" id="ncis-cfg-interval" min="3" max="60" value="${Number(cfg.scanIntervalSec) || 5}">
          </div>
          <div class="ncis-field">
            <label>เพดานงบสูงสุดต่อ 1 ชิ้น (z)</label>
            <input type="number" class="ncis-input" id="ncis-cfg-max-spend" min="1000" max="2000000000" value="${Number(cfg.maxSpendPerListing) || 50000000}">
          </div>
          <div class="ncis-field">
            <label>เงินสำรองติดตัวห้ามใช้หมด (z)</label>
            <input type="number" class="ncis-input" id="ncis-cfg-reserve" min="0" max="2000000000" value="${Number(cfg.minReserveCoins) || 0}">
          </div>
          <div class="ncis-field">
            <label>จำนวนหน้าที่สแกนต่อกฎ</label>
            <select class="ncis-select" id="ncis-cfg-pages">
              ${[1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${Number(cfg.maxPagesPerRule) === n ? 'selected' : ''}>${n} หน้า (${n * 20} รายการ)</option>`).join('')}
            </select>
          </div>
          <div class="ncis-field">
            <label>จอที่อนุญาตให้เป็นตัวซื้อ</label>
            <button type="button" class="ncis-btn ncis-btn-sm" id="ncis-btn-toggle-buyers" style="justify-content:space-between;width:100%;height:33px;">
              <span>${selectedBuyers.length ? `🎯 เลือกไว้ ${selectedBuyers.length} จอ` : `🌐 อัตโนมัติทุกจอ (${online.length} ออนไลน์)`}</span>
              <span>${showBuyerPicker ? '▲' : '▼'}</span>
            </button>
          </div>
        </div>

        ${showBuyerPicker ? `
          <div style="margin-top:8px;padding:10px 12px;border-radius:10px;background:rgba(15,23,42,0.8);border:1px solid rgba(56,189,248,0.3);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="font-size:12px;font-weight:700;color:#7dd3fc;">เลือกจอที่อนุญาตให้เข้าไปซื้อ (ไม่ติ๊กเลย = ใช้ทุกจอที่ออนไลน์และเงินพอ · เลือกตัวยืนค่ายก่อนอัตโนมัติ)</span>
              <button type="button" class="ncis-btn ncis-btn-sm" id="ncis-btn-clear-buyers">ใช้ทุกจออัตโนมัติ</button>
            </div>
            <div class="ncis-buyer-chips">
              ${online.length ? online.map(o => {
                const isSel = selectedBuyers.includes(o.id);
                const loc = o.mapId === 'camp' ? '🏕️ ค่าย' : '⚔️ ฟาร์ม';
                return `<button type="button" class="ncis-buyer-chip ${isSel ? 'selected' : ''}" data-ncis-buyer="${esc(o.id)}">
                  <span>${isSel ? '☑' : '☐'}</span>
                  <strong>${esc(o.name)}</strong>
                  <span>(${esc(o.server || '-')})</span>
                  <span>${loc}</span>
                  <span style="color:#fde047;">${fmtZ(o.coins)}</span>
                </button>`;
              }).join('') : '<span style="font-size:12px;color:#94a3b8;">ยังไม่มีจอเกมออนไลน์</span>'}
            </div>
          </div>` : ''}
      </div>`;

    const kpiHtml = `
      <div class="ncis-kpi-grid">
        <div class="ncis-kpi">
          <div class="ncis-kpi-label">รายการตั้งรับที่เปิดอยู่</div>
          <div class="ncis-kpi-val">${activeRulesCount} / ${rules.length} กฎ</div>
          <div class="ncis-kpi-sub">จอออนไลน์พร้อมใช้ ${online.length} จอ</div>
        </div>
        <div class="ncis-kpi">
          <div class="ncis-kpi-label">สแกนตลาดสะสม / ล่าสุด</div>
          <div class="ncis-kpi-val">${(Number(stats.totalScans) || 0).toLocaleString()} รอบ</div>
          <div class="ncis-kpi-sub">${stats.lastScanAt ? `ล่าสุด ${fmtTime(stats.lastScanAt)} (${esc(stats.lastScanScannerName || '-')})` : 'ยังไม่เคยสแกน'}</div>
        </div>
        <div class="ncis-kpi">
          <div class="ncis-kpi-label">พบตรงเงื่อนไขทั้งหมด</div>
          <div class="ncis-kpi-val" style="color:#7dd3fc;">${(Number(stats.totalMatchesFound) || 0).toLocaleString()} รายการ</div>
          <div class="ncis-kpi-sub">${stats.lastScanError ? `⚠️ ${esc(stats.lastScanError)}` : 'เชื่อมต่อปกติ'}</div>
        </div>
        <div class="ncis-kpi">
          <div class="ncis-kpi-label">ซื้อสำเร็จทั้งหมด</div>
          <div class="ncis-kpi-val" style="color:#6ee7b7;">${(Number(stats.totalBoughtCount) || 0).toLocaleString()} ชิ้น</div>
          <div class="ncis-kpi-sub">ใช้เงินรวม ${fmtZ(stats.totalSpentCoins || 0)}</div>
        </div>
      </div>`;

    const subtabBar = `
      <div class="ncis-subtabs">
        <div class="ncis-subtab-btns">
          <button type="button" class="ncis-subtab-btn ${activeSubTab === 'rules' ? 'active' : ''}" data-ncis-tab="rules">📋 รายการตั้งรับ (${rules.length})</button>
          <button type="button" class="ncis-subtab-btn ${activeSubTab === 'matches' ? 'active' : ''}" data-ncis-tab="matches">⚡ พบตรงเงื่อนไข (${matches.length})</button>
          <button type="button" class="ncis-subtab-btn ${activeSubTab === 'history' ? 'active' : ''}" data-ncis-tab="history">📜 ประวัติการซื้อ (${history.length})</button>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="ncis-btn ncis-btn-sm" id="ncis-btn-quick-echo">✨ เพิ่มพรีเซ็ต "รูนก้อง I ทอง"</button>
          ${(matches.length || history.length) ? `<button type="button" class="ncis-btn ncis-btn-sm ncis-btn-danger" id="ncis-btn-clear-hist">🧹 ล้างประวัติ</button>` : ''}
        </div>
      </div>`;

    let bodyHtml = '';
    if (activeSubTab === 'rules') {
      if (rules.length === 0) {
        bodyHtml = `
          <div class="ncis-panel ncis-empty">
            <div style="font-size:32px;margin-bottom:8px;">🎯</div>
            <div style="font-weight:700;color:#e2e8f0;margin-bottom:6px;">ยังไม่มีเงื่อนไขตั้งรับ Snipe</div>
            <div>กดปุ่ม <b>"➕ เพิ่มเงื่อนไขตั้งรับ"</b> เพื่อตั้งรับรูน (เช่น รูนก้อง ทอง +5%~10%) หรืออุปกรณ์ตามสเตตัส/ออฟชันที่ต้องการได้เลย</div>
          </div>`;
      } else {
        bodyHtml = `<div class="ncis-rules-grid">${rules.map(r => `
          <div class="ncis-rule-card ${r.enabled ? '' : 'disabled'}">
            <div class="ncis-rule-head">
              <div>
                <div class="ncis-rule-name">${esc(r.name || 'เงื่อนไข')}</div>
                <div style="font-size:11px;color:#64748b;margin-top:2px;">
                  ${r.lastScanAt ? `สแกนล่าสุด ${fmtTime(r.lastScanAt)} · พบ ${r.lastFoundCount || 0} รายการ` : 'ยังไม่เคยสแกน'}
                </div>
              </div>
              <button type="button" class="ncis-btn ncis-btn-sm ${r.enabled ? 'ncis-btn-green' : ''}" data-ncis-toggle-rule="${esc(r.id)}">
                ${r.enabled ? 'เปิดอยู่' : 'ปิดอยู่'}
              </button>
            </div>
            <div class="ncis-badge-row">${summarizeRuleBadges(r)}</div>
            <div style="display:flex;justify-content:flex-end;gap:6px;margin-top:auto;padding-top:4px;border-top:1px solid rgba(148,163,184,0.12);">
              <button type="button" class="ncis-btn ncis-btn-sm" data-ncis-scan-rule="${esc(r.id)}">🔍 สแกน</button>
              <button type="button" class="ncis-btn ncis-btn-sm" data-ncis-edit-rule="${esc(r.id)}">✏️ แก้ไข</button>
              <button type="button" class="ncis-btn ncis-btn-sm ncis-btn-danger" data-ncis-del-rule="${esc(r.id)}">🗑️ ลบ</button>
            </div>
          </div>`).join('')}</div>`;
      }
    } else if (activeSubTab === 'matches') {
      if (matches.length === 0) {
        bodyHtml = `<div class="ncis-panel ncis-empty">ยังไม่พบรายการที่ตรงเงื่อนไขในตลาด — กด <b>"🔍 สแกนทันที"</b> หรือเปิดให้ระบบเฝ้าอัตโนมัติ</div>`;
      } else {
        bodyHtml = `<div class="ncis-panel ncis-table-wrap">
          <table class="ncis-table">
            <thead>
              <tr>
                <th>ไอเทม / รายละเอียด</th>
                <th>กฎที่จับได้</th>
                <th>ผู้ขาย</th>
                <th>ราคา</th>
                <th>สถานะ</th>
                <th>การจัดการ</th>
              </tr>
            </thead>
            <tbody>
              ${matches.map(m => {
                const stBadge = m.status === 'bought'
                  ? `<span class="ncis-tag ncis-tag-green">✅ ซื้อแล้ว</span>`
                  : m.status === 'sold_out'
                    ? `<span class="ncis-tag">💨 ขายหมดแล้ว</span>`
                    : m.status === 'skipped_no_funds' || m.status === 'buy_error'
                      ? `<span class="ncis-tag" style="color:#fca5a5;">⚠️ ${esc(m.note || m.status)}</span>`
                      : `<span class="ncis-tag ncis-tag-cyan">⚡ พบในตลาด</span>`;
                const extra = m.rune?.words
                  ? `<div style="font-size:11px;color:#fde047;">${esc(m.rune.gradeName || '')} ${m.rune.mainRollPct !== null ? `(${m.rune.mainRollPct >= 0 ? '+' : ''}${m.rune.mainRollPct}%)` : ''} · ${esc(m.rune.words)}</div>`
                  : (m.copy?.rows?.length ? `<div style="font-size:11px;color:#7dd3fc;">${esc(m.copy.rows.join(' · '))}</div>` : '');
                return `<tr>
                  <td><b>${esc(m.itemName)}</b> ${m.n > 1 ? `×${m.n}` : ''}${extra}</td>
                  <td>${esc(m.ruleName)}<div style="font-size:10.5px;color:#64748b;">${fmtTime(m.foundAt)} · ${esc(m.server || '-')}</div></td>
                  <td>${esc(m.seller || '-')}</td>
                  <td><b style="color:#fde047;">${fmtZ(m.price)}</b></td>
                  <td>${stBadge}<div style="font-size:10.5px;color:#94a3b8;margin-top:2px;">${esc(m.note || '')}</div></td>
                  <td>${m.status !== 'bought' && m.status !== 'sold_out' ? `<button type="button" class="ncis-btn ncis-btn-sm ncis-btn-gold" data-ncis-manual-buy="${esc(m.listingId)}" data-ncis-rule="${esc(m.ruleId)}">🛒 ซื้อทันที</button>` : '-'}</td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
      }
    } else {
      if (history.length === 0) {
        bodyHtml = `<div class="ncis-panel ncis-empty">ยังไม่มีประวัติการซื้อสำเร็จ</div>`;
      } else {
        bodyHtml = `<div class="ncis-panel ncis-table-wrap">
          <table class="ncis-table">
            <thead>
              <tr>
                <th>เวลา</th>
                <th>ไอเทม / กฎ</th>
                <th>รายละเอียด</th>
                <th>ผู้ซื้อ (จอเกม)</th>
                <th>ผู้ขาย</th>
                <th>จ่ายไป</th>
              </tr>
            </thead>
            <tbody>
              ${history.map(h => `<tr>
                <td>${fmtTime(h.boughtAt)}</td>
                <td><b>${esc(h.itemName)}</b> ×${h.count || 1}<div style="font-size:11px;color:#94a3b8;">${esc(h.ruleName)}</div></td>
                <td style="font-size:11.5px;">${esc(h.summary || '-')}</td>
                <td><span class="ncis-tag ncis-tag-green">${esc(h.buyerName || h.buyerProfileId)}</span> <span style="font-size:10.5px;color:#94a3b8;">${h.wasAtCoco ? 'ยืนร้านอยู่แล้ว' : 'วาร์ปไปซื้อ'}</span></td>
                <td>${esc(h.seller || '-')}</td>
                <td><b style="color:#fde047;">${fmtZ(h.totalCoins)}</b></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>`;
      }
    }

    pane.innerHTML = `<div class="ncis-wrap">${heroHtml}${kpiHtml}${subtabBar}${bodyHtml}</div>`;
    bindMainEvents(pane);
  }

  function renderModal() {
    let overlay = document.getElementById('ncis-rule-modal');
    if (!draftRule) {
      if (overlay) overlay.remove();
      return;
    }
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'ncis-rule-modal';
      overlay.className = 'ncis-modal-overlay';
      document.body.appendChild(overlay);
    }

    const r = draftRule;
    const runesList = (catalog?.runes || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'th'));
    const itemsList = (catalog?.items || []).filter(it => !r.slot || it.slot === r.slot).sort((a, b) => a.name.localeCompare(b.name, 'th'));
    const cardsList = (catalog?.cards || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'th'));
    const optsList = catalog?.options || [];
    const gradesList = catalog?.grades || [];
    const slotsList = catalog?.slots || [];
    const taintsList = catalog?.taints || [];
    const baseStatsList = catalog?.baseStats || [];

    const activePreset = (minP, g) => (Number(r.minRollPct) === minP && r.runeGrade === g);

    let categoryFieldsHtml = '';
    if (r.category === 'rune') {
      categoryFieldsHtml = `
        <div class="ncis-cfg-grid">
          <div class="ncis-field">
            <label>เลือกรูนที่ต้องการ Snipe</label>
            <select class="ncis-select" id="ncis-m-rune-kind">
              <option value="">-- ทุกรูน (หรือพิมพ์ค้นหาด้านล่าง) --</option>
              ${runesList.map(rn => `<option value="${esc(rn.k)}" ${r.runeKind === rn.k ? 'selected' : ''}>${esc(rn.name)} (${esc(rn.on)})</option>`).join('')}
            </select>
          </div>
          <div class="ncis-field">
            <label>ขั้นของรูน (เลือกได้หลายขั้น)</label>
            <div class="ncis-preset-bar" style="padding-top:4px;">
              ${[1, 2, 3].map(t => {
                const on = Array.isArray(r.runeTiers) && r.runeTiers.includes(t);
                return `<button type="button" class="ncis-preset-chip ${on ? 'active' : ''}" data-ncis-rtier="${t}">ขั้น ${['', 'I', 'II', 'III'][t]}</button>`;
              }).join('')}
            </div>
          </div>
          <div class="ncis-field">
            <label>ระดับสีของรูน</label>
            <select class="ncis-select" id="ncis-m-rune-grade">
              <option value="" ${!r.runeGrade ? 'selected' : ''}>ทุกระดับสี (กรองตาม % ด้านล่าง)</option>
              <option value="gold" ${r.runeGrade === 'gold' ? 'selected' : ''}>🟡 สีทองเท่านั้น (+5.0% ถึง +10.0%)</option>
              <option value="plain" ${r.runeGrade === 'plain' ? 'selected' : ''}>🟢 สีปกติเท่านั้น (0.0% ถึง +4.9%)</option>
              <option value="grey" ${r.runeGrade === 'grey' ? 'selected' : ''}>⚪ ระดับต่ำ (−25.0% ถึง −0.1%)</option>
            </select>
          </div>
        </div>
        <div>
          <label style="font-size:11px;color:#94a3b8;font-weight:700;display:block;margin-bottom:5px;">พรีเซ็ตระดับ % Roll ด่วน</label>
          <div class="ncis-preset-bar">
            <button type="button" class="ncis-preset-chip ${activePreset(5, 'gold') ? 'active' : ''}" data-ncis-rpreset="gold5">🟡 ทองทั้งหมด (+5% ถึง +10%)</button>
            <button type="button" class="ncis-preset-chip ${activePreset(7, 'gold') ? 'active' : ''}" data-ncis-rpreset="gold7">🔥 ทองสูง (+7% ถึง +10%)</button>
            <button type="button" class="ncis-preset-chip ${activePreset(9, 'gold') ? 'active' : ''}" data-ncis-rpreset="gold9">💎 ใกล้ตัน (+9% ถึง +10%)</button>
            <button type="button" class="ncis-preset-chip ${activePreset(10, 'gold') ? 'active' : ''}" data-ncis-rpreset="gold10">👑 ตันเท่านั้น (+10%)</button>
            <button type="button" class="ncis-preset-chip ${activePreset(0, '') ? 'active' : ''}" data-ncis-rpreset="plain0">🟢 ปกติขึ้นไป (0%+)</button>
          </div>
        </div>
        <div class="ncis-cfg-grid">
          <div class="ncis-field">
            <label>ค่า Roll % ขั้นต่ำ (−25 ถึง 10)</label>
            <input type="number" step="0.1" min="-25" max="10" class="ncis-input" id="ncis-m-min-roll" placeholder="เช่น 5" value="${r.minRollPct ?? ''}">
          </div>
          <div class="ncis-field">
            <label>ค่า Roll % สูงสุด (−25 ถึง 10)</label>
            <input type="number" step="0.1" min="-25" max="10" class="ncis-input" id="ncis-m-max-roll" placeholder="เช่น 10" value="${r.maxRollPct ?? ''}">
          </div>
        </div>
        <div class="ncis-calc-box" id="ncis-m-rune-calc">${getRunePreviewText(r)}</div>`;
    } else if (r.category === 'item') {
      const optRowsHtml = (r.optionRules || []).map((op, idx) => {
        const meta = optsList.find(o => o.k === op.k) || {};
        const subs = Array.isArray(meta.subs) ? meta.subs : [];
        return `<div class="ncis-opt-row" data-ncis-opt-idx="${idx}">
          <select class="ncis-select" data-ncis-opt-field="k">
            ${optsList.map(o => `<option value="${esc(o.k)}" ${op.k === o.k ? 'selected' : ''}>${esc(o.th)} (สูงสุด ${o.max}${o.unit || ''})</option>`).join('')}
          </select>
          <select class="ncis-select" data-ncis-opt-field="sub" ${subs.length ? '' : 'disabled'}>
            <option value="">${subs.length ? 'ทุกชนิดย่อย' : 'ไม่มีชนิดย่อย'}</option>
            ${subs.map(s => `<option value="${esc(s.id)}" ${op.sub === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
          </select>
          <select class="ncis-select" data-ncis-opt-field="minTier">
            <option value="-1" ${Number(op.minTier) === -1 ? 'selected' : ''}>ทุกระดับแถว</option>
            <option value="1" ${Number(op.minTier) === 1 ? 'selected' : ''}>≥ ดี (ฟ้า)</option>
            <option value="2" ${Number(op.minTier) === 2 ? 'selected' : ''}>≥ เทพ (ทอง)</option>
            <option value="3" ${Number(op.minTier) === 3 ? 'selected' : ''}>ดารา (ชมพู)</option>
          </select>
          <input type="number" step="0.1" class="ncis-input" data-ncis-opt-field="minVal" placeholder="ค่า ≥" value="${op.minVal ?? ''}">
          <button type="button" class="ncis-btn ncis-btn-sm ncis-btn-danger" data-ncis-del-opt="${idx}">✕</button>
        </div>`;
      }).join('');

      const baseRowsHtml = (r.baseStatRules || []).map((bs, idx) => `
        <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px;" data-ncis-base-idx="${idx}">
          <select class="ncis-select" data-ncis-base-field="stat" style="flex:1.4;">
            ${baseStatsList.map(b => `<option value="${esc(b.stat)}" ${bs.stat === b.stat ? 'selected' : ''}>${esc(b.label)}</option>`).join('')}
          </select>
          <input type="number" class="ncis-input" data-ncis-base-field="minVal" style="flex:0.8;" placeholder="ค่าขั้นต่ำ ≥" value="${bs.minVal ?? ''}">
          <button type="button" class="ncis-btn ncis-btn-sm ncis-btn-danger" data-ncis-del-base="${idx}">✕</button>
        </div>`).join('');

      categoryFieldsHtml = `
        <div class="ncis-cfg-grid">
          <div class="ncis-field">
            <label>ช่องสวมใส่ (Slot)</label>
            <select class="ncis-select" id="ncis-m-slot">
              <option value="" ${!r.slot ? 'selected' : ''}>ทุกช่องสวมใส่</option>
              ${slotsList.map(s => `<option value="${esc(s.id)}" ${r.slot === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="ncis-field">
            <label>เลือกชื่ออุปกรณ์เฉพาะเจาะจง</label>
            <select class="ncis-select" id="ncis-m-item-id">
              <option value="">-- ชิ้นไหนก็ได้ที่ตรงช่อง &amp; สเตตัส --</option>
              ${itemsList.map(it => `<option value="${esc(it.id)}" ${r.itemId === it.id ? 'selected' : ''}>[Lv.${it.lv}] ${esc(it.name)}</option>`).join('')}
            </select>
          </div>
          <div class="ncis-field">
            <label>หรือค้นหาชื่อไอเทมบางส่วน</label>
            <input type="text" class="ncis-input" id="ncis-m-query" placeholder="เช่น ดาบอัศวิน, กระดิ่ง" value="${esc(r.itemQuery || '')}">
          </div>
        </div>
        <div class="ncis-cfg-grid">
          <div class="ncis-field">
            <label>เกรดสีขั้นต่ำ</label>
            <select class="ncis-select" id="ncis-m-min-grade">
              <option value="-1" ${Number(r.minGrade) < 0 ? 'selected' : ''}>ทุกเกรดสี</option>
              ${gradesList.map(g => `<option value="${g.g}" ${Number(r.minGrade) === g.g ? 'selected' : ''}>≥ ${esc(g.name)}</option>`).join('')}
            </select>
          </div>
          <div class="ncis-field">
            <label>ตีบวกขั้นต่ำ (+0..+10)</label>
            <input type="number" min="0" max="10" class="ncis-input" id="ncis-m-min-refine" value="${r.minRefine || 0}">
          </div>
          <div class="ncis-field">
            <label>คะแนนชิ้นขั้นต่ำ</label>
            <input type="number" min="0" max="9999" class="ncis-input" id="ncis-m-min-score" value="${r.minScore || 0}">
          </div>
          <div class="ncis-field">
            <label>ระดับโชค (Roll พื้นฐาน)</label>
            <select class="ncis-select" id="ncis-m-luck">
              <option value="" ${!r.luck ? 'selected' : ''}>โชคอะไรก็ได้</option>
              <option value="ท็อป" ${r.luck === 'ท็อป' ? 'selected' : ''}>🌟 ท็อปเท่านั้น</option>
              <option value="กลาง" ${r.luck === 'กลาง' ? 'selected' : ''}>กลาง</option>
            </select>
          </div>
          <div class="ncis-field">
            <label>แปดเปื้อน (Taint)</label>
            <select class="ncis-select" id="ncis-m-taint">
              <option value="" ${!r.taint ? 'selected' : ''}>มีหรือไม่มีก็ได้</option>
              <option value="none" ${r.taint === 'none' ? 'selected' : ''}>ไม่มีแปดเปื้อน</option>
              <option value="any" ${r.taint === 'any' ? 'selected' : ''}>ต้องมีแปดเปื้อน (ชนิดใดก็ได้)</option>
              ${taintsList.map(t => `<option value="${esc(t.k)}" ${r.taint === t.k ? 'selected' : ''}>${esc(t.name)} (${esc(t.desc)})</option>`).join('')}
            </select>
          </div>
          <div class="ncis-field">
            <label>ความทนทานขั้นต่ำ</label>
            <select class="ncis-select" id="ncis-m-dur">
              <option value="0" ${!r.minDurability ? 'selected' : ''}>เท่าไรก็ได้</option>
              <option value="50" ${Number(r.minDurability) === 50 ? 'selected' : ''}>≥ 50%</option>
              <option value="80" ${Number(r.minDurability) === 80 ? 'selected' : ''}>≥ 80%</option>
              <option value="100" ${Number(r.minDurability) === 100 ? 'selected' : ''}>100% เต็ม</option>
            </select>
          </div>
        </div>
        <div class="ncis-panel" style="padding:10px 12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <strong style="font-size:12.5px;color:#7dd3fc;">✨ เงื่อนไขออฟชันสุ่ม (Option Rows)</strong>
            <div style="display:flex;gap:6px;align-items:center;">
              <select class="ncis-select" id="ncis-m-opt-mode" style="width:auto;padding:4px 8px;font-size:11.5px;">
                <option value="all" ${r.optMatchMode !== 'min_count' ? 'selected' : ''}>ต้องครบทุกแถวที่ตั้ง (AND)</option>
                <option value="min_count" ${r.optMatchMode === 'min_count' ? 'selected' : ''}>ตรงอย่างน้อย N เงื่อนไข</option>
              </select>
              ${r.optMatchMode === 'min_count' ? `<input type="number" min="1" max="6" class="ncis-input" id="ncis-m-opt-min-cnt" style="width:55px;padding:4px 6px;" value="${r.optMinCount || 1}">` : ''}
              <button type="button" class="ncis-btn ncis-btn-sm ncis-btn-gold" id="ncis-m-add-opt">➕ เพิ่มออฟชัน</button>
            </div>
          </div>
          ${optRowsHtml || '<div style="font-size:11.5px;color:#64748b;">ยังไม่ระบุเงื่อนไขออฟชันสุ่ม (รับทุกออฟชัน)</div>'}
        </div>
        <div class="ncis-panel" style="padding:10px 12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
            <strong style="font-size:12.5px;color:#fde047;">📊 สเตตัสพื้นฐานหลัง Roll (Base Stats ขั้นต่ำ)</strong>
            <button type="button" class="ncis-btn ncis-btn-sm" id="ncis-m-add-base">➕ เพิ่มสเตตัสพื้นฐาน</button>
          </div>
          ${baseRowsHtml || '<div style="font-size:11.5px;color:#64748b;">ยังไม่ระบุสเตตัสพื้นฐานขั้นต่ำ</div>'}
        </div>`;
    } else {
      const cardOptions = r.category === 'mat'
        ? `<div class="ncis-field">
            <label>เลือกการ์ดด่วน (ถ้าหาการ์ด) หรือปล่อยว่างเพื่อพิมพ์ชื่อด้านขวา</label>
            <select class="ncis-select" id="ncis-m-item-id">
              <option value="">-- ค้นหาจากชื่อไอเทมด้านขวา --</option>
              ${cardsList.map(c => `<option value="${esc(c.id)}" ${r.itemId === c.id ? 'selected' : ''}>${c.boss ? '👑 ' : ''}${esc(c.name)}</option>`).join('')}
            </select>
          </div>`
        : '';
      categoryFieldsHtml = `
        <div class="ncis-cfg-grid">
          ${cardOptions}
          <div class="ncis-field">
            <label>ชื่อไอเทม / วัสดุ / การ์ด / แฟชั่น / สัตว์เลี้ยง</label>
            <input type="text" class="ncis-input" id="ncis-m-query" placeholder="เช่น ยางไม้มืด, การ์ดกอร์ม, หินออฟ" value="${esc(r.itemQuery || '')}">
          </div>
        </div>`;
    }

    const servers = Array.from(new Set((stateData?.onlineScreens || []).map(s => s.server).filter(Boolean)));
    overlay.innerHTML = `
      <div class="ncis-modal-card" role="dialog" aria-modal="true">
        <div class="ncis-modal-head">
          <strong style="font-size:15px;color:#fef08a;">🎯 ${r.id ? 'แก้ไขเงื่อนไข Snipe' : 'สร้างเงื่อนไขตั้งรับ Snipe ใหม่'}</strong>
          <button type="button" class="ncis-btn ncis-btn-sm" id="ncis-m-close">✕ ปิด</button>
        </div>
        <div class="ncis-modal-body">
          <div class="ncis-cfg-grid">
            <div class="ncis-field">
              <label>หมวดหมู่</label>
              <select class="ncis-select" id="ncis-m-cat">
                <option value="rune" ${r.category === 'rune' ? 'selected' : ''}>💎 รูนจารึก (ตั้งระดับทอง / % Roll)</option>
                <option value="item" ${r.category === 'item' ? 'selected' : ''}>⚔️ อุปกรณ์ (เกรด / ตีบวก / ออฟชัน / สเตตัส)</option>
                <option value="mat" ${r.category === 'mat' ? 'selected' : ''}>📦 วัสดุ / การ์ด / หินออฟ</option>
                <option value="pot" ${r.category === 'pot' ? 'selected' : ''}>🧪 ยา / ของใช้</option>
                <option value="pet" ${r.category === 'pet' ? 'selected' : ''}>🐾 สัตว์เลี้ยง</option>
                <option value="look" ${r.category === 'look' ? 'selected' : ''}>👗 แฟชั่น / แว่น</option>
              </select>
            </div>
            <div class="ncis-field">
              <label>ชื่อเรียกเงื่อนไขนี้ (เว้นว่าง = ตั้งให้อัตโนมัติ)</label>
              <input type="text" class="ncis-input" id="ncis-m-name" placeholder="เช่น รับรูนก้อง I ทอง" value="${esc(r.name || '')}">
            </div>
          </div>

          ${categoryFieldsHtml}

          <div class="ncis-cfg-grid">
            <div class="ncis-field">
              <label>ราคารับซื้อสูงสุดไม่เกิน (z / ชิ้น) *</label>
              <input type="number" min="1" max="2000000000" class="ncis-input" id="ncis-m-max-price" value="${Number(r.maxPrice) || 500000}">
            </div>
            <div class="ncis-field">
              <label>จำนวนที่ต้องการรับ (0 = รับไม่จำกัด)</label>
              <input type="number" min="0" max="99999" class="ncis-input" id="ncis-m-target-qty" value="${Number(r.targetQty) || 0}">
            </div>
            <div class="ncis-field">
              <label>จำกัดเซิร์ฟเวอร์</label>
              <select class="ncis-select" id="ncis-m-server">
                <option value="" ${!r.server ? 'selected' : ''}>ทุกเซิร์ฟที่มีจอออนไลน์</option>
                ${servers.map(sv => `<option value="${esc(sv)}" ${r.server === sv ? 'selected' : ''}>${esc(sv)}</option>`).join('')}
              </select>
            </div>
            <div class="ncis-field">
              <label>โหมดเฉพาะกฎนี้</label>
              <select class="ncis-select" id="ncis-m-mode">
                <option value="inherit" ${r.mode === 'inherit' ? 'selected' : ''}>ใช้ตามโหมดหลักด้านบน</option>
                <option value="auto_buy" ${r.mode === 'auto_buy' ? 'selected' : ''}>⚡ ซื้ออัตโนมัติ</option>
                <option value="dry_run" ${r.mode === 'dry_run' ? 'selected' : ''}>🧪 ทดสอบ / แจ้งเตือน</option>
              </select>
            </div>
          </div>
        </div>
        <div class="ncis-modal-foot">
          <button type="button" class="ncis-btn" id="ncis-m-cancel">ยกเลิก</button>
          <button type="button" class="ncis-btn ncis-btn-gold" id="ncis-m-save">💾 บันทึกเงื่อนไข</button>
        </div>
      </div>`;

    bindModalEvents(overlay);
  }

  function readModalCommonFields() {
    if (!draftRule) return;
    const g = (id) => document.getElementById(id);
    if (g('ncis-m-cat')) draftRule.category = g('ncis-m-cat').value;
    if (g('ncis-m-name')) draftRule.name = g('ncis-m-name').value;
    if (g('ncis-m-max-price')) draftRule.maxPrice = Math.max(1, Number(g('ncis-m-max-price').value) || 1);
    if (g('ncis-m-target-qty')) draftRule.targetQty = Math.max(0, Number(g('ncis-m-target-qty').value) || 0);
    if (g('ncis-m-server')) draftRule.server = g('ncis-m-server').value;
    if (g('ncis-m-mode')) draftRule.mode = g('ncis-m-mode').value;
    if (g('ncis-m-rune-kind')) draftRule.runeKind = g('ncis-m-rune-kind').value;
    if (g('ncis-m-rune-grade')) draftRule.runeGrade = g('ncis-m-rune-grade').value;
    if (g('ncis-m-min-roll')) draftRule.minRollPct = g('ncis-m-min-roll').value === '' ? null : Number(g('ncis-m-min-roll').value);
    if (g('ncis-m-max-roll')) draftRule.maxRollPct = g('ncis-m-max-roll').value === '' ? null : Number(g('ncis-m-max-roll').value);
    if (g('ncis-m-slot')) draftRule.slot = g('ncis-m-slot').value;
    if (g('ncis-m-item-id')) draftRule.itemId = g('ncis-m-item-id').value;
    if (g('ncis-m-query')) draftRule.itemQuery = g('ncis-m-query').value;
    if (g('ncis-m-min-grade')) draftRule.minGrade = Number(g('ncis-m-min-grade').value);
    if (g('ncis-m-min-refine')) draftRule.minRefine = Math.max(0, Number(g('ncis-m-min-refine').value) || 0);
    if (g('ncis-m-min-score')) draftRule.minScore = Math.max(0, Number(g('ncis-m-min-score').value) || 0);
    if (g('ncis-m-luck')) draftRule.luck = g('ncis-m-luck').value;
    if (g('ncis-m-taint')) draftRule.taint = g('ncis-m-taint').value;
    if (g('ncis-m-dur')) draftRule.minDurability = Number(g('ncis-m-dur').value) || 0;
    if (g('ncis-m-opt-mode')) draftRule.optMatchMode = g('ncis-m-opt-mode').value;
    if (g('ncis-m-opt-min-cnt')) draftRule.optMinCount = Math.max(1, Number(g('ncis-m-opt-min-cnt').value) || 1);
  }

  function bindModalEvents(overlay) {
    const close = () => { draftRule = null; renderModal(); };
    overlay.querySelector('#ncis-m-close')?.addEventListener('click', close);
    overlay.querySelector('#ncis-m-cancel')?.addEventListener('click', close);
    overlay.querySelector('#ncis-m-cat')?.addEventListener('change', () => {
      readModalCommonFields();
      draftRule.itemId = '';
      draftRule.itemQuery = '';
      renderModal();
    });
    overlay.querySelector('#ncis-m-slot')?.addEventListener('change', () => {
      readModalCommonFields();
      draftRule.itemId = '';
      renderModal();
    });
    overlay.querySelector('#ncis-m-rune-kind')?.addEventListener('change', () => {
      readModalCommonFields();
      const box = document.getElementById('ncis-m-rune-calc');
      if (box) box.innerHTML = getRunePreviewText(draftRule);
    });
    overlay.querySelector('#ncis-m-rune-grade')?.addEventListener('change', () => {
      readModalCommonFields();
      const box = document.getElementById('ncis-m-rune-calc');
      if (box) box.innerHTML = getRunePreviewText(draftRule);
    });
    overlay.querySelector('#ncis-m-min-roll')?.addEventListener('input', () => {
      readModalCommonFields();
      const box = document.getElementById('ncis-m-rune-calc');
      if (box) box.innerHTML = getRunePreviewText(draftRule);
    });
    overlay.querySelector('#ncis-m-max-roll')?.addEventListener('input', () => {
      readModalCommonFields();
      const box = document.getElementById('ncis-m-rune-calc');
      if (box) box.innerHTML = getRunePreviewText(draftRule);
    });
    overlay.querySelectorAll('[data-ncis-rtier]').forEach(btn => {
      btn.addEventListener('click', () => {
        readModalCommonFields();
        const t = Number(btn.getAttribute('data-ncis-rtier'));
        const set = new Set(Array.isArray(draftRule.runeTiers) ? draftRule.runeTiers : []);
        if (set.has(t) && set.size > 1) set.delete(t);
        else set.add(t);
        draftRule.runeTiers = Array.from(set).sort((a, b) => a - b);
        renderModal();
      });
    });
    overlay.querySelectorAll('[data-ncis-rpreset]').forEach(btn => {
      btn.addEventListener('click', () => {
        readModalCommonFields();
        const k = btn.getAttribute('data-ncis-rpreset');
        if (k === 'gold5') { draftRule.runeGrade = 'gold'; draftRule.minRollPct = 5; draftRule.maxRollPct = 10; }
        else if (k === 'gold7') { draftRule.runeGrade = 'gold'; draftRule.minRollPct = 7; draftRule.maxRollPct = 10; }
        else if (k === 'gold9') { draftRule.runeGrade = 'gold'; draftRule.minRollPct = 9; draftRule.maxRollPct = 10; }
        else if (k === 'gold10') { draftRule.runeGrade = 'gold'; draftRule.minRollPct = 10; draftRule.maxRollPct = 10; }
        else if (k === 'plain0') { draftRule.runeGrade = ''; draftRule.minRollPct = 0; draftRule.maxRollPct = 10; }
        renderModal();
      });
    });
    overlay.querySelector('#ncis-m-opt-mode')?.addEventListener('change', () => {
      readModalCommonFields();
      renderModal();
    });
    overlay.querySelector('#ncis-m-add-opt')?.addEventListener('click', () => {
      readModalCommonFields();
      const firstK = catalog?.options?.[0]?.k || 'atk';
      draftRule.optionRules = draftRule.optionRules || [];
      draftRule.optionRules.push({ k: firstK, sub: '', minTier: -1, minVal: null });
      renderModal();
    });
    overlay.querySelectorAll('[data-ncis-del-opt]').forEach(btn => {
      btn.addEventListener('click', () => {
        readModalCommonFields();
        const idx = Number(btn.getAttribute('data-ncis-del-opt'));
        draftRule.optionRules.splice(idx, 1);
        renderModal();
      });
    });
    overlay.querySelectorAll('[data-ncis-opt-idx]').forEach(row => {
      const idx = Number(row.getAttribute('data-ncis-opt-idx'));
      row.querySelector('[data-ncis-opt-field="k"]')?.addEventListener('change', (e) => {
        readModalCommonFields();
        draftRule.optionRules[idx].k = e.target.value;
        draftRule.optionRules[idx].sub = '';
        renderModal();
      });
      row.querySelector('[data-ncis-opt-field="sub"]')?.addEventListener('change', (e) => {
        draftRule.optionRules[idx].sub = e.target.value;
      });
      row.querySelector('[data-ncis-opt-field="minTier"]')?.addEventListener('change', (e) => {
        draftRule.optionRules[idx].minTier = Number(e.target.value);
      });
      row.querySelector('[data-ncis-opt-field="minVal"]')?.addEventListener('input', (e) => {
        draftRule.optionRules[idx].minVal = e.target.value === '' ? null : Number(e.target.value);
      });
    });
    overlay.querySelector('#ncis-m-add-base')?.addEventListener('click', () => {
      readModalCommonFields();
      draftRule.baseStatRules = draftRule.baseStatRules || [];
      draftRule.baseStatRules.push({ stat: 'atk', minVal: 5 });
      renderModal();
    });
    overlay.querySelectorAll('[data-ncis-del-base]').forEach(btn => {
      btn.addEventListener('click', () => {
        readModalCommonFields();
        const idx = Number(btn.getAttribute('data-ncis-del-base'));
        draftRule.baseStatRules.splice(idx, 1);
        renderModal();
      });
    });
    overlay.querySelectorAll('[data-ncis-base-idx]').forEach(row => {
      const idx = Number(row.getAttribute('data-ncis-base-idx'));
      row.querySelector('[data-ncis-base-field="stat"]')?.addEventListener('change', (e) => {
        draftRule.baseStatRules[idx].stat = e.target.value;
      });
      row.querySelector('[data-ncis-base-field="minVal"]')?.addEventListener('input', (e) => {
        draftRule.baseStatRules[idx].minVal = Number(e.target.value) || 0;
      });
    });

    overlay.querySelector('#ncis-m-save')?.addEventListener('click', async () => {
      readModalCommonFields();
      const saveBtn = overlay.querySelector('#ncis-m-save');
      if (saveBtn) saveBtn.disabled = true;
      try {
        const res = await apiCall('/rules', { method: 'POST', body: JSON.stringify(draftRule) });
        if (!res.success) throw new Error(res.error || 'บันทึกไม่สำเร็จ');
        draftRule = null;
        renderModal();
        toast('💾 บันทึกเงื่อนไข Snipe เรียบร้อย', 'success');
        await refreshState();
      } catch (e) {
        toast(`⚠️ ${e.message}`, 'error');
      } finally {
        if (saveBtn) saveBtn.disabled = false;
      }
    });
  }

  async function saveGlobalConfig(patch) {
    try {
      const res = await apiCall('/config', { method: 'POST', body: JSON.stringify(patch) });
      if (res && res.success) {
        await refreshState();
      }
    } catch (e) {
      toast(`⚠️ ${e.message}`, 'error');
    }
  }

  function bindMainEvents(pane) {
    pane.querySelector('#ncis-btn-toggle-master')?.addEventListener('click', () => {
      const cur = Boolean(stateData?.config?.enabled);
      saveGlobalConfig({ enabled: !cur });
    });
    pane.querySelector('#ncis-btn-scan-now')?.addEventListener('click', async () => {
      busyScan = true;
      renderMainContent();
      try {
        const res = await apiCall('/scan-now', { method: 'POST', body: '{}' });
        stateData = res;
        toast(`🔍 สแกนเสร็จ (${res.result?.matches ?? 0} รายการตรงเงื่อนไข)`, 'info');
      } catch (e) {
        toast(`⚠️ ${e.message}`, 'error');
      } finally {
        busyScan = false;
        renderMainContent();
      }
    });
    pane.querySelector('#ncis-btn-add-rule')?.addEventListener('click', async () => {
      await ensureCatalog();
      draftRule = makeBlankRule();
      renderModal();
    });
    pane.querySelector('#ncis-btn-quick-echo')?.addEventListener('click', async () => {
      await ensureCatalog();
      draftRule = makeBlankRule('echo_gold');
      renderModal();
    });
    pane.querySelector('#ncis-cfg-mode')?.addEventListener('change', (e) => {
      saveGlobalConfig({ mode: e.target.value });
    });
    pane.querySelector('#ncis-cfg-interval')?.addEventListener('change', (e) => {
      saveGlobalConfig({ scanIntervalSec: Number(e.target.value) || 5 });
    });
    pane.querySelector('#ncis-cfg-max-spend')?.addEventListener('change', (e) => {
      saveGlobalConfig({ maxSpendPerListing: Number(e.target.value) || 50000000 });
    });
    pane.querySelector('#ncis-cfg-reserve')?.addEventListener('change', (e) => {
      saveGlobalConfig({ minReserveCoins: Number(e.target.value) || 0 });
    });
    pane.querySelector('#ncis-cfg-pages')?.addEventListener('change', (e) => {
      saveGlobalConfig({ maxPagesPerRule: Number(e.target.value) || 3 });
    });
    pane.querySelector('#ncis-btn-toggle-buyers')?.addEventListener('click', () => {
      showBuyerPicker = !showBuyerPicker;
      renderMainContent();
    });
    pane.querySelector('#ncis-btn-clear-buyers')?.addEventListener('click', () => {
      saveGlobalConfig({ buyerProfileIds: [] });
    });
    pane.querySelectorAll('[data-ncis-buyer]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-ncis-buyer');
        const cur = new Set(stateData?.config?.buyerProfileIds || []);
        if (cur.has(pid)) cur.delete(pid);
        else cur.add(pid);
        saveGlobalConfig({ buyerProfileIds: Array.from(cur) });
      });
    });
    pane.querySelectorAll('[data-ncis-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeSubTab = btn.getAttribute('data-ncis-tab');
        renderMainContent();
      });
    });
    pane.querySelector('#ncis-btn-clear-hist')?.addEventListener('click', async () => {
      if (!window.confirm('ล้างรายการที่พบและประวัติการซื้อทั้งหมดหรือไม่?')) return;
      await apiCall('/clear-history', { method: 'POST', body: '{}' });
      await refreshState();
    });
    pane.querySelectorAll('[data-ncis-toggle-rule]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-ncis-toggle-rule');
        await apiCall(`/rules/${encodeURIComponent(id)}/toggle`, { method: 'POST', body: '{}' });
        await refreshState();
      });
    });
    pane.querySelectorAll('[data-ncis-scan-rule]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-ncis-scan-rule');
        busyScan = true;
        renderMainContent();
        try {
          const res = await apiCall('/scan-now', { method: 'POST', body: JSON.stringify({ ruleId: id }) });
          stateData = res;
          toast(`🔍 สแกนกฎเสร็จ (พบ ${res.result?.matches ?? 0} รายการ)`, 'info');
        } finally {
          busyScan = false;
          renderMainContent();
        }
      });
    });
    pane.querySelectorAll('[data-ncis-edit-rule]').forEach(btn => {
      btn.addEventListener('click', async () => {
        await ensureCatalog();
        const id = btn.getAttribute('data-ncis-edit-rule');
        const found = (stateData?.config?.rules || []).find(x => x.id === id);
        if (!found) return;
        draftRule = JSON.parse(JSON.stringify(found));
        renderModal();
      });
    });
    pane.querySelectorAll('[data-ncis-del-rule]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-ncis-del-rule');
        if (!window.confirm('ลบเงื่อนไขนี้หรือไม่?')) return;
        await apiCall(`/rules/${encodeURIComponent(id)}`, { method: 'DELETE' });
        await refreshState();
      });
    });
    pane.querySelectorAll('[data-ncis-manual-buy]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const listingId = btn.getAttribute('data-ncis-manual-buy');
        const ruleId = btn.getAttribute('data-ncis-rule');
        btn.disabled = true;
        try {
          const res = await apiCall('/manual-buy', { method: 'POST', body: JSON.stringify({ listingId, ruleId }) });
          if (res.success) {
            toast(`✅ ซื้อสำเร็จโดย ${res.result?.buyerName || ''}`, 'success');
          } else {
            toast(`⚠️ ${res.result?.error || res.error || 'ซื้อไม่สำเร็จ'}`, 'warning');
          }
          stateData = res;
          renderMainContent();
        } catch (e) {
          toast(`⚠️ ${e.message}`, 'error');
        }
      });
    });
  }

  function render() {
    if (isTabVisible()) {
      renderMainContent();
    }
  }

  window.NCItemSniper = {
    onTabShown: async () => {
      unlocked = Boolean(window.__secretItemSniperUnlocked);
      renderMainContent();
      if (unlocked) {
        await ensureCatalog().catch(() => {});
        await refreshState();
        startPolling();
      }
    },
    onAccessChanged: (next) => {
      unlocked = Boolean(next);
      if (unlocked) {
        if (isTabVisible()) {
          ensureCatalog().catch(() => {});
          refreshState();
        }
        startPolling();
      } else {
        stopPolling();
        if (isTabVisible()) renderMainContent();
      }
    },
    refresh: refreshState
  };
})();
