// manager/global_item_trade_api.js — Global Multi-Screen Item Trade Consolidation Service
// Sequentially trades matched non-bound items from selected sender screens to one chosen receiver character.
'use strict';

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function unpackEvalResult(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'no-response' };
  if (raw.result && typeof raw.result === 'object') {
    if ('value' in raw.result && raw.result.value && typeof raw.result.value === 'object') {
      return raw.result.value;
    }
    if ('result' in raw.result && raw.result.result && typeof raw.result.result === 'object') {
      return raw.result.result;
    }
    return raw.result;
  }
  if (raw.error || raw.evalError) return { ok: false, error: String(raw.error || raw.evalError) };
  return raw;
}

function matchItemForTradeTerms(item, rawTerms = []) {
  if (!item || item.bound || item.locked || item.tradable === false || item.source === 'equipped') {
    return false;
  }
  const terms = Array.isArray(rawTerms) ? rawTerms : [rawTerms];
  const nm = String(item.name || '').trim().toLowerCase();
  const base = String(item.baseName || '').trim().toLowerCase();
  const id = String(item.id || '').trim().toLowerCase();
  const mkId = String(item.marketKey || '').replace(/^(rune|mat|item|pot):/i, '').trim().toLowerCase();

  for (const raw of terms) {
    const t = String(raw || '').trim().toLowerCase();
    if (!t) continue;
    if (t === '__all_runes__' || t === 'รูนทั้งหมด') {
      if (item.category === 'rune' || id.startsWith('bl_rune_') || mkId.startsWith('bl_rune_')) return true;
      continue;
    }
    if (t === '__all_cards__' || t === 'การ์ดทั้งหมด') {
      if (item.category === 'card' || id.startsWith('bl_card_') || mkId.startsWith('bl_card_')) return true;
      continue;
    }
    if ((id && id === t) || (mkId && mkId === t)) return true;
    if ((nm && nm.includes(t)) || (base && base.includes(t))) return true;
  }
  return false;
}

function resolveRequiredTradeLevel(prepRes) {
  if (prepRes && prepRes.hasPremium) return 1;
  const raw = Number(prepRes?.tradeLevel) || 31;
  return raw === 45 ? 31 : raw;
}

function createGlobalItemTradeService({
  loadProfiles,
  evalProfilePort,
  isProfileWindowOpen,
  activeConsolidationChannels = new Map(),
  staggerMs = 1200
} = {}) {
  const cleanStaggerMs = Math.max(0, Number(staggerMs) || 0);
  const tradeState = {
    active: false,
    cancelled: false,
    taskId: '',
    receiverProfileId: '',
    receiverProfileName: '',
    receiverCharName: '',
    serverName: '',
    itemTerms: [],
    displayQuery: '',
    stepText: '',
    total: 0,
    completed: 0,
    failed: 0,
    skipped: 0,
    totalItemsTraded: 0,
    currentSenderId: null,
    currentSenderName: '',
    currentSenderCharName: '',
    results: [],
    startedAt: 0,
    updatedAt: 0
  };

  function getStatus() {
    return {
      ...tradeState,
      itemTerms: [...tradeState.itemTerms],
      results: tradeState.results.slice(0, 50)
    };
  }

  function cancelItemTrade() {
    tradeState.cancelled = true;
    if (tradeState.active) {
      tradeState.stepText = '⏹️ กำลังหยุดคิวเทรดรวมไอเทมหลังจบคู่ปัจจุบัน...';
    }
    tradeState.updatedAt = Date.now();
    return getStatus();
  }

  async function safeFinishProfile(prof, opts = {}) {
    if (!prof || !prof.debugPort) return;
    const timeoutMs = opts.waitReturnToFarm ? Math.max(16000, (Number(opts.returnTimeoutMs) || 12000) + 4000) : 9000;
    try {
      await evalProfilePort(
        prof.debugPort,
        `(() => {
          const opts = ${JSON.stringify(opts)};
          if (typeof window.__ncConsolidationFinish === 'function') {
            return window.__ncConsolidationFinish(opts);
          }
          window.__isConsolidating = false;
          window.__consolidationPending = false;
          window.__consolidationReceiverMode = false;
          if (opts.resumeBot !== false && !window.__isBotRunning && typeof window.startMasterBot === 'function') {
            try { window.startMasterBot(); } catch (_) {}
          }
          return { ok: true };
        })()`,
        timeoutMs
      );
    } catch (_) {}
  }

  async function runWorkflow({
    taskId,
    receiverProfile,
    senderProfiles,
    itemTerms,
    withdrawFromVault,
    lobbyWaitAfterTrade
  }) {
    let targetCh = 0;
    let lockedCh = 0;
    let receiverCharName = String(receiverProfile.charName || receiverProfile.lastCharName || receiverProfile.name || '').trim();
    let receiverHoppedToSender = false;
    let anySenderSucceededOnCh = false;
    const meetX = 1616;
    const meetY = 2627;

    try {
      tradeState.stepText = `🏕️ กำลังเรียกตัวรับ ${receiverCharName} วาร์ปกลับค่ายตั้งจุดนัดพบ...`;
      tradeState.updatedAt = Date.now();

      const rawRecPrep = await evalProfilePort(
        receiverProfile.debugPort,
        `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: true, claimMail: false, meetX, meetY, warpTimeoutMs: 36000 })}) : { ok: false, error: 'สคริปต์ในเกมยังไม่พร้อม (ลองรีเฟรชจอผู้รับ)' }`,
        44000
      );
      const recPrep = unpackEvalResult(rawRecPrep);
      if (!recPrep || !recPrep.ok) {
        throw new Error(`เตรียมตัวรับไม่สำเร็จ: ${recPrep?.error || 'offline'}`);
      }
      receiverCharName = String(recPrep.name || receiverCharName).trim();
      tradeState.receiverCharName = receiverCharName;
      const recReqLv = resolveRequiredTradeLevel(recPrep);
      if ((Number(recPrep.lv) || 1) < recReqLv) {
        throw new Error(`ตัวรับ (${receiverCharName}) Lv.${recPrep.lv} ต่ำกว่าเกณฑ์เทรด Lv.${recReqLv}`);
      }
      if (recPrep.tradeLockMsg) {
        throw new Error(`ตัวรับ (${receiverCharName}) ติดล็อกเทรด: ${recPrep.tradeLockMsg}`);
      }

      if (tradeState.cancelled) throw new Error('ผู้ใช้ยกเลิกการเทรด');

      targetCh = Number(recPrep.channel) || 1;
      if (activeConsolidationChannels.has(targetCh) && activeConsolidationChannels.get(targetCh) !== taskId) {
        for (let c = 1; c <= 40; c++) {
          if (!activeConsolidationChannels.has(c)) {
            targetCh = c;
            break;
          }
        }
        tradeState.stepText = `🔄 ย้ายตัวรับ ${receiverCharName} ไป CH ${targetCh} เพื่อไม่ชนคิวอื่น...`;
        const rawMvRec = await evalProfilePort(
          receiverProfile.debugPort,
          `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${targetCh}, 28000) : { ok: false, error: 'no-ch-helper' }`,
          34000
        );
        const mvRec = unpackEvalResult(rawMvRec);
        if (!mvRec || !mvRec.ok) {
          throw new Error(`ย้าย CH ตัวรับไม่สำเร็จ: ${mvRec?.error || 'unknown'}`);
        }
        targetCh = Number(mvRec.channel) || targetCh;
      }
      activeConsolidationChannels.set(targetCh, taskId);
      lockedCh = targetCh;

      // Process each sender strictly 1-by-1 sequentially
      for (let i = 0; i < senderProfiles.length; i++) {
        if (tradeState.cancelled) break;
        const sp = senderProfiles[i];
        const spName = String(sp.name || sp.id);
        let sChar = String(sp.charName || sp.lastCharName || spName);

        tradeState.currentSenderId = String(sp.id);
        tradeState.currentSenderName = spName;
        tradeState.currentSenderCharName = sChar;
        tradeState.stepText = `🤝 [${i + 1}/${senderProfiles.length}] เรียก ${spName} (${sChar}) กลับค่ายเพื่อเทรด...`;
        tradeState.updatedAt = Date.now();

        let movedCh = false;
        let originCh = 0;
        let senderSucceeded = false;
        let senderSkipped = false;
        let senderItemsTraded = 0;
        const senderItemNames = [];
        let senderMessage = '';

        try {
          const rawSPrep = await evalProfilePort(
            sp.debugPort,
            `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: false, claimMail: false, meetX: meetX - 18, meetY, warpTimeoutMs: 36000 })}) : { ok: false, error: 'offline' }`,
            44000
          );
          const sPrep = unpackEvalResult(rawSPrep);
          if (!sPrep || !sPrep.ok) {
            throw new Error(`กลับค่ายไม่สำเร็จ: ${sPrep?.error || 'offline'}`);
          }
          sChar = String(sPrep.name || sChar).trim();
          tradeState.currentSenderCharName = sChar;
          originCh = Number(sPrep.channel) || 0;

          const sReqLv = resolveRequiredTradeLevel(sPrep);
          if ((Number(sPrep.lv) || 1) < sReqLv) {
            throw new Error(`เลเวล ${sPrep.lv} ต่ำกว่าเกณฑ์เทรด Lv.${sReqLv}`);
          }
          if (sPrep.tradeLockMsg) {
            throw new Error(sPrep.tradeLockMsg);
          }

          if (tradeState.cancelled) throw new Error('ผู้ใช้ยกเลิก');

          if (withdrawFromVault) {
            tradeState.stepText = `🏦 [${i + 1}/${senderProfiles.length}] ${sChar} ตรวจเบิกไอเทมที่ตรงเงื่อนไขจากคลังร่วม...`;
            tradeState.updatedAt = Date.now();
            await evalProfilePort(
              sp.debugPort,
              `window.__ncConsolidationWithdrawForTrade ? window.__ncConsolidationWithdrawForTrade(0, 0, ${JSON.stringify(itemTerms)}) : { ok: true, withdrawnItems: 0 }`,
              24000
            ).catch(() => null);
          }

          if (originCh !== targetCh) {
            tradeState.stepText = `📡 [${i + 1}/${senderProfiles.length}] ย้าย ${sChar} จาก CH ${originCh || '?'} ➜ CH ${targetCh}...`;
            tradeState.updatedAt = Date.now();
            const rawMvS = await evalProfilePort(
              sp.debugPort,
              `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${targetCh}, 28000) : { ok: false, error: 'no-ch-helper' }`,
              34000
            );
            const mvS = unpackEvalResult(rawMvS);
            if (!mvS || !mvS.ok) {
              if (!receiverHoppedToSender && !anySenderSucceededOnCh && originCh > 0 && originCh !== targetCh && !tradeState.cancelled) {
                tradeState.stepText = `🔄 ${sChar} ติดคูลดาวน์ย้าย CH — ย้ายตัวรับ ${receiverCharName} ไป CH ${originCh} แทน...`;
                const rawRecHop = await evalProfilePort(
                  receiverProfile.debugPort,
                  `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${originCh}, 28000) : { ok: false, error: 'no-ch-helper' }`,
                  34000
                );
                const recHop = unpackEvalResult(rawRecHop);
                if (recHop && recHop.ok) {
                  if (lockedCh && activeConsolidationChannels.get(lockedCh) === taskId) {
                    activeConsolidationChannels.delete(lockedCh);
                  }
                  targetCh = Number(recHop.channel) || originCh;
                  activeConsolidationChannels.set(targetCh, taskId);
                  lockedCh = targetCh;
                  receiverHoppedToSender = true;
                } else {
                  throw new Error(`ย้าย CH ไม่สำเร็จ (${mvS?.error || 'cooldown'})`);
                }
              } else {
                throw new Error(`ย้าย CH ไม่สำเร็จ (${mvS?.error || 'cooldown'})`);
              }
            } else {
              movedCh = true;
            }
          }

          if (tradeState.cancelled) throw new Error('ผู้ใช้ยกเลิก');

          // Trade up to 5 rounds per sender if sender has >12 pieces matching filter
          for (let round = 0; round < 5 && !tradeState.cancelled; round++) {
            tradeState.stepText = `🤝 [${i + 1}/${senderProfiles.length}] เทรด ${sChar} ➜ ${receiverCharName}${round > 0 ? ` (รอบ ${round + 1})` : ''}...`;
            tradeState.updatedAt = Date.now();

            const recPromise = evalProfilePort(
              receiverProfile.debugPort,
              `window.__ncConsolidationTradeReceive ? window.__ncConsolidationTradeReceive(${JSON.stringify(sChar)}, 28000) : { ok: false, error: 'no-recv-helper' }`,
              34000
            ).catch(e => ({ ok: false, error: String(e?.message || e) }));

            await sleep(400);

            const sendPromise = evalProfilePort(
              sp.debugPort,
              `window.__ncConsolidationTradeSend ? window.__ncConsolidationTradeSend(${JSON.stringify(receiverCharName)}, 0, ${JSON.stringify(itemTerms)}) : { ok: false, error: 'no-send-helper' }`,
              34000
            ).catch(e => ({ ok: false, error: String(e?.message || e) }));

            const [rawRec, rawSend] = await Promise.all([recPromise, sendPromise]);
            const recRes = unpackEvalResult(rawRec);
            const sendRes = unpackEvalResult(rawSend);

            if (sendRes && sendRes.skipped) {
              if (round === 0) {
                senderSkipped = true;
                senderMessage = 'ไม่มีไอเทมที่เทรดได้ตรงเงื่อนไข';
              }
              break;
            }
            if (sendRes?.ok && recRes?.ok) {
              const countThisRound = Number(recRes.receivedItemsCount || sendRes.tradedItemsCount || 0);
              senderItemsTraded += countThisRound;
              if (Array.isArray(sendRes.itemNames)) {
                for (const nm of sendRes.itemNames) senderItemNames.push(nm);
              }
              senderSucceeded = true;
              anySenderSucceededOnCh = true;
              if (countThisRound < 12) break;
              await sleep(350);
            } else {
              if (round === 0) {
                throw new Error(`ผู้ส่ง=${sendRes?.error || 'fail'}, ผู้รับ=${recRes?.error || 'fail'}`);
              }
              break;
            }
          }

          if (senderSkipped) {
            tradeState.skipped++;
          } else if (senderSucceeded) {
            tradeState.completed++;
            tradeState.totalItemsTraded += senderItemsTraded;
            senderMessage = `เทรดสำเร็จ ${senderItemsTraded} ชิ้น` + (senderItemNames.length ? ` (${senderItemNames.slice(0, 3).join(', ')}${senderItemNames.length > 3 ? '...' : ''})` : '');
          }
        } catch (err) {
          tradeState.failed++;
          senderMessage = String(err?.message || err || 'ไม่สำเร็จ');
        } finally {
          await safeFinishProfile(sp, {
            resumeBot: true,
            waitReturnToFarm: true,
            returnTimeoutMs: 12000,
            lobbyWaitAfterTrade: Boolean(lobbyWaitAfterTrade && movedCh),
            consolidatedOnChannel: targetCh,
            movedFromChannel: originCh
          });
        }

        tradeState.results.unshift({
          profileId: String(sp.id),
          profileName: spName,
          charName: sChar,
          ok: senderSucceeded || senderSkipped,
          skipped: senderSkipped,
          itemsTraded: senderItemsTraded,
          itemNames: senderItemNames,
          message: senderMessage,
          at: Date.now()
        });
        tradeState.updatedAt = Date.now();

        if (i < senderProfiles.length - 1 && !tradeState.cancelled && cleanStaggerMs > 0) {
          await sleep(cleanStaggerMs);
        }
      }
    } catch (topErr) {
      tradeState.stepText = `⚠️ ${topErr?.message || topErr}`;
      tradeState.results.unshift({
        profileId: String(receiverProfile.id),
        profileName: String(receiverProfile.name || ''),
        charName: receiverCharName,
        ok: false,
        skipped: false,
        itemsTraded: 0,
        itemNames: [],
        message: String(topErr?.message || topErr),
        at: Date.now()
      });
    } finally {
      if (lockedCh && activeConsolidationChannels.get(lockedCh) === taskId) {
        activeConsolidationChannels.delete(lockedCh);
      }
      await safeFinishProfile(receiverProfile, { resumeBot: true, waitReturnToFarm: false });
      tradeState.active = false;
      tradeState.currentSenderId = null;
      tradeState.currentSenderName = '';
      tradeState.currentSenderCharName = '';
      if (tradeState.cancelled) {
        tradeState.stepText = `⏹️ หยุดคิวเทรดแล้ว · รวมส่ง ${tradeState.totalItemsTraded} ชิ้น`;
      } else if (!tradeState.stepText.startsWith('⚠️')) {
        tradeState.stepText = `✅ เทรดรวมไอเทมเสร็จสิ้น! ส่งเข้า ${receiverCharName} รวม ${tradeState.totalItemsTraded} ชิ้น (${tradeState.completed}/${tradeState.total} จอ)`;
      }
      tradeState.updatedAt = Date.now();
    }
  }

  function startItemTrade({
    receiverProfileId,
    senderProfileIds = [],
    itemTerms = [],
    displayQuery = '',
    withdrawFromVault = true,
    lobbyWaitAfterTrade = false
  } = {}) {
    if (tradeState.active) {
      return { success: false, busy: true, error: 'กำลังเทรดรวมไอเทมอยู่ กรุณารอสักครู่หรือกดหยุดก่อน' };
    }
    const profiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
    const recId = String(receiverProfileId || '').trim();
    const receiverProfile = profiles.find(p => p && String(p.id) === recId);
    const isOnline = (p) => (typeof isProfileWindowOpen === 'function' ? Boolean(isProfileWindowOpen(p.id)) : Boolean(p && p.debugPort));
    if (!receiverProfile || !receiverProfile.debugPort || !isOnline(receiverProfile)) {
      return { success: false, error: 'กรุณาเลือกตัวละครผู้รับที่กำลังออนไลน์อยู่' };
    }

    const cleanTerms = Array.from(new Set((Array.isArray(itemTerms) ? itemTerms : [itemTerms]).map(x => String(x || '').trim()).filter(Boolean)));
    if (cleanTerms.length === 0) {
      return { success: false, error: 'กรุณาระบุชื่อหรือหมวดไอเทมที่ต้องการเทรดรวม' };
    }

    const seen = new Set([recId]);
    const senders = [];
    for (const rawSid of (Array.isArray(senderProfileIds) ? senderProfileIds : [])) {
      const sid = String(rawSid || '').trim();
      if (!sid || seen.has(sid)) continue;
      seen.add(sid);
      const sp = profiles.find(p => p && String(p.id) === sid);
      if (sp && sp.debugPort && isOnline(sp)) senders.push(sp);
    }
    if (senders.length === 0) {
      return { success: false, error: 'ไม่พบจอตัวส่งที่ออนไลน์อยู่' };
    }

    const taskId = `gitrade_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    tradeState.active = true;
    tradeState.cancelled = false;
    tradeState.taskId = taskId;
    tradeState.receiverProfileId = recId;
    tradeState.receiverProfileName = String(receiverProfile.name || recId);
    tradeState.receiverCharName = String(receiverProfile.charName || receiverProfile.lastCharName || receiverProfile.name || recId);
    tradeState.serverName = String(receiverProfile.serverName || '');
    tradeState.itemTerms = cleanTerms;
    tradeState.displayQuery = String(displayQuery || cleanTerms[0] || '').trim();
    tradeState.stepText = `🚀 เริ่มคิวเทรดรวมไอเทม "${tradeState.displayQuery}" (${senders.length} จอ ➜ ${tradeState.receiverCharName})...`;
    tradeState.total = senders.length;
    tradeState.completed = 0;
    tradeState.failed = 0;
    tradeState.skipped = 0;
    tradeState.totalItemsTraded = 0;
    tradeState.currentSenderId = null;
    tradeState.currentSenderName = '';
    tradeState.currentSenderCharName = '';
    tradeState.results = [];
    tradeState.startedAt = Date.now();
    tradeState.updatedAt = Date.now();

    void runWorkflow({
      taskId,
      receiverProfile,
      senderProfiles: senders,
      itemTerms: cleanTerms,
      withdrawFromVault: withdrawFromVault !== false,
      lobbyWaitAfterTrade: Boolean(lobbyWaitAfterTrade)
    });

    return { success: true, status: getStatus() };
  }

  return {
    startItemTrade,
    getStatus,
    cancelItemTrade,
    _internal: { tradeState }
  };
}

module.exports = {
  createGlobalItemTradeService,
  matchItemForTradeTerms
};
