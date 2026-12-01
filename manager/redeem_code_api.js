'use strict';

const crypto = require('crypto');

const REQUEST_ID_RE = /^[A-Za-z0-9-]{8,64}$/;
const MAX_CODE_LENGTH = 64;
const DEFAULT_CONCURRENCY = 3;
const DEFAULT_STAGGER_MS = 300;
const RPC_TIMEOUT_MS = 15000;
const EVAL_TIMEOUT_MS = 18000;
const MAX_RETAINED_RUNS = 20;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function makeRequestId() {
  try {
    const id = crypto.randomUUID();
    if (REQUEST_ID_RE.test(id)) return id;
  } catch (_) {}
  return ('rc' + Date.now().toString(36) + crypto.randomBytes(12).toString('hex')).slice(0, 32);
}

function unpackEvalResult(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'ไม่ได้รับการตอบกลับจากจอเกม' };
  if (raw.result && typeof raw.result === 'object') {
    if ('value' in raw.result && raw.result.value && typeof raw.result.value === 'object') {
      return raw.result.value;
    }
    return raw.result;
  }
  if (raw.error || raw.evalError) return { ok: false, error: String(raw.error || raw.evalError) };
  return raw;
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

function buildRedeemEvalCode(code, requestId) {
  const safeCode = JSON.stringify(String(code || ''));
  const safeReqId = JSON.stringify(String(requestId || ''));
  return `(async () => {
    try {
      const NC = window.NC;
      const O = NC?.Online;
      const G = NC?.game;
      const p = G?.player;
      const charName = String(p?.name || window.getCharacterName?.() || '').trim();
      const lv = Math.max(0, Math.floor(Number(p?.lv || 0) || 0));
      const serverName = String(O?.server?.name || O?.server?.id || window.__authConfig?.serverName || '').trim();

      if (!O || !O.session || typeof O.rpc !== 'function') {
        return {
          ok: false,
          status: 'failed',
          reason: 'not_logged_in',
          keepRequestId: false,
          message: 'ยังไม่เข้าสู่ระบบเกม (หน้าล็อกอินหรือกำลังโหลด)',
          charName,
          lv,
          serverName
        };
      }

      const fmtAt = (iso) => {
        try {
          const d = new Date(iso);
          if (isNaN(d)) return '';
          return d.toLocaleString('th-TH', {
            day: 'numeric', month: 'short', year: 'numeric',
            hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Bangkok'
          }) + ' น. (เวลาไทย)';
        } catch (_) { return ''; }
      };
      const fmtDay = (iso) => {
        try {
          const d = new Date(iso);
          return isNaN(d) ? '' : d.toLocaleDateString('th-TH', {
            day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok'
          });
        } catch (_) { return ''; }
      };

      const fallbackRefusalText = (reason, detail) => {
        const d = detail || {};
        switch (String(reason || '')) {
          case 'not_valid': return 'โค้ดไม่ถูกต้อง ตรวจตัวอักษรแล้วลองอีกครั้ง';
          case 'invite_code': return 'นี่คือโค้ดชวนเพื่อน ไม่ใช่โค้ดรับของ ใส่ได้ตอนสมัครบัญชี';
          case 'locked': return 'ใส่โค้ดผิดหลายครั้งเกินไป ลองใหม่ได้ตอน ' + (fmtAt(d.until) || 'ภายหลัง');
          case 'not_started': return 'โค้ดนี้ยังไม่เปิดใช้ เปิดตอน ' + (fmtAt(d.starts_at) || 'ภายหลัง');
          case 'ended': return 'โค้ดนี้หมดเวลาใช้แล้ว';
          case 'not_available': return 'โค้ดนี้ยังใช้ไม่ได้ตอนนี้';
          case 'wrong_server': return 'โค้ดนี้ใช้ไม่ได้กับเซิร์ฟเวอร์นี้';
          case 'already_redeemed': return 'บัญชีนี้ใช้โค้ดนี้ไปแล้วเมื่อ ' + (fmtAt(d.at) || 'ก่อนหน้านี้');
          case 'used': return 'โค้ดนี้ถูกใช้ไปแล้ว';
          case 'revoked': return 'โค้ดนี้ถูกยกเลิกแล้ว';
          case 'limit_reached': return 'โค้ดนี้ถูกใช้ครบจำนวนแล้ว';
          case 'account_held': return 'บัญชีนี้ถูกระงับไว้ จึงใส่โค้ดไม่ได้';
          case 'account_deleted': return 'บัญชีนี้ถูกลบหรืออยู่ระหว่างขอลบ จึงใส่โค้ดไม่ได้';
          case 'unavailable': return 'ตอนนี้ใช้โค้ดไม่ได้ ลองใหม่อีกครั้ง';
          case 'not_eligible': {
            if (d.reason === 'level') return 'โค้ดนี้ต้องมีตัวละครเลเวล ' + Number(d.min_level || 0).toLocaleString('th-TH') + ' ขึ้นไป';
            if (d.reason === 'account_age') {
              const a = d.created_from ? fmtDay(d.created_from) : '';
              const b = d.created_until ? fmtDay(d.created_until) : '';
              if (a && b) return 'โค้ดนี้สำหรับบัญชีที่สร้างตั้งแต่ ' + a + ' ถึง ' + b + ' เท่านั้น';
              if (a) return 'โค้ดนี้สำหรับบัญชีที่สร้างตั้งแต่ ' + a + ' เป็นต้นไปเท่านั้น';
              if (b) return 'โค้ดนี้สำหรับบัญชีที่สร้างก่อนหรือในวันที่ ' + b + ' เท่านั้น';
              return 'โค้ดนี้สำหรับบัญชีที่สร้างในช่วงเวลาหนึ่งเท่านั้น';
            }
            return 'โค้ดนี้สำหรับผู้เล่นที่เข้ามาผ่านสายชวนบางสายเท่านั้น';
          }
          default: return 'ใช้โค้ดนี้ไม่ได้';
        }
      };

      const codeText = ${safeCode};
      const reqId = ${safeReqId};
      let r = null;
      try {
        r = await Promise.race([
          Promise.resolve(O.rpc('nc_code', { code: codeText, requestId: reqId })),
          new Promise((_, rej) => setTimeout(() => rej(new Error('หมดเวลารอตอบกลับจากเซิร์ฟเวอร์เกม (15 วิ)')), ${RPC_TIMEOUT_MS}))
        ]);
      } catch (e) {
        const msg = String(e?.message || e || '').trim();
        const isRateLimit = /ถี่เกินไป/.test(msg);
        return {
          ok: false,
          status: 'failed',
          reason: isRateLimit ? 'rate_limited' : 'rpc_error',
          keepRequestId: true,
          message: isRateLimit ? msg : (msg || 'ตรวจโค้ดไม่ได้ในตอนนี้ ลองกดอีกครั้งในอีกสักครู่'),
          charName,
          lv,
          serverName
        };
      }

      if (!r || !r.available) {
        return {
          ok: false,
          status: 'failed',
          reason: 'closed',
          keepRequestId: false,
          message: 'ระบบโค้ดยังไม่เปิดตอนนี้ ลองใหม่อีกครั้งภายหลัง',
          charName,
          lv,
          serverName
        };
      }

      if (r.retry) {
        return {
          ok: false,
          status: 'failed',
          reason: 'retry',
          keepRequestId: true,
          message: 'ตรวจโค้ดไม่ได้ในตอนนี้ ลองกดอีกครั้งในอีกสักครู่',
          charName,
          lv,
          serverName
        };
      }

      if (r.ok) {
        const red = r.redeemed || {};
        const rewardName = String(red.name_th || red.name_en || codeText).trim();
        const rewardItems = Array.isArray(red.components)
          ? red.components.map((c) => {
              const label = String(c?.name || c?.item_id || c?.type || '').trim();
              const rawAmt = (c?.type === 'gems' || c?.type === 'gold') ? c?.amount : c?.qty;
              const amt = Number(rawAmt || 0);
              return label ? (amt > 0 ? (label + ' ×' + amt.toLocaleString('th-TH')) : label) : '';
            }).filter(Boolean)
          : [];
        try {
          NC?.HUD?.log?.('🎁 Redeem Code ' + codeText + ' สำเร็จ: ' + rewardName + ' (ส่งเข้าจดหมายแล้ว)', 'item');
        } catch (_) {}
        return {
          ok: true,
          status: 'success',
          reason: 'ok',
          keepRequestId: false,
          message: 'ได้รับโค้ด ' + rewardName + ' แล้ว (ส่งเข้ากล่องจดหมาย)',
          rewardName,
          rewardItems,
          charName,
          lv,
          serverName
        };
      }

      const reason = String(r.reason || 'unknown');
      const msgText = (typeof NC?.CodeWin?.refusalText === 'function')
        ? String(NC.CodeWin.refusalText(reason, r.detail || {}, false) || '')
        : '';
      const finalMsg = msgText || fallbackRefusalText(reason, r.detail || {});
      if (reason === 'already_redeemed') {
        return {
          ok: false,
          status: 'already_redeemed',
          reason,
          keepRequestId: false,
          message: finalMsg,
          charName,
          lv,
          serverName
        };
      }
      return {
        ok: false,
        status: 'failed',
        reason,
        keepRequestId: false,
        message: finalMsg,
        charName,
        lv,
        serverName
      };
    } catch (err) {
      return {
        ok: false,
        status: 'failed',
        reason: 'eval_exception',
        keepRequestId: true,
        message: String(err?.message || err || 'เกิดข้อผิดพลาดในการส่งโค้ด')
      };
    }
  })()`;
}

function createRedeemCodeApi(deps = {}) {
  const {
    loadProfiles,
    evalProfilePort,
    isProfileRunning,
    getClientLiveState,
    concurrency = DEFAULT_CONCURRENCY,
    staggerMs = DEFAULT_STAGGER_MS
  } = deps;

  const runs = new Map();
  let latestRunId = '';

  function pruneOldRuns() {
    if (runs.size <= MAX_RETAINED_RUNS) return;
    const sorted = Array.from(runs.values()).sort((a, b) => Number(a.startedAt || 0) - Number(b.startedAt || 0));
    while (runs.size > MAX_RETAINED_RUNS && sorted.length) {
      const oldest = sorted.shift();
      if (oldest && oldest.runId !== latestRunId) {
        runs.delete(oldest.runId);
      }
    }
  }

  function snapshotProfileMeta(p) {
    const live = (typeof getClientLiveState === 'function') ? getClientLiveState(p) : null;
    const online = Boolean(p && p.debugPort && (typeof isProfileRunning === 'function' ? isProfileRunning(p) : p.running));
    const charName = String(live?.charName || live?.name || p?.lastCharName || '').trim();
    const lv = Math.max(0, Math.floor(Number(live?.lv ?? p?.lastLv ?? 0) || 0));
    const serverName = String(live?.serverName || p?.serverName || p?.lastServerName || '').trim();
    const inWorld = Boolean(online && live && live.mapId);
    return {
      profileId: String(p?.id || ''),
      profileName: String(p?.name || p?.id || ''),
      charName,
      lv,
      serverName,
      debugPort: Number(p?.debugPort || 0) || 0,
      online,
      inWorld
    };
  }

  function recomputeRunCounts(run) {
    let done = 0;
    let successCount = 0;
    let alreadyCount = 0;
    let failedCount = 0;
    for (const r of run.results) {
      if (r.status === 'pending' || r.status === 'running') continue;
      done++;
      if (r.status === 'success') successCount++;
      else if (r.status === 'already_redeemed') alreadyCount++;
      else failedCount++;
    }
    run.done = done;
    run.successCount = successCount;
    run.alreadyCount = alreadyCount;
    run.failedCount = failedCount;
  }

  function serializeRun(run) {
    if (!run) return null;
    return {
      runId: run.runId,
      code: run.code,
      status: run.status,
      startedAt: run.startedAt,
      finishedAt: run.finishedAt,
      total: run.total,
      done: run.done,
      successCount: run.successCount,
      alreadyCount: run.alreadyCount,
      failedCount: run.failedCount,
      results: run.results.map(r => ({
        profileId: r.profileId,
        profileName: r.profileName,
        charName: r.charName,
        lv: r.lv,
        serverName: r.serverName,
        debugPort: r.debugPort,
        status: r.status,
        reason: r.reason,
        message: r.message,
        rewardName: r.rewardName || '',
        rewardItems: Array.isArray(r.rewardItems) ? r.rewardItems.slice() : [],
        requestId: r.requestId,
        keepRequestId: Boolean(r.keepRequestId),
        finishedAt: r.finishedAt || 0
      }))
    };
  }

  async function processSingleTarget(run, row) {
    if (!row.online || !row.debugPort) {
      row.status = 'failed';
      row.reason = 'offline';
      row.keepRequestId = false;
      row.message = 'จอเกมออฟไลน์หรือยังไม่ได้เปิดจอ';
      row.finishedAt = Date.now();
      recomputeRunCounts(run);
      return;
    }

    row.status = 'running';
    try {
      const raw = await evalProfilePort(row.debugPort, buildRedeemEvalCode(run.code, row.requestId), EVAL_TIMEOUT_MS);
      const res = unpackEvalResult(raw);
      if (res.charName) row.charName = String(res.charName).trim();
      if (Number(res.lv) > 0) row.lv = Math.floor(Number(res.lv));
      if (res.serverName) row.serverName = String(res.serverName).trim();

      if (res.status === 'success' || res.ok === true) {
        row.status = 'success';
        row.reason = String(res.reason || 'ok');
        row.keepRequestId = false;
        row.rewardName = String(res.rewardName || run.code);
        row.rewardItems = Array.isArray(res.rewardItems) ? res.rewardItems.slice() : [];
        row.message = String(res.message || ('ได้รับโค้ด ' + row.rewardName + ' แล้ว'));
      } else if (res.status === 'already_redeemed') {
        row.status = 'already_redeemed';
        row.reason = 'already_redeemed';
        row.keepRequestId = false;
        row.message = String(res.message || 'บัญชีนี้ใช้โค้ดนี้ไปแล้ว');
      } else {
        row.status = 'failed';
        row.reason = String(res.reason || 'eval_failed');
        // Keep same requestId on transport/unknown/rate-limit/retry errors so retries stay idempotent
        row.keepRequestId = ('keepRequestId' in res) ? Boolean(res.keepRequestId) : true;
        row.message = String(res.message || res.error || 'กรอกโค้ดไม่สำเร็จ');
      }
    } catch (e) {
      row.status = 'failed';
      row.reason = 'port_eval_error';
      row.keepRequestId = true;
      row.message = String(e?.message || e || 'เชื่อมต่อหน้าต่างเกมไม่สำเร็จ');
    } finally {
      row.finishedAt = Date.now();
      recomputeRunCounts(run);
    }
  }

  function startWorkerPool(run) {
    const queue = run.results.filter(r => r.status === 'pending');
    let nextIdx = 0;
    const workerCount = Math.max(1, Math.min(Number(concurrency) || DEFAULT_CONCURRENCY, queue.length || 1));

    const workers = Array.from({ length: workerCount }, async (_, workerIdx) => {
      if (workerIdx > 0 && staggerMs > 0) {
        await sleep(workerIdx * Math.min(180, staggerMs));
      }
      while (nextIdx < queue.length) {
        const myIdx = nextIdx++;
        const row = queue[myIdx];
        await processSingleTarget(run, row);
        if (nextIdx < queue.length && staggerMs > 0) {
          await sleep(staggerMs);
        }
      }
    });

    Promise.all(workers).then(() => {
      recomputeRunCounts(run);
      run.status = 'done';
      run.finishedAt = Date.now();
    }).catch(() => {
      recomputeRunCounts(run);
      run.status = 'done';
      run.finishedAt = Date.now();
    });
  }

  async function handleRoute(req, res, pathname, parsedUrl, sendJSON) {
    if (!pathname.startsWith('/api/redeem-code')) return false;

    try {
      if (pathname === '/api/redeem-code/targets' && req.method === 'GET') {
        const allProfs = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
        const metas = allProfs.map(snapshotProfileMeta);
        metas.sort((a, b) => (b.online ? 1 : 0) - (a.online ? 1 : 0));
        const onlineCount = metas.filter(m => m.online).length;
        sendJSON({
          success: true,
          totalProfiles: metas.length,
          onlineCount,
          profiles: metas
        });
        return true;
      }

      if (pathname === '/api/redeem-code/run' && req.method === 'POST') {
        const body = await readJsonBody(req, 65536);
        const code = String(body?.code || '').trim();
        if (!code) {
          sendJSON({ success: false, error: 'กรุณาพิมพ์ Redeem Code ก่อนส่ง' }, 400);
          return true;
        }
        if (code.length > MAX_CODE_LENGTH) {
          sendJSON({ success: false, error: `โค้ดยาวเกินกำหนด (สูงสุด ${MAX_CODE_LENGTH} ตัวอักษร)` }, 400);
          return true;
        }

        const allProfs = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
        const byId = new Map(allProfs.map(p => [String(p?.id || ''), p]));
        const providedReqIds = (body?.requestIds && typeof body.requestIds === 'object') ? body.requestIds : {};
        let targets = [];

        if (Array.isArray(body?.profileIds) && body.profileIds.length > 0) {
          const seen = new Set();
          for (const rawId of body.profileIds) {
            const pid = String(rawId || '').trim();
            if (!pid || seen.has(pid)) continue;
            seen.add(pid);
            const prof = byId.get(pid);
            if (prof) {
              targets.push(snapshotProfileMeta(prof));
            } else {
              targets.push({
                profileId: pid,
                profileName: pid,
                charName: '',
                lv: 0,
                serverName: '',
                debugPort: 0,
                online: false,
                inWorld: false
              });
            }
          }
        } else {
          targets = allProfs.map(snapshotProfileMeta).filter(m => m.online && m.debugPort > 0);
        }

        if (targets.length === 0) {
          sendJSON({ success: false, error: 'ไม่พบจอเกมที่กำลังเปิดอยู่ กรุณาเปิดจอเกมก่อนส่งโค้ด' }, 400);
          return true;
        }

        pruneOldRuns();
        const runId = 'rc_' + crypto.randomBytes(6).toString('hex');
        const run = {
          runId,
          code,
          status: 'running',
          startedAt: Date.now(),
          finishedAt: 0,
          total: targets.length,
          done: 0,
          successCount: 0,
          alreadyCount: 0,
          failedCount: 0,
          results: targets.map(t => {
            const rawReqId = String(providedReqIds[t.profileId] || '').trim();
            const requestId = REQUEST_ID_RE.test(rawReqId) ? rawReqId : makeRequestId();
            if (!t.online || !t.debugPort) {
              return {
                ...t,
                status: 'failed',
                reason: 'offline',
                keepRequestId: false,
                message: 'จอเกมออฟไลน์หรือยังไม่ได้เปิดจอ',
                rewardName: '',
                rewardItems: [],
                requestId,
                finishedAt: Date.now()
              };
            }
            return {
              ...t,
              status: 'pending',
              reason: '',
              keepRequestId: false,
              message: 'รอคิวส่งโค้ด...',
              rewardName: '',
              rewardItems: [],
              requestId,
              finishedAt: 0
            };
          })
        };

        recomputeRunCounts(run);
        runs.set(runId, run);
        latestRunId = runId;

        if (run.results.some(r => r.status === 'pending')) {
          startWorkerPool(run);
        } else {
          run.status = 'done';
          run.finishedAt = Date.now();
        }

        sendJSON({ success: true, run: serializeRun(run) });
        return true;
      }

      if (pathname === '/api/redeem-code/status' && req.method === 'GET') {
        const reqRunId = String(parsedUrl?.searchParams?.get('runId') || latestRunId || '').trim();
        const run = reqRunId ? runs.get(reqRunId) : null;
        if (!run) {
          sendJSON({ success: false, error: 'ไม่พบประวัติการส่ง Redeem Code' }, 404);
          return true;
        }
        sendJSON({ success: true, run: serializeRun(run) });
        return true;
      }

      sendJSON({ success: false, error: 'NOT_FOUND' }, 404);
      return true;
    } catch (e) {
      const code = (e && Number(e.status) >= 400 && Number(e.status) < 600) ? Number(e.status) : 500;
      sendJSON({ success: false, error: e?.message || 'เกิดข้อผิดพลาดในการส่ง Redeem Code' }, code);
      return true;
    }
  }

  return {
    handleRoute,
    _internal: { makeRequestId, buildRedeemEvalCode }
  };
}

module.exports = { createRedeemCodeApi, REQUEST_ID_RE };
