'use strict';

const fs = require('fs');
const path = require('path');

const INVITE_CODE_RE = /^[A-Z0-9]{1,32}$/;
const VALID_MODES = new Set(['random_balanced', 'round_robin', 'random']);

/**
 * Extract and validate a Nightcamp invite code from a raw string or invite URL.
 */
function normalizeInviteCode(raw) {
  let s = String(raw == null ? '' : raw).trim();
  if (!s) return '';
  const pathMatch = s.match(/\/invite\/([^/?#\s]+)/i);
  if (pathMatch) {
    s = pathMatch[1];
  } else {
    const queryMatch = s.match(/[?&]c=([^&#\s]+)/i);
    if (queryMatch) {
      s = queryMatch[1];
    }
  }
  try {
    s = decodeURIComponent(s);
  } catch (_) {}
  s = s.trim().toUpperCase();
  return INVITE_CODE_RE.test(s) ? s : '';
}

/**
 * Split bulk user input (lines, spaces, commas, semicolons, URLs) into deduplicated valid codes and invalid tokens.
 */
function parseBulkInviteCodes(rawText) {
  const valid = [];
  const invalid = [];
  const seenValid = new Set();
  const seenInvalid = new Set();

  const items = Array.isArray(rawText)
    ? rawText.map(v => String(v == null ? '' : v).trim()).filter(Boolean)
    : String(rawText == null ? '' : rawText).split(/[\r\n,;\s]+/).map(v => v.trim()).filter(Boolean);

  for (const token of items) {
    const code = normalizeInviteCode(token);
    if (code) {
      if (!seenValid.has(code)) {
        seenValid.add(code);
        valid.push(code);
      }
    } else if (!seenInvalid.has(token)) {
      seenInvalid.add(token);
      invalid.push(token);
    }
  }
  return { valid, invalid };
}

function readJsonBody(req, maxBytes = 65536) {
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    let settled = false;
    req.on('data', chunk => {
      if (settled) return;
      const str = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk || '');
      size += Buffer.byteLength(str, 'utf8');
      if (size > maxBytes) {
        settled = true;
        const err = new Error('ข้อมูลคำขอมีขนาดใหญ่เกินกำหนด');
        err.status = 413;
        try { req.destroy(); } catch (_) {}
        return reject(err);
      }
      body += str;
    });
    req.on('end', () => {
      if (settled) return;
      settled = true;
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (e) {
        e.status = 400;
        e.message = 'รูปแบบข้อมูล JSON ไม่ถูกต้อง';
        reject(e);
      }
    });
    req.on('error', err => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

function unpackEvalResult(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.result && typeof raw.result === 'object') {
    if ('value' in raw.result && raw.result.value && typeof raw.result.value === 'object') {
      return raw.result.value;
    }
    return raw.result;
  }
  return raw;
}

/**
 * Manage friend invite/referral codes, multi-code mixing, quota enforcement, and HTTP API routes.
 */
function createInviteCodeService({
  dataDir,
  loadProfiles = null,
  evalProfilePort = null,
  isProfileRunning = null,
  onSettingsChanged = null
} = {}) {
  const settingsFile = path.join(dataDir, 'invite_code_settings.json');
  const assignedByProfile = new Map();
  const rejectedByProfile = new Map();

  function sanitizeCodeEntry(raw) {
    const code = normalizeInviteCode(raw?.code);
    if (!code) return null;
    const maxUses = Math.max(0, Math.floor(Number(raw?.maxUses) || 0));
    const usedCount = Math.max(0, Math.floor(Number(raw?.usedCount) || 0));
    return {
      code,
      label: String(raw?.label || '').trim().slice(0, 80),
      enabled: raw?.enabled !== false,
      maxUses,
      usedCount,
      addedAt: Number(raw?.addedAt) || Date.now(),
      lastUsedAt: Number(raw?.lastUsedAt) || 0,
      lastProfileName: String(raw?.lastProfileName || '').trim().slice(0, 80),
      lastError: String(raw?.lastError || '').trim().slice(0, 160),
      lastErrorAt: Number(raw?.lastErrorAt) || 0
    };
  }

  function loadSettings() {
    const defaults = {
      enabled: false,
      mode: 'random_balanced',
      cursor: 0,
      codes: [],
      updatedAt: 0
    };
    try {
      if (!fs.existsSync(settingsFile)) return defaults;
      const raw = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
      const seen = new Set();
      const codes = [];
      for (const item of Array.isArray(raw?.codes) ? raw.codes : []) {
        const entry = sanitizeCodeEntry(item);
        if (!entry || seen.has(entry.code)) continue;
        seen.add(entry.code);
        codes.push(entry);
      }
      return {
        enabled: Boolean(raw?.enabled),
        mode: VALID_MODES.has(raw?.mode) ? raw.mode : 'random_balanced',
        cursor: Math.max(0, Math.floor(Number(raw?.cursor) || 0)),
        codes,
        updatedAt: Number(raw?.updatedAt) || 0
      };
    } catch (_) {
      return defaults;
    }
  }

  function atomicWriteSettings(settings) {
    try {
      fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
      const tmp = `${settingsFile}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(settings, null, 2), 'utf8');
      fs.renameSync(tmp, settingsFile);
    } catch (_) {}
  }

  function saveSettings(nextSettings) {
    const clean = {
      enabled: Boolean(nextSettings?.enabled),
      mode: VALID_MODES.has(nextSettings?.mode) ? nextSettings.mode : 'random_balanced',
      cursor: Math.max(0, Math.floor(Number(nextSettings?.cursor) || 0)),
      codes: (Array.isArray(nextSettings?.codes) ? nextSettings.codes : [])
        .map(sanitizeCodeEntry)
        .filter(Boolean),
      updatedAt: Date.now()
    };
    atomicWriteSettings(clean);
    return clean;
  }

  function getEligibleCodes(settings, excludeSet = null) {
    const list = Array.isArray(settings?.codes) ? settings.codes : [];
    return list.filter(entry => (
      entry &&
      entry.enabled !== false &&
      (!entry.maxUses || entry.usedCount < entry.maxUses) &&
      !(excludeSet && excludeSet.has(entry.code))
    ));
  }

  function countInFlight(code) {
    let n = 0;
    for (const c of assignedByProfile.values()) {
      if (c === code) n++;
    }
    return n;
  }

  function pruneAssignmentsForSettings(settings) {
    const eligibleSet = new Set(getEligibleCodes(settings).map(e => e.code));
    if (!settings.enabled) {
      assignedByProfile.clear();
      return;
    }
    for (const [pid, code] of assignedByProfile.entries()) {
      if (!eligibleSet.has(code)) {
        assignedByProfile.delete(pid);
      }
    }
  }

  function assignCodeForProfile(profileId, { preferredCode = '', forceRotate = false } = {}) {
    const pid = String(profileId || '').trim();
    const settings = loadSettings();
    if (!settings.enabled) {
      if (pid) assignedByProfile.delete(pid);
      return '';
    }
    const exclude = pid ? rejectedByProfile.get(pid) : null;
    const eligible = getEligibleCodes(settings, exclude);
    if (eligible.length === 0) {
      if (pid) assignedByProfile.delete(pid);
      return '';
    }

    const eligibleSet = new Set(eligible.map(e => e.code));
    if (!forceRotate) {
      const existing = normalizeInviteCode(
        (pid && assignedByProfile.get(pid)) || preferredCode
      );
      if (existing && eligibleSet.has(existing)) {
        if (pid) assignedByProfile.set(pid, existing);
        return existing;
      }
    }

    let picked = eligible[0];
    if (settings.mode === 'round_robin') {
      const idx = settings.cursor % eligible.length;
      picked = eligible[idx];
      settings.cursor = (settings.cursor + 1) % 1000000;
      saveSettings(settings);
    } else if (settings.mode === 'random') {
      picked = eligible[Math.floor(Math.random() * eligible.length)];
    } else {
      let minLoad = Infinity;
      let candidates = [];
      for (const entry of eligible) {
        const load = (Number(entry.usedCount) || 0) + countInFlight(entry.code);
        if (load < minLoad) {
          minLoad = load;
          candidates = [entry];
        } else if (load === minLoad) {
          candidates.push(entry);
        }
      }
      picked = candidates[Math.floor(Math.random() * candidates.length)] || eligible[0];
    }

    if (pid) assignedByProfile.set(pid, picked.code);
    return picked.code;
  }

  function recordUsage(code, { profileId = '', profileName = '', username = '' } = {}) {
    const cleanCode = normalizeInviteCode(code);
    const pid = String(profileId || '').trim();
    if (pid) {
      assignedByProfile.delete(pid);
      rejectedByProfile.delete(pid);
    }
    if (!cleanCode) return null;

    const settings = loadSettings();
    const entry = settings.codes.find(e => e.code === cleanCode);
    if (!entry) return null;

    entry.usedCount = (Number(entry.usedCount) || 0) + 1;
    entry.lastUsedAt = Date.now();
    entry.lastProfileName = String(profileName || username || '').trim().slice(0, 80);
    entry.lastError = '';
    entry.lastErrorAt = 0;
    const saved = saveSettings(settings);
    pruneAssignmentsForSettings(saved);
    return saved.codes.find(e => e.code === cleanCode) || null;
  }

  function markCodeRejected(profileId, code, reason = '') {
    const pid = String(profileId || '').trim();
    const cleanCode = normalizeInviteCode(code);
    if (pid && cleanCode) {
      if (!rejectedByProfile.has(pid)) rejectedByProfile.set(pid, new Set());
      rejectedByProfile.get(pid).add(cleanCode);
    }
    if (pid && (!cleanCode || assignedByProfile.get(pid) === cleanCode)) {
      assignedByProfile.delete(pid);
    }
    if (!cleanCode) return null;

    const settings = loadSettings();
    const entry = settings.codes.find(e => e.code === cleanCode);
    if (!entry) return null;
    entry.lastError = String(reason || 'โค้ดนี้ใช้ไม่ได้').trim().slice(0, 160);
    entry.lastErrorAt = Date.now();
    return saveSettings(settings);
  }

  function releaseAssignment(profileId) {
    const pid = String(profileId || '').trim();
    if (!pid) return;
    assignedByProfile.delete(pid);
    rejectedByProfile.delete(pid);
  }

  function releaseAllAssignments() {
    assignedByProfile.clear();
    rejectedByProfile.clear();
  }

  function getStatusSummary() {
    const settings = loadSettings();
    pruneAssignmentsForSettings(settings);
    const eligible = getEligibleCodes(settings);
    let totalUsed = 0;
    let activeCodes = 0;
    for (const c of settings.codes) {
      totalUsed += Number(c.usedCount) || 0;
      if (c.enabled !== false) activeCodes++;
    }
    return {
      settings,
      stats: {
        totalCodes: settings.codes.length,
        activeCodes,
        eligibleCodes: eligible.length,
        totalUsed,
        activeAssignmentsCount: assignedByProfile.size
      },
      activeAssignments: Object.fromEntries(assignedByProfile.entries())
    };
  }

  function addCodes({ rawText = '', codes = [], label = '', maxUses = 0, autoEnableOnFirstAdd = true, items = null } = {}) {
    const settings = loadSettings();
    const wasEmpty = settings.codes.length === 0;
    const cleanMaxUses = Math.max(0, Math.floor(Number(maxUses) || 0));
    const defaultLabel = String(label || '').trim().slice(0, 80);

    const parsedItems = [];
    const invalidTokens = [];
    const seenInput = new Set();

    if (Array.isArray(items)) {
      for (const it of items) {
        const rawCode = typeof it === 'string' ? it : it?.code;
        const code = normalizeInviteCode(rawCode);
        if (!code) {
          if (rawCode && String(rawCode).trim()) invalidTokens.push(String(rawCode).trim());
          continue;
        }
        if (seenInput.has(code)) continue;
        seenInput.add(code);
        parsedItems.push({
          code,
          label: String(it?.label !== undefined ? it.label : defaultLabel).trim().slice(0, 80),
          maxUses: it?.maxUses !== undefined ? Math.max(0, Math.floor(Number(it.maxUses) || 0)) : cleanMaxUses
        });
      }
    }

    const bulk = parseBulkInviteCodes(rawText);
    for (const bad of bulk.invalid) invalidTokens.push(bad);
    const extraFromArray = parseBulkInviteCodes(codes);
    for (const bad of extraFromArray.invalid) invalidTokens.push(bad);

    for (const code of [...bulk.valid, ...extraFromArray.valid]) {
      if (seenInput.has(code)) continue;
      seenInput.add(code);
      parsedItems.push({ code, label: defaultLabel, maxUses: cleanMaxUses });
    }

    const existingMap = new Map(settings.codes.map(c => [c.code, c]));
    const added = [];
    const skippedDuplicates = [];
    const now = Date.now();

    for (const it of parsedItems) {
      if (existingMap.has(it.code)) {
        skippedDuplicates.push(it.code);
        continue;
      }
      const entry = sanitizeCodeEntry({
        code: it.code,
        label: it.label,
        enabled: true,
        maxUses: it.maxUses,
        usedCount: 0,
        addedAt: now
      });
      settings.codes.push(entry);
      existingMap.set(entry.code, entry);
      added.push(entry);
    }

    if (added.length > 0 && wasEmpty && autoEnableOnFirstAdd) {
      settings.enabled = true;
    }

    const saved = saveSettings(settings);
    pruneAssignmentsForSettings(saved);
    return {
      added,
      skippedDuplicates,
      invalidTokens,
      ...getStatusSummary()
    };
  }

  async function pullCodesFromOnlineScreens({ autoAdd = true } = {}) {
    const profiles = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
    const online = profiles.filter(p => (
      p && p.id && p.debugPort &&
      (typeof isProfileRunning !== 'function' || isProfileRunning(p))
    ));
    const evalJs = `(() => {
      try {
        const O = window.NC && window.NC.Online;
        if (!O || !O.session || typeof O.rpc !== 'function') {
          return { ok: false, reason: 'not_logged_in' };
        }
        const charName = String((window.NC && window.NC.game && window.NC.game.player && window.NC.game.player.name) || '').trim();
        return Promise.resolve(O.rpc('nc_invite', {})).then(r => {
          const inv = r && r.invite;
          const code = (r && r.available && inv && inv.ready && inv.player_code) ? String(inv.player_code).trim() : '';
          return { ok: Boolean(code), code, charName };
        }).catch(e => ({ ok: false, reason: String((e && e.message) || e || 'rpc_failed') }));
      } catch (e) {
        return { ok: false, reason: String((e && e.message) || e || 'eval_failed') };
      }
    })()`;

    const foundByCode = new Map();
    if (typeof evalProfilePort === 'function') {
      const results = await Promise.allSettled(
        online.map(async p => {
          const res = await evalProfilePort(p.debugPort, evalJs, 5000);
          return { profile: p, data: unpackEvalResult(res) };
        })
      );
      for (const item of results) {
        if (item.status !== 'fulfilled') continue;
        const { profile, data } = item.value;
        const code = normalizeInviteCode(data?.code);
        if (!code || foundByCode.has(code)) continue;
        const charName = String(data?.charName || profile.lastCharName || profile.charName || '').trim();
        foundByCode.set(code, {
          code,
          profileId: profile.id,
          profileName: profile.name || profile.id,
          charName,
          label: charName ? `${charName} (${profile.name || profile.id})` : (profile.name || profile.id)
        });
      }
    }

    const found = Array.from(foundByCode.values());
    let added = [];
    let skippedDuplicates = [];
    if (autoAdd && found.length > 0) {
      const addRes = addCodes({ items: found, autoEnableOnFirstAdd: true });
      added = addRes.added;
      skippedDuplicates = addRes.skippedDuplicates;
    }

    return {
      scannedCount: online.length,
      found,
      added,
      skippedDuplicates,
      ...getStatusSummary()
    };
  }

  async function handleRoute(req, res, pathname, parsedUrl, sendJSON) {
    if (!pathname || !pathname.startsWith('/api/invite-codes')) return false;

    try {
      if (pathname === '/api/invite-codes' && req.method === 'GET') {
        sendJSON({ success: true, ...getStatusSummary() });
        return true;
      }

      if (pathname === '/api/invite-codes/settings' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const settings = loadSettings();
        if (body.enabled !== undefined) settings.enabled = Boolean(body.enabled);
        if (body.mode !== undefined) {
          if (!VALID_MODES.has(body.mode)) {
            sendJSON({ success: false, error: 'โหมดการคละโค้ดไม่ถูกต้อง' }, 400);
            return true;
          }
          settings.mode = body.mode;
        }
        const saved = saveSettings(settings);
        pruneAssignmentsForSettings(saved);
        if (typeof onSettingsChanged === 'function') onSettingsChanged();
        sendJSON({ success: true, ...getStatusSummary() });
        return true;
      }

      if (pathname === '/api/invite-codes/add' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const resAdd = addCodes({
          rawText: body.rawText,
          codes: body.codes,
          items: body.items,
          label: body.label,
          maxUses: body.maxUses,
          autoEnableOnFirstAdd: body.autoEnableOnFirstAdd !== false
        });
        if (resAdd.added.length === 0 && resAdd.skippedDuplicates.length === 0) {
          sendJSON({
            success: false,
            error: resAdd.invalidTokens.length > 0
              ? `ไม่พบโค้ดเชิญเพื่อนที่ถูกต้อง (${resAdd.invalidTokens.slice(0, 3).join(', ')})`
              : 'กรุณากรอกโค้ดเชิญเพื่อนหรือวางลิงก์ชวนเพื่อนอย่างน้อย 1 รายการ'
          }, 400);
          return true;
        }
        if (typeof onSettingsChanged === 'function') onSettingsChanged();
        sendJSON({ success: true, ...resAdd });
        return true;
      }

      if (pathname === '/api/invite-codes/reset-counts' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const targetCode = normalizeInviteCode(body.code);
        const settings = loadSettings();
        let touched = 0;
        for (const entry of settings.codes) {
          if (targetCode && entry.code !== targetCode) continue;
          entry.usedCount = 0;
          entry.lastError = '';
          entry.lastErrorAt = 0;
          touched++;
        }
        if (targetCode && touched === 0) {
          sendJSON({ success: false, error: `ไม่พบโค้ด ${targetCode}` }, 404);
          return true;
        }
        if (!targetCode) {
          settings.cursor = 0;
          rejectedByProfile.clear();
        } else {
          for (const set of rejectedByProfile.values()) set.delete(targetCode);
        }
        saveSettings(settings);
        if (typeof onSettingsChanged === 'function') onSettingsChanged();
        sendJSON({ success: true, resetCount: touched, ...getStatusSummary() });
        return true;
      }

      if (pathname === '/api/invite-codes/pull-online' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const pulled = await pullCodesFromOnlineScreens({ autoAdd: body.autoAdd !== false });
        if (pulled.added.length > 0 && typeof onSettingsChanged === 'function') {
          onSettingsChanged();
        }
        sendJSON({ success: true, ...pulled });
        return true;
      }

      const codeMatch = pathname.match(/^\/api\/invite-codes\/([^/]+)$/);
      if (codeMatch && (req.method === 'PATCH' || req.method === 'DELETE')) {
        const targetCode = normalizeInviteCode(codeMatch[1]);
        if (!targetCode) {
          sendJSON({ success: false, error: 'รูปแบบโค้ดไม่ถูกต้อง' }, 400);
          return true;
        }
        const settings = loadSettings();
        const idx = settings.codes.findIndex(e => e.code === targetCode);
        if (idx === -1) {
          sendJSON({ success: false, error: `ไม่พบโค้ด ${targetCode}` }, 404);
          return true;
        }

        if (req.method === 'DELETE') {
          settings.codes.splice(idx, 1);
          for (const [pid, code] of assignedByProfile.entries()) {
            if (code === targetCode) assignedByProfile.delete(pid);
          }
          for (const set of rejectedByProfile.values()) set.delete(targetCode);
          saveSettings(settings);
          if (typeof onSettingsChanged === 'function') onSettingsChanged();
          sendJSON({ success: true, deletedCode: targetCode, ...getStatusSummary() });
          return true;
        }

        const body = await readJsonBody(req);
        const entry = settings.codes[idx];
        if (body.enabled !== undefined) entry.enabled = Boolean(body.enabled);
        if (body.label !== undefined) entry.label = String(body.label || '').trim().slice(0, 80);
        if (body.maxUses !== undefined) entry.maxUses = Math.max(0, Math.floor(Number(body.maxUses) || 0));
        if (body.resetCount) entry.usedCount = 0;
        if (body.clearError || body.resetCount) {
          entry.lastError = '';
          entry.lastErrorAt = 0;
          for (const set of rejectedByProfile.values()) set.delete(targetCode);
        }
        const saved = saveSettings(settings);
        pruneAssignmentsForSettings(saved);
        if (typeof onSettingsChanged === 'function') onSettingsChanged();
        sendJSON({ success: true, updated: entry, ...getStatusSummary() });
        return true;
      }

      sendJSON({ success: false, error: 'NOT_FOUND' }, 404);
      return true;
    } catch (e) {
      const status = (e && Number(e.status) >= 400 && Number(e.status) < 600) ? Number(e.status) : 500;
      sendJSON({ success: false, error: e?.message || 'เกิดข้อผิดพลาดในระบบโค้ดเชิญเพื่อน' }, status);
      return true;
    }
  }

  return {
    loadSettings,
    saveSettings,
    addCodes,
    assignCodeForProfile,
    recordUsage,
    markCodeRejected,
    releaseAssignment,
    releaseAllAssignments,
    getStatusSummary,
    pullCodesFromOnlineScreens,
    handleRoute,
    _internal: { assignedByProfile, rejectedByProfile, sanitizeCodeEntry, getEligibleCodes }
  };
}

module.exports = {
  createInviteCodeService,
  normalizeInviteCode,
  parseBulkInviteCodes
};
