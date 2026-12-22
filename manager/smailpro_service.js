'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');
const crypto = require('crypto');

const SMAILPRO_API_BASE = 'https://app.sonjj.com';
const CENTRAL_SQLITE_CANDIDATES = [
  'D:\\MyProject\\PMheeSuite\\PMheePlatform_Src\\artifacts\\aetheria-owner-host-private\\cutover-20261013-1715.sqlite',
  'C:\\ProgramData\\PMhee\\AetheriaApi\\owner.sqlite'
];

const NIGHTCAMP_ALLOWED_SIGNUP_DOMAINS = new Set([
  'gmail.com', 'googlemail.com',
  'hotmail.com', 'outlook.com', 'live.com',
  'hotmail.co.th', 'outlook.co.th', 'windowslive.com', 'msn.com',
  'icloud.com', 'me.com', 'mac.com'
]);

function isNightcampAllowedSignupEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  const at = clean.lastIndexOf('@');
  if (at <= 0) return false;
  return NIGHTCAMP_ALLOWED_SIGNUP_DOMAINS.has(clean.slice(at + 1));
}

function isPlusAliasEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  const at = clean.indexOf('@');
  if (at <= 0) return false;
  return clean.slice(0, at).includes('+');
}

function emailToCentralLockProfileId(email) {
  const clean = String(email || '').trim().toLowerCase();
  const hex = crypto.createHash('sha256').update('pmhee-smailpro-lock-v1|' + clean).digest('hex').slice(0, 11);
  const numStr = (BigInt('0x' + hex) % 9000000000000n + 1000000000000n).toString();
  return `profile_99${numStr}`;
}

function stripHtmlToText(html) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSixDigitOtpFromText(text, rejectedSet) {
  const clean = String(text || '');
  const matches = clean.match(/\b(\d{6})\b/g) || [];
  for (const code of matches) {
    if (rejectedSet && rejectedSet.has(code)) continue;
    // Skip obvious years like 202400..202999 if other codes exist, or CSS hex fragments
    if (/^(199\d|202\d)\d{2}$/.test(code) && matches.length > 1) continue;
    return code;
  }
  return '';
}

function buildSmailProRestorePlan(address, { addressType = '', server = '', preferredServer = '' } = {}) {
  const clean = String(address || '').trim().toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return [];
  const localPart = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  if (!localPart || !domain) return [];

  const isGmail = domain === 'gmail.com' || domain === 'googlemail.com';
  const isOutlook = /^(outlook\.|hotmail\.com|live\.com)/i.test(domain);
  const hasPlusAlias = localPart.includes('+');
  const hasDottedGmailAlias = isGmail && localPart.includes('.');

  const cleanSavedType = (addressType === 'alias' || addressType === 'real') ? addressType : '';
  let types;
  if (cleanSavedType) {
    types = [cleanSavedType, cleanSavedType === 'alias' ? 'real' : 'alias'];
  } else if (hasPlusAlias || hasDottedGmailAlias || (!isGmail && !isOutlook)) {
    types = ['alias', 'real'];
  } else {
    types = ['real', 'alias'];
  }

  const baseServers = (isGmail || isOutlook) ? ['2', '1', '3'] : ['1', '2'];
  const servers = [];
  const pushSrv = (sVal) => {
    const sv = String(sVal || '').trim();
    if ((sv === '1' || sv === '2' || sv === '3') && !servers.includes(sv)) {
      servers.push(sv);
    }
  };
  pushSrv(server);
  if (preferredServer && preferredServer !== 'auto') pushSrv(preferredServer);
  for (const bs of baseServers) pushSrv(bs);

  const plan = [];
  const seen = new Set();
  const pushEntry = (tp, srv) => {
    const k = `${tp}:${srv}`;
    if (seen.has(k) || plan.length >= 4) return;
    seen.add(k);
    plan.push({ tp, srv });
  };
  for (const srv of servers) {
    pushEntry(types[0], srv);
  }
  if (servers.length > 0) {
    pushEntry(types[1], servers[0]);
  }
  return plan;
}

function createSmailProService({
  dataDir,
  rootDir,
  loadProfiles,
  humanCheckSolver,
  getMachineName
}) {
  const settingsFile = path.join(dataDir, 'email_reg_settings.json');
  const registryFile = path.join(dataDir, 'email_accounts_registry.json');
  const txtExportFile = path.join(rootDir || path.resolve(dataDir, '..', '..'), 'รหัสทั้งหมด_smailpro.txt');

  // Active inbox tracking per profileId: { email, providerFamily, createdAtSec, key, lastPollAt, readMids: Map<mid, body>, usedOtps: Set<string> }
  const activeInboxes = new Map();
  let centralRestoredEmailsCache = new Set();
  let centralRestoredAt = 0;
  let browserModeRef = null;
  let lastLiveSessionVerifyAt = 0;
  let lastLiveSessionResult = null;
  let liveSessionVerifyPromise = null;
  let sessionDisconnectAlert = '';
  let smailproCreateRateLimitUntil = 0;
  let smailproInboxRateLimitUntil = 0;
  let smailproCreateRateLimitRawReason = '';
  let lastSmailProCreateAt = 0;
  let lastSmailProOpAt = 0;
  let smailproOpRunning = false;
  const smailproOtpQueue = [];
  const smailproCreateQueue = [];
  const otpPollInFlight = new Map(); // profileId -> Promise
  const allocateInFlight = new Map(); // profileId -> Promise (deduplicates concurrent allocations per screen)
  const failedKeyRestoreAt = new Map(); // email -> timestamp (prevents pollOtp key restore from hammering /app/create)
  let apiKeyExhausted = false;
  const createCallTimestamps = [];
  let adaptiveCreateSpacingMs = 6500;
  const MIN_SMAILPRO_OP_SPACING_MS = 500;
  const MAX_CREATES_PER_WINDOW = 8;
  const CREATE_WINDOW_MS = 65000;
  let headlessCreateBlockedUntil = 0;
  let headlessInboxBlockedUntil = 0;
  let createSequenceCursor = 0;
  let consecutiveOtpOps = 0;
  let createOpInFlight = false;

  function drainSmailProQueue() {
    if (smailproOpRunning) return;
    // Weighted fair scheduling: give OTP reads priority, but NEVER allow continuous OTP polling
    // to starve pending email creations past 2 consecutive OTP operations!
    const createCanRun = smailproCreateQueue.length > 0 && !getCreateCooldownState().coolingDown;
    let nextItem = null;
    let chosenKind = '';
    if (smailproOtpQueue.length > 0 && createCanRun && consecutiveOtpOps >= 2) {
      nextItem = smailproCreateQueue.shift();
      chosenKind = 'create';
      consecutiveOtpOps = 0;
    } else if (smailproOtpQueue.length > 0) {
      nextItem = smailproOtpQueue.shift();
      chosenKind = 'otp';
      consecutiveOtpOps++;
    } else if (smailproCreateQueue.length > 0) {
      nextItem = smailproCreateQueue.shift();
      chosenKind = 'create';
      consecutiveOtpOps = 0;
    }
    if (!nextItem) return;
    smailproOpRunning = true;
    if (chosenKind === 'create') createOpInFlight = true;
    (async () => {
      try {
        const sinceLast = Date.now() - lastSmailProOpAt;
        if (sinceLast < MIN_SMAILPRO_OP_SPACING_MS) {
          await new Promise(r => setTimeout(r, MIN_SMAILPRO_OP_SPACING_MS - sinceLast));
        }
        lastSmailProOpAt = Date.now();
        const res = await nextItem.fn();
        nextItem.resolve(res);
      } catch (err) {
        nextItem.reject(err);
      } finally {
        if (chosenKind === 'create') createOpInFlight = false;
        lastSmailProOpAt = Date.now();
        smailproOpRunning = false;
        setImmediate(drainSmailProQueue);
      }
    })();
  }

  function enqueueSmailProTask(priority, fn) {
    return new Promise((resolve, reject) => {
      const targetQ = priority === 'otp' ? smailproOtpQueue : smailproCreateQueue;
      targetQ.push({ fn, resolve, reject });
      drainSmailProQueue();
    });
  }

  function getProtectedActiveEmails() {
    const out = new Set();
    for (const ib of activeInboxes.values()) {
      const em = String(ib?.email || '').trim().toLowerCase();
      if (em && em.includes('@')) out.add(em);
    }
    try {
      const profs = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
      for (const p of profs) {
        if (!p || p.emailVerified === true) continue;
        for (const cand of [p.email, p.pendingAccountSyncEmail, p.account]) {
          const em = String(cand || '').trim().toLowerCase();
          if (em && em.includes('@')) out.add(em);
        }
      }
    } catch (_) {}
    return Array.from(out);
  }

  function markProfileEmailVerified(profileId, email = '') {
    if (profileId) activeInboxes.delete(profileId);
    const clean = String(email || '').trim().toLowerCase();
    if (clean) {
      for (const [pid, ib] of activeInboxes.entries()) {
        if (ib && String(ib.email || '').trim().toLowerCase() === clean) {
          activeInboxes.delete(pid);
        }
      }
    }
  }

  function pruneCreateTimestamps(now = Date.now()) {
    while (createCallTimestamps.length > 0 && now - createCallTimestamps[0] >= CREATE_WINDOW_MS) {
      createCallTimestamps.shift();
    }
  }

  function noteSmailProCreateCall(extraCount = 1) {
    const now = Date.now();
    pruneCreateTimestamps(now);
    const n = Math.max(1, Math.floor(Number(extraCount) || 1));
    for (let i = 0; i < n; i++) createCallTimestamps.push(now);
    lastSmailProCreateAt = now;
  }

  function parseSmailProRateLimitSec(errOrMsg) {
    const headerSec = Number(errOrMsg?.retryAfterSec || 0) || 0;
    const raw = String(errOrMsg?.message || errOrMsg || '').trim();
    const statusNum = Number(errOrMsg?.statusCode || errOrMsg?.status || 0);
    if (headerSec > 0 && (statusNum === 429 || /slow\s*down|try\s*again|too\s*many|rate\s*limit/i.test(raw))) {
      return Math.max(1, headerSec);
    }
    if (!/slow\s*down|try\s*again\s*in|too\s*many\s*(attempts|requests)|rate\s*limit/i.test(raw) && statusNum !== 429) {
      return 0;
    }
    const m = raw.match(/try\s*again\s*in\s*(\d+)\s*second/i) || raw.match(/(\d+)\s*second/i) || raw.match(/อีก\s*(\d+)\s*วินาที/);
    return m ? Math.max(1, Number(m[1])) : 30;
  }

  function buildCreateCooldownError(untilMs, isLocalPacing = false) {
    const waitMs = Math.max(1500, untilMs - Date.now());
    const remainSec = Math.max(1, Math.ceil(waitMs / 1000));
    const msg = isLocalPacing
      ? `⏳ รอคิวดึงเมล SmailPro อีก ${remainSec} วินาที (ทยอยดึงทีละจอเพื่อกันติดคูลดาวน์)`
      : `⏳ SmailPro จำกัดความถี่ชั่วคราว — พักรออัตโนมัติอีก ${remainSec} วินาที แล้วระบบจะทยอยสมัครต่อให้เอง...`;
    const err = new Error(msg);
    err.rateLimited = true;
    err.localPacing = Boolean(isLocalPacing);
    err.serverRateLimited = !isLocalPacing;
    err.retryAfterSec = remainSec;
    err.retryAfterMs = waitMs;
    return err;
  }

  function recordSmailProRateLimit(errOrMsg, { scope = 'create' } = {}) {
    if (errOrMsg?.rateLimited && errOrMsg?.retryAfterMs > 0) {
      return errOrMsg;
    }
    const sec = parseSmailProRateLimitSec(errOrMsg);
    if (sec <= 0) return null;
    const targetUntil = Date.now() + (sec + 3) * 1000;
    const raw = String(errOrMsg?.message || errOrMsg || '').trim();
    if (scope === 'create') {
      smailproCreateRateLimitUntil = Math.max(smailproCreateRateLimitUntil, targetUntil);
      smailproCreateRateLimitRawReason = raw;
      adaptiveCreateSpacingMs = Math.min(12000, adaptiveCreateSpacingMs + 2000);
      console.warn(`[SmailPro] ⏳ Server Rate Limit (/app/create): status=${errOrMsg?.statusCode || errOrMsg?.status || 429} wait=${sec}s spacing=${adaptiveCreateSpacingMs}ms raw="${raw}"`);
      return buildCreateCooldownError(smailproCreateRateLimitUntil, false);
    }
    smailproInboxRateLimitUntil = Math.max(smailproInboxRateLimitUntil, targetUntil);
    const remainSec = Math.max(1, Math.ceil((smailproInboxRateLimitUntil - Date.now()) / 1000));
    const err = new Error(`⏳ SmailPro (${scope}) ติดคูลดาวน์ชั่วคราว — รออัตโนมัติอีก ${remainSec} วินาที`);
    err.rateLimited = true;
    err.scope = scope;
    err.retryAfterSec = remainSec;
    err.retryAfterMs = Math.max(2000, smailproInboxRateLimitUntil - Date.now());
    return err;
  }

  function getCreateCooldownState() {
    const now = Date.now();
    pruneCreateTimestamps(now);
    const serverRemainMs = Math.max(0, smailproCreateRateLimitUntil - now);
    const pacingUntil = createCallTimestamps.length >= MAX_CREATES_PER_WINDOW
      ? (createCallTimestamps[0] + CREATE_WINDOW_MS)
      : 0;
    const pacingRemainMs = pacingUntil > now ? (pacingUntil - now) : 0;
    const remainMs = Math.max(serverRemainMs, pacingRemainMs);
    const nextSlotWaitMs = lastSmailProCreateAt > 0
      ? Math.max(0, (lastSmailProCreateAt + adaptiveCreateSpacingMs) - now)
      : 0;
    return {
      coolingDown: remainMs > 0,
      remainMs,
      isServerLimit: serverRemainMs > 0,
      rawReason: smailproCreateRateLimitRawReason || '',
      queueSize: smailproCreateQueue.length,
      recentCreates: createCallTimestamps.length,
      busy: Boolean(createOpInFlight || smailproCreateQueue.length > 0),
      inFlight: allocateInFlight.size,
      nextSlotWaitMs
    };
  }

  async function waitForSmailProCreateSlot({ allowShortWait = true } = {}) {
    const now = Date.now();
    pruneCreateTimestamps(now);
    if (smailproCreateRateLimitUntil > now) {
      throw buildCreateCooldownError(smailproCreateRateLimitUntil, false);
    }
    if (createCallTimestamps.length >= MAX_CREATES_PER_WINDOW) {
      const windowFreeAt = createCallTimestamps[0] + CREATE_WINDOW_MS;
      const windowWaitMs = windowFreeAt - now;
      if (windowWaitMs > 12000 || !allowShortWait) {
        throw buildCreateCooldownError(windowFreeAt, true);
      }
      if (windowWaitMs > 0) {
        await new Promise(r => setTimeout(r, windowWaitMs + 150));
      }
      if (smailproCreateRateLimitUntil > Date.now()) {
        throw buildCreateCooldownError(smailproCreateRateLimitUntil, false);
      }
      pruneCreateTimestamps(Date.now());
    }
    const elapsed = Date.now() - lastSmailProCreateAt;
    if (elapsed < adaptiveCreateSpacingMs) {
      await new Promise(r => setTimeout(r, adaptiveCreateSpacingMs - elapsed));
    }
    if (smailproCreateRateLimitUntil > Date.now()) {
      throw buildCreateCooldownError(smailproCreateRateLimitUntil, false);
    }
    noteSmailProCreateCall(1);
  }

  function setBrowserMode(bm) {
    browserModeRef = bm || null;
    if (browserModeRef && typeof browserModeRef.setSmailProSessionCallback === 'function') {
      browserModeRef.setSmailProSessionCallback(onWebSessionHarvested);
    }
  }

  function atomicWriteJson(file, data) {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmp, file);
    } catch (_) {}
  }

  function loadSettings() {
    const defaults = {
      enabled: false, // Default OFF: register normally without verifying email unless user enables this
      mode: 'builtin_outlook', // 'builtin_outlook' | 'smailpro'
      smailproAuthMode: 'web', // 'web' (SmailPro Web Premium Session/Cookies — no API credit) | 'api_key' | 'auto'
      smailproApiKey: '',
      smailproProvider: 'auto', // 'auto' | 'gmail' | 'outlook' | 'temp_email'
      smailproAddressType: 'real', // 'real' | 'alias'
      smailproServer: 'auto', // 'auto' | '1' | '2' | '3'
      smailproWebCookie: '',
      smailproWebCsrf: '',
      smailproWebUserAgent: '',
      smailproWebLoggedIn: false,
      smailproWebIsPremium: false,
      smailproWebUserText: '',
      smailproWebCheckedAt: 0,
      outlookProxyEnabled: false,
      outlookProxyHost: 'gw.dataimpulse.com',
      outlookProxyPort: 823,
      outlookProxyUser: '',
      outlookProxyPass: '',
      outlookProxyCountry: 'th',
      updatedAt: 0
    };
    try {
      if (fs.existsSync(settingsFile)) {
        const raw = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
        return {
          enabled: Boolean(raw?.enabled),
          mode: raw?.mode === 'smailpro' ? 'smailpro' : 'builtin_outlook',
          smailproAuthMode: ['web', 'api_key', 'auto'].includes(raw?.smailproAuthMode)
            ? raw.smailproAuthMode
            : 'web',
          smailproApiKey: String(raw?.smailproApiKey || '').trim(),
          smailproProvider: ['auto', 'gmail', 'outlook', 'temp_email'].includes(raw?.smailproProvider)
            ? raw.smailproProvider
            : 'auto',
          smailproAddressType: raw?.smailproAddressType === 'alias' ? 'alias' : 'real',
          smailproServer: ['auto', '1', '2', '3'].includes(String(raw?.smailproServer || ''))
            ? String(raw.smailproServer)
            : 'auto',
          smailproWebCookie: String(raw?.smailproWebCookie || '').trim(),
          smailproWebCsrf: String(raw?.smailproWebCsrf || '').trim(),
          smailproWebUserAgent: String(raw?.smailproWebUserAgent || '').trim(),
          smailproWebLoggedIn: Boolean(raw?.smailproWebLoggedIn),
          smailproWebIsPremium: Boolean(raw?.smailproWebIsPremium),
          smailproWebUserText: String(raw?.smailproWebUserText || '').trim(),
          smailproWebCheckedAt: Number(raw?.smailproWebCheckedAt) || 0,
          outlookProxyEnabled: raw?.outlookProxyEnabled !== false,
          outlookProxyHost: String(raw?.outlookProxyHost !== undefined ? raw.outlookProxyHost : defaults.outlookProxyHost).trim(),
          outlookProxyPort: Number(raw?.outlookProxyPort) || defaults.outlookProxyPort,
          outlookProxyUser: String(raw?.outlookProxyUser !== undefined ? raw.outlookProxyUser : defaults.outlookProxyUser).trim(),
          outlookProxyPass: String(raw?.outlookProxyPass !== undefined ? raw.outlookProxyPass : defaults.outlookProxyPass).trim(),
          outlookProxyCountry: String(raw?.outlookProxyCountry !== undefined ? raw.outlookProxyCountry : defaults.outlookProxyCountry).trim().toLowerCase(),
          updatedAt: Number(raw?.updatedAt) || 0
        };
      }
    } catch (_) {}
    return defaults;
  }

  function saveSettings(patch = {}) {
    const cur = loadSettings();
    const next = {
      enabled: patch.enabled !== undefined
        ? Boolean(patch.enabled)
        : cur.enabled,
      mode: patch.mode !== undefined
        ? (patch.mode === 'smailpro' ? 'smailpro' : 'builtin_outlook')
        : cur.mode,
      smailproAuthMode: patch.smailproAuthMode !== undefined
        ? (['web', 'api_key', 'auto'].includes(patch.smailproAuthMode) ? patch.smailproAuthMode : cur.smailproAuthMode)
        : cur.smailproAuthMode,
      smailproApiKey: patch.smailproApiKey !== undefined
        ? String(patch.smailproApiKey || '').trim()
        : cur.smailproApiKey,
      smailproProvider: patch.smailproProvider !== undefined
        ? (['auto', 'gmail', 'outlook', 'temp_email'].includes(patch.smailproProvider) ? patch.smailproProvider : cur.smailproProvider)
        : cur.smailproProvider,
      smailproAddressType: patch.smailproAddressType !== undefined
        ? (patch.smailproAddressType === 'alias' ? 'alias' : 'real')
        : cur.smailproAddressType,
      smailproServer: patch.smailproServer !== undefined
        ? (['auto', '1', '2', '3'].includes(String(patch.smailproServer)) ? String(patch.smailproServer) : cur.smailproServer)
        : cur.smailproServer,
      smailproWebCookie: patch.smailproWebCookie !== undefined
        ? String(patch.smailproWebCookie || '').trim()
        : cur.smailproWebCookie,
      smailproWebCsrf: patch.smailproWebCsrf !== undefined
        ? String(patch.smailproWebCsrf || '').trim()
        : cur.smailproWebCsrf,
      smailproWebUserAgent: patch.smailproWebUserAgent !== undefined
        ? String(patch.smailproWebUserAgent || '').trim()
        : cur.smailproWebUserAgent,
      smailproWebLoggedIn: patch.smailproWebLoggedIn !== undefined
        ? Boolean(patch.smailproWebLoggedIn)
        : cur.smailproWebLoggedIn,
      smailproWebIsPremium: patch.smailproWebIsPremium !== undefined
        ? Boolean(patch.smailproWebIsPremium)
        : cur.smailproWebIsPremium,
      smailproWebUserText: patch.smailproWebUserText !== undefined
        ? String(patch.smailproWebUserText || '').trim()
        : cur.smailproWebUserText,
      smailproWebCheckedAt: patch.smailproWebCheckedAt !== undefined
        ? (Number(patch.smailproWebCheckedAt) || Date.now())
        : cur.smailproWebCheckedAt,
      outlookProxyEnabled: patch.outlookProxyEnabled !== undefined
        ? Boolean(patch.outlookProxyEnabled)
        : cur.outlookProxyEnabled,
      outlookProxyHost: patch.outlookProxyHost !== undefined
        ? String(patch.outlookProxyHost || '').trim()
        : cur.outlookProxyHost,
      outlookProxyPort: patch.outlookProxyPort !== undefined
        ? (Number(patch.outlookProxyPort) || 823)
        : cur.outlookProxyPort,
      outlookProxyUser: patch.outlookProxyUser !== undefined
        ? String(patch.outlookProxyUser || '').trim()
        : cur.outlookProxyUser,
      outlookProxyPass: patch.outlookProxyPass !== undefined
        ? String(patch.outlookProxyPass || '').trim()
        : cur.outlookProxyPass,
      outlookProxyCountry: patch.outlookProxyCountry !== undefined
        ? String(patch.outlookProxyCountry || 'th').trim().toLowerCase()
        : cur.outlookProxyCountry,
      updatedAt: Date.now()
    };
    atomicWriteJson(settingsFile, next);
    return next;
  }

  function onWebSessionHarvested(snapshot = {}) {
    if (!snapshot || typeof snapshot !== 'object') return;
    const cur = loadSettings();
    const patch = {
      smailproWebCheckedAt: Date.now()
    };
    const incomingCookie = String(snapshot.cookieHeader || '').trim();
    const existingCookie = String(cur.smailproWebCookie || '').trim();
    const existingHasRemember = /remember_web_/i.test(existingCookie);
    const incomingHasRemember = /remember_web_/i.test(incomingCookie);
    // NEVER overwrite a stored persistent login cookie (`remember_web_*`) with an unauthenticated Guest cookie!
    if (incomingCookie && (snapshot.isLoggedIn || incomingHasRemember || !existingHasRemember)) {
      patch.smailproWebCookie = incomingCookie;
    }
    if (snapshot.csrfToken) patch.smailproWebCsrf = String(snapshot.csrfToken).trim();
    if (snapshot.userAgent) patch.smailproWebUserAgent = String(snapshot.userAgent).trim();
    if (snapshot.host === 'smailpro.com') {
      if (snapshot.userText) patch.smailproWebUserText = String(snapshot.userText).trim();
      if (snapshot.isLoggedIn) {
        patch.smailproWebLoggedIn = true;
        patch.smailproWebIsPremium = Boolean(snapshot.isPremium);
        patch.mode = 'smailpro';
        patch.smailproAuthMode = 'web';
        sessionDisconnectAlert = '';
        lastLiveSessionVerifyAt = Date.now();
        lastLiveSessionResult = {
          ok: true,
          isLoggedIn: true,
          isPremium: Boolean(snapshot.isPremium),
          sessionExpired: false,
          error: ''
        };
      } else if (snapshot.explicitlyLoggedOut && !existingHasRemember) {
        patch.smailproWebLoggedIn = false;
        patch.smailproWebIsPremium = false;
      }
    }
    saveSettings(patch);
    if (Array.isArray(snapshot.historyItems) && snapshot.historyItems.length > 0) {
      mergeSmailProHistoryItems(snapshot.historyItems, { markAsUsed: false });
    }
  }

  function getMode() {
    const s = loadSettings();
    if (s.mode === 'smailpro') return 'smailpro';
    return 'builtin_outlook';
  }

  function loadRegistry() {
    try {
      if (fs.existsSync(registryFile)) {
        const raw = JSON.parse(fs.readFileSync(registryFile, 'utf8'));
        return {
          usedEmails: Array.isArray(raw?.usedEmails) ? raw.usedEmails : [],
          accounts: Array.isArray(raw?.accounts) ? raw.accounts : [],
          inboxKeys: (raw?.inboxKeys && typeof raw.inboxKeys === 'object' && !Array.isArray(raw.inboxKeys))
            ? raw.inboxKeys
            : {}
        };
      }
    } catch (_) {}
    return { usedEmails: [], accounts: [], inboxKeys: {} };
  }

  function saveRegistry(reg) {
    const usedSet = new Set(
      (Array.isArray(reg?.usedEmails) ? reg.usedEmails : [])
        .map(e => String(e || '').trim().toLowerCase())
        .filter(Boolean)
    );
    const accounts = Array.isArray(reg?.accounts) ? reg.accounts : [];
    for (const acc of accounts) {
      const em = String(acc?.email || acc?.username || '').trim().toLowerCase();
      if (em) usedSet.add(em);
    }
    const inboxKeys = (reg?.inboxKeys && typeof reg.inboxKeys === 'object' && !Array.isArray(reg.inboxKeys))
      ? reg.inboxKeys
      : {};
    const clean = {
      usedEmails: Array.from(usedSet),
      accounts: accounts.slice(0, 5000),
      inboxKeys
    };
    atomicWriteJson(registryFile, clean);
    writeTxtExport(clean.accounts);
    return clean;
  }

  function saveEmailInboxKey(email, { timestamp, key, addressType, server } = {}) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return;
    const reg = loadRegistry();
    const prev = (reg.inboxKeys && reg.inboxKeys[clean]) || {};
    const finalKey = String(key || prev.key || '').trim();
    const cleanType = (addressType === 'alias' || addressType === 'real') ? addressType : (prev.addressType || '');
    const cleanServer = (server && String(server) !== 'auto') ? String(server).trim() : (prev.server || '');
    if (!finalKey && !cleanType && !cleanServer) return;
    reg.inboxKeys[clean] = {
      timestamp: Number(timestamp) || Number(prev.timestamp) || Math.floor(Date.now() / 1000),
      key: finalKey,
      ...(cleanType ? { addressType: cleanType } : {}),
      ...(cleanServer ? { server: cleanServer } : {}),
      ...(prev.fromHistory ? { fromHistory: true } : {}),
      updatedAt: Date.now()
    };
    saveRegistry(reg);
  }

  function getEmailInboxKey(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return null;
    const reg = loadRegistry();
    return reg.inboxKeys[clean] || null;
  }

  function isKnownManagedEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean || !clean.includes('@')) return false;
    const reg = loadRegistry();
    if (reg.inboxKeys && reg.inboxKeys[clean]) return true;
    for (const ib of activeInboxes.values()) {
      if (ib && String(ib.email || '').trim().toLowerCase() === clean) return true;
    }
    if (reg.accounts.some(a => String(a?.email || a?.username || '').trim().toLowerCase() === clean && /^smailpro/i.test(String(a?.provider || '')))) {
      return true;
    }
    if (getMode() === 'smailpro') {
      // In SmailPro mode, an email without an inboxKey/activeInbox/smailpro-provider (e.g. a legacy @gmail.com registered before SmailPro was enabled)
      // cannot receive OTPs via SmailPro and must be replaced with a real SmailPro inbox!
      return false;
    }
    if (!/@(outlook|hotmail|live)\.com$/i.test(clean)) return false;
    if (reg.usedEmails.some(e => String(e || '').trim().toLowerCase() === clean)) return true;
    if (reg.accounts.some(a => String(a?.email || a?.username || '').trim().toLowerCase() === clean)) return true;
    return false;
  }

  function mergeSmailProHistoryItems(items = [], { markAsUsed = false } = {}) {
    if (!Array.isArray(items) || items.length === 0) return 0;
    const reg = loadRegistry();
    let changed = false;
    const usedSet = new Set(reg.usedEmails.map(e => String(e || '').trim().toLowerCase()));
    let mergedCount = 0;
    for (const item of items) {
      const addr = String(item?.address || item?.email || item || '').trim().toLowerCase();
      if (!addr || !addr.includes('@')) continue;
      mergedCount++;
      if (markAsUsed && !usedSet.has(addr)) {
        usedSet.add(addr);
        reg.usedEmails.push(addr);
        changed = true;
      }
      const key = String(item?.key || '').trim();
      const ts = Number(item?.timestamp || item?.created_at) || 0;
      const addrType = String(item?.type || item?.addressType || '').trim();
      const addrServer = String(item?.server || '').trim();
      const prev = reg.inboxKeys[addr];
      const nextType = (addrType === 'alias' || addrType === 'real') ? addrType : (prev?.addressType || '');
      const nextServer = (addrServer && addrServer !== 'auto') ? addrServer : (prev?.server || '');
      if (
        !prev ||
        (key && prev.key !== key) ||
        (ts && !prev.timestamp) ||
        (nextType && prev.addressType !== nextType) ||
        (nextServer && prev.server !== nextServer)
      ) {
        reg.inboxKeys[addr] = {
          timestamp: ts || (prev && prev.timestamp) || Math.floor(Date.now() / 1000),
          key: key || (prev && prev.key) || '',
          ...(nextType ? { addressType: nextType } : {}),
          ...(nextServer ? { server: nextServer } : {}),
          fromHistory: true,
          updatedAt: Date.now()
        };
        changed = true;
      }
    }
    if (changed) saveRegistry(reg);
    return mergedCount;
  }

  function maskNightcampEmail(email) {
    const e = String(email || '').trim().toLowerCase();
    const at = e.lastIndexOf('@');
    if (at <= 0) return '';
    const name = [...e.slice(0, at)];
    return name.slice(0, name.length <= 2 ? 1 : 2).join('') + '•••' + e.slice(at);
  }

  let lastCloudHistorySyncAt = 0;
  async function syncSmailProCloudHistory(force = false) {
    const s = loadSettings();
    if (s.mode !== 'smailpro') return { ok: false, skipped: true };
    const sessionCheck = await verifySmailProWebSessionLive({ force: Boolean(force), allowTabRefresh: Boolean(force) });
    if (!sessionCheck.ok) {
      return { ok: false, sessionExpired: true, error: sessionCheck.error };
    }
    if (!force && Date.now() - lastCloudHistorySyncAt < 25000) return { ok: true, cached: true };
    lastCloudHistorySyncAt = Date.now();
    const sLatest = loadSettings();
    let mergedFromNode = 0;
    if (sLatest.smailproWebLoggedIn && sLatest.smailproWebCookie) {
      try {
        const res = await nodeSmailProWebRequest('/app/history', { method: 'GET', timeoutMs: 5000 });
        const nodeItems = Array.isArray(res?.items)
          ? res.items
          : (Array.isArray(res?.data) ? res.data : (Array.isArray(res?.emails) ? res.emails : []));
        if (nodeItems.length > 0) {
          mergedFromNode = mergeSmailProHistoryItems(nodeItems);
        }
      } catch (_) {}
    }
    if ((force || mergedFromNode === 0) && browserModeRef && typeof browserModeRef.smailproWebAction === 'function') {
      let mergedFromBrowser = 0;
      try {
        const snap = await browserModeRef.smailproWebAction({ action: 'web-cloud-history' });
        const histItems = Array.isArray(snap?.items) ? snap.items : (Array.isArray(snap?.historyItems) ? snap.historyItems : []);
        if (histItems.length > 0) {
          mergedFromBrowser = mergeSmailProHistoryItems(histItems);
        }
      } catch (_) {}
      if (mergedFromBrowser === 0) {
        try {
          const snap = await browserModeRef.smailproWebAction({ action: 'check-session', ensureTab: Boolean(force) });
          const histItems = Array.isArray(snap?.historyItems) ? snap.historyItems : [];
          if (histItems.length > 0) {
            mergeSmailProHistoryItems(histItems);
          }
        } catch (_) {}
      }
    }
    return { ok: true, sessionExpired: false };
  }

  async function findEmailByMaskOrHistory(maskedEmail, profileId = '', { forceSync = false, requireManaged = false } = {}) {
    const s = loadSettings();
    const target = String(maskedEmail || '').trim().toLowerCase().replace(/\*\*\*/g, '•••');
    if (!target || !target.includes('@')) return '';
    const isMasked = target.includes('•') || target.includes('*');

    if (!isMasked && !requireManaged) {
      return target;
    }

    if (s.mode === 'smailpro') {
      await syncSmailProCloudHistory(Boolean(forceSync)).catch(() => {});
    }

    const collectManagedCandidates = () => {
      const reg = loadRegistry();
      const candidates = [];
      const seen = new Set();
      const pushCand = (em) => {
        const clean = String(em || '').trim().toLowerCase();
        if (!clean || !clean.includes('@') || seen.has(clean)) return;
        if (requireManaged && s.mode === 'smailpro' && !(reg.inboxKeys && reg.inboxKeys[clean])) return;
        seen.add(clean);
        candidates.push(clean);
      };
      const keyEntries = Object.entries(reg.inboxKeys || {}).sort((a, b) => (Number(b[1]?.updatedAt) || 0) - (Number(a[1]?.updatedAt) || 0));
      for (const [em] of keyEntries) pushCand(em);
      for (const ib of activeInboxes.values()) {
        if (ib && ib.email) pushCand(ib.email);
      }
      if (!requireManaged || s.mode !== 'smailpro') {
        if (profileId) {
          for (const a of reg.accounts) {
            if (a && a.profileId === profileId) pushCand(a.email || a.username);
          }
        }
        for (const a of reg.accounts) {
          pushCand(a?.email || a?.username);
        }
        for (let i = reg.usedEmails.length - 1; i >= 0; i--) {
          pushCand(reg.usedEmails[i]);
        }
      }
      const { accounts: centralAccs } = readOwnerCentralDbAccounts();
      for (const a of centralAccs) pushCand(a?.email || a?.username);
      for (const em of centralRestoredEmailsCache) pushCand(em);
      return candidates;
    };

    const matchTarget = (list) => {
      for (const cand of list) {
        if (!isMasked) {
          if (cand === target) return cand;
        } else if (maskNightcampEmail(cand) === target) {
          return cand;
        }
      }
      return '';
    };

    let found = matchTarget(collectManagedCandidates());
    if (!found && s.mode === 'smailpro' && !forceSync) {
      await syncSmailProCloudHistory(true).catch(() => {});
      found = matchTarget(collectManagedCandidates());
    }
    return found;
  }

  const centralRestoredPasswords = new Map();

  function writeTxtExport(accountsList) {
    try {
      const all = mergeWithOwnerCentralDbAccounts(accountsList || []);
      const lines = [
        '# ==========================================================================',
        '# Nightcamp Registered Email & SmailPro Accounts (ID | Password | Email)',
        `# อัปเดตล่าสุด: ${new Date().toLocaleString('th-TH')}`,
        '# รูปแบบ: ID | Password | Email | ระบบเมล | ชื่อตัวละคร | เครื่อง | เวลา',
        '# =========================================================================='
      ];
      for (const a of all) {
        if (!a || (!a.username && !a.email)) continue;
        const id = String(a.username || a.email || '').trim();
        const pass = String(a.password || '').trim();
        const prevList = Array.isArray(a.previousPasswords)
          ? a.previousPasswords.map(x => String(x || '').trim()).filter(x => x && x !== pass)
          : [];
        const passDisplay = prevList.length > 0 ? `${pass} (รหัสเดิม: ${prevList.join(', ')})` : pass;
        const email = String(a.email || a.username || '').trim();
        const prov = String(a.provider || 'smailpro').trim();
        const ch = String(a.charName || '-').trim();
        const mach = String(a.machineName || '-').trim();
        const dt = a.updatedAt ? new Date(a.updatedAt).toLocaleString('th-TH') : '-';
        lines.push(`${id} | ${passDisplay} | ${email} | ${prov} | ${ch} | ${mach} | ${dt}`);
      }
      fs.writeFileSync(txtExportFile, lines.join('\r\n') + '\r\n', 'utf8');
    } catch (_) {}
  }

  // Read-only scan of the Central Server SQLite DB when running on the owner's machine
  function readOwnerCentralDbAccounts() {
    const out = [];
    const usedSet = new Set();
    let dbFile = null;
    for (const cand of CENTRAL_SQLITE_CANDIDATES) {
      if (fs.existsSync(cand)) {
        dbFile = cand;
        break;
      }
    }
    if (!dbFile) return { accounts: out, usedEmails: usedSet };
    try {
      const { DatabaseSync } = require('node:sqlite');
      const db = new DatabaseSync(dbFile, { readOnly: true });
      try {
        const rows = db.prepare(`
          SELECT profile_id AS profileId, profile_name AS profileName, machine_name AS machineName,
                 character_name AS charName, username, password, server_id AS serverName,
                 profile_json AS profileJson, updated_ms AS updatedAt
          FROM pmheenc_profile_backups
          WHERE username IS NOT NULL AND trim(username) <> ''
          ORDER BY updated_ms DESC
          LIMIT 5000
        `).all();
        for (const r of rows || []) {
          const uname = String(r.username || '').trim();
          if (!uname) continue;
          const uLow = uname.toLowerCase();
          usedSet.add(uLow);
          let meta = {};
          try { meta = JSON.parse(r.profileJson || '{}'); } catch (_) {}
          const isSmailLock = /^profile_99\d{13}$/.test(String(r.profileId || ''));
          const prov = String(meta.emailProvider || (isSmailLock ? 'smailpro' : (uLow.endsWith('@outlook.com') ? 'outlook' : 'nightcamp')));
          if (isSmailLock || meta.emailProvider || /@(gmail|outlook|hotmail|live)\./i.test(uname)) {
            out.push({
              id: uname,
              username: uname,
              password: String(r.password || ''),
              email: String(meta.smailproEmail || uname),
              provider: prov,
              charName: String(r.charName || meta.lastCharName || ''),
              serverName: String(r.serverName || meta.server || ''),
              profileId: String(meta.sourceProfileId || r.profileId || ''),
              profileName: String(r.profileName || ''),
              machineName: String(r.machineName || ''),
              status: r.password ? 'registered' : 'claimed',
              updatedAt: Number(r.updatedAt) || 0,
              fromCentralDb: true
            });
          }
        }
      } finally {
        try { db.close(); } catch (_) {}
      }
    } catch (_) {}
    return { accounts: out, usedEmails: usedSet };
  }

  function mergeWithOwnerCentralDbAccounts(localAccounts) {
    const map = new Map();
    for (const a of (localAccounts || [])) {
      const key = String(a?.email || a?.username || '').trim().toLowerCase();
      if (!key) continue;
      map.set(key, { ...a });
    }
    const { accounts: centralList } = readOwnerCentralDbAccounts();
    for (const c of centralList) {
      const key = String(c?.email || c?.username || '').trim().toLowerCase();
      if (!key) continue;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, c);
      } else {
        if (!existing.password && c.password) existing.password = c.password;
        if (!existing.charName && c.charName) existing.charName = c.charName;
        if (!existing.machineName && c.machineName) existing.machineName = c.machineName;
        if ((c.updatedAt || 0) > (existing.updatedAt || 0)) existing.updatedAt = c.updatedAt;
      }
    }
    return Array.from(map.values()).sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0));
  }

  function findKnownPasswordForEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return '';
    const reg = loadRegistry();
    for (const a of reg.accounts) {
      const em = String(a?.email || a?.username || '').trim().toLowerCase();
      if (em === clean && a?.password && String(a.password).trim()) {
        return String(a.password).trim();
      }
    }
    if (centralRestoredPasswords.has(clean)) {
      return centralRestoredPasswords.get(clean) || '';
    }
    const { accounts: centralList } = readOwnerCentralDbAccounts();
    for (const c of centralList) {
      const em = String(c?.email || c?.username || '').trim().toLowerCase();
      if (em === clean && c?.password && String(c.password).trim()) {
        return String(c.password).trim();
      }
    }
    return '';
  }

  function buildPreExistingUsedEmailSet(extraSet) {
    const out = new Set();
    if (extraSet) {
      for (const e of extraSet) {
        const cl = String(e || '').trim().toLowerCase();
        if (cl) out.add(cl);
      }
    }
    const reg = loadRegistry();
    for (const e of reg.usedEmails) {
      const cl = String(e || '').trim().toLowerCase();
      if (cl) out.add(cl);
    }
    for (const a of reg.accounts) {
      const cl = String(a?.email || a?.username || '').trim().toLowerCase();
      if (cl) out.add(cl);
    }
    try {
      const profiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
      for (const p of profiles) {
        const cl = String(p?.account || '').trim().toLowerCase();
        if (cl) out.add(cl);
      }
    } catch (_) {}
    const { usedEmails: centralDbUsed } = readOwnerCentralDbAccounts();
    for (const cl of centralDbUsed) out.add(cl);
    for (const cl of centralRestoredEmailsCache) out.add(cl);
    return out;
  }

  function isEmailUsedLocally(email, extraSet) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) return true;
    if (extraSet && extraSet.has(clean)) return true;
    const reg = loadRegistry();
    if (reg.usedEmails.some(e => String(e || '').trim().toLowerCase() === clean)) return true;
    if (reg.accounts.some(a => String(a?.email || a?.username || '').trim().toLowerCase() === clean)) return true;
    try {
      const profiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
      if (profiles.some(p => String(p?.account || '').trim().toLowerCase() === clean)) return true;
    } catch (_) {}
    const { usedEmails: centralDbUsed } = readOwnerCentralDbAccounts();
    if (centralDbUsed.has(clean)) return true;
    if (centralRestoredEmailsCache.has(clean)) return true;
    return false;
  }

  async function refreshCentralAccountEmailsIfNeeded() {
    if (!humanCheckSolver || typeof humanCheckSolver.serviceRequest !== 'function') return;
    if (Date.now() - centralRestoredAt < 45000 && centralRestoredEmailsCache.size > 0) return;
    centralRestoredAt = Date.now();
    try {
      const res = await humanCheckSolver.serviceRequest('/v1/aetheria/pmheenc/machine/profile-restore', {
        includeDeleted: true
      });
      if (res && Array.isArray(res.profiles)) {
        for (const p of res.profiles) {
          const u = String(p?.username || p?.account || p?.profile?.smailproEmail || '').trim().toLowerCase();
          if (u) {
            centralRestoredEmailsCache.add(u);
            const pwVal = String(p?.password || '').trim();
            if (pwVal && !centralRestoredPasswords.has(u)) {
              centralRestoredPasswords.set(u, pwVal);
            }
          }
        }
      }
    } catch (_) {}
  }

  // Atomically claim & deduplicate an email on the Central Server (`https://api.noggunsshop.xyz`)
  // Uses deterministic `profile_99<13_digits>` lock ID so `pmheenc_profile_backups` rejects any email already claimed by another user (`foreignSkipped > 0`).
  async function claimAndSyncEmailOnCentral({
    email,
    password = '',
    provider = 'smailpro',
    profileId = '',
    profileName = '',
    charName = '',
    serverName = '',
    status = 'claimed'
  }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail) return { duplicate: true };
    if (!humanCheckSolver || typeof humanCheckSolver.serviceRequest !== 'function') {
      return { duplicate: false, offline: true };
    }
    try {
      await refreshCentralAccountEmailsIfNeeded();
      if (status === 'claimed' && centralRestoredEmailsCache.has(cleanEmail)) {
        return { duplicate: true, reason: 'already_in_account_cloud' };
      }
      const existingKnownPw = findKnownPasswordForEmail(cleanEmail);
      if (status === 'claimed' && existingKnownPw) {
        return { duplicate: true, reason: 'already_has_saved_password' };
      }
      const safePassword = (existingKnownPw && status !== 'registered')
        ? existingKnownPw
        : String(existingKnownPw || password || '');
      const lockId = emailToCentralLockProfileId(cleanEmail);
      const machineName = (typeof getMachineName === 'function' ? getMachineName() : '') || require('os').hostname();
      const hcSettings = (typeof humanCheckSolver?.loadSettings === 'function' ? humanCheckSolver.loadSettings() : null) || {};
      const hwidCode = String(hcSettings.hwidCode || '').trim();
      const res = await humanCheckSolver.serviceRequest('/v1/aetheria/pmheenc/machine/profile-backup', {
        machineId: (hwidCode && hwidCode !== 'UNKNOWN') ? hwidCode : machineName,
        machineName,
        ...(hwidCode && hwidCode !== 'UNKNOWN' ? { hwidCode } : {}),
        profiles: [
          {
            id: lockId,
            name: `[SmailPro] ${cleanEmail}`,
            username: cleanEmail,
            account: cleanEmail,
            password: safePassword,
            characterName: String(charName || (status === 'registered' ? 'Registered' : 'Claimed')),
            server: String(serverName || 'nightcamp-main'),
            profile: {
              id: lockId,
              name: `[SmailPro] ${cleanEmail}`,
              account: cleanEmail,
              username: cleanEmail,
              smailproEmail: cleanEmail,
              emailProvider: provider,
              sourceProfileId: profileId,
              sourceProfileName: profileName,
              machineName,
              status,
              updatedAt: Date.now()
            }
          }
        ],
        deletedProfileIds: []
      });
      if (res && (Number(res.foreignSkipped) > 0 || (res.foreignProfilesDetected && Number(res.saved) === 0))) {
        centralRestoredEmailsCache.add(cleanEmail);
        return { duplicate: true, reason: 'claimed_by_other_user_on_central' };
      }
      centralRestoredEmailsCache.add(cleanEmail);
      if (safePassword && !centralRestoredPasswords.has(cleanEmail)) {
        centralRestoredPasswords.set(cleanEmail, safePassword);
      }
      return { duplicate: false, synced: true };
    } catch (_) {
      return { duplicate: false, offline: true };
    }
  }

  function recordAccountLocally({
    profileId = '',
    profileName = '',
    username = '',
    password = '',
    email = '',
    provider = 'smailpro',
    charName = '',
    serverName = '',
    status = 'registered',
    forceOverwritePassword = false
  }) {
    const cleanEmail = String(email || username || '').trim().toLowerCase();
    const cleanUser = String(username || email || '').trim();
    if (!cleanEmail && !cleanUser) return null;
    const machineName = (typeof getMachineName === 'function' ? getMachineName() : '') || require('os').hostname();
    const reg = loadRegistry();
    if (!reg.usedEmails.includes(cleanEmail)) {
      reg.usedEmails.push(cleanEmail);
    }
    const now = Date.now();
    const idx = reg.accounts.findIndex(a => String(a?.email || a?.username || '').trim().toLowerCase() === cleanEmail);
    const prevEntry = idx >= 0 ? reg.accounts[idx] : null;
    const existingPass = String(prevEntry?.password || '').trim();
    const incomingPass = String(password || '').trim();
    const prevHistory = Array.isArray(prevEntry?.previousPasswords)
      ? [...prevEntry.previousPasswords]
      : [];

    // CRITICAL: Never allow a new auto-register candidate password to overwrite an existing saved password for the same email!
    let resolvedPassword = existingPass || incomingPass;
    if (existingPass && incomingPass && existingPass !== incomingPass) {
      if (forceOverwritePassword) {
        if (!prevHistory.includes(existingPass)) prevHistory.push(existingPass);
        resolvedPassword = incomingPass;
      } else {
        // Keep the original registered password intact and archive the newer candidate in previousPasswords
        if (status === 'registered' && !prevHistory.includes(incomingPass)) {
          prevHistory.push(incomingPass);
        }
        resolvedPassword = existingPass;
      }
    }

    const entry = {
      id: cleanUser,
      username: cleanUser,
      password: resolvedPassword,
      ...(prevHistory.length > 0 ? { previousPasswords: prevHistory } : {}),
      email: cleanEmail,
      provider: String(provider || (prevEntry ? prevEntry.provider : 'smailpro')),
      profileId: String((existingPass && prevEntry?.profileId && !forceOverwritePassword) ? prevEntry.profileId : (profileId || (prevEntry ? prevEntry.profileId : ''))),
      profileName: String((existingPass && prevEntry?.profileName && !forceOverwritePassword) ? prevEntry.profileName : (profileName || (prevEntry ? prevEntry.profileName : ''))),
      charName: String(charName || (prevEntry ? prevEntry.charName : '')),
      serverName: String(serverName || (prevEntry ? prevEntry.serverName : '')),
      machineName,
      status: (prevEntry?.status === 'registered' && status !== 'registered') ? 'registered' : status,
      createdAt: prevEntry ? (prevEntry.createdAt || now) : now,
      updatedAt: now
    };
    if (idx >= 0) {
      reg.accounts[idx] = entry;
    } else {
      reg.accounts.unshift(entry);
    }
    saveRegistry(reg);
    return entry;
  }

  async function recordRegisteredAccount(info = {}) {
    const settings = loadSettings();
    const emailLow = String(info.email || info.username || '').trim().toLowerCase();
    const active = activeInboxes.get(info.profileId);
    const provider = info.provider ||
      (active ? `smailpro_${active.providerFamily}` : (settings.mode === 'smailpro' ? 'smailpro' : 'builtin_outlook'));
    const entry = recordAccountLocally({
      ...info,
      email: emailLow,
      provider,
      status: 'registered'
    });
    await claimAndSyncEmailOnCentral({
      email: emailLow,
      password: entry?.password || info.password || '',
      provider,
      profileId: info.profileId || '',
      profileName: info.profileName || '',
      charName: info.charName || '',
      serverName: info.serverName || '',
      status: 'registered'
    }).catch(() => {});
    return entry;
  }

  // Low-level SmailPro / Sonjj HTTPS GET request
  function smailProGet(apiPath, queryParams = {}, apiKeyOverride = '', timeoutMs = 15000) {
    const settings = loadSettings();
    const apiKey = String(apiKeyOverride || settings.smailproApiKey || '').trim();
    if (!apiKey) {
      return Promise.reject(new Error('กรุณาใส่ SmailPro API Key ในหน้าตั้งค่าสมัครเมลก่อนใช้งาน'));
    }
    return new Promise((resolve, reject) => {
      const url = new URL(apiPath, SMAILPRO_API_BASE);
      for (const [k, v] of Object.entries(queryParams || {})) {
        if (v !== undefined && v !== null && v !== '') {
          url.searchParams.set(k, String(v));
        }
      }
      const req = https.request(url, {
        method: 'GET',
        family: 4,
        headers: {
          'Accept': 'application/json',
          'X-Api-Key': apiKey,
          'User-Agent': 'PmheeNightcampManager/2.3.56'
        },
        timeout: timeoutMs
      }, res => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { raw += chunk; });
        res.on('end', () => {
          let parsed = null;
          try { parsed = JSON.parse(raw || '{}'); } catch (_) {}
          if (res.statusCode >= 200 && res.statusCode < 300 && parsed) {
            return resolve(parsed);
          }
          const errMsg = parsed?.message || parsed?.detail?.error?.message || parsed?.error || `HTTP ${res.statusCode}`;
          const err = new Error(`SmailPro API Error (${res.statusCode}): ${errMsg}`);
          err.statusCode = res.statusCode;
          reject(err);
        });
      });
      req.on('timeout', () => {
        try { req.destroy(); } catch (_) {}
        reject(new Error('SmailPro API timeout'));
      });
      req.on('error', err => reject(err));
      req.end();
    });
  }

  function isEmailMatchingProviderFamily(email, wantedFamily) {
    const low = String(email || '').trim().toLowerCase();
    if (!low.includes('@')) return false;
    if (wantedFamily === 'outlook') return /@(outlook|hotmail|live|msn)\./i.test(low);
    if (wantedFamily === 'gmail') return /@(gmail|googlemail)\.com$/i.test(low);
    if (wantedFamily === 'temp_email') {
      return !/@(gmail|googlemail)\.com$/i.test(low) && !/@(outlook|hotmail|live|msn)\./i.test(low);
    }
    return true;
  }

  function detectProviderFamilyFromEmail(email, configuredProvider) {
    const low = String(email || '').trim().toLowerCase();
    if (low.endsWith('@gmail.com') || low.endsWith('@googlemail.com')) return 'gmail';
    if (/@(outlook|hotmail|live|msn)\./i.test(low)) return 'outlook';
    if (configuredProvider === 'gmail' || configuredProvider === 'outlook') return configuredProvider;
    return 'temp_email';
  }

  // Merge Set-Cookie headers from Node.js responses into stored smailproWebCookie string
  function mergeSetCookieHeaders(curCookieStr, setCookieArr) {
    if (!Array.isArray(setCookieArr) || setCookieArr.length === 0) return curCookieStr;
    const map = new Map();
    for (const part of String(curCookieStr || '').split(';')) {
      const eq = part.indexOf('=');
      if (eq > 0) map.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim());
    }
    for (const raw of setCookieArr) {
      const first = String(raw || '').split(';')[0] || '';
      const eq = first.indexOf('=');
      if (eq > 0) {
        map.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
      }
    }
    return Array.from(map.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
  }

  function extractXsrfFromCookieHeader(cookieStr) {
    for (const part of String(cookieStr || '').split(';')) {
      const eq = part.indexOf('=');
      if (eq > 0 && part.slice(0, eq).trim() === 'XSRF-TOKEN') {
        try { return decodeURIComponent(part.slice(eq + 1).trim()); } catch (_) { return part.slice(eq + 1).trim(); }
      }
    }
    return '';
  }

  // Direct Node.js HTTPS request to https://smailpro.com/app/* using harvested session cookies
  function nodeSmailProWebRequest(urlStr, { method = 'GET', bodyObj = null, expectText = false, timeoutMs = 15000 } = {}) {
    const s = loadSettings();
    const url = new URL(urlStr, 'https://smailpro.com');
    const isSmailProHost = url.hostname === 'smailpro.com' || url.hostname.endsWith('.smailpro.com');
    let cookieStr = String(s.smailproWebCookie || '').trim();
    const xsrf = extractXsrfFromCookieHeader(cookieStr);
    const headers = {
      'Accept': expectText ? 'text/plain, */*' : 'application/json, text/plain, */*',
      'Content-Type': 'application/json',
      'Origin': 'https://smailpro.com',
      'Referer': 'https://smailpro.com/temporary-email',
      'User-Agent': s.smailproWebUserAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    };
    if (isSmailProHost) {
      headers['X-Requested-With'] = 'XMLHttpRequest';
      if (cookieStr) headers['Cookie'] = cookieStr;
      if (s.smailproWebCsrf) headers['X-CSRF-TOKEN'] = s.smailproWebCsrf;
      if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
    }

    const payload = bodyObj !== null ? JSON.stringify(bodyObj) : null;
    if (payload) headers['Content-Length'] = Buffer.byteLength(payload);

    return new Promise((resolve, reject) => {
      const req = https.request(url, {
        method,
        family: 4,
        headers,
        timeout: timeoutMs
      }, res => {
        const setCookie = res.headers['set-cookie'];
        if (isSmailProHost && Array.isArray(setCookie) && setCookie.length > 0 && cookieStr) {
          const nextCookie = mergeSetCookieHeaders(cookieStr, setCookie);
          if (nextCookie !== cookieStr) {
            saveSettings({ smailproWebCookie: nextCookie });
          }
        }
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { raw += chunk; });
        res.on('end', () => {
          if (expectText) {
            if (res.statusCode >= 200 && res.statusCode < 300) return resolve(raw.trim());
            const err = new Error(`SmailPro Web HTTP ${res.statusCode}`);
            err.statusCode = res.statusCode;
            return reject(err);
          }
          let parsed = null;
          try { parsed = JSON.parse(raw || '{}'); } catch (_) {}
          if (res.statusCode >= 200 && res.statusCode < 300 && parsed !== null) {
            return resolve(parsed);
          }
          const isMessageKeyMissing = url.pathname === '/app/message' && /Missing email key/i.test(String(parsed?.msg || parsed?.message || raw || ''));
          if (isSmailProHost && !isMessageKeyMissing && (res.statusCode === 401 || /Unauthenticated/i.test(String(parsed?.message || parsed?.msg || '')))) {
            lastLiveSessionResult = null;
            lastLiveSessionVerifyAt = 0;
          }
          const retryAfterHeaderSec = Number(res.headers['retry-after'] || 0) || 0;
          const msg = parsed?.msg || parsed?.message || parsed?.detail?.error?.message || `HTTP ${res.statusCode}`;
          const err = new Error(msg);
          err.statusCode = res.statusCode;
          if (retryAfterHeaderSec > 0) err.retryAfterSec = retryAfterHeaderSec;
          const scope = url.pathname === '/app/create' ? 'create' : 'inbox';
          const rlErr = recordSmailProRateLimit(err, { scope });
          reject(rlErr || err);
        });
      });
      req.on('timeout', () => {
        try { req.destroy(); } catch (_) {}
        reject(new Error('SmailPro Web timeout'));
      });
      req.on('error', reject);
      if (payload) req.write(payload);
      req.end();
    });
  }

  // Live HTTP probe of https://smailpro.com/app/history to verify whether the stored cookie is still logged in
  function probeSmailProHtmlSession(cookieHeaderStr = '', userAgentStr = '', csrfTokenStr = '', timeoutMs = 10000) {
    const cookieStr = String(cookieHeaderStr || '').trim();
    if (!cookieStr) {
      return Promise.resolve({
        statusCode: 0,
        isLoggedIn: false,
        isPremium: false,
        explicitlyLoggedOut: true,
        csrfToken: '',
        nextCookie: ''
      });
    }
    const xsrf = extractXsrfFromCookieHeader(cookieStr);
    return new Promise((resolve) => {
      const url = new URL('https://smailpro.com/app/history');
      const headers = {
        'Accept': 'application/json, text/plain, */*',
        'X-Requested-With': 'XMLHttpRequest',
        'Cookie': cookieStr,
        'Origin': 'https://smailpro.com',
        'Referer': 'https://smailpro.com/temporary-email',
        'User-Agent': userAgentStr || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      };
      if (csrfTokenStr) headers['X-CSRF-TOKEN'] = csrfTokenStr;
      if (xsrf) headers['X-XSRF-TOKEN'] = xsrf;
      const req = https.request(url, {
        method: 'GET',
        family: 4,
        headers,
        timeout: timeoutMs
      }, res => {
        const setCookie = res.headers['set-cookie'];
        const nextCookie = (Array.isArray(setCookie) && setCookie.length > 0)
          ? mergeSetCookieHeaders(cookieStr, setCookie)
          : cookieStr;
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', chunk => { raw += chunk; });
        res.on('end', () => {
          let parsed = null;
          try { parsed = JSON.parse(raw || '{}'); } catch (_) {}
          const status = Number(res.statusCode) || 0;
          if (status >= 200 && status < 300 && parsed && (parsed.code === 200 || Array.isArray(parsed.items))) {
            if (Array.isArray(parsed.items) && parsed.items.length > 0) {
              mergeSmailProHistoryItems(parsed.items, { markAsUsed: false });
            }
            return resolve({
              statusCode: status,
              isLoggedIn: true,
              isPremium: true,
              explicitlyLoggedOut: false,
              csrfToken: '',
              nextCookie
            });
          }
          // Only treat a genuine JSON 401 Unauthenticated as a real logout;
          // 403 (Cloudflare TLS challenge on Node.js), 419 (CSRF), 429 (rate limit), 302, or HTML responses are NOT logouts!
          const isJsonUnauthenticated = Boolean(
            status === 401 &&
            parsed &&
            /Unauthenticated/i.test(String(parsed?.message || parsed?.msg || ''))
          );
          resolve({
            statusCode: status,
            isLoggedIn: false,
            isPremium: false,
            explicitlyLoggedOut: isJsonUnauthenticated,
            csrfToken: '',
            nextCookie,
            networkError: !isJsonUnauthenticated
          });
        });
      });
      req.on('timeout', () => {
        try { req.destroy(); } catch (_) {}
        resolve({ statusCode: 0, isLoggedIn: false, isPremium: false, explicitlyLoggedOut: false, csrfToken: '', nextCookie: cookieStr, networkError: true });
      });
      req.on('error', () => {
        resolve({ statusCode: 0, isLoggedIn: false, isPremium: false, explicitlyLoggedOut: false, csrfToken: '', nextCookie: cookieStr, networkError: true });
      });
      req.end();
    });
  }

  // Pre-verify SmailPro Web Cookie / Session before creating any new email or requesting/polling OTP
  async function verifySmailProWebSessionLive({ force = false, allowTabRefresh = true } = {}) {
    const s = loadSettings();
    if (s.smailproAuthMode === 'api_key' && s.smailproApiKey) {
      return { ok: true, isLoggedIn: true, isPremium: true, sessionExpired: false, via: 'api_key', error: '' };
    }
    if (!force && lastLiveSessionResult && lastLiveSessionResult.ok && (Date.now() - lastLiveSessionVerifyAt < 180000)) {
      return lastLiveSessionResult;
    }
    if (!force && s.smailproWebLoggedIn && s.smailproWebCookie && Date.now() < smailproInboxRateLimitUntil) {
      return {
        ok: true,
        isLoggedIn: true,
        isPremium: Boolean(s.smailproWebIsPremium),
        sessionExpired: false,
        error: ''
      };
    }
    if (liveSessionVerifyPromise) {
      return liveSessionVerifyPromise;
    }

    liveSessionVerifyPromise = (async () => {
      try {
        const latest = loadSettings();
        let nodeProbe = null;
        // 1. Directly probe https://smailpro.com/app/history with stored cookie first (fast JSON check, zero CDP lock)
        if (latest.smailproWebCookie) {
          nodeProbe = await probeSmailProHtmlSession(
            latest.smailproWebCookie,
            latest.smailproWebUserAgent,
            latest.smailproWebCsrf
          );
          if (nodeProbe.isLoggedIn) {
            saveSettings({
              smailproWebLoggedIn: true,
              smailproWebIsPremium: Boolean(nodeProbe.isPremium || latest.smailproWebIsPremium),
              smailproWebCsrf: nodeProbe.csrfToken || latest.smailproWebCsrf,
              smailproWebCookie: nodeProbe.nextCookie || latest.smailproWebCookie,
              smailproWebCheckedAt: Date.now()
            });
            sessionDisconnectAlert = '';
            const okRes = {
              ok: true,
              isLoggedIn: true,
              isPremium: Boolean(nodeProbe.isPremium || latest.smailproWebIsPremium),
              sessionExpired: false,
              error: ''
            };
            lastLiveSessionVerifyAt = Date.now();
            lastLiveSessionResult = okRes;
            return okRes;
          }
        }

        // 2. Check SmailPro session inside Chromium (where Cloudflare TLS & cookies are native!)
        let tabSnap = null;
        if (allowTabRefresh && browserModeRef && typeof browserModeRef.smailproWebAction === 'function') {
          try {
            tabSnap = await Promise.race([
              browserModeRef.smailproWebAction({
                action: 'check-session',
                ensureTab: false,
                cookieHeader: latest.smailproWebCookie || ''
              }),
              new Promise(r => setTimeout(() => r(null), 9000))
            ]);
            if (tabSnap && tabSnap.userLoggingIn) {
              const pendingRes = {
                ok: Boolean(latest.smailproWebLoggedIn),
                isLoggedIn: Boolean(latest.smailproWebLoggedIn),
                isPremium: Boolean(latest.smailproWebIsPremium),
                userLoggingIn: true,
                sessionExpired: false,
                error: '⏳ กำลังรอผู้ใช้งานล็อกอิน Google / SmailPro ในหน้าต่างที่เปิดอยู่ให้เสร็จก่อน...'
              };
              lastLiveSessionVerifyAt = Date.now();
              lastLiveSessionResult = pendingRes;
              return pendingRes;
            }
            if (tabSnap && (tabSnap.host === 'smailpro.com' || tabSnap.cookieHeader)) {
              onWebSessionHarvested(tabSnap);
            }
            if (tabSnap && tabSnap.isLoggedIn) {
              saveSettings({
                smailproWebLoggedIn: true,
                smailproWebIsPremium: Boolean(tabSnap.isPremium || latest.smailproWebIsPremium),
                ...(tabSnap.csrfToken ? { smailproWebCsrf: tabSnap.csrfToken } : {}),
                ...(tabSnap.cookieHeader ? { smailproWebCookie: tabSnap.cookieHeader } : {}),
                smailproWebCheckedAt: Date.now()
              });
              sessionDisconnectAlert = '';
              const okRes = {
                ok: true,
                isLoggedIn: true,
                isPremium: Boolean(tabSnap.isPremium || latest.smailproWebIsPremium),
                sessionExpired: false,
                error: ''
              };
              lastLiveSessionVerifyAt = Date.now();
              lastLiveSessionResult = okRes;
              return okRes;
            }
          } catch (_) {}
        }

        // 3. If Chromium tab was busy/loading/closed and we already have a logged-in session or cookie without an explicit logout,
        // NEVER trigger a false red "SmailPro หลุด!" alert!
        const explicitlyLoggedOutInBrowser = Boolean(tabSnap && tabSnap.tabOpen && tabSnap.host === 'smailpro.com' && tabSnap.explicitlyLoggedOut);
        if (!explicitlyLoggedOutInBrowser && (latest.smailproWebLoggedIn || (latest.smailproWebCookie && (!nodeProbe || nodeProbe.networkError)))) {
          sessionDisconnectAlert = '';
          if (!latest.smailproWebLoggedIn && latest.smailproWebCookie) {
            saveSettings({ smailproWebLoggedIn: true, smailproWebCheckedAt: Date.now() });
          }
          const keepOk = {
            ok: true,
            isLoggedIn: true,
            isPremium: Boolean(latest.smailproWebIsPremium),
            sessionExpired: false,
            error: ''
          };
          lastLiveSessionVerifyAt = Date.now();
          lastLiveSessionResult = keepOk;
          return keepOk;
        }

        // 4. Cookie is genuinely missing or explicitly logged out in Chromium
        const disconnectMsg = latest.smailproWebCookie
          ? '⚠️ บัญชี SmailPro หลุด / เซสชันหมดอายุ! กรุณากดปุ่ม "⚙️ ตั้งค่าสมัครเมล" แล้วกด "🌐 เปิดหน้าเว็บ SmailPro เพื่อ Login" เพื่อเข้าสู่ระบบใหม่'
          : '⚠️ ยังไม่ได้ Login เว็บ SmailPro! กรุณากดปุ่ม "⚙️ ตั้งค่าสมัครเมล" แล้วกด "🌐 เปิดหน้าเว็บ SmailPro เพื่อ Login"';
        sessionDisconnectAlert = disconnectMsg;
        if (latest.smailproWebLoggedIn || latest.smailproWebIsPremium) {
          console.warn(`[SmailPro] 🚨 ตรวจพบว่าเซสชัน/Cookie ของเว็บ SmailPro หลุดหรือหมดอายุ (isLoggedIn: false) -> อัปเดตสถานะและแจ้งเตือนให้ผู้ใช้ Login ใหม่ทันที`);
        }
        saveSettings({
          smailproWebLoggedIn: false,
          smailproWebIsPremium: false,
          smailproWebCheckedAt: Date.now()
        });
        const failRes = {
          ok: false,
          isLoggedIn: false,
          isPremium: false,
          sessionExpired: true,
          error: disconnectMsg
        };
        lastLiveSessionVerifyAt = Date.now();
        lastLiveSessionResult = failRes;
        return failRes;
      } finally {
        liveSessionVerifyPromise = null;
      }
    })();

    return liveSessionVerifyPromise;
  }

  // Create 1 email via SmailPro Web Premium Session (Headless Node.js first, automatic CDP fallback if Cloudflare/Cookie needs refresh)
  async function requestOneSmailProWebEmail({ providerFamily, addressType = 'real', server = '2', excludeEmails = [] }) {
    if (smailproCreateRateLimitUntil > Date.now()) {
      throw buildCreateCooldownError(smailproCreateRateLimitUntil, false);
    }
    const sessionCheck = await verifySmailProWebSessionLive({ force: false, allowTabRefresh: true });
    if (!sessionCheck.ok) {
      const err = new Error(sessionCheck.error || '⚠️ บัญชี SmailPro หลุด / Cookie หมดอายุ — กรุณา Login เว็บ SmailPro ใหม่');
      err.sessionExpired = !sessionCheck.userLoggingIn;
      throw err;
    }
    const s = loadSettings();
    const excludeSet = new Set((Array.isArray(excludeEmails) ? excludeEmails : []).map(e => String(e || '').trim().toLowerCase()).filter(Boolean));
    let query;
    if (providerFamily === 'gmail') {
      query = { username: 'random', type: addressType || 'real', domain: 'gmail.com', server: String(server || '2') };
    } else if (providerFamily === 'outlook') {
      query = { username: 'random', type: addressType || 'real', domain: 'outlook.com', server: String(server || '2') };
    } else {
      query = { username: 'random', type: 'alias', domain: 'random.com', server: '1' };
    }

    let createdAddr = '';
    let createdTs = 0;
    let createdKey = '';
    let via = 'web_headless';
    let headlessGotDuplicate = false;

    const canTryHeadlessCreate = Boolean(s.smailproWebCookie && Date.now() >= headlessCreateBlockedUntil);
    if (canTryHeadlessCreate) {
      await waitForSmailProCreateSlot();
      try {
        const qs = new URLSearchParams({ ...query, _t: String(Date.now()) }).toString();
        const data = await nodeSmailProWebRequest(`/app/create?${qs}`, { method: 'GET' });
        if (data && data.address) {
          const cand = String(data.address).trim().toLowerCase();
          if ((providerFamily === 'outlook' || providerFamily === 'gmail') && !isEmailMatchingProviderFamily(cand, providerFamily)) {
            const mismatchErr = new Error(`WRONG_PROVIDER_DOMAIN:${cand}`);
            mismatchErr.wrongProviderDomain = true;
            mismatchErr.returnedAddress = cand;
            throw mismatchErr;
          }
          if ((addressType || 'real') !== 'alias' && isPlusAliasEmail(cand)) {
            const plusErr = new Error(`PLUS_ALIAS_REJECTED:${cand}`);
            plusErr.plusAliasRejected = true;
            plusErr.returnedAddress = cand;
            throw plusErr;
          }
          if (!excludeSet.has(cand)) {
            createdAddr = cand;
            createdTs = Number(data.timestamp) || Math.floor(Date.now() / 1000);
            createdKey = String(data.key || '');
          } else {
            headlessGotDuplicate = true;
          }
        }
      } catch (hErr) {
        if (hErr?.wrongProviderDomain || hErr?.plusAliasRejected) throw hErr;
        const rlErr = hErr?.rateLimited ? hErr : recordSmailProRateLimit(hErr, { scope: 'create' });
        if (rlErr) throw rlErr;
        // Headless Node TLS often receives 403/captcha/419; skip it for 15m so we don't fire 2x /app/create hits!
        headlessCreateBlockedUntil = Date.now() + 15 * 60 * 1000;
      }
    }

    if (!createdAddr && !headlessGotDuplicate && browserModeRef && typeof browserModeRef.smailproWebAction === 'function') {
      // Always reserve & space a fresh create slot for Chromium (never share a slot with a failed headless attempt!)
      await waitForSmailProCreateSlot();
      let res = null;
      try {
        res = await browserModeRef.smailproWebAction({
          action: 'web-create',
          query,
          excludeEmails: Array.from(excludeSet).slice(-400),
          protectedEmails: getProtectedActiveEmails(),
          cookieHeader: s.smailproWebCookie || ''
        });
      } catch (actErr) {
        res = {
          success: false,
          cdpTimeout: true,
          fetchCount: 0,
          error: actErr?.message || 'CDP timeout'
        };
      }
      if (Number(res?.fetchCount || 1) > 1) {
        noteSmailProCreateCall(Number(res.fetchCount) - 1);
      }
      if (res && !res.success && (res.cdpTimeout || res.captchaTimeout || res.fetchTimeout || /CDP timeout|watchdog timeout/i.test(String(res.error || '')))) {
        if (Number(res.fetchCount || 0) === 0 && createCallTimestamps.length > 0) {
          createCallTimestamps.pop();
        }
        const cdpErr = new Error('🔄 แท็บ SmailPro ตอบสนองช้า — รีเฟรชแท็บให้อัตโนมัติแล้ว กำลังลองดึงเมลใหม่ใน 5 วินาที...');
        cdpErr.transientCdpTimeout = true;
        cdpErr.retryAfterMs = 4500;
        throw cdpErr;
      }
      if (res && res.success && res.address) {
        const candAddr = String(res.address).trim().toLowerCase();
        if ((providerFamily === 'outlook' || providerFamily === 'gmail') && !isEmailMatchingProviderFamily(candAddr, providerFamily)) {
          const mismatchErr = new Error(`WRONG_PROVIDER_DOMAIN:${candAddr}`);
          mismatchErr.wrongProviderDomain = true;
          mismatchErr.returnedAddress = candAddr;
          throw mismatchErr;
        }
        if ((addressType || 'real') !== 'alias' && isPlusAliasEmail(candAddr)) {
          const plusErr = new Error(`PLUS_ALIAS_REJECTED:${candAddr}`);
          plusErr.plusAliasRejected = true;
          plusErr.returnedAddress = candAddr;
          throw plusErr;
        }
        createdAddr = candAddr;
        createdTs = Number(res.timestamp) || Math.floor(Date.now() / 1000);
        createdKey = String(res.key || '');
        via = 'web_premium';
      } else if (res && (res.plusAliasRejected || res.error === 'PLUS_ALIAS_REJECTED')) {
        const plusErr = new Error(`PLUS_ALIAS_REJECTED:${res.returnedAddress || ''}`);
        plusErr.plusAliasRejected = true;
        plusErr.returnedAddress = res.returnedAddress || '';
        throw plusErr;
      } else if (res && (res.wrongProviderDomain || res.error === 'WRONG_PROVIDER_DOMAIN')) {
        const mismatchErr = new Error(`WRONG_PROVIDER_DOMAIN:${res.returnedAddress || ''}`);
        mismatchErr.wrongProviderDomain = true;
        mismatchErr.returnedAddress = res.returnedAddress || '';
        throw mismatchErr;
      } else if (res && res.error) {
        if (res.error === 'DUPLICATE_POOL_EMAIL') {
          const dupErr = new Error('DUPLICATE_POOL_EMAIL');
          dupErr.duplicatePoolEmail = true;
          throw dupErr;
        }
        const rlErr = recordSmailProRateLimit({
          status: res.status,
          statusCode: res.status,
          retryAfterSec: res.retryAfterSec,
          message: res.error
        }, { scope: 'create' });
        if (rlErr) throw rlErr;
        throw new Error(res.error);
      }
    }

    if (createdAddr) {
      adaptiveCreateSpacingMs = Math.max(6500, adaptiveCreateSpacingMs - 500);
      const email = createdAddr;
      const timestamp = createdTs;
      let key = createdKey;
      const fam = detectProviderFamilyFromEmail(email, providerFamily);

      saveEmailInboxKey(email, { timestamp, key, addressType: query.type, server: query.server });
      // Save to SmailPro Cloud History (so all machines sharing this SmailPro Premium account see it in Cloud History!)
      nodeSmailProWebRequest('/app/history', { method: 'POST', bodyObj: { email } }).catch(() => {});
      if (via === 'web_headless' && browserModeRef && typeof browserModeRef.smailproWebAction === 'function') {
        browserModeRef.smailproWebAction({
          action: 'sync-ui-email',
          emailObj: { address: email, timestamp, key, messages: [] },
          protectedEmails: getProtectedActiveEmails()
        }).catch(() => {});
      }
      return {
        email,
        providerFamily: fam,
        timestamp,
        key,
        via
      };
    }

    if (headlessGotDuplicate) {
      const dupErr = new Error('DUPLICATE_POOL_EMAIL');
      dupErr.duplicatePoolEmail = true;
      throw dupErr;
    }

    throw new Error('ยังไม่ได้ Login เว็บ SmailPro ในระบบบอท — กรุณาเปิดหน้า "⚙️ ตั้งค่าสมัครเมล" แล้วกดปุ่ม "🌐 เปิดหน้าเว็บ SmailPro เพื่อ Login"');
  }

  async function requestOneSmailProEmail({ providerFamily, addressType, apiKey }) {
    if (providerFamily === 'gmail') {
      const res = await smailProGet('/v1/temp_gmail/random', { type: addressType || 'real' }, apiKey);
      const email = String(res?.email || '').trim().toLowerCase();
      if (email && !isEmailMatchingProviderFamily(email, 'gmail')) {
        const err = new Error(`WRONG_PROVIDER_DOMAIN:${email}`);
        err.wrongProviderDomain = true;
        err.returnedAddress = email;
        throw err;
      }
      if (email && (addressType || 'real') !== 'alias' && isPlusAliasEmail(email)) {
        const err = new Error(`PLUS_ALIAS_REJECTED:${email}`);
        err.plusAliasRejected = true;
        err.returnedAddress = email;
        throw err;
      }
      return {
        email,
        providerFamily: 'gmail',
        timestamp: Number(res?.timestamp) || Math.floor(Date.now() / 1000)
      };
    }
    if (providerFamily === 'outlook') {
      const res = await smailProGet('/v1/temp_outlook/random', { type: addressType || 'real' }, apiKey);
      const email = String(res?.email || '').trim().toLowerCase();
      if (email && !isEmailMatchingProviderFamily(email, 'outlook')) {
        const err = new Error(`WRONG_PROVIDER_DOMAIN:${email}`);
        err.wrongProviderDomain = true;
        err.returnedAddress = email;
        throw err;
      }
      if (email && (addressType || 'real') !== 'alias' && isPlusAliasEmail(email)) {
        const err = new Error(`PLUS_ALIAS_REJECTED:${email}`);
        err.plusAliasRejected = true;
        err.returnedAddress = email;
        throw err;
      }
      return {
        email,
        providerFamily: 'outlook',
        timestamp: Number(res?.timestamp) || Math.floor(Date.now() / 1000)
      };
    }
    // Generic temp_email create
    const res = await smailProGet('/v1/temp_email/create', {
      email: 'random@random.com',
      expiry_minutes: 30
    }, apiKey);
    return {
      email: String(res?.email || '').trim().toLowerCase(),
      providerFamily: 'temp_email',
      expiryMinutes: 30,
      timestamp: Math.floor(Date.now() / 1000)
    };
  }

  async function allocateUniqueSmailProEmail(opts) {
    if (smailproCreateRateLimitUntil > Date.now()) {
      return Promise.reject(buildCreateCooldownError(smailproCreateRateLimitUntil, false));
    }
    const pid = String(opts?.profileId || '').trim();
    if (pid && allocateInFlight.has(pid)) {
      return allocateInFlight.get(pid);
    }
    const p = enqueueSmailProTask('create', () => allocateUniqueSmailProEmailInner(opts));
    if (pid) {
      const tracked = p.finally(() => {
        if (allocateInFlight.get(pid) === tracked) {
          allocateInFlight.delete(pid);
        }
      });
      allocateInFlight.set(pid, tracked);
      return tracked;
    }
    return p;
  }

  async function allocateUniqueSmailProEmailInner({
    profileId,
    profileName = '',
    password = '',
    charName = '',
    serverName = '',
    existingSet = null,
    excludeEmails = null
  }) {
    if (smailproCreateRateLimitUntil > Date.now()) {
      throw buildCreateCooldownError(smailproCreateRateLimitUntil, false);
    }
    const settings = loadSettings();
    const pref = settings.smailproProvider || 'auto';
    const baseType = settings.smailproAddressType === 'alias' ? 'alias' : 'real';
    const srvPref = settings.smailproServer || 'auto';
    const useWebFirst = settings.smailproAuthMode !== 'api_key' || !settings.smailproApiKey;

    const outlookServers = srvPref === 'auto' ? ['2', '1'] : [srvPref === '3' ? '2' : srvPref, '2', '1'];
    const gmailServers = srvPref === 'auto' ? ['2', '3', '1'] : [srvPref, '2', '3', '1'];

    // Build ordered candidate sequence: honor strict Outlook-only / Gmail-only preference without cross-provider fallback,
    // AND when baseType === 'real' NEVER rotate into type='alias' (+ aliases fail to receive Nightcamp OTPs!).
    const sequence = [];
    if (pref === 'auto') {
      if (baseType === 'alias') {
        sequence.push(
          { providerFamily: 'outlook', addressType: 'alias', server: outlookServers[0] },
          { providerFamily: 'gmail', addressType: 'alias', server: gmailServers[0] },
          { providerFamily: 'outlook', addressType: 'real', server: outlookServers[0] },
          { providerFamily: 'gmail', addressType: 'real', server: gmailServers[0] }
        );
      } else {
        sequence.push(
          { providerFamily: 'outlook', addressType: 'real', server: outlookServers[0] },
          { providerFamily: 'gmail', addressType: 'real', server: gmailServers[0] },
          { providerFamily: 'outlook', addressType: 'real', server: outlookServers[1] || '1' },
          { providerFamily: 'gmail', addressType: 'real', server: gmailServers[1] || '3' },
          { providerFamily: 'gmail', addressType: 'real', server: '1' },
          { providerFamily: 'outlook', addressType: 'real', server: '2' },
          { providerFamily: 'gmail', addressType: 'real', server: '2' }
        );
      }
    } else if (pref === 'gmail' || pref === 'outlook') {
      const srvs = [...new Set(pref === 'gmail' ? gmailServers : outlookServers)];
      if (baseType === 'alias') {
        for (const srv of srvs) {
          sequence.push({ providerFamily: pref, addressType: 'alias', server: srv });
        }
        for (const srv of srvs) {
          sequence.push({ providerFamily: pref, addressType: 'real', server: srv });
        }
      } else {
        for (const srv of srvs) {
          sequence.push({ providerFamily: pref, addressType: 'real', server: srv });
        }
        for (const srv of srvs) {
          sequence.push({ providerFamily: pref, addressType: 'real', server: srv });
        }
      }
    } else {
      if (baseType === 'alias') {
        sequence.push(
          { providerFamily: 'outlook', addressType: 'alias', server: outlookServers[0] },
          { providerFamily: 'gmail', addressType: 'alias', server: gmailServers[0] },
          { providerFamily: 'outlook', addressType: 'real', server: outlookServers[0] },
          { providerFamily: 'gmail', addressType: 'real', server: gmailServers[0] }
        );
      } else {
        sequence.push(
          { providerFamily: 'outlook', addressType: 'real', server: outlookServers[0] },
          { providerFamily: 'gmail', addressType: 'real', server: gmailServers[0] },
          { providerFamily: 'outlook', addressType: 'real', server: outlookServers[1] || '1' },
          { providerFamily: 'gmail', addressType: 'real', server: gmailServers[1] || '3' }
        );
      }
    }

    let lastErr = null;
    if (useWebFirst && !settings.smailproApiKey) {
      const sessionCheck = await verifySmailProWebSessionLive({ force: false, allowTabRefresh: true });
      if (!sessionCheck.ok) {
        const err = new Error(sessionCheck.error || '⚠️ บัญชี SmailPro หลุด / Cookie หมดอายุ — กรุณา Login เว็บ SmailPro ใหม่ก่อนสมัครเมล');
        err.sessionExpired = true;
        throw err;
      }
    }
    // Sync SmailPro Cloud History (/app/history) before allocating so inboxKeys are up to date (bounded wait!)
    await syncSmailProCloudHistory(false).catch(() => {});
    await Promise.race([
      refreshCentralAccountEmailsIfNeeded().catch(() => {}),
      new Promise(r => setTimeout(r, centralRestoredEmailsCache.size > 0 ? 3500 : 6000))
    ]);

    // Snapshot all emails used BEFORE this allocation starts (so web-create saving inboxKeys doesn't self-reject its own newly created email)
    const mergedExcludeSet = new Set();
    if (existingSet) {
      for (const e of existingSet) {
        const cl = String(e || '').trim().toLowerCase();
        if (cl) mergedExcludeSet.add(cl);
      }
    }
    if (Array.isArray(excludeEmails)) {
      for (const e of excludeEmails) {
        const cl = String(e || '').trim().toLowerCase();
        if (cl) mergedExcludeSet.add(cl);
      }
    }
    const preExistingUsedSet = buildPreExistingUsedEmailSet(mergedExcludeSet);

    const offset = sequence.length > 1 ? ((createSequenceCursor++) % Math.min(sequence.length, 4)) : 0;
    const rotatedSequence = offset > 0 ? [...sequence.slice(offset), ...sequence.slice(0, offset)] : sequence;
    const maxStepsPerRun = Math.min(rotatedSequence.length, (pref === 'outlook' || pref === 'gmail') ? 4 : 2);
    for (let i = 0; i < maxStepsPerRun; i++) {
      if (smailproCreateRateLimitUntil > Date.now()) {
        throw buildCreateCooldownError(smailproCreateRateLimitUntil, false);
      }
      const step = rotatedSequence[i];
      try {
        let created = null;
        const canUseApiKey = Boolean(settings.smailproApiKey && !apiKeyExhausted && settings.smailproAuthMode !== 'web');
        if (useWebFirst) {
          try {
            created = await requestOneSmailProWebEmail({
              providerFamily: step.providerFamily,
              addressType: step.addressType,
              server: step.server,
              excludeEmails: Array.from(preExistingUsedSet)
            });
          } catch (webErr) {
            lastErr = webErr;
            if (webErr?.plusAliasRejected) {
              console.warn(`[SmailPro] 🛡️ ข้ามอีเมลแบบมีเครื่องหมาย + ("${webErr.returnedAddress || ''}") เพราะมักไม่ได้รับรหัส OTP -> ขอเมลปกติแทน...`);
              continue;
            }
            if (webErr?.duplicatePoolEmail || webErr?.wrongProviderDomain) {
              continue;
            }
            const rlErr = webErr?.rateLimited ? webErr : recordSmailProRateLimit(webErr, { scope: 'create' });
            if (rlErr) throw rlErr;
            if (webErr?.sessionExpired || /captcha|ยังไม่ได้ Login|หลุด/i.test(String(webErr?.message || ''))) {
              throw webErr;
            }
            if (canUseApiKey) {
              try {
                created = await requestOneSmailProEmail({
                  providerFamily: step.providerFamily,
                  addressType: step.addressType,
                  apiKey: settings.smailproApiKey
                });
              } catch (apiErr) {
                if (apiErr?.wrongProviderDomain || apiErr?.plusAliasRejected) {
                  lastErr = apiErr;
                  continue;
                }
                if (/402|Insufficient credit/i.test(String(apiErr?.message || ''))) {
                  apiKeyExhausted = true;
                  throw webErr;
                }
                throw apiErr;
              }
            } else {
              throw webErr;
            }
          }
        } else {
          try {
            created = await requestOneSmailProEmail({
              providerFamily: step.providerFamily,
              addressType: step.addressType,
              apiKey: settings.smailproApiKey
            });
          } catch (apiErr) {
            if (apiErr?.wrongProviderDomain || apiErr?.plusAliasRejected) {
              lastErr = apiErr;
              continue;
            }
            if (/402|Insufficient credit/i.test(String(apiErr.message || ''))) {
              apiKeyExhausted = true;
              created = await requestOneSmailProWebEmail({
                providerFamily: step.providerFamily,
                addressType: step.addressType,
                server: step.server,
                excludeEmails: Array.from(preExistingUsedSet)
              });
            } else {
              throw apiErr;
            }
          }
        }
        const email = String(created?.email || '').trim().toLowerCase();
        if (!email || !email.includes('@')) continue;
        if ((pref === 'outlook' || pref === 'gmail') && !isEmailMatchingProviderFamily(email, pref)) {
          const mismatchErr = new Error(`WRONG_PROVIDER_DOMAIN:${email}`);
          mismatchErr.wrongProviderDomain = true;
          mismatchErr.returnedAddress = email;
          lastErr = mismatchErr;
          console.warn(`[SmailPro] 🛡️ ข้ามอีเมล "${email}" เพราะตั้งค่าเป็น "${pref === 'outlook' ? 'Outlook ล้วน' : 'Gmail ล้วน'}"`);
          continue;
        }
        if (!isNightcampAllowedSignupEmail(email)) {
          const whitelistErr = new Error(`DISALLOWED_SIGNUP_DOMAIN:${email}`);
          whitelistErr.wrongProviderDomain = true;
          whitelistErr.returnedAddress = email;
          lastErr = whitelistErr;
          console.warn(`[SmailPro] 🛡️ ข้ามอีเมล "${email}" เพราะโดเมนไม่อยู่ใน Whitelist ที่เกม Nightcamp รองรับ`);
          continue;
        }
        if (baseType !== 'alias' && isPlusAliasEmail(email)) {
          const plusErr = new Error(`PLUS_ALIAS_REJECTED:${email}`);
          plusErr.plusAliasRejected = true;
          plusErr.returnedAddress = email;
          lastErr = plusErr;
          console.warn(`[SmailPro] 🛡️ ข้ามอีเมลแบบมีเครื่องหมาย + ("${email}") เพราะมักไม่ได้รับรหัส OTP -> ขอเมลปกติแทน...`);
          continue;
        }

        // 1. Check against pre-existing used emails & existing registered accounts
        // CRITICAL FIX: NEVER call `web-delete-email` on a collided email! Another screen on this PC may currently
        // be using `email` and waiting for its 6-digit OTP inside SmailPro!
        if (preExistingUsedSet.has(email) || Boolean(findKnownPasswordForEmail(email))) {
          preExistingUsedSet.add(email);
          console.log(`[SmailPro] ♻️ ข้ามอีเมลซ้ำในเครื่อง "${email}" (รอบ ${i + 1}/${sequence.length}) -> ขออีเมลใหม่โดยไม่ลบเมลเดิม...`);
          continue;
        }

        // 2. Check & atomically claim on Central Server across all users/machines
        const centralClaim = await claimAndSyncEmailOnCentral({
          email,
          password,
          provider: `smailpro_${created.providerFamily}`,
          profileId,
          profileName,
          charName,
          serverName,
          status: 'claimed'
        });
        if (centralClaim && centralClaim.duplicate) {
          // Record locally as used so we never try it again — NEVER delete from SmailPro in case it's actively verifying!
          preExistingUsedSet.add(email);
          const reg = loadRegistry();
          if (!reg.usedEmails.includes(email)) {
            reg.usedEmails.push(email);
            saveRegistry(reg);
          }
          console.log(`[SmailPro] 🛡️ ข้ามอีเมล "${email}" ที่เคยถูกใช้ในระบบเซิร์ฟเวอร์กลางแล้ว (${centralClaim.reason}) -> ขออีเมลใหม่...`);
          continue;
        }

        // 3. Record locally as claimed & save active inbox state for OTP polling
        recordAccountLocally({
          profileId,
          profileName,
          username: email,
          password,
          email,
          provider: `smailpro_${created.providerFamily}`,
          charName,
          serverName,
          status: 'claimed'
        });

        activeInboxes.set(profileId, {
          email,
          providerFamily: created.providerFamily,
          createdAtSec: Number(created.timestamp) || (Math.floor(Date.now() / 1000) - 30),
          key: String(created.key || ''),
          lastPollAt: 0,
          readMids: new Map(),
          usedOtps: new Set()
        });

        console.log(`[SmailPro] 📧✅ จองอีเมลใหม่สำเร็จ "${email}" (${created.providerFamily} · ${created.via || 'api'}) สำหรับ ${profileName || profileId}`);
        return {
          success: true,
          email,
          providerFamily: created.providerFamily
        };
      } catch (err) {
        if (err?.wrongProviderDomain) {
          lastErr = err;
          continue;
        }
        if (err?.plusAliasRejected) {
          lastErr = err;
          console.warn(`[SmailPro] 🛡️ ข้ามอีเมลแบบมีเครื่องหมาย + ("${err.returnedAddress || ''}") เพราะมักไม่ได้รับรหัส OTP -> ขอเมลปกติแทน...`);
          continue;
        }
        if (err?.transientCdpTimeout) {
          throw err;
        }
        const rlErr = err?.rateLimited ? err : recordSmailProRateLimit(err, { scope: 'create' });
        if (rlErr) {
          throw rlErr;
        }
        if (err?.sessionExpired || /captcha|ยังไม่ได้ Login|หลุด/i.test(String(err?.message || ''))) {
          throw err;
        }
        lastErr = err;
      }
    }

    if (lastErr?.plusAliasRejected) {
      throw new Error(`⚠️ SmailPro ส่งกลับมาเฉพาะอีเมลแบบมีเครื่องหมาย + (${lastErr.returnedAddress || ''}) ซึ่งมักไม่ได้รับ OTP — ระบบข้ามให้แล้วและจะลองขอเมลปกติใหม่อัตโนมัติ`);
    }
    if (lastErr?.wrongProviderDomain) {
      const wantedLabel = pref === 'outlook' ? 'Outlook ล้วน (@outlook.com)' : (pref === 'gmail' ? 'Gmail ล้วน (@gmail.com)' : pref);
      const gotAddr = lastErr.returnedAddress ? ` (${lastErr.returnedAddress})` : '';
      throw new Error(`⚠️ เว็บ SmailPro ส่งอีเมลไม่ตรงกับที่ตั้งค่า "${wantedLabel}"${gotAddr} — ระบบไม่สลับไป Gmail/ผู้ให้บริการอื่นให้ รอสร้างใหม่อัตโนมัติหรือลองสลับ Server ในตั้งค่า SmailPro`);
    }
    throw lastErr || new Error('ไม่สามารถขออีเมลใหม่ที่ไม่ซ้ำจาก SmailPro ได้');
  }

  async function webFetchInboxMessages({ email, timestamp, key, forceRestoreKey = false }) {
    const sessionCheck = await verifySmailProWebSessionLive({ force: false, allowTabRefresh: true });
    if (!sessionCheck.ok) {
      const err = new Error(sessionCheck.error || '⚠️ บัญชี SmailPro หลุด / Cookie หมดอายุ — กรุณา Login เว็บ SmailPro ใหม่ก่อนรับรหัส OTP');
      err.sessionExpired = true;
      throw err;
    }
    const s = loadSettings();
    const diskInfo = getEmailInboxKey(email);
    let curKey = forceRestoreKey ? '' : String(key || diskInfo?.key || '').trim();
    let curTs = Number(timestamp) || Number(diskInfo?.timestamp) || Math.floor(Date.now() / 1000);
    const savedType = String(diskInfo?.addressType || '').trim();
    const savedServer = String(diskInfo?.server || '').trim();
    const preferredServer = (s.smailproServer && s.smailproServer !== 'auto') ? String(s.smailproServer) : '';
    const restorePlan = buildSmailProRestorePlan(email, {
      addressType: savedType,
      server: savedServer,
      preferredServer
    });
    // Use a 2-hour lookback window when querying /app/inbox so clock skew or key restoration never hides a newly arrived OTP email
    const getQueryTs = (tsVal) => Math.max(0, (Number(tsVal) || Math.floor(Date.now() / 1000)) - 7200);

    // 1. Try 100% Headless Node.js HTTPS first (ZERO browser tabs opened!)
    // When forceRestoreKey is requested while headless /app/create is blocked by Cloudflare/captcha,
    // skip straight to Chromium web-inbox so it can solve captcha & restore from Cloud History!
    const skipHeadlessForForceRestore = Boolean(forceRestoreKey && Date.now() < headlessCreateBlockedUntil);
    if (s.smailproWebCookie && Date.now() >= headlessInboxBlockedUntil && !skipHeadlessForForceRestore) {
      try {
        const [localPart, domain] = String(email || '').split('@');
        const restoreHeadlessKey = async () => {
          if (!localPart || !domain) return false;
          if (smailproCreateRateLimitUntil > Date.now() || (!forceRestoreKey && smailproCreateQueue.length > 0)) return false;
          if (!forceRestoreKey && (Date.now() - (failedKeyRestoreAt.get(email) || 0) < 5 * 60 * 1000)) return false;
          const headlessCandidates = restorePlan.slice(0, 2);
          for (const { tp, srv } of headlessCandidates) {
            if (smailproCreateRateLimitUntil > Date.now() || (!forceRestoreKey && smailproCreateQueue.length > 0)) return false;
            let rData = null;
            try {
              await waitForSmailProCreateSlot({ allowShortWait: Boolean(forceRestoreKey) });
              rData = await nodeSmailProWebRequest(`/app/create?${new URLSearchParams({ username: localPart, domain, type: tp, server: srv }).toString()}`, { method: 'GET', timeoutMs: 6000 });
            } catch (rErr) {
              const rlErr = rErr?.rateLimited ? rErr : recordSmailProRateLimit(rErr, { scope: 'create' });
              if (rlErr || /captcha/i.test(String(rErr?.message || ''))) {
                if (/captcha/i.test(String(rErr?.message || ''))) {
                  headlessCreateBlockedUntil = Date.now() + 15 * 60 * 1000;
                }
                failedKeyRestoreAt.set(email, Date.now());
                return false;
              }
            }
            if (rData && rData.key) {
              const gotAddr = String(rData.address || '').trim().toLowerCase();
              if (gotAddr && gotAddr !== String(email || '').trim().toLowerCase()) continue;
              curKey = String(rData.key);
              const rTs = Number(rData.timestamp) || 0;
              if (!curTs || (rTs > 0 && rTs < curTs)) {
                curTs = rTs;
              }
              saveEmailInboxKey(email, { timestamp: curTs, key: curKey, addressType: tp, server: srv });
              return true;
            }
          }
          failedKeyRestoreAt.set(email, Date.now());
          return false;
        };
        if (!curKey) {
          await restoreHeadlessKey();
        }
        if (!forceRestoreKey || curKey) {
          let first = null;
          let inboxProbeErr = null;
          const pArr = await nodeSmailProWebRequest('/app/inbox', {
            method: 'POST',
            timeoutMs: 6000,
            bodyObj: [{ address: email, timestamp: getQueryTs(curTs), key: curKey }]
          }).catch(err => {
            inboxProbeErr = err;
            return null;
          });
          if (inboxProbeErr && (inboxProbeErr.statusCode === 403 || inboxProbeErr.statusCode === 419)) {
            headlessInboxBlockedUntil = Date.now() + 10 * 60 * 1000;
          }
          first = Array.isArray(pArr) ? pArr[0] : null;
          if (first && first.payload) {
            if (first.key) {
              curKey = String(first.key);
            }
            if (curKey) {
              saveEmailInboxKey(email, { timestamp: curTs, key: curKey });
            }
            const fam = detectProviderFamilyFromEmail(email, s.smailproProvider);
            const apiPath = fam === 'gmail'
              ? '/v1/temp_gmail/inbox'
              : (fam === 'outlook' ? '/v1/temp_outlook/inbox' : '/v1/temp_email/inbox');
            const inboxData = await nodeSmailProWebRequest(`https://api.sonjj.com${apiPath}?payload=${encodeURIComponent(first.payload)}`, { method: 'GET', timeoutMs: 6000 });
            const messages = Array.isArray(inboxData?.messages) ? inboxData.messages : [];
            return {
              messages,
              key: curKey,
              timestamp: curTs
            };
          }
        }
      } catch (headlessErr) {
        if (/token refresh failed|invalid_client/i.test(String(headlessErr.message || ''))) {
          throw headlessErr;
        }
      }
    }

    // 2. Fallback to single SmailPro browser session (auto-restores from History & refreshes cookies)
    // Pass raw `curTs` (browser_mode applies the single 2-hour lookback window itself — avoid double subtraction!)
    if (browserModeRef && typeof browserModeRef.smailproWebAction === 'function') {
      const res = await browserModeRef.smailproWebAction({
        action: 'web-inbox',
        address: email,
        timestamp: curTs,
        key: curKey,
        forceRestoreKey: Boolean(forceRestoreKey),
        addressType: savedType,
        server: savedServer,
        preferredServer,
        restorePlan,
        protectedEmails: getProtectedActiveEmails(),
        cookieHeader: s.smailproWebCookie || ''
      });
      if (res && res.success) {
        const nextTs = Number(res.timestamp) || curTs;
        if (res.key) {
          saveEmailInboxKey(email, {
            timestamp: nextTs,
            key: res.key,
            addressType: res.addressType || savedType,
            server: res.server || savedServer
          });
        }
        failedKeyRestoreAt.delete(email);
        return {
          messages: Array.isArray(res.messages) ? res.messages : [],
          key: res.key || curKey,
          timestamp: nextTs,
          restoredFromCloud: Boolean(res.restoredFromCloud)
        };
      }
      if (res && res.error) {
        const rlErr = recordSmailProRateLimit({
          status: res.status,
          statusCode: res.status,
          retryAfterSec: res.retryAfterSec,
          message: res.error
        }, { scope: res.restoreRateLimited ? 'create' : 'inbox' });
        if (rlErr) throw rlErr;
        throw new Error(res.error);
      }
    }

    throw new Error('ยังไม่ได้เชื่อมต่อเซสชัน SmailPro Web');
  }

  async function webFetchMessageBody({ email, mid, key = '' }) {
    const s = loadSettings();
    const diskInfo = getEmailInboxKey(email);
    let curKey = String(key || diskInfo?.key || '').trim();
    if (s.smailproWebCookie && curKey) {
      try {
        const qParams = { email, mid, key: curKey };
        const payloadToken = await nodeSmailProWebRequest(`/app/message?${new URLSearchParams(qParams).toString()}`, {
          method: 'GET',
          expectText: true
        });
        if (payloadToken && !payloadToken.startsWith('{')) {
          const fam = detectProviderFamilyFromEmail(email, s.smailproProvider);
          const apiPath = fam === 'gmail'
            ? '/v1/temp_gmail/message'
            : (fam === 'outlook' ? '/v1/temp_outlook/message' : '/v1/temp_email/message');
          const msgData = await nodeSmailProWebRequest(`https://api.sonjj.com${apiPath}?payload=${encodeURIComponent(payloadToken)}`, { method: 'GET' });
          return String(msgData?.body || '');
        }
      } catch (_) {}
    }
    if (browserModeRef && typeof browserModeRef.smailproWebAction === 'function') {
      const savedType = String(diskInfo?.addressType || '').trim();
      const savedServer = String(diskInfo?.server || '').trim();
      const preferredServer = (s.smailproServer && s.smailproServer !== 'auto') ? String(s.smailproServer) : '';
      const restorePlan = buildSmailProRestorePlan(email, {
        addressType: savedType,
        server: savedServer,
        preferredServer
      });
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await browserModeRef.smailproWebAction({
          action: 'web-message',
          address: email,
          mid,
          key: curKey,
          addressType: savedType,
          server: savedServer,
          preferredServer,
          restorePlan,
          cookieHeader: s.smailproWebCookie || ''
        });
        if (res && res.success && res.key) {
          saveEmailInboxKey(email, {
            timestamp: diskInfo?.timestamp || Math.floor(Date.now() / 1000),
            key: res.key,
            addressType: res.addressType || savedType,
            server: res.server || savedServer
          });
        }
        if (res && res.success && res.body) return String(res.body);
        if (res && res.error) {
          const rlErr = recordSmailProRateLimit({
            status: res.status,
            statusCode: res.status,
            retryAfterSec: res.retryAfterSec,
            message: res.error
          }, { scope: res.restoreRateLimited ? 'create' : 'inbox' });
          if (rlErr) throw rlErr;
        }
        if (attempt === 0 && smailproCreateRateLimitUntil <= Date.now()) {
          const refreshed = await webFetchInboxMessages({
            email,
            timestamp: diskInfo?.timestamp || 0,
            key: '',
            forceRestoreKey: true
          }).catch(() => null);
          if (refreshed && refreshed.key && refreshed.key !== curKey) {
            curKey = String(refreshed.key);
            continue;
          }
        }
        break;
      }
    }
    throw new Error('ไม่สามารถอ่านเนื้อหาอีเมลจาก SmailPro Web ได้');
  }

  async function pollOtp({ profileId, email, rejectedCode = '' }) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, status: 'error', message: 'ไม่มีอีเมลสำหรับเช็ก OTP' };
    }
    const settings = loadSettings();
    const diskKeyInfo = getEmailInboxKey(cleanEmail);
    let state = activeInboxes.get(profileId);
    if (!state || state.email !== cleanEmail) {
      state = {
        email: cleanEmail,
        providerFamily: detectProviderFamilyFromEmail(cleanEmail, settings.smailproProvider),
        createdAtSec: Number(diskKeyInfo?.timestamp) || (Math.floor(Date.now() / 1000) - 300),
        key: String(diskKeyInfo?.key || ''),
        lastPollAt: 0,
        lastDeliveredOtp: '',
        lastDeliveredAt: 0,
        emptyPolls: 0,
        lastCloudRestoreAt: 0,
        readMids: new Map(),
        usedOtps: new Set()
      };
      activeInboxes.set(profileId, state);
    } else if (!state.key && diskKeyInfo?.key) {
      state.key = String(diskKeyInfo.key);
      if (diskKeyInfo.timestamp) state.createdAtSec = Number(diskKeyInfo.timestamp);
    }
    if (rejectedCode) {
      const rej = String(rejectedCode).trim();
      state.usedOtps.add(rej);
      if (state.lastDeliveredOtp === rej) {
        state.lastDeliveredOtp = '';
        state.lastDeliveredAt = 0;
      }
    }

    // If an OTP poll for this exact profile is already queued/in-flight, return cleanly instead of double-queuing
    if (otpPollInFlight.has(profileId)) {
      return {
        success: true,
        status: 'polling_otp',
        email: cleanEmail,
        message: `📨 กำลังเช็กกล่องจดหมาย SmailPro (${cleanEmail})...`
      };
    }

    // If we ALREADY extracted a valid non-rejected 6-digit OTP recently and the game is still asking for it
    // (e.g., previous push timed out or modal was still busy), immediately re-deliver it without burning an extra poll!
    const now = Date.now();
    if (state.lastDeliveredOtp && !state.usedOtps.has(state.lastDeliveredOtp) && (now - state.lastDeliveredAt >= 5500) && (now - state.lastDeliveredAt < 180000)) {
      state.lastDeliveredAt = now;
      return {
        success: true,
        status: 'otp_found',
        otpCode: state.lastDeliveredOtp,
        email: cleanEmail,
        message: `✅ ส่งรหัส OTP 6 หลัก (${state.lastDeliveredOtp}) จาก SmailPro เข้าเกมซ้ำให้อัตโนมัติ!`
      };
    }

    // Throttle SmailPro /inbox polling to once every 4.5s per profile
    if (now - state.lastPollAt < 4500) {
      return {
        success: true,
        status: 'polling_otp',
        email: cleanEmail,
        message: `📨 กำลังรออีเมลรหัส OTP 6 หลักจาก SmailPro (${cleanEmail})...`
      };
    }
    state.lastPollAt = now;

    const useWebFirst = settings.smailproAuthMode !== 'api_key' || Boolean(state.key) || !settings.smailproApiKey;

    const taskPromise = enqueueSmailProTask('otp', async () => {
      try {
        const fam = state.providerFamily;
        let messages = [];
        let usedWebForInbox = false;

        const canUseApiKeyForOtp = Boolean(settings.smailproApiKey && !apiKeyExhausted && settings.smailproAuthMode !== 'web');
        const canAttemptCloudRestore = () => Boolean(
          Date.now() - (state.lastCloudRestoreAt || 0) >= 45000 &&
          smailproCreateRateLimitUntil <= Date.now()
        );
        if (useWebFirst) {
          try {
            let webInbox;
            try {
              webInbox = await webFetchInboxMessages({
                email: cleanEmail,
                timestamp: state.createdAtSec,
                key: state.key
              });
            } catch (firstWebErr) {
              const isRateErr = Boolean(firstWebErr?.rateLimited || /429|slow\s*down|too\s*many/i.test(String(firstWebErr?.message || '')));
              if (!firstWebErr?.sessionExpired && !isRateErr && canAttemptCloudRestore()) {
                state.lastCloudRestoreAt = Date.now();
                state.emptyPolls = 0;
                console.log(`[SmailPro] ☁️🔄 ${cleanEmail}: กล่องจดหมายหลุดจากรายการ Active / คีย์หมดอายุ -> กำลัง Restore จาก Cloud History เพื่อรับ OTP...`);
                webInbox = await webFetchInboxMessages({
                  email: cleanEmail,
                  timestamp: state.createdAtSec,
                  key: '',
                  forceRestoreKey: true
                });
              } else {
                throw firstWebErr;
              }
            }
            if (webInbox.key) state.key = webInbox.key;
            if (webInbox.timestamp) state.createdAtSec = webInbox.timestamp;
            messages = webInbox.messages;
            usedWebForInbox = true;

            if (messages.length === 0) {
              state.emptyPolls = (state.emptyPolls || 0) + 1;
              if (state.emptyPolls >= 2 && canAttemptCloudRestore()) {
                state.lastCloudRestoreAt = Date.now();
                state.emptyPolls = 0;
                console.log(`[SmailPro] ☁️🔄 ${cleanEmail}: รอ OTP แล้วไม่พบข้อความ (เมลอาจอยู่ใน History Cloud) -> กด Restore อัตโนมัติเพื่อรับ OTP...`);
                const restoredInbox = await webFetchInboxMessages({
                  email: cleanEmail,
                  timestamp: state.createdAtSec,
                  key: '',
                  forceRestoreKey: true
                });
                if (restoredInbox) {
                  if (restoredInbox.key) state.key = restoredInbox.key;
                  if (restoredInbox.timestamp) state.createdAtSec = restoredInbox.timestamp;
                  messages = restoredInbox.messages;
                }
              }
            } else {
              state.emptyPolls = 0;
            }
          } catch (webErr) {
            if (!canUseApiKeyForOtp) throw webErr;
          }
        }

        if (!usedWebForInbox) {
          let inboxRes = null;
          try {
            if (fam === 'gmail') {
              inboxRes = await smailProGet('/v1/temp_gmail/inbox', {
                email: cleanEmail,
                timestamp: state.createdAtSec
              });
            } else if (fam === 'outlook') {
              inboxRes = await smailProGet('/v1/temp_outlook/inbox', {
                email: cleanEmail,
                timestamp: state.createdAtSec
              });
            } else {
              inboxRes = await smailProGet('/v1/temp_email/inbox', {
                email: cleanEmail
              });
            }
            messages = Array.isArray(inboxRes?.messages) ? inboxRes.messages : [];
          } catch (apiErr) {
            if (/402|Insufficient credit/i.test(String(apiErr.message || ''))) {
              apiKeyExhausted = true;
              if (!useWebFirst) {
                const webInbox = await webFetchInboxMessages({
                  email: cleanEmail,
                  timestamp: state.createdAtSec,
                  key: state.key
                });
                if (webInbox.key) state.key = webInbox.key;
                if (webInbox.timestamp) state.createdAtSec = webInbox.timestamp;
                messages = webInbox.messages;
                usedWebForInbox = true;
              } else {
                throw apiErr;
              }
            } else {
              throw apiErr;
            }
          }
        }

        const isVerifyEmailMeta = (m) => /night\s*camp|nightcamp|aetheria|verify|verification|ยืนยัน|รหัส|e-mail code|otp|code/i.test(
          String(m?.textSubject || '') + ' ' + String(m?.textFrom || '')
        );
        const sortedMessages = [...messages].sort((a, b) => {
          const aMatch = isVerifyEmailMeta(a) ? 1 : 0;
          const bMatch = isVerifyEmailMeta(b) ? 1 : 0;
          if (aMatch !== bMatch) return bMatch - aMatch;
          const aTime = Date.parse(String(a?.textDate || '')) || Number(a?.timestamp || 0) || 0;
          const bTime = Date.parse(String(b?.textDate || '')) || Number(b?.timestamp || 0) || 0;
          return bTime - aTime;
        });

        for (const msg of sortedMessages) {
          const mid = String(msg?.mid || '').trim();
          const subj = String(msg?.textSubject || '');
          const from = String(msg?.textFrom || '');
          const inlineBody = String(msg?.textBody || msg?.body || msg?.html || '');
          const matchesHeader = isVerifyEmailMeta(msg);

          // Skip obvious promotional/old unrelated messages in recycled pool inboxes before making any /app/message request
          if (!matchesHeader && sortedMessages.length > 1) {
            continue;
          }

          // 1. Check if the 6-digit OTP is already in the subject line or inline body preview
          if (matchesHeader) {
            const quickText = inlineBody ? `${subj} ${stripHtmlToText(inlineBody)}` : subj;
            const subjCode = extractSixDigitOtpFromText(quickText, state.usedOtps);
            if (subjCode) {
              // CRITICAL FIX: Do NOT add `subjCode` to `state.usedOtps` here!
              // Only blacklist a code when Nightcamp explicitly rejects it (`rejectedCode`),
              // so if a push times out or modal is busy, we can reliably re-deliver the valid OTP!
              state.emptyPolls = 0;
              state.lastDeliveredOtp = subjCode;
              state.lastDeliveredAt = Date.now();
              return {
                success: true,
                status: 'otp_found',
                otpCode: subjCode,
                email: cleanEmail,
                message: `✅ ดึงรหัส OTP 6 หลัก (${subjCode}) จาก SmailPro สำเร็จ!`
              };
            }
          }

          if (!mid) continue;

          // 2. Fetch full message body (only cache non-empty bodies so transient errors never poison `readMids`!)
          let bodyHtml = state.readMids.get(mid);
          if (!bodyHtml) {
            if (usedWebForInbox) {
              bodyHtml = await webFetchMessageBody({ email: cleanEmail, mid, key: state.key });
            } else {
              let msgRes = null;
              if (fam === 'gmail') {
                msgRes = await smailProGet('/v1/temp_gmail/message', { email: cleanEmail, mid });
              } else if (fam === 'outlook') {
                msgRes = await smailProGet('/v1/temp_outlook/message', { email: cleanEmail, mid });
              } else {
                msgRes = await smailProGet('/v1/temp_email/message', { email: cleanEmail, mid });
              }
              bodyHtml = String(msgRes?.body || '');
            }
            if (bodyHtml && String(bodyHtml).trim().length > 0) {
              state.readMids.set(mid, bodyHtml);
            }
          }

          const plain = stripHtmlToText(bodyHtml);
          const combined = `${from} ${subj} ${plain}`;
          if (!/night\s*camp|nightcamp|aetheria|verify|verification|ยืนยัน|รหัส|otp|code/i.test(combined) && sortedMessages.length > 1) {
            continue;
          }
          const otpCode = extractSixDigitOtpFromText(`${subj} ${plain}`, state.usedOtps);
          if (otpCode) {
            // CRITICAL FIX: Do NOT blacklist `otpCode` into `state.usedOtps` until Nightcamp rejects it!
            state.emptyPolls = 0;
            state.lastDeliveredOtp = otpCode;
            state.lastDeliveredAt = Date.now();
            return {
              success: true,
              status: 'otp_found',
              otpCode,
              email: cleanEmail,
              message: `✅ ดึงรหัส OTP 6 หลัก (${otpCode}) จาก SmailPro สำเร็จ!`
            };
          }
        }

        return {
          success: true,
          status: 'polling_otp',
          email: cleanEmail,
          message: `📨 กำลังเช็กกล่องจดหมาย SmailPro (${cleanEmail}) · พบ ${messages.length} ข้อความ...`
        };
      } catch (err) {
        const rlErr = err?.rateLimited ? err : recordSmailProRateLimit(err, { scope: 'inbox' });
        if (rlErr) {
          state.lastPollAt = Date.now() + Math.max(0, rlErr.retryAfterMs - 4500);
          return {
            success: true,
            status: 'polling_otp',
            email: cleanEmail,
            message: `⏳ SmailPro ติดคูลดาวน์ชั่วคราว — รออัตโนมัติอีก ${rlErr.retryAfterSec} วินาที แล้วระบบจะเช็กรหัส OTP ต่อให้เอง...`
          };
        }
        const isTransientTimeout = Boolean(
          err?.statusCode === 408 ||
          err?.status === 408 ||
          /inbox fetch timeout|ไม่สามารถติดต่อ SmailPro \/app\/inbox|timeout/i.test(String(err?.message || ''))
        );
        if (isTransientTimeout && !err?.sessionExpired) {
          return {
            success: true,
            status: 'polling_otp',
            email: cleanEmail,
            message: '⏳ กล่องจดหมาย SmailPro ตอบช้าชั่วคราว — กำลังเช็ก OTP ใหม่อัตโนมัติ...'
          };
        }
        return {
          success: false,
          status: err.sessionExpired ? 'session_expired' : 'polling_otp',
          sessionExpired: Boolean(err.sessionExpired),
          email: cleanEmail,
          message: err.sessionExpired
            ? String(err.message)
            : `⚠️ SmailPro OTP: ${err.message}`
        };
      }
    });

    otpPollInFlight.set(profileId, taskPromise);
    try {
      return await taskPromise;
    } finally {
      if (otpPollInFlight.get(profileId) === taskPromise) {
        otpPollInFlight.delete(profileId);
      }
    }
  }

  async function openWebLoginWindow({ stayOnHome = false } = {}) {
    if (!browserModeRef || typeof browserModeRef.smailproWebAction !== 'function') {
      return { success: false, error: 'ระบบ Browser Mode ยังไม่พร้อมใช้งาน' };
    }
    const s = loadSettings();
    const res = await browserModeRef.smailproWebAction({
      action: 'open-login',
      stayOnHome,
      cookieHeader: s.smailproWebCookie
    });
    if (res && res.success) {
      onWebSessionHarvested(res);
    }
    return res;
  }

  async function checkWebSession({ ensureTab = false, cookieHeader = '' } = {}) {
    const cleanInject = String(cookieHeader || '').trim();
    const s = loadSettings();
    const isNewManualCookie = Boolean(cleanInject && cleanInject !== String(s.smailproWebCookie || '').trim());
    if (isNewManualCookie) {
      saveSettings({ smailproWebCookie: cleanInject, mode: 'smailpro', smailproAuthMode: 'web' });
    }
    let tabRes = null;
    if (browserModeRef && typeof browserModeRef.smailproWebAction === 'function') {
      try {
        tabRes = await Promise.race([
          browserModeRef.smailproWebAction({
            action: isNewManualCookie ? 'inject-cookies' : 'check-session',
            ensureTab,
            cookieHeader: isNewManualCookie ? cleanInject : ''
          }),
          new Promise(r => setTimeout(() => r(null), 4500))
        ]);
        if (tabRes && tabRes.success && tabRes.host === 'smailpro.com') {
          onWebSessionHarvested(tabRes);
        }
      } catch (_) {}
    }
    const liveRes = await verifySmailProWebSessionLive({ force: true, allowTabRefresh: true });
    const latest = loadSettings();
    return {
      ...(tabRes || {}),
      success: true,
      isLoggedIn: Boolean(liveRes.isLoggedIn),
      isPremium: Boolean(liveRes.isPremium),
      sessionExpired: Boolean(liveRes.sessionExpired),
      error: liveRes.ok ? '' : (liveRes.error || ''),
      settings: latest
    };
  }

  async function testWebCreate({ provider = 'auto', addressType = 'real', server = 'auto', cookieHeader = '' } = {}) {
    try {
      if (cookieHeader) {
        await checkWebSession({ ensureTab: true, cookieHeader });
      }
      const fam = provider === 'gmail' ? 'gmail' : (provider === 'temp_email' ? 'temp_email' : 'outlook');
      const srv = (server && server !== 'auto') ? String(server) : '2';
      const created = await requestOneSmailProWebEmail({
        providerFamily: fam,
        addressType: addressType === 'alias' ? 'alias' : 'real',
        server: srv
      });
      if (created && created.email) {
        saveSettings({ mode: 'smailpro', smailproAuthMode: 'web' });
        const latest = loadSettings();
        return {
          success: true,
          email: created.email,
          providerFamily: created.providerFamily,
          isLoggedIn: latest.smailproWebLoggedIn,
          isPremium: latest.smailproWebIsPremium,
          message: `✅ ดึงอีเมลจาก SmailPro Web ${latest.smailproWebIsPremium ? '👑 Premium' : ''} สำเร็จ! (${created.email}) — ไม่เสีย API Credit!`
        };
      }
      return { success: false, error: 'ไม่ได้รับอีเมลจาก SmailPro Web' };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  async function testApiKey({ apiKey, provider = 'auto', addressType = 'real' }) {
    const cleanKey = String(apiKey || '').trim();
    if (!cleanKey) {
      return { success: false, error: 'กรุณากรอก SmailPro API Key ก่อนกดทดสอบ' };
    }
    const fam = provider === 'outlook' ? 'outlook' : (provider === 'temp_email' ? 'temp_email' : 'gmail');
    try {
      const res = await requestOneSmailProEmail({
        providerFamily: fam,
        addressType: addressType === 'alias' ? 'alias' : 'real',
        apiKey: cleanKey
      });
      if (res && res.email) {
        return {
          success: true,
          email: res.email,
          providerFamily: res.providerFamily,
          message: `✅ เชื่อมต่อ SmailPro API สำเร็จ! ทดสอบดึงอีเมล: ${res.email}`
        };
      }
      return { success: false, error: 'เชื่อมต่อได้แต่ไม่ได้รับอีเมลกลับมา' };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  function getStatusSummary() {
    const settings = loadSettings();
    if (settings.mode === 'smailpro' && settings.smailproAuthMode !== 'api_key' && !settings.smailproWebLoggedIn && settings.smailproWebCookie && (Date.now() - lastLiveSessionVerifyAt > 45000)) {
      verifySmailProWebSessionLive({ force: false, allowTabRefresh: true }).catch(() => {});
    }
    const reg = loadRegistry();
    const mergedAccounts = mergeWithOwnerCentralDbAccounts(reg.accounts);
    const { usedEmails: centralDbUsed } = readOwnerCentralDbAccounts();
    const totalUsedSet = new Set([
      ...reg.usedEmails.map(e => String(e || '').toLowerCase()),
      ...Array.from(centralDbUsed),
      ...Array.from(centralRestoredEmailsCache)
    ]);
    const isWebSessionDisconnected = Boolean(
      settings.mode === 'smailpro' &&
      settings.smailproAuthMode !== 'api_key' &&
      !settings.smailproWebLoggedIn &&
      !settings.smailproWebCookie &&
      !settings.smailproApiKey
    );
    return {
      settings,
      effectiveMode: getMode(),
      sessionAlert: {
        sessionExpired: Boolean(settings.enabled && isWebSessionDisconnected),
        isDisconnected: isWebSessionDisconnected,
        isLoggedIn: Boolean(settings.smailproWebLoggedIn || settings.smailproWebCookie),
        isPremium: Boolean(settings.smailproWebIsPremium),
        checkedAt: Number(settings.smailproWebCheckedAt) || 0,
        message: isWebSessionDisconnected
          ? (sessionDisconnectAlert || '⚠️ บัญชี SmailPro หลุด / เซสชันหมดอายุ! กรุณากดปุ่ม "🌐 เปิดหน้าเว็บ SmailPro เพื่อ Login" เพื่อเข้าสู่ระบบใหม่')
          : ''
      },
      stats: {
        totalUsedEmails: totalUsedSet.size,
        totalRegisteredAccounts: mergedAccounts.filter(a => a.password).length,
        totalTrackedAccounts: mergedAccounts.length,
        txtExportPath: txtExportFile
      },
      accounts: mergedAccounts.slice(0, 300)
    };
  }

  function exportAccountsText() {
    const reg = loadRegistry();
    const all = mergeWithOwnerCentralDbAccounts(reg.accounts);
    writeTxtExport(reg.accounts);
    const lines = [
      '# ==========================================================================',
      '# Nightcamp Registered Email & SmailPro Accounts (ID | Password | Email)',
      `# ส่งออกเมื่อ: ${new Date().toLocaleString('th-TH')} (ทั้งหมด ${all.length} บัญชี)`,
      '# รูปแบบ: ID | Password | Email | ระบบเมล | ชื่อตัวละคร | เครื่อง | เวลา',
      '# =========================================================================='
    ];
    for (const a of all) {
      if (!a || (!a.username && !a.email)) continue;
      const id = String(a.username || a.email || '').trim();
      const pass = String(a.password || '').trim();
      const prevList = Array.isArray(a.previousPasswords)
        ? a.previousPasswords.map(x => String(x || '').trim()).filter(x => x && x !== pass)
        : [];
      const passDisplay = prevList.length > 0 ? `${pass} (รหัสเดิม: ${prevList.join(', ')})` : pass;
      const email = String(a.email || a.username || '').trim();
      const prov = String(a.provider || 'smailpro').trim();
      const ch = String(a.charName || '-').trim();
      const mach = String(a.machineName || '-').trim();
      const dt = a.updatedAt ? new Date(a.updatedAt).toLocaleString('th-TH') : '-';
      lines.push(`${id} | ${passDisplay} | ${email} | ${prov} | ${ch} | ${mach} | ${dt}`);
    }
    return lines.join('\r\n') + '\r\n';
  }

  setTimeout(() => {
    const s = loadSettings();
    if (s.mode === 'smailpro' || s.smailproWebCookie) {
      verifySmailProWebSessionLive({ force: false, allowTabRefresh: true }).catch(() => {});
    }
  }, 1200);

  return {
    setBrowserMode,
    onWebSessionHarvested,
    loadSettings,
    saveSettings,
    getMode,
    verifySmailProWebSessionLive,
    isEmailUsedLocally,
    findKnownPasswordForEmail,
    allocateUniqueSmailProEmail,
    getCreateCooldownState,
    pollOtp,
    recordRegisteredAccount,
    recordAccountLocally,
    openWebLoginWindow,
    checkWebSession,
    testWebCreate,
    testApiKey,
    getStatusSummary,
    exportAccountsText,
    syncSmailProCloudHistory,
    findEmailByMaskOrHistory,
    maskNightcampEmail,
    isKnownManagedEmail,
    markProfileEmailVerified,
    getProtectedActiveEmails,
    buildSmailProRestorePlan,
    isNightcampAllowedSignupEmail,
    isPlusAliasEmail
  };
}

module.exports = {
  createSmailProService,
  emailToCentralLockProfileId,
  buildSmailProRestorePlan,
  isNightcampAllowedSignupEmail,
  isPlusAliasEmail
};
