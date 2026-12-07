'use strict';

// tools/legacy-upgrade-gate/server.js
// Self-contained Legacy Upgrade Gate server for PmheeNC Nightcamp Manager.
// Compatible with legacy NightcampManager.exe (PORT env default 3891, PELICAN_SERVER_CHILD supervisor).

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, execFile, fork } = require('child_process');

const DEFAULT_PORT = 3891;
const DEFAULT_HOST = '127.0.0.1';
const DEFAULT_DOWNLOAD_URL = 'https://api.noggunsshop.xyz/v1/aetheria/pmheenc/manager-download';
const RESTART_EXIT_CODE = 75;
const MAX_REDIRECTS = 5;

const ALLOWED_ROOT_FILES = new Set([
  'NightcampManager.exe',
  'Start_Nightcamp.bat',
  'nightcamp.ico',
  'คู่มือการใช้งาน.txt'
]);

const ALLOWED_ROOT_DIRS = new Set([
  'bin',
  'runtime'
]);

const LOCKED_FS_CODES = new Set(['EBUSY', 'EPERM', 'EACCES', 'ETXTBSY']);

function normalizePosix(relPath) {
  return String(relPath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/+/g, '/');
}

function isProtectedUserDataPath(relPath) {
  const norm = normalizePosix(relPath).toLowerCase();
  if (!norm) return true;
  const parts = norm.split('/');
  if (parts.some(p => p === '..' || p === '.' || p.includes(':'))) return true;
  if (norm === 'manager' || norm.startsWith('manager/')) return true;
  if (norm === 'sessions' || norm.startsWith('sessions/')) return true;
  if (/^manager\/(profiles|plans|presets|settings)\.json$/i.test(norm)) return true;
  if (/^manager\/[^/]+\.backup\.json$/i.test(norm)) return true;
  if (/^manager\/data(\/|$)/i.test(norm)) return true;
  return false;
}

function resolveDefaultAppRoot(baseDir = __dirname) {
  const envRoot = process.env.PMHEE_APP_ROOT ? path.resolve(process.env.PMHEE_APP_ROOT) : null;
  if (envRoot && fs.existsSync(envRoot)) return envRoot;
  if (path.basename(baseDir).toLowerCase() === 'manager') {
    return path.resolve(baseDir, '..');
  }
  return process.cwd();
}

function resolveDefaultHtmlPath(baseDir = __dirname) {
  const candidates = [
    path.join(baseDir, 'public', 'index.html'),
    path.join(baseDir, 'index.html')
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return candidates[1];
}

function execFileAsync(file, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(file, args, { windowsHide: true, maxBuffer: 10 * 1024 * 1024, ...options }, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        return reject(err);
      }
      resolve({ stdout, stderr });
    });
  });
}

function downloadFileWithProgress(urlStr, destPath, onProgress, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(urlStr);
    } catch (_) {
      return reject(new Error('ลิงก์ดาวน์โหลดไม่ถูกต้อง'));
    }
    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return reject(new Error('โปรโตคอลดาวน์โหลดไม่รองรับ'));
    }
    const transport = parsedUrl.protocol === 'https:' ? https : http;
    let settled = false;
    let fileStream = null;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      if (fileStream) {
        try { fileStream.destroy(); } catch (_) {}
      }
      try { fs.rmSync(destPath, { force: true }); } catch (_) {}
      reject(err);
    };

    const req = transport.get(
      parsedUrl,
      {
        headers: {
          'User-Agent': 'PmheeNC-LegacyUpgradeGate/1.0',
          'Accept': 'application/zip, application/octet-stream, */*'
        }
      },
      (res) => {
        const status = Number(res.statusCode || 0);
        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            return fail(new Error('มีการเปลี่ยนเส้นทางดาวน์โหลดมากเกินไป'));
          }
          const nextUrl = new URL(res.headers.location, parsedUrl).toString();
          settled = true;
          downloadFileWithProgress(nextUrl, destPath, onProgress, redirectsLeft - 1).then(resolve, reject);
          return;
        }
        if (status !== 200) {
          res.resume();
          return fail(new Error(`เซิร์ฟเวอร์ตอบกลับรหัส ${status} (ยังดาวน์โหลดไฟล์ติดตั้งไม่ได้)`));
        }

        const totalBytes = Math.max(0, Number(res.headers['content-length'] || 0) || 0);
        const expectedSha256 = String(res.headers['x-package-sha256'] || '').trim().toLowerCase();
        const hash = crypto.createHash('sha256');
        let downloadedBytes = 0;

        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fileStream = fs.createWriteStream(destPath);

        fileStream.on('error', (err) => fail(new Error(`บันทึกไฟล์ชั่วคราวไม่สำเร็จ: ${err.message}`)));
        res.on('error', (err) => fail(new Error(`การเชื่อมต่อดาวน์โหลดขัดข้อง: ${err.message}`)));

        res.on('data', (chunk) => {
          downloadedBytes += chunk.length;
          hash.update(chunk);
          if (typeof onProgress === 'function') {
            onProgress(downloadedBytes, totalBytes);
          }
        });

        res.pipe(fileStream);

        fileStream.on('finish', () => {
          if (settled) return;
          settled = true;
          const actualSha256 = hash.digest('hex');
          resolve({
            destPath,
            downloadedBytes,
            totalBytes: totalBytes || downloadedBytes,
            actualSha256,
            expectedSha256
          });
        });
      }
    );

    req.setTimeout(30000, () => {
      req.destroy(new Error('การเชื่อมต่อดาวน์โหลดหมดเวลา (Timeout)'));
    });
    req.on('error', (err) => fail(new Error(`ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ดาวน์โหลดได้: ${err.message}`)));
  });
}

function hasZipSignature(filePath) {
  let fd = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(4);
    const bytesRead = fs.readSync(fd, header, 0, 4, 0);
    return bytesRead === 4 && header[0] === 0x50 && header[1] === 0x4b && (header[2] === 0x03 || header[2] === 0x05);
  } catch (_) {
    return false;
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch (_) {}
    }
  }
}

async function extractZipArchive(zipPath, extractDir) {
  fs.mkdirSync(extractDir, { recursive: true });
  let tarErr = null;
  try {
    const tarExe = process.platform === 'win32'
      ? (fs.existsSync('C:\\Windows\\System32\\tar.exe') ? 'C:\\Windows\\System32\\tar.exe' : 'tar.exe')
      : 'tar';
    await execFileAsync(tarExe, ['-xf', zipPath, '-C', extractDir], { timeout: 120000 });
    if (fs.readdirSync(extractDir).length > 0) {
      return { method: 'tar' };
    }
    tarErr = new Error('tar extracted 0 entries');
  } catch (err) {
    tarErr = err;
  }

  // Fallback to PowerShell Expand-Archive on Windows
  try {
    fs.rmSync(extractDir, { recursive: true, force: true });
    fs.mkdirSync(extractDir, { recursive: true });
    const escapedZip = zipPath.replace(/'/g, "''");
    const escapedDir = extractDir.replace(/'/g, "''");
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy', 'Bypass',
        '-Command',
        `Expand-Archive -LiteralPath '${escapedZip}' -DestinationPath '${escapedDir}' -Force`
      ],
      { timeout: 180000 }
    );
    if (fs.readdirSync(extractDir).length > 0) {
      return { method: 'expand-archive' };
    }
    throw new Error('Expand-Archive extracted 0 entries');
  } catch (psErr) {
    throw new Error(`แตกไฟล์ชุดติดตั้งไม่สำเร็จ (${tarErr ? tarErr.message : ''} / ${psErr.message})`);
  }
}

function isProtectedReleaseRoot(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return false;
  const hasRuntime = fs.existsSync(path.join(dirPath, 'runtime'));
  const hasBoot = fs.existsSync(path.join(dirPath, 'bin', 'pmhee_boot.cjs'));
  const hasExe = fs.existsSync(path.join(dirPath, 'NightcampManager.exe'));
  return Boolean(hasRuntime || hasBoot || hasExe);
}

function resolveExtractedRoot(extractDir) {
  if (isProtectedReleaseRoot(extractDir)) return extractDir;
  const entries = fs.readdirSync(extractDir, { withFileTypes: true }).filter(e => !e.name.startsWith('__MACOSX'));
  if (entries.length === 1 && entries[0].isDirectory()) {
    const nested = path.join(extractDir, entries[0].name);
    if (isProtectedReleaseRoot(nested)) return nested;
  }
  throw new Error('โครงสร้างไฟล์ติดตั้งไม่ถูกต้อง ไม่พบส่วนประกอบของ Protected Edition');
}

function collectReleaseFiles(stageRoot) {
  const files = [];

  function walkDir(dirAbs, relPrefix) {
    for (const entry of fs.readdirSync(dirAbs, { withFileTypes: true })) {
      const fullAbs = path.join(dirAbs, entry.name);
      const lst = fs.lstatSync(fullAbs);
      if (lst.isSymbolicLink()) {
        throw new Error(`พบ symlink ที่ไม่อนุญาตในชุดติดตั้ง: ${entry.name}`);
      }
      const relPosix = normalizePosix(relPrefix ? `${relPrefix}/${entry.name}` : entry.name);
      if (isProtectedUserDataPath(relPosix)) {
        throw new Error(`ไม่อนุญาตให้เขียนทับเส้นทางข้อมูลผู้ใช้: ${relPosix}`);
      }
      if (lst.isDirectory()) {
        walkDir(fullAbs, relPosix);
      } else if (lst.isFile()) {
        files.push({ rel: relPosix, src: fullAbs });
      }
    }
  }

  for (const entry of fs.readdirSync(stageRoot, { withFileTypes: true })) {
    const fullAbs = path.join(stageRoot, entry.name);
    const lst = fs.lstatSync(fullAbs);
    if (lst.isSymbolicLink()) continue;
    if (lst.isDirectory() && ALLOWED_ROOT_DIRS.has(entry.name)) {
      walkDir(fullAbs, entry.name);
    } else if (lst.isFile() && ALLOWED_ROOT_FILES.has(entry.name)) {
      const relPosix = normalizePosix(entry.name);
      if (!isProtectedUserDataPath(relPosix)) {
        files.push({ rel: relPosix, src: fullAbs });
      }
    }
  }

  if (files.length === 0) {
    throw new Error('ไม่พบไฟล์สำหรับติดตั้งในชุดติดตั้งที่ดาวน์โหลดมา');
  }
  return files;
}

function copyFileSafeAtomic(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  const tmpDst = `${dst}.pmhee_upgrade_${process.pid}_${Date.now()}.tmp`;
  try {
    fs.copyFileSync(src, tmpDst);
    try {
      fs.renameSync(tmpDst, dst);
      return;
    } catch (renameErr) {
      try { fs.rmSync(tmpDst, { force: true }); } catch (_) {}
      if (renameErr && renameErr.code === 'EXDEV') {
        fs.copyFileSync(src, dst);
        return;
      }
      throw renameErr;
    }
  } catch (err) {
    try { fs.rmSync(tmpDst, { force: true }); } catch (_) {}
    throw err;
  }
}

function installReleaseFiles(stageRoot, appRoot, onFileProgress) {
  const resolvedAppRoot = path.resolve(appRoot);
  const files = collectReleaseFiles(stageRoot);
  const installed = [];
  const deferredFiles = [];

  for (let i = 0; i < files.length; i++) {
    const item = files[i];
    if (isProtectedUserDataPath(item.rel)) {
      throw new Error(`ไม่อนุญาตให้เขียนทับข้อมูลผู้ใช้: ${item.rel}`);
    }
    const dst = path.resolve(resolvedAppRoot, ...item.rel.split('/'));
    if (dst !== resolvedAppRoot && !dst.startsWith(resolvedAppRoot + path.sep)) {
      throw new Error(`เส้นทางปลายทางออกนอกโฟลเดอร์โปรแกรม: ${item.rel}`);
    }
    try {
      copyFileSafeAtomic(item.src, dst);
      installed.push(item.rel);
    } catch (err) {
      if (err && LOCKED_FS_CODES.has(err.code)) {
        deferredFiles.push({ rel: item.rel, src: item.src, dst });
      } else {
        throw err;
      }
    }
    if (typeof onFileProgress === 'function') {
      onFileProgress(i + 1, files.length, item.rel);
    }
  }

  return { installed, deferredFiles, totalCount: files.length };
}

function buildHandoffScript() {
  return [
    'param(',
    '  [Parameter(Mandatory = $true)]',
    '  [string]$ConfigPath',
    ')',
    "$ErrorActionPreference = 'SilentlyContinue'",
    'try {',
    '  $cfg = Get-Content -LiteralPath $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json',
    '} catch {',
    '  exit 1',
    '}',
    '$appRoot = [string]$cfg.appRoot',
    '$appRootNorm = $appRoot.TrimEnd("\\", "/").ToLowerInvariant()',
    '$targetExe = [string]$cfg.targetExe',
    '$workDir = [string]$cfg.workDir',
    '$launchAfter = [bool]$cfg.launchAfter',
    '',
    '# Wait briefly so the HTTP status response reaches the browser before process exit',
    'Start-Sleep -Milliseconds 1200',
    '',
    '# 1. Wait for old Upgrade Gate node process(es) to exit cleanly',
    '$waitPids = @()',
    'if ($cfg.waitPids) { $waitPids = @($cfg.waitPids) }',
    '$deadline = (Get-Date).AddSeconds(8)',
    'while ((Get-Date) -lt $deadline) {',
    '  $alive = $false',
    '  foreach ($pidItem in $waitPids) {',
    '    $pInt = [int]$pidItem',
    '    if ($pInt -gt 0 -and (Get-Process -Id $pInt -ErrorAction SilentlyContinue)) {',
    '      $alive = $true',
    '    }',
    '  }',
    '  if (-not $alive) { break }',
    '  Start-Sleep -Milliseconds 200',
    '}',
    '',
    '# 2. Stop ONLY old NightcampManager.exe and bundled bin\\node.exe belonging to THIS exact appRoot',
    '$legacyExeNorm = (Join-Path $appRoot "NightcampManager.exe").ToLowerInvariant()',
    '$legacyNodeNorm = (Join-Path $appRoot "bin\\node.exe").ToLowerInvariant()',
    '$legacyServerNorm = (Join-Path $appRoot "manager\\server.js").ToLowerInvariant()',
    'try {',
    '  $procs = Get-CimInstance Win32_Process -Filter "Name = \'NightcampManager.exe\' OR Name = \'node.exe\'" -ErrorAction SilentlyContinue',
    '  foreach ($pr in $procs) {',
    '    $exePath = ([string]$pr.ExecutablePath).ToLowerInvariant()',
    '    $cmdLine = ([string]$pr.CommandLine).ToLowerInvariant()',
    '    $isThisManager = ($exePath -eq $legacyExeNorm)',
    '    $isThisNode = ($exePath -eq $legacyNodeNorm) -or ($cmdLine.Contains($legacyServerNorm))',
    '    if ($isThisManager -or $isThisNode) {',
    '      try {',
    '        $pObj = Get-Process -Id ([int]$pr.ProcessId) -ErrorAction SilentlyContinue',
    '        if ($pObj -and $isThisManager) {',
    '          $null = $pObj.CloseMainWindow()',
    '          Start-Sleep -Milliseconds 400',
    '        }',
    '        if ($pObj -and -not $pObj.HasExited) {',
    '          Stop-Process -Id ([int]$pr.ProcessId) -Force -ErrorAction SilentlyContinue',
    '        }',
    '      } catch {}',
    '    }',
    '  }',
    '} catch {}',
    '',
    'Start-Sleep -Milliseconds 500',
    '',
    '# 3. Copy any deferred locked files (bin\\node.exe, NightcampManager.exe, etc.) with retries',
    '# NEVER touch manager\\profiles.json, manager\\plans.json, manager\\presets.json, manager\\settings.json, manager\\*.backup.json, manager\\data\\**, or sessions\\**',
    'if ($cfg.deferredFiles) {',
    '  foreach ($item in @($cfg.deferredFiles)) {',
    '    $src = [string]$item.src',
    '    $dst = [string]$item.dst',
    '    $rel = ([string]$item.rel).Replace("\\", "/").ToLowerInvariant()',
    '    if ($rel -eq "manager" -or $rel.StartsWith("manager/") -or $rel -eq "sessions" -or $rel.StartsWith("sessions/")) {',
    '      continue',
    '    }',
    '    if (-not (Test-Path -LiteralPath $src)) { continue }',
    '    $dstParent = Split-Path -Parent $dst',
    '    if ($dstParent -and -not (Test-Path -LiteralPath $dstParent)) {',
    '      New-Item -ItemType Directory -Path $dstParent -Force | Out-Null',
    '    }',
    '    for ($attempt = 0; $attempt -lt 24; $attempt++) {',
    '      try {',
    '        Copy-Item -LiteralPath $src -Destination $dst -Force -ErrorAction Stop',
    '        break',
    '      } catch {',
    '        Start-Sleep -Milliseconds 350',
    '      }',
    '    }',
    '  }',
    '}',
    '',
    '# 4. Launch the newly installed Protected NightcampManager.exe',
    'if ($launchAfter -and $targetExe -and (Test-Path -LiteralPath $targetExe)) {',
    '  Start-Sleep -Milliseconds 350',
    '  try {',
    '    Start-Process -FilePath $targetExe -WorkingDirectory $appRoot -ErrorAction SilentlyContinue',
    '  } catch {}',
    '}',
    '',
    '# 5. Clean up temporary staging files',
    'Start-Sleep -Milliseconds 600',
    'if ($workDir -and (Test-Path -LiteralPath $workDir)) {',
    '  try { Remove-Item -LiteralPath $workDir -Recurse -Force -ErrorAction SilentlyContinue } catch {}',
    '}',
    'try { Remove-Item -LiteralPath $ConfigPath -Force -ErrorAction SilentlyContinue } catch {}',
    'try { Remove-Item -LiteralPath $MyInvocation.MyCommand.Path -Force -ErrorAction SilentlyContinue } catch {}',
    ''
  ].join('\r\n');
}

async function launchDetachedHandoff({ appRoot, stageRoot, workDir, deferredFiles, launchAfter = true, tmpBaseDir = os.tmpdir() }) {
  const token = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const psPath = path.join(tmpBaseDir, `pmhee_upgrade_handoff_${token}.ps1`);
  const cfgPath = path.join(tmpBaseDir, `pmhee_upgrade_handoff_${token}.json`);

  const waitPids = [process.pid];
  if (process.ppid && process.ppid > 0 && process.env.PELICAN_SERVER_CHILD === '1') {
    waitPids.push(process.ppid);
  }

  const config = {
    appRoot: path.resolve(appRoot),
    stageRoot: path.resolve(stageRoot),
    workDir: path.resolve(workDir),
    targetExe: path.join(path.resolve(appRoot), 'NightcampManager.exe'),
    waitPids,
    deferredFiles: Array.isArray(deferredFiles) ? deferredFiles : [],
    launchAfter: Boolean(launchAfter)
  };

  // Write UTF-8 with BOM for .ps1 so Windows PowerShell 5.1 reads Thai paths/comments safely
  fs.writeFileSync(psPath, '\uFEFF' + buildHandoffScript(), 'utf8');
  fs.writeFileSync(cfgPath, JSON.stringify(config, null, 2), 'utf8');

  const handoffCmd = `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "${psPath}" -ConfigPath "${cfgPath}"`;

  // Primary launch via WMI Win32_Process.Create so the handoff process runs OUTSIDE
  // legacy NightcampManager.exe's KILL_ON_JOB_CLOSE Job Object.
  let launchedOutsideJob = false;
  if (process.platform === 'win32') {
    try {
      const escapedCmd = handoffCmd.replace(/'/g, "''");
      const cimSnippet = [
        "$s = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }",
        `$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = '${escapedCmd}'; ProcessStartupInformation = $s }`,
        "if ($r.ReturnValue -ne 0) { exit 2 }"
      ].join('; ');
      await execFileAsync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-Command', cimSnippet],
        { timeout: 10000 }
      );
      launchedOutsideJob = true;
    } catch (_) {
      launchedOutsideJob = false;
    }
  }

  // Fallback: direct detached spawn (works when launched from bat/node or if WMI is disabled)
  if (!launchedOutsideJob) {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', psPath, '-ConfigPath', cfgPath],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: true
      }
    );
    child.unref();
  }

  return { psPath, cfgPath, launchedOutsideJob };
}

function sendJson(res, payload, statusCode = 200) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function createUpgradeServer(options = {}) {
  const appRoot = path.resolve(options.appRoot || resolveDefaultAppRoot(__dirname));
  const htmlPath = path.resolve(options.htmlPath || resolveDefaultHtmlPath(__dirname));
  const downloadUrl = String(options.downloadUrl || process.env.PMHEE_MANAGER_DOWNLOAD_URL || DEFAULT_DOWNLOAD_URL).trim();
  const port = options.port !== undefined
    ? Number(options.port)
    : (Number(process.env.PORT) || Number(process.env.NIGHTCAMP_PORT) || DEFAULT_PORT);
  const host = options.host || DEFAULT_HOST;
  const tmpBaseDir = path.resolve(options.tmpBaseDir || os.tmpdir());
  const spawnHandoff = options.spawnHandoff !== false;
  const exitAfterHandoff = options.exitAfterHandoff !== false;
  const handoffExitDelayMs = Number.isFinite(Number(options.handoffExitDelayMs)) ? Number(options.handoffExitDelayMs) : 1600;
  const onHandoff = typeof options.onHandoff === 'function' ? options.onHandoff : null;

  const serverStartedAt = Date.now();
  let activeUpgradePromise = null;

  const state = {
    phase: 'idle',
    percent: 0,
    downloadPercent: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    downloadedMb: 0,
    totalMb: 0,
    statusText: 'พร้อมอัปเกรดเป็น Protected Edition',
    error: null,
    startedAt: null,
    updatedAt: serverStartedAt,
    installedCount: 0,
    deferredCount: 0,
    downloadUrl
  };

  function updateState(patch) {
    Object.assign(state, patch, { updatedAt: Date.now() });
  }

  function getStatus() {
    return {
      success: true,
      upgradeRequired: true,
      mode: 'legacy-upgrade-gate',
      serverStartedAt,
      ...state
    };
  }

  function readHtml() {
    if (fs.existsSync(htmlPath)) {
      return fs.readFileSync(htmlPath, 'utf8');
    }
    return '<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>Nightcamp Manager Upgrade</title></head><body style="background:#070b12;color:#f1f5f9;font-family:sans-serif;padding:40px;text-align:center;"><h1>อัปเกรด Nightcamp Manager สู่ Protected Edition</h1><p><a style="color:#38bdf8" href="' + downloadUrl + '">ดาวน์โหลดเวอร์ชันใหม่ (ZIP)</a></p></body></html>';
  }

  async function runUpgradePipeline() {
    const workDir = fs.mkdtempSync(path.join(tmpBaseDir, 'pmhee-legacy-upgrade-'));
    const zipPath = path.join(workDir, 'PmheeNC_Nightcamp_Manager.zip');
    const extractDir = path.join(workDir, 'extracted');
    let handedOff = false;

    try {
      updateState({
        phase: 'downloading',
        percent: 5,
        downloadPercent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        downloadedMb: 0,
        totalMb: 0,
        statusText: 'กำลังดาวน์โหลด...',
        error: null,
        startedAt: Date.now(),
        installedCount: 0,
        deferredCount: 0
      });

      const dl = await downloadFileWithProgress(downloadUrl, zipPath, (dlBytes, totBytes) => {
        const dlMb = Number((dlBytes / (1024 * 1024)).toFixed(2));
        const totMb = totBytes > 0 ? Number((totBytes / (1024 * 1024)).toFixed(2)) : 0;
        const dlPct = totBytes > 0 ? Math.min(100, Math.round((dlBytes / totBytes) * 100)) : 0;
        const overallPct = totBytes > 0 ? Math.min(66, 5 + Math.round((dlPct / 100) * 61)) : Math.min(60, 10 + Math.round(dlMb));
        updateState({
          phase: 'downloading',
          percent: overallPct,
          downloadPercent: dlPct,
          downloadedBytes: dlBytes,
          totalBytes: totBytes,
          downloadedMb: dlMb,
          totalMb: totMb,
          statusText: totBytes > 0
            ? `กำลังดาวน์โหลด... (${dlMb.toFixed(1)} / ${totMb.toFixed(1)} MB)`
            : `กำลังดาวน์โหลด... (${dlMb.toFixed(1)} MB)`
        });
      });

      updateState({
        phase: 'verifying',
        percent: 69,
        downloadPercent: 100,
        downloadedBytes: dl.downloadedBytes,
        totalBytes: dl.totalBytes,
        downloadedMb: Number((dl.downloadedBytes / (1024 * 1024)).toFixed(2)),
        totalMb: Number((dl.totalBytes / (1024 * 1024)).toFixed(2)),
        statusText: 'กำลังตรวจสอบความถูกต้องของไฟล์...'
      });

      if (!dl.downloadedBytes || !hasZipSignature(zipPath)) {
        throw new Error('ไฟล์ที่ดาวน์โหลดไม่ใช่ไฟล์ ZIP ที่สมบูรณ์ กรุณาลองใหม่อีกครั้ง');
      }

      if (dl.expectedSha256) {
        if (dl.actualSha256.toLowerCase() !== dl.expectedSha256.toLowerCase()) {
          throw new Error('การตรวจสอบความถูกต้องของไฟล์ไม่ตรงกัน (ไฟล์อาจเสียหายระหว่างดาวน์โหลด) กรุณาลองใหม่อีกครั้ง');
        }
      }

      updateState({
        phase: 'extracting',
        percent: 74,
        statusText: 'กำลังติดตั้งทับโฟลเดอร์เดิม (รักษาข้อมูลผู้ใช้ 100%)...'
      });

      await extractZipArchive(zipPath, extractDir);
      const stageRoot = resolveExtractedRoot(extractDir);

      updateState({
        phase: 'installing',
        percent: 82,
        statusText: 'กำลังติดตั้งทับโฟลเดอร์เดิม (รักษาข้อมูลผู้ใช้ 100%)...'
      });

      const installRes = installReleaseFiles(stageRoot, appRoot, (done, total) => {
        const pct = 82 + Math.round((done / Math.max(1, total)) * 8);
        updateState({
          phase: 'installing',
          percent: Math.min(90, pct),
          installedCount: done,
          statusText: 'กำลังติดตั้งทับโฟลเดอร์เดิม (รักษาข้อมูลผู้ใช้ 100%)...'
        });
      });

      updateState({
        phase: 'restarting',
        percent: 94,
        installedCount: installRes.installed.length,
        deferredCount: installRes.deferredFiles.length,
        statusText: 'กำลังเปิด Manager เวอร์ชันใหม่...'
      });

      let handoffInfo = null;
      if (spawnHandoff) {
        handoffInfo = await launchDetachedHandoff({
          appRoot,
          stageRoot,
          workDir,
          deferredFiles: installRes.deferredFiles,
          launchAfter: true,
          tmpBaseDir
        });
        handedOff = true;
      }

      if (onHandoff) {
        await onHandoff({
          appRoot,
          stageRoot,
          workDir,
          installed: installRes.installed,
          deferredFiles: installRes.deferredFiles,
          handoffInfo
        });
      }

      if (exitAfterHandoff) {
        const t = setTimeout(() => {
          try { server.close(); } catch (_) {}
          process.exit(0);
        }, handoffExitDelayMs);
        t.unref();
      } else if (!handedOff) {
        try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (_) {}
      }

      return {
        success: true,
        installed: installRes.installed,
        deferredFiles: installRes.deferredFiles,
        handoffInfo
      };
    } catch (err) {
      if (!handedOff) {
        try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (_) {}
      }
      const msg = (err && err.message) ? err.message : 'เกิดข้อผิดพลาดระหว่างการอัปเกรดอัตโนมัติ';
      updateState({
        phase: 'error',
        statusText: 'อัปเกรดอัตโนมัติไม่สำเร็จ',
        error: msg
      });
      return { success: false, error: msg };
    } finally {
      activeUpgradePromise = null;
    }
  }

  function startUpgrade() {
    if (activeUpgradePromise || ['downloading', 'verifying', 'extracting', 'installing', 'restarting'].includes(state.phase)) {
      return { started: false, alreadyRunning: true, promise: activeUpgradePromise };
    }
    activeUpgradePromise = runUpgradePipeline();
    return { started: true, alreadyRunning: false, promise: activeUpgradePromise };
  }

  const server = http.createServer((req, res) => {
    let urlObj;
    try {
      urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    } catch (_) {
      res.writeHead(400);
      return res.end('Bad Request');
    }

    const pathname = urlObj.pathname;
    const method = (req.method || 'GET').toUpperCase();

    if ((pathname === '/' || pathname === '/index.html') && (method === 'GET' || method === 'HEAD')) {
      const html = readHtml();
      const buf = Buffer.from(html, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Length': buf.length
      });
      return res.end(method === 'HEAD' ? undefined : buf);
    }

    if (pathname === '/api/legacy-upgrade/status' && method === 'GET') {
      return sendJson(res, getStatus());
    }

    if (pathname === '/api/legacy-upgrade/start' && method === 'POST') {
      req.resume();
      const started = startUpgrade();
      return sendJson(res, {
        success: true,
        started: started.started,
        alreadyRunning: started.alreadyRunning,
        status: getStatus()
      }, started.started ? 202 : 200);
    }

    // Legacy polling stubs: cause already-open legacy Manager tabs to auto-reload cleanly into the Upgrade Gate
    if (pathname === '/api/manager-update/status' && method === 'GET') {
      return sendJson(res, {
        success: true,
        enabled: false,
        mode: 'legacy-upgrade-gate',
        supervised: true,
        serverStartedAt,
        webBuild: 'legacy-upgrade-gate-v1',
        lastCheckAt: serverStartedAt,
        lastError: null,
        latest: null,
        pending: [],
        applying: false,
        lastApplied: null,
        note: '',
        upgradeRequired: true
      });
    }

    if (pathname === '/api/status' && method === 'GET') {
      return sendJson(res, {
        success: true,
        upgradeRequired: true,
        mode: 'legacy-upgrade-gate',
        serverStartedAt,
        profiles: [],
        running: 0,
        total: 0
      });
    }

    if (pathname === '/api/bot-update/status' && method === 'GET') {
      return sendJson(res, {
        success: true,
        enabled: false,
        state: 'up-to-date',
        upgradeRequired: true
      });
    }

    if (pathname.startsWith('/api/')) {
      req.resume();
      return sendJson(res, {
        success: true,
        upgradeRequired: true,
        mode: 'legacy-upgrade-gate'
      });
    }

    // Any browser HTML navigation to another path renders the Upgrade Gate
    const accept = String(req.headers.accept || '');
    if (method === 'GET' && accept.includes('text/html')) {
      const html = readHtml();
      const buf = Buffer.from(html, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Length': buf.length
      });
      return res.end(buf);
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end('Not Found');
  });

  function listen(customPort = port, customHost = host) {
    return new Promise((resolve, reject) => {
      const onError = (err) => {
        server.removeListener('listening', onListening);
        reject(err);
      };
      const onListening = () => {
        server.removeListener('error', onError);
        const addr = server.address();
        resolve({
          port: addr && typeof addr === 'object' ? addr.port : customPort,
          host: addr && typeof addr === 'object' ? addr.address : customHost
        });
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(customPort, customHost);
    });
  }

  function close() {
    return new Promise((resolve) => {
      try {
        server.close(() => resolve());
      } catch (_) {
        resolve();
      }
    });
  }

  return {
    server,
    state,
    appRoot,
    downloadUrl,
    getStatus,
    startUpgrade,
    listen,
    close
  };
}

function runSupervisor() {
  let child = null;
  let crashes = [];
  const startChild = () => {
    child = fork(__filename, process.argv.slice(2), {
      env: { ...process.env, PELICAN_SERVER_CHILD: '1' }
    });
    child.on('exit', (code) => {
      if (code === RESTART_EXIT_CODE) {
        return setTimeout(startChild, 800);
      }
      if (code === 0) {
        return process.exit(0);
      }
      crashes = crashes.filter(t => Date.now() - t < 120000);
      crashes.push(Date.now());
      if (crashes.length <= 3) {
        return setTimeout(startChild, 2000);
      }
      process.exit(code == null ? 1 : code);
    });
  };
  const stop = () => {
    try { if (child) child.kill(); } catch (_) {}
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  startChild();
}

module.exports = {
  createUpgradeServer,
  isProtectedUserDataPath,
  resolveExtractedRoot,
  collectReleaseFiles,
  installReleaseFiles,
  buildHandoffScript,
  downloadFileWithProgress,
  extractZipArchive
};

if (require.main === module) {
  if (process.env.PELICAN_SERVER_CHILD !== '1' && process.env.PMHEE_UPGRADE_GATE_NO_SUPERVISOR !== '1') {
    runSupervisor();
  } else {
    process.on('disconnect', () => process.exit(0));
    process.on('unhandledRejection', (reason) => {
      console.error('[UpgradeGate] Unhandled Rejection:', reason && reason.stack ? reason.stack : reason);
    });
    process.on('uncaughtException', (err) => {
      if (err && err.code === 'EADDRINUSE') return;
      console.error('[UpgradeGate] Uncaught Exception:', err && err.stack ? err.stack : err);
    });

    const appRoot = resolveDefaultAppRoot(__dirname);
    const instance = createUpgradeServer({ appRoot });
    instance.listen().then(({ port, host }) => {
      console.log(`[UpgradeGate] Listening on http://${host}:${port}/ (appRoot: ${appRoot})`);
      // Clear legacy manager_update_pending.json after healthy boot so legacy supervisor won't roll back
      const pendingMarker = path.join(appRoot, 'manager', 'data', 'manager_update_pending.json');
      const clearTimer = setTimeout(() => {
        try { if (fs.existsSync(pendingMarker)) fs.unlinkSync(pendingMarker); } catch (_) {}
      }, 1500);
      clearTimer.unref();
    }).catch((err) => {
      console.error('[UpgradeGate] Failed to listen:', err && err.message ? err.message : err);
      process.exit(1);
    });
  }
}
