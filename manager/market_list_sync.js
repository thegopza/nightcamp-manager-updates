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

function normalizeRuneGradeValue(val) {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'normal' || s === 'non_gold' || s === 'nogold') return 'no_gold';
  return ['inherit', 'no_gold', 'grey', 'plain', 'gold', 'all'].includes(s) ? s : 'inherit';
}

function normalizeSingleCMarketRule(r, idx = 0) {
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
    runeGrade: isRuneBox ? 'inherit' : (inferredKind === 'rune' ? normalizeRuneGradeValue(r.runeGrade) : (r.runeGrade ? normalizeRuneGradeValue(r.runeGrade) : 'inherit')),
    minQty: Math.max(1, Math.min(9999, Math.floor(Number(r.minQty) || 1))),
    sellMode,
    customPrice: Math.max(0, Math.floor(Number(r.customPrice) || 0)),
    reserveQty: Math.max(0, Math.min(9999, Math.floor(Number(r.reserveQty) || 0))),
    enabled: r.enabled !== false
  };
}

function getRuleKeyInfo(r) {
  if (!r || typeof r !== 'object') return { key: '', idKey: '', nmKey: '', isRuneBox: false, isRune: false };
  const baseId = String(r.itemId || '').trim().toLowerCase();
  const baseNm = String(r.itemName || r.name || '').trim().toLowerCase();
  if (!baseId && !baseNm) return { key: '', idKey: '', nmKey: '', isRuneBox: false, isRune: false };
  const isRuneBox = baseId === 'bl_runebox' || (!baseId && baseNm === 'กล่องรูน');
  const kindLow = String(r.kind || '').trim().toLowerCase();
  const isRune = !isRuneBox && (kindLow === 'rune' || /^bl_rune_/i.test(baseId) || /^รูน/i.test(baseNm));
  const rgSuffix = isRune ? `::${normalizeRuneGradeValue(r.runeGrade)}` : '';
  const idKey = (isRuneBox && !baseId) ? 'bl_runebox' : (baseId ? (baseId + rgSuffix) : '');
  const nmKey = baseNm ? (baseNm + rgSuffix) : '';
  return { key: idKey || nmKey, idKey, nmKey, isRuneBox, isRune };
}

function getRuleCanonicalKey(r) {
  return getRuleKeyInfo(r).key;
}

function ruleFingerprint(r) {
  const norm = normalizeSingleCMarketRule(r, 0);
  if (!norm) return null;
  return {
    kind: norm.kind,
    runeGrade: norm.runeGrade,
    minQty: norm.minQty,
    sellMode: norm.sellMode,
    customPrice: norm.customPrice,
    reserveQty: norm.reserveQty,
    enabled: norm.enabled !== false
  };
}

function isRuleSameAsSnapshot(rule, snap) {
  if (!rule || !snap || typeof snap !== 'object') return false;
  const fp = ruleFingerprint(rule);
  if (!fp) return false;
  return (
    fp.kind === snap.kind &&
    fp.runeGrade === snap.runeGrade &&
    fp.minQty === snap.minQty &&
    fp.sellMode === snap.sellMode &&
    fp.customPrice === snap.customPrice &&
    fp.reserveQty === snap.reserveQty &&
    fp.enabled === snap.enabled
  );
}

function buildDefaultRuleMap(defaultRules) {
  const byId = new Map();
  const byName = new Map();
  const arr = Array.isArray(defaultRules) ? defaultRules : [];
  for (let idx = 0; idx < arr.length; idx++) {
    const norm = normalizeSingleCMarketRule(arr[idx], idx);
    if (!norm) continue;
    const fp = ruleFingerprint(norm);
    if (!fp) continue;
    const info = getRuleKeyInfo(norm);
    const entry = { rule: norm, fp };
    if (info.idKey && !byId.has(info.idKey)) byId.set(info.idKey, entry);
    if (info.nmKey && !byName.has(info.nmKey)) byName.set(info.nmKey, entry);
  }
  return { byId, byName };
}

function findUntouchedDefaultRule(rule, defaultRuleMap) {
  if (!rule || !defaultRuleMap || !defaultRuleMap.byId || !defaultRuleMap.byName) return null;
  if (defaultRuleMap.byId.size === 0 && defaultRuleMap.byName.size === 0) return null;
  const info = getRuleKeyInfo(rule);
  if (!info.key) return null;
  const entry = (info.idKey ? defaultRuleMap.byId.get(info.idKey) : null)
    || (info.nmKey ? defaultRuleMap.byName.get(info.nmKey) : null)
    || null;
  if (!entry || !isRuleSameAsSnapshot(rule, entry.fp)) return null;
  return { ...entry.rule };
}

function hasUnadoptedDefaultOverlap(currentRules, prevMeta, targetList, defaultRuleMap) {
  if (!defaultRuleMap || (!defaultRuleMap.byId?.size && !defaultRuleMap.byName?.size)) return false;
  const cur = Array.isArray(currentRules) ? currentRules : [];
  const incoming = Array.isArray(targetList?.rules) ? targetList.rules : [];
  if (cur.length === 0 || incoming.length === 0) return false;
  const ownedSet = new Set(
    (Array.isArray(prevMeta?.cloudAddedKeys) ? prevMeta.cloudAddedKeys : [])
      .map(k => String(k || '').trim().toLowerCase())
      .filter(Boolean)
  );
  for (const r of cur) {
    if (!r) continue;
    if (matchKeyFromSet(r, ownedSet)) continue;
    if (!findUntouchedDefaultRule(r, defaultRuleMap)) continue;
    const inIdx = findMatchingRuleIndex(incoming, r);
    if (inIdx < 0) continue;
    const inSnap = ruleFingerprint(incoming[inIdx]);
    if (inSnap && !isRuleSameAsSnapshot(r, inSnap)) return true;
  }
  return false;
}

function dedupNormalizedRules(rules) {
  const out = [];
  const seenIds = new Set();
  const seenNames = new Set();
  for (const r of (Array.isArray(rules) ? rules : [])) {
    const info = getRuleKeyInfo(r);
    if (!info.key) continue;
    if ((info.idKey && seenIds.has(info.idKey)) || (info.nmKey && seenNames.has(info.nmKey))) continue;
    if (info.idKey) seenIds.add(info.idKey);
    if (info.nmKey) seenNames.add(info.nmKey);
    out.push(r);
  }
  return out;
}

function ruleMatchesKey(rule, targetKey) {
  const k = String(targetKey || '').trim().toLowerCase();
  if (!k) return false;
  const info = getRuleKeyInfo(rule);
  if (!info.key) return false;
  return info.key === k || (info.idKey && info.idKey === k) || (info.nmKey && info.nmKey === k);
}

function findMatchingRuleIndex(rules, keyOrRule) {
  if (!Array.isArray(rules)) return -1;
  if (typeof keyOrRule === 'string') {
    const targetKey = keyOrRule.trim().toLowerCase();
    if (!targetKey) return -1;
    return rules.findIndex(r => ruleMatchesKey(r, targetKey));
  }
  const target = getRuleKeyInfo(keyOrRule);
  if (!target.key) return -1;
  return rules.findIndex(r => {
    const info = getRuleKeyInfo(r);
    if (!info.key) return false;
    return (target.idKey && info.idKey && target.idKey === info.idKey)
      || (target.nmKey && info.nmKey && target.nmKey === info.nmKey)
      || target.key === info.key;
  });
}

function extractCloudOwnedKeys(currentRules, prevMeta) {
  const cur = Array.isArray(currentRules) ? currentRules : [];
  const prevKeys = Array.isArray(prevMeta?.cloudAddedKeys)
    ? Array.from(new Set(prevMeta.cloudAddedKeys.map(k => String(k || '').trim().toLowerCase()).filter(Boolean)))
    : [];
  const prevSnaps = (prevMeta?.appliedSnapshots && typeof prevMeta.appliedSnapshots === 'object')
    ? prevMeta.appliedSnapshots
    : {};
  const stillOwnedKeys = [];
  const stillOwnedSet = new Set();
  const promotedKeys = [];

  for (const k of prevKeys) {
    const idx = findMatchingRuleIndex(cur, k);
    if (idx < 0) continue;
    const rule = cur[idx];
    const snap = prevSnaps[k] || null;
    if (snap && !isRuleSameAsSnapshot(rule, snap)) {
      promotedKeys.push(k);
    } else {
      stillOwnedKeys.push(k);
      stillOwnedSet.add(k);
    }
  }
  return { stillOwnedKeys, stillOwnedSet, promotedKeys };
}

function matchKeyFromSet(rule, keySet) {
  if (!keySet || keySet.size === 0) return '';
  const info = getRuleKeyInfo(rule);
  if (!info.key) return '';
  if (keySet.has(info.key)) return info.key;
  if (info.idKey && keySet.has(info.idKey)) return info.idKey;
  if (info.nmKey && keySet.has(info.nmKey)) return info.nmKey;
  return '';
}

function surgicallyRemoveCloudRules(currentRules, prevMeta, normalizeListFn) {
  const cur = typeof normalizeListFn === 'function'
    ? normalizeListFn(currentRules)
    : dedupNormalizedRules((Array.isArray(currentRules) ? currentRules : []).map((r, i) => normalizeSingleCMarketRule(r, i)).filter(Boolean));
  const { stillOwnedSet, promotedKeys } = extractCloudOwnedKeys(cur, prevMeta);
  const prevReplaced = (prevMeta?.replacedDefaults && typeof prevMeta.replacedDefaults === 'object')
    ? prevMeta.replacedDefaults
    : {};
  const kept = [];
  const removedKeys = [];
  for (const r of cur) {
    const matched = matchKeyFromSet(r, stillOwnedSet);
    if (matched) {
      removedKeys.push(matched);
      if (prevReplaced[matched] && typeof prevReplaced[matched] === 'object') {
        kept.push({ ...prevReplaced[matched] });
      }
    } else {
      kept.push({ ...r });
    }
  }
  return { rules: kept, removedKeys, promotedKeys };
}

function applyAdditiveMergeToRules(currentRules, prevMeta, targetList, normalizeListFn, defaultRuleMap = null) {
  const normFn = typeof normalizeListFn === 'function'
    ? normalizeListFn
    : (arr) => dedupNormalizedRules((Array.isArray(arr) ? arr : []).map((r, i) => normalizeSingleCMarketRule(r, i)).filter(Boolean));

  const cur = normFn(currentRules);
  const incoming = normFn(targetList?.rules || []);
  const targetListId = String(targetList?.id || '').trim();
  const prevListId = String(prevMeta?.listId || '').trim();
  const prevReplaced = (prevMeta?.replacedDefaults && typeof prevMeta.replacedDefaults === 'object')
    ? prevMeta.replacedDefaults
    : {};
  const isSameList = Boolean(prevListId && targetListId && prevListId === targetListId);
  const isSwitchList = Boolean(prevListId && targetListId && prevListId !== targetListId);

  if (isSameList) {
    const { stillOwnedSet, promotedKeys } = extractCloudOwnedKeys(cur, prevMeta);
    const nextRules = [];
    const nextCloudAddedKeys = [];
    const nextSnapshots = {};
    const nextReplacedDefaults = {};
    const updatedKeys = [];
    const removedKeys = [];
    const addedKeys = [];

    for (const r of cur) {
      const matchedKey = matchKeyFromSet(r, stillOwnedSet);
      if (!matchedKey) {
        const untouchedDef = findUntouchedDefaultRule(r, defaultRuleMap);
        const inIdx = untouchedDef ? findMatchingRuleIndex(incoming, r) : -1;
        if (untouchedDef && inIdx >= 0) {
          const updatedRule = { ...incoming[inIdx] };
          const newKey = getRuleCanonicalKey(updatedRule) || getRuleCanonicalKey(r);
          const newSnap = ruleFingerprint(updatedRule);
          nextRules.push(updatedRule);
          if (newKey) {
            nextCloudAddedKeys.push(newKey);
            if (newSnap) nextSnapshots[newKey] = newSnap;
            nextReplacedDefaults[newKey] = { ...r };
            if (newSnap && !isRuleSameAsSnapshot(r, newSnap)) {
              updatedKeys.push(newKey);
            }
          }
          continue;
        }
        // Original custom local rule OR manually edited rule promoted to local -> NEVER touch!
        nextRules.push({ ...r });
        continue;
      }
      const inIdx = findMatchingRuleIndex(incoming, r);
      if (inIdx >= 0) {
        const updatedRule = { ...incoming[inIdx] };
        const newKey = getRuleCanonicalKey(updatedRule) || matchedKey;
        const newSnap = ruleFingerprint(updatedRule);
        nextRules.push(updatedRule);
        nextCloudAddedKeys.push(newKey);
        if (newSnap) nextSnapshots[newKey] = newSnap;
        if (prevReplaced[matchedKey] && typeof prevReplaced[matchedKey] === 'object') {
          nextReplacedDefaults[newKey] = { ...prevReplaced[matchedKey] };
        }
        if (newSnap && !isRuleSameAsSnapshot(r, newSnap)) {
          updatedKeys.push(newKey);
        }
      } else {
        // Key was removed from Cloud list -> surgically remove (or restore untouched default if any)!
        removedKeys.push(matchedKey);
        if (prevReplaced[matchedKey] && typeof prevReplaced[matchedKey] === 'object') {
          nextRules.push({ ...prevReplaced[matchedKey] });
        }
      }
    }

    const existingIds = new Set();
    const existingNames = new Set();
    for (const r of nextRules) {
      const info = getRuleKeyInfo(r);
      if (info.idKey) existingIds.add(info.idKey);
      if (info.nmKey) existingNames.add(info.nmKey);
    }

    for (const inRule of incoming) {
      const info = getRuleKeyInfo(inRule);
      if (!info.key) continue;
      if ((info.idKey && existingIds.has(info.idKey)) || (info.nmKey && existingNames.has(info.nmKey))) continue;
      nextRules.push({ ...inRule });
      if (info.idKey) existingIds.add(info.idKey);
      if (info.nmKey) existingNames.add(info.nmKey);
      nextCloudAddedKeys.push(info.key);
      addedKeys.push(info.key);
      const snap = ruleFingerprint(inRule);
      if (snap) nextSnapshots[info.key] = snap;
    }

    return {
      rules: nextRules,
      cloudAddedKeys: nextCloudAddedKeys,
      appliedSnapshots: nextSnapshots,
      replacedDefaults: nextReplacedDefaults,
      addedKeys,
      updatedKeys,
      removedKeys,
      promotedKeys
    };
  }

  let baseRules = cur;
  let removedKeys = [];
  let promotedKeys = [];
  if (isSwitchList) {
    const removedRes = surgicallyRemoveCloudRules(cur, prevMeta, normFn);
    baseRules = removedRes.rules;
    removedKeys = removedRes.removedKeys;
    promotedKeys = removedRes.promotedKeys;
  }

  const nextRules = baseRules.map(r => ({ ...r }));
  const existingIdIdx = new Map();
  const existingNameIdx = new Map();
  for (let i = 0; i < nextRules.length; i++) {
    const info = getRuleKeyInfo(nextRules[i]);
    if (info.idKey && !existingIdIdx.has(info.idKey)) existingIdIdx.set(info.idKey, i);
    if (info.nmKey && !existingNameIdx.has(info.nmKey)) existingNameIdx.set(info.nmKey, i);
  }

  const nextCloudAddedKeys = [];
  const nextSnapshots = {};
  const nextReplacedDefaults = {};
  const addedKeys = [];
  const updatedKeys = [];
  for (const inRule of incoming) {
    const info = getRuleKeyInfo(inRule);
    if (!info.key) continue;
    const exIdx = (info.idKey && existingIdIdx.has(info.idKey))
      ? existingIdIdx.get(info.idKey)
      : ((info.nmKey && existingNameIdx.has(info.nmKey)) ? existingNameIdx.get(info.nmKey) : -1);
    if (exIdx >= 0) {
      const existingRule = nextRules[exIdx];
      const untouchedDef = findUntouchedDefaultRule(existingRule, defaultRuleMap);
      if (!untouchedDef) continue;
      const origDefault = { ...existingRule };
      nextReplacedDefaults[info.key] = origDefault;
      nextRules[exIdx] = { ...inRule };
      nextCloudAddedKeys.push(info.key);
      const snap = ruleFingerprint(inRule);
      if (snap) {
        nextSnapshots[info.key] = snap;
        if (!isRuleSameAsSnapshot(origDefault, snap)) {
          updatedKeys.push(info.key);
        }
      }
      continue;
    }
    const newIdx = nextRules.length;
    nextRules.push({ ...inRule });
    if (info.idKey) existingIdIdx.set(info.idKey, newIdx);
    if (info.nmKey) existingNameIdx.set(info.nmKey, newIdx);
    nextCloudAddedKeys.push(info.key);
    addedKeys.push(info.key);
    const snap = ruleFingerprint(inRule);
    if (snap) nextSnapshots[info.key] = snap;
  }

  return {
    rules: nextRules,
    cloudAddedKeys: nextCloudAddedKeys,
    appliedSnapshots: nextSnapshots,
    replacedDefaults: nextReplacedDefaults,
    addedKeys,
    updatedKeys,
    removedKeys,
    promotedKeys
  };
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
  const defaultRuleMap = buildDefaultRuleMap(defaultCMarketRules);
  let syncInFlight = false;
  let lastAutoSyncEvent = null;

  function normalizeRules(rawRules) {
    const arr = Array.isArray(rawRules) ? rawRules : [];
    const normalized = arr.map((r, idx) => normalizeSingleCMarketRule(r, idx)).filter(Boolean);
    return typeof mergeCMarketRulesDedup === 'function'
      ? mergeCMarketRulesDedup([], normalized)
      : dedupNormalizedRules(normalized);
  }

  function loadMarketLists() {
    try {
      if (fs.existsSync(MARKET_LISTS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(MARKET_LISTS_FILE, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          return {
            lists: Array.isArray(parsed.lists) ? parsed.lists : [],
            assignments: (parsed.assignments && typeof parsed.assignments === 'object') ? parsed.assignments : {},
            assignmentMeta: (parsed.assignmentMeta && typeof parsed.assignmentMeta === 'object') ? parsed.assignmentMeta : {}
          };
        }
      }
    } catch (_) {}
    return { lists: [], assignments: {}, assignmentMeta: {} };
  }

  function saveMarketLists(data) {
    const out = {
      lists: Array.isArray(data?.lists) ? data.lists : [],
      assignments: (data?.assignments && typeof data.assignments === 'object') ? data.assignments : {},
      assignmentMeta: (data?.assignmentMeta && typeof data.assignmentMeta === 'object') ? data.assignmentMeta : {}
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

  function buildPublicAssignmentMeta(data) {
    const rawMeta = (data?.assignmentMeta && typeof data.assignmentMeta === 'object') ? data.assignmentMeta : {};
    const assignments = (data?.assignments && typeof data.assignments === 'object') ? data.assignments : {};
    const out = {};
    for (const [pid, listId] of Object.entries(assignments)) {
      if (!listId) continue;
      const m = rawMeta[pid];
      const keys = Array.isArray(m?.cloudAddedKeys) ? [...m.cloudAddedKeys] : [];
      out[pid] = {
        listId: String(m?.listId || listId || ''),
        cloudAddedKeys: keys,
        addedCount: keys.length,
        updatedAt: Number(m?.updatedAt) || 0
      };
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

  function buildPushJs(payload) {
    const rules = normalizeRules(payload?.rules || []);
    const listId = String(payload?.id || '');
    const listName = String(payload?.name || '');
    const updatedAt = Number(payload?.updatedAt) || 0;
    const cloudAddedKeys = Array.isArray(payload?.cloudAddedKeys) ? payload.cloudAddedKeys : [];
    return `(() => {
      const patch = {
        rules: ${JSON.stringify(rules)},
        __marketListId: ${JSON.stringify(listId)},
        __marketListName: ${JSON.stringify(listName)},
        __marketListUpdatedAt: ${updatedAt},
        __cloudAddedKeys: ${JSON.stringify(cloudAddedKeys)}
      };
      try {
        if (typeof window.__setCMarketAutoSellConfig === 'function') {
          window.__setCMarketAutoSellConfig(patch, false);
          if (window.__cmarketAutoSellConfig && typeof window.__cmarketAutoSellConfig === 'object') {
            window.__cmarketAutoSellConfig.__cloudAddedKeys = patch.__cloudAddedKeys;
            try { localStorage.setItem('pelican_nc_cmarket_autosell', JSON.stringify(window.__cmarketAutoSellConfig)); } catch (_) {}
          }
        } else {
          if (!window.__cmarketAutoSellConfig || typeof window.__cmarketAutoSellConfig !== 'object') {
            window.__cmarketAutoSellConfig = { enabled: true, rules: [] };
          }
          window.__cmarketAutoSellConfig.rules = patch.rules;
          window.__cmarketAutoSellConfig.__userClearedRules = (patch.rules.length === 0);
          window.__cmarketAutoSellConfig.__marketListId = patch.__marketListId;
          window.__cmarketAutoSellConfig.__marketListName = patch.__marketListName;
          window.__cmarketAutoSellConfig.__marketListUpdatedAt = patch.__marketListUpdatedAt;
          window.__cmarketAutoSellConfig.__cloudAddedKeys = patch.__cloudAddedKeys;
          try { localStorage.setItem('pelican_nc_cmarket_autosell', JSON.stringify(window.__cmarketAutoSellConfig)); } catch (_) {}
        }
        if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
        return { success: true, count: patch.rules.length, updatedAt: patch.__marketListUpdatedAt };
      } catch (e) {
        return { success: false, error: e && e.message ? e.message : 'apply failed' };
      }
    })()`;
  }

  async function probeLiveState(profile) {
    if (!profile || !profile.debugPort) return null;
    try {
      const r = await evalProfilePort(
        profile.debugPort,
        `(() => {
          const c = window.__cmarketAutoSellConfig;
          if (!c || !Array.isArray(c.rules)) return null;
          return {
            ready: typeof window.__setCMarketAutoSellConfig === 'function',
            id: String(c.__marketListId || ''),
            u: Number(c.__marketListUpdatedAt) || 0,
            rc: c.rules.length,
            rules: c.rules
          };
        })()`,
        4000
      );
      return (r && r.success && r.result) ? r.result : null;
    } catch (_) {
      return null;
    }
  }

  function resolveEffectivePrevMeta(data, profile) {
    const pid = profile?.id;
    const storedMeta = (pid && data?.assignmentMeta && data.assignmentMeta[pid] && typeof data.assignmentMeta[pid] === 'object')
      ? data.assignmentMeta[pid]
      : null;
    if (storedMeta) {
      return {
        listId: String(storedMeta.listId || data?.assignments?.[pid] || ''),
        cloudAddedKeys: Array.isArray(storedMeta.cloudAddedKeys) ? [...storedMeta.cloudAddedKeys] : [],
        appliedSnapshots: (storedMeta.appliedSnapshots && typeof storedMeta.appliedSnapshots === 'object') ? { ...storedMeta.appliedSnapshots } : {},
        replacedDefaults: (storedMeta.replacedDefaults && typeof storedMeta.replacedDefaults === 'object') ? { ...storedMeta.replacedDefaults } : {}
      };
    }
    const assignedId = pid ? String(data?.assignments?.[pid] || '') : '';
    const profileAdded = Array.isArray(profile?.cmarketAutoSellConfig?.__cloudAddedKeys)
      ? [...profile.cmarketAutoSellConfig.__cloudAddedKeys]
      : [];
    const profileListId = String(profile?.cmarketAutoSellConfig?.__marketListId || '');
    const effListId = assignedId || profileListId;
    if (!effListId && profileAdded.length === 0) return null;
    return {
      listId: effListId,
      cloudAddedKeys: profileAdded,
      appliedSnapshots: {},
      replacedDefaults: {}
    };
  }

  function resolveProfileBaseRules(profile, liveProbe, prevMeta) {
    const savedRules = normalizeRules(Array.isArray(profile?.cmarketAutoSellConfig?.rules) ? profile.cmarketAutoSellConfig.rules : []);
    if (!liveProbe || !Array.isArray(liveProbe.rules) || liveProbe.rules.length === 0) {
      return savedRules;
    }
    const liveRules = normalizeRules(liveProbe.rules);
    let base = liveRules.map(r => ({ ...r }));

    // If live window has never been tagged with a market list yet, preserve any saved local rules not present in live
    if (!liveProbe.id && savedRules.length > 0) {
      base = normalizeRules([...savedRules, ...base]);
    }

    // If a cloud-added rule was manually edited in saved profile while live still matches snapshot, preserve that edit
    if (prevMeta && Array.isArray(prevMeta.cloudAddedKeys) && prevMeta.appliedSnapshots) {
      for (const k of prevMeta.cloudAddedKeys) {
        const snap = prevMeta.appliedSnapshots[k];
        if (!snap) continue;
        const sIdx = findMatchingRuleIndex(savedRules, k);
        const lIdx = findMatchingRuleIndex(base, k);
        if (sIdx >= 0 && lIdx >= 0 && !isRuleSameAsSnapshot(savedRules[sIdx], snap) && isRuleSameAsSnapshot(base[lIdx], snap)) {
          base[lIdx] = { ...savedRules[sIdx] };
        }
      }
    }
    return base;
  }

  async function pushToProfile(profile, payload) {
    if (!profile || !profile.debugPort || !payload) return false;
    try {
      const r = await evalProfilePort(profile.debugPort, buildPushJs(payload), 5000);
      return Boolean(r && r.success && r.result && r.result.success);
    } catch (_) {
      return false;
    }
  }

  function writeProfileMarketConfig(profile, { rules, listId, listName, updatedAt, cloudAddedKeys }) {
    const clonedRules = JSON.parse(JSON.stringify(rules));
    const keysCopy = Array.isArray(cloudAddedKeys) ? [...cloudAddedKeys] : [];
    profile.cmarketAutoSellConfig = Object.assign({}, profile.cmarketAutoSellConfig || {}, {
      rules: clonedRules,
      __userClearedRules: clonedRules.length === 0,
      __marketListId: String(listId || ''),
      __marketListName: String(listName || ''),
      __marketListUpdatedAt: Number(updatedAt) || 0,
      __cloudAddedKeys: keysCopy
    });
    if (profile.liveState && profile.liveState.cmarketAutoSellConfig && typeof profile.liveState.cmarketAutoSellConfig === 'object') {
      profile.liveState.cmarketAutoSellConfig.rules = JSON.parse(JSON.stringify(rules));
      profile.liveState.cmarketAutoSellConfig.__marketListId = String(listId || '');
      profile.liveState.cmarketAutoSellConfig.__marketListName = String(listName || '');
      profile.liveState.cmarketAutoSellConfig.__marketListUpdatedAt = Number(updatedAt) || 0;
      profile.liveState.cmarketAutoSellConfig.__cloudAddedKeys = [...keysCopy];
    }
  }

  async function applyListToProfiles(list, targetProfileIds, opts = {}) {
    const ids = Array.isArray(targetProfileIds) ? targetProfileIds.map(x => String(x || '').trim()).filter(Boolean) : [];
    if (!list || ids.length === 0) {
      return { savedCount: 0, syncedLiveCount: 0, addedCountsByProfile: {}, removedCountsByProfile: {} };
    }
    const idSet = new Set(ids);
    const updatedAt = Number(list.updatedAt) || Date.now();
    const listForMerge = { ...list, rules: normalizeRules(list.rules || []), updatedAt };
    const preProbedById = (opts && opts.preProbedById && typeof opts.preProbedById === 'object') ? opts.preProbedById : {};

    const data = loadMarketLists();
    if (!data.assignments) data.assignments = {};
    if (!data.assignmentMeta) data.assignmentMeta = {};

    const profiles = loadProfiles();
    const matchedProfiles = profiles.filter(p => p && idSet.has(p.id));

    // Probe live rules for online profiles (unless already probed by reconcile) so in-game local rules & edits are preserved!
    const liveProbeMap = {};
    await Promise.all(matchedProfiles.map(async (p) => {
      if (Object.prototype.hasOwnProperty.call(preProbedById, p.id)) {
        liveProbeMap[p.id] = preProbedById[p.id];
      } else if (p.debugPort) {
        liveProbeMap[p.id] = await probeLiveState(p);
      }
    }));

    const liveTargets = [];
    const addedCountsByProfile = {};
    const removedCountsByProfile = {};
    let savedCount = 0;

    for (const p of matchedProfiles) {
      const prevMeta = resolveEffectivePrevMeta(data, p);
      const baseRules = resolveProfileBaseRules(p, liveProbeMap[p.id], prevMeta);
      const merged = applyAdditiveMergeToRules(baseRules, prevMeta, listForMerge, normalizeRules, defaultRuleMap);

      writeProfileMarketConfig(p, {
        rules: merged.rules,
        listId: String(listForMerge.id || ''),
        listName: String(listForMerge.name || ''),
        updatedAt,
        cloudAddedKeys: merged.cloudAddedKeys
      });

      data.assignments[p.id] = String(listForMerge.id || '');
      data.assignmentMeta[p.id] = {
        listId: String(listForMerge.id || ''),
        cloudAddedKeys: merged.cloudAddedKeys,
        appliedSnapshots: merged.appliedSnapshots,
        replacedDefaults: merged.replacedDefaults || {},
        updatedAt
      };
      addedCountsByProfile[p.id] = merged.cloudAddedKeys.length;
      if (merged.removedKeys.length > 0) removedCountsByProfile[p.id] = merged.removedKeys.length;

      savedCount++;
      if (p.debugPort) {
        liveTargets.push({
          profile: p,
          payload: {
            id: String(listForMerge.id || ''),
            name: String(listForMerge.name || ''),
            updatedAt,
            rules: merged.rules,
            cloudAddedKeys: merged.cloudAddedKeys
          }
        });
      }
    }

    if (savedCount > 0) {
      saveMarketLists(data);
      saveProfiles(profiles);
    }

    const pushResults = await Promise.all(liveTargets.map(t => pushToProfile(t.profile, t.payload)));
    const syncedLiveCount = pushResults.filter(Boolean).length;
    return { savedCount, syncedLiveCount, addedCountsByProfile, removedCountsByProfile };
  }

  async function unassignAndRemoveCloudRules(profileIds, opts = {}) {
    const ids = Array.isArray(profileIds) ? Array.from(new Set(profileIds.map(x => String(x || '').trim()).filter(Boolean))) : [];
    if (ids.length === 0) {
      return { unassignedCount: 0, savedCount: 0, syncedLiveCount: 0, removedCountsByProfile: {} };
    }
    const expectedListId = opts && opts.expectedListId ? String(opts.expectedListId).trim() : '';
    const data = loadMarketLists();
    if (!data.assignments) data.assignments = {};
    if (!data.assignmentMeta) data.assignmentMeta = {};

    const profiles = loadProfiles();
    const profileById = new Map(profiles.filter(Boolean).map(p => [p.id, p]));
    const activeIds = ids.filter(pid => {
      const assigned = String(data.assignments[pid] || data.assignmentMeta[pid]?.listId || '');
      if (expectedListId && assigned && assigned !== expectedListId) return false;
      return Boolean(assigned || data.assignmentMeta[pid] || profileById.get(pid)?.cmarketAutoSellConfig?.__marketListId);
    });
    if (activeIds.length === 0) {
      return { unassignedCount: 0, savedCount: 0, syncedLiveCount: 0, removedCountsByProfile: {} };
    }

    const liveProbeMap = {};
    await Promise.all(activeIds.map(async (pid) => {
      const p = profileById.get(pid);
      if (p && p.debugPort) {
        liveProbeMap[pid] = await probeLiveState(p);
      }
    }));

    const liveTargets = [];
    const removedCountsByProfile = {};
    let unassignedCount = 0;
    let savedCount = 0;

    for (const pid of activeIds) {
      const p = profileById.get(pid);
      const prevMeta = resolveEffectivePrevMeta(data, p || { id: pid });
      delete data.assignments[pid];
      delete data.assignmentMeta[pid];
      unassignedCount++;

      if (!p) continue;
      const baseRules = resolveProfileBaseRules(p, liveProbeMap[pid], prevMeta);
      const stripped = surgicallyRemoveCloudRules(baseRules, prevMeta, normalizeRules);
      writeProfileMarketConfig(p, {
        rules: stripped.rules,
        listId: '',
        listName: '',
        updatedAt: 0,
        cloudAddedKeys: []
      });
      removedCountsByProfile[pid] = stripped.removedKeys.length;
      savedCount++;

      if (p.debugPort) {
        liveTargets.push({
          profile: p,
          payload: {
            id: '',
            name: '',
            updatedAt: 0,
            rules: stripped.rules,
            cloudAddedKeys: []
          }
        });
      }
    }

    saveMarketLists(data);
    if (savedCount > 0) saveProfiles(profiles);

    const pushResults = await Promise.all(liveTargets.map(t => pushToProfile(t.profile, t.payload)));
    const syncedLiveCount = pushResults.filter(Boolean).length;
    return { unassignedCount, savedCount, syncedLiveCount, removedCountsByProfile };
  }

  function getAssignedProfileIds(data, listId) {
    const assignments = data?.assignments || {};
    return Object.keys(assignments).filter(pid => assignments[pid] === listId);
  }

  // Synchronous detach without deleting rules (used when user takes manual ownership in /api/profiles/:id/whitelist)
  function unassignProfiles(profileIds) {
    const ids = Array.isArray(profileIds) ? profileIds.map(x => String(x || '').trim()).filter(Boolean) : [];
    if (ids.length === 0) return 0;
    const data = loadMarketLists();
    if (!data.assignments || typeof data.assignments !== 'object') return 0;
    if (!data.assignmentMeta || typeof data.assignmentMeta !== 'object') data.assignmentMeta = {};
    let removed = 0;
    for (const pid of ids) {
      let hit = false;
      if (Object.prototype.hasOwnProperty.call(data.assignments, pid)) {
        delete data.assignments[pid];
        hit = true;
      }
      if (Object.prototype.hasOwnProperty.call(data.assignmentMeta, pid)) {
        delete data.assignmentMeta[pid];
        hit = true;
      }
      if (hit) removed++;
    }
    if (removed > 0) saveMarketLists(data);
    return removed;
  }

  function markRuleManuallyEdited(profileId, ruleOrKey) {
    const pid = String(profileId || '').trim();
    if (!pid) return false;
    const targetKey = typeof ruleOrKey === 'string'
      ? ruleOrKey.trim().toLowerCase()
      : getRuleCanonicalKey(ruleOrKey);
    if (!targetKey) return false;

    const data = loadMarketLists();
    const meta = data.assignmentMeta?.[pid];
    let changed = false;
    if (meta && Array.isArray(meta.cloudAddedKeys)) {
      const beforeLen = meta.cloudAddedKeys.length;
      meta.cloudAddedKeys = meta.cloudAddedKeys.filter(k => String(k || '').trim().toLowerCase() !== targetKey);
      if (meta.appliedSnapshots && Object.prototype.hasOwnProperty.call(meta.appliedSnapshots, targetKey)) {
        delete meta.appliedSnapshots[targetKey];
      }
      if (meta.replacedDefaults && Object.prototype.hasOwnProperty.call(meta.replacedDefaults, targetKey)) {
        delete meta.replacedDefaults[targetKey];
      }
      if (meta.cloudAddedKeys.length !== beforeLen) {
        saveMarketLists(data);
        changed = true;
      }
    }

    const profiles = loadProfiles();
    const p = profiles.find(x => x && x.id === pid);
    if (p && p.cmarketAutoSellConfig && Array.isArray(p.cmarketAutoSellConfig.__cloudAddedKeys)) {
      const nextKeys = p.cmarketAutoSellConfig.__cloudAddedKeys.filter(k => String(k || '').trim().toLowerCase() !== targetKey);
      if (nextKeys.length !== p.cmarketAutoSellConfig.__cloudAddedKeys.length) {
        p.cmarketAutoSellConfig.__cloudAddedKeys = nextKeys;
        if (p.liveState?.cmarketAutoSellConfig) {
          p.liveState.cmarketAutoSellConfig.__cloudAddedKeys = [...nextKeys];
        }
        saveProfiles(profiles);
        changed = true;
      }
    }
    return changed;
  }

  function syncManualEditsFromRules(profileId, currentRules, profileObj = null, opts = {}) {
    const pid = String(profileId || '').trim();
    if (!pid || !Array.isArray(currentRules) || currentRules.length === 0) return { promotedKeys: [] };
    const data = loadMarketLists();
    const meta = data.assignmentMeta?.[pid];
    if (!meta || !Array.isArray(meta.cloudAddedKeys) || meta.cloudAddedKeys.length === 0) {
      return { promotedKeys: [] };
    }
    const normRules = normalizeRules(currentRules);
    const { stillOwnedKeys, promotedKeys } = extractCloudOwnedKeys(normRules, meta);
    if (promotedKeys.length === 0) {
      return { promotedKeys: [] };
    }

    meta.cloudAddedKeys = stillOwnedKeys;
    if (meta.appliedSnapshots && typeof meta.appliedSnapshots === 'object') {
      for (const pk of promotedKeys) {
        delete meta.appliedSnapshots[pk];
      }
    }
    if (meta.replacedDefaults && typeof meta.replacedDefaults === 'object') {
      for (const pk of promotedKeys) {
        delete meta.replacedDefaults[pk];
      }
    }
    saveMarketLists(data);

    if (profileObj && profileObj.cmarketAutoSellConfig && typeof profileObj.cmarketAutoSellConfig === 'object') {
      profileObj.cmarketAutoSellConfig.__cloudAddedKeys = [...stillOwnedKeys];
      if (profileObj.liveState?.cmarketAutoSellConfig) {
        profileObj.liveState.cmarketAutoSellConfig.__cloudAddedKeys = [...stillOwnedKeys];
      }
    }
    if (opts.persistProfile) {
      const profiles = loadProfiles();
      const target = profiles.find(x => x && x.id === pid);
      if (target) {
        target.cmarketAutoSellConfig = Object.assign({}, target.cmarketAutoSellConfig || {}, {
          rules: JSON.parse(JSON.stringify(normRules)),
          __cloudAddedKeys: [...stillOwnedKeys]
        });
        if (target.liveState?.cmarketAutoSellConfig) {
          target.liveState.cmarketAutoSellConfig.rules = JSON.parse(JSON.stringify(normRules));
          target.liveState.cmarketAutoSellConfig.__cloudAddedKeys = [...stillOwnedKeys];
        }
        saveProfiles(profiles);
      }
    }
    return { promotedKeys };
  }

  async function pushAssignedForProfile(profile) {
    if (!profile || !profile.id || !profile.debugPort) return false;
    const data = loadMarketLists();
    const listId = data.assignments?.[profile.id];
    if (!listId) return false;
    const list = (data.lists || []).find(x => x && x.id === listId);
    if (!list) return false;
    const res = await applyListToProfiles(list, [profile.id]);
    return res.syncedLiveCount > 0;
  }

  async function reconcile() {
    const data = loadMarketLists();
    const assignments = data.assignments || {};
    const assignedKeys = Object.keys(assignments);
    if (assignedKeys.length === 0) return;

    const profiles = loadProfiles().filter(p => p && assignments[p.id]);
    for (const p of profiles) {
      const latestData = loadMarketLists();
      const listId = latestData.assignments?.[p.id];
      if (!listId) continue;
      const list = (latestData.lists || []).find(x => x && x.id === listId);
      if (!list) continue;
      const prevMeta = resolveEffectivePrevMeta(latestData, p);
      if (p.debugPort) {
        try {
          const cur = await probeLiveState(p);
          if (!cur || !cur.ready) continue;
          const wantUpdatedAt = Number(list.updatedAt) || 0;
          const wantCount = Array.isArray(list.rules) ? list.rules.length : 0;
          const needsDefaultAdopt = hasUnadoptedDefaultOverlap(cur.rules, prevMeta, list, defaultRuleMap);
          if (cur.id !== String(list.id) || cur.u !== wantUpdatedAt || (cur.rc === 0 && wantCount > 0) || needsDefaultAdopt) {
            await applyListToProfiles(list, [p.id], { preProbedById: { [p.id]: cur } });
          } else if (Array.isArray(cur.rules) && cur.rules.length > 0) {
            syncManualEditsFromRules(p.id, cur.rules, p, { persistProfile: true });
          }
        } catch (_) {}
      } else {
        try {
          const savedRules = Array.isArray(p.cmarketAutoSellConfig?.rules) ? p.cmarketAutoSellConfig.rules : [];
          if (hasUnadoptedDefaultOverlap(savedRules, prevMeta, list, defaultRuleMap)) {
            await applyListToProfiles(list, [p.id]);
          }
        } catch (_) {}
      }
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
        assignmentMeta: buildPublicAssignmentMeta(data),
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

    if (pathname === '/api/market-lists/unassign' && req.method === 'POST') {
      const payload = await readJsonBody(req, sendJSON);
      if (!payload) return true;
      const validIds = new Set(loadProfiles().map(p => p.id));
      const targetIds = Array.isArray(payload.profileIds)
        ? Array.from(new Set(payload.profileIds.map(x => String(x || '').trim()).filter(pid => validIds.has(pid))))
        : [];
      const resUn = await unassignAndRemoveCloudRules(targetIds);
      const fresh = loadMarketLists();
      sendJSON({
        success: true,
        unassignedCount: resUn.unassignedCount,
        savedCount: resUn.savedCount,
        syncedLiveCount: resUn.syncedLiveCount,
        removedCountsByProfile: resUn.removedCountsByProfile,
        assignments: fresh.assignments || {},
        assignmentMeta: buildPublicAssignmentMeta(fresh)
      });
      return true;
    }

    const unassignMatch = pathname.match(/^\/api\/market-lists\/([^/]+)\/unassign$/);
    if (unassignMatch && req.method === 'POST') {
      const id = decodeURIComponent(unassignMatch[1]);
      const payload = await readJsonBody(req, sendJSON);
      if (!payload) return true;
      const data = loadMarketLists();
      const validIds = new Set(loadProfiles().map(p => p.id));
      const requestedIds = Array.isArray(payload.profileIds) && payload.profileIds.length > 0
        ? Array.from(new Set(payload.profileIds.map(x => String(x || '').trim()).filter(pid => validIds.has(pid))))
        : getAssignedProfileIds(data, id);
      const resUn = await unassignAndRemoveCloudRules(requestedIds, { expectedListId: id });
      const fresh = loadMarketLists();
      sendJSON({
        success: true,
        listId: id,
        unassignedCount: resUn.unassignedCount,
        savedCount: resUn.savedCount,
        syncedLiveCount: resUn.syncedLiveCount,
        removedCountsByProfile: resUn.removedCountsByProfile,
        assignments: fresh.assignments || {},
        assignmentMeta: buildPublicAssignmentMeta(fresh)
      });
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
      const unassignedIds = [];
      if (mode === 'set') {
        for (const [pid, assignedId] of Object.entries(data.assignments || {})) {
          if (assignedId === id && !targetIds.includes(pid)) {
            unassignedIds.push(pid);
          }
        }
      }
      let unassignRes = { unassignedCount: 0, savedCount: 0, syncedLiveCount: 0, removedCountsByProfile: {} };
      if (unassignedIds.length > 0) {
        unassignRes = await unassignAndRemoveCloudRules(unassignedIds, { expectedListId: id });
      }
      const applyRes = await applyListToProfiles(list, targetIds);
      const fresh = loadMarketLists();
      sendJSON({
        success: true,
        listId: id,
        assignedCount: targetIds.length,
        unassignedCount: unassignRes.unassignedCount,
        savedCount: applyRes.savedCount + unassignRes.savedCount,
        syncedLiveCount: applyRes.syncedLiveCount + unassignRes.syncedLiveCount,
        addedCountsByProfile: applyRes.addedCountsByProfile,
        removedCountsByProfile: { ...unassignRes.removedCountsByProfile, ...applyRes.removedCountsByProfile },
        assignments: fresh.assignments || {},
        assignmentMeta: buildPublicAssignmentMeta(fresh)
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

      const freshData = loadMarketLists();
      const fresh = freshData.lists.find(l => l && l.id === id) || cur;
      sendJSON({
        success: true,
        list: fresh,
        assignedCount: assignedIds.length,
        syncedLiveCount: pushedInfo.syncedLiveCount,
        cloudSynced,
        cloudSyncError,
        assignments: freshData.assignments || {},
        assignmentMeta: buildPublicAssignmentMeta(freshData)
      });
      return true;
    }

    if (itemMatch && req.method === 'DELETE') {
      const id = decodeURIComponent(itemMatch[1]);
      const data = loadMarketLists();
      const exists = (data.lists || []).some(l => l && l.id === id);
      if (!exists) {
        sendJSON({ success: false, error: 'ไม่พบ List ตลาดกลางนี้' }, 404);
        return true;
      }
      const assignedIds = getAssignedProfileIds(data, id);
      let unassignRes = { unassignedCount: 0, syncedLiveCount: 0, removedCountsByProfile: {} };
      if (assignedIds.length > 0) {
        unassignRes = await unassignAndRemoveCloudRules(assignedIds, { expectedListId: id });
      }
      const nextData = loadMarketLists();
      nextData.lists = (nextData.lists || []).filter(l => l && l.id !== id);
      for (const [pid, assignedId] of Object.entries(nextData.assignments || {})) {
        if (assignedId === id) {
          delete nextData.assignments[pid];
          if (nextData.assignmentMeta) delete nextData.assignmentMeta[pid];
        }
      }
      saveMarketLists(nextData);
      sendJSON({
        success: true,
        deletedId: id,
        unassignedCount: unassignRes.unassignedCount,
        syncedLiveCount: unassignRes.syncedLiveCount,
        assignments: nextData.assignments || {},
        assignmentMeta: buildPublicAssignmentMeta(nextData)
      });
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
          assignmentMeta: buildPublicAssignmentMeta(data),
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
          const existingAssignedIds = getAssignedProfileIds(data, existing.id);
          const allAssignedIds = Array.from(new Set([...existingAssignedIds, ...extraAssign]));
          // Persist list changes before applyListToProfiles (keeping prior assignments intact so list switches surgically remove old cloudAddedKeys first!)
          saveMarketLists(data);

          let pushed = { savedCount: 0, syncedLiveCount: 0, addedCountsByProfile: {} };
          if (allAssignedIds.length > 0) {
            pushed = await applyListToProfiles(existing, allAssignedIds);
          }

          const freshAfterDl = loadMarketLists();
          sendJSON({
            success: true,
            list: { ...existing, readOnly: isReadOnlyCloudList(existing, usernameNorm) },
            cloudList: formatRemoteMarketListRow(cp, usernameNorm),
            assignedCount: allAssignedIds.length,
            syncedLiveCount: pushed.syncedLiveCount,
            addedCountsByProfile: pushed.addedCountsByProfile || {},
            assignments: freshAfterDl.assignments || {},
            assignmentMeta: buildPublicAssignmentMeta(freshAfterDl)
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
    unassignAndRemoveCloudRules,
    pushAssignedForProfile,
    unassignProfiles,
    markRuleManuallyEdited,
    syncManualEditsFromRules,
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
  isReadOnlyCloudList,
  getRuleKeyInfo,
  getRuleCanonicalKey,
  ruleFingerprint,
  isRuleSameAsSnapshot,
  buildDefaultRuleMap,
  findUntouchedDefaultRule,
  hasUnadoptedDefaultOverlap,
  applyAdditiveMergeToRules,
  surgicallyRemoveCloudRules
};
