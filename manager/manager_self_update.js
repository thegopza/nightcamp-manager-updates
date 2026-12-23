// manager/manager_self_update.js — keep the Manager itself (manager/ folder) up to date.
//
// server.js runs as a thin supervisor (the process PelicanManager.exe started) plus a child that is
// the real server. Exiting the child with RESTART_EXIT_CODE makes the supervisor start it again, so
// server code can be refreshed without restarting PelicanManager.exe (which would also close every
// game window via its job object). Game clients are spawned detached and survive server restarts.
//
// Two modes:
//   release  (no .git next to manager/): compare every manager/ file with GitHub by git blob sha,
//            download changed files from the exact commit, back up the old ones, then restart.
//   git/dev  (running from a git checkout): never download over local work. Instead, notice when
//            local files differ from what this server loaded and restart once they're committed.
// Browsers pick up new web files by themselves (status exposes webBuild / serverStartedAt).

const http = require('http');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const { MANAGER_UPDATE_REPO, getMainHeadSha, apiGetJSON } = require('./github_check');
const RESTART_EXIT_CODE = 75;
const CHECK_MS = 10 * 60 * 1000;
const LOCAL_SCAN_MS = 30 * 1000;
// User data and runtime state are never overwritten
const EXCLUDE = /^(profiles|plans|presets|settings)(\.backup)?\.json$|^data\/|^sessions\//;

function getBuffer(url, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const mod = String(url || '').startsWith('http://') ? http : https;
    mod.get(url, { headers: { 'User-Agent': 'PmheeAether-Manager' }, timeout: 30000 }, res => {
      const code = res.statusCode || 0;
      if ([301, 302, 303, 307, 308].includes(code) && res.headers.location && redirectsLeft > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url).toString();
        return getBuffer(nextUrl, redirectsLeft - 1).then(resolve, reject);
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => code === 200 ? resolve(Buffer.concat(chunks)) : reject(new Error(`HTTP ${code}`)));
    }).on('error', reject).on('timeout', function () { this.destroy(new Error('timeout')); });
  });
}

function downloadToFile(url, destPath, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const mod = String(url || '').startsWith('http://') ? http : https;
    const req = mod.get(url, { headers: { 'User-Agent': 'PmheeAether-Manager' }, timeout: 60000 }, res => {
      const code = res.statusCode || 0;
      if ([301, 302, 303, 307, 308].includes(code) && res.headers.location && redirectsLeft > 0) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url).toString();
        return downloadToFile(nextUrl, destPath, redirectsLeft - 1).then(resolve, reject);
      }
      if (code !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${code}`));
      }
      const hash = crypto.createHash('sha256');
      let size = 0;
      const ws = fs.createWriteStream(destPath);
      const fail = err => {
        try { ws.destroy(); } catch (_) {}
        try { if (fs.existsSync(destPath)) fs.unlinkSync(destPath); } catch (_) {}
        reject(err);
      };
      res.on('data', chunk => {
        hash.update(chunk);
        size += chunk.length;
      });
      res.on('error', fail);
      ws.on('error', fail);
      ws.on('finish', () => {
        ws.close(() => resolve({ size, sha256: hash.digest('hex') }));
      });
      res.pipe(ws);
    });
    req.on('error', reject);
    req.on('timeout', function () { this.destroy(new Error('timeout')); });
  });
}

const blobSha = buf => crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');
const sha256Hex = buf => crypto.createHash('sha256').update(buf).digest('hex');
const isText = buf => !buf.includes(0);
// Git stores text with LF; checkouts may have CRLF. A file matches if either form hashes the same.
function fileMatches(buf, sha, sha256) {
  if (sha) {
    if (blobSha(buf) === sha) return true;
    if (isText(buf) && blobSha(Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')) === sha) return true;
  }
  if (sha256) {
    if (sha256Hex(buf) === sha256) return true;
    if (isText(buf) && sha256Hex(Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n'), 'utf8')) === sha256) return true;
  }
  return false;
}
const OWNER_API_ORIGIN = (process.env.PMHEE_OWNER_API_ORIGIN || 'https://api.noggunsshop.xyz').replace(/\/+$/, '');
const getOwnerApiOrigin = () => (process.env.PMHEE_OWNER_API_ORIGIN || OWNER_API_ORIGIN).replace(/\/+$/, '');
const isWebFile = rel => rel.startsWith('public/');

function compareSemver(a, b) {
  const ma = String(a || '').trim().match(/^v?(\d+)\.(\d+)\.(\d+)/i);
  const mb = String(b || '').trim().match(/^v?(\d+)\.(\d+)\.(\d+)/i);
  if (!ma || !mb) return null;
  for (let i = 1; i <= 3; i++) {
    const na = Number(ma[i]);
    const nb = Number(mb[i]);
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function isLoopbackRemoteAddress(addr) {
  const clean = String(addr || '').trim();
  return clean === '127.0.0.1' || clean === '::1' || clean === '::ffff:127.0.0.1';
}

function listFiles(dir, base = dir) {
  const out = [];
  if (!dir || !fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const rel = path.relative(base, full).split(path.sep).join('/');
    if (EXCLUDE.test(rel) || name === 'node_modules') continue;
    const st = fs.statSync(full);
    if (st.isDirectory()) out.push(...listFiles(full, base));
    else out.push(rel);
  }
  return out;
}

function createManagerSelfUpdater({ managerDir, dataDir, isBusy }) {
  const stateFile = path.join(dataDir, 'manager_update_state.json');
  const pendingMarker = path.join(dataDir, 'manager_update_pending.json');
  const failedFile = path.join(dataDir, 'manager_update_failed.json');
  const failedSha = () => {
    try {
      const parsed = JSON.parse(fs.readFileSync(failedFile, 'utf8'));
      if (parsed && (parsed.sha || parsed.sha256)) return String(parsed.sha || parsed.sha256);
    } catch (e) {}
    const rtFailed = global.__PMHEE_RUNTIME__ && global.__PMHEE_RUNTIME__.failedSha;
    return rtFailed ? String(rtFailed) : null;
  };
  let saved = { enabled: true };
  try { saved = Object.assign(saved, JSON.parse(fs.readFileSync(stateFile, 'utf8'))); } catch (e) {}

  const repoRoot = path.resolve(managerDir, '..');
  const protectedMode = process.env.PMHEE_PROTECTED_RUNTIME === '1' && Boolean(global.__PMHEE_RUNTIME__);
  const gitMode = !protectedMode && fs.existsSync(path.join(repoRoot, '.git'));
  const supervised = (typeof process.send === 'function' && process.env.PELICAN_SERVER_CHILD === '1')
    || (protectedMode && process.env.PELICAN_SERVER_CHILD === '1');

  const hashFile = rel => {
    try { return crypto.createHash('sha1').update(fs.readFileSync(path.join(managerDir, rel))).digest('hex'); } catch (e) { return null; }
  };
  const snapshot = () => {
    const map = {};
    for (const rel of listFiles(managerDir)) map[rel] = hashFile(rel);
    return map;
  };
  const webBuildOf = snap => crypto.createHash('sha1')
    .update(Object.keys(snap).filter(isWebFile).sort().map(k => `${k}:${snap[k]}`).join('|')).digest('hex').slice(0, 12);

  // What this server process loaded at start (server-side files) and serves now (web files)
  const startSnap = protectedMode ? {} : snapshot();
  const initialWebBuild = protectedMode
    ? String((global.__PMHEE_RUNTIME__ && (global.__PMHEE_RUNTIME__.packageSha256 || global.__PMHEE_RUNTIME__.packageVersion)) || 'protected').slice(0, 12)
    : webBuildOf(startSnap);
  const status = {
    enabled: saved.enabled !== false,
    mode: protectedMode ? 'protected' : (gitMode ? 'git' : 'release'),
    supervised,
    serverStartedAt: Date.now(),
    webBuild: initialWebBuild,
    ...(protectedMode ? {
      packageVersion: (global.__PMHEE_RUNTIME__ && global.__PMHEE_RUNTIME__.packageVersion) || null,
      packageSha256: (global.__PMHEE_RUNTIME__ && global.__PMHEE_RUNTIME__.packageSha256) || null,
      nodeAbi: Number((global.__PMHEE_RUNTIME__ && global.__PMHEE_RUNTIME__.nodeAbi) || process.versions.modules)
    } : {}),
    lastCheckAt: null,
    lastError: null,
    latest: null,          // release/protected mode: { sha, message, date }
    pending: [],           // [{ path, kind: 'server' | 'web' }]
    applying: false,
    lastApplied: saved.lastApplied || null,
    note: ''
  };

  const persist = () => {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(stateFile, JSON.stringify({ enabled: status.enabled, lastApplied: status.lastApplied }, null, 2));
    } catch (e) {}
  };

  let restartQueued = false;
  let restartReason = null;
  let pendingMarkerPayload = null;
  // Users running many bots keep isBusy() permanently true (trade / consolidate / fleet zeny locks
  // overlap continuously), so a polite restart gate never opens and new manager code never loads.
  // After this grace, force restart anyway — any in-flight trade is idempotent and resumes on next start.
  const RESTART_FORCE_AFTER_MS = 5 * 60 * 1000;
  let restartBlockedSince = 0;
  function restartBlocked() {
    try {
      if (!isBusy()) { restartBlockedSince = 0; return false; }
      if (!restartBlockedSince) restartBlockedSince = Date.now();
      const waitedMs = Date.now() - restartBlockedSince;
      if (waitedMs >= RESTART_FORCE_AFTER_MS) {
        console.log(`[Manager Update] ⚠️ busy ${Math.round(waitedMs/1000)}s — forcing restart (${Math.round(RESTART_FORCE_AFTER_MS/60000)} min grace expired)`);
        restartBlockedSince = 0;
        return false;
      }
      const remainSec = Math.round((RESTART_FORCE_AFTER_MS - waitedMs) / 1000);
      status.note = `รอให้รีเฟรชเกมหรือรวมเงินเสร็จก่อนรีสตาร์ท Manager server (ติดรอ ${Math.round(waitedMs/1000)}s · จะบังคับรีสตาร์ทในอีก ${remainSec}s)`;
    } catch (e) {
      status.note = 'ตรวจสอบสถานะเกมไม่ได้ — รอรีสตาร์ท Manager server';
    }
    return true;
  }
  function restartSourcesReady() {
    if (!gitMode) return true;
    try {
      const now = snapshot();
      const changedServer = Object.keys(now).filter(rel => !isWebFile(rel) && now[rel] !== startSnap[rel]);
      if (changedServer.every(rel => gitClean(rel) && syntaxOk(rel))) return true;
      status.note = 'ไฟล์ server ในเครื่องถูกแก้ แต่ยังไม่ commit หรือมี syntax error — ยังไม่รีสตาร์ท';
    } catch (e) {
      status.note = 'ตรวจสอบไฟล์ server ไม่ได้ — ยังไม่รีสตาร์ท';
    }
    return false;
  }
  function scheduleRestart(reason, forceImmediate = false) {
    if (!supervised) {
      status.note = 'ไฟล์ฝั่ง server อัปเดตแล้ว แต่ต้องปิด-เปิด PelicanManager.exe เองหนึ่งครั้ง (เวอร์ชันนี้ยังไม่มีตัว supervisor)';
      return false;
    }
    restartReason = reason;
    if (!forceImmediate && restartBlocked()) return false;
    if (!restartSourcesReady()) return false;
    if (restartQueued) return true;
    restartQueued = true;
    console.log(`[Manager Update] ♻️ ${reason} — restarting server (game windows stay open)`);
    status.note = 'กำลังรีสตาร์ท Manager server...';
    setTimeout(() => {
      restartQueued = false;
      // Game refresh can start after this timer was queued. Check again at the exit boundary.
      if (!forceImmediate && restartBlocked()) return;
      if (!restartSourcesReady()) return;
      if (pendingMarkerPayload) {
        try { fs.writeFileSync(pendingMarker, JSON.stringify(pendingMarkerPayload)); } catch (_) {}
      }
      process.exit(RESTART_EXIT_CODE);
    }, 600);
    return true;
  }

  // ---------- git/dev mode: react to local commits ----------
  function gitClean(rel) {
    try {
      const out = execFileSync('git', ['status', '--porcelain', '--', path.join('manager', rel)], { cwd: repoRoot, encoding: 'utf8', timeout: 5000 });
      return out.trim() === '';
    } catch (e) { return false; }
  }
  function syntaxOk(rel) {
    if (!rel.endsWith('.js')) return true;
    try { execFileSync(process.execPath, ['--check', path.join(managerDir, rel)], { timeout: 10000, stdio: 'ignore' }); return true; } catch (e) { return false; }
  }

  function scanLocal() {
    const now = snapshot();
    status.webBuild = webBuildOf(now);   // browsers reload when this changes
    const changedServer = Object.keys(now).filter(rel => !isWebFile(rel) && now[rel] !== startSnap[rel]);
    status.pending = changedServer.map(p => ({ path: p, kind: 'server' }));
    status.lastCheckAt = Date.now();
    if (!changedServer.length) { status.note = ''; return; }
    const ready = changedServer.every(rel => gitClean(rel) && syntaxOk(rel));
    if (!ready) {
      status.note = 'ไฟล์ server ในเครื่องถูกแก้ แต่ยังไม่ commit หรือมี syntax error — ยังไม่รีสตาร์ท';
      return;
    }
    status.note = 'ไฟล์ server ในเครื่องถูก commit แล้ว รอรีสตาร์ท';
    if (status.enabled) scheduleRestart(restartReason || `local commit: ${changedServer.join(', ')}`);
  }

  // ---------- release mode: pull manager/ from Owner Central API first (zero GitHub rate limit), then GitHub Raw distribution.json, then GitHub API ----------
  let checked = { head: null, treeSha: null, files: null, source: null };
  async function checkRemote() {
    status.lastCheckAt = Date.now();
    try {
      let loadedFromMirror = false;
      // 1. Primary: Owner Central API (https://api.noggunsshop.xyz/v1/aetheria/pmheenc/manager-updates/manifest) — 0 GitHub rate limit!
      try {
        const rawBuf = await getBuffer(`${OWNER_API_ORIGIN}/v1/aetheria/pmheenc/manager-updates/manifest?t=${Date.now()}`);
        const manifest = JSON.parse(rawBuf.toString('utf8'));
        if (manifest && manifest.success && Array.isArray(manifest.files) && manifest.files.length > 0) {
          checked.head = String(manifest.sourceCommit || manifest.treeSha || 'latest');
          checked.treeSha = String(manifest.treeSha || manifest.sourceCommit || checked.head);
          checked.files = manifest.files
            .map(f => ({
              path: String(f.path || '').replace(/^manager\//, ''),
              sha: f.sha || null,
              sha256: f.sha256 || null
            }))
            .filter(f => f.path && (f.sha || f.sha256));
          checked.source = 'owner-api';
          loadedFromMirror = checked.files.length > 0;
        }
      } catch (_) {}

      // 2. Secondary: GitHub Smart-HTTP ref + raw.githubusercontent.com/distribution.json (still 0 calls to api.github.com!)
      if (!loadedFromMirror) {
        const head = await getMainHeadSha(MANAGER_UPDATE_REPO);
        if (checked.head !== head || !checked.files) {
          try {
            const distBuf = await getBuffer(`https://raw.githubusercontent.com/${MANAGER_UPDATE_REPO}/${head}/distribution.json`);
            const dist = JSON.parse(distBuf.toString('utf8'));
            if (dist && Array.isArray(dist.files) && dist.files.length > 0) {
              const files = dist.files
                .filter(f => f && typeof f.path === 'string' && f.path.startsWith('manager/'))
                .map(f => ({
                  path: f.path.slice('manager/'.length),
                  sha: f.sha || null,
                  sha256: f.sha256 || null
                }))
                .filter(f => f.path && (f.sha || f.sha256));
              if (files.length > 0) {
                checked.files = files;
                checked.treeSha = crypto.createHash('sha1')
                  .update(files.map(x => `${x.path}:${x.sha || x.sha256}`).sort().join('|'))
                  .digest('hex');
                checked.head = head;
                checked.source = 'github-raw';
                loadedFromMirror = true;
              }
            }
          } catch (_) {}
        } else {
          loadedFromMirror = true;
        }

        // 3. Tertiary fallback: GitHub Tree API
        if (!loadedFromMirror && checked.head !== head) {
          const root = await apiGetJSON(`https://api.github.com/repos/${MANAGER_UPDATE_REPO}/git/trees/${head}`);
          const dir = (root.tree || []).find(e => e.path === 'manager' && e.type === 'tree');
          if (!dir) throw new Error('ไม่พบโฟลเดอร์ manager/ บน GitHub');
          if (dir.sha !== checked.treeSha || !checked.files) {
            const tree = await apiGetJSON(`https://api.github.com/repos/${MANAGER_UPDATE_REPO}/git/trees/${dir.sha}?recursive=1`);
            checked.files = (tree.tree || []).filter(e => e.type === 'blob').map(e => ({ path: e.path, sha: e.sha, sha256: null }));
            checked.treeSha = dir.sha;
          }
          checked.head = head;
          checked.source = 'github-api';
        }
      }

      const pending = [];
      for (const e of (checked.files || [])) {
        const rel = e.path;
        if (EXCLUDE.test(rel)) continue;
        let buf = null;
        try { buf = fs.readFileSync(path.join(managerDir, rel)); } catch (err) {}
        if (!buf || !fileMatches(buf, e.sha, e.sha256)) {
          pending.push({ path: rel, kind: isWebFile(rel) ? 'web' : 'server', sha: e.sha || null, sha256: e.sha256 || null });
        }
      }
      status.latest = {
        sha: checked.head,
        treeSha: checked.treeSha,
        source: checked.source || 'owner-api',
        message: `manager/ ${(checked.treeSha || checked.head || '').slice(0, 7)}`,
        date: Date.now()
      };
      status.pending = pending;
      status.lastError = null;
    } catch (e) {
      status.lastError = `เช็กอัปเดตไม่สำเร็จ: ${e.message}`;
    }
  }

  async function downloadVerifiedManagerFile(f, sha) {
    const candidateUrls = [
      `${OWNER_API_ORIGIN}/v1/aetheria/pmheenc/manager-updates/file?path=${encodeURIComponent(f.path)}&t=${Date.now()}`,
      ...(sha && /^[0-9a-f]{40}$/i.test(sha) ? [`https://raw.githubusercontent.com/${MANAGER_UPDATE_REPO}/${sha}/manager/${f.path}`] : []),
      `https://raw.githubusercontent.com/${MANAGER_UPDATE_REPO}/main/manager/${f.path}?t=${Date.now()}`
    ];
    let lastErr = null;
    for (const url of candidateUrls) {
      try {
        const buf = await getBuffer(url);
        if (fileMatches(buf, f.sha, f.sha256)) {
          return buf;
        }
        lastErr = new Error(`แฮชไฟล์ ${f.path} ไม่ตรงกับต้นฉบับ`);
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error(`ดาวน์โหลดไฟล์ ${f.path} ไม่สำเร็จ`);
  }

  async function applyRemote() {
    if (status.applying || !status.latest || !status.pending.length) return { success: false, error: 'ไม่มีอัปเดต' };
    status.applying = true;
    const sha = status.latest.sha;
    const files = status.pending.slice();
    try {
      // 1. Download everything first (from Owner API first, fallback to GitHub Raw) and verify against git blob sha / sha256
      const downloads = [];
      for (const f of files) {
        const buf = await downloadVerifiedManagerFile(f, sha);
        downloads.push({ f, buf });
      }
      // 2. Back up current files, then write the new ones
      const backupDir = path.join(dataDir, 'update_backup', new Date().toISOString().replace(/[:.]/g, '-'));
      const backedUp = [];
      for (const { f, buf } of downloads) {
        const target = path.join(managerDir, f.path);
        if (fs.existsSync(target)) {
          fs.mkdirSync(path.dirname(path.join(backupDir, f.path)), { recursive: true });
          fs.copyFileSync(target, path.join(backupDir, f.path));
          backedUp.push(f.path);
        }
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(`${target}.updating`, buf);
        fs.renameSync(`${target}.updating`, target);
      }
      status.lastApplied = { sha, at: Date.now(), files: files.map(f => f.path) };
      try { fs.unlinkSync(failedFile); } catch (e) {}
      persist();
      status.pending = [];
      if (files.some(f => f.kind === 'server')) {
        // The supervisor restores these backups if the updated server fails to start.
        // Only write pendingMarker at the exact exit boundary inside scheduleRestart() so an older running child
        // can never trigger a false rollback before the new child process is even spawned!
        pendingMarkerPayload = { backupDir, files: backedUp, sha: status.latest.treeSha || sha, at: Date.now() };
        scheduleRestart(`update ${sha.slice(0, 7)}`, true);
      }
      else {
        status.webBuild = webBuildOf(snapshot());
        status.note = 'อัปเดตหน้าเว็บแล้ว (ไม่ต้องรีสตาร์ท)';
      }
      return { success: true, files: files.length };
    } catch (e) {
      status.lastError = `อัปเดตไม่สำเร็จ: ${e.message}`;
      return { success: false, error: status.lastError };
    } finally {
      status.applying = false;
    }
  }

  // ---------- protected mode: pull signed encrypted package ONLY from Owner API (zero GitHub calls) ----------
  let lastProtectedManifest = null;
  async function checkProtected() {
    status.lastCheckAt = Date.now();
    try {
      const runtime = global.__PMHEE_RUNTIME__;
      if (!runtime) throw new Error('ไม่พบข้อมูลรันไทม์');
      const origin = getOwnerApiOrigin();
      const rawBuf = await getBuffer(`${origin}/v1/aetheria/pmheenc/protected-ota/manifest?t=${Date.now()}`);
      const manifest = JSON.parse(rawBuf.toString('utf8'));
      if (!manifest || manifest.success === false || typeof manifest.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(manifest.sha256)) {
        throw new Error('ข้อมูลแพ็กเกจอัปเดตไม่ถูกต้อง');
      }
      const manifestSha = manifest.sha256.toLowerCase();
      const currentSha = String(runtime.packageSha256 || '').toLowerCase();
      const localAbi = Number(runtime.nodeAbi || process.versions.modules);
      const manifestAbi = Number(manifest.nodeAbi);
      lastProtectedManifest = manifest;

      status.latest = {
        sha: manifestSha,
        treeSha: manifestSha,
        version: manifest.version || null,
        nodeAbi: Number.isFinite(manifestAbi) && manifestAbi > 0 ? manifestAbi : localAbi,
        source: 'protected-ota',
        message: `protected ${manifest.version || manifestSha.slice(0, 7)}`,
        date: Date.now()
      };

      if (Number.isFinite(manifestAbi) && manifestAbi > 0 && manifestAbi !== localAbi) {
        status.pending = [];
        status.lastError = null;
        status.note = `พบเวอร์ชัน ${manifest.version || manifestSha.slice(0, 7)} แต่รันไทม์คนละรุ่น (ต้องติดตั้งตัวโปรแกรมหลักใหม่)`;
        return;
      }

      if (manifestSha === currentSha) {
        status.pending = [];
        status.lastError = null;
        status.note = '';
        return;
      }

      const cmp = compareSemver(manifest.version, runtime.packageVersion);
      if (cmp !== null && cmp < 0) {
        status.pending = [];
        status.lastError = null;
        status.note = `กำลังทดสอบเวอร์ชันในเครื่อง (${runtime.packageVersion}) ซึ่งใหม่กว่า OTA ลูกค้า (${manifest.version})`;
        return;
      }

      status.pending = [{
        path: 'runtime/app.pmpkg',
        kind: 'server',
        sha256: manifestSha,
        version: manifest.version || null
      }];
      status.lastError = null;
    } catch (e) {
      status.lastError = `เช็กอัปเดตไม่สำเร็จ: ${e.message}`;
    }
  }

  async function applyProtected() {
    if (status.applying || !status.latest || !lastProtectedManifest || !status.pending.length) {
      return { success: false, error: 'ไม่มีอัปเดต' };
    }
    const runtime = global.__PMHEE_RUNTIME__;
    if (!runtime || typeof runtime.verifyPackageFile !== 'function' || typeof runtime.stagePendingPackage !== 'function') {
      status.lastError = 'อัปเดตไม่สำเร็จ: รันไทม์ไม่รองรับการติดตั้งแพ็กเกจอัตโนมัติ';
      return { success: false, error: status.lastError };
    }
    const manifest = lastProtectedManifest;
    const localAbi = Number(runtime.nodeAbi || process.versions.modules);
    const manifestAbi = Number(manifest.nodeAbi);
    if (Number.isFinite(manifestAbi) && manifestAbi > 0 && manifestAbi !== localAbi) {
      status.lastError = 'อัปเดตไม่สำเร็จ: เวอร์ชันรันไทม์ไม่ตรงกัน';
      return { success: false, error: status.lastError };
    }

    status.applying = true;
    let tmpPath = null;
    try {
      const origin = getOwnerApiOrigin();
      const baseTmpDir = runtime.runtimeDir || dataDir || os.tmpdir();
      try {
        fs.mkdirSync(baseTmpDir, { recursive: true });
        tmpPath = path.join(baseTmpDir, `app.pmpkg.downloading.${process.pid}.${Date.now()}`);
      } catch (_) {
        tmpPath = path.join(os.tmpdir(), `pmhee_ota_${process.pid}_${Date.now()}.pmpkg`);
      }

      const downloaded = await downloadToFile(`${origin}/v1/aetheria/pmheenc/protected-ota/package?t=${Date.now()}`, tmpPath);
      const expectedSha = String(manifest.sha256 || '').toLowerCase();
      if (!expectedSha || downloaded.sha256.toLowerCase() !== expectedSha) {
        throw new Error('แฮชแพ็กเกจที่ดาวน์โหลดไม่ตรงกับต้นฉบับ');
      }

      const verifyRes = await Promise.resolve(runtime.verifyPackageFile(tmpPath, manifest));
      if (verifyRes === false || (verifyRes && typeof verifyRes === 'object' && (verifyRes.ok === false || verifyRes.valid === false))) {
        throw new Error((verifyRes && (verifyRes.error || verifyRes.reason)) || 'ตรวจสอบลายเซ็นแพ็กเกจไม่ผ่าน');
      }

      const stageRes = await Promise.resolve(runtime.stagePendingPackage(tmpPath, manifest));
      if (stageRes === false || (stageRes && typeof stageRes === 'object' && stageRes.ok === false)) {
        throw new Error((stageRes && (stageRes.error || stageRes.reason)) || 'เตรียมติดตั้งแพ็กเกจไม่สำเร็จ');
      }

      const verLabel = manifest.version || expectedSha.slice(0, 7);
      status.lastApplied = { sha: expectedSha, version: manifest.version || null, at: Date.now(), files: ['runtime/app.pmpkg'] };
      try { fs.unlinkSync(failedFile); } catch (e) {}
      persist();
      status.pending = [];
      status.lastError = null;
      scheduleRestart(`protected update ${verLabel}`, true);
      return { success: true, files: 1, version: manifest.version || null, sha256: expectedSha, restarting: true };
    } catch (e) {
      if (tmpPath) {
        try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (_) {}
      }
      status.lastError = `อัปเดตไม่สำเร็จ: ${e.message}`;
      return { success: false, error: status.lastError };
    } finally {
      status.applying = false;
    }
  }

  async function tick() {
    if (protectedMode) {
      if (status.enabled && restartReason) scheduleRestart(restartReason);
      await checkProtected();
      const latestSha = status.latest && status.latest.sha ? status.latest.sha.toLowerCase() : null;
      const badSha = failedSha();
      if (latestSha && badSha && latestSha === String(badSha).toLowerCase()) {
        status.lastError = `เวอร์ชัน ${(status.latest.version || latestSha.slice(0, 7))} เปิด server ไม่ขึ้น ระบบคืนไฟล์เดิมแล้ว — จะไม่อัปเดตอัตโนมัติจนกว่าจะมีเวอร์ชันใหม่ (กดอัปเดตเองได้)`;
        return;
      }
      if (status.enabled && status.pending.length && !restartBlocked()) await applyProtected();
      return;
    }
    if (gitMode) return scanLocal();
    // A deferred restart must survive pending being cleared after files were applied.
    if (status.enabled && restartReason) scheduleRestart(restartReason);
    await checkRemote();
    if (status.latest && (status.latest.treeSha || status.latest.sha) === failedSha()) {
      status.lastError = `เวอร์ชัน ${(status.latest.treeSha || status.latest.sha).slice(0, 7)} เปิด server ไม่ขึ้น ระบบคืนไฟล์เดิมแล้ว — จะไม่อัปเดตอัตโนมัติจนกว่าจะมีเวอร์ชันใหม่ (กดอัปเดตเองได้)`;
      return;
    }
    if (status.enabled && status.pending.length && !restartBlocked()) await applyRemote();
  }

  function start() {
    // Server came up fine after an update: drop the rollback marker once it has been stable for a bit
    setTimeout(() => { try { fs.unlinkSync(pendingMarker); } catch (e) {} }, 6000);
    if (gitMode) setInterval(scanLocal, LOCAL_SCAN_MS);
    else { setTimeout(tick, 2500); setInterval(tick, CHECK_MS); }
  }

  async function handleRoute(req, res, pathname, sendJSON) {
    if (pathname === '/api/manager-update/status' && req.method === 'GET') {
      sendJSON({ success: true, ...status, pending: status.pending.map(p => ({ path: p.path, kind: p.kind })) });
      return true;
    }
    if (pathname === '/api/manager-update/settings' && req.method === 'POST') {
      let body = '';
      req.on('data', c => body += c);
      await new Promise(r => req.on('end', r));
      try {
        const p = JSON.parse(body || '{}');
        if (typeof p.enabled === 'boolean') { status.enabled = p.enabled; persist(); }
        sendJSON({ success: true, enabled: status.enabled });
      } catch (e) {
        sendJSON({ success: false, error: 'Invalid JSON' }, 400);
      }
      return true;
    }
    if (pathname === '/api/manager-update/check' && req.method === 'POST') {
      if (protectedMode) await checkProtected();
      else if (gitMode) scanLocal();
      else await checkRemote();
      sendJSON({ success: true, pending: status.pending.length });
      return true;
    }
    if (pathname === '/api/manager-update/apply' && req.method === 'POST') {
      if (protectedMode) {
        if (!status.latest || !status.pending.length) {
          await checkProtected();
        }
        const r = await applyProtected();
        sendJSON(r);
        return true;
      }
      if (gitMode) {
        const changed = status.pending.map(p => p.path);
        if (!changed.length) { sendJSON({ success: false, error: 'ไม่มีไฟล์ server ที่เปลี่ยน' }); return true; }
        if (!changed.every(syntaxOk)) { sendJSON({ success: false, error: 'มีไฟล์ syntax error — ยังรีสตาร์ทไม่ได้' }); return true; }
        const ok = scheduleRestart('manual restart (git mode)', true);
        sendJSON(ok ? { success: true, restarting: true } : { success: false, error: status.note });
        return true;
      }
      if (!status.latest || !status.pending.length) {
        await checkRemote();
      }
      const r = await applyRemote();
      sendJSON(r);
      return true;
    }
    if (pathname === '/api/manager-update/apply-local' && req.method === 'POST') {
      if (!isLoopbackRemoteAddress(req.socket?.remoteAddress)) {
        sendJSON({ success: false, error: 'Forbidden' }, 403);
        return true;
      }
      const runtime = global.__PMHEE_RUNTIME__;
      const isDevRepo = Boolean(runtime?.appRoot && fs.existsSync(path.join(runtime.appRoot, '.git')));
      if (!protectedMode || !runtime || !isDevRepo || typeof runtime.verifyPackageFile !== 'function' || typeof runtime.stagePendingPackage !== 'function') {
        sendJSON({ success: false, error: 'Forbidden: apply-local requires local dev repository in protected mode' }, 403);
        return true;
      }
      if (status.applying) {
        sendJSON({ success: false, error: 'กำลังติดตั้งอัปเดตอยู่' }, 409);
        return true;
      }
      status.applying = true;
      let tmpPath = null;
      try {
        const stagingDir = path.join(runtime.appRoot, 'protected-staging');
        const stagingManifestPath = path.join(stagingDir, 'manifest.json');
        const stagingPkgPath = path.join(stagingDir, 'app.pmpkg');
        if (!fs.existsSync(stagingManifestPath) || !fs.existsSync(stagingPkgPath)) {
          throw new Error('ไม่พบไฟล์แพ็กเกจทดสอบใน protected-staging/');
        }
        const manifest = JSON.parse(fs.readFileSync(stagingManifestPath, 'utf8'));
        const expectedSha = String(manifest?.sha256 || '').trim().toLowerCase();
        if (!expectedSha || !/^[a-f0-9]{64}$/.test(expectedSha)) {
          throw new Error('manifest.json ใน protected-staging ไม่ถูกต้อง');
        }
        const pkgBuf = fs.readFileSync(stagingPkgPath);
        const actualSha = sha256Hex(pkgBuf).toLowerCase();
        if (actualSha !== expectedSha) {
          throw new Error('แฮชแพ็กเกจใน protected-staging ไม่ตรงกับ manifest.json');
        }
        const baseTmpDir = runtime.runtimeDir || dataDir || os.tmpdir();
        fs.mkdirSync(baseTmpDir, { recursive: true });
        tmpPath = path.join(baseTmpDir, `app.pmpkg.local.${process.pid}.${Date.now()}`);
        fs.copyFileSync(stagingPkgPath, tmpPath);

        const verifyRes = await Promise.resolve(runtime.verifyPackageFile(tmpPath, manifest));
        if (verifyRes === false || (verifyRes && typeof verifyRes === 'object' && (verifyRes.ok === false || verifyRes.valid === false))) {
          throw new Error((verifyRes && (verifyRes.error || verifyRes.reason)) || 'ตรวจสอบลายเซ็นแพ็กเกจไม่ผ่าน');
        }
        const stageRes = await Promise.resolve(runtime.stagePendingPackage(tmpPath, manifest));
        if (stageRes === false || (stageRes && typeof stageRes === 'object' && stageRes.ok === false)) {
          throw new Error((stageRes && (stageRes.error || stageRes.reason)) || 'เตรียมติดตั้งแพ็กเกจไม่สำเร็จ');
        }
        const verLabel = manifest.version || expectedSha.slice(0, 7);
        status.lastApplied = { sha: expectedSha, version: manifest.version || null, at: Date.now(), files: ['runtime/app.pmpkg'] };
        try { fs.unlinkSync(failedFile); } catch (e) {}
        persist();
        status.pending = [];
        status.lastError = null;
        scheduleRestart(`local staging ${verLabel}`, true);
        sendJSON({ success: true, localOnly: true, version: manifest.version || null, sha256: expectedSha, restarting: true });
      } catch (e) {
        if (tmpPath) {
          try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch (_) {}
        }
        status.lastError = `ติดตั้งแพ็กเกจทดสอบไม่สำเร็จ: ${e.message}`;
        sendJSON({ success: false, error: status.lastError }, 400);
      } finally {
        status.applying = false;
      }
      return true;
    }
    return false;
  }

  return { start, handleRoute, status, tick };
}

module.exports = { createManagerSelfUpdater, RESTART_EXIT_CODE, compareSemver, isLoopbackRemoteAddress };
