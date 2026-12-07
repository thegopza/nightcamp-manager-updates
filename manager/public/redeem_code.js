// manager/public/redeem_code.js — Bulk Redeem Code & Dedicated Failed-Only Retry Dialog
(function () {
  'use strict';

  const RECENT_KEY = 'nc_recent_redeem_codes_v1';
  const POLL_INTERVAL_MS = 350;

  const STATE = {
    targets: [],
    targetFilterOpen: false,
    selectedTargetIds: null, // null = all online screens
    running: false,
    retrying: false,
    code: '',
    lastRunId: '',
    rowsByProfileId: {},
    rowOrder: [],
    retryRequestIds: {}, // profileId -> { code, requestId }
    failedSelectedIds: new Set(),
    lastRetryCode: ''
  };

  function $(id) {
    return document.getElementById(id);
  }

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }

  function toast(msg, type = 'info') {
    if (typeof window.showToast === 'function') {
      try {
        window.showToast(msg, type);
        return;
      } catch (_) {}
    }
    if (typeof window.notify === 'function') {
      try {
        window.notify(msg);
      } catch (_) {}
    }
  }

  async function apiJson(url, opts = {}) {
    const res = await fetch(url, {
      method: opts.method || 'GET',
      headers: { 'Content-Type': 'application/json' },
      ...(opts.body ? { body: JSON.stringify(opts.body) } : {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) {
      throw new Error(data.error || ('HTTP ' + res.status));
    }
    return data;
  }

  function loadRecentCodes() {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      const arr = JSON.parse(raw || '[]');
      return Array.isArray(arr) ? arr.map(x => String(x || '').trim()).filter(Boolean).slice(0, 6) : [];
    } catch (_) {
      return [];
    }
  }

  function saveRecentCode(code) {
    const clean = String(code || '').trim();
    if (!clean) return;
    try {
      const prev = loadRecentCodes().filter(c => c !== clean);
      const next = [clean, ...prev].slice(0, 6);
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch (_) {}
    renderRecentCodes();
  }

  function renderRecentCodes() {
    const bar = $('rc-recent-bar');
    if (!bar) return;
    const codes = loadRecentCodes();
    if (!codes.length) {
      bar.style.display = 'none';
      bar.innerHTML = '';
      return;
    }
    bar.style.display = 'flex';
    bar.innerHTML = '<span style="font-size:11px;color:#94a3b8;">โค้ดล่าสุด:</span>' + codes.map(c =>
      `<button type="button" class="btn btn-ghost btn-sm" data-rc-recent="${esc(c)}" style="font-size:11px;padding:2px 8px;border:1px solid rgba(217,70,239,0.35);color:#f5d0fe;background:rgba(192,38,211,0.1);border-radius:999px;">${esc(c)}</button>`
    ).join('');
    bar.querySelectorAll('[data-rc-recent]').forEach(btn => {
      btn.onclick = () => {
        const inp = $('rc-code-input');
        if (inp) {
          inp.value = btn.getAttribute('data-rc-recent') || '';
          inp.focus();
        }
      };
    });
  }

  function updateOnlinePill() {
    const pill = $('rc-online-pill');
    if (!pill) return;
    const online = STATE.targets.filter(t => t.online).length;
    const total = STATE.targets.length;
    pill.textContent = `ออนไลน์ ${online} / ${total} จอ`;
    pill.style.background = online > 0 ? 'rgba(16, 185, 129, 0.16)' : 'rgba(239, 68, 68, 0.16)';
    pill.style.color = online > 0 ? '#6ee7b7' : '#fca5a5';
    pill.style.borderColor = online > 0 ? 'rgba(52, 211, 153, 0.4)' : 'rgba(248, 113, 113, 0.4)';
  }

  function updateTargetSummary() {
    const sumEl = $('rc-target-summary');
    if (!sumEl) return;
    const onlineCount = STATE.targets.filter(t => t.online).length;
    if (STATE.selectedTargetIds === null) {
      sumEl.textContent = `ส่งให้ทุกจอที่ออนไลน์ (${onlineCount} จอ)`;
    } else {
      sumEl.textContent = `เลือกส่งเอง ${STATE.selectedTargetIds.size} จอ`;
    }
  }

  function renderTargetList() {
    const listEl = $('rc-target-list');
    if (!listEl) return;
    if (!STATE.targets.length) {
      listEl.innerHTML = '<div style="font-size:11.5px;color:#64748b;padding:8px;text-align:center;">ไม่พบโปรไฟล์</div>';
      updateTargetSummary();
      return;
    }
    const onlineSet = new Set(STATE.targets.filter(t => t.online).map(t => t.profileId));
    listEl.innerHTML = STATE.targets.map(t => {
      const checked = STATE.selectedTargetIds === null
        ? t.online
        : STATE.selectedTargetIds.has(t.profileId);
      const badge = t.online
        ? '<span style="font-size:10px;padding:1px 6px;border-radius:999px;background:rgba(16,185,129,0.2);color:#6ee7b7;border:1px solid rgba(52,211,153,0.4);">ออนไลน์</span>'
        : '<span style="font-size:10px;padding:1px 6px;border-radius:999px;background:rgba(100,116,139,0.2);color:#94a3b8;border:1px solid rgba(148,163,184,0.3);">ออฟไลน์</span>';
      return `<label data-rc-target-row="${esc(t.profileId)}" style="display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:7px;background:${checked ? 'rgba(192,38,211,0.12)' : 'rgba(15,23,42,0.5)'};border:1px solid ${checked ? 'rgba(217,70,239,0.4)' : 'rgba(255,255,255,0.06)'};cursor:pointer;font-size:12px;">
        <input type="checkbox" data-rc-target-cb="${esc(t.profileId)}" ${checked ? 'checked' : ''} style="accent-color:#d946ef;cursor:pointer;">
        <span style="font-weight:700;color:#f8fafc;">${esc(t.profileName)}</span>
        <span style="color:#cbd5e1;">${esc(t.charName || '-')}${t.lv > 0 ? ` (Lv.${t.lv})` : ''}</span>
        ${t.serverName ? `<span style="font-size:10.5px;color:#93c5fd;">${esc(t.serverName)}</span>` : ''}
        <span style="margin-left:auto;">${badge}</span>
      </label>`;
    }).join('');

    listEl.querySelectorAll('[data-rc-target-cb]').forEach(cb => {
      cb.onchange = () => {
        const pid = cb.getAttribute('data-rc-target-cb');
        if (STATE.selectedTargetIds === null) {
          STATE.selectedTargetIds = new Set(onlineSet);
        }
        if (cb.checked) STATE.selectedTargetIds.add(pid);
        else STATE.selectedTargetIds.delete(pid);
        updateTargetSummary();
        renderTargetList();
      };
    });
    updateTargetSummary();
  }

  async function refreshTargets() {
    try {
      const data = await apiJson('/api/redeem-code/targets');
      STATE.targets = Array.isArray(data.profiles) ? data.profiles : [];
      updateOnlinePill();
      renderTargetList();
    } catch (e) {
      const pill = $('rc-online-pill');
      if (pill) pill.textContent = 'โหลดรายชื่อจอไม่สำเร็จ';
    }
  }

  function getAllRows() {
    return STATE.rowOrder.map(pid => STATE.rowsByProfileId[pid]).filter(Boolean);
  }

  function getFailedRows() {
    return getAllRows().filter(r => r.status === 'failed');
  }

  function mergeRunIntoState(run, { isRetry = false } = {}) {
    if (!run || !Array.isArray(run.results)) return;
    STATE.lastRunId = run.runId || STATE.lastRunId;
    if (!isRetry) {
      STATE.code = String(run.code || '');
      STATE.rowsByProfileId = {};
      STATE.rowOrder = [];
      STATE.failedSelectedIds = new Set();
    }
    for (const r of run.results) {
      if (!r || !r.profileId) continue;
      if (!STATE.rowsByProfileId[r.profileId]) {
        STATE.rowOrder.push(r.profileId);
      }
      STATE.rowsByProfileId[r.profileId] = { ...r };
      if (r.status === 'failed' && r.keepRequestId && r.requestId) {
        STATE.retryRequestIds[r.profileId] = { code: String(run.code || ''), requestId: r.requestId };
      } else if (r.status !== 'running' && r.status !== 'pending') {
        delete STATE.retryRequestIds[r.profileId];
      }
      if (r.status === 'failed') {
        STATE.failedSelectedIds.add(r.profileId);
      } else if (r.status === 'success' || r.status === 'already_redeemed') {
        STATE.failedSelectedIds.delete(r.profileId);
      }
    }
  }

  function statusVisual(r) {
    if (r.status === 'success') {
      return {
        bg: 'rgba(6, 78, 59, 0.34)',
        border: 'rgba(52, 211, 153, 0.45)',
        pillBg: 'rgba(16, 185, 129, 0.2)',
        pillColor: '#6ee7b7',
        badge: '✅ สำเร็จ'
      };
    }
    if (r.status === 'already_redeemed') {
      return {
        bg: 'rgba(30, 58, 138, 0.28)',
        border: 'rgba(96, 165, 250, 0.45)',
        pillBg: 'rgba(59, 130, 246, 0.2)',
        pillColor: '#bfdbfe',
        badge: 'ℹ️ ใช้แล้ว'
      };
    }
    if (r.status === 'failed') {
      return {
        bg: 'rgba(127, 29, 29, 0.3)',
        border: 'rgba(248, 113, 113, 0.5)',
        pillBg: 'rgba(239, 68, 68, 0.2)',
        pillColor: '#fca5a5',
        badge: '❌ ผิดพลาด'
      };
    }
    if (r.status === 'running') {
      return {
        bg: 'rgba(120, 53, 15, 0.28)',
        border: 'rgba(251, 191, 36, 0.45)',
        pillBg: 'rgba(245, 158, 11, 0.2)',
        pillColor: '#fde68a',
        badge: '⚡ กำลังส่ง...'
      };
    }
    return {
      bg: 'rgba(15, 23, 42, 0.6)',
      border: 'rgba(148, 163, 184, 0.2)',
      pillBg: 'rgba(100, 116, 139, 0.2)',
      pillColor: '#cbd5e1',
      badge: '⏳ รอคิว'
    };
  }

  function renderMainSummaryAndList() {
    const rows = getAllRows();
    const box = $('rc-progress-box');
    const fill = $('rc-progress-fill');
    const counters = $('rc-counters');
    const listEl = $('rc-results-list');
    const openFailedBtn = $('btn-rc-open-failed');
    const failedBtnCnt = $('rc-failed-btn-count');

    let done = 0;
    let okCnt = 0;
    let alreadyCnt = 0;
    let failCnt = 0;
    for (const r of rows) {
      if (r.status === 'pending' || r.status === 'running') continue;
      done++;
      if (r.status === 'success') okCnt++;
      else if (r.status === 'already_redeemed') alreadyCnt++;
      else failCnt++;
    }

    if (box && rows.length > 0) {
      box.style.display = 'flex';
      const pct = Math.round((done / rows.length) * 100);
      if (fill) fill.style.width = pct + '%';
      if (counters) {
        const pendingCnt = rows.length - done;
        counters.innerHTML = [
          `<span style="padding:3px 9px;border-radius:999px;background:rgba(16,185,129,0.16);color:#6ee7b7;border:1px solid rgba(52,211,153,0.4);">✅ สำเร็จ ${okCnt}</span>`,
          `<span style="padding:3px 9px;border-radius:999px;background:rgba(59,130,246,0.16);color:#bfdbfe;border:1px solid rgba(96,165,250,0.4);">ℹ️ ใช้แล้ว ${alreadyCnt}</span>`,
          `<span style="padding:3px 9px;border-radius:999px;background:rgba(239,68,68,0.16);color:#fca5a5;border:1px solid rgba(248,113,113,0.45);">❌ ผิดพลาด ${failCnt}</span>`,
          pendingCnt > 0
            ? `<span style="padding:3px 9px;border-radius:999px;background:rgba(245,158,11,0.16);color:#fde68a;border:1px solid rgba(251,191,36,0.4);">⏳ รอดำเนินการ ${pendingCnt}</span>`
            : `<span style="padding:3px 9px;border-radius:999px;background:rgba(148,163,184,0.14);color:#e2e8f0;border:1px solid rgba(148,163,184,0.3);">รวม ${done}/${rows.length} จอ</span>`
        ].join('');
      }
    }

    if (openFailedBtn && failedBtnCnt) {
      failedBtnCnt.textContent = String(failCnt);
      openFailedBtn.style.display = failCnt > 0 ? 'inline-flex' : 'none';
    }

    if (!listEl || !rows.length) return;
    listEl.innerHTML = rows.map(r => {
      const v = statusVisual(r);
      const rewardLine = (r.status === 'success' && Array.isArray(r.rewardItems) && r.rewardItems.length)
        ? ` · ${r.rewardItems.join(', ')}`
        : '';
      return `<div data-rc-result-row="${esc(r.profileId)}" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 10px;border-radius:8px;background:${v.bg};border:1px solid ${v.border};font-size:12px;">
        <div style="min-width:0;flex:1;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span style="font-weight:800;color:#f8fafc;">${esc(r.profileName)}</span>
            <span style="color:#cbd5e1;">${esc(r.charName || '-')}${r.lv > 0 ? ` (Lv.${r.lv})` : ''}</span>
            ${r.serverName ? `<span style="font-size:10.5px;color:#93c5fd;">${esc(r.serverName)}</span>` : ''}
          </div>
          <div style="font-size:11px;color:#e2e8f0;margin-top:2px;word-break:break-word;">${esc(r.message || '')}${esc(rewardLine)}</div>
        </div>
        <span style="font-size:11px;font-weight:800;padding:3px 9px;border-radius:999px;background:${v.pillBg};color:${v.pillColor};white-space:nowrap;">${v.badge}</span>
      </div>`;
    }).join('');
  }

  function updateFailedSelectedControls() {
    const failedRows = getFailedRows();
    const validSet = new Set(failedRows.map(r => r.profileId));
    for (const id of Array.from(STATE.failedSelectedIds)) {
      if (!validSet.has(id)) STATE.failedSelectedIds.delete(id);
    }
    const selCount = STATE.failedSelectedIds.size;
    const selEl = $('rcf-selected-count');
    const btnCountEl = $('rcf-retry-btn-count');
    const badgeEl = $('rcf-count-badge');
    const retryBtn = $('btn-rcf-retry-selected');
    if (selEl) selEl.textContent = String(selCount);
    if (btnCountEl) btnCountEl.textContent = String(selCount);
    if (badgeEl) badgeEl.textContent = `${failedRows.length} จอ`;
    if (retryBtn) {
      retryBtn.disabled = STATE.retrying || failedRows.length === 0 || selCount === 0;
      retryBtn.style.opacity = retryBtn.disabled ? '0.55' : '1';
    }
  }

  function renderFailedModal() {
    const failedRows = getFailedRows();
    const listEl = $('rcf-list');
    if (!listEl) return;

    updateFailedSelectedControls();

    if (!failedRows.length) {
      listEl.innerHTML = `<div style="text-align:center;padding:34px 14px;color:#6ee7b7;font-size:13.5px;font-weight:700;">
        🎉 ส่งกรอกโค้ดซ้ำสำเร็จครบทุกจอที่ผิดพลาดแล้ว!
      </div>`;
      return;
    }

    listEl.innerHTML = failedRows.map(r => {
      const checked = STATE.failedSelectedIds.has(r.profileId);
      const isBusy = STATE.retrying && checked;
      return `<div data-rcf-row="${esc(r.profileId)}" style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:9px;background:${checked ? 'rgba(239,68,68,0.18)' : 'rgba(15,23,42,0.72)'};border:1px solid ${checked ? 'rgba(248,113,113,0.58)' : 'rgba(148,163,184,0.22)'};cursor:pointer;transition:background 0.15s ease;">
        <input type="checkbox" data-rcf-cb="${esc(r.profileId)}" ${checked ? 'checked' : ''} style="width:16px;height:16px;accent-color:#f59e0b;cursor:pointer;flex-shrink:0;">
        <div style="min-width:0;flex:1;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span style="font-weight:800;font-size:12.5px;color:#f8fafc;">${esc(r.profileName)}</span>
            <span style="font-size:12px;color:#cbd5e1;">${esc(r.charName || '-')}${r.lv > 0 ? ` (Lv.${r.lv})` : ''}</span>
            ${r.serverName ? `<span style="font-size:10.5px;padding:1px 6px;border-radius:999px;background:rgba(56,189,248,0.16);color:#93c5fd;border:1px solid rgba(56,189,248,0.35);">${esc(r.serverName)}</span>` : ''}
          </div>
          <div style="margin-top:3px;font-size:11.5px;color:#fecaca;font-weight:600;word-break:break-word;">⚠️ ${esc(r.message || 'กรอกโค้ดไม่สำเร็จ')}</div>
        </div>
        <button type="button" data-rcf-retry-one="${esc(r.profileId)}" ${STATE.retrying ? 'disabled' : ''} style="background:rgba(245,158,11,0.2);border:1px solid rgba(251,191,36,0.5);color:#fde68a;font-size:11.5px;font-weight:700;padding:5px 10px;border-radius:7px;cursor:pointer;white-space:nowrap;flex-shrink:0;">
          ${isBusy ? '⏳ กำลังส่ง...' : '🔁 ส่งใหม่'}
        </button>
      </div>`;
    }).join('');

    listEl.querySelectorAll('[data-rcf-row]').forEach(rowEl => {
      rowEl.onclick = (e) => {
        if (e.target.closest('button') || e.target.tagName === 'INPUT') return;
        const pid = rowEl.getAttribute('data-rcf-row');
        if (!pid) return;
        if (STATE.failedSelectedIds.has(pid)) STATE.failedSelectedIds.delete(pid);
        else STATE.failedSelectedIds.add(pid);
        renderFailedModal();
      };
    });

    listEl.querySelectorAll('[data-rcf-cb]').forEach(cb => {
      cb.onchange = () => {
        const pid = cb.getAttribute('data-rcf-cb');
        if (!pid) return;
        if (cb.checked) STATE.failedSelectedIds.add(pid);
        else STATE.failedSelectedIds.delete(pid);
        renderFailedModal();
      };
    });

    listEl.querySelectorAll('[data-rcf-retry-one]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const pid = btn.getAttribute('data-rcf-retry-one');
        if (pid) retryFailedTargets([pid]);
      };
    });
  }

  function showFailedBanner(msg, kind = 'info') {
    const el = $('rcf-retry-status-banner');
    if (!el) return;
    if (!msg) {
      el.style.display = 'none';
      el.textContent = '';
      return;
    }
    el.style.display = 'block';
    if (kind === 'success') {
      el.style.background = 'rgba(16, 185, 129, 0.16)';
      el.style.border = '1px solid rgba(52, 211, 153, 0.45)';
      el.style.color = '#6ee7b7';
    } else if (kind === 'error') {
      el.style.background = 'rgba(239, 68, 68, 0.16)';
      el.style.border = '1px solid rgba(248, 113, 113, 0.45)';
      el.style.color = '#fecaca';
    } else {
      el.style.background = 'rgba(245, 158, 11, 0.15)';
      el.style.border = '1px solid rgba(251, 191, 36, 0.45)';
      el.style.color = '#fde68a';
    }
    el.textContent = msg;
  }

  function openFailedModal({ autoOpened = false } = {}) {
    const m = $('modal-redeem-failed');
    if (!m) return;
    const failedRows = getFailedRows();
    for (const r of failedRows) STATE.failedSelectedIds.add(r.profileId);
    const inp = $('rcf-code-input');
    if (inp) inp.value = STATE.lastRetryCode || STATE.code || '';
    if (autoOpened) {
      showFailedBanner(`พบ ${failedRows.length} จอที่กรอกโค้ดไม่สำเร็จ — ตรวจสอบเหตุผล แก้โค้ด (ถ้าจำเป็น) แล้วกดส่งใหม่ได้เลย`, 'error');
    } else {
      showFailedBanner('', 'info');
    }
    renderFailedModal();
    m.style.display = 'flex';
  }

  function closeFailedModal() {
    if (STATE.retrying) return;
    const m = $('modal-redeem-failed');
    if (m) m.style.display = 'none';
  }

  function openRedeemCodeModal() {
    const m = $('modal-redeem-code');
    if (!m) return;
    m.style.display = 'flex';
    renderRecentCodes();
    renderMainSummaryAndList();
    refreshTargets();
    const inp = $('rc-code-input');
    if (inp) setTimeout(() => inp.focus(), 20);
  }

  function closeRedeemCodeModal() {
    if (STATE.running) return;
    const m = $('modal-redeem-code');
    if (m) m.style.display = 'none';
  }

  async function pollRunUntilDone(runId, { isRetry = false, onProgress } = {}) {
    while (true) {
      const data = await apiJson('/api/redeem-code/status?runId=' + encodeURIComponent(runId));
      const run = data.run;
      mergeRunIntoState(run, { isRetry });
      renderMainSummaryAndList();
      if (typeof onProgress === 'function') onProgress(run);
      if (run.status === 'done') return run;
      await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
    }
  }

  async function startMainRedeem() {
    if (STATE.running || STATE.retrying) return;
    const inp = $('rc-code-input');
    const code = String(inp ? inp.value : '').trim();
    if (!code) {
      toast('⚠️ กรุณาพิมพ์ Redeem Code ก่อนส่ง', 'error');
      if (inp) inp.focus();
      return;
    }

    const submitBtn = $('btn-rc-submit');
    STATE.running = true;
    STATE.lastRetryCode = code;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ กำลังส่งทุกจอ...';
    }

    try {
      const payload = { code };
      if (STATE.selectedTargetIds !== null) {
        const chosen = Array.from(STATE.selectedTargetIds);
        if (!chosen.length) {
          throw new Error('กรุณาเลือกอย่างน้อย 1 จอ หรือล้างตัวกรองเพื่อส่งทุกจอ');
        }
        payload.profileIds = chosen;
      }

      const startData = await apiJson('/api/redeem-code/run', { method: 'POST', body: payload });
      saveRecentCode(code);
      mergeRunIntoState(startData.run, { isRetry: false });
      renderMainSummaryAndList();

      const finalRun = await pollRunUntilDone(startData.run.runId, { isRetry: false });
      if (finalRun.failedCount > 0) {
        toast(`ส่งโค้ดเสร็จสิ้น: สำเร็จ ${finalRun.successCount}, ใช้แล้ว ${finalRun.alreadyCount}, ผิดพลาด ${finalRun.failedCount} จอ`, 'warning');
        openFailedModal({ autoOpened: true });
      } else {
        toast(`🎁 ส่ง Redeem Code เสร็จครบทุกจอ! (สำเร็จ ${finalRun.successCount}, ใช้แล้ว ${finalRun.alreadyCount})`, 'success');
      }
    } catch (e) {
      toast('❌ ' + (e?.message || e || 'ส่งโค้ดไม่สำเร็จ'), 'error');
    } finally {
      STATE.running = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = '🎁 ส่งโค้ดทุกจอ';
      }
    }
  }

  async function retryFailedTargets(overrideIds) {
    if (STATE.retrying || STATE.running) return;
    const failedRows = getFailedRows();
    if (!failedRows.length) return;

    const targetIds = Array.isArray(overrideIds) && overrideIds.length
      ? overrideIds.filter(id => STATE.rowsByProfileId[id]?.status === 'failed')
      : failedRows.map(r => r.profileId).filter(id => STATE.failedSelectedIds.has(id));

    if (!targetIds.length) {
      toast('⚠️ กรุณาเลือกจอที่ผิดพลาดอย่างน้อย 1 จอ', 'error');
      return;
    }

    const inp = $('rcf-code-input');
    const retryCode = String(inp ? inp.value : STATE.code).trim();
    if (!retryCode) {
      toast('⚠️ กรุณาพิมพ์โค้ดก่อนกดส่งใหม่', 'error');
      if (inp) inp.focus();
      return;
    }

    STATE.retrying = true;
    STATE.lastRetryCode = retryCode;
    const progWrap = $('rcf-progress-bar-wrap');
    const progFill = $('rcf-progress-fill');
    if (progWrap) progWrap.style.display = 'block';
    if (progFill) progFill.style.width = '10%';
    showFailedBanner(`⏳ กำลังส่งโค้ด "${retryCode}" ใหม่เฉพาะ ${targetIds.length} จอที่เลือก...`, 'info');
    renderFailedModal();

    try {
      const requestIds = {};
      for (const pid of targetIds) {
        const saved = STATE.retryRequestIds[pid];
        if (saved && saved.code === retryCode && saved.requestId) {
          requestIds[pid] = saved.requestId;
        }
      }
      const startData = await apiJson('/api/redeem-code/run', {
        method: 'POST',
        body: { code: retryCode, profileIds: targetIds, requestIds }
      });
      saveRecentCode(retryCode);
      mergeRunIntoState(startData.run, { isRetry: true });
      renderMainSummaryAndList();

      const finalRetryRun = await pollRunUntilDone(startData.run.runId, {
        isRetry: true,
        onProgress: (run) => {
          if (progFill && run.total > 0) {
            progFill.style.width = Math.round((run.done / run.total) * 100) + '%';
          }
          renderFailedModal();
        }
      });

      const resolvedNow = finalRetryRun.successCount + finalRetryRun.alreadyCount;
      const remainFailed = getFailedRows().length;
      if (remainFailed === 0) {
        showFailedBanner(`✅ รอบส่งซ้ำสำเร็จเพิ่ม ${resolvedNow} จอ — แก้ไขครบทุกจอเรียบร้อยแล้ว!`, 'success');
        toast('🎉 ส่ง Redeem Code ซ้ำสำเร็จครบทุกจอที่ผิดพลาด!', 'success');
      } else {
        showFailedBanner(`✅ สำเร็จ/ใช้แล้วเพิ่ม ${resolvedNow} จอ · ❌ ยังเหลือผิดพลาด ${remainFailed} จอ`, resolvedNow > 0 ? 'info' : 'error');
        toast(`ส่งซ้ำเสร็จสิ้น: ผ่านเพิ่ม ${resolvedNow} จอ · เหลือผิดพลาด ${remainFailed} จอ`, resolvedNow > 0 ? 'info' : 'warning');
      }
    } catch (e) {
      showFailedBanner('❌ ' + (e?.message || e || 'ส่งซ้ำไม่สำเร็จ'), 'error');
      toast('❌ ' + (e?.message || e || 'ส่งซ้ำไม่สำเร็จ'), 'error');
    } finally {
      STATE.retrying = false;
      if (progWrap) progWrap.style.display = 'none';
      if (progFill) progFill.style.width = '0%';
      renderMainSummaryAndList();
      renderFailedModal();
    }
  }

  function bindEvents() {
    const openBtn = $('btn-open-redeem-code');
    if (openBtn) openBtn.onclick = openRedeemCodeModal;

    const closeBtn = $('btn-rc-close');
    const footerCloseBtn = $('btn-rc-footer-close');
    if (closeBtn) closeBtn.onclick = closeRedeemCodeModal;
    if (footerCloseBtn) footerCloseBtn.onclick = closeRedeemCodeModal;

    const submitBtn = $('btn-rc-submit');
    if (submitBtn) submitBtn.onclick = startMainRedeem;

    const codeInp = $('rc-code-input');
    if (codeInp) {
      codeInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          startMainRedeem();
        }
      });
    }

    const targetToggleBtn = $('btn-rc-target-toggle');
    if (targetToggleBtn) {
      targetToggleBtn.onclick = () => {
        STATE.targetFilterOpen = !STATE.targetFilterOpen;
        const box = $('rc-target-box');
        if (box) box.style.display = STATE.targetFilterOpen ? 'block' : 'none';
      };
    }

    const selOnlineBtn = $('btn-rc-select-online');
    if (selOnlineBtn) {
      selOnlineBtn.onclick = () => {
        STATE.selectedTargetIds = null;
        renderTargetList();
      };
    }
    const selNoneBtn = $('btn-rc-select-none');
    if (selNoneBtn) {
      selNoneBtn.onclick = () => {
        STATE.selectedTargetIds = new Set();
        renderTargetList();
      };
    }

    const openFailedBtn = $('btn-rc-open-failed');
    if (openFailedBtn) openFailedBtn.onclick = () => openFailedModal({ autoOpened: false });

    const rcfClose = $('btn-rcf-close');
    const rcfFooterClose = $('btn-rcf-footer-close');
    if (rcfClose) rcfClose.onclick = closeFailedModal;
    if (rcfFooterClose) rcfFooterClose.onclick = closeFailedModal;

    const rcfSelAll = $('btn-rcf-select-all');
    if (rcfSelAll) {
      rcfSelAll.onclick = () => {
        for (const r of getFailedRows()) STATE.failedSelectedIds.add(r.profileId);
        renderFailedModal();
      };
    }
    const rcfClearAll = $('btn-rcf-clear-all');
    if (rcfClearAll) {
      rcfClearAll.onclick = () => {
        STATE.failedSelectedIds.clear();
        renderFailedModal();
      };
    }
    const rcfRetryBtn = $('btn-rcf-retry-selected');
    if (rcfRetryBtn) rcfRetryBtn.onclick = () => retryFailedTargets(null);

    const rcfInp = $('rcf-code-input');
    if (rcfInp) {
      rcfInp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          retryFailedTargets(null);
        }
      });
    }

    const mainModal = $('modal-redeem-code');
    if (mainModal) {
      mainModal.addEventListener('click', (e) => {
        if (e.target === mainModal) closeRedeemCodeModal();
      });
    }
    const failedModal = $('modal-redeem-failed');
    if (failedModal) {
      failedModal.addEventListener('click', (e) => {
        if (e.target === failedModal) closeFailedModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const fm = $('modal-redeem-failed');
      if (fm && fm.style.display === 'flex') {
        closeFailedModal();
        return;
      }
      const mm = $('modal-redeem-code');
      if (mm && mm.style.display === 'flex') {
        closeRedeemCodeModal();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindEvents);
  } else {
    bindEvents();
  }

  window.openRedeemCodeModal = openRedeemCodeModal;
  window.__ncRedeemCodeTestApi = {
    STATE,
    openRedeemCodeModal,
    openFailedModal,
    closeFailedModal,
    startMainRedeem,
    retryFailedTargets,
    getFailedRows,
    getAllRows
  };
})();
