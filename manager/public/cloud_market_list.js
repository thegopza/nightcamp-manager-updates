// manager/public/cloud_market_list.js — Frontend UI for Cloud List Market & Live Screen Sync
'use strict';

(function () {
  const esc = (s) => (typeof escapeHTML === 'function'
    ? escapeHTML(String(s ?? ''))
    : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));

  const toast = (msg, type = 'success') => {
    if (window.PmToast && typeof window.PmToast.show === 'function') {
      window.PmToast.show(msg, type);
      return;
    }
    if (typeof showToast === 'function') {
      showToast(msg, type === 'warn' ? 'warning' : type);
      return;
    }
    if (window.PmDialog && typeof window.PmDialog.alert === 'function') {
      window.PmDialog.alert({ title: 'แจ้งเตือน', message: msg, tone: type === 'error' ? 'danger' : 'info' });
      return;
    }
    console.log('[CloudMarketList]', msg);
  };

  async function cmlConfirm(title, message, tone = 'danger') {
    if (window.PmDialog && typeof window.PmDialog.confirm === 'function') {
      return Boolean(await window.PmDialog.confirm({
        title,
        message,
        confirmText: 'ยืนยัน',
        cancelText: 'ยกเลิก',
        tone
      }));
    }
    return window.confirm(message);
  }

  async function cmlPrompt(title, message, defaultValue = '') {
    if (window.PmDialog && typeof window.PmDialog.prompt === 'function') {
      return await window.PmDialog.prompt({
        title,
        message,
        defaultValue,
        confirmText: 'บันทึก',
        cancelText: 'ยกเลิก'
      });
    }
    return window.prompt(title, defaultValue);
  }

  function showInlineValidation(inputId, msg) {
    const inp = document.getElementById(inputId);
    if (!inp) {
      toast(`⚠️ ${msg}`, 'warn');
      return;
    }
    const errId = inputId + '-inline-err';
    let errEl = document.getElementById(errId);
    if (!errEl) {
      errEl = document.createElement('div');
      errEl.id = errId;
      errEl.className = 'cml-inline-error';
      errEl.style.cssText = 'color:#fda4af;font-size:11.5px;margin-top:4px;font-weight:600;';
      inp.insertAdjacentElement('afterend', errEl);
      inp.addEventListener('input', () => clearInlineValidation(inputId), { once: true });
    }
    errEl.textContent = `⚠️ ${msg}`;
    errEl.style.display = 'block';
    inp.style.borderColor = '#f87171';
    inp.focus();
  }

  function clearInlineValidation(inputId) {
    const inp = document.getElementById(inputId);
    if (inp) inp.style.borderColor = '';
    const errEl = document.getElementById(inputId + '-inline-err');
    if (errEl) errEl.style.display = 'none';
  }

  function renderSkeletonCardsHtml(count = 4) {
    if (window.PmSkeleton && typeof window.PmSkeleton.renderCards === 'function') {
      return window.PmSkeleton.renderCards(count);
    }
    return `<div style="grid-column:1/-1;text-align:center;color:#94a3b8;padding:28px;">⏳ กำลังโหลดข้อมูลรายการตลาดกลาง...</div>`;
  }

  let localMarketLists = [];
  let hasLoadedLocalLists = false;
  let marketListAssignments = {};
  let marketListAssignmentMeta = {};
  let cloudMarketLists = [];
  let currentUsername = '';
  let currentTab = 'local'; // 'local' | 'cloud'
  let localFilter = 'all'; // 'all' | 'local' | 'cloud'
  let cloudSort = 'updated'; // 'updated' | 'downloads' | 'newest'
  let focusProfileId = '';
  let lastSeenSyncAt = 0;

  // Editor state
  let editingListId = '';
  let editingReadOnly = false;
  let editingRules = [];
  let editingRuleFilter = 'all'; // 'all' | 'card' | 'rune' | 'item' | 'mat' | 'enabled' | 'disabled'

  // Assign picker state
  let assigningListId = '';
  let assignSelectedIds = new Set();

  function formatTs(ts) {
    if (!ts) return '-';
    try {
      return new Date(Number(ts)).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' });
    } catch (_) {
      return '-';
    }
  }

  function updateToolbarBadge() {
    const badge = document.getElementById('toolbar-cloud-market-badge');
    if (!badge) return;
    const assignedCount = Object.keys(marketListAssignments || {}).length;
    if (assignedCount > 0) {
      badge.textContent = `${assignedCount} จอ`;
      badge.style.display = 'inline-flex';
    } else if (localMarketLists.length > 0) {
      badge.textContent = `${localMarketLists.length}`;
      badge.style.display = 'inline-flex';
    } else {
      badge.style.display = 'none';
    }
  }

  function computeStats(rules) {
    const arr = Array.isArray(rules) ? rules : [];
    let e = 0, c = 0, r = 0, i = 0, m = 0;
    for (const x of arr) {
      if (!x) continue;
      if (x.enabled !== false) e++;
      const k = String(x.kind || '').toLowerCase();
      const id = String(x.itemId || '').trim().toLowerCase();
      const nm = String(x.itemName || '').trim().toLowerCase();
      const isRuneBox = id === 'bl_runebox' || (!id && nm === 'กล่องรูน');
      if (k === 'card' || /^การ์ด/.test(nm)) c++;
      else if (!isRuneBox && (k === 'rune' || /^bl_rune_/.test(id) || /^รูน/.test(nm))) r++;
      else if (k === 'item') i++;
      else m++;
    }
    return { t: arr.length, e, c, r, i, m };
  }

  async function refreshMarketLists(silent = false) {
    const localGrid = document.getElementById('cml-local-grid');
    if (!hasLoadedLocalLists && localGrid && localMarketLists.length === 0) {
      localGrid.innerHTML = renderSkeletonCardsHtml(4);
    }
    try {
      const res = await fetch('/api/market-lists');
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'โหลดข้อมูล List ไม่สำเร็จ');
      localMarketLists = Array.isArray(data.lists) ? data.lists : [];
      hasLoadedLocalLists = true;
      marketListAssignments = data.assignments || {};
      marketListAssignmentMeta = (data.assignmentMeta && typeof data.assignmentMeta === 'object') ? data.assignmentMeta : {};
      currentUsername = String(data.username || '').trim();
      updateToolbarBadge();
      if (data.lastAutoSyncEvent && Number(data.lastAutoSyncEvent.at) > lastSeenSyncAt) {
        const isFirstPoll = lastSeenSyncAt === 0;
        lastSeenSyncAt = Number(data.lastAutoSyncEvent.at);
        if (!isFirstPoll && Date.now() - lastSeenSyncAt < 180000) {
          const ev = data.lastAutoSyncEvent;
          toast(`☁️🔄 ซิงก์อัปเดต List "${ev.listName}" (โดย ${ev.uploader || 'ผู้แชร์'}) -> ${ev.syncedProfilesCount || 0} จออัตโนมัติแล้ว!`, 'info');
        }
      }
      renderCurrentView();
    } catch (err) {
      if (!silent) toast(`⚠️ ${err.message}`, 'error');
    }
  }

  async function fetchCloudMarketLists(showMsg = false) {
    const container = document.getElementById('cml-cloud-grid');
    if (container && cloudMarketLists.length === 0) {
      container.innerHTML = renderSkeletonCardsHtml(4);
    }
    try {
      const res = await fetch('/api/cloud-market-lists');
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'ไม่สามารถเชื่อมต่อ Cloud List Market ได้');
      }
      cloudMarketLists = Array.isArray(data.lists) ? data.lists : [];
      currentUsername = String(data.username || currentUsername || '').trim();
      await refreshMarketLists(true);
      renderCloudListsGrid();
      if (showMsg) toast(`☁️ โหลดคลัง Cloud List Market สำเร็จ (${cloudMarketLists.length} รายการ)`, 'success');
    } catch (err) {
      if (container) {
        container.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#fca5a5;padding:24px;">⚠️ ${esc(err.message)}</div>`;
      }
    }
  }

  function switchTab(tab) {
    currentTab = tab === 'cloud' ? 'cloud' : 'local';
    document.getElementById('cml-subview-local').style.display = currentTab === 'local' ? 'flex' : 'none';
    document.getElementById('cml-subview-cloud').style.display = currentTab === 'cloud' ? 'flex' : 'none';
    document.getElementById('cml-subview-editor').style.display = 'none';
    document.getElementById('cml-subview-assign').style.display = 'none';
    document.getElementById('cml-tab-btn-local')?.classList.toggle('active', currentTab === 'local');
    document.getElementById('cml-tab-btn-cloud')?.classList.toggle('active', currentTab === 'cloud');
    if (currentTab === 'cloud') {
      fetchCloudMarketLists(false);
    } else {
      renderLocalListsGrid();
    }
  }

  function renderCurrentView() {
    if (document.getElementById('cml-subview-editor')?.style.display === 'flex') return;
    if (document.getElementById('cml-subview-assign')?.style.display === 'flex') return;
    if (currentTab === 'cloud') renderCloudListsGrid();
    else renderLocalListsGrid();
  }

  function renderLocalListsGrid() {
    const grid = document.getElementById('cml-local-grid');
    if (!grid) return;
    const q = String(document.getElementById('cml-local-search')?.value || '').trim().toLowerCase();
    const myUserLow = currentUsername.toLowerCase();

    const filtered = localMarketLists.filter(l => {
      if (!l) return false;
      const isRO = Boolean(l.readOnly || (l.cloudListId && !l.cloudIsAuthor && (!myUserLow || String(l.cloudUploader || '').toLowerCase() !== myUserLow)));
      if (localFilter === 'local' && isRO) return false;
      if (localFilter === 'cloud' && !isRO) return false;
      if (!q) return true;
      const hay = `${l.name || ''} ${l.description || ''} ${l.cloudUploader || ''}`.toLowerCase();
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;color:#94a3b8;padding:34px 16px;border:1.5px dashed rgba(148,163,184,0.22);border-radius:10px;">
          <div style="font-size:28px;margin-bottom:6px;">🏪</div>
          <div style="font-size:13px;font-weight:700;color:#e2e8f0;">
            ${localMarketLists.length === 0 ? 'ยังไม่มี List ตลาดกลางที่บันทึกไว้' : 'ไม่พบ List ที่ตรงกับคำค้นหา'}
          </div>
          <div style="font-size:11.5px;margin-top:4px;">
            กด <b>"➕ สร้าง List ใหม่"</b> เพื่อดึง List จากจอที่ตั้งค่าไว้แล้ว หรือเปิด <b>"☁️ คลัง Cloud List Market"</b> เพื่อโหลดจากชุมชน
          </div>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map(l => {
      const stats = l.stats || computeStats(l.rules);
      const isRO = Boolean(l.readOnly);
      const isAuthorShared = Boolean(l.cloudListId && !isRO);
      const assignedIds = Object.keys(marketListAssignments || {}).filter(pid => marketListAssignments[pid] === l.id);
      const totalAddedKeys = assignedIds.reduce((acc, pid) => acc + (Number(marketListAssignmentMeta?.[pid]?.addedCount) || 0), 0);
      const cardCls = isRO ? 'cml-card is-cloud-ro' : (isAuthorShared ? 'cml-card is-shared-author' : 'cml-card');
      const originBadge = isRO
        ? `<span class="cml-badge sky">☁️ จาก Cloud · อ่านอย่างเดียว</span>`
        : (isAuthorShared
            ? `<span class="cml-badge green">☁️ แชร์ขึ้น Cloud แล้ว (${l.cloudAutoSync !== false ? 'ซิงก์อัตโนมัติ' : 'แชร์'})</span>`
            : `<span class="cml-badge">📝 List ของฉัน</span>`);

      return `
        <div class="${cardCls}">
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div class="cml-card-head">
              <div class="cml-card-title">${esc(l.name)}</div>
              <span class="cml-badge ${assignedIds.length > 0 ? 'teal' : ''}" title="เติมเฉพาะรายการที่ยังไม่มี (ไม่ทับของเดิม) และเมื่อยกเลิก/เปลี่ยน List จะลบเฉพาะส่วนที่ Cloud เติมให้">
                🖥️ ใช้ ${assignedIds.length} จอ${assignedIds.length > 0 ? ` · +${totalAddedKeys} เติมเพิ่ม` : ''}
              </span>
            </div>
            <div class="cml-badges-row">
              ${originBadge}
              ${l.cloudUploader ? `<span class="cml-badge">👤 ${esc(l.cloudUploader)}</span>` : ''}
              <span class="cml-badge amber">🏪 ${stats.e}/${stats.t} รายการ</span>
              <span class="cml-badge">🃏 ${stats.c} · 🔮 ${stats.r} · 📦 ${stats.i + stats.m}</span>
            </div>
            ${l.description ? `<div class="cml-desc" title="${esc(l.description)}">${esc(l.description)}</div>` : ''}
            <div style="font-size:10.5px;color:#64748b;">🕒 อัปเดตล่าสุด: ${esc(formatTs(l.updatedAt))}</div>
          </div>

          <div class="cml-card-footer">
            <div class="cml-card-actions">
              ${isRO ? `
                <button type="button" class="btn btn-secondary btn-sm" style="padding:3px 8px;font-size:11px;" onclick="window.__cmlOpenEditor('${esc(l.id)}')">👁️ ดูรายการ</button>
                <button type="button" class="btn btn-secondary btn-sm" style="padding:3px 8px;font-size:11px;border-color:rgba(56,189,248,0.45);color:#7dd3fc;" onclick="window.__cmlDuplicateList('${esc(l.id)}')">📋 คัดลอกเพื่อแก้ไข</button>
                <button type="button" class="btn btn-secondary btn-sm" style="padding:3px 7px;font-size:11px;" onclick="window.__cmlSyncNow(true)" title="เช็กอัปเดตล่าสุดจาก Cloud">🔄</button>
              ` : `
                <button type="button" class="btn btn-secondary btn-sm" style="padding:3px 8px;font-size:11px;" onclick="window.__cmlOpenEditor('${esc(l.id)}')">✏️ แก้ไข</button>
                <button type="button" class="btn btn-secondary btn-sm" style="padding:3px 8px;font-size:11px;border-color:rgba(56,189,248,0.45);color:#7dd3fc;" onclick="window.__cmlOpenUploadDialog('${esc(l.id)}')">☁️ ${isAuthorShared ? 'อัปเดต Cloud' : 'แชร์ Cloud'}</button>
                <button type="button" class="btn btn-secondary btn-sm" style="padding:3px 7px;font-size:11px;" onclick="window.__cmlExportJson('${esc(l.id)}')" title="ส่งออกเป็นไฟล์ .json">📤</button>
              `}
            </div>
            <div class="cml-card-actions">
              <button type="button" class="btn btn-primary btn-sm" style="padding:3px 10px;font-size:11px;font-weight:700;" onclick="window.__cmlOpenAssignPicker('${esc(l.id)}')">⚡ เลือกจอใช้</button>
              <button type="button" class="btn btn-danger btn-sm" style="padding:3px 7px;font-size:11px;" onclick="window.__cmlDeleteLocal('${esc(l.id)}','${esc(l.name)}')" title="ลบออกจากเครื่อง">🗑️</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderCloudListsGrid() {
    const grid = document.getElementById('cml-cloud-grid');
    if (!grid) return;
    const q = String(document.getElementById('cml-cloud-search')?.value || '').trim().toLowerCase();
    const myUserLow = currentUsername.toLowerCase();

    const filtered = cloudMarketLists.filter(c => {
      if (!c) return false;
      if (!q) return true;
      return `${c.name || ''} ${c.description || ''} ${c.uploaderUsername || ''}`.toLowerCase().includes(q);
    });

    filtered.sort((a, b) => {
      if (cloudSort === 'downloads') {
        const diff = (Number(b.downloadsCount) || 0) - (Number(a.downloadsCount) || 0);
        if (diff !== 0) return diff;
      } else if (cloudSort === 'newest') {
        return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
      }
      return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
    });

    if (filtered.length === 0) {
      grid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;color:#94a3b8;padding:34px 16px;">
          <div style="font-size:28px;margin-bottom:6px;">☁️</div>
          <div style="font-size:13px;font-weight:700;">ยังไม่มี List ตลาดกลางที่แชร์บน Cloud ในขณะนี้</div>
          <div style="font-size:11.5px;margin-top:4px;">สร้าง List ที่แท็บ "List ในเครื่อง" แล้วกด <b>"☁️ แชร์ Cloud"</b> เพื่อให้เพื่อนๆ โหลดใช้งานและซิงก์อัปเดตได้</div>
        </div>
      `;
      return;
    }

    grid.innerHTML = filtered.map(cp => {
      const s = cp.stats || {};
      const author = String(cp.uploaderUsername || 'ไม่ระบุ').trim();
      const isMine = Boolean(cp.isMine || (myUserLow && author.toLowerCase() === myUserLow));
      const alreadyLocal = localMarketLists.find(l => l && l.cloudListId === cp.listId);
      return `
        <div class="cml-card ${isMine ? 'is-shared-author' : 'is-cloud-ro'}">
          <div style="display:flex;flex-direction:column;gap:6px;">
            <div class="cml-card-head">
              <div class="cml-card-title">${esc(cp.name)}</div>
              <span class="cml-badge green">📥 ${Number(cp.downloadsCount || 0).toLocaleString()}</span>
            </div>
            <div class="cml-badges-row">
              <span class="cml-badge">👤 ${esc(author)}</span>
              <span class="cml-badge amber">🏪 ${Number(s.e || 0)}/${Number(s.t || 0)} รายการ</span>
              <span class="cml-badge">🃏 ${Number(s.c || 0)} · 🔮 ${Number(s.r || 0)} · 📦 ${Number(s.i || 0) + Number(s.m || 0)}</span>
              ${alreadyLocal ? `<span class="cml-badge sky">✅ โหลดไว้แล้ว</span>` : ''}
            </div>
            ${cp.description ? `<div class="cml-desc" title="${esc(cp.description)}">${esc(cp.description)}</div>` : ''}
            <div style="font-size:10.5px;color:#64748b;">🕒 อัปเดตล่าสุด: ${esc(formatTs(cp.updatedAt))}</div>
          </div>

          <div class="cml-card-footer">
            <div class="cml-card-actions">
              <button type="button" class="btn btn-success btn-sm" style="padding:3px 9px;font-size:11px;" onclick="window.__cmlDownloadCloud('${esc(cp.listId)}', false)">📥 โหลดเก็บไว้</button>
              <button type="button" class="btn btn-primary btn-sm" style="padding:3px 9px;font-size:11px;font-weight:700;" onclick="window.__cmlDownloadCloud('${esc(cp.listId)}', true)">⚡ โหลด &amp; เลือกจอใช้</button>
            </div>
            ${isMine ? `
              <button type="button" class="btn btn-danger btn-sm" style="padding:3px 8px;font-size:10.5px;font-weight:700;" onclick="window.__cmlDeleteCloud('${esc(cp.listId)}','${esc(cp.name)}')">🗑️ ลบจาก Cloud</button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  // ---------------- Create New List Box ----------------
  function toggleCreateBox(show) {
    const box = document.getElementById('cml-create-box');
    if (!box) return;
    if (!show) {
      box.style.display = 'none';
      return;
    }
    const select = document.getElementById('cml-create-source-profile');
    if (select && Array.isArray(currentProfiles)) {
      select.innerHTML = currentProfiles.map(p => {
        const char = p.liveState?.charName || p.lastCharName || p.account || 'No char';
        const selected = focusProfileId && p.id === focusProfileId ? 'selected' : '';
        return `<option value="${esc(p.id)}" ${selected}>${esc(p.name)} (${esc(char)}) ${p.debugPort ? '🟢' : '⚪'}</option>`;
      }).join('');
    }
    document.getElementById('cml-create-name').value = '';
    document.getElementById('cml-create-desc').value = '';
    box.style.display = 'block';
    setTimeout(() => document.getElementById('cml-create-name')?.focus(), 40);
  }

  async function confirmCreateList() {
    const name = String(document.getElementById('cml-create-name')?.value || '').trim();
    const description = String(document.getElementById('cml-create-desc')?.value || '').trim();
    const mode = document.getElementById('cml-create-source-mode')?.value || 'profile';
    const sourceProfileId = document.getElementById('cml-create-source-profile')?.value || '';
    if (!name) {
      showInlineValidation('cml-create-name', 'กรุณาตั้งชื่อ List ตลาดกลาง');
      return;
    }
    clearInlineValidation('cml-create-name');
    const payload = { name, description };
    if (mode === 'profile') payload.sourceProfileId = sourceProfileId;
    else if (mode === 'default') payload.useDefaults = true;
    else payload.rules = [];

    try {
      const res = await fetch('/api/market-lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'สร้าง List ไม่สำเร็จ');
      toggleCreateBox(false);
      await refreshMarketLists(true);
      toast(`✅ สร้าง List "${name}" เรียบร้อย (${data.list?.rules?.length || 0} รายการ)`, 'success');
    } catch (err) {
      showInlineValidation('cml-create-name', err.message || 'สร้าง List ไม่สำเร็จ');
      toast(`❌ ${err.message}`, 'error');
    }
  }

  // ---------------- Editor Sub-view ----------------
  function openEditor(listId) {
    const list = localMarketLists.find(l => l && l.id === listId);
    if (!list) return;
    editingListId = list.id;
    editingReadOnly = Boolean(list.readOnly);
    editingRules = JSON.parse(JSON.stringify(Array.isArray(list.rules) ? list.rules : []));
    editingRuleFilter = 'all';

    document.getElementById('cml-subview-local').style.display = 'none';
    document.getElementById('cml-subview-cloud').style.display = 'none';
    document.getElementById('cml-subview-assign').style.display = 'none';
    document.getElementById('cml-subview-editor').style.display = 'flex';

    const nameInp = document.getElementById('cml-edit-name');
    const descInp = document.getElementById('cml-edit-desc');
    nameInp.value = list.name || '';
    descInp.value = list.description || '';
    nameInp.disabled = editingReadOnly;
    descInp.disabled = editingReadOnly;

    document.getElementById('cml-edit-ro-banner').style.display = editingReadOnly ? 'flex' : 'none';
    document.getElementById('cml-edit-add-row').style.display = editingReadOnly ? 'none' : 'flex';
    document.getElementById('cml-edit-save-btn').style.display = editingReadOnly ? 'none' : 'inline-flex';
    document.getElementById('cml-edit-pull-wrap').style.display = editingReadOnly ? 'none' : 'inline-flex';

    const cloudSyncWrap = document.getElementById('cml-edit-cloud-sync-wrap');
    const isAuthorShared = Boolean(!editingReadOnly && list.cloudListId);
    cloudSyncWrap.style.display = isAuthorShared ? 'inline-flex' : 'none';
    document.getElementById('cml-edit-cloud-sync-cb').checked = isAuthorShared;

    const pullSel = document.getElementById('cml-edit-pull-profile');
    if (pullSel && Array.isArray(currentProfiles)) {
      pullSel.innerHTML = currentProfiles.map(p => `<option value="${esc(p.id)}">${esc(p.name)} ${p.debugPort ? '🟢' : '⚪'}</option>`).join('');
    }
    document.getElementById('cml-edit-rule-search').value = '';
    renderEditorRulesTable();
  }

  function closeEditor() {
    editingListId = '';
    document.getElementById('cml-subview-editor').style.display = 'none';
    switchTab(currentTab);
  }

  function renderEditorRulesTable() {
    const tbody = document.getElementById('cml-edit-rules-tbody');
    if (!tbody) return;
    const q = String(document.getElementById('cml-edit-rule-search')?.value || '').trim().toLowerCase();
    const rows = [];
    editingRules.forEach((r, idx) => {
      if (!r) return;
      const rawIdLow = String(r.itemId || '').trim().toLowerCase();
      const rawNmLow = String(r.itemName || '').trim().toLowerCase();
      const isRuneBox = rawIdLow === 'bl_runebox' || (!rawIdLow && rawNmLow === 'กล่องรูน');
      const kind = isRuneBox ? 'mat' : String(r.kind || 'mat').toLowerCase();
      const isRune = !isRuneBox && (kind === 'rune' || /^bl_rune_/i.test(rawIdLow));
      if (editingRuleFilter === 'card' && kind !== 'card') return;
      if (editingRuleFilter === 'rune' && !isRune) return;
      if (editingRuleFilter === 'item' && kind !== 'item') return;
      if (editingRuleFilter === 'mat' && (kind === 'card' || isRune || kind === 'item')) return;
      if (editingRuleFilter === 'enabled' && r.enabled === false) return;
      if (editingRuleFilter === 'disabled' && r.enabled !== false) return;
      if (q && !`${r.itemName || ''} ${r.itemId || ''}`.toLowerCase().includes(q)) return;
      rows.push({ r, idx, isRune });
    });

    const stats = computeStats(editingRules);
    document.getElementById('cml-edit-count-badge').textContent = `แสดง ${rows.length} / ${stats.t} (เปิด ${stats.e})`;

    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px;">ไม่พบรายการที่ตรงกับตัวกรอง</td></tr>`;
      return;
    }

    tbody.innerHTML = rows.slice(0, 400).map(({ r, idx, isRune }) => {
      const dis = editingReadOnly ? 'disabled' : '';
      const rgVal = String(r.runeGrade || 'inherit');
      return `
        <tr>
          <td style="text-align:center;">
            <input type="checkbox" ${r.enabled !== false ? 'checked' : ''} ${dis} onchange="window.__cmlEditRuleField(${idx},'enabled',this.checked)">
          </td>
          <td>
            <div style="font-weight:700;color:${r.enabled !== false ? '#f8fafc' : '#64748b'};">${esc(r.itemName || r.itemId)}</div>
            ${r.itemId && r.itemId !== r.itemName ? `<div style="font-size:10px;color:#64748b;">${esc(r.itemId)}</div>` : ''}
          </td>
          <td>
            ${isRune ? `
              <select ${dis} onchange="window.__cmlEditRuleField(${idx},'runeGrade',this.value)">
                <option value="inherit" ${rgVal === 'inherit' ? 'selected' : ''}>ตามตั้งค่าจอ</option>
                <option value="no_gold" ${rgVal === 'no_gold' ? 'selected' : ''}>ไม่ขายทอง</option>
                <option value="grey" ${rgVal === 'grey' ? 'selected' : ''}>เทา</option>
                <option value="plain" ${rgVal === 'plain' ? 'selected' : ''}>ไม่ติดดาว</option>
                <option value="gold" ${rgVal === 'gold' ? 'selected' : ''}>ทอง</option>
                <option value="all" ${rgVal === 'all' ? 'selected' : ''}>ทั้งหมด</option>
              </select>
            ` : `<span style="color:#64748b;font-size:10.5px;">${esc(r.kind || 'mat')}</span>`}
          </td>
          <td>
            <input type="number" min="1" max="9999" style="width:54px;" value="${Number(r.minQty) || 1}" ${dis} onchange="window.__cmlEditRuleField(${idx},'minQty',this.value)">
          </td>
          <td>
            <input type="number" min="0" style="width:76px;" value="${Number(r.customPrice) || 0}" ${dis} onchange="window.__cmlEditRuleField(${idx},'customPrice',this.value)" title="0 = อิงราคาตลาดอัตโนมัติ">
          </td>
          <td style="text-align:right;">
            ${editingReadOnly ? '' : `<button type="button" class="btn btn-danger btn-sm" style="padding:1px 6px;font-size:10px;" onclick="window.__cmlRemoveEditRule(${idx})">&times;</button>`}
          </td>
        </tr>
      `;
    }).join('');
  }

  async function saveEditedList() {
    if (!editingListId || editingReadOnly) return;
    const name = String(document.getElementById('cml-edit-name')?.value || '').trim();
    const description = String(document.getElementById('cml-edit-desc')?.value || '').trim();
    const syncToCloud = Boolean(document.getElementById('cml-edit-cloud-sync-cb')?.checked);
    if (!name) {
      showInlineValidation('cml-edit-name', 'กรุณาตั้งชื่อ List');
      return;
    }
    clearInlineValidation('cml-edit-name');
    try {
      const res = await fetch(`/api/market-lists/${encodeURIComponent(editingListId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, rules: editingRules, syncToCloud })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'บันทึก List ไม่สำเร็จ');
      await refreshMarketLists(true);
      let msg = `💾 บันทึก List "${name}" สำเร็จ (อัปเดต ${data.syncedLiveCount || 0}/${data.assignedCount || 0} จอที่ใช้งาน)`;
      if (data.cloudSynced) msg += ' + ☁️ อัปเดตขึ้น Cloud ให้ทุกเครื่องซิงก์ต่อแล้ว!';
      else if (syncToCloud && data.cloudSyncError) msg += ` (⚠️ Cloud: ${data.cloudSyncError})`;
      toast(msg, 'success');
      closeEditor();
    } catch (err) {
      showInlineValidation('cml-edit-name', err.message || 'บันทึก List ไม่สำเร็จ');
      toast(`❌ ${err.message}`, 'error');
    }
  }

  // ---------------- Assign Screens Sub-view ----------------
  const CML_ADDITIVE_MERGE_HELPER_TEXT = 'เติมเฉพาะรายการที่ยังไม่มี (ไม่ทับของเดิม) และเมื่อยกเลิก/เปลี่ยน List จะลบเฉพาะส่วนที่ Cloud เติมให้';

  function updateAssignMergeHelperCopy() {
    const titleEl = document.getElementById('cml-assign-title');
    const titleRow = titleEl ? titleEl.parentElement : null;
    const subEl = titleRow ? titleRow.nextElementSibling : null;
    if (subEl) {
      subEl.className = 'cml-merge-hint';
      subEl.textContent = `✨ ${CML_ADDITIVE_MERGE_HELPER_TEXT}`;
    }
  }

  function openAssignPicker(listId) {
    const list = localMarketLists.find(l => l && l.id === listId);
    if (!list) return;
    assigningListId = list.id;
    assignSelectedIds = new Set(Object.keys(marketListAssignments || {}).filter(pid => marketListAssignments[pid] === list.id));
    if (focusProfileId) assignSelectedIds.add(focusProfileId);

    document.getElementById('cml-subview-local').style.display = 'none';
    document.getElementById('cml-subview-cloud').style.display = 'none';
    document.getElementById('cml-subview-editor').style.display = 'none';
    document.getElementById('cml-subview-assign').style.display = 'flex';
    document.getElementById('cml-assign-title').textContent = list.name || 'List ตลาดกลาง';
    updateAssignMergeHelperCopy();
    renderAssignScreenGrid();
  }

  function renderAssignScreenGrid() {
    const grid = document.getElementById('cml-assign-screen-grid');
    if (!grid) return;
    const listById = new Map(localMarketLists.map(l => [l.id, l]));
    const profs = Array.isArray(currentProfiles) ? currentProfiles : [];
    document.getElementById('cml-assign-selected-count').textContent = `เลือก ${assignSelectedIds.size} จอ`;
    if (profs.length === 0) {
      grid.innerHTML = `<div style="color:#94a3b8;padding:16px;">ยังไม่มีโปรไฟล์หน้าจอเกม</div>`;
      return;
    }
    grid.innerHTML = profs.map(p => {
      const checked = assignSelectedIds.has(p.id);
      const char = p.liveState?.charName || p.lastCharName || p.account || 'No char';
      const curListId = marketListAssignments[p.id] || '';
      const curList = curListId ? listById.get(curListId) : null;
      const meta = marketListAssignmentMeta?.[p.id] || null;
      const addedCount = Number(meta?.addedCount) || 0;
      const curBadge = curList && curList.id !== assigningListId
        ? `<div style="font-size:10px;color:#fbbf24;">กำลังใช้: ${esc(curList.name)} (+${addedCount} จาก Cloud · เปลี่ยนแล้วถอดเฉพาะส่วนนั้น)</div>`
        : (curList && curList.id === assigningListId
            ? `<div style="font-size:10px;color:#5eead4;">ใช้ List นี้อยู่แล้ว (${addedCount > 0 ? `Cloud เติม +${addedCount} รายการ` : 'มีครบตามรายการเดิมแล้ว'})</div>`
            : '');
      return `
        <label class="cml-screen-item ${checked ? 'is-checked' : ''}">
          <input type="checkbox" ${checked ? 'checked' : ''} onchange="window.__cmlToggleAssignProfile('${esc(p.id)}',this.checked)">
          <div style="min-width:0;flex:1;">
            <div style="font-size:12px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${p.debugPort ? '🟢' : '⚪'} ${esc(p.name)}
            </div>
            <div style="font-size:10.5px;color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(char)}</div>
            ${curBadge}
          </div>
        </label>
      `;
    }).join('');
  }

  async function confirmAssignScreens() {
    if (!assigningListId) return;
    const targetIds = Array.from(assignSelectedIds);
    try {
      const res = await fetch(`/api/market-lists/${encodeURIComponent(assigningListId)}/assign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ profileIds: targetIds, mode: 'set' })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'กำหนดจอใช้งานไม่สำเร็จ');
      await refreshMarketLists(true);
      const addedTotal = Object.values(data.addedCountsByProfile || {}).reduce((s, n) => s + (Number(n) || 0), 0);
      const unassignNote = Number(data.unassignedCount) > 0
        ? ` · ยกเลิก ${data.unassignedCount} จอ (ลบเฉพาะส่วนที่ Cloud เติมให้)`
        : '';
      toast(`⚡ ผสาน List กับ ${data.assignedCount || 0} จอ (เติมเพิ่ม +${addedTotal} รายการ ไม่ทับของเดิม · ซิงก์สด ${data.syncedLiveCount || 0} จอ)${unassignNote}`, 'success');
      document.getElementById('cml-subview-assign').style.display = 'none';
      switchTab(currentTab);
    } catch (err) {
      toast(`❌ ${err.message}`, 'error');
    }
  }

  // ---------------- Upload / Download / Duplicate / Delete ----------------
  function openUploadDialog(listId) {
    const list = localMarketLists.find(l => l && l.id === listId);
    if (!list) return;
    document.getElementById('cml-upload-local-id').value = list.id;
    document.getElementById('cml-upload-name').value = list.cloudName || list.name || '';
    document.getElementById('cml-upload-desc').value = list.description || '';
    clearInlineValidation('cml-upload-name');
    const delBtn = document.getElementById('cml-upload-del-btn');
    delBtn.style.display = list.cloudListId ? 'inline-flex' : 'none';
    delBtn.onclick = () => deleteCloudList(list.cloudListId, list.cloudName || list.name);
    document.getElementById('cml-cloud-upload-box').style.display = 'block';
    setTimeout(() => document.getElementById('cml-upload-name')?.focus(), 40);
  }

  async function confirmUploadCloud() {
    const localListId = document.getElementById('cml-upload-local-id')?.value || '';
    const name = String(document.getElementById('cml-upload-name')?.value || '').trim();
    const description = String(document.getElementById('cml-upload-desc')?.value || '').trim();
    if (!name) {
      showInlineValidation('cml-upload-name', 'กรุณาตั้งชื่อ List บน Cloud');
      return;
    }
    clearInlineValidation('cml-upload-name');
    try {
      const res = await fetch('/api/cloud-market-lists/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ localListId, name, description })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'อัปโหลดขึ้น Cloud ไม่สำเร็จ');
      document.getElementById('cml-cloud-upload-box').style.display = 'none';
      await refreshMarketLists(true);
      toast(`☁️ ${data.updatedExisting ? 'อัปเดต' : 'แชร์'} List "${name}" ขึ้น Cloud สำเร็จ!`, 'success');
    } catch (err) {
      showInlineValidation('cml-upload-name', err.message || 'อัปโหลดขึ้น Cloud ไม่สำเร็จ');
      toast(`❌ ${err.message}`, 'error');
    }
  }

  async function downloadCloudList(cloudListId, openAssignAfter = false) {
    try {
      const res = await fetch('/api/cloud-market-lists/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listId: cloudListId })
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.list) throw new Error(data.error || 'ดาวน์โหลด List ไม่สำเร็จ');
      await refreshMarketLists(true);
      switchTab('local');
      toast(`📥 ดาวน์โหลด List "${data.list.name}" สำเร็จ (อัปเดตอัตโนมัติเมื่อผู้แชร์แก้ไข)`, 'success');
      if (openAssignAfter && data.list.id) openAssignPicker(data.list.id);
    } catch (err) {
      toast(`❌ ${err.message}`, 'error');
    }
  }

  async function deleteCloudList(cloudListId, name) {
    if (!(await cmlConfirm(
      'ยืนยันลบ List ออกจาก Cloud',
      `ยืนยันลบ List "${name}" ออกจากคลัง Cloud ใช่หรือไม่?\n(List ในเครื่องของคุณจะยังคงอยู่)`,
      'danger'
    ))) return;
    try {
      const res = await fetch('/api/cloud-market-lists/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listId: cloudListId })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'ลบจาก Cloud ไม่สำเร็จ');
      document.getElementById('cml-cloud-upload-box').style.display = 'none';
      await refreshMarketLists(true);
      if (currentTab === 'cloud') await fetchCloudMarketLists(false);
      toast(`🗑️ ลบ "${name}" ออกจาก Cloud เรียบร้อย`, 'success');
    } catch (err) {
      toast(`❌ ${err.message}`, 'error');
    }
  }

  // ---------------- Public API & Wiring ----------------
  window.openCloudMarketListModal = async function (opts = {}) {
    const modal = document.getElementById('cloud-market-list-modal');
    if (!modal) return;
    focusProfileId = String(opts.focusProfileId || '').trim();
    modal.classList.add('active');
    await refreshMarketLists(true);
    switchTab(opts.tab === 'cloud' ? 'cloud' : 'local');
  };

  window.closeCloudMarketListModal = function () {
    document.getElementById('cloud-market-list-modal')?.classList.remove('active');
    focusProfileId = '';
  };

  window.__cmlOpenEditor = openEditor;
  window.__cmlCloseEditor = closeEditor;
  window.__cmlSaveEditor = saveEditedList;
  window.__cmlOpenAssignPicker = openAssignPicker;
  window.__cmlCloseAssignPicker = () => {
    document.getElementById('cml-subview-assign').style.display = 'none';
    switchTab(currentTab);
  };
  window.__cmlConfirmAssign = confirmAssignScreens;
  window.__cmlToggleAssignProfile = (pid, checked) => {
    if (checked) assignSelectedIds.add(pid);
    else assignSelectedIds.delete(pid);
    renderAssignScreenGrid();
  };
  window.__cmlAssignSelectMode = (mode) => {
    const profs = Array.isArray(currentProfiles) ? currentProfiles : [];
    if (mode === 'all') assignSelectedIds = new Set(profs.map(p => p.id));
    else if (mode === 'online') assignSelectedIds = new Set(profs.filter(p => p.debugPort).map(p => p.id));
    else assignSelectedIds = new Set();
    renderAssignScreenGrid();
  };
  window.__cmlOpenUploadDialog = openUploadDialog;
  window.__cmlCloseUploadDialog = () => { document.getElementById('cml-cloud-upload-box').style.display = 'none'; };
  window.__cmlConfirmUpload = confirmUploadCloud;
  window.__cmlDownloadCloud = downloadCloudList;
  window.__cmlDeleteCloud = deleteCloudList;
  window.__cmlSyncNow = async (showMsg = true) => {
    try {
      const res = await fetch('/api/cloud-market-lists/sync-now', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'ซิงก์ไม่สำเร็จ');
      await refreshMarketLists(true);
      if (showMsg) toast(`🔄 ซิงก์เรียบร้อย (อัปเดต ${data.updatedCount || 0} List)`, 'success');
    } catch (err) {
      if (showMsg) toast(`⚠️ ${err.message}`, 'error');
    }
  };
  window.__cmlDuplicateList = async (id) => {
    try {
      const res = await fetch(`/api/market-lists/${encodeURIComponent(id)}/duplicate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'คัดลอกไม่สำเร็จ');
      await refreshMarketLists(true);
      toast(`📋 คัดลอกเป็น "${data.list.name}" (แก้ไขได้เต็มรูปแบบแล้ว)`, 'success');
    } catch (err) {
      toast(`❌ ${err.message}`, 'error');
    }
  };
  window.__cmlDeleteLocal = async (id, name) => {
    if (!(await cmlConfirm('ยืนยันลบ List ออกจากเครื่อง', `ยืนยันลบ "${name}" ออกจากเครื่องใช่หรือไม่?\n(จอที่กำลังใช้ List นี้จะถอดเฉพาะรายการที่ Cloud เติมให้ โดยไม่ลบรายการเดิมของจอ)`, 'danger'))) return;
    try {
      const res = await fetch(`/api/market-lists/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'ลบไม่สำเร็จ');
      await refreshMarketLists(true);
      toast(`🗑️ ลบ "${name}" แล้ว${Number(data.unassignedCount) > 0 ? ` (ถอดส่วนที่ Cloud เติมจาก ${data.unassignedCount} จอเรียบร้อย)` : ''}`, 'success');
    } catch (err) {
      toast(`❌ ${err.message}`, 'error');
    }
  };
  window.__cmlExportJson = (id) => {
    const list = localMarketLists.find(l => l && l.id === id);
    if (!list) return;
    const blob = new Blob([JSON.stringify({ name: list.name, description: list.description || '', rules: list.rules || [] }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cmarket_list_${String(list.name || 'list').replace(/[^a-zA-Z0-9ก-๙_-]+/g, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  window.__cmlEditRuleField = (idx, field, val) => {
    if (editingReadOnly || !editingRules[idx]) return;
    if (field === 'enabled') editingRules[idx].enabled = Boolean(val);
    else if (field === 'minQty') editingRules[idx].minQty = Math.max(1, Math.min(9999, Math.floor(Number(val) || 1)));
    else if (field === 'customPrice') editingRules[idx].customPrice = Math.max(0, Math.floor(Number(val) || 0));
    else if (field === 'runeGrade') editingRules[idx].runeGrade = String(val || 'inherit');
    const s = computeStats(editingRules);
    document.getElementById('cml-edit-count-badge').textContent = `${s.t} รายการ (เปิด ${s.e})`;
  };
  window.__cmlRemoveEditRule = (idx) => {
    if (editingReadOnly) return;
    editingRules.splice(idx, 1);
    renderEditorRulesTable();
  };
  window.__cmlAddEditRule = () => {
    if (editingReadOnly) return;
    const name = String(document.getElementById('cml-edit-add-name')?.value || '').trim();
    if (!name) return;
    const kind = document.getElementById('cml-edit-add-kind')?.value || 'mat';
    editingRules.unshift({
      id: 'cmrule_' + Date.now().toString(36),
      itemId: '',
      itemName: name,
      kind,
      runeGrade: kind === 'rune' ? 'inherit' : 'inherit',
      minQty: 1,
      sellMode: 'all',
      customPrice: 0,
      reserveQty: 0,
      enabled: true
    });
    document.getElementById('cml-edit-add-name').value = '';
    renderEditorRulesTable();
  };
  window.__cmlPullFromProfile = async () => {
    if (editingReadOnly) return;
    const pid = document.getElementById('cml-edit-pull-profile')?.value || '';
    if (!pid) return;
    try {
      const res = await fetch(`/api/profiles/${encodeURIComponent(pid)}/whitelist`);
      const data = await res.json();
      if (!data.success || !Array.isArray(data.cmarketRules)) throw new Error('ดึงรายการจากจอไม่สำเร็จ');
      editingRules = JSON.parse(JSON.stringify(data.cmarketRules));
      renderEditorRulesTable();
      toast(`🔄 ดึง ${editingRules.length} รายการจากจอเกมเข้า Editor แล้ว (อย่าลืมกดบันทึก)`, 'info');
    } catch (err) {
      toast(`⚠️ ${err.message}`, 'error');
    }
  };
  window.__cmlSetRuleFilter = (f) => {
    editingRuleFilter = f;
    document.querySelectorAll('#cml-edit-filter-pills .cml-pill').forEach(b => b.classList.toggle('active', b.dataset.rf === f));
    renderEditorRulesTable();
  };
  window.__cmlSetLocalFilter = (f) => {
    localFilter = f;
    document.querySelectorAll('#cml-local-filter-pills .cml-pill').forEach(b => b.classList.toggle('active', b.dataset.lf === f));
    renderLocalListsGrid();
  };
  window.__cmlSetCloudSort = (s) => {
    cloudSort = s;
    document.querySelectorAll('#cml-cloud-sort-pills .cml-pill').forEach(b => b.classList.toggle('active', b.dataset.cs === s));
    renderCloudListsGrid();
  };
  window.__cmlRenderLocal = renderLocalListsGrid;
  window.__cmlRenderCloud = renderCloudListsGrid;
  window.__cmlRenderEditorTable = renderEditorRulesTable;
  window.__cmlSwitchTab = switchTab;
  window.__cmlToggleCreate = toggleCreateBox;
  window.__cmlConfirmCreate = confirmCreateList;
  window.__cmlRefreshCloud = () => fetchCloudMarketLists(true);

  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btn-open-cloud-market-list')?.addEventListener('click', () => window.openCloudMarketListModal({ tab: 'local' }));
    document.getElementById('btn-card-wl-open-cloud-market')?.addEventListener('click', () => {
      const pid = typeof activeWLProfileId !== 'undefined' && activeWLProfileId ? activeWLProfileId : '';
      window.openCloudMarketListModal({ tab: 'cloud', focusProfileId: pid });
    });
    document.getElementById('cml-import-file-input')?.addEventListener('change', async (ev) => {
      const file = ev.target.files?.[0];
      ev.target.value = '';
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const rules = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.rules) ? parsed.rules : (Array.isArray(parsed.cmarketAutoSellConfig?.rules) ? parsed.cmarketAutoSellConfig.rules : null));
        if (!rules) throw new Error('ไฟล์ JSON ไม่มีรายการ rules ตลาดกลาง');
        const defaultName = (parsed.name || file.name.replace(/\.json$/i, '')).trim();
        const name = await cmlPrompt('ตั้งชื่อ List ตลาดกลางที่นำเข้า', 'ระบุชื่อสำหรับ List ที่นำเข้าจากไฟล์ JSON:', defaultName);
        if (!name || !name.trim()) return;
        const res = await fetch('/api/market-lists', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: name.trim(), description: parsed.description || '', rules })
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'นำเข้าไม่สำเร็จ');
        await refreshMarketLists(true);
        toast(`📥 นำเข้า "${name.trim()}" (${data.list?.rules?.length || 0} รายการ) สำเร็จ!`, 'success');
      } catch (err) {
        toast(`❌ ${err.message}`, 'error');
      }
    });
    updateAssignMergeHelperCopy();
    refreshMarketLists(true);
    setInterval(() => refreshMarketLists(true), 60000);
  });
})();
