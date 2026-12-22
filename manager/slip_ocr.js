// manager/slip_ocr.js — Free Windows built-in WinRT OCR + smart Thai bank slip amount parser
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const MAX_DATA_URL_BASE64_LEN = 1_200_000;
const MIN_ACCEPT_SCORE = 45;

const PS_OCR_SCRIPT = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$imgPath = $env:SLIP_OCR_IMAGE_PATH
if (-not $imgPath -or -not (Test-Path -LiteralPath $imgPath)) {
  Write-Output '{"engineAvailable":false,"error":"IMAGE_NOT_FOUND"}'
  exit 0
}

Add-Type -AssemblyName System.Runtime.WindowsRuntime
Add-Type -AssemblyName System.Drawing

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1'
})[0]

function Invoke-WinRtAsync($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  return $netTask.Result
}

[Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null
[Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null
[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime] | Out-Null
[Windows.Globalization.Language, Windows.Globalization, ContentType=WindowsRuntime] | Out-Null

$langs = @([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages)
$ocr = $null
$enLang = $langs | Where-Object { $_.LanguageTag -eq 'en-US' } | Select-Object -First 1
if ($enLang) {
  $ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($enLang)
}
if (-not $ocr) {
  $ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
}
if (-not $ocr -and $langs.Count -gt 0) {
  $ocr = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($langs[0])
}
if (-not $ocr) {
  Write-Output '{"engineAvailable":false,"error":"NO_OCR_LANGUAGE"}'
  exit 0
}

$tmpPng = [System.IO.Path]::Combine([System.IO.Path]::GetTempPath(), ('nc_ocr_scaled_' + [Guid]::NewGuid().ToString('N') + '.png'))
$img = $null
$bmp = $null
$gfx = $null
$stream = $null

try {
  $img = [System.Drawing.Image]::FromFile($imgPath)
  $maxSide = [math]::Max($img.Width, $img.Height)
  $scale = 1.0
  if ($maxSide -lt 900) {
    $scale = [math]::Min(3.0, 900.0 / [math]::Max(1, $maxSide))
  } elseif ($maxSide -gt 1800) {
    $scale = 1800.0 / $maxSide
  }
  $nw = [int][math]::Max(1, [math]::Round($img.Width * $scale))
  $nh = [int][math]::Max(1, [math]::Round($img.Height * $scale))
  $bmp = New-Object System.Drawing.Bitmap($nw, $nh)
  $gfx = [System.Drawing.Graphics]::FromImage($bmp)
  $gfx.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $gfx.DrawImage($img, 0, 0, $nw, $nh)
  $gfx.Dispose(); $gfx = $null
  $img.Dispose(); $img = $null
  $bmp.Save($tmpPng, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose(); $bmp = $null

  $file = Invoke-WinRtAsync ([Windows.Storage.StorageFile]::GetFileFromPathAsync($tmpPng)) ([Windows.Storage.StorageFile])
  $stream = Invoke-WinRtAsync ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $decoder = Invoke-WinRtAsync ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bitmap = Invoke-WinRtAsync ($decoder.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied)) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $res = Invoke-WinRtAsync ($ocr.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])

  $linesOut = @()
  foreach ($ln in $res.Lines) {
    $wordsOut = @()
    foreach ($wd in $ln.Words) {
      $wordsOut += [PSCustomObject]@{
        t = [string]$wd.Text
        x = [math]::Round($wd.BoundingRect.X, 1)
        y = [math]::Round($wd.BoundingRect.Y, 1)
        w = [math]::Round($wd.BoundingRect.Width, 1)
        h = [math]::Round($wd.BoundingRect.Height, 1)
      }
    }
    $linesOut += [PSCustomObject]@{
      text = [string]$ln.Text
      words = $wordsOut
    }
  }

  $out = [PSCustomObject]@{
    engineAvailable = $true
    width = $bitmap.PixelWidth
    height = $bitmap.PixelHeight
    text = [string]$res.Text
    lines = $linesOut
  }
  Write-Output ($out | ConvertTo-Json -Depth 6 -Compress)
} finally {
  if ($stream) { try { $stream.Dispose() } catch {} }
  if ($gfx) { try { $gfx.Dispose() } catch {} }
  if ($bmp) { try { $bmp.Dispose() } catch {} }
  if ($img) { try { $img.Dispose() } catch {} }
  if (Test-Path -LiteralPath $tmpPng) { Remove-Item -LiteralPath $tmpPng -Force -ErrorAction SilentlyContinue }
}
`;

const PS_OCR_ENCODED = Buffer.from(PS_OCR_SCRIPT, 'utf16le').toString('base64');

function decodeDataUrlToBuffer(dataUrl) {
  const s = String(dataUrl || '').trim();
  const m = /^data:image\/(png|jpe?g|webp|bmp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(s);
  if (!m) return null;
  const b64 = m[2].replace(/\s+/g, '');
  if (!b64 || b64.length > MAX_DATA_URL_BASE64_LEN) return null;
  const rawType = m[1].toLowerCase();
  const ext = rawType === 'jpeg' ? 'jpg' : rawType;
  const buffer = Buffer.from(b64, 'base64');
  if (!buffer || buffer.length < 32) return null;
  return { ext, buffer };
}

function normalizeOcrNumericSpacing(text) {
  return String(text || '')
    .replace(/(\d)\s*,\s+(\d{3})/g, '$1,$2')
    .replace(/(\d)\s*\.\s*(\d{2})(?!\d)/g, '$1.$2');
}

function computeMedian(values, fallback = 16) {
  const valid = (Array.isArray(values) ? values : [])
    .map(Number)
    .filter(n => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  if (valid.length === 0) return fallback;
  const mid = Math.floor(valid.length / 2);
  return valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
}

function resolveWordBoxForMatch(lineObj, rawNumericToken, fallbackH, fallbackY) {
  const words = Array.isArray(lineObj?.words) ? lineObj.words : [];
  if (words.length === 0) return { h: fallbackH, y: fallbackY };
  const targetDigits = String(rawNumericToken || '').replace(/[^0-9]/g, '');
  const matched = [];
  for (const w of words) {
    const wt = String(w?.t || '');
    const wd = wt.replace(/[^0-9]/g, '');
    if (
      wt.includes(rawNumericToken) ||
      (targetDigits.length >= 3 && wd && (targetDigits.includes(wd) || wd.includes(targetDigits)))
    ) {
      matched.push(w);
    }
  }
  const pool = matched.length > 0 ? matched : words;
  let maxH = 0;
  let sumY = 0;
  let cnt = 0;
  for (const w of pool) {
    const wh = Number(w?.h || 0);
    const wy = Number(w?.y || 0);
    if (wh > maxH) maxH = wh;
    if (Number.isFinite(wy)) {
      sumY += wy;
      cnt++;
    }
  }
  return {
    h: maxH > 0 ? maxH : fallbackH,
    y: cnt > 0 ? sumY / cnt : fallbackY
  };
}

/**
 * Extract the most likely transfer amount in THB from a structured OCR result
 * ({ width, height, text, lines: [{ text, words: [{ t, x, y, w, h }] }] }).
 */
function extractAmountFromOcrResult(ocrResult) {
  if (!ocrResult || typeof ocrResult !== 'object') {
    return { detected: false, amount: null, confidence: 0, rawMatch: '', lineText: '' };
  }

  const lines = Array.isArray(ocrResult.lines) && ocrResult.lines.length > 0
    ? ocrResult.lines
    : String(ocrResult.text || '')
        .split(/\r?\n/)
        .map(t => t.trim())
        .filter(Boolean)
        .map(t => ({ text: t, words: [] }));

  if (lines.length === 0) {
    return { detected: false, amount: null, confidence: 0, rawMatch: '', lineText: '' };
  }

  const allHeights = [];
  let maxWordBottom = 0;
  for (const ln of lines) {
    for (const w of (Array.isArray(ln?.words) ? ln.words : [])) {
      const wh = Number(w?.h || 0);
      const wy = Number(w?.y || 0);
      if (wh > 0) allHeights.push(wh);
      if (wy + wh > maxWordBottom) maxWordBottom = wy + wh;
    }
  }

  const imgH = Number(ocrResult.height) > 0 ? Number(ocrResult.height) : Math.max(100, maxWordBottom || lines.length * 40);
  const medianH = computeMedian(allHeights, 16);

  const FEE_OR_BALANCE_RE = /(?:ค่าธรรมเนียม|ธรรมเนียม|\bfee\b|คงเหลือ|\bbalance\b)/i;
  const TIME_OR_ZENY_AFTER_RE = /^\s*(?:น\.|น(?=\s|$)|u\.(?=\s|$)|u(?=\s|$)|n\.(?=\s|$)|am\b|pm\b|utc\b|gmt\b|z(?:\b|$))/i;
  const CURRENCY_LINE_RE = /(?:บาท|THB|฿|บ\.(?=\s|$)|\b(?:unn|un|tm|um|uาท)\b)/i;
  const AMOUNT_LABEL_RE = /(?:จำนวน|ยอดเงิน|ยอดโอน|amount|total|โอนเงิน)/i;
  const DATE_CONTEXT_RE = /(?:\d{1,2}\/\d{1,2}|(?:25|20)\d{2}|(?:ม\.?ค\.?|ก\.?พ\.?|มี\.?ค\.?|เม\.?ย\.?|พ\.?ค\.?|มิ\.?ย\.?|ก\.?ค\.?|ส\.?ค\.?|ก\.?ย\.?|ต\.?ค\.?|พ\.?ย\.?|ธ\.?ค\.?|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b|(?:^|\s)6[5-9](?:\s|$))/i;
  const MONEY_RE = /(?<![0-9.:]|(?<!TH)[A-Za-z])(?:฿|THB)?\s*(\d{1,3}(?:,\d{3})+|\d{1,7})\.(\d{2})(?![0-9.])/gi;

  const candidates = [];

  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i] || {};
    const rawLine = String(ln.text || '');
    const normLine = normalizeOcrNumericSpacing(rawLine);
    if (!normLine) continue;

    if (FEE_OR_BALANCE_RE.test(normLine)) continue;

    const prevLine = i > 0 ? normalizeOcrNumericSpacing(lines[i - 1]?.text || '') : '';
    const prevWords = i > 0 && Array.isArray(lines[i - 1]?.words) ? lines[i - 1].words : [];
    const fallbackY = ((i + 0.5) / Math.max(1, lines.length)) * imgH;
    const prevY = prevWords.length > 0 ? Number(prevWords[0]?.y || 0) : ((i - 0.5) / Math.max(1, lines.length)) * imgH;

    MONEY_RE.lastIndex = 0;
    let m;
    while ((m = MONEY_RE.exec(normLine)) !== null) {
      const intStr = m[1];
      const fracStr = m[2];
      const hasComma = intStr.includes(',');
      const numericToken = `${intStr}.${fracStr}`;
      const amount = Number(`${intStr.replace(/,/g, '')}.${fracStr}`);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) continue;

      const afterText = normLine.slice(m.index + m[0].length);
      if (TIME_OR_ZENY_AFTER_RE.test(afterText)) continue;

      const box = resolveWordBoxForMatch(ln, numericToken, medianH, fallbackY);
      const yCenter = box.y + box.h / 2;
      const yRatio = yCenter / imgH;

      const intVal = parseInt(intStr.replace(/,/g, ''), 10);
      const fracVal = parseInt(fracStr, 10);
      const isTimeLike = !hasComma && intVal >= 0 && intVal <= 23 && fracVal >= 0 && fracVal <= 59;
      const hasDateCtx = DATE_CONTEXT_RE.test(normLine) || (yRatio < 0.25 && /(?:^|\s)6[5-9](?:\s|$)/.test(normLine));
      const hasMoneyHintOnLine = CURRENCY_LINE_RE.test(normLine) || AMOUNT_LABEL_RE.test(normLine);

      if (isTimeLike && hasDateCtx && yRatio < 0.35 && !CURRENCY_LINE_RE.test(normLine)) continue;
      if (isTimeLike && yRatio < 0.22 && !hasMoneyHintOnLine) continue;

      const hasLabelNearPrev = AMOUNT_LABEL_RE.test(prevLine) && Math.abs(box.y - prevY) <= imgH * 0.14;
      const hasLabelHint = AMOUNT_LABEL_RE.test(normLine) || hasLabelNearPrev;
      const hasCurrencyHint = CURRENCY_LINE_RE.test(normLine);

      candidates.push({
        amount: Math.round(amount * 100) / 100,
        rawMatch: numericToken,
        lineText: rawLine.trim(),
        hasComma,
        wholeBaht: fracStr === '00',
        h: box.h,
        y: box.y,
        yRatio,
        hasCurrencyHint,
        hasLabelHint,
        score: 0
      });
    }
  }

  if (candidates.length === 0) {
    return { detected: false, amount: null, confidence: 0, rawMatch: '', lineText: '' };
  }

  const maxH = Math.max(...candidates.map(c => c.h), 1);

  for (const c of candidates) {
    let score = 40;
    if (c.h >= medianH * 1.35) score += 35;
    else if (c.h >= medianH * 1.15) score += 20;
    score += Math.round((c.h / maxH) * 25);

    if (c.hasComma) score += 22;
    if (c.hasCurrencyHint) score += 20;
    if (c.hasLabelHint) score += 25;

    if (c.yRatio >= 0.22 && c.yRatio <= 0.85) score += 15;
    else if (c.yRatio < 0.16) score -= 25;
    else if (c.yRatio > 0.90) score -= 15;

    if (c.wholeBaht) score += 6;

    const hasMuchLargerAbove = candidates.some(o => o !== c && o.h > c.h * 1.25 && o.y < c.y);
    if (hasMuchLargerAbove && c.amount <= 50 && !c.hasLabelHint) {
      score -= 30;
    }

    c.score = score;
  }

  candidates.sort((a, b) => (b.score - a.score) || (b.h - a.h) || (b.amount - a.amount));
  const best = candidates[0];
  if (!best || best.score < MIN_ACCEPT_SCORE) {
    return { detected: false, amount: null, confidence: best ? best.score : 0, rawMatch: '', lineText: '' };
  }

  return {
    detected: true,
    amount: best.amount,
    confidence: Math.min(100, Math.max(0, best.score)),
    rawMatch: best.rawMatch,
    lineText: best.lineText
  };
}

function runWindowsOcrFile(filePath, timeoutMs = 7000) {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', PS_OCR_ENCODED],
      {
        windowsHide: true,
        timeout: Math.max(2000, Number(timeoutMs) || 7000),
        maxBuffer: 2 * 1024 * 1024,
        encoding: 'utf8',
        env: { ...process.env, SLIP_OCR_IMAGE_PATH: filePath }
      },
      (err, stdout) => {
        if (err && !stdout) {
          return resolve({ engineAvailable: false, error: err.message || 'OCR_EXEC_FAILED' });
        }
        try {
          const textOut = String(stdout || '').trim();
          const lastLine = textOut.split(/\r?\n/).filter(Boolean).pop() || '';
          const parsed = JSON.parse(lastLine);
          resolve(parsed && typeof parsed === 'object' ? parsed : { engineAvailable: false, error: 'OCR_BAD_JSON' });
        } catch (parseErr) {
          resolve({ engineAvailable: false, error: parseErr.message || 'OCR_PARSE_FAILED' });
        }
      }
    );
  });
}

async function extractSlipAmountFromDataUrl(dataUrl, { timeoutMs = 7000 } = {}) {
  if (process.platform !== 'win32') {
    return { ok: true, engineAvailable: false, detected: false, amount: null, confidence: 0, rawMatch: '', error: 'NON_WINDOWS' };
  }
  const decoded = decodeDataUrlToBuffer(dataUrl);
  if (!decoded) {
    return { ok: false, engineAvailable: true, detected: false, amount: null, confidence: 0, rawMatch: '', error: 'INVALID_IMAGE_DATA_URL' };
  }
  const tmpName = `nc_slip_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${decoded.ext}`;
  const tmpPath = path.join(os.tmpdir(), tmpName);
  try {
    fs.writeFileSync(tmpPath, decoded.buffer);
    const ocrResult = await runWindowsOcrFile(tmpPath, timeoutMs);
    if (!ocrResult || ocrResult.engineAvailable === false) {
      return {
        ok: true,
        engineAvailable: false,
        detected: false,
        amount: null,
        confidence: 0,
        rawMatch: '',
        error: String(ocrResult?.error || 'OCR_UNAVAILABLE')
      };
    }
    const parsed = extractAmountFromOcrResult(ocrResult);
    return {
      ok: true,
      engineAvailable: true,
      detected: Boolean(parsed.detected),
      amount: parsed.amount,
      confidence: parsed.confidence,
      rawMatch: parsed.rawMatch,
      lineText: parsed.lineText
    };
  } finally {
    try { fs.unlinkSync(tmpPath); } catch (_) {}
  }
}

module.exports = {
  decodeDataUrlToBuffer,
  extractAmountFromOcrResult,
  extractSlipAmountFromDataUrl
};
