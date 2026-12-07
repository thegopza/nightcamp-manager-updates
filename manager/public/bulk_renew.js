// manager/public/bulk_renew.js — Multi-Screen Bulk Renew Selection & Dispatch UI
(function () {
  'use strict';

  const STATE = {
    profiles: [],
    plans: [],
    autoRenewSettings: { levelTriggerMinLevel: 40, vaultSaveEnabled: true },
    selectedIds: new Set(),
    submitting: false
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

  function formatJobName(rawClass) {
    const raw = String(rawClass || '').trim();
    if (!raw || raw === '-') return 'ไม่ระบุอาชีพ';
    if (typeof window.planClassLabel === 'function') {
      const mapped = String(window.planClassLabel(raw) || '').replace(/^\[Class \d\]\s*/, '').trim();
      if (mapped && mapped !== raw) return mapped;
    }
    return raw;
  }

  function getProfileGold(p) {
    const ls = p && p.liveState;
    if (ls && typeof ls.zeny === 'number' && Number.isFinite(ls.zeny)) return Math.max(0, Math.floor(ls.zeny));
    if (ls && typeof ls.coins === 'number' && Number.isFinite(ls.coins)) return Math.max(0, Math.floor(ls.coins));
    if (typeof p?.lastZeny === 'number' && Number.isFinite(p.lastZeny)) return Math.max(0, Math.floor(p.lastZeny));
    return 0;
  }

  function getProfileVaultGold(p) {
    const ls = p && p.liveState;
    if (ls && typeof ls.vaultCoins === 'number' && Number.isFinite(ls.vaultCoins)) return Math.max(0, Math.floor(ls.vaultCoins));
    if (typeof p?.lastVaultCoins === 'number' && Number.isFinite(p.lastVaultCoins)) return Math.max(0, Math.floor(p.lastVaultCoins));
    return null;
  }

  function getProfileLevel(p) {
    const ls = p && p.liveState;
    return Number(ls?.baseLv ?? ls?.lv ?? ls?.level ?? p?.lastLevel ?? 0) || 0;
  }

  function getProfileJob(p) {
    const ls = p && p.liveState;
    return formatJobName(ls?.charClass || ls?.job || p?.charClass || '');
  }

  function isEligibleForBulkRenew(p) {
    return Boolean(p && p.isRunning && !p.renewState?.active);
  }

  function getFilteredProfiles() {
    const q = String($('br-search')?.value || '').trim().toLowerCase();
    return (STATE.profiles || []).filter(p => {
      if (!p || !p.id) return false;
      if (!q) return true;
      const charName = String(p.liveState?.charName || p.lastCharName || p.charName || '').toLowerCase();
      const profName = String(p.name || '').toLowerCase();
      const job = getProfileJob(p).toLowerCase();
      return profName.includes(q) || charName.includes(q) || job.includes(q);
    });
  }

  function renderFooterSummary() {
    const countEl = $('br-selected-count');
    const sumEl = $('br-summary-text');
    const submitBtn = $('btn-br-submit');
    let selectedCount = 0;
    let totalGold = 0;
    for (const p of STATE.profiles) {
      if (STATE.selectedIds.has(p.id) && isEligibleForBulkRenew(p)) {
        selectedCount++;
        totalGold += getProfileGold(p);
      }
    }
    if (countEl) countEl.textContent = String(selectedCount);
    if (submitBtn) submitBtn.disabled = STATE.submitting || selectedCount === 0;
    if (sumEl) {
      sumEl.innerHTML = selectedCount > 0
        ? `เลือกแล้ว <b style="color:#7dd3fc;">${selectedCount}</b> จอ · เงินในตัวรวม <b style="color:#fde68a;">${totalGold.toLocaleString()} g</b>`
        : 'เลือกอย่างน้อย 1 จอที่ออนไลน์อยู่เพื่อสั่ง Renew';
    }
  }

  function renderProfileList() {
    const listEl = $('br-profile-list');
    if (!listEl) return;
    const rows = getFilteredProfiles();
    if (rows.length === 0) {
      listEl.innerHTML = `<div style="padding: 28px 12px; text-align: center; color: #64748b; font-size: 12.5px;">ไม่พบโปรไฟล์ที่ตรงกับคำค้นหา</div>`;
      renderFooterSummary();
      return;
    }

    const sorted = rows.slice().sort((a, b) => {
      const ea = isEligibleForBulkRenew(a) ? 1 : 0;
      const eb = isEligibleForBulkRenew(b) ? 1 : 0;
      if (ea !== eb) return eb - ea;
      const ta = a.trashState?.marked ? 1 : 0;
      const tb = b.trashState?.marked ? 1 : 0;
      if (ta !== tb) return tb - ta;
      return String(a.name || '').localeCompare(String(b.name || ''), 'th');
    });

    listEl.innerHTML = sorted.map(p => {
      const eligible = isEligibleForBulkRenew(p);
      const checked = eligible && STATE.selectedIds.has(p.id);
      const charName = String(p.liveState?.charName || p.lastCharName || p.charName || '-').trim();
      const lv = getProfileLevel(p);
      const job = getProfileJob(p);
      const gold = getProfileGold(p);
      const vaultGold = getProfileVaultGold(p);
      const isTrash = Boolean(p.trashState?.marked);
      const isRenewing = Boolean(p.renewState?.active);
      const isWithdrawPending = Boolean(p.vaultWithdrawState?.pending || p.vaultWithdrawState?.active);

      const badges = [];
      if (!p.isRunning) badges.push(`<span style="font-size: 9.5px; padding: 1px 6px; border-radius: 999px; background: rgba(148,163,184,0.18); color: #94a3b8;">ออฟไลน์</span>`);
      else if (isRenewing) badges.push(`<span style="font-size: 9.5px; padding: 1px 6px; border-radius: 999px; background: rgba(250,204,21,0.22); color: #fef08a;">⏳ กำลัง Renew</span>`);
      else badges.push(`<span style="font-size: 9.5px; padding: 1px 6px; border-radius: 999px; background: rgba(16,185,129,0.2); color: #6ee7b7;">ออนไลน์</span>`);
      if (isTrash) badges.push(`<span style="font-size: 9.5px; padding: 1px 6px; border-radius: 999px; background: rgba(132,204,22,0.24); color: #bef264;">🗑️ ขยะ</span>`);
      if (isWithdrawPending) badges.push(`<span style="font-size: 9.5px; padding: 1px 6px; border-radius: 999px; background: rgba(56,189,248,0.2); color: #7dd3fc;">📦 รอดึงคลังอัตโนมัติ</span>`);

      return `
        <div class="br-profile-row" data-pid="${esc(p.id)}" data-eligible="${eligible ? '1' : '0'}" style="display: grid; grid-template-columns: 32px 1.45fr 1fr 1.15fr; gap: 8px; align-items: center; padding: 8px 10px; border-radius: 9px; background: ${checked ? 'rgba(14, 165, 233, 0.16)' : 'rgba(15, 23, 42, 0.85)'}; border: 1px solid ${checked ? 'rgba(56, 189, 248, 0.68)' : 'rgba(148, 163, 184, 0.18)'}; cursor: ${eligible ? 'pointer' : 'not-allowed'}; opacity: ${eligible ? '1' : '0.52'}; transition: background 0.12s ease, border-color 0.12s ease;">
          <div>
            <input type="checkbox" class="br-row-chk" data-pid="${esc(p.id)}" ${checked ? 'checked' : ''} ${eligible ? '' : 'disabled'} style="accent-color: #38bdf8; width: 16px; height: 16px; cursor: ${eligible ? 'pointer' : 'not-allowed'};">
          </div>
          <div style="min-width: 0;">
            <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
              <span style="font-size: 12.5px; font-weight: 800; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${esc(p.name || p.id)}</span>
              ${badges.join('')}
            </div>
            <div style="font-size: 11px; color: #cbd5e1; margin-top: 2px;">
              🧙 <b>${esc(charName)}</b>${lv > 0 ? ` · <span style="color:#7dd3fc;font-weight:700;">Lv.${lv}</span>` : ''}
            </div>
          </div>
          <div style="min-width: 0;">
            <span style="display: inline-block; font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(99, 102, 241, 0.2); border: 1px solid rgba(129, 140, 248, 0.35); color: #c7d2fe; font-weight: 700; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${esc(job)}</span>
          </div>
          <div style="text-align: right; min-width: 0;">
            <div style="font-size: 12.5px; font-weight: 800; color: #fde68a; font-family: 'JetBrains Mono', Consolas, monospace;">${gold.toLocaleString()} g</div>
            ${vaultGold !== null ? `<div style="font-size: 10px; color: #94a3b8;">คลังร่วม: ${vaultGold.toLocaleString()} g</div>` : ''}
          </div>
        </div>
      `;
    }).join('');

    renderFooterSummary();
  }

  function syncPlanDropdown() {
    const modeSel = $('br-plan-mode');
    const planSel = $('br-plan-select');
    if (!modeSel || !planSel) return;
    planSel.style.display = modeSel.value === 'specific' ? 'block' : 'none';
    if (STATE.plans.length === 0) {
      planSel.innerHTML = '<option value="">-- ยังไม่มี Solo Plan --</option>';
    } else {
      planSel.innerHTML = STATE.plans.map(pl => (
        `<option value="${esc(pl.id)}">${esc(pl.name || pl.id)}</option>`
      )).join('');
    }
  }

  async function refreshModalData() {
    try {
      const apiBase = typeof window.API_BASE === 'string' ? window.API_BASE : '';
      const [profRes, arRes, planRes] = await Promise.all([
        fetch(`${apiBase}/api/profiles`).then(r => r.json()).catch(() => null),
        fetch(`${apiBase}/api/auto-renew/settings`).then(r => r.json()).catch(() => null),
        fetch(`${apiBase}/api/plan-profiles`).then(r => r.json()).catch(() => null)
      ]);
      if (profRes && profRes.success && Array.isArray(profRes.profiles)) {
        STATE.profiles = profRes.profiles;
      } else if (Array.isArray(window.currentProfiles)) {
        STATE.profiles = window.currentProfiles;
      }
      if (arRes && arRes.success && arRes.settings) {
        STATE.autoRenewSettings = arRes.settings;
        const chkVault = $('br-vault-save');
        if (chkVault) chkVault.checked = arRes.settings.vaultSaveEnabled !== false;
        const chkNoPrem = $('br-noprem-market');
        if (chkNoPrem) chkNoPrem.checked = arRes.settings.noPremMarketTransferEnabled !== false;
      }
      if (planRes && planRes.success && Array.isArray(planRes.profiles)) {
        STATE.plans = planRes.profiles.filter(pl => pl && !pl.hiddenInMainList && !pl.isPartyGroup);
      }
      // Prune stale / non-eligible IDs
      const eligibleIds = new Set(STATE.profiles.filter(isEligibleForBulkRenew).map(p => p.id));
      for (const id of Array.from(STATE.selectedIds)) {
        if (!eligibleIds.has(id)) STATE.selectedIds.delete(id);
      }
      syncPlanDropdown();
      renderProfileList();
    } catch (_) {}
  }

  function openBulkRenewModal() {
    const modal = $('modal-bulk-renew');
    if (!modal) return;
    STATE.selectedIds.clear();
    const banner = $('br-result-banner');
    if (banner) {
      banner.style.display = 'none';
      banner.textContent = '';
    }
    const searchEl = $('br-search');
    if (searchEl) searchEl.value = '';
    modal.style.display = 'flex';
    modal.classList.add('active');
    refreshModalData();
  }
  window.openBulkRenewModal = openBulkRenewModal;

  function closeBulkRenewModal() {
    const modal = $('modal-bulk-renew');
    if (!modal) return;
    modal.classList.remove('active');
    modal.style.display = 'none';
  }

  function init() {
    const modal = $('modal-bulk-renew');
    if (!modal) return;

    $('btn-br-close')?.addEventListener('click', closeBulkRenewModal);
    $('btn-br-cancel')?.addEventListener('click', closeBulkRenewModal);
    modal.addEventListener('click', e => {
      if (e.target === modal) closeBulkRenewModal();
    });

    $('br-search')?.addEventListener('input', renderProfileList);
    $('br-plan-mode')?.addEventListener('change', syncPlanDropdown);

    $('btn-br-sel-online')?.addEventListener('click', () => {
      for (const p of getFilteredProfiles()) {
        if (isEligibleForBulkRenew(p)) STATE.selectedIds.add(p.id);
      }
      renderProfileList();
    });
    $('btn-br-sel-trash')?.addEventListener('click', () => {
      STATE.selectedIds.clear();
      for (const p of STATE.profiles) {
        if (isEligibleForBulkRenew(p) && p.trashState?.marked) STATE.selectedIds.add(p.id);
      }
      renderProfileList();
    });
    $('btn-br-sel-level')?.addEventListener('click', () => {
      const minLv = Number(STATE.autoRenewSettings?.levelTriggerMinLevel) || 40;
      STATE.selectedIds.clear();
      for (const p of STATE.profiles) {
        if (isEligibleForBulkRenew(p) && getProfileLevel(p) > minLv) STATE.selectedIds.add(p.id);
      }
      renderProfileList();
    });
    $('btn-br-clear')?.addEventListener('click', () => {
      STATE.selectedIds.clear();
      renderProfileList();
    });

    const listEl = $('br-profile-list');
    listEl?.addEventListener('change', ev => {
      const chk = ev.target;
      if (!(chk instanceof HTMLInputElement) || !chk.classList.contains('br-row-chk')) return;
      const pid = chk.getAttribute('data-pid');
      if (!pid) return;
      if (chk.checked) STATE.selectedIds.add(pid);
      else STATE.selectedIds.delete(pid);
      renderProfileList();
    });

    listEl?.addEventListener('click', ev => {
      if (ev.target instanceof Element && ev.target.closest('input, button')) return;
      const row = ev.target instanceof Element ? ev.target.closest('.br-profile-row') : null;
      if (!row || row.getAttribute('data-eligible') !== '1') return;
      const pid = row.getAttribute('data-pid');
      if (!pid) return;
      if (STATE.selectedIds.has(pid)) STATE.selectedIds.delete(pid);
      else STATE.selectedIds.add(pid);
      renderProfileList();
    });

    $('btn-br-submit')?.addEventListener('click', async () => {
      const ids = Array.from(STATE.selectedIds).filter(id => {
        const p = STATE.profiles.find(x => x.id === id);
        return isEligibleForBulkRenew(p);
      });
      if (ids.length === 0) {
        toast('⚠️ กรุณาเลือกอย่างน้อย 1 จอที่ออนไลน์อยู่ก่อนสั่ง Renew', 'warning');
        return;
      }

      const submitBtn = $('btn-br-submit');
      const planMode = $('br-plan-mode')?.value || 'keep';
      const planId = $('br-plan-select')?.value || '';
      const vaultSaveEnabled = Boolean($('br-vault-save')?.checked);
      const noPremMarketTransferEnabled = Boolean($('br-noprem-market')?.checked ?? true);
      const banner = $('br-result-banner');

      STATE.submitting = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = `⏳ กำลังสั่ง Renew (${ids.length} จอ)...`;
      }
      try {
        const apiBase = typeof window.API_BASE === 'string' ? window.API_BASE : '';
        const res = await fetch(`${apiBase}/api/profiles/bulk-renew`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profileIds: ids,
            planMode,
            planId,
            vaultSaveEnabled,
            noPremMarketTransferEnabled
          })
        });
        const data = await res.json();
        if (!res.ok || !data || data.success === false) {
          throw new Error(data?.error || ('HTTP ' + res.status));
        }

        const failedRows = (data.results || []).filter(r => !r.success);
        if (banner) {
          banner.style.display = 'block';
          if (failedRows.length === 0) {
            banner.style.background = 'rgba(6, 78, 59, 0.34)';
            banner.style.borderColor = 'rgba(52, 211, 153, 0.5)';
            banner.style.color = '#d1fae5';
            banner.innerHTML = `✅ สั่ง Renew สำเร็จทั้งหมด <b>${data.triggeredCount}/${data.total}</b> จอ (ระบบกำลังดำเนินการสร้างตัวใหม่และดึงคลังให้อัตโนมัติตอน Lv.31)`;
          } else {
            banner.style.background = 'rgba(127, 29, 29, 0.28)';
            banner.style.borderColor = 'rgba(248, 113, 113, 0.45)';
            banner.style.color = '#fecaca';
            const errList = failedRows.slice(0, 4).map(r => `${esc(r.profileName)}: ${esc(r.error)}`).join(' · ');
            banner.innerHTML = `⚠️ สั่ง Renew สำเร็จ <b>${data.triggeredCount}</b> จอ · ไม่สำเร็จ <b>${data.failedCount}</b> จอ (${errList})`;
          }
        }
        toast(`🪽 สั่ง Bulk Renew แล้ว ${data.triggeredCount}/${data.total} จอ`, failedRows.length > 0 ? 'warning' : 'success');
        STATE.selectedIds.clear();
        if (typeof window.fetchProfiles === 'function') window.fetchProfiles();
        await refreshModalData();
      } catch (err) {
        toast(`❌ สั่ง Bulk Renew ไม่สำเร็จ: ${err.message}`, 'error');
      } finally {
        STATE.submitting = false;
        if (submitBtn) {
          submitBtn.innerHTML = `🪽 สั่ง Renew ที่เลือก (<span id="br-selected-count">${STATE.selectedIds.size}</span> จอ)`;
        }
        renderFooterSummary();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
