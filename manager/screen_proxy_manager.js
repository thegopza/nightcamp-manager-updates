'use strict';
// manager/screen_proxy_manager.js
// Per-Screen IP Queue (1 IP : 6 Screens default) & Local Per-Profile Split-Tunnel Proxy Forwarder
const http = require('http');
const https = require('https');
const net = require('net');
const tls = require('tls');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { createAssetCache } = require('./asset_cache');
const { formatProxySessionUser } = require('./proxy_register');

const DEFAULT_MAX_SCREENS_PER_IP = 6;
const LEASE_TTL_MS = 180000;
const FORCE_DISABLE_REVISION = '2026-10-21-off';

const DEAD_NIGHTCAMP_CLOUDFRONT_HOSTS = new Set([
  'd16451u9424p9b.cloudfront.net',
  'd1feuao0oi57id.cloudfront.net',
  'd1usbv5dlg0l6l.cloudfront.net',
  'd2997ztpjqsywh.cloudfront.net',
  'd2a61hdgyafpnr.cloudfront.net',
  'd3r3u4zj8ommjo.cloudfront.net',
  'dnz5iv5aadxe3.cloudfront.net',
  'dyshge8p0zgba.cloudfront.net'
]);

const DIRECT_STATIC_NIGHTCAMP_HOSTS = new Set([
  'play.nightcamp.app',
  'cdn.nightcamp.app'
]);

const DYNAMIC_DEAD_HOST_TTL_MS = 6 * 60 * 60 * 1000;
const DYNAMIC_DEAD_HOST_FAIL_WINDOW_MS = 10 * 60 * 1000;
const DYNAMIC_DEAD_HOST_THRESHOLD = 2;
const DYNAMIC_DEAD_HOST_MAX_ENTRIES = 200;

const CORE_LIVE_HOSTS = new Set([
  'nightcamp.app',
  'play.nightcamp.app',
  'cdn.nightcamp.app',
  'nightfall.nightcamp.app',
  'moonlight.nightcamp.app',
  'stardust.nightcamp.app',
  'sunflare.nightcamp.app',
  'challenges.cloudflare.com',
  'api.ipify.org',
  'www.google.com',
  'www.gstatic.com',
  'accounts.google.com',
  'login.live.com',
  'outlook.live.com',
  'appleid.apple.com',
  'www.icloud.com'
]);

function isCoreLiveHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/:\d+$/, '').trim();
  if (!h) return false;
  return CORE_LIVE_HOSTS.has(h) || h.endsWith('.nightcamp.app') || isChallengeVerificationHost(h) || h.endsWith('.gstatic.com');
}

function isChallengeVerificationHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/:\d+$/, '').trim();
  if (!h) return false;
  return (
    h === 'challenges.cloudflare.com' ||
    h.endsWith('.challenges.cloudflare.com') ||
    h === 'www.google.com' ||
    h === 'recaptcha.net' ||
    h.endsWith('.recaptcha.net')
  );
}

function isDeadCloudfrontHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/:\d+$/, '').trim();
  return Boolean(h && DEAD_NIGHTCAMP_CLOUDFRONT_HOSTS.has(h));
}

function parseConnectAuthority(rawUrl, defaultPort = 443) {
  let s = String(rawUrl || '').trim();
  if (!s) return { targetHost: '', targetPort: defaultPort };
  let host = s;
  let port = defaultPort;
  if (s.startsWith('[')) {
    const closeIdx = s.indexOf(']');
    if (closeIdx !== -1) {
      host = s.slice(1, closeIdx);
      const rest = s.slice(closeIdx + 1);
      if (rest.startsWith(':') && /^\d+$/.test(rest.slice(1))) {
        port = Number(rest.slice(1)) || defaultPort;
      }
      return { targetHost: host.trim(), targetPort: port };
    }
  }
  const colonIdx = s.lastIndexOf(':');
  if (colonIdx > 0) {
    const portPart = s.slice(colonIdx + 1);
    if (/^\d+$/.test(portPart)) {
      host = s.slice(0, colonIdx);
      port = Number(portPart) || defaultPort;
    }
  }
  return { targetHost: host.trim(), targetPort: port };
}

function bridgeTunnelSockets(clientSocket, upstream, { idleTimeoutMs = 180000 } = {}) {
  if (!clientSocket || !upstream) return;
  try { clientSocket.allowHalfOpen = false; } catch (_) {}
  try { upstream.allowHalfOpen = false; } catch (_) {}

  let tornDown = false;
  let endTimer = null;
  const destroySock = (s, forceReset) => {
    if (!s || s.destroyed) return;
    try {
      if (forceReset && typeof s.resetAndDestroy === 'function') s.resetAndDestroy();
      else s.destroy();
    } catch (_) {
      try { s.destroy(); } catch (__) {}
    }
  };
  const teardown = (forceReset = false) => {
    if (tornDown) return;
    tornDown = true;
    if (endTimer) {
      clearTimeout(endTimer);
      endTimer = null;
    }
    try { clientSocket.unpipe(upstream); } catch (_) {}
    try { upstream.unpipe(clientSocket); } catch (_) {}
    const resetClient = Boolean(forceReset || (clientSocket.writableEnded && !clientSocket.destroyed));
    const resetUpstream = Boolean(forceReset || (upstream.writableEnded && !upstream.destroyed));
    destroySock(clientSocket, resetClient);
    destroySock(upstream, resetUpstream);
  };

  const scheduleEndTeardown = () => {
    if (tornDown || endTimer) return;
    endTimer = setTimeout(() => teardown(true), 1000);
    endTimer.unref?.();
  };

  if (idleTimeoutMs > 0) {
    try { clientSocket.setTimeout(idleTimeoutMs, () => teardown(true)); } catch (_) {}
    try { upstream.setTimeout(idleTimeoutMs, () => teardown(true)); } catch (_) {}
  }

  upstream.once('error', () => teardown(false));
  clientSocket.once('error', () => teardown(false));
  upstream.once('close', () => teardown(false));
  clientSocket.once('close', () => teardown(false));
  upstream.once('end', scheduleEndTeardown);
  clientSocket.once('end', scheduleEndTeardown);

  upstream.pipe(clientSocket);
  clientSocket.pipe(upstream);
}


function isGameOrIpCheckHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/:\d+$/, '');
  if (!h || isDeadCloudfrontHost(h) || DIRECT_STATIC_NIGHTCAMP_HOSTS.has(h)) return false;
  return (
    h === 'nightcamp.app' ||
    h.endsWith('.nightcamp.app') ||
    h.endsWith('.challenges.cloudflare.com') ||
    h === 'challenges.cloudflare.com' ||
    h === 'www.google.com' ||
    h === 'recaptcha.net' ||
    h.endsWith('.recaptcha.net') ||
    h === 'api.ipify.org' ||
    h === 'live.com' ||
    h.endsWith('.live.com') ||
    h === 'live.net' ||
    h.endsWith('.live.net') ||
    h === 'passport.net' ||
    h.endsWith('.passport.net') ||
    h === 'microsoft.com' ||
    h.endsWith('.microsoft.com') ||
    h === 'microsoftonline.com' ||
    h.endsWith('.microsoftonline.com') ||
    h === 'cloud.microsoft' ||
    h.endsWith('.cloud.microsoft') ||
    h === 'office.com' ||
    h.endsWith('.office.com') ||
    h === 'office365.com' ||
    h.endsWith('.office365.com') ||
    h === 'office.net' ||
    h.endsWith('.office.net') ||
    h === 'msauth.net' ||
    h.endsWith('.msauth.net') ||
    h === 'msftauth.net' ||
    h.endsWith('.msftauth.net') ||
    h === 'msftauthimages.net' ||
    h.endsWith('.msftauthimages.net') ||
    h === 'msidentity.com' ||
    h.endsWith('.msidentity.com') ||
    h === 'msecnd.net' ||
    h.endsWith('.msecnd.net') ||
    h === 'gfx.ms' ||
    h.endsWith('.gfx.ms') ||
    h === 'onestore.ms' ||
    h.endsWith('.onestore.ms') ||
    h === 's-microsoft.com' ||
    h.endsWith('.s-microsoft.com') ||
    h === 'clarity.ms' ||
    h.endsWith('.clarity.ms') ||
    h === 'arkoselabs.com' ||
    h.endsWith('.arkoselabs.com') ||
    h === 'funcaptcha.com' ||
    h.endsWith('.funcaptcha.com') ||
    h === 'hsprotect.net' ||
    h.endsWith('.hsprotect.net')
  );
}

function parseProxyPoolText(rawInput, defaultMaxScreens = DEFAULT_MAX_SCREENS_PER_IP) {
  const maxPerIp = Math.max(1, Math.min(20, Number(defaultMaxScreens) || DEFAULT_MAX_SCREENS_PER_IP));
  let lines = [];
  if (typeof rawInput === 'string') {
    lines = rawInput.split(/\r?\n/);
  } else if (Array.isArray(rawInput)) {
    lines = rawInput;
  } else if (rawInput && typeof rawInput === 'object') {
    if (Array.isArray(rawInput.proxies)) lines = rawInput.proxies;
    else if (typeof rawInput.rawText === 'string') lines = rawInput.rawText.split(/\r?\n/);
  }

  const seen = new Set();
  const out = [];
  for (const item of lines) {
    let scheme = 'http', host = '', port = 0, user = '', pass = '', labelIp = '', itemMax = maxPerIp, enabled = true;
    if (typeof item === 'string') {
      let s = item.trim();
      if (!s || s.startsWith('#') || s.startsWith('//')) continue;
      const schemeMatch = s.match(/^(https?|socks5):\/\//i);
      if (schemeMatch) {
        scheme = schemeMatch[1].toLowerCase() === 'socks5' ? 'socks5' : 'http';
        s = s.slice(schemeMatch[0].length);
      }
      if (s.includes('@')) {
        const atIdx = s.lastIndexOf('@');
        const left = s.slice(0, atIdx);
        const right = s.slice(atIdx + 1);
        const leftParts = left.split(':');
        const rightParts = right.split(':');
        if (rightParts.length === 2 && /^\d+$/.test(rightParts[1])) {
          host = rightParts[0].trim();
          port = Number(rightParts[1]);
          user = leftParts[0] || '';
          pass = leftParts.slice(1).join(':') || '';
        } else if (leftParts.length === 2 && /^\d+$/.test(leftParts[1])) {
          host = leftParts[0].trim();
          port = Number(leftParts[1]);
          user = rightParts[0] || '';
          pass = rightParts.slice(1).join(':') || '';
        }
      } else {
        const parts = s.split(':');
        if (parts.length >= 2 && /^\d+$/.test(parts[1])) {
          host = parts[0].trim();
          port = Number(parts[1]);
          if (parts.length >= 4) {
            user = parts[2];
            pass = parts.slice(3).join(':');
          } else if (parts.length === 3) {
            user = parts[2];
          }
        }
      }
      labelIp = host;
    } else if (item && typeof item === 'object') {
      if (item.enabled === false) enabled = false;
      scheme = String(item.scheme || 'http').toLowerCase() === 'socks5' ? 'socks5' : 'http';
      host = String(item.host || item.proxyHost || item.ip || '').trim();
      port = Number(item.port || item.proxyPort || 0);
      user = String(item.user ?? item.proxyUser ?? '').trim();
      pass = String(item.pass ?? item.proxyPass ?? '');
      labelIp = String(item.labelIp || item.ip || host).trim();
      if (Number.isInteger(item.maxScreens) && item.maxScreens >= 1 && item.maxScreens <= 20) {
        itemMax = item.maxScreens;
      }
    }
    if (!host || !/^[A-Za-z0-9.-]{1,253}$/.test(host) || !Number.isInteger(port) || port < 1 || port > 65535) continue;
    const proxyId = 'px_' + crypto.createHash('sha256').update(`${scheme}|${host.toLowerCase()}|${port}|${user}`).digest('hex').slice(0, 24);
    if (seen.has(proxyId)) continue;
    seen.add(proxyId);
    out.push({
      proxyId,
      sortOrder: out.length,
      scheme,
      protocol: scheme,
      host,
      proxyHost: host,
      port,
      proxyPort: port,
      user,
      proxyUser: user,
      pass,
      proxyPass: pass,
      labelIp: labelIp || host,
      maxScreens: itemMax,
      enabled
    });
  }
  const TH_BACKUP_SUBNETS = new Set(['87.82.53', '82.119.203', '62.105.204', '62.105.205']);
  const ASIA_PRIMARY_SUBNETS = new Set([
    '104.252.149', '104.252.140', '104.253.155',
    '119.42.36', '119.42.39',
    '45.38.111', '45.39.73', '45.39.75',
    '82.29.223', '82.21.231',
    '92.113.231', '92.113.236', '92.113.241', '92.113.246',
    '104.252.113', '13.143.113', '13.143.127'
  ]);
  const getTier = (h) => {
    const prefix = String(h || '').trim().split('.').slice(0, 3).join('.');
    if (ASIA_PRIMARY_SUBNETS.has(prefix)) return 0;
    if (TH_BACKUP_SUBNETS.has(prefix)) return 2;
    return 1;
  };
  if (out.some(p => getTier(p.host) === 2)) {
    out.sort((a, b) => (getTier(a.host) - getTier(b.host)) || (a.sortOrder - b.sortOrder));
    for (let i = 0; i < out.length; i++) out[i].sortOrder = i;
  }
  return out;
}

function connectViaHttpProxy({ proxyHost, proxyPort, proxyUser, proxyPass, targetHost, targetPort, timeoutMs = 12000 }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const headers = { Host: `${targetHost}:${targetPort}` };
    if (proxyUser || proxyPass) {
      headers['Proxy-Authorization'] = 'Basic ' + Buffer.from(`${proxyUser || ''}:${proxyPass || ''}`).toString('base64');
    }
    const req = http.request({
      host: proxyHost,
      port: proxyPort,
      method: 'CONNECT',
      path: `${targetHost}:${targetPort}`,
      headers,
      timeout: timeoutMs
    });
    const fail = err => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      req.destroy();
      reject(err instanceof Error ? err : new Error(String(err)));
    };
    const timer = setTimeout(() => fail(new Error('UPSTREAM_PROXY_TIMEOUT')), timeoutMs);
    timer.unref?.();
    req.on('connect', (res, socket, head) => {
      if (settled) {
        socket.destroy();
        return;
      }
      if (res.statusCode !== 200) {
        socket.destroy();
        const wsReason = String(res.headers?.['x-webshare-reason'] || '').trim().toLowerCase();
        if (wsReason === 'target_connect_resolve_failed' || /resolve_failed|target_dns/i.test(wsReason)) {
          const err = new Error(`TARGET_RESOLVE_FAILED_${res.statusCode}`);
          err.isTargetError = true;
          err.webshareReason = wsReason;
          return fail(err);
        }
        if (wsReason === 'target_connect_timeout') {
          const err = new Error('UPSTREAM_PROXY_TARGET_CONNECT_TIMEOUT_502');
          err.isTargetConnectTimeout = true;
          err.webshareReason = wsReason;
          return fail(err);
        }
        if (res.statusCode === 429 && wsReason === 'client_connect_high_concurrency') {
          const err = new Error('UPSTREAM_PROXY_HTTP_429_CONCURRENCY');
          err.isConcurrencyLimit = true;
          err.webshareReason = wsReason;
          return fail(err);
        }
        return fail(new Error(`UPSTREAM_PROXY_HTTP_${res.statusCode}`));
      }
      settled = true;
      clearTimeout(timer);
      socket.setTimeout(0);
      socket.setNoDelay(true);
      try { socket.setKeepAlive(true, 15000); } catch (_) {}
      resolve({ socket, head });
    });
    req.on('timeout', () => fail(new Error('UPSTREAM_PROXY_TIMEOUT')));
    req.on('error', err => fail(err));
    req.end();
  });
}

function connectViaSocks5Proxy({ proxyHost, proxyPort, proxyUser, proxyPass, targetHost, targetPort, timeoutMs = 12000 }) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const socket = net.connect({ host: proxyHost, port: proxyPort });
    const fail = err => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      reject(err instanceof Error ? err : new Error(String(err)));
    };
    const timer = setTimeout(() => fail(new Error('SOCKS5_PROXY_TIMEOUT')), timeoutMs);
    timer.unref?.();

    let buf = Buffer.alloc(0);
    let stage = 'greeting';
    const hasAuth = Boolean(proxyUser || proxyPass);

    function sendConnectCmd() {
      stage = 'connect';
      const hostBytes = Buffer.from(targetHost, 'utf8');
      const req = Buffer.alloc(4 + 1 + hostBytes.length + 2);
      req[0] = 0x05;
      req[1] = 0x01; // CONNECT
      req[2] = 0x00;
      req[3] = 0x03; // DOMAINNAME
      req[4] = hostBytes.length;
      hostBytes.copy(req, 5);
      req.writeUInt16BE(Number(targetPort), 5 + hostBytes.length);
      socket.write(req);
    }

    socket.once('connect', () => {
      socket.setNoDelay(true);
      try { socket.setKeepAlive(true, 15000); } catch (_) {}
      if (hasAuth) {
        socket.write(Buffer.from([0x05, 0x02, 0x00, 0x02]));
      } else {
        socket.write(Buffer.from([0x05, 0x01, 0x00]));
      }
    });

    const onData = chunk => {
      buf = Buffer.concat([buf, chunk]);
      if (stage === 'greeting') {
        if (buf.length < 2) return;
        if (buf[0] !== 0x05) return fail(new Error('SOCKS5_BAD_VERSION'));
        const method = buf[1];
        buf = buf.slice(2);
        if (method === 0x00) {
          sendConnectCmd();
        } else if (method === 0x02 && hasAuth) {
          stage = 'auth';
          const uBytes = Buffer.from(String(proxyUser || ''), 'utf8');
          const pBytes = Buffer.from(String(proxyPass || ''), 'utf8');
          const authPacket = Buffer.concat([
            Buffer.from([0x01, uBytes.length]),
            uBytes,
            Buffer.from([pBytes.length]),
            pBytes
          ]);
          socket.write(authPacket);
        } else {
          return fail(new Error('SOCKS5_AUTH_METHOD_UNSUPPORTED'));
        }
      }
      if (stage === 'auth') {
        if (buf.length < 2) return;
        const status = buf[1];
        buf = buf.slice(2);
        if (status !== 0x00) return fail(new Error('SOCKS5_AUTH_REJECTED'));
        sendConnectCmd();
      }
      if (stage === 'connect') {
        if (buf.length < 4) return;
        if (buf[1] !== 0x00) return fail(new Error(`SOCKS5_CONNECT_FAILED_${buf[1]}`));
        const atyp = buf[3];
        let needed = 4;
        if (atyp === 0x01) needed += 4 + 2;
        else if (atyp === 0x03) {
          if (buf.length < 5) return;
          needed += 1 + buf[4] + 2;
        } else if (atyp === 0x04) needed += 16 + 2;
        else return fail(new Error('SOCKS5_BAD_ATYP'));
        if (buf.length < needed) return;
        const head = buf.slice(needed);
        socket.removeListener('data', onData);
        settled = true;
        clearTimeout(timer);
        socket.setTimeout(0);
        resolve({ socket, head });
      }
    };

    socket.on('data', onData);
    socket.on('error', fail);
  });
}

const DEFAULT_TUNNEL_CONNECT_TIMEOUTS_MS = [8000, 11000];
const DEFAULT_TUNNEL_RETRY_DELAYS_MS = [900, 1800];
const DEFAULT_TUNNEL_429_DELAYS_MS = [900, 1800];

function normalizeTimeoutsMs(raw, fallback = DEFAULT_TUNNEL_CONNECT_TIMEOUTS_MS, min = 2000, max = 15000) {
  if (!Array.isArray(raw) || raw.length === 0) return [...fallback];
  const out = raw
    .map((v, idx) => {
      const num = Number(v);
      if (!Number.isFinite(num)) return fallback[Math.min(idx, fallback.length - 1)];
      return Math.max(min, Math.min(max, Math.round(num)));
    })
    .filter(v => Number.isFinite(v));
  return out.length > 0 ? out : [...fallback];
}

function normalizeRetryDelaysMs(raw, fallback = DEFAULT_TUNNEL_RETRY_DELAYS_MS, min = 50, max = 10000) {
  if (!Array.isArray(raw) || raw.length === 0) return [...fallback];
  const out = raw
    .map((v, idx) => {
      const num = Number(v);
      if (!Number.isFinite(num)) return fallback[Math.min(idx, fallback.length - 1)];
      return Math.max(min, Math.min(max, Math.round(num)));
    })
    .filter(v => Number.isFinite(v));
  return out.length > 0 ? out : [...fallback];
}

function getIpv4Subnet24(hostOrIp) {
  const m = String(hostOrIp || '').trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/);
  if (!m) return null;
  return `${m[1]}.${m[2]}.${m[3]}`;
}

function classifyUpstreamErrorCode(err) {
  const msg = String(err && err.message ? err.message : (err || '')).trim();
  if (/TARGET_RESOLVE_FAILED/i.test(msg)) return 'TARGET_RESOLVE_FAILED';
  if (/UPSTREAM_PROXY_HTTP_429_CONCURRENCY/i.test(msg)) return 'UPSTREAM_PROXY_HTTP_429_CONCURRENCY';
  if (/UPSTREAM_PROXY_TARGET_CONNECT_TIMEOUT|UPSTREAM_PROXY_TIMEOUT|SOCKS5_PROXY_TIMEOUT|ETIMEDOUT|ESOCKETTIMEDOUT|DAEMON_TIMEOUT/i.test(msg)) {
    return 'UPSTREAM_PROXY_TIMEOUT';
  }
  if (/UPSTREAM_PROXY_HTTP_502/i.test(msg)) return 'UPSTREAM_PROXY_HTTP_502';
  if (/UPSTREAM_PROXY_HTTP_429/i.test(msg)) return 'UPSTREAM_PROXY_HTTP_429';
  if (/UPSTREAM_PROXY_HTTP_503/i.test(msg)) return 'UPSTREAM_PROXY_HTTP_503';
  return 'UPSTREAM_PROXY_ERROR';
}

async function connectUpstream({
  lease,
  targetHost,
  targetPort,
  timeoutMs = 12000,
  maxAttempts = 2,
  connectTimeoutsMs = null,
  retryDelaysMs = null,
  retry429DelaysMs = null,
  jitterFn = Math.random,
  isAborted = null
}) {
  let effectiveMaxAttempts = Math.max(1, Number(maxAttempts) || 1);
  const timeouts = normalizeTimeoutsMs(connectTimeoutsMs, DEFAULT_TUNNEL_CONNECT_TIMEOUTS_MS, 2000, 15000);
  const normalDelays = normalizeRetryDelaysMs(retryDelaysMs, DEFAULT_TUNNEL_RETRY_DELAYS_MS, 50, 10000);
  const delays429 = normalizeRetryDelaysMs(retry429DelaysMs, DEFAULT_TUNNEL_429_DELAYS_MS, 100, 15000);
  let lastErr = null;
  for (let i = 0; i < effectiveMaxAttempts; i++) {
    if (isAborted && isAborted()) {
      const abortErr = new Error('CLIENT_SOCKET_CLOSED');
      abortErr.isTargetError = true;
      throw abortErr;
    }
    const perAttemptTimeout = effectiveMaxAttempts > 1
      ? timeouts[Math.min(i, timeouts.length - 1)]
      : Math.max(1500, Math.min(15000, Number(timeoutMs) || timeouts[0]));
    try {
      if (lease.scheme === 'socks5') {
        return await connectViaSocks5Proxy({
          proxyHost: lease.proxyHost,
          proxyPort: lease.proxyPort,
          proxyUser: lease.proxyUser,
          proxyPass: lease.proxyPass,
          targetHost,
          targetPort,
          timeoutMs: perAttemptTimeout
        });
      }
      return await connectViaHttpProxy({
        proxyHost: lease.proxyHost,
        proxyPort: lease.proxyPort,
        proxyUser: lease.proxyUser,
        proxyPass: lease.proxyPass,
        targetHost,
        targetPort,
        timeoutMs: perAttemptTimeout
      });
    } catch (err) {
      lastErr = err;
      const msg = String(err && err.message || '');
      if (
        err?.isTargetError ||
        err?.isTargetConnectTimeout ||
        /TARGET_RESOLVE_FAILED|UPSTREAM_PROXY_TARGET_CONNECT_TIMEOUT|CLIENT_SOCKET_CLOSED|UPSTREAM_PROXY_HTTP_(?:403|407)|SOCKS5_AUTH_REJECTED|SOCKS5_AUTH_METHOD_UNSUPPORTED/.test(msg)
      ) {
        break;
      }
      const isConcurrency429 = Boolean(err?.isConcurrencyLimit || /UPSTREAM_PROXY_HTTP_429_CONCURRENCY/.test(msg));
      const isLocalTimeout = /UPSTREAM_PROXY_TIMEOUT|SOCKS5_PROXY_TIMEOUT/i.test(msg);
      if (isConcurrency429 || isLocalTimeout) {
        effectiveMaxAttempts = Math.min(effectiveMaxAttempts, 2);
      }
      if (i + 1 < effectiveMaxAttempts) {
        const randVal = Math.max(0, Math.min(1, Number(jitterFn ? jitterFn() : Math.random()) || 0));
        let waitMs = 0;
        if (isConcurrency429) {
          waitMs = 1200 + Math.floor(randVal * 1201);
        } else if (isLocalTimeout) {
          waitMs = 1200 + Math.floor(randVal * 801);
        } else {
          const is429 = /UPSTREAM_PROXY_HTTP_429/.test(msg);
          const baseDelay = is429
            ? delays429[Math.min(i, delays429.length - 1)]
            : normalDelays[Math.min(i, normalDelays.length - 1)];
          const jitter = is429 ? Math.floor(randVal * 251) : 0;
          waitMs = baseDelay + jitter;
        }
        await new Promise(r => setTimeout(r, waitMs));
        if (isAborted && isAborted()) {
          const abortErr = new Error('CLIENT_SOCKET_CLOSED');
          abortErr.isTargetError = true;
          throw abortErr;
        }
      }
    }
  }
  throw lastErr || new Error('UPSTREAM_PROXY_FAILED');
}

function createScreenProxyManager({ dataDir, solver, loadProfiles, assetCache: providedAssetCache, now = Date.now } = {}) {
  fs.mkdirSync(dataDir, { recursive: true });
  const settingsFile = path.join(dataDir, 'screen_proxy_settings.json');
  const poolFile = path.join(dataDir, 'screen_proxy_pool.json');
  const leasesFile = path.join(dataDir, 'screen_proxy_leases.json');
  const blockedFile = path.join(dataDir, 'screen_proxy_blocked.json');
  const billingFile = path.join(dataDir, 'screen_proxy_billing.json');
  const localCustomGroupsFile = path.join(dataDir, 'screen_proxy_custom_groups.json');
  const assetCache = providedAssetCache || createAssetCache({ dataDir, now });

  const BYTES_PER_GB = 1024 * 1024 * 1024;
  const DEFAULT_PACKAGE_GB = 5000;
  const DEFAULT_PACKAGE_MERIT = 1500;

  const tunnels = new Map();       // profileId -> { server, port, sockets: Set }
  const socketTargetHosts = new WeakMap(); // socket -> lowercase targetHost
  const directChallengeProfiles = new Set(); // profileId -> route only Turnstile/reCAPTCHA challenge hosts direct (keep *.nightcamp.app on Proxy)
  const activeLeases = new Map();  // profileId -> lease object
  const lastKnownLeases = new Map(); // profileId -> last assigned proxy lease object (preserved across releaseProfile so ban/block after close still blocks the exact IP)
  const stickyHistory = new Map(); // profileId -> proxyId
  const blockedProxies = new Map(); // key (proxyId or ip:x.x.x.x) -> block record
  const jailCooldowns = new Map(); // key (proxyId or ip:x.x.x.x) -> cooldownUntilMs
  const JAIL_IP_COOLDOWN_MS = 30 * 60 * 1000;
  let customGroupsProvider = null;
  const customGroupLeasesMap = new Map();
  let lastRemoteFreeIps = null;
  const recentRotatedHistory = new Map(); // scopeKey -> Array<{ proxyId, ip, ts }>
  const rotatedStickyOverrides = new Set(); // profileId -> honor stickyHistory over deterministic block index in local-pool
  const signupExcludedByProfile = new Map(); // profileId -> Array<{ proxyId, ip, hostPort, ts }>
  const tempMarketSwapBackups = new Map(); // profileId -> { originalLease, tempLease, tempBrokerProfileId, source, startedAt }
  const lastDaemonHealthByProfile = new Map(); // profileId -> health entry from daemon / local tunnel
  const lastHealthReportAtByProxyId = new Map(); // proxyId -> timestamp ms
  const autoRecoveryEvents = []; // newest first, max 30
  const lastAutoRecoverAtByProfile = new Map(); // profileId -> timestamp ms
  let lastDaemonVersion = null;
  let lastDaemonTopHosts = [];
  let lastDaemonDeadHosts = [];
  const localDynamicDeadHosts = new Map(); // host -> { failCount, firstFailAt, lastFailAt, blockedUntil, hitsBlocked, lastBlockedAt, lastError }

  function recordLocalTargetResolveFailure(targetHost, errMsg = 'TARGET_RESOLVE_FAILED_502', nowMs = now()) {
    const h = String(targetHost || '').trim().toLowerCase().replace(/:\d+$/, '').slice(0, 120);
    if (!h || isDeadCloudfrontHost(h) || isCoreLiveHost(h)) return null;
    const prev = localDynamicDeadHosts.get(h);
    let rec;
    if (prev && (prev.blockedUntil > nowMs || (nowMs - prev.lastFailAt) <= DYNAMIC_DEAD_HOST_FAIL_WINDOW_MS)) {
      rec = prev;
      rec.failCount += 1;
      rec.lastFailAt = nowMs;
      rec.lastError = String(errMsg || rec.lastError || 'TARGET_RESOLVE_FAILED_502').slice(0, 120);
    } else {
      if (!prev && localDynamicDeadHosts.size >= DYNAMIC_DEAD_HOST_MAX_ENTRIES) {
        let oldestKey = null;
        let oldestAt = Infinity;
        for (const [k, v] of localDynamicDeadHosts.entries()) {
          if (v.lastFailAt < oldestAt) {
            oldestAt = v.lastFailAt;
            oldestKey = k;
          }
        }
        if (oldestKey) localDynamicDeadHosts.delete(oldestKey);
      }
      rec = {
        failCount: 1,
        firstFailAt: nowMs,
        lastFailAt: nowMs,
        blockedUntil: 0,
        hitsBlocked: prev ? Number(prev.hitsBlocked || 0) : 0,
        lastBlockedAt: prev ? Number(prev.lastBlockedAt || 0) : 0,
        lastError: String(errMsg || 'TARGET_RESOLVE_FAILED_502').slice(0, 120)
      };
      localDynamicDeadHosts.set(h, rec);
    }
    if (rec.failCount >= DYNAMIC_DEAD_HOST_THRESHOLD) {
      rec.blockedUntil = nowMs + DYNAMIC_DEAD_HOST_TTL_MS;
    }
    return rec;
  }

  function clearLocalDynamicDeadHost(targetHost) {
    const h = String(targetHost || '').trim().toLowerCase().replace(/:\d+$/, '');
    if (h) localDynamicDeadHosts.delete(h);
  }

  function isLocalDynamicDeadHost(targetHost, nowMs = now()) {
    const h = String(targetHost || '').trim().toLowerCase().replace(/:\d+$/, '');
    if (!h || isCoreLiveHost(h)) return false;
    const rec = localDynamicDeadHosts.get(h);
    if (!rec || !rec.blockedUntil) return false;
    if (rec.blockedUntil > nowMs) {
      rec.hitsBlocked += 1;
      rec.lastBlockedAt = nowMs;
      return true;
    }
    localDynamicDeadHosts.delete(h);
    return false;
  }

  function getLocalDeadHosts(limit = 20, nowMs = now()) {
    for (const [h, rec] of localDynamicDeadHosts.entries()) {
      const staleBlocked = rec.blockedUntil > 0 && rec.blockedUntil <= nowMs;
      const staleUnblocked = rec.blockedUntil === 0 && (nowMs - rec.lastFailAt) > DYNAMIC_DEAD_HOST_FAIL_WINDOW_MS;
      if (staleBlocked || staleUnblocked) {
        localDynamicDeadHosts.delete(h);
      }
    }
    return Array.from(localDynamicDeadHosts.entries())
      .map(([host, rec]) => ({
        host,
        blocked: rec.blockedUntil > nowMs,
        failCount: rec.failCount,
        hitsBlocked: rec.hitsBlocked,
        blockedUntil: rec.blockedUntil,
        lastFailAt: rec.lastFailAt,
        lastError: rec.lastError
      }))
      .sort((a, b) => (Number(b.blocked) - Number(a.blocked)) || (b.hitsBlocked - a.hitsBlocked) || (b.failCount - a.failCount))
      .slice(0, limit);
  }
  let lastCentralHealthSummary = {
    quarantinedIpCount: 0,
    quarantinedSubnetCount: 0,
    quarantinedSubnets: [],
    degradedIps: [],
    lastProbeAt: 0
  };
  const ROTATE_HISTORY_TTL_MS = 20 * 60 * 1000;
  const SIGNUP_EXCLUDE_TTL_MS = 30 * 60 * 1000;
  let lastSurchargeConfig = {
    enabled: true,
    baseline: 6,
    tiers: { '6': 0, '5': 5, '4': 10, '3': 15, '2': 20, '1': 25 },
    customExtraPct: 0
  };

  function recordRotatedProxy(scopeKey, proxyId, ip) {
    const key = String(scopeKey || 'global').trim() || 'global';
    const pid = String(proxyId || '').trim();
    const cleanIp = String(ip || '').trim().toLowerCase();
    if (!pid && !cleanIp) return;
    const nowMs = now();
    const list = (recentRotatedHistory.get(key) || []).filter(
      x => x && (nowMs - (Number(x.ts) || 0) < ROTATE_HISTORY_TTL_MS) && (x.proxyId !== pid || x.ip !== cleanIp)
    );
    list.push({ proxyId: pid, ip: cleanIp, ts: nowMs });
    while (list.length > 12) list.shift();
    recentRotatedHistory.set(key, list);
  }

  function getAvoidRotatedFilters(scopeKey) {
    const nowMs = now();
    const keys = Array.from(new Set(['global', String(scopeKey || 'global').trim() || 'global']));
    const proxyIds = new Set();
    const ips = new Set();
    for (const k of keys) {
      const list = (recentRotatedHistory.get(k) || []).filter(x => x && (nowMs - (Number(x.ts) || 0) < ROTATE_HISTORY_TTL_MS));
      if (list.length > 0) recentRotatedHistory.set(k, list);
      else recentRotatedHistory.delete(k);
      for (const item of list) {
        if (item.proxyId) proxyIds.add(item.proxyId);
        if (item.ip) ips.add(item.ip);
      }
    }
    return {
      avoidProxyIds: Array.from(proxyIds),
      avoidIps: Array.from(ips)
    };
  }

  function computeLocalSurchargePct(shareCount, isCustom = false, cfg = lastSurchargeConfig) {
    if (!cfg || cfg.enabled === false) return 0;
    const baseline = Math.max(1, Math.min(20, Math.floor(Number(cfg.baseline) || 6)));
    const n = Math.max(1, Math.min(20, Math.floor(Number(shareCount) || baseline)));
    let pct = 0;
    if (n < baseline) {
      const tierVal = Number(cfg.tiers && cfg.tiers[String(n)]);
      pct = Number.isFinite(tierVal) ? Math.max(0, tierVal) : 0;
    }
    if (isCustom && Number(cfg.customExtraPct) > 0) {
      pct += Number(cfg.customExtraPct);
    }
    return Math.min(500, Math.max(0, Math.round(pct * 100) / 100));
  }

  function setCustomIpGroupsProvider(fn) {
    customGroupsProvider = typeof fn === 'function' ? fn : null;
  }

  function getSurchargeConfig() {
    return JSON.parse(JSON.stringify(lastSurchargeConfig));
  }

  function getCustomGroupLeases() {
    return Array.from(customGroupLeasesMap.values()).map(item => ({ ...item }));
  }

  function readCustomIpGroupsState() {
    const customIpGroups = [];
    const profileGroupMap = new Map();
    try {
      const cfg = customGroupsProvider ? customGroupsProvider() : null;
      const rawGroups = Array.isArray(cfg?.ipGroups) ? cfg.ipGroups : [];
      for (const g of rawGroups) {
        if (!g || typeof g !== 'object' || !g.id) continue;
        const groupId = String(g.id).trim();
        const groupName = String(g.name || groupId).trim() || groupId;
        const useHomeIp = Boolean(g.useHomeIp === true || g.ipMode === 'home');
        const pidSet = new Set();
        const devGroups = Array.isArray(g.deviceGroups) ? g.deviceGroups : [];
        for (const dg of devGroups) {
          const pids = Array.isArray(dg?.profileIds) ? dg.profileIds : [];
          for (const rawPid of pids) {
            const pid = String(rawPid || '').trim();
            if (pid && !profileGroupMap.has(pid)) {
              pidSet.add(pid);
            }
          }
        }
        const profileIds = Array.from(pidSet);
        const groupCap = Math.max(1, profileIds.length);
        const ipGroupKey = useHomeIp ? `home:${groupId}` : `custom:${groupId}`;
        customIpGroups.push({
          id: groupId,
          name: groupName,
          useHomeIp,
          ipMode: useHomeIp ? 'home' : 'proxy',
          profileIds,
          maxScreensPerIp: groupCap
        });
        profileIds.forEach((pid, idx) => {
          profileGroupMap.set(pid, {
            customGroupId: groupId,
            customGroupName: groupName,
            useHomeIp,
            ipMode: useHomeIp ? 'home' : 'proxy',
            ipGroupKey,
            groupCap,
            slotNo: idx + 1
          });
        });
      }
    } catch (_) {}
    return { customIpGroups, profileGroupMap };
  }

  function buildHomeIpLease(pid, cm) {
    const cap = Math.max(1, Number(cm?.groupCap) || 1);
    const slotNo = Math.max(1, Number(cm?.slotNo) || 1);
    const gid = String(cm?.customGroupId || 'home').trim();
    return {
      assigned: true,
      useHomeIp: true,
      directHomeIp: true,
      ipMode: 'home',
      profileId: pid,
      proxyId: `home:${gid}`,
      ip: 'IP บ้าน (เน็ตบ้านปกติ)',
      scheme: 'direct',
      proxyHost: null,
      proxyPort: null,
      proxyUser: null,
      proxyPass: null,
      slotNo,
      maxScreens: cap,
      groupCap: cap,
      activeOnIp: cap,
      ipGroupKey: cm?.ipGroupKey || `home:${gid}`,
      isCustomIp: true,
      surchargePct: 0,
      source: 'home-ip',
      renewedAt: now(),
      expiresAt: now() + LEASE_TTL_MS
    };
  }

  function overlayHomeCustomGroupLeases(customIpGroups = []) {
    for (const cg of customIpGroups) {
      if (!cg || !cg.id || !cg.useHomeIp) continue;
      const shareCount = Math.max(1, Array.isArray(cg.profileIds) ? cg.profileIds.length : 1);
      customGroupLeasesMap.set(cg.id, {
        id: cg.id,
        name: cg.name,
        assigned: true,
        useHomeIp: true,
        ipMode: 'home',
        proxyId: `home:${cg.id}`,
        ip: 'IP บ้าน (เน็ตบ้านปกติ)',
        proxyHost: null,
        proxyPort: null,
        scheme: 'direct',
        profileCount: Array.isArray(cg.profileIds) ? cg.profileIds.length : 0,
        maxScreens: shareCount,
        surchargePct: 0,
        error: null
      });
    }
  }

  function ingestServerCustomMeta(res) {
    if (!res || typeof res !== 'object') return;
    if (Number.isFinite(Number(res.freeIps)) && Number(res.freeIps) >= 0) {
      lastRemoteFreeIps = Math.floor(Number(res.freeIps));
    } else if (Number.isFinite(Number(res.freeIpsRemaining)) && Number(res.freeIpsRemaining) >= 0) {
      lastRemoteFreeIps = Math.floor(Number(res.freeIpsRemaining));
    }
    if (res.surchargeConfig && typeof res.surchargeConfig === 'object') {
      lastSurchargeConfig = {
        ...lastSurchargeConfig,
        ...res.surchargeConfig,
        tiers: {
          ...lastSurchargeConfig.tiers,
          ...(res.surchargeConfig.tiers || {})
        }
      };
    }
    if (Array.isArray(res.customGroupLeases)) {
      customGroupLeasesMap.clear();
      for (const item of res.customGroupLeases) {
        if (!item || typeof item !== 'object') continue;
        const id = String(item.id || item.ipGroupId || '').trim();
        if (!id) continue;
        customGroupLeasesMap.set(id, { ...item, id });
      }
      const { customIpGroups } = readCustomIpGroupsState();
      overlayHomeCustomGroupLeases(customIpGroups);
    }
    if (res.healthSummary && typeof res.healthSummary === 'object') {
      lastCentralHealthSummary = {
        quarantinedIpCount: Number(res.healthSummary.quarantinedIpCount) || 0,
        quarantinedSubnetCount: Number(res.healthSummary.quarantinedSubnetCount) || 0,
        quarantinedSubnets: Array.isArray(res.healthSummary.quarantinedSubnets) ? res.healthSummary.quarantinedSubnets : [],
        degradedIps: Array.isArray(res.healthSummary.degradedIps) ? res.healthSummary.degradedIps : [],
        lastProbeAt: Number(res.healthSummary.lastProbeAt) || 0
      };
    }
  }

  function recordLocalTunnelHealth(profileId, lease, ok, err = null) {
    if (!profileId) return;
    const nowMs = now();
    const prev = lastDaemonHealthByProfile.get(profileId) || {};
    const ip = String((lease && (lease.ip || lease.proxyHost)) || prev.lastIp || '').trim() || null;
    const proxyId = String((lease && lease.proxyId) || prev.lastProxyId || '').trim() || null;
    const subnet = getIpv4Subnet24(ip) || getIpv4Subnet24(lease && lease.proxyHost) || prev.lastSubnet || null;
    const recentTimestamps = (Array.isArray(prev._recentFailTimestamps) ? prev._recentFailTimestamps : [])
      .filter(ts => nowMs - ts <= 180000);
    if (ok) {
      lastDaemonHealthByProfile.set(profileId, {
        consecutiveErrors: 0,
        lastError: null,
        lastErrorCode: null,
        lastErrorAt: prev.lastErrorAt || 0,
        lastOkAt: nowMs,
        lastIp: ip,
        lastProxyId: proxyId,
        lastSubnet: subnet,
        err502Count: 0,
        err429Count: 0,
        errTimeoutCount: 0,
        recentFails: recentTimestamps.length,
        _recentFailTimestamps: recentTimestamps
      });
      return;
    }
    const rawMsg = err ? String(err.message || err).slice(0, 160) : 'UPSTREAM_ERROR';
    const errCode = classifyUpstreamErrorCode(rawMsg);
    recentTimestamps.push(nowMs);
    lastDaemonHealthByProfile.set(profileId, {
      consecutiveErrors: Number(prev.consecutiveErrors || 0) + 1,
      lastError: rawMsg,
      lastErrorCode: errCode,
      lastErrorAt: nowMs,
      lastOkAt: prev.lastOkAt || 0,
      lastIp: ip,
      lastProxyId: proxyId,
      lastSubnet: subnet,
      err502Count: Number(prev.err502Count || 0) + (errCode === 'UPSTREAM_PROXY_HTTP_502' ? 1 : 0),
      err429Count: Number(prev.err429Count || 0) + (errCode === 'UPSTREAM_PROXY_HTTP_429' ? 1 : 0),
      errTimeoutCount: Number(prev.errTimeoutCount || 0) + (errCode === 'UPSTREAM_PROXY_TIMEOUT' ? 1 : 0),
      recentFails: recentTimestamps.length,
      _recentFailTimestamps: recentTimestamps
    });
  }

  function clearProfileHealthOnProxyChange(profileId, nextLease = null) {
    if (!profileId) return;
    if (!nextLease || !nextLease.proxyId) {
      lastDaemonHealthByProfile.delete(profileId);
      return;
    }
    const prev = lastDaemonHealthByProfile.get(profileId);
    if (prev && prev.lastProxyId && prev.lastProxyId !== nextLease.proxyId) {
      lastDaemonHealthByProfile.delete(profileId);
    }
  }

  function isProxyInCentralSummary(leaseOrProxy) {
    if (!leaseOrProxy) return { degraded: false, subnetQuarantined: false, quarantinedUntilMs: 0, quarantineReason: null };
    const nowMs = now();
    const pid = String(leaseOrProxy.proxyId || '').trim();
    const ip = String(leaseOrProxy.ip || leaseOrProxy.labelIp || leaseOrProxy.proxyHost || leaseOrProxy.host || '').trim();
    const subnet = getIpv4Subnet24(ip) || getIpv4Subnet24(leaseOrProxy.proxyHost || leaseOrProxy.host);
    let degraded = Boolean(leaseOrProxy.degraded);
    let subnetQuarantined = Boolean(leaseOrProxy.subnetQuarantined);
    let quarantinedUntilMs = Number(leaseOrProxy.quarantinedUntilMs || 0);
    let quarantineReason = leaseOrProxy.quarantineReason || null;

    if (lastCentralHealthSummary) {
      for (const sItem of (lastCentralHealthSummary.quarantinedSubnets || [])) {
        const sName = typeof sItem === 'string' ? sItem : sItem?.subnet;
        const until = typeof sItem === 'object' ? Number(sItem?.quarantinedUntilMs || 0) : 0;
        if (subnet && sName === subnet && (!until || until > nowMs)) {
          subnetQuarantined = true;
          quarantinedUntilMs = Math.max(quarantinedUntilMs, until);
          quarantineReason = quarantineReason || sItem?.reason || sItem?.lastError || 'Subnet ถูกพักชั่วคราว';
        }
      }
      for (const dItem of (lastCentralHealthSummary.degradedIps || [])) {
        const dPid = typeof dItem === 'object' ? String(dItem?.proxyId || '').trim() : '';
        const dIp = typeof dItem === 'object' ? String(dItem?.labelIp || dItem?.ip || dItem?.proxyHost || '').trim() : String(dItem || '').trim();
        const until = typeof dItem === 'object' ? Number(dItem?.quarantinedUntilMs || 0) : 0;
        if (((pid && dPid === pid) || (ip && dIp === ip)) && (!until || until > nowMs)) {
          degraded = true;
          quarantinedUntilMs = Math.max(quarantinedUntilMs, until);
          quarantineReason = quarantineReason || dItem?.quarantineReason || dItem?.lastError || 'Proxy IP มีปัญหาต่อเนื่อง';
        }
      }
    }
    return { degraded, subnetQuarantined, quarantinedUntilMs, quarantineReason };
  }

  function getTunnelHealthSnapshot() {
    const out = {};
    const nowMs = now();
    for (const [pid, h] of lastDaemonHealthByProfile.entries()) {
      if (!h) continue;
      const clean = { ...h };
      delete clean._recentFailTimestamps;
      if (Array.isArray(h._recentFailTimestamps)) {
        clean.recentFails = h._recentFailTimestamps.filter(ts => nowMs - ts <= 180000).length;
      }
      const lease = activeLeases.get(pid) || null;
      const centralMeta = isProxyInCentralSummary(lease);
      clean.degraded = Boolean(centralMeta.degraded || Number(clean.consecutiveErrors || 0) >= 2 || Number(clean.recentFails || 0) >= 3);
      clean.subnetQuarantined = Boolean(centralMeta.subnetQuarantined);
      out[pid] = clean;
    }
    return out;
  }

  function getCentralHealthSummary() {
    return {
      quarantinedIpCount: Number(lastCentralHealthSummary?.quarantinedIpCount || 0),
      quarantinedSubnetCount: Number(lastCentralHealthSummary?.quarantinedSubnetCount || 0),
      quarantinedSubnets: Array.isArray(lastCentralHealthSummary?.quarantinedSubnets) ? [...lastCentralHealthSummary.quarantinedSubnets] : [],
      degradedIps: Array.isArray(lastCentralHealthSummary?.degradedIps) ? [...lastCentralHealthSummary.degradedIps] : [],
      lastProbeAt: Number(lastCentralHealthSummary?.lastProbeAt || 0)
    };
  }

  function recordAutoRecoveryEvent(evt = {}) {
    if (!evt || typeof evt !== 'object') return null;
    const ts = Number(evt.ts) || now();
    const profileId = String(evt.profileId || '').trim();
    const entry = {
      ts,
      profileId,
      profileName: evt.profileName || evt.screenLabel || profileId || null,
      screenLabel: evt.screenLabel || evt.profileName || profileId || 'จอเกม',
      oldIp: evt.oldIp || evt.previousIp || null,
      newIp: evt.newIp || evt.nextIp || null,
      reason: evt.reason || evt.reasonTh || 'จอค้าง/Proxy มีปัญหา — กู้จออัตโนมัติ',
      reasonCode: evt.reasonCode || 'AUTO_RECOVER',
      detail: evt.detail || null,
      rotated: Boolean(evt.rotated),
      customGroupProtected: Boolean(evt.customGroupProtected)
    };
    autoRecoveryEvents.unshift(entry);
    while (autoRecoveryEvents.length > 30) autoRecoveryEvents.pop();
    if (profileId) lastAutoRecoverAtByProfile.set(profileId, ts);
    return entry;
  }

  function getAutoRecoveryHistory() {
    return {
      enabled: true,
      totalCount: autoRecoveryEvents.length,
      lastEventAt: autoRecoveryEvents[0]?.ts || 0,
      recentEvents: autoRecoveryEvents.slice(0, 10)
    };
  }

  function getThaiDateKey(ts = now()) {
    return new Date(ts + 7 * 3600000).toISOString().slice(0, 10);
  }

  function getMachineHwid() {
    try {
      const fp = solver?.getMachineFingerprint?.();
      if (fp && typeof fp === 'string' && fp.length >= 16) return fp.toUpperCase();
    } catch (_) {}
    try {
      const { execSync } = require('child_process');
      const out = execSync('reg query HKLM\\SOFTWARE\\Microsoft\\Cryptography /v MachineGuid', { encoding: 'utf8', windowsHide: true });
      const guid = out.match(/MachineGuid\s+REG_SZ\s+([a-f0-9-]+)/i)?.[1]?.toUpperCase() || '';
      if (guid) {
        return crypto.createHash('sha256').update('PMhee.MachineFingerprint.v1|' + guid).digest('hex').toUpperCase();
      }
    } catch (_) {}
    return crypto.createHash('sha256').update('PMhee.MachineFingerprint.v1|' + require('os').hostname().toUpperCase()).digest('hex').toUpperCase();
  }

  function getMachineId() {
    try {
      return getMachineHwid().slice(0, 32) || 'local_machine';
    } catch (_) {
      return 'local_machine';
    }
  }

  function readJson(file, fallback) {
    try {
      if (!fs.existsSync(file)) return fallback;
      return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(file, data) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, file);
  }

  const currentMachineHwid = getMachineHwid();
  let cloneDetectedOnBoot = false;

  function isJailOnlyBlockRecord(obj) {
    if (!obj || typeof obj !== 'object') return false;
    if (obj.blockIpOnJail === true || obj.isNewCharJail === true) return false;
    const trig = String(obj.trigger || obj.triggerType || '').trim().toLowerCase();
    if (trig === 'new_char_jailed' || trig === 'jailed_new_char' || trig === 'manual') {
      return false;
    }
    const rsn = String(obj.reason || obj.banMessage || '').trim();
    const hasRealBan = /บัญชีถูกระงับ|ถูกระงับ|ระงับการใช้งาน|โดนแบน|ถูกแบน|\bbanned\b|\bsuspended\b|สร้างตัวใหม่.*เข้าคุก|เข้าคุกทันที|บล็อค\s*IP\s*ถาวร/i.test(rsn);
    if (trig === 'jailed' || trig === 'jail' || trig === 'jail_map') return !hasRealBan;
    if (!hasRealBan && /ถูกดึงเข้าคุก|ติดคุก|เข้าแมพคุก|อยู่ในแมพคุก/.test(rsn)) return true;
    return false;
  }

  let blockedCacheRev = 1;
  let cachedSettings = null;
  let cachedSettingsMtimeMs = -1;
  let cachedSettingsCheckedAt = 0;
  let cachedPool = null;
  let cachedPoolMtimeMs = -1;
  let cachedPoolCheckedAt = 0;
  let cachedPoolMaxPerIp = 0;
  let cachedPoolBlockedRev = 0;

  function statMtimeMs(file) {
    try {
      return fs.statSync(file).mtimeMs;
    } catch (_) {
      return -1;
    }
  }

  function saveBlockedProxies() {
    blockedCacheRev++;
    try {
      writeJson(blockedFile, {
        updatedAt: now(),
        items: Array.from(blockedProxies.values())
      });
    } catch (_) {}
  }

  // Load persisted blocked proxies (Banned IP Blacklist — auto-purge any legacy jail-only entries)
  try {
    const savedBlocked = readJson(blockedFile, { items: [] });
    const list = Array.isArray(savedBlocked?.items) ? savedBlocked.items : [];
    let purgedJailBlocks = false;
    for (const item of list) {
      if (item && typeof item === 'object' && (item.proxyId || item.ip)) {
        if (isJailOnlyBlockRecord(item)) {
          purgedJailBlocks = true;
          continue;
        }
        const key = item.proxyId || (`ip:${item.ip}`);
        blockedProxies.set(key, item);
      }
    }
    if (purgedJailBlocks) saveBlockedProxies();
  } catch (_) {}

  function getProxyBlockInfo(proxyOrLease) {
    if (!proxyOrLease || blockedProxies.size === 0) return null;
    const proxyId = String(proxyOrLease.proxyId || '').trim();
    const ip = String(proxyOrLease.labelIp || proxyOrLease.ip || proxyOrLease.host || proxyOrLease.proxyHost || '').trim();
    const host = String(proxyOrLease.host || proxyOrLease.proxyHost || ip).trim();
    const port = Number(proxyOrLease.port || proxyOrLease.proxyPort || 0);
    const hostPort = (host && port) ? `${host}:${port}` : '';

    if (proxyId && blockedProxies.has(proxyId)) return blockedProxies.get(proxyId);
    if (ip && blockedProxies.has(`ip:${ip}`)) return blockedProxies.get(`ip:${ip}`);
    if (hostPort && blockedProxies.has(`hp:${hostPort}`)) return blockedProxies.get(`hp:${hostPort}`);
    for (const b of blockedProxies.values()) {
      if (proxyId && b.proxyId === proxyId) return b;
      if (hostPort && b.host && b.port && `${b.host}:${b.port}` === hostPort) return b;
      if (ip && b.ip === ip && (!b.port || !port || b.port === port)) return b;
    }
    return null;
  }

  function isProxyBlocked(proxyOrLease) {
    return Boolean(getProxyBlockInfo(proxyOrLease));
  }

  function isProxyOnJailCooldown(proxyOrLease) {
    if (!proxyOrLease || jailCooldowns.size === 0) return false;
    const nowMs = now();
    for (const [k, untilMs] of Array.from(jailCooldowns.entries())) {
      if (!untilMs || untilMs <= nowMs) jailCooldowns.delete(k);
    }
    if (jailCooldowns.size === 0) return false;
    const proxyId = String(proxyOrLease.proxyId || '').trim();
    const ip = String(proxyOrLease.labelIp || proxyOrLease.ip || proxyOrLease.host || proxyOrLease.proxyHost || '').trim().toLowerCase();
    const host = String(proxyOrLease.host || proxyOrLease.proxyHost || ip).trim().toLowerCase();
    if (proxyId && (jailCooldowns.get(proxyId) || 0) > nowMs) return true;
    if (ip && (jailCooldowns.get(`ip:${ip}`) || 0) > nowMs) return true;
    if (host && (jailCooldowns.get(`ip:${host}`) || 0) > nowMs) return true;
    return false;
  }

  function getExcludedProxyFilters() {
    if (blockedProxies.size === 0) return {};
    const excludeProxyIds = [];
    const excludeHosts = [];
    for (const b of blockedProxies.values()) {
      if (!b || isJailOnlyBlockRecord(b)) continue;
      if (b.proxyId && /^[A-Za-z0-9_-]{1,128}$/.test(String(b.proxyId))) {
        excludeProxyIds.push(String(b.proxyId));
      }
      const host = String(b.host || b.ip || '').trim().toLowerCase();
      const ip = String(b.ip || '').trim().toLowerCase();
      const port = Number(b.port) || 0;
      if (host) excludeHosts.push(port ? `${host}:${port}` : host);
      if (ip && ip !== host) excludeHosts.push(ip);
    }
    const out = {};
    if (excludeProxyIds.length > 0) out.excludeProxyIds = Array.from(new Set(excludeProxyIds));
    if (excludeHosts.length > 0) out.excludeHosts = Array.from(new Set(excludeHosts));
    return out;
  }

  // Load persisted sticky history and active leases (with Anti-Clone HWID check)
  try {
    const savedLeases = readJson(leasesFile, {});
    const initEnabled = readJson(settingsFile, {})?.enabled === true;
    if (savedLeases && savedLeases.machineHwid && savedLeases.machineHwid !== currentMachineHwid) {
      cloneDetectedOnBoot = true;
      console.warn('[Anti-Clone Guard] 🛡️ ตรวจพบไฟล์คิว Proxy (screen_proxy_leases.json) จากเครื่องอื่น -> รีเซ็ตการจับคู่ Sticky IP ใหม่สำหรับเครื่องนี้!');
      writeJson(leasesFile, {
        machineHwid: currentMachineHwid,
        cloneResetAt: now(),
        updatedAt: now(),
        sticky: {},
        activeLeases: {}
      });
    } else if (savedLeases && typeof savedLeases === 'object') {
      if (savedLeases.sticky && typeof savedLeases.sticky === 'object') {
        for (const [k, v] of Object.entries(savedLeases.sticky)) {
          if (typeof k === 'string' && typeof v === 'string' && !blockedProxies.has(v)) {
            stickyHistory.set(k, v);
          }
        }
      }
      if (initEnabled && savedLeases.activeLeases && typeof savedLeases.activeLeases === 'object') {
        for (const [pid, l] of Object.entries(savedLeases.activeLeases)) {
          if (pid && l && typeof l === 'object' && !l.tempMarketSwap && l.assigned && (l.proxyHost || l.ip) && !isProxyBlocked(l)) {
            activeLeases.set(pid, { ...l, expiresAt: Math.max(Number(l.expiresAt) || 0, now() + LEASE_TTL_MS) });
          }
        }
      }
      if (savedLeases.lastKnownLeases && typeof savedLeases.lastKnownLeases === 'object') {
        for (const [pid, l] of Object.entries(savedLeases.lastKnownLeases)) {
          if (pid && l && typeof l === 'object' && (l.proxyHost || l.ip) && !l.useHomeIp) {
            lastKnownLeases.set(pid, l);
          }
        }
      }
      if (!savedLeases.machineHwid) {
        writeJson(leasesFile, {
          machineHwid: currentMachineHwid,
          updatedAt: now(),
          sticky: Object.fromEntries(stickyHistory),
          activeLeases: Object.fromEntries(activeLeases),
          lastKnownLeases: Object.fromEntries(lastKnownLeases)
        });
      }
    }
  } catch (_) {}

  function saveStickyHistory() {
    try {
      const persistedActive = {};
      for (const [pid, l] of activeLeases.entries()) {
        const realLease = (l && l.tempMarketSwap === true)
          ? (tempMarketSwapBackups.get(pid)?.originalLease || null)
          : l;
        if (pid && realLease && realLease.assigned && !realLease.tempMarketSwap && !isProxyBlocked(realLease)) {
          persistedActive[pid] = realLease;
          if ((realLease.proxyHost || realLease.ip) && !realLease.useHomeIp && !realLease.directHomeIp) {
            lastKnownLeases.set(pid, realLease);
          }
        }
      }
      writeJson(leasesFile, {
        machineHwid: currentMachineHwid,
        updatedAt: now(),
        sticky: Object.fromEntries(stickyHistory),
        activeLeases: persistedActive,
        lastKnownLeases: Object.fromEntries(lastKnownLeases)
      });
    } catch (_) {}
  }

  // Load persisted Proxy Bandwidth & Merit Billing Ledger (with Anti-Clone HWID check)
  let billingDirty = false;
  let billingSyncInFlight = false;
  let lastBillingSyncAt = 0;

  function createCleanBillingState(existingConfig = {}) {
    const pkgGb = Math.max(1, Number(existingConfig.packageGb) || DEFAULT_PACKAGE_GB);
    const pkgMerit = Number.isFinite(Number(existingConfig.packageMerit)) && Number(existingConfig.packageMerit) >= 0
      ? Number(existingConfig.packageMerit)
      : DEFAULT_PACKAGE_MERIT;
    const ratePerGb = Number.isFinite(Number(existingConfig.ratePerGb)) && Number(existingConfig.ratePerGb) > 0
      ? Number(existingConfig.ratePerGb)
      : Number((pkgMerit / pkgGb).toFixed(4));
    const ratePerScreenDay = Math.max(0, Number(existingConfig.ratePerScreenDay) || 0);
    return {
      schemaVersion: 1,
      machineHwid: currentMachineHwid,
      installationId: crypto.randomUUID(),
      createdAt: now(),
      updatedAt: now(),
      packageGb: pkgGb,
      packageMerit: pkgMerit,
      ratePerGb,
      ratePerScreenDay,
      autoDeductWallet: existingConfig.autoDeductWallet !== false,
      cloneResetCount: Number(existingConfig.cloneResetCount) || 0,
      lastCloneResetAt: existingConfig.lastCloneResetAt || null,
      totalProxyRxBytes: 0,
      totalProxyTxBytes: 0,
      totalProxyBytes: 0,
      settledProxyBytes: 0,
      settledUnitsTotal: 0,
      lastSettledAt: null,
      lastSettlementError: null,
      byDay: {},
      byProfile: {}
    };
  }

  let billingState = (() => {
    try {
      const saved = readJson(billingFile, null);
      if (saved && typeof saved === 'object') {
        if (saved.machineHwid && saved.machineHwid !== currentMachineHwid) {
          cloneDetectedOnBoot = true;
          console.warn('[Anti-Clone Guard] 🛡️ ตรวจพบมิเตอร์ค่าเน็ต Proxy (screen_proxy_billing.json) โคลนมาจากเครื่องอื่น -> รีเซ็ตตัวนับแยกตามรหัสเครื่อง (HWID) ใหม่ทันทีเพื่อป้องกันบัคคิดส่วนบุญซ้ำ/เพี้ยน!');
          const clean = createCleanBillingState({
            packageGb: saved.packageGb,
            packageMerit: saved.packageMerit,
            ratePerGb: saved.ratePerGb,
            ratePerScreenDay: saved.ratePerScreenDay,
            autoDeductWallet: saved.autoDeductWallet,
            cloneResetCount: (Number(saved.cloneResetCount) || 0) + 1,
            lastCloneResetAt: now()
          });
          writeJson(billingFile, clean);
          return clean;
        }
        const pkgGb = Math.max(1, Number(saved.packageGb) || DEFAULT_PACKAGE_GB);
        const pkgMerit = Number.isFinite(Number(saved.packageMerit)) && Number(saved.packageMerit) >= 0
          ? Number(saved.packageMerit)
          : DEFAULT_PACKAGE_MERIT;
        const ratePerGb = Number.isFinite(Number(saved.ratePerGb)) && Number(saved.ratePerGb) > 0
          ? Number(saved.ratePerGb)
          : Number((pkgMerit / pkgGb).toFixed(4));
        const normalized = {
          schemaVersion: 1,
          machineHwid: currentMachineHwid,
          installationId: (typeof saved.installationId === 'string' && saved.installationId) ? saved.installationId : crypto.randomUUID(),
          createdAt: Number(saved.createdAt) || now(),
          updatedAt: Number(saved.updatedAt) || now(),
          packageGb: pkgGb,
          packageMerit: pkgMerit,
          ratePerGb,
          ratePerScreenDay: Math.max(0, Number(saved.ratePerScreenDay) || 0),
          autoDeductWallet: saved.autoDeductWallet !== false,
          cloneResetCount: Number(saved.cloneResetCount) || 0,
          lastCloneResetAt: saved.lastCloneResetAt || null,
          totalProxyRxBytes: Math.max(0, Number(saved.totalProxyRxBytes) || 0),
          totalProxyTxBytes: Math.max(0, Number(saved.totalProxyTxBytes) || 0),
          totalProxyBytes: Math.max(0, Number(saved.totalProxyBytes) || ((Number(saved.totalProxyRxBytes) || 0) + (Number(saved.totalProxyTxBytes) || 0))),
          settledProxyBytes: Math.max(0, Number(saved.settledProxyBytes) || 0),
          settledUnitsTotal: Math.max(0, Math.floor(Number(saved.settledUnitsTotal) || 0)),
          lastSettledAt: saved.lastSettledAt || null,
          lastSettlementError: saved.lastSettlementError || null,
          byDay: (saved.byDay && typeof saved.byDay === 'object') ? saved.byDay : {},
          byProfile: (saved.byProfile && typeof saved.byProfile === 'object') ? saved.byProfile : {}
        };
        if (!saved.machineHwid) writeJson(billingFile, normalized);
        return normalized;
      }
    } catch (_) {}
    const fresh = createCleanBillingState();
    try { writeJson(billingFile, fresh); } catch (_) {}
    return fresh;
  })();

  function saveBillingStateNow() {
    try {
      const dayKeys = Object.keys(billingState.byDay || {}).sort();
      while (dayKeys.length > 45) {
        const old = dayKeys.shift();
        delete billingState.byDay[old];
      }
      billingState.machineHwid = currentMachineHwid;
      billingState.updatedAt = now();
      writeJson(billingFile, billingState);
      billingDirty = false;
    } catch (_) {}
  }

  let leaseRenewInFlight = false;
  const billingSaveInterval = setInterval(() => {
    if (billingDirty) saveBillingStateNow();
    syncProxyBillingToServer().catch(() => {});
    if (!leaseRenewInFlight && activeLeases.size > 0) {
      const settings = loadSettings();
      if (settings.enabled && settings.mode === 'owner-queue') {
        const nowMs = now();
        const staleIds = [];
        for (const [pid, l] of activeLeases.entries()) {
          if (pid && (!l || !l.assigned || isProxyBlocked(l) || (nowMs - (l.renewedAt || 0) > 5 * 60 * 1000))) {
            staleIds.push(pid);
          }
        }
        if (staleIds.length > 0) {
          leaseRenewInFlight = true;
          acquireLeasesForProfiles(staleIds).catch(() => {}).finally(() => {
            leaseRenewInFlight = false;
          });
        }
      }
    }
  }, 10000);
  billingSaveInterval.unref?.();

  const trafficState = {
    startedAt: now(),
    proxyRxBytes: 0,
    proxyTxBytes: 0,
    directRxBytes: 0,
    directTxBytes: 0,
    byProfile: {}
  };

  function recordTraffic(profileId, rxBytes = 0, txBytes = 0, viaProxy = true) {
    const rx = Math.max(0, Number(rxBytes) || 0);
    const tx = Math.max(0, Number(txBytes) || 0);
    if (rx === 0 && tx === 0) return;
    if (viaProxy) {
      trafficState.proxyRxBytes += rx;
      trafficState.proxyTxBytes += tx;
      billingState.totalProxyRxBytes = (billingState.totalProxyRxBytes || 0) + rx;
      billingState.totalProxyTxBytes = (billingState.totalProxyTxBytes || 0) + tx;
      billingState.totalProxyBytes = billingState.totalProxyRxBytes + billingState.totalProxyTxBytes;

      const dayKey = getThaiDateKey();
      if (!billingState.byDay[dayKey]) {
        billingState.byDay[dayKey] = {
          date: dayKey,
          proxyRxBytes: 0,
          proxyTxBytes: 0,
          proxyTotalBytes: 0,
          screens: {}
        };
      }
      const dayBucket = billingState.byDay[dayKey];
      dayBucket.proxyRxBytes = (dayBucket.proxyRxBytes || 0) + rx;
      dayBucket.proxyTxBytes = (dayBucket.proxyTxBytes || 0) + tx;
      dayBucket.proxyTotalBytes = dayBucket.proxyRxBytes + dayBucket.proxyTxBytes;

      if (profileId) {
        const lease = activeLeases.get(profileId);
        const curIp = lease?.ip || lease?.proxyHost || null;
        if (!dayBucket.screens) dayBucket.screens = {};
        if (!dayBucket.screens[profileId]) {
          dayBucket.screens[profileId] = {
            profileId,
            proxyRxBytes: 0,
            proxyTxBytes: 0,
            proxyTotalBytes: 0,
            lastIp: curIp,
            firstSeenAt: now(),
            lastSeenAt: now()
          };
        }
        const ds = dayBucket.screens[profileId];
        ds.proxyRxBytes += rx;
        ds.proxyTxBytes += tx;
        ds.proxyTotalBytes = ds.proxyRxBytes + ds.proxyTxBytes;
        if (curIp) ds.lastIp = curIp;
        ds.lastSeenAt = now();

        if (!billingState.byProfile[profileId]) {
          billingState.byProfile[profileId] = {
            profileId,
            proxyRxBytes: 0,
            proxyTxBytes: 0,
            proxyTotalBytes: 0,
            lastIp: curIp,
            updatedAt: now()
          };
        }
        const bp = billingState.byProfile[profileId];
        bp.proxyRxBytes += rx;
        bp.proxyTxBytes += tx;
        bp.proxyTotalBytes = bp.proxyRxBytes + bp.proxyTxBytes;
        if (curIp) bp.lastIp = curIp;
        bp.updatedAt = now();
      }
      billingDirty = true;
    } else {
      trafficState.directRxBytes += rx;
      trafficState.directTxBytes += tx;
    }
    if (profileId) {
      let p = trafficState.byProfile[profileId];
      if (!p) {
        p = trafficState.byProfile[profileId] = {
          proxyRxBytes: 0,
          proxyTxBytes: 0,
          directRxBytes: 0,
          directTxBytes: 0,
          updatedAt: now()
        };
      }
      if (viaProxy) {
        p.proxyRxBytes += rx;
        p.proxyTxBytes += tx;
      } else {
        p.directRxBytes += rx;
        p.directTxBytes += tx;
      }
      p.updatedAt = now();
    }
  }

  function computeTargetBillingUnits() {
    const ratePerGb = Math.max(0, Number(billingState.ratePerGb) || 0);
    const ratePerScreenDay = Math.max(0, Number(billingState.ratePerScreenDay) || 0);
    const bwMerit = ((billingState.totalProxyBytes || 0) / BYTES_PER_GB) * ratePerGb;
    let screenDayCount = 0;
    for (const d of Object.values(billingState.byDay || {})) {
      if (d && d.screens && typeof d.screens === 'object') {
        screenDayCount += Object.keys(d.screens).length;
      }
    }
    const screenMerit = screenDayCount * ratePerScreenDay;
    const totalMerit = bwMerit + screenMerit;
    const targetUnits = Math.max(0, Math.floor(totalMerit * 100 + 1e-9));
    return {
      ratePerGb,
      ratePerScreenDay,
      bwMerit,
      screenMerit,
      totalMerit,
      targetUnits
    };
  }

  let lastSyncedProxyBytes = billingState.settledProxyBytes || 0;
  let lastSyncedActiveScreens = -1;

  async function syncProxyBillingToServer({ force = false } = {}) {
    if (billingSyncInFlight) return null;
    if (!billingState.autoDeductWallet || typeof solver?.serviceRequest !== 'function') return null;
    const { targetUnits, ratePerGb, ratePerScreenDay } = computeTargetBillingUnits();
    const unsettledUnits = Math.max(0, targetUnits - (billingState.settledUnitsTotal || 0));
    const settings = loadSettings();
    const todayKey = getThaiDateKey();
    const todayBucket = billingState.byDay[todayKey] || { proxyTotalBytes: 0, screens: {} };
    const activeScreensToday = Object.keys(todayBucket.screens || {}).length;
    const effectiveScreensCount = Math.max(activeLeases.size, activeScreensToday);
    const hasActiveProxyState = Boolean(settings.enabled && effectiveScreensCount > 0);
    const hasUnsyncedTraffic = (billingState.totalProxyBytes || 0) > lastSyncedProxyBytes;
    const screensChanged = hasActiveProxyState && effectiveScreensCount !== lastSyncedActiveScreens;
    const statusHeartbeatDue = (hasActiveProxyState || hasUnsyncedTraffic) && (screensChanged || (now() - lastBillingSyncAt >= 60000));
    if (unsettledUnits < 1 && !force && !statusHeartbeatDue) return null;
    if (!force && unsettledUnits < 1 && !screensChanged && (now() - lastBillingSyncAt < 25000)) return null;
    if (!force && unsettledUnits >= 1 && (now() - lastBillingSyncAt < 15000)) return null;

    billingSyncInFlight = true;
    lastBillingSyncAt = now();
    try {
      const deltaBytes = Math.max(0, (billingState.totalProxyBytes || 0) - (billingState.settledProxyBytes || 0));
      const reportId = 'pxbw_' + crypto.createHash('sha256')
        .update(`${currentMachineHwid}|${billingState.installationId}|${billingState.settledUnitsTotal}|${targetUnits}|${billingState.totalProxyBytes || 0}|${effectiveScreensCount}`)
        .digest('hex')
        .slice(0, 32);

      const res = await solver.serviceRequest('/v1/aetheria/pmheenc/proxy/bandwidth-settle', {
        reportId,
        machineId: getMachineId(),
        installationId: billingState.installationId,
        bangkokDay: todayKey,
        deltaUnits: unsettledUnits,
        deltaBytes,
        todayProxyBytes: todayBucket.proxyTotalBytes || 0,
        totalProxyBytes: billingState.totalProxyBytes || 0,
        activeScreensCount: effectiveScreensCount,
        ratePerGb,
        ratePerScreenDay
      });
      if (res && res.success) {
        if (res.billingConfig && typeof res.billingConfig === 'object') {
          if (res.billingConfig.packageGb) billingState.packageGb = Number(res.billingConfig.packageGb);
          if (res.billingConfig.packageMerit !== undefined) billingState.packageMerit = Number(res.billingConfig.packageMerit);
          if (res.billingConfig.ratePerGb !== undefined) billingState.ratePerGb = Number(res.billingConfig.ratePerGb);
          if (res.billingConfig.ratePerScreenDay !== undefined) billingState.ratePerScreenDay = Number(res.billingConfig.ratePerScreenDay);
          if (typeof res.billingConfig.enabled === 'boolean') billingState.autoDeductWallet = res.billingConfig.enabled;
        }
        billingState.settledUnitsTotal = Number.isFinite(Number(res.settledUnitsTotal)) ? Number(res.settledUnitsTotal) : targetUnits;
        if (unsettledUnits >= 1 || (Number(res.chargedUnits) || 0) > 0) {
          billingState.settledProxyBytes = billingState.totalProxyBytes || 0;
        }
        lastSyncedProxyBytes = billingState.totalProxyBytes || 0;
        lastSyncedActiveScreens = effectiveScreensCount;
        billingState.lastSettledAt = now();
        billingState.lastSettlementError = null;
        saveBillingStateNow();
        if (Number.isSafeInteger(res.balanceUnits) && typeof solver.applyOfflineWalletSnapshot === 'function') {
          try { solver.applyOfflineWalletSnapshot({ unitScale: 100, balanceUnits: res.balanceUnits }); } catch (_) {}
        }
        return res;
      }
    } catch (e) {
      billingState.lastSettlementError = e.message || 'SYNC_FAILED';
    } finally {
      billingSyncInFlight = false;
    }
    return null;
  }

  function getBillingStatus() {
    const todayKey = getThaiDateKey();
    const todayBucket = billingState.byDay[todayKey] || { proxyRxBytes: 0, proxyTxBytes: 0, proxyTotalBytes: 0, screens: {} };
    const ratePerGb = Math.max(0, Number(billingState.ratePerGb) || 0);
    const ratePerScreenDay = Math.max(0, Number(billingState.ratePerScreenDay) || 0);
    const todayProxyBytes = todayBucket.proxyTotalBytes || 0;
    const todayScreensMap = todayBucket.screens || {};
    const todayScreenIds = Object.keys(todayScreensMap);
    const activeProxyScreensToday = Math.max(todayScreenIds.length, activeLeases.size);

    const todayBandwidthMerit = (todayProxyBytes / BYTES_PER_GB) * ratePerGb;
    const todayScreenMerit = todayScreenIds.length * ratePerScreenDay;
    const todayTotalMerit = todayBandwidthMerit + todayScreenMerit;

    const { bwMerit, screenMerit, totalMerit, targetUnits } = computeTargetBillingUnits();
    const settledUnits = billingState.settledUnitsTotal || 0;
    const unsettledUnits = Math.max(0, targetUnits - settledUnits);

    const allProfiles = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
    const nameById = new Map(allProfiles.map(p => [p.id, p.name || p.id]));

    const allProfileIds = Array.from(new Set([
      ...allProfiles.map(p => p.id),
      ...Object.keys(billingState.byProfile || {}),
      ...todayScreenIds
    ]));

    const perScreen = allProfileIds.map(pid => {
      const tp = todayScreensMap[pid] || { proxyRxBytes: 0, proxyTxBytes: 0, proxyTotalBytes: 0 };
      const ap = billingState.byProfile[pid] || { proxyRxBytes: 0, proxyTxBytes: 0, proxyTotalBytes: 0 };
      const lease = activeLeases.get(pid);
      const todayBytes = tp.proxyTotalBytes || 0;
      const totalBytes = ap.proxyTotalBytes || 0;
      const usedToday = Boolean(todayScreensMap[pid] || (lease && lease.assigned));
      const todayMerit = ((todayBytes / BYTES_PER_GB) * ratePerGb) + (usedToday ? ratePerScreenDay : 0);
      const totalScreenMerit = ((totalBytes / BYTES_PER_GB) * ratePerGb);
      return {
        profileId: pid,
        profileName: nameById.get(pid) || pid,
        activeLease: Boolean(lease && lease.assigned),
        ip: (lease && lease.ip) || tp.lastIp || ap.lastIp || null,
        todayProxyBytes: todayBytes,
        totalProxyBytes: totalBytes,
        todayMerit: Number(todayMerit.toFixed(4)),
        totalMerit: Number(totalScreenMerit.toFixed(4))
      };
    }).filter(x => x.activeLease || x.todayProxyBytes > 0 || x.totalProxyBytes > 0);

    const byProfileUi = {};
    for (const row of perScreen) {
      byProfileUi[row.profileId] = {
        todayProxyBytes: row.todayProxyBytes,
        totalProxyBytes: row.totalProxyBytes,
        todayMeritPoints: row.todayMerit,
        meritPoints: row.totalMerit
      };
    }

    return {
      enabled: billingState.autoDeductWallet !== false,
      date: todayKey,
      machineHwid: currentMachineHwid.slice(0, 16),
      installationId: billingState.installationId,
      cloneProtected: true,
      cloneDetectedOnBoot,
      cloneResetCount: billingState.cloneResetCount || 0,
      lastCloneResetAt: billingState.lastCloneResetAt || null,
      packageGb: billingState.packageGb || DEFAULT_PACKAGE_GB,
      packageMerit: Number.isFinite(Number(billingState.packageMerit)) ? Number(billingState.packageMerit) : DEFAULT_PACKAGE_MERIT,
      ratePerGb: Number(ratePerGb.toFixed(4)),
      ratePerScreenDay: Number(ratePerScreenDay.toFixed(4)),
      autoDeductWallet: billingState.autoDeductWallet !== false,
      todayProxyRxBytes: todayBucket.proxyRxBytes || 0,
      todayProxyTxBytes: todayBucket.proxyTxBytes || 0,
      todayProxyBytes,
      todayBytes: todayProxyBytes,
      todayProxyGb: Number((todayProxyBytes / BYTES_PER_GB).toFixed(4)),
      todayGb: Number((todayProxyBytes / BYTES_PER_GB).toFixed(4)),
      activeProxyScreensToday,
      todayActiveScreensCount: activeProxyScreensToday,
      todayBandwidthMerit: Number(todayBandwidthMerit.toFixed(4)),
      todayScreenMerit: Number(todayScreenMerit.toFixed(4)),
      todayTotalMerit: Number(todayTotalMerit.toFixed(4)),
      todayMeritPoints: Number(todayTotalMerit.toFixed(4)),
      totalProxyRxBytes: billingState.totalProxyRxBytes || 0,
      totalProxyTxBytes: billingState.totalProxyTxBytes || 0,
      totalProxyBytes: billingState.totalProxyBytes || 0,
      totalProxyGb: Number(((billingState.totalProxyBytes || 0) / BYTES_PER_GB).toFixed(4)),
      totalGb: Number(((billingState.totalProxyBytes || 0) / BYTES_PER_GB).toFixed(4)),
      totalBandwidthMerit: Number(bwMerit.toFixed(4)),
      totalScreenMerit: Number(screenMerit.toFixed(4)),
      totalMerit: Number(totalMerit.toFixed(4)),
      totalMeritPoints: Number(totalMerit.toFixed(4)),
      targetUnits,
      settledUnits,
      syncedChargedUnits: settledUnits * 100,
      settledMerit: Number((settledUnits / 100).toFixed(2)),
      unsettledUnits,
      pendingUnits: unsettledUnits * 100,
      unsettledMerit: Number((unsettledUnits / 100).toFixed(2)),
      lastSettledAt: billingState.lastSettledAt || null,
      lastSettlementError: billingState.lastSettlementError || null,
      perScreen,
      byProfile: byProfileUi
    };
  }

  function updateBillingConfig(patch = {}) {
    if (patch.packageGb !== undefined) {
      billingState.packageGb = Math.max(1, Math.min(1000000, Number(patch.packageGb) || DEFAULT_PACKAGE_GB));
    }
    if (patch.packageMerit !== undefined) {
      billingState.packageMerit = Math.max(0, Math.min(1000000, Number(patch.packageMerit) || 0));
    }
    if (patch.ratePerGb !== undefined && Number.isFinite(Number(patch.ratePerGb)) && Number(patch.ratePerGb) >= 0) {
      billingState.ratePerGb = Number(Number(patch.ratePerGb).toFixed(4));
    } else if (patch.packageGb !== undefined || patch.packageMerit !== undefined) {
      billingState.ratePerGb = Number((billingState.packageMerit / billingState.packageGb).toFixed(4));
    }
    if (patch.ratePerScreenDay !== undefined && Number.isFinite(Number(patch.ratePerScreenDay)) && Number(patch.ratePerScreenDay) >= 0) {
      billingState.ratePerScreenDay = Number(Number(patch.ratePerScreenDay).toFixed(4));
    }
    if (typeof patch.autoDeductWallet === 'boolean') {
      billingState.autoDeductWallet = patch.autoDeductWallet;
    } else if (typeof patch.enabled === 'boolean') {
      billingState.autoDeductWallet = patch.enabled;
    }
    // Re-baseline settledUnitsTotal to current targetUnits if rate changed so changing the rate doesn't retroactively charge old bytes
    const { targetUnits } = computeTargetBillingUnits();
    billingState.settledUnitsTotal = targetUnits;
    billingState.settledProxyBytes = billingState.totalProxyBytes || 0;
    saveBillingStateNow();
    return getBillingStatus();
  }

  function getTrafficStats() {
    const elapsedSec = Math.max(1, Math.round((now() - trafficState.startedAt) / 1000));
    const sessionProxyBytes = trafficState.proxyRxBytes + trafficState.proxyTxBytes;
    const persistedTotalBytes = billingState.totalProxyBytes || 0;
    const proxyTotalBytes = Math.max(sessionProxyBytes, persistedTotalBytes);
    const directTotalBytes = trafficState.directRxBytes + trafficState.directTxBytes;
    const proxyBps = elapsedSec >= 2 ? Math.round(sessionProxyBytes / elapsedSec) : 0;
    const cacheStatus = assetCache ? assetCache.getStatus() : null;
    return {
      startedAt: trafficState.startedAt,
      elapsedSec,
      proxyRxBytes: Math.max(trafficState.proxyRxBytes, billingState.totalProxyRxBytes || 0),
      proxyTxBytes: Math.max(trafficState.proxyTxBytes, billingState.totalProxyTxBytes || 0),
      proxyTotalBytes,
      sessionProxyBytes,
      proxyBps,
      proxyBytesPerHour: proxyBps * 3600,
      directRxBytes: trafficState.directRxBytes,
      directTxBytes: trafficState.directTxBytes,
      directTotalBytes,
      byProfile: trafficState.byProfile,
      topHosts: Array.isArray(lastDaemonTopHosts) ? lastDaemonTopHosts : [],
      deadHosts: usePersistentDaemon
        ? (Array.isArray(lastDaemonDeadHosts) ? lastDaemonDeadHosts : [])
        : getLocalDeadHosts(20),
      assetCache: cacheStatus,
      billing: getBillingStatus()
    };
  }

  function resetTrafficStats({ resetAssetCacheStats = true, resetBillingStats = false } = {}) {
    trafficState.startedAt = now();
    trafficState.proxyRxBytes = 0;
    trafficState.proxyTxBytes = 0;
    trafficState.directRxBytes = 0;
    trafficState.directTxBytes = 0;
    trafficState.byProfile = {};
    if (resetBillingStats) {
      billingState.totalProxyRxBytes = 0;
      billingState.totalProxyTxBytes = 0;
      billingState.totalProxyBytes = 0;
      billingState.settledProxyBytes = 0;
      billingState.settledUnitsTotal = 0;
      billingState.byDay = {};
      billingState.byProfile = {};
      saveBillingStateNow();
    }
    if (resetAssetCacheStats && assetCache && typeof assetCache.resetStats === 'function') {
      assetCache.resetStats();
    }
    return getTrafficStats();
  }

  function loadSettings() {
    const t = now();
    if (cachedSettings && (t - cachedSettingsCheckedAt < 3000)) {
      return { ...cachedSettings };
    }
    const mtime = statMtimeMs(settingsFile);
    if (cachedSettings && mtime === cachedSettingsMtimeMs) {
      cachedSettingsCheckedAt = t;
      return { ...cachedSettings };
    }
    const raw = readJson(settingsFile, {});
    if (raw && typeof raw === 'object' && raw.enabled !== true && Number(raw.maxScreensPerIp) === 3 && !raw.default6Migrated) {
      raw.maxScreensPerIp = 6;
      raw.default6Migrated = true;
      try { writeJson(settingsFile, raw); } catch (_) {}
    }
    const maxScreensPerIp = Math.max(1, Math.min(20, parseInt(raw.maxScreensPerIp, 10) || DEFAULT_MAX_SCREENS_PER_IP));
    const mode = raw.mode === 'local-pool' ? 'local-pool' : 'owner-queue';
    const localAssetCache = raw.localAssetCache !== false;
    cachedSettings = {
      enabled: raw.enabled === true,
      mode,
      maxScreensPerIp,
      onlyGameTraffic: raw.onlyGameTraffic !== false,
      localAssetCache,
      default6Migrated: Boolean(raw.default6Migrated),
      forceDisableRev: raw.forceDisableRev || null,
      lastTestedIp: raw.lastTestedIp || null,
      lastTestedAt: raw.lastTestedAt || null,
      ...(Array.isArray(raw.tunnelConnectTimeoutsMs)
        ? { tunnelConnectTimeoutsMs: normalizeTimeoutsMs(raw.tunnelConnectTimeoutsMs, DEFAULT_TUNNEL_CONNECT_TIMEOUTS_MS, 2000, 15000) }
        : {}),
      ...(Array.isArray(raw.tunnelRetryDelaysMs)
        ? { tunnelRetryDelaysMs: normalizeRetryDelaysMs(raw.tunnelRetryDelaysMs, DEFAULT_TUNNEL_RETRY_DELAYS_MS, 50, 10000) }
        : {}),
      ...(Array.isArray(raw.tunnelRetry429DelaysMs)
        ? { tunnelRetry429DelaysMs: normalizeRetryDelaysMs(raw.tunnelRetry429DelaysMs, DEFAULT_TUNNEL_429_DELAYS_MS, 100, 15000) }
        : {}),
      updatedAt: raw.updatedAt || null
    };
    cachedSettingsMtimeMs = statMtimeMs(settingsFile);
    cachedSettingsCheckedAt = t;
    return { ...cachedSettings };
  }

  function saveSettings(patch = {}) {
    const cur = loadSettings();
    const next = {
      ...cur,
      ...(typeof patch.enabled === 'boolean' ? { enabled: patch.enabled } : {}),
      ...(patch.mode === 'local-pool' || patch.mode === 'owner-queue' ? { mode: patch.mode } : {}),
      ...(patch.maxScreensPerIp !== undefined ? { maxScreensPerIp: Math.max(1, Math.min(20, parseInt(patch.maxScreensPerIp, 10) || DEFAULT_MAX_SCREENS_PER_IP)) } : {}),
      ...(typeof patch.onlyGameTraffic === 'boolean' ? { onlyGameTraffic: patch.onlyGameTraffic } : {}),
      ...(typeof patch.localAssetCache === 'boolean' ? { localAssetCache: patch.localAssetCache } : {}),
      default6Migrated: Boolean(patch.default6Migrated !== undefined ? patch.default6Migrated : (cur.default6Migrated || patch.maxScreensPerIp !== undefined)),
      ...(patch.forceDisableRev !== undefined ? { forceDisableRev: patch.forceDisableRev } : {}),
      ...(patch.lastTestedIp !== undefined ? { lastTestedIp: patch.lastTestedIp } : {}),
      ...(patch.lastTestedAt !== undefined ? { lastTestedAt: patch.lastTestedAt } : {}),
      ...(Array.isArray(patch.tunnelConnectTimeoutsMs)
        ? { tunnelConnectTimeoutsMs: normalizeTimeoutsMs(patch.tunnelConnectTimeoutsMs, DEFAULT_TUNNEL_CONNECT_TIMEOUTS_MS, 2000, 15000) }
        : {}),
      ...(Array.isArray(patch.tunnelRetryDelaysMs)
        ? { tunnelRetryDelaysMs: normalizeRetryDelaysMs(patch.tunnelRetryDelaysMs, DEFAULT_TUNNEL_RETRY_DELAYS_MS, 50, 10000) }
        : {}),
      ...(Array.isArray(patch.tunnelRetry429DelaysMs)
        ? { tunnelRetry429DelaysMs: normalizeRetryDelaysMs(patch.tunnelRetry429DelaysMs, DEFAULT_TUNNEL_429_DELAYS_MS, 100, 15000) }
        : {}),
      updatedAt: now()
    };
    writeJson(settingsFile, next);
    cachedSettings = null;
    cachedSettingsMtimeMs = -1;
    cachedSettingsCheckedAt = 0;
    if (assetCache && typeof assetCache.setEnabled === 'function') {
      assetCache.setEnabled(next.localAssetCache !== false);
    }
    syncDaemonState().catch(() => {});
    return loadSettings();
  }

  try {
    const initSt = loadSettings();
    if (assetCache && typeof assetCache.setEnabled === 'function') {
      assetCache.setEnabled(initSt.localAssetCache !== false);
    }
  } catch (_) {}


  function loadPool() {
    const settings = loadSettings();
    const t = now();
    if (
      cachedPool &&
      cachedPoolMaxPerIp === settings.maxScreensPerIp &&
      cachedPoolBlockedRev === blockedCacheRev &&
      (t - cachedPoolCheckedAt < 5000)
    ) {
      return cachedPool;
    }
    const mtime = statMtimeMs(poolFile);
    if (
      cachedPool &&
      cachedPoolMaxPerIp === settings.maxScreensPerIp &&
      cachedPoolBlockedRev === blockedCacheRev &&
      mtime === cachedPoolMtimeMs
    ) {
      cachedPoolCheckedAt = t;
      return cachedPool;
    }
    const raw = readJson(poolFile, { rawText: '', proxies: [] });
    const rawText = typeof raw.rawText === 'string' ? raw.rawText : '';
    const parsed = parseProxyPoolText(rawText || raw.proxies || [], settings.maxScreensPerIp);
    const proxies = parsed.map(p => {
      const blockInfo = getProxyBlockInfo(p);
      return {
        ...p,
        blocked: Boolean(blockInfo),
        blockInfo: blockInfo || null
      };
    });
    cachedPool = { rawText, proxies };
    cachedPoolMtimeMs = mtime;
    cachedPoolCheckedAt = t;
    cachedPoolMaxPerIp = settings.maxScreensPerIp;
    cachedPoolBlockedRev = blockedCacheRev;
    return cachedPool;
  }

  function savePool(rawText, maxScreensPerIp) {
    const s = loadSettings();
    const maxPerIp = maxScreensPerIp || s.maxScreensPerIp || DEFAULT_MAX_SCREENS_PER_IP;
    const text = typeof rawText === 'string' ? rawText.trim() : '';
    const parsed = parseProxyPoolText(text, maxPerIp);
    const proxies = parsed.map(p => {
      const blockInfo = getProxyBlockInfo(p);
      return {
        ...p,
        blocked: Boolean(blockInfo),
        blockInfo: blockInfo || null
      };
    });
    writeJson(poolFile, {
      updatedAt: now(),
      maxScreensPerIp: maxPerIp,
      rawText: text,
      proxies
    });
    cachedPool = { rawText: text, proxies };
    cachedPoolMtimeMs = statMtimeMs(poolFile);
    cachedPoolCheckedAt = now();
    cachedPoolMaxPerIp = s.maxScreensPerIp;
    cachedPoolBlockedRev = blockedCacheRev;
    return cachedPool;
  }

  function getBlockedProxies() {
    return Array.from(blockedProxies.values()).sort((a, b) => (Number(b.blockedAt) || 0) - (Number(a.blockedAt) || 0));
  }

  async function markProxyJailCooldownForProfile(profileId, meta = {}) {
    const pid = String(profileId || '').trim();
    const activeLease = pid ? activeLeases.get(pid) : null;
    const { proxies } = loadPool();
    let targetProxy = null;

    if (activeLease && (activeLease.proxyId || activeLease.ip || activeLease.proxyHost)) {
      targetProxy = {
        proxyId: activeLease.proxyId || '',
        labelIp: activeLease.ip || activeLease.proxyHost || '',
        host: activeLease.proxyHost || activeLease.ip || '',
        port: Number(activeLease.proxyPort) || 0
      };
    } else if (pid && stickyHistory.has(pid)) {
      const sId = stickyHistory.get(pid);
      const found = proxies.find(p => p.proxyId === sId);
      if (found) {
        targetProxy = {
          proxyId: found.proxyId,
          labelIp: found.labelIp || found.host || '',
          host: found.host || found.labelIp || '',
          port: Number(found.port) || 0
        };
      }
    } else if (meta && (meta.proxyId || meta.ip || meta.host)) {
      targetProxy = {
        proxyId: String(meta.proxyId || '').trim(),
        labelIp: String(meta.ip || meta.host || '').trim(),
        host: String(meta.host || meta.ip || '').trim(),
        port: Number(meta.port) || 0
      };
    }

    if (pid && stickyHistory.has(pid)) {
      stickyHistory.delete(pid);
      saveStickyHistory();
    }

    if (!targetProxy || (!targetProxy.proxyId && !targetProxy.labelIp && !targetProxy.host)) {
      return {
        success: true,
        blocked: false,
        cooldown: false,
        reason: 'NO_ACTIVE_PROXY_FOR_PROFILE',
        blockedCount: blockedProxies.size
      };
    }

    const cooldownUntilMs = now() + JAIL_IP_COOLDOWN_MS;
    if (targetProxy.proxyId) jailCooldowns.set(targetProxy.proxyId, cooldownUntilMs);
    if (targetProxy.labelIp) jailCooldowns.set(`ip:${String(targetProxy.labelIp).toLowerCase()}`, cooldownUntilMs);
    if (targetProxy.host) jailCooldowns.set(`ip:${String(targetProxy.host).toLowerCase()}`, cooldownUntilMs);

    const reasonText = String(meta.reason || 'ตัวละครถูกดึงเข้าคุก').trim();
    if (typeof solver?.serviceRequest === 'function') {
      await solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-block', {
        machineId: getMachineId(),
        proxyId: targetProxy.proxyId || undefined,
        ip: targetProxy.labelIp || targetProxy.host,
        labelIp: targetProxy.labelIp || targetProxy.host,
        host: targetProxy.host || targetProxy.labelIp,
        proxyHost: targetProxy.host || targetProxy.labelIp,
        port: targetProxy.port || undefined,
        proxyPort: targetProxy.port || undefined,
        reason: reasonText,
        trigger: 'jailed',
        triggerType: 'jailed',
        profileId: pid || undefined,
        charName: String(meta.charName || '').trim() || undefined
      }).catch(() => {});
    }

    return {
      success: true,
      blocked: false,
      cooldown: true,
      cooldownUntilMs,
      proxyId: targetProxy.proxyId || null,
      ip: targetProxy.labelIp || targetProxy.host || null,
      port: targetProxy.port || 0,
      blockedCount: blockedProxies.size
    };
  }

  async function blockProxyForProfile(profileId, meta = {}) {
    if (isJailOnlyBlockRecord(meta)) {
      const cd = await markProxyJailCooldownForProfile(profileId, meta);
      return {
        success: true,
        blocked: false,
        skipped: true,
        cooldown: Boolean(cd.cooldown),
        cooldownUntilMs: cd.cooldownUntilMs || null,
        reason: 'JAIL_DOES_NOT_BLOCK_IP',
        evictedProfileIds: [],
        blockedCount: blockedProxies.size
      };
    }
    const pid = String(profileId || '').trim();
    const { proxies } = loadPool();
    const settings = loadSettings();
    const maxPerIp = settings.maxScreensPerIp || DEFAULT_MAX_SCREENS_PER_IP;

    let targetProxy = null;
    const activeLease = pid ? (activeLeases.get(pid) || lastKnownLeases.get(pid)) : null;
    if (activeLease && (activeLease.proxyId || activeLease.ip || activeLease.proxyHost)) {
      targetProxy = proxies.find(p => p.proxyId === activeLease.proxyId) || {
        proxyId: activeLease.proxyId || `px_${crypto.createHash('sha1').update(`${activeLease.proxyHost || activeLease.ip}:${activeLease.proxyPort || 0}`).digest('hex').slice(0, 12)}`,
        labelIp: activeLease.ip || activeLease.proxyHost,
        host: activeLease.proxyHost || activeLease.ip,
        port: Number(activeLease.proxyPort) || 0,
        scheme: activeLease.scheme || 'http'
      };
    }

    if (!targetProxy && pid && stickyHistory.has(pid)) {
      const stickyId = stickyHistory.get(pid);
      targetProxy = proxies.find(p => p.proxyId === stickyId) || null;
    }

    // Fallback: if profile hasn't leased yet or Proxy is currently toggled off, check its deterministic block slot
    if (!targetProxy && pid && typeof loadProfiles === 'function') {
      try {
        const allProfiles = loadProfiles() || [];
        const orderIdx = allProfiles.findIndex(p => p && p.id === pid);
        const enabledUnblocked = proxies.filter(p => p.enabled !== false && !isProxyBlocked(p));
        if (orderIdx >= 0 && Math.floor(orderIdx / maxPerIp) < enabledUnblocked.length) {
          targetProxy = enabledUnblocked[Math.floor(orderIdx / maxPerIp)];
        }
      } catch (_) {}
    }

    if (!targetProxy && (meta.proxyId || meta.ip || meta.host)) {
      const mId = String(meta.proxyId || '').trim();
      const mIp = String(meta.ip || meta.host || '').trim();
      targetProxy = proxies.find(p => (mId && p.proxyId === mId) || (mIp && (p.labelIp === mIp || p.host === mIp))) || {
        proxyId: mId || `ip:${mIp}`,
        labelIp: mIp,
        host: String(meta.host || mIp),
        port: Number(meta.port) || 0,
        scheme: 'http'
      };
    }

    if (!targetProxy) {
      return {
        success: false,
        blocked: false,
        reason: 'NO_PROXY_ASSIGNED_TO_PROFILE'
      };
    }

    const key = targetProxy.proxyId || `ip:${targetProxy.labelIp || targetProxy.host}`;
    const existing = blockedProxies.get(key);
    const affectedProfiles = new Set(Array.isArray(existing?.affectedProfiles) ? existing.affectedProfiles : []);
    if (pid) affectedProfiles.add(pid);

    // Find all profiles currently sharing this banned IP
    const evictedProfileIds = [];
    for (const [leasedPid, l] of Array.from(activeLeases.entries())) {
      if (l.proxyId === targetProxy.proxyId || (targetProxy.labelIp && l.ip === targetProxy.labelIp)) {
        affectedProfiles.add(leasedPid);
        activeLeases.delete(leasedPid);
        evictedProfileIds.push(leasedPid);
      }
    }
    for (const [stickyPid, sProxyId] of Array.from(stickyHistory.entries())) {
      if (sProxyId === targetProxy.proxyId) {
        stickyHistory.delete(stickyPid);
      }
    }
    saveStickyHistory();

    const blockEntry = {
      key,
      proxyId: targetProxy.proxyId || key,
      ip: targetProxy.labelIp || targetProxy.host || '',
      host: targetProxy.host || targetProxy.labelIp || '',
      port: Number(targetProxy.port) || 0,
      scheme: targetProxy.scheme || 'http',
      raw: targetProxy.raw || '',
      reason: String(meta.reason || existing?.reason || 'บัญชีถูกระงับ / โดนแบน IP').trim(),
      trigger: String(meta.trigger || existing?.trigger || 'account_banned').trim(),
      profileId: pid || existing?.profileId || null,
      profileName: String(meta.profileName || existing?.profileName || '').trim(),
      charName: String(meta.charName || existing?.charName || '').trim(),
      account: String(meta.account || existing?.account || '').trim(),
      affectedProfiles: Array.from(affectedProfiles),
      blockedAt: existing?.blockedAt || now(),
      updatedAt: now()
    };

    blockedProxies.set(key, blockEntry);
    saveBlockedProxies();

    // Notify owner-host backend to disable this banned IP in owner_screen_proxy_pool
    if (typeof solver?.serviceRequest === 'function') {
      await solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-block', {
        machineId: getMachineId(),
        proxyId: blockEntry.proxyId,
        ip: blockEntry.ip,
        labelIp: blockEntry.ip,
        host: blockEntry.host,
        proxyHost: blockEntry.host,
        port: blockEntry.port,
        proxyPort: blockEntry.port,
        reason: blockEntry.reason,
        trigger: blockEntry.trigger,
        triggerType: blockEntry.trigger,
        profileId: blockEntry.profileId,
        charName: blockEntry.charName
      }).catch(() => {});
    }

    // Re-allocate clean IPs for other profiles that were sharing this IP (excluding the banned profile itself or all affected profiles when closing the entire IP/Device group)
    const profilesToReassign = meta.stopAllAffectedProfiles
      ? []
      : evictedProfileIds.filter(id => id !== pid || !meta.stopBannedProfile);
    if (settings.enabled && profilesToReassign.length > 0) {
      if (settings.mode === 'owner-queue' && typeof solver?.serviceRequest === 'function') {
        await acquireLeasesForProfiles(profilesToReassign);
      } else {
        allocateFromLocalPool(profilesToReassign.map(id => ({ profileId: id })));
      }
    }
    syncDaemonState().catch(() => {});
    for (const evictedId of evictedProfileIds) {
      resetProfileSockets(evictedId);
    }

    return {
      success: true,
      blocked: true,
      entry: blockEntry,
      evictedProfileIds,
      blockedCount: blockedProxies.size
    };
  }

  async function blockProxyManual({ proxyId, ip, host, port, reason, trigger } = {}) {
    return blockProxyForProfile('', {
      proxyId,
      ip: ip || host,
      host: host || ip,
      port,
      reason: reason || 'บล็อคด้วยตัวเอง (Manual Block)',
      trigger: trigger || 'manual'
    });
  }

  function unblockProxy({ key, proxyId, ip } = {}) {
    let removed = 0;
    const targetKey = String(key || proxyId || '').trim();
    const targetIp = String(ip || '').trim();
    for (const [k, v] of Array.from(blockedProxies.entries())) {
      if ((targetKey && (k === targetKey || v.proxyId === targetKey)) || (targetIp && (v.ip === targetIp || v.host === targetIp))) {
        blockedProxies.delete(k);
        removed++;
      }
    }
    if (removed > 0) {
      saveBlockedProxies();
      syncDaemonState().catch(() => {});
    }
    return {
      success: true,
      removed,
      blockedCount: blockedProxies.size,
      blockedProxies: getBlockedProxies()
    };
  }

  function clearAllBlockedProxies() {
    const count = blockedProxies.size;
    blockedProxies.clear();
    saveBlockedProxies();
    if (count > 0) syncDaemonState().catch(() => {});
    return {
      success: true,
      removed: count,
      blockedCount: 0,
      blockedProxies: []
    };
  }

  function pruneBlockedFromPool() {
    const settings = loadSettings();
    const { rawText } = loadPool();
    const lines = String(rawText || '').split(/\r?\n/);
    const keptLines = [];
    let removedCount = 0;
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        keptLines.push(line);
        continue;
      }
      const parsed = parseSingleProxyLine(trimmed, 0, settings.maxScreensPerIp);
      if (parsed && isProxyBlocked(parsed)) {
        removedCount++;
        continue;
      }
      keptLines.push(line);
    }
    const cleanText = keptLines.join('\n').trim();
    const saved = savePool(cleanText, settings.maxScreensPerIp);
    return {
      success: true,
      removedCount,
      remainingCount: saved.proxies.length,
      poolText: saved.rawText
    };
  }

  function syncLocalCustomGroupReservations(enabledPool, poolMap, customIpGroups) {
    const saved = readJson(localCustomGroupsFile, { reservations: {} });
    const prevRes = (saved && saved.reservations && typeof saved.reservations === 'object') ? saved.reservations : {};
    const nextRes = {};
    const validGroupIds = new Set(customIpGroups.map(g => g.id));
    let dirty = Object.keys(prevRes).some(k => !validGroupIds.has(k));

    // Preserve still-valid existing reservations first (skip Home IP rings)
    const usedProxyIds = new Set();
    for (const cg of customIpGroups) {
      if (cg.useHomeIp) {
        if (prevRes[cg.id]) dirty = true;
        continue;
      }
      const existingPid = prevRes[cg.id];
      if (existingPid && poolMap.has(existingPid) && !usedProxyIds.has(existingPid)) {
        nextRes[cg.id] = existingPid;
        usedProxyIds.add(existingPid);
      } else if (existingPid) {
        dirty = true;
      }
    }

    // Count active leases per proxy so newly reserved custom groups prefer unused proxies
    const activeCountByProxy = new Map();
    for (const l of activeLeases.values()) {
      if (l && l.proxyId && !l.useHomeIp) {
        activeCountByProxy.set(l.proxyId, (activeCountByProxy.get(l.proxyId) || 0) + 1);
      }
    }

    // Assign fresh dedicated proxies to unreserved custom IP groups
    const sortedCandidates = [...enabledPool].sort((a, b) => {
      const aJail = isProxyOnJailCooldown(a) ? 1 : 0;
      const bJail = isProxyOnJailCooldown(b) ? 1 : 0;
      if (aJail !== bJail) return aJail - bJail;
      const aUse = activeCountByProxy.get(a.proxyId) || 0;
      const bUse = activeCountByProxy.get(b.proxyId) || 0;
      return aUse - bUse;
    });

    customGroupLeasesMap.clear();
    for (const cg of customIpGroups) {
      if (cg.useHomeIp) continue;
      if (!nextRes[cg.id]) {
        const cand = sortedCandidates.find(p => !usedProxyIds.has(p.proxyId)) || null;
        if (cand) {
          nextRes[cg.id] = cand.proxyId;
          usedProxyIds.add(cand.proxyId);
          dirty = true;
        }
      }
      const proxy = nextRes[cg.id] ? (poolMap.get(nextRes[cg.id]) || null) : null;
      const shareCount = Math.max(1, Array.isArray(cg.profileIds) ? cg.profileIds.length : 1);
      customGroupLeasesMap.set(cg.id, {
        id: cg.id,
        name: cg.name,
        assigned: Boolean(proxy),
        useHomeIp: false,
        ipMode: 'proxy',
        proxyId: proxy ? proxy.proxyId : null,
        ip: proxy ? proxy.labelIp : null,
        proxyHost: proxy ? proxy.host : null,
        proxyPort: proxy ? proxy.port : null,
        scheme: proxy ? proxy.scheme : 'http',
        profileCount: Array.isArray(cg.profileIds) ? cg.profileIds.length : 0,
        maxScreens: shareCount,
        surchargePct: computeLocalSurchargePct(shareCount, true),
        error: proxy ? null : (enabledPool.length === 0 ? 'ยังไม่มี Proxy IP ในคิว' : 'คิว Proxy IP ไม่พอจองวงพิเศษ')
      });
    }
    overlayHomeCustomGroupLeases(customIpGroups);

    if (dirty || Object.keys(nextRes).length !== Object.keys(prevRes).length) {
      try { writeJson(localCustomGroupsFile, { reservations: nextRes, updatedAt: now() }); } catch (_) {}
    }

    return { reservations: nextRes, reservedProxyIds: usedProxyIds };
  }

  // Local 1 IP : N Screens Queue Allocator
  function allocateFromLocalPool(requestedProfiles) {
    const settings = loadSettings();
    const { proxies } = loadPool();
    const enabledPool = proxies.filter(p => p.enabled !== false && !isProxyBlocked(p));
    const poolMap = new Map(enabledPool.map(p => [p.proxyId, p]));
    const maxPerIp = settings.maxScreensPerIp || DEFAULT_MAX_SCREENS_PER_IP;
    const { customIpGroups, profileGroupMap } = readCustomIpGroupsState();
    const { reservations: customResMap, reservedProxyIds } = syncLocalCustomGroupReservations(enabledPool, poolMap, customIpGroups);
    const autoEnabledPool = enabledPool.filter(p => !reservedProxyIds.has(p.proxyId));

    const profileOrderMap = new Map();
    try {
      const allProfiles = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
      let autoIdx = 0;
      allProfiles.forEach((p) => {
        if (p && p.id && !profileGroupMap.has(p.id)) {
          profileOrderMap.set(p.id, autoIdx++);
        }
      });
    } catch (_) {}

    // Prune activeLeases for profiles whose proxy is no longer in pool, was blocked, or changed auto/custom group
    for (const [pid, l] of Array.from(activeLeases.entries())) {
      const customMeta = profileGroupMap.get(pid);
      const wantKey = customMeta ? customMeta.ipGroupKey : 'auto';
      const haveKey = l.ipGroupKey || 'auto';
      if (customMeta && customMeta.useHomeIp) {
        if (!l.useHomeIp || haveKey !== wantKey) {
          activeLeases.delete(pid);
        }
        continue;
      }
      const wrongReserved = !customMeta && reservedProxyIds.has(l.proxyId);
      const wrongCustomProxy = Boolean(customMeta && customResMap[customMeta.customGroupId] && l.proxyId !== customResMap[customMeta.customGroupId]);
      if (l.useHomeIp || !poolMap.has(l.proxyId) || isProxyBlocked(l) || haveKey !== wantKey || wrongReserved || wrongCustomProxy) {
        activeLeases.delete(pid);
      }
    }

    const slotsByProxy = new Map();
    for (const p of enabledPool) slotsByProxy.set(p.proxyId, new Map());
    for (const [pid, l] of activeLeases.entries()) {
      const m = slotsByProxy.get(l.proxyId);
      if (m) m.set(pid, l.slotNo || 1);
    }

    const pickFreeSlotNo = (usedMap, maxScreens) => {
      const taken = new Set(usedMap.values());
      for (let s = 1; s <= maxScreens; s++) {
        if (!taken.has(s)) return s;
      }
      return usedMap.size + 1;
    };

    const results = [];
    let stickyChanged = false;
    const autoCleanPool = autoEnabledPool.filter(p => !isProxyOnJailCooldown(p));

    for (const reqItem of requestedProfiles) {
      const pid = reqItem.profileId;
      const customMeta = profileGroupMap.get(pid) || (
        reqItem.ipGroupKey && String(reqItem.ipGroupKey).startsWith('home:')
          ? { customGroupId: String(reqItem.ipGroupKey).slice(5), useHomeIp: true, ipMode: 'home', ipGroupKey: String(reqItem.ipGroupKey), groupCap: Math.max(1, Number(reqItem.groupCap) || 1) }
          : (reqItem.ipGroupKey && String(reqItem.ipGroupKey).startsWith('custom:')
              ? { customGroupId: String(reqItem.ipGroupKey).slice(7), useHomeIp: false, ipMode: 'proxy', ipGroupKey: String(reqItem.ipGroupKey), groupCap: Math.max(1, Number(reqItem.groupCap) || 1) }
              : null)
      );

      if (customMeta && customMeta.useHomeIp) {
        const prev = activeLeases.get(pid);
        const homeLease = buildHomeIpLease(pid, customMeta);
        activeLeases.set(pid, homeLease);
        if (prev && !prev.useHomeIp && prev.proxyId) {
          resetProfileSockets(pid);
        }
        results.push(homeLease);
        continue;
      }

      if (customMeta) {
        const resProxyId = customResMap[customMeta.customGroupId];
        const cand = resProxyId ? poolMap.get(resProxyId) : null;
        const cap = Math.max(1, Number(customMeta.groupCap) || 1);
        if (!cand) {
          results.push({
            assigned: false,
            profileId: pid,
            code: enabledPool.length === 0 ? 'IP_POOL_EMPTY' : 'IP_POOL_EXHAUSTED',
            error: enabledPool.length === 0
              ? (proxies.length > 0 ? 'Proxy IP ในคิวถูกบล็อค (โดนแบน/เข้าคุก) หมดแล้ว' : 'ยังไม่ได้ใส่รายการ Proxy IP')
              : 'ยังไม่มี Proxy IP ว่างสำหรับวงแยกพิเศษนี้'
          });
          continue;
        }
        const usedMap = slotsByProxy.get(cand.proxyId);
        let chosenSlotNo = usedMap.has(pid) ? usedMap.get(pid) : null;
        if (chosenSlotNo === null) {
          if (usedMap.size >= cap) {
            results.push({
              assigned: false,
              profileId: pid,
              code: 'IP_POOL_EXHAUSTED',
              error: `วง IP พิเศษนี้เต็มแล้ว (${cap} จอ)`
            });
            continue;
          }
          chosenSlotNo = pickFreeSlotNo(usedMap, cap);
          usedMap.set(pid, chosenSlotNo);
        }
        const leaseObj = {
          assigned: true,
          profileId: pid,
          proxyId: cand.proxyId,
          ip: cand.labelIp,
          scheme: cand.scheme,
          proxyHost: cand.host,
          proxyPort: cand.port,
          proxyUser: cand.user,
          proxyPass: cand.pass,
          slotNo: chosenSlotNo,
          maxScreens: cap,
          groupCap: cap,
          activeOnIp: usedMap ? usedMap.size : 1,
          ipGroupKey: customMeta.ipGroupKey,
          isCustomIp: true,
          source: 'local-pool',
          expiresAt: now() + LEASE_TTL_MS
        };
        activeLeases.set(pid, leaseObj);
        if (stickyHistory.get(pid) !== cand.proxyId) {
          stickyHistory.set(pid, cand.proxyId);
          stickyChanged = true;
        }
        results.push(leaseObj);
        continue;
      }

      let chosenProxy = null;
      let chosenSlotNo = 1;
      const existingActive = activeLeases.get(pid);

      // Keep already-active survivor screen on its IP even if that IP entered soft jail cooldown
      if (existingActive && poolMap.has(existingActive.proxyId) && !reservedProxyIds.has(existingActive.proxyId)) {
        const cand = poolMap.get(existingActive.proxyId);
        const usedMap = slotsByProxy.get(cand.proxyId);
        const cap = maxPerIp;
        if (usedMap.has(pid) && usedMap.size <= cap) {
          chosenProxy = cand;
          chosenSlotNo = usedMap.get(pid);
        }
      }

      const orderIdx = profileOrderMap.has(pid) ? profileOrderMap.get(pid) : -1;
      const preferredBlockProxy = (!chosenProxy && !rotatedStickyOverrides.has(pid) && orderIdx >= 0 && Math.floor(orderIdx / maxPerIp) < autoEnabledPool.length)
        ? autoEnabledPool[Math.floor(orderIdx / maxPerIp)]
        : null;
      const preferredSlotInBlock = orderIdx >= 0 ? ((orderIdx % maxPerIp) + 1) : 1;

      if (!chosenProxy && preferredBlockProxy && (!isProxyOnJailCooldown(preferredBlockProxy) || autoCleanPool.length === 0)) {
        const usedMap = slotsByProxy.get(preferredBlockProxy.proxyId);
        const cap = maxPerIp;
        if (usedMap.has(pid) && usedMap.size <= cap) {
          chosenProxy = preferredBlockProxy;
          chosenSlotNo = usedMap.get(pid);
        } else if (!usedMap.has(pid) && usedMap.size < cap) {
          // Remove from any old proxy slot if it moved IP blocks
          for (const m of slotsByProxy.values()) {
            if (m.has(pid)) m.delete(pid);
          }
          chosenProxy = preferredBlockProxy;
          const taken = new Set(usedMap.values());
          chosenSlotNo = !taken.has(preferredSlotInBlock)
            ? preferredSlotInBlock
            : pickFreeSlotNo(usedMap, cap);
          usedMap.set(pid, chosenSlotNo);
        }
      }

      if (!chosenProxy) {
        const stickyProxyId = existingActive?.proxyId || stickyHistory.get(pid);

        if (stickyProxyId && poolMap.has(stickyProxyId) && !reservedProxyIds.has(stickyProxyId)) {
          const cand = poolMap.get(stickyProxyId);
          if (!isProxyOnJailCooldown(cand) || autoCleanPool.length === 0) {
            const usedMap = slotsByProxy.get(cand.proxyId);
            const cap = maxPerIp;
            if (usedMap.has(pid) && usedMap.size <= cap) {
              chosenProxy = cand;
              chosenSlotNo = usedMap.get(pid);
            } else if (!usedMap.has(pid) && usedMap.size < cap) {
              chosenProxy = cand;
              chosenSlotNo = pickFreeSlotNo(usedMap, cap);
              usedMap.set(pid, chosenSlotNo);
            }
          }
        }
      }

      if (!chosenProxy) {
        const poolOrder = autoCleanPool.length > 0 ? [...autoCleanPool, ...autoEnabledPool.filter(p => isProxyOnJailCooldown(p))] : autoEnabledPool;
        for (const cand of poolOrder) {
          const usedMap = slotsByProxy.get(cand.proxyId);
          const cap = maxPerIp;
          if (usedMap.has(pid)) usedMap.delete(pid);
          if (usedMap.size < cap) {
            chosenProxy = cand;
            chosenSlotNo = pickFreeSlotNo(usedMap, cap);
            usedMap.set(pid, chosenSlotNo);
            break;
          }
        }
      }

      if (!chosenProxy) {
        results.push({
          assigned: false,
          profileId: pid,
          code: enabledPool.length === 0 ? 'IP_POOL_EMPTY' : 'IP_POOL_EXHAUSTED',
          error: enabledPool.length === 0
            ? (proxies.length > 0 ? 'Proxy IP ในคิวถูกบล็อค (โดนแบน/เข้าคุก) หมดแล้ว' : 'ยังไม่ได้ใส่รายการ Proxy IP')
            : (autoEnabledPool.length === 0 ? 'Proxy IP ทั้งหมดถูกจองให้วงแยกพิเศษแล้ว' : `คิว IP เต็มทุกช่องแล้ว (1 IP : ${maxPerIp} จอ)`)
        });
        continue;
      }

      const usedMap = slotsByProxy.get(chosenProxy.proxyId);
      const leaseObj = {
        assigned: true,
        profileId: pid,
        proxyId: chosenProxy.proxyId,
        ip: chosenProxy.labelIp,
        scheme: chosenProxy.scheme,
        proxyHost: chosenProxy.host,
        proxyPort: chosenProxy.port,
        proxyUser: chosenProxy.user,
        proxyPass: chosenProxy.pass,
        slotNo: chosenSlotNo,
        maxScreens: maxPerIp,
        activeOnIp: usedMap ? usedMap.size : 1,
        ipGroupKey: 'auto',
        isCustomIp: false,
        source: 'local-pool',
        expiresAt: now() + LEASE_TTL_MS
      };
      activeLeases.set(pid, leaseObj);
      if (stickyHistory.get(pid) !== chosenProxy.proxyId) {
        stickyHistory.set(pid, chosenProxy.proxyId);
        stickyChanged = true;
      }
      results.push(leaseObj);
    }

    // Update activeOnIp across all activeLeases
    for (const l of activeLeases.values()) {
      const m = slotsByProxy.get(l.proxyId);
      if (m) l.activeOnIp = m.size;
      if (!l.isCustomIp) {
        l.maxScreens = maxPerIp;
      } else {
        l.maxScreens = Math.max(1, Number(l.groupCap || l.maxScreens) || 1);
      }
    }
    saveStickyHistory();
    syncDaemonState().catch(() => {});
    return results;
  }

  // If proxy is enabled in local-pool mode on boot, pre-allocate leases for known profiles immediately
  try {
    const bootSettings = loadSettings();
    if (bootSettings.enabled && bootSettings.mode === 'local-pool' && typeof loadProfiles === 'function') {
      const bootProfiles = loadProfiles() || [];
      const missingBoot = bootProfiles.filter(p => p && p.id && !activeLeases.has(p.id)).map(p => ({ profileId: p.id }));
      if (missingBoot.length > 0 && loadPool().proxies.length > 0) {
        allocateFromLocalPool(missingBoot);
      }
    }
  } catch (_) {}

  const usePersistentDaemon = Boolean(
    process.env.PELICAN_TEST_INSTANCE !== '1' &&
    path.resolve(dataDir).toLowerCase() === path.resolve(__dirname, 'data').toLowerCase()
  );
  const daemonControlPort = Number(process.env.NIGHTCAMP_TUNNEL_DAEMON_PORT || process.env.PELICAN_TUNNEL_DAEMON_PORT) || 18991;
  const supervisorPid = process.env.PELICAN_SERVER_CHILD === '1' ? process.ppid : process.pid;
  let daemonSpawnPromise = null;

  function daemonRequest(method, urlPath, bodyObj = null, timeoutMs = 2500) {
    return new Promise((resolve, reject) => {
      const payload = bodyObj !== null ? JSON.stringify(bodyObj) : '';
      const req = http.request({
        host: '127.0.0.1',
        port: daemonControlPort,
        method,
        path: urlPath,
        headers: bodyObj !== null ? {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Length': String(Buffer.byteLength(payload, 'utf8'))
        } : {},
        timeout: timeoutMs
      }, res => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', c => { raw += c; });
        res.on('end', () => {
          try {
            const parsed = raw ? JSON.parse(raw) : {};
            if (res.statusCode >= 200 && res.statusCode < 300) resolve(parsed);
            else reject(new Error(parsed.error || `HTTP_${res.statusCode}`));
          } catch (e) {
            reject(e);
          }
        });
      });
      req.on('timeout', () => req.destroy(new Error('DAEMON_TIMEOUT')));
      req.on('error', reject);
      if (bodyObj !== null) req.write(payload);
      req.end();
    });
  }

  function buildDaemonSyncPayload() {
    const leasesObj = {};
    for (const [pid, l] of activeLeases.entries()) {
      if (pid && l && l.assigned && !isProxyBlocked(l)) {
        leasesObj[pid] = l;
      }
    }
    return {
      supervisorPid,
      settings: loadSettings(),
      leases: leasesObj,
      replaceLeases: true,
      blockedProxies: Array.from(blockedProxies.values()),
      directChallengeProfiles: Array.from(directChallengeProfiles),
      replaceDirectChallenge: true
    };
  }

  const EXPECTED_DAEMON_VERSION = 21;
  let daemonVerifiedAt = 0;

  async function ensureDaemonRunning(forcePing = false) {
    if (!usePersistentDaemon) return false;
    if (!forcePing && daemonVerifiedAt > 0 && (now() - daemonVerifiedAt < 5000)) {
      return true;
    }
    let prevTunnelsToRestore = [];
    try {
      const ping = await daemonRequest('GET', '/ping', null, 1200);
      if (ping && ping.ok) {
        if ((Number(ping.version) || 1) >= EXPECTED_DAEMON_VERSION) {
          daemonVerifiedAt = now();
          lastDaemonVersion = Number(ping.version) || EXPECTED_DAEMON_VERSION;
          if (Array.isArray(ping.topHosts)) lastDaemonTopHosts = ping.topHosts;
          if (Array.isArray(ping.deadHosts)) lastDaemonDeadHosts = ping.deadHosts;
          if (Array.isArray(ping.tunnels)) {
            for (const dt of ping.tunnels) {
              if (dt && dt.profileId && dt.port && !tunnels.has(dt.profileId)) {
                tunnels.set(dt.profileId, {
                  profileId: dt.profileId,
                  port: dt.port,
                  proxyUrl: dt.proxyUrl || `http://127.0.0.1:${dt.port}`,
                  daemonManaged: true,
                  server: { listening: true, close: cb => cb && cb() },
                  sockets: new Set()
                });
              }
              if (dt && dt.profileId && dt.health && typeof dt.health === 'object') {
                lastDaemonHealthByProfile.set(dt.profileId, { ...dt.health });
              }
            }
          }
          if (ping.tunnelHealth && typeof ping.tunnelHealth === 'object') {
            for (const [pid, h] of Object.entries(ping.tunnelHealth)) {
              if (pid && h && typeof h === 'object') lastDaemonHealthByProfile.set(pid, { ...h });
            }
          }
          return true;
        }
        // Outdated daemon -> gracefully upgrade to v15 and restore tunnel ports
        daemonVerifiedAt = 0;
        prevTunnelsToRestore = Array.isArray(ping.tunnels) ? ping.tunnels : [];
        await daemonRequest('POST', '/shutdown', {}, 1200).catch(() => {});
        await new Promise(r => setTimeout(r, 220));
      }
    } catch (_) {
      daemonVerifiedAt = 0;
    }

    if (daemonSpawnPromise) return daemonSpawnPromise;
    daemonSpawnPromise = (async () => {
      try {
        const { spawn } = require('child_process');
        const isProtectedBoot = process.env.PMHEE_PROTECTED_RUNTIME === '1' && Boolean(process.env.PMHEE_BOOT_SCRIPT);
        let spawnArgs;
        if (isProtectedBoot) {
          if (!fs.existsSync(process.env.PMHEE_BOOT_SCRIPT)) return false;
          spawnArgs = [
            process.env.PMHEE_BOOT_SCRIPT,
            '--entry=proxy_tunnel_daemon',
            '--data-dir', dataDir,
            '--port', String(daemonControlPort),
            '--supervisor-pid', String(supervisorPid)
          ];
        } else {
          const daemonScript = path.join(__dirname, 'proxy_tunnel_daemon.js');
          if (!fs.existsSync(daemonScript)) return false;
          spawnArgs = [
            daemonScript,
            '--data-dir', dataDir,
            '--port', String(daemonControlPort),
            '--supervisor-pid', String(supervisorPid)
          ];
        }
        const child = spawn(process.execPath, spawnArgs, {
          detached: true,
          stdio: 'ignore',
          windowsHide: true
        });
        child.unref?.();
        for (let i = 0; i < 15; i++) {
          await new Promise(r => setTimeout(r, 100));
          try {
            const ping = await daemonRequest('GET', '/ping', null, 1000);
            if (ping && ping.ok) {
              daemonVerifiedAt = now();
              lastDaemonVersion = Number(ping.version) || EXPECTED_DAEMON_VERSION;
              await daemonRequest('POST', '/sync', buildDaemonSyncPayload(), 2000).catch(() => {});
              for (const dt of prevTunnelsToRestore) {
                if (dt && dt.profileId && dt.port) {
                  const inferredDebugPort = dt.port >= 53000
                    ? (48876 + (dt.port - 53000))
                    : (dt.port >= 52000 ? (48876 + (dt.port - 52000)) : 48876);
                  await daemonRequest('POST', '/ensure-tunnel', {
                    supervisorPid,
                    profileId: dt.profileId,
                    debugPort: inferredDebugPort,
                    exactPort: dt.port,
                    settings: loadSettings(),
                    lease: activeLeases.get(dt.profileId) || null
                  }, 2000).catch(() => {});
                }
              }
              return true;
            }
          } catch (_) {}
        }
      } catch (_) {}
      return false;
    })().finally(() => {
      daemonSpawnPromise = null;
    });
    return daemonSpawnPromise;
  }

  async function syncDaemonState() {
    if (!usePersistentDaemon) return false;
    try {
      const ok = await ensureDaemonRunning();
      if (!ok) return false;
      await daemonRequest('POST', '/sync', buildDaemonSyncPayload(), 2000);
      return true;
    } catch (_) {
      daemonVerifiedAt = 0;
      return false;
    }
  }

  async function drainDaemonTraffic() {
    if (!usePersistentDaemon) return;
    try {
      const res = await daemonRequest('POST', '/drain-traffic', {}, 1500);
      if (res && res.ok && res.byProfile && typeof res.byProfile === 'object') {
        for (const [pid, counts] of Object.entries(res.byProfile)) {
          if (!counts || typeof counts !== 'object') continue;
          const realPid = pid === '_global' ? null : pid;
          if ((counts.proxyRxBytes || 0) > 0 || (counts.proxyTxBytes || 0) > 0) {
            recordTraffic(realPid, counts.proxyRxBytes || 0, counts.proxyTxBytes || 0, true);
          }
          if ((counts.directRxBytes || 0) > 0 || (counts.directTxBytes || 0) > 0) {
            recordTraffic(realPid, counts.directRxBytes || 0, counts.directTxBytes || 0, false);
          }
        }
      }
      if (res && res.ok && res.tunnelHealth && typeof res.tunnelHealth === 'object') {
        for (const [pid, h] of Object.entries(res.tunnelHealth)) {
          if (pid && h && typeof h === 'object') {
            lastDaemonHealthByProfile.set(pid, { ...h });
          }
        }
      }
      if (res && res.ok && Array.isArray(res.topHosts)) {
        lastDaemonTopHosts = res.topHosts;
      }
      if (res && res.ok && Array.isArray(res.deadHosts)) {
        lastDaemonDeadHosts = res.deadHosts;
      }
    } catch (_) {}
  }

  async function reportDegradedProxiesToCentral({ force = false } = {}) {
    const settings = loadSettings();
    if (!settings.enabled || settings.mode !== 'owner-queue') {
      return { success: false, skipped: 'mode_not_owner_queue', reports: [] };
    }
    const canReport = typeof solver?.proxyScreenHealth === 'function' || typeof solver?.serviceRequest === 'function';
    if (!canReport) {
      return { success: false, skipped: 'solver_unavailable', reports: [] };
    }
    const nowMs = now();
    const byProxyId = new Map();
    for (const [pid, h] of lastDaemonHealthByProfile.entries()) {
      if (!h || typeof h !== 'object') continue;
      const lease = activeLeases.get(pid);
      if (!lease || !lease.assigned || lease.useHomeIp || lease.directHomeIp || !lease.proxyId) continue;
      if (h.lastProxyId && h.lastProxyId !== lease.proxyId) continue;
      const consec = Number(h.consecutiveErrors || 0);
      const recent = Array.isArray(h._recentFailTimestamps)
        ? h._recentFailTimestamps.filter(ts => nowMs - ts <= 180000).length
        : Number(h.recentFails || 0);
      const code = String(h.lastErrorCode || '');
      const hasTimeoutOr502 = (Number(h.err502Count || 0) + Number(h.errTimeoutCount || 0)) > 0;
      const isNonIpError = code === 'TARGET_RESOLVE_FAILED' ||
        code === 'UPSTREAM_PROXY_HTTP_429_CONCURRENCY' ||
        (code === 'UPSTREAM_PROXY_HTTP_429' && !hasTimeoutOr502);
      const isTargetErr = !isNonIpError && (
        ['UPSTREAM_PROXY_TIMEOUT', 'UPSTREAM_PROXY_HTTP_502', 'UPSTREAM_PROXY_HTTP_503'].includes(code) ||
        hasTimeoutOr502
      );
      if (!isTargetErr || (consec < 2 && recent < 3)) continue;

      const lastSent = lastHealthReportAtByProxyId.get(lease.proxyId) || 0;
      if (!force && lastSent > 0 && (nowMs - lastSent < 45000)) continue;

      const prevAgg = byProxyId.get(lease.proxyId);
      if (!prevAgg || consec > prevAgg.consecutiveErrors) {
        byProxyId.set(lease.proxyId, {
          proxyId: lease.proxyId,
          proxyHost: lease.proxyHost || lease.ip || h.lastIp || '',
          ...(Number(lease.proxyPort) > 0 ? { proxyPort: Number(lease.proxyPort) } : {}),
          errorCode: code || 'UPSTREAM_PROXY_ERROR',
          consecutiveErrors: consec,
          err502: Math.max(Number(h.err502Count || 0), prevAgg?.err502 || 0),
          err429: Math.max(Number(h.err429Count || 0), prevAgg?.err429 || 0),
          errTimeout: Math.max(Number(h.errTimeoutCount || 0), prevAgg?.errTimeout || 0),
          ...(Number(h.lastLatencyMs) > 0 ? { latencyMs: Number(h.lastLatencyMs) } : {})
        });
      }
    }
    const reports = Array.from(byProxyId.values()).slice(0, 30);
    if (reports.length === 0) {
      return { success: true, accepted: 0, reports: [] };
    }
    for (const r of reports) {
      lastHealthReportAtByProxyId.set(r.proxyId, nowMs);
    }
    try {
      const payload = {
        machineId: getMachineId(),
        machineHwid: currentMachineHwid,
        reports
      };
      const res = typeof solver.proxyScreenHealth === 'function'
        ? await solver.proxyScreenHealth(payload)
        : await solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-health', payload);
      if (res && typeof res === 'object') {
        if (res.healthSummary) ingestServerCustomMeta(res);
        const qIdSet = new Set(Array.isArray(res.quarantinedProxyIds) ? res.quarantinedProxyIds : []);
        const qSubSet = new Set(Array.isArray(res.quarantinedSubnets) ? res.quarantinedSubnets : []);
        if (qIdSet.size > 0 || qSubSet.size > 0) {
          for (const l of activeLeases.values()) {
            if (!l || !l.assigned || l.useHomeIp) continue;
            const sub = getIpv4Subnet24(l.ip || l.proxyHost);
            if (l.proxyId && qIdSet.has(l.proxyId)) l.degraded = true;
            if (sub && qSubSet.has(sub)) l.subnetQuarantined = true;
          }
        }
      }
      return res || { success: true, accepted: reports.length };
    } catch (err) {
      return { success: false, error: err?.message || 'HEALTH_REPORT_FAILED' };
    }
  }

  let daemonDrainTimer = null;
  let healthReportTimer = null;
  if (usePersistentDaemon) {
    ensureDaemonRunning().then(ok => {
      if (ok) syncDaemonState().catch(() => {});
    }).catch(() => {});
    daemonDrainTimer = setInterval(() => {
      drainDaemonTraffic().catch(() => {});
    }, 3000);
    daemonDrainTimer.unref?.();
  }
  if (process.env.PELICAN_TEST_INSTANCE !== '1') {
    healthReportTimer = setInterval(() => {
      reportDegradedProxiesToCentral().catch(() => {});
    }, 20000);
    healthReportTimer.unref?.();
  }

  async function acquireLeasesForProfiles(profileIds = []) {
    const ids = Array.from(new Set(profileIds.filter(Boolean)));
    if (ids.length === 0) return [];
    const settings = loadSettings();
    if (!settings.enabled) return [];

    const { customIpGroups, profileGroupMap } = readCustomIpGroupsState();
    overlayHomeCustomGroupLeases(customIpGroups);
    const homeLeases = [];
    const releasedFromProxy = [];
    const proxyIdsToAcquire = [];
    const socketsToReset = new Set();
    for (const profileId of ids) {
      const cm = profileGroupMap.get(profileId);
      if (cm && cm.useHomeIp) {
        const prev = activeLeases.get(profileId);
        const homeLease = buildHomeIpLease(profileId, cm);
        activeLeases.set(profileId, homeLease);
        homeLeases.push(homeLease);
        if (prev && !prev.useHomeIp && prev.proxyId) {
          releasedFromProxy.push(profileId);
          socketsToReset.add(profileId);
        }
      } else {
        proxyIdsToAcquire.push(profileId);
      }
    }
    if (releasedFromProxy.length > 0 && settings.mode === 'owner-queue' && typeof solver?.serviceRequest === 'function') {
      solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-release', {
        machineId: getMachineId(),
        profileIds: releasedFromProxy
      }).catch(() => {});
    }
    if (proxyIdsToAcquire.length === 0) {
      await syncDaemonState().catch(() => {});
      for (const pid of socketsToReset) resetProfileSockets(pid);
      return homeLeases;
    }

    const proxyCustomIpGroups = customIpGroups.filter(g => !g.useHomeIp);
    const reqProfiles = proxyIdsToAcquire.map(profileId => {
      const cm = profileGroupMap.get(profileId);
      return cm
        ? { profileId, ipGroupKey: cm.ipGroupKey, groupCap: cm.groupCap }
        : { profileId, ipGroupKey: 'auto', groupCap: settings.maxScreensPerIp };
    });
    const allKnownProfiles = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
    const validProfileIds = allKnownProfiles
      .map(p => p && p.id)
      .filter(pid => pid && !profileGroupMap.get(pid)?.useHomeIp);

    if (settings.mode === 'owner-queue' && typeof solver?.serviceRequest === 'function') {
      try {
        const excludedFilters = getExcludedProxyFilters();
        let res = null;
        let lastErr = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            res = await solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-lease', {
              machineId: getMachineId(),
              maxScreensPerIp: settings.maxScreensPerIp,
              customIpGroups: proxyCustomIpGroups,
              profiles: reqProfiles,
              validProfileIds: validProfileIds.length > 0 ? validProfileIds : undefined,
              ...excludedFilters
            });
            lastErr = null;
            break;
          } catch (err) {
            lastErr = err;
            if (attempt === 0) await new Promise(r => setTimeout(r, 700));
          }
        }
        if (lastErr) throw lastErr;
        if (res?.success) ingestServerCustomMeta(res);
        if (res?.success && Array.isArray(res.leases)) {
          const validLeases = res.leases.filter(l => !l.assigned || !isProxyBlocked(l));
          const hasAnyAssigned = validLeases.some(l => l.assigned);
          const allEmpty = res.leases.length > 0 && res.leases.every(l => l.code === 'IP_POOL_EMPTY');
          if (hasAnyAssigned || !allEmpty) {
            for (const l of validLeases) {
              if (l.assigned) {
                const prev = activeLeases.get(l.profileId);
                const cm = profileGroupMap.get(l.profileId);
                const effGroupKey = cm ? cm.ipGroupKey : (l.ipGroupKey || 'auto');
                const isCustomIp = Boolean(cm || (effGroupKey && String(effGroupKey).startsWith('custom:')));
                activeLeases.set(l.profileId, {
                  ...prev,
                  ...l,
                  useHomeIp: false,
                  directHomeIp: false,
                  ipMode: 'proxy',
                  ipGroupKey: effGroupKey,
                  isCustomIp,
                  groupCap: cm ? cm.groupCap : (l.maxScreens || settings.maxScreensPerIp),
                  source: 'owner-queue',
                  renewedAt: now()
                });
                stickyHistory.set(l.profileId, l.proxyId);
                if (prev && (prev.useHomeIp || (prev.proxyId && prev.proxyId !== l.proxyId))) {
                  socketsToReset.add(l.profileId);
                }
              }
            }
            saveStickyHistory();
            await syncDaemonState().catch(() => {});
            for (const pid of socketsToReset) resetProfileSockets(pid);
            syncProxyBillingToServer().catch(() => {});
            return [...homeLeases, ...validLeases];
          }
        }
      } catch (_) {
        // If owner-host has a brief hiccup, keep existing active leases alive rather than dropping to uncoordinated local pool
        const cached = proxyIdsToAcquire.map(pid => activeLeases.get(pid)).filter(l => l && !isProxyBlocked(l));
        if (cached.length > 0) return [...homeLeases, ...cached];
        return [
          ...homeLeases,
          ...proxyIdsToAcquire.map(profileId => ({
            profileId,
            assigned: false,
            code: 'OWNER_QUEUE_UNAVAILABLE',
            error: 'ติดต่อเซิร์ฟเวอร์คิว Proxy ไม่ได้ชั่วคราว'
          }))
        ];
      }
    }

    return [...homeLeases, ...allocateFromLocalPool(reqProfiles)];
  }

  function resetProfileSockets(profileId, { challengeOnly = false } = {}) {
    if (usePersistentDaemon) {
      daemonRequest('POST', '/reset-sockets', { profileId, challengeOnly: Boolean(challengeOnly) }, 1500).catch(() => {});
    }
    const t = tunnels.get(profileId);
    if (!t || !t.sockets) return;
    for (const sock of Array.from(t.sockets)) {
      if (challengeOnly && !isChallengeVerificationHost(socketTargetHosts.get(sock))) {
        continue;
      }
      try { sock.destroy(); } catch (_) {}
      t.sockets.delete(sock);
    }
    if (!challengeOnly) t.sockets.clear();
  }

  async function setDirectChallengeProfile(profileId, enabled = true, { resetChallengeSockets = true } = {}) {
    const pid = String(profileId || '').trim();
    if (!pid) return { ok: false, error: 'INVALID_PROFILE_ID' };
    if (enabled) directChallengeProfiles.add(pid);
    else directChallengeProfiles.delete(pid);
    if (usePersistentDaemon) {
      await daemonRequest('POST', '/sync', buildDaemonSyncPayload(), 2000).catch(() => syncDaemonState());
      if (resetChallengeSockets) {
        await daemonRequest('POST', '/reset-sockets', { profileId: pid, challengeOnly: true }, 1500).catch(() => {});
      }
    } else if (resetChallengeSockets) {
      resetProfileSockets(pid, { challengeOnly: true });
    }
    return { ok: true, profileId: pid, directChallenge: Boolean(enabled) };
  }

  async function ensureProfileTunnel(profileId, debugPort = 48876, opts = {}) {
    const exactPort = (Number(opts?.exactPort) >= 1024 && Number(opts?.exactPort) <= 65535)
      ? Math.floor(Number(opts.exactPort))
      : 0;
    if (usePersistentDaemon) {
      try {
        const daemonOk = await ensureDaemonRunning();
        if (daemonOk) {
          const res = await daemonRequest('POST', '/ensure-tunnel', {
            supervisorPid,
            profileId,
            debugPort,
            ...(exactPort ? { exactPort } : {}),
            settings: loadSettings(),
            lease: activeLeases.get(profileId) || null
          }, 3000);
          if (res && res.ok && res.port) {
            const entry = {
              profileId,
              port: res.port,
              proxyUrl: res.proxyUrl || `http://127.0.0.1:${res.port}`,
              daemonManaged: true,
              server: { listening: true, close: cb => cb && cb() },
              sockets: new Set()
            };
            tunnels.set(profileId, entry);
            return entry;
          }
        }
      } catch (_) {
        daemonVerifiedAt = 0;
      }
    }

    const existing = tunnels.get(profileId);
    if (existing && !existing.daemonManaged && existing.server && existing.server.listening) {
      return existing;
    }
    if (existing && existing.starting) return existing.starting;

    const sockets = new Set();
    const trackSocket = (s, targetHost = '') => {
      if (!s) return;
      if (targetHost) socketTargetHosts.set(s, String(targetHost).toLowerCase());
      sockets.add(s);
      s.once('close', () => sockets.delete(s));
    };

    const resolveTunnelRouting = async targetHost => {
      const settings = loadSettings();
      const rawLease = activeLeases.get(profileId) || null;
      if (directChallengeProfiles.has(profileId) && isChallengeVerificationHost(targetHost)) {
        return { lease: rawLease, missingRequiredLease: false, useProxy: false };
      }
      const signupOnlyLease = Boolean(
        !settings.enabled &&
        rawLease &&
        rawLease.assigned &&
        rawLease.signupOnly &&
        !rawLease.useHomeIp &&
        !rawLease.directHomeIp &&
        !isProxyBlocked(rawLease) &&
        isGameOrIpCheckHost(targetHost)
      ) ? rawLease : null;
      const requiresProxy = Boolean(
        signupOnlyLease ||
        (settings.enabled && (!settings.onlyGameTraffic || isGameOrIpCheckHost(targetHost)))
      );
      let lease = signupOnlyLease || (settings.enabled ? rawLease : null);
      if (requiresProxy && !signupOnlyLease && !(lease?.useHomeIp || lease?.directHomeIp) && (!lease?.assigned || isProxyBlocked(lease))) {
        try {
          await acquireLeasesForProfiles([profileId]);
          lease = activeLeases.get(profileId) || null;
        } catch (_) {}
      }
      const isDirectHome = Boolean(lease && (lease.useHomeIp || lease.directHomeIp));
      const missingRequiredLease = Boolean(requiresProxy && !isDirectHome && (!lease?.assigned || !lease?.proxyHost || isProxyBlocked(lease)));
      const useProxy = Boolean(requiresProxy && !isDirectHome && lease?.assigned && lease?.proxyHost && !isProxyBlocked(lease));
      return { lease, missingRequiredLease, useProxy };
    };

    const server = http.createServer(async (req, res) => {
      // Standard HTTP request through tunnel
      let parsed;
      try { parsed = new URL(req.url); } catch (_) {
        res.writeHead(400);
        return res.end('Bad Request');
      }
      if (assetCache && assetCache.isEnabled() && req.method === 'GET' && assetCache.isCacheableAssetUrl(req.url)) {
        try {
          const cached = await assetCache.getOrFetch(req.url);
          if (cached && cached.ok && cached.buffer) {
            res.writeHead(200, {
              'Content-Type': cached.mimeType || 'application/octet-stream',
              'Content-Length': String(cached.size),
              'Cache-Control': 'public, max-age=31536000, immutable',
              'Access-Control-Allow-Origin': '*',
              'X-Pmhee-Asset-Cache': cached.hit ? 'HIT' : 'MISS-DIRECT'
            });
            return res.end(cached.buffer);
          }
        } catch (_) {}
      }
      const targetHost = parsed.hostname;
      const targetPort = Number(parsed.port) || 80;
      trackSocket(req.socket, targetHost);
      if (isDeadCloudfrontHost(targetHost) || isLocalDynamicDeadHost(targetHost)) {
        res.writeHead(410, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Host unresolvable (cached)');
      }
      const { lease, missingRequiredLease, useProxy } = await resolveTunnelRouting(targetHost);
      if (missingRequiredLease) {
        res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Proxy lease unavailable (Fail-Closed)');
      }

      if (useProxy && lease.scheme === 'socks5') {
        try {
          const { socket: upstream } = await connectUpstream({
            lease,
            targetHost,
            targetPort,
            timeoutMs: 12000,
            maxAttempts: 2
          });
          clearLocalDynamicDeadHost(targetHost);
          trackSocket(upstream, targetHost);
          const headerLines = [`${req.method} ${parsed.pathname + parsed.search} HTTP/1.1`];
          for (const [hk, hv] of Object.entries(req.headers)) {
            if (hk.toLowerCase() === 'proxy-connection' || hv === undefined) continue;
            if (Array.isArray(hv)) {
              for (const v of hv) headerLines.push(`${hk}: ${v}`);
            } else {
              headerLines.push(`${hk}: ${hv}`);
            }
          }
          const rawReqHead = Buffer.from(headerLines.join('\r\n') + '\r\n\r\n', 'utf8');
          recordTraffic(profileId, 0, rawReqHead.length, true);
          upstream.write(rawReqHead);
          req.on('data', chunk => recordTraffic(profileId, 0, chunk.length, true));
          upstream.on('data', chunk => recordTraffic(profileId, chunk.length, 0, true));
          req.pipe(upstream);
          upstream.pipe(res.socket || upstream);
          upstream.on('error', () => { try { res.destroy(); } catch (_) {} });
          return;
        } catch (err) {
          const errMsg = String(err?.message || '');
          if (err?.isTargetError || /TARGET_RESOLVE_FAILED/.test(errMsg)) {
            recordLocalTargetResolveFailure(targetHost, errMsg);
          }
          if (!res.headersSent) res.writeHead(502);
          return res.end('Bad Gateway');
        }
      }

      const headers = { ...req.headers };
      delete headers['proxy-connection'];
      if (useProxy && (lease.proxyUser || lease.proxyPass)) {
        headers['Proxy-Authorization'] = 'Basic ' + Buffer.from(`${lease.proxyUser || ''}:${lease.proxyPass || ''}`).toString('base64');
      }

      const proxyReq = http.request({
        host: useProxy ? lease.proxyHost : targetHost,
        port: useProxy ? lease.proxyPort : targetPort,
        method: req.method,
        path: useProxy ? req.url : (parsed.pathname + parsed.search),
        headers,
        timeout: 15000
      }, proxyRes => {
        if (useProxy) {
          const wsReason = String(proxyRes.headers?.['x-webshare-reason'] || '');
          if (proxyRes.statusCode === 502 && /target_connect_resolve_failed/i.test(wsReason)) {
            recordLocalTargetResolveFailure(targetHost, 'TARGET_RESOLVE_FAILED_502');
          } else if (proxyRes.statusCode < 500) {
            clearLocalDynamicDeadHost(targetHost);
          }
        }
        proxyRes.on('data', chunk => {
          recordTraffic(profileId, chunk.length, 0, useProxy);
        });
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res);
      });
      req.on('data', chunk => {
        recordTraffic(profileId, 0, chunk.length, useProxy);
      });
      proxyReq.on('error', () => {
        if (!res.headersSent) res.writeHead(502);
        res.end('Bad Gateway');
      });
      res.on('close', () => {
        if (!res.writableEnded) {
          try { proxyReq.destroy(); } catch (_) {}
        }
      });
      req.pipe(proxyReq);
    });

    server.on('connect', async (req, clientSocket, head) => {
      trackSocket(clientSocket);
      clientSocket.allowHalfOpen = false;
      clientSocket.setNoDelay(true);
      try { clientSocket.setKeepAlive(true, 15000); } catch (_) {}
      const { targetHost, targetPort } = parseConnectAuthority(req.url, 443);
      trackSocket(clientSocket, targetHost);
      if (!targetHost || isDeadCloudfrontHost(targetHost) || isLocalDynamicDeadHost(targetHost)) {
        clientSocket.destroy();
        return;
      }

      const { lease, missingRequiredLease, useProxy: shouldRouteViaProxy } = await resolveTunnelRouting(targetHost);
      if (missingRequiredLease) {
        // Fail-Closed: NEVER fall back to Direct Home IP when Proxy Mode is ON (unless ring is explicitly Home IP)
        clientSocket.destroy();
        return;
      }

      if (!shouldRouteViaProxy) {
        // Direct connection
        const upstream = net.connect({ host: targetHost, port: targetPort }, () => {
          if (clientSocket.destroyed) { upstream.destroy(); return; }
          upstream.setNoDelay(true);
          try { upstream.setKeepAlive(true, 15000); } catch (_) {}
          clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
          if (head && head.length) {
            recordTraffic(profileId, 0, head.length, false);
            upstream.write(head);
          }
          upstream.on('data', chunk => recordTraffic(profileId, chunk.length, 0, false));
          clientSocket.on('data', chunk => recordTraffic(profileId, 0, chunk.length, false));
          bridgeTunnelSockets(clientSocket, upstream);
        });
        trackSocket(upstream, targetHost);
        upstream.once('error', () => { try { clientSocket.destroy(); } catch (_) {} });
        clientSocket.once('error', () => { try { upstream.destroy(); } catch (_) {} });
        return;
      }

      // Connect through assigned upstream proxy (1 IP : N screens) with automatic fast retries
      try {
        const st = loadSettings();
        const { socket: upstream, head: upstreamHead } = await connectUpstream({
          lease,
          targetHost,
          targetPort,
          timeoutMs: 12000,
          maxAttempts: Math.max(1, Math.min(2, (st.tunnelConnectTimeoutsMs && st.tunnelConnectTimeoutsMs.length) || 2)),
          connectTimeoutsMs: st.tunnelConnectTimeoutsMs,
          retryDelaysMs: st.tunnelRetryDelaysMs,
          retry429DelaysMs: st.tunnelRetry429DelaysMs,
          isAborted: () => clientSocket.destroyed
        });
        if (clientSocket.destroyed) {
          upstream.destroy();
          return;
        }
        clearLocalDynamicDeadHost(targetHost);
        recordLocalTunnelHealth(profileId, lease, true);
        trackSocket(upstream, targetHost);
        clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head && head.length) {
          recordTraffic(profileId, 0, head.length, true);
          upstream.write(head);
        }
        if (upstreamHead && upstreamHead.length) {
          recordTraffic(profileId, upstreamHead.length, 0, true);
          clientSocket.write(upstreamHead);
        }
        upstream.on('data', chunk => recordTraffic(profileId, chunk.length, 0, true));
        clientSocket.on('data', chunk => recordTraffic(profileId, 0, chunk.length, true));
        bridgeTunnelSockets(clientSocket, upstream);
      } catch (err) {
        const errMsg = String(err?.message || '');
        if (err?.isTargetError || /TARGET_RESOLVE_FAILED/.test(errMsg)) {
          recordLocalTargetResolveFailure(targetHost, errMsg);
        } else if (!/CLIENT_SOCKET_CLOSED/.test(errMsg)) {
          recordLocalTunnelHealth(profileId, lease, false, err);
        }
        // Do NOT send HTTP/1.1 502 Bad Gateway on CONNECT, because Chromium caches 502 proxy responses
        // in BadProxyList for 10-20s and blocks subsequent page refreshes with ERR_TUNNEL_CONNECTION_FAILED.
        clientSocket.destroy();
      }
    });

    const preferredPort = 53000 + Math.max(0, (Number(debugPort) || 48876) - 48876);
    const starting = new Promise((resolve, reject) => {
      const candidates = [];
      const pushPort = p => {
        if (p === 0 || (p >= 1024 && p <= 65000)) {
          if (!candidates.includes(p)) candidates.push(p);
        }
      };
      if (exactPort) pushPort(exactPort);
      pushPort(preferredPort);
      for (const off of [200, 400, 600]) pushPort(preferredPort + off);
      pushPort(0);
      let idx = 0;
      const tryListen = () => {
        const portToTry = candidates[idx];
        const onError = err => {
          server.removeListener('listening', onListening);
          if (portToTry !== 0 && idx + 1 < candidates.length && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) {
            idx++;
            tryListen();
          } else {
            reject(err);
          }
        };
        const onListening = () => {
          server.removeListener('error', onError);
          const boundPort = server.address().port;
          const entry = { profileId, server, port: boundPort, proxyUrl: `http://127.0.0.1:${boundPort}`, sockets };
          tunnels.set(profileId, entry);
          resolve(entry);
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(portToTry, '127.0.0.1');
      };
      tryListen();
    });

    tunnels.set(profileId, { profileId, server, port: 0, sockets, starting });
    return starting;
  }

  async function probeProfileUpstream(profileId, { timeoutMs = 4500, targetHost = 'nightfall.nightcamp.app' } = {}) {
    if (!profileId) return { ok: false, error: 'INVALID_PROFILE' };
    const effectiveTargetHost = String(targetHost || 'nightfall.nightcamp.app').trim() || 'nightfall.nightcamp.app';
    if (usePersistentDaemon) {
      try {
        const ok = await ensureDaemonRunning();
        if (ok) {
          const res = await daemonRequest('POST', '/probe-upstream', {
            profileId,
            targetHost: effectiveTargetHost,
            targetPort: 443,
            timeoutMs
          }, Math.max(2500, timeoutMs + 1500));
          if (res && typeof res.ok === 'boolean') {
            return res;
          }
        }
      } catch (_) {}
    }
    const lease = activeLeases.get(profileId) || null;
    if (!lease || !lease.assigned) {
      return { ok: false, missingLease: true, error: 'MISSING_LEASE' };
    }
    if (lease.useHomeIp || lease.directHomeIp) {
      return { ok: true, mode: 'home-ip', ip: lease.ip || 'home', latencyMs: 0 };
    }
    if (isProxyBlocked(lease)) {
      return { ok: false, ip: lease.ip || lease.proxyHost, error: 'PROXY_BLOCKED' };
    }
    const startAt = now();
    try {
      const { socket } = await connectUpstream({
        lease,
        targetHost: effectiveTargetHost,
        targetPort: 443,
        timeoutMs,
        maxAttempts: 1
      });
      try { socket.destroy(); } catch (_) {}
      recordLocalTunnelHealth(profileId, lease, true);
      return {
        ok: true,
        ip: lease.ip || lease.proxyHost,
        latencyMs: Math.max(0, now() - startAt)
      };
    } catch (err) {
      recordLocalTunnelHealth(profileId, lease, false, err);
      return {
        ok: false,
        ip: lease.ip || lease.proxyHost,
        error: err?.message || 'UPSTREAM_PROBE_FAILED'
      };
    }
  }

  async function verifyOrRepairProfileProxy(profileId, {
    debugPort = 48876,
    allowAutoRotate = true,
    singleScreenOnly = false,
    forceRotateIfDegraded = false,
    forceRotate = false,
    allGroupMembersStuck = false
  } = {}) {
    if (!profileId) return { ok: false, mode: 'invalid', rotated: false, error: 'INVALID_PROFILE' };
    const settings = loadSettings();
    const isSignupOnly = hasSignupOnlyLease(profileId);
    if (!settings.enabled && !isSignupOnly) {
      return { ok: true, mode: 'direct', rotated: false };
    }

    if (usePersistentDaemon) {
      await ensureDaemonRunning(true).catch(() => {});
      await drainDaemonTraffic().catch(() => {});
    }

    let acq = null;
    if (!settings.enabled && isSignupOnly) {
      const existingLease = activeLeases.get(profileId) || null;
      const t = await ensureProfileTunnel(profileId, debugPort);
      acq = {
        enabled: true,
        tunnelPort: t.port,
        proxyServerUrl: t.proxyUrl,
        lease: existingLease
      };
    } else {
      acq = await acquireForProfile(profileId, { debugPort });
    }

    let lease = acq?.lease || activeLeases.get(profileId) || null;
    if (!lease || !lease.assigned || isProxyBlocked(lease)) {
      return {
        ok: false,
        mode: 'missing-lease',
        rotated: false,
        error: acq?.error || lease?.error || 'ไม่มี Proxy Lease สำหรับจอนี้'
      };
    }

    const tunnel = await ensureProfileTunnel(profileId, debugPort);
    await syncDaemonState().catch(() => {});
    resetProfileSockets(profileId);

    if (lease.useHomeIp || lease.directHomeIp) {
      return {
        ok: true,
        mode: 'home-ip',
        rotated: false,
        ip: lease.ip || 'IP บ้าน',
        tunnelPort: tunnel.port,
        proxyServerUrl: tunnel.proxyUrl
      };
    }

    const prevIp = lease.ip || lease.proxyHost || '';
    const daemonHealth = lastDaemonHealthByProfile.get(profileId) || null;
    const centralMeta = isProxyInCentralSummary(lease);
    const isCentralDegraded = Boolean(centralMeta.degraded || centralMeta.subnetQuarantined);
    const isDaemonDegraded = Boolean(daemonHealth && Number(daemonHealth.consecutiveErrors || 0) >= 3);
    const degradedDetected = isCentralDegraded || isDaemonDegraded;

    const probe = await probeProfileUpstream(profileId, { timeoutMs: 4500 });
    const probeErrStr = String(probe?.error || '');
    const isConcurrencySaturation = /UPSTREAM_PROXY_HTTP_429_CONCURRENCY|UPSTREAM_PROXY_HTTP_429|TARGET_RESOLVE_FAILED/i.test(probeErrStr);
    const shouldRotate = Boolean(
      allowAutoRotate &&
      !isConcurrencySaturation &&
      (forceRotate || !probe.ok || (forceRotateIfDegraded && degradedDetected))
    );

    if ((!probe.ok && !isConcurrencySaturation) || degradedDetected) {
      await reportDegradedProxiesToCentral({ force: true }).catch(() => {});
    }

    if (shouldRotate) {
      const isCustom = Boolean(lease.isCustomIp || (lease.ipGroupKey && String(lease.ipGroupKey).startsWith('custom:')));
      const customGroupId = isCustom ? String(lease.ipGroupKey || '').replace(/^custom:/, '') : undefined;

      if (isCustom && allGroupMembersStuck !== true) {
        return {
          ok: Boolean(probe.ok),
          mode: 'proxy',
          rotated: false,
          customGroupProtected: true,
          previousIp: prevIp,
          ip: prevIp,
          tunnelPort: tunnel.port,
          proxyServerUrl: tunnel.proxyUrl,
          probeError: probe.ok ? null : (probe.error || null)
        };
      }

      const avoidSubnetsSet = new Set();
      const curSub = getIpv4Subnet24(prevIp) || getIpv4Subnet24(lease.proxyHost);
      if (curSub) avoidSubnetsSet.add(curSub);
      for (const qs of (lastCentralHealthSummary?.quarantinedSubnets || [])) {
        const sName = typeof qs === 'string' ? qs : qs?.subnet;
        if (sName) avoidSubnetsSet.add(sName);
      }

      let rotatedOk = false;
      let customGroupProtected = false;
      try {
        if (!settings.enabled && isSignupOnly) {
          const rotSignup = await acquireForSignupOnly(profileId, { debugPort, forceRotate: true });
          rotatedOk = Boolean(rotSignup && rotSignup.proxyServerUrl && rotSignup.lease);
        } else {
          const rotRes = await rotateIp({
            scope: (isCustom && !singleScreenOnly) ? 'custom_group' : 'single_screen',
            ...(customGroupId ? { customGroupId } : {}),
            profileId,
            profileIds: [profileId],
            allGroupMembersStuck: Boolean(allGroupMembersStuck),
            avoidSubnets: Array.from(avoidSubnetsSet),
            ...(lease.proxyId ? { currentProxyId: lease.proxyId } : {}),
            ...(prevIp ? { currentIp: prevIp } : {})
          });
          rotatedOk = Boolean(rotRes && rotRes.success);
          if (rotRes && (rotRes.customGroupProtected || rotRes.code === 'CUSTOM_GROUP_PROTECTED')) {
            customGroupProtected = true;
          }
        }
      } catch (_) {}
      await syncDaemonState().catch(() => {});
      const nextTunnel = await ensureProfileTunnel(profileId, debugPort);
      resetProfileSockets(profileId);
      const nextLease = activeLeases.get(profileId) || lease;
      const nextIp = nextLease?.ip || nextLease?.proxyHost || prevIp;
      const actuallyRotated = Boolean(rotatedOk && (nextLease?.proxyId !== lease.proxyId || nextIp !== prevIp));
      if (actuallyRotated) {
        clearProfileHealthOnProxyChange(profileId, nextLease);
      }
      return {
        ok: rotatedOk,
        mode: 'proxy',
        rotated: actuallyRotated,
        ...(customGroupProtected ? { customGroupProtected: true } : {}),
        previousIp: prevIp,
        ip: nextIp,
        tunnelPort: nextTunnel.port,
        proxyServerUrl: nextTunnel.proxyUrl,
        probeError: probe.ok ? null : (probe.error || null)
      };
    }

    return {
      ok: Boolean(probe.ok),
      mode: 'proxy',
      rotated: false,
      ip: prevIp,
      tunnelPort: tunnel.port,
      proxyServerUrl: tunnel.proxyUrl,
      probeError: probe.ok ? null : (probe.error || null)
    };
  }

  async function acquireForProfile(profileId, { debugPort = 48876 } = {}) {
    const settings = loadSettings();
    if (!settings.enabled) {
      return {
        enabled: false,
        tunnelPort: null,
        proxyServer: null,
        proxyServerUrl: null,
        lease: null
      };
    }
    const { profileGroupMap } = readCustomIpGroupsState();
    const cm = profileGroupMap.get(profileId);
    const wantGroupKey = cm ? cm.ipGroupKey : 'auto';
    let lease = activeLeases.get(profileId) || null;
    if (!lease || !lease.assigned || isProxyBlocked(lease) || (lease.ipGroupKey || 'auto') !== wantGroupKey) {
      const res = await acquireLeasesForProfiles([profileId]);
      lease = res[0] || activeLeases.get(profileId) || null;
    }
    if (!lease || !lease.assigned || isProxyBlocked(lease)) {
      return {
        enabled: true,
        tunnelPort: null,
        proxyServer: null,
        proxyServerUrl: null,
        lease,
        error: lease?.error || 'ไม่มี IP ว่างในคิว'
      };
    }
    const tunnel = await ensureProfileTunnel(profileId, debugPort);
    return {
      enabled: true,
      tunnelPort: tunnel.port,
      proxyServer: tunnel.proxyUrl,
      proxyServerUrl: tunnel.proxyUrl,
      proxyHost: lease.proxyHost,
      proxyPort: lease.proxyPort,
      slotIndex: lease.slotNo,
      slotNo: lease.slotNo,
      maxScreensPerIp: lease.maxScreens || settings.maxScreensPerIp,
      lease
    };
  }

  function recordSignupExcludedProxy(profileId, leaseOrProxy) {
    if (!profileId || !leaseOrProxy) return;
    const nowMs = now();
    const proxyId = String(leaseOrProxy.proxyId || '').trim();
    const ip = String(leaseOrProxy.labelIp || leaseOrProxy.ip || '').trim().toLowerCase();
    const host = String(leaseOrProxy.proxyHost || leaseOrProxy.host || ip).trim().toLowerCase();
    const port = Number(leaseOrProxy.proxyPort || leaseOrProxy.port || 0);
    const hostPort = (host && port) ? `${host}:${port}` : '';
    if (!proxyId && !ip && !hostPort) return;
    const prev = (signupExcludedByProfile.get(profileId) || []).filter(
      x => x && (nowMs - (Number(x.ts) || 0) < SIGNUP_EXCLUDE_TTL_MS)
    );
    prev.push({ proxyId, ip, hostPort, ts: nowMs });
    while (prev.length > 20) prev.shift();
    signupExcludedByProfile.set(profileId, prev);
  }

  function getSignupExcludedSets(profileId) {
    const nowMs = now();
    const list = (signupExcludedByProfile.get(profileId) || []).filter(
      x => x && (nowMs - (Number(x.ts) || 0) < SIGNUP_EXCLUDE_TTL_MS)
    );
    if (list.length > 0) signupExcludedByProfile.set(profileId, list);
    else signupExcludedByProfile.delete(profileId);
    const base = getExcludedProxyFilters();
    const excludeProxyIds = new Set(Array.isArray(base.excludeProxyIds) ? base.excludeProxyIds : []);
    const excludeHosts = new Set(Array.isArray(base.excludeHosts) ? base.excludeHosts : []);
    const excludeIps = new Set();
    for (const item of list) {
      if (item.proxyId && /^[A-Za-z0-9_-]{1,128}$/.test(item.proxyId)) {
        excludeProxyIds.add(item.proxyId);
      }
      if (item.ip) {
        excludeIps.add(item.ip);
        excludeHosts.add(item.ip);
      }
      if (item.hostPort) {
        excludeHosts.add(item.hostPort);
      }
    }
    return {
      excludeProxyIds: Array.from(excludeProxyIds),
      excludeHosts: Array.from(excludeHosts),
      excludeIps: Array.from(excludeIps)
    };
  }

  function pickSignupLocalPoolProxy(profileId) {
    const { proxies } = loadPool();
    const enabledPool = proxies.filter(p => p.enabled !== false && !isProxyBlocked(p) && !isProxyOnJailCooldown(p));
    if (enabledPool.length === 0) return null;
    const ex = getSignupExcludedSets(profileId);
    const exIds = new Set(ex.excludeProxyIds);
    const exIps = new Set(ex.excludeIps);
    const exHosts = new Set(ex.excludeHosts);
    const usageCount = new Map();
    for (const [pid, l] of activeLeases.entries()) {
      if (pid === profileId || !l || !l.assigned || !l.proxyId) continue;
      usageCount.set(l.proxyId, (usageCount.get(l.proxyId) || 0) + 1);
    }
    const isExcluded = p => {
      const pid = String(p.proxyId || '').trim();
      const ip = String(p.labelIp || p.host || '').trim().toLowerCase();
      const hp = `${String(p.host || '').trim().toLowerCase()}:${Number(p.port) || 0}`;
      return (pid && exIds.has(pid)) || (ip && exIps.has(ip)) || exHosts.has(hp);
    };
    const sortByLoad = list => list.slice().sort((a, b) => (usageCount.get(a.proxyId) || 0) - (usageCount.get(b.proxyId) || 0));
    return sortByLoad(enabledPool.filter(p => !isExcluded(p)))[0] || sortByLoad(enabledPool)[0] || null;
  }

  async function acquireForSignupOnly(profileId, { debugPort = 48876, localProxySettings = null, forceRotate = false } = {}) {
    if (!profileId) {
      return { enabled: true, signupOnly: true, tunnelPort: null, proxyServer: null, proxyServerUrl: null, lease: null, error: 'INVALID_PROFILE' };
    }
    const prev = activeLeases.get(profileId) || null;
    if (forceRotate) {
      if (prev && prev.assigned && !prev.useHomeIp && !prev.directHomeIp) {
        recordSignupExcludedProxy(profileId, prev);
      }
      if (prev && prev.signupOnly) {
        activeLeases.delete(profileId);
      }
    } else if (prev && prev.assigned && prev.signupOnly && !prev.useHomeIp && !prev.directHomeIp && !isProxyBlocked(prev)) {
      const tunnel = await ensureProfileTunnel(profileId, debugPort);
      return {
        enabled: true,
        signupOnly: true,
        tunnelPort: tunnel.port,
        proxyServer: tunnel.proxyUrl,
        proxyServerUrl: tunnel.proxyUrl,
        proxyHost: prev.proxyHost,
        proxyPort: prev.proxyPort,
        ip: prev.ip || prev.proxyHost,
        lease: prev
      };
    }

    let lease = null;
    let brokerError = '';

    // Source 1: Local proxy credentials from Proxy Register settings (rotating session per signup/rotation)
    if (localProxySettings && localProxySettings.proxyHost && Number(localProxySettings.proxyPort) > 0) {
      const cleanPid = String(profileId).replace(/[^a-z0-9]/gi, '').slice(-6) || 'p1';
      const sessionTag = `ncsign${cleanPid}${now().toString(36).slice(-5)}${Math.floor(Math.random() * 1000)}`;
      const normalizedLocal = { ...localProxySettings, country: localProxySettings.country || 'th' };
      const proxyUser = normalizedLocal.proxyUser
        ? formatProxySessionUser(normalizedLocal, sessionTag)
        : '';
      lease = {
        assigned: true,
        signupOnly: true,
        useHomeIp: false,
        directHomeIp: false,
        ipMode: 'proxy',
        profileId,
        proxyId: `signup-local:${sessionTag}`,
        ip: `${normalizedLocal.proxyHost} (Proxy สมัคร)`,
        proxyHost: normalizedLocal.proxyHost,
        proxyPort: Number(normalizedLocal.proxyPort),
        proxyUser,
        proxyPass: normalizedLocal.proxyPass || '',
        scheme: normalizedLocal.scheme || 'http',
        slotNo: 1,
        maxScreens: 1,
        source: 'proxy-register-local',
        renewedAt: now()
      };
    }

    // Source 2: Owner-queue broker
    if (!lease && typeof solver?.serviceRequest === 'function') {
      try {
        const ex = getSignupExcludedSets(profileId);
        const res = await solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-lease', {
          machineId: getMachineId(),
          maxScreensPerIp: 1,
          profiles: [{ profileId, ipGroupKey: 'auto', groupCap: 1 }],
          purpose: 'signup',
          ...(ex.excludeProxyIds.length > 0 ? { excludeProxyIds: ex.excludeProxyIds } : {}),
          ...(ex.excludeHosts.length > 0 ? { excludeHosts: ex.excludeHosts } : {})
        });
        if (res && typeof res === 'object') ingestServerCustomMeta(res);
        if (res?.success && Array.isArray(res.leases)) {
          const cand = res.leases.find(l => l && l.profileId === profileId && l.assigned && !isProxyBlocked(l))
            || res.leases.find(l => l && l.assigned && !isProxyBlocked(l));
          if (cand && cand.proxyHost) {
            lease = {
              ...cand,
              profileId,
              assigned: true,
              signupOnly: true,
              useHomeIp: false,
              directHomeIp: false,
              ipMode: 'proxy',
              source: 'proxy-register-broker',
              renewedAt: now()
            };
          } else {
            const firstErr = res.leases.find(l => l && l.error)?.error;
            brokerError = firstErr || res.error || '';
          }
        } else if (res && res.error) {
          brokerError = res.error;
        }
      } catch (e) {
        brokerError = e?.message || 'ติดต่อคิว Proxy กลางไม่สำเร็จ';
      }
    }

    // Source 3: Local Screen Proxy pool fallback
    if (!lease) {
      const cand = pickSignupLocalPoolProxy(profileId);
      if (cand) {
        lease = {
          assigned: true,
          signupOnly: true,
          useHomeIp: false,
          directHomeIp: false,
          ipMode: 'proxy',
          profileId,
          proxyId: cand.proxyId,
          ip: cand.labelIp || cand.host,
          proxyHost: cand.host,
          proxyPort: cand.port,
          proxyUser: cand.user,
          proxyPass: cand.pass,
          scheme: cand.scheme || 'http',
          slotNo: 1,
          maxScreens: cand.maxScreens || 1,
          source: 'proxy-register-pool',
          renewedAt: now()
        };
      }
    }

    if (!lease || !lease.assigned || !lease.proxyHost) {
      return {
        enabled: true,
        signupOnly: true,
        tunnelPort: null,
        proxyServer: null,
        proxyServerUrl: null,
        lease: null,
        error: brokerError || 'ไม่พบ Proxy ว่างสำหรับสมัครไอดี (กรุณาตรวจสอบโควต้า Proxy หรือตั้งค่า Proxy ในเครื่อง)'
      };
    }

    activeLeases.set(profileId, lease);
    await syncDaemonState().catch(() => {});
    const tunnel = await ensureProfileTunnel(profileId, debugPort);
    if (forceRotate || !prev || prev.proxyId !== lease.proxyId || prev.proxyHost !== lease.proxyHost || prev.useHomeIp) {
      resetProfileSockets(profileId);
    }
    return {
      enabled: true,
      signupOnly: true,
      rotated: Boolean(forceRotate),
      tunnelPort: tunnel.port,
      proxyServer: tunnel.proxyUrl,
      proxyServerUrl: tunnel.proxyUrl,
      proxyHost: lease.proxyHost,
      proxyPort: lease.proxyPort,
      ip: lease.ip || lease.proxyHost,
      slotIndex: lease.slotNo || 1,
      slotNo: lease.slotNo || 1,
      maxScreensPerIp: lease.maxScreens || 1,
      lease
    };
  }

  async function releaseSignupOnlyProxy(profileId) {
    signupExcludedByProfile.delete(profileId);
    const cur = activeLeases.get(profileId);
    if (!cur || !cur.signupOnly) {
      return { released: false };
    }
    const previousIp = cur.ip || cur.proxyHost || '';
    activeLeases.delete(profileId);
    await syncDaemonState().catch(() => {});
    resetProfileSockets(profileId);
    if (cur.source === 'proxy-register-broker' && typeof solver?.serviceRequest === 'function') {
      solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-release', {
        machineId: getMachineId(),
        profileIds: [profileId]
      }).catch(() => {});
    }
    return { released: true, previousIp };
  }

  function hasSignupOnlyLease(profileId) {
    const l = activeLeases.get(profileId);
    return Boolean(l && l.assigned && l.signupOnly && !l.useHomeIp && !l.directHomeIp && !isProxyBlocked(l));
  }

  async function acquireTemporaryNetworkSwap(profileId, {
    debugPort = 48876,
    avoidProfileIds = [],
    avoidIps = [],
    avoidProxyIds = [],
    avoidSubnets = []
  } = {}) {
    const pid = String(profileId || '').trim();
    if (!pid) {
      return { ok: false, code: 'INVALID_PROFILE', error: 'ไม่พบรหัสโปรไฟล์' };
    }
    const settings = loadSettings();
    if (!settings.enabled) {
      return { ok: false, code: 'PROXY_DISABLED', error: 'ระบบ Proxy IP ปิดอยู่ — ไม่สามารถย้ายเครือข่ายชั่วคราวได้' };
    }

    if (tempMarketSwapBackups.has(pid)) {
      await restoreTemporaryNetworkSwap(pid).catch(() => {});
    }

    const origLease = activeLeases.get(pid) || null;
    const avoidProxyIdSet = new Set();
    const avoidIpSet = new Set();
    const avoidHostPortSet = new Set();
    const avoidSubnetSet = new Set();

    const addAvoidMeta = (meta) => {
      if (!meta || typeof meta !== 'object') return;
      if (meta.useHomeIp || meta.directHomeIp) return;
      const pId = String(meta.proxyId || '').trim();
      if (pId) avoidProxyIdSet.add(pId);
      const rawIp = String(meta.labelIp || meta.ip || '').trim().toLowerCase();
      if (rawIp) {
        avoidIpSet.add(rawIp);
        const sn = getIpv4Subnet24(rawIp);
        if (sn) avoidSubnetSet.add(sn);
      }
      const rawHost = String(meta.proxyHost || meta.host || '').trim().toLowerCase();
      if (rawHost) {
        avoidIpSet.add(rawHost);
        const sn = getIpv4Subnet24(rawHost);
        if (sn) avoidSubnetSet.add(sn);
        const prt = Number(meta.proxyPort || meta.port || 0);
        if (prt > 0) avoidHostPortSet.add(`${rawHost}:${prt}`);
      }
    };

    for (const id of (Array.isArray(avoidProxyIds) ? avoidProxyIds : [])) {
      const s = String(id || '').trim();
      if (s) avoidProxyIdSet.add(s);
    }
    for (const ip of (Array.isArray(avoidIps) ? avoidIps : [])) {
      const s = String(ip || '').trim().toLowerCase();
      if (s) {
        avoidIpSet.add(s);
        const sn = getIpv4Subnet24(s);
        if (sn) avoidSubnetSet.add(sn);
      }
    }
    for (const sn of (Array.isArray(avoidSubnets) ? avoidSubnets : [])) {
      const s = String(sn || '').trim();
      if (s) avoidSubnetSet.add(s);
    }
    for (const apid of (Array.isArray(avoidProfileIds) ? avoidProfileIds : [])) {
      const cleanApid = String(apid || '').trim();
      if (!cleanApid) continue;
      addAvoidMeta(activeLeases.get(cleanApid) || lastKnownLeases.get(cleanApid) || null);
    }
    if (origLease && !origLease.useHomeIp && !origLease.directHomeIp) {
      addAvoidMeta(origLease);
    }

    const baseEx = getExcludedProxyFilters();
    for (const exId of (baseEx.excludeProxyIds || [])) avoidProxyIdSet.add(String(exId));
    for (const exH of (baseEx.excludeHosts || [])) {
      const low = String(exH || '').trim().toLowerCase();
      if (!low) continue;
      avoidIpSet.add(low);
      avoidHostPortSet.add(low);
    }

    const normalizeCand = (raw) => {
      if (!raw || typeof raw !== 'object') return null;
      if (raw.useHomeIp || raw.directHomeIp) return null;
      const host = String(raw.proxyHost || raw.host || '').trim();
      const port = Number(raw.proxyPort || raw.port || 0);
      if (!host || !Number.isFinite(port) || port <= 0) return null;
      const ip = String(raw.labelIp || raw.ip || host).trim();
      const proxyId = String(raw.proxyId || `${host}:${port}`).trim();
      return {
        proxyId,
        ip,
        host,
        port,
        user: String(raw.proxyUser ?? raw.user ?? ''),
        pass: String(raw.proxyPass ?? raw.pass ?? ''),
        scheme: String(raw.scheme || 'http'),
        maxScreens: Number(raw.maxScreens || settings.maxScreensPerIp || DEFAULT_MAX_SCREENS_PER_IP),
        tempBrokerProfileId: String(raw.tempBrokerProfileId || '')
      };
    };

    const isCandidateAllowed = (cand) => {
      if (!cand || !cand.host || !cand.port) return false;
      if (isProxyBlocked(cand) || isProxyOnJailCooldown(cand)) return false;
      if (cand.proxyId && avoidProxyIdSet.has(cand.proxyId)) return false;
      const ipLow = String(cand.ip || '').trim().toLowerCase();
      const hostLow = String(cand.host || '').trim().toLowerCase();
      const hp = `${hostLow}:${cand.port}`;
      if ((ipLow && avoidIpSet.has(ipLow)) || (hostLow && avoidIpSet.has(hostLow)) || avoidHostPortSet.has(hp)) {
        return false;
      }
      return true;
    };

    const usageCount = new Map();
    for (const [leasePid, l] of activeLeases.entries()) {
      if (leasePid === pid || !l || !l.assigned || !l.proxyId || l.useHomeIp || l.directHomeIp) continue;
      usageCount.set(l.proxyId, (usageCount.get(l.proxyId) || 0) + 1);
    }

    const pickBestCandidate = (candidates, requireDiffSubnet = false) => {
      const valid = [];
      const seenKey = new Set();
      for (const raw of (Array.isArray(candidates) ? candidates : [])) {
        const c = normalizeCand(raw);
        if (!c || !isCandidateAllowed(c)) continue;
        const dedupeKey = `${c.proxyId}::${c.host.toLowerCase()}:${c.port}`;
        if (seenKey.has(dedupeKey)) continue;
        seenKey.add(dedupeKey);
        valid.push(c);
      }
      if (valid.length === 0) return null;
      const diffSubnet = [];
      const sameSubnet = [];
      for (const c of valid) {
        const sn = getIpv4Subnet24(c.ip) || getIpv4Subnet24(c.host);
        if (sn && avoidSubnetSet.has(sn)) sameSubnet.push(c);
        else diffSubnet.push(c);
      }
      const byUsage = (a, b) => (usageCount.get(a.proxyId) || 0) - (usageCount.get(b.proxyId) || 0);
      diffSubnet.sort(byUsage);
      sameSubnet.sort(byUsage);
      if (requireDiffSubnet) return diffSubnet[0] || null;
      return diffSubnet[0] || sameSubnet[0] || null;
    };

    const collectPoolCands = () => {
      const { proxies } = loadPool();
      return (Array.isArray(proxies) ? proxies : []).filter(p => p && p.enabled !== false);
    };

    const collectHealthyActiveLeaseCands = () => {
      const out = [];
      for (const [lPid, l] of activeLeases.entries()) {
        if (!l || lPid === pid || !l.assigned || l.tempMarketSwap || l.useHomeIp || l.directHomeIp) continue;
        const th = lastDaemonHealthByProfile.get(lPid) || null;
        if (Number(th?.consecutiveErrors || 0) >= 2) continue;
        out.push(l);
      }
      return out;
    };

    let chosen = null;
    let source = '';
    const tempBrokerProfileId = 'temp_mkt_' + pid.replace(/[^a-zA-Z0-9_-]/g, '').slice(-24);

    if (settings.mode === 'local-pool') {
      chosen = pickBestCandidate(collectPoolCands(), true);
      if (chosen) source = 'temp-local-pool';
      if (!chosen) {
        chosen = pickBestCandidate(collectHealthyActiveLeaseCands(), false);
        if (chosen) source = 'temp-active-lease';
      }
      if (!chosen) {
        chosen = pickBestCandidate(collectPoolCands(), false);
        if (chosen) source = 'temp-local-pool';
      }
    } else {
      // owner-queue: 1) prefer instant different-/24 lease already in activeLeases
      chosen = pickBestCandidate(collectHealthyActiveLeaseCands(), true);
      if (chosen) source = 'temp-active-lease';

      // 2) ask central broker for an isolated temporary lease
      if (!chosen && typeof solver?.serviceRequest === 'function') {
        try {
          const exclIds = Array.from(avoidProxyIdSet).filter(id => /^[A-Za-z0-9_.:-]{1,128}$/.test(id));
          const exclHosts = Array.from(new Set([...avoidIpSet, ...avoidHostPortSet])).slice(0, 64);
          const res = await solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-lease', {
            machineId: getMachineId(),
            maxScreensPerIp: 1,
            profiles: [{ profileId: tempBrokerProfileId, ipGroupKey: 'auto', groupCap: 1 }],
            purpose: 'market_temp_swap',
            ...(exclIds.length > 0 ? { excludeProxyIds: exclIds } : {}),
            ...(exclHosts.length > 0 ? { excludeHosts: exclHosts } : {})
          });
          if (res && typeof res === 'object') ingestServerCustomMeta(res);
          const list = Array.isArray(res?.leases) ? res.leases : [];
          const candRaw = list.find(l => l && l.profileId === tempBrokerProfileId && l.assigned) || list.find(l => l && l.assigned);
          const candNorm = candRaw ? normalizeCand({ ...candRaw, tempBrokerProfileId }) : null;
          if (candNorm && isCandidateAllowed(candNorm)) {
            chosen = candNorm;
            source = 'temp-broker';
          } else if (candRaw && candRaw.assigned) {
            solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-release', {
              machineId: getMachineId(),
              profileIds: [tempBrokerProfileId]
            }).catch(() => {});
          }
        } catch (_) {}
      }

      // 3) fallback to any distinct-IP active lease or local pool entry
      if (!chosen) {
        chosen = pickBestCandidate(collectHealthyActiveLeaseCands(), false);
        if (chosen) source = 'temp-active-lease';
      }
      if (!chosen) {
        chosen = pickBestCandidate(collectPoolCands(), false);
        if (chosen) source = 'temp-local-pool';
      }
    }

    if (!chosen) {
      return {
        ok: false,
        code: 'NO_ALTERNATE_PROXY',
        error: 'ไม่พบ Proxy IP อื่นที่ว่างและคนละเครือข่ายกับตัวรับสำหรับสลับชั่วคราว'
      };
    }

    const tempLease = {
      assigned: true,
      tempMarketSwap: true,
      tempMarketSwapSource: source,
      useHomeIp: false,
      directHomeIp: false,
      ipMode: 'proxy',
      profileId: pid,
      proxyId: chosen.proxyId,
      ip: chosen.ip || chosen.host,
      proxyHost: chosen.host,
      proxyPort: Number(chosen.port),
      proxyUser: chosen.user || '',
      proxyPass: chosen.pass || '',
      scheme: chosen.scheme || 'http',
      slotNo: 1,
      maxScreens: chosen.maxScreens || settings.maxScreensPerIp || DEFAULT_MAX_SCREENS_PER_IP,
      ipGroupKey: origLease?.ipGroupKey || 'auto',
      renewedAt: now(),
      expiresAt: now() + LEASE_TTL_MS
    };

    tempMarketSwapBackups.set(pid, {
      originalLease: origLease ? { ...origLease } : null,
      tempLease,
      tempBrokerProfileId: chosen.tempBrokerProfileId || '',
      source,
      startedAt: now()
    });
    activeLeases.set(pid, tempLease);
    await syncDaemonState().catch(() => {});
    const tunnel = await ensureProfileTunnel(pid, debugPort).catch(() => null);
    resetProfileSockets(pid);

    const prevIpLabel = (origLease && (origLease.useHomeIp || origLease.directHomeIp))
      ? 'IP บ้าน'
      : (origLease?.ip || origLease?.proxyHost || '');
    return {
      ok: true,
      swapped: true,
      source,
      previousIp: prevIpLabel,
      newIp: tempLease.ip || tempLease.proxyHost,
      newProxyId: tempLease.proxyId,
      newSubnet24: getIpv4Subnet24(tempLease.ip || tempLease.proxyHost || '') || null,
      tunnelPort: tunnel?.port || null,
      lease: tempLease
    };
  }

  async function restoreTemporaryNetworkSwap(profileId) {
    const pid = String(profileId || '').trim();
    if (!pid) return { ok: true, restored: false };
    const bak = tempMarketSwapBackups.get(pid);
    if (!bak) return { ok: true, restored: false };
    tempMarketSwapBackups.delete(pid);

    const cur = activeLeases.get(pid) || null;
    if (!cur || cur.tempMarketSwap === true) {
      if (bak.originalLease) {
        activeLeases.set(pid, bak.originalLease);
      } else {
        activeLeases.delete(pid);
      }
    }
    await syncDaemonState().catch(() => {});
    resetProfileSockets(pid);
    if (bak.tempBrokerProfileId && typeof solver?.serviceRequest === 'function') {
      solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-release', {
        machineId: getMachineId(),
        profileIds: [bak.tempBrokerProfileId]
      }).catch(() => {});
    }

    const restoredIp = (bak.originalLease && (bak.originalLease.useHomeIp || bak.originalLease.directHomeIp))
      ? 'IP บ้าน'
      : (bak.originalLease?.ip || bak.originalLease?.proxyHost || 'direct');
    return {
      ok: true,
      restored: true,
      restoredIp,
      previousTempIp: bak.tempLease?.ip || bak.tempLease?.proxyHost || ''
    };
  }

  async function rotateProfileForSignup(profileId, { debugPort = 48876, localProxySettings = null } = {}) {
    if (!profileId) {
      return { enabled: false, error: 'INVALID_PROFILE' };
    }
    const settings = loadSettings();
    if (!settings.enabled) {
      return acquireForSignupOnly(profileId, { debugPort, localProxySettings, forceRotate: true });
    }
    const prev = activeLeases.get(profileId) || null;
    if (prev && (prev.useHomeIp || prev.directHomeIp)) {
      return {
        enabled: true,
        error: 'จอนี้ถูกจัดให้อยู่ในวงเน็ตบ้าน (Home IP) จึงสลับ Proxy IP อัตโนมัติไม่ได้ — กรุณาย้ายออกจากวงเน็ตบ้านในตั้งค่า Proxy แยกจอ'
      };
    }
    if (prev) recordSignupExcludedProxy(profileId, prev);
    const isCustom = Boolean(prev?.isCustomIp || (prev?.ipGroupKey && String(prev.ipGroupKey).startsWith('custom:')));
    const customGroupId = isCustom ? String(prev.ipGroupKey || '').replace(/^custom:/, '') : undefined;
    const rotRes = await rotateIp({
      scope: isCustom ? 'custom_group' : 'auto_block',
      ...(customGroupId ? { customGroupId } : {}),
      profileIds: [profileId],
      ...(prev?.proxyId ? { currentProxyId: prev.proxyId } : {}),
      ...(prev?.ip ? { currentIp: prev.ip } : {})
    });
    if (!rotRes || !rotRes.success) {
      return {
        enabled: true,
        error: rotRes?.error || 'ไม่สามารถสลับเป็น Proxy IP ใหม่ได้'
      };
    }
    const nextLease = activeLeases.get(profileId) || null;
    if (!nextLease || !nextLease.assigned || isProxyBlocked(nextLease)) {
      return { enabled: true, error: 'สลับ Proxy IP แล้วแต่ยังไม่พบ Lease ที่ใช้งานได้' };
    }
    const tunnel = await ensureProfileTunnel(profileId, debugPort);
    resetProfileSockets(profileId);
    return {
      enabled: true,
      rotated: true,
      previousIp: prev?.ip || prev?.proxyHost || '',
      ip: nextLease.ip || nextLease.proxyHost || '',
      proxyHost: nextLease.proxyHost,
      proxyPort: nextLease.proxyPort,
      tunnelPort: tunnel.port,
      proxyServer: tunnel.proxyUrl,
      proxyServerUrl: tunnel.proxyUrl,
      lease: nextLease
    };
  }

  async function releaseProfile(profileId) {
    const swapBak = tempMarketSwapBackups.get(profileId) || null;
    if (swapBak) tempMarketSwapBackups.delete(profileId);
    const hadLease = activeLeases.has(profileId);
    const oldLease = swapBak?.originalLease || activeLeases.get(profileId);
    if (oldLease && !oldLease.tempMarketSwap && (oldLease.proxyId || oldLease.ip || oldLease.proxyHost) && !oldLease.useHomeIp) {
      lastKnownLeases.set(profileId, { ...oldLease, releasedAt: now() });
    }
    activeLeases.delete(profileId);
    saveStickyHistory();
    syncDaemonState().catch(() => {});
    resetProfileSockets(profileId);
    const releaseIds = [];
    if (hadLease) releaseIds.push(profileId);
    if (swapBak?.tempBrokerProfileId) releaseIds.push(swapBak.tempBrokerProfileId);
    if (releaseIds.length > 0 && typeof solver?.serviceRequest === 'function') {
      solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-release', {
        machineId: getMachineId(),
        profileIds: releaseIds
      }).catch(() => {});
    }
    return { success: true };
  }

  async function releaseAll() {
    for (const [pid, activeLease] of activeLeases.entries()) {
      const swapBak = tempMarketSwapBackups.get(pid) || null;
      const oldLease = swapBak?.originalLease || activeLease;
      if (oldLease && !oldLease.tempMarketSwap && (oldLease.proxyId || oldLease.ip || oldLease.proxyHost) && !oldLease.useHomeIp) {
        lastKnownLeases.set(pid, { ...oldLease, releasedAt: now() });
      }
    }
    tempMarketSwapBackups.clear();
    activeLeases.clear();
    saveStickyHistory();
    syncDaemonState().catch(() => {});
    if (usePersistentDaemon) {
      daemonRequest('POST', '/reset-sockets', { all: true }, 1500).catch(() => {});
    }
    for (const pid of tunnels.keys()) resetProfileSockets(pid);
    if (typeof solver?.serviceRequest === 'function') {
      solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-release', {
        machineId: getMachineId(),
        all: true
      }).catch(() => {});
    }
    return { success: true };
  }

  async function stopAllTunnels() {
    const closing = [];
    for (const t of tunnels.values()) {
      for (const s of t.sockets) { try { s.destroy(); } catch (_) {} }
      if (t.server && t.server.listening) {
        closing.push(new Promise(resolve => t.server.close(() => resolve())));
      }
    }
    tunnels.clear();
    await Promise.all(closing);
  }

  async function setEnabled(enabled, openProfileIds = []) {
    const updated = saveSettings({ enabled: Boolean(enabled) });
    if (!updated.enabled) {
      await releaseAll();
    } else if (openProfileIds.length > 0) {
      await acquireLeasesForProfiles(openProfileIds);
      for (const pid of openProfileIds) resetProfileSockets(pid);
    }
    return updated;
  }

  function computeLocalFreeIpCount(enabledPool) {
    const usedIds = new Set();
    for (const l of activeLeases.values()) {
      if (l && l.assigned && !l.useHomeIp && l.proxyId) usedIds.add(l.proxyId);
    }
    for (const cl of customGroupLeasesMap.values()) {
      if (cl && cl.assigned && !cl.useHomeIp && cl.proxyId) usedIds.add(cl.proxyId);
    }
    return enabledPool.filter(p => !usedIds.has(p.proxyId) && !isProxyOnJailCooldown(p)).length;
  }

  function publicSettings() {
    const settings = loadSettings();
    const { rawText, proxies } = loadPool();
    const enabledPool = proxies.filter(p => p.enabled !== false && !isProxyBlocked(p));
    const maxPerIp = settings.maxScreensPerIp || DEFAULT_MAX_SCREENS_PER_IP;
    const totalSlots = enabledPool.length * maxPerIp;
    const activeLeaseCount = activeLeases.size;
    const freeIps = settings.mode === 'owner-queue'
      ? lastRemoteFreeIps
      : computeLocalFreeIpCount(enabledPool);
    return {
      ...settings,
      poolCount: enabledPool.length,
      totalPoolCount: proxies.length,
      blockedCount: blockedProxies.size,
      freeIps,
      totalSlots,
      activeLeaseCount,
      freeSlots: Math.max(0, totalSlots - activeLeaseCount),
      surchargeConfig: getSurchargeConfig(),
      poolText: rawText
    };
  }

  async function savePoolAndSettings(data = {}) {
    const prevSettings = loadSettings();
    const updated = saveSettings({
      ...(typeof data.enabled === 'boolean' ? { enabled: data.enabled } : {}),
      ...(data.mode ? { mode: data.mode } : {}),
      ...(data.maxScreensPerIp !== undefined ? { maxScreensPerIp: data.maxScreensPerIp } : {}),
      ...(typeof data.onlyGameTraffic === 'boolean' ? { onlyGameTraffic: data.onlyGameTraffic } : {}),
      ...(typeof data.localAssetCache === 'boolean' ? { localAssetCache: data.localAssetCache } : {})
    });
    if (data.billingConfig && typeof data.billingConfig === 'object') {
      updateBillingConfig(data.billingConfig);
    }
    const rawPoolText = typeof data.poolText === 'string'
      ? data.poolText
      : (typeof data.rawText === 'string' ? data.rawText : null);
    let poolInfo = loadPool();
    if (rawPoolText !== null && (updated.mode === 'local-pool' || rawPoolText.trim().length > 0)) {
      poolInfo = savePool(rawPoolText, updated.maxScreensPerIp);
    } else if (updated.mode === 'local-pool' && prevSettings.maxScreensPerIp !== updated.maxScreensPerIp && typeof poolInfo.rawText === 'string' && poolInfo.rawText.trim().length > 0) {
      poolInfo = savePool(poolInfo.rawText, updated.maxScreensPerIp);
    }
    if (prevSettings.maxScreensPerIp !== updated.maxScreensPerIp && activeLeases.size > 0) {
      const currentActivePids = Array.from(activeLeases.keys());
      activeLeases.clear();
      if (updated.mode === 'owner-queue' && typeof solver?.serviceRequest === 'function') {
        await acquireLeasesForProfiles(currentActivePids);
      } else {
        allocateFromLocalPool(currentActivePids.map(profileId => ({ profileId })));
      }
    }
    await reserveCustomIpGroupsNow().catch(() => {});
    return {
      success: true,
      settings: publicSettings(),
      pool: poolInfo,
      billing: getBillingStatus(),
      blockedProxies: getBlockedProxies(),
      customGroupLeases: getCustomGroupLeases(),
      surchargeConfig: getSurchargeConfig()
    };
  }

  async function testConnection(sampleProfileId = 'test_probe') {
    const { proxies } = loadPool();
    const unblockedProxies = proxies.filter(p => !isProxyBlocked(p));
    let targetLease = activeLeases.get(sampleProfileId) || Array.from(activeLeases.values())[0] || null;
    if (!targetLease) {
      const leases = await acquireLeasesForProfiles([sampleProfileId]);
      targetLease = leases.find(l => l.assigned) || null;
      if (sampleProfileId === 'test_probe') activeLeases.delete('test_probe');
    }
    if (!targetLease && unblockedProxies.length > 0) {
      const p = unblockedProxies[0];
      targetLease = {
        assigned: true,
        ip: p.labelIp,
        scheme: p.scheme,
        proxyHost: p.host,
        proxyPort: p.port,
        proxyUser: p.user,
        proxyPass: p.pass,
        slotNo: 1,
        maxScreens: p.maxScreens
      };
    }
    if (!targetLease || !targetLease.assigned) {
      return {
        success: false,
        error: proxies.length > 0 && unblockedProxies.length === 0
          ? 'Proxy IP ในคิวถูกบล็อคหมดแล้ว กรุณาปลดบล็อคหรือเพิ่ม IP ใหม่ก่อนทดสอบ'
          : 'ยังไม่มี Proxy IP ในคิว กรุณาเพิ่มรายการ Proxy (ip:port:user:pass) ก่อนทดสอบ'
      };
    }

    const t0 = Date.now();
    try {
      const { socket } = await connectUpstream({
        lease: targetLease,
        targetHost: 'api.ipify.org',
        targetPort: 443,
        timeoutMs: 10000
      });
      const egressIp = await new Promise((resolve, reject) => {
        const secure = tls.connect({ socket, servername: 'api.ipify.org' }, () => {
          secure.write('GET /?format=json HTTP/1.1\r\nHost: api.ipify.org\r\nConnection: close\r\n\r\n');
        });
        let raw = '';
        secure.setEncoding('utf8');
        secure.on('data', c => { raw += c; });
        secure.on('end', () => {
          const body = raw.split('\r\n\r\n').slice(1).join('\r\n\r\n');
          try {
            const j = JSON.parse(body.trim());
            if (j && j.ip) return resolve(j.ip);
          } catch (_) {}
          const m = body.match(/(\d{1,3}(?:\.\d{1,3}){3})/);
          if (m) return resolve(m[1]);
          reject(new Error('INVALID_IP_RESPONSE'));
        });
        secure.on('error', reject);
      });
      const latencyMs = Date.now() - t0;
      saveSettings({ lastTestedIp: egressIp, lastTestedAt: now() });
      return {
        success: true,
        ip: egressIp,
        proxyHost: targetLease.proxyHost,
        proxyPort: targetLease.proxyPort,
        scheme: targetLease.scheme,
        latencyMs
      };
    } catch (e) {
      return {
        success: false,
        error: `เชื่อมต่อ Proxy (${targetLease.proxyHost}:${targetLease.proxyPort}) ไม่สำเร็จ: ${e.message}`
      };
    }
  }

  async function testProxy({ profileId } = {}) {
    return testConnection(profileId || 'test_probe');
  }

  async function getStatus(openProfileIds = []) {
    await drainDaemonTraffic().catch(() => {});
    const pub = publicSettings();
    const { rawText, proxies } = loadPool();
    const enabledPool = proxies.filter(p => p.enabled !== false && !isProxyBlocked(p));
    const maxPerIp = pub.maxScreensPerIp || DEFAULT_MAX_SCREENS_PER_IP;
    const allProfiles = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
    const validProfileIds = allProfiles.map(p => p && p.id).filter(Boolean);
    if (validProfileIds.length > 0) {
      const validSet = new Set(validProfileIds);
      let pruned = false;
      for (const pid of Array.from(activeLeases.keys())) {
        if (!validSet.has(pid)) {
          activeLeases.delete(pid);
          stickyHistory.delete(pid);
          pruned = true;
        }
      }
      if (pruned) {
        saveStickyHistory();
        syncDaemonState().catch(() => {});
      }
    }

    const { customIpGroups, profileGroupMap } = readCustomIpGroupsState();
    overlayHomeCustomGroupLeases(customIpGroups);
    const proxyCustomIpGroups = customIpGroups.filter(g => !g.useHomeIp);
    const proxyValidProfileIds = validProfileIds.filter(pid => !profileGroupMap.get(pid)?.useHomeIp);

    if (pub.enabled && Array.isArray(openProfileIds) && openProfileIds.length > 0) {
      const nowMs = now();
      const missing = openProfileIds.filter(pid => {
        const l = activeLeases.get(pid);
        const cm = profileGroupMap.get(pid);
        const wantKey = cm ? cm.ipGroupKey : 'auto';
        if (!l || !l.assigned || isProxyBlocked(l) || (l.ipGroupKey || 'auto') !== wantKey) return true;
        if (!l.useHomeIp && pub.mode === 'owner-queue' && (nowMs - (l.renewedAt || 0) > 5 * 60 * 1000)) return true;
        return false;
      });
      if (missing.length > 0) {
        await acquireLeasesForProfiles(missing).catch(() => {});
      }
    }

    let remoteSummary = null;
    if (pub.mode === 'owner-queue' && typeof solver?.serviceRequest === 'function') {
      try {
        const excludedFilters = getExcludedProxyFilters();
        const r = await solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-status', {
          machineId: getMachineId(),
          maxScreensPerIp: maxPerIp,
          customIpGroups: proxyCustomIpGroups,
          validProfileIds: proxyValidProfileIds.length > 0 ? proxyValidProfileIds : undefined,
          ...excludedFilters
        });
        if (r?.success) ingestServerCustomMeta(r);
        if (r?.success && r.totalIps > 0) {
          remoteSummary = r;
          if (Array.isArray(r.myLeases)) {
            let syncedChanged = false;
            for (const rl of r.myLeases) {
              if (!rl || !rl.profileId || isProxyBlocked(rl)) continue;
              const cm = profileGroupMap.get(rl.profileId);
              if (cm && cm.useHomeIp) continue;
              const prev = activeLeases.get(rl.profileId);
              const effGroupKey = cm ? cm.ipGroupKey : (rl.ipGroupKey || 'auto');
              if (rl.proxyHost && rl.proxyPort) {
                const proxyChanged = Boolean(prev && prev.proxyId && prev.proxyId !== rl.proxyId);
                const metaChanged = Boolean(!prev || proxyChanged || prev.slotNo !== rl.slotNo || prev.activeOnIp !== rl.activeOnIp || (prev.ipGroupKey || 'auto') !== effGroupKey);
                if (metaChanged) {
                  const nextLease = {
                    ...prev,
                    ...rl,
                    ipGroupKey: effGroupKey,
                    isCustomIp: Boolean(cm || (effGroupKey && String(effGroupKey).startsWith('custom:'))),
                    assigned: true,
                    source: 'owner-queue',
                    renewedAt: prev?.renewedAt || now()
                  };
                  activeLeases.set(rl.profileId, nextLease);
                  stickyHistory.set(rl.profileId, rl.proxyId);
                  syncedChanged = true;
                  if (proxyChanged) {
                    clearProfileHealthOnProxyChange(rl.profileId, nextLease);
                    resetProfileSockets(rl.profileId);
                  }
                } else if (prev) {
                  prev.degraded = Boolean(rl.degraded);
                  prev.subnetQuarantined = Boolean(rl.subnetQuarantined);
                  prev.quarantinedUntilMs = Number(rl.quarantinedUntilMs || 0);
                  prev.quarantineReason = rl.quarantineReason || null;
                }
              } else if (prev) {
                prev.slotNo = rl.slotNo || prev.slotNo;
                prev.activeOnIp = rl.activeOnIp || prev.activeOnIp;
                prev.maxScreens = rl.maxScreens || maxPerIp;
                prev.degraded = Boolean(rl.degraded);
                prev.subnetQuarantined = Boolean(rl.subnetQuarantined);
                prev.quarantinedUntilMs = Number(rl.quarantinedUntilMs || 0);
                prev.quarantineReason = rl.quarantineReason || null;
              }
            }
            if (syncedChanged) {
              saveStickyHistory();
              syncDaemonState().catch(() => {});
            }
          }
        }
      } catch (_) {}
    } else {
      syncLocalCustomGroupReservations(enabledPool, new Map(enabledPool.map(p => [p.proxyId, p])), customIpGroups);
    }

    const totalIps = remoteSummary ? remoteSummary.totalIps : enabledPool.length;
    const totalCapacity = totalIps * maxPerIp;
    const activeCount = remoteSummary ? remoteSummary.activeLeases : activeLeases.size;

    const openSet = new Set(Array.isArray(openProfileIds) ? openProfileIds : []);
    const billing = getBillingStatus();

    const leases = Array.from(activeLeases.values()).filter(l => l && l.assigned).map(l => {
      const tunnel = tunnels.get(l.profileId) || null;
      const pTraffic = trafficState.byProfile[l.profileId] || { proxyRxBytes: 0, proxyTxBytes: 0 };
      const pBill = billing.byProfile?.[l.profileId] || null;
      const thRaw = lastDaemonHealthByProfile.get(l.profileId) || null;
      let thClean = null;
      if (thRaw) {
        thClean = { ...thRaw };
        delete thClean._recentFailTimestamps;
      }
      const centralMeta = isProxyInCentralSummary(l);
      const isDegraded = Boolean(
        centralMeta.degraded ||
        (thClean && (Number(thClean.consecutiveErrors || 0) >= 2 || Number(thClean.recentFails || 0) >= 3))
      );
      return {
        profileId: l.profileId,
        proxyId: l.proxyId,
        ip: l.ip,
        proxyHost: l.proxyHost,
        proxyPort: l.proxyPort,
        slotNo: l.slotNo,
        slotIndex: l.slotNo,
        maxScreens: l.maxScreens || maxPerIp,
        maxScreensPerIp: l.maxScreens || maxPerIp,
        activeOnIp: l.activeOnIp || 1,
        scheme: l.scheme || 'http',
        ipGroupKey: l.ipGroupKey || 'auto',
        isCustomIp: Boolean(l.isCustomIp || (l.ipGroupKey && String(l.ipGroupKey).startsWith('custom:'))),
        tunnelPort: tunnel?.port || null,
        proxyRxBytes: pTraffic.proxyRxBytes || 0,
        proxyTxBytes: pTraffic.proxyTxBytes || 0,
        proxyTotalBytes: (pTraffic.proxyRxBytes || 0) + (pTraffic.proxyTxBytes || 0),
        meritTotal: pBill?.totalMerit || 0,
        meritToday: pBill?.todayMerit || 0,
        tunnelHealth: thClean,
        degraded: isDegraded,
        subnetQuarantined: Boolean(centralMeta.subnetQuarantined),
        quarantinedUntilMs: centralMeta.quarantinedUntilMs || 0,
        quarantineReason: centralMeta.quarantineReason || null
      };
    });

    const assignments = allProfiles.map(p => {
      const lease = activeLeases.get(p.id) || null;
      const tunnel = tunnels.get(p.id) || null;
      const pTraffic = trafficState.byProfile[p.id] || { proxyRxBytes: 0, proxyTxBytes: 0 };
      const pBill = billing.byProfile?.[p.id] || null;
      return {
        profileId: p.id,
        profileName: p.name,
        running: openSet.has(p.id) || Boolean(lease?.assigned && tunnel),
        assigned: Boolean(pub.enabled && lease?.assigned),
        ip: pub.enabled && lease?.assigned ? lease.ip : null,
        proxyHost: pub.enabled && lease?.assigned ? lease.proxyHost : null,
        proxyPort: pub.enabled && lease?.assigned ? lease.proxyPort : null,
        slotNo: pub.enabled && lease?.assigned ? lease.slotNo : null,
        slotIndex: pub.enabled && lease?.assigned ? lease.slotNo : null,
        maxScreens: pub.enabled && lease?.assigned ? (lease.maxScreens || maxPerIp) : maxPerIp,
        maxScreensPerIp: pub.enabled && lease?.assigned ? (lease.maxScreens || maxPerIp) : maxPerIp,
        activeOnIp: pub.enabled && lease?.assigned ? (lease.activeOnIp || 1) : 0,
        scheme: lease?.scheme || 'http',
        tunnelPort: tunnel?.port || null,
        proxyRxBytes: pTraffic.proxyRxBytes || 0,
        proxyTxBytes: pTraffic.proxyTxBytes || 0,
        proxyTotalBytes: (pTraffic.proxyRxBytes || 0) + (pTraffic.proxyTxBytes || 0),
        meritTotal: pBill?.totalMerit || 0,
        meritToday: pBill?.todayMerit || 0,
        isBanned: Boolean(p.isBanned),
        banReason: p.banReason || null
      };
    });

    const traffic = getTrafficStats();
    const effectiveFreeIps = remoteSummary && Number.isFinite(Number(remoteSummary.freeIps))
      ? Math.floor(Number(remoteSummary.freeIps))
      : (pub.mode === 'owner-queue' ? lastRemoteFreeIps : computeLocalFreeIpCount(enabledPool));

    return {
      success: true,
      settings: {
        ...pub,
        poolCount: totalIps,
        totalPoolCount: proxies.length,
        blockedCount: blockedProxies.size,
        freeIps: effectiveFreeIps,
        totalSlots: totalCapacity,
        activeLeaseCount: activeCount,
        freeSlots: Math.max(0, totalCapacity - activeCount)
      },
      pool: {
        totalIps,
        freeIps: effectiveFreeIps,
        totalPoolCount: proxies.length,
        blockedCount: blockedProxies.size,
        maxScreensPerIp: maxPerIp,
        totalCapacity,
        activeLeases: activeCount,
        availableSlots: Math.max(0, totalCapacity - activeCount),
        rawText,
        items: proxies.map(p => ({
          proxyId: p.proxyId,
          ip: p.labelIp,
          host: p.host,
          port: p.port,
          scheme: p.scheme,
          hasAuth: Boolean(p.user || p.pass),
          maxScreens: p.maxScreens || maxPerIp,
          blocked: Boolean(p.blocked),
          blockInfo: p.blockInfo || null
        }))
      },
      blockedProxies: getBlockedProxies(),
      billing,
      leases,
      assignments,
      traffic,
      assetCache: traffic.assetCache,
      surchargeConfig: getSurchargeConfig(),
      customGroupLeases: getCustomGroupLeases(),
      daemonVersion: lastDaemonVersion || EXPECTED_DAEMON_VERSION,
      healthSummary: getCentralHealthSummary(),
      autoRecovery: getAutoRecoveryHistory()
    };
  }

  async function rotateIp(opts = {}) {
    const settings = loadSettings();
    if (!settings.enabled) {
      return {
        success: false,
        code: 'PROXY_DISABLED',
        error: 'กรุณาเปิดใช้งานระบบ Proxy IP (ปุ่ม 🛡️ ตั้งค่า Proxy IP) ก่อนกด Re-IP'
      };
    }

    const scope = opts.scope === 'custom_group'
      ? 'custom_group'
      : (opts.scope === 'single_screen'
        ? 'single_screen'
        : (opts.scope === 'all' ? 'all' : 'auto_block'));
    const maxPerIp = settings.maxScreensPerIp || DEFAULT_MAX_SCREENS_PER_IP;
    const { customIpGroups, profileGroupMap } = readCustomIpGroupsState();
    overlayHomeCustomGroupLeases(customIpGroups);
    const proxyCustomIpGroups = customIpGroups.filter(g => !g.useHomeIp);
    const allProfiles = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
    const validProfileIds = allProfiles
      .map(p => p && p.id)
      .filter(pid => pid && !profileGroupMap.get(pid)?.useHomeIp);

    const singleProfileId = String(
      opts.profileId ||
      (Array.isArray(opts.profileIds) && opts.profileIds.length > 0 ? opts.profileIds[0] : '') ||
      ''
    ).trim();
    const allGroupMembersStuck = opts.allGroupMembersStuck === true;
    const avoidSubnets = Array.isArray(opts.avoidSubnets)
      ? Array.from(new Set(opts.avoidSubnets.map(s => String(s || '').trim()).filter(Boolean)))
      : [];

    let customGroupId = String(opts.customGroupId || opts.ipGroupId || '').trim();
    if (scope === 'custom_group') {
      if (!customGroupId) {
        return { success: false, code: 'INVALID_CUSTOM_GROUP_ID', error: 'ไม่พบรหัสวง IP พิเศษที่ต้องการเปลี่ยน IP' };
      }
      const targetCg = customIpGroups.find(g => g.id === customGroupId);
      if (targetCg && targetCg.useHomeIp) {
        return { success: false, code: 'HOME_IP_GROUP', error: 'วงนี้ตั้งค่าเป็นโหมดใช้ IP บ้าน (ไม่ได้ใช้ Proxy IP)' };
      }
    }

    if (scope === 'single_screen') {
      if (!singleProfileId) {
        return { success: false, code: 'INVALID_PROFILE_ID', error: 'ไม่พบรหัสจอที่ต้องการสลับ IP' };
      }
      const cm = profileGroupMap.get(singleProfileId);
      const curLease = activeLeases.get(singleProfileId) || null;
      if ((cm && cm.useHomeIp) || curLease?.useHomeIp || curLease?.directHomeIp) {
        return { success: false, code: 'HOME_IP_GROUP', error: 'จอนี้อยู่ในโหมดใช้ IP บ้าน (ไม่ได้ใช้ Proxy IP)' };
      }
      const isCustom = Boolean(cm || curLease?.isCustomIp || (curLease?.ipGroupKey && String(curLease.ipGroupKey).startsWith('custom:')));
      if (isCustom) {
        if (!customGroupId) {
          customGroupId = cm?.ipGroupId || String(curLease?.ipGroupKey || '').replace(/^custom:/, '');
        }
        if (!allGroupMembersStuck) {
          return {
            success: false,
            code: 'CUSTOM_GROUP_PROTECTED',
            customGroupProtected: true,
            error: 'จออยู่ในกลุ่ม Custom IP และยังมีจออื่นในกลุ่มทำงานปกติ — ไม่แยกกลุ่มอัตโนมัติ'
          };
        }
      }
    }

    const ipIndex = Number.isFinite(Number(opts.ipIndex)) && Number(opts.ipIndex) > 0 ? Math.floor(Number(opts.ipIndex)) : null;
    const scopeKey = scope === 'custom_group'
      ? `custom:${customGroupId}`
      : (scope === 'single_screen'
        ? (customGroupId ? `custom:${customGroupId}` : `single:${singleProfileId}`)
        : (scope === 'all' ? 'all' : `auto:${ipIndex || 1}`));
    const { avoidProxyIds, avoidIps } = getAvoidRotatedFilters(scopeKey);

    let currentProxyId = String(opts.currentProxyId || '').trim();
    let currentIp = String(opts.currentIp || '').trim();
    if (scope === 'custom_group') {
      const existingCl = customGroupLeasesMap.get(customGroupId);
      if (!currentProxyId && existingCl?.proxyId) currentProxyId = String(existingCl.proxyId);
      if (!currentIp && existingCl?.ip) currentIp = String(existingCl.ip);
    } else if (scope === 'single_screen') {
      const l = activeLeases.get(singleProfileId);
      if (l && l.assigned && !l.useHomeIp) {
        if (!currentProxyId && l.proxyId) currentProxyId = String(l.proxyId);
        if (!currentIp && (l.ip || l.proxyHost)) currentIp = String(l.ip || l.proxyHost);
      }
    } else if (scope === 'auto_block' && Array.isArray(opts.profileIds)) {
      for (const pid of opts.profileIds) {
        const l = activeLeases.get(pid);
        if (l && l.assigned && !l.useHomeIp) {
          if (!currentProxyId && l.proxyId) currentProxyId = String(l.proxyId);
          if (!currentIp && l.ip) currentIp = String(l.ip);
          if (currentProxyId && currentIp) break;
        }
      }
    }

    // ---------------------------------------------------------
    // MODE A: OWNER-QUEUE (Central Server Pool)
    // ---------------------------------------------------------
    if (settings.mode === 'owner-queue' && typeof solver?.serviceRequest === 'function') {
      const hasAnyActiveProxyLease = Array.from(activeLeases.values()).some(l => l && l.assigned && !l.useHomeIp);
      if (scope === 'all' && !hasAnyActiveProxyLease && proxyCustomIpGroups.length === 0) {
        for (const [pid, pxId] of stickyHistory.entries()) {
          recordRotatedProxy('global', pxId, '');
          stickyHistory.delete(pid);
        }
        saveStickyHistory();
        await reserveCustomIpGroupsNow().catch(() => {});
        return {
          success: true,
          rotated: [],
          changedProfileIds: [],
          clearedStickyOnly: true,
          freeIpsRemaining: lastRemoteFreeIps,
          customGroupLeases: getCustomGroupLeases(),
          surchargeConfig: getSurchargeConfig(),
          message: 'ล้างค่าจำ IP เดิมของทุกวงเรียบร้อย — เมื่อเปิดจอระบบจะดึง IP ว่างชุดใหม่ให้อัตโนมัติ'
        };
      }

      try {
        const excludedFilters = getExcludedProxyFilters();
        const reqProfileIds = Array.isArray(opts.profileIds) && opts.profileIds.length > 0
          ? opts.profileIds
          : (scope === 'single_screen' && singleProfileId ? [singleProfileId] : []);
        const res = await solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-rotate', {
          machineId: getMachineId(),
          maxScreensPerIp: maxPerIp,
          customIpGroups: proxyCustomIpGroups,
          validProfileIds: validProfileIds.length > 0 ? validProfileIds : undefined,
          scope,
          ...(scope === 'single_screen' && singleProfileId ? { profileId: singleProfileId } : {}),
          ...(avoidSubnets.length > 0 ? { avoidSubnets } : {}),
          ...(allGroupMembersStuck ? { allGroupMembersStuck: true } : {}),
          ...(ipIndex ? { ipIndex } : {}),
          ...(reqProfileIds.length > 0 ? { profileIds: reqProfileIds } : {}),
          ...(customGroupId ? { customGroupId } : {}),
          ...(currentProxyId ? { currentProxyId } : {}),
          ...(currentIp ? { currentIp } : {}),
          ...(Array.isArray(opts.autoBlocks) && opts.autoBlocks.length > 0 ? { autoBlocks: opts.autoBlocks } : {}),
          ...(avoidProxyIds.length > 0 ? { avoidProxyIds } : {}),
          ...(avoidIps.length > 0 ? { avoidIps } : {}),
          ...excludedFilters
        });

        if (res && typeof res === 'object') ingestServerCustomMeta(res);
        if (!res || !res.success) {
          return {
            success: false,
            code: res?.code || 'ROTATE_FAILED',
            ...(res?.code === 'CUSTOM_GROUP_PROTECTED' ? { customGroupProtected: true } : {}),
            error: res?.error || 'ไม่สามารถเปลี่ยนเป็น IP ใหม่ได้ในขณะนี้',
            freeIpsRemaining: res?.freeIpsRemaining ?? lastRemoteFreeIps
          };
        }

        const rotatedList = Array.isArray(res.rotated) ? res.rotated : [];
        for (const r of rotatedList) {
          const itemScope = r.scope === 'custom_group'
            ? `custom:${r.customGroupId}`
            : (r.scope === 'single_screen' ? `single:${r.profileId || singleProfileId}` : `auto:${r.ipIndex || ipIndex || 1}`);
          if (r.oldProxyId || r.oldIp) {
            recordRotatedProxy(itemScope, r.oldProxyId, r.oldIp);
            recordRotatedProxy('global', r.oldProxyId, r.oldIp);
          }
        }
        if (rotatedList.length === 0 && scope === 'single_screen' && (res.previousProxyId || res.previousIp || currentProxyId || currentIp)) {
          recordRotatedProxy(scopeKey, res.previousProxyId || currentProxyId, res.previousIp || currentIp);
          recordRotatedProxy('global', res.previousProxyId || currentProxyId, res.previousIp || currentIp);
        }

        const changedProfileIds = [];
        const incomingLeases = Array.isArray(res.leases)
          ? res.leases
          : (res.lease && typeof res.lease === 'object' ? [res.lease] : []);
        for (const l of incomingLeases) {
          if (!l || !l.assigned || isProxyBlocked(l)) continue;
          const cm = profileGroupMap.get(l.profileId);
          if (cm && cm.useHomeIp) continue;
          const prev = activeLeases.get(l.profileId);
          const effGroupKey = cm ? cm.ipGroupKey : (l.ipGroupKey || 'auto');
          const isCustomIp = Boolean(cm || (effGroupKey && String(effGroupKey).startsWith('custom:')));
          const changed = !prev || prev.useHomeIp || prev.proxyId !== l.proxyId || prev.ip !== l.ip;
          const nextLease = {
            ...prev,
            ...l,
            useHomeIp: false,
            directHomeIp: false,
            ipMode: 'proxy',
            ipGroupKey: effGroupKey,
            isCustomIp,
            groupCap: cm ? cm.groupCap : (l.maxScreens || maxPerIp),
            source: 'owner-queue',
            renewedAt: now()
          };
          activeLeases.set(l.profileId, nextLease);
          stickyHistory.set(l.profileId, l.proxyId);
          if (changed) {
            changedProfileIds.push(l.profileId);
            clearProfileHealthOnProxyChange(l.profileId, nextLease);
          }
        }

        saveStickyHistory();
        await syncDaemonState().catch(() => {});
        for (const pid of changedProfileIds) {
          resetProfileSockets(pid);
        }

        return {
          success: true,
          scope,
          rotatedCount: res.rotatedCount ?? (rotatedList.length || changedProfileIds.length),
          previousProxyId: res.previousProxyId || currentProxyId || null,
          previousIp: res.previousIp || currentIp || null,
          lease: (scope === 'single_screen' && singleProfileId) ? (activeLeases.get(singleProfileId) || res.lease || null) : (res.lease || null),
          leases: incomingLeases,
          rotated: rotatedList,
          changedProfileIds,
          freeIpsRemaining: res.freeIpsRemaining ?? lastRemoteFreeIps,
          customGroupLeases: getCustomGroupLeases(),
          surchargeConfig: getSurchargeConfig()
        };
      } catch (e) {
        return {
          success: false,
          code: e?.code || 'OWNER_QUEUE_UNAVAILABLE',
          error: e?.message || 'ติดต่อเซิร์ฟเวอร์คิว Proxy ไม่ได้ชั่วคราว'
        };
      }
    }

    // ---------------------------------------------------------
    // MODE B: LOCAL-POOL (Machine Local Proxy Pool)
    // ---------------------------------------------------------
    const { proxies } = loadPool();
    const enabledPool = proxies.filter(p => p.enabled !== false && !isProxyBlocked(p));
    const poolMap = new Map(enabledPool.map(p => [p.proxyId, p]));
    syncLocalCustomGroupReservations(enabledPool, poolMap, customIpGroups);

    const occupiedIds = new Set();
    const usedSlotsByProxy = new Map();
    for (const l of activeLeases.values()) {
      if (l && l.assigned && !l.useHomeIp && l.proxyId) {
        occupiedIds.add(l.proxyId);
        if (!usedSlotsByProxy.has(l.proxyId)) usedSlotsByProxy.set(l.proxyId, new Set());
        usedSlotsByProxy.get(l.proxyId).add(Number(l.slotNo) || 1);
      }
    }
    for (const cl of customGroupLeasesMap.values()) {
      if (cl && cl.assigned && !cl.useHomeIp && cl.proxyId) occupiedIds.add(cl.proxyId);
    }
    const cleanFreePool = enabledPool.filter(p => !occupiedIds.has(p.proxyId) && !isProxyOnJailCooldown(p));
    if (cleanFreePool.length === 0 && scope !== 'single_screen') {
      return {
        success: false,
        code: enabledPool.length === 0 ? 'IP_POOL_EMPTY' : 'NO_FREE_IP_AVAILABLE',
        error: enabledPool.length === 0
          ? 'ยังไม่ได้ใส่รายการ Proxy IP ในคิว'
          : 'ขณะนี้ไม่มี IP ว่างอื่นในคิว Proxy ให้เปลี่ยนใหม่ — ระบบคง IP เดิมไว้ให้เพื่อไม่ให้จอหลุด',
        freeIpsRemaining: 0
      };
    }

    const avoidIdSet = new Set(avoidProxyIds);
    const avoidIpLowerSet = new Set(avoidIps);
    const avoidSubnetSet = new Set(avoidSubnets);
    const curSub = getIpv4Subnet24(currentIp) || (currentProxyId && poolMap.get(currentProxyId) ? getIpv4Subnet24(poolMap.get(currentProxyId).host) : null);
    if (scope === 'single_screen' && curSub) avoidSubnetSet.add(curSub);

    const claimedLocalIds = new Set();
    const pickLocalFree = (curId, curIpRaw) => {
      const curIpLower = String(curIpRaw || '').trim().toLowerCase();
      let cand = cleanFreePool.find(p =>
        !claimedLocalIds.has(p.proxyId) &&
        p.proxyId !== curId &&
        (!curIpLower || String(p.labelIp || '').toLowerCase() !== curIpLower) &&
        !avoidIdSet.has(p.proxyId) &&
        !avoidIpLowerSet.has(String(p.labelIp || '').toLowerCase())
      );
      if (!cand) {
        cand = cleanFreePool.find(p =>
          !claimedLocalIds.has(p.proxyId) &&
          p.proxyId !== curId &&
          (!curIpLower || String(p.labelIp || '').toLowerCase() !== curIpLower)
        ) || null;
      }
      if (cand) claimedLocalIds.add(cand.proxyId);
      return cand || null;
    };

    const pickLocalForSingleScreen = (curId, curIpRaw) => {
      const curIpLower = String(curIpRaw || '').trim().toLowerCase();
      const nonCustomPool = enabledPool.filter(p => {
        if (p.proxyId === curId) return false;
        if (isProxyOnJailCooldown(p)) return false;
        // Do not pile onto an IP reserved exclusively for a custom group
        for (const cl of customGroupLeasesMap.values()) {
          if (cl && !cl.useHomeIp && cl.proxyId === p.proxyId) return false;
        }
        return true;
      });
      const isDistinctIp = p => !curIpLower || String(p.labelIp || '').toLowerCase() !== curIpLower;
      const isFree = p => !occupiedIds.has(p.proxyId);
      const isUnderCap = p => (usedSlotsByProxy.get(p.proxyId)?.size || 0) < (p.maxScreens || maxPerIp);
      const isNotAvoidedSubnet = p => {
        const sub = getIpv4Subnet24(p.labelIp || p.host);
        return !sub || !avoidSubnetSet.has(sub);
      };
      const isNotAvoidedId = p => !avoidIdSet.has(p.proxyId) && !avoidIpLowerSet.has(String(p.labelIp || '').toLowerCase());

      // Priority:
      // 1. Distinct IP + Free + outside avoidSubnets/avoidIds
      // 2. Distinct IP + Free + outside avoidSubnets
      // 3. Distinct IP + Under-cap + outside avoidSubnets/avoidIds
      // 4. Distinct IP + Under-cap + outside avoidSubnets
      // 5. Distinct IP + Free any subnet
      // 6. Distinct IP + Under-cap any subnet
      // 7. Fallback to any other proxyId (e.g. different port on same gateway)
      return (
        nonCustomPool.find(p => isDistinctIp(p) && isFree(p) && isNotAvoidedSubnet(p) && isNotAvoidedId(p)) ||
        nonCustomPool.find(p => isDistinctIp(p) && isFree(p) && isNotAvoidedSubnet(p)) ||
        nonCustomPool.find(p => isDistinctIp(p) && isUnderCap(p) && isNotAvoidedSubnet(p) && isNotAvoidedId(p)) ||
        nonCustomPool.find(p => isDistinctIp(p) && isUnderCap(p) && isNotAvoidedSubnet(p)) ||
        nonCustomPool.find(p => isDistinctIp(p) && isFree(p)) ||
        nonCustomPool.find(p => isDistinctIp(p) && isUnderCap(p)) ||
        nonCustomPool.find(p => isFree(p) && isNotAvoidedId(p)) ||
        nonCustomPool.find(p => isFree(p)) ||
        nonCustomPool.find(p => isUnderCap(p)) ||
        null
      );
    };

    const rotated = [];
    const changedProfileIds = [];
    const savedCustomRes = readJson(localCustomGroupsFile, { reservations: {} });
    const nextCustomRes = (savedCustomRes && savedCustomRes.reservations && typeof savedCustomRes.reservations === 'object')
      ? { ...savedCustomRes.reservations }
      : {};
    let customResDirty = false;

    const rotateLocalCustom = (cid, hintId = '', hintIp = '') => {
      const cg = customIpGroups.find(g => g.id === cid);
      if (!cg || cg.useHomeIp) return null;
      const curCl = customGroupLeasesMap.get(cid);
      const oldId = curCl?.proxyId || nextCustomRes[cid] || hintId || '';
      const oldIp = curCl?.ip || (oldId && poolMap.get(oldId)?.labelIp) || hintIp || '';
      const cand = pickLocalFree(oldId, oldIp);
      if (!cand) return null;
      nextCustomRes[cid] = cand.proxyId;
      customResDirty = true;
      const memberPids = Array.isArray(cg.profileIds) ? cg.profileIds : [];
      const cap = Math.max(1, memberPids.length);
      memberPids.forEach((pid, idx) => {
        if (!activeLeases.has(pid)) return;
        activeLeases.set(pid, {
          assigned: true,
          profileId: pid,
          proxyId: cand.proxyId,
          ip: cand.labelIp,
          scheme: cand.scheme,
          proxyHost: cand.host,
          proxyPort: cand.port,
          proxyUser: cand.user,
          proxyPass: cand.pass,
          slotNo: idx + 1,
          maxScreens: cap,
          groupCap: cap,
          activeOnIp: memberPids.filter(x => activeLeases.has(x)).length || 1,
          ipGroupKey: `custom:${cid}`,
          isCustomIp: true,
          source: 'local-pool',
          expiresAt: now() + LEASE_TTL_MS
        });
        stickyHistory.set(pid, cand.proxyId);
        changedProfileIds.push(pid);
      });
      if (oldId || oldIp) {
        recordRotatedProxy(`custom:${cid}`, oldId, oldIp);
        recordRotatedProxy('global', oldId, oldIp);
      }
      return {
        scope: 'custom_group',
        customGroupId: cid,
        ipGroupKey: `custom:${cid}`,
        oldProxyId: oldId || null,
        oldIp: oldIp || null,
        newProxyId: cand.proxyId,
        newIp: cand.labelIp,
        profileIds: [...memberPids]
      };
    };

    const rotateLocalAuto = (reqPids, blockIdx = null, hintId = '', hintIp = '') => {
      const cleanPids = (Array.isArray(reqPids) ? reqPids : [])
        .map(x => String(x || '').trim())
        .filter(pid => pid && !profileGroupMap.has(pid));
      if (cleanPids.length === 0) return null;
      let oldId = hintId || '';
      for (const pid of cleanPids) {
        const l = activeLeases.get(pid);
        if (l && l.assigned && !l.useHomeIp && l.proxyId) {
          oldId = l.proxyId;
          break;
        }
      }
      const oldIp = (oldId && poolMap.get(oldId)?.labelIp) || hintIp || '';
      const cand = pickLocalFree(oldId, oldIp);
      if (!cand) return null;

      const targetPids = cleanPids.slice(0, maxPerIp);
      targetPids.forEach((pid, idx) => {
        activeLeases.set(pid, {
          assigned: true,
          profileId: pid,
          proxyId: cand.proxyId,
          ip: cand.labelIp,
          scheme: cand.scheme,
          proxyHost: cand.host,
          proxyPort: cand.port,
          proxyUser: cand.user,
          proxyPass: cand.pass,
          slotNo: idx + 1,
          maxScreens: maxPerIp,
          activeOnIp: targetPids.length,
          ipGroupKey: 'auto',
          isCustomIp: false,
          source: 'local-pool',
          expiresAt: now() + LEASE_TTL_MS
        });
        stickyHistory.set(pid, cand.proxyId);
        rotatedStickyOverrides.add(pid);
        changedProfileIds.push(pid);
      });
      if (oldId || oldIp) {
        recordRotatedProxy(`auto:${blockIdx || 1}`, oldId, oldIp);
        recordRotatedProxy('global', oldId, oldIp);
      }
      return {
        scope: 'auto_block',
        ipIndex: blockIdx,
        oldProxyId: oldId || null,
        oldIp: oldIp || null,
        newProxyId: cand.proxyId,
        newIp: cand.labelIp,
        profileIds: targetPids
      };
    };

    const rotateLocalSingleScreen = (pid, hintId = '', hintIp = '') => {
      const prev = activeLeases.get(pid) || null;
      const oldId = prev?.proxyId || hintId || '';
      const oldIp = prev?.ip || (oldId && poolMap.get(oldId)?.labelIp) || hintIp || '';
      const cand = pickLocalForSingleScreen(oldId, oldIp);
      if (!cand) return null;
      const usedSet = usedSlotsByProxy.get(cand.proxyId) || new Set();
      let chosenSlot = 1;
      const cap = cand.maxScreens || maxPerIp;
      for (let s = 1; s <= cap; s++) {
        if (!usedSet.has(s)) { chosenSlot = s; break; }
      }
      usedSet.add(chosenSlot);
      usedSlotsByProxy.set(cand.proxyId, usedSet);
      const nextLease = {
        assigned: true,
        profileId: pid,
        proxyId: cand.proxyId,
        ip: cand.labelIp,
        scheme: cand.scheme,
        proxyHost: cand.host,
        proxyPort: cand.port,
        proxyUser: cand.user,
        proxyPass: cand.pass,
        slotNo: chosenSlot,
        maxScreens: cap,
        activeOnIp: usedSet.size,
        ipGroupKey: 'auto',
        isCustomIp: false,
        source: 'local-pool',
        expiresAt: now() + LEASE_TTL_MS
      };
      activeLeases.set(pid, nextLease);
      stickyHistory.set(pid, cand.proxyId);
      rotatedStickyOverrides.add(pid);
      changedProfileIds.push(pid);
      clearProfileHealthOnProxyChange(pid, nextLease);
      if (oldId || oldIp) {
        recordRotatedProxy(`single:${pid}`, oldId, oldIp);
        recordRotatedProxy('global', oldId, oldIp);
      }
      return {
        scope: 'single_screen',
        profileId: pid,
        oldProxyId: oldId || null,
        oldIp: oldIp || null,
        newProxyId: cand.proxyId,
        newIp: cand.labelIp,
        profileIds: [pid]
      };
    };

    if (scope === 'custom_group') {
      const r = rotateLocalCustom(customGroupId, currentProxyId, currentIp);
      if (!r) {
        return {
          success: false,
          code: 'NO_FREE_IP_AVAILABLE',
          error: 'ขณะนี้ไม่มี IP ว่างอื่นในคิว Proxy ให้เปลี่ยนใหม่ — ระบบคง IP เดิมไว้ให้เพื่อไม่ให้จอหลุด',
          freeIpsRemaining: 0
        };
      }
      rotated.push(r);
    } else if (scope === 'single_screen') {
      if (customGroupId && allGroupMembersStuck) {
        const r = rotateLocalCustom(customGroupId, currentProxyId, currentIp);
        if (!r) {
          return {
            success: false,
            code: 'NO_FREE_IP_AVAILABLE',
            error: 'ขณะนี้ไม่มี IP ว่างอื่นในคิว Proxy ให้เปลี่ยนใหม่ — ระบบคง IP เดิมไว้ให้เพื่อไม่ให้จอหลุด',
            freeIpsRemaining: 0
          };
        }
        rotated.push(r);
      } else {
        const r = rotateLocalSingleScreen(singleProfileId, currentProxyId, currentIp);
        if (!r) {
          return {
            success: false,
            code: 'NO_FREE_IP_AVAILABLE',
            error: 'ขณะนี้ไม่มี IP ว่างอื่นในคิว Proxy ให้เปลี่ยนใหม่ — ระบบคง IP เดิมไว้ให้เพื่อไม่ให้จอหลุด',
            freeIpsRemaining: 0
          };
        }
        rotated.push(r);
      }
    } else if (scope === 'auto_block') {
      const r = rotateLocalAuto(opts.profileIds, ipIndex, currentProxyId, currentIp);
      if (!r) {
        return {
          success: false,
          code: 'NO_FREE_IP_AVAILABLE',
          error: 'ขณะนี้ไม่มี IP ว่างอื่นในคิว Proxy ให้เปลี่ยนใหม่ — ระบบคง IP เดิมไว้ให้เพื่อไม่ให้จอหลุด',
          freeIpsRemaining: 0
        };
      }
      rotated.push(r);
    } else {
      for (const cg of proxyCustomIpGroups) {
        const r = rotateLocalCustom(cg.id);
        if (r) rotated.push(r);
      }
      const autoByProxy = new Map();
      for (const [pid, l] of activeLeases.entries()) {
        if (l && l.assigned && !l.useHomeIp && !l.isCustomIp && l.proxyId) {
          if (!autoByProxy.has(l.proxyId)) autoByProxy.set(l.proxyId, []);
          autoByProxy.get(l.proxyId).push(pid);
        }
      }
      let idxCounter = 1;
      for (const [pxId, pids] of autoByProxy.entries()) {
        const r = rotateLocalAuto(pids, idxCounter++, pxId, poolMap.get(pxId)?.labelIp || '');
        if (r) rotated.push(r);
      }
      if (rotated.length === 0) {
        return {
          success: false,
          code: 'NO_ACTIVE_IP_RINGS',
          error: 'ยังไม่มีวง IP ที่กำลังใช้งานอยู่ (กดปุ่ม 🔄 Re-IP ที่การ์ด IP รายวงได้ทันที)',
          freeIpsRemaining: cleanFreePool.length
        };
      }
    }

    if (customResDirty) {
      try { writeJson(localCustomGroupsFile, { reservations: nextCustomRes, updatedAt: now() }); } catch (_) {}
      syncLocalCustomGroupReservations(enabledPool, poolMap, customIpGroups);
    }
    saveStickyHistory();
    await syncDaemonState().catch(() => {});
    for (const pid of changedProfileIds) {
      clearProfileHealthOnProxyChange(pid, activeLeases.get(pid) || null);
      resetProfileSockets(pid);
    }

    return {
      success: true,
      scope,
      rotatedCount: rotated.length,
      previousProxyId: currentProxyId || null,
      previousIp: currentIp || null,
      lease: (scope === 'single_screen' && singleProfileId) ? (activeLeases.get(singleProfileId) || null) : null,
      leases: changedProfileIds.map(pid => activeLeases.get(pid)).filter(Boolean),
      rotated,
      changedProfileIds,
      freeIpsRemaining: computeLocalFreeIpCount(enabledPool),
      customGroupLeases: getCustomGroupLeases(),
      surchargeConfig: getSurchargeConfig()
    };
  }

  async function reserveCustomIpGroupsNow() {
    const settings = loadSettings();
    const { customIpGroups, profileGroupMap } = readCustomIpGroupsState();
    const validGroupSet = new Set(customIpGroups.map(g => g.id));
    for (const key of Array.from(customGroupLeasesMap.keys())) {
      if (!validGroupSet.has(key)) customGroupLeasesMap.delete(key);
    }
    overlayHomeCustomGroupLeases(customIpGroups);
    const proxyCustomIpGroups = customIpGroups.filter(g => !g.useHomeIp);
    const allProfiles = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
    const validProfileIds = allProfiles
      .map(p => p && p.id)
      .filter(pid => pid && !profileGroupMap.get(pid)?.useHomeIp);

    if (settings.mode === 'owner-queue' && typeof solver?.serviceRequest === 'function') {
      try {
        const excludedFilters = getExcludedProxyFilters();
        const r = await solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-status', {
          machineId: getMachineId(),
          maxScreensPerIp: settings.maxScreensPerIp,
          customIpGroups: proxyCustomIpGroups,
          validProfileIds: validProfileIds.length > 0 ? validProfileIds : undefined,
          ...excludedFilters
        });
        if (r?.success) {
          ingestServerCustomMeta(r);
          return {
            customGroupLeases: getCustomGroupLeases(),
            surchargeConfig: getSurchargeConfig()
          };
        }
      } catch (_) {}
    }

    const { proxies } = loadPool();
    const enabledPool = proxies.filter(p => p.enabled !== false && !isProxyBlocked(p));
    syncLocalCustomGroupReservations(enabledPool, new Map(enabledPool.map(p => [p.proxyId, p])), customIpGroups);
    return {
      customGroupLeases: getCustomGroupLeases(),
      surchargeConfig: getSurchargeConfig()
    };
  }

  async function getQueueStatus(opts = {}) {
    const openIds = Array.isArray(opts.openProfileIds) ? opts.openProfileIds : [];
    return getStatus(openIds);
  }

  function getProfileLeaseSnapshot(profileId) {
    const settings = loadSettings();
    const l = activeLeases.get(profileId);
    if (!l || !l.assigned) return { active: false };
    if (!settings.enabled && !l.signupOnly) return { active: false };
    const maxS = l.maxScreens || settings.maxScreensPerIp || DEFAULT_MAX_SCREENS_PER_IP;
    const pTraffic = trafficState.byProfile[profileId] || { proxyRxBytes: 0, proxyTxBytes: 0 };
    const th = lastDaemonHealthByProfile.get(profileId) || null;
    const centralMeta = isProxyInCentralSummary(l);
    const consecutiveErrors = Number(th?.consecutiveErrors || 0);
    const recentFails = Number(th?.recentFails || 0);
    const degraded = Boolean(centralMeta.degraded || consecutiveErrors >= 2 || recentFails >= 3);
    return {
      active: true,
      signupOnly: Boolean(l.signupOnly),
      tempMarketSwap: Boolean(l.tempMarketSwap),
      proxyId: l.proxyId || null,
      ip: l.ip,
      proxyHost: l.proxyHost,
      proxyPort: l.proxyPort,
      subnet24: (!l.useHomeIp && !l.directHomeIp) ? (getIpv4Subnet24(l.ip || l.proxyHost || '') || null) : null,
      slotNo: l.slotNo,
      slotIndex: l.slotNo,
      maxScreens: maxS,
      maxScreensPerIp: maxS,
      activeOnIp: l.activeOnIp || 1,
      scheme: l.scheme || 'http',
      ipGroupKey: l.ipGroupKey || 'auto',
      useHomeIp: Boolean(l.useHomeIp || l.directHomeIp),
      directHomeIp: Boolean(l.directHomeIp || l.useHomeIp),
      isCustomIp: Boolean(l.isCustomIp || (l.ipGroupKey && String(l.ipGroupKey).startsWith('custom:'))),
      proxyTotalBytes: (pTraffic.proxyRxBytes || 0) + (pTraffic.proxyTxBytes || 0),
      degraded,
      subnetQuarantined: Boolean(centralMeta.subnetQuarantined),
      consecutiveErrors,
      lastError: th?.lastError || null,
      lastAutoRecoverAt: lastAutoRecoverAtByProfile.get(profileId) || 0
    };
  }

  function dispose() {
    for (const [pid, bak] of tempMarketSwapBackups.entries()) {
      tempMarketSwapBackups.delete(pid);
      const cur = activeLeases.get(pid);
      if (cur && cur.tempMarketSwap === true) {
        if (bak?.originalLease) activeLeases.set(pid, bak.originalLease);
        else activeLeases.delete(pid);
      }
      if (bak?.tempBrokerProfileId && typeof solver?.serviceRequest === 'function') {
        solver.serviceRequest('/v1/aetheria/pmheenc/proxy/screen-release', {
          machineId: getMachineId(),
          profileIds: [bak.tempBrokerProfileId]
        }).catch(() => {});
      }
    }
    if (daemonDrainTimer) { clearInterval(daemonDrainTimer); daemonDrainTimer = null; }
    if (healthReportTimer) { clearInterval(healthReportTimer); healthReportTimer = null; }
    for (const t of tunnels.values()) {
      for (const s of t.sockets) { try { s.destroy(); } catch (_) {} }
      try { t.server.close(); } catch (_) {}
    }
    tunnels.clear();
    if (assetCache && typeof assetCache.dispose === 'function') {
      assetCache.dispose();
    }
  }

  return {
    isEnabled: () => loadSettings().enabled,
    isAssetCacheEnabled: () => assetCache ? assetCache.isEnabled() : false,
    assetCache,
    getMachineHwid: () => currentMachineHwid,
    getMachineId,
    loadSettings,
    saveSettings,
    publicSettings,
    savePoolAndSettings,
    updateSettings: savePoolAndSettings,
    loadPool,
    savePool,
    setEnabled,
    acquireForProfile,
    acquireForSignupOnly,
    releaseSignupOnlyProxy,
    hasSignupOnlyLease,
    rotateProfileForSignup,
    acquireLeasesForProfiles,
    acquireTemporaryNetworkSwap,
    restoreTemporaryNetworkSwap,
    hasTemporaryNetworkSwap: (pid) => tempMarketSwapBackups.has(String(pid || '').trim()),
    rotateIp,
    releaseProfile,
    releaseAll,
    stopAllTunnels,
    ensureProfileTunnel,
    resetProfileSockets,
    setDirectChallengeProfile,
    isDirectChallengeProfile: (pid) => directChallengeProfiles.has(String(pid || '').trim()),
    probeProfileUpstream,
    verifyOrRepairProfileProxy,
    testConnection,
    testProxy,
    getStatus,
    getQueueStatus,
    getProfileLeaseSnapshot,
    getTunnelHealthSnapshot,
    getCentralHealthSummary,
    reportDegradedProxiesToCentral,
    recordAutoRecoveryEvent,
    getAutoRecoveryHistory,
    setCustomIpGroupsProvider,
    reserveCustomIpGroupsNow,
    getCustomGroupLeases,
    getSurchargeConfig,
    getTrafficStats,
    resetTrafficStats,
    getBillingStatus,
    updateBillingConfig,
    syncProxyBillingToServer,
    getBlockedProxies,
    markProxyJailCooldownForProfile,
    isProxyOnJailCooldown,
    blockProxyForProfile,
    blockProxyManual,
    unblockProxy,
    clearAllBlockedProxies,
    pruneBlockedFromPool,
    isProxyBlocked,
    dispose
  };
}

module.exports = {
  createScreenProxyManager,
  parseProxyPoolText,
  parseProxyPoolLines: parseProxyPoolText,
  isGameOrIpCheckHost,
  DEAD_NIGHTCAMP_CLOUDFRONT_HOSTS,
  DIRECT_STATIC_NIGHTCAMP_HOSTS,
  CORE_LIVE_HOSTS,
  isDeadCloudfrontHost,
  isCoreLiveHost,
  isChallengeVerificationHost,
  parseConnectAuthority,
  bridgeTunnelSockets,
  connectUpstream,
  normalizeTimeoutsMs,
  normalizeRetryDelaysMs,
  classifyUpstreamErrorCode,
  getIpv4Subnet24
};
