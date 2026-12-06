// manager/market_list_sync.js — Manage reusable CMarket Auto-Sell Lists, Cloud List Market sharing,
// per-screen assignments, live CDP push, and automatic Cloud-to-screen synchronization.
'use strict';

const fs = require('fs');
const path = require('path');

const MARKET_LIST_CLOUD_PREFIX = '__nc_market_list__:';
const MARKET_LIST_META_MARKER = '||MLMETA:';
const RECONCILE_MS = 30 * 1000;
const CLOUD_POLL_MS = 60 * 1000;
const MAX_BODY_BYTES = 1024 * 1024;

function parseMarketListCloudMeta(rawDesc) {
  const str = String(rawDesc || '');
  const idx = str.lastIndexOf(MARKET_LIST_META_MARKER);
  if (idx < 0) return { description: str.trim(), meta: {} };
  const cleanDesc = str.slice(0, idx).trim();
  let meta = {};
  try {
    const parsed = JSON.parse(str.slice(idx + MARKET_LIST_META_MARKER.length).trim());
    if (parsed && typeof parsed === 'object') meta = parsed;
  } catch (_) {}
  return { description: cleanDesc, meta };
}

function encodeMarketListCloudDesc(cleanDesc, stats) {
  const base = parseMarketListCloudMeta(cleanDesc).description.slice(0, 200);
  const compact = {
    t: Math.max(0, Math.floor(Number(stats?.t) || 0)),
    e: Math.max(0, Math.floor(Number(stats?.e) || 0)),
    c: Math.max(0, Math.floor(Number(stats?.c) || 0)),
    r: Math.max(0, Math.floor(Number(stats?.r) || 0)),
    i: Math.max(0, Math.floor(Number(stats?.i) || 0)),
    m: Math.max(0, Math.floor(Number(stats?.m) || 0))
  };
  return base ? `${base} ${MARKET_LIST_META_MARKER}${JSON.stringify(compact)}` : `${MARKET_LIST_META_MARKER}${JSON.stringify(compact)}`;
}

function stripRepeatedAuthorSuffixes(name, uploaderUsername = '') {
  let out = String(name || '').trim();
  const cleanAuthor = String(uploaderUsername || '').trim();
  if (cleanAuthor) {
    const esc = cleanAuthor.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:\\s*\\(โดย\\s+${esc}\\))+$`, 'i');
    out = out.replace(re, '').trim();
  }
  while (true) {
    const m = out.match(/^(.*?)\s*\(โดย\s+([^()]{1,48})\)\s*$/);
    if (!m) break;
    const base = String(m[1] || '').trim();
    const tailAuthor = String(m[2] || '').trim();
    if (!base) break;
    if (base.endsWith(`(โดย ${tailAuthor})`)) {
      out = base;
      continue;
    }
    break;
  }
  return out;
}

function formatCloudListLocalName(cloudName, uploaderUsername = '') {
  const cleanAuthor = String(uploaderUsername || '').trim();
  let cleanBase = stripRepeatedAuthorSuffixes(cloudName, cleanAuthor);
  cleanBase = cleanBase.replace(/(?:\s*\(โดย\s+[^()]{1,48}\))+$/g, '').trim();
  if (!cleanBase) cleanBase = String(cloudName || '').trim() || 'List ตลาดกลาง Cloud';
  return cleanAuthor ? `${cleanBase} (โดย ${cleanAuthor})` : cleanBase;
}

function computeRuleStats(rules) {
  const arr = Array.isArray(rules) ? rules : [];
  let e = 0, c = 0, r = 0, i = 0, m = 0;
  for (const rule of arr) {
    if (!rule || typeof rule !== 'object') continue;
    if (rule.enabled !== false) e++;
    const baseId = String(rule.itemId || '').trim().toLowerCase();
    const baseNm = String(rule.itemName || '').trim().toLowerCase();
    const kind = String(rule.kind || '').trim().toLowerCase();
    const isRuneBox = baseId === 'bl_runebox' || (!baseId && baseNm === 'กล่องรูน');
    if (kind === 'card' || /^card_|^การ์ด/.test(baseId) || /^การ์ด/.test(baseNm)) {
      c++;
    } else if (!isRuneBox && (kind === 'rune' || /^bl_rune_/i.test(baseId) || /^รูน/.test(baseNm))) {
      r++;
    } else if (kind === 'item') {
      i++;
    } else {
      m++;
    }
  }
  return { t: arr.length, e, c, r, i, m };
}

function isReadOnlyCloudList(list, currentUsernameNorm = '') {
  if (!list || typeof list !== 'object') return false;
  const cloudListId = String(list.cloudListId || '').trim();
  if (!cloudListId) return false;
  if (list.cloudIsAuthor === true) return false;
  const uploader = String(list.cloudUploader || '').trim().toLowerCase();
  if (currentUsernameNorm && uploader && uploader === currentUsernameNorm) return false;
  return true;
}

function createMarketListSync({
  dataDir,
  loadProfiles,
  saveProfiles,
  evalProfilePort,
  humanCheckSolver,
  mergeCMarketRulesDedup,
  defaultCMarketRules = [],
  writeJsonAtomic
}) {
  const MARKET_LISTS_FILE = path.join(dataDir, 'market_lists.json');
  let syncInFlight = false;
  let lastAutoSyncEvent = null;

  function normalizeRuneGrade(val) {
    const s = String(val || '').trim().toLowerCase();
    if (s === 'normal' || s === 'non_gold' || s === 'nogold') return 'no_gold';
    return ['inherit', 'no_gold', 'grey', 'plain', 'gold', 'all'].includes(s) ? s : 'inherit';
  }

  function normalizeRules(rawRules) {
    const arr = Array.isArray(rawRules) ? rawRules : [];
    const normalized = arr.map((r, idx) => {
      if (!r || typeof r !== 'object') return null;
      let itemId = String(r.itemId || '').trim();
      const itemName = String(r.itemName || r.name || itemId).trim();
      if (!itemId && !itemName) return null;
      const baseIdLow = itemId.toLowerCase();
      const isRuneBox = baseIdLow === 'bl_runebox' || (!baseIdLow && itemName === 'กล่องรูน');
      if (isRuneBox && !itemId) itemId = 'bl_runebox';
      const inferredKind = isRuneBox
        ? 'mat'
        : (r.kind
            ? String(r.kind).trim().toLowerCase()
            : ((/^bl_rune_/i.test(baseIdLow) || /^รูน/.test(itemName)) ? 'rune'
              : ((/^card_/i.test(baseIdLow) || /^การ์ด/.test(itemName)) ? 'card' : 'mat')));
      const sellMode = ['all', 'min', 'single'].includes(r.sellMode) ? r.sellMode : 'all';
      return {
        id: String(r.id || `cmrule_${idx}_${Date.now().toString(36)}`).trim(),
        itemId,
        itemName,
        kind: inferredKind,
        runeGrade: isRuneBox ? 'inherit' : (inferredKind === 'rune' ? normalizeRuneGrade(r.runeGrade) : (r.runeGrade ? normalizeRuneGrade(r.runeGrade) : 'inherit')),
        minQty: Math.max(1, Math.min(9999, Math.floor(Number(r.minQty) || 1))),
        sellMode,
        customPrice: Math.max(0, Math.floor(Number(r.customPrice) || 0)),
        reserveQty: Math.max(0, Math.min(9999, Math.floor(Number(r.reserveQty) || 0))),
        enabled: r.enabled !== false
      };
    }).filter(Boolean);
    return typeof mergeCMarketRulesDedup === 'function'
      ? mergeCMarketRulesDedup([], normalized)
      : normalized;
  }

  function loadMarketLists() {
    try {
      if (fs.existsSync(MARKET_LISTS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(MARKET_LISTS_FILE, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          return {
            lists: Array.isArray(parsed.lists) ? parsed.lists : [],
            assignments: (parsed.assignments && typeof parsed.assignments === 'object') ? parsed.assignments : {}
          };
        }
      }
    } catch (_) {}
    return { lists: [], assignments: {} };
  }

  function saveMarketLists(data) {
    const out = {
      lists: Array.isArray(data?.lists) ? data.lists : [],
      assignments: (data?.assignments && typeof data.assignments === 'object') ? data.assignments : {}
    };
    if (typeof writeJsonAtomic === 'function') {
      writeJsonAtomic(MARKET_LISTS_FILE, out);
    } else {
      const tmp = `${MARKET_LISTS_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(out, null, 2), 'utf8');
      fs.renameSync(tmp, MARKET_LISTS_FILE);
    }
    return out;
  }

  function getAuthUserInfo() {
    const st = typeof humanCheckSolver?.getAccessState === 'function'
      ? humanCheckSolver.getAccessState()
      : {};
    const loggedIn = Boolean(!st.requiresLogin && st.isUserAccount && st.username);
    const username = String(st.username || '').trim();
    return {
      loggedIn,
      username,
      usernameNorm: username.toLowerCase()
    };
  }

  function buildPushJs(list) {
    const rules = normalizeRules(list?.rules || []);
    const listId = String(list?.id || '');
    const listName = String(list?.name || '');
    const updatedAt = Number(list?.updatedAt) || Date.now();
    return `(() => {
      const patch = {
        rules: ${JSON.stringify(rules)},
        __marketListId: ${JSON.stringify(listId)},
        __marketListName: ${JSON.stringify(listName)},
        __marketListUpdatedAt: ${updatedAt}
      };
      try {
        if (typeof window.__setCMarketAutoSellConfig === 'function') {
          window.__setCMarketAutoSellConfig(patch, false);
        } else {
          if (!window.__cmarketAutoSellConfig || typeof window.__cmarketAutoSellConfig !== 'object') {
            window.__cmarketAutoSellConfig = { enabled: true, rules: [] };
          }
          window.__cmarketAutoSellConfig.rules = patch.rules;
          window.__cmarketAutoSellConfig.__userClearedRules = (patch.rules.length === 0);
          window.__cmarketAutoSellConfig.__marketListId = patch.__marketListId;
          window.__cmarketAutoSellConfig.__marketListName = patch.__marketListName;
          window.__cmarketAutoSellConfig.__marketListUpdatedAt = patch.__marketListUpdatedAt;
          try { localStorage.setItem('pelican_nc_cmarket_autosell', JSON.stringify(window.__cmarketAutoSellConfig)); } catch (_) {}
        }
        if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
        return { success: true, count: patch.rules.length, updatedAt: patch.__marketListUpdatedAt };
      } catch (e) {
        return { success: false, error: e && e.message ? e.message : 'apply failed' };
      }
    })()`;
  }

  async function pushToProfile(profile, list) {
    if (!profile || !profile.debugPort || !list) return false;
    try {
      const r = await evalProfilePort(profile.debugPort, buildPushJs(list), 5000);
      return Boolean(r && r.success && r.result && r.result.success);
    } catch (_) {
      return false;
    }
  }

  async function applyListToProfiles(list, targetProfileIds) {
    const ids = Array.isArray(targetProfileIds) ? targetProfileIds.map(x => String(x || '').trim()).filter(Boolean) : [];
    if (!list || ids.length === 0) return { savedCount: 0, syncedLiveCount: 0 };
    const idSet = new Set(ids);
    const rulesCopy = normalizeRules(list.rules || []);
    const updatedAt = Number(list.updatedAt) || Date.now();
    const profiles = loadProfiles();
    const liveTargets = [];
    let savedCount = 0;

    for (const p of profiles) {
      if (!p || !idSet.has(p.id)) continue;
      p.cmarketAutoSellConfig = Object.assign({}, p.cmarketAutoSellConfig || {}, {
        rules: JSON.parse(JSON.stringify(rulesCopy)),
        __userClearedRules: rulesCopy.length === 0,
        __marketListId: String(list.id || ''),
        __marketListName: String(list.name || ''),
        __marketListUpdatedAt: updatedAt
      });
      if (p.liveState && p.liveState.cmarketAutoSellConfig && typeof p.liveState.cmarketAutoSellConfig === 'object') {
        p.liveState.cmarketAutoSellConfig.rules = JSON.parse(JSON.stringify(rulesCopy));
        p.liveState.cmarketAutoSellConfig.__marketListId = String(list.id || '');
        p.liveState.cmarketAutoSellConfig.__marketListName = String(list.name || '');
        p.liveState.cmarketAutoSellConfig.__marketListUpdatedAt = updatedAt;
      }
      savedCount++;
      if (p.debugPort) liveTargets.push(p);
    }

    if (savedCount > 0) saveProfiles(profiles);
    const pushResults = await Promise.all(liveTargets.map(p => pushToProfile(p, { ...list, rules: rulesCopy, updatedAt })));
    const syncedLiveCount = pushResults.filter(Boolean).length;
    return { savedCount, syncedLiveCount };
  }

  function getAssignedProfileIds(data, listId) {
    const assignments = data?.assignments || {};
    return Object.keys(assignments).filter(pid => assignments[pid] === listId);
  }

  function unassignProfiles(profileIds) {
    const ids = Array.isArray(profileIds) ? profileIds.map(x => String(x || '').trim()).filter(Boolean) : [];
    if (ids.length === 0) return 0;
    const data = loadMarketLists();
    if (!data.assignments || typeof data.assignments !== 'object') return 0;
    let removed = 0;
    for (const pid of ids) {
      if (Object.prototype.hasOwnProperty.call(data.assignments, pid)) {
        delete data.assignments[pid];
        removed++;
      }
    }
    if (removed > 0) saveMarketLists(data);
    return removed;
  }

  async function pushAssignedForProfile(profile) {
    if (!profile || !profile.id || !profile.debugPort) return false;
    const data = loadMarketLists();
    const listId = data.assignments?.[profile.id];
    if (!listId) return false;
    const list = (data.lists || []).find(x => x && x.id === listId);
    if (!list) return false;
    return pushToProfile(profile, list);
  }

  async function reconcile() {
    const data = loadMarketLists();
    const assignments = data.assignments || {};
    const assignedKeys = Object.keys(assignments);
    if (assignedKeys.length === 0) return;

    const profiles = loadProfiles().filter(p => p && p.debugPort && assignments[p.id]);
    for (const p of profiles) {
      const listId = assignments[p.id];
      const list = (data.lists || []).find(x => x && x.id === listId);
      if (!list) continue;
      try {
        const r = await evalProfilePort(
          p.debugPort,
          `(() => {
            const c = window.__cmarketAutoSellConfig;
            if (!c || !Array.isArray(c.rules)) return null;
            return {
              ready: typeof window.__setCMarketAutoSellConfig === 'function',
              id: String(c.__marketListId || ''),
              u: Number(c.__marketListUpdatedAt) || 0,
              rc: c.rules.length
            };
          })()`,
          4000
        );
        const cur = r && r.success ? r.result : null;
        if (!cur || !cur.ready) continue;
        const wantUpdatedAt = Number(list.updatedAt) || 0;
        const wantCount = Array.isArray(list.rules) ? list.rules.length : 0;
        if (cur.id !== String(list.id) || cur.u !== wantUpdatedAt || (cur.rc === 0 && wantCount > 0)) {
          await pushToProfile(p, list);
        }
      } catch (_) {}
    }
  }

  function formatRemoteMarketListRow(rawRow, usernameNorm = '') {
    if (!rawRow || !rawRow.planId) return null;
    const rawName = String(rawRow.name || '');
    if (!rawName.startsWith(MARKET_LIST_CLOUD_PREFIX)) return null;
    const cleanName = rawName.slice(MARKET_LIST_CLOUD_PREFIX.length).trim() || 'List ตลาดกลาง Cloud';
    const parsedDesc = parseMarketListCloudMeta(rawRow.description);
    const authorName = String(rawRow.uploaderUsername || '').trim();
    const isMine = Boolean(rawRow.isMine || (usernameNorm && authorName.toLowerCase() === usernameNorm));
    return {
      listId: String(rawRow.planId),
      name: cleanName,
      description: parsedDesc.description,
      stats: {
        t: Number(parsedDesc.meta.t ?? rawRow.actionCount ?? 0) || 0,
        e: Number(parsedDesc.meta.e ?? 0) || 0,
        c: Number(parsedDesc.meta.c ?? 0) || 0,
        r: Number(parsedDesc.meta.r ?? 0) || 0,
        i: Number(parsedDesc.meta.i ?? 0) || 0,
        m: Number(parsedDesc.meta.m ?? 0) || 0
      },
      uploaderUsername: authorName,
      isMine,
      downloadsCount: Math.max(0, Number(rawRow.downloadsCount) || 0),
      createdAt: Number(rawRow.createdAt || rawRow.updatedAt) || 0,
      updatedAt: Number(rawRow.updatedAt || rawRow.createdAt) || 0
    };
  }

  async function fetchCloudMarketRowsRaw() {
    const result = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/cloud-plans', null);
    const rawList = Array.isArray(result?.plans) ? result.plans : [];
    const { usernameNorm } = getAuthUserInfo();
    return rawList
      .map(r => formatRemoteMarketListRow(r, usernameNorm))
      .filter(Boolean);
  }

  function applyCloudAuthorFields(list, cloudRow, isAuthor) {
    list.cloudListId = String(cloudRow.listId || '');
    list.cloudUploader = String(cloudRow.uploaderUsername || '');
    list.cloudName = String(cloudRow.name || '');
    list.cloudIsAuthor = Boolean(isAuthor);
    list.cloudUpdatedAt = Number(cloudRow.updatedAt) || Date.now();
    list.cloudAutoSync = true;
  }

  function clearCloudMeta(list) {
    list.cloudListId = '';
    list.cloudUploader = '';
    list.cloudName = '';
    list.cloudIsAuthor = false;
    list.cloudUpdatedAt = 0;
    list.cloudAutoSync = false;
  }

  async function syncCloudUpdatesNow(preFetchedCloudRows = null) {
    if (syncInFlight) return { updatedCount: 0, skipped: true };
    const { loggedIn, usernameNorm } = getAuthUserInfo();
    if (!loggedIn && !Array.isArray(preFetchedCloudRows)) return { updatedCount: 0, skipped: true };

    const data = loadMarketLists();
    const linkedLists = (data.lists || []).filter(l => l && String(l.cloudListId || '').trim());
    if (linkedLists.length === 0) return { updatedCount: 0 };

    syncInFlight = true;
    try {
      const cloudRows = Array.isArray(preFetchedCloudRows)
        ? preFetchedCloudRows
        : await fetchCloudMarketRowsRaw();
      const cloudById = new Map(cloudRows.map(r => [r.listId, r]));

      let listChanged = false;
      let updatedCount = 0;
      const toPush = [];

      for (const local of data.lists) {
        if (!local || !local.cloudListId) continue;
        const cId = String(local.cloudListId).trim();
        const remoteRow = cloudById.get(cId) || null;

        // Self-heal author link if removed on Cloud
        if (!remoteRow) {
          const isOwn = Boolean(local.cloudIsAuthor || (usernameNorm && String(local.cloudUploader || '').trim().toLowerCase() === usernameNorm));
          if (isOwn) {
            clearCloudMeta(local);
            listChanged = true;
          }
          continue;
        }

        if (remoteRow.isMine && !local.cloudIsAuthor) {
          local.cloudIsAuthor = true;
          listChanged = true;
        }

        const isReadOnlySub = isReadOnlyCloudList(local, usernameNorm);
        const remoteTs = Number(remoteRow.updatedAt) || 0;
        const localCloudTs = Number(local.cloudUpdatedAt) || 0;

        if (isReadOnlySub && local.cloudAutoSync !== false && remoteTs > localCloudTs) {
          try {
            const dl = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/cloud-plans/download', { planId: cId });
            const cp = dl?.cloudPlan;
            const packet = cp?.plan?._marketListPacket || cp?.plan;
            const remoteRules = Array.isArray(packet?.rules) ? normalizeRules(packet.rules) : null;
            if (dl?.success && cp && remoteRules) {
              const uploader = String(cp.uploaderUsername || remoteRow.uploaderUsername || local.cloudUploader || '').trim();
              const cleanName = String(packet?.name || remoteRow.name || local.cloudName || local.name || '').replace(MARKET_LIST_CLOUD_PREFIX, '').trim();
              const parsedDesc = parseMarketListCloudMeta(cp.description || remoteRow.description || '');
              local.name = formatCloudListLocalName(cleanName, uploader);
              local.description = String(packet?.description || parsedDesc.description || '').trim();
              local.rules = remoteRules;
              local.stats = computeRuleStats(remoteRules);
              local.updatedAt = remoteTs || Date.now();
              applyCloudAuthorFields(local, {
                listId: cId,
                uploaderUsername: uploader,
                name: cleanName,
                updatedAt: remoteTs || Date.now()
              }, Boolean(cp.isMine));
              listChanged = true;
              updatedCount++;
              toPush.push(local);
            }
          } catch (_) {}
        }
      }

      if (listChanged) saveMarketLists(data);

      for (const updatedList of toPush) {
        const assignedIds = getAssignedProfileIds(data, updatedList.id);
        let syncedProfilesCount = 0;
        if (assignedIds.length > 0) {
          const res = await applyListToProfiles(updatedList, assignedIds);
          syncedProfilesCount = res.savedCount;
        }
        lastAutoSyncEvent = {
          at: Date.now(),
          listId: updatedList.id,
          listName: updatedList.name,
          uploader: updatedList.cloudUploader || '',
          ruleCount: Array.isArray(updatedList.rules) ? updatedList.rules.length : 0,
          syncedProfilesCount
        };
      }

      return { updatedCount };
    } catch (_) {
      return { updatedCount: 0, error: true };
    } finally {
      syncInFlight = false;
    }
  }

  function start() {
    setTimeout(() => {
      reconcile().catch(() => {});
      setInterval(() => reconcile().catch(() => {}), RECONCILE_MS);
    }, 18000);
    setTimeout(() => {
      syncCloudUpdatesNow().catch(() => {});
      setInterval(() => syncCloudUpdatesNow().catch(() => {}), CLOUD_POLL_MS);
    }, 25000);
  }

  async function readJsonBody(req, sendJSON) {
    return new Promise((resolve) => {
      let body = '';
      let tooLarge = false;
      req.on('data', chunk => {
        if (tooLarge) return;
        body += chunk;
        if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
          tooLarge = true;
          sendJSON({ success: false, code: 'BODY_TOO_LARGE', error: 'ข้อมูลมีขนาดใหญ่เกินไป' }, 413);
          try { req.destroy(); } catch (_) {}
          resolve(null);
        }
      });
      req.on('end', () => {
        if (tooLarge) return;
        try {
          resolve(JSON.parse(body || '{}'));
        } catch (err) {
          sendJSON({ success: false, error: 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' }, 400);
          resolve(null);
        }
      });
    });
  }

  async function captureRulesFromProfile(profileId) {
    const profile = loadProfiles().find(p => p && p.id === profileId);
    if (!profile) return null;
    if (profile.debugPort) {
      try {
        const r = await evalProfilePort(
          profile.debugPort,
          `(() => (window.__cmarketAutoSellConfig && Array.isArray(window.__cmarketAutoSellConfig.rules)) ? window.__cmarketAutoSellConfig.rules : null)()`,
          3500
        );
        if (r && r.success && Array.isArray(r.result)) {
          return normalizeRules(r.result);
        }
      } catch (_) {}
    }
    const saved = Array.isArray(profile.cmarketAutoSellConfig?.rules) && (profile.cmarketAutoSellConfig.rules.length > 0 || profile.cmarketAutoSellConfig.__userClearedRules)
      ? profile.cmarketAutoSellConfig.rules
      : (Array.isArray(profile.liveState?.cmarketAutoSellConfig?.rules) && profile.liveState.cmarketAutoSellConfig.rules.length > 0
          ? profile.liveState.cmarketAutoSellConfig.rules
          : defaultCMarketRules);
    return normalizeRules(saved);
  }

  async function uploadListToCloud(list, { name, description } = {}) {
    const { loggedIn, username, usernameNorm } = getAuthUserInfo();
    if (!loggedIn) {
      return { status: 401, body: { success: false, code: 'LOGIN_REQUIRED', error: 'กรุณาเข้าสู่ระบบบัญชีผู้ใช้ (Username) ก่อนใช้งาน Cloud List Market' } };
    }
    if (!list) {
      return { status: 404, body: { success: false, error: 'ไม่พบ List ตลาดกลางนี้ในเครื่อง' } };
    }
    if (isReadOnlyCloudList(list, usernameNorm)) {
      return { status: 403, body: { success: false, code: 'CLOUD_MARKET_LIST_READ_ONLY', error: 'List นี้โหลดมาจาก Cloud (อ่านอย่างเดียว) กรุณากด "คัดลอกเพื่อแก้ไข" ก่อนแชร์' } };
    }

    const cleanName = String(name || list.name || '').replace(MARKET_LIST_CLOUD_PREFIX, '').trim();
    if (!cleanName) {
      return { status: 400, body: { success: false, error: 'กรุณาตั้งชื่อ List ตลาดกลาง' } };
    }
    const cleanDesc = parseMarketListCloudMeta(description !== undefined ? description : list.description).description;
    const rules = normalizeRules(list.rules || []);
    const stats = computeRuleStats(rules);
    const now = Date.now();
    const packet = {
      schema: 'nc-cloud-market-list-v1',
      name: cleanName,
      description: cleanDesc,
      rules,
      stats,
      updatedAt: now
    };

    const result = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/cloud-plans/upload', {
      cloudPlanId: String(list.cloudListId || ''),
      name: `${MARKET_LIST_CLOUD_PREFIX}${cleanName}`,
      description: encodeMarketListCloudDesc(cleanDesc, stats),
      classTag: 'SYSTEM_SYNC',
      plan: {
        name: cleanName,
        triggers: [],
        _marketListPacket: packet
      }
    });

    if (!result?.success || !result?.plan?.planId) {
      throw new Error(result?.error || result?.message || 'อัปโหลด List ตลาดกลางขึ้น Cloud ไม่สำเร็จ');
    }

    const data = loadMarketLists();
    const savedLocal = (data.lists || []).find(l => l && l.id === list.id);
    const targetList = savedLocal || list;
    const remoteFormatted = formatRemoteMarketListRow(result.plan, usernameNorm) || {
      listId: String(result.plan.planId),
      name: cleanName,
      description: cleanDesc,
      stats,
      uploaderUsername: result.plan.uploaderUsername || username,
      isMine: true,
      downloadsCount: Number(result.plan.downloadsCount) || 0,
      createdAt: Number(result.plan.createdAt) || now,
      updatedAt: Number(result.plan.updatedAt) || now
    };
    targetList.name = cleanName;
    targetList.description = cleanDesc;
    targetList.rules = rules;
    targetList.stats = stats;
    targetList.updatedAt = remoteFormatted.updatedAt || now;
    applyCloudAuthorFields(targetList, remoteFormatted, true);
    if (savedLocal) saveMarketLists(data);

    return {
      status: 200,
      body: {
        success: true,
        updatedExisting: Boolean(result.updatedExisting),
        cloudList: remoteFormatted,
        list: targetList
      }
    };
  }

  async function handleRoute(req, res, pathname, sendJSON) {
    // ---------------- Local Market Lists ----------------
    if (pathname === '/api/market-lists' && req.method === 'GET') {
      const data = loadMarketLists();
      const { username, usernameNorm } = getAuthUserInfo();
      const lists = (data.lists || []).map(l => ({
        ...l,
        stats: l.stats || computeRuleStats(l.rules),
        readOnly: isReadOnlyCloudList(l, usernameNorm)
      }));
      sendJSON({
        success: true,
        username,
        lists,
        assignments: data.assignments || {},
        lastAutoSyncEvent
      });
      return true;
    }

    if (pathname === '/api/market-lists' && req.method === 'POST') {
      const payload = await readJsonBody(req, sendJSON);
      if (!payload) return true;
      const name = String(payload.name || '').trim();
      if (!name) {
        sendJSON({ success: false, error: 'กรุณาตั้งชื่อ List ตลาดกลาง' }, 400);
        return true;
      }
      let rules = [];
      if (payload.sourceProfileId) {
        const captured = await captureRulesFromProfile(String(payload.sourceProfileId).trim());
        if (!captured) {
          sendJSON({ success: false, error: 'ไม่พบจอเกมต้นทางที่เลือก' }, 404);
          return true;
        }
        rules = captured;
      } else if (payload.useDefaults) {
        rules = normalizeRules(defaultCMarketRules);
      } else if (Array.isArray(payload.rules)) {
        rules = normalizeRules(payload.rules);
      }
      const now = Date.now();
      const newList = {
        id: 'ml_' + now + '_' + Math.random().toString(36).slice(2, 7),
        name,
        description: String(payload.description || '').trim(),
        rules,
        stats: computeRuleStats(rules),
        cloudListId: '',
        cloudUploader: '',
        cloudName: '',
        cloudIsAuthor: false,
        cloudUpdatedAt: 0,
        cloudAutoSync: false,
        createdAt: now,
        updatedAt: now
      };
      const data = loadMarketLists();
      data.lists.unshift(newList);
      saveMarketLists(data);
      sendJSON({ success: true, list: newList });
      return true;
    }

    const dupMatch = pathname.match(/^\/api\/market-lists\/([^/]+)\/duplicate$/);
    if (dupMatch && req.method === 'POST') {
      const id = decodeURIComponent(dupMatch[1]);
      const payload = await readJsonBody(req, sendJSON);
      if (!payload) return true;
      const data = loadMarketLists();
      const src = (data.lists || []).find(l => l && l.id === id);
      if (!src) {
        sendJSON({ success: false, error: 'ไม่พบ List ต้นฉบับ' }, 404);
        return true;
      }
      const now = Date.now();
      const cleanBase = stripRepeatedAuthorSuffixes(src.cloudName || src.name || 'List ตลาดกลาง', src.cloudUploader || '');
      const copyName = String(payload.name || `${cleanBase} (สำเนาแก้ไข)`).trim();
      const rules = normalizeRules(src.rules || []);
      const dupList = {
        id: 'ml_' + now + '_' + Math.random().toString(36).slice(2, 7),
        name: copyName,
        description: String(payload.description !== undefined ? payload.description : (src.description || '')).trim(),
        rules,
        stats: computeRuleStats(rules),
        cloudListId: '',
        cloudUploader: '',
        cloudName: '',
        cloudIsAuthor: false,
        cloudUpdatedAt: 0,
        cloudAutoSync: false,
        createdAt: now,
        updatedAt: now
      };
      data.lists.unshift(dupList);
      saveMarketLists(data);
      sendJSON({ success: true, list: dupList });
      return true;
    }

    const assignMatch = pathname.match(/^\/api\/market-lists\/([^/]+)\/assign$/);
    if (assignMatch && req.method === 'POST') {
      const id = decodeURIComponent(assignMatch[1]);
      const payload = await readJsonBody(req, sendJSON);
      if (!payload) return true;
      const data = loadMarketLists();
      const list = (data.lists || []).find(l => l && l.id === id);
      if (!list) {
        sendJSON({ success: false, error: 'ไม่พบ List ตลาดกลางนี้' }, 404);
        return true;
      }
      const validIds = new Set(loadProfiles().map(p => p.id));
      const targetIds = Array.isArray(payload.profileIds)
        ? Array.from(new Set(payload.profileIds.map(x => String(x || '').trim()).filter(pid => validIds.has(pid))))
        : [];
      const mode = payload.mode === 'add' ? 'add' : 'set';
      if (!data.assignments) data.assignments = {};
      if (mode === 'set') {
        for (const [pid, assignedId] of Object.entries(data.assignments)) {
          if (assignedId === id && !targetIds.includes(pid)) {
            delete data.assignments[pid];
          }
        }
      }
      for (const pid of targetIds) {
        data.assignments[pid] = id;
      }
      saveMarketLists(data);
      const { savedCount, syncedLiveCount } = await applyListToProfiles(list, targetIds);
      sendJSON({
        success: true,
        listId: id,
        assignedCount: targetIds.length,
        savedCount,
        syncedLiveCount,
        assignments: data.assignments
      });
      return true;
    }

    const itemMatch = pathname.match(/^\/api\/market-lists\/([^/]+)$/);
    if (itemMatch && req.method === 'PUT') {
      const id = decodeURIComponent(itemMatch[1]);
      const payload = await readJsonBody(req, sendJSON);
      if (!payload) return true;
      const data = loadMarketLists();
      const idx = (data.lists || []).findIndex(l => l && l.id === id);
      if (idx < 0) {
        sendJSON({ success: false, error: 'ไม่พบ List ตลาดกลางนี้' }, 404);
        return true;
      }
      const cur = data.lists[idx];
      const { usernameNorm } = getAuthUserInfo();
      if (isReadOnlyCloudList(cur, usernameNorm) && payload._cloudSyncUpdate !== true) {
        sendJSON({
          success: false,
          code: 'CLOUD_MARKET_LIST_READ_ONLY',
          error: 'List นี้ดาวน์โหลดมาจาก Cloud (อ่านอย่างเดียว) ไม่สามารถแก้ไขได้ กรุณากด "📋 คัดลอกเพื่อแก้ไข"'
        }, 403);
        return true;
      }

      if (payload.name !== undefined) {
        const nextName = String(payload.name || '').trim();
        if (!nextName) {
          sendJSON({ success: false, error: 'กรุณาตั้งชื่อ List ตลาดกลาง' }, 400);
          return true;
        }
        cur.name = nextName;
      }
      if (payload.description !== undefined) {
        cur.description = String(payload.description || '').trim();
      }
      if (Array.isArray(payload.rules)) {
        cur.rules = normalizeRules(payload.rules);
        cur.stats = computeRuleStats(cur.rules);
      }
      cur.updatedAt = Date.now();
      saveMarketLists(data);

      const assignedIds = getAssignedProfileIds(data, id);
      let pushedInfo = { savedCount: 0, syncedLiveCount: 0 };
      if (assignedIds.length > 0) {
        pushedInfo = await applyListToProfiles(cur, assignedIds);
      }

      let cloudSynced = false;
      let cloudSyncError = '';
      if (payload.syncToCloud === true && cur.cloudListId && !isReadOnlyCloudList(cur, usernameNorm)) {
        try {
          const upRes = await uploadListToCloud(cur, { name: cur.name, description: cur.description });
          if (upRes.status === 200 && upRes.body?.success) {
            cloudSynced = true;
          } else {
            cloudSyncError = upRes.body?.error || 'อัปเดตขึ้น Cloud ไม่สำเร็จ';
          }
        } catch (err) {
          cloudSyncError = err?.message || 'อัปเดตขึ้น Cloud ไม่สำเร็จ';
        }
      }

      const fresh = loadMarketLists().lists.find(l => l && l.id === id) || cur;
      sendJSON({
        success: true,
        list: fresh,
        assignedCount: assignedIds.length,
        syncedLiveCount: pushedInfo.syncedLiveCount,
        cloudSynced,
        cloudSyncError
      });
      return true;
    }

    if (itemMatch && req.method === 'DELETE') {
      const id = decodeURIComponent(itemMatch[1]);
      const data = loadMarketLists();
      const before = data.lists.length;
      data.lists = (data.lists || []).filter(l => l && l.id !== id);
      if (data.lists.length === before) {
        sendJSON({ success: false, error: 'ไม่พบ List ตลาดกลางนี้' }, 404);
        return true;
      }
      for (const [pid, assignedId] of Object.entries(data.assignments || {})) {
        if (assignedId === id) delete data.assignments[pid];
      }
      saveMarketLists(data);
      sendJSON({ success: true, deletedId: id, assignments: data.assignments });
      return true;
    }

    // ---------------- Cloud Market Lists ----------------
    if (pathname.startsWith('/api/cloud-market-lists')) {
      const { loggedIn, username, usernameNorm } = getAuthUserInfo();
      if (!loggedIn) {
        sendJSON({
          success: false,
          code: 'LOGIN_REQUIRED',
          error: 'กรุณาเข้าสู่ระบบบัญชีผู้ใช้ (Username) ก่อนใช้งานคลัง Cloud List Market'
        }, 401);
        return true;
      }

      if (pathname === '/api/cloud-market-lists' && req.method === 'GET') {
        try {
          const lists = await fetchCloudMarketRowsRaw();
          await syncCloudUpdatesNow(lists);
          sendJSON({ success: true, username, lists });
        } catch (e) {
          sendJSON({
            success: false,
            code: e?.code || 'CLOUD_MARKET_LISTS_FETCH_FAILED',
            error: e?.message || 'โหลดรายการ Cloud List Market ไม่สำเร็จ'
          }, e?.status && e.status >= 400 ? e.status : 500);
        }
        return true;
      }

      if (pathname === '/api/cloud-market-lists/sync-now' && req.method === 'POST') {
        const resSync = await syncCloudUpdatesNow();
        const data = loadMarketLists();
        sendJSON({
          success: true,
          updatedCount: resSync.updatedCount || 0,
          lists: (data.lists || []).map(l => ({ ...l, readOnly: isReadOnlyCloudList(l, usernameNorm) })),
          assignments: data.assignments || {},
          lastAutoSyncEvent
        });
        return true;
      }

      if (req.method !== 'POST') {
        sendJSON({ success: false, error: 'Method Not Allowed' }, 405);
        return true;
      }

      const payload = await readJsonBody(req, sendJSON);
      if (!payload) return true;

      try {
        if (pathname === '/api/cloud-market-lists/upload') {
          const data = loadMarketLists();
          const localId = String(payload.localListId || '').trim();
          const localList = (data.lists || []).find(l => l && l.id === localId);
          if (!localList) {
            sendJSON({ success: false, error: 'ไม่พบ List ตลาดกลางในเครื่องสำหรับอัปโหลด' }, 404);
            return true;
          }
          const upRes = await uploadListToCloud(localList, {
            name: payload.name,
            description: payload.description
          });
          sendJSON(upRes.body, upRes.status);
          return true;
        }

        if (pathname === '/api/cloud-market-lists/download') {
          const cloudListId = String(payload.listId || payload.planId || '').trim();
          if (!cloudListId) {
            sendJSON({ success: false, error: 'ไม่พบรหัส List (listId)' }, 400);
            return true;
          }
          const dl = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/cloud-plans/download', { planId: cloudListId });
          if (!dl?.success || !dl?.cloudPlan) {
            sendJSON({ success: false, error: dl?.error || 'ดาวน์โหลด List จาก Cloud ไม่สำเร็จ' }, 400);
            return true;
          }
          const cp = dl.cloudPlan;
          const packet = cp.plan?._marketListPacket || cp.plan || {};
          const rules = normalizeRules(packet.rules || []);
          const uploader = String(cp.uploaderUsername || '').trim();
          const isMine = Boolean(cp.isMine || (usernameNorm && uploader.toLowerCase() === usernameNorm));
          const rawCloudTitle = String(packet.name || cp.name || '').replace(MARKET_LIST_CLOUD_PREFIX, '').trim() || 'List ตลาดกลาง Cloud';
          const parsedDesc = parseMarketListCloudMeta(cp.description || '');
          const cleanDesc = String(packet.description || parsedDesc.description || '').trim();
          const remoteTs = Number(cp.updatedAt || packet.updatedAt) || Date.now();
          const stats = computeRuleStats(rules);

          const data = loadMarketLists();
          let existing = (data.lists || []).find(l => l && String(l.cloudListId || '') === cloudListId);
          const localName = isMine ? rawCloudTitle : formatCloudListLocalName(rawCloudTitle, uploader);

          if (existing) {
            existing.name = localName;
            existing.description = cleanDesc;
            existing.rules = rules;
            existing.stats = stats;
            existing.updatedAt = remoteTs;
            applyCloudAuthorFields(existing, {
              listId: cloudListId,
              uploaderUsername: uploader,
              name: rawCloudTitle,
              updatedAt: remoteTs
            }, isMine);
          } else {
            const now = Date.now();
            existing = {
              id: 'ml_' + now + '_' + Math.random().toString(36).slice(2, 7),
              name: localName,
              description: cleanDesc,
              rules,
              stats,
              createdAt: now,
              updatedAt: remoteTs
            };
            applyCloudAuthorFields(existing, {
              listId: cloudListId,
              uploaderUsername: uploader,
              name: rawCloudTitle,
              updatedAt: remoteTs
            }, isMine);
            data.lists.unshift(existing);
          }

          const validIds = new Set(loadProfiles().map(p => p.id));
          const extraAssign = Array.isArray(payload.assignProfileIds)
            ? Array.from(new Set(payload.assignProfileIds.map(x => String(x || '').trim()).filter(pid => validIds.has(pid))))
            : [];
          if (!data.assignments) data.assignments = {};
          for (const pid of extraAssign) {
            data.assignments[pid] = existing.id;
          }
          saveMarketLists(data);

          // Push to newly requested screens AND any screens already subscribed to this list
          const allAssignedIds = getAssignedProfileIds(data, existing.id);
          let pushed = { savedCount: 0, syncedLiveCount: 0 };
          if (allAssignedIds.length > 0) {
            pushed = await applyListToProfiles(existing, allAssignedIds);
          }

          sendJSON({
            success: true,
            list: { ...existing, readOnly: isReadOnlyCloudList(existing, usernameNorm) },
            cloudList: formatRemoteMarketListRow(cp, usernameNorm),
            assignedCount: allAssignedIds.length,
            syncedLiveCount: pushed.syncedLiveCount,
            assignments: data.assignments
          });
          return true;
        }

        if (pathname === '/api/cloud-market-lists/delete') {
          const cloudListId = String(payload.listId || payload.planId || '').trim();
          if (!cloudListId) {
            sendJSON({ success: false, error: 'ไม่พบรหัส List (listId)' }, 400);
            return true;
          }
          let result = null;
          try {
            result = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/cloud-plans/delete', { planId: cloudListId });
          } catch (delErr) {
            if (delErr?.code === 'PLAN_NOT_FOUND' || delErr?.status === 404) {
              result = { success: true, alreadyDeleted: true, code: 'PLAN_NOT_FOUND', planId: cloudListId };
            } else {
              throw delErr;
            }
          }
          if (result?.success || result?.code === 'PLAN_NOT_FOUND') {
            const data = loadMarketLists();
            let modified = false;
            for (const l of (data.lists || [])) {
              if (l && String(l.cloudListId || '') === cloudListId) {
                clearCloudMeta(l);
                modified = true;
              }
            }
            if (modified) saveMarketLists(data);
          }
          sendJSON({ ...(result || { success: true }), listId: cloudListId });
          return true;
        }

        sendJSON({ success: false, error: 'ไม่พบคำสั่ง Cloud Market List ที่ระบุ' }, 404);
      } catch (e) {
        sendJSON({
          success: false,
          code: e?.code || 'CLOUD_MARKET_LIST_ERROR',
          error: e?.message || 'ดำเนินการ Cloud List Market ไม่สำเร็จ'
        }, e?.status && e.status >= 400 ? e.status : 500);
      }
      return true;
    }

    return false;
  }

  return {
    loadMarketLists,
    saveMarketLists,
    applyListToProfiles,
    pushAssignedForProfile,
    unassignProfiles,
    reconcile,
    syncCloudUpdatesNow,
    start,
    handleRoute
  };
}

module.exports = {
  createMarketListSync,
  MARKET_LIST_CLOUD_PREFIX,
  parseMarketListCloudMeta,
  encodeMarketListCloudDesc,
  formatCloudListLocalName,
  computeRuleStats,
  isReadOnlyCloudList
};
