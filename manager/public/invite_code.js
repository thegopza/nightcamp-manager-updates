// manager/public/invite_code.js — Multi-Code Friend Invite / Referral Auto-Fill & Mixing UI
(function () {
  'use strict';

  const STATE = {
    settings: { enabled: false, mode: 'random_balanced', codes: [] },
    stats: { totalCodes: 0, activeCodes: 0, eligibleCodes: 0, totalUsed: 0, activeAssignmentsCount: 0 },
    busy: false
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

  function applyStatusPayload(data) {
    if (!data) return;
    if (data.settings) STATE.settings = data.settings;
    if (data.stats) STATE.stats = data.stats;
    renderAll();
  }

  function renderToolbarBadge() {
    const badge = $('toolbar-invite-code-badge');
    if (!badge) return;
    const enabled = Boolean(STATE.settings?.enabled);
    const eligibleCount = Number(STATE.stats?.eligibleCodes) || 0;
    const totalCount = Number(STATE.stats?.totalCodes) || 0;
    if (enabled && eligibleCount > 0) {
      badge.textContent = `ON · ${eligibleCount} โค้ด`;
      badge.style.background = 'rgba(16, 185, 129, 0.25)';
      badge.style.color = '#6ee7b7';
      badge.style.borderColor = 'rgba(52, 211, 153, 0.5)';
    } else if (enabled && totalCount === 0) {
      badge.textContent = 'ON · ยังไม่มีโค้ด';
      badge.style.background = 'rgba(245, 158, 11, 0.22)';
      badge.style.color = '#fde68a';
      badge.style.borderColor = 'rgba(251, 191, 36, 0.45)';
    } else if (enabled) {
      badge.textContent = 'ON · หมดโควต้า';
      badge.style.background = 'rgba(244, 63, 94, 0.2)';
      badge.style.color = '#fda4af';
      badge.style.borderColor = 'rgba(244, 63, 94, 0.45)';
    } else {
      badge.textContent = totalCount > 0 ? `ปิด (${totalCount})` : 'ปิด';
      badge.style.background = 'rgba(148, 163, 184, 0.2)';
      badge.style.color = '#cbd5e1';
      badge.style.borderColor = 'rgba(148, 163, 184, 0.35)';
    }
  }

  function renderModalControls() {
    const chk = $('ic-enabled');
    const pill = $('ic-status-pill');
    const modeSel = $('ic-mode');
    const statsLine = $('ic-stats-line');
    const enabled = Boolean(STATE.settings?.enabled);

    if (chk) chk.checked = enabled;
    if (modeSel && STATE.settings?.mode) modeSel.value = STATE.settings.mode;
    if (pill) {
      if (enabled) {
        pill.textContent = '🟢 เปิดใช้งาน';
        pill.style.background = 'rgba(16, 185, 129, 0.22)';
        pill.style.color = '#6ee7b7';
        pill.style.borderColor = 'rgba(52, 211, 153, 0.5)';
      } else {
        pill.textContent = '⏸️ ปิดอยู่';
        pill.style.background = 'rgba(148, 163, 184, 0.2)';
        pill.style.color = '#cbd5e1';
        pill.style.borderColor = 'rgba(148, 163, 184, 0.35)';
      }
    }
    if (statsLine) {
      const st = STATE.stats || {};
      statsLine.innerHTML =
        `ทั้งหมด <b>${st.totalCodes || 0}</b> โค้ด · ` +
        `เปิดใช้งาน <b style="color:#6ee7b7;">${st.eligibleCodes || 0}</b> โค้ด · ` +
        `ใช้สมัครแล้วรวม <b style="color:#fde68a;">${(st.totalUsed || 0).toLocaleString()}</b> ครั้ง` +
        (st.activeAssignmentsCount > 0 ? ` · กำลังรอสมัคร <b>${st.activeAssignmentsCount}</b> จอ` : '');
    }
  }

  function renderCodesList() {
    const box = $('ic-codes-list');
    if (!box) return;
    const codes = Array.isArray(STATE.settings?.codes) ? STATE.settings.codes : [];
    if (codes.length === 0) {
      box.innerHTML = `<div style="padding: 26px 12px; text-align: center; color: #64748b; font-size: 12.5px;">ยังไม่มีโค้ดเชิญเพื่อน — วางโค้ดด้านบนแล้วกด <b>➕ เพิ่มโค้ด</b> หรือกด <b>📥 ดึงโค้ดจากจอที่ออนไลน์</b></div>`;
      return;
    }
    box.innerHTML = codes.map(item => {
      const quotaExhausted = Boolean(item.maxUses > 0 && item.usedCount >= item.maxUses);
      const isActive = item.enabled !== false && !quotaExhausted;
      const quotaText = item.maxUses > 0 ? `${item.usedCount}/${item.maxUses}` : `${item.usedCount}/∞`;
      const quotaBg = quotaExhausted ? 'rgba(244, 63, 94, 0.2)' : (isActive ? 'rgba(16, 185, 129, 0.18)' : 'rgba(148, 163, 184, 0.16)');
      const quotaCol = quotaExhausted ? '#fda4af' : (isActive ? '#6ee7b7' : '#cbd5e1');
      const errHtml = item.lastError
        ? `<div style="font-size: 10.5px; color: #fca5a5; margin-top: 2px;">⚠️ ${esc(item.lastError)}</div>`
        : '';
      const lastInfo = item.lastProfileName
        ? `<span style="font-size: 10.5px; color: #94a3b8;">ล่าสุด: ${esc(item.lastProfileName)}</span>`
        : '';
      return `
        <div class="ic-code-row" data-code="${esc(item.code)}" style="display: grid; grid-template-columns: auto 1fr auto auto auto auto; gap: 8px; align-items: center; padding: 8px 10px; border-radius: 9px; background: rgba(15, 23, 42, 0.85); border: 1px solid ${item.lastError ? 'rgba(248, 113, 113, 0.45)' : (isActive ? 'rgba(52, 211, 153, 0.25)' : 'rgba(148, 163, 184, 0.18)')}; opacity: ${item.enabled === false ? '0.62' : '1'};">
          <input type="checkbox" class="ic-row-toggle" data-code="${esc(item.code)}" ${item.enabled !== false ? 'checked' : ''} style="accent-color: #10b981; width: 15px; height: 15px; cursor: pointer;" title="เปิด/ปิดโค้ดนี้">
          <div style="min-width: 0;">
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span style="font-family: 'JetBrains Mono', Consolas, monospace; font-weight: 800; font-size: 13px; color: #f8fafc;">${esc(item.code)}</span>
              ${item.label ? `<span style="font-size: 10.5px; padding: 1px 7px; border-radius: 999px; background: rgba(56, 189, 248, 0.15); color: #7dd3fc; border: 1px solid rgba(56, 189, 248, 0.3);">${esc(item.label)}</span>` : ''}
              ${lastInfo}
            </div>
            ${errHtml}
          </div>
          <span style="font-size: 11px; padding: 2px 8px; border-radius: 999px; background: ${quotaBg}; color: ${quotaCol}; font-weight: 700; white-space: nowrap;" title="ใช้แล้ว / โควต้าสูงสุด">${esc(quotaText)}</span>
          <label style="display: flex; align-items: center; gap: 4px; font-size: 10.5px; color: #94a3b8; white-space: nowrap;" title="0 = ไม่จำกัด">
            จำกัด:
            <input type="number" class="form-input ic-row-maxuses" data-code="${esc(item.code)}" min="0" value="${Number(item.maxUses) || 0}" style="width: 62px; font-size: 11.5px; padding: 3px 6px; text-align: center;">
          </label>
          <button type="button" class="btn btn-ghost btn-sm ic-row-reset" data-code="${esc(item.code)}" title="รีเซ็ตยอดนับและล้างสถานะแจ้งเตือนของโค้ดนี้" style="padding: 4px 7px; font-size: 11px; color: #fde68a; border: 1px solid rgba(251, 191, 36, 0.3); cursor: pointer;">🔄</button>
          <button type="button" class="btn btn-ghost btn-sm ic-row-del" data-code="${esc(item.code)}" title="ลบโค้ดนี้" style="padding: 4px 7px; font-size: 11px; color: #fca5a5; border: 1px solid rgba(248, 113, 113, 0.3); cursor: pointer;">🗑️</button>
        </div>
      `;
    }).join('');
  }

  function renderAll() {
    renderToolbarBadge();
    renderModalControls();
    renderCodesList();
  }

  async function refreshStatus() {
    try {
      const data = await apiJson('/api/invite-codes');
      applyStatusPayload(data);
    } catch (_) {}
  }

  function openModal() {
    const modal = $('modal-invite-code');
    if (!modal) return;
    modal.style.display = 'flex';
    modal.classList.add('active');
    refreshStatus();
  }

  function closeModal() {
    const modal = $('modal-invite-code');
    if (!modal) return;
    modal.classList.remove('active');
    modal.style.display = 'none';
  }

  function init() {
    const openBtn = $('btn-open-invite-code');
    const modal = $('modal-invite-code');
    if (!openBtn || !modal) return;

    openBtn.addEventListener('click', openModal);
    $('btn-ic-close')?.addEventListener('click', closeModal);
    $('btn-ic-footer-close')?.addEventListener('click', closeModal);
    modal.addEventListener('click', e => {
      if (e.target === modal) closeModal();
    });

    $('ic-enabled')?.addEventListener('change', async ev => {
      try {
        const data = await apiJson('/api/invite-codes/settings', {
          method: 'POST',
          body: { enabled: Boolean(ev.target.checked) }
        });
        applyStatusPayload(data);
        toast(data.settings?.enabled ? 'เปิดใช้ระบบโค้ดเชิญเพื่อนอัตโนมัติแล้ว' : 'ปิดระบบโค้ดเชิญเพื่อนอัตโนมัติแล้ว', 'success');
      } catch (e) {
        toast('ตั้งค่าไม่สำเร็จ: ' + e.message, 'error');
        refreshStatus();
      }
    });

    $('ic-mode')?.addEventListener('change', async ev => {
      try {
        const data = await apiJson('/api/invite-codes/settings', {
          method: 'POST',
          body: { mode: ev.target.value }
        });
        applyStatusPayload(data);
        toast('เปลี่ยนวิธีคละโค้ดแล้ว', 'success');
      } catch (e) {
        toast('เปลี่ยนวิธีคละโค้ดไม่สำเร็จ: ' + e.message, 'error');
        refreshStatus();
      }
    });

    $('btn-ic-add')?.addEventListener('click', async () => {
      const bulkEl = $('ic-bulk-input');
      const labelEl = $('ic-label-input');
      const maxEl = $('ic-max-uses-input');
      const rawText = String(bulkEl?.value || '').trim();
      if (!rawText) {
        toast('กรุณากรอกโค้ดเชิญเพื่อนหรือลิงก์ชวนเพื่อนก่อน', 'warning');
        bulkEl?.focus();
        return;
      }
      try {
        const data = await apiJson('/api/invite-codes/add', {
          method: 'POST',
          body: {
            rawText,
            label: String(labelEl?.value || '').trim(),
            maxUses: Math.max(0, Number(maxEl?.value) || 0)
          }
        });
        applyStatusPayload(data);
        if (bulkEl) bulkEl.value = '';
        if (labelEl) labelEl.value = '';
        const addedLen = (data.added || []).length;
        const dupLen = (data.skippedDuplicates || []).length;
        const badLen = (data.invalidTokens || []).length;
        toast(
          `เพิ่มแล้ว ${addedLen} โค้ด` +
          (dupLen > 0 ? ` · ซ้ำ ${dupLen}` : '') +
          (badLen > 0 ? ` · รูปแบบไม่ถูกต้อง ${badLen}` : ''),
          addedLen > 0 ? 'success' : 'warning'
        );
      } catch (e) {
        toast('เพิ่มโค้ดไม่สำเร็จ: ' + e.message, 'error');
      }
    });

    $('btn-ic-pull-online')?.addEventListener('click', async () => {
      const btn = $('btn-ic-pull-online');
      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ กำลังดึงโค้ดจากจอออนไลน์...';
      }
      try {
        const data = await apiJson('/api/invite-codes/pull-online', {
          method: 'POST',
          body: { autoAdd: true }
        });
        applyStatusPayload(data);
        const foundLen = (data.found || []).length;
        const addedLen = (data.added || []).length;
        toast(
          foundLen > 0
            ? `สแกน ${data.scannedCount || 0} จอ · พบ ${foundLen} โค้ด · เพิ่มใหม่ ${addedLen} โค้ด`
            : `สแกน ${data.scannedCount || 0} จอ · ยังไม่พบโค้ดที่พร้อมใช้งาน`,
          foundLen > 0 ? 'success' : 'warning'
        );
      } catch (e) {
        toast('ดึงโค้ดจากจอออนไลน์ไม่สำเร็จ: ' + e.message, 'error');
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.textContent = '📥 ดึงโค้ดจากจอที่ออนไลน์';
        }
      }
    });

    $('btn-ic-reset-counts')?.addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/invite-codes/reset-counts', {
          method: 'POST',
          body: {}
        });
        applyStatusPayload(data);
        toast('รีเซ็ตยอดนับทุกโค้ดเป็น 0 แล้ว', 'success');
      } catch (e) {
        toast('รีเซ็ตยอดนับไม่สำเร็จ: ' + e.message, 'error');
      }
    });

    const listEl = $('ic-codes-list');
    listEl?.addEventListener('change', async ev => {
      const target = ev.target;
      if (!(target instanceof HTMLElement)) return;
      const code = target.getAttribute('data-code');
      if (!code) return;
      if (target.classList.contains('ic-row-toggle')) {
        try {
          const data = await apiJson('/api/invite-codes/' + encodeURIComponent(code), {
            method: 'PATCH',
            body: { enabled: Boolean(target.checked) }
          });
          applyStatusPayload(data);
        } catch (e) {
          toast('อัปเดตสถานะโค้ดไม่สำเร็จ: ' + e.message, 'error');
          refreshStatus();
        }
      } else if (target.classList.contains('ic-row-maxuses')) {
        try {
          const data = await apiJson('/api/invite-codes/' + encodeURIComponent(code), {
            method: 'PATCH',
            body: { maxUses: Math.max(0, Number(target.value) || 0) }
          });
          applyStatusPayload(data);
        } catch (e) {
          toast('อัปเดตโควต้าไม่สำเร็จ: ' + e.message, 'error');
          refreshStatus();
        }
      }
    });

    listEl?.addEventListener('click', async ev => {
      const btn = ev.target instanceof Element ? ev.target.closest('button[data-code]') : null;
      if (!btn) return;
      const code = btn.getAttribute('data-code');
      if (!code) return;
      if (btn.classList.contains('ic-row-reset')) {
        try {
          const data = await apiJson('/api/invite-codes/' + encodeURIComponent(code), {
            method: 'PATCH',
            body: { resetCount: true, clearError: true }
          });
          applyStatusPayload(data);
          toast(`รีเซ็ตยอดนับโค้ด ${code} แล้ว`, 'success');
        } catch (e) {
          toast('รีเซ็ตโค้ดไม่สำเร็จ: ' + e.message, 'error');
        }
      } else if (btn.classList.contains('ic-row-del')) {
        try {
          const data = await apiJson('/api/invite-codes/' + encodeURIComponent(code), {
            method: 'DELETE'
          });
          applyStatusPayload(data);
          toast(`ลบโค้ด ${code} แล้ว`, 'info');
        } catch (e) {
          toast('ลบโค้ดไม่สำเร็จ: ' + e.message, 'error');
        }
      }
    });

    refreshStatus();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
