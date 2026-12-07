'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { execFile, execFileSync } = require('child_process');

const PMHEE_BROWSER_DOWNLOAD_URL =
  process.env.PMHEE_BROWSER_DOWNLOAD_URL ||
  'https://github.com/CloakHQ/CloakBrowser/releases/download/chromium-v146.0.7680.177.5/cloakbrowser-windows-x64.zip';

const PMHEE_BROWSER_ICON_VERSION = 'v2';

function getBaseLocalDir() {
  return path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'PmheeNightcamp');
}

function getInstallDir() {
  return path.join(getBaseLocalDir(), 'pmheebrowser');
}

function getLegacyInstallDir() {
  return path.join(getBaseLocalDir(), 'cloakbrowser');
}

function getDefaultIconPath() {
  return path.join(__dirname, 'public', 'assets', 'pmhee_browser.ico');
}

function findExeInDir(dir) {
  if (!dir || !fs.existsSync(dir)) return null;
  const direct = [
    path.join(dir, 'chrome.exe'),
    path.join(dir, 'chrome-win', 'chrome.exe'),
    path.join(dir, 'chrome-win64', 'chrome.exe')
  ];
  for (const cand of direct) {
    try {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
    } catch (_) {}
  }
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const nested = path.join(dir, entry.name, 'chrome.exe');
      if (fs.existsSync(nested) && fs.statSync(nested).isFile()) return nested;
    }
  } catch (_) {}
  return null;
}

function migrateLegacyInstallDir() {
  try {
    const targetDir = getInstallDir();
    if (findExeInDir(targetDir)) return false;
    const legacyDir = getLegacyInstallDir();
    if (!findExeInDir(legacyDir)) return false;
    try {
      if (fs.existsSync(targetDir)) {
        const entries = fs.readdirSync(targetDir);
        if (entries.length === 0) fs.rmdirSync(targetDir);
      }
      fs.renameSync(legacyDir, targetDir);
      return true;
    } catch (_) {
      return false;
    }
  } catch (_) {
    return false;
  }
}

function findPmheeBrowserExe() {
  migrateLegacyInstallDir();
  const candidates = [
    getInstallDir(),
    path.join(__dirname, '..', 'bin', 'pmheebrowser'),
    getLegacyInstallDir()
  ];
  for (const dir of candidates) {
    const found = findExeInDir(dir);
    if (found) return found;
  }
  return null;
}

function isPmheeBrowserInstalled() {
  return Boolean(findPmheeBrowserExe());
}

function getIconHash(icoPath) {
  try {
    const buf = fs.readFileSync(icoPath);
    return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
  } catch (_) {
    return '';
  }
}

function patchExecutableIcon(exePath, icoPath = getDefaultIconPath()) {
  if (process.platform !== 'win32') return { ok: false, reason: 'non_windows' };
  if (!exePath || !fs.existsSync(exePath)) return { ok: false, reason: 'exe_missing' };
  if (!icoPath || !fs.existsSync(icoPath)) return { ok: false, reason: 'ico_missing' };

  const markerPath = path.join(path.dirname(exePath), '.pmhee_icon_marker');
  const expectedSig = `${PMHEE_BROWSER_ICON_VERSION}:${getIconHash(icoPath)}`;
  try {
    if (fs.existsSync(markerPath) && fs.readFileSync(markerPath, 'utf8').trim() === expectedSig) {
      return { ok: true, alreadyPatched: true };
    }
  } catch (_) {}

  const psScript = `
param([string]$TargetPath, [string]$IcoPath, [string]$Mode)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @"
using System;
using System.IO;
using System.Runtime.InteropServices;

public static class PmheeIconPatcher {
  [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  static extern IntPtr BeginUpdateResourceW(string pFileName, bool bDeleteExistingResources);

  [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  static extern bool UpdateResourceW(IntPtr hUpdate, IntPtr lpType, IntPtr lpName, ushort wLanguage, byte[] lpData, uint cbData);

  [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)]
  static extern bool UpdateResourceW(IntPtr hUpdate, IntPtr lpType, string lpName, ushort wLanguage, byte[] lpData, uint cbData);

  [DllImport("kernel32.dll", SetLastError=true)]
  static extern bool EndUpdateResourceW(IntPtr hUpdate, bool fDiscard);

  [DllImport("shell32.dll")]
  static extern void SHChangeNotify(int wEventId, uint uFlags, IntPtr dwItem1, IntPtr dwItem2);

  public static void Patch(string targetPath, string icoPath, string mode) {
    byte[] ico = File.ReadAllBytes(icoPath);
    if (ico.Length < 22) throw new Exception("Invalid ICO");
    ushort count = BitConverter.ToUInt16(ico, 4);
    if (count == 0 || ico.Length < 6 + count * 16) throw new Exception("Invalid ICO directory");

    byte[] grp = new byte[6 + count * 14];
    grp[0] = 0; grp[1] = 0;
    grp[2] = 1; grp[3] = 0;
    Buffer.BlockCopy(BitConverter.GetBytes(count), 0, grp, 4, 2);

    IntPtr hUpd = BeginUpdateResourceW(targetPath, false);
    if (hUpd == IntPtr.Zero) throw new Exception("BeginUpdateResource failed: " + Marshal.GetLastWin32Error());

    bool committed = false;
    try {
      const ushort langId = 1033;
      const ushort baseIconId = 201;
      for (int i = 0; i < count; i++) {
        int srcOff = 6 + i * 16;
        int dstOff = 6 + i * 14;
        uint imgSize = BitConverter.ToUInt32(ico, srcOff + 8);
        uint imgOff = BitConverter.ToUInt32(ico, srcOff + 12);
        if (imgOff + imgSize > ico.Length) throw new Exception("Truncated ICO image");
        byte[] imgData = new byte[imgSize];
        Buffer.BlockCopy(ico, (int)imgOff, imgData, 0, (int)imgSize);

        ushort resId = (ushort)(baseIconId + i);
        if (!UpdateResourceW(hUpd, (IntPtr)3, (IntPtr)resId, langId, imgData, (uint)imgData.Length)) {
          throw new Exception("UpdateResource RT_ICON failed: " + Marshal.GetLastWin32Error());
        }

        Buffer.BlockCopy(ico, srcOff, grp, dstOff, 12);
        Buffer.BlockCopy(BitConverter.GetBytes(resId), 0, grp, dstOff + 12, 2);
      }

      if (mode == "dll") {
        int[] intGroupIds = new int[] { 101, 102, 103, 104, 105, 106 };
        foreach (int gId in intGroupIds) {
          if (!UpdateResourceW(hUpd, (IntPtr)14, (IntPtr)gId, langId, grp, (uint)grp.Length)) {
            throw new Exception("UpdateResource RT_GROUP_ICON failed for #" + gId + ": " + Marshal.GetLastWin32Error());
          }
        }
      } else {
        string[] groupNames = new string[] { "IDR_MAINFRAME", "IDR_X001_APP_LIST", "IDR_X003_INCOGNITO" };
        foreach (string gName in groupNames) {
          if (!UpdateResourceW(hUpd, (IntPtr)14, gName, langId, grp, (uint)grp.Length)) {
            throw new Exception("UpdateResource RT_GROUP_ICON failed for " + gName + ": " + Marshal.GetLastWin32Error());
          }
        }
      }

      if (!EndUpdateResourceW(hUpd, false)) {
        throw new Exception("EndUpdateResource failed: " + Marshal.GetLastWin32Error());
      }
      committed = true;
      SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero);
    } finally {
      if (!committed) {
        try { EndUpdateResourceW(hUpd, true); } catch {}
      }
    }
  }
}
"@
[PmheeIconPatcher]::Patch($TargetPath, $IcoPath, $Mode)
Write-Output "PATCHED_OK"
`;

  const tmpPs = path.join(os.tmpdir(), `pmhee_icon_patch_${process.pid}_${Date.now()}.ps1`);
  const tmpExe = `${exePath}.iconpatch_${process.pid}.tmp`;
  const dllPath = path.join(path.dirname(exePath), 'chrome.dll');
  try {
    fs.writeFileSync(tmpPs, psScript, 'utf8');
    let exeOk = false;
    let lastErr = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        fs.copyFileSync(exePath, tmpExe);
        const out = execFileSync(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmpPs, '-TargetPath', tmpExe, '-IcoPath', icoPath, '-Mode', 'exe'],
          { timeout: 25000, windowsHide: true, encoding: 'utf8' }
        );
        if (String(out || '').includes('PATCHED_OK')) {
          fs.renameSync(tmpExe, exePath);
          exeOk = true;
          break;
        }
        lastErr = 'unexpected_exe_output';
      } catch (e) {
        lastErr = String(e?.message || 'patch_exe_failed');
        try { if (fs.existsSync(tmpExe)) fs.unlinkSync(tmpExe); } catch (_) {}
      }
    }
    if (!exeOk) {
      return { ok: false, reason: lastErr || 'patch_exe_failed' };
    }

    // Chromium loads runtime window & taskbar icons from chrome.dll (#101..#106)!
    let dllOk = !fs.existsSync(dllPath);
    if (!dllOk) {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const outDll = execFileSync(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tmpPs, '-TargetPath', dllPath, '-IcoPath', icoPath, '-Mode', 'dll'],
            { timeout: 45000, windowsHide: true, encoding: 'utf8' }
          );
          if (String(outDll || '').includes('PATCHED_OK')) {
            dllOk = true;
            break;
          }
          lastErr = 'unexpected_dll_output';
        } catch (e) {
          lastErr = String(e?.message || 'patch_dll_failed');
        }
      }
    }

    if (exeOk && dllOk) {
      try { fs.writeFileSync(markerPath, expectedSig, 'utf8'); } catch (_) {}
      return { ok: true, patched: true, dllPatched: fs.existsSync(dllPath) };
    }
    return { ok: false, reason: lastErr || 'patch_dll_failed', exePatched: exeOk, dllPatched: dllOk };
  } finally {
    try { if (fs.existsSync(tmpPs)) fs.unlinkSync(tmpPs); } catch (_) {}
    try { if (fs.existsSync(tmpExe)) fs.unlinkSync(tmpExe); } catch (_) {}
  }
}

function ensurePmheeIconPatched(exePath = findPmheeBrowserExe()) {
  if (!exePath) return { ok: false, reason: 'not_installed' };
  return patchExecutableIcon(exePath, getDefaultIconPath());
}

function createPmheeBrowserManager() {
  const state = {
    phase: 'idle', // idle | downloading | extracting | patching_icon | ready | error
    downloadedBytes: 0,
    totalBytes: 0,
    percent: 0,
    speedBps: 0,
    message: '',
    error: '',
    startedAt: 0,
    updatedAt: 0
  };

  let activePromise = null;
  let activeReq = null;
  let cancelled = false;

  function formatMB(bytes) {
    const n = Number(bytes) || 0;
    return Math.round((n / (1024 * 1024)) * 10) / 10;
  }

  function getPublicStatus() {
    const installed = isPmheeBrowserInstalled();
    if (installed && state.phase === 'idle') {
      return {
        installed: true,
        phase: 'ready',
        percent: 100,
        downloadedMB: 0,
        totalMB: 0,
        speedMBps: 0,
        message: 'Pmhee Browser ติดตั้งเรียบร้อยแล้ว พร้อมใช้งาน',
        error: ''
      };
    }
    return {
      installed,
      phase: state.phase,
      percent: state.percent,
      downloadedMB: formatMB(state.downloadedBytes),
      totalMB: formatMB(state.totalBytes),
      speedMBps: formatMB(state.speedBps),
      message: state.message,
      error: state.error
    };
  }

  function downloadFileWithRedirects(urlStr, destPath, redirectsLeft = 10) {
    return new Promise((resolve, reject) => {
      if (cancelled) return reject(new Error('ยกเลิกการดาวน์โหลดแล้ว'));
      let parsed;
      try { parsed = new URL(urlStr); } catch (_) { return reject(new Error('ลิงก์ดาวน์โหลดไม่ถูกต้อง')); }
      const mod = parsed.protocol === 'http:' ? http : https;
      const req = mod.get(urlStr, {
        headers: {
          'User-Agent': 'PmheeBrowser-Installer/1.0',
          'Accept': '*/*'
        },
        timeout: 30000
      }, (res) => {
        const code = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(code) && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) return reject(new Error('เชื่อมต่อเซิร์ฟเวอร์ดาวน์โหลดไม่สำเร็จ'));
          const nextUrl = new URL(res.headers.location, urlStr).toString();
          downloadFileWithRedirects(nextUrl, destPath, redirectsLeft - 1).then(resolve, reject);
          return;
        }
        if (code !== 200) {
          res.resume();
          return reject(new Error(`เซิร์ฟเวอร์ดาวน์โหลดตอบกลับผิดพลาด (HTTP ${code})`));
        }

        const total = parseInt(res.headers['content-length'] || '0', 10) || 0;
        state.totalBytes = total;
        state.downloadedBytes = 0;
        let lastBytes = 0;
        let lastTs = Date.now();

        const ws = fs.createWriteStream(destPath);
        res.on('data', (chunk) => {
          if (cancelled) {
            try { req.destroy(); } catch (_) {}
            try { ws.destroy(); } catch (_) {}
            return;
          }
          state.downloadedBytes += chunk.length;
          const now = Date.now();
          if (now - lastTs >= 350) {
            const dtSec = Math.max(0.1, (now - lastTs) / 1000);
            state.speedBps = Math.round((state.downloadedBytes - lastBytes) / dtSec);
            lastBytes = state.downloadedBytes;
            lastTs = now;
            if (state.totalBytes > 0) {
              state.percent = Math.min(89, Math.floor((state.downloadedBytes / state.totalBytes) * 88));
              state.message = `กำลังดาวน์โหลด Pmhee Browser... ${formatMB(state.downloadedBytes)} / ${formatMB(state.totalBytes)} MB (${Math.round((state.downloadedBytes / state.totalBytes) * 100)}%)`;
            } else {
              state.percent = Math.min(85, state.percent + 1);
              state.message = `กำลังดาวน์โหลด Pmhee Browser... ${formatMB(state.downloadedBytes)} MB`;
            }
            state.updatedAt = now;
          }
        });
        res.on('error', (err) => {
          try { ws.destroy(); } catch (_) {}
          reject(new Error('การเชื่อมต่อขาดหายระหว่างดาวน์โหลด กรุณาลองใหม่อีกครั้ง'));
        });
        ws.on('error', () => {
          try { req.destroy(); } catch (_) {}
          reject(new Error('ไม่สามารถบันทึกไฟล์ดาวน์โหลดได้ กรุณาตรวจสอบพื้นที่ดิสก์'));
        });
        ws.on('finish', () => {
          ws.close(() => {
            if (cancelled) return reject(new Error('ยกเลิกการดาวน์โหลดแล้ว'));
            resolve();
          });
        });
        res.pipe(ws);
      });
      activeReq = req;
      req.on('timeout', () => {
        try { req.destroy(); } catch (_) {}
        reject(new Error('การดาวน์โหลดหมดเวลาเชื่อมต่อ กรุณาลองใหม่อีกครั้ง'));
      });
      req.on('error', () => {
        if (cancelled) return reject(new Error('ยกเลิกการดาวน์โหลดแล้ว'));
        reject(new Error('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ดาวน์โหลดได้ กรุณาตรวจสอบอินเทอร์เน็ต'));
      });
    });
  }

  function extractZip(zipPath, extractDir) {
    return new Promise((resolve, reject) => {
      fs.mkdirSync(extractDir, { recursive: true });
      execFile('tar.exe', ['-xf', zipPath, '-C', extractDir], { timeout: 180000, windowsHide: true }, (err) => {
        if (!err && findExeInDir(extractDir)) return resolve();
        // Fallback to PowerShell Expand-Archive
        const psCmd = `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`;
        execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psCmd], { timeout: 240000, windowsHide: true }, (psErr) => {
          if (psErr) return reject(new Error('แตกไฟล์ติดตั้งไม่สำเร็จ กรุณาลองดาวน์โหลดใหม่อีกครั้ง'));
          resolve();
        });
      });
    });
  }

  function locateExtractedRoot(extractDir) {
    const exe = findExeInDir(extractDir);
    if (!exe) return null;
    return path.dirname(exe);
  }

  async function runInstallFlow() {
    cancelled = false;
    const baseDir = getBaseLocalDir();
    const installDir = getInstallDir();
    const tmpRoot = path.join(baseDir, '_pmheebrowser_tmp');
    const zipPath = path.join(tmpRoot, 'pmheebrowser.zip');
    const extractDir = path.join(tmpRoot, 'extracted');

    try {
      state.phase = 'downloading';
      state.downloadedBytes = 0;
      state.totalBytes = 0;
      state.percent = 1;
      state.speedBps = 0;
      state.error = '';
      state.startedAt = Date.now();
      state.updatedAt = Date.now();
      state.message = 'กำลังเชื่อมต่อเพื่อดาวน์โหลด Pmhee Browser...';

      fs.mkdirSync(tmpRoot, { recursive: true });
      try { if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath); } catch (_) {}
      try { if (fs.existsSync(extractDir)) fs.rmSync(extractDir, { recursive: true, force: true }); } catch (_) {}

      await downloadFileWithRedirects(PMHEE_BROWSER_DOWNLOAD_URL, zipPath);

      state.phase = 'extracting';
      state.percent = 90;
      state.speedBps = 0;
      state.message = 'กำลังติดตั้ง Pmhee Browser...';
      state.updatedAt = Date.now();

      await extractZip(zipPath, extractDir);
      const srcRoot = locateExtractedRoot(extractDir);
      if (!srcRoot) {
        throw new Error('ไฟล์ติดตั้งไม่สมบูรณ์ กรุณาลองดาวน์โหลดใหม่อีกครั้ง');
      }

      if (fs.existsSync(installDir)) {
        fs.rmSync(installDir, { recursive: true, force: true });
      }
      fs.mkdirSync(path.dirname(installDir), { recursive: true });
      try {
        fs.renameSync(srcRoot, installDir);
      } catch (_) {
        fs.cpSync(srcRoot, installDir, { recursive: true });
      }

      const finalExe = findExeInDir(installDir);
      if (!finalExe) {
        throw new Error('ไม่พบไฟล์หลักหลังติดตั้ง กรุณาลองดาวน์โหลดใหม่อีกครั้ง');
      }

      state.phase = 'patching_icon';
      state.percent = 96;
      state.message = 'กำลังตั้งค่าไอคอนและเตรียม Pmhee Browser...';
      state.updatedAt = Date.now();

      patchExecutableIcon(finalExe, getDefaultIconPath());

      state.phase = 'ready';
      state.percent = 100;
      state.error = '';
      state.message = 'ติดตั้ง Pmhee Browser เรียบร้อยแล้ว พร้อมใช้งาน!';
      state.updatedAt = Date.now();
    } catch (err) {
      state.phase = 'error';
      state.speedBps = 0;
      state.error = String(err?.message || 'ติดตั้ง Pmhee Browser ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      state.message = state.error;
      state.updatedAt = Date.now();
    } finally {
      activeReq = null;
      try { if (fs.existsSync(tmpRoot)) fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch (_) {}
    }
  }

  function startDownload() {
    if (isPmheeBrowserInstalled()) {
      ensurePmheeIconPatched();
      state.phase = 'ready';
      state.percent = 100;
      state.error = '';
      state.message = 'Pmhee Browser ติดตั้งเรียบร้อยแล้ว พร้อมใช้งาน';
      return getPublicStatus();
    }
    if (activePromise) {
      return getPublicStatus();
    }
    activePromise = runInstallFlow().finally(() => {
      activePromise = null;
    });
    return getPublicStatus();
  }

  function cancelDownload() {
    cancelled = true;
    if (activeReq) {
      try { activeReq.destroy(); } catch (_) {}
      activeReq = null;
    }
    if (state.phase === 'downloading') {
      state.phase = 'idle';
      state.percent = 0;
      state.speedBps = 0;
      state.message = 'ยกเลิกการดาวน์โหลดแล้ว';
      state.error = '';
    }
    return getPublicStatus();
  }

  return {
    getInstallDir,
    findPmheeBrowserExe,
    isPmheeBrowserInstalled,
    ensurePmheeIconPatched,
    patchExecutableIcon,
    getPublicStatus,
    startDownload,
    cancelDownload
  };
}

module.exports = {
  PMHEE_BROWSER_DOWNLOAD_URL,
  getInstallDir,
  getLegacyInstallDir,
  getDefaultIconPath,
  migrateLegacyInstallDir,
  findPmheeBrowserExe,
  isPmheeBrowserInstalled,
  patchExecutableIcon,
  ensurePmheeIconPatched,
  createPmheeBrowserManager
};
