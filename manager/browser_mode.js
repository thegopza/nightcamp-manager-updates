// manager/browser_mode.js — run game clients as windows of ONE real Chrome / Edge instead of one Electron
// app per client. All windows share one browser + GPU process (much lighter than N Electron apps).
//
// The Manager drives that browser through the Chrome DevTools Protocol (remote debugging port) and, for each
// profile, serves the same small HTTP API the Electron loader serves on profile.debugPort (/api/eval,
// /api/state, /api/window), so the rest of the Manager works unchanged.
// - each window gets window.__pmProfileId before the page runs: bot.js uses it to keep its localStorage
//   settings per profile (all windows share one browser storage)
// - bot.js (GitHub, local fallback) + msgpack are injected on every load of the game page
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const { normalizeServerName } = require('./server_switch_helper');
const pmheeBrowserManager = require('./pmhee_browser_manager');
const { DEEP_MINIMIZE_VERSION, buildDeepMinimizeBootstrapScript } = require('./deep_minimize_runtime');
const icloudWebmailHelper = require('./icloud_webmail_helper');

const GAME_URL = 'https://play.nightcamp.app/';
const BOT_URL = 'https://raw.githubusercontent.com/thegopza/nightcamp-bot/main/bot.js';
const DEFAULT_CDP_PORT = 9500;
const MAX_SCREENS_PER_DEVICE = 2;
const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/i;
function deriveMachineId(seed) {
  return crypto.createHash('sha256').update('pmhee-machine:' + String(seed || crypto.randomUUID())).digest('hex');
}

const ANDROID_DEVICE_PRESETS = [
  { model: 'Samsung Galaxy S24 Ultra (SM-S928B)', gpu: 'Adreno (TM) 750', gpuVendor: 'Qualcomm', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.8103.79 Mobile Safari/537.36', touch: 5, screen: '384x824', cores: 8, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'Samsung Galaxy S23 Ultra (SM-S918B)', gpu: 'Adreno (TM) 740', gpuVendor: 'Qualcomm', chromeMajor: '156', chromeFull: '156.0.8041.62', platformVersion: '14.0.0', ua: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.8041.62 Mobile Safari/537.36', touch: 5, screen: '384x824', cores: 8, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'Samsung Galaxy S24+ (SM-S926B)', gpu: 'Mali-G720-Immortalis MC12', gpuVendor: 'ARM', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Linux; Android 15; SM-S926B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.8103.79 Mobile Safari/537.36', touch: 5, screen: '384x832', cores: 10, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'Xiaomi 14 Pro (23116PN5BC)', gpu: 'Adreno (TM) 750', gpuVendor: 'Qualcomm', chromeMajor: '156', chromeFull: '156.0.8041.62', platformVersion: '14.0.0', ua: 'Mozilla/5.0 (Linux; Android 14; 23116PN5BC) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.8041.62 Mobile Safari/537.36', touch: 5, screen: '393x873', cores: 8, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'Xiaomi 13T Pro (23078PND5G)', gpu: 'Mali-G715-Immortalis MC11', gpuVendor: 'ARM', chromeMajor: '155', chromeFull: '155.0.7982.44', platformVersion: '14.0.0', ua: 'Mozilla/5.0 (Linux; Android 14; 23078PND5G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.7982.44 Mobile Safari/537.36', touch: 5, screen: '393x873', cores: 8, deviceMemory: 4, sampleRate: 44100, colorDepth: 24 },
  { model: 'ASUS ROG Phone 8 Pro (AI2401)', gpu: 'Adreno (TM) 750', gpuVendor: 'Qualcomm', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Linux; Android 15; ASUS_AI2401) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.8103.79 Mobile Safari/537.36', touch: 10, screen: '396x876', cores: 8, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'OnePlus 12 (CPH2581)', gpu: 'Adreno (TM) 750', gpuVendor: 'Qualcomm', chromeMajor: '156', chromeFull: '156.0.8041.62', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Linux; Android 15; CPH2581) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.8041.62 Mobile Safari/537.36', touch: 5, screen: '384x856', cores: 8, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'Google Pixel 8 Pro (GC3VE)', gpu: 'Mali-G715', gpuVendor: 'ARM', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Linux; Android 15; Pixel 8 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.8103.79 Mobile Safari/537.36', touch: 5, screen: '412x892', cores: 9, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'Vivo X100 Pro (V2309)', gpu: 'Mali-G720-Immortalis MC12', gpuVendor: 'ARM', chromeMajor: '155', chromeFull: '155.0.7982.44', platformVersion: '14.0.0', ua: 'Mozilla/5.0 (Linux; Android 14; V2309) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.7982.44 Mobile Safari/537.36', touch: 5, screen: '393x873', cores: 8, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'OPPO Find X7 Ultra (PHY110)', gpu: 'Adreno (TM) 750', gpuVendor: 'Qualcomm', chromeMajor: '156', chromeFull: '156.0.8041.62', platformVersion: '14.0.0', ua: 'Mozilla/5.0 (Linux; Android 14; PHY110) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.8041.62 Mobile Safari/537.36', touch: 5, screen: '384x856', cores: 8, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'POCO F6 Pro (23113RKC6G)', gpu: 'Adreno (TM) 740', gpuVendor: 'Qualcomm', chromeMajor: '155', chromeFull: '155.0.7982.44', platformVersion: '14.0.0', ua: 'Mozilla/5.0 (Linux; Android 14; 23113RKC6G) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.7982.44 Mobile Safari/537.36', touch: 5, screen: '393x873', cores: 8, deviceMemory: 4, sampleRate: 44100, colorDepth: 24 },
  { model: 'Samsung Galaxy A55 5G (SM-A556E)', gpu: 'Xclipse 530', gpuVendor: 'Samsung', chromeMajor: '156', chromeFull: '156.0.8041.62', platformVersion: '14.0.0', ua: 'Mozilla/5.0 (Linux; Android 14; SM-A556E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.8041.62 Mobile Safari/537.36', touch: 5, screen: '384x832', cores: 8, deviceMemory: 4, sampleRate: 48000, colorDepth: 24 },
  { model: 'Realme GT 6 (RMX3851)', gpu: 'Adreno (TM) 735', gpuVendor: 'Qualcomm', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '14.0.0', ua: 'Mozilla/5.0 (Linux; Android 14; RMX3851) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.8103.79 Mobile Safari/537.36', touch: 5, screen: '393x873', cores: 8, deviceMemory: 4, sampleRate: 48000, colorDepth: 24 },
  { model: 'Samsung Galaxy Tab S9 Ultra (SM-X910)', gpu: 'Adreno (TM) 740', gpuVendor: 'Qualcomm', chromeMajor: '156', chromeFull: '156.0.8041.62', platformVersion: '14.0.0', ua: 'Mozilla/5.0 (Linux; Android 14; SM-X910) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.8041.62 Safari/537.36', touch: 10, screen: '960x1524', cores: 8, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'Xiaomi Pad 6S Pro (24018RPACC)', gpu: 'Adreno (TM) 740', gpuVendor: 'Qualcomm', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '14.0.0', ua: 'Mozilla/5.0 (Linux; Android 14; 24018RPACC) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.8103.79 Safari/537.36', touch: 10, screen: '1000x1500', cores: 8, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'RedMagic 9 Pro (NX769J)', gpu: 'Adreno (TM) 750', gpuVendor: 'Qualcomm', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Linux; Android 15; NX769J) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.8103.79 Mobile Safari/537.36', touch: 10, screen: '400x892', cores: 8, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 }
];

const PC_DEVICE_PRESETS = [
  { model: 'Windows PC · RTX 4060', gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 (0x00002882) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (NVIDIA)', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36', touch: 0, screen: '1920x1080', cores: 12, deviceMemory: 16, sampleRate: 48000, colorDepth: 24 },
  { model: 'Windows PC · RTX 3060', gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002504) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (NVIDIA)', chromeMajor: '156', chromeFull: '156.0.8041.62', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36', touch: 0, screen: '1920x1080', cores: 6, deviceMemory: 16, sampleRate: 48000, colorDepth: 24 },
  { model: 'Windows PC · RTX 4070 Super', gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 SUPER (0x00002783) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (NVIDIA)', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36', touch: 0, screen: '2560x1440', cores: 16, deviceMemory: 32, sampleRate: 48000, colorDepth: 30 },
  { model: 'Windows PC · RTX 3070', gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3070 (0x00002484) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (NVIDIA)', chromeMajor: '156', chromeFull: '156.0.8041.62', platformVersion: '10.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36', touch: 0, screen: '1920x1080', cores: 8, deviceMemory: 16, sampleRate: 44100, colorDepth: 24 },
  { model: 'Windows PC · RTX 4060 Ti', gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Ti (0x00002803) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (NVIDIA)', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36', touch: 0, screen: '1920x1080', cores: 12, deviceMemory: 16, sampleRate: 48000, colorDepth: 24 },
  { model: 'Windows PC · Radeon RX 7600', gpu: 'ANGLE (AMD, AMD Radeon RX 7600 (0x0000747E) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (AMD)', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36', touch: 0, screen: '1920x1080', cores: 6, deviceMemory: 16, sampleRate: 48000, colorDepth: 24 },
  { model: 'Windows PC · Radeon RX 6700 XT', gpu: 'ANGLE (AMD, AMD Radeon RX 6700 XT (0x000073DF) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (AMD)', chromeMajor: '155', chromeFull: '155.0.7982.44', platformVersion: '10.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36', touch: 0, screen: '2560x1440', cores: 12, deviceMemory: 32, sampleRate: 44100, colorDepth: 24 },
  { model: 'Windows PC · GTX 1660 Super', gpu: 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER (0x000021C4) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (NVIDIA)', chromeMajor: '155', chromeFull: '155.0.7982.44', platformVersion: '10.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36', touch: 0, screen: '1920x1080', cores: 4, deviceMemory: 8, sampleRate: 44100, colorDepth: 24 },
  { model: 'Windows PC · RTX 3050', gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 (0x00002507) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (NVIDIA)', chromeMajor: '156', chromeFull: '156.0.8041.62', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36', touch: 0, screen: '1920x1080', cores: 6, deviceMemory: 8, sampleRate: 48000, colorDepth: 24 },
  { model: 'Windows PC · Intel Arc A770', gpu: 'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (Intel)', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36', touch: 0, screen: '1920x1080', cores: 8, deviceMemory: 16, sampleRate: 48000, colorDepth: 24 },
  { model: 'Windows PC · Intel Iris Xe', gpu: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (Intel)', chromeMajor: '156', chromeFull: '156.0.8041.62', platformVersion: '10.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36', touch: 0, screen: '1920x1080', cores: 4, deviceMemory: 8, sampleRate: 44100, colorDepth: 24 },
  { model: 'Windows PC · RTX 4070 Ti', gpu: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Ti (0x00002782) Direct3D11 vs_5_0 ps_5_0, D3D11)', gpuVendor: 'Google Inc. (NVIDIA)', chromeMajor: '157', chromeFull: '157.0.8103.79', platformVersion: '15.0.0', ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Safari/537.36', touch: 0, screen: '2560x1440', cores: 16, deviceMemory: 32, sampleRate: 48000, colorDepth: 30 }
];

const PC_VOICE_LANG_PACKS = [
  ['en-US'],
  ['en-US', 'th-TH'],
  ['en-GB', 'en-US'],
  ['en-GB', 'en-US', 'th-TH'],
  ['en-US', 'ja-JP'],
  ['en-US', 'th-TH', 'ja-JP'],
  ['en-US', 'zh-CN'],
  ['en-AU', 'en-US', 'th-TH']
];
const ANDROID_VOICE_LANG_PACKS = [
  ['en-US', 'th-TH'],
  ['en-GB', 'en-US', 'th-TH'],
  ['en-US'],
  ['en-US', 'th-TH', 'ja-JP'],
  ['en-US', 'th-TH', 'ko-KR']
];
const WIN_APP_FONT_POOL = [
  'Aptos', 'Century Gothic', 'Garamond', 'Gill Sans MT', 'Tw Cen MT', 'Lucida Bright', 'Bodoni MT', 'Agency FB',
  'Myriad Pro', 'Minion Pro', 'TH Sarabun New', 'TH SarabunPSK', 'Angsana New', 'Cordia New', 'Browallia New',
  'Kanit', 'Prompt', 'Sarabun', 'Noto Sans Thai', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Source Sans Pro'
];

function normalizeDevicePlatform(val, fallback = 'pc') {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'android' || s === 'mobile') return 'android';
  if (s === 'pc' || s === 'windows' || s === 'desktop') return 'pc';
  return fallback;
}

function normalizeDefaultPlatformMode(val) {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'android' || s === 'mixed' || s === 'pc') return s;
  return 'pc';
}

function normalizeJailAutoCloseMode(v) {
  const s = String(v || '').trim().toLowerCase();
  if (s === 'same_ip' || s === 'all_ips') return s;
  return 'off';
}

function resolveDeviceSpec(deviceId, platform = 'pc') {
  const plat = normalizeDevicePlatform(platform, 'pc');
  const presets = plat === 'android' ? ANDROID_DEVICE_PRESETS : PC_DEVICE_PRESETS;
  const seedStr = `${plat}:${String(deviceId || 'default').toLowerCase()}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const h1 = hash >>> 0;
  let h2 = Math.imul(h1 ^ 0x9e3779b9, 16777619) >>> 0;
  const idx = h1 % presets.length;
  const picked = presets[idx] || presets[0];
  const isWin11 = plat !== 'android' && parseInt(String(picked.platformVersion || '15.0.0').split('.')[0], 10) >= 13;
  const voicePacks = plat === 'android' ? ANDROID_VOICE_LANG_PACKS : PC_VOICE_LANG_PACKS;
  const voiceLangs = voicePacks[h2 % voicePacks.length] || voicePacks[0];

  // Build OS-accurate installed font set (strictly NO macOS fonts on Windows/Android!)
  const installedFonts = [];
  if (plat === 'android') {
    installedFonts.push('Roboto');
    if ((h2 & 1) === 0) installedFonts.push('Noto Sans Thai');
  } else {
    // Windows core OS fonts (indices 0..11 of NC.Machine.FONT_OS)
    if (isWin11) {
      installedFonts.push('Segoe UI Variable Display', 'Segoe Fluent Icons');
      if ((h2 & 1) === 0) installedFonts.push('Cascadia Code');
    } else if ((h2 & 3) === 0) {
      installedFonts.push('Cascadia Code');
    }
    installedFonts.push('Bahnschrift', 'Ink Free', 'Sitka Text', 'Segoe UI Emoji', 'Leelawadee UI', 'Nirmala UI', 'Gadugi', 'Javanese Text');
    if ((h2 & 4) !== 0) installedFonts.push('HoloLens MDL2 Assets');

    // Realistic per-device subset of Office / Thai / Google fonts (indices 0..23 of NC.Machine.FONT_APP)
    // Thai Windows machines commonly have Angsana/Cordia/Browallia + varying subsets of Office/Thai/web fonts
    let fState = (h2 ^ 0x5bd1e995) >>> 0;
    const nextBit = () => { fState = (Math.imul(fState, 1664525) + 1013904223) >>> 0; return fState; };
    const alwaysThaiChance = ['Angsana New', 'Cordia New', 'Browallia New'];
    for (const f of WIN_APP_FONT_POOL) {
      const r = (nextBit() >>> 16) % 100;
      const threshold = alwaysThaiChance.includes(f) ? 75 : (f === 'TH Sarabun New' || f === 'TH SarabunPSK' ? 45 : 28);
      if (r < threshold) installedFonts.push(f);
    }
    // Ensure at least 2 app fonts so bitmask is never degenerate all-zero
    if (installedFonts.length < 11) {
      installedFonts.push('Angsana New', 'Cordia New');
    }
  }

  return {
    platform: plat,
    model: picked.model,
    gpu: picked.gpu,
    gpuVendor: picked.gpuVendor || (plat === 'android' ? 'Qualcomm' : 'Google Inc. (NVIDIA)'),
    chromeMajor: picked.chromeMajor || '157',
    chromeFull: picked.chromeFull || '157.0.8103.79',
    platformVersion: picked.platformVersion || (plat === 'android' ? '14.0.0' : '15.0.0'),
    ua: picked.ua,
    touch: picked.touch,
    screen: picked.screen,
    cores: picked.cores,
    deviceMemory: picked.deviceMemory || (plat === 'android' ? 4 : 16),
    sampleRate: picked.sampleRate || 48000,
    colorDepth: picked.colorDepth || 24,
    voiceLangs,
    installedFonts
  };
}

const HEALTH_JS = `(() => {
  const bs = window.__pmScriptBootstrap?.status?.() || null;
  const bootstrapPhase = bs?.phase || null;
  return {
    href: location.href,
    documentId: String(performance.timeOrigin),
    ready: document.readyState,
    profileId: window.__pmProfileId || (typeof sessionStorage !== 'undefined' && sessionStorage.getItem && sessionStorage.getItem('__pmProfileId')) || null,
    deviceId: window.__pmDeviceId || null,
    machineId: window.__pmMachineId || null,
    devicePlatform: (window.__pmDeviceSpec && window.__pmDeviceSpec.platform) || null,
    deviceModel: (window.__pmDeviceSpec && window.__pmDeviceSpec.model) || null,
    deviceGpu: (window.__pmDeviceSpec && window.__pmDeviceSpec.gpu) || null,
    storageRestored: !!window.__pmStorageRestored,
    version: window.__nightcampBotVersion || window.__pelicanBotVersion || null,
    hud: !!document.getElementById('nightcamp-hud') || !!document.getElementById('pelican-hud'),
    liveHook: typeof window.__getClientLiveState === 'function',
    bootstrapPhase,
    bootstrapFailed: bootstrapPhase === 'failed',
    payloadInitialized: !!window.__pmPayloadInitialized,
    initialized: !!window.__pmPayloadInitialized || (bs && bootstrapPhase !== 'waiting') || !!window.__pmBrowserInjectionAttempted || ('__isBotRunning' in window) || typeof window.startMasterBot === 'function' || typeof window.startAutoLoop === 'function'
  };
})()`;

function findBrowser(kind, opts = null) {
  const strict = Boolean(opts && opts.strict === true);
  if (kind === 'pmhee') {
    return pmheeBrowserManager.findPmheeBrowserExe() || null;
  }
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const local = process.env.LOCALAPPDATA || '';
  const chrome = [
    path.join(pf, 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(pf86, 'Google\\Chrome\\Application\\chrome.exe'),
    path.join(local, 'Google\\Chrome\\Application\\chrome.exe')
  ];
  const edge = [
    path.join(pf86, 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(pf, 'Microsoft\\Edge\\Application\\msedge.exe'),
    path.join(local, 'Microsoft\\Edge\\Application\\msedge.exe')
  ];
  const list = strict
    ? (kind === 'edge' ? edge : chrome)
    : (kind === 'edge' ? edge.concat(chrome) : chrome.concat(edge));
  return list.find(p => { try { return fs.existsSync(p); } catch (e) { return false; } }) || null;
}

function getText(url, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http;
    const req = mod.get(url, { timeout }, res => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      let d = '';
      res.setEncoding('utf8');
      res.on('data', c => d += c);
      res.on('end', () => resolve(d));
    });
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
  });
}

function isUnverifiedCandidateAuth(cfg) {
  if (!cfg || typeof cfg !== 'object') return false;
  if (cfg.register === true) return true;
  if (cfg.registerError && String(cfg.registerError).trim() && !cfg.registerDone && !cfg.verifiedLoginAt && !cfg.userEditedAt) return true;
  if (cfg.generatedUser && !cfg.registerDone && !cfg.verifiedLoginAt && !cfg.userEditedAt) return true;
  return false;
}

function mergeAuthConfigString(existingRaw, incomingRaw) {
  if (!existingRaw) return incomingRaw;
  if (!incomingRaw) return existingRaw;
  try {
    const a = JSON.parse(existingRaw);
    const b = JSON.parse(incomingRaw);
    if (!a || typeof a !== 'object') return incomingRaw;
    if (!b || typeof b !== 'object') return existingRaw;
    const aHasCreds = Boolean(a.username && String(a.username).trim() && a.password && String(a.password).trim());
    const bHasCreds = Boolean(b.username && String(b.username).trim() && b.password && String(b.password).trim());
    const aUnverified = isUnverifiedCandidateAuth(a);
    const bUnverified = isUnverifiedCandidateAuth(b);

    // Resolve charName / charEditedAt / charClearedAt independently of userEditedAt / verifiedLoginAt!
    const aCharEditedAt = Number(a.charEditedAt) || 0;
    const aCharClearedAt = Number(a.charClearedAt) || 0;
    const bCharEditedAt = Number(b.charEditedAt) || 0;
    const bCharClearedAt = Number(b.charClearedAt) || 0;
    const aCharTs = Math.max(aCharEditedAt, aCharClearedAt);
    const bCharTs = Math.max(bCharEditedAt, bCharClearedAt);
    const bForceChar = b.forceCharName === true;
    const applyResolvedChar = (target, preferExistingOnTie) => {
      if (bForceChar || bCharTs > aCharTs) {
        target.charName = String(b.charName || '');
        target.charEditedAt = bCharEditedAt;
        target.charClearedAt = bCharClearedAt;
      } else if (aCharTs > bCharTs) {
        target.charName = String(a.charName || '');
        target.charEditedAt = aCharEditedAt;
        target.charClearedAt = aCharClearedAt;
      } else {
        // Equal timestamps: never resurrect a.charName if b was explicitly cleared
        const aCleared = aCharClearedAt > 0 && aCharClearedAt >= aCharEditedAt;
        const bCleared = bCharClearedAt > 0 && bCharClearedAt >= bCharEditedAt && !String(b.charName || '').trim();
        if (bCleared) {
          target.charName = '';
          target.charEditedAt = bCharEditedAt;
          target.charClearedAt = bCharClearedAt;
        } else if (preferExistingOnTie) {
          if (!String(target.charName || '').trim() && String(b.charName || '').trim()) {
            target.charName = String(b.charName);
          }
        } else if (a.charName && String(a.charName).trim() && !aCleared && !(b.charName && String(b.charName).trim())) {
          target.charName = a.charName;
        }
      }
      if ('forceCharName' in target) delete target.forceCharName;
      return target;
    };

    if (aHasCreds && !aUnverified && bUnverified) {
      const keep = { ...b, ...a };
      applyResolvedChar(keep, true);
      return JSON.stringify(keep);
    }
    const aStamp = Math.max(Number(a.userEditedAt) || 0, Number(a.verifiedLoginAt) || 0);
    const bStamp = Math.max(Number(b.userEditedAt) || 0, Number(b.verifiedLoginAt) || 0);
    if (aHasCreds && aStamp > 0 && bHasCreds && bStamp < aStamp && (b.generatedUser || Number(b.lastManagerPushAt) > 0)) {
      const keep = { ...b, ...a };
      applyResolvedChar(keep, true);
      return JSON.stringify(keep);
    }
    const out = { ...a, ...b };
    if (a.username && String(a.username).trim() && !(b.username && String(b.username).trim())) {
      out.username = a.username;
      if (a.enabled) out.enabled = true;
    }
    if (a.password && String(a.password).trim() && !(b.password && String(b.password).trim())) {
      out.password = a.password;
      if (a.enabled) out.enabled = true;
    }
    applyResolvedChar(out, false);
    return JSON.stringify(out);
  } catch (_) {
    return incomingRaw;
  }
}

function isStubSellWhitelist(wl) {
  const s = String(wl || '').trim();
  return !s || s === 'Halloween Candy, Golden Pumpkin' || s === 'Phracon, Rough Elunium, Enchant Rune, Composite Bow, Crossbow, Gakkung, Hunter Bow';
}

function isSellStorageKey(k) {
  return typeof k === 'string' && (
    k.endsWith('__sell_cfg') ||
    k === 'pelican_sell_cfg' ||
    k.endsWith('__nc_sell_cfg') ||
    k === 'pelican_nc_sell_cfg'
  );
}

function getSellCfgUserSavedAt(rawOrObj) {
  try {
    const obj = typeof rawOrObj === 'string' ? JSON.parse(rawOrObj) : rawOrObj;
    if (!obj || typeof obj !== 'object') return 0;
    const n = Number(obj.__userSavedAt);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch (_) {
    return 0;
  }
}

function mergeSellConfigString(existingRaw, incomingRaw) {
  if (!existingRaw) return incomingRaw;
  if (!incomingRaw) return existingRaw;
  try {
    const a = JSON.parse(existingRaw);
    const b = JSON.parse(incomingRaw);
    if (!a || typeof a !== 'object') return incomingRaw;
    if (!b || typeof b !== 'object') return existingRaw;
    const aTs = getSellCfgUserSavedAt(a);
    const bTs = getSellCfgUserSavedAt(b);
    if (aTs > 0 && (bTs === 0 || bTs < aTs)) {
      return existingRaw;
    }
    if (bTs > 0 && bTs >= aTs) {
      return incomingRaw;
    }
    const aComplete = typeof a.weaponRarity === 'string' && typeof a.armorRarity === 'string' && Object.keys(a).length >= 8;
    const bComplete = typeof b.weaponRarity === 'string' && typeof b.armorRarity === 'string' && Object.keys(b).length >= 8;
    if (aComplete && !bComplete) {
      const out = { ...a, ...b };
      if (a.whitelist && String(a.whitelist).length > 50 && isStubSellWhitelist(b.whitelist)) {
        out.whitelist = a.whitelist;
      }
      if (a.forceSellList && String(a.forceSellList).trim() && !(b.forceSellList && String(b.forceSellList).trim())) {
        out.forceSellList = a.forceSellList;
      }
      if (a.statsFilter && typeof a.statsFilter === 'object' && (!b.statsFilter || typeof b.statsFilter !== 'object')) {
        out.statsFilter = a.statsFilter;
      }
      return JSON.stringify(out);
    }
    if (aComplete && bComplete && !b.__userSavedAt && isStubSellWhitelist(b.whitelist) && a.whitelist && String(a.whitelist).length > 80 && b.weaponRarity === 'normal' && b.armorRarity === 'normal' && !b.forceSellList) {
      return existingRaw;
    }
    return incomingRaw;
  } catch (_) {
    return incomingRaw;
  }
}

function readVarint(buf, offset, limit) {
  let res = 0, shift = 0, pos = offset;
  const end = limit !== undefined ? limit : buf.length;
  while (pos < end) {
    const b = buf[pos++];
    res += (b & 0x7f) * Math.pow(2, shift);
    if ((b & 0x80) === 0) return { val: res, next: pos };
    shift += 7;
    if (shift > 49) return null;
  }
  return null;
}

function snappyUncompress(comp) {
  const hdr = readVarint(comp, 0);
  if (!hdr || hdr.val <= 0 || hdr.val > 8 * 1024 * 1024) return null;
  const out = Buffer.allocUnsafe(hdr.val);
  let ip = hdr.next, op = 0;
  while (ip < comp.length && op < out.length) {
    const tag = comp[ip++];
    const type = tag & 0x03;
    if (type === 0) {
      let len = (tag >> 2) + 1;
      if (len > 60) {
        const extraBytes = len - 60;
        if (ip + extraBytes > comp.length) return null;
        len = 0;
        for (let i = 0; i < extraBytes; i++) len |= comp[ip++] << (8 * i);
        len += 1;
      }
      if (ip + len > comp.length || op + len > out.length) return null;
      comp.copy(out, op, ip, ip + len);
      ip += len;
      op += len;
    } else {
      let len = 0, offset = 0;
      if (type === 1) {
        len = ((tag >> 2) & 0x07) + 4;
        if (ip >= comp.length) return null;
        offset = ((tag & 0xe0) << 3) | comp[ip++];
      } else if (type === 2) {
        len = (tag >> 2) + 1;
        if (ip + 2 > comp.length) return null;
        offset = comp[ip] | (comp[ip + 1] << 8);
        ip += 2;
      } else {
        len = (tag >> 2) + 1;
        if (ip + 4 > comp.length) return null;
        offset = (comp[ip] | (comp[ip + 1] << 8) | (comp[ip + 2] << 16) | (comp[ip + 3] << 24)) >>> 0;
        ip += 4;
      }
      if (offset <= 0 || offset > op || op + len > out.length) return null;
      for (let i = 0; i < len; i++) {
        out[op] = out[op - offset];
        op++;
      }
    }
  }
  return op === out.length ? out : null;
}

function decodeChromiumString(buf) {
  if (!buf || buf.length === 0) return '';
  if (buf[0] === 0) return buf.subarray(1).toString('utf16le');
  if (buf[0] === 1) return buf.subarray(1).toString('latin1');
  return buf.toString('utf8');
}

function decodeLevelDbKeyAndVal(rawKey, rawVal, isWal) {
  const userKey = (!isWal && rawKey.length >= 8) ? rawKey.subarray(0, rawKey.length - 8) : rawKey;
  const sep = userKey.indexOf(0x00);
  if (sep === -1 || sep + 1 >= userKey.length) return null;
  const keyPart = userKey.subarray(sep + 1);
  return { kStr: decodeChromiumString(keyPart), vStr: decodeChromiumString(rawVal) };
}

function extractPelicanStorageFromLevelDb(levelDbDir, fallbackProfileId = null) {
  const byProfile = {};
  const unprefixed = {};
  const authHistoryByProfile = {};
  const unprefixedAuthHistory = [];
  let totalKeys = 0;
  if (!levelDbDir || !fs.existsSync(levelDbDir)) return { byProfile, unprefixed, authHistoryByProfile, unprefixedAuthHistory, totalKeys };
  const recordAuthHistory = (pid, vStr) => {
    try {
      const parsed = JSON.parse(vStr);
      if (!parsed || typeof parsed !== 'object') return;
      const username = String(parsed.username || '').trim();
      const password = String(parsed.password || '').trim();
      const charName = String(parsed.charName || '').trim();
      if (!username && !password) return;
      const item = {
        username,
        password,
        charName,
        generatedUser: Boolean(parsed.generatedUser),
        register: Boolean(parsed.register),
        registerDone: Boolean(parsed.registerDone),
        registerError: String(parsed.registerError || ''),
        verifiedLoginAt: Number(parsed.verifiedLoginAt) || 0,
        userEditedAt: Number(parsed.userEditedAt) || 0
      };
      const sig = username + ':' + password;
      if (pid) {
        if (!authHistoryByProfile[pid]) authHistoryByProfile[pid] = [];
        const existingIdx = authHistoryByProfile[pid].findIndex(x => (x.username + ':' + x.password) === sig);
        if (existingIdx === -1) authHistoryByProfile[pid].push(item);
        else authHistoryByProfile[pid][existingIdx] = { ...authHistoryByProfile[pid][existingIdx], ...item };
      } else {
        const existingIdx = unprefixedAuthHistory.findIndex(x => (x.username + ':' + x.password) === sig);
        if (existingIdx === -1) unprefixedAuthHistory.push(item);
        else unprefixedAuthHistory[existingIdx] = { ...unprefixedAuthHistory[existingIdx], ...item };
      }
    } catch (_) {}
  };
  const recordEntry = (kStr, vStr) => {
    if (!kStr || typeof vStr !== 'string' || !kStr.startsWith('pelican_')) return;
    const isAuth = kStr.endsWith('__auth_cfg') || kStr === 'pelican_auth_cfg';
    const isSell = isSellStorageKey(kStr);
    const m = kStr.match(/^pelican_((?:profile|af)_[a-zA-Z0-9_]+)__/);
    if (m && m[1]) {
      const pid = m[1];
      if (!byProfile[pid]) byProfile[pid] = {};
      if (isAuth) recordAuthHistory(pid, vStr);
      if (isAuth && byProfile[pid][kStr]) {
        byProfile[pid][kStr] = mergeAuthConfigString(byProfile[pid][kStr], vStr);
      } else if (isSell && byProfile[pid][kStr]) {
        byProfile[pid][kStr] = mergeSellConfigString(byProfile[pid][kStr], vStr);
      } else {
        byProfile[pid][kStr] = vStr;
      }
      totalKeys++;
    } else {
      if (isAuth) recordAuthHistory(fallbackProfileId || null, vStr);
      if (isAuth && unprefixed[kStr]) {
        unprefixed[kStr] = mergeAuthConfigString(unprefixed[kStr], vStr);
      } else if (isSell && unprefixed[kStr]) {
        unprefixed[kStr] = mergeSellConfigString(unprefixed[kStr], vStr);
      } else {
        unprefixed[kStr] = vStr;
      }
      if (fallbackProfileId) {
        if (!byProfile[fallbackProfileId]) byProfile[fallbackProfileId] = {};
        if (isAuth && byProfile[fallbackProfileId][kStr]) {
          byProfile[fallbackProfileId][kStr] = mergeAuthConfigString(byProfile[fallbackProfileId][kStr], vStr);
        } else if (isSell && byProfile[fallbackProfileId][kStr]) {
          byProfile[fallbackProfileId][kStr] = mergeSellConfigString(byProfile[fallbackProfileId][kStr], vStr);
        } else {
          byProfile[fallbackProfileId][kStr] = vStr;
        }
      }
      totalKeys++;
    }
  };

  try {
    const files = fs.readdirSync(levelDbDir).filter(f => f.endsWith('.ldb') || f.endsWith('.log')).sort();
    for (const f of files) {
      try {
        const buf = fs.readFileSync(path.join(levelDbDir, f));
        if (f.endsWith('.ldb')) {
          if (buf.length < 48) continue;
          const footer = buf.subarray(buf.length - 48);
          const mhOff = readVarint(footer, 0);
          const mhSz = mhOff ? readVarint(footer, mhOff.next) : null;
          const ihOff = mhSz ? readVarint(footer, mhSz.next) : null;
          const ihSz = ihOff ? readVarint(footer, ihOff.next) : null;
          if (!ihOff || !ihSz || ihOff.val + ihSz.val + 1 > buf.length) continue;
          let idxBlock = buf.subarray(ihOff.val, ihOff.val + ihSz.val);
          if (buf[ihOff.val + ihSz.val] === 1) idxBlock = snappyUncompress(idxBlock) || idxBlock;
          if (!idxBlock || idxBlock.length < 4) continue;
          const idxRestarts = idxBlock.readUInt32LE(idxBlock.length - 4);
          const idxLimit = idxBlock.length - 4 - idxRestarts * 4;
          let pos = 0;
          while (pos < idxLimit) {
            const s = readVarint(idxBlock, pos, idxLimit); if (!s) break;
            const u = readVarint(idxBlock, s.next, idxLimit); if (!u) break;
            const v = readVarint(idxBlock, u.next, idxLimit); if (!v) break;
            pos = v.next;
            if (pos + u.val + v.val > idxLimit) break;
            const hBuf = idxBlock.subarray(pos + u.val, pos + u.val + v.val);
            pos += u.val + v.val;
            const bOff = readVarint(hBuf, 0);
            const bSz = bOff ? readVarint(hBuf, bOff.next) : null;
            if (!bOff || !bSz || bOff.val + bSz.val + 1 > buf.length) continue;
            let dBlock = buf.subarray(bOff.val, bOff.val + bSz.val);
            if (buf[bOff.val + bSz.val] === 1) dBlock = snappyUncompress(dBlock);
            if (!dBlock || dBlock.length < 4) continue;
            const numRestarts = dBlock.readUInt32LE(dBlock.length - 4);
            const dLimit = dBlock.length - 4 - numRestarts * 4;
            let dPos = 0, lastKey = Buffer.alloc(0);
            while (dPos < dLimit) {
              const ds = readVarint(dBlock, dPos, dLimit); if (!ds) break;
              const du = readVarint(dBlock, ds.next, dLimit); if (!du) break;
              const dv = readVarint(dBlock, du.next, dLimit); if (!dv) break;
              dPos = dv.next;
              if (ds.val > lastKey.length || dPos + du.val + dv.val > dLimit) break;
              const key = Buffer.concat([lastKey.subarray(0, ds.val), dBlock.subarray(dPos, dPos + du.val)]);
              const val = dBlock.subarray(dPos + du.val, dPos + du.val + dv.val);
              dPos += du.val + dv.val;
              lastKey = key;
              const kv = decodeLevelDbKeyAndVal(key, val, false);
              if (kv) recordEntry(kv.kStr, kv.vStr);
            }
          }
        } else if (f.endsWith('.log')) {
          const BLOCK_SIZE = 32768;
          let blockOffset = 0;
          let pendingChunks = [];
          const parseBatch = (batch) => {
            if (!batch || batch.length < 12) return;
            let pos = 12;
            while (pos < batch.length) {
              const recType = batch[pos++];
              if (recType === 1) {
                const kLen = readVarint(batch, pos); if (!kLen) break;
                pos = kLen.next;
                if (pos + kLen.val > batch.length) break;
                const key = batch.subarray(pos, pos + kLen.val);
                pos += kLen.val;
                const vLen = readVarint(batch, pos); if (!vLen) break;
                pos = vLen.next;
                if (pos + vLen.val > batch.length) break;
                const val = batch.subarray(pos, pos + vLen.val);
                pos += vLen.val;
                const kv = decodeLevelDbKeyAndVal(key, val, true);
                if (kv) recordEntry(kv.kStr, kv.vStr);
              } else if (recType === 0) {
                const kLen = readVarint(batch, pos); if (!kLen) break;
                pos = kLen.next + kLen.val;
              } else {
                break;
              }
            }
          };
          while (blockOffset < buf.length) {
            const blockEnd = Math.min(buf.length, blockOffset + BLOCK_SIZE);
            let pos = blockOffset;
            while (pos + 7 <= blockEnd) {
              const len = buf[pos + 4] | (buf[pos + 5] << 8);
              const type = buf[pos + 6];
              if (type === 0 || len === 0 || pos + 7 + len > blockEnd) break;
              const chunk = buf.subarray(pos + 7, pos + 7 + len);
              pos += 7 + len;
              if (type === 1) {
                parseBatch(chunk);
                pendingChunks = [];
              } else if (type === 2) {
                pendingChunks = [chunk];
              } else if (type === 3 && pendingChunks.length > 0) {
                pendingChunks.push(chunk);
              } else if (type === 4 && pendingChunks.length > 0) {
                pendingChunks.push(chunk);
                parseBatch(Buffer.concat(pendingChunks));
                pendingChunks = [];
              }
            }
            blockOffset += BLOCK_SIZE;
          }
        }
        try {
          const textAscii = buf.toString('utf8');
          const re = /\{[^{}]{0,400}"username"\s*:\s*"([^"]{1,64})"[^{}]{0,400}"password"\s*:\s*"([^"]{1,64})"[^{}]{0,400}\}/g;
          let m;
          while ((m = re.exec(textAscii)) !== null) {
            recordAuthHistory(fallbackProfileId || null, m[0]);
          }
        } catch (_) {}
      } catch (_) {}
    }
  } catch (_) {}
  return { byProfile, unprefixed, authHistoryByProfile, unprefixedAuthHistory, totalKeys };
}

function createBrowserMode({ rootDir, sessionsDir, dataDir: dataDirArg = null, getSettings, loadProfiles, preferLocalBot, cdpPort = DEFAULT_CDP_PORT, browserUserDataDir, gameUrl = GAME_URL, profileScriptSource, screenProxy, assetCache, managerPort = Number(process.env.NIGHTCAMP_PORT) || 3891 }) {
  if(!Number.isInteger(cdpPort)||cdpPort<1024||cdpPort>65535)throw Error('INVALID_CDP_PORT');
  const CDP_PORT = cdpPort;
  const effectiveAssetCache = assetCache || screenProxy?.assetCache || null;
  const isGameUrl=value=>{try{return new URL(value).origin===new URL(gameUrl).origin;}catch(_){return false;}};
  const userDataDir = browserUserDataDir || path.join(sessionsDir, '_browser');
  const storageDir = (sessionsDir && sessionsDir !== 'fake') ? path.join(sessionsDir, '_browser_storage') : null;
  const dataDir = dataDirArg || ((sessionsDir && sessionsDir !== 'fake') ? path.join(__dirname, 'data') : null);
  const localBotPath = path.join(rootDir, 'bot.js');
  let browserProc = null;
  let ws = null, wsReady = null, nextId = 1;
  let detectedBrowserBrand = null; // { kind: 'chrome'|'edge', major: '146', full: '146.0.7680.177' }
  const pending = new Map();            // CDP call id -> {resolve, reject}
  const listeners = new Set();          // CDP event listeners
  const clients = new Map();            // profileId -> { targetId, sessionId, server, port, browserContextId }
  let startupPages = [];                // the empty window Chrome opens on start — closed once a game window exists
  const portServers = new Map();        // port -> proxy server (one per port, even if a client object went stale)
  let rediscovering = null;
  let lastRediscoverSuccessAt = 0;
  let started = false, reconnectTimer = null, reconnectDelay = 1000, monitorTimer = null, turnstileAutoClickInterval = null, proxyAutoRecoveryInterval = null;
  let proxyAutoRecoveryInFlight = false;
  const stuckSinceByProfile = new Map(); // profileId -> { caseType, thresholdMs, reasonCode, reasonThai, detail, since }
  const lastAutoRecoverAtByProfile = new Map(); // profileId -> timestamp ms
  const autoRecoverTimestampsByProfile = new Map(); // profileId -> number[] (1h window)
  const loadingStuckTimestampsByProfile = new Map(); // profileId -> number[] (1h window)
  let deepMinimizeActive = false;
  let deepMinimizeSince = 0;
  const DEEP_MINIMIZE_BOOTSTRAP_JS = buildDeepMinimizeBootstrapScript();

  const isBetaModeEnabled = () => Boolean(typeof getSettings === 'function' && getSettings()?.betaMode === true);
  let _betaRuntimeMod = null;
  function getBetaRuntime() {
    if (_betaRuntimeMod) return _betaRuntimeMod;
    try {
      _betaRuntimeMod = require('./beta_runtime');
    } catch (_) {
      return null;
    }
    return _betaRuntimeMod;
  }
  function loadBetaClientSourceSafe() {
    try {
      const rt = getBetaRuntime();
      if (rt && typeof rt.getBetaClientSource === 'function') {
        const src = rt.getBetaClientSource();
        if (typeof src === 'string' && src.length > 0) return src;
      }
    } catch (e) {
      console.warn('[BrowserMode] Failed to load beta_client.js:', e && e.message || e);
    }
    return '';
  }

  async function runBatched(items, batchSize, fn, yieldMs = 0) {
    const arr = Array.isArray(items) ? items : Array.from(items || []);
    const size = Math.max(1, Number(batchSize) || 8);
    const delay = Math.max(0, Number(yieldMs) || 0);
    for (let i = 0; i < arr.length; i += size) {
      await Promise.all(arr.slice(i, i + size).map(fn));
      if (delay > 0 && i + size < arr.length) {
        await new Promise(r => setTimeout(r, delay));
      }
    }
  }

  let rendererPriorityTimer = null;
  function setRendererProcessPriority(belowNormal = true) {
    if (!isRealSession || process.platform !== 'win32' || typeof execFile !== 'function') return;
    try {
      const portFlag = `--remote-debugging-port=${CDP_PORT}`;
      const targetPriority = belowNormal ? 'BelowNormal' : 'Normal';
      const psCmd = `
        $main = Get-CimInstance Win32_Process -Filter "Name = 'chrome.exe' OR Name = 'msedge.exe'" -ErrorAction SilentlyContinue | Where-Object {
          $_.CommandLine -and $_.CommandLine.IndexOf('${portFlag}', [System.StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notmatch '--type='
        } | Select-Object -First 1
        if ($main) {
          Get-CimInstance Win32_Process -Filter "ParentProcessId = $($main.ProcessId)" -ErrorAction SilentlyContinue | Where-Object {
            $_.CommandLine -and $_.CommandLine -match '--type=renderer'
          } | ForEach-Object {
            try { (Get-Process -Id $_.ProcessId -ErrorAction Stop).PriorityClass = '${targetPriority}' } catch {}
          }
        }
      `;
      execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psCmd], { timeout: 5000, windowsHide: true }, () => {});
    } catch (_) {}
  }

  function scheduleRendererProcessPriority(belowNormal = true, delayMs = 2500) {
    if (rendererPriorityTimer) {
      clearTimeout(rendererPriorityTimer);
      rendererPriorityTimer = null;
    }
    const waitMs = Math.max(0, Number(delayMs) || 0);
    if (waitMs <= 0) {
      setRendererProcessPriority(belowNormal);
      return;
    }
    rendererPriorityTimer = setTimeout(() => {
      rendererPriorityTimer = null;
      if (!started) return;
      if (belowNormal && !deepMinimizeActive) return;
      setRendererProcessPriority(belowNormal);
    }, waitMs);
    rendererPriorityTimer.unref?.();
  }

  function isPreGameClientState(st) {
    if (!st || typeof st !== 'object') return true;
    if (st.captchaModalOpen) return true;
    if (st.screenPhase && st.screenPhase !== 'in_game') return true;
    return false;
  }

  function recordClientBoundsState(c, bounds) {
    if (!c || !bounds || typeof bounds !== 'object') return;
    const wsState = String(bounds.windowState || '').toLowerCase();
    if (wsState === 'maximized' || wsState === 'normal') {
      c.lastNonMinimizedState = wsState;
    }
    if (wsState === 'minimized' || wsState === 'maximized' || wsState === 'fullscreen' || wsState === 'normal') {
      c.osWindowState = wsState;
    }
  }

  function isValidRestorableBounds(bounds) {
    if (!bounds || typeof bounds !== 'object') return false;
    const left = Number(bounds.left);
    const top = Number(bounds.top);
    const width = Number(bounds.width);
    const height = Number(bounds.height);
    if (!Number.isFinite(left) || !Number.isFinite(top) || !Number.isFinite(width) || !Number.isFinite(height)) {
      return false;
    }
    if (left <= -10000 || top <= -10000) return false;
    if (width < 200 || height < 150) return false;
    return true;
  }

  function countMinimizedActiveClients() {
    let minCount = 0;
    for (const cli of clients.values()) {
      if (!cli || stoppedProfiles.has(cli.profileId)) continue;
      const st = cli.lastGoodState;
      let isMin;
      if (st && st.docHidden === false) {
        isMin = false;
      } else if (st && typeof st.deepMinimized === 'boolean') {
        isMin = st.deepMinimized;
      } else {
        isMin = Boolean(cli.deepMinimized || cli.osWindowState === 'minimized');
      }
      if (isMin) minCount++;
    }
    return minCount;
  }

  function maybeDisarmDeepMinimizeIfNoneMinimized() {
    if (!deepMinimizeActive) return false;
    if (countMinimizedActiveClients() === 0) {
      deepMinimizeActive = false;
      deepMinimizeSince = 0;
      scheduleRendererProcessPriority(false, 0);
      return true;
    }
    return false;
  }

  async function getLiveWindowBounds(targetId, fallbackWindowId = null, timeoutMs = 4000) {
    let windowId = fallbackWindowId;
    let bounds = null;
    if (windowId !== null && windowId !== undefined) {
      const liveRes = await send('Browser.getWindowBounds', { windowId }, undefined, timeoutMs).catch(() => null);
      if (liveRes && liveRes.bounds) {
        bounds = liveRes.bounds;
        return { windowId, bounds };
      }
      windowId = null;
    }
    if (targetId) {
      const info = await send('Browser.getWindowForTarget', { targetId }, undefined, timeoutMs).catch(() => null);
      if (info && info.windowId !== undefined && info.windowId !== null) {
        windowId = info.windowId;
        bounds = info.bounds || null;
        const liveRes = await send('Browser.getWindowBounds', { windowId }, undefined, timeoutMs).catch(() => null);
        if (liveRes && liveRes.bounds) {
          bounds = liveRes.bounds;
        }
      }
    }
    return { windowId, bounds };
  }

  function syncClientDeepMinFromLiveState(c, st) {
    if (!c || !st || typeof st !== 'object') return;
    if (st.docHidden === false) {
      c.userWokeAt = Date.now();
      c.deepMinimized = false;
      if (!c.osWindowState || c.osWindowState === 'minimized') {
        c.osWindowState = c.lastNonMinimizedState === 'maximized' ? 'maximized' : 'normal';
      }
      maybeDisarmDeepMinimizeIfNoneMinimized();
      return;
    }
    if (st.deepMinimized === true) {
      c.deepMinimized = true;
      c.osWindowState = 'minimized';
    } else if (st.deepMinimized === false) {
      if (c.deepMinimized) c.userWokeAt = c.userWokeAt || Date.now();
      c.deepMinimized = false;
      if (!c.osWindowState || c.osWindowState === 'minimized') {
        c.osWindowState = c.lastNonMinimizedState === 'maximized' ? 'maximized' : 'normal';
      }
      maybeDisarmDeepMinimizeIfNoneMinimized();
    }
  }
  const stoppedProfiles = new Set(), knownTargets = new Map(), knownProxyContexts = new Map(), diagnostics = new Map();
  const migratingProxyProfiles = new Set();
  const knownTargetsFile = (sessionsDir && sessionsDir !== 'fake') ? path.join(sessionsDir, '_browser_targets.json') : null;
  const knownProxyContextsFile = (sessionsDir && sessionsDir !== 'fake') ? path.join(sessionsDir, '_browser_proxy_contexts.json') : null;
  // Which targets are running on this machine's own connection instead of a tunnel. A direct
  // context is a perfectly ordinary BrowserContext, so nothing about it can be recognised later by
  // looking at the browser: it has to be written down. Keeping it only in memory left four screens
  // stranded on the home IP across a manager restart, because the restored client had no flag and
  // the absence of a proxy read as "nothing to compare".
  const knownDirectContexts = new Map();
  const knownDirectContextsFile = (sessionsDir && sessionsDir !== 'fake') ? path.join(sessionsDir, '_browser_direct_contexts.json') : null;
  const wsUrlFile = (sessionsDir && sessionsDir !== 'fake') ? path.join(sessionsDir, '_browser_ws.json') : null;
  const customIpFile = (sessionsDir && sessionsDir !== 'fake') ? path.join(sessionsDir, '_custom_ip_device_groups.json') : null;
  const isRealSession = Boolean(sessionsDir && sessionsDir !== 'fake');
  const profileDeviceIds = new Map();
  const profileMachineIds = new Map();
  const profileDeviceGroupIndex = new Map();
  const profileDeviceSpecs = new Map();
  const deviceMachineMap = new Map();
  const usedDeviceIds = new Set();
  const usedMachineIds = new Set();
  let deviceIdsInitialized = false;
  let lastGroupedOrderSignature = '';
  let lastRebalanceAt = 0;
  let lastRebalanceQuickKey = '';
  let customIpConfigVersion = 0;

  // Anti-Clone Hardware Guard: if this folder was copied/cloned to another PC (different MachineGuid),
  // automatically strip the old PC's spoofed Device/Machine IDs and stale browser target files so the cloned PC
  // mints fresh Device/Machine IDs and never collides with the original PC.
  if (storageDir) {
    try {
      let currentHwId = (screenProxy && typeof screenProxy.getMachineHwid === 'function') ? screenProxy.getMachineHwid() : '';
      if (!currentHwId) {
        let rawGuid = '';
        try {
          const { execSync } = require('child_process');
          const regOut = execSync('reg query HKLM\\SOFTWARE\\Microsoft\\Cryptography /v MachineGuid', { encoding: 'utf8', windowsHide: true });
          rawGuid = regOut.match(/MachineGuid\s+REG_SZ\s+([a-f0-9-]+)/i)?.[1]?.toUpperCase() || '';
        } catch (_) {}
        currentHwId = crypto.createHash('sha256').update('PMhee.MachineFingerprint.v1|' + (rawGuid || require('os').hostname().toUpperCase())).digest('hex').toUpperCase();
      }
      fs.mkdirSync(storageDir, { recursive: true });
      const ownerFile = path.join(storageDir, '_machine_owner.json');
      let savedOwner = null;
      if (fs.existsSync(ownerFile)) {
        try { savedOwner = JSON.parse(fs.readFileSync(ownerFile, 'utf8')); } catch (_) {}
      }
      if (savedOwner && savedOwner.machineHwid && savedOwner.machineHwid !== currentHwId) {
        console.warn('[Anti-Clone Guard] 🛡️ ตรวจพบการคัดลอกโฟลเดอร์แอพมาจากเครื่องอื่น -> รีเซ็ต Device ID / Machine ID ยกชุดสำหรับเครื่องใหม่เพื่อป้องกันการชนกัน!');
        const files = fs.readdirSync(storageDir).filter(f => f.endsWith('.json') && f !== '_machine_owner.json');
        for (const f of files) {
          try {
            const fp = path.join(storageDir, f);
            const obj = JSON.parse(fs.readFileSync(fp, 'utf8'));
            if (obj && typeof obj === 'object') {
              let modified = false;
              for (const k of Object.keys(obj)) {
                if (k === 'aetheria.device' || k === 'aetheria.machine' || k.endsWith('__aetheria_device') || k.endsWith('__aetheria_machine')) {
                  delete obj[k];
                  modified = true;
                }
              }
              if (modified) {
                fs.writeFileSync(fp + '.tmp', JSON.stringify(obj), 'utf8');
                fs.renameSync(fp + '.tmp', fp);
              }
            }
          } catch (_) {}
        }
        try { if (knownTargetsFile && fs.existsSync(knownTargetsFile)) fs.unlinkSync(knownTargetsFile); } catch (_) {}
        try { if (knownProxyContextsFile && fs.existsSync(knownProxyContextsFile)) fs.unlinkSync(knownProxyContextsFile); } catch (_) {}
        try { if (wsUrlFile && fs.existsSync(wsUrlFile)) fs.unlinkSync(wsUrlFile); } catch (_) {}
      }
      if (!savedOwner || savedOwner.machineHwid !== currentHwId) {
        fs.writeFileSync(ownerFile + '.tmp', JSON.stringify({ machineHwid: currentHwId, updatedAt: Date.now() }, null, 2), 'utf8');
        fs.renameSync(ownerFile + '.tmp', ownerFile);
      }
    } catch (_) {}
  }

  function loadProfileStorage(profileId) {
    if (!storageDir || !profileId) return {};
    try {
      const f = path.join(storageDir, `${profileId}.json`);
      if (!fs.existsSync(f)) return {};
      const data = JSON.parse(fs.readFileSync(f, 'utf8'));
      return (data && typeof data === 'object' && !Array.isArray(data)) ? data : {};
    } catch (_) { return {}; }
  }
  function isTransientStorageKey(k) {
    if (!k || typeof k !== 'string') return false;
    if (k === 'aetheria.device' || k === 'aetheria.machine' || k === 'pelican_icon_manifest' || k === 'pelican_item_catalog' || k === 'pelican_latest_inventory' || k === 'pelican_packet_logs' || k === 'pelican_last_weight' || k === 'pelican_embedded_human_check_cfg' || k === 'pelican_job_return_map' || k === 'pelican_gohome_keep_farm' || k === 'pelican_gear_trip' || k === 'pelican_town_needs' || k === 'pelican_override_farm_map' || k === 'pelican_weight_topup' || k.startsWith('webgame.chat.')) return true;
    return k.endsWith('__icon_manifest') || k.endsWith('__item_catalog') || k.endsWith('__latest_inventory') || k.endsWith('__packet_logs') || k.endsWith('__last_weight') || k.endsWith('__embedded_human_check_cfg') || k.endsWith('__job_return_map') || k.endsWith('__gohome_keep_farm') || k.endsWith('__gear_trip') || k.endsWith('__town_needs') || k.endsWith('__override_farm_map') || k.endsWith('__weight_topup') || (k.indexOf('__gear_bought_') !== -1 && k.endsWith('_pending'));
  }
  function extractSessionJwtUserId(jwtStr) {
    if (!jwtStr || typeof jwtStr !== 'string') return '';
    try {
      const parts = jwtStr.split('.');
      if (parts.length < 2) return '';
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      return (payload && typeof payload.userId === 'string') ? payload.userId.trim() : '';
    } catch (_) {
      return '';
    }
  }
  function isForeignAuthUsername(profileId, username) {
    const u = String(username || '').trim().toLowerCase();
    if (!u || !profileId || typeof loadProfiles !== 'function') return false;
    try {
      const list = loadProfiles() || [];
      const self = list.find(p => p && p.id === profileId);
      const selfAccount = String(self && self.account || '').trim().toLowerCase();
      if (selfAccount && selfAccount === u) return false;
      if (selfAccount && !self.autoRegister && selfAccount !== u) return true;
      return list.some(p => p && p.id !== profileId && String(p.account || '').trim().toLowerCase() === u);
    } catch (_) {
      return false;
    }
  }
  function isForeignOrMismatchedSessionJwt(profileId, jwtStr) {
    const jwtUser = extractSessionJwtUserId(jwtStr);
    if (!jwtUser || !profileId || typeof loadProfiles !== 'function') return false;
    const u = jwtUser.toLowerCase();
    try {
      const list = loadProfiles() || [];
      const self = list.find(p => p && p.id === profileId);
      const selfAccount = String(self && self.account || '').trim().toLowerCase();
      if (selfAccount && selfAccount !== u) return true;
      return list.some(p => p && p.id !== profileId && String(p.account || '').trim().toLowerCase() === u);
    } catch (_) {
      return false;
    }
  }
  function isForeignAuthCfgString(profileId, rawAuthStr) {
    if (!rawAuthStr || typeof rawAuthStr !== 'string') return false;
    try {
      const parsed = JSON.parse(rawAuthStr);
      if (parsed && typeof parsed === 'object' && parsed.username) {
        return isForeignAuthUsername(profileId, parsed.username);
      }
    } catch (_) {}
    return false;
  }
  function isForeignOrStaleNightcampAcct(profileId, key, rawVal) {
    if (!key || typeof key !== 'string' || key.indexOf('__nc__nightcamp.online.acct:') === -1) return false;
    if (!rawVal || typeof rawVal !== 'string' || !profileId || typeof loadProfiles !== 'function') return false;
    try {
      const list = loadProfiles() || [];
      const self = list.find(p => p && p.id === profileId);
      if (!self) return false;
      const selfAccount = String(self.account || '').trim().toLowerCase();
      if (self.autoRegister && !selfAccount) return true;
      const parsed = JSON.parse(rawVal);
      const acctName = String(parsed && parsed.name || '').trim().toLowerCase();
      if (!acctName) return false;
      if (selfAccount && selfAccount !== acctName) return true;
      return list.some(p => p && p.id !== profileId && String(p.account || '').trim().toLowerCase() === acctName);
    } catch (_) {
      return false;
    }
  }
  function isProtectedProfileStorageKey(k) {
    if (!k || typeof k !== 'string') return false;
    return k.endsWith('__auth_cfg') || k.endsWith('__sell_cfg') || k.endsWith('__nc_sell_cfg') || k.endsWith('__pm_import_stamp') || k.endsWith('__aetheria_device') || k.endsWith('__aetheria_machine') || k.endsWith('__bot_running') || k.endsWith('__bot_run_mode') || k.endsWith('__bot_running_at') || k.indexOf('__nc__nightcamp.online.') !== -1 || k === '__ss:aetheria.session';
  }
  function saveProfileStorage(profileId, entries, opts = {}) {
    if (!storageDir || !profileId || !entries || typeof entries !== 'object') return;
    try {
      fs.mkdirSync(storageDir, { recursive: true });
      const f = path.join(storageDir, `${profileId}.json`);
      const pfx = `pelican_${profileId}__`;
      const isFullHarvest = Boolean(opts && opts.fullHarvest);
      const fillMissingOnly = Boolean(opts && opts.fillMissingOnly);
      const consumeImportStamp = Boolean(opts && opts.consumeImportStamp);
      const rawExisting = loadProfileStorage(profileId);
      const impKey = `${pfx}pm_import_stamp`;
      const ncSellKey = `${pfx}nc_sell_cfg`;
      const existingImpStamp = Number(rawExisting && rawExisting[impKey] || 0);
      const liveImpStamp = Number(entries && entries[impKey] || 0);
      const liveSellSavedAt = getSellCfgUserSavedAt(entries && entries[ncSellKey]);
      const shouldConsumeImpStamp = consumeImportStamp && existingImpStamp > 0 && (liveImpStamp >= existingImpStamp || liveSellSavedAt > existingImpStamp);
      const merged = {};
      for (const [k, v] of Object.entries(rawExisting || {})) {
        if (v === null || v === undefined || isTransientStorageKey(k)) continue;
        if (k === '__ss:aetheria.session' && isForeignOrMismatchedSessionJwt(profileId, v)) continue;
        if (isForeignOrStaleNightcampAcct(profileId, k, v)) continue;
        if (k.startsWith('pelican_')) {
          if (k.startsWith(pfx)) {
            if (k.endsWith('__auth_cfg') && isForeignAuthCfgString(profileId, v)) continue;
            if (isFullHarvest && entries[k] === undefined && !isProtectedProfileStorageKey(k)) continue;
            merged[k] = v;
          } else if (!k.includes('__') && k !== 'pelican_auth_cfg' && k !== 'pelican_icon_manifest' && k !== 'pelican_item_catalog' && k !== 'pelican_script_plan' && k !== 'pelican_plan_script_enabled') {
            const mapped = pfx + k.slice(8);
            if (isTransientStorageKey(mapped)) continue;
            if (isForeignOrStaleNightcampAcct(profileId, mapped, v)) continue;
            if (isFullHarvest && entries[mapped] === undefined && !isProtectedProfileStorageKey(mapped)) continue;
            if (rawExisting[mapped] === undefined && merged[mapped] === undefined) merged[mapped] = v;
          }
        } else {
          merged[k] = v;
        }
      }
      for (const [k, v] of Object.entries(entries)) {
        if (v === null || v === undefined || isTransientStorageKey(k)) continue;
        if (k === '__ss:aetheria.session' && isForeignOrMismatchedSessionJwt(profileId, v)) continue;
        let targetKey = k;
        if (k.startsWith('pelican_')) {
          if (k.startsWith(pfx)) {
            targetKey = k;
          } else if (!k.includes('__')) {
            if (k === 'pelican_auth_cfg' || k === 'pelican_icon_manifest' || k === 'pelican_item_catalog' || k === 'pelican_script_plan' || k === 'pelican_plan_script_enabled') continue;
            const mapped = pfx + k.slice(8);
            if (isTransientStorageKey(mapped)) continue;
            if (entries[mapped] !== undefined || merged[mapped] !== undefined) continue;
            targetKey = mapped;
          } else {
            continue;
          }
        }
        if (targetKey.endsWith('__auth_cfg') && isForeignAuthCfgString(profileId, v)) continue;
        if (isForeignOrStaleNightcampAcct(profileId, targetKey, v)) continue;
        if (fillMissingOnly && merged[targetKey] !== undefined) continue;
        if (targetKey.endsWith('__auth_cfg') && merged[targetKey]) {
          merged[targetKey] = mergeAuthConfigString(merged[targetKey], v);
        } else if (isSellStorageKey(targetKey) && merged[targetKey]) {
          merged[targetKey] = mergeSellConfigString(merged[targetKey], v);
        } else {
          merged[targetKey] = v;
        }
      }
      if (shouldConsumeImpStamp) {
        delete merged[impKey];
      }
      const devKey = `pelican_${profileId}__aetheria_device`;
      const ncDevKey = `pelican_${profileId}__nc__nightcamp.online.device`;
      const incomingDev = typeof entries[devKey] === 'string' ? entries[devKey].trim() : '';
      let effectiveDev = '';
      if (profileDeviceIds.has(profileId)) {
        effectiveDev = profileDeviceIds.get(profileId);
        merged[devKey] = effectiveDev;
      } else if (UUID_V4_RE.test(incomingDev)) {
        effectiveDev = incomingDev;
        profileDeviceIds.set(profileId, incomingDev);
        usedDeviceIds.add(incomingDev.toLowerCase());
        merged[devKey] = incomingDev;
      }
      if (effectiveDev) {
        merged[ncDevKey] = JSON.stringify(String(effectiveDev).replace(/-/g, ''));
      }
      const machKey = `pelican_${profileId}__aetheria_machine`;
      const incomingMach = typeof entries[machKey] === 'string' ? entries[machKey].trim().toLowerCase() : '';
      if (profileMachineIds.has(profileId)) {
        merged[machKey] = profileMachineIds.get(profileId);
      } else if (SHA256_HEX_RE.test(incomingMach)) {
        profileMachineIds.set(profileId, incomingMach);
        usedMachineIds.add(incomingMach);
        merged[machKey] = incomingMach;
      }
      fs.writeFileSync(f + '.tmp', JSON.stringify(merged), 'utf8');
      fs.renameSync(f + '.tmp', f);
    } catch (_) {}
  }

  let historicalDevicesSeeded = false;
  function seedHistoricalDeviceIdsOnce() {
    if (historicalDevicesSeeded) return;
    historicalDevicesSeeded = true;
    try {
      if (!storageDir || !fs.existsSync(storageDir)) return;
      const files = fs.readdirSync(storageDir).filter(f => f.endsWith('.json') && !f.endsWith('.tmp') && !f.startsWith('_'));
      for (const f of files) {
        try {
          const data = JSON.parse(fs.readFileSync(path.join(storageDir, f), 'utf8'));
          if (!data || typeof data !== 'object') continue;
          for (const [k, v] of Object.entries(data)) {
            if (typeof v !== 'string') continue;
            if (k === 'aetheria.device' || k.endsWith('__aetheria_device')) {
              const s = v.trim().toLowerCase();
              if (UUID_V4_RE.test(s)) usedDeviceIds.add(s);
            } else if (k === 'aetheria.machine' || k.endsWith('__aetheria_machine')) {
              const s = v.trim().toLowerCase();
              if (SHA256_HEX_RE.test(s)) usedMachineIds.add(s);
            }
          }
        } catch (_) {}
      }
    } catch (_) {}
  }

  function mintUniqueDeviceId(opts = {}) {
    seedHistoricalDeviceIdsOnce();
    const avoidModels = opts && opts.avoidModels instanceof Set && opts.avoidModels.size > 0 ? opts.avoidModels : null;
    const plat = opts && opts.platform ? normalizeDevicePlatform(opts.platform, 'pc') : 'pc';
    let fallbackCand = '';
    const maxTries = avoidModels ? 28 : 1;
    for (let attempt = 0; attempt < maxTries; attempt++) {
      let cand = '';
      do {
        cand = crypto.randomUUID();
      } while (usedDeviceIds.has(cand.toLowerCase()));
      if (!fallbackCand) fallbackCand = cand;
      if (!avoidModels) {
        usedDeviceIds.add(cand.toLowerCase());
        return cand;
      }
      const spec = resolveDeviceSpec(cand, plat);
      if (!avoidModels.has(spec.model)) {
        usedDeviceIds.add(cand.toLowerCase());
        return cand;
      }
    }
    usedDeviceIds.add(fallbackCand.toLowerCase());
    return fallbackCand;
  }

  function mintUniqueMachineId(seed) {
    let cand = deriveMachineId(seed || crypto.randomUUID());
    while (usedMachineIds.has(cand)) {
      cand = deriveMachineId(crypto.randomUUID() + ':' + Date.now());
    }
    usedMachineIds.add(cand);
    return cand;
  }

  function getOrMintMachineIdForDevice(deviceId, preferredMach) {
    const devLower = String(deviceId || '').trim().toLowerCase();
    if (devLower && deviceMachineMap.has(devLower)) {
      return deviceMachineMap.get(devLower);
    }
    const pref = typeof preferredMach === 'string' ? preferredMach.trim().toLowerCase() : '';
    let mach = '';
    if (SHA256_HEX_RE.test(pref) && !usedMachineIds.has(pref)) {
      mach = pref;
      usedMachineIds.add(mach);
    } else {
      mach = mintUniqueMachineId('device-group:' + (devLower || crypto.randomUUID()));
    }
    if (devLower) {
      deviceMachineMap.set(devLower, mach);
    }
    return mach;
  }

  let orderedProfileIdsCache = null;
  let orderedProfileIdsCacheSet = null;
  let orderedProfileIdsCacheAt = 0;
  let orderedProfileIdsLiveSig = '';
  function getOrderedProfileIds(extraProfileId) {
    const now = Date.now();
    let liveList = [];
    let hasLiveLoader = false;
    let liveSig = '';
    try {
      if (typeof loadProfiles === 'function') {
        hasLiveLoader = true;
        liveList = loadProfiles() || [];
        liveSig = liveList.map(p => (p && p.id) || '').join('|');
      }
    } catch (_) {}
    if (!orderedProfileIdsCache || liveSig !== orderedProfileIdsLiveSig || (now - orderedProfileIdsCacheAt >= 15000)) {
      const seen = new Set();
      const ordered = [];
      const addId = (pid) => {
        const id = typeof pid === 'string' ? pid.trim() : '';
        if (!id || id.startsWith('_') || id.includes('__') || seen.has(id)) return;
        seen.add(id);
        ordered.push(id);
      };
      for (const p of liveList) {
        if (p && p.id) addId(p.id);
      }
      // Only fall back to scanning _browser_storage/*.json when loadProfiles() is unavailable/empty;
      // NEVER resurrect deleted/ghost storage files (e.g. old af_* or *_nc.json) into live Device Groups!
      if (!hasLiveLoader || ordered.length === 0) {
        try {
          if (storageDir && fs.existsSync(storageDir)) {
            const files = fs.readdirSync(storageDir)
              .filter(f => f.endsWith('.json') && !f.endsWith('.tmp') && !f.startsWith('_') && !f.includes('__'))
              .map(f => f.slice(0, -5))
              .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
            for (const pid of files) addId(pid);
          }
        } catch (_) {}
        for (const pid of profileDeviceIds.keys()) addId(pid);
      }
      orderedProfileIdsCache = ordered;
      orderedProfileIdsCacheSet = seen;
      orderedProfileIdsCacheAt = now;
      orderedProfileIdsLiveSig = liveSig;
    }
    if (!extraProfileId) {
      return orderedProfileIdsCache;
    }
    const extra = typeof extraProfileId === 'string' ? extraProfileId.trim() : '';
    if (!extra || extra.startsWith('_') || (orderedProfileIdsCacheSet && orderedProfileIdsCacheSet.has(extra))) {
      return orderedProfileIdsCache;
    }
    return [...orderedProfileIdsCache, extra];
  }

  function getScreensPerIp() {
    try {
      const s = screenProxy && typeof screenProxy.loadSettings === 'function' ? screenProxy.loadSettings() : null;
      const n = Number(s && s.maxScreensPerIp);
      if (Number.isFinite(n) && n >= 1) {
        return Math.max(1, Math.min(20, Math.floor(n)));
      }
    } catch (_) {}
    return MAX_SCREENS_PER_DEVICE;
  }

  function getActiveAutoProxyLease(pid) {
    if (!pid || !screenProxy || typeof screenProxy.getProfileLeaseSnapshot !== 'function') return null;
    try {
      const snap = screenProxy.getProfileLeaseSnapshot(pid);
      if (snap && snap.active && !snap.useHomeIp && (snap.proxyId || snap.ip)) {
        const ipKey = String(snap.proxyId || snap.ip).trim();
        if (!ipKey) return null;
        return {
          ipKey,
          proxyId: snap.proxyId || null,
          proxyIp: snap.ip || null,
          proxyPort: snap.proxyPort || null
        };
      }
    } catch (_) {}
    return null;
  }

  function buildDeviceGroupLayout(orderedIds, screensPerIp, isolatedDevices = null) {
    const list = Array.isArray(orderedIds) ? orderedIds : [];
    const perIp = Math.max(1, Math.min(20, Number(screensPerIp) || getScreensPerIp() || MAX_SCREENS_PER_DEVICE));
    const isoMap = (isolatedDevices && typeof isolatedDevices === 'object') ? isolatedDevices : {};
    if (list.length === 0) return [];

    // Group strictly by IP first so a Device Group NEVER spans across two different Proxy IPs.
    // Inside each IP Group, subdivide into Devices of at most MAX_SCREENS_PER_DEVICE (2) clients
    // (e.g. 1 IP : 3 screens => 2 Devices: Device 1 = 2 clients, Device 2 = 1 client).
    const proxyEnabled = Boolean(screenProxy && typeof screenProxy.isEnabled === 'function' && screenProxy.isEnabled());
    const proxyMode = (() => {
      try { return String(screenProxy?.loadSettings?.()?.mode || 'owner-queue'); } catch (_) { return 'owner-queue'; }
    })();

    const activeLeasesByPid = new Map();
    if (proxyEnabled) {
      for (const pid of list) {
        const l = getActiveAutoProxyLease(pid);
        if (l) activeLeasesByPid.set(pid, l);
      }
    }

    const ipBuckets = [];
    if (activeLeasesByPid.size === 0) {
      const totalIpBlocks = Math.ceil(list.length / perIp);
      for (let ipIdx = 0; ipIdx < totalIpBlocks; ipIdx++) {
        const ipSlice = list.slice(ipIdx * perIp, (ipIdx + 1) * perIp);
        if (ipSlice.length > 0) {
          ipBuckets.push({
            ipKey: `block:${ipIdx + 1}`,
            proxyId: null,
            proxyIp: null,
            proxyPort: null,
            profileIds: ipSlice
          });
        }
      }
    } else {
      const bucketByKey = new Map();
      const orderIndexByPid = new Map();
      const unleasedPids = [];

      list.forEach((pid, idx) => {
        orderIndexByPid.set(pid, idx);
        const l = activeLeasesByPid.get(pid);
        if (l) {
          let bucket = bucketByKey.get(l.ipKey);
          if (!bucket) {
            bucket = {
              ipKey: l.ipKey,
              proxyId: l.proxyId,
              proxyIp: l.proxyIp,
              proxyPort: l.proxyPort,
              blockHints: new Set(),
              profileIds: []
            };
            bucketByKey.set(l.ipKey, bucket);
            ipBuckets.push(bucket);
          }
          bucket.blockHints.add(Math.floor(idx / perIp));
          bucket.profileIds.push(pid);
        } else {
          unleasedPids.push(pid);
        }
      });

      const leftoverUnleased = [];
      for (const pid of unleasedPids) {
        const naturalBlock = Math.floor((orderIndexByPid.get(pid) || 0) / perIp);
        let targetBucket = ipBuckets.find(b => b.profileIds.length < perIp && b.blockHints && b.blockHints.has(naturalBlock));
        if (!targetBucket && proxyMode !== 'local-pool') {
          targetBucket = ipBuckets.find(b => b.profileIds.length < perIp);
        }
        if (targetBucket) {
          targetBucket.profileIds.push(pid);
        } else {
          leftoverUnleased.push(pid);
        }
      }

      if (leftoverUnleased.length > 0) {
        const extraBlocks = Math.ceil(leftoverUnleased.length / perIp);
        for (let i = 0; i < extraBlocks; i++) {
          const slice = leftoverUnleased.slice(i * perIp, (i + 1) * perIp);
          if (slice.length > 0) {
            ipBuckets.push({
              ipKey: `pending:${i + 1}`,
              proxyId: null,
              proxyIp: null,
              proxyPort: null,
              profileIds: slice
            });
          }
        }
      }
    }

    const layout = [];
    let globalGroupIdx = 0;

    for (let ipIdx = 0; ipIdx < ipBuckets.length; ipIdx++) {
      const bucket = ipBuckets[ipIdx];
      const ipSlice = bucket.profileIds;
      if (ipSlice.length === 0) continue;
      const normalPids = ipSlice.filter(pid => !isoMap[pid]);
      const isolatedPids = ipSlice.filter(pid => Boolean(isoMap[pid]));
      const subBuckets = [];
      for (let i = 0; i < normalPids.length; i += MAX_SCREENS_PER_DEVICE) {
        const chunk = normalPids.slice(i, i + MAX_SCREENS_PER_DEVICE);
        if (chunk.length > 0) {
          subBuckets.push({
            profileIds: chunk,
            maxScreens: Math.min(MAX_SCREENS_PER_DEVICE, Math.max(1, perIp)),
            isIsolated: false
          });
        }
      }
      for (const isoPid of isolatedPids) {
        subBuckets.push({
          profileIds: [isoPid],
          maxScreens: 1,
          isIsolated: true
        });
      }
      const devicesPerIp = Math.max(1, subBuckets.length);
      const deviceSubSizes = subBuckets.map(sb => sb.maxScreens);
      let runningSlot = 1;
      for (let sub = 0; sub < subBuckets.length; sub++) {
        const sb = subBuckets[sub];
        globalGroupIdx++;
        layout.push({
          groupIndex: globalGroupIdx,
          ipIndex: ipIdx + 1,
          deviceIndexInIp: sub + 1,
          devicesPerIp,
          screensPerIp: perIp,
          deviceSubSizes,
          maxScreens: sb.maxScreens,
          maxScreensPerDevice: sb.isIsolated ? 1 : MAX_SCREENS_PER_DEVICE,
          isIsolated: sb.isIsolated,
          ipSlotStart: runningSlot,
          ipProfileIds: ipSlice,
          profileIds: sb.profileIds,
          leaseProxyId: bucket.proxyId || null,
          leaseProxyIp: bucket.proxyIp || null,
          leaseProxyPort: bucket.proxyPort || null
        });
        runningSlot += sb.profileIds.length;
      }
    }
    return layout;
  }

  let customIpConfigCache = null;

  function resolveAutoGroupPlatform(cfg, groupIndex, deviceIndexInIp = 1, devicesPerIp = 2) {
    const map = (cfg && cfg.autoGroupPlatforms && typeof cfg.autoGroupPlatforms === 'object') ? cfg.autoGroupPlatforms : {};
    const override = map[String(groupIndex)];
    if (override === 'android' || override === 'pc') return override;
    const mode = normalizeDefaultPlatformMode(cfg?.defaultPlatformMode);
    if (mode === 'android') return 'android';
    if (mode === 'mixed') {
      const idx = (Number(devicesPerIp) || 1) > 1 ? (Number(deviceIndexInIp) || 1) : (Number(groupIndex) || 1);
      return idx % 2 === 0 ? 'android' : 'pc';
    }
    return 'pc';
  }

  function loadCustomIpDeviceConfig(forceReload = false) {
    if (!forceReload && customIpConfigCache) return customIpConfigCache;
    let raw = null;
    if (customIpFile && fs.existsSync(customIpFile)) {
      try {
        raw = JSON.parse(fs.readFileSync(customIpFile, 'utf8'));
      } catch (_) {}
    }
    const defaultPlatformMode = normalizeDefaultPlatformMode(raw?.defaultPlatformMode);
    const jailAutoCloseMode = normalizeJailAutoCloseMode(raw?.jailAutoCloseMode);
    const autoGroupPlatforms = {};
    if (raw && raw.autoGroupPlatforms && typeof raw.autoGroupPlatforms === 'object') {
      for (const [k, v] of Object.entries(raw.autoGroupPlatforms)) {
        if (/^\d+$/.test(String(k)) && (v === 'pc' || v === 'android')) {
          autoGroupPlatforms[String(k)] = v;
        }
      }
    }
    const rawGroups = Array.isArray(raw?.ipGroups) ? raw.ipGroups : [];
    const seenIpIds = new Set();
    const seenDgIds = new Set();
    const seenAssignedPids = new Set();
    let changed = !raw || !Array.isArray(raw.ipGroups);
    const ipGroups = [];

    for (let i = 0; i < rawGroups.length; i++) {
      const g = rawGroups[i];
      if (!g || typeof g !== 'object') {
        changed = true;
        continue;
      }
      let igId = typeof g.id === 'string' && /^[A-Za-z0-9_-]{3,64}$/.test(g.id.trim()) ? g.id.trim() : '';
      if (!igId || seenIpIds.has(igId)) {
        igId = `cig_${crypto.randomBytes(4).toString('hex')}`;
        changed = true;
      }
      seenIpIds.add(igId);
      const igName = typeof g.name === 'string' && g.name.trim()
        ? g.name.trim().slice(0, 64)
        : `วง IP พิเศษ #${ipGroups.length + 1}`;
      const createdAt = Number.isFinite(Number(g.createdAt)) && Number(g.createdAt) > 0 ? Number(g.createdAt) : Date.now();
      const rawDgs = Array.isArray(g.deviceGroups) ? g.deviceGroups : [];
      const deviceGroups = [];
      for (let j = 0; j < rawDgs.length; j++) {
        const d = rawDgs[j];
        if (!d || typeof d !== 'object') {
          changed = true;
          continue;
        }
        let dgId = typeof d.id === 'string' && /^[A-Za-z0-9_-]{3,64}$/.test(d.id.trim()) ? d.id.trim() : '';
        if (!dgId || seenDgIds.has(dgId)) {
          dgId = `cdg_${crypto.randomBytes(4).toString('hex')}`;
          changed = true;
        }
        seenDgIds.add(dgId);
        const dgName = typeof d.name === 'string' && d.name.trim()
          ? d.name.trim().slice(0, 64)
          : `Device #${deviceGroups.length + 1}`;
        const dgPlatform = normalizeDevicePlatform(d.platform, defaultPlatformMode === 'android' ? 'android' : 'pc');
        let devId = typeof d.deviceId === 'string' ? d.deviceId.trim() : '';
        if (!UUID_V4_RE.test(devId)) {
          devId = mintUniqueDeviceId();
          changed = true;
        } else {
          usedDeviceIds.add(devId.toLowerCase());
        }
        const rawMach = typeof d.machineId === 'string' ? d.machineId.trim().toLowerCase() : '';
        const machId = getOrMintMachineIdForDevice(devId, rawMach);
        if (rawMach !== machId) changed = true;

        const pids = [];
        for (const rawPid of (Array.isArray(d.profileIds) ? d.profileIds : [])) {
          const pid = typeof rawPid === 'string' ? rawPid.trim() : '';
          if (!pid || seenAssignedPids.has(pid)) {
            changed = true;
            continue;
          }
          seenAssignedPids.add(pid);
          pids.push(pid);
        }
        deviceGroups.push({
          id: dgId,
          name: dgName,
          platform: dgPlatform,
          deviceId: devId,
          machineId: machId,
          profileIds: pids
        });
      }
      const useHomeIp = Boolean(g.useHomeIp === true || g.ipMode === 'home');
      ipGroups.push({
        id: igId,
        name: igName,
        useHomeIp,
        createdAt,
        deviceGroups
      });
    }

    const isolatedDevices = {};
    const seenIsoDevs = new Set();
    if (raw && raw.isolatedDevices && typeof raw.isolatedDevices === 'object' && !Array.isArray(raw.isolatedDevices)) {
      for (const [rawPid, entry] of Object.entries(raw.isolatedDevices)) {
        const pid = String(rawPid || '').trim();
        if (!pid || !entry || typeof entry !== 'object' || seenAssignedPids.has(pid)) {
          changed = true;
          continue;
        }
        let devId = typeof entry.deviceId === 'string' ? entry.deviceId.trim() : '';
        if (!UUID_V4_RE.test(devId) || seenIsoDevs.has(devId.toLowerCase())) {
          devId = mintUniqueDeviceId();
          changed = true;
        } else {
          usedDeviceIds.add(devId.toLowerCase());
        }
        seenIsoDevs.add(devId.toLowerCase());
        const rawMach = typeof entry.machineId === 'string' ? entry.machineId.trim().toLowerCase() : '';
        const machId = getOrMintMachineIdForDevice(devId, rawMach);
        const plat = normalizeDevicePlatform(entry.platform, defaultPlatformMode === 'android' ? 'android' : 'pc');
        isolatedDevices[pid] = {
          deviceId: devId,
          machineId: machId,
          platform: plat,
          rotatedAt: Number(entry.rotatedAt) || Date.now()
        };
      }
    }

    const normalized = { version: 1, defaultPlatformMode, jailAutoCloseMode, autoGroupPlatforms, isolatedDevices, ipGroups };
    customIpConfigCache = normalized;
    if (changed && customIpFile && fs.existsSync(customIpFile)) {
      saveCustomIpDeviceConfig(normalized);
    }
    return normalized;
  }

  function saveCustomIpDeviceConfig(cfg) {
    const clean = {
      version: 1,
      defaultPlatformMode: normalizeDefaultPlatformMode(cfg?.defaultPlatformMode),
      jailAutoCloseMode: normalizeJailAutoCloseMode(cfg?.jailAutoCloseMode),
      autoGroupPlatforms: (cfg?.autoGroupPlatforms && typeof cfg.autoGroupPlatforms === 'object' && !Array.isArray(cfg.autoGroupPlatforms))
        ? { ...cfg.autoGroupPlatforms }
        : {},
      isolatedDevices: (cfg?.isolatedDevices && typeof cfg.isolatedDevices === 'object' && !Array.isArray(cfg.isolatedDevices))
        ? { ...cfg.isolatedDevices }
        : {},
      ipGroups: Array.isArray(cfg?.ipGroups) ? cfg.ipGroups : []
    };
    customIpConfigCache = clean;
    customIpConfigVersion++;
    lastRebalanceAt = 0;
    if (!customIpFile) return;
    try {
      fs.mkdirSync(path.dirname(customIpFile), { recursive: true });
      const tmp = customIpFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(clean, null, 2), 'utf8');
      try {
        fs.renameSync(tmp, customIpFile);
      } catch (_) {
        try { fs.unlinkSync(tmp); } catch (__) {}
        fs.writeFileSync(customIpFile, JSON.stringify(clean, null, 2), 'utf8');
      }
    } catch (_) {}
  }

  function buildCustomProfileMap(cfg) {
    const map = new Map();
    for (const ig of (cfg?.ipGroups || [])) {
      const igAllPids = [];
      for (const dg of (ig.deviceGroups || [])) {
        for (const pid of (dg.profileIds || [])) igAllPids.push(pid);
      }
      const totalInIpGroup = igAllPids.length;
      for (const dg of (ig.deviceGroups || [])) {
        for (const pid of (dg.profileIds || [])) {
          map.set(pid, { ig, dg, totalInIpGroup });
        }
      }
    }
    return map;
  }

  function getCustomIpDeviceConfig() {
    const cfg = loadCustomIpDeviceConfig();
    return {
      version: 1,
      defaultPlatformMode: cfg.defaultPlatformMode || 'pc',
      jailAutoCloseMode: normalizeJailAutoCloseMode(cfg.jailAutoCloseMode),
      autoGroupPlatforms: { ...(cfg.autoGroupPlatforms || {}) },
      ipGroups: cfg.ipGroups.map(ig => {
        const igPids = [];
        for (const dg of ig.deviceGroups) {
          for (const pid of dg.profileIds) igPids.push(pid);
        }
        return {
          id: ig.id,
          name: ig.name,
          useHomeIp: Boolean(ig.useHomeIp),
          ipMode: ig.useHomeIp ? 'home' : 'proxy',
          createdAt: ig.createdAt,
          memberCount: igPids.length,
          shareCount: Math.max(1, igPids.length),
          profileIds: igPids,
          deviceGroups: ig.deviceGroups.map(dg => {
            const spec = resolveDeviceSpec(dg.deviceId, dg.platform || 'pc');
            return {
              id: dg.id,
              name: dg.name,
              platform: spec.platform,
              deviceModel: spec.model,
              deviceGpu: spec.gpu,
              deviceTouch: spec.touch,
              deviceId: dg.deviceId,
              machineId: dg.machineId,
              profileIds: [...dg.profileIds]
            };
          })
        };
      })
    };
  }

  function getProfileIpIsolationMeta(profileId, defaultScreensPerIp = getScreensPerIp()) {
    const cfg = loadCustomIpDeviceConfig();
    const customMap = buildCustomProfileMap(cfg);
    const entry = customMap.get(profileId);
    if (entry) {
      const spec = resolveDeviceSpec(entry.dg.deviceId, entry.dg.platform || 'pc');
      const useHomeIp = Boolean(entry.ig.useHomeIp);
      return {
        isCustom: true,
        useHomeIp,
        ipMode: useHomeIp ? 'home' : 'proxy',
        ipGroupId: entry.ig.id,
        ipGroupName: entry.ig.name,
        ipGroupKey: useHomeIp ? `home:${entry.ig.id}` : `custom:${entry.ig.id}`,
        deviceGroupId: entry.dg.id,
        deviceGroupName: entry.dg.name,
        platform: spec.platform,
        deviceModel: spec.model,
        deviceGpu: spec.gpu,
        deviceTouch: spec.touch,
        deviceId: entry.dg.deviceId,
        machineId: entry.dg.machineId,
        memberCount: entry.totalInIpGroup,
        shareCount: Math.max(1, entry.totalInIpGroup)
      };
    }
    return {
      isCustom: false,
      ipGroupKey: 'auto',
      shareCount: Math.max(1, Math.floor(Number(defaultScreensPerIp) || 6))
    };
  }

  async function syncProfileDeviceIdentity(pid, deviceId, machineId, pushToLiveWindow = true, opts = {}) {
    const devKey = `pelican_${pid}__aetheria_device`;
    const ncDevKey = `pelican_${pid}__nc__nightcamp.online.device`;
    const machKey = `pelican_${pid}__aetheria_machine`;
    const ncDevVal = JSON.stringify(String(deviceId).replace(/-/g, ''));
    profileDeviceIds.set(pid, deviceId);
    profileMachineIds.set(pid, machineId);
    profileDeviceSpecs.delete(pid);
    saveProfileStorage(pid, { [devKey]: deviceId, [ncDevKey]: ncDevVal, [machKey]: machineId });
    if (pushToLiveWindow) {
      const c = clients.get(pid);
      if (c && c.sessionId) {
        await ensureSessionHooks(c.sessionId, pid, c).catch(() => {});
        const spec = ensureProfileDeviceSpec(pid);
        const reloadIfStuck = Boolean(opts && opts.reloadIfStuck);
        await evaluate(c, `(() => {
          try {
            window.__pmDeviceId = ${JSON.stringify(deviceId)};
            window.__pmMachineId = ${JSON.stringify(machineId)};
            window.__pmDeviceSpec = ${JSON.stringify(spec || null)};
            const __rawSet = (window.__pmRawStorage && window.__pmRawStorage.set) || Storage.prototype.setItem;
            if (window.localStorage) {
              __rawSet.call(window.localStorage, ${JSON.stringify(devKey)}, ${JSON.stringify(deviceId)});
              __rawSet.call(window.localStorage, ${JSON.stringify(ncDevKey)}, ${JSON.stringify(ncDevVal)});
              __rawSet.call(window.localStorage, ${JSON.stringify(machKey)}, ${JSON.stringify(machineId)});
            }
            if (${reloadIfStuck} && window.NC && window.NC.OnlineLobby && window.NC.OnlineLobby.entered !== true) {
              const msgEl = document.querySelector('body > .cs-root .cs-msg');
              if (msgEl) msgEl.textContent = '';
              if (typeof window.NC.OnlineLobby.restart === 'function') {
                setTimeout(() => { try { window.NC.OnlineLobby.restart(); } catch (_) {} }, 250);
              } else {
                setTimeout(() => { try { location.reload(); } catch (_) {} }, 250);
              }
            }
          } catch (_) {}
          return { ok: true, deviceId: window.__pmDeviceId };
        })()`, 4500).catch(() => {});
      }
    }
  }

  function createCustomDeviceGroupEntry(name, platform = 'pc') {
    const devId = mintUniqueDeviceId();
    const machId = mintUniqueMachineId(`custom-dg:${devId.toLowerCase()}:${Date.now()}`);
    deviceMachineMap.set(devId.toLowerCase(), machId);
    return {
      id: `cdg_${crypto.randomBytes(4).toString('hex')}`,
      name,
      platform: normalizeDevicePlatform(platform, 'pc'),
      deviceId: devId,
      machineId: machId,
      profileIds: []
    };
  }

  async function mutateCustomIpDevices(payload = {}) {
    initDeviceIdsFromStorage();
    const cfg = loadCustomIpDeviceConfig();
    const action = String(payload?.action || '').trim();
    const affected = new Set();

    if (action === 'set_default_platform_mode') {
      const nextMode = normalizeDefaultPlatformMode(payload.mode || payload.defaultPlatformMode);
      cfg.defaultPlatformMode = nextMode;
      if (payload.clearOverrides !== false) {
        cfg.autoGroupPlatforms = {};
      }
      saveCustomIpDeviceConfig(cfg);
      rebalanceDeviceGroups(null, true);
      const customMap = buildCustomProfileMap(cfg);
      const autoIds = getOrderedProfileIds().filter(pid => !customMap.has(pid));
      for (const pid of autoIds) {
        const c = clients.get(pid);
        if (c && c.sessionId) {
          await ensureSessionHooks(c.sessionId, pid, c).catch(() => {});
          await evaluate(c, profileInitScript(pid), 4500).catch(() => {});
        }
      }
      return {
        success: true,
        action,
        defaultPlatformMode: cfg.defaultPlatformMode,
        affectedProfileIds: [],
        customIpConfig: getCustomIpDeviceConfig()
      };
    }

    if (action === 'set_jail_auto_close_mode') {
      const nextMode = normalizeJailAutoCloseMode(payload.mode || payload.jailAutoCloseMode);
      cfg.jailAutoCloseMode = nextMode;
      saveCustomIpDeviceConfig(cfg);
      return {
        success: true,
        action,
        jailAutoCloseMode: cfg.jailAutoCloseMode,
        affectedProfileIds: [],
        customIpConfig: getCustomIpDeviceConfig()
      };
    }

    if (action === 'set_auto_group_platform') {
      const gIdx = Math.max(1, Math.floor(Number(payload.groupIndex) || 1));
      const rawPlat = String(payload.platform || '').trim().toLowerCase();
      if (!cfg.autoGroupPlatforms || typeof cfg.autoGroupPlatforms !== 'object') {
        cfg.autoGroupPlatforms = {};
      }
      if (rawPlat === 'auto' || rawPlat === 'default' || !rawPlat) {
        delete cfg.autoGroupPlatforms[String(gIdx)];
      } else {
        cfg.autoGroupPlatforms[String(gIdx)] = normalizeDevicePlatform(rawPlat, 'pc');
      }
      saveCustomIpDeviceConfig(cfg);
      rebalanceDeviceGroups(null, true);
      const customMap = buildCustomProfileMap(cfg);
      const autoIds = getOrderedProfileIds().filter(pid => !customMap.has(pid));
      const layout = buildDeviceGroupLayout(autoIds, getScreensPerIp());
      const targetGrp = layout.find(g => g.groupIndex === gIdx);
      for (const pid of (targetGrp?.profileIds || [])) {
        const c = clients.get(pid);
        if (c && c.sessionId) {
          await ensureSessionHooks(c.sessionId, pid, c).catch(() => {});
          await evaluate(c, profileInitScript(pid), 4500).catch(() => {});
        }
      }
      return {
        success: true,
        action,
        groupIndex: gIdx,
        platform: cfg.autoGroupPlatforms[String(gIdx)] || null,
        affectedProfileIds: [],
        customIpConfig: getCustomIpDeviceConfig()
      };
    }

    if (action === 'set_custom_device_platform') {
      const targetIg = cfg.ipGroups.find(x => x.id === payload.ipGroupId);
      const targetDg = (targetIg?.deviceGroups || []).find(x => x.id === payload.deviceGroupId);
      if (!targetIg || !targetDg) throw new Error('CUSTOM_DEVICE_GROUP_NOT_FOUND');
      targetDg.platform = normalizeDevicePlatform(payload.platform, 'pc');
      saveCustomIpDeviceConfig(cfg);
      rebalanceDeviceGroups(null, true);
      for (const pid of (targetDg.profileIds || [])) {
        const c = clients.get(pid);
        if (c && c.sessionId) {
          await ensureSessionHooks(c.sessionId, pid, c).catch(() => {});
          await evaluate(c, profileInitScript(pid), 4500).catch(() => {});
        }
      }
      return {
        success: true,
        action,
        ipGroupId: targetIg.id,
        deviceGroupId: targetDg.id,
        platform: targetDg.platform,
        affectedProfileIds: [],
        customIpConfig: getCustomIpDeviceConfig()
      };
    }

    if (action === 'add_ip_group') {
      const igId = `cig_${crypto.randomBytes(4).toString('hex')}`;
      const useHomeIp = Boolean(payload.useHomeIp === true || payload.ipMode === 'home');
      const defaultTitle = useHomeIp
        ? `วง IP บ้าน #${cfg.ipGroups.length + 1}`
        : `วง IP พิเศษ #${cfg.ipGroups.length + 1}`;
      const name = String(payload.name || '').trim().slice(0, 64) || defaultTitle;
      const dgCount = Math.max(1, Math.min(10, Math.floor(Number(payload.deviceGroupCount) || 1)));
      const defPlat = payload.platform ? normalizeDevicePlatform(payload.platform, 'pc') : (cfg.defaultPlatformMode === 'android' ? 'android' : 'pc');
      const deviceGroups = [];
      for (let i = 0; i < dgCount; i++) {
        const plat = (cfg.defaultPlatformMode === 'mixed' && !payload.platform)
          ? (i % 2 === 1 ? 'android' : 'pc')
          : defPlat;
        deviceGroups.push(createCustomDeviceGroupEntry(`Device #${i + 1}`, plat));
      }
      const ipGroup = { id: igId, name, useHomeIp, createdAt: Date.now(), deviceGroups };
      cfg.ipGroups.push(ipGroup);
      saveCustomIpDeviceConfig(cfg);
      return { success: true, action, ipGroupId: igId, useHomeIp, affectedProfileIds: [], customIpConfig: getCustomIpDeviceConfig() };
    }

    if (action === 'set_ip_group_mode') {
      const ig = cfg.ipGroups.find(x => x.id === payload.ipGroupId);
      if (!ig) throw new Error('CUSTOM_IP_GROUP_NOT_FOUND');
      const nextUseHomeIp = Boolean(payload.useHomeIp === true || payload.ipMode === 'home');
      ig.useHomeIp = nextUseHomeIp;
      if (nextUseHomeIp && /^วง IP พิเศษ #\d+$/.test(String(ig.name || '').trim())) {
        ig.name = String(ig.name).replace(/^วง IP พิเศษ/, 'วง IP บ้าน');
      } else if (!nextUseHomeIp && /^วง IP บ้าน #\d+$/.test(String(ig.name || '').trim())) {
        ig.name = String(ig.name).replace(/^วง IP บ้าน/, 'วง IP พิเศษ');
      }
      for (const dg of (ig.deviceGroups || [])) {
        for (const pid of (dg.profileIds || [])) affected.add(pid);
      }
      saveCustomIpDeviceConfig(cfg);
      return {
        success: true,
        action,
        ipGroupId: ig.id,
        useHomeIp: ig.useHomeIp,
        ipMode: ig.useHomeIp ? 'home' : 'proxy',
        affectedProfileIds: [...affected],
        customIpConfig: getCustomIpDeviceConfig()
      };
    }

    if (action === 'rename_ip_group') {
      const ig = cfg.ipGroups.find(x => x.id === payload.ipGroupId);
      if (!ig) throw new Error('CUSTOM_IP_GROUP_NOT_FOUND');
      const nextName = String(payload.name || '').trim().slice(0, 64);
      if (nextName) ig.name = nextName;
      saveCustomIpDeviceConfig(cfg);
      return { success: true, action, ipGroupId: ig.id, affectedProfileIds: [], customIpConfig: getCustomIpDeviceConfig() };
    }

    if (action === 'delete_ip_group') {
      const idx = cfg.ipGroups.findIndex(x => x.id === payload.ipGroupId);
      if (idx === -1) throw new Error('CUSTOM_IP_GROUP_NOT_FOUND');
      const [removed] = cfg.ipGroups.splice(idx, 1);
      for (const dg of (removed.deviceGroups || [])) {
        for (const pid of (dg.profileIds || [])) affected.add(pid);
      }
      saveCustomIpDeviceConfig(cfg);
      rebalanceDeviceGroups(null, true);
      for (const pid of affected) {
        const c = clients.get(pid);
        if (c && c.sessionId) {
          await ensureSessionHooks(c.sessionId, pid, c).catch(() => {});
          await evaluate(c, profileInitScript(pid), 4500).catch(() => {});
        }
      }
      return { success: true, action, ipGroupId: removed.id, affectedProfileIds: [...affected], customIpConfig: getCustomIpDeviceConfig() };
    }

    if (action === 'add_device_group') {
      const ig = cfg.ipGroups.find(x => x.id === payload.ipGroupId);
      if (!ig) throw new Error('CUSTOM_IP_GROUP_NOT_FOUND');
      const dgName = String(payload.name || '').trim().slice(0, 64) || `Device #${ig.deviceGroups.length + 1}`;
      const defPlat = payload.platform
        ? normalizeDevicePlatform(payload.platform, 'pc')
        : (cfg.defaultPlatformMode === 'android'
            ? 'android'
            : (cfg.defaultPlatformMode === 'mixed' && ig.deviceGroups.length % 2 === 1 ? 'android' : 'pc'));
      const dg = createCustomDeviceGroupEntry(dgName, defPlat);
      ig.deviceGroups.push(dg);
      saveCustomIpDeviceConfig(cfg);
      return { success: true, action, ipGroupId: ig.id, deviceGroupId: dg.id, affectedProfileIds: [], customIpConfig: getCustomIpDeviceConfig() };
    }

    if (action === 'rename_device_group') {
      const ig = cfg.ipGroups.find(x => x.id === payload.ipGroupId);
      const dg = (ig?.deviceGroups || []).find(x => x.id === payload.deviceGroupId);
      if (!dg) throw new Error('CUSTOM_DEVICE_GROUP_NOT_FOUND');
      const nextName = String(payload.name || '').trim().slice(0, 64);
      if (nextName) dg.name = nextName;
      saveCustomIpDeviceConfig(cfg);
      return { success: true, action, ipGroupId: ig.id, deviceGroupId: dg.id, affectedProfileIds: [], customIpConfig: getCustomIpDeviceConfig() };
    }

    if (action === 'delete_device_group') {
      const ig = cfg.ipGroups.find(x => x.id === payload.ipGroupId);
      if (!ig) throw new Error('CUSTOM_IP_GROUP_NOT_FOUND');
      const idx = ig.deviceGroups.findIndex(x => x.id === payload.deviceGroupId);
      if (idx === -1) throw new Error('CUSTOM_DEVICE_GROUP_NOT_FOUND');
      const [removed] = ig.deviceGroups.splice(idx, 1);
      for (const pid of (removed.profileIds || [])) affected.add(pid);
      saveCustomIpDeviceConfig(cfg);
      rebalanceDeviceGroups(null, true);
      for (const pid of affected) {
        const c = clients.get(pid);
        if (c && c.sessionId) {
          await ensureSessionHooks(c.sessionId, pid, c).catch(() => {});
          await evaluate(c, profileInitScript(pid), 4500).catch(() => {});
        }
      }
      return { success: true, action, ipGroupId: ig.id, deviceGroupId: removed.id, affectedProfileIds: [...affected], customIpConfig: getCustomIpDeviceConfig() };
    }

    if (action === 'rotate_custom_device') {
      let targetIg = null;
      let targetDg = null;
      for (const ig of cfg.ipGroups) {
        if (payload.ipGroupId && ig.id !== payload.ipGroupId) continue;
        const found = ig.deviceGroups.find(d => d.id === payload.deviceGroupId || (payload.deviceId && d.deviceId.toLowerCase() === String(payload.deviceId).toLowerCase()));
        if (found) {
          targetIg = ig;
          targetDg = found;
          break;
        }
      }
      if (!targetDg) throw new Error('CUSTOM_DEVICE_GROUP_NOT_FOUND');
      const nextDev = mintUniqueDeviceId();
      const nextMach = mintUniqueMachineId(`custom-dg:${nextDev.toLowerCase()}:${Date.now()}`);
      deviceMachineMap.set(nextDev.toLowerCase(), nextMach);
      targetDg.deviceId = nextDev;
      targetDg.machineId = nextMach;
      saveCustomIpDeviceConfig(cfg);
      for (const pid of targetDg.profileIds) {
        affected.add(pid);
        await syncProfileDeviceIdentity(pid, nextDev, nextMach, true);
      }
      return {
        success: true,
        action,
        ipGroupId: targetIg.id,
        deviceGroupId: targetDg.id,
        deviceId: nextDev,
        machineId: nextMach,
        affectedProfileIds: [...affected],
        customIpConfig: getCustomIpDeviceConfig()
      };
    }

    if (action === 'assign_profiles') {
      const targetIg = cfg.ipGroups.find(x => x.id === payload.ipGroupId);
      const targetDg = (targetIg?.deviceGroups || []).find(x => x.id === payload.deviceGroupId);
      if (!targetIg || !targetDg) throw new Error('CUSTOM_DEVICE_GROUP_NOT_FOUND');
      const incoming = Array.isArray(payload.profileIds)
        ? payload.profileIds
        : (payload.profileId ? [payload.profileId] : []);
      const cleanIds = Array.from(new Set(incoming.map(x => String(x || '').trim()).filter(Boolean)));
      for (const pid of cleanIds) {
        for (const ig of cfg.ipGroups) {
          for (const dg of ig.deviceGroups) {
            const idx = dg.profileIds.indexOf(pid);
            if (idx !== -1) dg.profileIds.splice(idx, 1);
          }
        }
        if (cfg.isolatedDevices && cfg.isolatedDevices[pid]) delete cfg.isolatedDevices[pid];
        targetDg.profileIds.push(pid);
        affected.add(pid);
      }
      saveCustomIpDeviceConfig(cfg);
      for (const pid of cleanIds) {
        await syncProfileDeviceIdentity(pid, targetDg.deviceId, targetDg.machineId, true);
      }
      rebalanceDeviceGroups(null, true);
      return {
        success: true,
        action,
        ipGroupId: targetIg.id,
        deviceGroupId: targetDg.id,
        affectedProfileIds: [...affected],
        customIpConfig: getCustomIpDeviceConfig()
      };
    }

    if (action === 'remove_profile') {
      const incoming = Array.isArray(payload.profileIds)
        ? payload.profileIds
        : (payload.profileId ? [payload.profileId] : []);
      const removeSet = new Set(incoming.map(x => String(x || '').trim()).filter(Boolean));
      for (const ig of cfg.ipGroups) {
        for (const dg of ig.deviceGroups) {
          const before = dg.profileIds.length;
          dg.profileIds = dg.profileIds.filter(pid => {
            if (removeSet.has(pid)) {
              affected.add(pid);
              return false;
            }
            return true;
          });
          if (dg.profileIds.length !== before) {
            // updated in place
          }
        }
      }
      saveCustomIpDeviceConfig(cfg);
      rebalanceDeviceGroups(null, true);
      for (const pid of affected) {
        const c = clients.get(pid);
        if (c && c.sessionId) {
          await ensureSessionHooks(c.sessionId, pid, c).catch(() => {});
          await evaluate(c, profileInitScript(pid), 4500).catch(() => {});
        }
      }
      return { success: true, action, affectedProfileIds: [...affected], customIpConfig: getCustomIpDeviceConfig() };
    }

    throw new Error('INVALID_CUSTOM_IP_ACTION');
  }

  function pruneDeletedProfilesFromCustomGroups(validProfileIds) {
    const validSet = new Set(Array.isArray(validProfileIds) ? validProfileIds.map(String) : []);
    const cfg = loadCustomIpDeviceConfig();
    let changed = false;
    for (const ig of cfg.ipGroups) {
      for (const dg of ig.deviceGroups) {
        const filtered = dg.profileIds.filter(pid => validSet.has(String(pid)));
        if (filtered.length !== dg.profileIds.length) {
          dg.profileIds = filtered;
          changed = true;
        }
      }
    }
    if (cfg.isolatedDevices && typeof cfg.isolatedDevices === 'object') {
      for (const pid of Object.keys(cfg.isolatedDevices)) {
        if (!validSet.has(String(pid))) {
          delete cfg.isolatedDevices[pid];
          changed = true;
        }
      }
    }
    if (changed) {
      saveCustomIpDeviceConfig(cfg);
      rebalanceDeviceGroups(null, true);
    }
    return changed;
  }

  function extractNcDeviceUuid(rawVal) {
    if (typeof rawVal !== 'string' || !rawVal.trim()) return '';
    let s = rawVal.trim();
    try {
      const parsed = JSON.parse(s);
      if (typeof parsed === 'string') s = parsed.trim();
    } catch (_) {}
    s = s.replace(/^"+|"+$/g, '').toLowerCase();
    if (/^[0-9a-f]{32}$/.test(s)) {
      return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
    }
    return UUID_V4_RE.test(s) ? s : '';
  }

  function collectIpBlockModels(ipProfileIds, excludePid) {
    const models = new Set();
    for (const pid of (ipProfileIds || [])) {
      if (!pid || pid === excludePid) continue;
      const spec = profileDeviceSpecs.get(pid);
      if (spec && spec.model) models.add(spec.model);
    }
    return models;
  }

  function rebalanceDeviceGroups(preferredIds = null, force = false) {
    try {
      const extraProfileId = typeof preferredIds === 'string' ? preferredIds : null;
      const prefArr = Array.isArray(preferredIds) ? preferredIds.filter(Boolean) : null;
      const liveListForCache = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
      const customCfg = loadCustomIpDeviceConfig();
      const proxyEnabled = Boolean(screenProxy && typeof screenProxy.isEnabled === 'function' && screenProxy.isEnabled());
      const perIp = getScreensPerIp();
      const quickKey = `${customIpConfigVersion}:${perIp}:${proxyEnabled ? 1 : 0}:${liveListForCache.length}:${liveListForCache.map(p => (p && p.id) || '').join(',')}`;
      const now = Date.now();
      if (
        !force &&
        deviceIdsInitialized &&
        (now - lastRebalanceAt) < 2500 &&
        quickKey === lastRebalanceQuickKey &&
        (!extraProfileId || profileDeviceIds.has(extraProfileId)) &&
        (!prefArr || prefArr.every(pid => profileDeviceIds.has(pid)))
      ) {
        return;
      }

      seedHistoricalDeviceIdsOnce();
      const orderedIds = getOrderedProfileIds(extraProfileId);
      const customMap = buildCustomProfileMap(customCfg);
      const isoMap = (customCfg.isolatedDevices && typeof customCfg.isolatedDevices === 'object') ? customCfg.isolatedDevices : {};
      const autoOrderedIds = orderedIds.filter(pid => !customMap.has(pid));
      const leaseSig = proxyEnabled
        ? autoOrderedIds.map(pid => {
            const l = getActiveAutoProxyLease(pid);
            return l ? `${pid}@${l.ipKey}` : pid;
          }).join(',')
        : 'direct';
      const isoSig = Object.keys(isoMap).sort().map(pid => `${pid}=${isoMap[pid]?.deviceId || ''}:${isoMap[pid]?.platform || 'pc'}`).join(',');
      const customSig = `${customCfg.defaultPlatformMode || 'pc'}::${JSON.stringify(customCfg.autoGroupPlatforms || {})}::iso:${isoSig}::` + customCfg.ipGroups
        .map(ig => `${ig.id}:${ig.deviceGroups.map(d => `${d.id}=${d.deviceId}:${d.platform || 'pc'}:${d.profileIds.join(',')}`).join(';')}`)
        .join('|');
      const sig = `${perIp}::${orderedIds.join('|')}::${leaseSig}::${customSig}`;
      if (!force && deviceIdsInitialized && sig === lastGroupedOrderSignature && (!extraProfileId || profileDeviceIds.has(extraProfileId))) {
        lastRebalanceAt = now;
        lastRebalanceQuickKey = quickKey;
        return;
      }
      deviceIdsInitialized = true;
      lastGroupedOrderSignature = sig;
      lastRebalanceAt = now;
      lastRebalanceQuickKey = quickKey;

      const rawByProfile = new Map();
      const ncDevOwners = new Map(); // devLower -> Set<pid> (tracks live/disk nc__nightcamp.online.device owners!)
      for (const pid of orderedIds) {
        const data = loadProfileStorage(pid);
        rawByProfile.set(pid, data);
        if (typeof data['aetheria.device'] === 'string' && data['aetheria.device'].trim()) {
          usedDeviceIds.add(data['aetheria.device'].trim().toLowerCase());
        }
        const ncUuid = extractNcDeviceUuid(data[`pelican_${pid}__nc__nightcamp.online.device`]);
        if (ncUuid) {
          usedDeviceIds.add(ncUuid);
          if (!ncDevOwners.has(ncUuid)) ncDevOwners.set(ncUuid, new Set());
          ncDevOwners.get(ncUuid).add(pid);
        }
      }

      const claimedDevices = new Set();
      const betaPinActive = isBetaModeEnabled();

      // 1. Apply isolated Custom IP/Device identities first so auto-groups never collide with them
      for (const [pid, entry] of customMap.entries()) {
        const groupDev = entry.dg.deviceId;
        const groupMach = entry.dg.machineId;
        const spec = { ...resolveDeviceSpec(groupDev, entry.dg.platform || 'pc'), deviceId: groupDev };
        const prevMemDev = profileDeviceIds.get(pid) || '';
        const prevMemMach = profileMachineIds.get(pid) || '';
        const liveClient = clients.get(pid);
        if (betaPinActive && liveClient && prevMemDev) {
          claimedDevices.add(prevMemDev.toLowerCase());
          continue;
        }
        claimedDevices.add(groupDev.toLowerCase());
        const devKey = `pelican_${pid}__aetheria_device`;
        const ncDevKey = `pelican_${pid}__nc__nightcamp.online.device`;
        const machKey = `pelican_${pid}__aetheria_machine`;
        const expectedNcDev = JSON.stringify(String(groupDev).replace(/-/g, ''));
        const diskData = rawByProfile.get(pid) || loadProfileStorage(pid);
        const diskDev = typeof diskData[devKey] === 'string' ? diskData[devKey].trim() : '';
        const diskNcDev = typeof diskData[ncDevKey] === 'string' ? diskData[ncDevKey].trim() : '';
        const diskMach = typeof diskData[machKey] === 'string' ? diskData[machKey].trim().toLowerCase() : '';
        const hasLegacyRaw = Object.prototype.hasOwnProperty.call(diskData, 'aetheria.device') || Object.prototype.hasOwnProperty.call(diskData, 'aetheria.machine');

        profileDeviceIds.set(pid, groupDev);
        profileMachineIds.set(pid, groupMach);
        profileDeviceGroupIndex.set(pid, -1);
        profileDeviceSpecs.set(pid, spec);

        if (diskDev !== groupDev || diskNcDev !== expectedNcDev || diskMach !== groupMach || hasLegacyRaw) {
          saveProfileStorage(pid, { [devKey]: groupDev, [ncDevKey]: expectedNcDev, [machKey]: groupMach });
        }

        if (prevMemDev && (prevMemDev !== groupDev || prevMemMach !== groupMach)) {
          const c = clients.get(pid);
          if (c && c.sessionId) {
            ensureSessionHooks(c.sessionId, pid, c).catch(() => {});
            evaluate(c, profileInitScript(pid), 4500).catch(() => {});
          }
        }
      }

      // 2. Reserve per-profile isolated devices BEFORE auto-groups so auto-groups can NEVER steal or collide with them!
      for (const pid of autoOrderedIds) {
        const iso = isoMap[pid];
        if (iso && UUID_V4_RE.test(iso.deviceId)) {
          claimedDevices.add(iso.deviceId.toLowerCase());
          usedDeviceIds.add(iso.deviceId.toLowerCase());
        }
      }

      const pinnedRunningDevices = new Map();
      if (betaPinActive) {
        for (const pid of autoOrderedIds) {
          if (!clients.has(pid)) continue;
          const memDev = profileDeviceIds.get(pid) || '';
          if (UUID_V4_RE.test(memDev)) {
            const low = memDev.toLowerCase();
            if (!pinnedRunningDevices.has(low)) pinnedRunningDevices.set(low, new Set());
            pinnedRunningDevices.get(low).add(pid);
          }
        }
      }

      const layout = buildDeviceGroupLayout(autoOrderedIds, perIp, isoMap);
      const modelsByIpIndex = new Map();

      for (const grp of layout) {
        const groupPids = grp.profileIds;
        const groupPidSet = new Set(groupPids);
        if (!modelsByIpIndex.has(grp.ipIndex)) modelsByIpIndex.set(grp.ipIndex, new Set());
        const ipUsedModels = modelsByIpIndex.get(grp.ipIndex);
        let groupDev = '';
        let candidateMach = '';
        let grpPlatform = resolveAutoGroupPlatform(customCfg, grp.groupIndex, grp.deviceIndexInIp, grp.devicesPerIp);

        if (grp.isIsolated && groupPids.length === 1 && isoMap[groupPids[0]]) {
          const iso = isoMap[groupPids[0]];
          groupDev = iso.deviceId;
          candidateMach = iso.machineId;
          grpPlatform = normalizeDevicePlatform(iso.platform, grpPlatform);
        } else {
          for (const pid of groupPids) {
            const memDev = profileDeviceIds.get(pid) || '';
            const diskData = rawByProfile.get(pid) || {};
            const diskDev = typeof diskData[`pelican_${pid}__aetheria_device`] === 'string'
              ? diskData[`pelican_${pid}__aetheria_device`].trim()
              : '';
            const cand = UUID_V4_RE.test(memDev) ? memDev : (UUID_V4_RE.test(diskDev) ? diskDev : '');
            const candLow = cand.toLowerCase();
            if (!cand || claimedDevices.has(candLow)) continue;
            if (betaPinActive && pinnedRunningDevices.has(candLow)) {
              const pinOwners = pinnedRunningDevices.get(candLow);
              let belongsToGroup = false;
              for (const opid of pinOwners) {
                if (groupPidSet.has(opid)) { belongsToGroup = true; break; }
              }
              if (!belongsToGroup) continue;
            }
            // Collision guard: if >=2 OTHER active profiles outside this group are STILL holding this nc__nightcamp.online.device
            // (or this group has 2 screens and an outside running client ALSO holds it -> 3-way collision!), NEVER reuse it!
            const owners = ncDevOwners.get(candLow);
            let outsideOwners = 0;
            if (owners) {
              for (const opid of owners) {
                if (!groupPidSet.has(opid)) outsideOwners++;
              }
            }
            if (outsideOwners > 0 && (outsideOwners + groupPids.length) > MAX_SCREENS_PER_DEVICE) {
              continue;
            }
            groupDev = cand;
            break;
          }

          for (const pid of groupPids) {
            const memMach = profileMachineIds.get(pid) || '';
            const diskData = rawByProfile.get(pid) || {};
            const diskMach = typeof diskData[`pelican_${pid}__aetheria_machine`] === 'string'
              ? diskData[`pelican_${pid}__aetheria_machine`].trim().toLowerCase()
              : '';
            const candM = SHA256_HEX_RE.test(memMach) ? memMach : (SHA256_HEX_RE.test(diskMach) ? diskMach : '');
            if (candM) {
              candidateMach = candM;
              break;
            }
          }

          if (!groupDev) {
            groupDev = mintUniqueDeviceId({ avoidModels: ipUsedModels, platform: grpPlatform });
          } else {
            usedDeviceIds.add(groupDev.toLowerCase());
          }
        }
        claimedDevices.add(groupDev.toLowerCase());

        const groupMach = getOrMintMachineIdForDevice(groupDev, candidateMach);
        const spec = { ...resolveDeviceSpec(groupDev, grpPlatform), deviceId: groupDev };
        ipUsedModels.add(spec.model);

        for (const pid of groupPids) {
          const prevMemDev = profileDeviceIds.get(pid) || '';
          const prevMemMach = profileMachineIds.get(pid) || '';
          if (betaPinActive && clients.has(pid) && prevMemDev) {
            claimedDevices.add(prevMemDev.toLowerCase());
            continue;
          }
          const devKey = `pelican_${pid}__aetheria_device`;
          const ncDevKey = `pelican_${pid}__nc__nightcamp.online.device`;
          const machKey = `pelican_${pid}__aetheria_machine`;
          const expectedNcDev = JSON.stringify(String(groupDev).replace(/-/g, ''));
          const diskData = rawByProfile.get(pid) || {};
          const diskDev = typeof diskData[devKey] === 'string' ? diskData[devKey].trim() : '';
          const diskNcDev = typeof diskData[ncDevKey] === 'string' ? diskData[ncDevKey].trim() : '';
          const diskMach = typeof diskData[machKey] === 'string' ? diskData[machKey].trim().toLowerCase() : '';
          const hasLegacyRaw = Object.prototype.hasOwnProperty.call(diskData, 'aetheria.device') || Object.prototype.hasOwnProperty.call(diskData, 'aetheria.machine');

          profileDeviceIds.set(pid, groupDev);
          profileMachineIds.set(pid, groupMach);
          profileDeviceGroupIndex.set(pid, grp.groupIndex);
          profileDeviceSpecs.set(pid, spec);

          if (diskDev !== groupDev || diskNcDev !== expectedNcDev || diskMach !== groupMach || hasLegacyRaw) {
            saveProfileStorage(pid, { [devKey]: groupDev, [ncDevKey]: expectedNcDev, [machKey]: groupMach });
          }

          if (prevMemDev && (prevMemDev !== groupDev || prevMemMach !== groupMach)) {
            const c = clients.get(pid);
            if (c && c.sessionId) {
              ensureSessionHooks(c.sessionId, pid, c).catch(() => {});
              evaluate(c, profileInitScript(pid), 4500).catch(() => {});
            }
          }
        }
      }
    } catch (_) {}
  }

  function initDeviceIdsFromStorage() {
    if (deviceIdsInitialized) return;
    rebalanceDeviceGroups(null, true);
  }

  function ensureProfileDeviceId(profileId) {
    initDeviceIdsFromStorage();
    if (!profileId) return mintUniqueDeviceId();
    if (profileDeviceIds.has(profileId)) return profileDeviceIds.get(profileId);
    rebalanceDeviceGroups(profileId, false);
    if (profileDeviceIds.has(profileId)) return profileDeviceIds.get(profileId);
    rebalanceDeviceGroups(profileId, true);
    return profileDeviceIds.get(profileId) || mintUniqueDeviceId();
  }

  function ensureProfileMachineId(profileId) {
    if (!profileId) return mintUniqueMachineId();
    if (profileMachineIds.has(profileId)) return profileMachineIds.get(profileId);
    const devId = ensureProfileDeviceId(profileId);
    if (profileMachineIds.has(profileId)) return profileMachineIds.get(profileId);
    const assignedMach = getOrMintMachineIdForDevice(devId);
    profileMachineIds.set(profileId, assignedMach);
    saveProfileStorage(profileId, { [`pelican_${profileId}__aetheria_machine`]: assignedMach });
    return assignedMach;
  }

  function ensureProfileDeviceGroupIndex(profileId) {
    if (profileId && profileDeviceGroupIndex.has(profileId)) {
      const idx = profileDeviceGroupIndex.get(profileId);
      return typeof idx === 'number' ? idx : 1;
    }
    ensureProfileDeviceId(profileId);
    const idx = profileDeviceGroupIndex.get(profileId);
    return typeof idx === 'number' ? idx : 1;
  }

  function ensureProfileDeviceSpec(profileId) {
    if (profileId && profileDeviceSpecs.has(profileId) && profileDeviceIds.has(profileId)) {
      const cached = profileDeviceSpecs.get(profileId);
      if (cached && cached.deviceId === profileDeviceIds.get(profileId)) return cached;
    }
    const devId = ensureProfileDeviceId(profileId);
    if (profileId && profileDeviceSpecs.has(profileId)) {
      const cached = profileDeviceSpecs.get(profileId);
      if (cached && cached.deviceId === devId) return cached;
    }
    const cfg = loadCustomIpDeviceConfig();
    if (profileId) {
      const customMap = buildCustomProfileMap(cfg);
      const customEntry = customMap.get(profileId);
      if (customEntry && customEntry.dg) {
        const spec = { ...resolveDeviceSpec(devId, customEntry.dg.platform || 'pc'), deviceId: devId };
        profileDeviceSpecs.set(profileId, spec);
        return spec;
      }
      if (cfg.isolatedDevices && cfg.isolatedDevices[profileId]) {
        const spec = { ...resolveDeviceSpec(devId, cfg.isolatedDevices[profileId].platform || 'pc'), deviceId: devId };
        profileDeviceSpecs.set(profileId, spec);
        return spec;
      }
    }
    const gIdx = profileId ? (profileDeviceGroupIndex.get(profileId) || 1) : 1;
    const perIp = getScreensPerIp();
    const devicesPerIp = Math.ceil(perIp / MAX_SCREENS_PER_DEVICE);
    const devIdxInIp = ((Math.max(1, gIdx) - 1) % Math.max(1, devicesPerIp)) + 1;
    const plat = resolveAutoGroupPlatform(cfg, gIdx, devIdxInIp, devicesPerIp);
    const spec = { ...resolveDeviceSpec(devId, plat), deviceId: devId };
    if (profileId) profileDeviceSpecs.set(profileId, spec);
    return spec;
  }

  function getDeviceGroupsSnapshot() {
    initDeviceIdsFromStorage();
    rebalanceDeviceGroups(null, false);
    const customCfg = loadCustomIpDeviceConfig();
    const customMap = buildCustomProfileMap(customCfg);
    const isoMap = (customCfg.isolatedDevices && typeof customCfg.isolatedDevices === 'object') ? customCfg.isolatedDevices : {};
    const orderedIds = getOrderedProfileIds().filter(pid => !customMap.has(pid));
    const perIp = getScreensPerIp();
    const layout = buildDeviceGroupLayout(orderedIds, perIp, isoMap);
    let poolItems = [];
    try {
      if (screenProxy && typeof screenProxy.loadPool === 'function') {
        const reservedIds = new Set();
        const reservedIpPorts = new Set();
        try {
          if (typeof screenProxy.getCustomGroupLeases === 'function') {
            for (const cl of (screenProxy.getCustomGroupLeases() || [])) {
              if (!cl || !cl.assigned) continue;
              if (cl.proxyId) reservedIds.add(String(cl.proxyId));
              const host = String(cl.proxyHost || cl.ip || '').trim();
              const port = Number(cl.proxyPort) || 0;
              if (host) reservedIpPorts.add(`${host}:${port}`);
            }
          }
        } catch (_) {}
        const p = screenProxy.loadPool();
        if (p && Array.isArray(p.proxies)) {
          poolItems = p.proxies.filter(x => {
            if (!x || x.enabled === false || x.blocked) return false;
            if (x.proxyId && reservedIds.has(String(x.proxyId))) return false;
            const host = String(x.host || x.labelIp || '').trim();
            const port = Number(x.port) || 0;
            if (host && reservedIpPorts.has(`${host}:${port}`)) return false;
            return true;
          });
        }
      }
    } catch (_) {}

    return layout.map(grp => {
      const firstPid = grp.profileIds[0];
      const deviceId = firstPid ? ensureProfileDeviceId(firstPid) : '';
      const machineId = firstPid ? ensureProfileMachineId(firstPid) : '';
      const isoEntry = (grp.isIsolated && firstPid && isoMap[firstPid]) ? isoMap[firstPid] : null;
      const platform = isoEntry
        ? normalizeDevicePlatform(isoEntry.platform, 'pc')
        : resolveAutoGroupPlatform(customCfg, grp.groupIndex, grp.deviceIndexInIp, grp.devicesPerIp);
      const spec = resolveDeviceSpec(deviceId, platform);
      let activeSnap = grp.leaseProxyIp
        ? { proxyId: grp.leaseProxyId, ip: grp.leaseProxyIp, proxyPort: grp.leaseProxyPort }
        : null;
      if (!activeSnap && screenProxy && typeof screenProxy.getProfileLeaseSnapshot === 'function') {
        for (const pid of (grp.ipProfileIds || grp.profileIds || [])) {
          const snap = screenProxy.getProfileLeaseSnapshot(pid);
          if (snap && snap.active && snap.ip) {
            activeSnap = snap;
            break;
          }
        }
      }
      const poolItem = !activeSnap ? (poolItems[grp.ipIndex - 1] || null) : null;
      return {
        groupIndex: grp.groupIndex,
        ipIndex: grp.ipIndex,
        deviceIndexInIp: grp.deviceIndexInIp,
        devicesPerIp: grp.devicesPerIp,
        screensPerIp: grp.screensPerIp,
        deviceSubSizes: grp.deviceSubSizes,
        isIsolated: Boolean(grp.isIsolated),
        ipSlotStart: grp.ipSlotStart,
        ipProfileIds: grp.ipProfileIds,
        proxyId: (activeSnap && activeSnap.proxyId) || (poolItem ? (poolItem.proxyId || null) : null),
        proxyIp: (activeSnap && activeSnap.ip) || (poolItem ? (poolItem.labelIp || poolItem.host || null) : null),
        proxyPort: (activeSnap && activeSnap.proxyPort) || (poolItem ? (poolItem.port || null) : null),
        platform: spec.platform,
        platformOverride: (customCfg.autoGroupPlatforms && customCfg.autoGroupPlatforms[String(grp.groupIndex)]) || null,
        defaultPlatformMode: customCfg.defaultPlatformMode || 'pc',
        deviceModel: spec.model,
        deviceGpu: spec.gpu,
        deviceTouch: spec.touch,
        deviceId,
        machineId,
        maxScreens: grp.maxScreens,
        maxScreensPerDevice: grp.maxScreensPerDevice,
        profileIds: grp.profileIds
      };
    });
  }

  async function rotateSingleProfileDeviceId(profileId, opts = {}) {
    initDeviceIdsFromStorage();
    const pid = String(profileId || '').trim();
    if (!pid) return null;
    rebalanceDeviceGroups(pid, false);
    const cfg = loadCustomIpDeviceConfig();

    // Case 1: Profile belongs to a Custom IP Group -> rotate ONLY this profile (splitting it if shared!)
    for (const ig of cfg.ipGroups) {
      const customDg = (ig.deviceGroups || []).find(d => Array.isArray(d.profileIds) && d.profileIds.includes(pid));
      if (customDg) {
        const plat = normalizeDevicePlatform(customDg.platform, 'pc');
        const avoidModels = new Set();
        for (const otherDg of (ig.deviceGroups || [])) {
          if (otherDg && otherDg.deviceId) {
            avoidModels.add(resolveDeviceSpec(otherDg.deviceId, otherDg.platform || 'pc').model);
          }
        }
        const nextDev = mintUniqueDeviceId({ avoidModels, platform: plat });
        const nextMach = mintUniqueMachineId(`single-custom:${pid}:${nextDev.toLowerCase()}:${Date.now()}`);
        deviceMachineMap.set(nextDev.toLowerCase(), nextMach);
        let targetDg = customDg;
        if (customDg.profileIds.length > 1) {
          customDg.profileIds = customDg.profileIds.filter(x => x !== pid);
          const newDg = {
            id: `cdg_${crypto.randomBytes(4).toString('hex')}`,
            name: `Device #${ig.deviceGroups.length + 1} (แยกเดี่ยว)`,
            platform: plat,
            deviceId: nextDev,
            machineId: nextMach,
            profileIds: [pid]
          };
          ig.deviceGroups.push(newDg);
          targetDg = newDg;
        } else {
          customDg.deviceId = nextDev;
          customDg.machineId = nextMach;
        }
        saveCustomIpDeviceConfig(cfg);
        await syncProfileDeviceIdentity(pid, nextDev, nextMach, true, { reloadIfStuck: Boolean(opts.reloadIfStuck) });
        rebalanceDeviceGroups(null, true);
        const spec = resolveDeviceSpec(nextDev, plat);
        return {
          groupIndex: -1,
          isCustom: true,
          isIsolated: true,
          ipGroupId: ig.id,
          deviceGroupId: targetDg.id,
          platform: spec.platform,
          deviceModel: spec.model,
          deviceGpu: spec.gpu,
          deviceTouch: spec.touch,
          deviceId: nextDev,
          machineId: nextMach,
          profileIds: [pid]
        };
      }
    }

    // Case 2: Profile is in Auto Groups -> isolate ONLY this profile onto its own guaranteed-unique Device ID
    // without touching or overwriting its group partner or ANY other screen!
    const customMap = buildCustomProfileMap(cfg);
    const orderedIds = getOrderedProfileIds(pid).filter(id => !customMap.has(id));
    const perIp = getScreensPerIp();
    const layoutBefore = buildDeviceGroupLayout(orderedIds, perIp, cfg.isolatedDevices || {});
    const oldGrp = layoutBefore.find(g => g.profileIds.includes(pid)) || null;
    const plat = (cfg.isolatedDevices && cfg.isolatedDevices[pid]?.platform)
      || (oldGrp ? resolveAutoGroupPlatform(cfg, oldGrp.groupIndex, oldGrp.deviceIndexInIp, oldGrp.devicesPerIp) : (cfg.defaultPlatformMode === 'android' ? 'android' : 'pc'));
    const avoidModels = collectIpBlockModels(oldGrp ? oldGrp.ipProfileIds : orderedIds, pid);
    const assigned = mintUniqueDeviceId({ avoidModels, platform: plat });
    const assignedMach = mintUniqueMachineId(`single-profile:${pid}:${assigned.toLowerCase()}:${Date.now()}`);
    deviceMachineMap.set(assigned.toLowerCase(), assignedMach);
    const spec = resolveDeviceSpec(assigned, plat);

    if (!cfg.isolatedDevices || typeof cfg.isolatedDevices !== 'object') cfg.isolatedDevices = {};
    cfg.isolatedDevices[pid] = {
      deviceId: assigned,
      machineId: assignedMach,
      platform: spec.platform,
      rotatedAt: Date.now()
    };
    saveCustomIpDeviceConfig(cfg);
    await syncProfileDeviceIdentity(pid, assigned, assignedMach, true, { reloadIfStuck: Boolean(opts.reloadIfStuck) });
    rebalanceDeviceGroups(null, true);

    const freshLayout = buildDeviceGroupLayout(orderedIds, perIp, cfg.isolatedDevices);
    const newGrp = freshLayout.find(g => g.profileIds.includes(pid)) || oldGrp;
    return {
      groupIndex: newGrp ? newGrp.groupIndex : 1,
      ipIndex: newGrp ? newGrp.ipIndex : 1,
      deviceIndexInIp: newGrp ? newGrp.deviceIndexInIp : 1,
      devicesPerIp: newGrp ? newGrp.devicesPerIp : 1,
      screensPerIp: perIp,
      deviceSubSizes: newGrp ? newGrp.deviceSubSizes : [1],
      isIsolated: true,
      ipSlotStart: newGrp ? newGrp.ipSlotStart : 1,
      ipProfileIds: newGrp ? newGrp.ipProfileIds : [pid],
      platform: spec.platform,
      deviceModel: spec.model,
      deviceGpu: spec.gpu,
      deviceTouch: spec.touch,
      deviceId: assigned,
      machineId: assignedMach,
      maxScreens: 1,
      maxScreensPerDevice: 1,
      profileIds: [pid]
    };
  }

  async function rotateDeviceGroup(target) {
    initDeviceIdsFromStorage();
    rebalanceDeviceGroups(null, false);
    const cfg = loadCustomIpDeviceConfig();
    if (typeof target === 'string' && target.trim()) {
      const t = target.trim();
      for (const ig of cfg.ipGroups) {
        const customDg = ig.deviceGroups.find(
          d => d.id === t || d.deviceId.toLowerCase() === t.toLowerCase() || d.profileIds.includes(t)
        );
        if (customDg) {
          const rotRes = await mutateCustomIpDevices({ action: 'rotate_custom_device', ipGroupId: ig.id, deviceGroupId: customDg.id });
          const spec = resolveDeviceSpec(rotRes.deviceId, customDg.platform || 'pc');
          return {
            groupIndex: -1,
            isCustom: true,
            ipGroupId: ig.id,
            deviceGroupId: customDg.id,
            platform: spec.platform,
            deviceModel: spec.model,
            deviceGpu: spec.gpu,
            deviceTouch: spec.touch,
            deviceId: rotRes.deviceId,
            machineId: rotRes.machineId,
            profileIds: [...customDg.profileIds]
          };
        }
      }
    }

    const customMap = buildCustomProfileMap(cfg);
    const isoMap = (cfg.isolatedDevices && typeof cfg.isolatedDevices === 'object') ? cfg.isolatedDevices : {};
    const orderedIds = getOrderedProfileIds().filter(pid => !customMap.has(pid));
    if (orderedIds.length === 0) return null;
    const perIp = getScreensPerIp();
    const layout = buildDeviceGroupLayout(orderedIds, perIp, isoMap);
    if (layout.length === 0) return null;

    let targetGrp = null;
    if (typeof target === 'number' && Number.isFinite(target) && target >= 1) {
      targetGrp = layout[Math.floor(target) - 1] || null;
    } else if (typeof target === 'string' && target.trim()) {
      const t = target.trim();
      if (/^\d+$/.test(t)) {
        targetGrp = layout[Math.max(0, parseInt(t, 10) - 1)] || null;
      } else {
        targetGrp = layout.find(g => g.profileIds.includes(t)) || null;
        if (!targetGrp) {
          targetGrp = layout.find(g => g.profileIds.some(pid => (profileDeviceIds.get(pid) || '').toLowerCase() === t.toLowerCase())) || null;
        }
      }
    }

    if (!targetGrp) return null;

    const groupPids = targetGrp.profileIds;
    const isoEntry = (targetGrp.isIsolated && groupPids.length === 1 && isoMap[groupPids[0]]) ? isoMap[groupPids[0]] : null;
    const grpPlat = isoEntry
      ? normalizeDevicePlatform(isoEntry.platform, 'pc')
      : resolveAutoGroupPlatform(cfg, targetGrp.groupIndex, targetGrp.deviceIndexInIp, targetGrp.devicesPerIp);
    const avoidModels = collectIpBlockModels(targetGrp.ipProfileIds, groupPids[0]);
    const assigned = mintUniqueDeviceId({ avoidModels, platform: grpPlat });
    const assignedMach = mintUniqueMachineId('device-group:' + assigned.toLowerCase() + ':' + Date.now());
    deviceMachineMap.set(assigned.toLowerCase(), assignedMach);
    const spec = resolveDeviceSpec(assigned, grpPlat);

    if (isoEntry) {
      cfg.isolatedDevices[groupPids[0]] = {
        deviceId: assigned,
        machineId: assignedMach,
        platform: spec.platform,
        rotatedAt: Date.now()
      };
      saveCustomIpDeviceConfig(cfg);
    }

    for (const pid of groupPids) {
      await syncProfileDeviceIdentity(pid, assigned, assignedMach, true);
      profileDeviceGroupIndex.set(pid, targetGrp.groupIndex);
      profileDeviceSpecs.set(pid, { ...spec, deviceId: assigned });
    }

    return {
      groupIndex: targetGrp.groupIndex,
      ipIndex: targetGrp.ipIndex,
      deviceIndexInIp: targetGrp.deviceIndexInIp,
      devicesPerIp: targetGrp.devicesPerIp,
      screensPerIp: targetGrp.screensPerIp,
      deviceSubSizes: targetGrp.deviceSubSizes,
      isIsolated: Boolean(targetGrp.isIsolated),
      ipSlotStart: targetGrp.ipSlotStart,
      ipProfileIds: targetGrp.ipProfileIds,
      platform: spec.platform,
      deviceModel: spec.model,
      deviceGpu: spec.gpu,
      deviceTouch: spec.touch,
      deviceId: assigned,
      machineId: assignedMach,
      maxScreens: targetGrp.maxScreens,
      maxScreensPerDevice: targetGrp.maxScreensPerDevice,
      profileIds: groupPids
    };
  }

  async function rotateProfileDeviceId(profileId, opts = {}) {
    const res = await rotateSingleProfileDeviceId(profileId, opts);
    return res ? res.deviceId : null;
  }

  async function rotateAllDeviceIds() {
    initDeviceIdsFromStorage();
    rebalanceDeviceGroups(null, false);
    const cfg = loadCustomIpDeviceConfig();
    const customMap = buildCustomProfileMap(cfg);
    const orderedIds = getOrderedProfileIds().filter(pid => !customMap.has(pid));
    const layout = buildDeviceGroupLayout(orderedIds, getScreensPerIp(), cfg.isolatedDevices || {});
    const rotatedByProfile = {};
    const groups = [];
    for (let g = 1; g <= layout.length; g++) {
      const grp = await rotateDeviceGroup(g);
      if (grp) {
        groups.push(grp);
        for (const pid of grp.profileIds) {
          rotatedByProfile[pid] = grp.deviceId;
        }
      }
    }
    return { deviceIds: rotatedByProfile, groups };
  }

  function loadKnownTargets() {
    if (!knownTargetsFile) return;
    try {
      if (!fs.existsSync(knownTargetsFile)) return;
      const raw = JSON.parse(fs.readFileSync(knownTargetsFile, 'utf8'));
      if (raw && typeof raw === 'object') {
        for (const [k, v] of Object.entries(raw)) if (typeof k === 'string' && typeof v === 'string') knownTargets.set(k, v);
      }
    } catch (_) {}
  }
  function saveKnownTargets() {
    if (!knownTargetsFile) return;
    try {
      if (!fs.existsSync(sessionsDir)) return;
      fs.writeFileSync(knownTargetsFile, JSON.stringify(Object.fromEntries(knownTargets), null, 2), 'utf8');
    } catch (_) {}
  }
  function loadKnownProxyContexts() {
    if (!knownProxyContextsFile) return;
    try {
      if (!fs.existsSync(knownProxyContextsFile)) return;
      const raw = JSON.parse(fs.readFileSync(knownProxyContextsFile, 'utf8'));
      if (raw && typeof raw === 'object') {
        for (const [k, v] of Object.entries(raw)) if (typeof k === 'string' && typeof v === 'string') knownProxyContexts.set(k, v);
      }
    } catch (_) {}
  }
  function saveKnownProxyContexts() {
    if (!knownProxyContextsFile) return;
    try {
      if (!fs.existsSync(sessionsDir)) return;
      fs.writeFileSync(knownProxyContextsFile, JSON.stringify(Object.fromEntries(knownProxyContexts), null, 2), 'utf8');
    } catch (_) {}
  }
  function loadKnownDirectContexts() {
    if (!knownDirectContextsFile) return;
    try {
      if (!fs.existsSync(knownDirectContextsFile)) return;
      const raw = JSON.parse(fs.readFileSync(knownDirectContextsFile, 'utf8'));
      if (raw && typeof raw === 'object') {
        for (const [k, v] of Object.entries(raw)) if (typeof k === 'string' && typeof v === 'string') knownDirectContexts.set(k, v);
      }
    } catch (_) {}
  }
  function saveKnownDirectContexts() {
    if (!knownDirectContextsFile) return;
    try {
      if (!fs.existsSync(sessionsDir)) return;
      fs.writeFileSync(knownDirectContextsFile, JSON.stringify(Object.fromEntries(knownDirectContexts), null, 2), 'utf8');
    } catch (_) {}
  }
  function isDirectContextClient(c) {
    if (!c) return false;
    if (c.isDirectContext === true) return true;
    return Boolean(c.targetId && c.browserContextId && knownDirectContexts.get(c.targetId) === c.browserContextId);
  }
  function isKnownProxyTargetContext(t, customContexts) {
    if (!t || !t.browserContextId) return false;
    if (customContexts && customContexts.has(t.browserContextId)) return true;
    if (knownProxyContexts.get(t.targetId) === t.browserContextId) return true;
    if (!customContexts) return true;
    return false;
  }
  loadKnownTargets();
  loadKnownProxyContexts();
  loadKnownDirectContexts();
  const retryDelays = [1000, 3000, 10000];
  function scheduleReconnect() {
    if(!started || reconnectTimer) return;
    reconnectTimer=setTimeout(async()=>{reconnectTimer=null;try{await rediscover();reconnectDelay=1000;}catch(_){reconnectDelay=Math.min(30000,reconnectDelay*2);scheduleReconnect();}},reconnectDelay);
    reconnectTimer.unref?.();
  }
  function diagnostic(c, state, extra={}) { diagnostics.set(c.profileId,{gameAlive:state!=='closed',botReady:state==='ready',state,...extra}); }

  // A window that is gone (closed with Chrome's X, crashed, browser closed, CDP reconnected) must not stay
  // "open": that made launch answer "already open" and left a proxy with a dead session on the port.
  function drop(c) {
    if (!c) return;
    stopProxy(c);
    if (clients.get(c.profileId) === c) clients.delete(c.profileId);
    c.generation++;clearTimeout(c.retryTimer);c.retryTimer=null;
    if (c.pendingStorageSyncTimer) { clearTimeout(c.pendingStorageSyncTimer); c.pendingStorageSyncTimer = null; }
    maybeDisarmDeepMinimizeIfNoneMinimized();
  }
  function isConfigMutationEval(codeStr) {
    return (
      typeof codeStr === 'string' &&
      codeStr.length > 0 &&
      !codeStr.includes('pelican_embedded_human_check_cfg') &&
      !codeStr.includes('__startCharRenew') &&
      !codeStr.includes('pelican_char_renew_state_v1') &&
      /__set[A-Za-z0-9_]+|__addOrUpdateCMarketRule|__removeCMarketRule|applyScriptPlan|applyPelicanSettings|importAllBotSettings|setItem\s*\(\s*['"]pelican_/.test(codeStr)
    );
  }
  function scheduleClientStorageSync(c, delayMs = 800) {
    if (!c || !c.sessionId || !storageDir) return;
    if (c.pendingStorageSyncTimer) {
      clearTimeout(c.pendingStorageSyncTimer);
      c.pendingStorageSyncTimer = null;
    }
    const timer = setTimeout(() => {
      if (c.pendingStorageSyncTimer === timer) c.pendingStorageSyncTimer = null;
      if (clients.get(c.profileId) !== c || stoppedProfiles.has(c.profileId)) return;
      c.lastStorageSyncAt = Date.now();
      syncClientStorage(c, true).catch(() => {});
    }, Math.max(50, Number(delayMs) || 800));
    timer.unref?.();
    c.pendingStorageSyncTimer = timer;
  }
  const isGoneError = e => /Session with given id not found|No target with given id|Target closed|CDP closed|CDP not connected/i.test(String(e && e.message || e));

  // ---------- CDP connection ----------
  function openCdpSocket(debuggerUrl, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(debuggerUrl); ws = socket;
      const openingTimeout = setTimeout(() => { reject(new Error('CDP connect timeout')); try { socket.close(); } catch (_) {} }, timeoutMs);
      openingTimeout.unref?.();
      socket.onopen = () => { clearTimeout(openingTimeout); resolve(); };
      socket.onerror = () => { clearTimeout(openingTimeout); reject(new Error('CDP connect failed')); };
      socket.onclose = () => {
        clearTimeout(openingTimeout); reject(new Error('CDP closed'));
        if (ws !== socket) return; ws = null;
        for (const [, p] of pending) { clearTimeout(p.timer); p.reject(new Error('CDP closed')); } pending.clear();
        for (const c of Array.from(clients.values())) { diagnostic(c, 'transport-disconnected', { gameAlive: null }); drop(c); } scheduleReconnect();
      };
      socket.onmessage = ev => {
        if (ws !== socket) return;
        let msg; try { msg = JSON.parse(ev.data); } catch (_) { return; }
        if (msg.id && pending.has(msg.id)) {
          const p = pending.get(msg.id); pending.delete(msg.id); clearTimeout(p.timer);
          if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
        } else if (msg.method) {
          listeners.forEach(fn => { try { fn(msg); } catch (e) {} });
        }
      };
    });
  }
  function updateDetectedBrowserBrand(rawStr) {
    const s = String(rawStr || '');
    const m = s.match(/\b(?:Chrome|Edg)\/(\d+)\.(\d+\.\d+\.\d+)/i) || s.match(/\b(?:Chrome|Edg)\/(\d+)\b/i);
    if (!m) return;
    const major = m[1];
    const full = m[2] ? `${major}.${m[2]}` : `${major}.0.0.0`;
    detectedBrowserBrand = {
      isEdge: /\bEdg\b|\bEdg\//i.test(s),
      major,
      full
    };
  }
  function alignSpecToRunningBrowser(spec) {
    if (!spec || typeof spec !== 'object' || !detectedBrowserBrand || !detectedBrowserBrand.major) return spec;
    const { major, full } = detectedBrowserBrand;
    if (String(spec.chromeMajor || '') === major && String(spec.chromeFull || '') === full) return spec;
    const nextUa = typeof spec.ua === 'string'
      ? spec.ua.replace(/Chrome\/\d+(?:\.\d+\.\d+\.\d+)?/, () => (spec.platform === 'android' && spec.ua.includes('Mobile') ? `Chrome/${full}` : `Chrome/${major}.0.0.0`))
      : spec.ua;
    return {
      ...spec,
      chromeMajor: major,
      chromeFull: full,
      ua: nextUa
    };
  }
  async function connect() {
    if (ws && ws.readyState === 1) return;
    if (wsReady) return wsReady;
    wsReady = (async () => {
      let connectedViaCache = false;
      if (wsUrlFile) {
        try {
          if (fs.existsSync(wsUrlFile)) {
            const cached = JSON.parse(fs.readFileSync(wsUrlFile, 'utf8'));
            if (cached && typeof cached.webSocketDebuggerUrl === 'string' && cached.webSocketDebuggerUrl.startsWith('ws://')) {
              await openCdpSocket(cached.webSocketDebuggerUrl, 12000);
              connectedViaCache = true;
            }
          }
        } catch (_) {
          if (ws) { try { ws.close(); } catch (__) {} ws = null; }
        }
      }
      if (!connectedViaCache) {
        const info = JSON.parse(await getText(`http://127.0.0.1:${CDP_PORT}/json/version`, isRealSession ? 20000 : 6000));
        if (info && (info.Browser || info['User-Agent'])) {
          updateDetectedBrowserBrand(`${info.Browser || ''} ${info['User-Agent'] || ''}`);
        }
        if (wsUrlFile && info && typeof info.webSocketDebuggerUrl === 'string') {
          try { fs.writeFileSync(wsUrlFile, JSON.stringify({ webSocketDebuggerUrl: info.webSocketDebuggerUrl }), 'utf8'); } catch (_) {}
        }
        await openCdpSocket(info.webSocketDebuggerUrl, isRealSession ? 12000 : 8000);
      }
    })();
    try { await wsReady; } finally { wsReady = null; }
    if (!detectedBrowserBrand) {
      const ver = await send('Browser.getVersion', {}, undefined, 2500).catch(() => null);
      if (ver && (ver.product || ver.userAgent)) {
        updateDetectedBrowserBrand(`${ver.product || ''} ${ver.userAgent || ''}`);
      }
    }
    await send('Target.setDiscoverTargets', { discover: true }).catch(() => {});
    scheduleICloudStartupCleanup();
  }
  function send(method, params = {}, sessionId, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      if (!ws || ws.readyState !== 1) return reject(new Error('CDP not connected'));
      const id = nextId++;
      const timer=setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('CDP timeout: ' + method)); } }, timeoutMs);timer.unref?.();
      pending.set(id, { resolve, reject, timer });
      try{ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));}
      catch(e){clearTimeout(timer);pending.delete(id);reject(e);}
    });
  }

  async function browserAlive() {
    if (ws && ws.readyState === 1) return true;
    if (wsUrlFile && fs.existsSync(wsUrlFile)) {
      try { await connect(); return Boolean(ws && ws.readyState === 1); } catch (_) {}
    }
    try { await getText(`http://127.0.0.1:${CDP_PORT}/json/version`, isRealSession ? 15000 : 6000); return true; } catch (e) { return false; }
  }

  function killStuckBrowserProcesses() {
    if (!sessionsDir || sessionsDir === 'fake' || typeof execFile !== 'function') return Promise.resolve();
    return new Promise((resolve) => {
      const escapedDir = String(userDataDir || '').replace(/'/g, "''");
      const portFlag = `--remote-debugging-port=${CDP_PORT}`;
      const psCmd = `
        $dir = '${escapedDir}';
        $portFlag = '${portFlag}';
        Get-CimInstance Win32_Process -Filter "Name = 'chrome.exe' OR Name = 'msedge.exe'" -ErrorAction SilentlyContinue | Where-Object {
          $_.CommandLine -and ($_.CommandLine.IndexOf($dir, [System.StringComparison]::OrdinalIgnoreCase) -ge 0 -or $_.CommandLine.IndexOf($portFlag, [System.StringComparison]::OrdinalIgnoreCase) -ge 0)
        } | ForEach-Object {
          Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
        }
      `;
      execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psCmd], { timeout: 6000, windowsHide: true }, () => {
        for (const dirCand of [userDataDir, `${userDataDir}_edge`, `${userDataDir}_pmhee`]) {
          for (const lockName of ['SingletonLock', 'SingletonSocket', 'SingletonCookie', 'lockfile']) {
            try {
              const lp = path.join(dirCand, lockName);
              if (fs.existsSync(lp)) fs.unlinkSync(lp);
            } catch (_) {}
          }
        }
        setTimeout(resolve, 400);
      });
    });
  }

  let ensureBrowserPromise = null;
  let lastLaunchedBrowserKind = null;
  function ensureBrowser(forceClean = false) {
    if (!ensureBrowserPromise) {
      ensureBrowserPromise = ensureBrowserOnce(forceClean).finally(() => {
        ensureBrowserPromise = null;
      });
    }
    return ensureBrowserPromise;
  }

  function detectRunningBrowserKindByProcess() {
    return new Promise((resolve) => {
      if (process.platform !== 'win32') return resolve(null);
      const portFlag = `--remote-debugging-port=${CDP_PORT}`;
      const psCmd = `
        $p = Get-CimInstance Win32_Process -Filter "Name = 'chrome.exe' OR Name = 'msedge.exe'" -ErrorAction SilentlyContinue | Where-Object {
          $_.CommandLine -and $_.CommandLine.IndexOf('${portFlag}', [System.StringComparison]::OrdinalIgnoreCase) -ge 0 -and $_.CommandLine -notmatch '--type='
        } | Select-Object -First 1
        if ($p) { Write-Output ($p.ExecutablePath + '|' + $p.CommandLine) }
      `;
      execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psCmd], { timeout: 4000, windowsHide: true }, (err, stdout) => {
        if (err || !stdout) return resolve(null);
        const line = String(stdout).trim();
        if (!line) return resolve(null);
        if (/msedge\.exe|_browser_edge/i.test(line)) return resolve('edge');
        if (/pmheebrowser|cloakbrowser|_browser_pmhee/i.test(line)) return resolve('pmhee');
        if (/chrome\.exe/i.test(line)) return resolve('chrome');
        resolve(null);
      });
    });
  }

  async function detectRunningBrowserKind() {
    const byProc = await detectRunningBrowserKindByProcess().catch(() => null);
    if (byProc) return byProc;
    try {
      const info = JSON.parse(await getText(`http://127.0.0.1:${CDP_PORT}/json/version`, 3000));
      const str = `${info?.Browser || ''} ${info?.['User-Agent'] || ''}`;
      if (/\bEdg\b|\bEdg\//i.test(str)) return 'edge';
      if (/\bChrome\//i.test(str)) return lastLaunchedBrowserKind === 'pmhee' ? 'pmhee' : 'chrome';
    } catch (_) {}
    return null;
  }

  async function resetIdleBrowserIfKindChanged(nextKind) {
    if (!isRealSession || clients.size > 0) return false;
    if (!(await browserAlive())) return false;
    const desired = nextKind === 'edge' ? 'edge' : (nextKind === 'pmhee' ? 'pmhee' : 'chrome');
    const runningKind = await detectRunningBrowserKind();
    if (!runningKind || runningKind === desired) return false;
    try {
      await connect();
      const tRes = await send('Target.getTargets', {}, undefined, 4000).catch(() => null);
      const hasActivePage = (tRes?.targetInfos || []).some(t =>
        t.type === 'page' &&
        typeof t.url === 'string' &&
        (
          t.url.includes('nightcamp.app') ||
          t.url.includes('smailpro.com') ||
          t.url.includes('sonjj.com') ||
          t.url.includes('icloud.com') ||
          t.url.includes('apple.com') ||
          t.url.includes('google.com') ||
          t.url.includes('live.com') ||
          t.url.includes('microsoft.com')
        )
      );
      if (hasActivePage) return false;
    } catch (_) {}
    if (ws) { try { ws.close(); } catch (_) {} ws = null; }
    await killStuckBrowserProcesses();
    lastLaunchedBrowserKind = null;
    return true;
  }

  async function ensureBrowserOnce(forceClean = false) {
    const settings = getSettings() || {};
    const desiredKind = settings.browserKind === 'edge' ? 'edge' : (settings.browserKind === 'pmhee' ? 'pmhee' : 'chrome');
    if (desiredKind === 'pmhee' && !findBrowser('pmhee', { strict: true })) {
      throw new Error('ยังไม่ได้ติดตั้ง Pmhee Browser กรุณาเปิดเมนู "เลือก Browser" แล้วกดดาวน์โหลดก่อนใช้งาน');
    }
    if (!forceClean && await browserAlive()) {
      try {
        await connect();
        const tRes = await send('Target.getTargets', {}, undefined, isRealSession ? 15000 : 4000);
        if (isRealSession && clients.size === 0) {
          const hasActivePage = (tRes?.targetInfos || []).some(t =>
            t.type === 'page' &&
            typeof t.url === 'string' &&
            (
              t.url.includes('nightcamp.app') ||
              t.url.includes('smailpro.com') ||
              t.url.includes('sonjj.com') ||
              t.url.includes('icloud.com') ||
              t.url.includes('apple.com') ||
              t.url.includes('google.com') ||
              t.url.includes('live.com') ||
              t.url.includes('microsoft.com')
            )
          );
          if (!hasActivePage) {
            const runningKind = await detectRunningBrowserKind();
            const resolvedExe = findBrowser(desiredKind) || '';
            const resolvedDesiredKind = desiredKind === 'pmhee'
              ? 'pmhee'
              : (/msedge\.exe$/i.test(resolvedExe)
                ? 'edge'
                : (/pmheebrowser|cloakbrowser/i.test(resolvedExe) ? 'pmhee' : (/chrome\.exe$/i.test(resolvedExe) ? 'chrome' : desiredKind)));
            if (runningKind && runningKind !== resolvedDesiredKind && resolvedExe) {
              if (ws) { try { ws.close(); } catch (_) {} ws = null; }
              forceClean = true;
            }
          }
        }
        if (!forceClean) return;
      } catch (e) {
        if (clients.size > 0) throw e;
        if (ws) { try { ws.close(); } catch (_) {} ws = null; }
        // Before killing any running browser processes, verify whether CDP HTTP is actually dead
        // (a busy Edge/Chrome with 20-30 proxy windows can momentarily lag on Target.getTargets!)
        let stillAliveHttp = false;
        try {
          await getText(`http://127.0.0.1:${CDP_PORT}/json/version`, 5000);
          stillAliveHttp = true;
        } catch (_) {}
        if (stillAliveHttp) {
          await new Promise(r => setTimeout(r, 600));
          await connect();
          await send('Target.getTargets', {}, undefined, 15000);
          return;
        }
        forceClean = true;
      }
    }
    if (forceClean && clients.size === 0) {
      await killStuckBrowserProcesses();
    }
    const exe = findBrowser(desiredKind);
    if (!exe) {
      if (desiredKind === 'pmhee') {
        throw new Error('ยังไม่ได้ติดตั้ง Pmhee Browser กรุณาเปิดเมนู "เลือก Browser" แล้วกดดาวน์โหลดก่อนใช้งาน');
      }
      throw new Error('ไม่พบ Google Chrome หรือ Microsoft Edge ในเครื่อง');
    }
    const isEdgeExe = /msedge\.exe$/i.test(exe);
    const isPmheeBrowser = desiredKind === 'pmhee' || /pmheebrowser|cloakbrowser/i.test(exe);
    if (isPmheeBrowser) {
      try { pmheeBrowserManager.ensurePmheeIconPatched(exe); } catch (_) {}
    }
    const activeUserDataDir = isRealSession
      ? (isPmheeBrowser ? `${userDataDir}_pmhee` : (isEdgeExe ? `${userDataDir}_edge` : userDataDir))
      : userDataDir;
    fs.mkdirSync(activeUserDataDir, { recursive: true });
    if (isRealSession) {
      for (const bloatDir of ['component_crx_cache', 'optimization_guide_model_store', 'CertificateRevocation', 'WasmTtsEngine', 'Safe Browsing', 'Crashpad', 'segmentation_platform', 'OnDeviceHeadSuggestModel', 'GrShaderCache', 'ShaderCache']) {
        try {
          const bp = path.join(activeUserDataDir, bloatDir);
          if (fs.existsSync(bp)) fs.rmSync(bp, { recursive: true, force: true });
        } catch (_) {}
      }
    }
    const extraCacheArgs = [];
    if (isRealSession && process.env.PELICAN_TEST_INSTANCE !== '1') {
      try {
        const os = require('os');
        const cacheSub = isPmheeBrowser ? 'browser_cache_pmhee' : (isEdgeExe ? 'browser_cache_edge' : 'browser_cache');
        const cCacheDir = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'PmheeNightcamp', cacheSub);
        fs.mkdirSync(cCacheDir, { recursive: true });
        extraCacheArgs.push(`--disk-cache-dir=${cCacheDir}`, '--disk-cache-size=104857600');
      } catch (_) {}
    }
    const args = [
      `--remote-debugging-port=${CDP_PORT}`, '--remote-allow-origins=*',
      `--user-data-dir=${activeUserDataDir}`,
      ...extraCacheArgs,
      ...(isPmheeBrowser ? ['--fingerprint-platform=windows'] : []),
      ...(isBetaModeEnabled() ? ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp'] : []),
      '--disable-extensions',
      '--disable-component-update',
      '--disable-domain-reliability',
      '--disable-breakpad',
      '--disable-blink-features=AutomationControlled',
      '--disable-background-mode',
      // the bot's timers must keep running in background / covered windows
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      '--disable-features=IntensiveWakeUpThrottling',
      // many game windows in one browser: Chrome drops the oldest WebGL context past 16 live ones
      '--max-active-webgl-contexts=256',
      '--no-first-run', '--no-default-browser-check', '--mute-audio', 'about:blank'
    ];
    browserProc = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: false });
    browserProc.unref();
    lastLaunchedBrowserKind = isPmheeBrowser ? 'pmhee' : (isEdgeExe ? 'edge' : 'chrome');
    let cleanedMidWait = forceClean;
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 300));
      if (await browserAlive()) {
        try {
          await connect();
          const tRes = await send('Target.getTargets', {}, undefined, 10000);
          startupPages = (tRes?.targetInfos || []).filter(t => t.type === 'page' && (!t.url || t.url === 'about:blank')).map(t => t.targetId);
          return;
        } catch (e) {
          if (ws) { try { ws.close(); } catch (_) {} ws = null; }
        }
      }
      if (i === 25 && !cleanedMidWait && clients.size === 0 && !(await browserAlive())) {
        cleanedMidWait = true;
        await killStuckBrowserProcesses();
        browserProc = spawn(exe, args, { detached: true, stdio: 'ignore' });
        browserProc.unref();
      }
    }
    throw new Error('เปิดเบราว์เซอร์ไม่สำเร็จ');
  }

  // ---------- bot injection ----------
  async function botSource(profileId) {
    const selected=profileScriptSource?.(profileId);
    if(typeof selected==='string')return selected;
    if(profileScriptSource) throw Error('MANAGED_SCRIPT_SOURCE_UNAVAILABLE');
    if (preferLocalBot) return fs.readFileSync(localBotPath, 'utf8');
    try {
      const code = await getText(BOT_URL + '?t=' + Date.now(), 8000);
      if (code.length > 1000) return code;
    } catch (e) {}
    return fs.readFileSync(localBotPath, 'utf8');
  }
  const MSGPACK = `(function(){ if (!window.msgpack && !window.__pmMsgpackLoading) { window.__pmMsgpackLoading=true; const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/msgpack-lite/0.1.26/msgpack.min.js'; s.onerror=()=>{window.__pmMsgpackLoading=false;}; document.head.appendChild(s); } })(); void 0;`;

  const crashedTargetReloadAt = new Map();
  const crashedTargetFailCount = new Map();
  const profileInitScript = (profileId, initOpts = null) => {
    const betaOn = (initOpts && typeof initOpts.betaOverride === 'boolean') ? initOpts.betaOverride : isBetaModeEnabled();
    const deviceId = ensureProfileDeviceId(profileId);
    const machineId = ensureProfileMachineId(profileId);
    const deviceSpec = alignSpecToRunningBrowser(ensureProfileDeviceSpec(profileId));
    const rawSaved = loadProfileStorage(profileId);
    const saved = {};
    const pfx = profileId ? `pelican_${profileId}__` : 'pelican_';
    for (const [k, v] of Object.entries(rawSaved || {})) {
      if (typeof v !== 'string' || isTransientStorageKey(k)) continue;
      if (profileId && k === '__ss:aetheria.session' && isForeignOrMismatchedSessionJwt(profileId, v)) continue;
      if (profileId && isForeignOrStaleNightcampAcct(profileId, k, v)) continue;
      if (profileId && k.startsWith('pelican_')) {
        if (k.startsWith(pfx)) {
          if (k.endsWith('__auth_cfg') && isForeignAuthCfgString(profileId, v)) continue;
          saved[k] = v;
        } else if (!k.includes('__') && k !== 'pelican_auth_cfg' && k !== 'pelican_icon_manifest' && k !== 'pelican_item_catalog' && k !== 'pelican_script_plan' && k !== 'pelican_plan_script_enabled') {
          const mappedKey = pfx + k.slice(8);
          if (isTransientStorageKey(mappedKey)) continue;
          if (isForeignOrStaleNightcampAcct(profileId, mappedKey, v)) continue;
          if (rawSaved[mappedKey] === undefined && saved[mappedKey] === undefined) saved[mappedKey] = v;
        }
      } else {
        saved[k] = v;
      }
    }
    if (profileId && deviceId) {
      saved[`pelican_${profileId}__aetheria_device`] = deviceId;
    }
    if (profileId && machineId) {
      saved[`pelican_${profileId}__aetheria_machine`] = machineId;
    }
    let profileName = '';
    let targetServerName = '';
    const __srvMatchTokens = {
      moonlight: ['moonlight', 'moonlight.nightcamp.app'],
      stardust: ['stardust', 'stardust.nightcamp.app'],
      nightfall: ['nightfall', 'nightfall.nightcamp.app'],
      sunflare: ['sunflare', 'sunflare.nightcamp.app']
    };
    const __matchesTargetSrvStr = (rawVal, tgtName) => {
      const low = String(rawVal || '').trim().toLowerCase();
      if (!low) return true;
      if (low.indexOf('.cloudfront.net') !== -1) return false;
      const tgtLow = String(tgtName || '').trim().toLowerCase();
      const tokens = __srvMatchTokens[tgtLow] || [tgtLow];
      return tokens.some(tok => low.indexOf(tok) !== -1);
    };
    if (profileId && typeof loadProfiles === 'function') {
      try {
        const list = loadProfiles() || [];
        const self = list.find(p => p && p.id === profileId);
        if (self) {
          profileName = String(self.name || '').trim();
          targetServerName = normalizeServerName(self.serverName || '');
          const authKey = `pelican_${profileId}__auth_cfg`;
          let parsedAuth = {};
          try { parsedAuth = JSON.parse(saved[authKey] || '{}') || {}; } catch (_) { parsedAuth = {}; }
          const parsedToggledAt = Number(parsedAuth.userToggledAt) || 0;
          const mgrPushAt = Number(self.lastAuthSyncPushAt) || 0;
          const keepSavedToggle = parsedToggledAt > 0 && parsedToggledAt >= mgrPushAt && typeof parsedAuth.enabled === 'boolean';
          const selfCharName = String(self.charName || '').trim();
          const selfCharEditedAt = Number(self.charEditedAt) || 0;
          const selfCharClearedAt = Number(self.charClearedAt) || 0;
          const selfCharStamp = Math.max(selfCharClearedAt, selfCharEditedAt, mgrPushAt);
          const parsedCharEditedAt = Number(parsedAuth.charEditedAt) || 0;
          const parsedCharClearedAt = Number(parsedAuth.charClearedAt) || 0;
          const parsedCharStamp = Math.max(parsedCharEditedAt, parsedCharClearedAt);
          const syncSelfCharToParsed = () => {
            if (selfCharName) {
              if (!parsedAuth.charName || selfCharStamp >= parsedCharStamp) {
                parsedAuth.charName = selfCharName;
                if (selfCharEditedAt > parsedCharEditedAt) parsedAuth.charEditedAt = selfCharEditedAt;
                parsedAuth.charClearedAt = 0;
              }
            } else if (selfCharStamp > parsedCharEditedAt) {
              parsedAuth.charName = '';
              parsedAuth.charClearedAt = Math.max(parsedCharClearedAt, selfCharClearedAt || selfCharEditedAt || mgrPushAt);
              if (selfCharEditedAt > parsedCharEditedAt) parsedAuth.charEditedAt = selfCharEditedAt;
            }
          };
          if (self.account && !self.autoRegister) {
            if (!keepSavedToggle) parsedAuth.enabled = self.autoLoginEnabled !== false;
            parsedAuth.userDisabledAutoLogin = parsedAuth.enabled === false;
            parsedAuth.username = String(self.account).trim();
            if (targetServerName) {
              parsedAuth.serverName = targetServerName;
              parsedAuth.serverEditedAt = 0;
              parsedAuth.lastManagerPushAt = Math.max(Number(parsedAuth.lastManagerPushAt) || 0, mgrPushAt || Date.now());
            }
            syncSelfCharToParsed();
            if (!keepSavedToggle || typeof parsedAuth.autoResumeBot !== 'boolean') parsedAuth.autoResumeBot = Boolean(self.autoResumeBot);
            parsedAuth.register = false;
            parsedAuth.generatedUser = Boolean(self.generatedAccount);
            saved[authKey] = JSON.stringify(parsedAuth);
          } else if (targetServerName) {
            parsedAuth.serverName = targetServerName;
            parsedAuth.serverEditedAt = 0;
            parsedAuth.lastManagerPushAt = Math.max(Number(parsedAuth.lastManagerPushAt) || 0, mgrPushAt || Date.now());
            syncSelfCharToParsed();
            if (!keepSavedToggle && self.autoLoginEnabled !== undefined) parsedAuth.enabled = self.autoLoginEnabled !== false;
            parsedAuth.userDisabledAutoLogin = parsedAuth.enabled === false;
            if (!keepSavedToggle || typeof parsedAuth.autoResumeBot !== 'boolean') parsedAuth.autoResumeBot = Boolean(self.autoResumeBot);
            saved[authKey] = JSON.stringify(parsedAuth);
          } else if (saved[authKey]) {
            syncSelfCharToParsed();
            saved[authKey] = JSON.stringify(parsedAuth);
          }
          if (targetServerName) {
            const srvKey = `pelican_${profileId}__nc__nightcamp.online.server`;
            if (saved[srvKey] && !__matchesTargetSrvStr(saved[srvKey], targetServerName)) {
              delete saved[srvKey];
              delete saved[`pelican_${profileId}__nc__nightcamp.online.lastPlayed`];
              delete saved['__ss:aetheria.session'];
            }
          }
        }
      } catch (_) {}
    }
    if (!saved['nightcamp.lang']) {
      saved['nightcamp.lang'] = 'th';
    }
    const orderedSaved = {};
    const impSavedKey = profileId ? `pelican_${profileId}__pm_import_stamp` : '';
    if (impSavedKey && typeof saved[impSavedKey] === 'string') {
      orderedSaved[impSavedKey] = saved[impSavedKey];
    }
    const isPriorityStorageKey = k => k.endsWith('__pm_import_stamp') || k.endsWith('_cfg') || k.endsWith('_config') || k.endsWith('__script_plan') || k.endsWith('__plan_script_enabled') || k.endsWith('__auto_loop') || k.endsWith('__bot_running') || k.endsWith('__bot_run_mode') || k.endsWith('__bot_running_at') || k.endsWith('__farm_map') || k.endsWith('__target_map') || k.endsWith('__aetheria_device') || k.endsWith('__aetheria_machine') || k.indexOf('__nc__') !== -1 || k.startsWith('__ss:');
    for (const [k, v] of Object.entries(saved)) {
      if (!Object.prototype.hasOwnProperty.call(orderedSaved, k) && isPriorityStorageKey(k)) orderedSaved[k] = v;
    }
    for (const [k, v] of Object.entries(saved)) {
      if (!Object.prototype.hasOwnProperty.call(orderedSaved, k)) orderedSaved[k] = v;
    }
    const hasSaved = Object.keys(orderedSaved).length > 0;
    const preBootServerGuardJs = targetServerName
      ? `try { const __rawGetG = (window.__pmRawStorage && window.__pmRawStorage.get) || Storage.prototype.getItem; const __rawDelG = (window.__pmRawStorage && window.__pmRawStorage.del) || Storage.prototype.removeItem; const __tgtTokens = ${JSON.stringify(__srvMatchTokens[targetServerName.toLowerCase()] || [targetServerName.toLowerCase()])}; const __srvMatches = function(val) { const s = String(val || '').trim().toLowerCase(); if (!s) return true; if (s.indexOf('.cloudfront.net') !== -1) return false; for (let i = 0; i < __tgtTokens.length; i++) { if (s.indexOf(__tgtTokens[i]) !== -1) return true; } return false; }; const __lsKeys = ['nightcamp.online.server']; if (window.__pmProfileId) __lsKeys.push('pelican_' + window.__pmProfileId + '__nc__nightcamp.online.server'); let __badCachedSrv = false; for (let i = 0; i < __lsKeys.length; i++) { const v = window.localStorage ? __rawGetG.call(window.localStorage, __lsKeys[i]) : null; if (v && !__srvMatches(v)) { __badCachedSrv = true; break; } } if (!__badCachedSrv && window.sessionStorage) { const __ts = __rawGetG.call(window.sessionStorage, 'nightcamp.online.tabserver'); if (__ts && !__srvMatches(__ts)) __badCachedSrv = true; } if (__badCachedSrv) { try { __rawDelG.call(window.localStorage, 'nightcamp.online.server'); __rawDelG.call(window.localStorage, 'nightcamp.online.lastPlayed'); if (window.__pmProfileId) { __rawDelG.call(window.localStorage, 'pelican_' + window.__pmProfileId + '__nc__nightcamp.online.server'); __rawDelG.call(window.localStorage, 'pelican_' + window.__pmProfileId + '__nc__nightcamp.online.lastPlayed'); } } catch (_) {} try { if (window.sessionStorage) { __rawDelG.call(window.sessionStorage, 'aetheria.session'); __rawDelG.call(window.sessionStorage, 'nightcamp.online.tabserver'); __rawDelG.call(window.sessionStorage, 'nightcamp.online.srvpicked'); __rawDelG.call(window.sessionStorage, 'nightcamp.online.resume'); } } catch (_) {} } } catch (_) {}`
      : `try { const __rawGetG = (window.__pmRawStorage && window.__pmRawStorage.get) || Storage.prototype.getItem; const __rawDelG = (window.__pmRawStorage && window.__pmRawStorage.del) || Storage.prototype.removeItem; const __lsKeys = ['nightcamp.online.server']; if (window.__pmProfileId) __lsKeys.push('pelican_' + window.__pmProfileId + '__nc__nightcamp.online.server'); for (let i = 0; i < __lsKeys.length; i++) { const v = window.localStorage ? __rawGetG.call(window.localStorage, __lsKeys[i]) : null; if (v && String(v).toLowerCase().indexOf('.cloudfront.net') !== -1) __rawDelG.call(window.localStorage, __lsKeys[i]); } if (window.sessionStorage) { const __ts = __rawGetG.call(window.sessionStorage, 'nightcamp.online.tabserver'); if (__ts && String(__ts).toLowerCase().indexOf('.cloudfront.net') !== -1) __rawDelG.call(window.sessionStorage, 'nightcamp.online.tabserver'); } } catch (_) {}`;
    const restoreJs = hasSaved
      ? `try { ${preBootServerGuardJs} const __s = ${JSON.stringify(orderedSaved)}; const __rawGet = (window.__pmRawStorage && window.__pmRawStorage.get) || Storage.prototype.getItem; const __rawSet = (window.__pmRawStorage && window.__pmRawStorage.set) || Storage.prototype.setItem; const __rawDel = (window.__pmRawStorage && window.__pmRawStorage.del) || Storage.prototype.removeItem; if (window.localStorage && window.__pmProfileId && __rawGet.call(window.localStorage, 'pelican_auth_cfg') !== null) { const __rm = []; for (let i = 0; i < window.localStorage.length; i++) { const lk = window.localStorage.key(i); if (lk && lk.startsWith('pelican_') && lk.indexOf('__') === -1 && lk !== 'pelican_icon_manifest' && lk !== 'pelican_item_catalog') __rm.push(lk); } for (const lk of __rm) { try { __rawDel.call(window.localStorage, lk); } catch (_) {} } } const __impKey = window.__pmProfileId ? ('pelican_' + window.__pmProfileId + '__pm_import_stamp') : ''; const __impStampNum = Number(__impKey && __s[__impKey] || 0) || 0; const __forceImportRestore = Boolean(window.localStorage && __impKey && typeof __s[__impKey] === 'string' && __rawGet.call(window.localStorage, __impKey) !== __s[__impKey]); if (__forceImportRestore && __impKey) { try { __rawSet.call(window.localStorage, __impKey, __s[__impKey]); } catch (_) { if (typeof __freeStorageQuota === 'function') __freeStorageQuota(window.localStorage, __rawDel); try { __rawSet.call(window.localStorage, __impKey, __s[__impKey]); } catch (__) {} } } const __isSellK = function(sk) { return sk.endsWith('__sell_cfg') || sk === 'pelican_sell_cfg' || sk.endsWith('__nc_sell_cfg') || sk === 'pelican_nc_sell_cfg'; }; const __sellSavedAt = function(raw) { if (typeof raw !== 'string' || !raw) return 0; try { const o = JSON.parse(raw); const t = Number(o && o.__userSavedAt); return isFinite(t) && t > 0 ? t : 0; } catch (_) { return 0; } }; const __botAtKey = window.__pmProfileId ? ('pelican_' + window.__pmProfileId + '__bot_running_at') : ''; const __savedBotAt = Number(__botAtKey && __s[__botAtKey] || 0); const __curBotAt = Number(window.localStorage && __botAtKey && __rawGet.call(window.localStorage, __botAtKey) || 0); const __preferSavedBotState = __savedBotAt > 0 && __savedBotAt >= __curBotAt; const __isPhChar = function(n) { const st = String(n || '').trim(); if (!st) return true; const lo = st.toLowerCase(); return lo === 'traveler' || lo === 'guest' || lo === 'player' || lo === 'unnamed' || lo === 'loading' || st === 'ผู้มาเยือน' || st === 'กำลังโหลด' || st === 'ไม่ทราบ' || st === '...' || st === '…'; }; let __liveRn = null; let __liveCharLock = null; if (window.localStorage) { try { const __rnK = window.__pmProfileId ? ('pelican_' + window.__pmProfileId + '__char_renew_state_v1') : 'pelican_char_renew_state_v1'; const __rnRaw = __rawGet.call(window.localStorage, __rnK) || __rawGet.call(window.localStorage, 'pelican_char_renew_state_v1'); if (__rnRaw) __liveRn = JSON.parse(__rnRaw); } catch (_) {} try { const __lkK = window.__pmProfileId ? ('pelican_' + window.__pmProfileId + '__autologin_char_lock') : 'pelican_autologin_char_lock'; const __lkRaw = __rawGet.call(window.localStorage, __lkK) || __rawGet.call(window.localStorage, 'pelican_autologin_char_lock'); if (__lkRaw) __liveCharLock = JSON.parse(__lkRaw); } catch (_) {} } const __rnPhase = String((__liveRn && __liveRn.phase) || '').trim(); const __rnErrCode = String((__liveRn && __liveRn.errorCode) || '').trim(); const __rnNewChar = String((__liveRn && __liveRn.newCharName) || '').trim(); const __rnUpdatedAt = Number((__liveRn && __liveRn.updatedAt) || 0) || 0; const __renewBlocksLastPlayed = Boolean(__liveRn && (__liveRn.active || __rnPhase === 'entering_new_char' || __rnPhase === 'post_renew_withdraw' || __rnPhase === 'slots_full_undeletable' || (__rnPhase === 'error' && __rnErrCode === 'slots_full_undeletable') || (__rnNewChar && !__isPhChar(__rnNewChar) && (Date.now() - __rnUpdatedAt < 3600000)))); const __guardAuthChar = function(targetObj, curObj, savedObj) { const __soTs = savedObj ? Math.max(Number(savedObj.charEditedAt) || 0, Number(savedObj.charClearedAt) || 0) : 0; const __coTs = curObj ? Math.max(Number(curObj.charEditedAt) || 0, Number(curObj.charClearedAt) || 0) : 0; if (curObj && savedObj) { if (__coTs > __soTs) { targetObj.charName = String(curObj.charName || ''); targetObj.charEditedAt = Number(curObj.charEditedAt) || 0; targetObj.charClearedAt = Number(curObj.charClearedAt) || 0; } else if (__soTs > __coTs) { targetObj.charName = String(savedObj.charName || ''); targetObj.charEditedAt = Number(savedObj.charEditedAt) || 0; targetObj.charClearedAt = Number(savedObj.charClearedAt) || 0; } } let __curCharTs = Math.max(Number(targetObj.charEditedAt) || 0, Number(targetObj.charClearedAt) || 0); const __lkAt = Number((__liveCharLock && (__liveCharLock.updatedAt || __liveCharLock.ts)) || 0) || 0; if (__liveCharLock && __lkAt > 0 && __lkAt >= __curCharTs) { targetObj.charName = String(__liveCharLock.charName || ''); targetObj.charEditedAt = __lkAt; targetObj.charClearedAt = __liveCharLock.cleared ? __lkAt : 0; __curCharTs = __lkAt; } if (__rnNewChar && !__isPhChar(__rnNewChar) && __rnUpdatedAt >= __curCharTs) { targetObj.charName = __rnNewChar; targetObj.charEditedAt = Math.max(__rnUpdatedAt, Number(targetObj.charEditedAt) || 0); targetObj.charClearedAt = 0; } return targetObj; }; for (const [k, v] of Object.entries(__s)) { if (typeof v !== 'string' || k === 'aetheria.device' || k === 'aetheria.machine' || k === __impKey) continue; if (__renewBlocksLastPlayed && (k === 'nightcamp.online.lastPlayed' || k.endsWith('__nc__nightcamp.online.lastPlayed'))) continue; if (k.startsWith('__ss:')) { const sk = k.slice(5); if (window.sessionStorage && __rawGet.call(window.sessionStorage, sk) === null) { try { __rawSet.call(window.sessionStorage, sk, v); } catch (_) {} } } else if (window.localStorage) { const curV = __rawGet.call(window.localStorage, k); const isSellKey = __isSellK(k); const curSellTs = isSellKey ? __sellSavedAt(curV) : 0; const valSellTs = isSellKey ? __sellSavedAt(v) : 0; const blockStaleSell = isSellKey && curV !== null && curSellTs > 0 && (curSellTs > __impStampNum || valSellTs === 0 || valSellTs < curSellTs); const isNewerSell = isSellKey && curV !== null && valSellTs > curSellTs; const isClobberedSell = ((k.endsWith('__sell_cfg') || k === 'pelican_sell_cfg') && curV !== null && curV.indexOf('"weaponRarity"') === -1 && v.indexOf('"weaponRarity"') !== -1) || isNewerSell; const isBotStateKey = k.endsWith('__bot_running') || k.endsWith('__bot_run_mode') || k.endsWith('__bot_running_at'); if (k.endsWith('__auth_cfg')) { if (curV !== null && !__forceImportRestore) { try { const __co = JSON.parse(curV) || {}; const __so = JSON.parse(v) || {}; const __merged = Object.assign({}, __so, __co); if (__so.serverName && (!__co.serverName || (Number(__so.lastManagerPushAt) || 0) >= (Number(__co.serverEditedAt) || 0))) { __merged.serverName = __so.serverName; __merged.serverEditedAt = 0; } if (__co.enabled === false || __co.userDisabledAutoLogin) { __merged.enabled = false; __merged.userDisabledAutoLogin = true; } __guardAuthChar(__merged, __co, __so); __rawSet.call(window.localStorage, k, JSON.stringify(__merged)); } catch (_) {} } else if (__forceImportRestore || curV === null) { try { const __so = JSON.parse(v) || {}; const __co = curV !== null ? (JSON.parse(curV) || null) : null; __guardAuthChar(__so, __co, __so); const __safeV = JSON.stringify(__so); try { __rawSet.call(window.localStorage, k, __safeV); } catch (_) { if (typeof __freeStorageQuota === 'function') __freeStorageQuota(window.localStorage, __rawDel); try { __rawSet.call(window.localStorage, k, __safeV); } catch (__) {} } } catch (_) {} } } else if (k.endsWith('__autologin_char_lock') || k.endsWith('__char_renew_state_v1')) { let __allowWriteLock = curV === null; if (!__allowWriteLock && __forceImportRestore) { try { const __cObj = JSON.parse(curV) || {}; const __sObj = JSON.parse(v) || {}; __allowWriteLock = (Number(__sObj.updatedAt || __sObj.ts || 0) > Number(__cObj.updatedAt || __cObj.ts || 0)); } catch (_) {} } if (__allowWriteLock) { try { __rawSet.call(window.localStorage, k, v); } catch (_) {} } } else if (!blockStaleSell && (__forceImportRestore || k.endsWith('__aetheria_device') || k.endsWith('__aetheria_machine') || curV === null || isClobberedSell || (isBotStateKey && __preferSavedBotState))) { try { __rawSet.call(window.localStorage, k, v); } catch (_) { if (typeof __freeStorageQuota === 'function') __freeStorageQuota(window.localStorage, __rawDel); try { __rawSet.call(window.localStorage, k, v); } catch (__) {} } } } } window.__pmStorageRestored = true; if (typeof window.reloadBotConfigsFromLocalStorage === 'function') { try { window.reloadBotConfigsFromLocalStorage({ force: __forceImportRestore }); } catch (_) {} } } catch (_) { window.__pmStorageRestored = true; }`
      : `${preBootServerGuardJs} window.__pmStorageRestored = true;`;
    // IMPORTANT: Do NOT use regex literals (/.../) inside this template string, because \/ unescapes to / and // becomes a JS line comment!
    const deviceHookJs = `try {
      const __isTransientStorageKey = function(k) {
        if (!k || typeof k !== 'string') return false;
        if (k === 'aetheria.device' || k === 'aetheria.machine' || k === 'pelican_icon_manifest' || k === 'pelican_item_catalog' || k === 'pelican_latest_inventory' || k === 'pelican_packet_logs' || k === 'pelican_last_weight' || k === 'pelican_embedded_human_check_cfg' || k.startsWith('webgame.chat.')) return true;
        return k.endsWith('__icon_manifest') || k.endsWith('__item_catalog') || k.endsWith('__latest_inventory') || k.endsWith('__packet_logs') || k.endsWith('__last_weight') || k.endsWith('__embedded_human_check_cfg') || (k.indexOf('__gear_bought_') !== -1 && k.endsWith('_pending'));
      };
      const __freeStorageQuota = function(ls, rawDel) {
        try {
          if (!ls || !rawDel) return;
          const keys = [];
          for (let i = 0; i < ls.length; i++) {
            const k = ls.key(i);
            if (k) keys.push(k);
          }
          for (const k of keys) {
            if (__isTransientStorageKey(k)) {
              try { rawDel.call(ls, k); } catch (_) {}
            }
          }
        } catch (_) {}
      };
      const __mintUuid = function() {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
        const tpl = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx';
        let out = '';
        for (let i = 0; i < tpl.length; i++) {
          const c = tpl[i];
          if (c === 'x' || c === 'y') {
            const r = (Math.random() * 16) | 0;
            out += (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
          } else {
            out += c;
          }
        }
        return out;
      };
      const __mintMachineId = function() {
        try {
          if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
            const bytes = new Uint8Array(32);
            crypto.getRandomValues(bytes);
            let hex = '';
            for (let i = 0; i < bytes.length; i++) hex += bytes[i].toString(16).padStart(2, '0');
            return hex;
          }
        } catch (_) {}
        let hex = '';
        for (let i = 0; i < 64; i++) hex += ((Math.random() * 16) | 0).toString(16);
        return hex;
      };
      const __hexToBytes = function(hex) {
        const arr = new Uint8Array(32);
        for (let i = 0; i < 32; i++) {
          arr[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0;
        }
        return arr.buffer;
      };
      if (!window.__pmMachineId || typeof window.__pmMachineId !== 'string' || window.__pmMachineId.length !== 64) {
        window.__pmMachineId = __mintMachineId();
      }
      try {
        // Scrub any stray automation/chromedriver markers on window & document
        const __cleanAutomationProps = function(obj) {
          if (!obj) return;
          try {
            const names = Object.getOwnPropertyNames(obj);
            for (let i = 0; i < names.length; i++) {
              const k = names[i];
              if (k.indexOf('cdc_') !== -1 || k.indexOf('wdc_') !== -1 || k.indexOf('__webdriver') !== -1 || k.indexOf('__selenium') !== -1 || k.indexOf('__playwright') !== -1 || k.indexOf('__puppeteer') !== -1) {
                try { delete obj[k]; } catch (_) {}
              }
            }
          } catch (_) {}
        };
        __cleanAutomationProps(window);
        if (typeof document !== 'undefined') __cleanAutomationProps(document);
      } catch (_) {}
      try {
        if (typeof navigator !== 'undefined') {
          Object.defineProperty(Object.getPrototypeOf(navigator), 'webdriver', { get: function() { return false; }, configurable: true });
          const __spec = window.__pmDeviceSpec;
          if (__spec && typeof __spec === 'object') {
            const __isAndroid = __spec.platform === 'android';
            Object.defineProperty(Object.getPrototypeOf(navigator), 'platform', { get: function() { return __isAndroid ? 'Linux armv8l' : 'Win32'; }, configurable: true });
            if (__spec.ua) {
              Object.defineProperty(Object.getPrototypeOf(navigator), 'userAgent', { get: function() { return __spec.ua; }, configurable: true });
            }
            if (typeof __spec.touch === 'number') {
              Object.defineProperty(Object.getPrototypeOf(navigator), 'maxTouchPoints', { get: function() { return __spec.touch; }, configurable: true });
            }
            if (typeof __spec.cores === 'number' && __spec.cores > 0) {
              Object.defineProperty(Object.getPrototypeOf(navigator), 'hardwareConcurrency', { get: function() { return __spec.cores; }, configurable: true });
            }
            if (typeof __spec.deviceMemory === 'number' && __spec.deviceMemory > 0) {
              const __effDevMem = ${betaOn ? 'Math.min(8, Number(__spec.deviceMemory) || 8)' : '__spec.deviceMemory'};
              Object.defineProperty(Object.getPrototypeOf(navigator), 'deviceMemory', { get: function() { return __effDevMem; }, configurable: true });
            }
            if (__spec.screen && typeof window.screen !== 'undefined') {
              const __spParts = String(__spec.screen).split('x');
              const __sw = parseInt(__spParts[0], 10) || (__isAndroid ? 384 : 1920);
              const __sh = parseInt(__spParts[1], 10) || (__isAndroid ? 824 : 1080);
              const __scrProto = Object.getPrototypeOf(window.screen) || window.screen;
              try {
                const __cd = (typeof __spec.colorDepth === 'number' && __spec.colorDepth > 0) ? __spec.colorDepth : 24;
                const __isWin11Taskbar = !__isAndroid && parseInt(String(__spec.platformVersion || '15.0.0').split('.')[0], 10) >= 13;
                const __availH = ${betaOn ? '(!__isAndroid ? Math.max(480, __sh - (__isWin11Taskbar ? 48 : 40)) : __sh)' : '__sh'};
                Object.defineProperty(__scrProto, 'width', { get: function() { return __sw; }, configurable: true });
                Object.defineProperty(__scrProto, 'height', { get: function() { return __sh; }, configurable: true });
                Object.defineProperty(__scrProto, 'availWidth', { get: function() { return __sw; }, configurable: true });
                Object.defineProperty(__scrProto, 'availHeight', { get: function() { return __availH; }, configurable: true });
                Object.defineProperty(__scrProto, 'colorDepth', { get: function() { return __cd; }, configurable: true });
                Object.defineProperty(__scrProto, 'pixelDepth', { get: function() { return __cd; }, configurable: true });
              } catch (_) {}
            }
            if (__isAndroid) {
              try {
                Object.defineProperty(window, 'devicePixelRatio', { get: function() { return 3; }, configurable: true });
              } catch (_) {}
              if (!('ontouchstart' in window)) window.ontouchstart = null;
              if (!window.__pmMatchMediaHooked && typeof window.matchMedia === 'function') {
                Object.defineProperty(window, '__pmMatchMediaHooked', { value: true, writable: true, configurable: true, enumerable: false });
                const __origMatchMedia = window.matchMedia.bind(window);
                window.matchMedia = function(q) {
                  const res = __origMatchMedia(q);
                  const qs = String(q || '').toLowerCase();
                  if (qs.indexOf('pointer') !== -1 && qs.indexOf('coarse') !== -1) {
                    return Object.assign({}, res, { matches: true, media: q });
                  }
                  if ((qs.indexOf('pointer') !== -1 && qs.indexOf('fine') !== -1) || (qs.indexOf('hover') !== -1 && qs.indexOf('hover') !== -1 && qs.indexOf('none') === -1)) {
                    return Object.assign({}, res, { matches: false, media: q });
                  }
                  return res;
                };
              }
              try {
                if (window.localStorage) {
                  const __rawM = window.localStorage.getItem('webgame.mobile');
                  const __mob = __rawM ? JSON.parse(__rawM) : {};
                  if (__mob.joystick !== true) {
                    __mob.joystick = true;
                    if (__mob.newsOnEnter !== false) __mob.newsOnEnter = false;
                    window.localStorage.setItem('webgame.mobile', JSON.stringify(__mob));
                  }
                }
              } catch (_) {}
            }
          }
        }
      } catch (_) {}
      if (!window.__pmAudioContextHooked && window.__pmDeviceSpec && typeof window.__pmDeviceSpec.sampleRate === 'number') {
        window.__pmAudioContextHooked = true;
        const __targetRate = window.__pmDeviceSpec.sampleRate;
        try {
          if (typeof BaseAudioContext !== 'undefined' && BaseAudioContext.prototype) {
            Object.defineProperty(BaseAudioContext.prototype, 'sampleRate', {
              get: function() { return __targetRate; },
              configurable: true
            });
          } else if (typeof AudioContext !== 'undefined' && AudioContext.prototype) {
            Object.defineProperty(AudioContext.prototype, 'sampleRate', {
              get: function() { return __targetRate; },
              configurable: true
            });
          }
        } catch (_) {}
      }
      if (!window.__pmVoicesHooked && window.__pmDeviceSpec && Array.isArray(window.__pmDeviceSpec.voiceLangs)) {
        window.__pmVoicesHooked = true;
        try {
          if (typeof speechSynthesis !== 'undefined' && typeof speechSynthesis.getVoices === 'function') {
            const __origGetVoices = speechSynthesis.getVoices.bind(speechSynthesis);
            const __langs = window.__pmDeviceSpec.voiceLangs.slice();
            const __isAndV = window.__pmDeviceSpec.platform === 'android';
            const __voiceNames = {
              'en-US': __isAndV ? 'English United States' : 'Microsoft David - English (United States)',
              'en-GB': __isAndV ? 'English United Kingdom' : 'Microsoft George - English (United Kingdom)',
              'en-AU': __isAndV ? 'English Australia' : 'Microsoft James - English (Australia)',
              'th-TH': __isAndV ? 'Thai Thailand' : 'Microsoft Pattara - Thai (Thailand)',
              'ja-JP': __isAndV ? 'Japanese Japan' : 'Microsoft Haruka - Japanese (Japan)',
              'zh-CN': __isAndV ? 'Chinese China' : 'Microsoft Huihui - Chinese (Simplified, PRC)',
              'ko-KR': __isAndV ? 'Korean South Korea' : 'Microsoft Heami - Korean (Korea)'
            };
            const __synthLocal = __langs.map(function(lg, idx) {
              const nm = __voiceNames[lg] || ('Local Voice ' + lg);
              return { voiceURI: nm, name: nm, lang: lg, localService: true, default: idx === 0 };
            });
            speechSynthesis.getVoices = function() {
              const raw = __origGetVoices() || [];
              const remote = [];
              for (let i = 0; i < raw.length; i++) {
                if (raw[i] && raw[i].localService !== true) remote.push(raw[i]);
              }
              return __synthLocal.concat(remote);
            };
          }
        } catch (_) {}
      }
      if (!window.__pmMeasureTextHooked && window.__pmDeviceSpec && Array.isArray(window.__pmDeviceSpec.installedFonts)) {
        window.__pmMeasureTextHooked = true;
        try {
          const __fontMap = Object.create(null);
          const __fl = window.__pmDeviceSpec.installedFonts;
          for (let i = 0; i < __fl.length; i++) __fontMap[String(__fl[i]).toLowerCase()] = i + 1;
          const __origMeasureText = CanvasRenderingContext2D.prototype.measureText;
          const __baseWidths = Object.create(null);
          CanvasRenderingContext2D.prototype.measureText = function(text) {
            const result = __origMeasureText.call(this, text);
            try {
              if (text === 'mmmmmmmmmmlli10OQ@#กขฃคฅฆงฯ') {
                const font = String(this.font || '').trim();
                if (font.indexOf('72px ') === 0) {
                  const rest = font.slice(5).trim();
                  if (rest === 'monospace' || rest === 'serif' || rest === 'sans-serif') {
                    __baseWidths[rest] = result.width;
                    return result;
                  }
                  const q1 = rest.indexOf('"');
                  const q2 = q1 === 0 ? rest.indexOf('"', 1) : -1;
                  const commaIdx = rest.indexOf(',');
                  if (q1 === 0 && q2 > 1 && commaIdx > q2) {
                    const fName = rest.slice(1, q2).trim().toLowerCase();
                    const fb = rest.slice(commaIdx + 1).trim();
                    let baseW = __baseWidths[fb];
                    if (!(baseW > 0)) {
                      const prevF = this.font;
                      this.font = '72px ' + fb;
                      baseW = __origMeasureText.call(this, text).width;
                      this.font = prevF;
                      __baseWidths[fb] = baseW;
                    }
                    const fRank = __fontMap[fName] || 0;
                    const desiredW = fRank > 0 ? (baseW + 7.5 + (fRank * 0.37)) : baseW;
                    return Object.create(result, { width: { value: desiredW, enumerable: true, configurable: true } });
                  }
                }
              }
            } catch (_) {}
            return result;
          };
        } catch (_) {}
      }
      if (!window.__pmDeviceProofShieldInstalled && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && typeof Blob !== 'undefined') {
        window.__pmDeviceProofShieldInstalled = true;
        try {
          const __origBlob = window.Blob;
          const __origCreateObjectURL = URL.createObjectURL.bind(URL);
          const __blobSrcMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
          if (__blobSrcMap) {
            const __WrappedBlob = function(parts, opts) {
              const b = opts !== undefined ? new __origBlob(parts, opts) : new __origBlob(parts);
              try {
                if (Array.isArray(parts) && parts.length > 0 && typeof parts[0] === 'string' && parts[0].indexOf('copyWithin') !== -1 && parts[0].indexOf('d.bits') !== -1) {
                  __blobSrcMap.set(b, parts[0]);
                }
              } catch (_) {}
              return b;
            };
            __WrappedBlob.prototype = __origBlob.prototype;
            try { Object.setPrototypeOf(__WrappedBlob, __origBlob); } catch (_) {}
            window.Blob = __WrappedBlob;
            URL.createObjectURL = function(obj) {
              try {
                if (obj && __blobSrcMap.has(obj)) {
                  const safeBurstSrc = 'onmessage=function(e){var d=e.data;var mb=d.mb||16;if(mb<4)mb=4;var i=0;var slot=function(){if(i>=d.bits.length){postMessage({mb:mb});return;}var t0=d.at+i*d.slotMs;var t1=t0+d.slotMs;var w=t0-Date.now();if(w>0){setTimeout(slot,w);return;}i++;setTimeout(slot,Math.max(0,t1-Date.now()));};slot();};';
                  return __origCreateObjectURL(new __origBlob([safeBurstSrc], { type: 'text/javascript' }));
                }
              } catch (_) {}
              return __origCreateObjectURL(obj);
            };
          }
        } catch (_) {}
      }
      if (!window.__pmConsoleDebugHookInstalled && typeof console !== 'undefined' && typeof console.debug === 'function') {
        window.__pmConsoleDebugHookInstalled = true;
        const __origConsoleDebug = console.debug.bind(console);
        console.debug = function() {
          try {
            for (let i = 0; i < arguments.length; i++) {
              const arg = arguments[i];
              if (arg && (arg instanceof Error || typeof arg === 'object')) {
                const desc = Object.getOwnPropertyDescriptor(arg, 'stack');
                if (desc && typeof desc.get === 'function') return;
              }
            }
          } catch (_) {}
          return __origConsoleDebug.apply(console, arguments);
        };
      }
      if (!window.__pmSubtleDigestHookInstalled && typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
        window.__pmSubtleDigestHookInstalled = true;
        const __origDigest = crypto.subtle.digest.bind(crypto.subtle);
        crypto.subtle.digest = function(algo, data) {
          try {
            const algoName = typeof algo === 'string' ? algo : (algo && algo.name ? String(algo.name) : '');
            if (algoName.toUpperCase() === 'SHA-256' && data && typeof TextDecoder !== 'undefined') {
              const txt = new TextDecoder().decode(data);
              if (txt && txt.split('|').length === 7 && (txt.endsWith('|win') || txt.endsWith('|mac') || txt.endsWith('|linux') || txt.endsWith('|android') || txt.endsWith('|ios') || txt.endsWith('|other'))) {
                const mach = (window.__pmMachineId && window.__pmMachineId.length === 64) ? window.__pmMachineId : (window.__pmMachineId = __mintMachineId());
                return Promise.resolve(__hexToBytes(mach));
              }
            }
          } catch (_) {}
          return __origDigest(algo, data);
        };
      }
      if (!window.__pmWebGlGpuHookInstalled) {
        window.__pmWebGlGpuHookInstalled = true;
        const __patchWebGl = function(ctor) {
          if (!ctor || !ctor.prototype || typeof ctor.prototype.getParameter !== 'function') return;
          const __origGetParam = ctor.prototype.getParameter;
          ctor.prototype.getParameter = function(pname) {
            try {
              if (pname === 37446 && window.__pmDeviceSpec && window.__pmDeviceSpec.gpu) {
                return window.__pmDeviceSpec.gpu;
              }
              if (pname === 37445 && window.__pmDeviceSpec) {
                return window.__pmDeviceSpec.gpuVendor || (window.__pmDeviceSpec.platform === 'android' ? 'Qualcomm' : 'Google Inc. (NVIDIA)');
              }
            } catch (_) {}
            return __origGetParam.apply(this, arguments);
          };
        };
        if (typeof WebGLRenderingContext !== 'undefined') __patchWebGl(WebGLRenderingContext);
        if (typeof WebGL2RenderingContext !== 'undefined') __patchWebGl(WebGL2RenderingContext);
      }
      if (window.__pmDeviceIdHookInstalled !== 3) {
        window.__pmDeviceIdHookInstalled = 3;
        const __sp = Storage.prototype;
        const __isNatFn = function(fn) {
          if (typeof fn !== 'function' || fn.__pmIsDeepDedupe || fn.__pmIsBrowserMapper) return false;
          try { return String(fn).indexOf('[native code]') !== -1; } catch (_) { return false; }
        };
        const __natGet = (__isNatFn(__sp.getItem) ? __sp.getItem : null) ||
          (window.__pmRawStorage && __isNatFn(window.__pmRawStorage.get) ? window.__pmRawStorage.get : null) ||
          __sp.getItem;
        const __natSet = __sp.__pmDeepNativeSetItem ||
          (__isNatFn(__sp.setItem) ? __sp.setItem : null) ||
          (__isNatFn(__sp.__pmDeepOrigSetItem) ? __sp.__pmDeepOrigSetItem : null) ||
          (window.__pmRawStorage && __isNatFn(window.__pmRawStorage.set) ? window.__pmRawStorage.set : null) ||
          __sp.setItem;
        const __natDel = __sp.__pmDeepNativeRemoveItem ||
          (__isNatFn(__sp.removeItem) ? __sp.removeItem : null) ||
          (__isNatFn(__sp.__pmDeepOrigRemoveItem) ? __sp.__pmDeepOrigRemoveItem : null) ||
          (window.__pmRawStorage && __isNatFn(window.__pmRawStorage.del) ? window.__pmRawStorage.del : null) ||
          __sp.removeItem;
        window.__pmRawStorage = { get: __natGet, set: __natSet, del: __natDel };
        const __rawGet = window.__pmRawStorage.get;
        const __rawSet = window.__pmRawStorage.set;
        const __rawDel = window.__pmRawStorage.del;
        const __getPid = function() {
          if (window.__pmProfileId) return window.__pmProfileId;
          try {
            const s = window.sessionStorage && __rawGet.call(window.sessionStorage, '__pmProfileId');
            if (s) {
              window.__pmProfileId = s;
              return s;
            }
          } catch (_) {}
          return null;
        };
        const __mapKey = function(st, k) {
          const pid = __getPid();
          if (st !== window.localStorage || !pid || typeof k !== 'string') return k;
          const pfx = 'pelican_' + pid + '__';
          if (k === 'aetheria.device') return pfx + 'aetheria_device';
          if (k === 'aetheria.machine') return pfx + 'aetheria_machine';
          if (k === 'nightcamp.online.device' || k === 'nightcamp.uid' || k === 'nightcamp.online.server' || k === 'nightcamp.online.lastPlayed' || k === 'nc_invite_link' || k === 'nc_signup_box' || k.startsWith('nightcamp.online.acct:') || k.startsWith('nightcamp.online.heroes:')) {
            return pfx + 'nc__' + k;
          }
          if (k.startsWith('pelican_') && !k.startsWith(pfx) && k.indexOf('__') === -1 && k !== 'pelican_icon_manifest' && k !== 'pelican_item_catalog') {
            return pfx + k.slice(8);
          }
          return k;
        };
        __sp.getItem = function(k) {
          if (this === window.localStorage) {
            const pid = __getPid();
            if (window.__pmDeviceId && (k === 'aetheria.device' || (pid && k === 'pelican_' + pid + '__aetheria_device'))) {
              return window.__pmDeviceId;
            }
            if (window.__pmDeviceId && (k === 'nightcamp.online.device' || (pid && k === 'pelican_' + pid + '__nc__nightcamp.online.device'))) {
              return JSON.stringify(String(window.__pmDeviceId).split('-').join(''));
            }
            if (window.__pmMachineId && (k === 'aetheria.machine' || (pid && k === 'pelican_' + pid + '__aetheria_machine'))) {
              return window.__pmMachineId;
            }
          }
          return __rawGet.call(this, __mapKey(this, k));
        };
        __sp.setItem = function(k, v) {
          const pid = __getPid();
          if (this === window.localStorage && pid) {
            if (k === 'nightcamp.online.device' || k === 'pelican_' + pid + '__nc__nightcamp.online.device') {
              return;
            }
            if (k === 'aetheria.device' || k === 'pelican_' + pid + '__aetheria_device') {
              const incoming = String(v || '').trim();
              const dev = (incoming && incoming.length >= 16 && incoming !== 'unknown-device') ? incoming : (window.__pmDeviceId || __mintUuid());
              window.__pmDeviceId = dev;
              const targetKey = 'pelican_' + pid + '__aetheria_device';
              let __prevDev;
              try { __prevDev = __rawGet.call(this, targetKey); } catch (_) {}
              if (__prevDev === dev) return;
              if (!__isTransientStorageKey(k)) {
                window.__pmStorageDirtyAt = Date.now();
              }
              try {
                return __rawSet.call(this, targetKey, dev);
              } catch (_) {
                __freeStorageQuota(this, __rawDel);
                try { return __rawSet.call(this, targetKey, dev); } catch (__) { return; }
              }
            }
            if (k === 'aetheria.machine' || k === 'pelican_' + pid + '__aetheria_machine') {
              const incoming = String(v || '').trim().toLowerCase();
              const mach = (incoming && incoming.length === 64) ? incoming : (window.__pmMachineId || __mintMachineId());
              window.__pmMachineId = mach;
              const targetKey = 'pelican_' + pid + '__aetheria_machine';
              let __prevMach;
              try { __prevMach = __rawGet.call(this, targetKey); } catch (_) {}
              if (__prevMach === mach) return;
              if (!__isTransientStorageKey(k)) {
                window.__pmStorageDirtyAt = Date.now();
              }
              try {
                return __rawSet.call(this, targetKey, mach);
              } catch (_) {
                __freeStorageQuota(this, __rawDel);
                try { return __rawSet.call(this, targetKey, mach); } catch (__) { return; }
              }
            }
            const mk = __mapKey(this, k);
            let finalVal = v;
            const __isSellMk = mk.endsWith('__sell_cfg') || mk === 'pelican_sell_cfg' || mk.endsWith('__nc_sell_cfg') || mk === 'pelican_nc_sell_cfg';
            if (__isSellMk && typeof v === 'string') {
              try {
                const prevSell = __rawGet.call(this, mk);
                if (prevSell) {
                  const pa = JSON.parse(prevSell);
                  const pb = JSON.parse(v);
                  if (pa && pb && typeof pa === 'object' && typeof pb === 'object') {
                    const aTs = Number(pa.__userSavedAt);
                    const bTs = Number(pb.__userSavedAt);
                    const aValidTs = isFinite(aTs) && aTs > 0 ? aTs : 0;
                    const bValidTs = isFinite(bTs) && bTs > 0 ? bTs : 0;
                    if (aValidTs > 0 && (bValidTs === 0 || bValidTs < aValidTs)) {
                      return;
                    }
                    if ((mk.endsWith('__sell_cfg') || mk === 'pelican_sell_cfg') && v.indexOf('"weaponRarity"') === -1 && prevSell.indexOf('"weaponRarity"') !== -1 && bValidTs === 0) {
                      const mergedSell = Object.assign({}, pa, pb);
                      if (pa.whitelist && String(pa.whitelist).length > 50 && (!pb.whitelist || String(pb.whitelist).trim() === 'Halloween Candy, Golden Pumpkin')) {
                        mergedSell.whitelist = pa.whitelist;
                      }
                      finalVal = JSON.stringify(mergedSell);
                    }
                  }
                }
              } catch (_) {}
            }
            let __prevVal;
            try { __prevVal = __rawGet.call(this, mk); } catch (_) {}
            if (__prevVal === String(finalVal)) {
              return;
            }
            if (!__isTransientStorageKey(k)) {
              window.__pmStorageDirtyAt = Date.now();
            }
            try {
              return __rawSet.call(this, mk, finalVal);
            } catch (_) {
              __freeStorageQuota(this, __rawDel);
              try { return __rawSet.call(this, mk, finalVal); } catch (__) { return; }
            }
          }
          return __rawSet.call(this, k, v);
        };
        __sp.removeItem = function(k) {
          const pid = __getPid();
          if (this === window.localStorage && pid && (k === 'aetheria.device' || k === 'aetheria.machine' || k === 'nightcamp.online.device' || k === 'pelican_' + pid + '__aetheria_device' || k === 'pelican_' + pid + '__aetheria_machine' || k === 'pelican_' + pid + '__nc__nightcamp.online.device')) {
            return;
          }
          return __rawDel.call(this, __mapKey(this, k));
        };
        __sp.getItem.__pmIsBrowserMapper = true;
        __sp.setItem.__pmIsBrowserMapper = true;
        __sp.removeItem.__pmIsBrowserMapper = true;
        window.__pmBrowserStorageSetItem = __sp.setItem;
        window.__pmBrowserStorageRemoveItem = __sp.removeItem;
        if (window.__pmLsDedupeMap && typeof window.__pmLsDedupeMap.clear === 'function') {
          try { window.__pmLsDedupeMap.clear(); } catch (_) {}
        }
        window.__pmLsDedupeVer = null;
      }
      try {
        if (window.localStorage) {
          const __rawSet = (window.__pmRawStorage && window.__pmRawStorage.set) || Storage.prototype.setItem;
          const __rawDel = (window.__pmRawStorage && window.__pmRawStorage.del) || Storage.prototype.removeItem;
          try { __rawDel.call(window.localStorage, 'aetheria.device'); } catch (_) {}
          try { __rawDel.call(window.localStorage, 'aetheria.machine'); } catch (_) {}
          try { __rawDel.call(window.localStorage, 'nightcamp.online.device'); } catch (_) {}
          if (window.__pmProfileId && window.__pmDeviceId) {
            const targetKey = 'pelican_' + window.__pmProfileId + '__aetheria_device';
            const ncDevKey = 'pelican_' + window.__pmProfileId + '__nc__nightcamp.online.device';
            const ncDevVal = JSON.stringify(String(window.__pmDeviceId).split('-').join(''));
            try {
              __rawSet.call(window.localStorage, targetKey, window.__pmDeviceId);
              __rawSet.call(window.localStorage, ncDevKey, ncDevVal);
            } catch (_) {
              __freeStorageQuota(window.localStorage, __rawDel);
              try {
                __rawSet.call(window.localStorage, targetKey, window.__pmDeviceId);
                __rawSet.call(window.localStorage, ncDevKey, ncDevVal);
              } catch (__) {}
            }
          }
          if (window.__pmProfileId && window.__pmMachineId) {
            const machKey = 'pelican_' + window.__pmProfileId + '__aetheria_machine';
            try {
              __rawSet.call(window.localStorage, machKey, window.__pmMachineId);
            } catch (_) {
              __freeStorageQuota(window.localStorage, __rawDel);
              try { __rawSet.call(window.localStorage, machKey, window.__pmMachineId); } catch (__) {}
            }
          }
        }
        if (window.__pmDeviceId && window.__pmLastNcPhoneDev !== window.__pmDeviceId) {
          window.__pmLastNcPhoneDev = window.__pmDeviceId;
          if (typeof document !== 'undefined' && document.querySelector('#sq [data-sq="phone"]') && window.NC && window.NC.PhoneWin && typeof window.NC.PhoneWin.open === 'function') {
            window.NC.PhoneWin.open();
          }
        }
      } catch (_) {}
      if (!window.__pmEnterWorldDeviceHookInstalled && typeof window.fetch === 'function') {
        window.__pmEnterWorldDeviceHookInstalled = true;
        const __origFetch = window.fetch;
        window.fetch = function(input, init) {
          let loginCreds = null;
          let isEnterWorld = false;
          try {
            const urlStr = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : '');
            const isRegisterCall = urlStr.includes('/auth/register');
            if (urlStr === '/world/enter' || urlStr.endsWith('/world/enter') || urlStr.includes('/world/enter?')) {
              isEnterWorld = true;
            }
            if (isEnterWorld || isRegisterCall || (init && typeof init.body === 'string' && (init.body.includes('"deviceId"') || init.body.includes('"machineId"')))) {
              if (!window.__pmDeviceId || window.__pmDeviceId === 'unknown-device') {
                window.__pmDeviceId = __mintUuid();
              }
              if (!window.__pmMachineId || typeof window.__pmMachineId !== 'string' || window.__pmMachineId.length !== 64) {
                window.__pmMachineId = __mintMachineId();
              }
              if (init && typeof init.body === 'string') {
                const parsed = JSON.parse(init.body);
                if (parsed && typeof parsed === 'object') {
                  if (isEnterWorld || isRegisterCall || 'deviceId' in parsed) parsed.deviceId = window.__pmDeviceId;
                  if (isEnterWorld || isRegisterCall || 'machineId' in parsed) parsed.machineId = window.__pmMachineId;
                  if (window.__pmDeviceSpec && typeof window.__pmDeviceSpec === 'object') {
                    if ((isEnterWorld || 'gpu' in parsed) && window.__pmDeviceSpec.gpu) {
                      parsed.gpu = window.__pmDeviceSpec.gpu;
                    }
                    if ((isEnterWorld || 'ua' in parsed) && window.__pmDeviceSpec.ua) {
                      parsed.ua = window.__pmDeviceSpec.ua;
                    }
                    if ((isEnterWorld || 'touch' in parsed) && typeof window.__pmDeviceSpec.touch === 'number') {
                      parsed.touch = window.__pmDeviceSpec.touch;
                    }
                  }
                  init = Object.assign({}, init, { body: JSON.stringify(parsed) });
                }
              }
            }
            if (init && typeof init.body === 'string' && (urlStr.includes('/auth/login') || urlStr.includes('/auth/register') || urlStr.includes('/auth/upgrade'))) {
              const parsedAuth = JSON.parse(init.body);
              const authUser = parsedAuth && (typeof parsedAuth.userId === 'string' ? parsedAuth.userId.trim() : (typeof parsedAuth.username === 'string' ? parsedAuth.username.trim() : ''));
              if (authUser && parsedAuth && typeof parsedAuth.password === 'string' && parsedAuth.password) {
                loginCreds = { username: authUser, password: parsedAuth.password, isRegister: urlStr.includes('/auth/register') || urlStr.includes('/auth/upgrade') };
              }
            }
          } catch (_) {}
          const p = __origFetch.call(this, input, init);
          if (isEnterWorld && p && typeof p.then === 'function') {
            p.then(res => {
              if (res && !res.ok && !window.__pmManagedDeviceGroup) {
                try {
                  res.clone().text().then(txt => {
                    if (txt && txt.includes('เครื่องนี้เล่นพร้อมกัน')) {
                      const nextDev = __mintUuid();
                      const nextMach = __mintMachineId();
                      window.__pmDeviceId = nextDev;
                      window.__pmMachineId = nextMach;
                      try {
                        const __rawSet = (window.__pmRawStorage && window.__pmRawStorage.set) || Storage.prototype.setItem;
                        if (window.localStorage && window.__pmProfileId) {
                          __rawSet.call(window.localStorage, 'pelican_' + window.__pmProfileId + '__aetheria_device', nextDev);
                          __rawSet.call(window.localStorage, 'pelican_' + window.__pmProfileId + '__aetheria_machine', nextMach);
                        }
                      } catch (_) {}
                    }
                  }).catch(() => {});
                } catch (_) {}
              }
              return res;
            }).catch(() => {});
          }
          if (loginCreds && p && typeof p.then === 'function') {
            p.then(res => {
              if (res && res.ok) {
                try {
                  const now = Date.now();
                  let storedCur = {};
                  try { storedCur = JSON.parse(window.localStorage ? (window.localStorage.getItem('pelican_auth_cfg') || '{}') : '{}') || {}; } catch (_) {}
                  const cur = (window.__authConfig && typeof window.__authConfig === 'object') ? window.__authConfig : storedCur;
                  const normU = u => String(u || '').trim().toLowerCase();
                  const isSameGen = Boolean(
                    cur.generatedUser && (
                      !cur.username ||
                      !loginCreds.username ||
                      normU(cur.username) === normU(loginCreds.username) ||
                      (cur.email && normU(cur.email) === normU(loginCreds.username))
                    )
                  );
                  const keepDisabled = Boolean(cur.enabled === false || cur.userDisabledAutoLogin || storedCur.enabled === false || storedCur.userDisabledAutoLogin);
                  const patchLogin = {
                    username: loginCreds.username,
                    password: loginCreds.password,
                    generatedUser: isSameGen,
                    register: false,
                    registerDone: true,
                    verifiedLoginAt: now,
                    userEditedAt: Number(cur.userEditedAt) || 0
                  };
                  if (keepDisabled) {
                    patchLogin.enabled = false;
                    patchLogin.userDisabledAutoLogin = true;
                  }
                  if (window.__authConfig && typeof window.__authConfig === 'object') {
                    Object.assign(window.__authConfig, patchLogin);
                    delete window.__authConfig.registerError;
                  } else {
                    const next = Object.assign({}, storedCur, patchLogin);
                    delete next.registerError;
                    window.__authConfig = next;
                  }
                  const activeCfg = window.__authConfig;
                  if (window.localStorage) window.localStorage.setItem('pelican_auth_cfg', JSON.stringify(activeCfg));
                  const uEl = document.getElementById('p-auth-user');
                  const pEl = document.getElementById('p-auth-pass');
                  if (uEl && document.activeElement !== uEl) uEl.value = activeCfg.username;
                  if (pEl && document.activeElement !== pEl) pEl.value = activeCfg.password;
                } catch (_) {}
              }
              return res;
            }).catch(() => {});
          }
          return p;
        };
      }
      if (!window.__pmAuthInputGuardInstalled && typeof document !== 'undefined') {
        window.__pmAuthInputGuardInstalled = true;
        const onAuthInput = (ev) => {
          try {
            const t = ev && ev.target;
            if (!t || !t.id) return;
            if (t.id === 'p-auth-user' || t.id === 'p-auth-pass') {
              const now = Date.now();
              const cur = (window.__authConfig && typeof window.__authConfig === 'object') ? window.__authConfig : {};
              if (t.id === 'p-auth-user') cur.username = String(t.value || '').trim();
              if (t.id === 'p-auth-pass') cur.password = String(t.value || '');
              cur.userEditedAt = now;
              cur.generatedUser = false;
              cur.register = false;
              delete cur.registerError;
              window.__authConfig = cur;
              if (window.localStorage) window.localStorage.setItem('pelican_auth_cfg', JSON.stringify(cur));
            } else if (t.id === 'p-auth-enabled') {
              const wantEn = Boolean(t.checked);
              const nowTs = Date.now();
              const cur = (window.__authConfig && typeof window.__authConfig === 'object') ? window.__authConfig : {};
              if (wantEn) {
                window.__ncAllowEnableAutoLogin = true;
                window.__ncUserDisabledAutoLogin = false;
              } else {
                window.__ncUserDisabledAutoLogin = true;
              }
              try {
                cur.enabled = wantEn;
                cur.userDisabledAutoLogin = !wantEn;
                cur.userToggledAt = nowTs;
              } finally {
                window.__ncAllowEnableAutoLogin = false;
              }
              window.__authConfig = cur;
              if (window.localStorage) {
                window.localStorage.setItem('pelican_auth_cfg', JSON.stringify(cur));
                window.localStorage.setItem('pelican_autologin_user_lock', JSON.stringify({ enabled: wantEn, ts: nowTs }));
              }
            }
          } catch (_) {}
        };
        document.addEventListener('input', onAuthInput, true);
        document.addEventListener('change', onAuthInput, true);
      }
    } catch (_) {}`;
    const cacheFlag = shouldUseAssetCacheForProfile(profileId);
    const tabTitleSyncJs = `try { if (window.localStorage && window.localStorage.getItem('pelican_nc_flee_default_off_v2') !== 'true') { try { const __rawAuto = window.localStorage.getItem('nightcamp.auto.v1'); const __parsedAuto = __rawAuto ? JSON.parse(__rawAuto) : {}; if (__parsedAuto && typeof __parsedAuto === 'object') { __parsedAuto.flee = false; window.localStorage.setItem('nightcamp.auto.v1', JSON.stringify(__parsedAuto)); } } catch (_) {} } if (window.localStorage && window.localStorage.getItem('pelican_nc_draw_old_default_v1') !== 'true') { try { if (!window.localStorage.getItem('nightcamp.draw.v1')) window.localStorage.setItem('nightcamp.draw.v1', 'old'); window.localStorage.setItem('pelican_nc_draw_old_default_v1', 'true'); } catch (_) {} } if (window.localStorage && window.localStorage.getItem('pelican_nc_music_mute_default_v1') !== 'true') { try { if (window.localStorage.getItem('nightcamp.music.vol') === null) window.localStorage.setItem('nightcamp.music.vol', '0'); window.localStorage.setItem('pelican_nc_music_mute_default_v1', 'true'); } catch (_) {} } if (window.__pmLocalAssetCacheEnabled && typeof navigator !== 'undefined' && navigator.serviceWorker && typeof navigator.serviceWorker.getRegistrations === 'function') { navigator.serviceWorker.getRegistrations().then(function(rs) { for (var i = 0; i < rs.length; i++) { try { rs[i].unregister().catch(function(){}); } catch (_) {} } }).catch(function(){}); } window.__pmProfileName = ${JSON.stringify(profileName)}; window.__pmSyncTabTitle = function(nextName) { try { if (typeof nextName === 'string' && nextName.trim()) window.__pmProfileName = nextName.trim(); const pName = String(window.__pmProfileName || '').trim(); if (!pName) return; const cName = String((window.NC && window.NC.game && window.NC.game.player && window.NC.game.player.name) || '').trim(); const want = (cName && cName.toLowerCase() !== pName.toLowerCase()) ? (pName + ' · ' + cName) : pName; if (typeof document !== 'undefined' && document.title !== want) document.title = want; } catch (_) {} }; window.__pmSyncTabTitle(); if (typeof document !== 'undefined') { document.addEventListener('DOMContentLoaded', function() { window.__pmSyncTabTitle && window.__pmSyncTabTitle(); }); } setInterval(function() { if (typeof document !== 'undefined' && document.hidden) return; if (window.__pmDeepMinimized) return; window.__pmSyncTabTitle && window.__pmSyncTabTitle(); }, 10000); } catch (_) {}`;
    const hidePmPropsJs = `try { const __pmKeys = Object.getOwnPropertyNames(window); for (let i = 0; i < __pmKeys.length; i++) { const k = __pmKeys[i]; if (k.indexOf('__pm') === 0) { const d = Object.getOwnPropertyDescriptor(window, k); if (d && d.configurable && d.enumerable) { Object.defineProperty(window, k, Object.assign({}, d, { enumerable: false })); } } } } catch (_) {}`;
    return `(function(){ var __pmHn = ''; try { __pmHn = String((typeof location !== 'undefined' && location.hostname) || '').toLowerCase(); } catch (_) {} if (__pmHn !== 'nightcamp.app' && __pmHn.slice(-14) !== '.nightcamp.app') return; window.__pmProfileId = ${JSON.stringify(profileId)}; window.__pmProfileName = ${JSON.stringify(profileName)}; window.__pmManagedDeviceGroup = true; window.__pmDeviceId = ${JSON.stringify(deviceId)}; window.__pmMachineId = ${JSON.stringify(machineId)}; window.__pmDeviceSpec = ${JSON.stringify(deviceSpec)}; window.__pmLocalAssetCacheEnabled = ${cacheFlag}; window.__pmBetaMode = ${betaOn ? 'true' : 'false'}; try { window.sessionStorage && window.sessionStorage.setItem('__pmProfileId', ${JSON.stringify(profileId)}); } catch (_) {} ${deviceHookJs} ${restoreJs} ${tabTitleSyncJs} ${hidePmPropsJs} })();`;
  };

  function shouldUseAssetCacheForProfile(profileId = null) {
    if (!effectiveAssetCache || !effectiveAssetCache.isEnabled()) return false;
    if (!screenProxy || typeof screenProxy.isEnabled !== 'function' || !screenProxy.isEnabled()) return false;
    if (profileId && typeof screenProxy.getProfileLeaseSnapshot === 'function') {
      try {
        const lease = screenProxy.getProfileLeaseSnapshot(profileId);
        if (lease && (lease.useHomeIp || lease.directHomeIp)) return false;
      } catch (_) {}
    }
    return true;
  }

  async function configureSessionAssetCache(sessionId, opts = {}) {
    if (!sessionId) return;
    const forceDisable = Boolean(opts && opts.forceDisable);
    let resolvedProfileId = opts && opts.profileId ? opts.profileId : null;
    if (!resolvedProfileId) {
      for (const cl of clients.values()) {
        if (cl && cl.sessionId === sessionId) { resolvedProfileId = cl.profileId; break; }
      }
    }
    const shouldEnable = !forceDisable && shouldUseAssetCacheForProfile(resolvedProfileId);
    const patterns = (shouldEnable && Array.isArray(effectiveAssetCache.CDP_ASSET_FETCH_PATTERNS))
      ? effectiveAssetCache.CDP_ASSET_FETCH_PATTERNS
      : [];
    await Promise.all([
      shouldEnable && patterns.length > 0
        ? send('Fetch.enable', { patterns }, sessionId, 4000).catch(() => {})
        : send('Fetch.disable', {}, sessionId, 3000).catch(() => {}),
      send('Network.setBypassServiceWorker', { bypass: Boolean(shouldEnable) }, sessionId, 3000).catch(() => {}),
      send('Runtime.disable', {}, sessionId, 3000).catch(() => {})
    ]);
  }

  let lastSharedHarvestAt = 0;
  async function syncClientStorage(c, forceHarvest = false) {
    if (!c || !c.sessionId || !storageDir) return;
    try {
      const prefix = `pelican_${c.profileId}__`;
      const harvestAll = !c.browserContextId && (Date.now() - lastSharedHarvestAt > 120000);
      if (harvestAll) lastSharedHarvestAt = Date.now();
      let latestProfileName = '';
      if (typeof loadProfiles === 'function') {
        try {
          const pList = loadProfiles() || [];
          const foundP = pList.find(x => x && x.id === c.profileId);
          if (foundP && foundP.name) latestProfileName = String(foundP.name).trim();
        } catch (_) {}
      }
      const res = await evaluate(c, `(() => {
        try {
          const __pName = ${JSON.stringify(latestProfileName)} || String(window.__pmProfileName || '').trim();
          if (__pName) {
            window.__pmProfileName = __pName;
            const __cName = String((window.NC && window.NC.game && window.NC.game.player && window.NC.game.player.name) || '').trim();
            const __wantTitle = (__cName && __cName.toLowerCase() !== __pName.toLowerCase()) ? (__pName + ' · ' + __cName) : __pName;
            if (typeof document !== 'undefined' && document.title !== __wantTitle) document.title = __wantTitle;
          }
        } catch (_) {}
        if (!window.__pmStorageRestored) return { restored: false, out: {}, other: {} };
        if (window.__pmProfileId && window.__pmProfileId !== ${JSON.stringify(c.profileId)}) return { restored: false, out: {}, other: {} };
        const curDirty = window.__pmStorageDirtyAt || 1;
        const doHarvest = ${Boolean(harvestAll)};
        const force = ${Boolean(forceHarvest)};
        if (!force && !doHarvest && window.__pmLastHarvestedDirtyAt === curDirty) {
          return { restored: true, unchanged: true, dirtyAt: curDirty };
        }
        window.__pmLastHarvestedDirtyAt = curDirty;
        const out = {};
        const other = {};
        const __rawGet = (window.__pmRawStorage && window.__pmRawStorage.get) || Storage.prototype.getItem;
        if (window.localStorage) {
          const pfx = ${JSON.stringify(prefix)};
          const extraKeys = new Set(['ui.windows', 'partyFrameFolded', 'skip-anim:refine', 'hudMenuOpen', 'webgame.camera']);
          for (let i = 0; i < window.localStorage.length; i++) {
            const k = window.localStorage.key(i);
            if (!k || k === 'aetheria.device' || k === 'aetheria.machine' || k === 'pelican_icon_manifest' || k === 'pelican_item_catalog' || k === 'pelican_latest_inventory' || k === 'pelican_packet_logs' || k === 'pelican_last_weight' || k === 'pelican_embedded_human_check_cfg' || k === 'pelican_job_return_map' || k === 'pelican_gohome_keep_farm' || k === 'pelican_gear_trip' || k === 'pelican_town_needs' || k === 'pelican_override_farm_map' || k === 'pelican_weight_topup' || k.endsWith('__icon_manifest') || k.endsWith('__item_catalog') || k.endsWith('__latest_inventory') || k.endsWith('__packet_logs') || k.endsWith('__last_weight') || k.endsWith('__embedded_human_check_cfg') || k.endsWith('__job_return_map') || k.endsWith('__gohome_keep_farm') || k.endsWith('__gear_trip') || k.endsWith('__town_needs') || k.endsWith('__override_farm_map') || k.endsWith('__weight_topup') || k.startsWith('webgame.chat.')) continue;
            const isOwn = k.startsWith(pfx) || extraKeys.has(k);
            const isOther = doHarvest && !isOwn && k.startsWith('pelican_profile_');
            if (!isOwn && !isOther) continue;
            const rawVal = __rawGet.call(window.localStorage, k);
            if (typeof rawVal !== 'string') continue;
            if (isOwn) {
              out[k] = rawVal;
            } else {
              const rest = k.slice(8);
              const sepIdx = rest.indexOf('__');
              if (sepIdx > 0) {
                const otherPid = rest.slice(0, sepIdx);
                if (!other[otherPid]) other[otherPid] = {};
                other[otherPid][k] = rawVal;
              }
            }
          }
        }
        if (window.sessionStorage) {
          const ssVal = __rawGet.call(window.sessionStorage, 'aetheria.session');
          if (ssVal) out['__ss:aetheria.session'] = ssVal;
        }
        return { restored: true, dirtyAt: curDirty, out, other };
      })()`, 5000);
      if (!res || res.restored === false || res.unchanged) return;
      if (stoppedProfiles.has(c.profileId) || clients.get(c.profileId) !== c) return;
      const entries = res && res.out ? res.out : res;
      if (entries && typeof entries === 'object' && Object.keys(entries).length > 0) {
        saveProfileStorage(c.profileId, entries, {
          fullHarvest: Object.keys(entries).some(k => k.startsWith(prefix)),
          consumeImportStamp: true
        });
        if (res && res.dirtyAt && res.dirtyAt !== c.lastSyncedDirtyAt) {
          c.lastSyncedDirtyAt = res.dirtyAt;
          if (!isRealSession || !c.initScriptId || Date.now() - (c.lastSessionHooksAt || 0) > 5000) {
            c.lastSessionHooksAt = Date.now();
            await ensureSessionHooks(c.sessionId, c.profileId, c).catch(() => {});
          }
        }
      }
      if (res && res.other && typeof res.other === 'object') {
        let harvestedNew = false;
        for (const [otherId, map] of Object.entries(res.other)) {
          if (!map || typeof map !== 'object' || Object.keys(map).length === 0) continue;
          const activeOther = clients.get(otherId);
          if (activeOther && activeOther.browserContextId) continue;
          const existing = loadProfileStorage(otherId);
          if (!existing || Object.keys(existing).length === 0) harvestedNew = true;
          saveProfileStorage(otherId, map, { fillMissingOnly: true });
        }
        if (harvestedNew && typeof loadProfiles === 'function') {
          try { loadProfiles(); } catch (_) {}
        }
      }
    } catch (_) {}
  }

  async function applyCdpDeviceEmulation(sessionId, spec) {
    if (!sessionId || !spec || typeof spec !== 'object') return;
    const aligned = alignSpecToRunningBrowser(spec);
    const isAndroid = aligned.platform === 'android';
    const settingsNow = typeof getSettings === 'function' ? (getSettings() || {}) : {};
    const usingPmheePc = !isAndroid && (lastLaunchedBrowserKind === 'pmhee' || settingsNow.browserKind === 'pmhee');
    const ua = aligned.ua || (isAndroid ? ANDROID_DEVICE_PRESETS[0].ua : PC_DEVICE_PRESETS[0].ua);
    const modelCode = isAndroid ? (String(aligned.model || '').match(/\(([^)]+)\)/)?.[1] || 'SM-S928B') : '';
    const chromeMajor = String(aligned.chromeMajor || '157');
    const chromeFull = String(aligned.chromeFull || '157.0.8103.79');
    const platVer = String(aligned.platformVersion || (isAndroid ? '14.0.0' : '15.0.0'));
    const calls = [
      usingPmheePc
        ? Promise.resolve()
        : send('Emulation.setUserAgentOverride', {
            userAgent: ua,
            platform: isAndroid ? 'Linux armv8l' : 'Win32',
            userAgentMetadata: {
              brands: [
                { brand: 'Chromium', version: chromeMajor },
                { brand: 'Google Chrome', version: chromeMajor },
                { brand: 'Not_A Brand', version: '24' }
              ],
              fullVersionList: [
                { brand: 'Chromium', version: chromeFull },
                { brand: 'Google Chrome', version: chromeFull },
                { brand: 'Not_A Brand', version: '24.0.0.0' }
              ],
              platform: isAndroid ? 'Android' : 'Windows',
              platformVersion: platVer,
              architecture: isAndroid ? '' : 'x86',
              model: modelCode,
              mobile: isAndroid,
              bitness: isAndroid ? '' : '64',
              wow64: false
            }
          }, sessionId, 4000).catch(() => {}),
      send('Emulation.setTouchEmulationEnabled', {
        enabled: isAndroid,
        maxTouchPoints: isAndroid ? (aligned.touch || 5) : 0
      }, sessionId, 4000).catch(() => {}),
      send('Emulation.setEmitTouchEventsForMouse', {
        enabled: isAndroid,
        configuration: isAndroid ? 'mobile' : 'desktop'
      }, sessionId, 4000).catch(() => {})
    ];
    await Promise.all(calls);
  }

  async function ensureSessionHooks(sessionId, profileId, clientObj = null, hookOpts = null) {
    const betaOn = (hookOpts && typeof hookOpts.betaOverride === 'boolean') ? hookOpts.betaOverride : isBetaModeEnabled();
    await send('Page.enable', {}, sessionId, 5000).catch(() => {});
    await configureSessionAssetCache(sessionId, { profileId });
    const spec = ensureProfileDeviceSpec(profileId);
    await applyCdpDeviceEmulation(sessionId, spec).catch(() => {});
    const c = clientObj || clients.get(profileId) || null;
    if (c) {
      const oldIds = Array.isArray(c.initScriptIds) ? c.initScriptIds.slice() : [];
      if (c.initScriptId && !oldIds.includes(c.initScriptId)) oldIds.push(c.initScriptId);
      if (c.betaInitScriptId && !oldIds.includes(c.betaInitScriptId)) oldIds.push(c.betaInitScriptId);
      c.initScriptIds = [];
      c.initScriptId = null;
      c.betaInitScriptId = null;
      for (const id of oldIds) {
        if (id) await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: id }, sessionId, 2000).catch(() => {});
      }
    }
    const added = await send('Page.addScriptToEvaluateOnNewDocument', { source: profileInitScript(profileId, { betaOverride: betaOn }) }, sessionId, 5000).catch(() => null);
    if (c && added && added.identifier) {
      c.initScriptId = added.identifier;
      if (!Array.isArray(c.initScriptIds)) c.initScriptIds = [];
      c.initScriptIds.push(added.identifier);
    }
    if (c && !c.deepMinimizeInitScriptId) {
      const addedDeep = await send('Page.addScriptToEvaluateOnNewDocument', { source: DEEP_MINIMIZE_BOOTSTRAP_JS }, sessionId, 5000).catch(() => null);
      if (addedDeep && addedDeep.identifier) c.deepMinimizeInitScriptId = addedDeep.identifier;
    }
    const betaSrc = loadBetaClientSourceSafe();
    if (betaSrc) {
      const betaDocScript = `(function(){try{var __h=String((typeof location!=='undefined'&&location.hostname)||'').toLowerCase();if(__h!=='nightcamp.app'&&__h.slice(-14)!=='.nightcamp.app')return;}catch(_){return;}\n${betaSrc}\n})();`;
      const addedBeta = await send('Page.addScriptToEvaluateOnNewDocument', { source: betaDocScript }, sessionId, 5000).catch(() => null);
      if (c && addedBeta && addedBeta.identifier) {
        c.betaInitScriptId = addedBeta.identifier;
      }
    }
  }

  function extractBetaClientVersion(src) {
    if (typeof src !== 'string' || !src) return '';
    const m = src.match(/\bBETA_CLIENT_VER\s*=\s*['"]([^'"]+)['"]/);
    return m ? String(m[1]).trim() : '';
  }

  async function injectBetaClientIntoClient(c, opts = null) {
    if (!c || !c.sessionId || stoppedProfiles.has(c.profileId) || clients.get(c.profileId) !== c) return false;
    const betaOn = (opts && typeof opts === 'object' && typeof opts.betaOverride === 'boolean')
      ? opts.betaOverride
      : isBetaModeEnabled();
    const forceReinject = Boolean(opts && typeof opts === 'object' && opts.forceReinject === true);
    const betaSrc = loadBetaClientSourceSafe();
    const expectedBetaVer = extractBetaClientVersion(betaSrc);
    if (!forceReinject) {
      const probeExpr = `(function(){try{var __h=String((typeof location!=='undefined'&&location.hostname)||'').toLowerCase();if(__h!=='nightcamp.app'&&__h.slice(-14)!=='.nightcamp.app')return 'non_game';var __prev=window.__pmBetaMode;window.__pmBetaMode=${betaOn ? 'true' : 'false'};try{var __d=Object.getOwnPropertyDescriptor(window,'__pmBetaMode');if(__d&&__d.configurable&&__d.enumerable)Object.defineProperty(window,'__pmBetaMode',Object.assign({},__d,{enumerable:false}));}catch(_){}var __expVer=${JSON.stringify(expectedBetaVer)};var __curVer=String(window.__pmBetaClientVer||(window.__pmBetaLife&&window.__pmBetaLife.version)||'');var __verOk=!__expVer||__curVer===__expVer;var __loaded=__verOk&&!!(window.__pmBetaLife&&typeof window.__pmBetaLife.getConfig==='function'&&typeof window.__pmBetaModeChanged==='function');if(__loaded&&__prev!==window.__pmBetaMode){try{window.__pmBetaModeChanged?.(${betaOn ? 'true' : 'false'});}catch(_){}}return __loaded?'loaded':'missing';}catch(_){return 'missing';}})()`;
      const state = await evaluate(c, probeExpr, 3000, { priority: 'normal', bypassCooldown: true }).catch(() => 'missing');
      if (state === 'non_game') return false;
      if (state === 'loaded') return true;
    }
    if (!betaSrc) return false;
    const expr = `(function(){try{var __h=String((typeof location!=='undefined'&&location.hostname)||'').toLowerCase();if(__h!=='nightcamp.app'&&__h.slice(-14)!=='.nightcamp.app')return false;window.__pmBetaMode=${betaOn ? 'true' : 'false'};try{var __d=Object.getOwnPropertyDescriptor(window,'__pmBetaMode');if(__d&&__d.configurable&&__d.enumerable)Object.defineProperty(window,'__pmBetaMode',Object.assign({},__d,{enumerable:false}));}catch(_){}\n${betaSrc}\nreturn true;}catch(_){return false;}})()`;
    await evaluate(c, expr, 8000, { priority: 'normal', bypassCooldown: true }).catch(() => false);
    return true;
  }

  async function health(c, customTimeoutMs = 0) {
    const tMs = customTimeoutMs > 0 ? customTimeoutMs : (isRealSession ? 6000 : 8000);
    const value=await evaluate(c,HEALTH_JS,tMs,true);
    if(!value || typeof value.documentId!=='string')throw Error('INVALID_DOCUMENT_PROBE');
    if(c.documentId!==value.documentId) {c.documentId=value.documentId;c.generation++;c.attempts=0;clearTimeout(c.retryTimer);c.retryTimer=null;}
    return value;
  }
  const current=(c,token)=>clients.get(c.profileId)===c&&!stoppedProfiles.has(c.profileId)&&c.generation===token.generation&&c.sessionId===token.sessionId;
  function classify(c,h) {
    const devId = ensureProfileDeviceId(c.profileId);
      if(h.version&&h.liveHook&&(h.hud||isRealSession)){
      if (Date.now() - (c.lastCrashReloadAt || 0) > 120000) c.crashReloadCount=0;
      c.stateFailCount=0;c.firstStateFailAt=0;c.attempts=0;c.probeFailCount=0;c.evalTimeouts=0;c.evalCooldownUntil=0;c.initialHealthChecked=true;c.proxyReloadFailStreak=0;
      diagnostic(c,'ready',{version:h.version,documentId:h.documentId,deviceId:h.deviceId||devId,hud:h.hud,liveHook:h.liveHook});
      return true;
    }
    if(h.version||h.hud||h.liveHook||(isRealSession ? h.payloadInitialized : (h.initialized&&h.bootstrapPhase!=='waiting'))){c.stateFailCount=0;c.firstStateFailAt=0;c.probeFailCount=0;c.proxyReloadFailStreak=0;if(h.liveHook)c.initialHealthChecked=true;diagnostic(c,'partial-runtime',{version:h.version,documentId:h.documentId,deviceId:h.deviceId||devId,hud:h.hud,liveHook:h.liveHook});return true;}
    return false;
  }

  async function reloadCrashedClient(c, reason = 'crashed', force = false) {
    if (!c || stoppedProfiles.has(c.profileId) || clients.get(c.profileId) !== c) return false;
    if (!force) {
      // ปิดระบบรีเฟรชหน้าจออัตโนมัติเมื่อจอมีปัญหา/ค้าง/โหลดไม่เข้า (อนุญาตเฉพาะคำสั่งกู้คืนแบบ force เท่านั้น)
      return false;
    }
    const now = Date.now();
    if (c.crashReloadInFlight) return false;
    c.crashReloadInFlight = true;
    c.lastCrashReloadAt = now;
    c.crashReloadCount = (c.crashReloadCount || 0) + 1;
    c.stateFailCount = 0;
    c.firstStateFailAt = 0;
    c.evalTimeouts = 0;
    c.evalCooldownUntil = Date.now() + 4000;
    c.probeFailCount = 0;
    c.generation++;
    c.documentId = null;
    c.attempts = 0;
    clearTimeout(c.retryTimer);
    c.retryTimer = null;
    diagnostic(c, 'crashed-reloading', { reason: String(reason), reloadCount: c.crashReloadCount });
    console.warn(`[BrowserMode] 🔄 จอ ${c.profileId} ค้างหรือแรมเต็ม (${reason}) -> สั่ง Refresh หน้าเกมอัตโนมัติ (ครั้งที่ ${c.crashReloadCount})`);
    const schedulePostReloadInject = () => {
      const t = setTimeout(() => {
        if (c) c.evalCooldownUntil = 0;
        ensureSessionHooks(c.sessionId, c.profileId, c).finally(() => injectBot(c).catch(() => {}));
      }, 1800);
      t.unref?.();
    };
    try {
      const responsiveBeforeCrashReload = await isClientRendererResponsive(c, 1200).catch(() => false);
      if (responsiveBeforeCrashReload) {
        await Promise.race([syncClientStorage(c, true).catch(() => {}), new Promise(r => setTimeout(r, 2000))]);
      }
      await ensureSessionHooks(c.sessionId, c.profileId, c).catch(() => {});
      await send('Page.reload', { ignoreCache: false }, c.sessionId, isRealSession ? 3000 : 8000);
      schedulePostReloadInject();
      return true;
    } catch (_) {
      try {
        await ensureSessionHooks(c.sessionId, c.profileId, c).catch(() => {});
        await send('Page.navigate', { url: gameUrl }, c.sessionId, isRealSession ? 4000 : 8000);
        schedulePostReloadInject();
        return true;
      } catch (_) {
        try {
          const { sessionId } = await send('Target.attachToTarget', { targetId: c.targetId, flatten: true }, undefined, 4000);
          c.sessionId = sessionId;
          await ensureSessionHooks(sessionId, c.profileId, c).catch(() => {});
          await send('Page.reload', { ignoreCache: false }, sessionId, 3000).catch(() => send('Page.navigate', { url: gameUrl }, sessionId, 4000));
          schedulePostReloadInject();
          return true;
        } catch (_) {
          return false;
        }
      }
    } finally {
      c.crashReloadInFlight = false;
    }
  }

  const MAX_HEAVY_INJECTIONS = 3;
  let heavyInjectionInFlightCount = 0;
  const heavyInjectionWaiters = [];
  let lastHeavyInjectionStartAt = 0;
  async function acquireHeavyInjectionSlot() {
    if (heavyInjectionInFlightCount >= MAX_HEAVY_INJECTIONS) {
      await new Promise(resolve => heavyInjectionWaiters.push(resolve));
    }
    heavyInjectionInFlightCount++;
    const now = Date.now();
    const waitStagger = Math.max(0, 120 - (now - lastHeavyInjectionStartAt));
    lastHeavyInjectionStartAt = now + waitStagger;
    if (waitStagger > 0) {
      await new Promise(r => setTimeout(r, waitStagger));
    }
    let released = false;
    return () => {
      if (released) return;
      released = true;
      heavyInjectionInFlightCount = Math.max(0, heavyInjectionInFlightCount - 1);
      if (heavyInjectionWaiters.length > 0 && heavyInjectionInFlightCount < MAX_HEAVY_INJECTIONS) {
        const next = heavyInjectionWaiters.shift();
        if (next) next();
      }
    };
  }
  async function injectBot(c) {
    if(clients.get(c.profileId)!==c||stoppedProfiles.has(c.profileId))return;
    if(c.retryTimer)return;
    if(c.injectionInFlight){c.pendingLoad=true;return c.injectionInFlightPromise;}
    const flight={};c.injectionInFlight=flight;
    let token;
    const runPromise = (async () => {
    try {
      const before=await health(c);token={generation:c.generation,sessionId:c.sessionId};
      const expectedDeviceId = ensureProfileDeviceId(c.profileId);
      const expectedMachineId = ensureProfileMachineId(c.profileId);
      if (isRealSession && before.profileId === c.profileId && before.version && before.hud && before.liveHook) {
        if (!c.initScriptId) {
          ensureSessionHooks(c.sessionId, c.profileId, c).catch(() => {});
        }
        if (classify(c, before)) {
          injectBetaClientIntoClient(c).catch(() => {});
          return;
        }
      }
      if (before.profileId && before.profileId !== c.profileId) {
        if (knownTargets.get(c.profileId) === c.targetId) {
          knownTargets.delete(c.profileId);
          saveKnownTargets();
        }
        drop(c);
        return;
      }
      const needProfileInit = isBetaModeEnabled()
        ? (before.profileId !== c.profileId || !before.storageRestored || !before.deviceId || !before.machineId)
        : (before.profileId !== c.profileId || before.deviceId !== expectedDeviceId || before.machineId !== expectedMachineId || !before.storageRestored);
      if (needProfileInit) {
        await ensureSessionHooks(c.sessionId, c.profileId, c);
        await evaluate(c, profileInitScript(c.profileId), 6000, { priority: 'high', bypassCooldown: true }).catch(() => {});
        before.deviceId = expectedDeviceId;
        before.machineId = expectedMachineId;
        before.storageRestored = true;
      }
      if(classify(c,before)) {
        injectBetaClientIntoClient(c).catch(() => {});
        return;
      }
      if(!isGameUrl(before.href)||before.ready!=='complete'){
        diagnostic(c,'document-pending');
        if(c.attempts<5 && current(c,token)){
          c.retryTimer=setTimeout(()=>{c.retryTimer=null;injectBot(c);},retryDelays[Math.min(c.attempts,retryDelays.length-1)]||1000);
          c.retryTimer.unref?.();
        }
        return;
      }
      if(c.attempts>=3){
        if (Date.now() - (c.lastAttemptAt || 0) > 12000) {
          c.attempts = 0;
        } else {
          diagnostic(c,'load-failed',{code:'RETRY_LIMIT'});
          return;
        }
      }
      c.attempts++;c.lastAttemptAt=Date.now();diagnostic(c,'loading');
      const selectedSource=profileScriptSource?.(c.profileId);
      const code = (typeof selectedSource === 'string' && isRealSession) ? selectedSource : await botSource(c.profileId);
      if(!isRealSession && profileScriptSource?.(c.profileId)!==selectedSource)return;
      if(!current(c,token))return;
      if (isRealSession) {
        const releaseHeavySlot = await acquireHeavyInjectionSlot();
        try {
          if(!current(c,token))return;
          const after=await health(c);
          if(!current(c,token)||after.documentId!==before.documentId)return;
          if(classify(c,after)){injectBetaClientIntoClient(c).catch(() => {});return;}
          await evaluate(c,MSGPACK,8000,{ priority: 'high', bypassCooldown: true });
          if(!current(c,token))return;
          const invokeCode = code.includes('\nwindow.__pmScriptBootstrap.accept(')
            ? code.replace('\nwindow.__pmScriptBootstrap.accept(', '\nreturn window.__pmScriptBootstrap.accept(')
            : code;
          const expression=`(async () => { if(String(performance.timeOrigin)!==${JSON.stringify(before.documentId)}) return {skipped:true,reason:'DOCUMENT_CHANGED'}; if(!window.__pmProfileId) window.__pmProfileId=${JSON.stringify(c.profileId)}; if(!window.__pmDeviceId) window.__pmDeviceId=${JSON.stringify(expectedDeviceId)}; try { window.sessionStorage && window.sessionStorage.setItem('__pmProfileId', window.__pmProfileId); } catch (_) {} if(window.__nightcampBotVersion || window.__pelicanBotVersion || window.__pmPayloadInitialized || ('__isBotRunning' in window) || typeof window.startMasterBot==='function' || document.getElementById('nightcamp-hud') || document.getElementById('pelican-hud') || typeof window.__getClientLiveState==='function') return {skipped:true,reason:'ALREADY_RUNNING'}; if(window.__pmScriptBootstrap?.status?.()?.phase === 'failed') { try { delete window.__pmScriptBootstrap; delete window.__pmBrowserInjectionAttempted; } catch (_) { window.__pmScriptBootstrap = null; window.__pmBrowserInjectionAttempted = false; } } window.__pmBrowserInjectionAttempted=true; try { const evalResult = await (async () => { /*(0,eval)(*/\n${invokeCode}\n})(); return {attempted:true, evalResult}; } finally { if (!window.__pmPayloadInitialized && !window.__nightcampBotVersion && !window.__pelicanBotVersion && typeof window.__getClientLiveState !== 'function') { window.__pmBrowserInjectionAttempted = false; } } })()`;
          await evaluate(c, expression, 25000, { priority: 'high', bypassCooldown: true });
          await new Promise(r => setTimeout(r, 200));
        } finally {
          releaseHeavySlot();
        }
      } else {
        const after=await health(c);
        if(!current(c,token)||after.documentId!==before.documentId)return;
        if(classify(c,after)){injectBetaClientIntoClient(c).catch(() => {});return;}
        await evaluate(c,MSGPACK,8000);
        if(!current(c,token))return;
        // Atomic document/runtime guard closes the race with a delayed legacy loader response.
        const expression=`(async () => { if(String(performance.timeOrigin)!==${JSON.stringify(before.documentId)}) return {skipped:true,reason:'DOCUMENT_CHANGED'}; if(!window.__pmProfileId) window.__pmProfileId=${JSON.stringify(c.profileId)}; if(!window.__pmDeviceId) window.__pmDeviceId=${JSON.stringify(expectedDeviceId)}; try { window.sessionStorage && window.sessionStorage.setItem('__pmProfileId', window.__pmProfileId); } catch (_) {} if(window.__nightcampBotVersion || window.__pelicanBotVersion || window.__pmPayloadInitialized || ('__isBotRunning' in window) || typeof window.startMasterBot==='function' || document.getElementById('nightcamp-hud') || document.getElementById('pelican-hud') || typeof window.__getClientLiveState==='function') return {skipped:true,reason:'ALREADY_RUNNING'}; if(window.__pmScriptBootstrap?.status?.()?.phase === 'failed') { try { delete window.__pmScriptBootstrap; delete window.__pmBrowserInjectionAttempted; } catch (_) { window.__pmScriptBootstrap = null; window.__pmBrowserInjectionAttempted = false; } } window.__pmBrowserInjectionAttempted=true; try { const evalResult = await (0,eval)(${JSON.stringify(code)}); return {attempted:true, evalResult}; } finally { if (!window.__pmPayloadInitialized && !window.__nightcampBotVersion && !window.__pelicanBotVersion && typeof window.__getClientLiveState !== 'function') { window.__pmBrowserInjectionAttempted = false; } } })()`;
        await evaluate(c,expression);
      }
      if(!current(c,token))return;
      const result=await health(c);
      if(!classify(c,result)) {
        if (isRealSession && typeof code === 'string' && !code.includes('__pmScriptBootstrap.accept(')) {
          c.attempts = Math.max(0, c.attempts - 1);
        }
        diagnostic(c,'partial-runtime',{code:'POSTCONDITION_MISSING'});
        if (c.attempts < 3 && !c.retryTimer) {
          c.retryTimer=setTimeout(()=>{c.retryTimer=null;injectBot(c);},retryDelays[Math.max(0,c.attempts-1)]||2500);
          c.retryTimer.unref?.();
        }
      } else {
        ensureClientFramePacerHealed(c).catch(() => {});
        injectBetaClientIntoClient(c).catch(() => {});
      }
    } catch (e) {
      if(isGoneError(e)){diagnostic(c,'transport-disconnected',{gameAlive:null});drop(c);scheduleReconnect();return;}
      if(!token){
        if(clients.get(c.profileId)===c){
          const curDiag = diagnostics.get(c.profileId);
          if (!curDiag || curDiag.state !== 'ready') {
            diagnostic(c,'probe-unavailable',{code:'DOCUMENT_PROBE_FAILED'});
            c.probeFailCount = (c.probeFailCount || 0) + 1;
            if ((c.probeFailCount || 0) < 6 && !c.retryTimer) {
              const delayMs = isRealSession ? Math.min(20000, 4000 * c.probeFailCount) : 2500;
              c.retryTimer=setTimeout(()=>{c.retryTimer=null;injectBot(c);},delayMs);
              c.retryTimer.unref?.();
            }
          }
        }
        return;
      }
      if(!current(c,token))return;
      let existing=false;
      try{existing=classify(c,await health(c));}catch(_){}
      if(!existing && current(c,token) && c.attempts<3 && !isGoneError(e)) {
        diagnostic(c,'retry-pending',{code:'LOAD_FAILED'});
        c.retryTimer=setTimeout(()=>{c.retryTimer=null;injectBot(c);},retryDelays[Math.max(0,c.attempts-1)]);c.retryTimer.unref?.();
      } else if(!existing)diagnostic(c,'load-failed',{code:isGoneError(e)?'CDP_UNAVAILABLE':'LOAD_FAILED'});
    } finally {
      if(c.injectionInFlight===flight){c.injectionInFlight=null;c.injectionInFlightPromise=null;}
      if(c.pendingLoad&&clients.get(c.profileId)===c&&!stoppedProfiles.has(c.profileId)){c.pendingLoad=false;setTimeout(()=>injectBot(c),0);}
    }
    })();
    c.injectionInFlightPromise = runPromise;
    return runPromise;
  }

  function continuePausedRequest(requestId, sessionId) {
    return send('Fetch.continueRequest', { requestId }, sessionId, 5000).catch(err => {
      if (isGoneError(err) || /Invalid InterceptionId/i.test(String(err && err.message || err))) return;
      return send('Fetch.continueRequest', { requestId }, sessionId, 3000).catch(() => {});
    });
  }

  function parseSingleByteRange(rangeHeader, totalSize) {
    const size = Number(totalSize);
    if (!rangeHeader || !Number.isFinite(size) || size <= 0) return null;
    const raw = String(rangeHeader).trim();
    if (!raw || raw.includes(',')) return null;
    const m = raw.match(/^bytes=(\d*)-(\d*)$/i);
    if (!m || (!m[1] && !m[2])) return null;
    let start, end;
    if (!m[1]) {
      const suffix = Number(m[2]);
      if (!Number.isFinite(suffix) || suffix <= 0) return null;
      start = Math.max(0, size - suffix);
      end = size - 1;
    } else {
      start = Number(m[1]);
      end = m[2] ? Math.min(size - 1, Number(m[2])) : (size - 1);
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= size || start > end) return null;
    return { start, end };
  }

  listeners.add(msg => {
    if (!msg.sessionId) return;
    if (msg.method === 'Fetch.requestPaused' && msg.params?.requestId) {
      const requestId = msg.params.requestId;
      const reqUrl = msg.params.request?.url || '';
      const reqMethod = String(msg.params.request?.method || 'GET').toUpperCase();
      const reqHeaders = (msg.params.request && msg.params.request.headers && typeof msg.params.request.headers === 'object')
        ? msg.params.request.headers
        : {};
      const hasRangeHeader = Boolean(reqHeaders.Range || reqHeaders.range);
      if (reqUrl.includes('/__pmhee_recover__')) {
        send('Fetch.fulfillRequest', {
          requestId,
          responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
          body: Buffer.from('<!doctype html><html><body>ok</body></html>').toString('base64')
        }, msg.sessionId, 3000).catch(() => {});
        return;
      }
      if (reqMethod === 'OPTIONS' && effectiveAssetCache && effectiveAssetCache.isEnabled() && effectiveAssetCache.isCacheableAssetUrl(reqUrl)) {
        send('Fetch.fulfillRequest', {
          requestId,
          responseCode: 204,
          responseHeaders: [
            { name: 'Access-Control-Allow-Origin', value: '*' },
            { name: 'Access-Control-Allow-Methods', value: 'GET, HEAD, OPTIONS' },
            { name: 'Access-Control-Allow-Headers', value: '*' },
            { name: 'Access-Control-Max-Age', value: '86400' }
          ],
          body: ''
        }, msg.sessionId, 3000).catch(() => continuePausedRequest(requestId, msg.sessionId));
        return;
      }
      if (effectiveAssetCache && effectiveAssetCache.isEnabled() && reqMethod === 'GET' && effectiveAssetCache.isCacheableAssetUrl(reqUrl)) {
        effectiveAssetCache.getOrFetch(reqUrl).then(cached => {
          if (cached && cached.ok) {
            const cacheHeader = cached.hit ? 'HIT' : 'MISS-DIRECT';
            if (hasRangeHeader) {
              const range = parseSingleByteRange(reqHeaders.Range || reqHeaders.range, cached.size);
              const fullBuf = range ? (cached.buffer || (cached.base64 ? Buffer.from(cached.base64, 'base64') : null)) : null;
              if (range && fullBuf && fullBuf.length >= range.end + 1) {
                const slice = fullBuf.subarray(range.start, range.end + 1);
                return send('Fetch.fulfillRequest', {
                  requestId,
                  responseCode: 206,
                  responseHeaders: [
                    { name: 'Content-Type', value: cached.mimeType || 'application/octet-stream' },
                    { name: 'Accept-Ranges', value: 'bytes' },
                    { name: 'Content-Range', value: `bytes ${range.start}-${range.end}/${cached.size}` },
                    { name: 'Content-Length', value: String(slice.length) },
                    { name: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
                    { name: 'Access-Control-Allow-Origin', value: '*' },
                    { name: 'Access-Control-Allow-Methods', value: 'GET, HEAD, OPTIONS' },
                    { name: 'Cross-Origin-Resource-Policy', value: 'cross-origin' },
                    { name: 'X-Pmhee-Asset-Cache', value: cacheHeader }
                  ],
                  body: slice.toString('base64')
                }, msg.sessionId, 12000);
              }
              return continuePausedRequest(requestId, msg.sessionId);
            }
            if (cached.base64) {
              return send('Fetch.fulfillRequest', {
                requestId,
                responseCode: 200,
                responseHeaders: [
                  { name: 'Content-Type', value: cached.mimeType || 'application/octet-stream' },
                  { name: 'Accept-Ranges', value: 'bytes' },
                  { name: 'Content-Length', value: String(cached.size || 0) },
                  { name: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
                  { name: 'Access-Control-Allow-Origin', value: '*' },
                  { name: 'Access-Control-Allow-Methods', value: 'GET, HEAD, OPTIONS' },
                  { name: 'Cross-Origin-Resource-Policy', value: 'cross-origin' },
                  { name: 'X-Pmhee-Asset-Cache', value: cacheHeader }
                ],
                body: cached.base64
              }, msg.sessionId, 12000);
            }
          }
          return continuePausedRequest(requestId, msg.sessionId);
        }).catch(() => continuePausedRequest(requestId, msg.sessionId));
      } else {
        continuePausedRequest(requestId, msg.sessionId);
      }
      return;
    }
    const c = Array.from(clients.values()).find(x => x.sessionId === msg.sessionId);
    if (!c) return;
    if(msg.method==='Page.frameNavigated'&&!msg.params?.frame?.parentId){c.generation++;c.documentId=null;c.attempts=0;c.lastPageNavigatedAt=Date.now();if(c.retryTimer){clearTimeout(c.retryTimer);c.retryTimer=null;}c.lastGoodState=null;c.lastGoodStateAt=0;c.liveStateCacheBustedAt=0;c.lastPortraitKey='';c.lastPortraitDataUrl='';c.evalCooldownUntil=0;c.probeFailCount=0;c.framePacerHealedDocId=null;c.deepMinimizeHealedVer=null;c.lastMissingScriptHealAt=0;diagnostic(c,'document-pending',{navigationType:String(msg.params?.type||'navigation').slice(0,40)});}
    if(msg.method==='Page.loadEventFired')injectBot(c);
    if(msg.method==='Inspector.targetCrashed')reloadCrashedClient(c,'Inspector.targetCrashed').catch(()=>{});
  });
  listeners.add(msg => {
    if (msg.method === 'Target.targetDestroyed') {
      const destroyedId = msg.params?.targetId;
      for (const c of Array.from(clients.values())) if (c.targetId === destroyedId) {diagnostic(c,'closed');knownTargets.delete(c.profileId);saveKnownTargets();drop(c);}
      if (destroyedId) {
        for (const sl of icloudSlots.values()) {
          if (sl && sl.targetId === destroyedId) {
            sl.targetId = null;
            sl.sessionId = null;
            sl.userOpenedVisibleUntil = 0;
            sl.userOpenedByLogin = false;
            if (sl.monitorTimer) {
              clearInterval(sl.monitorTimer);
              sl.monitorTimer = null;
            }
            savePersistedICloudSlotContexts();
          }
        }
      }
    }
    if (msg.method === 'Target.targetCrashed') {
      for (const c of Array.from(clients.values())) if (c.targetId === msg.params.targetId) reloadCrashedClient(c, msg.params?.status || 'Target.targetCrashed').catch(() => {});
    }
    if (msg.method === 'Target.detachedFromTarget') {
      for (const c of Array.from(clients.values())) if (c.sessionId === msg.params.sessionId) {diagnostic(c,'transport-disconnected',{gameAlive:null});drop(c);scheduleReconnect();}
      const detachedSession = msg.params?.sessionId;
      if (detachedSession) {
        for (const sl of icloudSlots.values()) {
          if (sl && sl.sessionId === detachedSession) {
            sl.sessionId = null;
          }
        }
      }
    }
  });

  async function ensureClientFramePacerHealed(c) {
    if (!c || !c.sessionId || c.framePacerHealInFlight) return;
    if (!c.cdpAssetCacheSynced) {
      c.cdpAssetCacheSynced = true;
      configureSessionAssetCache(c.sessionId, { profileId: c.profileId }).catch(() => {});
    }
    if (c.framePacerHealedDocId && c.framePacerHealedDocId === c.documentId && c.deepMinimizeHealedVer === DEEP_MINIMIZE_VERSION) return;
    if (!c.lastGoodState && !deepMinimizeActive) return;
    c.framePacerHealInFlight = true;
    try {
      // NEVER OS-minimize or engage new_client_sync Deep-Minimize on any window that is
      // maximized, fullscreen, pre-game/login/captcha, woken by user, visible (docHidden===false),
      // or not ALREADY OS-minimized. Only heal Deep-Minimize inside already OS-minimized windows.
      let shouldEngageDeepMin = Boolean(
        deepMinimizeActive &&
        c.osWindowState === 'minimized' &&
        !c.userWokeAt &&
        !isPreGameClientState(c.lastGoodState) &&
        !(c.lastGoodState && c.lastGoodState.docHidden === false) &&
        !stoppedProfiles.has(c.profileId)
      );
      let osMinimizedOk = false;
      if (shouldEngageDeepMin) {
        try {
          const liveWin = await getLiveWindowBounds(c.targetId, c.windowId, 3500);
          if (liveWin.windowId !== null && liveWin.windowId !== undefined) {
            c.windowId = liveWin.windowId;
          }
          const liveState = String(liveWin.bounds?.windowState || '').toLowerCase();
          if (liveWin.bounds) {
            recordClientBoundsState(c, liveWin.bounds);
          }
          if (liveState === 'minimized') {
            osMinimizedOk = true;
            send('Emulation.setFocusEmulationEnabled', { enabled: false }, c.sessionId, 2000).catch(() => {});
          } else {
            // Window is NOT currently OS-minimized (normal / maximized / fullscreen) — NEVER yank it down!
            shouldEngageDeepMin = false;
            if (liveState === 'maximized' || liveState === 'fullscreen' || liveState === 'normal') {
              c.deepMinimized = false;
              c.userWokeAt = c.userWokeAt || Date.now();
              maybeDisarmDeepMinimizeIfNoneMinimized();
            }
          }
        } catch (_) {
          shouldEngageDeepMin = false;
        }
      }
      const res = await evaluate(c, `(async () => {
        ${DEEP_MINIMIZE_BOOTSTRAP_JS}
        const __deepEngaged = ${shouldEngageDeepMin ? 'true' : 'false'};
        if (!window.__pmFramePacerLeakFixedV3) {
          window.__pmFramePacerLeakFixed = true;
          window.__pmFramePacerLeakFixedV2 = true;
          window.__pmFramePacerLeakFixedV3 = true;
          try {
            const st1 = document.getElementById('pm-bg-anim-pause');
            if (st1 && !window.__pmZeroRender && !window.__pmDeepMinimized) st1.textContent = '';
            const st2 = document.getElementById('pelican-bg-anim-pause');
            if (st2 && !window.__pmZeroRender && !window.__pmDeepMinimized) st2.textContent = '';
          } catch (e) {}
          if (window.__tooltipRescueInterval && !window.__tooltipRescueIntervalThrottled) {
            window.__tooltipRescueIntervalThrottled = true;
            clearInterval(window.__tooltipRescueInterval);
            window.__tooltipRescueInterval = setInterval(() => {
              if (window.__pmZeroRender || window.__pmDeepMinimized) return;
              try {
                const ttEl = document.querySelector('.item-tooltip');
                if (ttEl && !document.querySelector(':hover')) {
                  const rootEl = document.getElementById('root') || document.body.firstElementChild;
                  if (rootEl) {
                    const fk = Object.keys(rootEl).find(k => k.startsWith('__reactContainer') || k.startsWith('__reactFiber'));
                    if (fk) {
                      let q = [rootEl[fk]], visited = 0;
                      while (q.length > 0 && visited < 1200) {
                        let node = q.shift();
                        visited++;
                        if (!node) continue;
                        if (node.type && (node.type.name === 'TooltipLayer' || node.type.name === 'Fx') && node.memoizedState) {
                          let s = node.memoizedState;
                          while (s) {
                            if (s.memoizedState && typeof s.memoizedState === 'object' && 'item' in s.memoizedState && s.queue && s.queue.dispatch) {
                              s.queue.dispatch(null);
                              break;
                            }
                            s = s.next;
                          }
                        }
                        if (node.child) q.push(node.child);
                        if (node.sibling) q.push(node.sibling);
                      }
                    }
                  }
                }
              } catch (_) {}
            }, 2500);
          }
          if (!window.__pmPointerWakeInstalled) {
            window.__pmPointerWakeInstalled = true;
            const onPtr = () => {
              window.__pmHovered = true;
              window.__pmLastPointerTs = Date.now();
              try {
                const st1 = document.getElementById('pm-bg-anim-pause');
                if (st1 && !window.__pmZeroRender && !window.__pmDeepMinimized) st1.textContent = '';
                const st2 = document.getElementById('pelican-bg-anim-pause');
                if (st2 && !window.__pmZeroRender && !window.__pmDeepMinimized) st2.textContent = '';
              } catch (e) {}
              if (typeof window.__pmSyncActiveState === 'function') {
                try { window.__pmSyncActiveState(); } catch (e) {}
              }
            };
            try {
              document.addEventListener('pointerenter', onPtr, { passive: true, capture: true });
              document.addEventListener('pointermove', onPtr, { passive: true, capture: true });
              document.addEventListener('pointerdown', onPtr, { passive: true, capture: true });
              document.addEventListener('mousedown', onPtr, { passive: true, capture: true });
            } catch (e) {}
          }
        }
        let deepApplied = Boolean(window.__pmDeepMinimized);
        if (__deepEngaged && !window.__pmDeepMinimized && typeof window.__pmDeepMinimize === 'function') {
          deepApplied = Boolean(window.__pmDeepMinimize(true, { source: 'new_client_sync' }));
        }
        return {
          healed: true,
          docId: String(performance.timeOrigin),
          deepVer: window.__pmDeepMinimizeVer || null,
          deepApplied,
          storageRepaired: Boolean(
            window.__pmStorageRepairedVer === (window.__pmDeepMinimizeVer || '') ||
            (window.__pmStorageDirtyAt && window.__pmStorageDirtyAt > (window.__pmLastHarvestedDirtyAt || 0))
          )
        };
      })()`, 5000, true);
      if (res && res.healed) {
        c.framePacerHealedDocId = res.docId || c.documentId || 'healed';
        if (!c.documentId && res.docId) {
          c.documentId = res.docId;
        }
        if (res.deepVer === DEEP_MINIMIZE_VERSION) {
          c.deepMinimizeHealedVer = DEEP_MINIMIZE_VERSION;
        }
        if (res.storageRepaired) {
          syncClientStorage(c, false, true).catch(() => {});
        }
        if (shouldEngageDeepMin && res.deepApplied && !stoppedProfiles.has(c.profileId)) {
          if (osMinimizedOk || c.osWindowState === 'minimized') {
            c.deepMinimized = true;
            c.osWindowState = 'minimized';
          }
        }
      }
    } catch (_) {
    } finally {
      c.framePacerHealInFlight = false;
    }
  }

  async function attach(profileId, targetId, skipIdentityProbe = false, browserContextId = null, fastRediscover = false) {
    if(stoppedProfiles.has(profileId))throw Error('PROFILE_STOPPED');
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }, undefined, 15000);
    try {
    const initScript = profileInitScript(profileId);
    const hookTimeout = isRealSession ? 8000 : 3500;
    await send('Page.enable', {}, sessionId, hookTimeout).catch(() => {});
    await configureSessionAssetCache(sessionId, { profileId });
    // Register profileInitScript BEFORE DEEP_MINIMIZE_BOOTSTRAP_JS so Storage.prototype mapper hooks always wrap first
    const addedInit = await send('Page.addScriptToEvaluateOnNewDocument', { source: initScript }, sessionId, hookTimeout).catch(() => null);
    const addedDeepInit = await send('Page.addScriptToEvaluateOnNewDocument', { source: DEEP_MINIMIZE_BOOTSTRAP_JS }, sessionId, hookTimeout).catch(() => null);
    let deepHealedVerOnAttach = null;
    if (!fastRediscover && !skipIdentityProbe) {
      try {
        const identity = await evaluate({ sessionId }, `(() => { if(!window.__pmProfileId)window.__pmProfileId=${JSON.stringify(profileId)}; try { window.sessionStorage && window.sessionStorage.setItem('__pmProfileId', window.__pmProfileId); } catch (_) {} return window.__pmProfileId; })()`, 4000);
        if (identity && identity !== profileId) throw Error('PROFILE_ID_CONFLICT');
        await evaluate({ sessionId }, initScript, 4000).catch(() => {});
        const deepVerRes = await evaluate({ sessionId }, `(() => { ${DEEP_MINIMIZE_BOOTSTRAP_JS} return window.__pmDeepMinimizeVer || null; })()`, 4000).catch(() => null);
        if (deepVerRes === DEEP_MINIMIZE_VERSION) deepHealedVerOnAttach = DEEP_MINIMIZE_VERSION;
      } catch (probeErr) {
        if (probeErr && probeErr.message === 'PROFILE_ID_CONFLICT') throw probeErr;
      }
    } else if (!fastRediscover) {
      evaluate({ sessionId }, initScript, 4000).catch(() => {});
      evaluate({ sessionId }, DEEP_MINIMIZE_BOOTSTRAP_JS, 4000).catch(() => {});
    }
    if(stoppedProfiles.has(profileId))throw Error('PROFILE_STOPPED');
    const initScriptId = (addedInit && addedInit.identifier) ? addedInit.identifier : null;
    const deepMinimizeInitScriptId = (addedDeepInit && addedDeepInit.identifier) ? addedDeepInit.identifier : null;
    const knownDirect = Boolean(browserContextId && knownDirectContexts.get(targetId) === browserContextId);
    const c = { profileId, targetId, sessionId, browserContextId: browserContextId || null, isDirectContext: knownDirect, proxyServerUrl: null, proxyReloadFailStreak: 0, consecutiveDomProbeNulls: 0, consecutiveRendererHungTicks: 0, createdAt: Date.now(), generation:0,documentId:null,attempts:0,injectionInFlight:null,injectionInFlightPromise:null,retryTimer:null,crashReloadCount:0,lastCrashReloadAt:0,crashReloadInFlight:false,stateFailCount:0,firstStateFailAt:0,lastStorageSyncAt:0,initScriptId,initScriptIds:initScriptId?[initScriptId]:[],deepMinimizeInitScriptId,liveStateEvalPromise:null,rawStateEvalPromise:null,inFlightEvals:new Map(),lastGoodState:null,lastGoodStateAt:0,liveStateCacheBustedAt:0,lastPortraitKey:'',lastPortraitDataUrl:'',windowId:null,initialHealthChecked:!fastRediscover,evalInFlightCount:0,evalWaiters:[],evalTimeouts:0,evalCooldownUntil:0,probeFailCount:0,deepMinimized:false,osWindowState:'normal',lastNonMinimizedState:'normal',userWokeAt:0,deepMinimizeHealedVer:deepHealedVerOnAttach };
    clients.set(profileId, c);
    knownTargets.set(profileId,targetId);saveKnownTargets();
    if (browserContextId && !knownDirect) {
      knownProxyContexts.set(targetId, browserContextId);
      saveKnownProxyContexts();
    }
    diagnostic(c,'document-pending');
    return c;
    } catch(e) {await send('Target.detachFromTarget',{sessionId}, undefined, 3000).catch(()=>{});throw e;}
  }

  let lastLevelDbExtractAt = 0;
  async function migrateProfileStorageFromDefaultContext(profileId) {
    if (!storageDir || !profileId) return;
    const existing = loadProfileStorage(profileId);
    const authKey = `pelican_${profileId}__auth_cfg`;
    let hasFullAuth = false;
    if (existing && typeof existing[authKey] === 'string') {
      try {
        const parsed = JSON.parse(existing[authKey]);
        if (parsed && parsed.username && parsed.password) hasFullAuth = true;
      } catch (_) {}
    }
    if (hasFullAuth) return;
    if (!isRealSession || Date.now() - lastLevelDbExtractAt > 60000) {
      lastLevelDbExtractAt = Date.now();
      try {
        const levelDbDir = path.join(userDataDir, 'Default', 'Local Storage', 'leveldb');
        const diskHarvest = extractPelicanStorageFromLevelDb(levelDbDir);
        if (diskHarvest && diskHarvest.byProfile) {
          for (const [pid, map] of Object.entries(diskHarvest.byProfile)) {
            saveProfileStorage(pid, map, { fillMissingOnly: true });
          }
        }
      } catch (_) {}
    }
    const donor = Array.from(clients.values()).find(x => !x.browserContextId && x.sessionId);
    if (!donor) return;
    try {
      const prefix = `pelican_${profileId}__`;
      const entries = await evaluate(donor, `(() => {
        const out = {};
        if (!window.localStorage) return out;
        const pfx = ${JSON.stringify(prefix)};
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && k.startsWith(pfx) && typeof window.localStorage[k] === 'string') out[k] = window.localStorage[k];
        }
        return out;
      })()`, 3000);
      if (entries && typeof entries === 'object' && Object.keys(entries).length > 0) {
        saveProfileStorage(profileId, entries, { fillMissingOnly: true });
      }
    } catch (_) {}
  }

  async function getCustomBrowserContexts() {
    try {
      const r = await send('Target.getBrowserContexts', {}, undefined, 6000);
      return new Set(Array.isArray(r?.browserContextIds) ? r.browserContextIds : []);
    } catch (_) {
      return null;
    }
  }

  // After a Manager restart the browser windows are still there: find them again by __pmProfileId
  function rediscover() {
    if (!rediscovering) rediscovering = rediscoverOnce().finally(() => { rediscovering = null; });
    return rediscovering;
  }
  async function rediscoverOnce() {
    if (!(await browserAlive())) throw Error('CDP not available');
    await connect();
    const { targetInfos } = await send('Target.getTargets', {}, undefined, isRealSession ? 15000 : 30000);
    const customContexts = await getCustomBrowserContexts();
    const surviving=new Set(targetInfos.map(t=>t.targetId));
    let proxyCtxPruned = false;
    for (const tid of Array.from(knownProxyContexts.keys())) {
      if (!surviving.has(tid)) { knownProxyContexts.delete(tid); proxyCtxPruned = true; }
    }
    if (proxyCtxPruned) saveKnownProxyContexts();
    let directCtxPruned = false;
    for (const tid of Array.from(knownDirectContexts.keys())) {
      if (!surviving.has(tid)) { knownDirectContexts.delete(tid); directCtxPruned = true; }
    }
    if (directCtxPruned) saveKnownDirectContexts();
    for(const c of Array.from(clients.values())){
      if(customContexts && customContexts.size > 0 && c.browserContextId && !customContexts.has(c.browserContextId) && knownProxyContexts.get(c.targetId) !== c.browserContextId) {
        c.browserContextId = null;
      }
      if(!surviving.has(c.targetId)){diagnostic(c,'closed');knownTargets.delete(c.profileId);saveKnownTargets();drop(c);}
    }
    const allProfiles = loadProfiles() || [];
    if (isRealSession && allProfiles.length > 0) {
      const validPids = new Set(allProfiles.map(p => p.id));
      let pruned = false;
      for (const k of Array.from(knownTargets.keys())) {
        if (!validPids.has(k)) { knownTargets.delete(k); pruned = true; }
      }
      if (pruned) saveKnownTargets();
    }
    const unattachedPages = targetInfos.filter(x => x.type === 'page' && isGameUrl(x.url) && !Array.from(clients.values()).some(c => c.targetId === x.targetId));
    const newlyAttached = [];
    const knownPages = [];
    const unknownPages = [];
    for (const t of unattachedPages) {
      const knownMatch = allProfiles.find(p => !clients.has(p.id) && knownTargets.get(p.id) === t.targetId);
      if (knownMatch) knownPages.push({ t, knownMatch });
      else unknownPages.push(t);
    }
    if (knownPages.length > 0) {
      if (screenProxy && screenProxy.isEnabled() && typeof screenProxy.acquireLeasesForProfiles === 'function') {
        await screenProxy.acquireLeasesForProfiles(knownPages.map(x => x.knownMatch.id)).catch(() => {});
      }
      // Attach in bounded batches of 6 so 30 open Chrome/Edge windows never flood CDP simultaneously
      let kIdx = 0;
      const attachKnownWorker = async () => {
        while (kIdx < knownPages.length) {
          const item = knownPages[kIdx++];
          if (!item) continue;
          const { t, knownMatch } = item;
          try {
            if (stoppedProfiles.has(knownMatch.id)) stoppedProfiles.delete(knownMatch.id);
            const isCustomCtx = isKnownProxyTargetContext(t, customContexts);
            let proxyHydratePromise = null;
            if (screenProxy && (screenProxy.isEnabled() || isCustomCtx)) {
              if (typeof screenProxy.ensureProfileTunnel === 'function') {
                proxyHydratePromise = screenProxy.ensureProfileTunnel(knownMatch.id, knownMatch.debugPort).catch(() => null);
              } else if (screenProxy.isEnabled()) {
                proxyHydratePromise = screenProxy.acquireForProfile(knownMatch.id, { debugPort: knownMatch.debugPort }).catch(() => null);
              }
            }
            const c = await attach(knownMatch.id, t.targetId, true, isCustomCtx ? t.browserContextId : null, true);
            if (proxyHydratePromise && isCustomCtx && !isDirectContextClient(c)) {
              proxyHydratePromise.then(res => {
                const url = res && (res.proxyServerUrl || res.proxyUrl || (res.port ? `http://127.0.0.1:${res.port}` : null));
                if (url && clients.get(knownMatch.id) === c && c.browserContextId && !isDirectContextClient(c) && !c.proxyServerUrl) {
                  c.proxyServerUrl = url;
                }
              }).catch(() => {});
            }
            startProxy(c, knownMatch.debugPort);
            newlyAttached.push({ c, fast: true });
          } catch (_) {}
        }
      };
      const knownConcurrency = Math.min(6, knownPages.length);
      await Promise.all(Array.from({ length: knownConcurrency }, () => attachKnownWorker()));
    }
    const hasUnclaimedProfile = allProfiles.some(p => !clients.has(p.id));
    if (hasUnclaimedProfile && unknownPages.length > 0) {
      let uIdx = 0;
      const probeUnknownWorker = async () => {
        while (uIdx < unknownPages.length) {
          const t = unknownPages[uIdx++];
          if (!t) continue;
          try {
            const knownMatch = null;
            let identified = null;
            let probeFailed = false;
            let pid = null, charName = null, sessionUserId = null, authUser = null, bodyText = '';
            if (!identified) {
              const { sessionId } = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true }, undefined, isRealSession ? 5000 : 10000);
              try {
                const r = await send('Runtime.evaluate', {
                  expression: `(() => {
                    let sUser = null;
                    let lsPid = null;
                    let lsAuthUser = null;
                    try {
                      const tok = typeof sessionStorage !== 'undefined' && sessionStorage.getItem ? sessionStorage.getItem('aetheria.session') : null;
                      if (tok && tok.split('.').length >= 2) {
                        const p = JSON.parse(atob(tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
                        if (p && typeof p.userId === 'string') sUser = p.userId.trim();
                      }
                    } catch (_) {}
                    try {
                      if (typeof localStorage !== 'undefined') {
                        const foundPids = new Set();
                        for (let i = 0; i < localStorage.length; i++) {
                          const k = localStorage.key(i);
                          if (!k) continue;
                          const m = k.match(/^pelican_((?:profile|af)_[a-zA-Z0-9_]+)__/);
                          if (m && m[1]) {
                            foundPids.add(m[1]);
                            if (!lsAuthUser && k.endsWith('__auth_cfg')) {
                              try {
                                const parsed = JSON.parse(localStorage.getItem(k) || '{}');
                                if (parsed && typeof parsed.username === 'string' && parsed.username.trim()) lsAuthUser = parsed.username.trim();
                              } catch (_) {}
                            }
                            if (!lsAuthUser && k.indexOf('__nc__nightcamp.online.acct:') !== -1) {
                              try {
                                const parsed = JSON.parse(localStorage.getItem(k) || '{}');
                                const u = parsed && (parsed.email || parsed.username || parsed.userId);
                                if (typeof u === 'string' && u.trim()) lsAuthUser = u.trim();
                              } catch (_) {}
                            }
                          }
                        }
                        if (foundPids.size === 1) lsPid = Array.from(foundPids)[0];
                      }
                    } catch (_) {}
                    let liveChar = null;
                    try {
                      if (typeof window.__getClientLiveState === 'function') {
                        const ls = window.__getClientLiveState({ compact: true });
                        if (ls && typeof ls.charName === 'string' && ls.charName.trim()) liveChar = ls.charName.trim();
                      }
                    } catch (_) {}
                    if (!liveChar) {
                      try {
                        liveChar = (window.NC && window.NC.game && window.NC.game.player && window.NC.game.player.name)
                          || (typeof window.getLiveCharacterData === 'function' && window.getLiveCharacterData() && window.getLiveCharacterData().name)
                          || window.__charName
                          || null;
                      } catch (_) {}
                    }
                    return {
                      pid: window.__pmProfileId || (typeof sessionStorage !== 'undefined' && sessionStorage.getItem && sessionStorage.getItem('__pmProfileId')) || lsPid || null,
                      charName: liveChar,
                      sessionUserId: sUser,
                      authUser: (window.__authConfig && typeof window.__authConfig.username === 'string' && window.__authConfig.username.trim()) || lsAuthUser || null,
                      bodyText: (typeof document !== 'undefined' && document.body && typeof document.body.innerText === 'string') ? document.body.innerText.slice(0, 1500) : ''
                    };
                  })()`,
                  returnByValue: true
                }, sessionId, isRealSession ? 3500 : 6000);
                if(r.exceptionDetails)throw Error('PROFILE_PROBE_FAILED');
                crashedTargetFailCount.delete(t.targetId);
                const val = r && r.result && r.result.value;
                if (val && typeof val === 'object') {
                  pid = val.pid || null;
                  charName = val.charName || null;
                  sessionUserId = val.sessionUserId || null;
                  authUser = val.authUser || null;
                  bodyText = String(val.bodyText || '');
                } else if (typeof val === 'string') {
                  pid = val;
                }
              } catch (_) {
                probeFailed = true;
              } finally {
                await send('Target.detachFromTarget', { sessionId }).catch(() => {});
              }
              if (pid && clients.has(pid)) {
                continue;
              }
              identified = pid || allProfiles.find(p => !clients.has(p.id) && knownTargets.get(p.id) === t.targetId)?.id || null;
            }
            if (!identified) {
              const unclaimed = allProfiles.filter(p => !clients.has(p.id) && (!knownTargets.get(p.id) || !surviving.has(knownTargets.get(p.id))));
              const effectiveUser = String(sessionUserId || authUser || '').trim().toLowerCase();
              if (effectiveUser) {
                const allByUser = allProfiles.filter(p => String(p.account || '').trim().toLowerCase() === effectiveUser);
                const byUser = unclaimed.filter(p => String(p.account || '').trim().toLowerCase() === effectiveUser);
                if (byUser.length === 1) {
                  identified = byUser[0].id;
                } else if (allByUser.length > 0) {
                  continue;
                }
              }
              if (!identified && (charName || bodyText)) {
                const tokens = new Set(bodyText.split(/[\r\n\s·•]+/).filter(Boolean));
                const matchesChar = p => {
                  const cn = String(p.lastCharName || '').trim();
                  if (!cn) return false;
                  return charName === cn || tokens.has(cn) || bodyText.includes(cn) || bodyText.includes('เข้าเกมด้วย ' + cn);
                };
                const allByChar = allProfiles.filter(matchesChar);
                const byChar = unclaimed.filter(matchesChar);
                if (byChar.length === 1) {
                  identified = byChar[0].id;
                } else if (allByChar.length > 0) {
                  continue;
                }
              }
              if (!identified && allProfiles.length <= 1 && unattachedPages.length === 1 && unclaimed.length === 1) {
                identified = unclaimed[0].id;
              }
            }
            if (identified && stoppedProfiles.has(identified) && (knownMatch || sessionUserId || charName || pid)) {
              stoppedProfiles.delete(identified);
            }
            const profile = identified && !stoppedProfiles.has(identified) && allProfiles.find(p => p.id === identified);
            const isCustomCtx = isKnownProxyTargetContext(t, customContexts);
            if (profile && !clients.has(profile.id)) {
              let pRes = null;
              let pTask = null;
              if (screenProxy && (screenProxy.isEnabled() || isCustomCtx)) {
                pTask = screenProxy.isEnabled()
                  ? screenProxy.acquireForProfile(profile.id, { debugPort: profile.debugPort }).catch(() => null)
                  : (typeof screenProxy.ensureProfileTunnel === 'function' ? screenProxy.ensureProfileTunnel(profile.id, profile.debugPort).catch(() => null) : Promise.resolve(null));
                if (!knownMatch) pRes = await pTask;
              }
              const c = await attach(profile.id, t.targetId, Boolean(knownMatch || probeFailed), isCustomCtx ? t.browserContextId : null, Boolean(knownMatch));
              if (isCustomCtx && !isDirectContextClient(c)) {
                const pUrl = pRes && (pRes.proxyServerUrl || pRes.proxyUrl || (pRes.port ? `http://127.0.0.1:${pRes.port}` : null));
                if (pUrl) {
                  c.proxyServerUrl = pUrl;
                } else if (pTask) {
                  pTask.then(res => {
                    const url = res && (res.proxyServerUrl || res.proxyUrl || (res.port ? `http://127.0.0.1:${res.port}` : null));
                    if (url && clients.get(profile.id) === c && c.browserContextId && !isDirectContextClient(c) && !c.proxyServerUrl) {
                      c.proxyServerUrl = url;
                    }
                  }).catch(() => {});
                }
              }
              startProxy(c, profile.debugPort);
              newlyAttached.push({ c, fast: Boolean(knownMatch) });
            }
          } catch (e) {}
        }
      };
      const unknownConcurrency = Math.min(5, unknownPages.length);
      await Promise.all(Array.from({ length: unknownConcurrency }, () => probeUnknownWorker()));
    }
    lastRediscoverSuccessAt = Date.now();
    // Phase 2: initialize session hooks & bot health in small batches AFTER all proxy ports are open
    const toCheck = [];
    for (const item of newlyAttached) {
      toCheck.push(item);
    }
    for (const c of clients.values()) {
      if (newlyAttached.some(x => x.c === c)) continue;
      const diag = diagnostics.get(c.profileId);
      if (!isRealSession || !diag || diag.state !== 'ready') {
        toCheck.push({ c, fast: false });
      }
    }
    if (toCheck.length > 0) {
      if (!isRealSession) {
        let idx = 0;
        const worker = async () => {
          while (idx < toCheck.length) {
            const cur = toCheck[idx++];
            if (!cur || !cur.c || clients.get(cur.c.profileId) !== cur.c) continue;
            try {
              if (cur.fast) {
                await Promise.all([
                  send('Page.enable', {}, cur.c.sessionId, 2500).catch(() => {}),
                  configureSessionAssetCache(cur.c.sessionId, { profileId: cur.c.profileId })
                ]);
              }
              await injectBot(cur.c).catch(() => {});
            } finally {
              cur.c.initialHealthChecked = true;
            }
          }
        };
        const concurrency = Math.min(3, toCheck.length);
        Promise.all(Array.from({ length: concurrency }, () => worker())).catch(() => {});
      } else if (!phase2Running) {
        phase2Running = true;
        (async () => {
          const needsInject = [];
          const slowTabs = [];
          const readyTabs = [];
          try {
            // Step 2A: Fast health sweep across all tabs BEFORE any 1.5 MB bot injection runs
            let idx = 0;
            const healthWorker = async () => {
              while (idx < toCheck.length) {
                const cur = toCheck[idx++];
                if (!cur || !cur.c || clients.get(cur.c.profileId) !== cur.c || stoppedProfiles.has(cur.c.profileId)) continue;
                try {
                  const h = await health(cur.c, 6000);
                  if (h && h.profileId && h.profileId !== cur.c.profileId) {
                    if (knownTargets.get(cur.c.profileId) === cur.c.targetId) {
                      knownTargets.delete(cur.c.profileId);
                      saveKnownTargets();
                    }
                    drop(cur.c);
                    continue;
                  }
                  if (h && h.profileId === cur.c.profileId && h.version && h.liveHook && classify(cur.c, h)) {
                    cur.c.initialHealthChecked = true;
                    readyTabs.push(cur.c);
                  } else {
                    needsInject.push(cur.c);
                  }
                } catch (_) {
                  slowTabs.push(cur.c);
                }
              }
            };
            const sweepConcurrency = Math.min(8, toCheck.length);
            await Promise.all(Array.from({ length: sweepConcurrency }, () => healthWorker()));

            // Step 2B: Sequential heavy bot injection (1 tab at a time), responsive tabs first then slow tabs
            for (const c of needsInject.concat(slowTabs)) {
              if (!c || clients.get(c.profileId) !== c || stoppedProfiles.has(c.profileId)) continue;
              try {
                await injectBot(c).catch(() => {});
              } finally {
                c.initialHealthChecked = true;
              }
              await new Promise(r => setTimeout(r, 250));
            }

            // Step 2C: Gently ensure Page.enable + initScriptId + latest beta_client.js on ready tabs one at a time in background
            for (const c of readyTabs) {
              if (!c || clients.get(c.profileId) !== c || stoppedProfiles.has(c.profileId)) continue;
              if (!c.initScriptId) {
                await ensureSessionHooks(c.sessionId, c.profileId, c).catch(() => {});
              }
              await injectBetaClientIntoClient(c).catch(() => {});
              await new Promise(r => setTimeout(r, 250));
            }
          } finally {
            for (const cur of toCheck) {
              if (cur && cur.c) cur.c.initialHealthChecked = true;
            }
            phase2Running = false;
          }
        })().catch(() => { phase2Running = false; });
      }
    }
  }

  let phase2Running = false;

  // ---------- per-profile HTTP API (same as the Electron loader's) ----------
  const MAX_CONCURRENT_CDP_EVALS = 24;
  const MAX_LOW_CDP_EVALS = 10;
  let activeCdpEvals = 0;
  let activeLowCdpEvals = 0;
  const cdpEvalWaiters = [];

  function insertWaiterByPriority(queue, entry) {
    if (entry.priority === 'high') {
      let idx = 0;
      while (idx < queue.length && queue[idx].priority === 'high') idx++;
      queue.splice(idx, 0, entry);
    } else if (entry.priority === 'normal') {
      let idx = 0;
      while (idx < queue.length && queue[idx].priority !== 'low') idx++;
      queue.splice(idx, 0, entry);
    } else {
      queue.push(entry);
    }
  }

  function normalizeEvalOpts(opts, defaultPriority = 'normal') {
    if (opts && typeof opts === 'object') {
      const priority = (opts.priority === 'high' || opts.priority === 'normal' || opts.priority === 'low')
        ? opts.priority
        : defaultPriority;
      return {
        priority,
        bypassCooldown: opts.bypassCooldown !== undefined ? Boolean(opts.bypassCooldown) : (priority === 'high'),
        isInternal: Boolean(opts.isInternal)
      };
    }
    if (opts === true) {
      return { priority: 'high', bypassCooldown: true, isInternal: false };
    }
    if (opts === false) {
      return { priority: defaultPriority, bypassCooldown: false, isInternal: false };
    }
    return { priority: defaultPriority, bypassCooldown: false, isInternal: false };
  }

  function acquireCdpEvalSlot(timeoutMs = 10000, priority = 'normal') {
    if (!isRealSession) return Promise.resolve(() => {});
    const prio = (priority === 'high' || priority === 'low') ? priority : 'normal';
    const canGrantNow = () => activeCdpEvals < MAX_CONCURRENT_CDP_EVALS && (prio !== 'low' || activeLowCdpEvals < MAX_LOW_CDP_EVALS);
    return new Promise((resolve, reject) => {
      let waiterEntry = null;
      let queueTimer = null;
      const grant = () => {
        if (queueTimer) { clearTimeout(queueTimer); queueTimer = null; }
        activeCdpEvals++;
        if (prio === 'low') activeLowCdpEvals++;
        let released = false;
        const holdLimit = Math.min(Math.max((Number(timeoutMs) || 10000) + 1000, 6000), 28000);
        let safetyTimer = setTimeout(() => release(), holdLimit);
        safetyTimer.unref?.();
        function release() {
          if (released) return;
          released = true;
          clearTimeout(safetyTimer);
          activeCdpEvals = Math.max(0, activeCdpEvals - 1);
          if (prio === 'low') activeLowCdpEvals = Math.max(0, activeLowCdpEvals - 1);
          for (let i = 0; i < cdpEvalWaiters.length && activeCdpEvals < MAX_CONCURRENT_CDP_EVALS; ) {
            const next = cdpEvalWaiters[i];
            if (!next || next.cancelled) {
              cdpEvalWaiters.splice(i, 1);
              continue;
            }
            if (next.priority === 'low' && activeLowCdpEvals >= MAX_LOW_CDP_EVALS) {
              i++;
              continue;
            }
            cdpEvalWaiters.splice(i, 1);
            next.grant();
          }
        }
        resolve(release);
      };
      if (canGrantNow()) {
        grant();
      } else {
        waiterEntry = { grant, cancelled: false, priority: prio };
        insertWaiterByPriority(cdpEvalWaiters, waiterEntry);
        const maxQueueWait = Math.min(Math.max(Number(timeoutMs) || 8000, 3000), 8000);
        queueTimer = setTimeout(() => {
          queueTimer = null;
          if (waiterEntry && !waiterEntry.cancelled) {
            waiterEntry.cancelled = true;
            const idx = cdpEvalWaiters.indexOf(waiterEntry);
            if (idx !== -1) cdpEvalWaiters.splice(idx, 1);
            reject(new Error('CDP eval queue busy'));
          }
        }, maxQueueWait);
        queueTimer.unref?.();
      }
    });
  }

  function acquireClientEvalLock(c, timeoutMs = 10000, priority = 'normal') {
    if (!isRealSession || !c || !c.profileId) return Promise.resolve(() => {});
    const prio = (priority === 'high' || priority === 'low') ? priority : 'normal';
    if (!c.evalWaiters) c.evalWaiters = [];
    if (prio !== 'high' && (c.evalInFlightCount || 0) >= 1 && c.evalWaiters.length >= 10) {
      return Promise.reject(new Error('CDP client busy'));
    }
    return new Promise((resolve, reject) => {
      let waiterEntry = null;
      let waitTimer = null;
      const grant = () => {
        if (waitTimer) { clearTimeout(waitTimer); waitTimer = null; }
        c.evalInFlightCount = (c.evalInFlightCount || 0) + 1;
        let released = false;
        function release() {
          if (released) return;
          released = true;
          c.evalInFlightCount = Math.max(0, (c.evalInFlightCount || 1) - 1);
          while (c.evalWaiters && c.evalWaiters.length > 0 && c.evalInFlightCount < 1) {
            const next = c.evalWaiters.shift();
            if (next && !next.cancelled) {
              next.grant();
              break;
            }
          }
        }
        resolve(release);
      };
      if ((c.evalInFlightCount || 0) < 1) {
        grant();
      } else {
        waiterEntry = { grant, cancelled: false, priority: prio };
        insertWaiterByPriority(c.evalWaiters, waiterEntry);
        const maxWait = Math.min(Math.max(Number(timeoutMs) || 8000, 3000), 8000);
        waitTimer = setTimeout(() => {
          waitTimer = null;
          if (waiterEntry && !waiterEntry.cancelled) {
            waiterEntry.cancelled = true;
            const idx = c.evalWaiters.indexOf(waiterEntry);
            if (idx !== -1) c.evalWaiters.splice(idx, 1);
            reject(new Error('CDP client queue timeout'));
          }
        }, maxWait);
        waitTimer.unref?.();
      }
    });
  }

  function isNightcampLiveStateProbeCode(code) {
    return typeof code === 'string' && code.includes('__getClientLiveState') && code.includes('grossZenyGained');
  }

  function isLiveStateProbeCode(code) {
    if (typeof code !== 'string' || !code.includes('__getClientLiveState')) return false;
    return code.includes('grossZenyGained') || code.trim() === "typeof window.__getClientLiveState === 'function' ? window.__getClientLiveState() : null";
  }

  function isLiveStateCacheFresh(c, ttlMs, now = Date.now()) {
    if (!c || !c.lastGoodState || !c.lastGoodStateAt) return false;
    if (c.liveStateCacheBustedAt && c.liveStateCacheBustedAt >= c.lastGoodStateAt) return false;
    return (now - c.lastGoodStateAt) < ttlMs;
  }

  function buildFallbackStateResult(c, now = Date.now(), maxAgeMs = 300000) {
    if (!c || !c.lastGoodState || !c.lastGoodStateAt) return null;
    const staleMs = Math.max(0, now - c.lastGoodStateAt);
    if (staleMs >= maxAgeMs) return null;
    return Object.assign({}, c.lastGoodState, { _cachedFallback: true, _staleMs: staleMs });
  }

  function mergeCachedPortraitIntoState(c, st) {
    if (!c || !st || typeof st !== 'object') return st;
    if (typeof st.portrait === 'string' && st.portrait.length > 50) {
      c.lastPortraitDataUrl = st.portrait;
      if (typeof st.portraitKey === 'string' && st.portraitKey) {
        c.lastPortraitKey = st.portraitKey;
      }
    } else if (st.portraitUnchanged && c.lastPortraitDataUrl) {
      if (!st.portraitKey || !c.lastPortraitKey || st.portraitKey === c.lastPortraitKey) {
        st.portrait = c.lastPortraitDataUrl;
      }
    }
    return st;
  }

  async function runSingleClientEval(c, code, timeoutMs, evalOpts = false) {
    const norm = normalizeEvalOpts(evalOpts, 'normal');
    if (!norm.isInternal && norm.priority === 'low' && !norm.bypassCooldown && isRealSession && c && c.evalCooldownUntil && Date.now() < c.evalCooldownUntil) {
      throw new Error('Client in timeout cooldown');
    }
    if (!norm.isInternal && isRealSession && c && c.profileId && norm.priority !== 'high' && (c.evalInFlightCount || 0) >= 1 && c.evalWaiters && c.evalWaiters.length >= 10) {
      throw new Error('CDP client busy');
    }
    // Acquire global CDP slot BEFORE per-client lock so parked low-priority background polls (#11-30)
    // NEVER hold per-client locks that block priority:'high' minimize/button/OTP commands!
    const releaseGlobal = norm.isInternal ? () => {} : await acquireCdpEvalSlot(timeoutMs, norm.priority);
    let releaseClient = null;
    try {
      releaseClient = norm.isInternal ? () => {} : await acquireClientEvalLock(c, timeoutMs, norm.priority);
      const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }, c.sessionId, timeoutMs);
      if (isRealSession && c && c.profileId) {
        c.evalTimeouts = 0;
        c.evalCooldownUntil = 0;
        c.probeFailCount = 0;
      }
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text || 'Script failed');
      return r.result ? r.result.value : undefined;
    } catch (err) {
      if (!norm.isInternal && isRealSession && c && c.profileId && /CDP timeout:\s*Runtime\.evaluate/i.test(String(err && err.message || err))) {
        c.evalTimeouts = (c.evalTimeouts || 0) + 1;
        c.evalCooldownUntil = Date.now() + Math.min(8000, 2500 * c.evalTimeouts);
      }
      throw err;
    } finally {
      if (releaseClient) releaseClient();
      releaseGlobal();
    }
  }

  async function evaluate(c, code, timeoutMs = 20000, evalOpts = false) {
    const isProbe = isLiveStateProbeCode(code);
    const norm = normalizeEvalOpts(evalOpts, isProbe ? 'low' : 'normal');
    const reqMs = Number(timeoutMs) || 10000;
    const effectiveTimeout = isRealSession
      ? (norm.isInternal || norm.priority === 'high' || reqMs > 12000
          ? Math.min(Math.max(reqMs, 4000), 300000)
          : Math.min(reqMs, code && code.length > 20000 ? 25000 : 12000))
      : timeoutMs;
    if (isRealSession && !norm.isInternal && norm.priority !== 'high' && c && c.inFlightEvals && typeof code === 'string' && code.length < 4096) {
      const existing = c.inFlightEvals.get(code);
      if (existing) return existing;
      const p = runSingleClientEval(c, code, effectiveTimeout, norm).finally(() => {
        c.inFlightEvals.delete(code);
      });
      c.inFlightEvals.set(code, p);
      return p;
    }
    return runSingleClientEval(c, code, effectiveTimeout, norm);
  }
  // ---------- per-client Outlook (@outlook.com) account signup & 6-digit OTP extraction ----------
  function ensureOutlookFlowState(c) {
    if (!c.outlookFlow) {
      c.outlookFlow = {
        targetId: null,
        sessionId: null,
        username: '',
        password: '',
        firstName: 'Kittipong',
        lastName: 'Suwanrat',
        birthDay: 15,
        birthMonth: 6,
        birthYear: 1998,
        state: 'idle',
        message: '',
        otpCode: '',
        otpPollCount: 0,
        blockRetryCount: 0,
        inMainTab: false,
        usedOtpCodes: new Set(),
        readyUsers: new Set(),
        initialActivated: false,
        activatedForCaptcha: false,
        stepInFlight: false
      };
    }
    return c.outlookFlow;
  }

  async function cdpMouseClick(sessionId, x, y, w = 24, h = 16) {
    const baseW = Math.max(8, Number(w) || 24);
    const baseH = Math.max(8, Number(h) || 16);
    const jitterX = Math.round((Math.random() - 0.5) * Math.min(18, baseW * 0.25));
    const jitterY = Math.round((Math.random() - 0.5) * Math.min(10, baseH * 0.25));
    const px = Math.round((Number(x) || 0) + jitterX);
    const py = Math.round((Number(y) || 0) + jitterY);
    if (px <= 0 || py <= 0) return false;
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: px,
      y: py,
      button: 'none'
    }, sessionId, 3000).catch(() => {});
    await new Promise(r => setTimeout(r, 50));
    await send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x: px,
      y: py,
      button: 'left',
      clickCount: 1
    }, sessionId, 3000).catch(() => {});
    await new Promise(r => setTimeout(r, 45));
    await send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x: px,
      y: py,
      button: 'left',
      clickCount: 1
    }, sessionId, 3000).catch(() => {});
    return true;
  }

  async function cdpScrollAndGetRect(sessionId, selector) {
    const res = await send('Runtime.evaluate', {
      expression: `(() => {
        const qa = s => Array.from(document.querySelectorAll(s));
        const isVis = el => {
          if (!el || el.hidden || el.disabled) return false;
          const st = window.getComputedStyle(el);
          if (!st || st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
          const r = el.getBoundingClientRect();
          return r.width > 4 && r.height > 4;
        };
        const el = qa(${JSON.stringify(selector)}).find(isVis);
        if (!el) return null;
        let r = el.getBoundingClientRect();
        if (r.top < 16 || r.bottom > (window.innerHeight - 16)) {
          try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch (_) {}
          r = el.getBoundingClientRect();
        }
        return {
          x: Math.round(r.left + r.width / 2),
          y: Math.round(r.top + r.height / 2),
          w: Math.round(r.width),
          h: Math.round(r.height),
          valLen: String(el.value || '').length
        };
      })()`,
      returnByValue: true
    }, sessionId, 4000).catch(() => null);
    return res?.result?.value || null;
  }

  async function cdpClickSelector(sessionId, selector) {
    const rect = await cdpScrollAndGetRect(sessionId, selector);
    if (!rect || rect.x <= 0 || rect.y <= 0) return false;
    await new Promise(r => setTimeout(r, 80));
    return await cdpMouseClick(sessionId, rect.x, rect.y, rect.w, rect.h);
  }

  async function cdpTypeIntoSelector(sessionId, selector, text) {
    const rect = await cdpScrollAndGetRect(sessionId, selector);
    if (!rect || rect.x <= 0 || rect.y <= 0) return false;
    await cdpMouseClick(sessionId, rect.x, rect.y, rect.w, rect.h);
    await new Promise(r => setTimeout(r, 80));
    // Ensure the actual <input> holds focus and select any existing text inside it
    const focusInfo = await send('Runtime.evaluate', {
      expression: `(() => {
        const qa = s => Array.from(document.querySelectorAll(s));
        const isVis = el => {
          if (!el || el.hidden || el.disabled) return false;
          const st = window.getComputedStyle(el);
          if (!st || st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
          const r = el.getBoundingClientRect();
          return r.width > 4 && r.height > 4;
        };
        const el = qa(${JSON.stringify(selector)}).find(isVis);
        if (!el) return { valLen: 0 };
        if (document.activeElement !== el) {
          try { el.focus(); } catch (_) {}
        }
        const len = String(el.value || '').length;
        if (len > 0) {
          try {
            if (typeof el.select === 'function') el.select();
            else if (typeof el.setSelectionRange === 'function') el.setSelectionRange(0, len);
          } catch (_) {}
        }
        return { valLen: len };
      })()`,
      returnByValue: true
    }, sessionId, 2500).catch(() => null);
    await new Promise(r => setTimeout(r, 50));

    if ((Number(focusInfo?.result?.value?.valLen ?? rect.valLen) || 0) > 0) {
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', windowsVirtualKeyCode: 8, nativeVirtualKeyCode: 8, key: 'Backspace', code: 'Backspace' }, sessionId, 2000).catch(() => {});
      await send('Input.dispatchKeyEvent', { type: 'keyUp', windowsVirtualKeyCode: 8, nativeVirtualKeyCode: 8, key: 'Backspace', code: 'Backspace' }, sessionId, 2000).catch(() => {});
      await new Promise(r => setTimeout(r, 55));
    }

    const str = String(text || '');
    for (const ch of str) {
      let vk = ch.toUpperCase().charCodeAt(0) || 65;
      let code = 'KeyA';
      if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
        vk = ch.toUpperCase().charCodeAt(0);
        code = 'Key' + ch.toUpperCase();
      } else if (ch >= '0' && ch <= '9') {
        vk = ch.charCodeAt(0);
        code = 'Digit' + ch;
      } else if (ch === '_' || ch === '-') {
        vk = 189;
        code = 'Minus';
      } else if (ch === '.') {
        vk = 190;
        code = 'Period';
      } else if (ch === '!') {
        vk = 49;
        code = 'Digit1';
      } else if (ch === '@') {
        vk = 50;
        code = 'Digit2';
      } else if (ch === '#') {
        vk = 51;
        code = 'Digit3';
      } else if (ch === '$') {
        vk = 52;
        code = 'Digit4';
      }
      await send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        windowsVirtualKeyCode: vk,
        nativeVirtualKeyCode: vk,
        code,
        text: ch,
        unmodifiedText: ch,
        key: ch
      }, sessionId, 2000).catch(() => {});
      await new Promise(r => setTimeout(r, 20 + Math.floor(Math.random() * 20)));
      await send('Input.dispatchKeyEvent', {
        type: 'keyUp',
        windowsVirtualKeyCode: vk,
        nativeVirtualKeyCode: vk,
        code,
        key: ch
      }, sessionId, 2000).catch(() => {});
      await new Promise(r => setTimeout(r, 35 + Math.floor(Math.random() * 30)));
    }
    await new Promise(r => setTimeout(r, 320));
    return true;
  }

  async function clearMicrosoftCookiesInSession(sessionId) {
    try {
      const res = await send('Network.getAllCookies', {}, sessionId, 4000).catch(() => null);
      const cookies = Array.isArray(res?.cookies) ? res.cookies : [];
      for (const ck of cookies) {
        const dom = String(ck?.domain || '').toLowerCase();
        if (/live\.com|live\.net|passport\.net|microsoft\.com|microsoftonline\.com|msauth\.net|msftauth\.net|arkoselabs\.com|funcaptcha\.com|hsprotect\.net/i.test(dom)) {
          await send('Network.deleteCookies', {
            name: ck.name,
            domain: ck.domain,
            path: ck.path || '/',
            ...(ck.partitionKey ? { partitionKey: ck.partitionKey } : {})
          }, sessionId, 2000).catch(() => {});
        }
      }
      const originsToClear = [
        'https://signup.live.com',
        'https://fpt.live.com',
        'https://login.live.com',
        'https://account.live.com',
        'https://iframe.hsprotect.net',
        'https://client.hsprotect.net',
        'https://collector-pxzc5j78di.hsprotect.net',
        'https://df.cfp.microsoft.com',
        'https://fpt.df.microsoft.com'
      ];
      const partitionedStorageKeys = [
        'https://signup.live.com/',
        'https://fpt.live.com/',
        'https://login.live.com/',
        'https://account.live.com/',
        'https://iframe.hsprotect.net/^0https://live.com',
        'https://client.hsprotect.net/^0https://live.com',
        'https://collector-pxzc5j78di.hsprotect.net/^0https://live.com',
        'https://df.cfp.microsoft.com/^0https://live.com',
        'https://fpt.df.microsoft.com/^0https://live.com',
        'https://fpt.live.com/^0https://live.com'
      ];
      await Promise.all([
        ...originsToClear.map(origin =>
          send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' }, sessionId, 2000).catch(() => {})
        ),
        ...partitionedStorageKeys.map(storageKey =>
          send('Storage.clearDataForStorageKey', { storageKey, storageTypes: 'all' }, sessionId, 2000).catch(() => {})
        )
      ]);
    } catch (_) {}
  }

  async function ensureOutlookTab(c, initialUrl = 'https://signup.live.com/signup?lic=1&mkt=th-TH') {
    const flow = ensureOutlookFlowState(c);
    flow.inMainTab = false;

    // 1. Always keep Tab 1 (`c.targetId` / `c.sessionId`) on the Nightcamp game URL!
    try {
      const mainLoc = await send('Runtime.evaluate', {
        expression: `String(location.href || '')`,
        returnByValue: true
      }, c.sessionId, 3500).catch(() => null);
      const mainHref = String(mainLoc?.result?.value || '');
      if (mainHref && !isGameUrl(mainHref) && mainHref !== 'about:blank') {
        await ensureSessionHooks(c.sessionId, c.profileId, c).catch(() => {});
        await send('Page.navigate', { url: gameUrl }, c.sessionId, 12000).catch(() => {});
        setTimeout(() => { injectBot(c).catch(() => {}); }, 2000).unref?.();
        await new Promise(r => setTimeout(r, 450));
      }
    } catch (_) {}

    // 2. Check if our companion Tab 2 (`flow.targetId`) is already open
    const { targetInfos: beforeInfos } = await send('Target.getTargets', {}, undefined, 6000);
    if (flow.targetId && flow.sessionId) {
      if (Array.isArray(beforeInfos) && beforeInfos.some(t => t.targetId === flow.targetId && t.targetId !== c.targetId)) {
        return { targetId: flow.targetId, sessionId: flow.sessionId };
      }
      flow.targetId = null;
      flow.sessionId = null;
    }

    // Check if an unattached Outlook/Live tab already exists in this profile's BrowserContext (ignore support.microsoft.com)
    const claimedGameTargets = new Set([...Array.from(clients.values()).map(x => x.targetId), ...Array.from(knownTargets.values())]);
    const existingCompanion = (beforeInfos || []).find(t =>
      t &&
      t.type === 'page' &&
      t.targetId !== c.targetId &&
      !claimedGameTargets.has(t.targetId) &&
      !/support\.microsoft\.com/i.test(t.url || '') &&
      (c.browserContextId ? t.browserContextId === c.browserContextId : /signup\.live\.com|login\.live\.com|outlook\.live\.com|account\.microsoft\.com/i.test(t.url || ''))
    );
    if (existingCompanion) {
      const { sessionId } = await send('Target.attachToTarget', { targetId: existingCompanion.targetId, flatten: true }, undefined, 6000);
      await send('Page.enable', {}, sessionId, 4000).catch(() => {});
      flow.targetId = existingCompanion.targetId;
      flow.sessionId = sessionId;
      return { targetId: flow.targetId, sessionId: flow.sessionId };
    }

    // 3. Create background/minimized companion target via CDP Target.createTarget instead of
    // opening a page-level popup inside the game tab so minimized game windows are NEVER raised!
    const ctxFields = c.browserContextId ? { browserContextId: c.browserContextId } : {};
    let created = await send('Target.createTarget', {
      url: initialUrl,
      newWindow: true,
      windowState: 'minimized',
      background: true,
      focus: false,
      width: 980,
      height: 740,
      ...ctxFields
    }, undefined, 10000).catch(async () => {
      return await send('Target.createTarget', {
        url: initialUrl,
        newWindow: true,
        background: true,
        focus: false,
        width: 980,
        height: 740,
        ...ctxFields
      }, undefined, 10000).catch(async () => {
        return await send('Target.createTarget', {
          url: initialUrl,
          newWindow: true,
          background: true,
          width: 980,
          height: 740,
          ...ctxFields
        }, undefined, 10000).catch(async () => {
          return await send('Target.createTarget', {
            url: initialUrl,
            ...ctxFields
          }, undefined, 10000);
        });
      });
    });

    const targetId = created?.targetId || null;
    if (!targetId) {
      throw new Error('CREATE_OUTLOOK_TAB_FAILED');
    }

    // Immediately minimize the dedicated companion window (0ms + 200ms guard) without touching the game window!
    const minimizeCompanionWindow = async () => {
      try {
        const winInfo = await send('Browser.getWindowForTarget', { targetId }, undefined, 3000).catch(() => null);
        if (!winInfo || winInfo.windowId === undefined || winInfo.windowId === null) return;
        // Never minimize if Chromium placed the tab inside an existing visible game window
        if (c.windowId !== null && c.windowId !== undefined && winInfo.windowId === c.windowId && c.osWindowState !== 'minimized') {
          return;
        }
        const liveState = String(winInfo?.bounds?.windowState || '').toLowerCase();
        if (liveState !== 'minimized') {
          await send('Browser.setWindowBounds', {
            windowId: winInfo.windowId,
            bounds: { windowState: 'minimized' }
          }, undefined, 3000).catch(() => {});
        }
      } catch (_) {}
    };
    await minimizeCompanionWindow();
    const minGuardTimer = setTimeout(() => { minimizeCompanionWindow().catch(() => {}); }, 200);
    minGuardTimer.unref?.();

    // Attach to Tab 2 WITHOUT injecting profileInitScript or fake UA overrides so Microsoft sees a 100% authentic native Chrome tab!
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }, undefined, 8000);
    await send('Page.enable', {}, sessionId, 4000).catch(() => {});

    flow.targetId = targetId;
    flow.sessionId = sessionId;
    return { targetId, sessionId };
  }

  async function closeOutlookTab(c) {
    if (!c || !c.outlookFlow) return;
    const oldTargetId = c.outlookFlow.targetId;
    c.outlookFlow.targetId = null;
    c.outlookFlow.sessionId = null;
    c.outlookFlow.inMainTab = false;
    c.outlookFlow.initialActivated = false;
    c.outlookFlow.activatedForCaptcha = false;
    if (oldTargetId && oldTargetId !== c.targetId) {
      await send('Target.closeTarget', { targetId: oldTargetId }, undefined, 4000).catch(() => {});
    }
    // IMPORTANT: Never call Target.activateTarget({ targetId: c.targetId }) here!
    // In Chromium on Windows, Target.activateTarget brings that browser window to the OS foreground
    // and steals focus from whichever game window the user is currently controlling.
  }

  // 100% READ-ONLY DOM inspection script for Tab 2 (zero DOM mutation, zero synthetic clicks, zero globals injected into signup.live.com!)
  function buildOutlookInspectScript(flow) {
    const payload = {
      username: String(flow.username || '').trim(),
      localPart: String(flow.username || '').trim().split('@')[0],
      password: String(flow.password || ''),
      firstName: String(flow.firstName || 'Kittipong'),
      lastName: String(flow.lastName || 'Suwanrat'),
      birthDay: Number(flow.birthDay) || 15,
      birthMonth: Number(flow.birthMonth) || 6,
      birthYear: Number(flow.birthYear) || 1998
    };
    return `(() => {
      const cfg = ${JSON.stringify(payload)};
      const q = (s, r) => (r || document).querySelector(s);
      const qa = (s, r) => Array.from((r || document).querySelectorAll(s));
      const isVisible = el => {
        if (!el || el.hidden || el.disabled) return false;
        const st = window.getComputedStyle(el);
        if (!st || st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 4 && rect.height > 4;
      };
      const rectOf = el => {
        if (!el || !isVisible(el)) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
      };
      try { window.getSelection?.()?.removeAllRanges?.(); } catch (_) {}

      const host = String(location.hostname || '').toLowerCase();
      const path = String(location.pathname || '').toLowerCase();
      const bodyText = String(document.body?.innerText || '');
      const titleText = String(document.title || '');

      // 1. Check if account creation finished and reached Microsoft Account / Outlook Mail / Privacy Notice
      if (
        host === 'account.microsoft.com' ||
        host === 'm365.cloud.microsoft' ||
        host === 'www.office.com' ||
        ((host === 'outlook.live.com' || host === 'outlook.office.com') && (path.startsWith('/mail') || q('#O365_AppName, #MainModule, [data-app-section="Mail"]')))
      ) {
        return { step: 'ready', message: '✅ สมัครเมล Outlook (' + cfg.username + ') สำเร็จแล้ว กำลังสลับกลับแท็บเกม...' };
      }
      if (host === 'privacynotice.account.microsoft.com') {
        return { step: 'ready', clickSelector: '#StickyFooter button, button[type="submit"], [data-testid="primaryButton"]', message: '✅ สมัครเมล Outlook (' + cfg.username + ') สำเร็จแล้ว!' };
      }

      // 2. Check if Microsoft signup token expired ("เราพบปัญหา" / expiredToken) or blocked
      if (/เราพบปัญหา|We encountered a problem|expiredToken|continuation_token/i.test(titleText + ' ' + bodyText)) {
        return { step: 'token_expired', message: '🔄 โทเค็นหน้าสมัครหมดอายุ (เกิน 5 นาที) -> กำลังรีเฟรชเริ่มกรอกใหม่อัตโนมัติ...' };
      }
      if (/การสร้างบัญชีถูกบล็อก|เราตรวจพบกิจกรรมที่ผิดปกติ|Account creation has been blocked|We've detected some unusual activity/i.test(titleText + ' ' + bodyText)) {
        return { step: 'account_blocked', message: '⚠️ Microsoft บล็อกคำขอสมัครเมลรอบนี้ กำลังล้างคุกกี้และลองใหม่...' };
      }

      const nextSel = '#iSignupAction, #idSIButton9, #acceptButton, [data-testid="primaryButton"], button[type="submit"]';

      // 3. Check Post-CAPTCHA interrupts: Passkey skip & "Stay signed in?" (KMSI)
      if (/fido\\/create|interrupt\\/passkey/i.test(location.href) || /passkey|Windows Hello|ลายนิ้วมือ|สแกนใบหน้า/i.test(bodyText)) {
        const skipBtn = qa('#iCancel, [data-testid="secondaryButton"], button, a').find(el => isVisible(el) && /Skip for now|Cancel|Not now|ข้ามไปก่อน|ยกเลิก|ไม่ใช่ตอนนี้/i.test(el.textContent || el.value || ''));
        if (skipBtn) {
          return { step: 'click_selector', selector: '#iCancel, [data-testid="secondaryButton"]', clickRect: rectOf(skipBtn), message: '⏭️ ข้ามหน้าตั้งค่า Passkey อัตโนมัติ...' };
        }
      }
      if (q('#kmsiTitle, [data-testid="kmsiVideo"]') || /Stay signed in\\?|ลงชื่อเข้าใช้ค้างไว้หรือไม่/i.test(bodyText)) {
        return { step: 'click_selector', selector: nextSel, message: '✅ กดจำการเข้าสู่ระบบ Outlook ค้างไว้ใน Client...' };
      }

      // Identify visible form inputs
      const monthSelEl = '#BirthMonth, select[name="BirthMonth"], #BirthMonthDropdown, [name="BirthMonth"][role="combobox"], [aria-label*="Month" i][role="combobox"], [aria-label*="เดือน" i][role="combobox"]';
      const daySelEl = '#BirthDay, select[name="BirthDay"], #BirthDayDropdown, [name="BirthDay"][role="combobox"], [aria-label*="Day" i][role="combobox"], [aria-label*="วัน" i][role="combobox"]';
      const yearSelEl = '#BirthYear, input[name="BirthYear"], select[name="BirthYear"], input[aria-label*="Year" i], input[aria-label*="ปี" i], input[placeholder*="Year" i], input[placeholder*="ปี" i], input[type="number"]';

      const monthSel = qa(monthSelEl).find(isVisible);
      const daySel = qa(daySelEl).find(isVisible);
      const yearInp = qa(yearSelEl).find(isVisible);

      const firstSelEl = '#FirstName, #firstNameInput, input[name="FirstName"], input[name="firstName"]';
      const lastSelEl = '#LastName, #lastNameInput, input[name="LastName"], input[name="lastName"]';
      const firstInp = qa(firstSelEl).find(isVisible);
      const lastInp = qa(lastSelEl).find(isVisible);

      const passSelEl = '#PasswordInput, #Password, input[name="Password"], input[type="password"]';
      const emailSelEl = '#MemberName, #usernameInput, input[name="MemberName"], input[type="email"], input[name="loginfmt"]';
      const passInp = qa(passSelEl).find(isVisible);
      const emailInp = qa(emailSelEl).find(isVisible);

      // 4. Step D: Birthdate (Day / Month / Year)
      if ((monthSel || daySel) && yearInp) {
        const isDropdownChosen = (el, numVal) => {
          if (!el) return true;
          if (el.tagName === 'SELECT') return String(el.value) === String(numVal) || Number(el.value) === numVal;
          const curTxt = String(el.textContent || el.value || '').trim();
          return Boolean(curTxt && !/^(Month|Day|เดือน|วัน|Select)$/i.test(curTxt));
        };
        const dayDone = isDropdownChosen(daySel, cfg.birthDay);
        const monthDone = isDropdownChosen(monthSel, cfg.birthMonth);
        const openListbox = qa('[role="listbox"]').find(isVisible);
        if (openListbox) {
          const allOpts = qa('[role="option"]', openListbox);
          const wantNum = !dayDone ? cfg.birthDay : cfg.birthMonth;
          // Prefer options currently visible inside the viewport (y between 16 and innerHeight - 16)
          const inViewportOpts = allOpts.filter(o => {
            const r = o.getBoundingClientRect();
            return r.width > 4 && r.height > 4 && r.top >= 12 && r.bottom <= (window.innerHeight - 12);
          });
          const exactInView = inViewportOpts.find(o => String(o.dataset?.value || o.getAttribute('value') || o.textContent || '').trim() === String(wantNum));
          const midInView = inViewportOpts.length > 0 ? inViewportOpts[Math.floor(inViewportOpts.length / 2)] : null;
          const targetOpt = exactInView || midInView || allOpts[wantNum - 1] || allOpts[0];
          if (targetOpt) {
            return { step: 'click_rect', clickRect: rectOf(targetOpt), message: '📅 กำลังเลือกวัน/เดือนเกิดในหน้าสมัคร Outlook...' };
          }
        }
        if (!dayDone && daySel) {
          return {
            step: daySel.tagName === 'SELECT' ? 'select_native' : 'click_selector',
            selector: daySelEl,
            value: String(cfg.birthDay),
            message: '📅 กำลังเลือกวันเกิดในหน้าสมัคร Outlook...'
          };
        }
        if (!monthDone && monthSel) {
          return {
            step: monthSel.tagName === 'SELECT' ? 'select_native' : 'click_selector',
            selector: monthSelEl,
            value: String(cfg.birthMonth),
            message: '📅 กำลังเลือกเดือนเกิดในหน้าสมัคร Outlook...'
          };
        }
        const curYear = String(yearInp.value || '').trim();
        if (curYear !== String(cfg.birthYear)) {
          return {
            step: 'type_selector_and_next',
            stepKey: 'birthdate',
            selector: yearSelEl,
            text: String(cfg.birthYear),
            nextSelector: nextSel,
            message: '📅 กำลังพิมพ์ปีเกิด (' + cfg.birthYear + ') ในหน้าสมัคร Outlook...'
          };
        }
        return {
          step: 'click_selector',
          stepKey: 'birthdate',
          selector: nextSel,
          message: '📅 กรอกวันเดือนปีเกิดครบแล้ว กำลังกดถัดไป...'
        };
      }

      // 5. Step C: First Name & Last Name
      if (firstInp && lastInp) {
        const curFirst = String(firstInp.value || '').trim();
        const curLast = String(lastInp.value || '').trim();
        if (curFirst !== cfg.firstName || curLast !== cfg.lastName) {
          return {
            step: 'type_names_selectors',
            stepKey: 'names',
            firstSelector: firstSelEl,
            firstText: cfg.firstName,
            needFirst: curFirst !== cfg.firstName,
            lastSelector: lastSelEl,
            lastText: cfg.lastName,
            needLast: curLast !== cfg.lastName,
            nextSelector: nextSel,
            message: '👤 กำลังพิมพ์ชื่อ-นามสกุล (' + cfg.firstName + ' ' + cfg.lastName + ')...'
          };
        }
        return {
          step: 'click_selector',
          stepKey: 'names',
          selector: nextSel,
          message: '👤 กรอกชื่อ-นามสกุลแล้ว กำลังกดถัดไป...'
        };
      }

      // 6. Step B: Password
      if (passInp && !emailInp) {
        const optIn = q('#iOptinEmail');
        const needUncheckOptIn = Boolean(optIn && isVisible(optIn) && optIn.checked);
        if (passInp.value !== cfg.password) {
          return {
            step: 'type_password_selector',
            stepKey: 'password',
            optInSelector: needUncheckOptIn ? '#iOptinEmail' : '',
            selector: passSelEl,
            text: cfg.password,
            nextSelector: nextSel,
            message: '🔑 กำลังพิมพ์รหัสผ่านเมล Outlook...'
          };
        }
        return {
          step: 'click_selector',
          stepKey: 'password',
          selector: nextSel,
          message: '🔑 กรอกรหัสผ่านแล้ว กำลังกดถัดไป...'
        };
      }

      // 7. Step A: Email / MemberName
      if (emailInp) {
        const errEls = qa('#MemberNameError, #usernameInputError, #usernameError, [role="alert"], .alert-error').filter(isVisible);
        const errText = errEls.map(e => e.textContent || '').join(' ').trim();
        if (errText && /ถูกใช้งานแล้ว|มีคนใช้|มีบัญชีนี้อยู่แล้ว|already|taken|choose another|someone already has|ไม่พร้อมใช้งาน|ลองใช้ชื่ออื่น/i.test(errText)) {
          const curTyped = String(emailInp.value || '').trim().toLowerCase();
          if (curTyped === cfg.username.toLowerCase() || curTyped === cfg.localPart.toLowerCase()) {
            return { step: 'email_taken', message: '♻️ อีเมล ' + cfg.username + ' ซ้ำในระบบ Outlook -> กำลังสุ่มใหม่...' };
          }
        }
        const needFullFormat = Boolean(errText && /someone@example\\.com|รูปแบบอีเมล|enter your email address/i.test(errText));
        const domainSel = qa('#LiveDomainBoxList, select[name*="Domain" i], [data-testid="domainDropdown"]').find(isVisible);
        const wantVal = (domainSel && !needFullFormat) ? cfg.localPart : cfg.username;
        const curVal = String(emailInp.value || '').trim();
        const isEmailFilled = curVal.toLowerCase() === cfg.username.toLowerCase() || curVal.toLowerCase() === cfg.localPart.toLowerCase();
        if (!isEmailFilled) {
          return {
            step: 'type_selector_and_next',
            stepKey: 'email',
            selector: emailSelEl,
            text: wantVal,
            nextSelector: nextSel,
            message: '📧 กำลังพิมพ์อีเมล ' + cfg.username + ' ในแท็บสมัคร Outlook...'
          };
        }
        return {
          step: 'click_selector',
          stepKey: 'email',
          selector: nextSel,
          message: '📧 กรอกอีเมล ' + cfg.username + ' แล้ว กำลังกดถัดไป...'
        };
      }

      // 8. Step E: Human Verification / CAPTCHA gate — STOP and let the user complete it in Tab 2
      const hasCaptchaFrame = qa('#enforcementFrame, #hipTemplateContainer, [data-testid="humanVerification"], iframe[src*="arkoselabs" i], iframe[src*="funcaptcha" i], iframe[src*="hsprotect" i]').some(isVisible);
      const hasCaptchaText = /Prove you're not a robot|Let's prove you're human|Verify you are human|Solve the puzzle|พิสูจน์ว่าคุณเป็นมนุษย์|พิสูจน์ว่าคุณไม่ใช่หุ่นยนต์|แก้ไขปริศนา|กดค้างไว้|Press and hold/i.test(bodyText);
      if (hasCaptchaFrame || hasCaptchaText) {
        return {
          step: 'awaiting_captcha',
          message: '🧩 รอคุณกดผ่านด่านยืนยันคน (CAPTCHA) ในแท็บที่ 2 (' + cfg.username + ') — พอผ่านแล้วจะสลับกลับแท็บเกมอัตโนมัติ!'
        };
      }

      return { step: 'waiting', message: '⏳ กำลังโหลดหน้าสมัคร Outlook (' + cfg.username + ') ในแท็บที่ 2...' };
    })()`;
  }

  function buildOutlookOtpPollScript(flow, checkJunk = false) {
    const payload = {
      username: String(flow.username || '').trim(),
      password: String(flow.password || ''),
      usedCodes: Array.from(flow.usedOtpCodes || []),
      checkJunk: Boolean(checkJunk)
    };
    return `(() => {
      const cfg = ${JSON.stringify(payload)};
      const q = (s, r) => (r || document).querySelector(s);
      const qa = (s, r) => Array.from((r || document).querySelectorAll(s));
      const isVisible = el => {
        if (!el || el.hidden || el.disabled) return false;
        const st = window.getComputedStyle(el);
        if (!st || st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 4 && rect.height > 4;
      };
      const setNativeVal = (el, val) => {
        if (!el) return;
        try { el.focus(); } catch (_) {}
        const proto = window.HTMLInputElement?.prototype;
        const setter = proto && Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) setter.call(el, val);
        else el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };

      const host = String(location.hostname || '').toLowerCase();
      const bodyText = String(document.body?.innerText || '');

      // If on login.live.com, auto-sign in with the Outlook credentials
      if (host === 'login.live.com') {
        if (q('#kmsiTitle, [data-testid="kmsiVideo"]') || /Stay signed in\\?|ลงชื่อเข้าใช้ค้างไว้หรือไม่/i.test(bodyText)) {
          const yesBtn = qa('#acceptButton, #idSIButton9, [data-testid="primaryButton"], button[type="submit"]').find(isVisible);
          if (yesBtn) { try { yesBtn.click(); } catch (_) {} }
          return { otpCode: '', message: '🔑 กำลังเข้าสู่ระบบกล่องจดหมาย Outlook...' };
        }
        const passInp = qa('input[type="password"], #i0118').find(isVisible);
        const emailInp = qa('input[type="email"], input[name="loginfmt"], #i0116').find(isVisible);
        if (passInp && cfg.password) {
          if (passInp.value !== cfg.password) setNativeVal(passInp, cfg.password);
          const btn = qa('#idSIButton9, [data-testid="primaryButton"], button[type="submit"]').find(isVisible);
          if (btn) { try { btn.click(); } catch (_) {} }
          return { otpCode: '', message: '🔑 กำลังกรอกรหัสผ่านเข้ากล่องจดหมาย Outlook...' };
        }
        if (emailInp && cfg.username) {
          if (String(emailInp.value || '').trim().toLowerCase() !== cfg.username.toLowerCase()) setNativeVal(emailInp, cfg.username);
          const btn = qa('#idSIButton9, [data-testid="primaryButton"], button[type="submit"]').find(isVisible);
          if (btn) { try { btn.click(); } catch (_) {} }
          return { otpCode: '', message: '🔑 กำลังกรอกอีเมลเข้ากล่องจดหมาย Outlook...' };
        }
      }

      if (host !== 'outlook.live.com' && host !== 'outlook.office.com') {
        return { needNavigateMail: true, otpCode: '', message: '📨 กำลังเปิดกล่องจดหมาย Outlook Web เพื่อดึงรหัส OTP 6 หลัก...' };
      }

      // Switch between Inbox and Junk Email folder periodically if requested
      if (cfg.checkJunk) {
        const junkNode = qa('[role="treeitem"], a, button').find(el => isVisible(el) && /Junk Email|อีเมลขยะ/i.test(el.textContent || el.getAttribute('aria-label') || el.title || ''));
        if (junkNode && junkNode.getAttribute('aria-selected') !== 'true') {
          try { junkNode.click(); } catch (_) {}
        }
      } else {
        const inboxNode = qa('[role="treeitem"], a, button').find(el => isVisible(el) && /^(Inbox|กล่องขาเข้า)\\b/i.test((el.textContent || el.getAttribute('aria-label') || el.title || '').trim()));
        if (inboxNode && inboxNode.getAttribute('aria-selected') !== 'true' && /junkemail/i.test(location.pathname)) {
          try { inboxNode.click(); } catch (_) {}
        }
      }

      const usedSet = new Set(cfg.usedCodes || []);
      const extractSixDigit = txt => {
        if (!txt) return '';
        const matches = String(txt).match(/\\b(\\d{6})\\b/g) || [];
        for (const m of matches) {
          if (m === '000000' || usedSet.has(m)) continue;
          if (/^202[4-9]\\d{2}$/.test(m)) continue; // skip YYYYMM date numbers
          return m;
        }
        return '';
      };

      // 1. Check reading pane if a Nightcamp email is already open
      const readingPanes = qa('[role="document"], #UniqueMessageBody, [aria-label*="Message body" i], [aria-label*="เนื้อหาข้อความ" i]').filter(isVisible);
      for (const pane of readingPanes) {
        const paneTxt = String(pane.innerText || pane.textContent || '');
        if (/night\\s*camp|nightcamp|รหัส|ยืนยัน|verification|verify|code/i.test(paneTxt)) {
          const code = extractSixDigit(paneTxt);
          if (code) return { otpCode: code, message: '✅ พบรหัส OTP 6 หลัก (' + code + ') ในเมล Outlook!' };
        }
      }

      // 2. Scan message rows in the inbox / junk list
      const rows = qa('[role="option"], [data-convid]').filter(isVisible);
      for (const row of rows.slice(0, 8)) {
        const rowTxt = String((row.getAttribute('aria-label') || '') + ' ' + (row.innerText || row.textContent || ''));
        if (/night\\s*camp|nightcamp|รหัส|ยืนยัน|verification|verify/i.test(rowTxt)) {
          const previewCode = extractSixDigit(rowTxt);
          if (previewCode) {
            return { otpCode: previewCode, message: '✅ พบรหัส OTP 6 หลัก (' + previewCode + ') จากหัวข้อเมล Outlook!' };
          }
          try { row.click(); } catch (_) {}
          return { otpCode: '', message: '📩 พบอีเมลจาก Night Camp แล้ว กำลังเปิดอ่านรหัส 6 หลัก...' };
        }
      }

      return { otpCode: '', message: '📧 กำลังรออีเมลรหัส OTP 6 หลักจาก Night Camp ในกล่องจดหมาย Outlook...' };
    })()`;
  }

  async function handleOutlookFlowRequest(c, body = {}) {
    const flow = ensureOutlookFlowState(c);
    const action = String(body.action || 'status').trim();

    if (action === 'close-tab') {
      await closeOutlookTab(c);
      return { success: true, status: 'closed' };
    }

    if (action === 'ensure-signup') {
      const username = String(body.username || flow.username || '').trim();
      const password = String(body.password || flow.password || '');
      if (!username || !password) {
        return { success: false, status: 'error', error: 'Missing username or password' };
      }
      if (flow.readyUsers.has(username.toLowerCase())) {
        flow.inMainTab = false;
        return {
          success: true,
          status: 'ready',
          username,
          message: `✅ สมัครเมล Outlook (${username}) สำเร็จแล้ว`
        };
      }
      const isNewEmail = flow.username.toLowerCase() !== username.toLowerCase();
      flow.username = username;
      flow.password = password;
      if (body.firstName) flow.firstName = String(body.firstName);
      if (body.lastName) flow.lastName = String(body.lastName);
      if (body.birthDay) flow.birthDay = Number(body.birthDay) || 15;
      if (body.birthMonth) flow.birthMonth = Number(body.birthMonth) || 6;
      if (body.birthYear) flow.birthYear = Number(body.birthYear) || 1998;
      if (isNewEmail) {
        flow.state = 'opening';
        flow.activatedForCaptcha = false;
        flow.stepSubmittedAt = {};
      }
      if (!flow.stepSubmittedAt) flow.stepSubmittedAt = {};

      if (flow.stepInFlight) {
        return {
          success: true,
          status: flow.state || 'filling',
          username: flow.username,
          message: flow.message || `📧 กำลังสมัครเมล ${flow.username} ในหน้าต่าง Client นี้ (ผ่าน Proxy)...`
        };
      }

      flow.stepInFlight = true;
      flow.inMainTab = false;
      try {
        // Tab 1 (`c.targetId`) stays on Nightcamp game; Tab 2 (`tab.targetId`) opens right next to Tab 1 in the SAME window!
        // Do NOT call Target.activateTarget in background automation so other windows never pop up over the window the user is controlling.
        const tab = await ensureOutlookTab(c, 'https://signup.live.com/signup?lic=1&mkt=th-TH');
        flow.initialActivated = true;

        const evalRes = await send('Runtime.evaluate', {
          expression: buildOutlookInspectScript(flow),
          returnByValue: true
        }, tab.sessionId, 6000).catch(() => null);

        const info = evalRes?.result?.value;
        if (info && typeof info === 'object') {
          flow.message = info.message || flow.message;
          const step = info.step || 'waiting';

          if (step === 'ready') {
            if (info.clickSelector) {
              await cdpClickSelector(tab.sessionId, info.clickSelector, flow);
            } else if (info.clickRect) {
              await cdpMouseClick(tab.sessionId, info.clickRect.x, info.clickRect.y, 40, 24, flow);
            }
            flow.state = 'ready';
            flow.blockRetryCount = 0;
            flow.readyUsers.add(username.toLowerCase());
            // Warm up Outlook Web Inbox in Tab 2 without calling Target.activateTarget (which steals OS window focus)!
            send('Page.navigate', { url: 'https://outlook.live.com/mail/0/' }, tab.sessionId, 10000).catch(() => {});
          } else if (step === 'token_expired') {
            flow.state = 'opening';
            flow.activatedForCaptcha = false;
            await clearMicrosoftCookiesInSession(tab.sessionId);
            await closeOutlookTab(c);
            await new Promise(r => setTimeout(r, 800));
          } else if (step === 'account_blocked') {
            const nowMs = Date.now();
            if (nowMs - (flow.lastBlockRotateAt || 0) < 12000) {
              flow.state = 'opening';
              return {
                success: true,
                status: 'opening',
                username: flow.username,
                message: flow.message || '♻️ กำลังสลับ Mobile Proxy IP และเปิดหน้าสมัครใหม่...'
              };
            }
            flow.lastBlockRotateAt = nowMs;
            flow.blockRetryCount = (flow.blockRetryCount || 0) + 1;
            if (flow.blockRetryCount <= 1) {
              await clearMicrosoftCookiesInSession(tab.sessionId);
              await closeOutlookTab(c);
              if (screenProxy && typeof screenProxy.rotateIp === 'function' && c?.profileId) {
                await screenProxy.rotateIp({ profileIds: [c.profileId] }).catch(() => null);
              }
              await new Promise(r => setTimeout(r, 1500));
              flow.state = 'email_taken';
              flow.message = `♻️ สลับ Mobile Proxy IP ใหม่ (DataImpulse) และสุ่มเมล @outlook.com ใหม่...`;
            } else {
              flow.state = 'awaiting_captcha';
              flow.message = '⚠️ Microsoft บล็อกการสร้างเมลอัตโนมัติ (แนะนำสลับไปใช้โหมด SmailPro API ในปุ่ม ⚙️ ตั้งค่าสมัครเมล)';
            }
          } else if (step === 'email_taken') {
            flow.state = 'email_taken';
          } else if (step === 'awaiting_captcha') {
            flow.state = 'awaiting_captcha';
            flow.activatedForCaptcha = true;
          } else if (step === 'type_selector_and_next') {
            flow.state = 'filling';
            if (info.selector) {
              await cdpTypeIntoSelector(tab.sessionId, info.selector, info.text, flow);
            }
            if (info.nextSelector) {
              if (info.stepKey) flow.stepSubmittedAt[info.stepKey] = Date.now();
              await cdpClickSelector(tab.sessionId, info.nextSelector, flow);
              await new Promise(r => setTimeout(r, 1500));
            }
          } else if (step === 'type_password_selector') {
            flow.state = 'filling';
            if (info.optInSelector) {
              await cdpClickSelector(tab.sessionId, info.optInSelector, flow);
              await new Promise(r => setTimeout(r, 120));
            }
            if (info.selector) {
              await cdpTypeIntoSelector(tab.sessionId, info.selector, info.text, flow);
            }
            if (info.nextSelector) {
              if (info.stepKey) flow.stepSubmittedAt[info.stepKey] = Date.now();
              await cdpClickSelector(tab.sessionId, info.nextSelector, flow);
              await new Promise(r => setTimeout(r, 1500));
            }
          } else if (step === 'type_names_selectors') {
            flow.state = 'filling';
            if (info.needFirst && info.firstSelector) {
              await cdpTypeIntoSelector(tab.sessionId, info.firstSelector, info.firstText, flow);
            }
            if (info.needLast && info.lastSelector) {
              await cdpTypeIntoSelector(tab.sessionId, info.lastSelector, info.lastText, flow);
            }
            if (info.nextSelector) {
              if (info.stepKey) flow.stepSubmittedAt[info.stepKey] = Date.now();
              await cdpClickSelector(tab.sessionId, info.nextSelector, flow);
              await new Promise(r => setTimeout(r, 1800));
            }
          } else if (step === 'select_native') {
            flow.state = 'filling';
            await send('Runtime.evaluate', {
              expression: `(() => {
                const el = document.querySelector(${JSON.stringify(info.selector)});
                if (el) {
                  el.value = ${JSON.stringify(info.value)};
                  el.dispatchEvent(new Event('input', { bubbles: true }));
                  el.dispatchEvent(new Event('change', { bubbles: true }));
                }
              })()`
            }, tab.sessionId, 3000).catch(() => {});
          } else if (step === 'click_selector') {
            flow.state = 'filling';
            const lastSub = info.stepKey ? (flow.stepSubmittedAt?.[info.stepKey] || 0) : 0;
            if (!info.stepKey || (Date.now() - lastSub >= 8000)) {
              if (info.stepKey) flow.stepSubmittedAt[info.stepKey] = Date.now();
              if (info.selector) {
                await cdpClickSelector(tab.sessionId, info.selector, flow);
              } else if (info.clickRect) {
                await cdpMouseClick(tab.sessionId, info.clickRect.x, info.clickRect.y, 40, 24, flow);
              }
              if (info.stepKey) {
                await new Promise(r => setTimeout(r, 1400));
              }
            }
          } else if (step === 'click_rect' || step === 'click_only') {
            flow.state = 'filling';
            if (info.clickRect) {
              await cdpMouseClick(tab.sessionId, info.clickRect.x, info.clickRect.y, 40, 20, flow);
            }
          } else {
            flow.state = 'filling';
          }
        }
        return {
          success: true,
          status: flow.state || 'filling',
          username: flow.username,
          message: flow.message || `📧 กำลังสมัครเมล ${flow.username} ในแท็บที่ 2...`
        };
      } finally {
        flow.stepInFlight = false;
      }
    }

    if (action === 'poll-otp') {
      if (body.username) flow.username = String(body.username).trim();
      if (body.password) flow.password = String(body.password);
      if (body.rejectedCode) flow.usedOtpCodes.add(String(body.rejectedCode).trim());

      if (flow.stepInFlight) {
        return {
          success: true,
          status: 'polling',
          otpCode: '',
          message: flow.message || '📧 กำลังเช็กรหัส OTP 6 หลักในกล่องจดหมาย Outlook...'
        };
      }

      flow.stepInFlight = true;
      try {
        const tab = await ensureOutlookTab(c, 'https://outlook.live.com/mail/0/');
        flow.otpPollCount = (flow.otpPollCount || 0) + 1;
        const checkJunk = (flow.otpPollCount % 6 === 4 || flow.otpPollCount % 6 === 5);
        const evalRes = await send('Runtime.evaluate', {
          expression: buildOutlookOtpPollScript(flow, checkJunk),
          returnByValue: true,
          awaitPromise: true
        }, tab.sessionId, 8000).catch(() => null);

        const val = evalRes?.result?.value;
        if (val?.needNavigateMail) {
          send('Page.navigate', { url: 'https://outlook.live.com/mail/0/' }, tab.sessionId, 8000).catch(() => {});
        }
        if (val?.otpCode) {
          const code = String(val.otpCode).trim();
          flow.usedOtpCodes.add(code);
          flow.otpCode = code;
          flow.message = val.message || `✅ พบรหัส OTP 6 หลัก (${code})`;
          return {
            success: true,
            status: 'otp_found',
            otpCode: code,
            message: flow.message
          };
        }
        flow.message = val?.message || '📧 กำลังรออีเมลรหัส OTP 6 หลักในกล่องจดหมาย Outlook...';
        return {
          success: true,
          status: 'polling',
          otpCode: '',
          message: flow.message
        };
      } finally {
        flow.stepInFlight = false;
      }
    }

    return {
      success: true,
      status: flow.state || 'idle',
      username: flow.username,
      message: flow.message || ''
    };
  }

  async function windowAction(c, action, q) {
    const liveWin = await getLiveWindowBounds(c.targetId, null, 4500);
    const windowId = liveWin.windowId;
    const bounds = liveWin.bounds;
    if (windowId !== undefined && windowId !== null) c.windowId = windowId;
    const curState = String(bounds?.windowState || '').toLowerCase();
    const set = b => (windowId !== undefined && windowId !== null)
      ? send('Browser.setWindowBounds', { windowId, bounds: b })
      : Promise.resolve();
    const getParam = key => (q && typeof q.get === 'function')
      ? q.get(key)
      : (q && typeof q === 'object' ? q[key] : undefined);

    if (action === 'hide' || action === 'zero-render-on') {
      await evaluate(c, `typeof window.setZeroRenderMode === 'function' ? window.setZeroRenderMode(true) : (typeof window.setLowPowerMode === 'function' && window.setLowPowerMode(true))`, 4500, true).catch(() => {});
    } else if (action === 'minimize') {
      recordClientBoundsState(c, bounds);
      const tinyToggle = `(() => {
        if (window.__pmDeepMinimizeVer !== ${JSON.stringify(DEEP_MINIMIZE_VERSION)} || (typeof window.__pmDeepMinimize !== 'function' && typeof window.__pmDeepMinimizeController !== 'function')) {
          return { needBootstrap: true };
        }
        const fn = typeof window.__pmDeepMinimize === 'function' ? window.__pmDeepMinimize : window.__pmDeepMinimizeController;
        fn(true, { source: 'window_minimize' });
        return { ok: true, ver: window.__pmDeepMinimizeVer };
      })()`;
      let needBoot = c.deepMinimizeHealedVer !== DEEP_MINIMIZE_VERSION;
      if (!needBoot) {
        const res = await evaluate(c, tinyToggle, 4500, true).catch(() => null);
        if (!res || res.needBootstrap) needBoot = true;
      }
      if (needBoot) {
        await evaluate(c, `(() => {
          if (window.__pmDeepMinimizeVer !== ${JSON.stringify(DEEP_MINIMIZE_VERSION)}) {
            ${DEEP_MINIMIZE_BOOTSTRAP_JS}
          }
          if (typeof window.__pmDeepMinimize === 'function') return window.__pmDeepMinimize(true, { source: 'window_minimize' });
          if (typeof window.__pmDeepMinimizeController === 'function') return window.__pmDeepMinimizeController(true, { source: 'window_minimize' });
          if (typeof window.setZeroRenderMode === 'function') return window.setZeroRenderMode(true, { source: 'window_minimize' });
          if (typeof window.setLowPowerMode === 'function') return window.setLowPowerMode(true, { source: 'window_minimize' });
        })()`, 4500, true).catch(() => {});
      }
      await send('Emulation.setFocusEmulationEnabled', { enabled: false }, c.sessionId, 2000).catch(() => {});
      if (curState === 'fullscreen') {
        await set({ windowState: 'normal' }).catch(() => {});
      }
      await set({ windowState: 'minimized' }).catch(() => {});
      c.deepMinimized = true;
      c.osWindowState = 'minimized';
      c.userWokeAt = 0;
      c.deepMinimizeHealedVer = DEEP_MINIMIZE_VERSION;
    } else if (action === 'zero-render-off') {
      // Clear Zero-Render / sleep WITHOUT forcing OS windowState:'normal' (never pop up minimized windows)
      await evaluate(c, `typeof window.__pmResetScreenSleep === 'function' ? window.__pmResetScreenSleep({ pin: true, source: 'manual_toggle' }) : (typeof window.setLowPowerMode === 'function' ? window.setLowPowerMode(false, { source: 'manual' }) : (typeof window.setZeroRenderMode === 'function' && window.setZeroRenderMode(false, { source: 'manual' })))`, 4500, true).catch(() => {});
      c.deepMinimized = false;
      if (c.lastGoodState && typeof c.lastGoodState === 'object') {
        c.lastGoodState.deepMinimized = false;
        c.lastGoodState.zeroRender = false;
      }
      maybeDisarmDeepMinimizeIfNoneMinimized();
    } else if (action === 'top' || action === 'focus') {
      recordClientBoundsState(c, bounds);
      let finalOsState = curState || c.osWindowState || 'normal';
      if (curState === 'minimized') {
        finalOsState = c.lastNonMinimizedState === 'maximized' ? 'maximized' : 'normal';
        await set({ windowState: finalOsState }).catch(() => {});
      } else if (curState !== 'maximized' && curState !== 'fullscreen') {
        finalOsState = 'normal';
      }
      await send('Target.activateTarget', { targetId: c.targetId });
      await evaluate(c, `typeof window.__pmDeepMinimize === 'function' ? window.__pmDeepMinimize(false, { source: 'focus' }) : (typeof window.setZeroRenderMode === 'function' ? window.setZeroRenderMode(false, { source: 'focus' }) : (typeof window.setLowPowerMode === 'function' && window.setLowPowerMode(false, { source: 'focus' })))`, 4500, true).catch(() => {});
      c.deepMinimized = false;
      c.osWindowState = finalOsState;
      c.userWokeAt = Date.now();
      if (c.lastGoodState && typeof c.lastGoodState === 'object') {
        c.lastGoodState.deepMinimized = false;
        c.lastGoodState.docHidden = false;
      }
      maybeDisarmDeepMinimizeIfNoneMinimized();
    } else if (action === 'show' || action === 'restore') {
      recordClientBoundsState(c, bounds);
      let finalOsState = curState || c.osWindowState || 'normal';
      if (curState === 'minimized') {
        finalOsState = c.lastNonMinimizedState === 'maximized' ? 'maximized' : 'normal';
        await set({ windowState: finalOsState }).catch(() => {});
      } else if (curState !== 'maximized' && curState !== 'fullscreen') {
        finalOsState = 'normal';
      }
      await evaluate(c, `typeof window.__pmDeepMinimize === 'function' ? window.__pmDeepMinimize(false, { source: 'focus' }) : (typeof window.setZeroRenderMode === 'function' ? window.setZeroRenderMode(false, { source: 'focus' }) : (typeof window.setLowPowerMode === 'function' && window.setLowPowerMode(false, { source: 'focus' })))`, 4500, true).catch(() => {});
      c.deepMinimized = false;
      c.osWindowState = finalOsState;
      c.userWokeAt = Date.now();
      if (c.lastGoodState && typeof c.lastGoodState === 'object') {
        c.lastGoodState.deepMinimized = false;
        c.lastGoodState.docHidden = false;
      }
      maybeDisarmDeepMinimizeIfNoneMinimized();
    } else if (action === 'reset_sleep') {
      const pinRaw = getParam('pin');
      const pin = pinRaw === true || pinRaw === 'true' || pinRaw === '1';
      const restoreRaw = getParam('restoreWindow');
      const restoreWindow = !(restoreRaw === false || restoreRaw === 'false' || restoreRaw === '0');
      recordClientBoundsState(c, bounds);
      let finalOsState = curState || c.osWindowState || 'normal';
      if (restoreWindow) {
        if (curState === 'minimized') {
          finalOsState = c.lastNonMinimizedState === 'maximized' ? 'maximized' : 'normal';
          await set({ windowState: finalOsState }).catch(() => {});
        } else if (curState !== 'maximized' && curState !== 'fullscreen') {
          finalOsState = 'normal';
        }
      }
      const resetExpr = `(() => {
        try {
          if (typeof window.__pmResetScreenSleep === 'function') {
            window.__pmResetScreenSleep({ pin: ${pin ? 'true' : 'false'}, source: 'reset_sleep' });
            return { ok: true, via: 'reset_sleep' };
          }
          if (typeof window.__pmDeepMinimize === 'function') {
            window.__pmDeepMinimize(false, { source: 'reset_sleep' });
          } else if (typeof window.__pmDeepMinimizeController === 'function') {
            window.__pmDeepMinimizeController(false, { source: 'reset_sleep' });
          }
          try { window.localStorage && window.localStorage.removeItem('pelican_zero_render'); } catch (_) {}
          if (typeof window.setLowPowerMode === 'function') {
            window.setLowPowerMode(false, { source: ${pin ? "'manual'" : "'focus'"}, pin: ${pin ? 'true' : 'false'} });
          } else if (typeof window.setZeroRenderMode === 'function') {
            window.setZeroRenderMode(false, { source: 'reset_sleep' });
          }
          return { ok: true, via: 'fallback' };
        } catch (e) {
          return { ok: false, error: String(e && e.message || e) };
        }
      })()`;
      await evaluate(c, resetExpr, 4500, { priority: 'high', bypassCooldown: true }).catch(() => {});
      c.deepMinimized = false;
      c.userWokeAt = Date.now();
      if (restoreWindow) {
        c.osWindowState = finalOsState;
      }
      if (c.lastGoodState && typeof c.lastGoodState === 'object') {
        c.lastGoodState.deepMinimized = false;
        c.lastGoodState.zeroRender = false;
        if (restoreWindow) c.lastGoodState.docHidden = false;
      }
      maybeDisarmDeepMinimizeIfNoneMinimized();
    } else if (action === 'set-bounds') {
      await set({ windowState: 'normal' });
      const bw = Math.max(360, Number(getParam('w')) || 640);
      const bh = Math.max(280, Number(getParam('h')) || 520);
      await set({ left: Number(getParam('x')) || 0, top: Number(getParam('y')) || 0, width: bw, height: bh });
      c.lastNonMinimizedState = 'normal';
      c.osWindowState = 'normal';
    }
  }
  async function setAllBrowserWindowsState(targetState = 'minimized') {
    const isRestore = targetState === 'normal';
    const activeClients = Array.from(clients.values()).filter(c => c && c.targetId && !stoppedProfiles.has(c.profileId));
    const targetIds = new Set();
    for (const c of activeClients) {
      targetIds.add(c.targetId);
    }
    if (!isRestore) {
      // Only include known background companion tabs tracked by browser_mode.js
      // (never sweep unrelated login.live.com / signup.live.com / outlook.live.com / Manager UI windows).
      const mgrPortNum = Number(managerPort) || 3891;
      const mgrPortRe = new RegExp(`^https?:\\/\\/(127\\.0\\.0\\.1|localhost):(?:3000|3891|${mgrPortNum})\\b`, 'i');
      const trackedCompanionTargetIds = new Set();
      for (const c of clients.values()) {
        if (c && c.outlookFlow && c.outlookFlow.targetId && c.outlookFlow.targetId !== c.targetId) {
          trackedCompanionTargetIds.add(c.outlookFlow.targetId);
        }
      }
      if (typeof smailproWebState !== 'undefined' && smailproWebState && smailproWebState.targetId) {
        trackedCompanionTargetIds.add(smailproWebState.targetId);
      }
      try {
        const tg = await send('Target.getTargets', {}, undefined, 2500);
        const list = Array.isArray(tg && tg.targetInfos) ? tg.targetInfos : [];
        for (const info of list) {
          if (!info || info.type !== 'page' || !info.targetId) continue;
          const u = String(info.url || '').toLowerCase();
          if (u.startsWith('devtools://') || u.startsWith('chrome-extension://') || mgrPortRe.test(u)) continue;
          let isICloudSlotTab = false;
          for (const sl of icloudSlots.values()) {
            if (sl && sl.targetId === info.targetId) { isICloudSlotTab = true; break; }
          }
          if (isICloudSlotTab || /icloud\.com|apple\.com/i.test(u)) continue;
          if (trackedCompanionTargetIds.has(info.targetId)) {
            targetIds.add(info.targetId);
          }
        }
      } catch (_) {}
    }

    if (isRestore) {
      deepMinimizeActive = false;
      deepMinimizeSince = 0;
      scheduleRendererProcessPriority(false, 0);
    }

    if (!targetIds.size) {
      return { success: true, total: 0, count: 0, succeededCount: 0, skippedCount: 0, clientCount: clients.size, deepMinimizeActive };
    }

    // Phase 1: Always inspect live Browser.getWindowBounds (NOT stale cached placeholders)
    // in paced batches (batch 6, 40ms yield) so we respect fullscreen / active maximized / pre-game screens.
    const clientByTargetId = new Map();
    for (const c of activeClients) {
      clientByTargetId.set(c.targetId, c);
    }
    const targetToWindow = new Map(); // targetId -> windowId
    const windowToTargetIds = new Map(); // windowId -> Set<targetId>
    const windowMap = new Map(); // windowId -> live bounds

    await runBatched(Array.from(targetIds), 6, async targetId => {
      try {
        const cli = clientByTargetId.get(targetId) || null;
        const liveWin = await getLiveWindowBounds(targetId, cli ? cli.windowId : null, 5000);
        if (liveWin.windowId !== null && liveWin.windowId !== undefined) {
          if (cli) {
            cli.windowId = liveWin.windowId;
            if (liveWin.bounds) recordClientBoundsState(cli, liveWin.bounds);
          }
          targetToWindow.set(targetId, liveWin.windowId);
          windowMap.set(liveWin.windowId, liveWin.bounds || {});
          if (!windowToTargetIds.has(liveWin.windowId)) {
            windowToTargetIds.set(liveWin.windowId, new Set());
          }
          windowToTargetIds.get(liveWin.windowId).add(targetId);
        }
      } catch (_) {}
    }, 40);

    const skippedWindowIds = new Set();
    const skippedProfileIds = new Set();
    if (!isRestore) {
      for (const [wid, tSet] of windowToTargetIds.entries()) {
        const bounds = windowMap.get(wid) || {};
        const wsState = String(bounds.windowState || '').toLowerCase();
        for (const tid of tSet) {
          const cli = clientByTargetId.get(tid);
          if (!cli) continue;
          const isPreGame = isPreGameClientState(cli.lastGoodState);
          const isFullscreen = wsState === 'fullscreen';
          const isActiveMaximized = Boolean(
            wsState === 'maximized' &&
            cli.lastGoodState &&
            cli.lastGoodState.docHidden === false &&
            cli.lastGoodState.docHasFocus !== false
          );
          if (isPreGame || isFullscreen || isActiveMaximized) {
            skippedWindowIds.add(wid);
            skippedProfileIds.add(cli.profileId);
          }
        }
      }
    }
    const skippedCount = skippedProfileIds.size;

    const succeededWindowIds = new Set();
    const retryWindowIds = new Set();
    const restoredStateByWindowId = new Map();
    await runBatched(Array.from(windowMap.entries()), 6, async ([windowId, bounds]) => {
      if (!isRestore && skippedWindowIds.has(windowId)) return;
      try {
        const wsState = String(bounds?.windowState || '').toLowerCase();
        if (isRestore) {
          if (wsState === 'maximized' || wsState === 'fullscreen') {
            // Preserve maximized/fullscreen — NEVER downgrade to 'normal'
            restoredStateByWindowId.set(windowId, wsState);
            succeededWindowIds.add(windowId);
            return;
          }
          let restoreState = 'normal';
          const tSet = windowToTargetIds.get(windowId);
          if (tSet) {
            for (const tid of tSet) {
              const cli = clientByTargetId.get(tid);
              if (cli && cli.lastNonMinimizedState === 'maximized') {
                restoreState = 'maximized';
                break;
              }
            }
          }
          if (wsState === 'minimized') {
            await send('Browser.setWindowBounds', { windowId, bounds: { windowState: restoreState } }, undefined, 5000);
          }
          restoredStateByWindowId.set(windowId, restoreState);
          succeededWindowIds.add(windowId);
        } else {
          if (wsState === 'minimized') {
            succeededWindowIds.add(windowId);
            return;
          }
          await send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'minimized' } }, undefined, 5000);
          succeededWindowIds.add(windowId);
        }
      } catch (_) {
        retryWindowIds.add(windowId);
      }
    }, 40);

    if (!isRestore && retryWindowIds.size > 0) {
      // Refresh windowId + 1x retry ONLY for non-skipped windows whose setWindowBounds failed
      await runBatched(Array.from(retryWindowIds), 6, async oldWindowId => {
        if (skippedWindowIds.has(oldWindowId)) return;
        const tSet = windowToTargetIds.get(oldWindowId);
        const repTargetId = tSet ? Array.from(tSet)[0] : null;
        if (!repTargetId) return;
        try {
          const check = await getLiveWindowBounds(repTargetId, null, 5000);
          if (check.windowId === null || check.windowId === undefined) return;
          const realWinId = check.windowId;
          const liveState = String(check.bounds?.windowState || '').toLowerCase();
          for (const tid of tSet) {
            targetToWindow.set(tid, realWinId);
            const cli = clientByTargetId.get(tid);
            if (cli) {
              cli.windowId = realWinId;
              if (check.bounds) recordClientBoundsState(cli, check.bounds);
            }
          }
          // Re-verify fullscreen / active maximized guard on refreshed live bounds
          if (liveState === 'fullscreen') return;
          for (const tid of tSet) {
            const cli = clientByTargetId.get(tid);
            if (!cli) continue;
            if (isPreGameClientState(cli.lastGoodState)) return;
            if (liveState === 'maximized' && cli.lastGoodState && cli.lastGoodState.docHidden === false && cli.lastGoodState.docHasFocus !== false) {
              return;
            }
          }
          if (liveState === 'minimized') {
            succeededWindowIds.add(realWinId);
            return;
          }
          await send('Browser.setWindowBounds', { windowId: realWinId, bounds: { windowState: 'minimized' } }, undefined, 5000);
          succeededWindowIds.add(realWinId);
        } catch (_) {}
      }, 40);
    }

    const succeededIds = new Set();
    for (const c of activeClients) {
      if (!isRestore && skippedProfileIds.has(c.profileId)) continue;
      const wid = targetToWindow.get(c.targetId);
      if (wid !== undefined && succeededWindowIds.has(wid)) {
        succeededIds.add(c.profileId);
      }
    }
    const count = succeededWindowIds.size;

    // Phase 2: Engage / disengage JS Deep-Minimize & focus emulation state.
    // Skip re-sending 59 KB DEEP_MINIMIZE_BOOTSTRAP_JS whenever c.deepMinimizeHealedVer matches!
    if (!isRestore && activeClients.length > 0) {
      const minClients = activeClients.filter(c => succeededIds.has(c.profileId));
      if (minClients.length > 0) {
        await new Promise(r => setTimeout(r, 300));
        const tinyEnableExpr = `(() => {
          if (window.__pmDeepMinimizeVer !== ${JSON.stringify(DEEP_MINIMIZE_VERSION)} || (typeof window.__pmDeepMinimize !== 'function' && typeof window.__pmDeepMinimizeController !== 'function')) {
            return { needBootstrap: true, ver: window.__pmDeepMinimizeVer || null };
          }
          const fn = typeof window.__pmDeepMinimize === 'function' ? window.__pmDeepMinimize : window.__pmDeepMinimizeController;
          fn(true, { source: 'minimize_all' });
          return { ok: true, ver: window.__pmDeepMinimizeVer };
        })()`;
        await runBatched(minClients, 6, async c => {
          try {
            let needBoot = c.deepMinimizeHealedVer !== DEEP_MINIMIZE_VERSION;
            if (!needBoot) {
              const quickRes = await evaluate(c, tinyEnableExpr, 4500, { priority: 'high', bypassCooldown: true }).catch(() => null);
              if (quickRes && quickRes.ok && quickRes.ver === DEEP_MINIMIZE_VERSION) {
                needBoot = false;
              } else if (quickRes && quickRes.needBootstrap) {
                needBoot = true;
              }
            }
            if (needBoot) {
              await evaluate(c, `(() => {
                if (window.__pmDeepMinimizeVer !== ${JSON.stringify(DEEP_MINIMIZE_VERSION)}) {
                  ${DEEP_MINIMIZE_BOOTSTRAP_JS}
                }
                if (typeof window.__pmDeepMinimize === 'function') window.__pmDeepMinimize(true, { source: 'minimize_all' });
                else if (typeof window.__pmDeepMinimizeController === 'function') window.__pmDeepMinimizeController(true, { source: 'minimize_all' });
                else if (typeof window.setZeroRenderMode === 'function') window.setZeroRenderMode(true, { source: 'minimize_all' });
                else if (typeof window.setLowPowerMode === 'function') window.setLowPowerMode(true, { source: 'minimize_all' });
                return window.__pmDeepMinimizeVer || null;
              })()`, 4500, { priority: 'high', bypassCooldown: true }).then(ver => {
                if (ver === DEEP_MINIMIZE_VERSION) c.deepMinimizeHealedVer = DEEP_MINIMIZE_VERSION;
              }).catch(() => {});
            }
            await send('Emulation.setFocusEmulationEnabled', { enabled: false }, c.sessionId, 2000).catch(() => {});
          } catch (_) {}
        }, 40);
      }
    } else if (isRestore && activeClients.length > 0) {
      await runBatched(activeClients, 6, async c => {
        try {
          await evaluate(c, `(() => {
            if (typeof window.__pmResetScreenSleep === 'function') {
              return window.__pmResetScreenSleep({ pin: false, source: 'restore_all' });
            }
            if (typeof window.__pmDeepMinimize === 'function') return window.__pmDeepMinimize(false, { source: 'restore_all' });
            if (typeof window.__pmDeepMinimizeController === 'function') return window.__pmDeepMinimizeController(false, { source: 'restore_all' });
            if (typeof window.setZeroRenderMode === 'function') return window.setZeroRenderMode(false, { source: 'restore_all' });
            if (typeof window.setLowPowerMode === 'function') return window.setLowPowerMode(false, { source: 'restore_all' });
          })()`, 4500, { priority: 'high', bypassCooldown: true }).catch(() => {});
        } catch (_) {}
      }, 40);
    }

    // Phase 3: Update tracked fleet/client state & defer non-blocking renderer priority adjustment by 2.5s
    if (!isRestore) {
      if (succeededIds.size > 0) {
        deepMinimizeActive = true;
        deepMinimizeSince = Date.now();
        scheduleRendererProcessPriority(true, 2500);
      }
      for (const c of activeClients) {
        if (!succeededIds.has(c.profileId)) continue;
        c.deepMinimized = true;
        c.osWindowState = 'minimized';
        c.userWokeAt = 0;
        if (c.lastGoodState && typeof c.lastGoodState === 'object') {
          c.lastGoodState.deepMinimized = true;
          c.lastGoodState.docHidden = true;
        }
      }
    } else {
      for (const c of activeClients) {
        const wid = targetToWindow.get(c.targetId);
        const finalState = (wid !== undefined && restoredStateByWindowId.get(wid))
          ? restoredStateByWindowId.get(wid)
          : (c.lastNonMinimizedState === 'maximized' ? 'maximized' : 'normal');
        c.deepMinimized = false;
        c.osWindowState = finalState;
        c.userWokeAt = Date.now();
        if (c.lastGoodState && typeof c.lastGoodState === 'object') {
          c.lastGoodState.deepMinimized = false;
          c.lastGoodState.zeroRender = false;
          c.lastGoodState.docHidden = false;
        }
      }
    }

    return { success: true, total: windowMap.size, count, succeededCount: succeededIds.size, skippedCount, clientCount: clients.size, deepMinimizeActive };
  }
  async function minimizeAllWindows() {
    return setAllBrowserWindowsState('minimized');
  }
  async function restoreAllWindows() {
    return setAllBrowserWindowsState('normal');
  }
  async function resetScreenSleepProfile(profileId, opts = {}) {
    const c = clients.get(profileId);
    if (!c || stoppedProfiles.has(profileId)) {
      return { success: false, profileId, error: 'CLIENT_NOT_OPEN', deepMinimizeActive };
    }
    const restoreWindow = opts?.restoreWindow !== false;
    const pin = Boolean(opts?.pin);
    await windowAction(c, 'reset_sleep', { pin, restoreWindow });
    return {
      success: true,
      profileId,
      restored: restoreWindow,
      pinned: pin,
      deepMinimizeActive
    };
  }
  async function resetScreenSleepAll(opts = {}) {
    const restoreWindows = opts?.restoreWindows !== false;
    const pin = Boolean(opts?.pin);
    deepMinimizeActive = false;
    deepMinimizeSince = 0;
    scheduleRendererProcessPriority(false, 0);
    const activeClients = Array.from(clients.values()).filter(c => c && c.targetId && !stoppedProfiles.has(c.profileId));
    let resetCount = 0;
    if (activeClients.length > 0) {
      await runBatched(activeClients, 6, async c => {
        try {
          await windowAction(c, 'reset_sleep', { pin, restoreWindow: restoreWindows });
          resetCount++;
        } catch (_) {}
      }, 40);
    }
    return {
      success: true,
      resetCount,
      total: activeClients.length,
      restored: restoreWindows,
      pinned: pin,
      deepMinimizeActive
    };
  }
  function startProxy(c, port) {
    if (c.server) return;
    c.port = port;
    c.server = http.createServer(async (req, res) => {
      req.setEncoding('utf8');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', '*');
        res.writeHead(204);
        res.end();
        return;
      }
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/__pm_bootstrap.js') {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.writeHead(200);
        res.end(c.pendingBootstrapScript || 'void 0;');
        return;
      }
      const reply = (status, obj) => { res.writeHead(status); res.end(JSON.stringify(obj)); };
      try {
        if (url.pathname === '/api/eval') {
          let code = url.searchParams.get('code');
          let reqTimeoutMs = Number(url.searchParams.get('timeoutMs')) || 0;
          if (req.method === 'POST') {
            let body = '';
            for await (const chunk of req) body += chunk;
            try {
              const parsed = JSON.parse(body);
              code = parsed.code || body;
              if (Number(parsed.timeoutMs) > 0) reqTimeoutMs = Number(parsed.timeoutMs);
            } catch (e) { code = body; }
          }
          if (!code) return reply(400, { error: 'Missing code' });
          const isLiveStateProbe = code.includes('__getClientLiveState') && code.includes('grossZenyGained');
          if (c.outlookFlow && c.outlookFlow.inMainTab) {
            const flow = c.outlookFlow;
            c.stateFailCount = 0;
            c.firstStateFailAt = 0;
            c.evalCooldownUntil = 0;
            if (isLiveStateProbe) {
              const syntheticOutlookState = {
                isOnline: true,
                isBotRunning: false,
                autoLoop: false,
                screenPhase: 'outlook_signup',
                screenPhaseLabel: '📧 สมัครเมล Outlook',
                botStatus: flow.message || (`📧 กำลังสมัครเมล ${flow.username} ในหน้าต่างนี้...`),
                charName: '',
                map: 'Outlook Signup',
                coords: '--',
                weight: '--',
                zeny: null
              };
              c.lastGoodState = syntheticOutlookState;
              c.lastGoodStateAt = Date.now();
              return reply(200, { success: true, result: syntheticOutlookState });
            }
            if (code.includes('window.__authConfig') && code.includes('executeAutoLogin') && !code.includes('const patch =')) {
              return reply(200, {
                success: true,
                result: {
                  username: flow.username || '',
                  password: flow.password || '',
                  serverName: flow.serverName || '',
                  charNameCfg: flow.charName || '',
                  autoResumeBot: true,
                  enabled: true,
                  register: true,
                  registerDone: false,
                  registerError: '',
                  generatedUser: true,
                  outlookReady: false,
                  awaitingEmailOtp: false,
                  lastRejectedOtpCode: '',
                  userEditedAt: 0,
                  serverEditedAt: 0,
                  charEditedAt: 0,
                  verifiedLoginAt: 0,
                  userToggledAt: 0,
                  inGame: false,
                  inWorld: false,
                  charName: '',
                  isEditingAuth: false,
                  registerQueueWaiting: false,
                  registerQueueDismissed: false
                }
              });
            }
            if (code.includes('window.__authConfig') && code.includes('const patch =')) {
              return reply(200, { success: true, result: { success: true } });
            }
            if (code.includes('__setPmRegisterQueueOverlay')) {
              return reply(200, { success: true, result: { success: true } });
            }
          }
          const isBootstrapAccept = isRealSession && code.includes('__pmScriptBootstrap.accept(');
          const isReadyClient = diagnostics.get(c.profileId)?.state === 'ready';
          const thisClientInjecting = Boolean(c.injectionInFlight);
          const nowReq = Date.now();
          const inEvalCooldown = Boolean(isLiveStateProbe && c.evalCooldownUntil && nowReq < c.evalCooldownUntil);
          if (isRealSession && !isBootstrapAccept && (thisClientInjecting || inEvalCooldown)) {
            if (isLiveStateProbe) {
              const fb = buildFallbackStateResult(c, nowReq, 300000);
              if (fb) {
                return reply(200, { success: true, result: fb, cached: true });
              }
              return reply(503, { success: false, error: thisClientInjecting ? 'Client injecting' : 'Client in timeout cooldown' });
            }
          }
          try {
            let evalRes;
            if (isLiveStateProbe) {
              const liveStateCacheTtlMs = deepMinimizeActive ? 9000 : 1800;
              if (isRealSession && isLiveStateCacheFresh(c, liveStateCacheTtlMs, nowReq)) {
                return reply(200, { success: true, result: c.lastGoodState, cached: true });
              }
              if (!c.liveStateEvalPromise) {
                c.liveStateEvalPromise = evaluate(c, code, 8000, { priority: 'low', bypassCooldown: false }).finally(() => {
                  c.liveStateEvalPromise = null;
                });
              }
              evalRes = await c.liveStateEvalPromise;
              c.stateFailCount = 0;
              c.firstStateFailAt = 0;
              c.evalCooldownUntil = 0;
              if (evalRes && typeof evalRes === 'object' && evalRes.botScriptLoaded === false) {
                if (diagnostics.get(c.profileId)?.state === 'ready') {
                  diagnostic(c, 'document-pending', { reason: 'script_missing_on_probe' });
                }
                c.lastGoodState = null;
                c.lastGoodStateAt = 0;
                if (!c.injectionInFlight && !c.retryTimer && (Date.now() - (c.lastMissingScriptHealAt || 0) >= 4000)) {
                  c.lastMissingScriptHealAt = Date.now();
                  c.attempts = 0;
                  injectBot(c).catch(() => {});
                }
              } else if (evalRes && typeof evalRes === 'object') {
                mergeCachedPortraitIntoState(c, evalRes);
                c.lastGoodState = evalRes;
                c.lastGoodStateAt = Date.now();
                c.liveStateCacheBustedAt = 0;
                syncClientDeepMinFromLiveState(c, evalRes);
                // Promote healthy live-state clients directly to 'ready' so slow startup tabs on 25-30+ screen PCs
                // never stay stuck in 'initializing' / 'loading' once the bot is actively running in-game!
                if (evalRes.botScriptLoaded !== false && (evalRes.version || evalRes.screenPhase === 'in_game' || evalRes.isBotRunning)) {
                  c.initialHealthChecked = true;
                  if (!isReadyClient) {
                    diagnostic(c, 'ready', { version: evalRes.version || null, liveHook: true, hud: true });
                  }
                }
                ensureClientFramePacerHealed(c).catch(() => {});
                const storageSyncGapMs = deepMinimizeActive ? 180000 : 60000;
                if (Date.now() - (c.lastStorageSyncAt || 0) > storageSyncGapMs) {
                  c.lastStorageSyncAt = Date.now();
                  syncClientStorage(c).catch(() => {});
                }
              }
            } else if (isRealSession && code.includes('__pmScriptBootstrap.accept(')) {
              const liveH = await health(c, 4000).catch(() => null);
              if (liveH && liveH.version && liveH.liveHook && (liveH.hud || isRealSession)) {
                classify(c, liveH);
                return reply(200, { success: true, result: { success: true, cached: true } });
              }
              if (diagnostics.get(c.profileId)?.state === 'ready') {
                diagnostic(c, 'document-pending', { reason: 'accept_reverify_missing' });
              }
              c.lastGoodState = null;
              c.lastGoodStateAt = 0;
              if (c.injectionInFlightPromise) {
                await c.injectionInFlightPromise.catch(() => {});
                const afterInFlightH = await health(c, 4000).catch(() => null);
                if (afterInFlightH && afterInFlightH.version && afterInFlightH.liveHook && (afterInFlightH.hud || isRealSession)) {
                  classify(c, afterInFlightH);
                  return reply(200, { success: true, result: { success: true } });
                }
              }
              if (c.retryTimer) {
                clearTimeout(c.retryTimer);
                c.retryTimer = null;
              }
              c.attempts = 0;
              await injectBot(c).catch(() => {});
              const afterInjectH = await health(c, 4000).catch(() => null);
              if ((afterInjectH && afterInjectH.version && afterInjectH.liveHook && (afterInjectH.hud || isRealSession)) || diagnostics.get(c.profileId)?.state === 'ready') {
                if (afterInjectH) classify(c, afterInjectH);
                return reply(200, { success: true, result: { success: true } });
              }
              return reply(503, { success: false, error: 'Bot injection pending' });
            } else {
              const actionTimeoutMs = Math.min(Math.max(reqTimeoutMs || 10000, 4000), 300000);
              evalRes = await evaluate(c, code, actionTimeoutMs, { priority: 'normal', bypassCooldown: true });
              c.liveStateCacheBustedAt = Date.now();
              if (isConfigMutationEval(code)) {
                scheduleClientStorageSync(c, 800);
              }
            }
            return reply(200, { success: true, result: evalRes });
          } catch (e) {
            if (isGoneError(e)) { drop(c); return reply(500, { success: false, error: e.message }); }
            if (isLiveStateProbe) {
              const now = Date.now();
              if (!c.firstStateFailAt) c.firstStateFailAt = now;
              c.stateFailCount = (c.stateFailCount || 0) + 1;
              if (c.stateFailCount >= 30 && (now - c.firstStateFailAt) >= 240000) {
                reloadCrashedClient(c, 'state-probe-timeout').catch(() => {});
              }
              const fb = buildFallbackStateResult(c, now, 300000);
              if (fb) {
                return reply(200, { success: true, result: fb, cached: true });
              }
            }
            return reply(500, { success: false, error: e.message });
          }
        }
        if (url.pathname === '/api/state') {
          if (c.outlookFlow && c.outlookFlow.inMainTab) {
            const flow = c.outlookFlow;
            c.stateFailCount = 0;
            c.firstStateFailAt = 0;
            const syntheticOutlookState = {
              isOnline: true,
              isBotRunning: false,
              autoLoop: false,
              screenPhase: 'outlook_signup',
              screenPhaseLabel: '📧 สมัครเมล Outlook',
              botStatus: flow.message || (`📧 กำลังสมัครเมล ${flow.username} ในหน้าต่างนี้...`),
              charName: '',
              map: 'Outlook Signup',
              coords: '--',
              weight: '--',
              zeny: null
            };
            c.lastGoodState = syntheticOutlookState;
            c.lastGoodStateAt = Date.now();
            c.liveStateCacheBustedAt = 0;
            return reply(200, syntheticOutlookState);
          }
          const thisStateInjecting = Boolean(c.injectionInFlight);
          const nowState = Date.now();
          if (isRealSession && (thisStateInjecting || (c.evalCooldownUntil && nowState < c.evalCooldownUntil))) {
            const fb = buildFallbackStateResult(c, nowState, 300000);
            if (fb) {
              return reply(200, fb);
            }
            return reply(503, { success: false, error: thisStateInjecting ? 'Client injecting' : 'Client in timeout cooldown' });
          }
          try {
            const liveStateCacheTtlMs = deepMinimizeActive ? 3500 : 1800;
            if (isRealSession && isLiveStateCacheFresh(c, liveStateCacheTtlMs, nowState) && !c.lastGoodState._compact && !c.lastGoodState.compact) {
              return reply(200, c.lastGoodState);
            }
            if (!c.rawStateEvalPromise) {
              c.rawStateEvalPromise = evaluate(c, `typeof window.__getClientLiveState === 'function' ? window.__getClientLiveState() : null`, 8000, { priority: 'low', bypassCooldown: false }).finally(() => {
                c.rawStateEvalPromise = null;
              });
            }
            const st = await c.rawStateEvalPromise;
            c.stateFailCount = 0;
            c.firstStateFailAt = 0;
            if (st) {
              mergeCachedPortraitIntoState(c, st);
              c.lastGoodState = st;
              c.lastGoodStateAt = Date.now();
              c.liveStateCacheBustedAt = 0;
              syncClientDeepMinFromLiveState(c, st);
              ensureClientFramePacerHealed(c).catch(() => {});
            }
            const storageSyncGapMs = deepMinimizeActive ? 180000 : 60000;
            if (st === null && !c.injectionInFlight && !c.retryTimer) {
              injectBot(c).catch(() => {});
            } else if (st && Date.now() - (c.lastStorageSyncAt || 0) > storageSyncGapMs) {
              c.lastStorageSyncAt = Date.now();
              syncClientStorage(c).catch(() => {});
            }
            return reply(200, st);
          } catch (e) {
            if (isGoneError(e)) { drop(c); return reply(500, { success: false, error: e.message }); }
            const now = Date.now();
            if (!c.firstStateFailAt) c.firstStateFailAt = now;
            c.stateFailCount = (c.stateFailCount || 0) + 1;
            if (c.stateFailCount >= 30 && (now - c.firstStateFailAt) >= 240000) {
              reloadCrashedClient(c, 'state-probe-timeout').catch(() => {});
            }
            const fb = buildFallbackStateResult(c, now, 300000);
            if (fb) {
              return reply(200, fb);
            }
            return reply(500, { success: false, error: e.message });
          }
        }
        if(url.pathname==='/api/browser-status')return reply(200,{success:true,profileId:c.profileId,deviceId:ensureProfileDeviceId(c.profileId),browserContextId:c.browserContextId||null,...diagnostics.get(c.profileId)});
        if (url.pathname === '/api/outlook-flow') {
          let bodyObj = {};
          if (req.method === 'POST') {
            let raw = '';
            for await (const chunk of req) raw += chunk;
            try { bodyObj = JSON.parse(raw || '{}'); } catch (_) { bodyObj = {}; }
          } else {
            bodyObj = Object.fromEntries(url.searchParams.entries());
          }
          const outRes = await handleOutlookFlowRequest(c, bodyObj);
          return reply(200, outRes);
        }
        if (url.pathname === '/api/screenshot') {
          if (!c.sessionId) return reply(503, { success: false, error: 'NO_CDP_SESSION' });
          try {
            const cropMode = String(url.searchParams.get('crop') || '').trim().toLowerCase();
            let clip = undefined;
            if (cropMode === 'xtrade') {
              try {
                const rectRes = await evaluate(c, `(() => {
                  const el = document.querySelector('#sq [data-sq="xtrade"], #sq .xtrade, [data-sq="xtrade"]');
                  if (!el) return null;
                  const r = el.getBoundingClientRect();
                  if (!r || r.width < 40 || r.height < 40) return null;
                  const pad = 42;
                  const x = Math.max(0, Math.floor(r.left - pad));
                  const y = Math.max(0, Math.floor(r.top - pad));
                  const w = Math.min(window.innerWidth - x, Math.ceil(r.width + pad * 2));
                  const h = Math.min(window.innerHeight - y, Math.ceil(r.height + pad * 2));
                  return (w >= 80 && h >= 80) ? { x, y, width: w, height: h, scale: 1 } : null;
                })()`, 2500, false);
                if (rectRes && typeof rectRes === 'object' && rectRes.width >= 80 && rectRes.height >= 80) {
                  clip = rectRes;
                }
              } catch (_) {}
            }
            const shotParams = { format: 'jpeg', quality: 65, fromSurface: true };
            if (clip) shotParams.clip = clip;
            const shot = await send('Page.captureScreenshot', shotParams, c.sessionId, 6500);
            if (!shot || !shot.data) {
              return reply(500, { success: false, error: 'EMPTY_SCREENSHOT' });
            }
            return reply(200, {
              success: true,
              cropped: Boolean(clip),
              dataUrl: 'data:image/jpeg;base64,' + shot.data
            });
          } catch (e) {
            return reply(500, { success: false, error: e.message || 'SCREENSHOT_FAILED' });
          }
        }
        if (url.pathname === '/api/window') {
          await windowAction(c, url.searchParams.get('action'), url.searchParams);
          return reply(200, { success: true });
        }
        reply(200, { name: 'PmheeAether browser-mode client', profileId: c.profileId, endpoints: ['/api/eval', '/api/state', '/api/screenshot', '/api/window', '/api/outlook-flow'] });
      } catch (e) {
        if (isGoneError(e)) drop(c);
        reply(500, { success: false, error: e.message });
      }
    });
    const srv = c.server;
    c.serverListening = false;
    c.proxyListenAttempts = 0;
    const retryDelays = [250, 500, 900, 1500, 2500, 4000, 6000, 8000];
    const tryListen = () => {
      if (clients.get(c.profileId) !== c || c.server !== srv || srv.listening) return;
      try { srv.listen(port, '127.0.0.1'); } catch (_) {}
    };
    srv.on('listening', () => {
      c.serverListening = true;
      c.proxyListenAttempts = 0;
      if (c.proxyListenRetryTimer) {
        clearTimeout(c.proxyListenRetryTimer);
        c.proxyListenRetryTimer = null;
      }
    });
    srv.on('error', e => {
      c.serverListening = false;
      console.warn(`[BrowserMode] port ${port}: ${e.message}`);
      if (e && e.code === 'EADDRINUSE' && clients.get(c.profileId) === c && c.server === srv) {
        const idx = c.proxyListenAttempts || 0;
        if (idx < retryDelays.length) {
          c.proxyListenAttempts = idx + 1;
          const prev = portServers.get(port);
          if (prev && prev !== srv) {
            try { prev.closeIdleConnections && prev.closeIdleConnections(); prev.closeAllConnections && prev.closeAllConnections(); prev.close(); } catch (_) {}
          }
          if (c.proxyListenRetryTimer) clearTimeout(c.proxyListenRetryTimer);
          c.proxyListenRetryTimer = setTimeout(() => {
            c.proxyListenRetryTimer = null;
            tryListen();
          }, retryDelays[idx]);
          c.proxyListenRetryTimer.unref?.();
        }
      }
    });
    const old = portServers.get(port);
    if (old && old !== srv) {
      try {
        old.closeIdleConnections && old.closeIdleConnections();
        old.closeAllConnections && old.closeAllConnections();
        old.close();
      } catch (e) {}
    }
    portServers.set(port, srv);
    tryListen();
  }
  function stopProxy(c) {
    if (c && c.proxyListenRetryTimer) {
      clearTimeout(c.proxyListenRetryTimer);
      c.proxyListenRetryTimer = null;
    }
    if (c && c.server) {
      c.serverListening = false;
      try {
        c.server.closeIdleConnections && c.server.closeIdleConnections();
        c.server.closeAllConnections && c.server.closeAllConnections();
        c.server.close();
      } catch (e) {}
      if (portServers.get(c.port) === c.server) portServers.delete(c.port);
      c.server = null;
    }
  }

  // ---------- public ----------
  const launchingProfiles = new Map(); // profileId -> in-flight Promise
  function launch(profile, opts = {}) {
    const pid = profile && profile.id ? String(profile.id) : '';
    if (pid && launchingProfiles.has(pid)) {
      return launchingProfiles.get(pid);
    }
    const task = (async () => {
      try {
        return await launchOnce(profile, false, opts);
      } catch (e) {
        const msg = String(e && e.message || e);
        const isTransportDead = /CDP closed|CDP not connected|CDP connect|CDP not available|เปิดเบราว์เซอร์ไม่สำเร็จ/i.test(msg);
        const isTargetGone = isGoneError(e);
        if (isTransportDead) {
          // NEVER kill a healthy shared CDP WebSocket if other windows are connected and ws is still OPEN
          if (ws && ws.readyState !== 1) {
            try { ws.close(); } catch (_) {}
            ws = null;
          } else if (ws && clients.size === 0) {
            try { ws.close(); } catch (_) {}
            ws = null;
          }
          await new Promise(r => setTimeout(r, 400));
          const aliveNow = clients.size > 0 || await browserAlive();
          return await launchOnce(profile, !aliveNow && clients.size === 0, opts);
        }
        if (isTargetGone) {
          await new Promise(r => setTimeout(r, 250));
          return await launchOnce(profile, false, { ...opts, skipRediscover: false });
        }
        throw e;
      }
    })();
    if (pid) {
      launchingProfiles.set(pid, task);
      task.finally(() => {
        if (launchingProfiles.get(pid) === task) {
          launchingProfiles.delete(pid);
        }
      }).catch(() => {});
    }
    return task;
  }

  async function launchOnce(profile, forceCleanBrowser = false, opts = {}) {
    stoppedProfiles.delete(profile.id);
    await ensureBrowser(forceCleanBrowser);
    const wasReady = diagnostics.get(profile.id)?.botReady === true;
    const canSkipRediscover = Boolean(
      (opts && opts.skipRediscover) ||
      (ws && ws.readyState === 1 && lastRediscoverSuccessAt > 0 && (Date.now() - lastRediscoverSuccessAt < 4000) && !knownTargets.has(profile.id))
    );
    if (!canSkipRediscover) {
      await rediscover();
    }
    let existing = clients.get(profile.id);
    if (!existing) {
      const { targetInfos } = await send('Target.getTargets', {}, undefined, isRealSession ? 15000 : 30000);
      const customContexts = await getCustomBrowserContexts();
      const allProfiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
      const knownTargetId = knownTargets.get(profile.id);
      const claimedTargets = new Set([...Array.from(clients.values()).map(c => c.targetId), ...Array.from(knownTargets.entries()).filter(([k]) => k !== profile.id).map(([, v]) => v)]);
      const orphans = targetInfos.filter(t => t.type === 'page' && isGameUrl(t.url) && !claimedTargets.has(t.targetId));
      const matchedOrphan = orphans.find(t => knownTargetId && t.targetId === knownTargetId) ||
        ((allProfiles.length <= 1 && orphans.length === 1 && clients.size === 0) ? orphans[0] : null);
      if (matchedOrphan) {
        try {
          const orphanCtx = isKnownProxyTargetContext(matchedOrphan, customContexts) ? matchedOrphan.browserContextId : null;
          existing = await attach(profile.id, matchedOrphan.targetId, true, orphanCtx);
        } catch (_) {}
      }
    }
    const silentBackground = Boolean(opts && opts.silentBackground);
    if (existing) {
      const { targetInfos } = await send('Target.getTargets', {}, undefined, isRealSession ? 15000 : 30000);
      if (targetInfos.some(t => t.targetId === existing.targetId)) {
        if (screenProxy && screenProxy.isEnabled()) {
          const leaseSnap = typeof screenProxy.getProfileLeaseSnapshot === 'function'
            ? screenProxy.getProfileLeaseSnapshot(profile.id)
            : null;
          const isHomeIpLease = Boolean(leaseSnap && (leaseSnap.useHomeIp || leaseSnap.directHomeIp));
          if (isRealSession && !existing.browserContextId && !isHomeIpLease && !knownProxyContexts.has(existing.targetId)) {
            await applyProxyModeToOpenWindows({ onlyProfileIds: [profile.id] }).catch(() => {});
            const migrated = clients.get(profile.id);
            if (migrated && migrated.browserContextId) {
              if (!silentBackground) {
                await windowAction(migrated, 'focus', new URLSearchParams()).catch(() => {});
              }
              return {
                success: true,
                message: 'สลับจอเข้าโหมดแยก IP (Proxy) สำเร็จ',
                alreadyOpen: true,
                recovered: true
              };
            }
          }
          await screenProxy.acquireForProfile(profile.id, { debugPort: profile.debugPort }).catch(() => {});
          rebalanceDeviceGroups(profile.id, true);
        }
        startProxy(existing, profile.debugPort);
        let h = null, reloaded = false;
        try { h = await health(existing); } catch (_) {}
        if (!h && ((existing.stateFailCount || 0) >= 3 || (!existing.lastGoodState && (Date.now() - (existing.createdAt || 0) > 45000)))) {
          reloaded = await reloadCrashedClient(existing, 'launch-recover', true);
          try { h = await health(existing); } catch (_) {}
        }
        if (h && (!h.version || !h.hud)) {
          try {
            await injectBot(existing);
            h = await health(existing).catch(() => null);
          } catch (_) {}
        }
        const isReady = !!(h && h.version && h.hud);
        const recovered = (!wasReady && isReady) || reloaded;
        if (!silentBackground) {
          await windowAction(existing, 'focus', new URLSearchParams()).catch(() => {});
        }
        return {
          success: true,
          message: reloaded ? 'รีเฟรชกู้คืนจอที่ค้างสำเร็จ' : (recovered ? 'กู้คืนและเชื่อมต่อจอเดิมสำเร็จ' : 'หน้าต่างนี้เปิดอยู่แล้ว'),
          alreadyOpen: true,
          recovered
        };
      }
      drop(existing);
    }
    await migrateProfileStorageFromDefaultContext(profile.id);
    let browserContextId = null;
    let tunnelInfo = null;
    if (screenProxy && screenProxy.isEnabled()) {
      tunnelInfo = await screenProxy.acquireForProfile(profile.id, { debugPort: profile.debugPort });
      if (!tunnelInfo || !tunnelInfo.proxyServerUrl || !tunnelInfo.lease || !tunnelInfo.lease.assigned) {
        throw new Error(tunnelInfo?.error || 'ไม่สามารถจอง Proxy IP สำหรับจอนี้ได้ ระบบบล็อคการเปิดจอผ่านเน็ตบ้านอัตโนมัติ');
      }
      try {
        const ctxRes = await send('Target.createBrowserContext', {
          disposeOnDetach: false,
          proxyServer: tunnelInfo.proxyServerUrl,
          proxyBypassList: 'localhost,127.0.0.1'
        });
        browserContextId = ctxRes?.browserContextId || null;
      } catch (e) {
        console.warn(`[BrowserMode] createBrowserContext proxy failed for ${profile.id}: ${e.message}`);
        throw new Error(`สร้างช่องทางแยก Proxy IP ไม่สำเร็จ (${e.message}) — บล็อคการเปิดจอผ่านเน็ตบ้านอัตโนมัติ`);
      }
      if (!browserContextId) {
        throw new Error('สร้าง BrowserContext สำหรับแยก Proxy IP ไม่สำเร็จ — บล็อคการเปิดจอผ่านเน็ตบ้านอัตโนมัติ');
      }
      // Align this profile's Device ID strictly to the IP Group of its newly acquired Proxy IP
      rebalanceDeviceGroups(profile.id, true);
    }
    if (tunnelInfo?.lease?.proxyHost || tunnelInfo?.lease?.ip) {
      await waitSameProxyIpLaunchStagger(tunnelInfo.lease.proxyHost || tunnelInfo.lease.ip);
    }
    const explicitStartMinimized = Boolean(opts && opts.startMinimized === true);
    const baseCreateParams = browserContextId
      ? { url: 'about:blank', newWindow: true, browserContextId }
      : { url: 'about:blank', newWindow: true };
    let createdTarget;
    if (explicitStartMinimized) {
      createdTarget = await send('Target.createTarget', {
        ...baseCreateParams,
        windowState: 'minimized',
        background: true,
        focus: false
      }).catch(async () => {
        return await send('Target.createTarget', {
          ...baseCreateParams,
          background: true
        }).catch(async () => send('Target.createTarget', baseCreateParams));
      });
    } else {
      createdTarget = await send('Target.createTarget', baseCreateParams);
    }
    const { targetId } = createdTarget;
    if (explicitStartMinimized && targetId && !stoppedProfiles.has(profile.id)) {
      try {
        const winInfo = await send('Browser.getWindowForTarget', { targetId }, undefined, 2500).catch(() => null);
        if (winInfo && winInfo.windowId !== undefined && winInfo.bounds?.windowState !== 'minimized') {
          await send('Browser.setWindowBounds', { windowId: winInfo.windowId, bounds: { windowState: 'minimized' } }, undefined, 2500).catch(() => {});
        }
      } catch (_) {}
    }
    const c = await attach(profile.id, targetId, true, browserContextId);
    c.proxyServerUrl = tunnelInfo?.proxyServerUrl || null;
    c.proxyReloadFailStreak = 0;
    c.initialHealthChecked = true;
    if (explicitStartMinimized) {
      c.osWindowState = 'minimized';
    }
    startProxy(c, profile.debugPort);
    if (isRealSession) {
      // Do NOT let a slow upstream proxy stall the 30-screen launch loop or trigger CDP ws.close()
      const navPromise = send('Page.navigate', { url: gameUrl }, c.sessionId, 25000).catch(err => {
        console.warn(`[BrowserMode] Page.navigate delayed/warn (${profile.id}): ${err && err.message || err}`);
      });
      await Promise.race([
        navPromise,
        new Promise(r => setTimeout(r, opts && opts.fastNavigate ? 900 : 2500))
      ]);
    } else {
      await send('Page.navigate', { url: gameUrl }, c.sessionId);
    }
    // Per v2.3.196: Do NOT auto-minimize newly opened windows when deepMinimizeActive is true;
    // only minimize when opts.startMinimized === true was explicitly requested.
    if (explicitStartMinimized && targetId && !stoppedProfiles.has(profile.id)) {
      try {
        const winInfo = await send('Browser.getWindowForTarget', { targetId }, undefined, 2500).catch(() => null);
        if (winInfo && winInfo.windowId !== undefined) {
          c.windowId = winInfo.windowId;
          if (winInfo.bounds && winInfo.bounds.windowState !== 'minimized') {
            await send('Browser.setWindowBounds', { windowId: winInfo.windowId, bounds: { windowState: 'minimized' } }, undefined, 2500).catch(() => {});
          }
          c.osWindowState = 'minimized';
        }
      } catch (_) {}
    }
    for (const targetId of startupPages.splice(0)) await send('Target.closeTarget', { targetId }).catch(() => {});
    const proxyTag = tunnelInfo?.lease?.proxyHost
      ? ` (IP: ${tunnelInfo.lease.ip || tunnelInfo.lease.proxyHost} [${tunnelInfo.lease.slotNo || tunnelInfo.lease.slot || 1}/${tunnelInfo.lease.maxScreens || tunnelInfo.lease.maxSlots || 6}])`
      : '';
    return { success: true, message: `เปิดหน้าต่างเบราว์เซอร์แล้ว${proxyTag}` };
  }
  async function stop(profileId, opts = {}) {
    stoppedProfiles.add(profileId);
    const c = clients.get(profileId);
    const skipStorageSync = Boolean(opts && opts.skipStorageSync === true);
    const fastClose = Boolean(opts && opts.fastClose === true);
    const targetId = c?.targetId || knownTargets.get(profileId);
    const oldCtxId = c?.browserContextId || null;
    if (c) {
      if (fastClose) {
        closeOutlookTab(c).catch(() => {});
      } else {
        await closeOutlookTab(c).catch(() => {});
      }
      if (!skipStorageSync) {
        await syncClientStorage(c, true).catch(() => {});
      }
    }
    knownTargets.delete(profileId); saveKnownTargets();
    if (targetId && knownProxyContexts.delete(targetId)) saveKnownProxyContexts();
    diagnostics.set(profileId, { gameAlive: null, botReady: false, state: 'explicitly-stopped' });
    if (c) drop(c);
    if (screenProxy) {
      if (fastClose) {
        screenProxy.releaseProfile(profileId, 'stopped').catch(() => {});
      } else {
        await screenProxy.releaseProfile(profileId, 'stopped').catch(() => {});
      }
    }
    if (!targetId) return false;
    if (fastClose) {
      connect().then(async () => {
        await send('Target.closeTarget', { targetId }, undefined, 2000).catch(() => {});
        if (oldCtxId) await send('Target.disposeBrowserContext', { browserContextId: oldCtxId }, undefined, 2000).catch(() => {});
      }).catch(() => {});
      return true;
    }
    await connect().then(async () => {
      await send('Target.closeTarget', { targetId }).catch(() => {});
      if (oldCtxId) await send('Target.disposeBrowserContext', { browserContextId: oldCtxId }).catch(() => {});
    }).catch(() => {});
    return true;
  }
  async function stopAll() {
    deepMinimizeActive = false;
    deepMinimizeSince = 0;
    scheduleRendererProcessPriority(false, 0);
    const allPids = new Set([
      ...clients.keys(),
      ...knownTargets.keys(),
      ...((typeof loadProfiles === 'function' ? (loadProfiles() || []) : []).map(p => p && p.id).filter(Boolean))
    ]);
    for (const pid of allPids) {
      await stop(pid).catch(() => {});
    }
    knownTargets.clear();
    saveKnownTargets();
    knownProxyContexts.clear();
    saveKnownProxyContexts();
    await connect().then(async () => {
      const res = await send('Target.getTargets').catch(() => null);
      const infos = Array.isArray(res?.targetInfos) ? res.targetInfos : [];
      for (const t of infos) {
        if (t && t.type === 'page' && t.targetId && (/nightcamp\.app|signup\.live\.com|login\.live\.com|outlook\.live\.com|account\.microsoft\.com/i.test(t.url || '') || t.url === 'about:blank')) {
          await send('Target.closeTarget', { targetId: t.targetId }).catch(() => {});
        }
      }
    }).catch(() => {});
    if (isRealSession && clients.size === 0) {
      const desired = (getSettings() || {}).browserKind || 'chrome';
      await resetIdleBrowserIfKindChanged(desired).catch(() => {});
    }
    return true;
  }
  const isOpen = profileId => clients.has(profileId);
  const hasProxyContext = profileId => {
    const c = clients.get(profileId);
    return Boolean(c && (c.browserContextId || knownProxyContexts.has(c.targetId)));
  };
  function findClientByPort(port) {
    const numPort = Number(port) || 0;
    if (!numPort) return null;
    for (const c of clients.values()) {
      if (c && Number(c.port) === numPort) return c;
    }
    const allProfiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
    const matched = allProfiles.find(p => p && Number(p.debugPort) === numPort);
    return matched ? (clients.get(matched.id) || null) : null;
  }
  function ensureProxyListening(profileId, debugPort) {
    const c = clients.get(profileId);
    if (!c) return false;
    const targetPort = Number(debugPort || c.port) || 0;
    if (!targetPort) return false;
    if (c.server && c.server.listening) return true;
    if (c.server && !c.server.listening) {
      stopProxy(c);
    }
    startProxy(c, targetPort);
    return Boolean(c.server);
  }
  async function evalByPort(port, code, timeoutMs = 8000, opts = undefined) {
    const c = findClientByPort(port);
    if (!c || !c.sessionId) return null;
    const targetPort = Number(port || c.port) || 0;
    if (targetPort && (!c.server || !c.server.listening)) {
      ensureProxyListening(c.profileId, targetPort);
    }
    const isLiveStateProbe = isLiveStateProbeCode(code);
    const evalOpts = normalizeEvalOpts(opts, isLiveStateProbe ? 'low' : 'normal');
    const now = Date.now();
    const isReadyClient = diagnostics.get(c.profileId)?.state === 'ready';

    if (isLiveStateProbe && isRealSession) {
      const thisClientInjecting = Boolean(c.injectionInFlight);
      const inEvalCooldown = Boolean(
        evalOpts.priority === 'low' &&
        !evalOpts.bypassCooldown &&
        c.evalCooldownUntil &&
        now < c.evalCooldownUntil
      );
      if (thisClientInjecting || inEvalCooldown) {
        const fb = buildFallbackStateResult(c, now, 300000);
        if (fb) {
          return { success: true, result: fb, cached: true };
        }
        return { success: false, skipped: true, error: thisClientInjecting ? 'Client injecting' : 'Client in timeout cooldown' };
      }
      const liveStateCacheTtlMs = deepMinimizeActive ? 3500 : 1800;
      if (isLiveStateCacheFresh(c, liveStateCacheTtlMs, now)) {
        return { success: true, result: c.lastGoodState, cached: true };
      }
    } else if (evalOpts.priority === 'low' && !evalOpts.bypassCooldown && isRealSession && c.evalCooldownUntil && now < c.evalCooldownUntil) {
      return { success: false, skipped: true, error: 'Client in timeout cooldown' };
    }

    try {
      let result;
      if (isLiveStateProbe) {
        const probeKey = isNightcampLiveStateProbeCode(code) ? 'liveStateEvalPromise' : 'rawStateEvalPromise';
        if (!c[probeKey]) {
          c[probeKey] = evaluate(c, code, Number(timeoutMs) || 8000, evalOpts).finally(() => {
            c[probeKey] = null;
          });
        }
        result = await c[probeKey];
        c.stateFailCount = 0;
        c.firstStateFailAt = 0;
        c.evalCooldownUntil = 0;
        if (result && typeof result === 'object' && result.botScriptLoaded === false) {
          if (isReadyClient) {
            diagnostic(c, 'document-pending', { reason: 'script_missing_on_probe' });
          }
          c.lastGoodState = null;
          c.lastGoodStateAt = 0;
          if (!c.injectionInFlight && !c.retryTimer && (Date.now() - (c.lastMissingScriptHealAt || 0) >= 4000)) {
            c.lastMissingScriptHealAt = Date.now();
            c.attempts = 0;
            injectBot(c).catch(() => {});
          }
        } else if (result && typeof result === 'object') {
          mergeCachedPortraitIntoState(c, result);
          c.lastGoodState = result;
          c.lastGoodStateAt = Date.now();
          c.liveStateCacheBustedAt = 0;
          syncClientDeepMinFromLiveState(c, result);
          if (result.botScriptLoaded !== false && (result.version || result.screenPhase === 'in_game' || result.isBotRunning)) {
            c.initialHealthChecked = true;
            if (!isReadyClient) {
              diagnostic(c, 'ready', { version: result.version || null, liveHook: true, hud: true });
            }
          }
          ensureClientFramePacerHealed(c).catch(() => {});
        }
      } else {
        result = await evaluate(c, code, Number(timeoutMs) || 8000, evalOpts);
        c.liveStateCacheBustedAt = Date.now();
        if (isConfigMutationEval(code)) {
          scheduleClientStorageSync(c, 800);
        }
      }
      return { success: true, result };
    } catch (e) {
      if (isGoneError(e)) {
        drop(c);
        return { success: false, error: e.message || String(e) };
      }
      if (isLiveStateProbe) {
        const failNow = Date.now();
        if (!c.firstStateFailAt) c.firstStateFailAt = failNow;
        c.stateFailCount = (c.stateFailCount || 0) + 1;
        if (c.stateFailCount >= 30 && (failNow - c.firstStateFailAt) >= 240000) {
          reloadCrashedClient(c, 'state-probe-timeout').catch(() => {});
        }
        const fb = buildFallbackStateResult(c, failNow, 300000);
        if (fb) {
          return { success: true, result: fb, cached: true };
        }
      }
      return { success: false, error: e.message || String(e) };
    }
  }

  async function isClientRendererResponsive(c, timeoutMs = 4500) {
    if (!c || !c.sessionId) return false;
    try {
      await send('Page.getFrameTree', {}, c.sessionId, timeoutMs);
      return true;
    } catch (_) {
      return false;
    }
  }

  async function recreateProxyContextForClient(c, profile, tunnelInfo, reason = 'proxy-recover', opts = {}) {
    // goDirect moves the window OFF its proxy and onto this machine's own connection. There was no
    // way to express that before: the guard below refused anything without a proxyServerUrl, so no
    // code path anywhere could take an already-open window back to a direct connection. That is why
    // the home-IP escape never changed anything — measured on จอ 22 and จอ 23, whose egress stayed
    // on their proxies for the entire hold.
    const goDirect = Boolean(tunnelInfo && tunnelInfo.__direct === true);
    if (!c || !c.profileId || (!goDirect && (!tunnelInfo || !tunnelInfo.proxyServerUrl))) {
      return { ok: false, error: 'Missing client or tunnelInfo' };
    }
    const pid = c.profileId;
    const oldTargetId = c.targetId;
    const oldCtxId = c.browserContextId || null;
    const isHung = Boolean(opts?.isHung || /hung/i.test(String(reason || '')));
    let newTargetId = null;
    let browserContextId = null;
    try {
      if (isHung) {
        await Promise.race([syncClientStorage(c).catch(() => {}), new Promise(r => setTimeout(r, 1200))]);
      } else {
        await syncClientStorage(c, true).catch(() => {});
      }
      let savedBounds = null;
      let savedCookies = [];
      try {
        const liveOld = await getLiveWindowBounds(oldTargetId, c.windowId, isHung ? 1500 : 3000);
        if (liveOld && liveOld.bounds) savedBounds = liveOld.bounds;
      } catch (_) {}
      const priorSavedState = String(savedBounds?.windowState || '').toLowerCase();
      const priorWasMinimized = Boolean(
        priorSavedState === 'minimized' ||
        c.osWindowState === 'minimized' ||
        c.deepMinimized
      );
      const priorWasMaximized = Boolean(
        !priorWasMinimized &&
        (priorSavedState === 'maximized' || c.osWindowState === 'maximized')
      );
      const priorLastNonMinimizedState = priorWasMaximized
        ? 'maximized'
        : (c.lastNonMinimizedState === 'maximized' ? 'maximized' : 'normal');
      const priorOsWindowState = priorWasMaximized
        ? 'maximized'
        : (priorWasMinimized ? 'minimized' : (priorSavedState === 'fullscreen' ? 'fullscreen' : (c.osWindowState || 'normal')));
      const priorUserWokeAt = Number(c.userWokeAt) || 0;
      const priorDeepMinimized = Boolean(c.deepMinimized);

      try {
        const cookiePromise = send('Network.getCookies', { urls: [gameUrl] }, c.sessionId, isHung ? 1200 : 3000).catch(() => null);
        const cookieRes = isHung
          ? await Promise.race([cookiePromise, new Promise(r => setTimeout(() => r(null), 1200))])
          : await cookiePromise;
        if (Array.isArray(cookieRes?.cookies)) savedCookies = cookieRes.cookies;
      } catch (_) {}
      // A context created with no proxyServer uses the browser's own connection, which is the home
      // IP. That is the whole of "going direct".
      const ctxRes = await send('Target.createBrowserContext', goDirect
        ? { disposeOnDetach: false }
        : {
          disposeOnDetach: false,
          proxyServer: tunnelInfo.proxyServerUrl,
          proxyBypassList: 'localhost,127.0.0.1'
        });
      browserContextId = ctxRes?.browserContextId || null;
      if (!browserContextId) {
        throw new Error('CREATE_BROWSER_CONTEXT_FAILED');
      }
      if (savedCookies.length > 0) {
        await send('Storage.setCookies', { cookies: savedCookies, browserContextId }, undefined, 3000).catch(() => {});
      }
      let created = null;
      const wantBg = !(opts && opts.bringToFront === true);
      if (priorWasMinimized) {
        created = await send('Target.createTarget', {
          url: 'about:blank',
          newWindow: true,
          browserContextId,
          windowState: 'minimized',
          background: true,
          focus: false
        }).catch(async () => {
          return await send('Target.createTarget', {
            url: 'about:blank',
            newWindow: true,
            browserContextId,
            background: true,
            focus: false
          }).catch(async () => {
            return await send('Target.createTarget', {
              url: 'about:blank',
              newWindow: true,
              browserContextId,
              background: true
            }).catch(async () => {
              return await send('Target.createTarget', {
                url: 'about:blank',
                newWindow: true,
                browserContextId
              });
            });
          });
        });
      } else if (wantBg) {
        created = await send('Target.createTarget', {
          url: 'about:blank',
          newWindow: true,
          browserContextId,
          background: true,
          focus: false
        }).catch(async () => {
          return await send('Target.createTarget', {
            url: 'about:blank',
            newWindow: true,
            browserContextId,
            background: true
          }).catch(async () => {
            return await send('Target.createTarget', {
              url: 'about:blank',
              newWindow: true,
              browserContextId
            });
          });
        });
      } else {
        created = await send('Target.createTarget', { url: 'about:blank', newWindow: true, browserContextId });
      }
      newTargetId = created?.targetId || null;
      if (!newTargetId) throw new Error('CREATE_TARGET_FAILED');
      let newWinId = null;
      if (priorWasMinimized) {
        try {
          const winRes = await send('Browser.getWindowForTarget', { targetId: newTargetId }, undefined, 3000).catch(() => null);
          if (winRes && winRes.windowId !== undefined) {
            newWinId = winRes.windowId;
            if (winRes.bounds?.windowState !== 'minimized') {
              await send('Browser.setWindowBounds', { windowId: newWinId, bounds: { windowState: 'minimized' } }, undefined, 3000).catch(() => {});
            }
          }
        } catch (_) {}
      }
      // Only drop the old client AFTER the new target exists and attaches cleanly
      stopProxy(c);
      await new Promise(r => setTimeout(r, 80));
      // Update knownDirectContexts BEFORE attach() so attach() sees it is direct and does not
      // pollute _browser_proxy_contexts.json with direct Home-IP targets.
      if (goDirect) knownDirectContexts.set(newTargetId, browserContextId);
      else knownDirectContexts.delete(newTargetId);
      if (oldTargetId) knownDirectContexts.delete(oldTargetId);
      saveKnownDirectContexts();
      const newClient = await attach(pid, newTargetId, false, browserContextId);
      newClient.proxyServerUrl = goDirect ? null : tunnelInfo.proxyServerUrl;
      // Mark the context as direct. Without this the null proxyServerUrl reads as "no proxy to
      // compare", the already-in-the-right-context test passes, and the screen can never be moved
      // back onto a proxy: measured four screens stranded on the home IP after their escape.
      newClient.isDirectContext = goDirect === true;
      newClient.proxyReloadFailStreak = 0;
      newClient.osWindowState = priorOsWindowState;
      newClient.lastNonMinimizedState = priorLastNonMinimizedState;
      newClient.userWokeAt = priorUserWokeAt;
      newClient.deepMinimized = priorDeepMinimized;
      if (newWinId !== null) newClient.windowId = newWinId;
      c.generation++;
      clearTimeout(c.retryTimer);
      c.retryTimer = null;
      startProxy(newClient, profile.debugPort);
      try {
        const winRes = (newWinId !== null)
          ? { windowId: newWinId }
          : await send('Browser.getWindowForTarget', { targetId: newTargetId }, undefined, 3000).catch(() => null);
        const resolvedWinId = winRes?.windowId;
        if (resolvedWinId !== undefined && resolvedWinId !== null) {
          newClient.windowId = resolvedWinId;
          if (priorWasMinimized) {
            await send('Browser.setWindowBounds', { windowId: resolvedWinId, bounds: { windowState: 'minimized' } }, undefined, 3000).catch(() => {});
            const minGuard = setTimeout(() => {
              if (clients.get(pid) !== newClient || newClient.userWokeAt || newClient.osWindowState !== 'minimized') return;
              send('Browser.getWindowBounds', { windowId: resolvedWinId }, undefined, 2500).then(res => {
                if (res && res.bounds && res.bounds.windowState !== 'minimized') {
                  send('Browser.setWindowBounds', { windowId: resolvedWinId, bounds: { windowState: 'minimized' } }, undefined, 2500).catch(() => {});
                }
              }).catch(() => {});
            }, 200);
            minGuard.unref?.();
          } else if (priorWasMaximized) {
            await send('Browser.setWindowBounds', { windowId: resolvedWinId, bounds: { windowState: 'maximized' } }, undefined, 3000).catch(() => {});
          } else if (savedBounds && isValidRestorableBounds(savedBounds)) {
            await send('Browser.setWindowBounds', { windowId: resolvedWinId, bounds: { windowState: 'normal' } }, undefined, 3000).catch(() => {});
            await send('Browser.setWindowBounds', {
              windowId: resolvedWinId,
              bounds: {
                left: savedBounds.left,
                top: savedBounds.top,
                width: savedBounds.width,
                height: savedBounds.height
              }
            }, undefined, 3000).catch(() => {});
          }
        }
      } catch (_) {}
      if (tunnelInfo?.lease?.proxyHost || tunnelInfo?.lease?.ip) {
        await waitSameProxyIpLaunchStagger(tunnelInfo.lease.proxyHost || tunnelInfo.lease.ip);
      }
      if (isRealSession) {
        const navPromise = send('Page.navigate', { url: gameUrl }, newClient.sessionId, 25000).catch(() => {});
        await Promise.race([navPromise, new Promise(r => setTimeout(r, 2000))]);
      } else {
        await send('Page.navigate', { url: gameUrl }, newClient.sessionId);
      }
      const postNavTimer = setTimeout(() => {
        if (clients.get(pid) !== newClient || stoppedProfiles.has(pid)) return;
        newClient.evalCooldownUntil = 0;
        ensureSessionHooks(newClient.sessionId, pid, newClient).finally(() => injectBot(newClient).catch(() => {}));
      }, 1800);
      postNavTimer.unref?.();
      let proxyCtxChanged = false;
      if (oldTargetId && knownProxyContexts.delete(oldTargetId)) proxyCtxChanged = true;
      if (goDirect && knownProxyContexts.delete(newTargetId)) proxyCtxChanged = true;
      if (proxyCtxChanged) saveKnownProxyContexts();
      await send('Target.closeTarget', { targetId: oldTargetId }).catch(() => {});
      if (oldCtxId && oldCtxId !== browserContextId) {
        await send('Target.disposeBrowserContext', { browserContextId: oldCtxId }).catch(() => {});
      }
      return {
        ok: true,
        reason,
        newClient,
        newTargetId,
        browserContextId,
        proxyHost: tunnelInfo?.lease?.proxyHost || null
      };
    } catch (e) {
      if (newTargetId) await send('Target.closeTarget', { targetId: newTargetId }).catch(() => {});
      if (browserContextId) await send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
      if (clients.get(pid) === c && !c.server) {
        startProxy(c, profile.debugPort);
      }
      return { ok: false, error: e.message || String(e) };
    }
  }

  async function recreateDirectTabForClient(c, profile, reason = 'direct-recover', opts = {}) {
    if (!c || !c.profileId) {
      return { ok: false, error: 'Missing client' };
    }
    const pid = c.profileId;
    const oldTargetId = c.targetId;
    const isHung = Boolean(opts?.isHung || /hung/i.test(String(reason || '')));
    let newTargetId = null;
    let newClient = null;
    try {
      if (isHung) {
        await Promise.race([syncClientStorage(c).catch(() => {}), new Promise(r => setTimeout(r, 1200))]);
      } else {
        await syncClientStorage(c, true).catch(() => {});
      }
      let savedBounds = null;
      try {
        const liveOld = await getLiveWindowBounds(oldTargetId, c.windowId, isHung ? 1500 : 2000);
        if (liveOld && liveOld.bounds) savedBounds = liveOld.bounds;
      } catch (_) {}
      const priorSavedState = String(savedBounds?.windowState || '').toLowerCase();
      const priorWasMinimized = Boolean(
        priorSavedState === 'minimized' ||
        c.osWindowState === 'minimized' ||
        c.deepMinimized
      );
      const priorWasMaximized = Boolean(
        !priorWasMinimized &&
        (priorSavedState === 'maximized' || c.osWindowState === 'maximized')
      );
      const priorLastNonMinimizedState = priorWasMaximized
        ? 'maximized'
        : (c.lastNonMinimizedState === 'maximized' ? 'maximized' : 'normal');
      const priorOsWindowState = priorWasMinimized
        ? 'minimized'
        : (priorWasMaximized ? 'maximized' : (priorSavedState === 'fullscreen' ? 'fullscreen' : (c.osWindowState || 'normal')));
      const priorUserWokeAt = Number(c.userWokeAt) || 0;
      const priorDeepMinimized = Boolean(c.deepMinimized);

      let created = null;
      const wantBg = !(opts && opts.bringToFront === true);
      if (priorWasMinimized) {
        created = await send('Target.createTarget', {
          url: 'about:blank',
          newWindow: true,
          windowState: 'minimized',
          background: true,
          focus: false
        }).catch(async () => {
          return await send('Target.createTarget', {
            url: 'about:blank',
            newWindow: true,
            background: true,
            focus: false
          }).catch(async () => {
            return await send('Target.createTarget', {
              url: 'about:blank',
              newWindow: true,
              background: true
            }).catch(async () => {
              return await send('Target.createTarget', { url: 'about:blank', newWindow: true });
            });
          });
        });
      } else if (wantBg) {
        created = await send('Target.createTarget', {
          url: 'about:blank',
          newWindow: true,
          background: true,
          focus: false
        }).catch(async () => {
          return await send('Target.createTarget', {
            url: 'about:blank',
            newWindow: true,
            background: true
          }).catch(async () => {
            return await send('Target.createTarget', { url: 'about:blank', newWindow: true });
          });
        });
      } else {
        created = await send('Target.createTarget', { url: 'about:blank', newWindow: true });
      }
      newTargetId = created?.targetId || null;
      if (!newTargetId) throw new Error('CREATE_TARGET_FAILED');
      let newWinId = null;
      if (priorWasMinimized) {
        try {
          const winRes = await send('Browser.getWindowForTarget', { targetId: newTargetId }, undefined, 3000).catch(() => null);
          if (winRes && winRes.windowId !== undefined) {
            newWinId = winRes.windowId;
            if (winRes.bounds?.windowState !== 'minimized') {
              await send('Browser.setWindowBounds', { windowId: newWinId, bounds: { windowState: 'minimized' } }, undefined, 3000).catch(() => {});
            }
          }
        } catch (_) {}
      }
      stopProxy(c);
      await new Promise(r => setTimeout(r, 80));
      newClient = await attach(pid, newTargetId, false, null);
      newClient.proxyServerUrl = null;
      newClient.proxyReloadFailStreak = 0;
      newClient.osWindowState = priorOsWindowState;
      newClient.lastNonMinimizedState = priorLastNonMinimizedState;
      newClient.userWokeAt = priorUserWokeAt;
      newClient.deepMinimized = priorDeepMinimized;
      if (newWinId !== null) newClient.windowId = newWinId;
      c.generation++;
      clearTimeout(c.retryTimer);
      c.retryTimer = null;
      startProxy(newClient, profile.debugPort);
      try {
        const winRes = (newWinId !== null)
          ? { windowId: newWinId }
          : await send('Browser.getWindowForTarget', { targetId: newTargetId }, undefined, 3000).catch(() => null);
        const resolvedWinId = winRes?.windowId;
        if (resolvedWinId !== undefined && resolvedWinId !== null) {
          newClient.windowId = resolvedWinId;
          if (priorWasMinimized) {
            await send('Browser.setWindowBounds', { windowId: resolvedWinId, bounds: { windowState: 'minimized' } }, undefined, 3000).catch(() => {});
          } else if (priorWasMaximized) {
            await send('Browser.setWindowBounds', { windowId: resolvedWinId, bounds: { windowState: 'maximized' } }, undefined, 3000).catch(() => {});
          } else if (savedBounds && isValidRestorableBounds(savedBounds)) {
            await send('Browser.setWindowBounds', { windowId: resolvedWinId, bounds: { windowState: 'normal' } }, undefined, 3000).catch(() => {});
            await send('Browser.setWindowBounds', {
              windowId: resolvedWinId,
              bounds: {
                left: savedBounds.left,
                top: savedBounds.top,
                width: savedBounds.width,
                height: savedBounds.height
              }
            }, undefined, 3000).catch(() => {});
          }
        }
      } catch (_) {}
      if (isRealSession) {
        const navPromise = send('Page.navigate', { url: gameUrl }, newClient.sessionId, 25000).catch(() => {});
        await Promise.race([navPromise, new Promise(r => setTimeout(r, 2000))]);
      } else {
        await send('Page.navigate', { url: gameUrl }, newClient.sessionId);
      }
      const postNavTimer = setTimeout(() => {
        if (clients.get(pid) !== newClient || stoppedProfiles.has(pid)) return;
        newClient.evalCooldownUntil = 0;
        ensureSessionHooks(newClient.sessionId, pid, newClient).finally(() => injectBot(newClient).catch(() => {}));
      }, 1800);
      postNavTimer.unref?.();
      let proxyCtxChanged = false;
      if (oldTargetId && knownProxyContexts.delete(oldTargetId)) proxyCtxChanged = true;
      if (newTargetId && knownProxyContexts.delete(newTargetId)) proxyCtxChanged = true;
      if (proxyCtxChanged) saveKnownProxyContexts();
      let directCtxChanged = false;
      if (oldTargetId && knownDirectContexts.delete(oldTargetId)) directCtxChanged = true;
      if (newTargetId && knownDirectContexts.delete(newTargetId)) directCtxChanged = true;
      if (directCtxChanged) saveKnownDirectContexts();
      await send('Target.closeTarget', { targetId: oldTargetId }).catch(() => {});
      return {
        ok: true,
        reason,
        newClient,
        newTargetId,
        browserContextId: null,
        proxyHost: null
      };
    } catch (e) {
      if ((newClient && clients.get(pid) === newClient) || (newTargetId && knownTargets.get(pid) === newTargetId)) {
        clients.set(pid, c);
        if (oldTargetId) {
          knownTargets.set(pid, oldTargetId);
          saveKnownTargets();
        }
      }
      if (clients.get(pid) === c && !c.server && profile?.debugPort) {
        startProxy(c, profile.debugPort);
      }
      if (newTargetId) await send('Target.closeTarget', { targetId: newTargetId }).catch(() => {});
      return { ok: false, error: e.message || String(e) };
    }
  }

  async function reloadProfilePage(profileId, opts = {}) {
    const c = clients.get(profileId);
    if (!c || stoppedProfiles.has(profileId)) {
      return { success: false, error: 'หน้าต่างเกมนี้ยังไม่ได้เปิดอยู่' };
    }
    const lastGoodAgeMs = c.lastGoodStateAt ? Math.max(0, Date.now() - Number(c.lastGoodStateAt)) : Infinity;
    let verifiedUnresponsiveForForce = false;
    if (opts && opts.autoRecover === true && c.lastGoodState && c.lastGoodState.screenPhase === 'in_game' && lastGoodAgeMs < 90000) {
      if (!opts.forceRecreateTab) {
        return { success: false, skipped: 'in_game_immune', error: 'จออยู่ในเกม (in_game) — ข้ามการกู้จออัตโนมัติ' };
      }
      const responsiveNow = await isClientRendererResponsive(c, 3000);
      if (responsiveNow) {
        return { success: false, skipped: 'in_game_immune', error: 'จออยู่ในเกม (in_game) และยังตอบสนองปกติ — ข้ามการกู้จออัตโนมัติ' };
      }
      verifiedUnresponsiveForForce = true;
    }
    const allProfiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
    const profile = allProfiles.find(p => p && p.id === profileId) || { id: profileId, debugPort: c.port || 48876 };

    let targetUrl = '';
    try {
      const tRes = await send('Target.getTargets', {}, undefined, 3000);
      const tInfo = Array.isArray(tRes?.targetInfos) ? tRes.targetInfos.find(t => t && t.targetId === c.targetId) : null;
      if (tInfo && typeof tInfo.url === 'string') targetUrl = tInfo.url;
    } catch (_) {}

    let isNetErrorPage = !targetUrl || /^(chrome-error:\/\/|about:blank|data:)/i.test(targetUrl);
    let isInGame = false;
    let probeTimedOut = false;
    let isRendererHung = false;
    if (opts && opts.forceRecreateTab === true && !isNetErrorPage) {
      isRendererHung = verifiedUnresponsiveForForce ? true : !(await isClientRendererResponsive(c, 3000));
    }
    if (!isNetErrorPage && !isRendererHung) {
      try {
        const probe = await evaluate(c, `(() => {
          const href = String(window.location?.href || '');
          const text = String(document.body?.innerText || '').slice(0, 1200);
          const hasGameCanvas = Boolean(document.querySelector('canvas'));
          let livePhase = '';
          try {
            if (typeof window.__getClientLiveState === 'function') {
              livePhase = String(window.__getClientLiveState({ compact: true })?.screenPhase || '');
            }
          } catch (_) {}
          const charSelectVisible = Boolean(document.querySelector('body > .cs-root:not([hidden])'));
          const inWorld = Boolean(
            livePhase === 'in_game' ||
            window.NC?.Online?.char ||
            window.NC?.Online?.inWorld ||
            (window.NC?.Online?.status === 'online' && window.NC?.game?.player && window.NC?.game?.mapId && !charSelectVisible)
          );
          return { href, text, hasGameCanvas, inWorld, livePhase };
        })()`, 2000, true);
        if (probe && typeof probe === 'object') {
          if (/^(chrome-error:\/\/|about:blank|data:)/i.test(probe.href || '')) {
            isNetErrorPage = true;
          } else if (/ERR_PROXY_|ERR_TUNNEL_|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_TIMED_OUT|ERR_CONNECTION_RESET|ERR_TIMED_OUT|ไม่มีอินเทอร์เน็ต|ไม่มีอินเตอร์เน็ต|No internet|ไม่สามารถเข้าถึงเว็บไซต์นี้|ไม่สามารถเชื่อมต่อพร็อกซี|This site can.t be reached/i.test(probe.text || '')) {
            isNetErrorPage = true;
          }
          isInGame = Boolean(!isNetErrorPage && (probe.inWorld || probe.livePhase === 'in_game'));
        }
      } catch (_) {
        probeTimedOut = true;
      }
    }

    if (!isRendererHung && !isNetErrorPage && probeTimedOut) {
      const responsive = await isClientRendererResponsive(c, 2000);
      if (!responsive) isRendererHung = true;
    }

    if (opts && opts.autoRecover === true && isInGame) {
      return { success: false, skipped: 'in_game_immune', error: 'จออยู่ในเกม (in_game) — ข้ามการกู้จออัตโนมัติ' };
    }

    let repair = null;
    if (screenProxy && (screenProxy.isEnabled() || (typeof screenProxy.hasSignupOnlyLease === 'function' && screenProxy.hasSignupOnlyLease(profileId)))) {
      if (typeof screenProxy.verifyOrRepairProfileProxy === 'function') {
        repair = await screenProxy.verifyOrRepairProfileProxy(profileId, {
          debugPort: profile.debugPort,
          allowAutoRotate: opts.allowAutoRotate !== false,
          singleScreenOnly: Boolean(opts.singleScreenOnly),
          forceRotateIfDegraded: Boolean(opts.forceRotateIfDegraded),
          forceRotate: Boolean(opts.forceRotate),
          allGroupMembersStuck: Boolean(opts.allGroupMembersStuck)
        }).catch(err => ({ ok: false, error: err?.message || 'PROXY_REPAIR_FAILED' }));
      }
    }

    const proxyIsActive = Boolean(repair && repair.proxyServerUrl && repair.mode !== 'direct' && repair.mode !== 'home-ip');
    const hasExistingProxyCtx = Boolean(c.browserContextId && c.proxyServerUrl);
    const portMismatched = Boolean(hasExistingProxyCtx && repair?.proxyServerUrl && c.proxyServerUrl !== repair.proxyServerUrl);
    const needRecreateContext = Boolean(
      isRendererHung || (
        proxyIsActive && (
          isNetErrorPage ||
          repair.rotated === true ||
          portMismatched ||
          opts?.forceRecreateContext === true ||
          (Number(c.proxyReloadFailStreak || 0) >= 1 && !isInGame)
        )
      )
    );

    if (needRecreateContext && !migratingProxyProfiles.has(profileId)) {
      migratingProxyProfiles.add(profileId);
      try {
        if (proxyIsActive || hasExistingProxyCtx) {
          const leaseSnap = typeof screenProxy?.getProfileLeaseSnapshot === 'function'
            ? screenProxy.getProfileLeaseSnapshot(profileId)
            : null;
          const recRes = await recreateProxyContextForClient(
            c,
            profile,
            { proxyServerUrl: repair?.proxyServerUrl || c.proxyServerUrl, lease: leaseSnap },
            isRendererHung ? 'auto-recover-hung-proxy' : (opts?.autoRecover ? 'auto-recover-proxy' : 'reload-proxy-recover'),
            { isHung: isRendererHung }
          );
          if (recRes && recRes.ok) {
            return {
              success: true,
              recreatedContext: true,
              recreatedTab: true,
              rendererHung: isRendererHung,
              rotated: Boolean(repair?.rotated),
              rotatedIp: repair?.rotated ? (repair.ip || null) : null,
              previousIp: repair?.previousIp || null,
              ip: repair?.ip || leaseSnap?.ip || null,
              customGroupProtected: Boolean(repair?.customGroupProtected),
              message: repair?.rotated
                ? `🔄 เปลี่ยน Proxy IP ใหม่ (${repair.ip}) และสร้างแท็บเกมใหม่แล้ว`
                : (isRendererHung
                    ? '🔄 ตรวจพบแท็บเกมค้างไม่ตอบสนอง — ปิดและสร้างแท็บใหม่บน IP เดิมแล้ว'
                    : '🔄 รีเซ็ตช่องทาง Proxy และรีเฟรชหน้าจอใหม่แล้ว')
            };
          }
        } else {
          const recRes = await recreateDirectTabForClient(
            c,
            profile,
            isRendererHung ? 'auto-recover-hung-direct' : 'reload-direct-recover',
            { isHung: isRendererHung }
          );
          if (recRes && recRes.ok) {
            return {
              success: true,
              recreatedContext: false,
              recreatedTab: true,
              rendererHung: isRendererHung,
              rotated: false,
              rotatedIp: null,
              previousIp: null,
              ip: null,
              customGroupProtected: false,
              message: '🔄 ตรวจพบแท็บเกมค้างไม่ตอบสนอง — ปิดและสร้างแท็บใหม่แล้ว'
            };
          }
        }
      } finally {
        migratingProxyProfiles.delete(profileId);
      }
    }

    c.proxyReloadFailStreak = Number(c.proxyReloadFailStreak || 0) + 1;
    c.evalCooldownUntil = 0;
    c.generation++;
    c.documentId = null;
    c.attempts = 0;
    clearTimeout(c.retryTimer);
    c.retryTimer = null;

    if (!isNetErrorPage && !isRendererHung && !probeTimedOut) {
      await Promise.race([syncClientStorage(c, true).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
    }
    await ensureSessionHooks(c.sessionId, profileId, c).catch(() => {});
    let navigated = false;
    let reloadFailed = false;
    if (isNetErrorPage || (targetUrl && !isGameUrl(targetUrl))) {
      try {
        await send('Page.navigate', { url: gameUrl }, c.sessionId, isRealSession ? 8000 : 12000);
        navigated = true;
      } catch (_) {
        reloadFailed = true;
      }
    } else {
      try {
        await send('Page.reload', { ignoreCache: true }, c.sessionId, isRealSession ? 5000 : 10000);
        navigated = true;
      } catch (_) {
        try {
          await send('Page.navigate', { url: gameUrl }, c.sessionId, isRealSession ? 8000 : 12000);
          navigated = true;
        } catch (__) {
          reloadFailed = true;
        }
      }
    }

    if (reloadFailed && !migratingProxyProfiles.has(profileId)) {
      migratingProxyProfiles.add(profileId);
      try {
        if (proxyIsActive || hasExistingProxyCtx) {
          const leaseSnap = typeof screenProxy?.getProfileLeaseSnapshot === 'function'
            ? screenProxy.getProfileLeaseSnapshot(profileId)
            : null;
          const recRes = await recreateProxyContextForClient(
            c,
            profile,
            { proxyServerUrl: repair?.proxyServerUrl || c.proxyServerUrl, lease: leaseSnap },
            'reload-fallback-hung-proxy',
            { isHung: true }
          );
          if (recRes && recRes.ok) {
            return {
              success: true,
              recreatedContext: true,
              recreatedTab: true,
              rendererHung: true,
              rotated: Boolean(repair?.rotated),
              rotatedIp: repair?.rotated ? (repair.ip || null) : null,
              previousIp: repair?.previousIp || null,
              ip: repair?.ip || leaseSnap?.ip || null,
              customGroupProtected: Boolean(repair?.customGroupProtected),
              message: '🔄 รีโหลดไม่ตอบสนอง — ปิดและสร้างแท็บใหม่บน IP เดิมแล้ว'
            };
          }
        } else {
          const recRes = await recreateDirectTabForClient(c, profile, 'reload-fallback-hung-direct', { isHung: true });
          if (recRes && recRes.ok) {
            return {
              success: true,
              recreatedContext: false,
              recreatedTab: true,
              rendererHung: true,
              rotated: false,
              rotatedIp: null,
              previousIp: null,
              ip: null,
              customGroupProtected: false,
              message: '🔄 รีโหลดไม่ตอบสนอง — ปิดและสร้างแท็บใหม่แล้ว'
            };
          }
        }
      } finally {
        migratingProxyProfiles.delete(profileId);
      }
      return { success: false, error: 'รีเฟรชหน้าจอไม่สำเร็จ (แท็บไม่ตอบสนอง)' };
    }

    if (navigated) {
      c.lastPageNavigatedAt = Date.now();
      const t = setTimeout(() => {
        if (clients.get(profileId) && !stoppedProfiles.has(profileId)) {
          const cur = clients.get(profileId);
          cur.evalCooldownUntil = 0;
          ensureSessionHooks(cur.sessionId, profileId, cur).finally(() => injectBot(cur).catch(() => {}));
        }
      }, 1500);
      t.unref?.();
    }

    return {
      success: true,
      recreatedContext: false,
      rotated: Boolean(repair?.rotated),
      rotatedIp: repair?.rotated ? (repair.ip || null) : null,
      previousIp: repair?.previousIp || null,
      ip: repair?.ip || null,
      customGroupProtected: Boolean(repair?.customGroupProtected),
      message: repair?.rotated
        ? `🔄 เปลี่ยน Proxy IP ใหม่ (${repair.ip}) และรีเฟรชจอแล้ว`
        : '🔄 สั่งรีเฟรชหน้าจอเกมแล้ว'
    };
  }

  async function applyProxyModeToOpenWindows({ onlyProfileIds, signupOnlyTunnelByProfile } = {}) {
    if (!screenProxy) return { switched: 0, updatedTunnels: 0, details: [] };
    await connect().catch(() => {});
    const customContexts = await getCustomBrowserContexts();
    if (!customContexts) return { switched: 0, updatedTunnels: 0, details: [], skipped: 'cdp_contexts_unavailable' };
    const allProfiles = loadProfiles() || [];
    const filterSet = Array.isArray(onlyProfileIds) && onlyProfileIds.length > 0 ? new Set(onlyProfileIds) : null;
    let switched = 0;
    let updatedTunnels = 0;
    const details = [];

    for (const c of Array.from(clients.values())) {
      if (filterSet && !filterSet.has(c.profileId)) continue;
      if (migratingProxyProfiles.has(c.profileId)) continue;
      if (customContexts.size > 0 && c.browserContextId && !customContexts.has(c.browserContextId) && knownProxyContexts.get(c.targetId) !== c.browserContextId) {
        c.browserContextId = null;
      }
      const profile = allProfiles.find(p => p.id === c.profileId) || { id: c.profileId, debugPort: c.port };
      migratingProxyProfiles.add(c.profileId);
      try {
        await syncClientStorage(c, true).catch(() => {});
        const signupOnlyTunnel = signupOnlyTunnelByProfile && signupOnlyTunnelByProfile[c.profileId] ? signupOnlyTunnelByProfile[c.profileId] : null;
        const keepExistingSignupLease = Boolean(
          !screenProxy.isEnabled() &&
          !signupOnlyTunnel &&
          typeof screenProxy.hasSignupOnlyLease === 'function' &&
          screenProxy.hasSignupOnlyLease(c.profileId)
        );
        if (!screenProxy.isEnabled() && !signupOnlyTunnel) {
          if (!keepExistingSignupLease) {
            await screenProxy.releaseProfile(c.profileId, 'disabled').catch(() => {});
            updatedTunnels++;
            details.push({ profileId: c.profileId, action: 'direct-tunnel' });
          }
          continue;
        }
        const tunnelInfo = signupOnlyTunnel || await screenProxy.acquireForProfile(c.profileId, { debugPort: profile.debugPort });
        rebalanceDeviceGroups(c.profileId, true);
        if (tunnelInfo?.lease?.useHomeIp || tunnelInfo?.lease?.directHomeIp) {
          // Holding a home-IP lease is not the same as using one. This branch used to count the
          // profile and move on, which is correct only if the window is already direct — and for an
          // escape it never is, because the screen we are rescuing is running inside the very proxy
          // context we are trying to get it off. The lease flipped, the config said home ring, the
          // hold file said held, and the traffic kept leaving through the old proxy the whole time.
          const inProxyCtx = Boolean(!isDirectContextClient(c) && c.browserContextId
            && (customContexts.has(c.browserContextId) || knownProxyContexts.get(c.targetId) === c.browserContextId));
          if (inProxyCtx) {
            const rec = await recreateProxyContextForClient(c, profile, { __direct: true }, 'home-ip-direct');
            if (rec.ok) {
              switched++;
              details.push({ profileId: c.profileId, action: 'recreated-direct-home-ip' });
            } else {
              details.push({ profileId: c.profileId, action: 'error', error: rec.error });
            }
          } else {
            updatedTunnels++;
            details.push({ profileId: c.profileId, action: 'home-ip-direct' });
          }
          continue;
        }
        // A direct context never matches a tunnel: it has no proxy at all, so it must always be
        // migrated rather than left alone. This is the return leg of the escape.
        const portMatches = !isDirectContextClient(c)
          && (!c.proxyServerUrl || !tunnelInfo?.proxyServerUrl || c.proxyServerUrl === tunnelInfo.proxyServerUrl);
        if (portMatches && c.browserContextId && (customContexts.has(c.browserContextId) || knownProxyContexts.get(c.targetId) === c.browserContextId)) {
          // Already running in a proxy-enabled BrowserContext pointing to 127.0.0.1:<tunnelPort>
          if (tunnelInfo?.proxyServerUrl) c.proxyServerUrl = tunnelInfo.proxyServerUrl;
          updatedTunnels++;
          details.push({ profileId: c.profileId, action: 'tunnel-updated', proxyHost: tunnelInfo?.lease?.proxyHost || null });
          continue;
        }
        // Migrate from default context or mismatched tunnel port to isolated proxy BrowserContext
        if (tunnelInfo && tunnelInfo.proxyServerUrl) {
          const rec = await recreateProxyContextForClient(c, profile, tunnelInfo, 'migrate-or-port-mismatch');
          if (rec.ok) {
            switched++;
            details.push({ profileId: c.profileId, action: 'recreated-with-proxy', proxyHost: rec.proxyHost || null });
          } else {
            details.push({ profileId: c.profileId, action: 'error', error: rec.error });
          }
        }
      } finally {
        migratingProxyProfiles.delete(c.profileId);
      }
    }
    rebalanceDeviceGroups(null, true);
    return { switched, updatedTunnels, details };
  }

  async function syncAssetCacheToOpenWindows() {
    if (!effectiveAssetCache) return { synced: 0 };
    const enabled = effectiveAssetCache.isEnabled();
    let synced = 0;
    for (const c of Array.from(clients.values())) {
      if (!c.sessionId) continue;
      try {
        const cacheOn = shouldUseAssetCacheForProfile(c.profileId);
        await configureSessionAssetCache(c.sessionId, { profileId: c.profileId });
        await evaluate(c, `window.__pmLocalAssetCacheEnabled = ${Boolean(cacheOn)};`, 2500).catch(() => {});
        synced++;
      } catch (_) {}
    }
    return { synced, enabled };
  }

  async function syncBetaModeToOpenWindows(enabled) {
    const on = Boolean(enabled);
    let synced = 0;
    const betaSrc = loadBetaClientSourceSafe();
    const expectedBetaVer = extractBetaClientVersion(betaSrc);
    for (const c of Array.from(clients.values())) {
      if (!c || !c.sessionId || stoppedProfiles.has(c.profileId)) continue;
      try {
        await ensureSessionHooks(c.sessionId, c.profileId, c, { betaOverride: on }).catch(() => {});
        const updateExpr = `(function(){try{var __h=String((typeof location!=='undefined'&&location.hostname)||'').toLowerCase();if(__h!=='nightcamp.app'&&__h.slice(-14)!=='.nightcamp.app')return {ok:false,nonGame:true};window.__pmBetaMode=${on ? 'true' : 'false'};try{var __d=Object.getOwnPropertyDescriptor(window,'__pmBetaMode');if(__d&&__d.configurable&&__d.enumerable)Object.defineProperty(window,'__pmBetaMode',Object.assign({},__d,{enumerable:false}));}catch(_){}var __expVer=${JSON.stringify(expectedBetaVer)};var __curVer=String(window.__pmBetaClientVer||(window.__pmBetaLife&&window.__pmBetaLife.version)||'');var __verOk=!__expVer||__curVer===__expVer;var __loaded=__verOk&&!!(window.__pmBetaLife&&typeof window.__pmBetaLife.getConfig==='function'&&typeof window.__pmBetaModeChanged==='function');if(__loaded){try{window.__pmBetaModeChanged?.(${on ? 'true' : 'false'});}catch(_){}}return {ok:true,loaded:__loaded};}catch(_){return {ok:false,loaded:false};}})()`;
        const res = await evaluate(c, updateExpr, 4000, { priority: 'high', bypassCooldown: true }).catch(() => null);
        if (betaSrc && (!res || (!res.nonGame && !res.loaded))) {
          const injectExpr = `(function(){try{var __h=String((typeof location!=='undefined'&&location.hostname)||'').toLowerCase();if(__h!=='nightcamp.app'&&__h.slice(-14)!=='.nightcamp.app')return false;window.__pmBetaMode=${on ? 'true' : 'false'};try{var __d=Object.getOwnPropertyDescriptor(window,'__pmBetaMode');if(__d&&__d.configurable&&__d.enumerable)Object.defineProperty(window,'__pmBetaMode',Object.assign({},__d,{enumerable:false}));}catch(_){}\n${betaSrc}\ntry{window.__pmBetaModeChanged?.(${on ? 'true' : 'false'});}catch(_){}return true;}catch(_){return false;}})()`;
          await evaluate(c, injectExpr, 8000, { priority: 'high', bypassCooldown: true }).catch(() => {});
        }
        c.liveStateCacheBustedAt = Date.now();
        synced++;
      } catch (_) {}
    }
    return synced;
  }

  async function evalInProfile(profileId, code, timeoutMs = 8000, opts = undefined) {
    const pid = String(profileId || '').trim();
    if (!pid) return null;
    const c = clients.get(pid);
    if (!c || !c.sessionId || stoppedProfiles.has(pid)) {
      return null;
    }
    try {
      const evalOpts = normalizeEvalOpts(opts, 'normal');
      const result = await evaluate(c, code, Number(timeoutMs) || 8000, evalOpts);
      return { success: true, result };
    } catch (e) {
      return { success: false, ok: false, error: e && e.message ? e.message : String(e) };
    }
  }

  function hasRunningBrowser() {
    return Boolean((ws && ws.readyState === 1) || clients.size > 0 || (browserProc && !browserProc.killed && browserProc.exitCode === null));
  }

  let levelDbHarvestPromise = null;
  async function harvestAllFromBrowserLevelDb() {
    if (!storageDir) return { harvestedProfiles: 0, totalKeys: 0 };
    if (levelDbHarvestPromise) return levelDbHarvestPromise;
    levelDbHarvestPromise = (async () => {
      let targetId = null;
      const byProfile = {};
      let totalKeys = 0;
      try {
        const levelDbDir = path.join(userDataDir, 'Default', 'Local Storage', 'leveldb');
        if (!fs.existsSync(levelDbDir)) return { harvestedProfiles: 0, totalKeys: 0 };
        const diskHarvest = extractPelicanStorageFromLevelDb(levelDbDir);
        if (diskHarvest && diskHarvest.byProfile) {
          for (const [pid, map] of Object.entries(diskHarvest.byProfile)) {
            if (!byProfile[pid]) byProfile[pid] = {};
            for (const [k, v] of Object.entries(map)) {
              if (k.endsWith('__auth_cfg') && byProfile[pid][k]) {
                byProfile[pid][k] = mergeAuthConfigString(byProfile[pid][k], v);
              } else {
                byProfile[pid][k] = v;
              }
              totalKeys++;
            }
          }
          for (const [pid, map] of Object.entries(byProfile)) {
            saveProfileStorage(pid, map, { fillMissingOnly: true });
          }
        }
        const donor = Array.from(clients.values()).find(x => !x.browserContextId && x.sessionId) || Array.from(clients.values()).find(x => x.sessionId);
        if (donor) {
          try {
            const origin = new URL(gameUrl).origin;
            const allKeys = await evaluate(donor, `(() => {
              if (!window.location || window.location.origin !== ${JSON.stringify(origin)} || !window.localStorage) return null;
              const out = {};
              for (let i = 0; i < window.localStorage.length; i++) {
                const k = window.localStorage.key(i);
                if (!k || !k.startsWith('pelican_')) continue;
                const v = window.localStorage[k];
                if (typeof v === 'string') out[k] = v;
              }
              return out;
            })()`, 4000);
            if (allKeys && typeof allKeys === 'object') {
              for (const [k, v] of Object.entries(allKeys)) {
                if (typeof v !== 'string') continue;
                const m = k.match(/^pelican_((?:profile|af)_[a-zA-Z0-9_]+)__/);
                if (m && m[1]) {
                  if (!byProfile[m[1]]) byProfile[m[1]] = {};
                  if (k.endsWith('__auth_cfg') && byProfile[m[1]][k]) {
                    byProfile[m[1]][k] = mergeAuthConfigString(byProfile[m[1]][k], v);
                  } else {
                    byProfile[m[1]][k] = v;
                  }
                  totalKeys++;
                }
              }
              for (const [pid, map] of Object.entries(byProfile)) {
                saveProfileStorage(pid, map, { fillMissingOnly: true });
              }
            }
          } catch (_) {}
        }
        return { harvestedProfiles: Object.keys(byProfile).length, totalKeys };
      } catch (_) {
        return { harvestedProfiles: Object.keys(byProfile).length, totalKeys };
      } finally {
        if (targetId) await send('Target.closeTarget', { targetId }, undefined, 3000).catch(() => {});
        levelDbHarvestPromise = null;
      }
    })();
    return levelDbHarvestPromise;
  }

  let proxyMigrationInFlight = false;
  const nextNavigateAtByProxyIp = new Map();

  async function waitSameProxyIpLaunchStagger(proxyHost) {
    if (!isRealSession || !proxyHost) return;
    const key = String(proxyHost).trim().toLowerCase();
    if (!key) return;
    const nowMs = Date.now();
    const prevReadyAt = nextNavigateAtByProxyIp.get(key) || 0;
    const waitMs = Math.max(0, prevReadyAt - nowMs);
    const gapMs = 2200 + Math.floor(Math.random() * 1000);
    nextNavigateAtByProxyIp.set(key, Math.max(nowMs, prevReadyAt) + gapMs);
    if (waitMs > 0) {
      await new Promise(r => setTimeout(r, Math.min(waitMs, 15000)));
    }
  }
  async function runProxyStuckAutoRecoveryTick({ nowMs = Date.now(), liveStateByProfile = null } = {}) {
    if (proxyAutoRecoveryInFlight) {
      return { ran: false, skipped: 'in_flight', recovered: [] };
    }
    proxyAutoRecoveryInFlight = true;
    try {
      const proxyEnabled = Boolean(screenProxy && typeof screenProxy.isEnabled === 'function' && screenProxy.isEnabled());
      if (clients.size === 0) {
        return { ran: true, recovered: [] };
      }

      let targetInfos = [];
      try {
        const tRes = await send('Target.getTargets', {}, undefined, 3000);
        if (Array.isArray(tRes?.targetInfos)) targetInfos = tRes.targetInfos;
      } catch (_) {}

      const targetById = new Map();
      const crashedIframeContextIds = new Set();
      const crashedIframeOpenerIds = new Set();
      for (const t of targetInfos) {
        if (!t) continue;
        if (t.targetId) targetById.set(t.targetId, t);
        const urlLower = String(t.url || '').toLowerCase();
        const titleLower = String(t.title || '').toLowerCase();
        if (
          (t.type === 'iframe' || urlLower.includes('challenges.cloudflare.com') || urlLower.includes('turnstile')) &&
          (urlLower.includes('crashed_retry') || titleLower.includes('crashed_retry'))
        ) {
          if (t.browserContextId) crashedIframeContextIds.add(t.browserContextId);
          if (t.openerId) crashedIframeOpenerIds.add(t.openerId);
        }
      }

      const tunnelHealthSnap = (proxyEnabled && typeof screenProxy.getTunnelHealthSnapshot === 'function'
        ? screenProxy.getTunnelHealthSnapshot()
        : null) || {};
      const trafficByProfile = (proxyEnabled && typeof screenProxy.getTrafficStats === 'function'
        ? screenProxy.getTrafficStats()?.byProfile
        : null) || {};
      const getProfileProxyBytes = (pid) => {
        const p = trafficByProfile[pid];
        return p ? (Number(p.proxyRxBytes || 0) + Number(p.proxyTxBytes || 0)) : 0;
      };
      const allProfiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
      const profileById = new Map(allProfiles.filter(p => p && p.id).map(p => [p.id, p]));

      const NET_ERR_RE = /ERR_PROXY_|ERR_TUNNEL_|ERR_TIMED_OUT|ERR_CONNECTION_RESET|ERR_CONNECTION_TIMED_OUT|ERR_EMPTY_RESPONSE|This site can.?t be reached|ไม่สามารถเข้าถึงเว็บไซต์นี้|ไม่สามารถเชื่อมต่อพร็อกซี/i;
      const inGameProfiles = new Set();

      // Pass 1: inspect open clients and update stuckSinceByProfile
      for (const c of Array.from(clients.values())) {
        if (!c || !c.profileId || stoppedProfiles.has(c.profileId)) continue;
        const pid = c.profileId;
        if (migratingProxyProfiles.has(pid) || captchaEscapeActive.has(pid)) {
          stuckSinceByProfile.delete(pid);
          continue;
        }
        if (c.createdAt && (nowMs - Number(c.createdAt)) < 45000) {
          c.consecutiveRendererHungTicks = 0;
          c.consecutiveDomProbeNulls = 0;
          stuckSinceByProfile.delete(pid);
          continue;
        }
        if (c.lastPageNavigatedAt && (nowMs - Number(c.lastPageNavigatedAt)) < 45000) {
          c.consecutiveRendererHungTicks = 0;
          c.consecutiveDomProbeNulls = 0;
          stuckSinceByProfile.delete(pid);
          continue;
        }

        const extLs = (liveStateByProfile && typeof liveStateByProfile.get === 'function')
          ? liveStateByProfile.get(pid)
          : (liveStateByProfile && typeof liveStateByProfile === 'object' ? liveStateByProfile[pid] : null);
        const lastGoodAgeMs = c.lastGoodStateAt ? Math.max(0, nowMs - Number(c.lastGoodStateAt)) : Infinity;
        const ls = (c.lastGoodState && lastGoodAgeMs < 90000) ? c.lastGoodState : (extLs || null);
        if (ls && ls.screenPhase === 'in_game') {
          inGameProfiles.add(pid);
          stuckSinceByProfile.delete(pid);
          c.consecutiveDomProbeNulls = 0;
          c.consecutiveRendererHungTicks = 0;
          continue;
        }
        if (c.injectionInFlight) {
          continue;
        }

        const targetInfo = targetById.get(c.targetId) || null;
        const targetUrl = String(targetInfo?.url || '');
        const isUrlError = Boolean(targetUrl && /^(chrome-error:\/\/|about:blank|data:)/i.test(targetUrl));

        let domProbe = null;
        if (!isUrlError && c.sessionId) {
          domProbe = await evaluate(c, `(() => {
            try {
              const charSelectVisible = Boolean(document.querySelector('body > .cs-root:not([hidden])'));
              const inWorld = Boolean(
                window.NC?.Online?.inWorld ||
                window.NC?.Online?.char ||
                (window.NC?.Online?.status === 'online' && window.NC?.game?.player && window.NC?.game?.mapId && !charSelectVisible)
              );
              const href = String(window.location?.href || '');
              const preloadEl = document.getElementById('preload');
              const preloadStyle = preloadEl ? window.getComputedStyle(preloadEl) : null;
              const preloadVisible = Boolean(
                preloadEl &&
                !preloadEl.hidden &&
                (!preloadStyle || (preloadStyle.display !== 'none' && preloadStyle.visibility !== 'hidden' && Number(preloadStyle.opacity) !== 0)) &&
                !preloadEl.classList.contains('out') &&
                !preloadEl.classList.contains('hidden')
              );
              const preloadText = preloadEl ? String(preloadEl.innerText || preloadEl.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160) : '';
              const text = String(document.body?.innerText || document.body?.textContent || '').slice(0, 1800);
              const pctMatch = (preloadText || text).match(/\d{1,3}\s*%/);
              const loadProgressKey = (preloadVisible || pctMatch || /กำลังโหลด|กำลังจุดกองไฟ/i.test(preloadText))
                ? [preloadVisible ? 'P' : 'T', preloadText.slice(0, 80), pctMatch ? pctMatch[0].replace(/\s+/g, '') : ''].join(':')
                : '';
              const modal = Boolean(window.__ncCaptchaModalOpen || document.querySelector('body > .ncc-root'));
              const authText = String(window.__ncAuthStatusText || '');
              const ins = document.querySelectorAll('input[name="cf-turnstile-response"]');
              let hasToken = false;
              for (let i = 0; i < ins.length; i++) {
                if (ins[i].value && ins[i].value.length > 40) { hasToken = true; break; }
              }
              const crashedIframe = Boolean(document.querySelector('iframe[src*="crashed_retry"]'));
              let livePhase = '';
              try {
                if (typeof window.__getClientLiveState === 'function') {
                  livePhase = String(window.__getClientLiveState({ compact: true })?.screenPhase || '');
                }
              } catch (_) {}
              return {
                inWorld,
                href,
                text,
                preloadVisible,
                loadProgressKey,
                modal,
                authText,
                hasToken,
                crashedIframe,
                livePhase,
                hasCanvas: Boolean(document.querySelector('canvas'))
              };
            } catch (_) { return null; }
          })()`, 4000, true).catch(() => null);
        }

        if (domProbe) {
          c.consecutiveDomProbeNulls = 0;
          c.consecutiveRendererHungTicks = 0;
        } else if (!isUrlError && c.sessionId) {
          c.consecutiveDomProbeNulls = (c.consecutiveDomProbeNulls || 0) + 1;
        }

        if (domProbe && (domProbe.inWorld || domProbe.livePhase === 'in_game')) {
          inGameProfiles.add(pid);
          stuckSinceByProfile.delete(pid);
          continue;
        }

        let isRendererHung = false;
        if (!isUrlError && !domProbe && c.sessionId) {
          const rendererResponsive = await isClientRendererResponsive(c, 4500);
          if (!rendererResponsive) {
            c.consecutiveRendererHungTicks = (c.consecutiveRendererHungTicks || 0) + 1;
            isRendererHung = c.consecutiveRendererHungTicks >= 2;
          } else {
            c.consecutiveRendererHungTicks = 0;
          }
        }

        const isHrefError = Boolean(domProbe?.href && /^(chrome-error:\/\/|about:blank|data:)/i.test(domProbe.href));
        const isDomNetError = Boolean(domProbe?.text && NET_ERR_RE.test(domProbe.text));
        const screenPhase = String(ls?.screenPhase || domProbe?.livePhase || '');

        let candidateCase = null;
        if (isUrlError || isHrefError || isDomNetError) {
          candidateCase = {
            caseType: 'A',
            thresholdMs: 45000,
            reasonCode: 'PAGE_NOT_LOAD',
            reasonThai: 'หน้าเกมโหลดไม่เข้า/Proxy หลุด — กู้จออัตโนมัติ',
            detail: targetUrl || domProbe?.href || 'NET_ERROR'
          };
        } else if (isRendererHung) {
          candidateCase = {
            caseType: 'R',
            thresholdMs: 60000,
            reasonCode: 'RENDERER_HUNG',
            reasonThai: 'แท็บเกมค้างไม่ตอบสนอง (จอดำ) — สร้างแท็บใหม่กู้จออัตโนมัติ',
            detail: `CDP Page.getFrameTree timeout x${c.consecutiveRendererHungTicks}`
          };
        } else if (screenPhase === 'loading' || domProbe?.preloadVisible || (domProbe && !domProbe.inWorld && !domProbe.modal && !domProbe.livePhase && !domProbe.hasCanvas && String(domProbe.text || '').trim().length < 20)) {
          const isFreshStartup = Boolean(!c.lastGoodStateAt && c.createdAt && (nowMs - Number(c.createdAt)) < 90000);
          if (!isFreshStartup) {
            candidateCase = {
              caseType: 'A',
              thresholdMs: domProbe?.preloadVisible ? 120000 : (!proxyEnabled ? 90000 : 60000),
              reasonCode: 'LOADING_STUCK',
              reasonThai: 'หน้าโหลดเกมค้าง — กู้จออัตโนมัติ',
              detail: domProbe?.preloadVisible ? 'preload_loading' : (screenPhase === 'loading' ? 'screenPhase=loading' : 'blank_dom_loading')
            };
          }
        } else if (proxyEnabled && screenPhase !== 'in_game') {
          const combinedErrText = [
            domProbe?.text || '',
            domProbe?.authText || '',
            ls?.screenError || '',
            ls?.screenDetail || ''
          ].join(' ');
          const hasBrokenText = /โหลดตัวตรวจบอทไม่ได้/.test(combinedErrText);
          const hasCrashedIframe = Boolean(
            domProbe?.crashedIframe ||
            (c.browserContextId && crashedIframeContextIds.has(c.browserContextId)) ||
            (c.targetId && crashedIframeOpenerIds.has(c.targetId))
          );
          const hasEmptyModal = Boolean(domProbe ? (domProbe.modal && !domProbe.hasToken) : Boolean(ls?.captchaModalOpen));
          const turnstileBroken = hasBrokenText || hasCrashedIframe || hasEmptyModal;

          if (turnstileBroken) {
            const th = tunnelHealthSnap[pid] || null;
            const leaseSnap = typeof screenProxy.getProfileLeaseSnapshot === 'function'
              ? screenProxy.getProfileLeaseSnapshot(pid)
              : null;
            const errCode = String(th?.lastErrorCode || '');
            const isTargetErrCode = ['UPSTREAM_PROXY_TIMEOUT', 'UPSTREAM_PROXY_HTTP_502', 'UPSTREAM_PROXY_HTTP_429', 'UPSTREAM_PROXY_HTTP_503'].includes(errCode);
            const recentProxyErr = Boolean(th && th.lastErrorAt && (nowMs - Number(th.lastErrorAt) <= 120000) && isTargetErrCode);
            const proxyCorroborated = Boolean(
              (th && Number(th.consecutiveErrors || 0) >= 2) ||
              recentProxyErr ||
              leaseSnap?.degraded ||
              leaseSnap?.subnetQuarantined
            );
            if (proxyCorroborated) {
              candidateCase = {
                caseType: 'B',
                thresholdMs: 45000,
                reasonCode: 'TURNSTILE_PROXY_BROKEN',
                reasonThai: 'ตัวตรวจบอทค้างจาก Proxy — สลับ IP และกู้จออัตโนมัติ',
                detail: hasBrokenText ? 'โหลดตัวตรวจบอทไม่ได้' : (hasCrashedIframe ? 'crashed_retry' : 'captchaModalOpen')
              };
            }
          }
        }

        if (!candidateCase) {
          stuckSinceByProfile.delete(pid);
          continue;
        }
        const curProxyBytes = getProfileProxyBytes(pid);
        const curLoadProgressKey = String(domProbe?.loadProgressKey || '');
        const prevStuck = stuckSinceByProfile.get(pid);
        if (prevStuck && prevStuck.caseType === candidateCase.caseType) {
          const prevProxyBytes = Number(prevStuck.lastProxyBytes ?? prevStuck.startProxyBytes ?? 0);
          const proxyDeltaSincePrev = Math.max(0, curProxyBytes - prevProxyBytes);
          const loadingProgressAdvanced = Boolean(
            candidateCase.reasonCode === 'LOADING_STUCK' &&
            curLoadProgressKey &&
            prevStuck.loadProgressKey &&
            curLoadProgressKey !== prevStuck.loadProgressKey
          );
          const hungTabDownloading = Boolean(
            candidateCase.reasonCode === 'RENDERER_HUNG' &&
            isGameUrl(targetUrl) &&
            proxyDeltaSincePrev > 32768
          );
          const resetTimer = loadingProgressAdvanced || hungTabDownloading;
          stuckSinceByProfile.set(pid, {
            ...candidateCase,
            since: resetTimer ? nowMs : prevStuck.since,
            startProxyBytes: resetTimer ? curProxyBytes : Number(prevStuck.startProxyBytes || 0),
            lastProxyBytes: curProxyBytes,
            loadProgressKey: curLoadProgressKey
          });
        } else {
          stuckSinceByProfile.set(pid, {
            ...candidateCase,
            since: nowMs,
            startProxyBytes: curProxyBytes,
            lastProxyBytes: curProxyBytes,
            loadProgressKey: curLoadProgressKey
          });
        }
      }

      // Prune closed profiles from stuckSinceByProfile
      for (const pid of Array.from(stuckSinceByProfile.keys())) {
        if (!clients.has(pid) || stoppedProfiles.has(pid)) {
          stuckSinceByProfile.delete(pid);
        }
      }

      // Build Custom IP Group map
      const customGroupByProfile = new Map();
      try {
        const customCfg = getCustomIpDeviceConfig();
        for (const ig of (customCfg?.ipGroups || [])) {
          if (!ig || ig.useHomeIp) continue;
          for (const dg of (ig.deviceGroups || [])) {
            for (const mPid of (dg.profileIds || [])) {
              customGroupByProfile.set(mPid, ig);
            }
          }
        }
      } catch (_) {}

      // Pass 2: recover up to 2 eligible stuck tabs per tick
      const recovered = [];
      for (const [pid, entry] of Array.from(stuckSinceByProfile.entries())) {
        if (recovered.length >= 2) break;
        if (!entry || (nowMs - entry.since) < entry.thresholdMs) continue;
        const c = clients.get(pid);
        if (!c || stoppedProfiles.has(pid) || migratingProxyProfiles.has(pid)) continue;
        const freshInGame = Boolean(inGameProfiles.has(pid) || (c.lastGoodState?.screenPhase === 'in_game' && c.lastGoodStateAt && (nowMs - Number(c.lastGoodStateAt)) < 90000));
        if (freshInGame) continue;

        const lastRec = lastAutoRecoverAtByProfile.get(pid) || 0;
        if (lastRec > 0 && (nowMs - lastRec) < 180000) continue;

        const hrList = (autoRecoverTimestampsByProfile.get(pid) || []).filter(ts => (nowMs - ts) < 3600000);
        autoRecoverTimestampsByProfile.set(pid, hrList);
        if (hrList.length >= 4) continue;

        let allGroupMembersStuck = false;
        const customIg = customGroupByProfile.get(pid) || null;
        if (customIg) {
          const memberIds = [];
          for (const dg of (customIg.deviceGroups || [])) {
            for (const mPid of (dg.profileIds || [])) memberIds.push(mPid);
          }
          const openMembers = memberIds.filter(mPid => clients.has(mPid) && !stoppedProfiles.has(mPid));
          if (openMembers.length > 0) {
            const anyInGame = openMembers.some(mPid => {
              if (inGameProfiles.has(mPid)) return true;
              const mc = clients.get(mPid);
              return Boolean(mc?.lastGoodState?.screenPhase === 'in_game');
            });
            const everyOpenStuck = openMembers.every(mPid => stuckSinceByProfile.has(mPid));
            allGroupMembersStuck = !anyInGame && everyOpenStuck;
          }
        }

        const stuckProxyDeltaBytes = Math.max(0, getProfileProxyBytes(pid) - Number(entry.startProxyBytes || 0));
        const loadingHrList = (loadingStuckTimestampsByProfile.get(pid) || []).filter(ts => (nowMs - ts) < 3600000);
        loadingStuckTimestampsByProfile.set(pid, loadingHrList);
        const forceRotate = Boolean(
          entry.reasonCode === 'LOADING_STUCK' &&
          (loadingHrList.length >= 1 || stuckProxyDeltaBytes >= 25 * 1024 * 1024)
        );

        stuckSinceByProfile.delete(pid);

        const isHungCase = entry.reasonCode === 'RENDERER_HUNG';
        const beforeSnap = (proxyEnabled && typeof screenProxy?.getProfileLeaseSnapshot === 'function')
          ? screenProxy.getProfileLeaseSnapshot(pid)
          : null;
        if (isHungCase) {
          console.warn(`[BrowserMode] 🔄 Auto-recovering hung tab ${pid} (${entry.detail}) -> recreating tab`);
        }
        const reloadRes = await reloadProfilePage(pid, {
          autoRecover: true,
          singleScreenOnly: true,
          forceRotateIfDegraded: !isHungCase,
          forceRotate: isHungCase ? false : forceRotate,
          forceRecreateTab: isHungCase,
          allowAutoRotate: isHungCase ? (loadingHrList.length >= 2) : true,
          allGroupMembersStuck
        }).catch(e => ({ success: false, error: e?.message || 'AUTO_RECOVER_FAILED' }));
        if (reloadRes && reloadRes.skipped === 'in_game_immune') {
          c.consecutiveDomProbeNulls = 0;
          c.consecutiveRendererHungTicks = 0;
          stuckSinceByProfile.delete(pid);
          inGameProfiles.add(pid);
          continue;
        }
        if (isHungCase && reloadRes && reloadRes.success === true) {
          const postClient = clients.get(pid);
          if (postClient) {
            postClient.consecutiveDomProbeNulls = 0;
            postClient.consecutiveRendererHungTicks = 0;
            if (postClient === c) {
              postClient.lastGoodState = null;
              postClient.lastGoodStateAt = 0;
            }
          }
        }
        lastAutoRecoverAtByProfile.set(pid, nowMs);
        hrList.push(nowMs);
        autoRecoverTimestampsByProfile.set(pid, hrList);
        if (entry.reasonCode === 'LOADING_STUCK' || isHungCase) {
          loadingHrList.push(nowMs);
          loadingStuckTimestampsByProfile.set(pid, loadingHrList);
        }
        const afterSnap = (proxyEnabled && typeof screenProxy?.getProfileLeaseSnapshot === 'function')
          ? screenProxy.getProfileLeaseSnapshot(pid)
          : null;

        const prof = profileById.get(pid);
        const eventDetail = (stuckProxyDeltaBytes >= 25 * 1024 * 1024)
          ? `${entry.detail}|forceRotate=${forceRotate}|proxyMB=${(stuckProxyDeltaBytes / (1024 * 1024)).toFixed(1)}`
          : (forceRotate ? `${entry.detail}|forceRotate=true` : entry.detail);
        screenProxy?.recordAutoRecoveryEvent?.({
          ts: nowMs,
          profileId: pid,
          profileName: prof?.name || pid,
          screenLabel: prof?.name || pid,
          oldIp: beforeSnap?.ip || reloadRes?.previousIp || null,
          newIp: reloadRes?.rotatedIp || afterSnap?.ip || reloadRes?.ip || null,
          reason: entry.reasonThai,
          reasonCode: entry.reasonCode,
          detail: eventDetail,
          rotated: Boolean(reloadRes?.rotated || reloadRes?.rotatedIp),
          customGroupProtected: Boolean(reloadRes?.customGroupProtected)
        });
        recovered.push({
          profileId: pid,
          reasonCode: entry.reasonCode,
          forceRotate,
          allGroupMembersStuck,
          reloadRes
        });
      }

      return { ran: true, recovered };
    } finally {
      proxyAutoRecoveryInFlight = false;
    }
  }

  function start() {
    if(started)return;started=true;
    try {
      initDeviceIdsFromStorage();
      const all = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
      for (const p of all) {
        if (p && p.id) ensureProfileDeviceId(p.id);
      }
    } catch (_) {}
    // reconnect immediately to a browser left open by a previous Manager run (e.g. exit-75 self-update)
    setTimeout(() => {if(started)rediscover().catch(() => {});}, 150);
    monitorTimer=setInterval(()=>{
      const now = Date.now();
      const storageSyncGapMs = deepMinimizeActive ? 180000 : 60000;
      let syncedCount = 0;
      for (const c of clients.values()) {
        if (!c.liveStateEvalPromise && !c.rawStateEvalPromise && !c.injectionInFlight && (now - (c.lastStorageSyncAt || 0) > storageSyncGapMs)) {
          c.lastStorageSyncAt = now;
          syncClientStorage(c).catch(() => {});
          if (++syncedCount >= 4) break;
        }
      }
      if (isRealSession && screenProxy && screenProxy.isEnabled() && !phase2Running && !proxyMigrationInFlight) {
        const unproxiedIds = [];
        for (const c of clients.values()) {
          if (!c || !c.profileId || c.browserContextId || stoppedProfiles.has(c.profileId)) continue;
          if (migratingProxyProfiles.has(c.profileId) || captchaEscapeActive.has(c.profileId)) continue;
          if (knownProxyContexts.has(c.targetId)) continue;
          if (c.createdAt && (now - c.createdAt < 20000)) continue;
          const snap = typeof screenProxy.getProfileLeaseSnapshot === 'function'
            ? screenProxy.getProfileLeaseSnapshot(c.profileId)
            : null;
          if (snap && (snap.useHomeIp || snap.directHomeIp)) continue;
          unproxiedIds.push(c.profileId);
          if (unproxiedIds.length >= 4) break;
        }
        if (unproxiedIds.length > 0) {
          proxyMigrationInFlight = true;
          applyProxyModeToOpenWindows({ onlyProfileIds: unproxiedIds }).catch(() => {}).finally(() => {
            proxyMigrationInFlight = false;
          });
        }
      }
      let watchdogCount = 0;
      for (const c of clients.values()) {
        if (!c || stoppedProfiles.has(c.profileId)) continue;
        if (c.lastGoodState && c.lastGoodStateAt && (now - c.lastGoodStateAt < 30000)) continue;
        if (!c.injectionInFlight && !c.retryTimer && !c.liveStateEvalPromise && !c.rawStateEvalPromise && !c.outlookFlow?.inMainTab && (now - (c.lastPayloadWatchdogAt || 0) > 25000)) {
          c.lastPayloadWatchdogAt = now;
          health(c, 4000).then(h => {
            if (h && isGameUrl(h.href) && h.ready === 'complete' && !h.version && !h.liveHook && !h.payloadInitialized) {
              if (diagnostics.get(c.profileId)?.state === 'ready') {
                diagnostic(c, 'document-pending', { reason: 'watchdog_missing_script' });
              }
              c.lastGoodState = null;
              c.lastGoodStateAt = 0;
              c.attempts = 0;
              injectBot(c).catch(() => {});
            }
          }).catch(() => {});
          if (++watchdogCount >= 4) break;
        }
      }
      rediscover().catch(()=>scheduleReconnect());
    },15000);monitorTimer.unref?.();
    if (!proxyAutoRecoveryInterval) {
      proxyAutoRecoveryInterval = setInterval(() => {
        if (!started) return;
        runProxyStuckAutoRecoveryTick().catch(() => {});
      }, 25000);
      proxyAutoRecoveryInterval.unref?.();
    }
  }

  function dispose(){
    started=false;clearTimeout(reconnectTimer);reconnectTimer=null;if(rendererPriorityTimer){clearTimeout(rendererPriorityTimer);rendererPriorityTimer=null;}clearInterval(monitorTimer);monitorTimer=null;clearInterval(turnstileAutoClickInterval);turnstileAutoClickInterval=null;clearInterval(proxyAutoRecoveryInterval);proxyAutoRecoveryInterval=null;
    if (smailproWebState?.monitorTimer) { clearInterval(smailproWebState.monitorTimer); smailproWebState.monitorTimer = null; }
    if (icloudStartupCleanupTimer) { clearTimeout(icloudStartupCleanupTimer); icloudStartupCleanupTimer = null; }
    for (const mt of icloudMinimizeTimers) { clearTimeout(mt); }
    icloudMinimizeTimers.clear();
    for (const sl of icloudSlots.values()) {
      if (sl?.monitorTimer) { clearInterval(sl.monitorTimer); sl.monitorTimer = null; }
    }
    for(const c of [...clients.values()]){stoppedProfiles.add(c.profileId);clearTimeout(c.retryTimer);drop(c);}
    if(ws){const socket=ws;ws=null;socket.close();}
    for(const entry of pending.values()){clearTimeout(entry.timer);entry.reject(Error('BROWSER_MODE_DISPOSED'));}pending.clear();
    stopAllUnbanSessions().catch(() => {});
  }

  // ====================== UNBAN MODE ======================
  // Launches a separate browser window with DataImpulse Mobile Proxy (Thai IP),
  // full CDP mobile emulation (UA override, touch, screen, joystick), NO bot injection,
  // and monitors whether the character has exited the jail map (= unbanned).
  // On success: plays a notification sound, clears jail status, closes the window, removes from pool.
  const net = require('net');
  const unbanSessions = new Map(); // profileId -> session object
  const unbanConfigFile = dataDir ? path.join(dataDir, 'unban_config.json') : null;

  function loadUnbanConfig() {
    if (!unbanConfigFile) return { profileIds: [], devicesByProfile: {}, useMobileProxy: false };
    try {
      const raw = JSON.parse(fs.readFileSync(unbanConfigFile, 'utf8'));
      const profileIds = Array.isArray(raw.profileIds)
        ? [...new Set(raw.profileIds.filter(id => typeof id === 'string' && id.trim()).map(id => id.trim()))]
        : [];
      const devicesByProfile = (raw.devicesByProfile && typeof raw.devicesByProfile === 'object' && !Array.isArray(raw.devicesByProfile))
        ? { ...raw.devicesByProfile }
        : {};
      return {
        profileIds,
        devicesByProfile,
        useMobileProxy: raw.useMobileProxy === true
      };
    } catch (_) {
      return { profileIds: [], devicesByProfile: {}, useMobileProxy: false };
    }
  }

  function saveUnbanConfig(cfg) {
    if (!unbanConfigFile) return;
    try {
      fs.mkdirSync(path.dirname(unbanConfigFile), { recursive: true });
      const clean = {
        profileIds: Array.isArray(cfg?.profileIds) ? [...new Set(cfg.profileIds)] : [],
        devicesByProfile: (cfg?.devicesByProfile && typeof cfg.devicesByProfile === 'object') ? cfg.devicesByProfile : {},
        useMobileProxy: Boolean(cfg?.useMobileProxy)
      };
      const tmp = unbanConfigFile + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(clean, null, 2), 'utf8');
      try { fs.renameSync(tmp, unbanConfigFile); } catch (_) {
        try { fs.unlinkSync(tmp); } catch (__) {}
        fs.writeFileSync(unbanConfigFile, JSON.stringify(clean, null, 2), 'utf8');
      }
    } catch (_) {}
  }

  function setUnbanProxyMode(useMobileProxy) {
    const cfg = loadUnbanConfig();
    cfg.useMobileProxy = Boolean(useMobileProxy);
    saveUnbanConfig(cfg);
    return getUnbanStatus();
  }

  function ensureUnbanProfileDeviceIdentity(profileId, forceRotate = false) {
    const cfg = loadUnbanConfig();
    if (!cfg.devicesByProfile) cfg.devicesByProfile = {};
    let entry = cfg.devicesByProfile[profileId];
    if (forceRotate || !entry || !UUID_V4_RE.test(entry.deviceId || '') || !SHA256_HEX_RE.test(entry.machineId || '')) {
      const deviceId = crypto.randomUUID();
      const machineId = deriveMachineId('unban-mobile:' + deviceId + ':' + Date.now());
      const sessionTag = 'unban' + crypto.randomBytes(5).toString('hex');
      entry = {
        deviceId,
        machineId,
        sessionTag,
        updatedAt: Date.now()
      };
      cfg.devicesByProfile[profileId] = entry;
      saveUnbanConfig(cfg);
    }
    const spec = resolveDeviceSpec(entry.deviceId, 'android');
    return {
      ...entry,
      deviceSpec: {
        platform: 'android',
        model: spec.model,
        gpu: spec.gpu,
        ua: spec.ua,
        touch: spec.touch || 5,
        screen: spec.screen || '384x824',
        cores: spec.cores || 8
      }
    };
  }

  function addProfilesToUnbanPool(profileIds = []) {
    const list = Array.isArray(profileIds) ? profileIds : [profileIds];
    const cfg = loadUnbanConfig();
    const set = new Set(cfg.profileIds);
    for (const rawId of list) {
      const pid = String(rawId || '').trim();
      if (!pid) continue;
      set.add(pid);
      ensureUnbanProfileDeviceIdentity(pid, false);
    }
    const freshCfg = loadUnbanConfig();
    freshCfg.profileIds = [...set];
    saveUnbanConfig(freshCfg);
    return getUnbanStatus();
  }

  async function removeProfileFromUnbanPool(profileId) {
    const pid = String(profileId || '').trim();
    if (!pid) return getUnbanStatus();
    if (unbanSessions.has(pid)) {
      await stopUnbanSession(pid, 'removed-from-pool', true).catch(() => {});
    }
    const cfg = loadUnbanConfig();
    cfg.profileIds = cfg.profileIds.filter(id => id !== pid);
    saveUnbanConfig(cfg);
    return getUnbanStatus();
  }

  function rotateUnbanDevice(profileId) {
    const pid = String(profileId || '').trim();
    if (!pid) throw new Error('Missing profileId');
    const identity = ensureUnbanProfileDeviceIdentity(pid, true);
    return {
      success: true,
      profileId: pid,
      deviceId: identity.deviceId,
      machineId: identity.machineId,
      deviceModel: identity.deviceSpec.model,
      deviceGpu: identity.deviceSpec.gpu
    };
  }

  function getDataImpulseMobileCredentials() {
    const proxySettingsFile = dataDir ? path.join(dataDir, 'proxy_settings.json') : null;
    if (!proxySettingsFile) return null;
    try {
      const raw = JSON.parse(fs.readFileSync(proxySettingsFile, 'utf8'));
      if (!raw || !raw.proxyHost || !raw.proxyUser || !raw.proxyPass) return null;
      return {
        host: String(raw.proxyHost).trim(),
        port: Number(raw.proxyPort) || 823,
        user: String(raw.proxyUser).trim(),
        pass: String(raw.proxyPass).trim(),
        country: String(raw.country || 'th').trim()
      };
    } catch (_) {
      return null;
    }
  }

  function formatDataImpulseStickyUser(credentials, sessionTag) {
    const baseUser = String(credentials.user || '').replace(/__cr[.-][a-z]{2}.*$/i, '');
    const country = String(credentials.country || 'th').toLowerCase();
    const cleanTag = String(sessionTag || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 28) || 'unban1';
    if (/dataimpulse/i.test(credentials.host || '')) {
      return `${baseUser}__cr.${country};sessid.${cleanTag};sessttl.30`;
    }
    return `${baseUser}__cr-${country}__session-${cleanTag}`;
  }

  function shouldRouteViaUnbanMobileProxy(hostname) {
    const h = String(hostname || '').toLowerCase();
    if (!h) return false;
    return (
      h === 'nightcamp.app' ||
      h.endsWith('.nightcamp.app') ||
      h === 'api.ipify.org' ||
      h.includes('ipify') ||
      h.includes('turnstile') ||
      h.includes('challenges.cloudflare.com')
    );
  }

  function connectUpstreamHttpProxy({ proxyHost, proxyPort, proxyUser, proxyPass, targetHost, targetPort, timeoutMs = 14000 }) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const headers = {
        Host: `${targetHost}:${targetPort}`,
        'Proxy-Authorization': 'Basic ' + Buffer.from(`${proxyUser || ''}:${proxyPass || ''}`).toString('base64')
      };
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
      const timer = setTimeout(() => fail(new Error('DATAIMPULSE_PROXY_TIMEOUT')), timeoutMs);
      timer.unref?.();
      req.on('connect', (res, socket, head) => {
        if (settled) { socket.destroy(); return; }
        if (res.statusCode !== 200) {
          socket.destroy();
          return fail(new Error(`DATAIMPULSE_HTTP_${res.statusCode}`));
        }
        settled = true;
        clearTimeout(timer);
        socket.setTimeout(0);
        socket.setNoDelay(true);
        try { socket.setKeepAlive(true, 15000); } catch (_) {}
        resolve({ socket, head });
      });
      req.on('timeout', () => fail(new Error('DATAIMPULSE_PROXY_TIMEOUT')));
      req.on('error', fail);
      req.end();
    });
  }

  function createUnbanLocalProxyTunnel(credentials, sessionTag) {
    return new Promise((resolve, reject) => {
      const upstreamUser = formatDataImpulseStickyUser(credentials, sessionTag);
      const sockets = new Set();
      const stats = { bytesIn: 0, bytesOut: 0 };

      const server = http.createServer((clientReq, clientRes) => {
        try {
          const parsed = new URL(clientReq.url);
          const targetHost = parsed.hostname;
          const targetPort = Number(parsed.port) || 80;
          if (!shouldRouteViaUnbanMobileProxy(targetHost)) {
            const directReq = http.request({
              hostname: targetHost,
              port: targetPort,
              path: parsed.pathname + parsed.search,
              method: clientReq.method,
              headers: clientReq.headers
            }, directRes => {
              clientRes.writeHead(directRes.statusCode || 502, directRes.headers);
              directRes.pipe(clientRes);
            });
            directReq.on('error', () => { try { clientRes.writeHead(502); clientRes.end(); } catch (_) {} });
            clientReq.pipe(directReq);
            return;
          }
          const headers = { ...clientReq.headers };
          headers['Proxy-Authorization'] = 'Basic ' + Buffer.from(`${upstreamUser}:${credentials.pass}`).toString('base64');
          const proxyReq = http.request({
            host: credentials.host,
            port: credentials.port,
            method: clientReq.method,
            path: clientReq.url,
            headers
          }, proxyRes => {
            proxyRes.on('data', chunk => { stats.bytesIn += chunk.length; });
            clientRes.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
            proxyRes.pipe(clientRes);
          });
          clientReq.on('data', chunk => { stats.bytesOut += chunk.length; });
          proxyReq.on('error', () => { try { clientRes.writeHead(502); clientRes.end(); } catch (_) {} });
          clientReq.pipe(proxyReq);
        } catch (_) {
          try { clientRes.writeHead(400); clientRes.end(); } catch (__) {}
        }
      });

      server.on('connect', async (req, clientSocket, head) => {
        sockets.add(clientSocket);
        clientSocket.on('close', () => sockets.delete(clientSocket));
        clientSocket.on('error', () => {});
        const [rawHost, rawPort] = String(req.url || '').split(':');
        const targetHost = String(rawHost || '').trim();
        const targetPort = Number(rawPort) || 443;
        if (!targetHost) {
          try { clientSocket.end('HTTP/1.1 400 Bad Request\r\n\r\n'); } catch (_) {}
          return;
        }
        try {
          if (!shouldRouteViaUnbanMobileProxy(targetHost)) {
            const directSock = net.connect({ host: targetHost, port: targetPort }, () => {
              try {
                clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
                if (head && head.length) directSock.write(head);
                directSock.pipe(clientSocket);
                clientSocket.pipe(directSock);
              } catch (_) { directSock.destroy(); clientSocket.destroy(); }
            });
            sockets.add(directSock);
            directSock.on('close', () => sockets.delete(directSock));
            directSock.on('error', () => { try { clientSocket.destroy(); } catch (_) {} });
            return;
          }
          const { socket: upSock, head: upHead } = await connectUpstreamHttpProxy({
            proxyHost: credentials.host,
            proxyPort: credentials.port,
            proxyUser: upstreamUser,
            proxyPass: credentials.pass,
            targetHost,
            targetPort,
            timeoutMs: 14000
          });
          sockets.add(upSock);
          upSock.on('close', () => sockets.delete(upSock));
          upSock.on('error', () => { try { clientSocket.destroy(); } catch (_) {} });
          upSock.on('data', chunk => { stats.bytesIn += chunk.length; });
          clientSocket.on('data', chunk => { stats.bytesOut += chunk.length; });
          if (head && head.length) stats.bytesOut += head.length;
          if (upHead && upHead.length) stats.bytesIn += upHead.length;
          clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
          if (upHead && upHead.length) clientSocket.write(upHead);
          if (head && head.length) upSock.write(head);
          upSock.pipe(clientSocket);
          clientSocket.pipe(upSock);
        } catch (_) {
          try { clientSocket.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'); } catch (__) { clientSocket.destroy(); }
        }
      });

      server.on('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        const port = addr && typeof addr === 'object' ? addr.port : 0;
        resolve({
          server,
          port,
          proxyServerUrl: `http://127.0.0.1:${port}`,
          upstreamUser,
          stats,
          close: () => {
            for (const s of sockets) { try { s.destroy(); } catch (_) {} }
            sockets.clear();
            try { server.close(); } catch (_) {}
          }
        });
      });
    });
  }

  function getProfileAuthCredentials(profileId) {
    let username = '';
    let password = '';
    let charName = '';
    try {
      const saved = loadProfileStorage(profileId);
      const rawAuth = saved[`pelican_${profileId}__auth_cfg`] || saved['pelican_auth_cfg'] || '';
      if (rawAuth) {
        const parsed = JSON.parse(rawAuth);
        if (parsed && typeof parsed === 'object') {
          if (parsed.username) username = String(parsed.username).trim();
          if (parsed.password) password = String(parsed.password);
          if (parsed.charName) charName = String(parsed.charName).trim();
        }
      }
    } catch (_) {}
    try {
      const list = typeof loadProfiles === 'function' ? (loadProfiles() || []) : [];
      const p = list.find(item => item && String(item.id) === String(profileId));
      if (p) {
        if (!username && p.account) username = String(p.account).trim();
        if (!password && p.password) password = String(p.password);
        if (!charName && (p.lastCharName || p.charName)) charName = String(p.lastCharName || p.charName).trim();
      }
    } catch (_) {}
    try {
      if (!password) {
        const credsMod = require('./credentials');
        const pw = credsMod && typeof credsMod.getPassword === 'function' ? credsMod.getPassword(profileId) : '';
        if (pw) password = String(pw);
      }
    } catch (_) {}
    if (username && password) {
      return { username, password, charName };
    }
    return null;
  }

  function unbanInitScript(profileId, identity) {
    const { deviceId, machineId, deviceSpec } = identity;
    const authCreds = getProfileAuthCredentials(profileId);
    // Pure stealth init script for unban mode:
    // - Wrapped inside a private closure (IIFE) — ZERO __pm* properties exposed on window!
    // - Scrubs CDP/WebDriver automation markers
    // - Spoofs screen dimensions, devicePixelRatio, navigator, WebGL GPU, SHA-256 machineId
    // - Enables mobile virtual joystick
    // - NO bot.js or HUD injected!
    // - Auto-fills login credentials once so the user doesn't have to type them manually
    return `(function() {
      var __pmHn = '';
      try { __pmHn = String((typeof location !== 'undefined' && location.hostname) || '').toLowerCase(); } catch (_) {}
      if (__pmHn !== 'nightcamp.app' && __pmHn.slice(-14) !== '.nightcamp.app') return;
      const __devId = ${JSON.stringify(deviceId)};
      const __machId = ${JSON.stringify(machineId)};
      const __spec = ${JSON.stringify(deviceSpec)};
      try {
        const __cleanAutomationProps = function(obj) {
          if (!obj) return;
          try {
            const names = Object.getOwnPropertyNames(obj);
            for (let i = 0; i < names.length; i++) {
              const k = names[i];
              if (k.indexOf('cdc_') !== -1 || k.indexOf('wdc_') !== -1 || k.indexOf('__webdriver') !== -1 || k.indexOf('__selenium') !== -1 || k.indexOf('__playwright') !== -1 || k.indexOf('__puppeteer') !== -1 || k.indexOf('__pm') === 0) {
                try { delete obj[k]; } catch (_) {}
              }
            }
          } catch (_) {}
        };
        __cleanAutomationProps(window);
        if (typeof document !== 'undefined') __cleanAutomationProps(document);
      } catch (_) {}
      try {
        if (window.localStorage) {
          window.localStorage.setItem('aetheria.device', __devId);
          window.localStorage.setItem('aetheria.machine', __machId);
          const __rawM = window.localStorage.getItem('webgame.mobile');
          const __mob = __rawM ? JSON.parse(__rawM) : {};
          __mob.joystick = true;
          __mob.newsOnEnter = false;
          window.localStorage.setItem('webgame.mobile', JSON.stringify(__mob));
        }
      } catch (_) {}
      try {
        if (typeof navigator !== 'undefined') {
          Object.defineProperty(Object.getPrototypeOf(navigator), 'webdriver', { get: function() { return false; }, configurable: true });
          Object.defineProperty(Object.getPrototypeOf(navigator), 'platform', { get: function() { return 'Linux armv8l'; }, configurable: true });
          Object.defineProperty(Object.getPrototypeOf(navigator), 'userAgent', { get: function() { return __spec.ua; }, configurable: true });
          Object.defineProperty(Object.getPrototypeOf(navigator), 'hardwareConcurrency', { get: function() { return __spec.cores || 8; }, configurable: true });
          Object.defineProperty(Object.getPrototypeOf(navigator), 'maxTouchPoints', { get: function() { return __spec.touch || 5; }, configurable: true });
          if (!('ontouchstart' in window)) window.ontouchstart = null;
          if (__spec.screen && typeof window.screen !== 'undefined') {
            const __spParts = String(__spec.screen).split('x');
            const __sw = parseInt(__spParts[0], 10) || 384;
            const __sh = parseInt(__spParts[1], 10) || 824;
            const __scrProto = Object.getPrototypeOf(window.screen) || window.screen;
            try {
              Object.defineProperty(__scrProto, 'width', { get: function() { return __sw; }, configurable: true });
              Object.defineProperty(__scrProto, 'height', { get: function() { return __sh; }, configurable: true });
              Object.defineProperty(__scrProto, 'availWidth', { get: function() { return __sw; }, configurable: true });
              Object.defineProperty(__scrProto, 'availHeight', { get: function() { return __sh; }, configurable: true });
              Object.defineProperty(__scrProto, 'colorDepth', { get: function() { return 24; }, configurable: true });
              Object.defineProperty(__scrProto, 'pixelDepth', { get: function() { return 24; }, configurable: true });
            } catch (_) {}
          }
          try {
            Object.defineProperty(window, 'devicePixelRatio', { get: function() { return 3; }, configurable: true });
          } catch (_) {}
          if (typeof window.matchMedia === 'function') {
            const __origMatchMedia = window.matchMedia.bind(window);
            window.matchMedia = function(q) {
              const res = __origMatchMedia(q);
              const qs = String(q || '').toLowerCase();
              if (qs.indexOf('pointer') !== -1 && qs.indexOf('coarse') !== -1) {
                return Object.assign({}, res, { matches: true, media: q });
              }
              if ((qs.indexOf('pointer') !== -1 && qs.indexOf('fine') !== -1) || (qs.indexOf('hover') !== -1 && qs.indexOf('none') === -1)) {
                return Object.assign({}, res, { matches: false, media: q });
              }
              return res;
            };
          }
        }
      } catch (_) {}
      try {
        if (typeof console !== 'undefined' && typeof console.debug === 'function') {
          const __origConsoleDebug = console.debug.bind(console);
          console.debug = function() {
            try {
              for (let i = 0; i < arguments.length; i++) {
                const arg = arguments[i];
                if (arg && (arg instanceof Error || typeof arg === 'object')) {
                  const desc = Object.getOwnPropertyDescriptor(arg, 'stack');
                  if (desc && typeof desc.get === 'function') return;
                }
              }
            } catch (_) {}
            return __origConsoleDebug.apply(console, arguments);
          };
        }
      } catch (_) {}
      try {
        const __hexToBytes = function(hex) {
          const arr = new Uint8Array(32);
          for (let i = 0; i < 32; i++) arr[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0;
          return arr.buffer;
        };
        if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
          const __origDigest = crypto.subtle.digest.bind(crypto.subtle);
          crypto.subtle.digest = function(algo, data) {
            try {
              const algoName = typeof algo === 'string' ? algo : (algo && algo.name ? String(algo.name) : '');
              if (algoName.toUpperCase() === 'SHA-256' && data && typeof TextDecoder !== 'undefined') {
                const txt = new TextDecoder().decode(data);
                if (txt && txt.split('|').length === 7 && (txt.endsWith('|win') || txt.endsWith('|mac') || txt.endsWith('|linux') || txt.endsWith('|android') || txt.endsWith('|ios') || txt.endsWith('|other'))) {
                  return Promise.resolve(__hexToBytes(__machId));
                }
              }
            } catch (_) {}
            return __origDigest(algo, data);
          };
        }
      } catch (_) {}
      try {
        const __patchWebGl = function(ctor) {
          if (!ctor || !ctor.prototype || typeof ctor.prototype.getParameter !== 'function') return;
          const __origGetParam = ctor.prototype.getParameter;
          ctor.prototype.getParameter = function(pname) {
            try {
              if (pname === 37446 && __spec && __spec.gpu) return __spec.gpu;
              if (pname === 37445 && __spec) return __spec.platform === 'android' ? 'Qualcomm' : 'Google Inc. (NVIDIA)';
            } catch (_) {}
            return __origGetParam.apply(this, arguments);
          };
        };
        if (typeof WebGLRenderingContext !== 'undefined') __patchWebGl(WebGLRenderingContext);
        if (typeof WebGL2RenderingContext !== 'undefined') __patchWebGl(WebGL2RenderingContext);
      } catch (_) {}
      try {
        const __origFetch = window.fetch;
        if (typeof __origFetch === 'function') {
          window.fetch = function(input, init) {
            try {
              const url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
              if ((url.includes('/world/enter') || url.includes('/auth/')) && init && init.body && typeof init.body === 'string') {
                const parsed = JSON.parse(init.body);
                if (parsed && typeof parsed === 'object') {
                  if (url.includes('/world/enter') || 'deviceId' in parsed) parsed.deviceId = __devId;
                  if (url.includes('/world/enter') || 'machineId' in parsed) parsed.machineId = __machId;
                  if (__spec) {
                    if ((url.includes('/world/enter') || 'gpu' in parsed) && __spec.gpu) parsed.gpu = __spec.gpu;
                    if ((url.includes('/world/enter') || 'ua' in parsed) && __spec.ua) parsed.ua = __spec.ua;
                    if ((url.includes('/world/enter') || 'touch' in parsed) && typeof __spec.touch === 'number') parsed.touch = __spec.touch;
                  }
                  init = Object.assign({}, init, { body: JSON.stringify(parsed) });
                }
              }
            } catch (_) {}
            return __origFetch.apply(this, arguments);
          };
        }
      } catch (_) {}
      ${authCreds ? `
      try {
        const __creds = ${JSON.stringify(authCreds)};
        let __lastSubmitAt = 0;
        let __lastEnterAt = 0;
        let __submitCount = 0;
        const __setInputVal = function(el, val) {
          if (!el) return;
          const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
          if (setter) setter.call(el, val);
          else el.value = val;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        const __clickEl = function(el) {
          if (!el) return;
          try { el.click(); } catch (_) {}
        };
        const __loginTimer = setInterval(function() {
          try {
            const hasMinimap = !!document.querySelector('.minimap, [class*="minimap"]');
            const loginForm = document.querySelector('form.login-form');
            const charCards = Array.from(document.querySelectorAll('.char-card:not(.empty):not(.pending-delete)')).filter(function(el) {
              return el.offsetWidth > 0 && el.offsetHeight > 0;
            });
            if (hasMinimap && !loginForm && charCards.length === 0) {
              clearInterval(__loginTimer);
              return;
            }
            const now = Date.now();
            if (loginForm) {
              const inputs = Array.from(loginForm.querySelectorAll('input')).filter(function(el) {
                return el.type !== 'checkbox' && el.type !== 'hidden' && el.offsetWidth > 0;
              });
              if (inputs.length >= 3) {
                const toLoginBtn = Array.from(loginForm.querySelectorAll('button.login-link, button.ghost, .login-links button, button, a')).find(function(b) {
                  const t = String(b.innerText || b.textContent || b.value || '').trim();
                  return t.indexOf('มีบัญชีแล้ว') !== -1 || t.indexOf('เข้าสู่ระบบ') !== -1 || t.indexOf('Log in') !== -1 || t.indexOf('Sign in') !== -1;
                });
                if (toLoginBtn) {
                  __clickEl(toLoginBtn);
                  return;
                }
              }
              const passEl = loginForm.querySelector('input[type="password"]');
              const userEl = inputs.find(function(el) { return el.type !== 'password'; }) || loginForm.querySelector('input[type="text"]');
              if (userEl && passEl && inputs.length === 2) {
                if (userEl.value !== __creds.username) __setInputVal(userEl, __creds.username);
                if (passEl.value !== __creds.password) __setInputVal(passEl, __creds.password);
                if (__submitCount < 5 && (now - __lastSubmitAt > 4500)) {
                  const submitBtn = loginForm.querySelector('button.login-go') || Array.from(loginForm.querySelectorAll('button, input[type="submit"]')).find(function(b) {
                    if (b.disabled || b.classList.contains('ghost') || b.classList.contains('login-link')) return false;
                    const t = String(b.innerText || b.textContent || b.value || '').trim();
                    if (t.indexOf('เล่นทันที') !== -1 || t.indexOf('ไม่ต้องสมัคร') !== -1 || t.indexOf('สมัครบัญชีใหม่') !== -1 || t.indexOf('มีบัญชีแล้ว') !== -1) return false;
                    return t === 'เข้าเกม' || t === 'เข้าสู่ระบบ' || t === 'Login' || t === 'Sign In' || b.type === 'submit';
                  });
                  if (submitBtn && !submitBtn.disabled) {
                    __lastSubmitAt = now;
                    __submitCount++;
                    setTimeout(function() {
                      try {
                        if (typeof loginForm.requestSubmit === 'function') {
                          loginForm.requestSubmit(submitBtn);
                          return;
                        }
                      } catch (_) {}
                      __clickEl(submitBtn);
                    }, 350);
                  }
                }
              }
              return;
            }
            if (charCards.length > 0 && (now - __lastEnterAt > 3000)) {
              let targetCard = null;
              if (__creds.charName) {
                targetCard = charCards.find(function(c) {
                  return String(c.innerText || c.textContent || '').indexOf(__creds.charName) !== -1;
                });
              }
              if (!targetCard) targetCard = charCards[0];
              if (targetCard && !targetCard.classList.contains('selected')) {
                __clickEl(targetCard);
              }
              const enterBtn = Array.from(document.querySelectorAll('button.char-enter:not([disabled]), button:not([disabled])')).find(function(b) {
                if (b.offsetWidth === 0 || b.offsetHeight === 0) return false;
                const t = String(b.innerText || b.textContent || '').trim();
                return t.indexOf('เข้าเกมด้วย') === 0 || t === 'เข้าเกม' || t === 'เริ่มเกม' || t === 'เข้าสู่โลก' || t === 'Enter World';
              });
              if (enterBtn) {
                __lastEnterAt = now;
                setTimeout(function() { __clickEl(enterBtn); }, 350);
              }
            }
          } catch (_) {}
        }, 900);
        setTimeout(function() { clearInterval(__loginTimer); }, 120000);
      } catch (_) {}
      ` : ''}
    })();`;
  }

  async function launchUnbanSession(profileId, opts = {}) {
    if (!isRealSession) throw new Error('Unban mode requires real browser session');
    const pid = String(profileId || '').trim();
    if (!pid) throw new Error('Missing profileId');
    if (unbanSessions.has(pid)) throw new Error('จอนี้อยู่ในโหมดปลดอยู่แล้ว');
    if (clients.has(pid)) throw new Error('จอนี้กำลังเปิดอยู่ในโหมดบอท กรุณาปิดจอก่อนเข้าโหมดปลด');

    const cfgNow = loadUnbanConfig();
    const useMobileProxy = opts.useMobileProxy !== undefined ? Boolean(opts.useMobileProxy) : Boolean(cfgNow.useMobileProxy);
    let credentials = null;
    if (useMobileProxy) {
      credentials = getDataImpulseMobileCredentials();
      if (!credentials) throw new Error('ไม่พบข้อมูล DataImpulse Mobile Proxy — กรุณาตั้งค่า Proxy หรือสลับเป็นโหมดเน็ตบ้าน / Wi-Fi');
    }

    await connect();

    const identity = ensureUnbanProfileDeviceIdentity(pid, Boolean(opts.rotateDevice));
    const { deviceSpec, sessionTag, deviceId, machineId } = identity;

    // Only start DataImpulse tunnel if explicitly enabled; otherwise use direct home internet (Wi-Fi) to save GB!
    const tunnel = useMobileProxy ? await createUnbanLocalProxyTunnel(credentials, sessionTag) : null;

    let browserContextId = null;
    try {
      const ctxParams = tunnel
        ? {
            disposeOnDetach: false,
            proxyServer: tunnel.proxyServerUrl,
            proxyBypassList: 'localhost,127.0.0.1'
          }
        : {
            disposeOnDetach: false
          };
      const ctxRes = await send('Target.createBrowserContext', ctxParams);
      browserContextId = ctxRes?.browserContextId || null;
    } catch (e) {
      if (tunnel) tunnel.close();
      throw new Error(`สร้าง BrowserContext สำหรับโหมดปลดไม่สำเร็จ: ${e.message}`);
    }
    if (!browserContextId) {
      if (tunnel) tunnel.close();
      throw new Error('สร้าง BrowserContext สำหรับโหมดปลดไม่สำเร็จ');
    }

    const { targetId } = await send('Target.createTarget', {
      url: 'about:blank',
      newWindow: true,
      browserContextId
    });

    const attachRes = await send('Target.attachToTarget', { targetId, flatten: true });
    const sessionId = attachRes?.sessionId;
    if (!sessionId) {
      if (tunnel) tunnel.close();
      await send('Target.closeTarget', { targetId }).catch(() => {});
      await send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
      throw new Error('ไม่สามารถเชื่อมต่อกับหน้าต่างโหมดปลดได้');
    }

    await applyCdpDeviceEmulation(sessionId, deviceSpec);
    await send('Page.enable', {}, sessionId, 5000).catch(() => {});
    await configureSessionAssetCache(sessionId, { forceDisable: true });

    const initScriptSrc = unbanInitScript(pid, identity);
    const addedScript = await send('Page.addScriptToEvaluateOnNewDocument', { source: initScriptSrc }, sessionId, 5000).catch(() => null);

    await send('Page.navigate', { url: gameUrl }, sessionId);

    const session = {
      profileId: pid,
      targetId,
      sessionId,
      browserContextId,
      tunnel,
      useMobileProxy,
      deviceId,
      machineId,
      deviceSpec,
      sessionTag,
      egressIp: useMobileProxy ? 'กำลังตรวจเช็ค IP ซิม...' : 'เน็ตบ้าน / Wi-Fi (กำลังเช็ค IP...)',
      currentMap: 'กำลังโหลดหน้าเกม...',
      inJail: null,
      seenInJail: false,
      outOfJailStreak: 0,
      startedAt: Date.now(),
      status: 'running', // running | unbanned | stopped
      initScriptId: addedScript?.identifier || null,
      monitorTimer: null,
      checkCount: 0
    };
    unbanSessions.set(pid, session);

    // Ensure profile is listed in unban pool
    const cfg = loadUnbanConfig();
    if (!cfg.profileIds.includes(pid)) {
      cfg.profileIds.push(pid);
      saveUnbanConfig(cfg);
    }

    // Check egress IP asynchronously inside the browser window
    setTimeout(async () => {
      if (session.status !== 'running') return;
      try {
        const ipRes = await send('Runtime.evaluate', {
          expression: `fetch('https://api.ipify.org?format=json').then(r => r.json()).then(d => d.ip || '').catch(() => '')`,
          returnByValue: true,
          awaitPromise: true,
          timeout: 10000
        }, session.sessionId, 12000);
        const ip = String(ipRes?.result?.value || '').trim();
        if (ip) session.egressIp = useMobileProxy ? `${ip} (4G/5G)` : `${ip} (Wi-Fi บ้าน)`;
      } catch (_) {}
    }, 2500).unref?.();

    startUnbanMonitor(session);

    const netModeLabel = useMobileProxy ? 'DataImpulse Mobile TH' : 'เน็ตบ้าน / Wi-Fi (ไม่เสีย GB)';
    console.log(`[UnbanMode] Started session for ${pid} via ${netModeLabel} (${deviceSpec.model})`);
    return {
      success: true,
      message: `เปิดจอโหมดปลดสำเร็จ — ${deviceSpec.model} (${netModeLabel})`,
      deviceModel: deviceSpec.model,
      useMobileProxy,
      deviceId,
      machineId
    };
  }

  function startUnbanMonitor(session) {
    if (session.monitorTimer) clearInterval(session.monitorTimer);
    // Check every 4 seconds whether the character has exited jail into a normal map
    session.monitorTimer = setInterval(async () => {
      if (session.status !== 'running' || !unbanSessions.has(session.profileId)) {
        clearInterval(session.monitorTimer);
        session.monitorTimer = null;
        return;
      }
      session.checkCount++;
      try {
        const result = await send('Runtime.evaluate', {
          expression: `(() => {
            try {
              const norm = s => String(s || '').replace(/⭐/g, '').replace(/\\s+/g, ' ').trim();
              const isInvalid = t => !t || t === '--' || t === '-' || /^\\d+\\s*ms$/i.test(t) || /^ch\\.?\\s*\\d+$/i.test(t) || /^\\(\\d+\\s*,\\s*\\d+\\)$/.test(t);
              let mapName = '';
              const el = document.querySelector('.minimap-name, .minimap-title, [class*="map-name"], [class*="map-title"]');
              if (el) {
                const t = norm(el.textContent || el.innerText || '');
                if (!isInvalid(t)) mapName = t;
              }
              if (!mapName) {
                const footerEls = Array.from(document.querySelectorAll('.minimap-footer span, .minimap-footer div, .minimap-footer b, .minimap-footer strong'));
                for (const fEl of footerEls) {
                  if (fEl.closest && fEl.closest('.ping-badge, .ch-picker, .minimap-ch, .minimap-portal, .guide-tracker, .minimap-zoom')) continue;
                  const t = norm(fEl.textContent || fEl.innerText || '');
                  if (!isInvalid(t)) { mapName = t; break; }
                }
              }
              const loginForm = document.querySelector('input[type="password"]');
              const charSelect = document.querySelector('.char-card, [class*="char-select"]');
              const hasMinimap = !!document.querySelector('.minimap, [class*="minimap"]');
              return {
                mapName,
                hasLoginForm: !!loginForm,
                hasCharSelect: !!charSelect,
                hasMinimap
              };
            } catch (e) {
              return { mapName: '', error: e.message };
            }
          })()`,
          returnByValue: true,
          awaitPromise: false,
          timeout: 3500
        }, session.sessionId, 4500);

        const val = result?.result?.value;
        if (!val) return;

        if (val.hasLoginForm) {
          session.currentMap = 'หน้าเข้าสู่ระบบ (Login)';
          session.outOfJailStreak = 0;
          return;
        }
        if (val.hasCharSelect && !val.mapName) {
          session.currentMap = 'หน้าเลือกตัวละคร';
          session.outOfJailStreak = 0;
          return;
        }

        const mapName = String(val.mapName || '').trim();
        if (!mapName) return;

        session.currentMap = mapName;
        const isJail = /คุก|เรือนจำ|\bprison\b|\bjail\b/i.test(mapName) && !/คุกใต้ดิน/i.test(mapName);
        session.inJail = isJail;

        if (isJail) {
          session.seenInJail = true;
          session.outOfJailStreak = 0;
          return;
        }

        const isKnownValidMap = mapName.length >= 2 && !/ไม่ทราบ|unknown|loading|กำลังโหลด/i.test(mapName) && val.hasMinimap;
        if (isKnownValidMap) {
          session.outOfJailStreak = (session.outOfJailStreak || 0) + 1;
          if (session.outOfJailStreak >= 2) {
            console.log(`[UnbanMode] ✅ Character ${session.profileId} UNBANNED — now in map "${mapName}"!`);
            session.status = 'unbanned';
            clearInterval(session.monitorTimer);
            session.monitorTimer = null;
            if (typeof onUnbanDetected === 'function') {
              try { onUnbanDetected(session.profileId, session); } catch (_) {}
            }
            setTimeout(() => {
              stopUnbanSession(session.profileId, 'auto-unbanned', true).catch(() => {});
            }, 1500);
          }
        }
      } catch (e) {
        if (isGoneError(e)) {
          stopUnbanSession(session.profileId, 'window-closed', false).catch(() => {});
        }
      }
    }, 4000);
    session.monitorTimer.unref?.();
  }

  let onUnbanDetected = null;
  function setUnbanCallback(fn) {
    onUnbanDetected = typeof fn === 'function' ? fn : null;
  }

  async function stopUnbanSession(profileId, reason = 'manual', removeFromPool = false) {
    const pid = String(profileId || '').trim();
    const session = unbanSessions.get(pid);
    if (session) {
      if (session.monitorTimer) {
        clearInterval(session.monitorTimer);
        session.monitorTimer = null;
      }
      session.status = 'stopped';
      unbanSessions.delete(pid);

      if (session.tunnel && typeof session.tunnel.close === 'function') {
        try { session.tunnel.close(); } catch (_) {}
      }

      try {
        await connect();
        if (session.targetId) await send('Target.closeTarget', { targetId: session.targetId }).catch(() => {});
        if (session.browserContextId) await send('Target.disposeBrowserContext', { browserContextId: session.browserContextId }).catch(() => {});
      } catch (_) {}
    }

    if (removeFromPool) {
      const cfg = loadUnbanConfig();
      cfg.profileIds = cfg.profileIds.filter(id => id !== pid);
      saveUnbanConfig(cfg);
    }

    console.log(`[UnbanMode] Stopped session for ${pid} (reason: ${reason}, removedFromPool: ${removeFromPool})`);
    return { success: true, message: removeFromPool ? 'ปิดจอและถอดออกจากวงปลดแล้ว' : 'ปิดหน้าต่างโหมดปลดแล้ว', profileId: pid };
  }

  async function stopAllUnbanSessions() {
    const pids = [...unbanSessions.keys()];
    for (const pid of pids) {
      await stopUnbanSession(pid, 'stop-all', false).catch(() => {});
    }
  }

  function getUnbanStatus() {
    const cfg = loadUnbanConfig();
    const creds = getDataImpulseMobileCredentials();
    const sessions = [];
    for (const [pid, s] of unbanSessions) {
      const bytesIn = s.tunnel?.stats?.bytesIn || 0;
      const bytesOut = s.tunnel?.stats?.bytesOut || 0;
      sessions.push({
        profileId: pid,
        status: s.status,
        useMobileProxy: Boolean(s.useMobileProxy),
        deviceId: s.deviceId,
        machineId: s.machineId,
        deviceModel: s.deviceSpec?.model || '',
        deviceGpu: s.deviceSpec?.gpu || '',
        egressIp: s.egressIp || '',
        currentMap: s.currentMap || '',
        inJail: s.inJail,
        startedAt: s.startedAt,
        runningMinutes: Math.max(0, Math.round((Date.now() - s.startedAt) / 60000)),
        bytesUsed: bytesIn + bytesOut
      });
    }
    const poolEntries = cfg.profileIds.map(pid => {
      const identity = ensureUnbanProfileDeviceIdentity(pid, false);
      const active = sessions.find(s => s.profileId === pid) || null;
      return {
        profileId: pid,
        deviceId: identity.deviceId,
        machineId: identity.machineId,
        deviceModel: identity.deviceSpec.model,
        deviceGpu: identity.deviceSpec.gpu,
        activeSession: active
      };
    });
    return {
      activeSessions: sessions,
      configuredProfileIds: cfg.profileIds,
      poolEntries,
      useMobileProxy: Boolean(cfg.useMobileProxy),
      hasCredentials: Boolean(creds),
      proxyHost: creds?.host || 'gw.dataimpulse.com',
      proxyPort: creds?.port || 823,
      country: creds?.country || 'th'
    };
  }

  // ====================== END UNBAN MODE ======================

  // ====================== SMAILPRO WEB PREMIUM SESSION & COOKIE AUTOMATION ======================
  const smailproWebState = {
    targetId: null,
    sessionId: null,
    isLoggedIn: false,
    isPremium: false,
    userText: '',
    csrfToken: '',
    cookieHeader: '',
    cookies: [],
    userAgent: '',
    lastCheckedAt: 0,
    lastInspectAt: 0,
    consecutiveEvalTimeouts: 0,
    monitorTimer: null,
    onSessionCallback: null,
    actionChain: Promise.resolve(),
    queueDepth: 0,
    createNeedsCaptchaUntil: 0,
    lastProtectedEmails: []
  };

  const SMAILPRO_TRIM_HELPER_JS = `
    const trimSmailProActiveList = async (app, protectedSet, targetMax, keepAddr) => {
      try {
        try { if (typeof localStorage !== 'undefined') localStorage.setItem('autoDeleteOldest', 'true'); } catch (_) {}
        if (app) app.autoDeleteOldest = true;
        if (!app || !app.emailManager || typeof app.emailManager.getAllEmails !== 'function') return [];
        const withLimTimeout = (p, ms, fb) => {
          let tid = null;
          return Promise.race([
            Promise.resolve(p).catch(() => fb),
            new Promise(res => { tid = setTimeout(() => res(fb), ms); })
          ]).finally(() => { if (tid) clearTimeout(tid); });
        };
        let activeList = await withLimTimeout(app.emailManager.getAllEmails(), 1500, []);
        if (!Array.isArray(activeList)) activeList = [];
        const maxLim = Number(app.limitActive) || (app.isPremium ? 20 : 5) || 20;
        const effTarget = (typeof targetMax === 'number' && targetMax > 0) ? targetMax : Math.max(1, maxLim - 2);
        const keepLow = String(keepAddr || '').trim().toLowerCase();
        const prot = protectedSet instanceof Set ? protectedSet : new Set();
        const archivedSet = new Set();
        const sortOldest = (arr) => arr.slice().sort((a, b) => (Number(a && a.timestamp) || 0) - (Number(b && b.timestamp) || 0));

        if (activeList.length > effTarget) {
          const unprotected = sortOldest(activeList).filter(e => {
            const addr = String(e && e.address || '').trim().toLowerCase();
            return addr && !prot.has(addr) && addr !== keepLow;
          });
          let curCount = activeList.length;
          for (const oldItem of unprotected) {
            if (curCount <= effTarget) break;
            const oldAddr = String(oldItem.address || '').trim();
            const oldLow = oldAddr.toLowerCase();
            if (!oldAddr) continue;
            if (typeof app.requestServerDelete === 'function') {
              await withLimTimeout(app.requestServerDelete(oldAddr), 1500, null);
            }
            if (typeof app.emailManager.deleteEmail === 'function') {
              await withLimTimeout(app.emailManager.deleteEmail(oldAddr), 1500, null);
            }
            archivedSet.add(oldLow);
            curCount--;
          }
          activeList = await withLimTimeout(app.emailManager.getAllEmails(), 1500, []);
          if (!Array.isArray(activeList)) activeList = [];
        }

        if (activeList.length >= maxLim) {
          const fallbackList = sortOldest(activeList).filter(e => {
            const addr = String(e && e.address || '').trim().toLowerCase();
            return addr && addr !== keepLow;
          });
          let curCount = activeList.length;
          for (const oldItem of fallbackList) {
            if (curCount <= effTarget) break;
            const oldAddr = String(oldItem.address || '').trim();
            const oldLow = oldAddr.toLowerCase();
            if (!oldAddr) continue;
            if (typeof app.requestServerDelete === 'function') {
              await withLimTimeout(app.requestServerDelete(oldAddr), 1500, null);
            }
            if (typeof app.emailManager.deleteEmail === 'function') {
              await withLimTimeout(app.emailManager.deleteEmail(oldAddr), 1500, null);
            }
            archivedSet.add(oldLow);
            curCount--;
          }
          activeList = await withLimTimeout(app.emailManager.getAllEmails(), 1500, []);
          if (!Array.isArray(activeList)) activeList = [];
        }

        app.emails = activeList;
        if (typeof app.updateHistoryCount === 'function') {
          await withLimTimeout(app.updateHistoryCount(), 1500, null);
        }
        if (app.selectedEmail) {
          const selAddr = String(typeof app.selectedEmail === 'object' ? (app.selectedEmail.address || '') : app.selectedEmail).trim().toLowerCase();
          if (selAddr && archivedSet.has(selAddr)) {
            const nextPick = activeList.length > 0 ? activeList[activeList.length - 1] : null;
            app.selectedEmail = typeof app.selectedEmail === 'object' ? nextPick : (nextPick && nextPick.address ? nextPick.address : null);
          }
        }
        return activeList;
      } catch (_) {
        return [];
      }
    };
  `;

  function setSmailProSessionCallback(fn) {
    smailproWebState.onSessionCallback = typeof fn === 'function' ? fn : null;
  }

  function parseCookieHeaderToCdpCookies(rawCookieStr) {
    const str = String(rawCookieStr || '').trim();
    if (!str) return [];
    const out = [];
    for (const part of str.split(';')) {
      const eq = part.indexOf('=');
      if (eq <= 0) continue;
      const name = part.slice(0, eq).trim();
      const value = part.slice(eq + 1).trim();
      if (!name || !value) continue;
      // Omit `domain` for smailpro.com so Chromium sets a host-only cookie matching smailpro.com's Set-Cookie header
      out.push(
        { name, value, path: '/', secure: true, sameSite: 'Lax', url: 'https://smailpro.com/temporary-email' },
        { name, value, domain: '.sonjj.com', path: '/', secure: true, sameSite: 'Lax', url: 'https://my.sonjj.com/' }
      );
    }
    return out;
  }

  async function injectSmailProHelperBanner(sessionId) {
    if (!sessionId) return;
    await send('Runtime.evaluate', {
      expression: `(() => {
        try {
          if (!document.body) return;
          const host = String(location.hostname || '').toLowerCase();
          if (host.includes('google.com') || host.includes('googleusercontent.com') || host.includes('gstatic.com')) {
            const oldBar = document.getElementById('pm-smailpro-helper-bar');
            if (oldBar) oldBar.remove();
            return;
          }
          const html = document.documentElement?.innerHTML || '';
          const alpineEl = document.querySelector('[x-data*="TemporaryEmail"]');
          const alpineData = alpineEl && alpineEl._x_dataStack && alpineEl._x_dataStack[0] ? alpineEl._x_dataStack[0] : null;
          const isLoggedIn = alpineData ? Boolean(alpineData.isLoggedIn) : /\\bisLoggedIn\\s*:\\s*true\\b/.test(html);
          const isPremium = alpineData ? Boolean(alpineData.isPremium) : /\\bisPremium\\s*:\\s*true\\b/.test(html);

          let bar = document.getElementById('pm-smailpro-helper-bar');
          if (!bar) {
            bar = document.createElement('div');
            bar.id = 'pm-smailpro-helper-bar';
            bar.style.cssText = 'position:sticky;top:0;left:0;right:0;z-index:2147483647;padding:10px 16px;font-family:system-ui,-apple-system,sans-serif;font-size:13.5px;font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:12px;box-shadow:0 4px 16px rgba(0,0,0,0.35);';
            document.body.prepend(bar);
          }

          if (host === 'smailpro.com' && isLoggedIn) {
            bar.style.background = 'linear-gradient(90deg, #065f46, #047857)';
            bar.style.color = '#ecfdf5';
            bar.style.borderBottom = '2px solid #34d399';
            bar.innerHTML = '<span>✅ [Nightcamp Manager] เชื่อมต่อและจำเซสชัน SmailPro ' + (isPremium ? '👑 PREMIUM' : 'Web') + ' สำเร็จแล้ว! บอทสามารถสร้างเมลและดึงรหัส OTP อัตโนมัติได้ทันทีโดยไม่เสีย API Credit (พับหรือปล่อยหน้าต่างนี้ไว้ได้เลย)</span>';
          } else if (host.includes('sonjj.com')) {
            bar.style.background = 'linear-gradient(90deg, #1e3a8a, #0284c7)';
            bar.style.color = '#f0f9ff';
            bar.style.borderBottom = '2px solid #38bdf8';
            bar.innerHTML = '<span>🔑 [Nightcamp Manager] กรุณาเข้าสู่ระบบบัญชี SmailPro / Sonjj Premium ของคุณในหน้านี้ — เมื่อ Login เสร็จ ระบบจะพากลับไปหน้า SmailPro และจำ Cookie ให้บอทอัตโนมัติทันที!</span>' +
              '<a href="https://smailpro.com/temporary-email" style="background:#fff;color:#0f172a;padding:5px 12px;border-radius:6px;text-decoration:none;font-size:12px;font-weight:800;white-space:nowrap;">กลับหน้า SmailPro</a>';
          } else {
            bar.style.background = 'linear-gradient(90deg, #92400e, #d97706)';
            bar.style.color = '#fffbeb';
            bar.style.borderBottom = '2px solid #fbbf24';
            const loginUrl = 'https://my.sonjj.com/login?back=' + encodeURIComponent('https://smailpro.com/temporary-email');
            bar.innerHTML = '<span>⚠️ [Nightcamp Manager] ยังไม่ได้เข้าสู่ระบบ SmailPro Premium — กดปุ่มขวาเพื่อไปหน้า Login (ล็อกอินครั้งเดียว บอทจำ Cookie ถาวร)</span>' +
              '<a href="' + loginUrl + '" style="background:#10b981;color:#fff;padding:6px 14px;border-radius:6px;text-decoration:none;font-size:12.5px;font-weight:800;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.25);">🔑 คลิกเพื่อไปหน้า Login SmailPro</a>';
          }
        } catch (_) {}
      })()`,
      returnByValue: true,
      awaitPromise: false,
      timeout: 3000
    }, sessionId, 3500).catch(() => {});
  }

  async function recoverSmailProWebTab(reason = 'timeout') {
    const oldTargetId = smailproWebState.targetId;
    const oldSessionId = smailproWebState.sessionId;
    let isAuthTab = false;
    if (oldTargetId) {
      try {
        const tRes = await send('Target.getTargets', {}, undefined, 2000).catch(() => null);
        const targets = Array.isArray(tRes?.targetInfos) ? tRes.targetInfos : [];
        const curTab = targets.find(t => t && t.targetId === oldTargetId);
        if (curTab && /accounts\.google\.com|my\.sonjj\.com/i.test(String(curTab.url || ''))) {
          isAuthTab = true;
        }
      } catch (_) {}
    }
    smailproWebState.targetId = null;
    smailproWebState.sessionId = null;
    smailproWebState.lastInspectAt = 0;
    smailproWebState.createNeedsCaptchaUntil = 0;
    if (oldSessionId) {
      await send('Target.detachFromTarget', { sessionId: oldSessionId }, undefined, 2000).catch(() => {});
    }
    if (oldTargetId && !isAuthTab) {
      await send('Target.closeTarget', { targetId: oldTargetId }, undefined, 2500).catch(() => {});
    }
    console.warn(`[BrowserMode] 🔄 SmailPro tab reset (${reason}) -> จะเปิดแท็บใหม่สะอาดอัตโนมัติในรอบถัดไป`);
  }

  async function inspectAndHarvestSmailProTab(sessionId) {
    if (!sessionId) return null;
    try {
      const [cookieRes, evalRes] = await Promise.all([
        send('Network.getCookies', {
          urls: ['https://smailpro.com/temporary-email', 'https://smailpro.com/', 'https://my.sonjj.com/']
        }, sessionId, 4500).catch(() => ({ cookies: [] })),
        send('Runtime.evaluate', {
          expression: `(async () => {
            const withTimeout = (promise, ms, fallback) => {
              let tid = null;
              return Promise.race([
                Promise.resolve(promise).catch(() => fallback),
                new Promise(res => { tid = setTimeout(() => res(fallback), ms); })
              ]).finally(() => { if (tid) clearTimeout(tid); });
            };
            const fetchWithTimeout = async (url, opts, ms) => {
              const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
              let tid = null;
              if (ctrl) tid = setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, ms);
              try {
                return await fetch(url, { ...(opts || {}), ...(ctrl ? { signal: ctrl.signal } : {}) });
              } finally {
                if (tid) clearTimeout(tid);
              }
            };
            for (let w = 0; w < 4; w++) {
              const rSt = document.readyState;
              const aEl = document.querySelector('[x-data*="TemporaryEmail"]');
              const aData = aEl && aEl._x_dataStack && aEl._x_dataStack[0] ? aEl._x_dataStack[0] : null;
              if (rSt === 'complete' && (!aEl || aData)) break;
              await new Promise(r => setTimeout(r, 250));
            }
            const html = document.documentElement?.innerHTML || '';
            const alpineEl = document.querySelector('[x-data*="TemporaryEmail"]');
            const alpineData = alpineEl && alpineEl._x_dataStack && alpineEl._x_dataStack[0] ? alpineEl._x_dataStack[0] : null;
            let isLoggedIn = alpineData ? Boolean(alpineData.isLoggedIn) : /\\bisLoggedIn\\s*:\\s*true\\b/.test(html);
            let isPremium = alpineData ? Boolean(alpineData.isPremium) : /\\bisPremium\\s*:\\s*true\\b/.test(html);
            const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
            let userText = '';
            const spans = Array.from(document.querySelectorAll('#menu span, header span, nav span'));
            for (const sp of spans) {
              const t = String(sp.textContent || '').trim();
              if (t && /^Hi!\\s+/i.test(t) && !/Guest/i.test(t)) {
                userText += (userText ? ' · ' : '') + t;
              }
            }
            if (userText && /^Hi!\\s+/i.test(userText) && !/Guest/i.test(userText)) {
              isLoggedIn = true;
            }
            const historyItems = [];
            let historyHttpStatus = 0;
            try {
              ${SMAILPRO_TRIM_HELPER_JS}
              if (alpineData && alpineData.emailManager) {
                const protSet = new Set(${JSON.stringify(Array.isArray(smailproWebState.lastProtectedEmails) ? smailproWebState.lastProtectedEmails : [])});
                const maxLim = Number(alpineData.limitActive) || (alpineData.isPremium ? 20 : 5) || 20;
                const activeList = await trimSmailProActiveList(alpineData, protSet, Math.max(1, maxLim - 2), '');
                const storageHist = await withTimeout(alpineData.emailManager.getEmailHistory(), 1200, []);
                for (const item of [...(Array.isArray(activeList) ? activeList : []), ...(Array.isArray(storageHist) ? storageHist : [])]) {
                  if (item && item.address) {
                    historyItems.push({
                      address: String(item.address).trim().toLowerCase(),
                      timestamp: Number(item.timestamp) || 0,
                      key: String(item.key || ''),
                      source: 'local_ui'
                    });
                  }
                }
              }
              if (String(location.hostname || '').toLowerCase() === 'smailpro.com') {
                const headers = { 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
                if (csrfToken) headers['X-CSRF-TOKEN'] = csrfToken;
                const cRes = await fetchWithTimeout('/app/history', { credentials: 'same-origin', headers }, 3500).catch(() => null);
                if (cRes) {
                  historyHttpStatus = Number(cRes.status) || 0;
                  if (cRes.ok) {
                    const cJson = await cRes.json().catch(() => null);
                    const rawHistory = Array.isArray(cJson?.items)
                      ? cJson.items
                      : (Array.isArray(cJson?.data) ? cJson.data : (Array.isArray(cJson?.emails) ? cJson.emails : null));
                    if (cJson && (cJson.code === 200 || Array.isArray(rawHistory))) {
                      isLoggedIn = true;
                      isPremium = true;
                      if (Array.isArray(rawHistory)) {
                        for (const item of rawHistory) {
                          const addr = String(item?.address || item?.email || item || '').trim().toLowerCase();
                          if (addr && addr.includes('@')) {
                            historyItems.push({
                              address: addr,
                              timestamp: Number(item?.timestamp || item?.created_at) || 0,
                              key: String(item?.key || ''),
                              type: String(item?.type || item?.addressType || ''),
                              server: String(item?.server || ''),
                              source: 'cloud_history'
                            });
                          }
                        }
                      }
                    }
                  }
                }
              }
            } catch (_) {}
            const hostLow = String(location.hostname || '').toLowerCase();
            const explicitlyLoggedOut = Boolean(
              hostLow === 'smailpro.com' &&
              document.readyState === 'complete' &&
              !isLoggedIn &&
              (historyHttpStatus === 401 || (alpineData && alpineData.isLoggedIn === false && historyHttpStatus !== 200))
            );
            return {
              href: location.href,
              host: hostLow,
              readyState: document.readyState,
              isLoggedIn,
              isPremium,
              explicitlyLoggedOut,
              historyHttpStatus,
              csrfToken,
              userText,
              userAgent: navigator.userAgent,
              historyItems
            };
          })()`,
          returnByValue: true,
          awaitPromise: true,
          timeout: 8000
        }, sessionId, 9000).catch(() => null)
      ]);

      const cookies = Array.isArray(cookieRes?.cookies) ? cookieRes.cookies : [];
      const smailCookies = cookies.filter(c => c && c.name && /smailpro\.com/i.test(String(c.domain || '')));
      const cookieMap = new Map();
      for (const c of smailCookies) {
        cookieMap.set(c.name, c.value);
      }
      const cookieHeader = Array.from(cookieMap.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
      const page = evalRes?.result?.value || {};

      if (page.host === 'smailpro.com') {
        smailproWebState.lastInspectAt = Date.now();
        smailproWebState.consecutiveEvalTimeouts = 0;
        if (page.isLoggedIn) {
          smailproWebState.isLoggedIn = true;
          smailproWebState.isPremium = Boolean(page.isPremium || smailproWebState.isPremium);
        } else if (page.explicitlyLoggedOut) {
          smailproWebState.isLoggedIn = false;
          smailproWebState.isPremium = false;
        }
        if (page.csrfToken) smailproWebState.csrfToken = String(page.csrfToken);
        if (page.userText) smailproWebState.userText = String(page.userText);
        if (cookieHeader) smailproWebState.cookieHeader = cookieHeader;
      }
      if (smailCookies.length > 0) smailproWebState.cookies = smailCookies;
      if (page.userAgent) smailproWebState.userAgent = String(page.userAgent);
      smailproWebState.lastCheckedAt = Date.now();

      if (smailproWebState.queueDepth <= 1 || page.host !== 'smailpro.com') {
        await injectSmailProHelperBanner(sessionId);
      }

      const snapshot = {
        targetId: smailproWebState.targetId,
        href: page.href || '',
        host: page.host || '',
        readyState: page.readyState || '',
        explicitlyLoggedOut: Boolean(page.explicitlyLoggedOut),
        isLoggedIn: smailproWebState.isLoggedIn,
        isPremium: smailproWebState.isPremium,
        userText: smailproWebState.userText,
        csrfToken: smailproWebState.csrfToken,
        cookieHeader: smailproWebState.cookieHeader,
        userAgent: smailproWebState.userAgent,
        historyItems: Array.isArray(page.historyItems) ? page.historyItems : [],
        checkedAt: smailproWebState.lastCheckedAt
      };

      if (smailproWebState.onSessionCallback && (page.host === 'smailpro.com' || cookieHeader)) {
        try { smailproWebState.onSessionCallback(snapshot); } catch (_) {}
      }
      return snapshot;
    } catch (_) {
      return null;
    }
  }

  function startSmailProLoginMonitor() {
    if (smailproWebState.monitorTimer) clearInterval(smailproWebState.monitorTimer);
    let ticks = 0;
    smailproWebState.monitorTimer = setInterval(async () => {
      ticks++;
      if (ticks > 300 || !smailproWebState.sessionId) {
        clearInterval(smailproWebState.monitorTimer);
        smailproWebState.monitorTimer = null;
        return;
      }
      if (smailproWebState.queueDepth > 0) {
        return;
      }
      try {
        const tRes = await send('Target.getTargets', {}, undefined, 4000).catch(() => null);
        const targets = Array.isArray(tRes?.targetInfos) ? tRes.targetInfos : [];
        const curTab = targets.find(t =>
          t.type === 'page' &&
          (t.targetId === smailproWebState.targetId || /smailpro\.com|my\.sonjj\.com|accounts\.google\.com/i.test(String(t.url || '')))
        );
        if (!curTab) {
          clearInterval(smailproWebState.monitorTimer);
          smailproWebState.monitorTimer = null;
          return;
        }
        const curUrl = String(curTab.url || '');
        // Do NOT run DOM evaluation or touch the page while the user is actively on Google OAuth / my.sonjj.com!
        if (/accounts\.google\.com|google\.com\/o\/oauth|my\.sonjj\.com/i.test(curUrl)) {
          return;
        }
      } catch (_) {}
      const snap = await inspectAndHarvestSmailProTab(smailproWebState.sessionId);
      if (!snap || (snap.isLoggedIn && snap.host === 'smailpro.com')) {
        clearInterval(smailproWebState.monitorTimer);
        smailproWebState.monitorTimer = null;
      }
    }, 2500);
    smailproWebState.monitorTimer.unref?.();
  }

  async function ensureSmailProWebTab({ openVisibleWindow = false, allowCreateTab = false, requireSmailProOrigin = false, cookieHeaderToInject = '', skipHarvestIfFresh = false, _recreated = false } = {}) {
    await ensureBrowser();
    await connect();

    if (
      !openVisibleWindow &&
      !cookieHeaderToInject &&
      skipHarvestIfFresh &&
      smailproWebState.targetId &&
      smailproWebState.sessionId &&
      smailproWebState.isLoggedIn &&
      (Date.now() - smailproWebState.lastInspectAt < 120000)
    ) {
      const fastPing = await send('Runtime.evaluate', {
        expression: `({ host: location.hostname, ready: document.readyState })`,
        returnByValue: true,
        timeout: 1800
      }, smailproWebState.sessionId, 2200).catch(() => null);
      const pingVal = fastPing?.result?.value;
      if (pingVal && String(pingVal.host || '').toLowerCase() === 'smailpro.com' && pingVal.ready && pingVal.ready !== 'loading') {
        smailproWebState.consecutiveEvalTimeouts = 0;
        return {
          sessionId: smailproWebState.sessionId,
          targetId: smailproWebState.targetId,
          snapshot: {
            targetId: smailproWebState.targetId,
            host: 'smailpro.com',
            isLoggedIn: smailproWebState.isLoggedIn,
            isPremium: smailproWebState.isPremium,
            csrfToken: smailproWebState.csrfToken,
            cookieHeader: smailproWebState.cookieHeader,
            userText: smailproWebState.userText,
            checkedAt: smailproWebState.lastInspectAt
          }
        };
      }
      await recoverSmailProWebTab('fast_ping_timeout');
    }

    const tRes = await send('Target.getTargets', {}, undefined, 10000);
    const targets = Array.isArray(tRes?.targetInfos) ? tRes.targetInfos : [];
    const matchingTabs = targets.filter(t =>
      t.type === 'page' &&
      (t.targetId === smailproWebState.targetId || /smailpro\.com|my\.sonjj\.com|accounts\.google\.com/i.test(String(t.url || '')))
    );
    // Prioritize an active login tab (Google OAuth / my.sonjj.com) if one is open so we never interrupt it
    const activeLoginTab = matchingTabs.find(t => /accounts\.google\.com|my\.sonjj\.com/i.test(String(t.url || ''))) || null;
    // Only close duplicate tabs if NO login flow tab is active and the duplicate is strictly a redundant smailpro.com tab
    if (!activeLoginTab && matchingTabs.length > 1) {
      for (let i = 1; i < matchingTabs.length; i++) {
        if (/smailpro\.com/i.test(String(matchingTabs[i].url || ''))) {
          await send('Target.closeTarget', { targetId: matchingTabs[i].targetId }, undefined, 2500).catch(() => {});
        }
      }
    }
    let target = activeLoginTab || matchingTabs[0] || null;
    const isTargetInAuthFlow = Boolean(target && /accounts\.google\.com|my\.sonjj\.com/i.test(String(target.url || '')));

    if (isTargetInAuthFlow && requireSmailProOrigin) {
      throw new Error('กรุณาล็อกอินในหน้าต่าง SmailPro (Google / my.sonjj.com) ที่เปิดอยู่ให้เสร็จก่อน');
    }

    // If openVisibleWindow is requested and existing target was accidentally attached to a game window (and NOT in auth flow), close it and create a standalone window
    if (target && openVisibleWindow && !isTargetInAuthFlow) {
      try {
        const smWin = await send('Browser.getWindowForTarget', { targetId: target.targetId }, undefined, 2500).catch(() => null);
        if (smWin && smWin.windowId) {
          const gameTabs = targets.filter(t => t.type === 'page' && t.targetId !== target.targetId && /nightcamp\.app/i.test(String(t.url || '')));
          for (const gt of gameTabs) {
            const gWin = await send('Browser.getWindowForTarget', { targetId: gt.targetId }, undefined, 2000).catch(() => null);
            if (gWin && gWin.windowId === smWin.windowId) {
              await send('Target.closeTarget', { targetId: target.targetId }, undefined, 2500).catch(() => {});
              target = null;
              break;
            }
          }
        }
      } catch (_) {}
    }

    let createdNew = false;
    if (!target) {
      if (!allowCreateTab && !openVisibleWindow) {
        throw new Error('NO_OPEN_SMAILPRO_TAB');
      }
      let created = null;
      let openedAsBackgroundWindow = false;
      if (openVisibleWindow) {
        created = await send('Target.createTarget', {
          url: 'https://smailpro.com/temporary-email',
          newWindow: true,
          width: 1100,
          height: 800
        });
      } else {
        created = await send('Target.createTarget', {
          url: 'https://smailpro.com/temporary-email',
          newWindow: false,
          background: true
        }).catch(() => null);
        if (!created?.targetId) {
          openedAsBackgroundWindow = true;
          created = await send('Target.createTarget', {
            url: 'https://smailpro.com/temporary-email',
            newWindow: true,
            windowState: 'minimized',
            background: true,
            focus: false,
            width: 960,
            height: 700
          }).catch(async () => {
            return await send('Target.createTarget', {
              url: 'https://smailpro.com/temporary-email',
              newWindow: true,
              background: true,
              focus: false,
              width: 960,
              height: 700
            }).catch(async () => {
              return await send('Target.createTarget', {
                url: 'https://smailpro.com/temporary-email',
                newWindow: true,
                background: true,
                width: 960,
                height: 700
              }).catch(async () => {
                return await send('Target.createTarget', {
                  url: 'https://smailpro.com/temporary-email'
                });
              });
            });
          });
        }
      }
      const targetId = created?.targetId;
      if (!targetId) throw new Error('ไม่สามารถเปิดแท็บ SmailPro ในเบราว์เซอร์ได้');
      if (openedAsBackgroundWindow && !openVisibleWindow) {
        const minimizeSmailProWin = async () => {
          try {
            const winInfo = await send('Browser.getWindowForTarget', { targetId }, undefined, 3000);
            if (winInfo && winInfo.windowId !== undefined && winInfo.bounds?.windowState !== 'minimized') {
              await send('Browser.setWindowBounds', {
                windowId: winInfo.windowId,
                bounds: { windowState: 'minimized' }
              }, undefined, 3000).catch(() => {});
            }
          } catch (_) {}
        };
        await minimizeSmailProWin();
        const smMinGuard = setTimeout(() => { minimizeSmailProWin().catch(() => {}); }, 200);
        smMinGuard.unref?.();
      }
      target = { targetId, url: 'https://smailpro.com/temporary-email' };
      createdNew = true;
      if (openVisibleWindow && startupPages.length > 0) {
        for (const blankId of startupPages.splice(0)) {
          if (blankId !== targetId) await send('Target.closeTarget', { targetId: blankId }).catch(() => {});
        }
      }
    }

    smailproWebState.targetId = target.targetId;
    const attachRes = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true }, undefined, 8000);
    const sessionId = attachRes?.sessionId;
    if (!sessionId) throw new Error('ไม่สามารถเชื่อมต่อ CDP กับแท็บ SmailPro ได้');
    smailproWebState.sessionId = sessionId;

    // If user is currently on Google OAuth or my.sonjj.com, do NOT inject cookies or navigate or evaluate scripts!
    if (isTargetInAuthFlow) {
      if (openVisibleWindow) {
        await send('Target.activateTarget', { targetId: target.targetId }, undefined, 3000).catch(() => {});
      }
      return {
        sessionId,
        targetId: target.targetId,
        snapshot: {
          targetId: target.targetId,
          href: String(target.url || ''),
          host: /accounts\.google\.com/i.test(String(target.url || '')) ? 'accounts.google.com' : 'my.sonjj.com',
          userLoggingIn: true,
          isLoggedIn: smailproWebState.isLoggedIn,
          isPremium: smailproWebState.isPremium,
          cookieHeader: smailproWebState.cookieHeader
        }
      };
    }

    await send('Page.enable', {}, sessionId, 4000).catch(() => {});
    await send('Page.setWebLifecycleState', { state: 'active' }, sessionId, 1500).catch(() => {});
    await send('Network.enable', {}, sessionId, 4000).catch(() => {});

    const effectiveCookieToInject = cookieHeaderToInject || (createdNew ? smailproWebState.cookieHeader : '');
    if (effectiveCookieToInject) {
      const cdpCookies = parseCookieHeaderToCdpCookies(effectiveCookieToInject);
      if (cdpCookies.length > 0) {
        for (const ckName of ['sonjj_session', 'XSRF-TOKEN']) {
          await send('Network.deleteCookies', { name: ckName, domain: '.smailpro.com' }, sessionId, 2000).catch(() => {});
          await send('Network.deleteCookies', { name: ckName, domain: 'smailpro.com' }, sessionId, 2000).catch(() => {});
        }
        await send('Network.setCookies', { cookies: cdpCookies }, sessionId, 4000).catch(() => {});
      }
    }

    if (openVisibleWindow) {
      try {
        const winInfo = await send('Browser.getWindowForTarget', { targetId: target.targetId }, undefined, 3000);
        if (winInfo && winInfo.windowId) {
          await send('Browser.setWindowBounds', {
            windowId: winInfo.windowId,
            bounds: { windowState: 'normal', width: 1100, height: 800 }
          }, undefined, 3000).catch(() => {});
        }
      } catch (_) {}
      await send('Target.activateTarget', { targetId: target.targetId }, undefined, 3000).catch(() => {});
      await send('Page.bringToFront', {}, sessionId, 2500).catch(() => {});
    }

    // Wait for document ready — NEVER hijack/navigate away if user is currently on my.sonjj.com or Google logging in!
    let detectedAuthHost = false;
    let consecutiveProbeFails = 0;
    for (let i = 0; i < 12; i++) {
      const r = await send('Runtime.evaluate', {
        expression: `({ href: location.href, host: location.hostname, ready: document.readyState })`,
        returnByValue: true,
        timeout: 1800
      }, sessionId, 2200).catch(() => null);
      if (!r) {
        consecutiveProbeFails++;
        if (consecutiveProbeFails >= 2) break;
        await new Promise(res => setTimeout(res, 350));
        continue;
      }
      consecutiveProbeFails = 0;
      const val = r?.result?.value;
      if (val && val.ready && val.ready !== 'loading' && val.href !== 'about:blank') {
        const hostLow = String(val.host || '').toLowerCase();
        const isUserLoggingInOnSonjj = hostLow.includes('sonjj.com') || hostLow.includes('google.com') || hostLow.includes('googleusercontent.com') || hostLow.includes('gstatic.com');
        if (isUserLoggingInOnSonjj) {
          detectedAuthHost = true;
          if (requireSmailProOrigin) {
            throw new Error('กรุณาล็อกอินในหน้าต่าง SmailPro (my.sonjj.com / Google) ที่เปิดอยู่ให้เสร็จก่อน');
          }
          break;
        }
        if (requireSmailProOrigin && hostLow !== 'smailpro.com') {
          await send('Page.navigate', { url: 'https://smailpro.com/temporary-email' }, sessionId, 8000).catch(() => {});
          await new Promise(res => setTimeout(res, 1200));
          continue;
        }
        break;
      }
      await new Promise(res => setTimeout(res, 350));
    }

    if (consecutiveProbeFails >= 2 && !createdNew && allowCreateTab && !_recreated) {
      await recoverSmailProWebTab('unresponsive_existing_tab');
      return await ensureSmailProWebTab({
        openVisibleWindow,
        allowCreateTab,
        requireSmailProOrigin,
        cookieHeaderToInject,
        skipHarvestIfFresh,
        _recreated: true
      });
    }

    if (!detectedAuthHost && (createdNew || cookieHeaderToInject)) {
      if (effectiveCookieToInject && createdNew) {
        await send('Page.navigate', { url: 'https://smailpro.com/temporary-email' }, sessionId, 8000).catch(() => {});
        await new Promise(res => setTimeout(res, 900));
      }
    }

    if (detectedAuthHost) {
      return {
        sessionId,
        targetId: target.targetId,
        snapshot: {
          targetId: target.targetId,
          userLoggingIn: true,
          isLoggedIn: smailproWebState.isLoggedIn,
          isPremium: smailproWebState.isPremium,
          cookieHeader: smailproWebState.cookieHeader
        }
      };
    }

    if (
      skipHarvestIfFresh &&
      !createdNew &&
      !cookieHeaderToInject &&
      smailproWebState.isLoggedIn &&
      (Date.now() - smailproWebState.lastInspectAt < 120000)
    ) {
      return {
        sessionId,
        targetId: target.targetId,
        snapshot: {
          targetId: target.targetId,
          host: 'smailpro.com',
          isLoggedIn: smailproWebState.isLoggedIn,
          isPremium: smailproWebState.isPremium,
          csrfToken: smailproWebState.csrfToken,
          cookieHeader: smailproWebState.cookieHeader,
          userText: smailproWebState.userText,
          checkedAt: smailproWebState.lastInspectAt
        }
      };
    }

    let snap = await inspectAndHarvestSmailProTab(sessionId);
    if (snap && !snap.isLoggedIn && !cookieHeaderToInject && smailproWebState.cookieHeader && /remember_web_/i.test(smailproWebState.cookieHeader)) {
      const cdpCookies = parseCookieHeaderToCdpCookies(smailproWebState.cookieHeader);
      if (cdpCookies.length > 0) {
        for (const ckName of ['sonjj_session', 'XSRF-TOKEN']) {
          await send('Network.deleteCookies', { name: ckName, domain: '.smailpro.com' }, sessionId, 2000).catch(() => {});
          await send('Network.deleteCookies', { name: ckName, domain: 'smailpro.com' }, sessionId, 2000).catch(() => {});
        }
        await send('Network.setCookies', { cookies: cdpCookies }, sessionId, 4000).catch(() => {});
        await send('Page.navigate', { url: 'https://smailpro.com/temporary-email' }, sessionId, 8000).catch(() => {});
        await new Promise(res => setTimeout(res, 1200));
        snap = await inspectAndHarvestSmailProTab(sessionId);
      }
    }
    return { sessionId, targetId: target.targetId, snapshot: snap };
  }

  async function smailproWebAction(payload = {}) {
    const action = String(payload?.action || '').trim();
    // Drop non-critical UI syncs when other real SmailPro actions are already queued so OTP/create never lag
    if (action === 'sync-ui-email' && smailproWebState.queueDepth >= 1) {
      return { success: true, skipped: true, reason: 'busy_queue' };
    }
    smailproWebState.queueDepth++;
    const watchdogMs = action === 'open-login' ? 40000 : 28000;
    const runSerialized = async () => {
      let wdTimer = null;
      try {
        return await Promise.race([
          smailproWebActionInner(payload),
          new Promise((_, reject) => {
            wdTimer = setTimeout(() => {
              recoverSmailProWebTab('watchdog_' + action).catch(() => {});
              reject(Object.assign(new Error('SmailPro tab watchdog timeout'), { cdpTimeout: true }));
            }, watchdogMs);
            if (typeof wdTimer.unref === 'function') wdTimer.unref();
          })
        ]);
      } finally {
        if (wdTimer) clearTimeout(wdTimer);
        smailproWebState.queueDepth = Math.max(0, smailproWebState.queueDepth - 1);
      }
    };
    const next = smailproWebState.actionChain.then(runSerialized, runSerialized);
    smailproWebState.actionChain = next.catch(() => {});
    return next;
  }

  async function smailproWebActionInner(payload = {}) {
    const action = String(payload?.action || '').trim();
    const protectedList = Array.isArray(payload?.protectedEmails)
      ? payload.protectedEmails.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)
      : [];
    if (protectedList.length > 0) {
      smailproWebState.lastProtectedEmails = protectedList;
    }
    if (payload?.cookieHeader && (!smailproWebState.cookieHeader || (/remember_web_/i.test(payload.cookieHeader) && !/remember_web_/i.test(smailproWebState.cookieHeader)))) {
      smailproWebState.cookieHeader = String(payload.cookieHeader).trim();
    }

    if (action === 'open-login') {
      const { sessionId, targetId, snapshot } = await ensureSmailProWebTab({
        openVisibleWindow: true,
        requireSmailProOrigin: false,
        cookieHeaderToInject: ''
      });
      // If user is not logged in yet and currently on smailpro.com, navigate straight to the SSO Login page so they can log in immediately!
      if (snapshot && !snapshot.isLoggedIn && snapshot.host === 'smailpro.com' && !payload?.stayOnHome) {
        const loginUrl = 'https://my.sonjj.com/login?back=' + encodeURIComponent('https://smailpro.com/temporary-email');
        await send('Page.navigate', { url: loginUrl }, sessionId, 8000).catch(() => {});
        await new Promise(res => setTimeout(res, 900));
        await injectSmailProHelperBanner(sessionId);
      }
      startSmailProLoginMonitor();
      return {
        success: true,
        targetId,
        ...(snapshot || {}),
        message: snapshot?.isLoggedIn
          ? `✅ ล็อกอิน SmailPro ${snapshot.isPremium ? '👑 Premium' : 'Web'} อยู่แล้ว! ระบบจำเซสชันและ Cookie เรียบร้อย`
          : '🌐 เปิดหน้าต่างเข้าสู่ระบบ SmailPro แล้ว — กรุณาล็อกอินในหน้าต่างที่เปิดขึ้นมา ระบบจะจำเซสชันให้อัตโนมัติทันที'
      };
    }

    if (action === 'check-session') {
      const ensureTab = Boolean(payload?.ensureTab);
      if (!ensureTab && !(await browserAlive())) {
        return {
          success: true,
          browserOpen: false,
          isLoggedIn: smailproWebState.isLoggedIn,
          isPremium: smailproWebState.isPremium,
          userText: smailproWebState.userText,
          csrfToken: smailproWebState.csrfToken,
          cookieHeader: smailproWebState.cookieHeader
        };
      }
      await connect().catch(() => {});
      const tRes = await send('Target.getTargets', {}, undefined, 6000).catch(() => null);
      const targets = Array.isArray(tRes?.targetInfos) ? tRes.targetInfos : [];
      const existing = targets.find(t =>
        t.type === 'page' &&
        (t.targetId === smailproWebState.targetId || /smailpro\.com|my\.sonjj\.com|accounts\.google\.com/i.test(String(t.url || '')))
      );
      if (existing && /my\.sonjj\.com|accounts\.google\.com/i.test(String(existing.url || ''))) {
        return {
          success: true,
          browserOpen: true,
          tabOpen: true,
          userLoggingIn: true,
          host: /accounts\.google\.com/i.test(String(existing.url || '')) ? 'accounts.google.com' : 'my.sonjj.com',
          isLoggedIn: smailproWebState.isLoggedIn,
          isPremium: smailproWebState.isPremium,
          userText: smailproWebState.userText,
          csrfToken: smailproWebState.csrfToken,
          cookieHeader: smailproWebState.cookieHeader
        };
      }
      if (!existing && !ensureTab) {
        return {
          success: true,
          browserOpen: true,
          tabOpen: false,
          isLoggedIn: smailproWebState.isLoggedIn,
          isPremium: smailproWebState.isPremium,
          userText: smailproWebState.userText,
          csrfToken: smailproWebState.csrfToken,
          cookieHeader: smailproWebState.cookieHeader
        };
      }
      // Passive check when tab exists; if ensureTab is true and no tab is open yet, open a background tab to verify
      const { snapshot } = await ensureSmailProWebTab({
        openVisibleWindow: false,
        allowCreateTab: ensureTab,
        requireSmailProOrigin: false,
        cookieHeaderToInject: ''
      });
      return {
        success: true,
        browserOpen: true,
        tabOpen: true,
        ...(snapshot || {})
      };
    }

    if (action === 'sync-ui-email') {
      if (!(await browserAlive())) return { success: false, skipped: true };
      try {
        const { sessionId } = await ensureSmailProWebTab({
          openVisibleWindow: false,
          allowCreateTab: false,
          requireSmailProOrigin: false
        });
        const emailObj = payload?.emailObj;
        const postHistory = Boolean(payload?.postHistory);
        if (!emailObj || !emailObj.address) return { success: false };
        await send('Runtime.evaluate', {
          expression: `(async () => {
            try {
              ${SMAILPRO_TRIM_HELPER_JS}
              const alpineEl = document.querySelector('[x-data*="TemporaryEmail"]');
              const app = alpineEl && alpineEl._x_dataStack && alpineEl._x_dataStack[0] ? alpineEl._x_dataStack[0] : null;
              if (!app || !app.emailManager) return false;
              const email = ${JSON.stringify(emailObj)};
              const postHistory = ${postHistory};
              const targetAddr = String(email.address || '').trim().toLowerCase();
              const protectedSet = new Set(${JSON.stringify(protectedList)});
              protectedSet.add(targetAddr);
              const maxLim = Number(app.limitActive) || (app.isPremium ? 20 : 5) || 20;
              const targetMax = Math.max(1, maxLim - 2);
              const activeList = await trimSmailProActiveList(app, protectedSet, targetMax, targetAddr);
              if (postHistory) {
                const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
                const histHeaders = { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
                if (csrf) histHeaders['X-CSRF-TOKEN'] = csrf;
                fetch('/app/history', {
                  method: 'POST',
                  headers: histHeaders,
                  credentials: 'same-origin',
                  body: JSON.stringify({ email: email.address })
                }).catch(() => {});
              }
              const existingActive = Array.isArray(activeList)
                ? activeList.find(e => e && String(e.address || '').trim().toLowerCase() === targetAddr)
                : null;
              // NEVER delete & re-add an email that is already present in the active list!
              // Calling permanentlyDeleteEmail() on every poll made SmailPro drop active OTP inboxes & race with Alpine UI.
              if (!existingActive) {
                const dup = await app.emailManager.getEmail(email.address, true).catch(() => null);
                if (dup) {
                  email.messages = (Array.isArray(email.messages) && email.messages.length > 0) ? email.messages : (dup.messages || []);
                  if (!email.key && dup.key) email.key = dup.key;
                  if (typeof app.emailManager.permanentlyDeleteEmail === 'function') {
                    await app.emailManager.permanentlyDeleteEmail(email.address).catch(() => {});
                  }
                }
                await app.emailManager.addEmail(email);
                if (typeof app.limit === 'function') {
                  await app.limit(email.address);
                }
              }
              app.emails = await app.emailManager.getAllEmails().catch(() => app.emails || []);
              if (typeof app.updateHistoryCount === 'function') {
                await app.updateHistoryCount().catch(() => {});
              }
              return true;
            } catch (_) {
              return false;
            }
          })()`,
          returnByValue: true,
          awaitPromise: true,
          timeout: 4500
        }, sessionId, 5000).catch(() => {});
        return { success: true };
      } catch (_) {
        return { success: false, skipped: true };
      }
    }

    if (action === 'inject-cookies') {
      const rawCookie = String(payload?.cookieHeader || '').trim();
      if (!rawCookie) throw new Error('กรุณาวาง Cookie ของเว็บ SmailPro ก่อน');
      const { snapshot } = await ensureSmailProWebTab({
        openVisibleWindow: false,
        allowCreateTab: true,
        requireSmailProOrigin: true,
        cookieHeaderToInject: rawCookie
      });
      return {
        success: true,
        ...(snapshot || {})
      };
    }

    if (action === 'web-cloud-history') {
      const { snapshot } = await ensureSmailProWebTab({
        openVisibleWindow: false,
        allowCreateTab: true,
        requireSmailProOrigin: true,
        skipHarvestIfFresh: false,
        cookieHeaderToInject: ''
      });
      return {
        success: true,
        items: Array.isArray(snapshot?.historyItems) ? snapshot.historyItems : [],
        isLoggedIn: Boolean(snapshot?.isLoggedIn),
        isPremium: Boolean(snapshot?.isPremium)
      };
    }

    if (action === 'web-delete-email') {
      if (!(await browserAlive())) return { success: false, skipped: true };
      const addrToDel = String(payload?.address || '').trim().toLowerCase();
      if (!addrToDel) return { success: false };
      // HARD GUARD: NEVER delete any email that is actively waiting for OTP or bound to an unverified profile!
      if (protectedList.includes(addrToDel)) {
        return { success: false, protected: true, skipped: true };
      }
      try {
        const { sessionId } = await ensureSmailProWebTab({
          openVisibleWindow: false,
          allowCreateTab: false,
          requireSmailProOrigin: false
        });
        await send('Runtime.evaluate', {
          expression: `(async () => {
            try {
              const addr = ${JSON.stringify(addrToDel)};
              const alpineEl = document.querySelector('[x-data*="TemporaryEmail"]');
              const app = alpineEl && alpineEl._x_dataStack && alpineEl._x_dataStack[0] ? alpineEl._x_dataStack[0] : null;
              if (app) {
                if (typeof app.requestServerDelete === 'function') await app.requestServerDelete(addr).catch(() => {});
                if (app.emailManager && typeof app.emailManager.deleteEmail === 'function') {
                  await app.emailManager.deleteEmail(addr).catch(() => {});
                }
                if (app.emailManager && typeof app.emailManager.getAllEmails === 'function') {
                  app.emails = await app.emailManager.getAllEmails().catch(() => app.emails || []);
                }
                if (typeof app.updateHistoryCount === 'function') {
                  await app.updateHistoryCount().catch(() => {});
                }
                if (app.selectedEmail) {
                  const selAddr = String(typeof app.selectedEmail === 'object' ? (app.selectedEmail.address || '') : app.selectedEmail).trim().toLowerCase();
                  if (selAddr === addr && Array.isArray(app.emails)) {
                    const nextPick = app.emails.length > 0 ? app.emails[app.emails.length - 1] : null;
                    app.selectedEmail = typeof app.selectedEmail === 'object' ? nextPick : (nextPick && nextPick.address ? nextPick.address : null);
                  }
                }
              }
              return true;
            } catch (_) {
              return false;
            }
          })()`,
          returnByValue: true,
          awaitPromise: true,
          timeout: 4500
        }, sessionId, 5000).catch(() => {});
        return { success: true };
      } catch (_) {
        return { success: false };
      }
    }

    if (action === 'web-create') {
      const query = payload?.query || { username: 'random', type: 'real', domain: 'outlook.com', server: '2' };
      const deferUiPersist = Boolean(payload?.deferUiPersist);
      const excludeList = Array.isArray(payload?.excludeEmails)
        ? payload.excludeEmails.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)
        : [];
      const preferCaptchaFirst = Boolean(smailproWebState.createNeedsCaptchaUntil > Date.now());
      const { sessionId, snapshot } = await ensureSmailProWebTab({
        openVisibleWindow: false,
        allowCreateTab: true,
        requireSmailProOrigin: true,
        cookieHeaderToInject: '',
        skipHarvestIfFresh: true
      });
      let evalRes = null;
      try {
        evalRes = await send('Runtime.evaluate', {
          expression: `(async () => {
            ${SMAILPRO_TRIM_HELPER_JS}
            const withTimeout = (promise, ms, fallback) => {
              let tid = null;
              return Promise.race([
                Promise.resolve(promise).catch(() => fallback),
                new Promise(res => { tid = setTimeout(() => res(fallback), ms); })
              ]).finally(() => { if (tid) clearTimeout(tid); });
            };
            const fetchWithTimeout = async (url, opts, ms) => {
              const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
              let tid = null;
              if (ctrl) tid = setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, ms);
              try {
                return await fetch(url, { ...(opts || {}), ...(ctrl ? { signal: ctrl.signal } : {}) });
              } finally {
                if (tid) clearTimeout(tid);
              }
            };
            try {
              const excludeSet = new Set(${JSON.stringify(excludeList)});
              const protectedSet = new Set(${JSON.stringify(protectedList)});
              const preferCaptchaFirst = ${preferCaptchaFirst};
              const deferUiPersist = ${deferUiPersist};
              const alpineEl = document.querySelector('[x-data*="TemporaryEmail"]');
              const app = alpineEl && alpineEl._x_dataStack && alpineEl._x_dataStack[0] ? alpineEl._x_dataStack[0] : null;
              if (app && app.emailManager) {
                const maxLim = Number(app.limitActive) || (app.isPremium ? 20 : 5) || 20;
                await trimSmailProActiveList(app, protectedSet, Math.max(1, maxLim - 2), '');
              }
              const query = ${JSON.stringify(query)};
              const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
              const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
              if (csrf) headers['X-CSRF-TOKEN'] = csrf;
              let fetchCount = 0;
              let usedCaptchaRetry = false;
              let captchaTimedOut = false;
              if ((preferCaptchaFirst || (app && !app.isLoggedIn)) && app && typeof app.captcha === 'function') {
                const capToken = await withTimeout(app.captcha('create'), 5500, '__CAPTCHA_TIMEOUT__');
                if (capToken === '__CAPTCHA_TIMEOUT__') {
                  captchaTimedOut = true;
                } else if (capToken) {
                  headers['x-captcha'] = capToken;
                }
              }
              let data = null;
              let res = null;
              const q = new URLSearchParams({ ...query, _t: String(Date.now()) }).toString();
              fetchCount++;
              try {
                res = await fetchWithTimeout('/app/create?' + q, {
                  method: 'GET',
                  headers,
                  credentials: 'same-origin'
                }, 7000);
              } catch (fetchErr) {
                return {
                  success: false,
                  status: 408,
                  fetchTimeout: true,
                  fetchCount,
                  error: 'SmailPro /app/create fetch timeout'
                };
              }
              data = await res.json().catch(() => null);
              if (!res.ok && res.status === 403 && /captcha/i.test(String(data?.msg || data?.message || ''))) {
                if (captchaTimedOut) {
                  return {
                    success: false,
                    status: 403,
                    captchaTimeout: true,
                    fetchCount,
                    error: 'SmailPro captcha timeout in background tab'
                  };
                }
                if (!headers['x-captcha'] && app && typeof app.captcha === 'function') {
                  const capToken = await withTimeout(app.captcha('create'), 5500, '__CAPTCHA_TIMEOUT__');
                  if (capToken === '__CAPTCHA_TIMEOUT__') {
                    return {
                      success: false,
                      status: 403,
                      captchaTimeout: true,
                      fetchCount,
                      error: 'SmailPro captcha timeout in background tab'
                    };
                  }
                  if (capToken) {
                    headers['x-captcha'] = capToken;
                    usedCaptchaRetry = true;
                    fetchCount++;
                    try {
                      res = await fetchWithTimeout('/app/create?' + q, {
                        method: 'GET',
                        headers,
                        credentials: 'same-origin'
                      }, 7000);
                    } catch (retryFetchErr) {
                      return {
                        success: false,
                        status: 408,
                        fetchTimeout: true,
                        fetchCount,
                        usedCaptchaRetry,
                        error: 'SmailPro /app/create fetch timeout'
                      };
                    }
                    data = await res.json().catch(() => null);
                  }
                }
              }
              if (!res.ok || !data || !data.address) {
                const retryAfterSec = Number(res.headers?.get?.('retry-after') || 0) || 0;
                return {
                  success: false,
                  status: res.status,
                  retryAfterSec,
                  fetchCount,
                  usedCaptchaRetry,
                  captchaTimeout: false,
                  error: (data && (data.msg || data.message)) || ('HTTP ' + res.status)
                };
              }
              const candAddr = String(data.address || '').trim().toLowerCase();
              const wantedDomain = String(query && query.domain || '').trim().toLowerCase();
              if (wantedDomain === 'outlook.com' && !/@(outlook|hotmail|live|msn)\\./i.test(candAddr)) {
                return {
                  success: false,
                  status: 422,
                  wrongProviderDomain: true,
                  returnedAddress: candAddr,
                  fetchCount,
                  usedCaptchaRetry,
                  error: 'WRONG_PROVIDER_DOMAIN'
                };
              }
              if (wantedDomain === 'gmail.com' && !/@(gmail|googlemail)\\.com$/i.test(candAddr)) {
                return {
                  success: false,
                  status: 422,
                  wrongProviderDomain: true,
                  returnedAddress: candAddr,
                  fetchCount,
                  usedCaptchaRetry,
                  error: 'WRONG_PROVIDER_DOMAIN'
                };
              }
              const atIdxCand = candAddr.indexOf('@');
              if (String(query && query.type || 'real') !== 'alias' && atIdxCand > 0 && candAddr.slice(0, atIdxCand).includes('+')) {
                return {
                  success: false,
                  status: 422,
                  plusAliasRejected: true,
                  returnedAddress: candAddr,
                  fetchCount,
                  usedCaptchaRetry,
                  error: 'PLUS_ALIAS_REJECTED'
                };
              }
              if (excludeSet.has(candAddr)) {
                // CRITICAL FIX: NEVER call requestServerDelete / deleteEmail on a collided pool email!
                // Another screen on this PC may currently be using candAddr and waiting for its 6-digit OTP!
                return {
                  success: false,
                  status: 409,
                  fetchCount,
                  usedCaptchaRetry,
                  error: 'DUPLICATE_POOL_EMAIL'
                };
              }
              // Fire-and-forget UI/history persistence AFTER /app/create succeeds so IndexedDB/limit locks NEVER discard a created email!
              const savedAddr = data.address;
              const savedTs = Number(data.timestamp) || Math.floor(Date.now() / 1000);
              const savedKey = String(data.key || '');
              if (!deferUiPersist) {
                setTimeout(() => {
                  (async () => {
                    try {
                      fetch('/app/history', {
                        method: 'POST',
                        headers,
                        credentials: 'same-origin',
                        body: JSON.stringify({ email: savedAddr })
                      }).catch(() => {});
                      if (app && app.emailManager) {
                        const maxLim = Number(app.limitActive) || (app.isPremium ? 20 : 5) || 20;
                        await trimSmailProActiveList(app, protectedSet, Math.max(1, maxLim - 2), candAddr);
                        const activeNow = await withTimeout(app.emailManager.getAllEmails(), 1500, []);
                        const alreadyInActive = Array.isArray(activeNow) && activeNow.some(e => e && String(e.address || '').trim().toLowerCase() === candAddr);
                        if (!alreadyInActive) {
                          const dup = await withTimeout(app.emailManager.getEmail(savedAddr, true), 1500, null);
                          if (dup && typeof app.emailManager.permanentlyDeleteEmail === 'function') {
                            await withTimeout(app.emailManager.permanentlyDeleteEmail(savedAddr), 1500, null);
                          }
                          await withTimeout(app.emailManager.addEmail({ address: savedAddr, timestamp: savedTs, key: savedKey, messages: dup?.messages || [] }), 1500, null);
                          if (typeof app.limit === 'function') await withTimeout(app.limit(savedAddr), 1500, null);
                          app.emails = await withTimeout(app.emailManager.getAllEmails(), 1500, app.emails || []);
                          if (typeof app.updateHistoryCount === 'function') await withTimeout(app.updateHistoryCount(), 1500, null);
                        }
                      }
                    } catch (_) {}
                  })();
                }, 0);
              }
              return {
                success: true,
                fetchCount,
                usedCaptchaRetry,
                address: candAddr,
                timestamp: savedTs,
                key: savedKey
              };
            } catch (e) {
              return { success: false, error: e.message || String(e) };
            }
          })()`,
          returnByValue: true,
          awaitPromise: true,
          timeout: 20000
        }, sessionId, 22000);
      } catch (evalErr) {
        smailproWebState.consecutiveEvalTimeouts = (smailproWebState.consecutiveEvalTimeouts || 0) + 1;
        await recoverSmailProWebTab('web_create_eval_err').catch(() => {});
        return {
          success: false,
          cdpTimeout: true,
          fetchCount: 0,
          isLoggedIn: snapshot?.isLoggedIn || smailproWebState.isLoggedIn || false,
          isPremium: snapshot?.isPremium || smailproWebState.isPremium || false,
          error: 'แท็บ SmailPro ตอบสนองช้า (กำลังรีเฟรชแท็บอัตโนมัติ)'
        };
      }

      const out = evalRes?.result?.value;
      if (out?.captchaTimeout) {
        await recoverSmailProWebTab('web_create_captcha_timeout').catch(() => {});
        return {
          success: false,
          status: 403,
          captchaTimeout: true,
          cdpTimeout: true,
          fetchCount: Number(out?.fetchCount || 0) || 0,
          isLoggedIn: snapshot?.isLoggedIn || smailproWebState.isLoggedIn || false,
          isPremium: snapshot?.isPremium || smailproWebState.isPremium || false,
          error: 'SmailPro captcha timeout (รีเฟรชแท็บอัตโนมัติแล้ว)'
        };
      }
      if (out?.fetchTimeout) {
        return {
          success: false,
          status: 408,
          fetchTimeout: true,
          fetchCount: Number(out?.fetchCount || 1) || 1,
          isLoggedIn: snapshot?.isLoggedIn || smailproWebState.isLoggedIn || false,
          isPremium: snapshot?.isPremium || smailproWebState.isPremium || false,
          error: out?.error || 'SmailPro /app/create timeout'
        };
      }
      if (out?.usedCaptchaRetry || (out?.status === 403 && /captcha/i.test(String(out?.error || '')))) {
        smailproWebState.createNeedsCaptchaUntil = Date.now() + 20 * 60 * 1000;
      } else if (out?.success && preferCaptchaFirst && !out?.usedCaptchaRetry) {
        smailproWebState.createNeedsCaptchaUntil = 0;
      }
      if (out?.success) {
        smailproWebState.consecutiveEvalTimeouts = 0;
        if (!smailproWebState.cookieHeader || (Date.now() - smailproWebState.lastInspectAt > 180000)) {
          await inspectAndHarvestSmailProTab(sessionId).catch(() => {});
        }
      }
      if (!out || !out.success) {
        return {
          success: false,
          status: out?.status || 0,
          retryAfterSec: Number(out?.retryAfterSec || 0) || 0,
          fetchCount: Number(out?.fetchCount || 1) || 1,
          isLoggedIn: snapshot?.isLoggedIn || smailproWebState.isLoggedIn || false,
          isPremium: snapshot?.isPremium || smailproWebState.isPremium || false,
          error: out?.error || 'สร้างอีเมลผ่าน SmailPro Web ไม่สำเร็จ'
        };
      }
      smailproWebState.isLoggedIn = true;
      return {
        ...out,
        isLoggedIn: true,
        isPremium: smailproWebState.isPremium
      };
    }

    if (action === 'web-inbox') {
      const address = String(payload?.address || '').trim().toLowerCase();
      const timestamp = Number(payload?.timestamp) || Math.floor(Date.now() / 1000);
      const key = String(payload?.key || '');
      const forceRestoreKey = Boolean(payload?.forceRestoreKey);
      const restorePlanPayload = Array.isArray(payload?.restorePlan) ? payload.restorePlan : [];
      const preferCaptchaFirst = Boolean(smailproWebState.createNeedsCaptchaUntil > Date.now());
      if (!address) throw new Error('Missing email address for web-inbox');

      const { sessionId } = await ensureSmailProWebTab({
        openVisibleWindow: false,
        allowCreateTab: true,
        requireSmailProOrigin: true,
        cookieHeaderToInject: '',
        skipHarvestIfFresh: true
      });

      const evalTimeoutMs = (forceRestoreKey || !key) ? 36000 : 28000;
      let evalRes = null;
      try {
        evalRes = await send('Runtime.evaluate', {
          expression: `(async () => {
            ${SMAILPRO_TRIM_HELPER_JS}
            const withTimeout = (promise, ms, fallback) => {
              let tid = null;
              return Promise.race([
                Promise.resolve(promise).catch(() => fallback),
                new Promise(res => { tid = setTimeout(() => res(fallback), ms); })
              ]).finally(() => { if (tid) clearTimeout(tid); });
            };
            const fetchWithTimeout = async (url, opts, ms) => {
              const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
              let tid = null;
              if (ctrl) tid = setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, ms);
              try {
                return await fetch(url, { ...(opts || {}), ...(ctrl ? { signal: ctrl.signal } : {}) });
              } finally {
                if (tid) clearTimeout(tid);
              }
            };
            try {
              const addr = ${JSON.stringify(address)};
              const forceRestore = ${forceRestoreKey};
              const preferCaptchaFirst = ${preferCaptchaFirst};
              const protectedSet = new Set(${JSON.stringify(protectedList)});
              protectedSet.add(addr);
              const domain = addr.split('@')[1] || '';
              const localPart = addr.split('@')[0] || '';
              const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
              const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json' };
              if (csrf) headers['X-CSRF-TOKEN'] = csrf;

              const payloadPlan = ${JSON.stringify(restorePlanPayload)};
              const defaultPlan = (() => {
                if (!localPart || !domain) return [];
                const isG = domain === 'gmail.com' || domain === 'googlemail.com';
                const isMs = /^(outlook\\.|hotmail\\.com|live\\.com)/i.test(domain);
                const aliasFirst = localPart.includes('+') || (isG && localPart.includes('.')) || (!isG && !isMs);
                const tps = aliasFirst ? ['alias', 'real'] : ['real', 'alias'];
                const srvs = (isG || isMs) ? ['2', '1', '3'] : ['1', '2'];
                const out = [];
                for (const s of srvs) out.push({ tp: tps[0], srv: s });
                out.push({ tp: tps[1], srv: srvs[0] });
                return out;
              })();
              const restorePlan = (Array.isArray(payloadPlan) && payloadPlan.length > 0 ? payloadPlan : defaultPlan).slice(0, 4);

              let curKey = forceRestore ? '' : ${JSON.stringify(key)};
              let curTs = ${Number(timestamp) || Math.floor(Date.now() / 1000)};

              const alpineEl = document.querySelector('[x-data*="TemporaryEmail"]');
              const app = alpineEl && alpineEl._x_dataStack && alpineEl._x_dataStack[0] ? alpineEl._x_dataStack[0] : null;
              let cachedUiMessages = [];
              // Check SmailPro's own IndexedDB & live Alpine state to recover key/messages WITHOUT calling /app/create (unless forceRestore is true)!
              if (app && app.emailManager && typeof app.emailManager.getEmail === 'function') {
                const stored = await withTimeout(app.emailManager.getEmail(addr, true), 1200, null);
                if (stored) {
                  if (!forceRestore && !curKey && stored.key) curKey = String(stored.key);
                  if (stored.timestamp && (!curTs || Number(stored.timestamp) < curTs)) curTs = Number(stored.timestamp);
                  if (Array.isArray(stored.messages) && stored.messages.length > 0) {
                    cachedUiMessages = stored.messages;
                  }
                }
              }

              let restoredDuringCall = false;
              let restoredType = '';
              let restoredServer = '';
              let usedCaptchaRetry = false;
              let restoreRateLimited = false;
              let restoreRetryAfterSec = 0;

              const restoreKey = async () => {
                if (!localPart || !domain) return false;
                if (app && app.emailManager) {
                  const maxLim = Number(app.limitActive) || (app.isPremium ? 20 : 5) || 20;
                  await trimSmailProActiveList(app, protectedSet, Math.max(1, maxLim - 2), addr);
                }
                const createHeaders = { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
                if (csrf) createHeaders['X-CSRF-TOKEN'] = csrf;
                if ((preferCaptchaFirst || (app && !app.isLoggedIn)) && app && typeof app.captcha === 'function') {
                  const capToken = await withTimeout(app.captcha('create'), 5500, '');
                  if (capToken) createHeaders['x-captcha'] = capToken;
                }
                for (let ri = 0; ri < restorePlan.length; ri++) {
                  if (ri > 0) await new Promise(r => setTimeout(r, 900));
                  const { tp, srv } = restorePlan[ri];
                  const rq = new URLSearchParams({ username: localPart, domain, type: tp, server: srv }).toString();
                  let rRes = await fetchWithTimeout('/app/create?' + rq, { method: 'GET', headers: createHeaders, credentials: 'same-origin' }, 7000).catch(() => null);
                  if (!rRes) continue;
                  if (rRes.status === 429) {
                    restoreRateLimited = true;
                    restoreRetryAfterSec = Number(rRes.headers?.get?.('retry-after') || 0) || 0;
                    return false;
                  }
                  let rData = await rRes.json().catch(() => null);
                  if (!rRes.ok && rRes.status === 403 && /captcha/i.test(String(rData?.msg || rData?.message || '')) && app && typeof app.captcha === 'function') {
                    const capToken = await withTimeout(app.captcha('create'), 5500, '');
                    if (capToken) {
                      createHeaders['x-captcha'] = capToken;
                      usedCaptchaRetry = true;
                      rRes = await fetchWithTimeout('/app/create?' + rq, { method: 'GET', headers: createHeaders, credentials: 'same-origin' }, 7000).catch(() => null);
                      if (!rRes) continue;
                      if (rRes.status === 429) {
                        restoreRateLimited = true;
                        restoreRetryAfterSec = Number(rRes.headers?.get?.('retry-after') || 0) || 0;
                        return false;
                      }
                      rData = await rRes.json().catch(() => null);
                    }
                  }
                  if (!rRes.ok && rData && /slow\\s*down|too\\s*many|try\\s*again/i.test(String(rData.msg || rData.message || ''))) {
                    restoreRateLimited = true;
                    restoreRetryAfterSec = Number(rRes.headers?.get?.('retry-after') || 0) || 0;
                    return false;
                  }
                  if (rRes.ok && rData && rData.key) {
                    const gotAddr = String(rData.address || '').trim().toLowerCase();
                    if (gotAddr && gotAddr !== addr) continue;
                    curKey = String(rData.key);
                    restoredDuringCall = true;
                    restoredType = tp;
                    restoredServer = srv;
                    const rTs = Number(rData.timestamp) || 0;
                    if (!curTs || (rTs > 0 && rTs < curTs)) {
                      curTs = rTs;
                    }
                    if (app && app.emailManager) {
                      const savedKey = curKey;
                      const savedTs = curTs;
                      await (async () => {
                        try {
                          const activeNow = await withTimeout(app.emailManager.getAllEmails(), 1200, []);
                          const alreadyInActive = Array.isArray(activeNow) && activeNow.some(e => e && String(e.address || '').trim().toLowerCase() === addr);
                          if (!alreadyInActive) {
                            const dup = await withTimeout(app.emailManager.getEmail(addr, true), 1200, null);
                            if (dup && typeof app.emailManager.permanentlyDeleteEmail === 'function') {
                              await withTimeout(app.emailManager.permanentlyDeleteEmail(addr), 1200, null);
                            }
                            await withTimeout(app.emailManager.addEmail({ address: addr, timestamp: savedTs, key: savedKey, messages: dup?.messages || [] }), 1200, null);
                            if (typeof app.limit === 'function') await withTimeout(app.limit(addr), 1200, null);
                            app.emails = await withTimeout(app.emailManager.getAllEmails(), 1200, app.emails || []);
                            if (typeof app.updateHistoryCount === 'function') await withTimeout(app.updateHistoryCount(), 1200, null);
                          }
                        } catch (_) {}
                      })();
                    }
                    return true;
                  }
                }
                return false;
              };

              if (forceRestore || !curKey) {
                await restoreKey();
              }

              const isGoogle = domain === 'gmail.com' || domain === 'googlemail.com';
              const isMicrosoft = /^(outlook\\.|hotmail\\.com)/i.test(domain);
              const inboxUrl = isGoogle
                ? 'https://api.sonjj.com/v1/temp_gmail/inbox'
                : (isMicrosoft ? 'https://api.sonjj.com/v1/temp_outlook/inbox' : 'https://api.sonjj.com/v1/temp_email/inbox');

              const fetchPayloadAndMessages = async () => {
                // Single 2-hour lookback window (avoid double subtraction!)
                const nowSec = Math.floor(Date.now() / 1000);
                const safeBaseTs = Math.min(Number(curTs) || nowSec, nowSec);
                const queryTs = Math.max(0, safeBaseTs - 7200);
                const pRes = await fetchWithTimeout('/app/inbox', {
                  method: 'POST',
                  headers,
                  credentials: 'same-origin',
                  body: JSON.stringify([{ address: addr, timestamp: queryTs, key: curKey }])
                }, 12000).catch(() => null);
                if (!pRes) {
                  return { ok: false, status: 408, error: 'ไม่สามารถติดต่อ SmailPro /app/inbox ได้' };
                }
                if (!pRes.ok) {
                  const errBody = await pRes.json().catch(() => null);
                  return {
                    ok: false,
                    status: pRes.status,
                    retryAfterSec: Number(pRes.headers?.get?.('retry-after') || 0) || 0,
                    error: (errBody && (errBody.msg || errBody.message)) || ('Inbox payload HTTP ' + pRes.status)
                  };
                }
                const pArr = await pRes.json().catch(() => null);
                const firstItem = Array.isArray(pArr) ? pArr[0] : null;
                const payloadToken = (firstItem && firstItem.payload) ? String(firstItem.payload) : '';
                if (firstItem && firstItem.key) curKey = String(firstItem.key);
                if (!payloadToken) {
                  return { ok: false, status: 0, error: 'ไม่สามารถขอ payload เปิดกล่องจดหมายจาก SmailPro Web ได้ (กรุณาเช็กว่าล็อกอิน SmailPro Premium แล้ว)' };
                }
                const mRes = await fetchWithTimeout(inboxUrl + '?payload=' + encodeURIComponent(payloadToken), {}, 12000).catch(() => null);
                if (!mRes) {
                  return { ok: false, status: 408, error: 'SmailPro inbox fetch timeout' };
                }
                const mData = await mRes.json().catch(() => ({}));
                if (!mRes.ok) {
                  return {
                    ok: false,
                    status: mRes.status,
                    retryAfterSec: Number(mRes.headers?.get?.('retry-after') || 0) || 0,
                    error: mData?.detail?.error?.message || mData?.msg || mData?.message || ('Inbox HTTP ' + mRes.status)
                  };
                }
                return {
                  ok: true,
                  liveMsgs: Array.isArray(mData?.messages) ? mData.messages : []
                };
              };

              let resultTry = await fetchPayloadAndMessages();
              if (!resultTry.ok && !restoredDuringCall && !restoreRateLimited && resultTry.status !== 429 && resultTry.status !== 408) {
                const ok = await restoreKey();
                if (ok) {
                  resultTry = await fetchPayloadAndMessages();
                }
              }

              if (!resultTry.ok) {
                if (cachedUiMessages.length > 0 && !restoreRateLimited) {
                  return {
                    success: true,
                    key: curKey,
                    timestamp: curTs,
                    messages: cachedUiMessages,
                    fromUiCache: true,
                    restoredFromCloud: restoredDuringCall,
                    addressType: restoredType,
                    server: restoredServer,
                    usedCaptchaRetry
                  };
                }
                return {
                  success: false,
                  key: curKey,
                  timestamp: curTs,
                  status: restoreRateLimited ? 429 : (resultTry.status || 0),
                  retryAfterSec: restoreRateLimited ? restoreRetryAfterSec : (resultTry.retryAfterSec || 0),
                  restoreRateLimited,
                  usedCaptchaRetry,
                  error: restoreRateLimited
                    ? 'SmailPro rate limited while restoring inbox (Slow down)'
                    : (resultTry.error || 'ไม่สามารถขอ payload เปิดกล่องจดหมายจาก SmailPro Web ได้ (กรุณาเช็กว่าล็อกอิน SmailPro Premium แล้ว)')
                };
              }
              return {
                success: true,
                key: curKey,
                timestamp: curTs,
                messages: resultTry.liveMsgs.length > 0 ? resultTry.liveMsgs : cachedUiMessages,
                restoredFromCloud: restoredDuringCall,
                addressType: restoredType,
                server: restoredServer,
                usedCaptchaRetry
              };
            } catch (e) {
              return { success: false, error: e.message || String(e) };
            }
          })()`,
          returnByValue: true,
          awaitPromise: true,
          timeout: evalTimeoutMs
        }, sessionId, evalTimeoutMs + 2000);
      } catch (evalErr) {
        smailproWebState.consecutiveEvalTimeouts = (smailproWebState.consecutiveEvalTimeouts || 0) + 1;
        await recoverSmailProWebTab('web_inbox_eval_err').catch(() => {});
        return {
          success: false,
          cdpTimeout: true,
          error: 'แท็บ SmailPro รีเฟรชอัตโนมัติ (กำลังลองเช็ก OTP ใหม่)'
        };
      }

      if (evalRes?.result?.value?.usedCaptchaRetry) {
        smailproWebState.createNeedsCaptchaUntil = Date.now() + 20 * 60 * 1000;
      }
      if (evalRes?.result?.value?.success) {
        smailproWebState.consecutiveEvalTimeouts = 0;
      }
      return evalRes?.result?.value || { success: false, error: 'CDP web-inbox failed' };
    }

    if (action === 'web-message') {
      const address = String(payload?.address || '').trim().toLowerCase();
      const mid = String(payload?.mid || '').trim();
      const key = String(payload?.key || '').trim();
      const restorePlanPayload = Array.isArray(payload?.restorePlan) ? payload.restorePlan : [];
      const preferCaptchaFirst = Boolean(smailproWebState.createNeedsCaptchaUntil > Date.now());
      if (!address || !mid) throw new Error('Missing address or mid for web-message');

      const { sessionId } = await ensureSmailProWebTab({
        openVisibleWindow: false,
        allowCreateTab: true,
        requireSmailProOrigin: true,
        cookieHeaderToInject: '',
        skipHarvestIfFresh: true
      });

      let evalRes = null;
      try {
        evalRes = await send('Runtime.evaluate', {
          expression: `(async () => {
            const withTimeout = (promise, ms, fallback) => {
              let tid = null;
              return Promise.race([
                Promise.resolve(promise).catch(() => fallback),
                new Promise(res => { tid = setTimeout(() => res(fallback), ms); })
              ]).finally(() => { if (tid) clearTimeout(tid); });
            };
            const fetchWithTimeout = async (url, opts, ms) => {
              const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
              let tid = null;
              if (ctrl) tid = setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, ms);
              try {
                return await fetch(url, { ...(opts || {}), ...(ctrl ? { signal: ctrl.signal } : {}) });
              } finally {
                if (tid) clearTimeout(tid);
              }
            };
            try {
              const addr = ${JSON.stringify(address)};
              const mid = ${JSON.stringify(mid)};
              let curKey = ${JSON.stringify(key)};
              const preferCaptchaFirst = ${preferCaptchaFirst};
              const localPart = addr.split('@')[0] || '';
              const domain = addr.split('@')[1] || '';
              const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
              const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
              if (csrf) headers['X-CSRF-TOKEN'] = csrf;

              const payloadPlan = ${JSON.stringify(restorePlanPayload)};
              const defaultPlan = (() => {
                if (!localPart || !domain) return [];
                const isG = domain === 'gmail.com' || domain === 'googlemail.com';
                const isMs = /^(outlook\\.|hotmail\\.com|live\\.com)/i.test(domain);
                const aliasFirst = localPart.includes('+') || (isG && localPart.includes('.')) || (!isG && !isMs);
                const tps = aliasFirst ? ['alias', 'real'] : ['real', 'alias'];
                const srvs = (isG || isMs) ? ['2', '1', '3'] : ['1', '2'];
                const out = [];
                for (const s of srvs) out.push({ tp: tps[0], srv: s });
                out.push({ tp: tps[1], srv: srvs[0] });
                return out;
              })();
              const restorePlan = (Array.isArray(payloadPlan) && payloadPlan.length > 0 ? payloadPlan : defaultPlan).slice(0, 4);

              const alpineEl = document.querySelector('[x-data*="TemporaryEmail"]');
              const app = alpineEl && alpineEl._x_dataStack && alpineEl._x_dataStack[0] ? alpineEl._x_dataStack[0] : null;
              if (!curKey && app && app.emailManager && typeof app.emailManager.getEmail === 'function') {
                const stored = await withTimeout(app.emailManager.getEmail(addr, true), 1200, null);
                if (stored && stored.key) curKey = String(stored.key);
              }

              let usedCaptchaRetry = false;
              let restoreRateLimited = false;
              let restoreRetryAfterSec = 0;
              let restoredType = '';
              let restoredServer = '';
              const restoreMsgKey = async () => {
                if (!localPart || !domain) return false;
                const createHeaders = { 'Content-Type': 'application/json', 'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
                if (csrf) createHeaders['X-CSRF-TOKEN'] = csrf;
                if ((preferCaptchaFirst || (app && !app.isLoggedIn)) && app && typeof app.captcha === 'function') {
                  const capToken = await withTimeout(app.captcha('create'), 5500, '');
                  if (capToken) createHeaders['x-captcha'] = capToken;
                }
                for (let ri = 0; ri < restorePlan.length; ri++) {
                  if (ri > 0) await new Promise(r => setTimeout(r, 900));
                  const { tp, srv } = restorePlan[ri];
                  const rq = new URLSearchParams({ username: localPart, domain, type: tp, server: srv }).toString();
                  let rRes = await fetchWithTimeout('/app/create?' + rq, { method: 'GET', headers: createHeaders, credentials: 'same-origin' }, 7000).catch(() => null);
                  if (!rRes) continue;
                  if (rRes.status === 429) {
                    restoreRateLimited = true;
                    restoreRetryAfterSec = Number(rRes.headers?.get?.('retry-after') || 0) || 0;
                    return false;
                  }
                  let rData = await rRes.json().catch(() => null);
                  if (!rRes.ok && rRes.status === 403 && /captcha/i.test(String(rData?.msg || rData?.message || '')) && app && typeof app.captcha === 'function') {
                    const capToken = await withTimeout(app.captcha('create'), 5500, '');
                    if (capToken) {
                      createHeaders['x-captcha'] = capToken;
                      usedCaptchaRetry = true;
                      rRes = await fetchWithTimeout('/app/create?' + rq, { method: 'GET', headers: createHeaders, credentials: 'same-origin' }, 7000).catch(() => null);
                      if (!rRes) continue;
                      if (rRes.status === 429) {
                        restoreRateLimited = true;
                        restoreRetryAfterSec = Number(rRes.headers?.get?.('retry-after') || 0) || 0;
                        return false;
                      }
                      rData = await rRes.json().catch(() => null);
                    }
                  }
                  if (!rRes.ok && rData && /slow\\s*down|too\\s*many|try\\s*again/i.test(String(rData.msg || rData.message || ''))) {
                    restoreRateLimited = true;
                    restoreRetryAfterSec = Number(rRes.headers?.get?.('retry-after') || 0) || 0;
                    return false;
                  }
                  if (rRes.ok && rData && rData.key) {
                    const gotAddr = String(rData.address || '').trim().toLowerCase();
                    if (gotAddr && gotAddr !== addr) continue;
                    curKey = String(rData.key);
                    restoredType = tp;
                    restoredServer = srv;
                    return true;
                  }
                }
                return false;
              };
              if (!curKey) {
                await restoreMsgKey();
              }

              if (app && !app.isLoggedIn && typeof app.captcha === 'function') {
                const capToken = await withTimeout(app.captcha('message'), 4500, '');
                if (capToken) headers['x-captcha'] = capToken;
              }

              let payloadToken = '';
              let lastStatus = 0;
              let lastErrMsg = '';
              for (let attempt = 0; attempt < 2; attempt++) {
                const qObj = { email: addr, mid };
                if (curKey) qObj.key = curKey;
                const q = new URLSearchParams(qObj).toString();
                const pRes = await fetchWithTimeout('/app/message?' + q, {
                  method: 'GET',
                  headers,
                  credentials: 'same-origin'
                }, 6500).catch(() => null);
                if (!pRes) {
                  lastErrMsg = 'SmailPro message fetch timeout';
                  break;
                }
                lastStatus = pRes.status;
                const txt = (await pRes.text().catch(() => '')).trim();
                if (pRes.ok && txt && !txt.startsWith('{')) {
                  payloadToken = txt;
                  break;
                }
                let errJson = null;
                try { errJson = JSON.parse(txt || '{}'); } catch (_) {}
                lastErrMsg = String(errJson?.msg || errJson?.message || '');
                if (pRes.status === 403 && /captcha/i.test(lastErrMsg) && app && typeof app.captcha === 'function' && attempt === 0) {
                  const capToken = await withTimeout(app.captcha('message'), 4500, '');
                  if (capToken) {
                    headers['x-captcha'] = capToken;
                    continue;
                  }
                  break;
                }
                if (pRes.status === 429 || /slow\\s*down|try\\s*again/i.test(lastErrMsg)) {
                  break;
                }
                if (attempt === 0) {
                  const ok = await restoreMsgKey();
                  if (!ok) break;
                } else {
                  break;
                }
              }
              if (!payloadToken) {
                return {
                  success: false,
                  status: restoreRateLimited ? 429 : lastStatus,
                  retryAfterSec: restoreRetryAfterSec,
                  restoreRateLimited,
                  usedCaptchaRetry,
                  error: lastErrMsg || ('HTTP ' + lastStatus + ' cannot fetch message payload')
                };
              }

              const isGoogle = domain === 'gmail.com' || domain === 'googlemail.com';
              const isMicrosoft = /^(outlook\\.|hotmail\\.com)/i.test(domain);
              const msgUrl = isGoogle
                ? 'https://api.sonjj.com/v1/temp_gmail/message'
                : (isMicrosoft ? 'https://api.sonjj.com/v1/temp_outlook/message' : 'https://api.sonjj.com/v1/temp_email/message');

              const mRes = await fetchWithTimeout(msgUrl + '?payload=' + encodeURIComponent(payloadToken), {}, 6500).catch(() => null);
              if (!mRes) {
                return { success: false, usedCaptchaRetry, error: 'SmailPro message body fetch timeout' };
              }
              const mData = await mRes.json().catch(() => ({}));
              if (!mRes.ok) {
                return {
                  success: false,
                  usedCaptchaRetry,
                  error: mData?.detail?.error?.message || mData?.msg || mData?.message || ('Message HTTP ' + mRes.status)
                };
              }
              return {
                success: true,
                key: curKey,
                addressType: restoredType,
                server: restoredServer,
                usedCaptchaRetry,
                body: String(mData?.body || '')
              };
            } catch (e) {
              return { success: false, error: e.message || String(e) };
            }
          })()`,
          returnByValue: true,
          awaitPromise: true,
          timeout: 26000
        }, sessionId, 28000);
      } catch (evalErr) {
        smailproWebState.consecutiveEvalTimeouts = (smailproWebState.consecutiveEvalTimeouts || 0) + 1;
        await recoverSmailProWebTab('web_message_eval_err').catch(() => {});
        return {
          success: false,
          cdpTimeout: true,
          error: 'แท็บ SmailPro รีเฟรชอัตโนมัติ (กำลังลองอ่านข้อความ OTP ใหม่)'
        };
      }

      if (evalRes?.result?.value?.usedCaptchaRetry) {
        smailproWebState.createNeedsCaptchaUntil = Date.now() + 20 * 60 * 1000;
      }
      if (evalRes?.result?.value?.success) {
        smailproWebState.consecutiveEvalTimeouts = 0;
      }
      return evalRes?.result?.value || { success: false, error: 'CDP web-message failed' };
    }

    throw new Error(`Unknown smailproWebAction: ${action}`);
  }
  // ====================== END SMAILPRO WEB PREMIUM ======================

  // ====================== ICLOUD+ WEB HIDE MY EMAIL AUTOMATION ======================
  const DEFAULT_ICLOUD_SLOT_ID = 'slot_1';
  const MAX_ICLOUD_SLOTS = 6;
  const icloudSlots = new Map();
  let icloudSessionCallback = null;
  const icloudSlotContextsFile = dataDir ? path.join(dataDir, 'icloud_slot_contexts.json') : null;
  let icloudStartupCleanupTimer = null;
  let icloudStartupCleanupDoneForSocket = null;
  let icloudCleanupInFlight = false;
  const icloudMinimizeTimers = new Set();

  function scheduleICloudStartupCleanup() {
    if (!ws || icloudStartupCleanupDoneForSocket === ws) return;
    icloudStartupCleanupDoneForSocket = ws;
    if (icloudStartupCleanupTimer) {
      clearTimeout(icloudStartupCleanupTimer);
      icloudStartupCleanupTimer = null;
    }
    icloudStartupCleanupTimer = setTimeout(() => {
      icloudStartupCleanupTimer = null;
      if (!ws || ws.readyState !== 1) return;
      cleanupOrphanICloudWindowsAndContexts().catch(() => {});
    }, 5000);
    icloudStartupCleanupTimer.unref?.();
  }

  function normalizeICloudSlotId(rawId) {
    const clean = String(rawId || '').trim().toLowerCase();
    const m = clean.match(/^slot_([1-6])$/);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1 && n <= MAX_ICLOUD_SLOTS) return `slot_${n}`;
    }
    return DEFAULT_ICLOUD_SLOT_ID;
  }

  function getICloudSlotNumber(slotId) {
    const m = String(slotId || '').match(/^slot_(\d+)$/);
    return m ? Math.max(1, Math.min(MAX_ICLOUD_SLOTS, Number(m[1]) || 1)) : 1;
  }

  function isIsolatedICloudSlot(slot) {
    return Boolean(slot && slot.accountId !== DEFAULT_ICLOUD_SLOT_ID);
  }

  function getICloudSlotState(rawAccountId = DEFAULT_ICLOUD_SLOT_ID) {
    const accountId = normalizeICloudSlotId(rawAccountId);
    let slot = icloudSlots.get(accountId);
    if (!slot) {
      const slotNum = getICloudSlotNumber(accountId);
      slot = {
        accountId,
        slotNumber: slotNum,
        slotLabel: `บัญชี #${slotNum}`,
        browserContextId: null, // ALWAYS null for 'slot_1' (reuses default Chrome profile)
        cookiesRestored: false,
        targetId: null,
        sessionId: null,
        userOpenedVisibleUntil: 0,
        userOpenedByLogin: false,
        isLoggedIn: false,
        appleId: '',
        userText: '',
        dsid: '',
        hmeBaseUrl: '',
        mailwsUrl: '',
        mccgatewayUrl: '',
        selectedForwardTo: '',
        forwardToEmails: [],
        forwardToCheckedAt: 0,
        hasICloudQualifyingDevice: false,
        isWebOnly: false,
        dsStatusCode: 0,
        hasMail: false,
        hmeEligible: true,
        hmeProbeStatus: 0,
        hmeProbedAt: 0,
        accountIssue: '',
        issueMessage: '',
        checkedAt: 0,
        lastInspectAt: 0,
        monitorTimer: null,
        actionChain: Promise.resolve(),
        queueDepth: 0
      };
      icloudSlots.set(accountId, slot);
    }
    return slot;
  }

  function loadPersistedICloudSlotContexts() {
    if (!icloudSlotContextsFile) return { slots: {} };
    try {
      if (!fs.existsSync(icloudSlotContextsFile)) return { slots: {} };
      const raw = JSON.parse(fs.readFileSync(icloudSlotContextsFile, 'utf8'));
      const rawSlots = (raw && typeof raw === 'object' && raw.slots && typeof raw.slots === 'object' && !Array.isArray(raw.slots))
        ? raw.slots
        : {};
      const slots = {};
      for (const [rawId, entry] of Object.entries(rawSlots)) {
        if (!entry || typeof entry !== 'object') continue;
        const cleanId = normalizeICloudSlotId(rawId);
        if (String(rawId).trim().toLowerCase() !== cleanId) continue;
        const targetId = entry.targetId ? String(entry.targetId).trim() : null;
        const browserContextId = cleanId === DEFAULT_ICLOUD_SLOT_ID
          ? null
          : (entry.browserContextId ? String(entry.browserContextId).trim() : null);
        const appleId = String(entry.appleId || '').trim();
        const updatedAt = Number(entry.updatedAt) || 0;
        if (!targetId && !browserContextId) continue;
        slots[cleanId] = {
          targetId,
          browserContextId,
          appleId,
          updatedAt
        };
      }
      return { slots };
    } catch (_) {
      return { slots: {} };
    }
  }

  function savePersistedICloudSlotContexts(opts = {}) {
    if (!icloudSlotContextsFile) return;
    try {
      const existing = loadPersistedICloudSlotContexts();
      const slots = { ...(existing.slots || {}) };
      const removeIds = Array.isArray(opts?.removeSlotIds) ? opts.removeSlotIds : [];
      for (const rid of removeIds) {
        delete slots[normalizeICloudSlotId(rid)];
      }
      for (const [accountId, sl] of icloudSlots.entries()) {
        if (!sl) continue;
        const ctxId = isIsolatedICloudSlot(sl) ? (sl.browserContextId || null) : null;
        const tId = sl.targetId || null;
        if (ctxId || tId) {
          slots[accountId] = {
            targetId: tId,
            browserContextId: ctxId,
            appleId: String(sl.appleId || existing.slots?.[accountId]?.appleId || '').trim(),
            updatedAt: Date.now()
          };
        }
      }
      fs.mkdirSync(path.dirname(icloudSlotContextsFile), { recursive: true });
      const tmp = `${icloudSlotContextsFile}.tmp.${process.pid}`;
      fs.writeFileSync(tmp, JSON.stringify({ slots }, null, 2), 'utf8');
      try {
        fs.renameSync(tmp, icloudSlotContextsFile);
      } catch (_) {
        try { fs.unlinkSync(tmp); } catch (__) {}
        fs.writeFileSync(icloudSlotContextsFile, JSON.stringify({ slots }, null, 2), 'utf8');
      }
    } catch (_) {}
  }

  function isReservedNonDefaultContext(browserContextId) {
    if (!browserContextId) return false;
    for (const sl of icloudSlots.values()) {
      if (sl && sl.browserContextId && sl.browserContextId === browserContextId) return true;
    }
    for (const c of clients.values()) {
      if (c && c.browserContextId && c.browserContextId === browserContextId) return true;
    }
    for (const us of unbanSessions.values()) {
      if (us && us.browserContextId && us.browserContextId === browserContextId) return true;
    }
    if (knownProxyContexts) {
      for (const ctxId of knownProxyContexts.values()) {
        if (ctxId && ctxId === browserContextId) return true;
      }
    }
    return false;
  }

  async function getNonDefaultBrowserContextSet() {
    const bcRes = await send('Target.getBrowserContexts', {}, undefined, 3000).catch(() => null);
    const ids = Array.isArray(bcRes?.browserContextIds) ? bcRes.browserContextIds : [];
    return new Set(ids.filter(Boolean));
  }

  function sanitizeCookiesForCdp(cookies) {
    if (!Array.isArray(cookies)) return [];
    const nowSec = Math.floor(Date.now() / 1000);
    const out = [];
    for (const c of cookies) {
      if (!c || typeof c !== 'object') continue;
      const name = String(c.name || '').trim();
      const rawDomain = String(c.domain || '').trim();
      if (!name || c.value === undefined || c.value === null) continue;
      if (!/(^|\.)(icloud\.com|apple\.com)$/i.test(rawDomain)) continue;
      const exp = Number(c.expires);
      if (Number.isFinite(exp) && exp > 0 && exp < (nowSec - 60)) continue;
      const isHostPrefix = name.startsWith('__Host-');
      const path = isHostPrefix ? '/' : (String(c.path || '/') || '/');
      const hostOnly = rawDomain.replace(/^\.+/, '') || 'www.icloud.com';
      const secure = (isHostPrefix || c.sameSite === 'None') ? true : Boolean(c.secure);
      const item = {
        name,
        value: String(c.value),
        path,
        secure,
        httpOnly: Boolean(c.httpOnly),
        url: `${secure ? 'https' : 'http'}://${hostOnly}${path.startsWith('/') ? path : '/' + path}`
      };
      if (!isHostPrefix) {
        item.domain = rawDomain;
      }
      if (c.sameSite === 'Strict' || c.sameSite === 'Lax' || c.sameSite === 'None') {
        item.sameSite = c.sameSite;
      }
      if (Number.isFinite(exp) && exp > 0) {
        item.expires = exp;
      }
      out.push(item);
    }
    return out;
  }

  async function harvestSlotCookies(slot, sessionId) {
    if (!isIsolatedICloudSlot(slot)) return [];
    let rawCookies = [];
    if (slot.browserContextId) {
      const res = await send('Storage.getCookies', { browserContextId: slot.browserContextId }, undefined, 3500).catch(() => null);
      if (Array.isArray(res?.cookies)) rawCookies = res.cookies;
    }
    if (rawCookies.length === 0 && sessionId) {
      const res = await send('Network.getAllCookies', {}, sessionId, 3500).catch(() => null);
      if (Array.isArray(res?.cookies)) rawCookies = res.cookies;
    }
    return sanitizeCookiesForCdp(rawCookies);
  }

  async function restoreSlotCookies(slot, savedCookies, sessionId = null) {
    if (!slot || !Array.isArray(savedCookies) || savedCookies.length === 0) {
      if (slot) slot.cookiesRestored = true;
      return false;
    }
    const cleanCookies = sanitizeCookiesForCdp(savedCookies);
    if (cleanCookies.length === 0) {
      slot.cookiesRestored = true;
      return false;
    }
    let restoredCount = 0;
    if (slot.browserContextId) {
      try {
        await send('Storage.setCookies', {
          browserContextId: slot.browserContextId,
          cookies: cleanCookies
        }, undefined, 3500);
        restoredCount = cleanCookies.length;
      } catch (_) {
        for (const ck of cleanCookies) {
          const ok = await send('Storage.setCookies', {
            browserContextId: slot.browserContextId,
            cookies: [ck]
          }, undefined, 1800).then(() => true).catch(() => false);
          if (ok) restoredCount++;
        }
      }
    } else if (sessionId) {
      try {
        await send('Network.setCookies', { cookies: cleanCookies }, sessionId, 3000);
        restoredCount = cleanCookies.length;
      } catch (_) {
        for (const ck of cleanCookies) {
          const ok = await send('Network.setCookie', ck, sessionId, 1800).then(r => Boolean(r?.success ?? true)).catch(() => false);
          if (ok) restoredCount++;
        }
      }
    }
    if (restoredCount > 0) {
      slot.cookiesRestored = true;
      return true;
    }
    return false;
  }

  function classifyICloudAccountIssue({ isLoggedIn = false, isWebOnly = false, hmeBaseUrl = '', mailwsUrl = '', mccgatewayUrl = '', hmeProbeStatus = 0 } = {}) {
    if (!isLoggedIn) {
      return { hmeEligible: false, accountIssue: '', issueMessage: '' };
    }
    if (isWebOnly) {
      return {
        hmeEligible: false,
        accountIssue: 'web_only',
        issueMessage: 'บัญชีนี้เป็น iCloud Web-Only (ยังไม่เคย Sign in บน iPhone/iPad/Mac) — แม้แชร์ Family iCloud+ แล้ว Apple จะยังล็อก Hide My Email และเมล @icloud.com จนกว่าจะ Sign in บนเครื่อง Apple 1 ครั้ง + เปิด iCloud Mail และใช้พื้นที่ Family'
      };
    }
    if (!hmeBaseUrl || hmeProbeStatus === 401 || hmeProbeStatus === 403) {
      return {
        hmeEligible: false,
        accountIssue: 'no_icloud_plus',
        issueMessage: hmeProbeStatus === 403
          ? 'Apple ปฏิเสธสิทธิ์ Hide My Email (HTTP 403) — ตรวจสอบว่าแชร์ iCloud+ ให้บัญชีลูก Family แล้ว, บัญชีลูกกดใช้พื้นที่ Family Storage, เปิด "เข้าถึงข้อมูล iCloud บนเว็บ", และเปิดใช้เมล @icloud.com แล้วลองกดสร้าง Hide My Email บนหน้าเว็บ iCloud+ 1 ครั้ง'
          : 'บัญชีนี้ยังไม่พร้อมใช้ Hide My Email (ไม่พบสิทธิ์ iCloud+ / Family Sharing หรือยังไม่ได้ยืนยันบนเครื่อง Apple)'
      };
    }
    if (!mailwsUrl && !mccgatewayUrl) {
      return {
        hmeEligible: true,
        accountIssue: 'no_icloud_mail',
        issueMessage: 'สร้าง Hide My Email ได้ แต่บัญชีนี้ยังไม่ได้เปิด iCloud Mail (@icloud.com) — อาจอ่าน OTP อัตโนมัติไม่ได้จนกว่าจะเปิด iCloud Mail และตั้งค่า Forward To ไปยัง @icloud.com'
      };
    }
    return { hmeEligible: true, accountIssue: '', issueMessage: '' };
  }

  function formatICloudHmeHttpError(slot, status, errMsg, step = '') {
    const cleanErr = String(errMsg || '').trim();
    if (status === 401 || status === 421) {
      if (slot && slot.isWebOnly) {
        const cls = classifyICloudAccountIssue({
          isLoggedIn: true,
          isWebOnly: true,
          hmeBaseUrl: slot.hmeBaseUrl,
          mailwsUrl: slot.mailwsUrl,
          hmeProbeStatus: status
        });
        slot.hmeEligible = false;
        slot.accountIssue = 'web_only';
        slot.issueMessage = cls.issueMessage;
        return {
          success: false,
          accountId: slot.accountId,
          status,
          step,
          webOnly: true,
          noIcloudPlus: true,
          sessionExpired: false,
          error: cls.issueMessage
        };
      }
      if (slot) slot.isLoggedIn = false;
      return {
        success: false,
        accountId: slot?.accountId || DEFAULT_ICLOUD_SLOT_ID,
        status,
        step,
        sessionExpired: true,
        error: cleanErr || `เซสชัน iCloud+ หมดอายุ (HTTP ${status})`
      };
    }
    if (status === 403) {
      if (slot) {
        slot.hmeProbeStatus = 403;
        slot.hmeProbedAt = Date.now();
        if (slot.isWebOnly) {
          slot.hmeEligible = false;
          slot.accountIssue = 'web_only';
        }
      }
      const isWebOnly = Boolean(slot?.isWebOnly);
      const hasKnownHme = Boolean(!isWebOnly && slot?.selectedForwardTo);
      const guidance = isWebOnly
        ? 'บัญชีนี้เป็น iCloud Web-Only (HTTP 403) — กรุณา Sign in Apple ID นี้บน iPhone/iPad/Mac 1 ครั้ง, กดใช้พื้นที่ Family iCloud+, เปิด iCloud Mail และ "เข้าถึงข้อมูล iCloud บนเว็บ" แล้วกด 🔄 เช็กใหม่อีกครั้ง'
        : hasKnownHme
          ? `Apple บล็อกการสร้าง Hide My Email ชั่วคราว (HTTP 403${cleanErr ? ': ' + cleanErr : ''}) — ลองเว้นระยะสักครู่หรือกดสร้างในหน้าเว็บ icloud.com/icloudplus 1 ครั้งเพื่อรีเฟรชสิทธิ์`
          : `Apple ปฏิเสธสิทธิ์ Hide My Email (HTTP 403${cleanErr ? ': ' + cleanErr : ''}) — หากเป็นบัญชีลูก Family ให้ตรวจสอบว่า: (1) หัวหน้าแชร์ iCloud+ แล้ว (2) บัญชีลูกเคยเข้าเครื่อง Apple อย่างน้อย 1 ครั้งและกดใช้พื้นที่ Family Storage (3) เปิด "เข้าถึงข้อมูล iCloud บนเว็บ" และเปิดเมล @icloud.com (4) ลองกดสร้าง Alias บนหน้าเว็บ icloud.com/icloudplus ด้วยมือ 1 ครั้ง`;
      if (slot && !hasKnownHme) {
        slot.hmeEligible = false;
        slot.accountIssue = isWebOnly ? 'web_only' : 'no_icloud_plus';
        slot.issueMessage = guidance;
      }
      return {
        success: false,
        accountId: slot?.accountId || DEFAULT_ICLOUD_SLOT_ID,
        status: 403,
        step,
        forbidden: true,
        webOnly: isWebOnly,
        noIcloudPlus: Boolean(isWebOnly || !hasKnownHme),
        sessionExpired: false,
        error: guidance
      };
    }
    return {
      success: false,
      accountId: slot?.accountId || DEFAULT_ICLOUD_SLOT_ID,
      status,
      step,
      error: cleanErr || `HTTP ${status}`
    };
  }

  function isICloudTargetClaimedByOther(targetId, browserContextId, excludeSlotId = '') {
    for (const c of clients.values()) {
      if (!c) continue;
      if (targetId && c.targetId === targetId) return true;
      if (browserContextId && c.browserContextId === browserContextId) return true;
    }
    for (const us of unbanSessions.values()) {
      if (!us) continue;
      if (targetId && us.targetId === targetId) return true;
      if (browserContextId && us.browserContextId === browserContextId) return true;
    }
    if (knownProxyContexts) {
      if (targetId && knownProxyContexts.has(targetId)) return true;
      if (browserContextId) {
        for (const ctxId of knownProxyContexts.values()) {
          if (ctxId && ctxId === browserContextId) return true;
        }
      }
    }
    for (const sl of icloudSlots.values()) {
      if (!sl || sl.accountId === excludeSlotId) continue;
      if (targetId && sl.targetId === targetId) return true;
      if (browserContextId && sl.browserContextId === browserContextId) return true;
    }
    return false;
  }

  function isSlotProtectedVisible(slot) {
    if (!slot) return false;
    return Boolean(slot.userOpenedByLogin || Date.now() < (slot.userOpenedVisibleUntil || 0));
  }

  function isBackgroundICloudWindowBounds(bounds) {
    if (!bounds || typeof bounds !== 'object') return false;
    const w = Number(bounds.width);
    const h = Number(bounds.height);
    if (!Number.isFinite(w) || !Number.isFinite(h)) return false;
    return Math.abs(w - 980) <= 16 && Math.abs(h - 740) <= 16;
  }

  function isUserLoginWindowBounds(bounds) {
    if (!bounds || typeof bounds !== 'object') return false;
    const w = Number(bounds.width);
    const h = Number(bounds.height);
    if (!Number.isFinite(w) || !Number.isFinite(h)) return false;
    return Math.abs(w - 1120) <= 24 && Math.abs(h - 820) <= 24;
  }

  function resolveICloudSlotForTarget(targetId, explicitSlot = null) {
    if (explicitSlot) return explicitSlot;
    if (!targetId) return null;
    for (const sl of icloudSlots.values()) {
      if (sl && sl.targetId === targetId) return sl;
    }
    return null;
  }

  async function minimizeTargetWindowIfNeeded(targetId, slot = null) {
    if (!targetId || !ws || ws.readyState !== 1) return false;
    const ownerSlot = resolveICloudSlotForTarget(targetId, slot);
    if (isSlotProtectedVisible(ownerSlot)) return false;
    try {
      const winInfo = await send('Browser.getWindowForTarget', { targetId }, undefined, 3000);
      if (!winInfo || winInfo.windowId === undefined || winInfo.windowId === null) return false;
      const curState = String(winInfo?.bounds?.windowState || '').toLowerCase();
      if (curState !== 'minimized') {
        if (curState === 'fullscreen') {
          await send('Browser.setWindowBounds', {
            windowId: winInfo.windowId,
            bounds: { windowState: 'normal' }
          }, undefined, 3000).catch(() => {});
        }
        await send('Browser.setWindowBounds', {
          windowId: winInfo.windowId,
          bounds: { windowState: 'minimized' }
        }, undefined, 3000).catch(() => {});
        return true;
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  async function ensureICloudWindowMinimized(targetId, slot = null) {
    if (!targetId) return false;
    const didMin = await minimizeTargetWindowIfNeeded(targetId, slot);
    for (const delayMs of [200, 900]) {
      const t = setTimeout(() => {
        icloudMinimizeTimers.delete(t);
        const ownerSlot = resolveICloudSlotForTarget(targetId, slot);
        if (isSlotProtectedVisible(ownerSlot)) return;
        minimizeTargetWindowIfNeeded(targetId, ownerSlot).catch(() => {});
      }, delayMs);
      icloudMinimizeTimers.add(t);
      t.unref?.();
    }
    return didMin;
  }

  async function readICloudHelperBarFromTarget(targetId) {
    if (!targetId) return null;
    let tempSessionId = null;
    try {
      const att = await send('Target.attachToTarget', { targetId, flatten: true }, undefined, 2500).catch(() => null);
      tempSessionId = att?.sessionId || null;
      if (!tempSessionId) return null;
      const res = await send('Runtime.evaluate', {
        expression: `(() => {
          try {
            const bar = document.getElementById('pm-icloud-helper-bar');
            return {
              text: bar ? String(bar.textContent || '') : '',
              href: String(location.href || '')
            };
          } catch (_) { return null; }
        })()`,
        returnByValue: true,
        awaitPromise: false,
        timeout: 1500
      }, tempSessionId, 1800).catch(() => null);
      return res?.result?.value || null;
    } catch (_) {
      return null;
    } finally {
      if (tempSessionId) {
        await send('Target.detachFromTarget', { sessionId: tempSessionId }, undefined, 1500).catch(() => {});
      }
    }
  }

  function helperBarIndicatesLoggedIn(barText) {
    const text = String(barText || '');
    if (!text) return false;
    if (text.includes('กรุณาล็อกอิน')) return false;
    return text.includes('✅') || text.includes('เชื่อมต่อเซสชัน') || text.includes('⚠️');
  }

  function extractAppleIdFromHelperBar(barText) {
    const m = String(barText || '').match(/\(([^()\s]+@[^()\s]+\.[^()\s]+)\)/);
    return m ? String(m[1]).trim() : '';
  }

  function helperBarMatchesSlot(barText, slot, appleIdHint = '') {
    const text = String(barText || '');
    if (!text) return false;
    const cleanLabel = String(slot?.slotLabel || '').trim();
    if (cleanLabel) {
      const escapedLabel = cleanLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const labelRe = new RegExp(`(?:^|[^0-9])${escapedLabel}(?:$|[^0-9])`);
      if (labelRe.test(text)) return true;
    }
    const cleanHint = String(appleIdHint || slot?.appleId || '').trim().toLowerCase();
    if (cleanHint && text.toLowerCase().includes(cleanHint)) return true;
    return false;
  }

  async function adoptExistingICloudContextForSlot(slot, appleIdHint = '') {
    if (!slot || !ws || ws.readyState !== 1) return { adopted: false };
    const ctxSet = await getNonDefaultBrowserContextSet();
    const tRes = await send('Target.getTargets', {}, undefined, 5000).catch(() => null);
    const targets = Array.isArray(tRes?.targetInfos) ? tRes.targetInfos : [];
    const isolated = isIsolatedICloudSlot(slot);

    if (isolated && slot.browserContextId) {
      if (!ctxSet.has(slot.browserContextId)) {
        slot.browserContextId = null;
        slot.targetId = null;
        slot.sessionId = null;
        slot.cookiesRestored = false;
      } else {
        const curTargetAlive = slot.targetId && targets.some(t => t && t.targetId === slot.targetId && t.browserContextId === slot.browserContextId);
        if (curTargetAlive) return { adopted: false, alreadyActive: true };
        const ctxTabs = targets.filter(t => t && t.type === 'page' && t.browserContextId === slot.browserContextId && !isGameUrl(t.url) && isICloudOrAppleUrl(t.url));
        if (ctxTabs.length > 0) {
          const best = ctxTabs.find(t => isICloudOriginUrl(t.url)) || ctxTabs[0];
          slot.targetId = best.targetId;
          if (isICloudOriginUrl(best.url)) slot.cookiesRestored = true;
          savePersistedICloudSlotContexts();
          return { adopted: true, via: 'memory_context', browserContextId: slot.browserContextId, targetId: slot.targetId };
        }
      }
    } else if (!isolated && slot.targetId) {
      const curTargetAlive = targets.some(t => t && t.targetId === slot.targetId && (!t.browserContextId || !ctxSet.has(t.browserContextId)));
      if (curTargetAlive) return { adopted: false, alreadyActive: true };
    }

    const persisted = loadPersistedICloudSlotContexts();
    const entry = persisted?.slots?.[slot.accountId] || null;
    if (isolated && entry?.browserContextId && ctxSet.has(entry.browserContextId) && !isICloudTargetClaimedByOther(null, entry.browserContextId, slot.accountId)) {
      const ctxTabs = targets.filter(t =>
        t && t.type === 'page' &&
        t.browserContextId === entry.browserContextId &&
        !isGameUrl(t.url) &&
        (t.targetId === entry.targetId || isICloudOrAppleUrl(t.url))
      );
      if (ctxTabs.length > 0) {
        const best = ctxTabs.find(t => isICloudOriginUrl(t.url))
          || ctxTabs.find(t => t.targetId === entry.targetId)
          || ctxTabs[0];
        slot.browserContextId = entry.browserContextId;
        slot.targetId = best.targetId;
        if (entry.appleId && !slot.appleId) slot.appleId = entry.appleId;
        if (isICloudOriginUrl(best.url) || entry.appleId) {
          slot.cookiesRestored = true;
        }
        savePersistedICloudSlotContexts();
        return { adopted: true, via: 'persisted', browserContextId: slot.browserContextId, targetId: slot.targetId };
      }
    } else if (!isolated && entry?.targetId && !isICloudTargetClaimedByOther(entry.targetId, null, slot.accountId)) {
      const match = targets.find(t =>
        t && t.type === 'page' &&
        t.targetId === entry.targetId &&
        !isGameUrl(t.url) &&
        (!t.browserContextId || (!isReservedNonDefaultContext(t.browserContextId) && !ctxSet.has(t.browserContextId))) &&
        isICloudOrAppleUrl(t.url)
      );
      if (match) {
        slot.targetId = match.targetId;
        if (entry.appleId && !slot.appleId) slot.appleId = entry.appleId;
        if (isICloudOriginUrl(match.url) || entry.appleId) {
          slot.cookiesRestored = true;
        }
        savePersistedICloudSlotContexts();
        return { adopted: true, via: 'persisted', browserContextId: null, targetId: slot.targetId };
      }
    }

    const effectiveHint = String(appleIdHint || slot.appleId || entry?.appleId || '').trim();
    const candidateTargets = targets.filter(t => {
      if (!t || t.type !== 'page') return false;
      if (isGameUrl(t.url) || !isICloudOrAppleUrl(t.url)) return false;
      if (isolated) {
        if (!t.browserContextId || !ctxSet.has(t.browserContextId)) return false;
      } else {
        if (t.browserContextId && ctxSet.has(t.browserContextId)) return false;
      }
      if (isICloudTargetClaimedByOther(t.targetId, t.browserContextId, slot.accountId)) return false;
      return true;
    });

    for (const cand of candidateTargets) {
      const barInfo = await readICloudHelperBarFromTarget(cand.targetId);
      const barText = String(barInfo?.text || '');
      if (!helperBarMatchesSlot(barText, slot, effectiveHint)) continue;
      if (isolated) slot.browserContextId = cand.browserContextId;
      slot.targetId = cand.targetId;
      if (helperBarIndicatesLoggedIn(barText)) {
        slot.cookiesRestored = true;
      }
      const extractedAppleId = extractAppleIdFromHelperBar(barText);
      if (!slot.appleId && (extractedAppleId || effectiveHint)) {
        slot.appleId = extractedAppleId || effectiveHint;
      }
      savePersistedICloudSlotContexts();
      return { adopted: true, via: 'helper_bar', browserContextId: slot.browserContextId, targetId: slot.targetId };
    }

    return { adopted: false };
  }

  async function ensureSlotBrowserContext(slot, savedCookies = null, appleIdHint = '') {
    await adoptExistingICloudContextForSlot(slot, appleIdHint).catch(() => null);
    if (!isIsolatedICloudSlot(slot)) return null;
    if (!slot.browserContextId) {
      const ctxRes = await send('Target.createBrowserContext', { disposeOnDetach: false }, undefined, 6000);
      const ctxId = ctxRes?.browserContextId || null;
      if (!ctxId) {
        throw new Error(`ไม่สามารถสร้าง BrowserContext แยกสำหรับ${slot.slotLabel}ได้`);
      }
      slot.browserContextId = ctxId;
      slot.cookiesRestored = false;
      savePersistedICloudSlotContexts();
    }
    if (!slot.cookiesRestored && Array.isArray(savedCookies) && savedCookies.length > 0) {
      await restoreSlotCookies(slot, savedCookies);
    }
    return slot.browserContextId;
  }

  function setICloudSessionCallback(fn) {
    icloudSessionCallback = typeof fn === 'function' ? fn : null;
  }

  function isICloudOrAppleUrl(rawUrl) {
    try {
      const h = new URL(String(rawUrl || '')).hostname.toLowerCase();
      return h === 'icloud.com' || h.endsWith('.icloud.com') || h === 'apple.com' || h.endsWith('.apple.com');
    } catch (_) {
      return false;
    }
  }

  function isICloudOriginUrl(rawUrl) {
    try {
      const h = new URL(String(rawUrl || '')).hostname.toLowerCase();
      return h === 'icloud.com' || h.endsWith('.icloud.com');
    } catch (_) {
      return false;
    }
  }

  function isAppleAuthUrl(rawUrl) {
    try {
      const u = new URL(String(rawUrl || ''));
      const h = u.hostname.toLowerCase();
      if (/(^|\.)(idmsa|appleid|gsa|gsi)\.apple\.com$/i.test(h)) return true;
      if (/(^|\.)account\.apple\.com$/i.test(h)) {
        return /\/(sign-in|auth|signin)\b/i.test(u.pathname || '');
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  async function injectICloudHelperBanner(sessionId, isLoggedIn = false, appleId = '', slot = null) {
    if (!sessionId) return;
    const slotLabel = String(slot?.slotLabel || 'บัญชี #1');
    const isIsolated = isIsolatedICloudSlot(slot);
    const accountIssue = String(slot?.accountIssue || '');
    await send('Runtime.evaluate', {
      expression: `(() => {
        try {
          if (!document.body) return;
          const host = String(location.hostname || '').toLowerCase();
          const onICloud = host === 'icloud.com' || host.endsWith('.icloud.com');
          const onApple = host === 'apple.com' || host.endsWith('.apple.com');
          let bar = document.getElementById('pm-icloud-helper-bar');
          const loggedIn = ${Boolean(isLoggedIn)};
          const isolated = ${Boolean(isIsolated)};
          const slotLabel = ${JSON.stringify(slotLabel)};
          const acct = ${JSON.stringify(String(appleId || ''))};
          const accountIssue = ${JSON.stringify(accountIssue)};
          if (loggedIn && onICloud) {
            if (!bar) {
              bar = document.createElement('div');
              bar.id = 'pm-icloud-helper-bar';
              document.body.appendChild(bar);
            }
            if (accountIssue === 'web_only' || accountIssue === 'no_icloud_plus') {
              bar.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:7px 14px;border-radius:999px;background:linear-gradient(90deg,#92400e,#b45309);color:#fef3c7;border:1px solid #fbbf24;font-family:system-ui,-apple-system,sans-serif;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:8px;box-shadow:0 4px 16px rgba(0,0,0,0.4);pointer-events:none;white-space:nowrap;';
              bar.textContent = accountIssue === 'web_only'
                ? '⚠️ [Nightcamp Manager · ' + slotLabel + '] บัญชี iCloud Web-Only — ต้อง Sign in บน iPhone/iPad/Mac 1 ครั้งก่อนใช้ Hide My Email'
                : '⚠️ [Nightcamp Manager · ' + slotLabel + '] ยังไม่พบสิทธิ์ Hide My Email / Family iCloud+' + (acct ? ' (' + acct + ')' : '');
            } else if (accountIssue === 'no_icloud_mail') {
              bar.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:7px 14px;border-radius:999px;background:linear-gradient(90deg,#0e7490,#0369a1);color:#e0f2fe;border:1px solid #38bdf8;font-family:system-ui,-apple-system,sans-serif;font-size:12px;font-weight:700;display:inline-flex;align-items:center;gap:8px;box-shadow:0 4px 16px rgba(0,0,0,0.35);pointer-events:none;white-space:nowrap;';
              bar.textContent = '⚠️ [Nightcamp Manager · ' + slotLabel + '] เชื่อมต่อแล้ว' + (acct ? ' (' + acct + ')' : '') + ' — กรุณาเปิดใช้ iCloud Mail (@icloud.com) เพื่อรับ OTP';
            } else {
              bar.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:7px 14px;border-radius:999px;background:linear-gradient(90deg,#065f46,#047857);color:#ecfdf5;border:1px solid #34d399;font-family:system-ui,-apple-system,sans-serif;font-size:12.5px;font-weight:700;display:inline-flex;align-items:center;gap:8px;box-shadow:0 4px 16px rgba(0,0,0,0.35);pointer-events:none;white-space:nowrap;';
              bar.textContent = acct
                ? '✅ [Nightcamp Manager · ' + slotLabel + '] เชื่อมต่อเซสชัน iCloud+ สำเร็จแล้ว! (' + acct + ')'
                : '✅ [Nightcamp Manager · ' + slotLabel + '] เชื่อมต่อเซสชัน iCloud+ สำเร็จแล้ว!';
            }
          } else if (!loggedIn && isolated && (onICloud || onApple)) {
            if (!bar) {
              bar = document.createElement('div');
              bar.id = 'pm-icloud-helper-bar';
              document.body.appendChild(bar);
            }
            bar.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147483647;padding:7px 14px;border-radius:999px;background:linear-gradient(90deg,#312e81,#1d4ed8);color:#e0e7ff;border:1px solid #818cf8;font-family:system-ui,-apple-system,sans-serif;font-size:12.5px;font-weight:700;display:inline-flex;align-items:center;gap:8px;box-shadow:0 4px 16px rgba(0,0,0,0.35);pointer-events:none;white-space:nowrap;';
            bar.textContent = '🍎 [Nightcamp Manager · ' + slotLabel + '] กรุณาล็อกอิน Apple ID ของ' + slotLabel + ' (แยกเซสชันอิสระจากบัญชีอื่น)';
          } else {
            if (bar) bar.remove();
          }
        } catch (_) {}
      })()`,
      returnByValue: true,
      awaitPromise: false,
      timeout: 3000
    }, sessionId, 3500).catch(() => {});
  }

  async function recoverICloudWebTab(slot, reason = 'timeout') {
    if (!slot) return;
    const oldTargetId = slot.targetId;
    const oldSessionId = slot.sessionId;
    let isAuthTab = false;
    let winBounds = null;
    if (oldTargetId) {
      try {
        const tRes = await send('Target.getTargets', {}, undefined, 2000).catch(() => null);
        const targets = Array.isArray(tRes?.targetInfos) ? tRes.targetInfos : [];
        const curTab = targets.find(t => t && t.targetId === oldTargetId);
        if (curTab && isAppleAuthUrl(curTab.url)) {
          isAuthTab = true;
        }
      } catch (_) {}
      try {
        const winInfo = await send('Browser.getWindowForTarget', { targetId: oldTargetId }, undefined, 2000).catch(() => null);
        winBounds = winInfo?.bounds || null;
      } catch (_) {}
    }
    const isOpenLoginWatchdog = reason === 'watchdog_open-login';
    const withinUserWindow = Date.now() < (slot.userOpenedVisibleUntil || 0);
    const isVisibleUnloggedWindow = Boolean(winBounds?.windowState === 'normal' && !slot.isLoggedIn);
    const preserveUserWindow = Boolean(isAuthTab || isOpenLoginWatchdog || withinUserWindow || isVisibleUnloggedWindow);

    slot.targetId = preserveUserWindow ? oldTargetId : null;
    slot.sessionId = null;
    slot.lastInspectAt = 0;
    if (oldSessionId) {
      await send('Target.detachFromTarget', { sessionId: oldSessionId }, undefined, 2000).catch(() => {});
    }
    if (oldTargetId && !preserveUserWindow) {
      await send('Target.closeTarget', { targetId: oldTargetId }, undefined, 2500).catch(() => {});
      savePersistedICloudSlotContexts();
    }
    console.warn(`[BrowserMode] 🔄 iCloud tab reset [${slot.accountId}] (${reason}, preserved=${preserveUserWindow})`);
  }

  async function ensureICloudWebTab({ accountId = DEFAULT_ICLOUD_SLOT_ID, appleId = '', cookies = null, openVisibleWindow = false, allowCreateTab = false, targetUrl = 'https://www.icloud.com/icloudplus/', _recreated = false } = {}) {
    await ensureBrowser();
    await connect();
    const slot = getICloudSlotState(accountId);
    const desiredUrl = String(targetUrl || 'https://www.icloud.com/icloudplus/').trim() || 'https://www.icloud.com/icloudplus/';
    const appleIdHint = String(appleId || slot.appleId || '').trim();
    const hadCtxBefore = Boolean(slot.browserContextId);
    const hadPendingCookies = !slot.cookiesRestored && Array.isArray(cookies) && cookies.length > 0;
    const browserContextId = await ensureSlotBrowserContext(slot, cookies, appleIdHint);

    const tRes = await send('Target.getTargets', {}, undefined, 10000);
    const targets = Array.isArray(tRes?.targetInfos) ? tRes.targetInfos : [];
    if (!openVisibleWindow && slot.targetId && !targets.some(t => t && t.targetId === slot.targetId)) {
      slot.targetId = null;
      slot.sessionId = null;
      slot.userOpenedVisibleUntil = 0;
      slot.userOpenedByLogin = false;
    }
    const nonDefaultContexts = !browserContextId ? await getNonDefaultBrowserContextSet() : null;
    const matchingTabs = targets.filter(t => {
      if (!t || t.type !== 'page') return false;
      if (browserContextId) {
        if (t.browserContextId !== browserContextId) return false;
      } else {
        if (isReservedNonDefaultContext(t.browserContextId)) return false;
        if (t.browserContextId && nonDefaultContexts && nonDefaultContexts.has(t.browserContextId)) return false;
      }
      return t.targetId === slot.targetId || isICloudOrAppleUrl(t.url);
    });
    const activeAuthTab = matchingTabs.find(t => isAppleAuthUrl(t.url)) || null;
    const icloudTab = matchingTabs.find(t => isICloudOriginUrl(t.url)) || null;
    const trackedTab = slot.targetId ? (matchingTabs.find(t => t.targetId === slot.targetId) || null) : null;
    let target = (trackedTab && (isICloudOriginUrl(trackedTab.url) || (openVisibleWindow && isAppleAuthUrl(trackedTab.url))))
      ? trackedTab
      : (icloudTab || activeAuthTab || matchingTabs[0] || null);
    if (openVisibleWindow && activeAuthTab && !icloudTab) target = activeAuthTab;
    const isTargetInAuthFlow = Boolean(target && isAppleAuthUrl(target.url));

    if (matchingTabs.length > 1 && target) {
      for (const extraTab of matchingTabs) {
        if (!extraTab || extraTab.targetId === target.targetId) continue;
        if (isAppleAuthUrl(extraTab.url)) continue;
        if (!isICloudOriginUrl(extraTab.url) && !isICloudOrAppleUrl(extraTab.url)) continue;
        try {
          const extraWin = await send('Browser.getWindowForTarget', { targetId: extraTab.targetId }, undefined, 2000).catch(() => null);
          if (isUserLoginWindowBounds(extraWin?.bounds)) continue;
        } catch (_) {}
        await send('Target.closeTarget', { targetId: extraTab.targetId }, undefined, 2500).catch(() => {});
      }
    }

    let createdNew = false;
    if (!target) {
      if (!allowCreateTab && !openVisibleWindow) {
        throw new Error('NO_OPEN_ICLOUD_TAB');
      }
      let created = null;
      const ctxFields = browserContextId ? { browserContextId } : {};
      if (openVisibleWindow) {
        created = await send('Target.createTarget', {
          url: desiredUrl,
          newWindow: true,
          width: 1120,
          height: 820,
          ...ctxFields
        });
      } else {
        created = await send('Target.createTarget', {
          url: desiredUrl,
          newWindow: true,
          windowState: 'minimized',
          background: true,
          focus: false,
          width: 980,
          height: 740,
          ...ctxFields
        }).catch(async () => {
          return await send('Target.createTarget', {
            url: desiredUrl,
            newWindow: true,
            background: true,
            focus: false,
            width: 980,
            height: 740,
            ...ctxFields
          }).catch(async () => {
            return await send('Target.createTarget', {
              url: desiredUrl,
              newWindow: true,
              background: true,
              width: 980,
              height: 740,
              ...ctxFields
            }).catch(async () => {
              return await send('Target.createTarget', { url: desiredUrl, ...ctxFields });
            });
          });
        });
      }
      const targetId = created?.targetId;
      if (!targetId) throw new Error(`ไม่สามารถเปิดแท็บ iCloud+ (${slot.slotLabel}) ในเบราว์เซอร์ได้`);
      if (!openVisibleWindow) {
        await ensureICloudWindowMinimized(targetId, slot);
      }
      target = { targetId, url: desiredUrl };
      createdNew = true;
      slot.targetId = targetId;
      savePersistedICloudSlotContexts();
      if (openVisibleWindow && startupPages.length > 0 && !browserContextId) {
        for (const blankId of startupPages.splice(0)) {
          if (blankId !== targetId) await send('Target.closeTarget', { targetId: blankId }).catch(() => {});
        }
      }
    } else if (!openVisibleWindow && !isSlotProtectedVisible(slot)) {
      try {
        const winInfo = await send('Browser.getWindowForTarget', { targetId: target.targetId }, undefined, 3000).catch(() => null);
        const bounds = winInfo?.bounds;
        if (bounds && bounds.windowState === 'normal' && isBackgroundICloudWindowBounds(bounds)) {
          await ensureICloudWindowMinimized(target.targetId, slot);
        }
      } catch (_) {}
    }

    slot.targetId = target.targetId;
    savePersistedICloudSlotContexts();
    const attachRes = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true }, undefined, 8000);
    const sessionId = attachRes?.sessionId;
    if (!sessionId) throw new Error('ไม่สามารถเชื่อมต่อ CDP กับแท็บ iCloud+ ได้');
    slot.sessionId = sessionId;

    await send('Page.enable', {}, sessionId, 4000).catch(() => {});
    await send('Page.setWebLifecycleState', { state: 'active' }, sessionId, 1500).catch(() => {});

    if (browserContextId && !hadCtxBefore && hadPendingCookies && !createdNew) {
      const restored = await restoreSlotCookies(slot, cookies, sessionId);
      if (restored) {
        await send('Page.navigate', { url: desiredUrl }, sessionId, 8000).catch(() => {});
        await new Promise(res => setTimeout(res, 700));
      }
    }

    if (openVisibleWindow) {
      try {
        const winInfo = await send('Browser.getWindowForTarget', { targetId: target.targetId }, undefined, 3000);
        if (winInfo && winInfo.windowId) {
          await send('Browser.setWindowBounds', {
            windowId: winInfo.windowId,
            bounds: { windowState: 'normal', width: 1120, height: 820 }
          }, undefined, 3000).catch(() => {});
        }
      } catch (_) {}
      await send('Target.activateTarget', { targetId: target.targetId }, undefined, 3000).catch(() => {});
      await send('Page.bringToFront', {}, sessionId, 2500).catch(() => {});
      if (!createdNew && !isTargetInAuthFlow) {
        const curUrlStr = String(target.url || '').toLowerCase();
        const wantPath = (() => { try { return new URL(desiredUrl).pathname.toLowerCase(); } catch (_) { return '/icloudplus/'; } })();
        if (!isICloudOriginUrl(curUrlStr) || (wantPath !== '/' && !curUrlStr.includes(wantPath.replace(/\/+$/, '')))) {
          await send('Page.navigate', { url: desiredUrl }, sessionId, 8000).catch(() => {});
          await new Promise(res => setTimeout(res, 800));
        }
      }
    } else if (!createdNew && !isTargetInAuthFlow && !isICloudOriginUrl(target.url)) {
      await send('Page.navigate', { url: desiredUrl }, sessionId, 8000).catch(() => {});
      await new Promise(res => setTimeout(res, 800));
    }

    let consecutiveProbeFails = 0;
    let curHref = String(target.url || desiredUrl);
    for (let i = 0; i < 12; i++) {
      const r = await send('Runtime.evaluate', {
        expression: `({ href: location.href, host: location.hostname, ready: document.readyState })`,
        returnByValue: true,
        timeout: 1800
      }, sessionId, 2200).catch(() => null);
      if (!r) {
        consecutiveProbeFails++;
        if (consecutiveProbeFails >= 2) break;
        await new Promise(res => setTimeout(res, 350));
        continue;
      }
      consecutiveProbeFails = 0;
      const val = r?.result?.value;
      if (val && val.ready && val.ready !== 'loading' && val.href && val.href !== 'about:blank') {
        curHref = String(val.href);
        break;
      }
      await new Promise(res => setTimeout(res, 350));
    }

    if (consecutiveProbeFails >= 2 && !createdNew && allowCreateTab && !_recreated) {
      await recoverICloudWebTab(slot, 'unresponsive_existing_tab');
      return await ensureICloudWebTab({ accountId, appleId: appleIdHint, cookies, openVisibleWindow, allowCreateTab, targetUrl: desiredUrl, _recreated: true });
    }

    return { slot, sessionId, targetId: target.targetId, createdNew, url: curHref };
  }

  async function cleanupOrphanICloudWindowsAndContexts() {
    if (!ws || ws.readyState !== 1) return { ok: false, skipped: true, reason: 'not_connected' };
    if (icloudCleanupInFlight) return { ok: false, skipped: true, reason: 'in_flight' };
    icloudCleanupInFlight = true;
    let adopted = 0;
    let closedTabs = 0;
    let minimized = 0;
    let disposedContexts = 0;
    try {
      const ctxSet = await getNonDefaultBrowserContextSet();
      const tRes = await send('Target.getTargets', {}, undefined, 5000).catch(() => null);
      let targets = Array.isArray(tRes?.targetInfos) ? tRes.targetInfos : [];

      for (const sl of icloudSlots.values()) {
        if (!sl) continue;
        if (sl.targetId && !targets.some(t => t && t.targetId === sl.targetId)) {
          sl.targetId = null;
          sl.sessionId = null;
          sl.userOpenedVisibleUntil = 0;
          sl.userOpenedByLogin = false;
        }
        if (sl.browserContextId && !ctxSet.has(sl.browserContextId)) {
          sl.browserContextId = null;
          sl.cookiesRestored = false;
        }
      }

      const persisted = loadPersistedICloudSlotContexts();
      for (const [rawId, entry] of Object.entries(persisted?.slots || {})) {
        if (!entry) continue;
        const normId = normalizeICloudSlotId(rawId);
        const hasLivePersisted = normId === DEFAULT_ICLOUD_SLOT_ID
          ? Boolean(entry.targetId && targets.some(t => t && t.targetId === entry.targetId && !isGameUrl(t.url) && isICloudOrAppleUrl(t.url)))
          : Boolean(entry.browserContextId && ctxSet.has(entry.browserContextId) && targets.some(t => t && t.type === 'page' && t.browserContextId === entry.browserContextId && !isGameUrl(t.url) && isICloudOrAppleUrl(t.url)));
        if (!hasLivePersisted) continue;
        const sl = getICloudSlotState(normId);
        const adoptRes = await adoptExistingICloudContextForSlot(sl, entry.appleId || '').catch(() => null);
        if (adoptRes?.adopted) adopted++;
      }

      for (const t of targets) {
        if (!t || t.type !== 'page' || isGameUrl(t.url) || !isICloudOrAppleUrl(t.url)) continue;
        if (isICloudTargetClaimedByOther(t.targetId, null, '')) continue;
        if (t.browserContextId && !ctxSet.has(t.browserContextId)) continue;
        const claimedCtxByGameOrUnban = (() => {
          if (!t.browserContextId) return false;
          for (const c of clients.values()) { if (c && c.browserContextId === t.browserContextId) return true; }
          for (const us of unbanSessions.values()) { if (us && us.browserContextId === t.browserContextId) return true; }
          if (knownProxyContexts) {
            for (const cid of knownProxyContexts.values()) { if (cid === t.browserContextId) return true; }
          }
          return false;
        })();
        if (claimedCtxByGameOrUnban) continue;

        const barInfo = await readICloudHelperBarFromTarget(t.targetId);
        const barText = String(barInfo?.text || '');
        const m = barText.match(/(?:^|[^0-9])บัญชี #([1-6])(?:$|[^0-9])/);
        if (!m) continue;
        const matchedSlotId = `slot_${m[1]}`;
        const slot = getICloudSlotState(matchedSlotId);
        const isolated = isIsolatedICloudSlot(slot);
        if (isolated && !t.browserContextId) continue;
        if (!isolated && t.browserContextId && ctxSet.has(t.browserContextId)) continue;
        if (slot.targetId && targets.some(x => x && x.targetId === slot.targetId)) continue;
        if (isolated && slot.browserContextId && slot.browserContextId !== t.browserContextId) continue;
        if (isolated) slot.browserContextId = t.browserContextId;
        slot.targetId = t.targetId;
        if (helperBarIndicatesLoggedIn(barText)) {
          slot.cookiesRestored = true;
        }
        const extractedAppleId = extractAppleIdFromHelperBar(barText);
        if (extractedAppleId && !slot.appleId) {
          slot.appleId = extractedAppleId;
        }
        adopted++;
      }
      if (adopted > 0) {
        savePersistedICloudSlotContexts();
      }

      for (const t of targets) {
        if (!t || t.type !== 'page' || isGameUrl(t.url) || !isICloudOrAppleUrl(t.url)) continue;
        let ownedByNonIcloud = false;
        for (const c of clients.values()) {
          if (c && (c.targetId === t.targetId || (t.browserContextId && c.browserContextId === t.browserContextId))) { ownedByNonIcloud = true; break; }
        }
        if (!ownedByNonIcloud) {
          for (const us of unbanSessions.values()) {
            if (us && (us.targetId === t.targetId || (t.browserContextId && us.browserContextId === t.browserContextId))) { ownedByNonIcloud = true; break; }
          }
        }
        if (!ownedByNonIcloud && knownProxyContexts) {
          if (knownProxyContexts.has(t.targetId)) ownedByNonIcloud = true;
          else if (t.browserContextId) {
            for (const cid of knownProxyContexts.values()) { if (cid === t.browserContextId) { ownedByNonIcloud = true; break; } }
          }
        }
        if (ownedByNonIcloud) continue;

        let primarySlot = null;
        let ctxOwnerSlot = null;
        for (const sl of icloudSlots.values()) {
          if (!sl) continue;
          if (sl.targetId === t.targetId) primarySlot = sl;
          if (t.browserContextId && sl.browserContextId === t.browserContextId) ctxOwnerSlot = sl;
        }

        const winInfo = await send('Browser.getWindowForTarget', { targetId: t.targetId }, undefined, 2500).catch(() => null);
        const bounds = winInfo?.bounds || null;

        if (primarySlot) {
          if (bounds && bounds.windowState === 'normal' && isBackgroundICloudWindowBounds(bounds) && !isSlotProtectedVisible(primarySlot)) {
            if (await ensureICloudWindowMinimized(t.targetId, primarySlot)) {
              minimized++;
            }
          }
          continue;
        }

        if (isAppleAuthUrl(t.url) || isUserLoginWindowBounds(bounds)) continue;
        const isDuplicateInSlotCtx = Boolean(ctxOwnerSlot && ctxOwnerSlot.targetId && ctxOwnerSlot.targetId !== t.targetId);
        if (isBackgroundICloudWindowBounds(bounds) || isDuplicateInSlotCtx) {
          await send('Target.closeTarget', { targetId: t.targetId }, undefined, 2500).catch(() => {});
          closedTabs++;
        }
      }

      const freshCtxSet = await getNonDefaultBrowserContextSet();
      const freshTargetsRes = await send('Target.getTargets', {}, undefined, 5000).catch(() => null);
      const freshTargets = Array.isArray(freshTargetsRes?.targetInfos) ? freshTargetsRes.targetInfos : [];
      const targetCountByCtx = new Map();
      for (const ft of freshTargets) {
        if (ft && ft.browserContextId) {
          targetCountByCtx.set(ft.browserContextId, (targetCountByCtx.get(ft.browserContextId) || 0) + 1);
        }
      }
      for (const ctxId of freshCtxSet) {
        if ((targetCountByCtx.get(ctxId) || 0) > 0) continue;
        if (isReservedNonDefaultContext(ctxId)) continue;
        await send('Target.disposeBrowserContext', { browserContextId: ctxId }, undefined, 3000).catch(() => {});
        disposedContexts++;
      }

      return { ok: true, adopted, closedTabs, minimized, disposedContexts };
    } finally {
      icloudCleanupInFlight = false;
    }
  }

  async function inspectICloudSession(slot, sessionId) {
    if (!slot || !sessionId) return null;
    try {
      const evalRes = await send('Runtime.evaluate', {
        expression: `(async () => {
          const host = String(location.hostname || '').toLowerCase();
          const href = String(location.href || '');
          const readyState = String(document.readyState || '');
          const onICloudOrigin = host === 'icloud.com' || host.endsWith('.icloud.com');
          if (!onICloudOrigin) {
            return { host, href, readyState, onICloudOrigin: false };
          }
          const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const tid = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 7000) : null;
          try {
            const res = await fetch('https://setup.icloud.com/setup/ws/1/validate', {
              method: 'POST',
              credentials: 'include',
              headers: { 'Content-Type': 'text/plain' },
              ...(ctrl ? { signal: ctrl.signal } : {})
            });
            const status = Number(res.status) || 0;
            const data = await res.json().catch(() => null);
            return { host, href, readyState, onICloudOrigin: true, ok: Boolean(res.ok), status, data };
          } catch (e) {
            return { host, href, readyState, onICloudOrigin: true, ok: false, status: 0, error: String(e?.message || e || 'validate failed') };
          } finally {
            if (tid) clearTimeout(tid);
          }
        })()`,
        returnByValue: true,
        awaitPromise: true,
        timeout: 8500
      }, sessionId, 9500).catch(() => null);

      const val = evalRes?.result?.value || {};
      slot.checkedAt = Date.now();

      if (val.onICloudOrigin) {
        slot.lastInspectAt = Date.now();
        const data = val.data && typeof val.data === 'object' ? val.data : null;
        const dsInfo = data?.dsInfo && typeof data.dsInfo === 'object' ? data.dsInfo : {};
        const dsid = String(dsInfo.dsid || '').trim();
        const appleId = String(dsInfo.appleId || dsInfo.primaryEmail || '').trim();
        const fullName = String(
          dsInfo.fullName ||
          [dsInfo.firstName, dsInfo.lastName].filter(Boolean).join(' ')
        ).trim();
        const hmeBaseUrl = String(data?.webservices?.premiummailsettings?.url || '').trim().replace(/\/+$/, '').replace(/:443$/, '');
        const mailwsUrl = String(data?.webservices?.mailws?.url || data?.webservices?.mail?.url || '').trim().replace(/\/+$/, '').replace(/:443$/, '');
        const mccgatewayUrl = String(data?.webservices?.mccgateway?.url || '').trim().replace(/\/+$/, '').replace(/:443$/, '');
        const dsStatusCode = Number(dsInfo.statusCode) || 0;
        const hasQualifyingRaw = dsInfo.hasICloudQualifyingDevice ?? data?.hasICloudQualifyingDevice;
        const hasICloudQualifyingDevice = Boolean(hasQualifyingRaw);
        const isWebOnly = Boolean(dsStatusCode === 4 || (hasQualifyingRaw === false && !mailwsUrl && !mccgatewayUrl));
        const hasMail = Boolean(mailwsUrl || mccgatewayUrl);
        const isLoggedIn = Boolean(val.ok && data && dsid && !data.error);

        if (isLoggedIn) {
          slot.isLoggedIn = true;
          slot.appleId = appleId;
          slot.userText = (fullName && appleId && !fullName.includes(appleId))
            ? `${fullName} (${appleId})`
            : (appleId || fullName || dsid);
          slot.dsid = dsid;
          slot.hmeBaseUrl = hmeBaseUrl;
          slot.mailwsUrl = mailwsUrl;
          slot.mccgatewayUrl = mccgatewayUrl;
          slot.dsStatusCode = dsStatusCode;
          slot.hasICloudQualifyingDevice = hasICloudQualifyingDevice;
          slot.isWebOnly = isWebOnly;
          slot.hasMail = hasMail;
          if (!hmeBaseUrl || isWebOnly) {
            slot.hmeProbeStatus = isWebOnly ? 401 : 0;
            slot.hmeProbedAt = Date.now();
          } else if (!slot.hmeProbedAt || (Date.now() - slot.hmeProbedAt > 60000) || !slot.selectedForwardTo) {
            const hmeListUrl = `${hmeBaseUrl}/v2/hme/list?clientBuildNumber=2504Project55&clientMasteringNumber=2504B20&dsid=${encodeURIComponent(dsid)}`;
            const fwdEval = await send('Runtime.evaluate', {
              expression: `(async () => {
                const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
                const tid = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 6000) : null;
                try {
                  const res = await fetch(${JSON.stringify(hmeListUrl)}, {
                    method: 'GET',
                    credentials: 'include',
                    ...(ctrl ? { signal: ctrl.signal } : {})
                  });
                  const status = Number(res.status) || 0;
                  const data = await res.json().catch(() => null);
                  if (!res.ok) {
                    const errStr = String(data?.error?.errorMessage || data?.reason || (typeof data?.error === 'string' ? data.error : '') || '');
                    return { ok: false, status, error: errStr };
                  }
                  const r = data?.result;
                  if (!r || typeof r !== 'object') return { ok: true, status, selectedForwardTo: '', forwardToEmails: [] };
                  return {
                    ok: true,
                    status,
                    selectedForwardTo: String(r.selectedForwardTo || '').trim(),
                    forwardToEmails: Array.isArray(r.forwardToEmails) ? r.forwardToEmails.map(e => String(e || '').trim()).filter(Boolean) : []
                  };
                } catch (e) {
                  return { ok: false, status: 0, error: String(e?.message || e || 'probe failed') };
                } finally {
                  if (tid) clearTimeout(tid);
                }
              })()`,
              returnByValue: true,
              awaitPromise: true,
              timeout: 7000
            }, sessionId, 7500).catch(() => null);
            const fwdVal = fwdEval?.result?.value;
            if (fwdVal && typeof fwdVal === 'object') {
              slot.hmeProbeStatus = Number(fwdVal.status) || 0;
              slot.hmeProbedAt = Date.now();
              if (fwdVal.ok) {
                if (fwdVal.selectedForwardTo) slot.selectedForwardTo = fwdVal.selectedForwardTo;
                if (Array.isArray(fwdVal.forwardToEmails)) slot.forwardToEmails = fwdVal.forwardToEmails;
                slot.forwardToCheckedAt = Date.now();
              }
            }
          }
          const cls = classifyICloudAccountIssue({
            isLoggedIn: true,
            isWebOnly: slot.isWebOnly,
            hmeBaseUrl: slot.hmeBaseUrl,
            mailwsUrl: slot.mailwsUrl,
            mccgatewayUrl: slot.mccgatewayUrl,
            hmeProbeStatus: slot.hmeProbeStatus
          });
          slot.hmeEligible = cls.hmeEligible;
          slot.accountIssue = cls.accountIssue;
          slot.issueMessage = cls.issueMessage;
        } else if (val.status === 401 || val.status === 421 || (data && data.error)) {
          slot.isLoggedIn = false;
          slot.appleId = '';
          slot.userText = '';
          slot.dsid = '';
          slot.hmeBaseUrl = '';
          slot.mailwsUrl = '';
          slot.mccgatewayUrl = '';
          slot.selectedForwardTo = '';
          slot.forwardToEmails = [];
          slot.forwardToCheckedAt = 0;
          slot.hasICloudQualifyingDevice = false;
          slot.isWebOnly = false;
          slot.dsStatusCode = 0;
          slot.hasMail = false;
          slot.hmeEligible = false;
          slot.hmeProbeStatus = 0;
          slot.hmeProbedAt = 0;
          slot.accountIssue = '';
          slot.issueMessage = '';
        }
      }

      await injectICloudHelperBanner(sessionId, slot.isLoggedIn, slot.appleId, slot);

      const harvestedCookies = (slot.isLoggedIn && isIsolatedICloudSlot(slot))
        ? await harvestSlotCookies(slot, sessionId)
        : undefined;

      const snapshot = {
        accountId: slot.accountId,
        slotNumber: slot.slotNumber,
        slotLabel: slot.slotLabel,
        targetId: slot.targetId,
        sessionId: slot.sessionId,
        originVerified: Boolean(val.onICloudOrigin),
        host: val.host || '',
        href: val.href || '',
        readyState: val.readyState || '',
        isLoggedIn: slot.isLoggedIn,
        appleId: slot.appleId,
        userText: slot.userText,
        dsid: slot.dsid,
        hmeBaseUrl: slot.hmeBaseUrl,
        mailwsUrl: slot.mailwsUrl,
        mccgatewayUrl: slot.mccgatewayUrl,
        selectedForwardTo: slot.selectedForwardTo,
        forwardToEmails: Array.isArray(slot.forwardToEmails) ? slot.forwardToEmails : [],
        hasICloudQualifyingDevice: slot.hasICloudQualifyingDevice,
        isWebOnly: Boolean(slot.isWebOnly),
        dsStatusCode: Number(slot.dsStatusCode) || 0,
        hasMail: Boolean(slot.hasMail),
        hmeEligible: Boolean(slot.hmeEligible),
        hmeProbeStatus: Number(slot.hmeProbeStatus) || 0,
        accountIssue: String(slot.accountIssue || ''),
        issueMessage: String(slot.issueMessage || ''),
        checkedAt: slot.checkedAt,
        ...(Array.isArray(harvestedCookies) && harvestedCookies.length > 0 ? { cookies: harvestedCookies } : {})
      };

      if (snapshot.isLoggedIn) {
        savePersistedICloudSlotContexts();
        if (typeof icloudSessionCallback === 'function') {
          try { icloudSessionCallback(snapshot); } catch (_) {}
        }
      }
      return snapshot;
    } catch (_) {
      return null;
    }
  }

  function startICloudLoginMonitor(slot) {
    if (!slot) return;
    if (slot.monitorTimer) clearInterval(slot.monitorTimer);
    let ticks = 0;
    slot.monitorTimer = setInterval(async () => {
      ticks++;
      if (ticks > 300 || !slot.sessionId) {
        clearInterval(slot.monitorTimer);
        slot.monitorTimer = null;
        return;
      }
      if (slot.queueDepth > 0) return;
      try {
        const tRes = await send('Target.getTargets', {}, undefined, 4000).catch(() => null);
        const targets = Array.isArray(tRes?.targetInfos) ? tRes.targetInfos : [];
        const nonDefaultContexts = !slot.browserContextId ? await getNonDefaultBrowserContextSet() : null;
        const curTab = targets.find(t => {
          if (!t || t.type !== 'page') return false;
          if (slot.browserContextId) {
            if (t.browserContextId !== slot.browserContextId) return false;
          } else {
            if (isReservedNonDefaultContext(t.browserContextId)) return false;
            if (t.browserContextId && nonDefaultContexts && nonDefaultContexts.has(t.browserContextId)) return false;
          }
          return t.targetId === slot.targetId || isICloudOrAppleUrl(t.url);
        });
        if (!curTab) {
          clearInterval(slot.monitorTimer);
          slot.monitorTimer = null;
          slot.targetId = null;
          slot.sessionId = null;
          slot.userOpenedVisibleUntil = 0;
          slot.userOpenedByLogin = false;
          savePersistedICloudSlotContexts();
          return;
        }
        if (isAppleAuthUrl(curTab.url)) {
          return;
        }
      } catch (_) {}
      const snap = await inspectICloudSession(slot, slot.sessionId);
      if (snap && snap.isLoggedIn && isICloudOriginUrl(snap.href)) {
        clearInterval(slot.monitorTimer);
        slot.monitorTimer = null;
      }
    }, 2500);
    slot.monitorTimer.unref?.();
  }

  async function ensureICloudLoggedInContext({ accountId = DEFAULT_ICLOUD_SLOT_ID, appleId = '', cookies = null, needHme = true, needMail = false, targetUrl = 'https://www.icloud.com/icloudplus/' } = {}) {
    const { slot, sessionId, targetId } = await ensureICloudWebTab({
      accountId,
      appleId,
      cookies,
      openVisibleWindow: false,
      allowCreateTab: true,
      targetUrl
    });
    const stale = !slot.lastInspectAt || (Date.now() - slot.lastInspectAt > 120000);
    let snapshot = null;
    if (!slot.isLoggedIn || !slot.dsid || (needHme && !slot.hmeBaseUrl) || (needMail && !slot.mailwsUrl && !slot.mccgatewayUrl) || stale) {
      snapshot = await inspectICloudSession(slot, sessionId);
    }
    if (!slot.isLoggedIn || !slot.dsid) {
      return {
        ok: false,
        slot,
        accountId: slot.accountId,
        sessionId,
        targetId,
        errorRes: {
          success: false,
          accountId: slot.accountId,
          sessionExpired: true,
          error: `เซสชัน iCloud+ (${slot.slotLabel}) ยังไม่ได้ล็อกอินหรือหมดอายุ กรุณากดเปิดหน้าล็อกอินของ${slot.slotLabel} แล้วเข้าสู่ระบบ Apple ID ก่อน`
        }
      };
    }
    if (needHme && (!slot.hmeBaseUrl || slot.isWebOnly)) {
      const cls = classifyICloudAccountIssue({
        isLoggedIn: true,
        isWebOnly: Boolean(slot.isWebOnly),
        hmeBaseUrl: slot.hmeBaseUrl,
        mailwsUrl: slot.mailwsUrl,
        hmeProbeStatus: slot.hmeProbeStatus
      });
      slot.hmeEligible = cls.hmeEligible;
      slot.accountIssue = cls.accountIssue;
      slot.issueMessage = cls.issueMessage;
      return {
        ok: false,
        slot,
        accountId: slot.accountId,
        sessionId,
        targetId,
        errorRes: {
          success: false,
          accountId: slot.accountId,
          webOnly: Boolean(slot.isWebOnly),
          noIcloudPlus: true,
          sessionExpired: false,
          error: cls.issueMessage || `บัญชี ${slot.slotLabel} (${slot.appleId || 'Apple ID'}) ไม่พบสิทธิ์ Hide My Email (กรุณาตรวจสอบว่าเปิด iCloud+ / Family Sharing แล้วลองเช็กใหม่)`
        }
      };
    }
    return {
      ok: true,
      slot,
      accountId: slot.accountId,
      sessionId,
      targetId,
      snapshot,
      dsid: slot.dsid,
      hmeBaseUrl: slot.hmeBaseUrl,
      mailwsUrl: slot.mailwsUrl,
      mccgatewayUrl: slot.mccgatewayUrl
    };
  }

  async function icloudWebAction(payload = {}) {
    const action = String(payload?.action || '').trim();
    const slot = getICloudSlotState(payload?.accountId);
    slot.queueDepth++;
    const watchdogMs = action === 'open-login' ? 60000 : 28000;
    const runSerialized = async () => {
      let wdTimer = null;
      try {
        return await Promise.race([
          icloudWebActionInner(payload, slot),
          new Promise((_, reject) => {
            wdTimer = setTimeout(() => {
              recoverICloudWebTab(slot, 'watchdog_' + action).catch(() => {});
              reject(Object.assign(new Error(`iCloud tab watchdog timeout (${slot.accountId})`), { cdpTimeout: true }));
            }, watchdogMs);
            if (typeof wdTimer.unref === 'function') wdTimer.unref();
          })
        ]);
      } finally {
        if (wdTimer) clearTimeout(wdTimer);
        slot.queueDepth = Math.max(0, slot.queueDepth - 1);
      }
    };
    const next = slot.actionChain.then(runSerialized, runSerialized);
    slot.actionChain = next.catch(() => {});
    return next;
  }

  async function icloudWebActionInner(payload = {}, slotArg = null) {
    const action = String(payload?.action || '').trim();
    const slot = slotArg || getICloudSlotState(payload?.accountId);
    const savedCookies = Array.isArray(payload?.cookies) ? payload.cookies : null;
    const appleIdHint = String(payload?.appleId || slot.appleId || '').trim();

    if (
      (action === 'web-create-hme' || action === 'web-list-hme' || action === 'web-fetch-otp' || action === 'web-inbox' || action === 'web-update-forward-to') &&
      !slot.isLoggedIn &&
      Date.now() < (slot.userOpenedVisibleUntil || 0)
    ) {
      return {
        success: false,
        busyLogin: true,
        accountId: slot.accountId,
        error: 'ผู้ใช้กำลังล็อกอิน iCloud ในหน้าต่างนี้ — รอให้ล็อกอินเสร็จก่อน'
      };
    }

    if (action === 'close-slot') {
      if (slot.monitorTimer) {
        clearInterval(slot.monitorTimer);
        slot.monitorTimer = null;
      }
      const shouldClearDefaultSession = !isIsolatedICloudSlot(slot) && payload?.clearDefaultSession !== false;
      if (shouldClearDefaultSession) {
        const isAppleCookie = ck => Boolean(ck && /(?:^|\.)(?:icloud|apple)\.com$/i.test(String(ck.domain || '').trim()));
        if (slot.sessionId) {
          try {
            const cksRes = await send('Network.getAllCookies', {}, slot.sessionId, 2500).catch(() => null);
            const cks = Array.isArray(cksRes?.cookies) ? cksRes.cookies.filter(isAppleCookie) : [];
            for (const ck of cks) {
              await send('Network.deleteCookies', {
                name: ck.name,
                domain: ck.domain,
                path: ck.path || '/'
              }, slot.sessionId, 1500).catch(() => {});
            }
          } catch (_) {}
        }
        try {
          const allStoreCks = await send('Storage.getCookies', {}, undefined, 2500).catch(() => null);
          const appleStoreCks = Array.isArray(allStoreCks?.cookies) ? allStoreCks.cookies.filter(isAppleCookie) : [];
          if (appleStoreCks.length > 0 && slot.sessionId) {
            for (const ck of appleStoreCks) {
              await send('Network.deleteCookies', {
                name: ck.name,
                domain: ck.domain,
                path: ck.path || '/'
              }, slot.sessionId, 1500).catch(() => {});
            }
          }
        } catch (_) {}
        for (const orig of ['https://www.icloud.com', 'https://icloud.com', 'https://idmsa.apple.com', 'https://appleid.apple.com', 'https://setup.icloud.com']) {
          await send('Storage.clearDataForOrigin', {
            origin: orig,
            storageTypes: 'cookies,local_storage,indexeddb,cache_storage'
          }, undefined, 2000).catch(() => {});
        }
      }
      if (slot.sessionId) {
        await send('Target.detachFromTarget', { sessionId: slot.sessionId }, undefined, 2000).catch(() => {});
      }
      if (slot.targetId) {
        await send('Target.closeTarget', { targetId: slot.targetId }, undefined, 2500).catch(() => {});
      }
      const ctxToDispose = isIsolatedICloudSlot(slot) ? slot.browserContextId : null;
      slot.targetId = null;
      slot.sessionId = null;
      slot.browserContextId = null;
      slot.cookiesRestored = false;
      slot.userOpenedVisibleUntil = 0;
      slot.userOpenedByLogin = false;
      slot.isLoggedIn = false;
      slot.appleId = '';
      slot.userText = '';
      slot.dsid = '';
      slot.hmeBaseUrl = '';
      slot.mailwsUrl = '';
      slot.mccgatewayUrl = '';
      slot.selectedForwardTo = '';
      slot.forwardToEmails = [];
      slot.forwardToCheckedAt = 0;
      slot.isWebOnly = false;
      slot.hasMail = false;
      slot.hmeEligible = true;
      slot.accountIssue = '';
      slot.issueMessage = '';
      slot.checkedAt = 0;
      slot.lastInspectAt = 0;
      if (ctxToDispose) {
        await send('Target.disposeBrowserContext', { browserContextId: ctxToDispose }, undefined, 3000).catch(() => {});
      }
      icloudSlots.delete(slot.accountId);
      savePersistedICloudSlotContexts({ removeSlotIds: [slot.accountId] });
      return { success: true, accountId: slot.accountId, closed: true };
    }

    if (action === 'open-login') {
      slot.userOpenedVisibleUntil = Date.now() + 10 * 60 * 1000;
      slot.userOpenedByLogin = true;
      const { sessionId, targetId } = await ensureICloudWebTab({
        accountId: slot.accountId,
        appleId: appleIdHint,
        cookies: savedCookies,
        openVisibleWindow: true,
        allowCreateTab: true,
        targetUrl: 'https://www.icloud.com/icloudplus/'
      });
      const snapshot = await inspectICloudSession(slot, sessionId);
      if (!snapshot?.isLoggedIn) {
        startICloudLoginMonitor(slot);
      }
      return {
        success: true,
        accountId: slot.accountId,
        slotNumber: slot.slotNumber,
        slotLabel: slot.slotLabel,
        browserOpen: true,
        tabOpen: true,
        targetId,
        ...(snapshot || {}),
        message: snapshot?.isLoggedIn
          ? ((snapshot.accountIssue === 'web_only' || snapshot.accountIssue === 'no_icloud_plus')
              ? `⚠️ [Nightcamp Manager · ${slot.slotLabel}] ${snapshot.issueMessage}`
              : `✅ [Nightcamp Manager · ${slot.slotLabel}] เชื่อมต่อเซสชัน iCloud+ สำเร็จแล้ว! (${snapshot.appleId || snapshot.userText || 'Apple ID'})`)
          : `🌐 เปิดหน้าต่าง ${slot.slotLabel} แล้ว — กรุณาล็อกอิน Apple ID ในหน้าต่างที่เปิดขึ้นมา ระบบจะเชื่อมต่อให้อัตโนมัติทันที`
      };
    }

    if (action === 'web-session') {
      const ensureTab = Boolean(payload?.ensureTab);
      if (!ensureTab && !(await browserAlive())) {
        return {
          success: true,
          unverified: true,
          accountId: slot.accountId,
          slotNumber: slot.slotNumber,
          slotLabel: slot.slotLabel,
          browserOpen: false,
          tabOpen: false,
          isLoggedIn: slot.isLoggedIn,
          appleId: slot.appleId,
          userText: slot.userText,
          dsid: slot.dsid,
          hmeBaseUrl: slot.hmeBaseUrl,
          mailwsUrl: slot.mailwsUrl,
          mccgatewayUrl: slot.mccgatewayUrl,
          selectedForwardTo: slot.selectedForwardTo || '',
          forwardToEmails: Array.isArray(slot.forwardToEmails) ? slot.forwardToEmails : [],
          hasICloudQualifyingDevice: Boolean(slot.hasICloudQualifyingDevice),
          isWebOnly: Boolean(slot.isWebOnly),
          hasMail: Boolean(slot.hasMail),
          hmeEligible: Boolean(slot.hmeEligible),
          accountIssue: String(slot.accountIssue || ''),
          issueMessage: String(slot.issueMessage || ''),
          checkedAt: slot.checkedAt
        };
      }
      await connect().catch(() => {});
      await adoptExistingICloudContextForSlot(slot, appleIdHint).catch(() => null);
      const tRes = await send('Target.getTargets', {}, undefined, 6000).catch(() => null);
      const targets = Array.isArray(tRes?.targetInfos) ? tRes.targetInfos : [];
      const nonDefaultContexts = !isIsolatedICloudSlot(slot) ? await getNonDefaultBrowserContextSet() : null;
      const existing = targets.find(t => {
        if (!t || t.type !== 'page') return false;
        if (isIsolatedICloudSlot(slot)) {
          if (!slot.browserContextId || t.browserContextId !== slot.browserContextId) return false;
        } else {
          if (isReservedNonDefaultContext(t.browserContextId)) return false;
          if (t.browserContextId && nonDefaultContexts && nonDefaultContexts.has(t.browserContextId)) return false;
        }
        return t.targetId === slot.targetId || isICloudOrAppleUrl(t.url);
      });
      if (!existing && !ensureTab) {
        return {
          success: true,
          unverified: true,
          accountId: slot.accountId,
          slotNumber: slot.slotNumber,
          slotLabel: slot.slotLabel,
          browserOpen: true,
          tabOpen: false,
          isLoggedIn: slot.isLoggedIn,
          appleId: slot.appleId,
          userText: slot.userText,
          dsid: slot.dsid,
          hmeBaseUrl: slot.hmeBaseUrl,
          mailwsUrl: slot.mailwsUrl,
          mccgatewayUrl: slot.mccgatewayUrl,
          selectedForwardTo: slot.selectedForwardTo || '',
          forwardToEmails: Array.isArray(slot.forwardToEmails) ? slot.forwardToEmails : [],
          hasICloudQualifyingDevice: Boolean(slot.hasICloudQualifyingDevice),
          isWebOnly: Boolean(slot.isWebOnly),
          hasMail: Boolean(slot.hasMail),
          hmeEligible: Boolean(slot.hmeEligible),
          accountIssue: String(slot.accountIssue || ''),
          issueMessage: String(slot.issueMessage || ''),
          checkedAt: slot.checkedAt
        };
      }
      const { sessionId } = await ensureICloudWebTab({
        accountId: slot.accountId,
        appleId: appleIdHint,
        cookies: savedCookies,
        openVisibleWindow: false,
        allowCreateTab: ensureTab,
        targetUrl: 'https://www.icloud.com/icloudplus/'
      });
      const snapshot = await inspectICloudSession(slot, sessionId);
      return {
        success: true,
        unverified: Boolean(!snapshot || snapshot.originVerified === false),
        originVerified: Boolean(snapshot?.originVerified),
        host: snapshot?.host || '',
        accountId: slot.accountId,
        slotNumber: slot.slotNumber,
        slotLabel: slot.slotLabel,
        browserOpen: true,
        tabOpen: true,
        isLoggedIn: Boolean(snapshot?.isLoggedIn ?? slot.isLoggedIn),
        appleId: snapshot?.appleId ?? slot.appleId,
        userText: snapshot?.userText ?? slot.userText,
        dsid: snapshot?.dsid ?? slot.dsid,
        hmeBaseUrl: snapshot?.hmeBaseUrl ?? slot.hmeBaseUrl,
        mailwsUrl: snapshot?.mailwsUrl ?? slot.mailwsUrl,
        mccgatewayUrl: snapshot?.mccgatewayUrl ?? slot.mccgatewayUrl,
        selectedForwardTo: snapshot?.selectedForwardTo ?? slot.selectedForwardTo ?? '',
        forwardToEmails: Array.isArray(snapshot?.forwardToEmails) ? snapshot.forwardToEmails : (Array.isArray(slot.forwardToEmails) ? slot.forwardToEmails : []),
        hasICloudQualifyingDevice: Boolean(snapshot?.hasICloudQualifyingDevice ?? slot.hasICloudQualifyingDevice),
        isWebOnly: Boolean(snapshot?.isWebOnly ?? slot.isWebOnly),
        hasMail: Boolean(snapshot?.hasMail ?? slot.hasMail),
        hmeEligible: Boolean(snapshot?.hmeEligible ?? slot.hmeEligible),
        hmeProbeStatus: Number(snapshot?.hmeProbeStatus ?? slot.hmeProbeStatus) || 0,
        accountIssue: String(snapshot?.accountIssue ?? slot.accountIssue ?? ''),
        issueMessage: String(snapshot?.issueMessage ?? slot.issueMessage ?? ''),
        checkedAt: snapshot?.checkedAt ?? slot.checkedAt,
        ...(Array.isArray(snapshot?.cookies) && snapshot.cookies.length > 0 ? { cookies: snapshot.cookies } : {})
      };
    }

    if (action === 'web-list-hme') {
      const ctx = await ensureICloudLoggedInContext({ accountId: slot.accountId, appleId: appleIdHint, cookies: savedCookies, needHme: true });
      if (!ctx.ok) return ctx.errorRes;
      const runListHme = async (curCtx) => {
        const hmeBase = String(curCtx.hmeBaseUrl || '').trim().replace(/\/+$/, '').replace(/:443$/, '');
        const listUrl = `${hmeBase}/v2/hme/list?clientBuildNumber=2504Project55&clientMasteringNumber=2504B20&dsid=${encodeURIComponent(curCtx.dsid)}`;
        const evalRes = await send('Runtime.evaluate', {
          expression: `(async () => {
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const tid = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 12000) : null;
            try {
              const res = await fetch(${JSON.stringify(listUrl)}, {
                method: 'GET',
                credentials: 'include',
                ...(ctrl ? { signal: ctrl.signal } : {})
              });
              const status = Number(res.status) || 0;
              const rawText = await res.text().catch(() => '');
              let data = null;
              try { data = rawText ? JSON.parse(rawText) : null; } catch (_) {}
              return { ok: Boolean(res.ok), status, data, rawText: rawText.slice(0, 600) };
            } catch (e) {
              return { ok: false, status: 0, error: String(e?.message || e || 'fetch failed') };
            } finally {
              if (tid) clearTimeout(tid);
            }
          })()`,
          returnByValue: true,
          awaitPromise: true,
          timeout: 14000
        }, curCtx.sessionId, 15500).catch(() => null);
        return evalRes?.result?.value || null;
      };

      let v = await runListHme(ctx);
      if (!v) return { success: false, accountId: slot.accountId, error: 'ไม่สามารถดึงรายการ Hide My Email จาก iCloud ได้ (CDP timeout)' };
      if ((v.status === 401 || v.status === 421 || v.status === 403) && !slot.isWebOnly) {
        const refreshed = await inspectICloudSession(slot, ctx.sessionId).catch(() => null);
        if (refreshed && refreshed.isLoggedIn && !refreshed.isWebOnly && refreshed.hmeBaseUrl && refreshed.dsid) {
          v = await runListHme({ sessionId: ctx.sessionId, dsid: refreshed.dsid, hmeBaseUrl: refreshed.hmeBaseUrl }) || v;
        }
      }
      const errMsg = String(v.data?.error?.errorMessage || v.data?.reason || (typeof v.data?.error === 'string' ? v.data.error : '') || v.error || v.rawText || '');
      if (v.status === 401 || v.status === 421) {
        return formatICloudHmeHttpError(slot, v.status, errMsg, 'list');
      }
      if (v.status === 429 || /limit|too\s*many|rate|quota/i.test(errMsg)) {
        return { success: false, accountId: slot.accountId, rateLimited: true, error: errMsg || 'Apple iCloud rate limit reached' };
      }
      if (v.status === 403) {
        return formatICloudHmeHttpError(slot, 403, errMsg, 'list');
      }
      if (!v.ok || v.data?.success === false) {
        return { success: false, accountId: slot.accountId, error: errMsg || `HTTP ${v.status}` };
      }
      const items = Array.isArray(v.data?.result?.hmeEmails)
        ? v.data.result.hmeEmails
        : (Array.isArray(v.data?.result?.hiddenEmailList)
          ? v.data.result.hiddenEmailList
          : (Array.isArray(v.data?.hmeEmails) ? v.data.hmeEmails : []));
      const forwardToEmails = Array.isArray(v.data?.result?.forwardToEmails)
        ? v.data.result.forwardToEmails.map(e => String(e || '').trim()).filter(Boolean)
        : undefined;
      const selectedForwardTo = v.data?.result?.selectedForwardTo !== undefined && v.data?.result?.selectedForwardTo !== null
        ? String(v.data.result.selectedForwardTo).trim()
        : undefined;
      if (forwardToEmails !== undefined) slot.forwardToEmails = forwardToEmails;
      if (selectedForwardTo) slot.selectedForwardTo = selectedForwardTo;
      slot.hmeProbeStatus = v.status || 200;
      slot.hmeProbedAt = Date.now();
      const clsOk = classifyICloudAccountIssue({
        isLoggedIn: true,
        isWebOnly: false,
        hmeBaseUrl: slot.hmeBaseUrl,
        mailwsUrl: slot.mailwsUrl,
        mccgatewayUrl: slot.mccgatewayUrl,
        hmeProbeStatus: 200
      });
      slot.hmeEligible = true;
      slot.accountIssue = clsOk.accountIssue;
      slot.issueMessage = clsOk.issueMessage;
      if (forwardToEmails !== undefined || selectedForwardTo) {
        slot.forwardToCheckedAt = Date.now();
      }
      const refreshedCookies = isIsolatedICloudSlot(slot)
        ? await harvestSlotCookies(slot, ctx.sessionId).catch(() => undefined)
        : undefined;
      if (typeof icloudSessionCallback === 'function') {
        try {
          icloudSessionCallback({
            accountId: slot.accountId,
            isLoggedIn: slot.isLoggedIn,
            appleId: slot.appleId,
            userText: slot.userText,
            dsid: slot.dsid,
            hmeBaseUrl: slot.hmeBaseUrl,
            mailwsUrl: slot.mailwsUrl,
            mccgatewayUrl: slot.mccgatewayUrl,
            selectedForwardTo: slot.selectedForwardTo,
            forwardToEmails: slot.forwardToEmails,
            hasICloudQualifyingDevice: slot.hasICloudQualifyingDevice,
            isWebOnly: false,
            hasMail: Boolean(slot.mailwsUrl || slot.mccgatewayUrl),
            hmeEligible: true,
            accountIssue: slot.accountIssue,
            issueMessage: slot.issueMessage,
            ...(Array.isArray(refreshedCookies) && refreshedCookies.length > 0 ? { cookies: refreshedCookies } : {})
          });
        } catch (_) {}
      }
      return {
        success: true,
        accountId: slot.accountId,
        appleId: slot.appleId,
        items,
        count: items.length,
        ...(forwardToEmails !== undefined ? { forwardToEmails } : {}),
        ...(selectedForwardTo ? { selectedForwardTo } : {})
      };
    }

    if (action === 'web-create-hme') {
      const ctx = await ensureICloudLoggedInContext({ accountId: slot.accountId, appleId: appleIdHint, cookies: savedCookies, needHme: true });
      if (!ctx.ok) return ctx.errorRes;
      const langCode = String(payload?.langCode || 'en-us').trim() || 'en-us';
      const label = String(payload?.label || 'Nightcamp').trim().slice(0, 120) || 'Nightcamp';
      const note = String(payload?.note || 'PmheeNC').trim().slice(0, 200);
      const runCreateHme = async (curCtx) => {
        const qs = `clientBuildNumber=2504Project55&clientMasteringNumber=2504B20&dsid=${encodeURIComponent(curCtx.dsid)}`;
        const hmeBase = String(curCtx.hmeBaseUrl || '').trim().replace(/\/+$/, '').replace(/:443$/, '');
        const genUrl = `${hmeBase}/v1/hme/generate?${qs}`;
        const resUrl = `${hmeBase}/v1/hme/reserve?${qs}`;
        const evalRes = await send('Runtime.evaluate', {
          expression: `(async () => {
            const postJson = async (url, bodyObj) => {
              const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
              const tid = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 12000) : null;
              try {
                const res = await fetch(url, {
                  method: 'POST',
                  credentials: 'include',
                  cache: 'no-store',
                  headers: { 'Content-Type': 'text/plain' },
                  body: JSON.stringify(bodyObj),
                  ...(ctrl ? { signal: ctrl.signal } : {})
                });
                const status = Number(res.status) || 0;
                const rawText = await res.text().catch(() => '');
                let data = null;
                try { data = rawText ? JSON.parse(rawText) : null; } catch (_) {}
                return { ok: Boolean(res.ok), status, data, rawText: rawText.slice(0, 600) };
              } catch (e) {
                return { ok: false, status: 0, error: String(e?.message || e || 'fetch failed') };
              } finally {
                if (tid) clearTimeout(tid);
              }
            };

            const gen = await postJson(${JSON.stringify(genUrl)}, { langCode: ${JSON.stringify(langCode)} });
            if (!gen.ok || gen.data?.success === false) {
              return { step: 'generate', ...gen };
            }
            const hme = String(gen.data?.result?.hme || gen.data?.hme || '').trim();
            if (!hme) {
              return { step: 'generate', ok: false, status: gen.status, data: gen.data, error: 'ไม่พบอีเมลที่สร้างจาก /v1/hme/generate' };
            }
            const rsv = await postJson(${JSON.stringify(resUrl)}, {
              hme,
              label: ${JSON.stringify(label)},
              note: ${JSON.stringify(note)}
            });
            return { step: 'reserve', generatedHme: hme, ...rsv };
          })()`,
          returnByValue: true,
          awaitPromise: true,
          timeout: 22000
        }, curCtx.sessionId, 24000).catch(() => null);
        return evalRes?.result?.value || null;
      };

      let v = await runCreateHme(ctx);
      if (!v) return { success: false, accountId: slot.accountId, error: 'ไม่สามารถสร้างเมล Hide My Email บน iCloud ได้ (CDP timeout)' };
      if ((v.status === 401 || v.status === 421 || v.status === 403) && !slot.isWebOnly) {
        const refreshed = await inspectICloudSession(slot, ctx.sessionId).catch(() => null);
        if (refreshed && refreshed.isLoggedIn && !refreshed.isWebOnly && refreshed.hmeBaseUrl && refreshed.dsid) {
          v = await runCreateHme({ sessionId: ctx.sessionId, dsid: refreshed.dsid, hmeBaseUrl: refreshed.hmeBaseUrl }) || v;
        }
      }
      const errMsg = String(v.data?.error?.errorMessage || v.data?.reason || (typeof v.data?.error === 'string' ? v.data.error : '') || v.error || v.rawText || '');
      if (v.status === 401 || v.status === 421) {
        return formatICloudHmeHttpError(slot, v.status, errMsg, v.step || '');
      }
      if (v.status === 429 || /limit|too\s*many|rate|quota/i.test(errMsg)) {
        return { success: false, accountId: slot.accountId, rateLimited: true, error: errMsg || 'Apple iCloud Hide My Email rate limit reached' };
      }
      if (v.status === 403) {
        return formatICloudHmeHttpError(slot, 403, errMsg, v.step || '');
      }
      if (!v.ok || v.data?.success === false) {
        return { success: false, accountId: slot.accountId, error: errMsg || `HTTP ${v.status}` };
      }
      const reservedObj = v.data?.result?.hme && typeof v.data.result.hme === 'object' ? v.data.result.hme : (v.data?.result || null);
      const finalHme = String(reservedObj?.hme || v.data?.result?.hme || v.generatedHme || '').trim();
      if (!finalHme) {
        return { success: false, accountId: slot.accountId, error: 'สร้าง Hide My Email ไม่สำเร็จ (ไม่ได้รับอีเมลตอบกลับ)' };
      }
      slot.hmeProbeStatus = v.status || 200;
      slot.hmeProbedAt = Date.now();
      const clsCreated = classifyICloudAccountIssue({
        isLoggedIn: true,
        isWebOnly: false,
        hmeBaseUrl: slot.hmeBaseUrl,
        mailwsUrl: slot.mailwsUrl,
        mccgatewayUrl: slot.mccgatewayUrl,
        hmeProbeStatus: 200
      });
      slot.hmeEligible = true;
      slot.accountIssue = clsCreated.accountIssue;
      slot.issueMessage = clsCreated.issueMessage;
      const refreshedCookies = isIsolatedICloudSlot(slot)
        ? await harvestSlotCookies(slot, ctx.sessionId).catch(() => undefined)
        : undefined;
      if (typeof icloudSessionCallback === 'function') {
        try {
          icloudSessionCallback({
            accountId: slot.accountId,
            isLoggedIn: true,
            appleId: slot.appleId,
            userText: slot.userText,
            dsid: slot.dsid,
            hmeBaseUrl: slot.hmeBaseUrl,
            mailwsUrl: slot.mailwsUrl,
            mccgatewayUrl: slot.mccgatewayUrl,
            selectedForwardTo: slot.selectedForwardTo,
            forwardToEmails: slot.forwardToEmails,
            hasICloudQualifyingDevice: slot.hasICloudQualifyingDevice,
            isWebOnly: false,
            hasMail: Boolean(slot.mailwsUrl || slot.mccgatewayUrl),
            hmeEligible: true,
            accountIssue: slot.accountIssue,
            issueMessage: slot.issueMessage,
            ...(Array.isArray(refreshedCookies) && refreshedCookies.length > 0 ? { cookies: refreshedCookies } : {})
          });
        } catch (_) {}
      }
      return {
        success: true,
        accountId: slot.accountId,
        appleId: slot.appleId,
        hme: finalHme,
        email: finalHme,
        label,
        note,
        item: reservedObj
      };
    }

    if (action === 'web-inbox' || action === 'web-fetch-otp') {
      const ctx = await ensureICloudLoggedInContext({ accountId: slot.accountId, appleId: appleIdHint, cookies: savedCookies, needHme: false, needMail: true });
      if (!ctx.ok) return ctx.errorRes;
      if (!ctx.mccgatewayUrl && !ctx.mailwsUrl) {
        return {
          success: true,
          accountId: slot.accountId,
          appleId: slot.appleId,
          noICloudMail: true,
          source: 'no_mailws',
          messages: [],
          selectedForwardTo: String(slot.selectedForwardTo || '').trim(),
          forwardToEmails: Array.isArray(slot.forwardToEmails) ? slot.forwardToEmails : []
        };
      }
      const targetEmail = String(payload?.email || '').trim().toLowerCase();
      const mccgatewayBase = String(ctx.mccgatewayUrl || '').trim().replace(/\/+$/, '').replace(/:443$/, '');
      const mailwsBase = String(ctx.mailwsUrl || '').trim().replace(/\/+$/, '').replace(/:443$/, '');
      const hmeBase = String(ctx.hmeBaseUrl || '').trim().replace(/\/+$/, '').replace(/:443$/, '');
      const inboxExpression = icloudWebmailHelper.buildMccGatewayInboxExpression({
        mccgatewayBase,
        mailwsBase,
        hmeBase,
        dsid: ctx.dsid,
        targetEmail,
        needFwdList: !slot.selectedForwardTo
      });

      const evalRes = await send('Runtime.evaluate', {
        expression: inboxExpression,
        returnByValue: true,
        awaitPromise: true,
        timeout: 22000
      }, ctx.sessionId, 24000).catch(() => null);

      const v = evalRes?.result?.value;
      if (!v) return { success: false, accountId: slot.accountId, messages: [], error: 'ไม่สามารถอ่านกล่องจดหมาย iCloud Web ได้ (CDP timeout)' };
      if (v.sessionExpired) {
        slot.isLoggedIn = false;
        return { success: false, accountId: slot.accountId, sessionExpired: true, messages: [], error: 'เซสชัน iCloud+ หมดอายุ กรุณาล็อกอินใหม่' };
      }
      if (v.selectedForwardTo) slot.selectedForwardTo = String(v.selectedForwardTo).trim();
      if (Array.isArray(v.forwardToEmails)) slot.forwardToEmails = v.forwardToEmails;
      if (v.selectedForwardTo || Array.isArray(v.forwardToEmails)) slot.forwardToCheckedAt = Date.now();
      const refreshedCookies = (v.ok && isIsolatedICloudSlot(slot))
        ? await harvestSlotCookies(slot, ctx.sessionId).catch(() => undefined)
        : undefined;
      if (Array.isArray(refreshedCookies) && refreshedCookies.length > 0 && typeof icloudSessionCallback === 'function') {
        try {
          icloudSessionCallback({
            accountId: slot.accountId,
            isLoggedIn: true,
            cookies: refreshedCookies
          });
        } catch (_) {}
      }
      return {
        success: Boolean(v.ok),
        accountId: slot.accountId,
        appleId: slot.appleId,
        source: v.source || (mccgatewayBase ? 'mccgateway' : 'mailws'),
        messages: Array.isArray(v.messages) ? v.messages : [],
        selectedForwardTo: String(v.selectedForwardTo || slot.selectedForwardTo || '').trim(),
        forwardToEmails: Array.isArray(v.forwardToEmails) ? v.forwardToEmails : (Array.isArray(slot.forwardToEmails) ? slot.forwardToEmails : []),
        ...(v.error ? { error: String(v.error) } : {})
      };
    }

    if (action === 'web-update-forward-to') {
      const forwardToEmail = String(payload?.forwardToEmail || '').trim();
      if (!forwardToEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(forwardToEmail)) {
        return {
          success: false,
          accountId: slot.accountId,
          error: 'อีเมลปลายทางส่งต่อ (forwardToEmail) ไม่ถูกต้อง'
        };
      }
      const ctx = await ensureICloudLoggedInContext({ accountId: slot.accountId, appleId: appleIdHint, cookies: savedCookies, needHme: true });
      if (!ctx.ok) return ctx.errorRes;
      const hmeBase = String(ctx.hmeBaseUrl || '').trim().replace(/\/+$/, '').replace(/:443$/, '');
      if (!hmeBase || !ctx.dsid) {
        return {
          success: false,
          accountId: slot.accountId,
          error: 'ไม่พบ hmeBaseUrl หรือ dsid ของเซสชัน iCloud+'
        };
      }
      const updateExpr = icloudWebmailHelper.buildUpdateForwardToExpression({
        hmeBase,
        dsid: ctx.dsid,
        forwardToEmail
      });
      const evalRes = await send('Runtime.evaluate', {
        expression: updateExpr,
        returnByValue: true,
        awaitPromise: true,
        timeout: 12000
      }, ctx.sessionId, 14000).catch(() => null);
      const v = evalRes?.result?.value;
      if (!v) {
        return {
          success: false,
          accountId: slot.accountId,
          error: 'เปลี่ยนอีเมลปลายทางส่งต่อ Hide My Email ไม่สำเร็จ (CDP timeout)'
        };
      }
      if (v.status === 401 || v.status === 421) {
        return formatICloudHmeHttpError(slot, v.status, v.error, 'updateForwardTo');
      }
      if (!v.ok) {
        return {
          success: false,
          accountId: slot.accountId,
          status: Number(v.status) || 0,
          error: String(v.error || `เปลี่ยนปลายทางส่งต่อไม่สำเร็จ (HTTP ${v.status || 0})`)
        };
      }
      slot.selectedForwardTo = forwardToEmail;
      slot.forwardToCheckedAt = Date.now();
      if (Array.isArray(slot.forwardToEmails) && !slot.forwardToEmails.some(e => String(e || '').toLowerCase() === forwardToEmail.toLowerCase())) {
        slot.forwardToEmails = slot.forwardToEmails.concat([forwardToEmail]);
      }
      const refreshedCookies = isIsolatedICloudSlot(slot)
        ? await harvestSlotCookies(slot, ctx.sessionId).catch(() => undefined)
        : undefined;
      if (typeof icloudSessionCallback === 'function') {
        try {
          icloudSessionCallback({
            accountId: slot.accountId,
            isLoggedIn: true,
            appleId: slot.appleId,
            userText: slot.userText,
            dsid: slot.dsid,
            hmeBaseUrl: slot.hmeBaseUrl,
            mailwsUrl: slot.mailwsUrl,
            mccgatewayUrl: slot.mccgatewayUrl,
            selectedForwardTo: slot.selectedForwardTo,
            forwardToEmails: slot.forwardToEmails,
            hasICloudQualifyingDevice: slot.hasICloudQualifyingDevice,
            isWebOnly: Boolean(slot.isWebOnly),
            hasMail: Boolean(slot.mailwsUrl || slot.mccgatewayUrl),
            hmeEligible: Boolean(slot.hmeEligible),
            accountIssue: slot.accountIssue,
            issueMessage: slot.issueMessage,
            ...(Array.isArray(refreshedCookies) && refreshedCookies.length > 0 ? { cookies: refreshedCookies } : {})
          });
        } catch (_) {}
      }
      return {
        success: true,
        accountId: slot.accountId,
        appleId: slot.appleId,
        selectedForwardTo: slot.selectedForwardTo,
        forwardToEmails: Array.isArray(slot.forwardToEmails) ? slot.forwardToEmails : []
      };
    }

    throw new Error(`Unknown icloudWebAction: ${action}`);
  }
  // ====================== END ICLOUD+ WEB HIDE MY EMAIL AUTOMATION ======================

  async function flushAllClientStorage(timeoutMs = 2500) {
    const activeClients = Array.from(clients.values()).filter(c => c && c.sessionId);
    if (activeClients.length === 0) return { flushed: 0 };
    const work = Promise.allSettled(activeClients.map(c => syncClientStorage(c, true)));
    await Promise.race([
      work,
      new Promise(resolve => setTimeout(resolve, Math.max(400, Number(timeoutMs) || 2500)))
    ]);
    return { flushed: activeClients.length };
  }

  async function refreshProfileInitScript(profileId) {
    try {
      if (!profileId || stoppedProfiles.has(profileId)) return { ok: false, reason: 'not_open' };
      const c = clients.get(profileId);
      if (!c || !c.sessionId) return { ok: false, reason: 'not_open' };
      const prev = c.refreshInitScriptPromise || Promise.resolve();
      const run = prev.catch(() => {}).then(async () => {
        const live = clients.get(profileId);
        if (!live || live !== c || !live.sessionId || stoppedProfiles.has(profileId)) {
          return { ok: false, reason: 'not_open' };
        }
        live.lastSessionHooksAt = Date.now();
        await ensureSessionHooks(live.sessionId, profileId, live);
        return { ok: true, initScriptId: live.initScriptId || null };
      });
      c.refreshInitScriptPromise = run;
      try {
        return await run;
      } finally {
        if (c.refreshInitScriptPromise === run) c.refreshInitScriptPromise = null;
      }
    } catch (e) {
      return { ok: false, error: e?.message || String(e) };
    }
  }

  async function ensureProfileInjected(profileId) {
    const c = clients.get(profileId);
    if (!c || stoppedProfiles.has(profileId)) return { ok: false, reason: 'not_open' };
    let h = await health(c, 5000).catch(() => null);
    if (h && h.version && h.liveHook && (h.hud || isRealSession)) {
      classify(c, h);
      return { ok: true, alreadyReady: true, version: h.version };
    }
    if (c.retryTimer) {
      clearTimeout(c.retryTimer);
      c.retryTimer = null;
    }
    c.attempts = 0;
    c.lastGoodState = null;
    c.lastGoodStateAt = 0;
    await injectBot(c).catch(() => {});
    h = await health(c, 5000).catch(() => null);
    if (h && h.version && h.liveHook && (h.hud || isRealSession)) {
      classify(c, h);
      return { ok: true, version: h.version };
    }
    return { ok: false, version: h?.version || null };
  }

  // 🖱️ CLOUDFLARE TURNSTILE AUTO-CLICKER — v2.3.148
  // bot.js (installCfTrustedClickRequester) measures the Cloudflare iframe rect when the human-
  // verify modal is up and publishes it to `window.__ncRequestCfTrustedClick`. We poll it every
  // 2.2s via CDP Runtime.evaluate, and when a fresh request exists, dispatch a REAL trusted
  // Input.dispatchMouseEvent at the checkbox position inside the widget. Cloudflare's widget
  // sandbox sees `isTrusted: true` and auto-verifies as if a human clicked.
  //
  // Why this works where JS-side `pool-harvest` fails: Cloudflare's widget on medium/high-risk
  // IPs requires a real human click and ignores page-origin synthetic events. CDP mouse events
  // arrive at the browser compositor BEFORE any page JS and are marked trusted, so the widget
  // sandbox accepts them.
  // v2.3.152: Locate the widget from the CDP side with `DOM.performSearch`, which searches the
  // real engine-level DOM — it pierces CLOSED shadow roots and nested iframes that page-context
  // JavaScript can never reach. Page-side detection (bot.js) kept failing because the game hides
  // the Turnstile widget inside a closed shadow root: querySelector returned nothing even though
  // the checkbox was plainly visible.
  // `DOM.getBoxModel` returns quads already normalized to the MAIN FRAME viewport in CSS pixels,
  // which is exactly the coordinate space `Input.dispatchMouseEvent` expects — no manual iframe
  // offset math needed.
  const CF_WIDGET_QUERIES = [
    'iframe[src*="challenges.cloudflare.com"]',
    'iframe[src*="turnstile"]',
    '.cf-turnstile',
    '[data-sitekey]'
  ];

  // The ดำเนินการต่อ button got reach verification in v2.3.296, after CDP clicks were proven to
  // land outside a 500x151 viewport while still reporting success. The checkbox tick never got the
  // same treatment, so it has been firing blind ever since: compute a point from the widget box,
  // click it, count it as done. On the small windows users actually run, the widget can sit below
  // the fold and every one of those clicks hits nothing while the counter climbs to its limit.
  // Check the point really lands on the challenge before spending a click on it.
  function buildTickReachJs(x, y) {
    return `(function(){
      var x = ${Math.round(x)}, y = ${Math.round(y)};
      try {
        var _hud = document.getElementById('nightcamp-hud');
        if (_hud && Number(window.getComputedStyle(_hud).zIndex) >= 1000000000) _hud.style.zIndex = '99999000';
        var _zrb = document.getElementById('pm-zero-render-banner');
        if (_zrb && Number(window.getComputedStyle(_zrb).zIndex) >= 1000000000) _zrb.style.zIndex = '99999005';
      } catch (_) {}
      var vw = window.innerWidth, vh = window.innerHeight;
      var inView = (x >= 0 && y >= 0 && x < vw && y < vh);
      var hit = inView ? document.elementFromPoint(x, y) : null;
      var src = (hit && hit.tagName === 'IFRAME') ? String(hit.src || '') : '';
      var onWidget = !!(hit && (src.indexOf('challenges.cloudflare.com') !== -1
        || (hit.closest && hit.closest('.ncc-slot, .ncc-widget'))));
      var scrolled = false, rect = null;
      if (!onWidget) {
        var w = document.querySelector('body > .ncc-root .ncc-slot, body > .ncc-root .ncc-widget, .ncc-slot, .ncc-widget');
        if (w) {
          try { w.scrollIntoView({ block: 'center', inline: 'center' }); scrolled = true; } catch (_) {}
          var targetEl = w;
          if (w.children && w.children.length) {
            for (var ci = 0; ci < w.children.length; ci++) {
              var cr = w.children[ci].getBoundingClientRect();
              if (cr && cr.width >= 40 && cr.height >= 25) { targetEl = w.children[ci]; break; }
            }
          }
          var r = targetEl.getBoundingClientRect();
          rect = { x: r.left, y: r.top, width: r.width, height: r.height };
        }
      }
      return { inView: inView, tag: hit ? hit.tagName : null, onWidget: onWidget,
               scrolled: scrolled, rect: rect, vw: vw, vh: vh };
    })()`;
  }
  const tickUnreachableLoggedAt = new Map();

  async function cdpFindTurnstileBox(sessionId) {
    try {
      await send('DOM.enable', {}, sessionId, 3000).catch(() => {});
      // performSearch needs the node map populated; a shallow getDocument is enough and cheap.
      await send('DOM.getDocument', { depth: 1 }, sessionId, 4000).catch(() => null);
      for (const query of CF_WIDGET_QUERIES) {
        const search = await send('DOM.performSearch', {
          query,
          includeUserAgentShadowDOM: true
        }, sessionId, 4000).catch(() => null);
        if (!search || !search.searchId) continue;
        const count = Number(search.resultCount) || 0;
        if (count < 1) {
          send('DOM.discardSearchResults', { searchId: search.searchId }, sessionId, 2000).catch(() => {});
          continue;
        }
        const res = await send('DOM.getSearchResults', {
          searchId: search.searchId,
          fromIndex: 0,
          toIndex: Math.min(count, 8)
        }, sessionId, 4000).catch(() => null);
        send('DOM.discardSearchResults', { searchId: search.searchId }, sessionId, 2000).catch(() => {});
        for (const nodeId of (res && res.nodeIds) || []) {
          const box = await send('DOM.getBoxModel', { nodeId }, sessionId, 3000).catch(() => null);
          const quad = box && box.model && box.model.content;
          if (!Array.isArray(quad) || quad.length < 8) continue;
          const xs = [quad[0], quad[2], quad[4], quad[6]];
          const ys = [quad[1], quad[3], quad[5], quad[7]];
          const left = Math.min.apply(null, xs);
          const right = Math.max.apply(null, xs);
          const top = Math.min.apply(null, ys);
          const bottom = Math.max.apply(null, ys);
          const w = right - left;
          const h = bottom - top;
          if (w < 40 || h < 25) continue;
          return { x: left, y: top, width: w, height: h, query };
        }
      }
    } catch (_) {}
    return null;
  }

  function hasOpenPort(port) {
    const c = findClientByPort(port);
    return Boolean(c && c.sessionId && !stoppedProfiles.has(c.profileId));
  }
  function isDeepMinimizeActive() {
    return Boolean(deepMinimizeActive);
  }
  function getClientWindowMeta(profileId) {
    const c = clients.get(profileId);
    if (!c || stoppedProfiles.has(profileId)) return null;
    return {
      profileId: c.profileId,
      deepMinimized: Boolean(c.deepMinimized),
      osWindowState: c.osWindowState || 'normal',
      lastNonMinimizedState: c.lastNonMinimizedState || 'normal',
      userWokeAt: Number(c.userWokeAt) || 0,
      windowId: c.windowId ?? null
    };
  }
  function getDeepMinimizeState(enrichedProfiles) {
    const liveByPid = new Map();
    const liveByPort = new Map();
    if (Array.isArray(enrichedProfiles)) {
      for (const p of enrichedProfiles) {
        if (!p) continue;
        if (p.id) liveByPid.set(p.id, p);
        if (p.debugPort) liveByPort.set(Number(p.debugPort), p);
      }
    }
    let openCount = 0;
    let minimizedCount = 0;
    let wokeCount = 0;
    for (const c of clients.values()) {
      if (!c || stoppedProfiles.has(c.profileId)) continue;
      openCount++;
      const prof = liveByPid.get(c.profileId) || (c.port ? liveByPort.get(Number(c.port)) : null);
      const liveSt = (prof && prof.liveState && typeof prof.liveState === 'object') ? prof.liveState : prof;
      const st = (liveSt && (typeof liveSt.deepMinimized === 'boolean' || typeof liveSt.docHidden === 'boolean'))
        ? liveSt
        : c.lastGoodState;
      let isMin;
      if (st && st.docHidden === false) {
        isMin = false;
      } else if (st && typeof st.deepMinimized === 'boolean') {
        isMin = st.deepMinimized;
      } else {
        isMin = Boolean(c.deepMinimized || c.osWindowState === 'minimized');
      }
      if (isMin) minimizedCount++;
      else wokeCount++;
    }
    if (openCount > 0 && minimizedCount === 0 && deepMinimizeActive) {
      deepMinimizeActive = false;
      deepMinimizeSince = 0;
      scheduleRendererProcessPriority(false, 0);
    }
    const active = Boolean(deepMinimizeActive || (openCount > 0 && minimizedCount >= Math.ceil(openCount * 0.5)));
    return {
      active,
      minimizedCount,
      openCount,
      wokeCount,
      since: deepMinimizeSince || 0
    };
  }

  // One probe answers both questions while the verify modal is up: does the checkbox still need a
  // tick, and is the widget-load error showing with its own "ลองใหม่" button to press. It reads the
  // modal straight from the DOM rather than a bot-side global, so it also works on older payloads.
  // The modal is a top-level `body > .ncc-root`, so getBoundingClientRect() is already in main-frame
  // viewport CSS pixels — the same frame Input.dispatchMouseEvent expects.
  const CF_MODAL_PROBE_JS = `(() => {
    try {
      var root = document.querySelector('body > .ncc-root');
      if (!root) return null;
      try {
        var _hud = document.getElementById('nightcamp-hud');
        if (_hud && Number(window.getComputedStyle(_hud).zIndex) >= 1000000000) _hud.style.zIndex = '99999000';
        var _zrb = document.getElementById('pm-zero-render-banner');
        if (_zrb && Number(window.getComputedStyle(_zrb).zIndex) >= 1000000000) _zrb.style.zIndex = '99999005';
      } catch (_) {}
      var fed = false;
      var ins = document.querySelectorAll('input[name="cf-turnstile-response"]');
      for (var i = 0; i < ins.length; i++) { var v = ins[i].value; if (v && v.length > 40) { fed = true; break; } }
      var out = { needsTick: !fed, retry: null, continueBtn: null, widget: null };
      // Cloudflare's checkbox and the modal's "โหลดตัวตรวจบอทไม่ได้" line can be on screen AT THE
      // SAME TIME: the error is left over from an earlier failed load while the widget has since
      // rendered perfectly well. Everything downstream used to treat the error text as proof that
      // no checkbox existed, so a visible, tickable checkbox was never touched by anyone. Report
      // the widget on its own so the error text can no longer hide it.
      var ifs = document.querySelectorAll('iframe');
      for (var k = 0; k < ifs.length; k++) {
        if (String(ifs[k].src || '').indexOf('challenges.cloudflare.com') === -1) continue;
        var rr = ifs[k].getBoundingClientRect();
        if (!rr || rr.width < 40 || rr.height < 25) continue;
        out.widget = { x: rr.left, y: rr.top, width: rr.width, height: rr.height };
        break;
      }
      if (!out.widget) {
        var slot = root.querySelector('.ncc-slot, .ncc-widget');
        if (slot && slot.children && slot.children.length) {
          for (var sk = 0; sk < slot.children.length; sk++) {
            var ch = slot.children[sk];
            if (!ch || ch.tagName === 'BUTTON') continue;
            var cs = window.getComputedStyle(ch);
            if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0)) continue;
            var sr = ch.getBoundingClientRect();
            if (!sr || sr.width < 40 || sr.height < 25) continue;
            out.widget = { x: sr.left, y: sr.top, width: sr.width, height: sr.height };
            break;
          }
        }
      }
      var errEl = root.querySelector('.ncc-err');
      var errText = String((errEl ? errEl.textContent : '') || '');
      // Fall back to the whole modal's text so a renamed error element can never silently kill retry.
      if (errText.indexOf('โหลดตัวตรวจบอทไม่ได้') === -1) errText = String(root.textContent || '');
      if (errText.indexOf('โหลดตัวตรวจบอทไม่ได้') === -1) {
        try { window.__ncVerifyProbe = { at: Date.now(), fed: fed, err: false, retry: false, widget: Boolean(out.widget) }; } catch (_) {}
        return out;
      }
      var nodes = root.querySelectorAll('button, [role="button"], a');
      for (var j = 0; j < nodes.length; j++) {
        var el = nodes[j];
        if (el.disabled) continue;
        var t = String(el.textContent || '').replace(/\\s+/g, '');
        var r = el.getBoundingClientRect();
        if (!r || r.width < 20 || r.height < 12) continue;
        var st = window.getComputedStyle(el);
        if (!st || st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) continue;
        if (!out.retry && t.indexOf('ลองใหม่') !== -1) {
          out.retry = { x: r.left, y: r.top, width: r.width, height: r.height };
        } else if (!out.continueBtn && t.indexOf('ดำเนินการต่อ') !== -1) {
          out.continueBtn = { x: r.left, y: r.top, width: r.width, height: r.height };
        }
      }
      try { window.__ncVerifyProbe = { at: Date.now(), fed: fed, err: true, retry: Boolean(out.retry), continueBtn: Boolean(out.continueBtn), buttons: nodes.length }; } catch (_) {}
      return out;
    } catch (_) { return null; }
  })()`;

  // A folded (OS-minimized) window still accepts trusted CDP clicks — that was verified directly —
  // but it reports document.hasFocus() === false, and the verify widget can stall on an unfocused
  // page. Focus emulation makes the renderer behave as focused WITHOUT restoring the window, so a
  // folded screen stays folded and nothing pops up in front of the user.
  async function setCaptchaFocusEmulation(c, on) {
    if (!c || !c.sessionId) return;
    if (Boolean(c.__captchaFocusEmulated) === Boolean(on)) return;
    const ok = await send('Emulation.setFocusEmulationEnabled', { enabled: Boolean(on) }, c.sessionId, 2500)
      .then(() => true).catch(() => false);
    if (ok) c.__captchaFocusEmulated = Boolean(on);
  }

  const turnstileClickState = new Map(); // profileId -> { lastClickAt, clickCount, windowStartedAt }
  let turnstileCheckInFlight = false;

  // ─── Captcha-escape auto-switch ──────────────────────────────────────────
  // When Cloudflare Turnstile refuses to load more than once in a row, the mobile
  // proxy IP is almost certainly on CF's pile. Rather than retry forever (which
  // always fails because the IP never clears), temporarily move the profile into
  // the home-IP ring, let the widget pass from there, then put the profile back
  // exactly where it came from. One-at-a-time so we never overwhelm the home IP.
  const CAPTCHA_ESCAPE_RETRY_THRESHOLD = 2;
  const CAPTCHA_ESCAPE_HOME_RING_ID = 'cig_82249b8d';
  const CAPTCHA_ESCAPE_SLOT_IDS = ['cdg_a36f9542', 'cdg_25ff6fef'];
  const CAPTCHA_ESCAPE_WAIT_PASS_MS = 120000;
  const CAPTCHA_SPLIT_TUNNEL_WAIT_MS = 35000;
  const CAPTCHA_ESCAPE_SETTLE_MS = 2500;
  const CAPTCHA_ESCAPE_POST_PASS_SETTLE_MS = 20000;
  // The global queue is what protects the home IP: one escape at a time with an 8s gap between
  // starts, so no burst can leave this address however short a single profile's cooldown is. The
  // per-profile wait on top of that only decides how long a dead screen sits there, and at
  // 120s doubling to a 15 minute cap it was deciding it very badly — a screen measured 8 minutes of
  // nothing within ten minutes of a manager restart. Start at a minute and cap at five.
  const CAPTCHA_ESCAPE_COOLDOWN_MS = 60000;
  const CAPTCHA_ESCAPE_COOLDOWN_CAP_MS = 5 * 60 * 1000;
  const captchaEscapeQueue = [];
  const captchaEscapePending = new Set();
  const captchaEscapeCooldown = new Map();
  const captchaEscapePendingAt = new Map();
  // A leaked escapeRequested flag strands a profile forever: the retry ladder skips it
  // (`if (state.escapeRequested) continue`) AND the phase-stuck trigger skips it, so nothing is left
  // to click ลองใหม่ or queue another escape, and only a manager restart clears it. Two leak paths
  // have been fixed already; rather than chase a third, make the flag self-expiring. A full escape
  // run is at most ~2.5s settle + 120s wait + 20s post-pass settle ~= 145s, so a flag older than
  // this TTL is a leak, never work still in progress.
  const CAPTCHA_ESCAPE_FLAG_TTL_MS = 4 * 60 * 1000;
  // The escape worker is single-threaded: one wedged run holds its ring slot AND blocks every queued
  // profile behind it. Observed live — จอ 23 and จอ 47 held both usable slots for over an hour while
  // จอ 22 spun on the "no free slot" path, so nothing recovered at all. A run is bounded by
  // SETTLE + WAIT_PASS + POST_PASS (~145s), so anything past this budget is wedged, not working.
  const CAPTCHA_ESCAPE_RUN_TIMEOUT_MS = 200000;
  // A screen sitting at login/register can clear the captcha and still be nowhere near in_game — it
  // has yet to submit the form. Waiting for in_game there means holding the home IP for the whole
  // 120s window, and the actual sign-up then goes out from the home IP, which the game rate-limits.
  // So once the modal is gone we give the token submit a moment to finish and hand the IP straight
  // back; only a profile that truly reached in_game gets the longer post-pass settle.
  const CAPTCHA_ESCAPE_VERIFIED_SETTLE_MS = 2500;
  // The two slot ids above are this machine's; every other install has none, so the ring was unusable
  // anywhere else. Find the slots instead: any device group with no profiles inside any ip group
  // flagged useHomeIp. The hardcoded pair is tried first so behaviour here does not change, and a
  // group the user permanently parked a screen in is never a candidate because it is not empty.
  // Picking a slot and writing the assignment are separate awaits, so two escapes running together
  // would both see the same empty device group and both claim it. Reserve the id in memory the
  // moment it is chosen and keep it out of later searches until the profile is restored.
  const captchaEscapeReservedSlots = new Set();
  function listHomeEscapeSlots(cfg) {
    const out = [];
    for (const ig of (cfg.ipGroups || [])) {
      if (!ig.useHomeIp) continue;
      for (const dg of (ig.deviceGroups || [])) {
        if ((dg.profileIds || []).length) continue;
        if (captchaEscapeReservedSlots.has(dg.id)) continue;
        out.push({ ipGroupId: ig.id, deviceGroupId: dg.id, preferred: CAPTCHA_ESCAPE_SLOT_IDS.includes(dg.id) });
      }
    }
    out.sort((a, b) => (b.preferred ? 1 : 0) - (a.preferred ? 1 : 0));
    return out;
  }

  // Who we moved into a home slot, and where they came from. On disk because a manager restart used
  // to lose this entirely: the profile stayed parked on the home IP with nothing left that knew to
  // bring it back, and its original group was forgotten so it was dumped into the auto pool.
  const captchaEscapeHoldFile = (sessionsDir && sessionsDir !== 'fake')
    ? path.join(sessionsDir, '_captcha_escape_holds.json') : null;
  function loadEscapeHolds() {
    if (!captchaEscapeHoldFile) return {};
    try { return JSON.parse(fs.readFileSync(captchaEscapeHoldFile, 'utf8')) || {}; } catch (_) { return {}; }
  }
  function saveEscapeHolds(holds) {
    if (!captchaEscapeHoldFile) return;
    try { fs.writeFileSync(captchaEscapeHoldFile, JSON.stringify(holds, null, 2)); } catch (_) {}
  }
  // The whole IP swap needs one ip group flagged useHomeIp. That flag just means "go direct, no
  // proxy" — it costs nothing and needs no external resource — but it only exists if somebody made
  // the group by hand. The dev machine had one; no user install did, so for every user the escape
  // found no ring, fell back to clicking in place, and clicking never passes on an address
  // Cloudflare has already refused. Create it on demand so the feature works everywhere.
  let ensuringHomeRing = null;
  async function ensureHomeEscapeRing() {
    const have = (loadCustomIpDeviceConfig(true).ipGroups || []).some(ig => ig.useHomeIp);
    if (have) return true;
    if (ensuringHomeRing) return ensuringHomeRing;
    ensuringHomeRing = (async () => {
      try {
        console.log('[captcha-escape] no home-IP ring on this installation — creating one for captcha verification');
        await mutateCustomIpDevices({
          action: 'add_ip_group',
          useHomeIp: true,
          name: 'วง IP บ้าน (ยืนยันอัตโนมัติ)',
          deviceGroupCount: 2,
        });
        return (loadCustomIpDeviceConfig(true).ipGroups || []).some(ig => ig.useHomeIp);
      } catch (e) {
        console.log('[captcha-escape] could not create a home-IP ring:', e && e.message);
        return false;
      } finally {
        ensuringHomeRing = null;
      }
    })();
    return ensuringHomeRing;
  }

  function recordEscapeHold(profileId, slot, prior) {
    const h = loadEscapeHolds();
    h[profileId] = { slot, prior: prior || null, at: Date.now() };
    saveEscapeHolds(h);
  }
  // Single way back out of a slot: put the profile in the group it came from (or the auto pool if it
  // had none), re-apply its proxy, and forget the hold. Used by the normal end of an escape, by the
  // run-timeout path and by the orphan sweeper, so none of them can leave a profile stranded.
  async function restoreProfileFromEscape(profileId, prior) {
    if (prior && prior.ipGroupId && prior.deviceGroupId) {
      await mutateCustomIpDevices({
        action: 'assign_profiles',
        ipGroupId: prior.ipGroupId,
        deviceGroupId: prior.deviceGroupId,
        profileIds: [profileId],
      }).catch(() => {});
    } else {
      await mutateCustomIpDevices({ action: 'remove_profile', profileIds: [profileId] }).catch(() => {});
    }
    await applyProxyModeToOpenWindows({ onlyProfileIds: [profileId] }).catch(() => {});
    const held = loadEscapeHolds()[profileId];
    if (held && held.slot && held.slot.deviceGroupId) captchaEscapeReservedSlots.delete(held.slot.deviceGroupId);
    clearEscapeHold(profileId);
  }

  function clearEscapeHold(profileId) {
    const h = loadEscapeHolds();
    if (!(profileId in h)) return;
    delete h[profileId];
    saveEscapeHolds(h);
  }
  const captchaEscapeActive = new Set();
  // v2.3.308 ran one escape per free slot, on the reasoning that four empty slots meant four lanes.
  // That was wrong: useHomeIp means "go direct", so EVERY slot in EVERY home ring leaves through the
  // one home connection. The slots differ by device fingerprint, not by address. Running four at
  // once just fired four Turnstile challenges at Cloudflare from a single IP simultaneously, which
  // is the shape of abuse it is built to refuse — users started seeing "การตรวจสอบล้มเหลว" and
  // profiles flapping in and out of the ring. Effective parallelism for one IP is one.
  const CAPTCHA_ESCAPE_MAX_PARALLEL = 1;
  // Space consecutive verifications out as well, so a queue of screens does not become a burst from
  // that single address the moment each one finishes.
  const CAPTCHA_ESCAPE_HOME_GAP_MS = 8000;
  let lastEscapeStartedAt = 0;
  // Frees a profile from the escape ring regardless of how its run ended. Without this a wedged or
  // timed-out run leaves the profile parked in a slot forever and the ring silently loses capacity.
  async function evictFromEscapeRing(profileId, reason) {
    try {
      const cfg = loadCustomIpDeviceConfig();
      const ring = (cfg.ipGroups || []).find(ig => ig.id === CAPTCHA_ESCAPE_HOME_RING_ID);
      if (!ring) return false;
      const held = (ring.deviceGroups || []).some(dg =>
        CAPTCHA_ESCAPE_SLOT_IDS.includes(dg.id) && (dg.profileIds || []).includes(profileId));
      if (!held) return false;
      console.log('[captcha-escape] evicting', profileId, 'from escape slot —', reason);
      await mutateCustomIpDevices({ action: 'remove_profile', profileIds: [profileId] }).catch(() => {});
      await applyProxyModeToOpenWindows({ onlyProfileIds: [profileId] }).catch(() => {});
      return true;
    } catch (e) {
      console.log('[captcha-escape] evict failed for', profileId, e && e.message);
      return false;
    }
  }
  // A deep-minimized window keeps a short viewport (observed 500x151) while the captcha modal lays
  // out ~253px tall, so .ncc-err and all three buttons sit BELOW innerHeight. A CDP click at the
  // button's own coordinates then hit-tests to null — document.elementFromPoint returns nothing —
  // and the click is silently lost, yet cdpMouseClick still returns true. Three profiles sat on the
  // modal for 160/377/106 minutes while the log claimed every click succeeded.
  // After the CDP attempt we check whether the point really reaches the button; when it cannot, we
  // click it in the page so the game's own handler still runs.
  const CAPTCHA_CONTINUE_REACH_JS = `(function(){
    var r = document.querySelector('body > .ncc-root');
    if (!r) return { noModal: true };
    try {
      var _hud = document.getElementById('nightcamp-hud');
      if (_hud && Number(window.getComputedStyle(_hud).zIndex) >= 1000000000) _hud.style.zIndex = '99999000';
      var _zrb = document.getElementById('pm-zero-render-banner');
      if (_zrb && Number(window.getComputedStyle(_zrb).zIndex) >= 1000000000) _zrb.style.zIndex = '99999005';
    } catch (_) {}
    var btn = r.querySelector('.ncc-go');
    if (!btn) {
      var bs = r.querySelectorAll('button');
      for (var i = 0; i < bs.length; i++) {
        if (String(bs[i].textContent || '').indexOf('\u0e14\u0e33\u0e40\u0e19\u0e34\u0e19\u0e01\u0e32\u0e23\u0e15\u0e48\u0e2d') >= 0) btn = bs[i];
      }
    }
    if (!btn) return { noButton: true };
    var b = btn.getBoundingClientRect();
    var cx = Math.round(b.x + b.width / 2), cy = Math.round(b.y + b.height / 2);
    var inView = (cx >= 0 && cy >= 0 && cx < window.innerWidth && cy < window.innerHeight);
    var hit = inView ? document.elementFromPoint(cx, cy) : null;
    if (hit && (hit === btn || btn.contains(hit) || btn.contains(hit.parentNode))) {
      return { reachable: true, vw: window.innerWidth, vh: window.innerHeight, y: Math.round(b.y) };
    }
    btn.click();
    return { reachable: false, clickedInPage: true, vw: window.innerWidth, vh: window.innerHeight, y: Math.round(b.y) };
  })()`;
  function clearStaleEscapeFlag(profileId, state) {
    if (!state || !state.escapeRequested) return state;
    const at = Number(state.escapeRequestedAt) || 0;
    if (at && Date.now() - at <= CAPTCHA_ESCAPE_FLAG_TTL_MS) return state;
    console.log('[captcha-escape] stale escapeRequested on', profileId,
      at ? Math.round((Date.now() - at) / 1000) + 's old' : '(no timestamp)', '— clearing so recovery can run again');
    state.escapeRequested = false;
    state.escapeRequestedAt = 0;
    turnstileClickState.set(profileId, state);
    captchaEscapePending.delete(profileId);
    captchaEscapePendingAt.delete(profileId);
    return state;
  }
  function isEscapePendingFresh(profileId) {
    if (!captchaEscapePending.has(profileId)) return false;
    const at = captchaEscapePendingAt.get(profileId) || 0;
    if (at && Date.now() - at > CAPTCHA_ESCAPE_FLAG_TTL_MS) {
      console.log('[captcha-escape] stale pending on', profileId, '— clearing');
      captchaEscapePending.delete(profileId);
      captchaEscapePendingAt.delete(profileId);
      return false;
    }
    return true;
  }
  let captchaEscapeWorking = false;
  // When a profile stays on a pre-game screen for this long without ever reaching in_game, the session
  // is stuck: queue the home-IP escape. Per-phase thresholds — captcha_required is short (3 min)
  // because the retry-ladder escape only fires when the CF modal shows its "โหลดตัวตรวจบอทไม่ได้"
  // error text, but a CF widget that just hangs on load never reaches that error state and would
  // otherwise sit forever. Login/register/char_select use 10 min because auto-login / signup normally
  // take tens of seconds, so 10 min is a safe "clearly stuck" line.
  // The stuck clock used to be keyed on the exact phase name, so any change to that name started
  // the count again from zero. A screen caught in the signup retry loop therefore never aged: จอ 45
  // was measured cycling register -> login_auth_error -> register every 5-35 seconds, and
  // login_auth_error was not in the table at all, so neither leg ever reached its threshold. It sat
  // there all night with nothing coming to help it.
  //
  // Count "not in the game" on ONE clock instead. Phase changes no longer reset anything; only
  // genuinely reaching the game does, or entering a state where waiting IS the system working:
  // the two deliberate queues, the post-trade hold, and a ban (which no IP change can fix).
  const ESCAPE_EXEMPT_PHASES = new Set([
    'in_game',
    'login_queue',
    'register_queue',
    'post_trade_lobby_hold',
    'account_banned',
  ]);
  const OUTSIDE_GAME_ESCAPE_MS = 10 * 60 * 1000;
  const OUTSIDE_GAME_CAPTCHA_ESCAPE_MS = 3 * 60 * 1000;
  const outsideGameSince = new Map(); // profileId -> { since, phases, sawModal }
  const captchaSeenAt = new Map(); // profileId -> when a challenge was first seen on screen
  // Reaching for the home IP used to need either two failed ลองใหม่ clicks or a 3-10 minute phase
  // timer. When the proxy IP is one Cloudflare has flagged, none of those attempts can pass, so the
  // whole wait is dead time the user watches. Go for the home IP as soon as a challenge is actually
  // on screen. The grace is only there so a challenge that solves itself in a couple of seconds does
  // not take a slot; every hold is released the moment verification completes.
  const CAPTCHA_EARLY_ESCAPE_GRACE_MS = 6000;
  const clickHeldForEscapeLoggedAt = new Map();

  // Is this profile assigned to a ring that leaves through this machine's own connection? The
  // config is cached, so this is cheap enough for the 2.2s ladder.
  function isProfileOnHomeRing(profileId) {
    try {
      const cfg = loadCustomIpDeviceConfig();
      for (const ig of cfg.ipGroups || []) {
        if (!ig.useHomeIp) continue;
        for (const dg of ig.deviceGroups || []) {
          if ((dg.profileIds || []).includes(profileId)) return true;
        }
      }
    } catch (_) {}
    return false;
  }

  function enqueueCaptchaEscape(profileId) {
    if (!profileId) return;
    if (isEscapePendingFresh(profileId)) return;
    if ((captchaEscapeCooldown.get(profileId) || 0) > Date.now()) return;
    captchaEscapePending.add(profileId);
    captchaEscapePendingAt.set(profileId, Date.now());
    captchaEscapeQueue.push(profileId);
    console.log('[captcha-escape] queued', profileId, 'queue depth', captchaEscapeQueue.length);
    processCaptchaEscapeQueue().catch(err => console.log('[captcha-escape] worker error', err?.message || err));
  }

  // A manager restart wipes every in-memory escape map, but the ring config on disk still lists
  // whatever profiles were parked in escape slots at the time. Nothing then knows those profiles are
  // there, so the slots stay occupied for good and the ring quietly loses all of its capacity: both
  // usable slots were held by จอ 23 and จอ 47 for over an hour while จอ 22 sat on the modal for 184
  // minutes, never getting a slot. Sweep out anyone holding a slot who is not the running escape.
  let lastEscapeSlotSweepAt = 0;
  const CAPTCHA_ESCAPE_SLOT_SWEEP_MS = 60000;
  async function sweepOrphanedEscapeSlots() {
    if (Date.now() - lastEscapeSlotSweepAt < CAPTCHA_ESCAPE_SLOT_SWEEP_MS) return;
    lastEscapeSlotSweepAt = Date.now();
    try {
      const holds = loadEscapeHolds();
      const pids = Object.keys(holds);
      if (!pids.length) return;
      loadCustomIpDeviceConfig(true);
      for (const pid of pids) {
        if (captchaEscapeActive.has(pid)) continue;
        // Only ever touch profiles THIS code parked in a slot. Scanning the ring and evicting every
        // occupant would throw out a screen the user permanently assigned to a home-IP group.
        const h = holds[pid];
        console.log('[captcha-escape] orphaned hold on', pid, '— returning it to',
          h && h.prior ? h.prior.deviceGroupId : 'the auto pool');
        await restoreProfileFromEscape(pid, h && h.prior).catch(() => {});
      }
    } catch (e) {
      console.log('[captcha-escape] slot sweep failed:', e && e.message);
    }
  }

  async function processCaptchaEscapeQueue() {
    if (captchaEscapeWorking) return;
    await sweepOrphanedEscapeSlots().catch(() => {});
    if (!captchaEscapeQueue.length) return;
    captchaEscapeWorking = true;
    try {
      const running = new Map();
      const startOne = (pid) => {
        captchaEscapePending.delete(pid);
        captchaEscapePendingAt.delete(pid);
        captchaEscapeActive.add(pid);
        const task = (async () => {
          let timedOut = false;
          await Promise.race([
            runCaptchaEscapeOnce(pid).catch(err => console.log('[captcha-escape]', pid, 'failed:', err?.message || err)),
            new Promise(r => setTimeout(() => { timedOut = true; r(); }, CAPTCHA_ESCAPE_RUN_TIMEOUT_MS)),
          ]);
          if (timedOut) {
            console.log('[captcha-escape] run for', pid, 'exceeded', CAPTCHA_ESCAPE_RUN_TIMEOUT_MS, 'ms — abandoning so the slot and queue are not held');
            await screenProxy?.setDirectChallengeProfile?.(pid, false, { resetChallengeSockets: true }).catch(() => {});
            const h = loadEscapeHolds()[pid];
            if (h) {
              await restoreProfileFromEscape(pid, h && h.prior).catch(() => {});
            }
            releaseCaptchaEscapeState(pid);
          }
        })().finally(() => {
          captchaEscapeActive.delete(pid);
          running.delete(pid);
        });
        running.set(pid, task);
      };
      while (captchaEscapeQueue.length || running.size) {
        // Recount free slots each pass: a finishing escape hands one back, and the ring can be
        // edited while we work. Always allow at least one so a full ring still makes progress.
        const free = listHomeEscapeSlots(loadCustomIpDeviceConfig(true)).length;
        const limit = Math.max(1, Math.min(free || 1, CAPTCHA_ESCAPE_MAX_PARALLEL));
        while (captchaEscapeQueue.length && running.size < limit) {
          const sinceLast = Date.now() - lastEscapeStartedAt;
          if (lastEscapeStartedAt && sinceLast < CAPTCHA_ESCAPE_HOME_GAP_MS) {
            await new Promise(r => setTimeout(r, CAPTCHA_ESCAPE_HOME_GAP_MS - sinceLast));
          }
          lastEscapeStartedAt = Date.now();
          startOne(captchaEscapeQueue.shift());
        }
        if (!running.size) break;
        await Promise.race(running.values());
      }
    } finally {
      captchaEscapeWorking = false;
    }
  }

  // Every exit from runCaptchaEscapeOnce MUST clear escapeRequested. Both escape triggers below skip
  // a profile whose flag is still set (`if (state.escapeRequested) continue`), so an exit that leaves
  // it true strands that profile forever: the retry ladder stops clicking ลองใหม่ AND the phase-stuck
  // timer stops queueing, with nothing left to ever clear the flag. The early returns used to do
  // exactly that, which is why a tab that was briefly in the home ring never escaped again.
  const captchaEscapeFailStreak = new Map(); // profileId -> consecutive escapes that did not verify
  const captchaReloadCooldownByProfile = new Map(); // profileId -> timestamp ms
  const CAPTCHA_RELOAD_COOLDOWN_MS = 180000;
  // A fixed 2 minute cooldown meant a profile the home IP cannot rescue either went round the same
  // loop every few minutes forever, and each lap changes its address twice. From outside that reads
  // as the screen fixing itself and breaking again on a timer. Back off instead: if the home IP did
  // not help, trying again in two minutes almost certainly will not either, and the flapping is its
  // own harm. Resets as soon as one verification succeeds.
  function releaseCaptchaEscapeState(profileId, outcome) {
    let wait = CAPTCHA_ESCAPE_COOLDOWN_MS;
    if (outcome === 'verified') {
      captchaEscapeFailStreak.delete(profileId);
    } else if (outcome === 'failed') {
      const streak = (captchaEscapeFailStreak.get(profileId) || 0) + 1;
      captchaEscapeFailStreak.set(profileId, streak);
      wait = Math.min(CAPTCHA_ESCAPE_COOLDOWN_MS * Math.pow(2, streak - 1), CAPTCHA_ESCAPE_COOLDOWN_CAP_MS);
      if (streak > 1) console.log('[captcha-escape]', profileId, 'has failed', streak,
        'escapes in a row — next attempt in', Math.round(wait / 1000) + 's');
    }
    captchaEscapeCooldown.set(profileId, Date.now() + wait);
    const state = turnstileClickState.get(profileId);
    if (state) {
      state.retryCount = 0;
      state.retryWindowStartedAt = 0;
      state.escapeRequested = false;
      state.escapeRequestedAt = 0;
      turnstileClickState.set(profileId, state);
    }
  }

  const CF_ESCAPE_PAGE_PROBE_JS = `(() => {
    try {
      var ready = String(document.readyState || '');
      var href = String((window.location && window.location.href) || '');
      var hasNcc = Boolean(document.querySelector('body > .ncc-root'));
      var acctKind = (window.NC && window.NC.Online && window.NC.Online.account && window.NC.Online.account.kind) || '';
      var isSignedIn = Boolean(acctKind && acctKind !== 'device');
      var inWorld = Boolean(
        (window.NC && window.NC.Online && (window.NC.Online.inWorld || window.NC.Online.char)) ||
        (window.NC && window.NC.Online && window.NC.Online.status === 'online' && window.NC.game && window.NC.game.player && window.NC.game.mapId && !document.querySelector('body > .cs-root:not([hidden])'))
      );
      var ls = (typeof window.__getClientLiveState === 'function') ? window.__getClientLiveState({ compact: true }) : null;
      var phase = (ls && ls.screenPhase) ? String(ls.screenPhase) : '';
      var submitting = Boolean(document.querySelector('body > .cs-root .cs-ok:disabled, #sq [data-p="door"] [data-a="d-ok"]:disabled'));
      var errEl = document.querySelector('body > .cs-root .cs-form .cs-err') || document.querySelector('#sq [data-p="door"] [data-f="err"]');
      var errText = String((errEl ? errEl.textContent : '') || '').trim();
      var nccErrEl = document.querySelector('body > .ncc-root .ncc-err');
      var nccErrText = String((nccErrEl ? nccErrEl.textContent : '') || '').trim();
      var codeSent = Boolean(window.NC && window.NC.OnlineLobby && window.NC.OnlineLobby.codeSent === true);
      return {
        ready: ready,
        href: href,
        hasBot: Boolean(window.__nightcampBotVersion),
        phase: phase,
        hasNcc: hasNcc,
        isSignedIn: isSignedIn,
        inWorld: inWorld,
        submitting: submitting,
        errText: errText,
        nccErrText: nccErrText,
        codeSent: codeSent
      };
    } catch (_) { return null; }
  })()`;

  // Clicks through verification on the modal until verified or the window expires.
  // Shared by both recovery modes: the ring swap in runCaptchaEscapeOnce, and the in-place run used
  // for profiles that already sit on a home IP and so have no IP left to swap to.
  async function runCaptchaContinueClickLoop(profileId, started, opts = {}) {
    const tabRecreated = Boolean(opts && opts.tabRecreated);
    const splitTunnel = Boolean(opts && opts.splitTunnel);
    const deadline = Date.now() + (splitTunnel ? CAPTCHA_SPLIT_TUNNEL_WAIT_MS : CAPTCHA_ESCAPE_WAIT_PASS_MS);
    let reachedInGame = false;
    let modalCleared = false;
    let alreadySignedIn = false;
    let crossIpTokenRejected = false;
    let splitWidgetResetOnce = false;
    // When applyProxyModeToOpenWindows recreates the tab onto Home IP, the page starts at about:blank
    // and takes ~8-15s to load + boot bot.js + auto-login before .ncc-root renders. Treating an early
    // probe === null as "modal closed" immediately kicked every escaping screen back to its proxy!
    let sawBooted = !tabRecreated;
    let sawModal = false;
    let sawTokenFilled = false;
    let modalClosedAt = 0;
    let signedInAt = 0;
    let tickAttempts = 0;
    let retryClicks = 0;
    let lastActionAt = 0;
    let resetWaitUntil = 0;
    let clickedContinueAt = 0;
    let sawHealthyWidget = false;
    while (Date.now() < deadline) {
      const stepWaitMs = (splitTunnel && !sawModal) ? 600 : ((!sawBooted || modalClosedAt > 0) ? 1500 : 2500);
      await new Promise(r => setTimeout(r, stepWaitMs));
      const liveClient = clients.get(profileId);
      const s = liveClient && liveClient.lastGoodState;
      if (s && s.screenPhase === 'in_game' && s.captchaModalOpen !== true) {
        reachedInGame = true;
        console.log('[captcha-escape] IN_GAME', profileId, 'at', Date.now() - started, 'ms');
        break;
      }
      if (!liveClient || !liveClient.sessionId) continue;
      const probe = await evaluate(liveClient, CF_MODAL_PROBE_JS, 2500, { priority: 'high', bypassCooldown: true }).catch(() => null);
      if (probe === null || probe.needsTick === false) {
        if (probe && probe.needsTick === false) {
          sawModal = true;
          sawTokenFilled = true;
        }
        const page = await evaluate(liveClient, CF_ESCAPE_PAGE_PROBE_JS, 2500, { priority: 'high', bypassCooldown: true }).catch(() => null);
        if (page && !page.hasNcc && (page.inWorld || page.phase === 'in_game')) {
          reachedInGame = true;
          console.log('[captcha-escape] IN_GAME', profileId, 'at', Date.now() - started, 'ms');
          break;
        }
        const combinedErr = [page?.errText || '', page?.nccErrText || ''].join(' ').trim();
        if (splitTunnel && sawTokenFilled && /ยืนยันว่าไม่ใช่บอทไม่สำเร็จ/.test(combinedErr)) {
          crossIpTokenRejected = true;
          console.log('[captcha-escape] split-tunnel token rejected by server for', profileId, 'at', Date.now() - started, 'ms');
          break;
        }
        if (page && page.hasNcc && !sawTokenFilled) {
          sawModal = true;
          modalClosedAt = 0;
          continue;
        }
        const readyToJudge = Boolean(page && page.hasBot && page.phase && page.phase !== 'loading' && !/^about:blank/i.test(page.href || ''));
        if (readyToJudge) sawBooted = true;
        if (!sawBooted || !page) {
          // Recreated Home-IP tab is still navigating / loading game assets & injecting bot.js,
          // or page probe failed transiently during navigation. Never treat missing page as verified!
          continue;
        }
        const pastAuth = Boolean(
          page && (
            page.phase === 'char_select' ||
            page.phase === 'char_create' ||
            page.phase === 'login_queue' ||
            (page.isSignedIn && page.phase !== 'login' && page.phase !== 'register')
          )
        );
        if (pastAuth) {
          // In-place modal on char_select, or recreated tab signed in cleanly.
          if (!signedInAt) signedInAt = Date.now();
          if (sawModal) {
            // Brief grace in case char-select pops join-gate captcha, without waiting
            // long enough for auto-login to enter world asset loading prematurely.
            if (Date.now() - signedInAt < 2000) continue;
          }
          modalCleared = true;
          alreadySignedIn = true;
          console.log('[captcha-escape] VERIFIED', profileId, sawModal ? '(signed in after modal)' : '(direct signed in)',
            'at', Date.now() - started, 'ms');
          break;
        }
        // Still at login / register / login_auth_error (not yet signed in).
        if (!sawModal) {
          // Tab booted into login/register form; wait for autoLoginTick to trigger .ncc-root.
          if (tabRecreated || splitTunnel) continue;
          // In-place mode: modal never appeared on login/register; only exit if modal wasn't expected.
          modalCleared = true;
          console.log('[captcha-escape] VERIFIED', profileId, '(no modal)', 'at', Date.now() - started, 'ms');
          break;
        }
        // Modal had appeared, and now closed while still on login/register!
        const hasCaptchaErr = Boolean(/ยืนยันว่าคุณไม่ใช่บอท|ไม่สำเร็จ/.test(combinedErr));
        if (hasCaptchaErr) {
          // Rejected by server; reset so form re-submits or modal reopens!
          modalClosedAt = 0;
          sawTokenFilled = false;
          continue;
        }
        if (page && page.phase === 'register' && sawTokenFilled) {
          if (!modalClosedAt) modalClosedAt = Date.now();
          if (splitTunnel && (page.submitting || (!page.codeSent && !combinedErr && Date.now() - modalClosedAt < 2500)) && Date.now() - modalClosedAt < 12000) {
            // Wait briefly for email_code / email_link RPC to settle via Proxy IP so we observe outcome cleanly.
            continue;
          }
          // Signup Turnstile passed (via Proxy IP in split-tunnel, or hand Home IP back promptly).
          modalCleared = true;
          console.log('[captcha-escape] VERIFIED', profileId, splitTunnel ? '(split-tunnel register)' : '(register token filled)',
            'at', Date.now() - started, 'ms');
          break;
        }
        if (!modalClosedAt) modalClosedAt = Date.now();
        if (page && page.submitting) {
          // Login request with Turnstile token is currently in-flight; wait for session to save!
          if (Date.now() - modalClosedAt < 12000) continue;
        }
        if (clickedContinueAt && !sawTokenFilled) {
          // Clicked Continue (returns empty token ''); don't assume verified unless auth succeeds!
          if (Date.now() - modalClosedAt < 12000) continue;
          // Server stayed unauthenticated without error? Reset so we don't falsely report VERIFIED.
          sawModal = false;
          clickedContinueAt = 0;
          modalClosedAt = 0;
          continue;
        }
        if (Date.now() - modalClosedAt < 3500 && page && page.phase === 'login') {
          // Give auth RPC a brief window to flip from login -> char_select so syncClientStorage captures it.
          continue;
        }
        modalCleared = true;
        console.log('[captcha-escape] VERIFIED', profileId, sawTokenFilled ? '(token filled)' : '(modal closed)',
          'at', Date.now() - started, 'ms');
        break;
      }

      // Modal IS visible & needs verification!
      sawBooted = true;
      sawModal = true;
      modalClosedAt = 0;
      signedInAt = 0;
      if (clickedContinueAt) {
        clickedContinueAt = 0;
        tickAttempts = 0;
      }
      await setCaptchaFocusEmulation(liveClient, true).catch(() => {});
      if (splitTunnel && !splitWidgetResetOnce && !probe.retry && !sawTokenFilled) {
        splitWidgetResetOnce = true;
        const didReset = await evaluate(liveClient, `(() => { try { if (window.turnstile && typeof window.turnstile.reset === 'function') { window.turnstile.reset(); return true; } } catch (_) {} return false; })()`, 2000, { priority: 'high', bypassCooldown: true }).catch(() => false);
        if (didReset) {
          resetWaitUntil = Date.now() + 2500;
          console.log('[captcha-escape] split-tunnel reset Turnstile widget onto Home IP for', profileId);
          continue;
        }
      }
      if (Date.now() < resetWaitUntil || Date.now() - lastActionAt < 6000) continue;

      if (probe.needsTick === true && (!probe.retry || tickAttempts < 2)) {
        let box = (await cdpFindTurnstileBox(liveClient.sessionId).catch(() => null)) || probe.widget;
        if (box) {
          tickAttempts++;
          sawHealthyWidget = true;
          const tickPt = (b) => ({
            x: Math.round(b.x + Math.min(32, Math.max(22, b.width * 0.1))),
            y: Math.round(b.y + b.height / 2)
          });
          let pt = tickPt(box);
          let reach = await evaluate(liveClient, buildTickReachJs(pt.x, pt.y), 2500, { priority: 'high', bypassCooldown: true }).catch(() => null);
          if (reach && !reach.onWidget && reach.rect && reach.rect.width > 20) {
            box = reach.rect;
            pt = tickPt(box);
            reach = await evaluate(liveClient, buildTickReachJs(pt.x, pt.y), 2500, { priority: 'high', bypassCooldown: true }).catch(() => null);
          }
          if (pt.x > 0 && pt.y > 0 && (!reach || reach.onWidget)) {
            await cdpMouseClick(liveClient.sessionId, pt.x, pt.y, 18, 18).catch(() => false);
            lastActionAt = Date.now();
            console.log('[captcha-escape] ticked the verify checkbox for', profileId, 'at', Date.now() - started, 'ms');
          } else {
            console.log('[captcha-escape] checkbox unreachable for', profileId,
              reach ? ('point ' + pt.x + ',' + pt.y + ' vw=' + reach.vw + 'x' + reach.vh + ' hit=' + reach.tag) : 'probe=null');
          }
          continue;
        }
      }
      // Widget load failed ("โหลดตัวตรวจบอทไม่ได้"): try ลองใหม่ first (up to 3x) so Turnstile redraws
      // cleanly inside the Home-IP tab rather than immediately closing the modal via ดำเนินการต่อ.
      if (probe.retry && retryClicks < 3) {
        const rx = Math.round(probe.retry.x + probe.retry.width / 2);
        const ry = Math.round(probe.retry.y + probe.retry.height / 2);
        if (rx > 0 && ry > 0) {
          await cdpMouseClick(liveClient.sessionId, rx, ry, 10, 6).catch(() => false);
          lastActionAt = Date.now();
          retryClicks++;
          tickAttempts = 0;
          console.log('[captcha-escape] clicked ลองใหม่ (' + retryClicks + '/3)', profileId, 'at', Date.now() - started, 'ms');
          continue;
        }
      }
      // Fallback: ดำเนินการต่อ if retry isn't available or retries were exhausted.
      if (probe.continueBtn) {
        {
          const cx = Math.round(probe.continueBtn.x + probe.continueBtn.width / 2);
          const cy = Math.round(probe.continueBtn.y + probe.continueBtn.height / 2);
          if (cx > 0 && cy > 0) {
            await cdpMouseClick(liveClient.sessionId, cx, cy, 18, 14).catch(() => false);
            lastActionAt = Date.now();
            clickedContinueAt = lastActionAt;
            const reach = await evaluate(liveClient, CAPTCHA_CONTINUE_REACH_JS, 2500, { priority: 'high', bypassCooldown: true }).catch(() => null);
            if (reach && reach.clickedInPage) {
              console.log('[captcha-escape] ดำเนินการต่อ outside viewport for', profileId,
                'button y=' + reach.y + ', viewport ' + reach.vw + 'x' + reach.vh + ' — clicked in page instead');
            } else if (reach && reach.reachable) {
              console.log('[captcha-escape] clicked ดำเนินการต่อ', profileId, 'at', Date.now() - started, 'ms');
            }
          }
        }
      }
    }
    if (!reachedInGame && !modalCleared && sawHealthyWidget) {
      // Cloudflare rendered its checkbox and we ticked it; the challenge may simply still be running.
      // Reloading here would throw away a working widget and send the profile back to square one.
      console.log('[captcha-escape] click window ended for', profileId, 'with a healthy widget — leaving the page alone');
    }
    if (!reachedInGame && !modalCleared && !crossIpTokenRejected && !sawHealthyWidget) {
      const lastCapReload = captchaReloadCooldownByProfile.get(profileId) || 0;
      if (Date.now() - lastCapReload < CAPTCHA_RELOAD_COOLDOWN_MS) {
        console.log('[captcha-escape] skipping reload for', profileId, '— reload cooldown active');
      } else {
        // Clicking is not always enough: Cloudflare sometimes never builds its widget iframe at all on
        // this page (script loads, turnstile.render() returns an id, iframes to CF load fine, timers are
        // normal — but no challenge iframe and the token input stays empty), so the game keeps answering
        // "ยังต้องยืนยันก่อนเข้าเกม" no matter how often the button is pressed. A fresh page load is the
        // only lever that re-bootstraps the widget; it recovered a profile stuck 111 minutes in exactly
        // this state. v2.3.290 removed the reload that used to run BEFORE clicking, which threw away a
        // live session for nothing — this one runs only after the whole click window has failed.
        captchaReloadCooldownByProfile.set(profileId, Date.now());
        console.log('[captcha-escape] no in_game after click window for', profileId, '— reloading page to rebuild the captcha widget');
        await reloadProfilePage(profileId, { singleScreenOnly: true }).catch(() => {});
      }
    }
    return { reachedInGame, modalCleared, alreadySignedIn, crossIpTokenRejected };
  }

  async function runCaptchaEscapeOnce(profileId) {
    const c = clients.get(profileId);
    if (!c || !c.sessionId) {
      releaseCaptchaEscapeState(profileId);
      return;
    }
    const cfg = loadCustomIpDeviceConfig();
    let prior = null;
    for (const ig of cfg.ipGroups) {
      for (const dg of ig.deviceGroups) {
        if (dg.profileIds.includes(profileId)) {
          prior = { ipGroupId: ig.id, deviceGroupId: dg.id, isHomeIp: Boolean(ig.useHomeIp) };
        }
      }
    }
    if (prior && prior.isHomeIp) {
      // Already on a home IP. Moving into the home ring — the escape's only lever — is a no-op here,
      // so this used to return straight away and NOTHING ever clicked ดำเนินการต่อ for the profile:
      // one permanently assigned to a home-IP group sat on the modal forever (จอ 22 held it 140 min).
      // Run the click loop in place instead: no slot to occupy, no IP to change, nothing to restore.
      console.log('[captcha-escape] already on home IP', profileId, '— clicking ดำเนินการต่อ in place');
      let inPlaceOutcome = 'failed';
      try {
        const r = await runCaptchaContinueClickLoop(profileId, Date.now());
        inPlaceOutcome = (r.reachedInGame || r.modalCleared) ? 'verified' : 'failed';
        console.log('[captcha-escape] in-place', profileId,
          r.reachedInGame ? 'PASS' : r.modalCleared ? 'VERIFIED' : 'NO_PASS');
      } finally {
        releaseCaptchaEscapeState(profileId, inPlaceOutcome);
      }
      return;
    }

    const started = Date.now();
    const initialProbe = await evaluate(c, CF_ESCAPE_PAGE_PROBE_JS, 2500, { priority: 'high', bypassCooldown: true }).catch(() => null);
    const isSignupPhase = Boolean(initialProbe?.phase === 'register' || c.lastGoodState?.screenPhase === 'register');
    if (
      screenProxy &&
      typeof screenProxy.setDirectChallengeProfile === 'function' &&
      c.browserContextId &&
      !isDirectContextClient(c) &&
      !c.proxyServerUrl
    ) {
      const hydrated = (typeof screenProxy.ensureProfileTunnel === 'function'
        ? await screenProxy.ensureProfileTunnel(profileId, c.port).catch(() => null)
        : null) || (typeof screenProxy.acquireForProfile === 'function'
        ? await screenProxy.acquireForProfile(profileId, { debugPort: c.port }).catch(() => null)
        : null);
      const hydratedUrl = hydrated && (hydrated.proxyServerUrl || hydrated.proxyUrl || (hydrated.port ? `http://127.0.0.1:${hydrated.port}` : null));
      if (hydratedUrl && clients.get(profileId) === c && !isDirectContextClient(c)) {
        c.proxyServerUrl = hydratedUrl;
      }
    }
    const canSplitTunnel = Boolean(
      screenProxy &&
      typeof screenProxy.setDirectChallengeProfile === 'function' &&
      c.browserContextId &&
      c.proxyServerUrl &&
      !isDirectContextClient(c)
    );

    if (canSplitTunnel) {
      console.log('[captcha-escape] START split-tunnel', profileId,
        isSignupPhase ? '(register stays on Proxy IP)' : '(game RPC/WS stays on Proxy IP)',
        '— challenges.cloudflare.com via Home IP');
      let splitOutcome = 'failed';
      let allowFullHomeFallback = false;
      let rotatedFreshSignupProxy = false;
      try {
        await screenProxy.setDirectChallengeProfile(profileId, true, { resetChallengeSockets: true }).catch(() => {});
        const loop = await runCaptchaContinueClickLoop(profileId, started, { tabRecreated: false, splitTunnel: true });
        if ((loop.reachedInGame || loop.modalCleared) && !loop.crossIpTokenRejected) {
          splitOutcome = 'verified';
          const liveAfterSplit = clients.get(profileId);
          if (liveAfterSplit && liveAfterSplit.sessionId) {
            await syncClientStorage(liveAfterSplit, true).catch(() => {});
          }
          console.log('[captcha-escape] PASS split-tunnel', profileId, 'total', Date.now() - started, 'ms — stayed on Proxy IP');
          return;
        }
        if (loop.crossIpTokenRejected && isSignupPhase) {
          console.log('[captcha-escape] signup cross-IP token rejected for', profileId,
            '— NOT falling back to full Home IP (would hit signup IP limit); rotating signup Proxy IP if available');
          if (typeof screenProxy.rotateProfileForSignup === 'function') {
            const rotRes = await screenProxy.rotateProfileForSignup(profileId, { debugPort: c.port }).catch(() => null);
            if (rotRes && rotRes.rotated) rotatedFreshSignupProxy = true;
          }
          return;
        }
        if (!isSignupPhase) {
          allowFullHomeFallback = true;
          console.log('[captcha-escape] login/entry split-tunnel did not clear for', profileId,
            loop.crossIpTokenRejected ? '(cross-IP rejected)' : '(NO_PASS)',
            '— falling back to full Home-IP escape');
        } else {
          console.log('[captcha-escape] NO_PASS split-tunnel', profileId, 'after', Date.now() - started, 'ms');
          return;
        }
      } finally {
        await screenProxy.setDirectChallengeProfile(profileId, false, { resetChallengeSockets: true }).catch(() => {});
        if (!allowFullHomeFallback) {
          if (rotatedFreshSignupProxy) {
            captchaEscapeFailStreak.delete(profileId);
            releaseCaptchaEscapeState(profileId);
            captchaEscapeCooldown.set(profileId, Date.now() + 10000);
          } else {
            releaseCaptchaEscapeState(profileId, splitOutcome);
          }
        }
      }
    }

    if (isSignupPhase && screenProxy && (screenProxy.isEnabled() || screenProxy.hasSignupOnlyLease?.(profileId))) {
      // Never move a proxy-protected signup screen into a full Home-IP BrowserContext, because
      // NC.OnlineLobby sendEmailCode/linkEmail submits immediately via Home IP and hits daily IP quota.
      console.log('[captcha-escape] keeping register screen', profileId, 'on Proxy IP (home-IP full escape disabled for signup)');
      releaseCaptchaEscapeState(profileId, 'failed');
      return;
    }

    let liveCfg = cfg;
    let escapeRing = (liveCfg.ipGroups || []).find(ig => ig.useHomeIp);
    if (!escapeRing && await ensureHomeEscapeRing()) {
      liveCfg = loadCustomIpDeviceConfig(true);
      escapeRing = (liveCfg.ipGroups || []).find(ig => ig.useHomeIp);
    }
    if (!escapeRing) {
      // CAPTCHA_ESCAPE_HOME_RING_ID and the slot ids are ids generated on one particular machine, so
      // no other installation has them and this lookup fails there every time. Returning here meant
      // the whole captcha recovery — including the click-reach fix and the reload fallback, neither
      // of which needs an IP swap — never ran for anyone else: a single-screen user just watched the
      // modal sit there. Clicking is independent of the ring, so do it in place instead of giving up.
      console.log('[captcha-escape] no escape ring on this installation —', profileId, 'clicking ดำเนินการต่อ in place');
      let noRingOutcome = 'failed';
      try {
        const r = await runCaptchaContinueClickLoop(profileId, Date.now());
        noRingOutcome = (r.reachedInGame || r.modalCleared) ? 'verified' : 'failed';
        console.log('[captcha-escape] in-place (no ring)', profileId,
          r.reachedInGame ? 'PASS' : r.modalCleared ? 'VERIFIED' : 'NO_PASS');
      } finally {
        releaseCaptchaEscapeState(profileId, noRingOutcome);
      }
      return;
    }
    const slot = listHomeEscapeSlots(liveCfg)[0];
    if (!slot) {
      // All escape slots busy; re-queue for later
      captchaEscapePending.add(profileId);
      captchaEscapePendingAt.set(profileId, Date.now());
      captchaEscapeQueue.push(profileId);
      await new Promise(r => setTimeout(r, 5000));
      return;
    }

    console.log('[captcha-escape] START', profileId, '→ slot', slot.deviceGroupId, 'in', slot.ipGroupId,
      'prior', prior ? prior.deviceGroupId : 'auto');
    captchaEscapeReservedSlots.add(slot.deviceGroupId);
    recordEscapeHold(profileId, slot, prior);
    let escapeOutcome = 'failed';
    try {
      await mutateCustomIpDevices({
        action: 'assign_profiles',
        ipGroupId: slot.ipGroupId,
        deviceGroupId: slot.deviceGroupId,
        profileIds: [profileId],
      });
      const applyRes = await applyProxyModeToOpenWindows({ onlyProfileIds: [profileId] }).catch(() => null);
      const tabRecreated = Boolean(
        applyRes && Array.isArray(applyRes.details) &&
        applyRes.details.some(d => d && d.profileId === profileId && d.action === 'recreated-direct-home-ip')
      );
      await new Promise(r => setTimeout(r, CAPTCHA_ESCAPE_SETTLE_MS));

      const loop = await runCaptchaContinueClickLoop(profileId, started, { tabRecreated });
      const liveAfterEscape = clients.get(profileId);
      if (liveAfterEscape && liveAfterEscape.sessionId) {
        await syncClientStorage(liveAfterEscape, true).catch(() => {});
      }
      if (loop.reachedInGame) {
        await new Promise(r => setTimeout(r, CAPTCHA_ESCAPE_POST_PASS_SETTLE_MS));
        console.log('[captcha-escape] PASS', profileId, 'total', Date.now() - started, 'ms');
      } else if (loop.modalCleared) {
        if (!loop.alreadySignedIn) {
          await new Promise(r => setTimeout(r, CAPTCHA_ESCAPE_VERIFIED_SETTLE_MS));
        }
        console.log('[captcha-escape] VERIFIED (not yet in game)', profileId, 'after', Date.now() - started,
          'ms — returning the IP now so sign-up does not run on the home IP');
      } else {
        console.log('[captcha-escape] NO_PASS', profileId, 'after', Date.now() - started, 'ms — restoring anyway');
      }

      await restoreProfileFromEscape(profileId, prior);
      escapeOutcome = (loop.reachedInGame || loop.modalCleared) ? 'verified' : 'failed';
      console.log('[captcha-escape] restored', profileId, 'total', Date.now() - started, 'ms',
        '—', escapeOutcome);
    } finally {
      releaseCaptchaEscapeState(profileId, escapeOutcome);
    }
  }
  // ─── end captcha-escape ──────────────────────────────────────────────────


  turnstileAutoClickInterval = setInterval(async () => {
    if (turnstileCheckInFlight) return;
    turnstileCheckInFlight = true;
    try {
      for (const c of Array.from(clients.values())) {
        if (!c || !c.sessionId || stoppedProfiles.has(c.profileId)) continue;
        if (captchaEscapeActive.has(c.profileId)) continue;
        // Skip confirmed in_game / healthy tabs whose fresh live state says no captcha modal is open.
        // Because c.lastGoodStateAt is never zeroed on non-live-state evals, this stays accurate even under heavy polling.
        const polled = c.lastGoodState;
        const polledAge = Date.now() - (c.lastGoodStateAt || 0);
        // ── Phase-stuck escape ─────────────────────────────────────────────────
        // Track time on each pre-game phase BEFORE the healthy-skip below, so profiles stuck at
        // login/register/char_select (no captcha modal of their own but still unable to enter the
        // game — auto-login never fires, or signup OTP flow broke) get rescued the same way.
        if (polled) {
          const rawPhase = String(polled.screenPhase || '');
          // A screen showing the verify modal gets the shorter threshold whatever phase it reports,
          // since that is a captcha problem however the page labels itself.
          const modalUp = polled.captchaModalOpen === true;
          const prevStuck = outsideGameSince.get(c.profileId);
          // An empty phase means the poll could not read one, not that the screen is out of the
          // game. Counting that as stuck would have us hauling healthy screens to the home IP on
          // the strength of a failed read, so leave the clock alone until we know where it is.
          if (!rawPhase) {
            outsideGameSince.delete(c.profileId);
          } else if (!ESCAPE_EXEMPT_PHASES.has(rawPhase)) {
            if (!prevStuck) {
              outsideGameSince.set(c.profileId, { since: Date.now(), phases: String(rawPhase || '?'), sawModal: modalUp });
            } else {
              // Record the route it took, so the log says what the screen was actually doing.
              if (prevStuck.phases.length < 160 && !prevStuck.phases.endsWith(String(rawPhase || '?'))) {
                prevStuck.phases += '>' + rawPhase;
              }
              // A screen cycling captcha_required <-> login has the modal up on only about half the
              // samples, and reading modalUp off the current tick alone handed those the 10 minute
              // threshold whenever the sample landed in a closed moment. Once the modal has been
              // seen during this window the screen is a verification problem, so keep the 3 minute
              // threshold for the rest of it.
              if (modalUp) prevStuck.sawModal = true;
              const thresholdMs = prevStuck.sawModal ? OUTSIDE_GAME_CAPTCHA_ESCAPE_MS : OUTSIDE_GAME_ESCAPE_MS;
              if (Date.now() - prevStuck.since >= thresholdMs) {
                const es = turnstileClickState.get(c.profileId)
                  || { lastClickAt: 0, clickCount: 0, windowStartedAt: 0, lastRetryAt: 0, retryCount: 0, retryWindowStartedAt: 0 };
                clearStaleEscapeFlag(c.profileId, es);
                const onCooldown = (captchaEscapeCooldown.get(c.profileId) || 0) > Date.now();
                if (!es.escapeRequested && !isEscapePendingFresh(c.profileId) && !onCooldown) {
                  es.escapeRequested = true;
                  es.escapeRequestedAt = Date.now();
                  turnstileClickState.set(c.profileId, es);
                  console.log(`[captcha-escape] out of game: ${c.profileId} for ${Math.round((Date.now() - prevStuck.since) / 1000)}s via ${prevStuck.phases} (threshold ${Math.round(thresholdMs / 1000)}s) — queuing escape`);
                  enqueueCaptchaEscape(c.profileId);
                  // Fresh window from here, so we don't re-queue the moment the cooldown lapses.
                  // Re-arm with the modal flag intact: a screen that keeps flapping must not fall
                  // back to the 10 minute threshold just because this one sample caught it closed.
                  outsideGameSince.set(c.profileId, { since: Date.now(), phases: String(rawPhase || '?'), sawModal: prevStuck.sawModal === true });
                }
              }
            }
          } else if (prevStuck) {
            outsideGameSince.delete(c.profileId);
          }
        }
        if (polled && polled.captchaModalOpen === false && (polledAge < 8000 || (polled.screenPhase === 'in_game' && polledAge < 20000))) continue;
        if (c.injectionInFlight) continue;
        // A folded / zero-render screen is DEAD until its modal clears, so it must not be probed at
        // the same priority as routine background polling: at 'low' the probe gets parked behind the
        // other tabs' polls or dropped by the eval cooldown, which is why a captcha raised AFTER the
        // screen was folded never got clicked. Escalate only for screens that actually report a modal.
        const modalKnownOpen = Boolean(polled && polled.captchaModalOpen === true);
        if (!modalKnownOpen && c.evalCooldownUntil && Date.now() < c.evalCooldownUntil) continue;
        try {
          // Route through queued evaluate() instead of raw unqueued send() so 30-tab storms stay bounded.
          const probe = await evaluate(c, CF_MODAL_PROBE_JS, 2500, modalKnownOpen
            ? { priority: 'high', bypassCooldown: true }
            : { priority: 'low', bypassCooldown: false }).catch(() => null);
          if (!probe || typeof probe !== 'object') { await setCaptchaFocusEmulation(c, false); continue; }
          // The modal is up. Make this screen behave as focused even while folded, before clicking.
          await setCaptchaFocusEmulation(c, true);

          const state = turnstileClickState.get(c.profileId)
            || { lastClickAt: 0, clickCount: 0, windowStartedAt: 0, lastRetryAt: 0, retryCount: 0, retryWindowStartedAt: 0 };

          // The widget script failed to load (blocked proxy IP, ad blocker, flaky network). Cloudflare
          // never renders a checkbox in this state, so pressing the modal's own "ลองใหม่" is the only
          // way forward — hunting for a checkbox here would spin forever.
          // As soon as a challenge is genuinely pending, get this profile queued for a home IP
          // instead of waiting for the retry ladder or a phase timer to give up first.
          if (probe.needsTick === true) {
            if (!captchaSeenAt.has(c.profileId)) captchaSeenAt.set(c.profileId, Date.now());
            const seenFor = Date.now() - (captchaSeenAt.get(c.profileId) || Date.now());
            clearStaleEscapeFlag(c.profileId, state);
            const earlyCooldown = (captchaEscapeCooldown.get(c.profileId) || 0) > Date.now();
            if (seenFor >= CAPTCHA_EARLY_ESCAPE_GRACE_MS && !state.escapeRequested
                && !isEscapePendingFresh(c.profileId) && !earlyCooldown) {
              state.escapeRequested = true;
              state.escapeRequestedAt = Date.now();
              turnstileClickState.set(c.profileId, state);
              console.log('[captcha-escape] challenge up for', Math.round(seenFor / 1000) + 's on', c.profileId,
                '— queuing a home-IP verify now instead of waiting for it to fail');
              enqueueCaptchaEscape(c.profileId);
            }
          } else {
            captchaSeenAt.delete(c.profileId);
          }

          // Go to the home IP FIRST, then click. The order used to be the other way around: the
          // escape was queued and the ladder below went right on clicking from the proxy we had
          // already decided was the problem, spending the 15-click budget against an address
          // Cloudflare has flagged — and every refusal from it is another refusal from it. Nothing
          // here is lost by waiting: a click that cannot pass is not worth making.
          // Clear a stale flag first: a request that never completed must not mute this screen's
          // clicks for good.
          clearStaleEscapeFlag(c.profileId, state);
          const escapeInFlight = Boolean(state.escapeRequested || isEscapePendingFresh(c.profileId));
          if (escapeInFlight && !isProfileOnHomeRing(c.profileId)) {
            const lastLog = clickHeldForEscapeLoggedAt.get(c.profileId) || 0;
            if (Date.now() - lastLog > 60000) {
              clickHeldForEscapeLoggedAt.set(c.profileId, Date.now());
              console.log('[captcha] holding clicks on', c.profileId, '— waiting for the home IP before spending any');
            }
            continue;
          }

          // A rendered widget usually beats the stale error line: ticking the box is what gets past
          // the challenge, while ลองใหม่ would tear down a working widget and restart the load.
          // But a rendered widget can equally be showing Cloudflare's OWN failure —
          // "การตรวจสอบล้มเหลว / แก้ไขปัญหา" — where there is no checkbox at all and ticking does
          // nothing. The iframe is cross-origin so the two cannot be told apart from here, and
          // v2.3.300 suppressed ลองใหม่ unconditionally, which left profiles clicking at an error
          // panel forever. Try ticking a couple of times, then hand it back to the retry ladder; the
          // early escape added in v2.3.303 is meanwhile taking it to a home IP, which is the only
          // real cure when Cloudflare has rejected the address outright.
          if (probe.retry && probe.widget && probe.needsTick === true && (state.clickCount || 0) < 2) {
            probe.retry = null;
          }
          if (probe.retry) {
            // If the escape flow has taken ownership of this profile, let it drive the recovery (it
            // clicks ดำเนินการต่อ instead of ลองใหม่, moves to home IP, etc.). The interval rejoining
            // here would race its clicks and spam ลองใหม่ pointlessly.
            clearStaleEscapeFlag(c.profileId, state);
            if (state.escapeRequested) continue;
            // Each retry refetches the Cloudflare script, so go slower than the checkbox path and cap
            // it: a widget that will not load is usually an IP problem no amount of retrying fixes.
            if (Date.now() - (state.lastRetryAt || 0) < 8000) continue;
            if (Date.now() - (state.retryWindowStartedAt || 0) > 300000) {
              state.retryWindowStartedAt = Date.now();
              state.retryCount = 0;
            }
            // After the retry-ladder keeps failing, the mobile IP is almost certainly on CF's pile —
            // keep retrying from this IP would just spin. Queue a one-at-a-time escape through the
            // home-IP ring; the profile returns to its original device + IP group once past the modal.
            if ((state.retryCount || 0) >= CAPTCHA_ESCAPE_RETRY_THRESHOLD && !state.escapeRequested) {
              state.escapeRequested = true;
              state.escapeRequestedAt = Date.now();
              turnstileClickState.set(c.profileId, state);
              enqueueCaptchaEscape(c.profileId);
            }
            if ((state.retryCount || 0) >= 10) continue;
            const retryX = Math.round(probe.retry.x + probe.retry.width / 2);
            const retryY = Math.round(probe.retry.y + probe.retry.height / 2);
            if (retryX <= 0 || retryY <= 0) continue;
            const retried = await cdpMouseClick(c.sessionId, retryX, retryY, 10, 6).catch(() => false);
            if (retried) {
              state.lastRetryAt = Date.now();
              state.retryCount = (state.retryCount || 0) + 1;
              if (!state.retryWindowStartedAt) state.retryWindowStartedAt = Date.now();
              turnstileClickState.set(c.profileId, state);
              send('Runtime.evaluate', {
                expression: 'try { window.__ncLastRetryClickAt = ' + Date.now() + '; window.__ncLastRetryClickCount = ' + state.retryCount + '; } catch (_) {}'
              }, c.sessionId, 2000).catch(() => {});
            }
            continue;
          }

          if (probe.needsTick !== true) continue;
          // One trusted click per 4s so Cloudflare does not read rapid-fire clicks as bot behaviour.
          if (Date.now() - state.lastClickAt < 4000) continue;
          // Rolling cap: at most 15 clicks per minute per profile.
          if (Date.now() - state.windowStartedAt > 60000) {
            state.windowStartedAt = Date.now();
            state.clickCount = 0;
          }
          if (state.clickCount >= 15) continue;

          let box = (await cdpFindTurnstileBox(c.sessionId).catch(() => null)) || probe.widget;
          if (!box) continue;
          // Cloudflare anchors the checkbox at the LEFT of the widget, vertically centred. For a
          // 300x65 widget the box centre sits near (29, 32) from the widget's top-left.
          const tickPoint = (b) => ({
            x: Math.round(b.x + Math.min(32, Math.max(22, b.width * 0.1))),
            y: Math.round(b.y + b.height / 2),
          });
          let pt = tickPoint(box);
          let reach = await evaluate(c, buildTickReachJs(pt.x, pt.y), 2500, { priority: 'high', bypassCooldown: true }).catch(() => null);
          if (reach && !reach.onWidget) {
            // The probe scrolls the widget into view as it reports, so a second look often lands.
            if (reach.rect && reach.rect.width > 20) {
              box = reach.rect;
              pt = tickPoint(box);
              reach = await evaluate(c, buildTickReachJs(pt.x, pt.y), 2500, { priority: 'high', bypassCooldown: true }).catch(() => null);
            }
            if (!reach || !reach.onWidget) {
              const lastLog = tickUnreachableLoggedAt.get(c.profileId) || 0;
              if (Date.now() - lastLog > 60000) {
                tickUnreachableLoggedAt.set(c.profileId, Date.now());
                console.log('[captcha] cannot reach the checkbox on', c.profileId,
                  'point', pt.x + ',' + pt.y, 'viewport', reach ? reach.vw + 'x' + reach.vh : '?',
                  'hit', reach ? reach.tag : '?', '— not spending a click on it');
              }
              continue;
            }
          }
          const clickX = pt.x, clickY = pt.y;
          if (clickX <= 0 || clickY <= 0) continue;

          const clicked = await cdpMouseClick(c.sessionId, clickX, clickY, 18, 18).catch(() => false);
          if (clicked) {
            state.lastClickAt = Date.now();
            state.clickCount++;
            turnstileClickState.set(c.profileId, state);
            send('Runtime.evaluate', {
              expression: 'try { window.__ncLastCfTrustedClickAt = ' + Date.now() + '; window.__ncLastCfTrustedClickBox = ' + JSON.stringify({ x: clickX, y: clickY, via: box.query }) + '; } catch (_) {}'
            }, c.sessionId, 2000).catch(() => {});
          }
        } catch (_) {}
      }
    } finally {
      turnstileCheckInFlight = false;
    }
  }, 2200);
  turnstileAutoClickInterval.unref?.();

  return { launch, stop, stopAll, isOpen, hasOpenPort, hasProxyContext, ensureProxyListening, evalByPort, evalInProfile, hasRunningBrowser, reloadProfilePage, runProxyStuckAutoRecoveryTick, rediscover, start, dispose, findBrowser, resetIdleBrowserIfKindChanged, getActiveClientCount: () => clients.size, minimizeAllWindows, restoreAllWindows, resetScreenSleepAll, resetScreenSleepProfile, getClientWindowMeta, isDeepMinimizeActive, getDeepMinimizeState, rebalanceDeviceGroups, ensureProfileDeviceId, ensureProfileMachineId, ensureProfileDeviceGroupIndex, ensureProfileDeviceSpec, resolveDeviceSpec, getDeviceGroupsSnapshot, rotateDeviceGroup, rotateSingleProfileDeviceId, rotateProfileDeviceId, rotateAllDeviceIds, getCustomIpDeviceConfig, getProfileIpIsolationMeta, mutateCustomIpDevices, pruneDeletedProfilesFromCustomGroups, applyProxyModeToOpenWindows, syncAssetCacheToOpenWindows, syncBetaModeToOpenWindows, harvestAllFromBrowserLevelDb, flushAllClientStorage, ensureProfileInjected, refreshProfileInitScript, launchUnbanSession, stopUnbanSession, stopAllUnbanSessions, getUnbanStatus, setUnbanCallback, addProfilesToUnbanPool, removeProfileFromUnbanPool, rotateUnbanDevice, setUnbanProxyMode, loadUnbanConfig, saveUnbanConfig, setSmailProSessionCallback, smailproWebAction, setICloudSessionCallback, icloudWebAction, cleanupOrphanICloudWindowsAndContexts, ensureICloudWebTab, recoverICloudWebTab, ensureICloudWindowMinimized, adoptExistingICloudContextForSlot, loadPersistedICloudSlotContexts, savePersistedICloudSlotContexts, getICloudSlotState, connect, status:()=>Object.fromEntries(diagnostics) };
}

module.exports = { createBrowserMode, findBrowser, HEALTH_JS, MAX_SCREENS_PER_DEVICE, resolveDeviceSpec, extractPelicanStorageFromLevelDb, mergeAuthConfigString, mergeSellConfigString };
