// manager/nc_consolidation_engine.js — 100% Native Nightcamp Coin & Item Consolidation Engine
// Flow:
//   Step 1: Pause bots + Claim Market Mail (nc_mail_claim_all) + Warp to camp + Open Shared Vault
//   Step 2: Calculate exact transferable coins (freeGold + vaultCoins) + Withdraw shortfall & selected items from Vault
//   Step 3: Lock Receiver's camp CH (zero unnecessary CH switch unless another IP-group task uses it)
//   Step 4: Move Senders on different CHs to Receiver's CH (handles 5-min server cooldown gracefully)
//   Step 5: Sequential P2P xtrade (Receiver listens + Sender walks close, offers coins & items, both ok -> done) + Auto-Resume Bots!

'use strict';

const { executeMarketFallbackTransfer } = require('./nc_market_fallback_transfer');

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function unpackEvalResult(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'no-response' };
  if (raw.result && typeof raw.result === 'object') return raw.result;
  if (raw.error || raw.evalError) return { ok: false, error: String(raw.error || raw.evalError) };
  return raw;
}

async function runNightcampConsolidationWorkflow(ctx) {
  const {
    taskId,
    task,
    receiverProfile,
    senderProfiles,
    receiverIpKey,
    keepZeny,
    roundHundredK,
    lobbyWaitAfterTrade = true,
    getOccupiedChannelsForServer,
    tradeItemsEnabled,
    tradeItemsList,
    calcSenderTransferZeny,
    evalProfilePort,
    isTaskAborted,
    setTaskStep,
    markSenderCompleted,
    logTask,
    consolidationState,
    activeConsolidationChannels,
    ipGroupBadgeText,
    marketFallbackOnChFail = false,
    marketOnlyMode = false,
    ourCharNamesLowerSet = new Set(),
    marketTransferFn = executeMarketFallbackTransfer
  } = ctx;

  let groupTransferredZeny = 0;
  let groupTransferredItems = 0;
  let groupMarketGrossZeny = 0;
  let groupMarketTaxZeny = 0;
  let groupMarketNetZeny = 0;
  let p2pSucceededCount = 0;
  let marketSucceededCount = 0;
  const failedSenders = [];
  const marketTransfers = [];
  let receiverCharName = receiverProfile.lastCharName || receiverProfile.name;
  const finishedProfileIds = new Set();
  const movedSendersInfo = new Map(); // profileId -> { movedFromChannel, consolidatedOnChannel }

  const recordFailedSender = (senderObj, reasonText, chFailed = false) => {
    if (!senderObj || !senderObj.profile) return;
    const pid = String(senderObj.profile.id || '');
    if (failedSenders.some(f => f.profileId === pid)) return;
    const item = {
      profileId: pid,
      name: String(senderObj.profile.name || pid),
      charName: String(senderObj.charName || senderObj.profile.lastCharName || senderObj.profile.name || pid),
      serverKey: String(senderObj.profile.serverKey || receiverProfile.serverKey || ''),
      serverLabel: String(senderObj.profile.serverLabel || receiverProfile.serverLabel || ''),
      channel: Number(senderObj.originChannel || senderObj.channel || 0) || null,
      transferCoins: Math.max(0, Number(senderObj.transferCoins || 0)),
      reason: String(reasonText || 'ไม่สำเร็จ'),
      chFailed: Boolean(chFailed),
      receiverProfileId: String(receiverProfile.id || ''),
      receiverName: String(receiverProfile.name || ''),
      receiverCharName: String(receiverCharName || receiverProfile.lastCharName || receiverProfile.name || '')
    };
    failedSenders.push(item);
    if (consolidationState && Array.isArray(consolidationState.failedSenders)) {
      if (!consolidationState.failedSenders.some(f => f.profileId === pid)) {
        consolidationState.failedSenders.push(item);
      }
    }
  };

  const applyMarketSuccess = (senderObj, mktRes) => {
    const gross = Math.max(0, Number(mktRes?.grossCoins || 0));
    const tax = Math.max(0, Number(mktRes?.taxCoins || 0));
    const net = Math.max(0, Number(mktRes?.netCoins || 0));
    const taxPct = Number(mktRes?.taxPct || 15);
    groupTransferredZeny += net;
    groupMarketGrossZeny += gross;
    groupMarketTaxZeny += tax;
    groupMarketNetZeny += net;
    marketSucceededCount += 1;
    task.transferredZeny = groupTransferredZeny;
    if (consolidationState) {
      consolidationState.totalTransferredZeny = (consolidationState.totalTransferredZeny || 0) + net;
      consolidationState.totalMarketGrossZeny = (consolidationState.totalMarketGrossZeny || 0) + gross;
      consolidationState.totalMarketTaxZeny = (consolidationState.totalMarketTaxZeny || 0) + tax;
      consolidationState.totalMarketNetZeny = (consolidationState.totalMarketNetZeny || 0) + net;
      consolidationState.marketSucceededCount = (consolidationState.marketSucceededCount || 0) + 1;
    }
    const txItem = {
      senderProfileId: String(senderObj.profile.id || ''),
      senderName: String(senderObj.profile.name || ''),
      senderCharName: String(senderObj.charName || senderObj.profile.name || ''),
      receiverProfileId: String(receiverProfile.id || ''),
      receiverName: String(receiverProfile.name || ''),
      receiverCharName: String(receiverCharName || ''),
      grossCoins: gross,
      taxPct,
      taxCoins: tax,
      netCoins: net,
      trancheCount: Number(mktRes?.trancheCount || 1),
      tranches: Array.isArray(mktRes?.tranches) ? mktRes.tranches : []
    };
    marketTransfers.push(txItem);
    if (consolidationState && Array.isArray(consolidationState.marketTransfers)) {
      consolidationState.marketTransfers.push(txItem);
    }
    markSenderCompleted(senderObj.profile.id);
  };

  const safeFinishProfile = async (prof, opts = {}) => {
    if (!prof || !prof.debugPort || finishedProfileIds.has(prof.id)) return;
    finishedProfileIds.add(prof.id);
    const evalTimeoutMs = opts.waitReturnToFarm ? Math.max(18000, (Number(opts.returnTimeoutMs) || 14000) + 5000) : 10000;
    try {
      await evalProfilePort(
        prof.debugPort,
        `(() => {
          const opts = ${JSON.stringify(opts)};
          if (window.__ncConsolidationFinish && (!opts.lobbyWaitAfterTrade || window.__ncPostTradeHoldSupported)) {
            return window.__ncConsolidationFinish(opts);
          }
          window.__isConsolidating = false;
          window.__consolidationPending = false;
          window.__consolidationReceiverMode = false;
          if (opts.lobbyWaitAfterTrade) {
            try {
              const cdLeft = (typeof window.getChannelSwitchCooldownLeftMs === 'function') ? Math.max(0, Number(window.getChannelSwitchCooldownLeftMs() || 0)) : 0;
              const waitMs = Math.max(cdLeft + 6000, Number(opts.lobbyWaitMs) || 306000) + 2000 + Math.floor(Math.random() * 8000);
              const hold = {
                active: true,
                startedAt: Date.now(),
                untilAt: Date.now() + waitMs,
                avoidChannel: Number(opts.consolidatedOnChannel) || 0,
                preferredChannel: Number(opts.movedFromChannel) || 0,
                avoidChannels: Array.isArray(opts.avoidChannels) ? opts.avoidChannels : [],
                chosenChannel: 0,
                resumeBot: opts.resumeBot !== false,
                reason: 'post_trade_cooldown',
                updatedAt: Date.now()
              };
              window.__isBotRunning = false;
              localStorage.setItem('pelican_bot_running', opts.resumeBot !== false ? 'true' : 'false');
              localStorage.setItem('pelican_post_trade_lobby_hold_v1', JSON.stringify(hold));
              try { if (window.NC?.QuestAuto?.on) window.NC.QuestAuto.stop?.('Post-Trade Lobby Hold'); } catch (_) {}
              try { if (window.NC?.Auto?.on) { if (typeof window.NC.Auto.stop === 'function') window.NC.Auto.stop(window.NC.game); else window.NC.Auto.toggle?.(window.NC.game); } } catch (_) {}
              try { if (window.NC?.Travel?.on) window.NC.Travel.stop?.(''); } catch (_) {}
              setTimeout(async () => {
                try { if (window.NC?.Online?.socket?.open && window.NC?.Online?.matchId) await window.NC.Online.socket.leaveMatch(window.NC.Online.matchId); } catch (_) {}
                try { window.NC?.Online?.forgetMachine?.(); } catch (_) {}
                try { window.NC?.Online?.stop?.(); } catch (_) {}
                try { const U = window.NC?.OnlineUpdate; if (U && typeof U.leave === 'function') U.leave(); else window.location.reload(); } catch (_) { window.location.reload(); }
              }, 260);
              return { ok: true, enteredLobbyHold: true, untilAt: hold.untilAt };
            } catch (_) {}
          }
          if (opts.resumeBot && !window.__isBotRunning && typeof window.startMasterBot === 'function') window.startMasterBot();
          return { ok: true };
        })()`,
        evalTimeoutMs
      );
    } catch (_) {}
  };

  try {
    // -------------------------------------------------------------
    // STEP 1: เตรียมเฉพาะ "ตัวรับเงิน" วาร์ปกลับค่ายหน้าลุงโกโก้ & ตั้งจุดนัดพบ (CH)
    //         (ส่วนจอผู้โอนทั้งหมดยังคงฟาร์มอยู่ในแมพฟาร์มตามปกติ และจะถูกเรียกมาทีละ 2 ตัว = รวมตัวรับเป็น 3 ตัว)
    // -------------------------------------------------------------
    setTaskStep(1, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}เตรียมตัวรับเงิน ${receiverProfile.name} วาร์ปกลับค่ายหน้าลุงโกโก้ (ทยอยเรียกผู้โอนทีละ 2 ตัว)...`);
    const meetX = 1616;
    const meetY = 2627;

    let recPrep = null;
    try {
      const rawRecPrep = await evalProfilePort(
        receiverProfile.debugPort,
        `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: true, claimMail: true, meetX, meetY, warpTimeoutMs: 36000 })}) : { ok: false, error: 'bot-too-old-reload-required' }`,
        44000
      );
      recPrep = unpackEvalResult(rawRecPrep);
    } catch (e) {
      recPrep = { ok: false, error: String(e?.message || e) };
    }

    if (isTaskAborted()) throw new Error('ผู้ใช้สั่งยกเลิกกระบวนการรวมเงิน');

    if (!recPrep || !recPrep.ok) {
      throw new Error(`ตัวรับเงิน (${receiverProfile.name}) เตรียมความพร้อมไม่สำเร็จ: ${recPrep?.error || 'unknown'}`);
    }
    receiverCharName = recPrep.name || receiverCharName;
    task.receiverName = receiverCharName;
    const rawRecReqLv = Number(recPrep.tradeLevel) || (recPrep.hasPremium ? 1 : 31);
    const recReqLv = recPrep.hasPremium ? 1 : (rawRecReqLv === 45 ? 31 : rawRecReqLv);
    if (!recPrep.hasPremium && (recPrep.lv || 1) < recReqLv) {
      throw new Error(`ตัวรับเงิน (${receiverCharName}) เลเวล ${recPrep.lv} ต่ำกว่าเกณฑ์เทรด Lv.${recReqLv} (ต้องเลเวล Lv.${recReqLv}+ จึงจะเทรดได้)`);
    }
    if (recPrep.tradeLockMsg) {
      throw new Error(`ตัวรับเงิน (${receiverCharName}) ติดล็อกการเทรด: ${recPrep.tradeLockMsg}`);
    }
    if (recPrep.claimedDelta > 0) {
      logTask(`🛒 ตัวรับ ${receiverCharName} รับเงินจากตลาดกลางเพิ่ม +${recPrep.claimedDelta.toLocaleString()} g`, 'success');
    }
    logTask(`🏕️ ตัวรับ ${receiverCharName} พร้อมที่ค่ายกลางป่า (CH ${recPrep.channel || '?'}) · ติดตัว ${(recPrep.freeGold || 0).toLocaleString()}g + คลังร่วม ${(recPrep.vaultCoins || 0).toLocaleString()}g`, 'info');

    // ตั้งจุดนัดพบ (CH) ของตัวรับก่อนเริ่มเรียกผู้โอน (ยกเว้นโหมดตลาดกลางล้วน ไม่ต้องย้าย/ล็อก CH)
    let receiverOriginCh = Number(recPrep.channel) || 1;
    let receiverHoppedToSender = false;
    let targetCh = Number(recPrep.channel) || 1;
    if (marketOnlyMode) {
      setTaskStep(2, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}ตั้งตัวรับ ${receiverCharName} ประจำจุดตลาดกลางลุงโกโก้...`);
      task.targetChannel = targetCh;
      logTask(`🛒 [โหมดรวมเงินผ่านตลาดกลาง] ตัวรับ ${receiverCharName} พร้อมที่ค่ายกลางป่า (ไม่ต้องย้าย CH) — กำลังเรียกผู้โอนเฉพาะจอที่เลือก...`, 'info');
    } else {
      setTaskStep(2, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}ตั้งจุดนัดพบตัวรับ ${receiverCharName} ที่ค่ายกลางป่า...`);
      if (activeConsolidationChannels.has(targetCh) && activeConsolidationChannels.get(targetCh) !== taskId) {
        for (let c = 1; c <= 40; c++) {
          if (!activeConsolidationChannels.has(c)) {
            targetCh = c;
            break;
          }
        }
        logTask(`🔄 CH ${recPrep.channel} ถูกใช้อยู่โดยวง IP อื่น — ย้ายตัวรับ ${receiverCharName} ไป CH ${targetCh}...`, 'info');
        const mvRec = await evalProfilePort(
          receiverProfile.debugPort,
          `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${targetCh}, 28000) : { ok: false, error: 'no-ch-helper' }`,
          32000
        );
        const mvData = unpackEvalResult(mvRec);
        if (!mvData || !mvData.ok) {
          throw new Error(`ย้ายตัวรับ ${receiverCharName} ไป CH ${targetCh} ไม่สำเร็จ: ${mvData?.error || 'unknown'}`);
        }
        targetCh = Number(mvData.channel) || targetCh;
      }
      activeConsolidationChannels.set(targetCh, taskId);
      task.targetChannel = targetCh;
      logTask(`👑 ตัวรับ ${receiverCharName} ประจำจุดเทรดที่ค่ายกลางป่า CH ${targetCh} — เริ่มทยอยเรียกผู้โอนทีละ 2 ตัว (รวมตัวรับเป็น 3 ตัวในค่าย)`, 'success');
    }

    // -------------------------------------------------------------
    // STEP 3–5: ทยอยเรียกผู้โอนวาร์ปกลับค่ายทีละ 2 ตัว (รวมตัวรับเป็น 3 ตัว)
    //           พอ 2 ตัวนั้นเบิกคลัง + ย้าย CH + เทรดรวมเงินเสร็จ -> วาร์ปกลับแมพฟาร์มให้เรียบร้อยก่อนเรียก 2 ตัวถัดไป!
    // -------------------------------------------------------------
    const BATCH_SIZE = 2;
    const totalBatches = Math.ceil(senderProfiles.length / BATCH_SIZE);
    let globalSenderIdx = 0;

    for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
      if (isTaskAborted()) throw new Error('ผู้ใช้สั่งยกเลิกกระบวนการรวมเงิน');
      const batchProfiles = senderProfiles.slice(batchIdx * BATCH_SIZE, (batchIdx + 1) * BATCH_SIZE);
      const batchLabel = `ชุดที่ ${batchIdx + 1}/${totalBatches}`;
      const batchNamesPreview = batchProfiles.map(p => p.lastCharName || p.name).join(', ');

      setTaskStep(3, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}[${batchLabel}] เรียกผู้โอน ${batchProfiles.length} ตัว (${batchNamesPreview}) วาร์ปกลับค่าย...`);
      logTask(`📣 [${batchLabel}] เรียกผู้โอน ${batchProfiles.length} ตัว (${batchNamesPreview}) วาร์ปกลับค่ายหน้าลุงโกโก้ (รวมตัวรับเป็น ${batchProfiles.length + 1} ตัว)...`, 'info');

      // 3A. วาร์ปกลับค่ายเฉพาะ 2 ตัวในชุดนี้พร้อมกัน (จอชุดอื่นยังฟาร์มต่อในแมพฟาร์ม)
      const batchPrepResults = new Map();
      await Promise.all(batchProfiles.map(async (prof, iInBatch) => {
        const offsetMeetX = meetX + (iInBatch === 0 ? -16 : 16);
        try {
          const raw = await evalProfilePort(
            prof.debugPort,
            `window.__ncConsolidationPrepare ? window.__ncConsolidationPrepare(${JSON.stringify({ isReceiver: false, claimMail: true, meetX: offsetMeetX, meetY, warpTimeoutMs: 36000 })}) : { ok: false, error: 'bot-too-old-reload-required' }`,
            44000
          );
          batchPrepResults.set(prof.id, unpackEvalResult(raw));
        } catch (e) {
          batchPrepResults.set(prof.id, { ok: false, error: String(e?.message || e) });
        }
      }));

      if (isTaskAborted()) throw new Error('ผู้ใช้สั่งยกเลิกกระบวนการรวมเงิน');

      // 3B. คำนวณยอดโอนจริง & เบิกจากคลังร่วมสำหรับ 2 ตัวในชุดนี้
      const batchReadySenders = [];
      const batchSkippedToReturn = [];

      for (const sp of batchProfiles) {
        if (isTaskAborted()) throw new Error('ผู้ใช้สั่งยกเลิกกระบวนการรวมเงิน');
        const pr = batchPrepResults.get(sp.id);
        if (!pr || !pr.ok) {
          logTask(`⚠️ ข้ามจอ ${sp.name}: เตรียมความพร้อมไม่สำเร็จ (${pr?.error || 'offline'})`, 'warning');
          batchSkippedToReturn.push({ profile: sp, charName: sp.lastCharName || sp.name, movedForConsolidation: false });
          continue;
        }
        const sName = pr.name || sp.lastCharName || sp.name;
        const rawSenderReqLv = Number(pr.tradeLevel) || (pr.hasPremium ? 1 : 31);
        const senderReqLv = pr.hasPremium ? 1 : (rawSenderReqLv === 45 ? 31 : rawSenderReqLv);
        if (!pr.hasPremium && (pr.lv || 1) < senderReqLv) {
          logTask(`🔒 ข้าม ${sName}: เลเวล ${pr.lv} ต่ำกว่าเกณฑ์เทรด Lv.${senderReqLv} (ต้องเลเวล Lv.${senderReqLv}+)`, 'warning');
          batchSkippedToReturn.push({ profile: sp, charName: sName, movedForConsolidation: false });
          continue;
        }
        if (pr.tradeLockMsg) {
          logTask(`🔒 ข้าม ${sName}: ${pr.tradeLockMsg}`, 'warning');
          batchSkippedToReturn.push({ profile: sp, charName: sName, movedForConsolidation: false });
          continue;
        }
        if (pr.claimedDelta > 0) {
          logTask(`🛒 ${sName} รับเงินจากตลาดกลางเพิ่ม +${pr.claimedDelta.toLocaleString()} g`, 'success');
        }

        const totalAvail = Math.max(0, Number(pr.totalCoins ?? ((pr.freeGold || 0) + (pr.vaultCoins || 0))));
        const transferCoins = calcSenderTransferZeny(totalAvail);

        if (transferCoins <= 0 && !tradeItemsEnabled) {
          logTask(`⏭️ ข้าม ${sName}: ยอดรวมพร้อมโอน ${totalAvail.toLocaleString()}g (หลังหักเหลือติดตัว ${Number(keepZeny || 0).toLocaleString()}g${roundHundredK ? ' / ตัดเศษแสน' : ''}) = 0g`, 'info');
          markSenderCompleted(sp.id);
          batchSkippedToReturn.push({ profile: sp, charName: sName, movedForConsolidation: false });
          continue;
        }

        let wRes = null;
        try {
          const rawW = await evalProfilePort(
            sp.debugPort,
            `window.__ncConsolidationWithdrawForTrade ? window.__ncConsolidationWithdrawForTrade(${transferCoins}, ${Number(keepZeny) || 0}, ${JSON.stringify(tradeItemsEnabled ? tradeItemsList : [])}) : { ok: false, error: 'no-withdraw-helper' }`,
            24000
          );
          wRes = unpackEvalResult(rawW);
        } catch (e) {
          wRes = { ok: false, error: String(e?.message || e) };
        }

        if (!wRes || !wRes.ok) {
          logTask(`⚠️ ข้าม ${sName}: เบิกคลังไม่สำเร็จ (${wRes?.error || 'unknown'})`, 'warning');
          batchSkippedToReturn.push({ profile: sp, charName: sName, movedForConsolidation: false });
          continue;
        }

        const finalTransferCoins = Math.min(transferCoins, Math.max(0, Number(wRes.freeGold) || 0));
        if (wRes.withdrawnCoins > 0 || wRes.withdrawnItems > 0) {
          logTask(`🏦 ${sName} เบิกจากคลังร่วม +${(wRes.withdrawnCoins || 0).toLocaleString()}g${wRes.withdrawnItems ? ` + ${wRes.withdrawnItems} ชิ้น` : ''} (พร้อมโอน ${finalTransferCoins.toLocaleString()}g)`, 'info');
        }

        if (finalTransferCoins <= 0 && !tradeItemsEnabled) {
          logTask(`⏭️ ข้าม ${sName}: เงินไม่ผูกตัวพร้อมโอน 0g`, 'info');
          markSenderCompleted(sp.id);
          batchSkippedToReturn.push({ profile: sp, charName: sName, movedForConsolidation: false });
          continue;
        }

        batchReadySenders.push({
          profile: sp,
          charName: sName,
          channel: pr.channel,
          originChannel: Number(pr.channel) || null,
          movedForConsolidation: false,
          transferCoins: finalTransferCoins
        });
      }

      // Send any skipped senders in this batch right back to farm
      if (batchSkippedToReturn.length > 0) {
        await Promise.all(batchSkippedToReturn.map(s =>
          safeFinishProfile(s.profile, { resumeBot: true, waitReturnToFarm: true, returnTimeoutMs: 12000 })
        ));
      }

      if (batchReadySenders.length === 0) {
        continue;
      }

      // 3M. โหมดดึงเงินผ่านตลาดกลางโดยตรง (เช่น เมื่อผู้ใช้กดยืนยัน Retry เฉพาะจอที่ Fail ผ่านตลาด)
      if (marketOnlyMode) {
        setTaskStep(4, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}[${batchLabel}] กำลังดึงเงินผ่านตลาดกลางลุงโกโก้...`);
        for (const s of batchReadySenders) {
          if (isTaskAborted()) throw new Error('ผู้ใช้สั่งยกเลิกกระบวนการรวมเงิน');
          globalSenderIdx++;
          task.currentSender = s.profile.name;
          if ((s.transferCoins || 0) <= 0) {
            recordFailedSender(s, 'ไม่มียอดเงินคงเหลือสำหรับดึงผ่านตลาด', false);
            await safeFinishProfile(s.profile, { resumeBot: true, waitReturnToFarm: true, returnTimeoutMs: 12000 });
            continue;
          }
          const mktRes = await marketTransferFn({
            receiverProfile,
            senderProfile: s.profile,
            keepZeny,
            targetTransferCoins: s.transferCoins,
            roundHundredK,
            ourCharNamesLowerSet,
            evalProfilePort,
            unpackEvalResult,
            isTaskAborted,
            logTask
          });
          if (mktRes && mktRes.ok && mktRes.netCoins > 0) {
            applyMarketSuccess(s, mktRes);
          } else {
            const errTxt = mktRes?.error || 'ดึงเงินผ่านตลาดกลางไม่สำเร็จ';
            logTask(`❌ [ตลาดกลาง] ${s.charName} ➜ ${receiverCharName} ไม่สำเร็จ: ${errTxt}`, 'warning');
            recordFailedSender(s, errTxt, false);
          }
          await safeFinishProfile(s.profile, { resumeBot: true, waitReturnToFarm: true, returnTimeoutMs: 12000 });
          await sleep(300);
        }
        continue;
      }

      // 3C. ย้าย CH ของผู้โอน 2 ตัวในชุดนี้มาที่ CH ของตัวรับ
      setTaskStep(4, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}[${batchLabel}] ย้ายผู้โอนมา CH ${targetCh} ตามตัวรับ...`);
      const batchChReadySenders = [];
      for (const s of batchReadySenders) {
        if (isTaskAborted()) throw new Error('ผู้ใช้สั่งยกเลิกกระบวนการรวมเงิน');
        if (Number(s.channel) === targetCh) {
          logTask(`✅ ${s.charName} อยู่ CH ${targetCh} เดียวกับตัวรับอยู่แล้ว (พร้อมเทรดทันที)`, 'info');
          batchChReadySenders.push(s);
          continue;
        }
        logTask(`📡 กำลังย้าย ${s.charName} จาก CH ${s.channel || '?'} ➜ CH ${targetCh}...`, 'info');
        let mvRes = null;
        try {
          const rawMv = await evalProfilePort(
            s.profile.debugPort,
            `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${targetCh}, 28000) : { ok: false, error: 'no-ch-helper' }`,
            34000
          );
          mvRes = unpackEvalResult(rawMv);
        } catch (e) {
          mvRes = { ok: false, error: String(e?.message || e) };
        }
        if (!mvRes || !mvRes.ok) {
          const senderCh = Number(s.channel || 0);
          if (!receiverHoppedToSender && batchChReadySenders.length === 0 && senderCh > 0 && senderCh !== targetCh && !isTaskAborted()) {
            logTask(`🔄 ${s.charName} ย้ายมา CH ${targetCh} ไม่สำเร็จ (${mvRes?.error || 'unknown'}) — ลองย้ายตัวรับ ${receiverCharName} ไปหาที่ CH ${senderCh} แทน!`, 'info');
            let recMv = null;
            try {
              const rawRecMv = await evalProfilePort(
                receiverProfile.debugPort,
                `window.__ncConsolidationMoveChannel ? window.__ncConsolidationMoveChannel(${senderCh}, 28000) : { ok: false, error: 'no-ch-helper' }`,
                34000
              );
              recMv = unpackEvalResult(rawRecMv);
            } catch (recErr) {
              recMv = { ok: false, error: String(recErr?.message || recErr) };
            }
            if (recMv && recMv.ok) {
              const prevCh = targetCh;
              targetCh = Number(recMv.channel) || senderCh;
              if (activeConsolidationChannels.get(prevCh) === taskId) {
                activeConsolidationChannels.delete(prevCh);
              }
              activeConsolidationChannels.set(targetCh, taskId);
              task.targetChannel = targetCh;
              receiverHoppedToSender = true;
              s.movedForConsolidation = false;
              logTask(`👑 ตัวรับ ${receiverCharName} ย้ายจาก CH ${prevCh} ➜ CH ${targetCh} แทนสำเร็จ! พร้อมเทรดกับ ${s.charName} ทันที`, 'success');
              batchChReadySenders.push(s);
              await sleep(300);
              continue;
            }
            logTask(`⚠️ ลองย้ายตัวรับไป CH ${senderCh} แทนไม่สำเร็จ (${recMv?.error || 'unknown'})`, 'warning');
          }
          const chErrReason = mvRes?.error || 'ย้าย CH ไม่สำเร็จทั้ง 2 ฝั่ง';
          if (marketFallbackOnChFail) {
            if ((s.transferCoins || 0) > 0 && !isTaskAborted()) {
              logTask(`🛒 ย้าย CH ไม่สำเร็จทั้ง 2 ฝั่ง (${s.charName} ↔ ${receiverCharName}) — สลับไปดึงเงิน ${s.transferCoins.toLocaleString()}g ผ่านตลาดกลางลุงโกโก้อัตโนมัติ!`, 'info');
              const mktRes = await marketTransferFn({
                receiverProfile,
                senderProfile: s.profile,
                keepZeny,
                targetTransferCoins: s.transferCoins,
                roundHundredK,
                ourCharNamesLowerSet,
                evalProfilePort,
                unpackEvalResult,
                isTaskAborted,
                logTask,
                walkReceiverBackTo: { x: meetX, y: meetY }
              });
              if (mktRes && mktRes.ok && mktRes.netCoins > 0) {
                applyMarketSuccess(s, mktRes);
                await safeFinishProfile(s.profile, { resumeBot: true, waitReturnToFarm: true, returnTimeoutMs: 12000 });
                await sleep(300);
                continue;
              }
              const mktErr = mktRes?.error || chErrReason;
              logTask(`⚠️ ${s.charName}: ดึงผ่านตลาดกลางไม่สำเร็จ (${mktErr}) — ส่งกลับแมพฟาร์ม`, 'warning');
              recordFailedSender(s, mktErr, true);
              await safeFinishProfile(s.profile, { resumeBot: true, waitReturnToFarm: true, returnTimeoutMs: 12000 });
              continue;
            }
            logTask(`⚠️ ข้าม ${s.charName}: ย้าย CH ไม่สำเร็จและไม่มียอดเงินสำหรับดึงผ่านตลาด — ส่งกลับแมพฟาร์ม`, 'warning');
            recordFailedSender(s, chErrReason, true);
            await safeFinishProfile(s.profile, { resumeBot: true, waitReturnToFarm: true, returnTimeoutMs: 12000 });
            continue;
          }
          logTask(`⚠️ ข้าม ${s.charName} รอบนี้: ย้ายมา CH ${targetCh} ไม่สำเร็จ (${chErrReason}) — ส่งกลับแมพฟาร์ม`, 'warning');
          recordFailedSender(s, chErrReason, true);
          await safeFinishProfile(s.profile, { resumeBot: true, waitReturnToFarm: true, returnTimeoutMs: 12000 });
          continue;
        }
        logTask(`✅ ${s.charName} ย้ายมา CH ${targetCh} สำเร็จ!`, 'success');
        s.movedForConsolidation = true;
        movedSendersInfo.set(s.profile.id, { movedFromChannel: s.originChannel, consolidatedOnChannel: targetCh });
        batchChReadySenders.push(s);
        await sleep(300);
      }

      // 3D. เทรดรวมเงินทีละตัวสำหรับ 2 ตัวในชุดนี้
      for (let idx = 0; idx < batchChReadySenders.length; idx++) {
        if (isTaskAborted()) throw new Error('ผู้ใช้สั่งยกเลิกกระบวนการรวมเงิน');
        const s = batchChReadySenders[idx];
        globalSenderIdx++;
        task.currentSender = s.profile.name;
        setTaskStep(5, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}[${batchLabel}] กำลังเทรด ${s.charName} ➜ ${receiverCharName} (${s.transferCoins.toLocaleString()} g)...`);

        logTask(`🤝 [${batchLabel}] เริ่มเทรด ${s.charName} ➜ ${receiverCharName} (ยอด ${s.transferCoins.toLocaleString()} g${tradeItemsEnabled ? ' + ไอเทมที่เลือก' : ''})`, 'info');

        const recPromise = evalProfilePort(
          receiverProfile.debugPort,
          `window.__ncConsolidationTradeReceive ? window.__ncConsolidationTradeReceive(${JSON.stringify(s.charName)}, 28000) : { ok: false, error: 'no-recv-helper' }`,
          34000
        ).catch(e => ({ ok: false, error: String(e?.message || e) }));

        await sleep(450);

        const sendPromise = evalProfilePort(
          s.profile.debugPort,
          `window.__ncConsolidationTradeSend ? window.__ncConsolidationTradeSend(${JSON.stringify(receiverCharName)}, ${s.transferCoins}, ${JSON.stringify(tradeItemsEnabled ? tradeItemsList : [])}) : { ok: false, error: 'no-send-helper' }`,
          34000
        ).catch(e => ({ ok: false, error: String(e?.message || e) }));

        const [rawRec, rawSend] = await Promise.all([recPromise, sendPromise]);
        const recRes = unpackEvalResult(rawRec);
        const sendRes = unpackEvalResult(rawSend);

        if (sendRes.skipped) {
          logTask(`⏭️ ${s.charName}: ไม่มีเงินหรือไอเทมพร้อมโอน`, 'info');
          markSenderCompleted(s.profile.id);
        } else if (sendRes.ok && recRes.ok) {
          const movedCoins = Number(recRes.receivedCoins || sendRes.tradedCoins || s.transferCoins || 0);
          const movedItems = Number(recRes.receivedItemsCount || sendRes.tradedItemsCount || 0);
          groupTransferredZeny += movedCoins;
          groupTransferredItems += movedItems;
          p2pSucceededCount += 1;
          task.transferredZeny = groupTransferredZeny;
          task.transferredItems = groupTransferredItems;
          consolidationState.totalTransferredZeny += movedCoins;
          consolidationState.totalTransferredItems += movedItems;
          if (consolidationState) {
            consolidationState.p2pSucceededCount = (consolidationState.p2pSucceededCount || 0) + 1;
          }
          markSenderCompleted(s.profile.id);
          logTask(`✅ เทรดสำเร็จ! ${s.charName} ➜ ${receiverCharName}: +${movedCoins.toLocaleString()} g${movedItems > 0 ? ` + ${movedItems} ชิ้น` : ''}`, 'success');
        } else {
          const p2pErr = `ผู้ส่ง=${sendRes.error || (sendRes.ok ? 'ok' : 'fail')}, ผู้รับ=${recRes.error || (recRes.ok ? 'ok' : 'fail')}`;
          logTask(`❌ เทรดไม่สำเร็จ (${s.charName} ➜ ${receiverCharName}): ${p2pErr}`, 'error');
          recordFailedSender(s, p2pErr, false);
        }
        await sleep(300);
      }

      // 3E. ส่งผู้โอนทั้ง 2 ตัวในชุดนี้ออกไปรอหน้าเลือกตัวละคร 5 นาที (หากมีการย้าย CH เพื่อเทรด) หรือวาร์ปกลับแมพฟาร์มทันที!
      if (batchChReadySenders.length > 0) {
        const lobbyHoldSenders = [];
        const directFarmSenders = [];
        for (const s of batchChReadySenders) {
          if (lobbyWaitAfterTrade !== false && s.movedForConsolidation) {
            lobbyHoldSenders.push(s);
          } else {
            directFarmSenders.push(s);
          }
        }

        if (lobbyHoldSenders.length > 0) {
          const holdNames = lobbyHoldSenders.map(s => s.charName).join(', ');
          setTaskStep(5, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}[${batchLabel}] ${holdNames} เทรดเสร็จ ➔ ออกรอหน้าเลือกตัวละคร 5 นาทีเพื่อแยก CH อัตโนมัติ...`);
          await Promise.all(lobbyHoldSenders.map(s => {
            const occupiedChs = (typeof getOccupiedChannelsForServer === 'function')
              ? getOccupiedChannelsForServer(receiverProfile, s.profile.id)
              : [];
            const avoidChs = Array.from(new Set([targetCh, ...(occupiedChs || [])].map(Number).filter(n => Number.isInteger(n) && n > 0)));
            return safeFinishProfile(s.profile, {
              resumeBot: true,
              lobbyWaitAfterTrade: true,
              lobbyWaitMs: 306000,
              movedFromChannel: s.originChannel,
              consolidatedOnChannel: targetCh,
              avoidChannels: avoidChs
            });
          }));
          // Brief pause so the 2 senders cleanly disconnect out of Camp before summoning the next batch of 2!
          await sleep(1200);
          logTask(
            `🚪 [${batchLabel}] ${holdNames} เทรดเสร็จแล้ว ➔ ออกไปรอหน้าเลือกตัวละคร 5 นาที (ครบแล้วเลือก CH แยกเข้าเกมและฟาร์มต่ออัตโนมัติ)${batchIdx + 1 < totalBatches ? ' — กำลังเรียกผู้โอน 2 ตัวถัดไปทันที...' : ''}`,
            'info'
          );
        }

        if (directFarmSenders.length > 0) {
          const returningNames = directFarmSenders.map(s => s.charName).join(', ');
          setTaskStep(5, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}[${batchLabel}] ส่ง ${returningNames} วาร์ปกลับแมพฟาร์มก่อนเรียกชุดถัดไป...`);
          await Promise.all(directFarmSenders.map(s =>
            safeFinishProfile(s.profile, {
              resumeBot: true,
              waitReturnToFarm: true,
              returnTimeoutMs: 14000,
              movedFromChannel: s.movedForConsolidation ? s.originChannel : null,
              consolidatedOnChannel: s.movedForConsolidation ? targetCh : null
            })
          ));
          logTask(
            `🏞️ [${batchLabel}] ส่ง ${returningNames} วาร์ปกลับแมพฟาร์มเรียบร้อยแล้ว${batchIdx + 1 < totalBatches ? ' — กำลังเรียกผู้โอน 2 ตัวถัดไป...' : ''}`,
            'info'
          );
        }
      }
    }

    task.currentSender = null;

    // Finish Receiver: safely deposit excess coins into Shared Vault (keep 2,000g on hand) & resume bot
    const recFinRaw = await evalProfilePort(
      receiverProfile.debugPort,
      `window.__ncConsolidationFinish ? window.__ncConsolidationFinish(${JSON.stringify({
        depositToVault: true,
        keepOnHand: 2000,
        resumeBot: true,
        lobbyWaitAfterTrade: Boolean(lobbyWaitAfterTrade !== false && receiverHoppedToSender),
        movedFromChannel: receiverHoppedToSender ? receiverOriginCh : null,
        consolidatedOnChannel: receiverHoppedToSender ? targetCh : null
      })}) : { ok: true }`,
      22000
    ).catch(() => null);
    finishedProfileIds.add(receiverProfile.id);
    const recFin = unpackEvalResult(recFinRaw);
    const depMsg = recFin.depositedCoins > 0 ? ` · ฝากเข้าคลังร่วม +${recFin.depositedCoins.toLocaleString()} g` : '';

    logTask(`🎉 รวมเงินเสร็จสมบูรณ์! ยอดเข้า ${receiverCharName} รวมทั้งหมด ${groupTransferredZeny.toLocaleString()} g${groupTransferredItems > 0 ? ` + ${groupTransferredItems} ชิ้น` : ''}${depMsg} และเริ่มบอทกลับฟาร์มครบทุกจอแล้ว!`, 'success');

    return {
      ok: true,
      taskId,
      ip: receiverIpKey,
      receiverId: receiverProfile.id,
      receiverName: receiverCharName,
      groupTransferredZeny,
      groupTransferredItems,
      p2pSucceededCount,
      marketSucceededCount,
      groupMarketGrossZeny,
      groupMarketTaxZeny,
      groupMarketNetZeny,
      failedSenders,
      marketTransfers
    };
  } catch (err) {
    // Ensure ALL unfinished screens cleanly exit consolidation mode & resume bots
    for (const p of [receiverProfile, ...senderProfiles]) {
      const mvInfo = movedSendersInfo.get(p.id) || {};
      await safeFinishProfile(p, {
        depositToVault: false,
        resumeBot: true,
        lobbyWaitAfterTrade: Boolean(lobbyWaitAfterTrade !== false && p.id !== receiverProfile.id && mvInfo.consolidatedOnChannel),
        movedFromChannel: mvInfo.movedFromChannel || null,
        consolidatedOnChannel: mvInfo.consolidatedOnChannel || null
      });
    }
    throw err;
  }
}

module.exports = { runNightcampConsolidationWorkflow };
