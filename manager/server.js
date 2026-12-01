// ==========================================
// SUPERVISOR: PelicanManager.exe runs `node server.js`. That process stays a thin supervisor and runs the
// real server as a child, so an update can restart the server (exit code 75) without restarting
// PelicanManager.exe — whose job object would also close every game window. See manager_self_update.js.
// If an updated server fails to start, the files backed up by the updater are restored automatically.
// ==========================================
if (process.env.PELICAN_SERVER_CHILD !== "1") {
  const { fork } = require("child_process");
  const fs = require("fs");
  const path = require("path");
  const marker = path.join(__dirname, "data", "manager_update_pending.json");
  let child = null;
  let crashes = [];
  const rollback = () => {
    try {
      const m = JSON.parse(fs.readFileSync(marker, "utf8"));
      for (const rel of m.files || []) {
        const src = path.join(m.backupDir, rel);
        if (fs.existsSync(src)) fs.copyFileSync(src, path.join(__dirname, rel));
      }
      fs.unlinkSync(marker);
      // Remember the bad version so the updater doesn't apply it again automatically
      fs.writeFileSync(path.join(__dirname, "data", "manager_update_failed.json"), JSON.stringify({ sha: m.sha, at: Date.now() }));
      console.log("[Supervisor] ⏪ Updated server failed to start — restored the previous files");
      return true;
    } catch (e) {
      return false;
    }
  };
  const startChild = () => {
    child = fork(__filename, process.argv.slice(2), { env: { ...process.env, PELICAN_SERVER_CHILD: "1" } });
    child.on("exit", (code) => {
      if (code === 75) {
        console.log("[Supervisor] ♻️ Restarting Manager server after update...");
        return setTimeout(startChild, 800);
      }
      if (code === 0) return process.exit(0);
      if (rollback()) return setTimeout(startChild, 800);
      crashes = crashes.filter(t => Date.now() - t < 120000);
      crashes.push(Date.now());
      if (crashes.length <= 3) {
        console.log("[Supervisor] ⚠️ Manager server stopped unexpectedly (code " + code + ") — restarting");
        return setTimeout(startChild, 2000);
      }
      process.exit(code == null ? 1 : code);
    });
  };
  const stop = () => { try { if (child) child.kill(); } catch (e) {} process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  startChild();
  return;
}
// Child: exit together with the supervisor if it is killed (e.g. PelicanManager.exe "Restart")
process.on("disconnect", () => process.exit(0));
process.on("unhandledRejection", (reason) => {
  console.error("[Manager] Unhandled Rejection:", reason && reason.stack ? reason.stack : reason);
});
process.on("uncaughtException", (err) => {
  if (err && err.code === "EADDRINUSE") return;
  console.error("[Manager] Uncaught Exception:", err && err.stack ? err.stack : err);
});

const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { spawn, exec } = require("child_process");

const TEST_INSTANCE=process.env.PELICAN_TEST_INSTANCE==='1';
const testPort=Number(process.env.PELICAN_TEST_PORT),testCdpPort=Number(process.env.PELICAN_TEST_CDP_PORT);
if(TEST_INSTANCE) {
  const tempRoot=path.resolve(os.tmpdir())+path.sep;
  if(!path.resolve(__dirname).toLowerCase().startsWith(tempRoot.toLowerCase())||!Number.isInteger(testPort)||testPort<3899||testPort>65535||!Number.isInteger(testCdpPort)||testCdpPort<9400||testCdpPort>65535||testCdpPort===testPort)throw Error('ISOLATED_TEMP_MANAGER_REQUIRED');
  for(const name of ['bot_update_state.json','manager_update_state.json']) {
    const data=JSON.parse(fs.readFileSync(path.join(__dirname,'data',name),'utf8'));
    if(data.enabled!==false)throw Error('TEST_AUTO_UPDATE_MUST_BE_DISABLED');
  }
  // Review R6: only a manager seeded by the fixture builder (fake data, no customer files) may run as a test
  // instance, and it may only reach loopback fixture ports.
  const marker=(()=>{try{return JSON.parse(fs.readFileSync(path.join(__dirname,'data','test_fixture_marker.json'),'utf8'));}catch(_){return null;}})();
  if(marker?.fixture!==true||marker.customerData!==false)throw Error('TEST_FIXTURE_MARKER_REQUIRED');
}
const testFixturePort=Number(process.env.PELICAN_TEST_FIXTURE_PORT);
if(TEST_INSTANCE&&(!Number.isInteger(testFixturePort)||testFixturePort<1024||testFixturePort>65535||[testPort,testCdpPort,3888].includes(testFixturePort)))throw Error('TEST_FIXTURE_PORT_REQUIRED');
const testIsolation=TEST_INSTANCE?require('./test_isolation').installTestIsolation({allowedPorts:[testPort,testCdpPort,testFixturePort]}):null;
const PORT = TEST_INSTANCE ? testPort : (Number(process.env.NIGHTCAMP_PORT) || 3891);
const BASE_DIR = path.resolve(__dirname, "..");
const dataDir = path.join(__dirname, "data");
const DATA_DIR = dataDir;
const PROFILES_FILE = path.join(__dirname, "profiles.json");
const PLANS_FILE = path.join(__dirname, "plans.json");
const PRESETS_FILE = path.join(__dirname, "presets.json");
const installer = require("./installer");
const { handleInventoryMarketRoute } = require("./inventory_market_api");
const { createPartyService } = require("./party_api");
const { createPremiumService } = require("./premium_api");
const { createGuildService } = require("./guild_api");
const { createCardMarketService } = require("./card_market_api");
const { runNightcampConsolidationWorkflow } = require("./nc_consolidation_engine");
const { createMarketSniperService } = require("./market_sniper_api");
const { createTowerCarryService } = require("./tower_carry");
const { createBotAutoUpdater } = require("./bot_auto_update");
const { createManagerSelfUpdater } = require("./manager_self_update");
const { handleConfigCopyRoute } = require("./config_copy_api");
const { createPlanSync } = require("./plan_sync");
const { createAuthSync } = require("./auth_sync");
const { createSmailProService } = require("./smailpro_service");
const credentials = require("./credentials");
const { createBrowserMode, extractPelicanStorageFromLevelDb, mergeAuthConfigString, mergeSellConfigString } = require("./browser_mode");
const { createDiscordBotService } = require("./discord_bot");
const { allowLocalRequest } = require("./local_request_security");
const { createHumanCheckSolver } = require("./human_check_solver");
const humanCheckSolver = createHumanCheckSolver({ dataDir: path.join(__dirname, "data"), requireUserLogin: true, ...(TEST_INSTANCE ? { requestJSON: require('./test_isolation').createFixtureRequestJSON(testFixturePort) } : {}) });
const { createProxyRegisterService } = require("./proxy_register");
const proxyRegister = createProxyRegisterService({ dataDir: path.join(__dirname, "data"), solver: humanCheckSolver });
const { createScreenProxyManager } = require("./screen_proxy_manager");
const imageBoardSolver = require('./image_board_solver');
const { createScriptCoordinator } = require('./script_coordinator');
const { loadScriptRollout, saveScriptRolloutSelection } = require('./script_rollout');
const { createRemoteFleetService } = require('./remote_fleet');
const { createFleetZenyConsolidationService } = require('./fleet_zeny_consolidation');
const { createStockMoneyClient } = require('./stock_money_client');
const { createStealthMarketConsolidator } = require('./stealth_market_consolidator');
const { createEmbeddedHumanCheckBridge, buildClientCaptchaPolicyInstallSnippet } = require('./embedded_human_check_bridge');
const PROFILES_BACKUP_FILE = path.join(__dirname, "data", "profiles.backup.json");
const PLANS_BACKUP_FILE = path.join(__dirname, "data", "plans.backup.json");
const PRESETS_BACKUP_FILE = path.join(__dirname, "data", "presets.backup.json");

function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  } catch (_) {}
  const text = JSON.stringify(data, null, 2);
  const tmpFile = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    const fd = fs.openSync(tmpFile, "w");
    try {
      fs.writeFileSync(fd, text, "utf8");
      try { fs.fsyncSync(fd); } catch (_) {}
    } finally {
      try { fs.closeSync(fd); } catch (_) {}
    }
    fs.renameSync(tmpFile, filePath);
  } catch (e) {
    try { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); } catch (_) {}
    // Never overwrite/truncate an existing non-empty file if the disk is full (ENOSPC)!
    if (e && e.code === "ENOSPC") {
      try {
        if (fs.existsSync(filePath) && fs.statSync(filePath).size > 0) {
          console.warn(`[Storage] ⚠️ ไดรฟ์เต็ม (ENOSPC) ข้ามการเขียนทับ ${path.basename(filePath)} เพื่อรักษาไฟล์เดิมไว้`);
          return;
        }
      } catch (_) {}
    }
    try {
      fs.writeFileSync(filePath, text, "utf8");
    } catch (e2) {
      if (e2 && e2.code === "ENOSPC") {
        console.warn(`[Storage] ⚠️ ไดรฟ์เต็ม (ENOSPC) บันทึกไฟล์ ${path.basename(filePath)} ไม่สำเร็จ`);
        return;
      }
      throw e2;
    }
  }
}

let lastValidPresetsCache = null;
function loadPresets() {
  if (fs.existsSync(PRESETS_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(PRESETS_FILE, "utf8"));
      if (Array.isArray(parsed)) {
        // Filter out legacy Aetheria starter mock preset if untouched
        const cleaned = parsed.filter(p => !(p && p.id === "preset_archer_ruins" && p.config && p.config.archerConfig && p.config.archerConfig.arrowType === 90030));
        if (cleaned.length !== parsed.length) {
          try { writeJsonAtomic(PRESETS_FILE, cleaned); } catch (_) {}
        }
        lastValidPresetsCache = cleaned;
        if (!fs.existsSync(PRESETS_BACKUP_FILE) && cleaned.length > 0) {
          try { writeJsonAtomic(PRESETS_BACKUP_FILE, cleaned); } catch (_) {}
        }
        return cleaned;
      }
    } catch (e) {}
  }
  if (fs.existsSync(PRESETS_BACKUP_FILE)) {
    try {
      const backup = JSON.parse(fs.readFileSync(PRESETS_BACKUP_FILE, "utf8"));
      if (Array.isArray(backup)) {
        const cleaned = backup.filter(p => !(p && p.id === "preset_archer_ruins" && p.config && p.config.archerConfig && p.config.archerConfig.arrowType === 90030));
        lastValidPresetsCache = cleaned;
        try { writeJsonAtomic(PRESETS_FILE, cleaned); } catch (_) {}
        return cleaned;
      }
    } catch (_) {}
  }
  if (Array.isArray(lastValidPresetsCache)) {
    return lastValidPresetsCache;
  }
  return [];
}
function savePresets(presets) {
  if (!Array.isArray(presets)) return;
  lastValidPresetsCache = presets;
  writeJsonAtomic(PRESETS_FILE, presets);
  try { writeJsonAtomic(PRESETS_BACKUP_FILE, presets); } catch (_) {}
}

const DEFAULT_CMARKET_AUTOSELL_RULES = [
  { id: 'cmrule_def_rune_split', itemId: 'bl_rune_split_1', itemName: 'รูนแยก I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_duel', itemId: 'bl_rune_duel_1', itemName: 'รูนดวลปืน I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_ambush', itemId: 'bl_rune_ambush_1', itemName: 'รูนซุ่ม I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_rapidbounce', itemId: 'bl_rune_rapidbounce_1', itemName: 'รูนชิ่งรัว I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_wpierce', itemId: 'bl_rune_wpierce_1', itemName: 'รูนเจาะเวท I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_apierce', itemId: 'bl_rune_apierce_1', itemName: 'รูนเจาะเกราะ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_splord', itemId: 'bl_rune_splord_1', itemName: 'รูนเจ้าแห่งอสนี I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_moonrite', itemId: 'bl_rune_moonrite_1', itemName: 'รูนจันทร์ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_skillrhythm', itemId: 'bl_rune_skillrhythm_1', itemName: 'รูนจังหวะสกิล I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_shade', itemId: 'bl_rune_shade_1', itemName: 'รูนเงาตีซ้ำ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_pal', itemId: 'bl_rune_pal_1', itemName: 'รูนคู่หู I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_linger', itemId: 'bl_rune_linger_1', itemName: 'รูนค้าง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_wide', itemId: 'bl_rune_wide_1', itemName: 'รูนขยาย I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_bloodward', itemId: 'bl_rune_bloodward_1', itemName: 'รูนเกราะเลือด I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_trap', itemId: 'bl_rune_trap_1', itemName: 'รูนกับดัก I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_corrode', itemId: 'bl_rune_corrode_1', itemName: 'รูนกัดกร่อน I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_echo', itemId: 'bl_rune_echo_1', itemName: 'รูนก้อง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_deepcut', itemId: 'bl_rune_deepcut_1', itemName: 'รูนกรีดลึก I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_ricochet', itemId: 'bl_rune_ricochet_1', itemName: 'รูนกระสุนชิ่ง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_stagger', itemId: 'bl_rune_stagger_1', itemName: 'รูนกระแทก I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_splash', itemId: 'bl_rune_splash_1', itemName: 'รูนกระเซ็น I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_arc', itemId: 'bl_rune_arc_1', itemName: 'รูนสายฟ้าแตก I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_curse', itemId: 'bl_rune_curse_1', itemName: 'รูนสาป I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_pierce', itemId: 'bl_rune_pierce_1', itemName: 'รูนทะลุ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_bounce', itemId: 'bl_rune_bounce_1', itemName: 'รูนสะท้อน I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_focus', itemId: 'bl_rune_focus_1', itemName: 'รูนหดแน่น I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_pull', itemId: 'bl_rune_pull_1', itemName: 'รูนดูด I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_corpse', itemId: 'bl_rune_corpse_1', itemName: 'รูนระเบิดศพ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_haste', itemId: 'bl_rune_haste_1', itemName: 'รูนเร็ว I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_heavy', itemId: 'bl_rune_heavy_1', itemName: 'รูนหนัก I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_blood', itemId: 'bl_rune_blood_1', itemName: 'รูนเลือด I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_execute', itemId: 'bl_rune_execute_1', itemName: 'รูนประหาร I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_burn', itemId: 'bl_rune_burn_1', itemName: 'รูนเผา I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_skyfall', itemId: 'bl_rune_skyfall_1', itemName: 'รูนตกฟ้า I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_rush', itemId: 'bl_rune_rush_1', itemName: 'รูนพุ่ง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_share', itemId: 'bl_rune_share_1', itemName: 'รูนแบ่งปัน I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_shell', itemId: 'bl_rune_shell_1', itemName: 'รูนเปลือก I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_boil', itemId: 'bl_rune_boil_1', itemName: 'รูนเลือดเดือด I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_lastgasp', itemId: 'bl_rune_lastgasp_1', itemName: 'รูนเฮือกสุดท้าย I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_bloodsip', itemId: 'bl_rune_bloodsip_1', itemName: 'รูนดื่มเลือดยามเจ็บ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_bloodseal', itemId: 'bl_rune_bloodseal_1', itemName: 'รูนผนึกโลหิต I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_wildfire', itemId: 'bl_rune_wildfire_1', itemName: 'รูนไฟลาม I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_frostbite', itemId: 'bl_rune_frostbite_1', itemName: 'รูนฟรอสต์ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_venom', itemId: 'bl_rune_venom_1', itemName: 'รูนพิษซ้อน I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_spmeteor', itemId: 'bl_rune_spmeteor_1', itemName: 'รูนอุกกาบาตถล่ม I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_spthunder', itemId: 'bl_rune_spthunder_1', itemName: 'รูนสายฟ้าฟาด I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_spfrost', itemId: 'bl_rune_spfrost_1', itemName: 'รูนวงน้ำแข็ง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_spquake', itemId: 'bl_rune_spquake_1', itemName: 'รูนหินแหลมพสุธา I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_spmagnus', itemId: 'bl_rune_spmagnus_1', itemName: 'รูนวงเวทแสงขับมาร I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_spwhirl', itemId: 'bl_rune_spwhirl_1', itemName: 'รูนดาบพายุหมุน I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_spshadow', itemId: 'bl_rune_spshadow_1', itemName: 'รูนอุกกาบาตเงา I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_grenade', itemId: 'bl_rune_grenade_1', itemName: 'รูนระเบิดมือ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_hollow', itemId: 'bl_rune_hollow_1', itemName: 'รูนหัวกระสุนระเบิด I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_dragon', itemId: 'bl_rune_dragon_1', itemName: 'รูนลูกปรายเพลิง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_barrel', itemId: 'bl_rune_barrel_1', itemName: 'รูนสองลำกล้อง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_recoil', itemId: 'bl_rune_recoil_1', itemName: 'รูนแรงถีบ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_icestorm', itemId: 'bl_rune_icestorm_1', itemName: 'รูนพายุคลั่ง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_icelance', itemId: 'bl_rune_icelance_1', itemName: 'รูนหอกเยือกแข็ง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_icecrack', itemId: 'bl_rune_icecrack_1', itemName: 'รูนผลึกร้าว I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_iceshatter', itemId: 'bl_rune_iceshatter_1', itemName: 'รูนแตกลึก I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_lavapool', itemId: 'bl_rune_lavapool_1', itemName: 'รูนบ่อลาวา I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_flarejump', itemId: 'bl_rune_flarejump_1', itemName: 'รูนเปลวกระโดด I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_minimeteor', itemId: 'bl_rune_minimeteor_1', itemName: 'รูนดาวตกเล็ก I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_firefan', itemId: 'bl_rune_firefan_1', itemName: 'รูนพัดเพลิง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_farshot', itemId: 'bl_rune_farshot_1', itemName: 'รูนเล็งไกล I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_focusfire', itemId: 'bl_rune_focusfire_1', itemName: 'รูนรวมยิง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_cluster', itemId: 'bl_rune_cluster_1', itemName: 'รูนแตกปลาย I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_boomerang', itemId: 'bl_rune_boomerang_1', itemName: 'รูนวกกลับ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_tempo', itemId: 'bl_rune_tempo_1', itemName: 'รูนเร่งจังหวะ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_rend', itemId: 'bl_rune_rend_1', itemName: 'รูนบาดลึก I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_charge', itemId: 'bl_rune_charge_1', itemName: 'รูนสะสมพลัง I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_leech', itemId: 'bl_rune_leech_1', itemName: 'รูนดูดชีพ I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_thornstab', itemId: 'bl_rune_thornstab_1', itemName: 'รูนหนามปัก I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_woundburst', itemId: 'bl_rune_woundburst_1', itemName: 'รูนแผลระเบิด I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_bloodspread', itemId: 'bl_rune_bloodspread_1', itemName: 'รูนเลือดลาม I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_woundsip', itemId: 'bl_rune_woundsip_1', itemName: 'รูนดูดแผล I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_rune_thornmantle', itemId: 'bl_rune_thornmantle_1', itemName: 'รูนหนามคลุม I', kind: 'rune', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true },
  { id: 'cmrule_def_card_zombie', itemId: 'bl_card_zombie', itemName: 'การ์ดซอมบี้ชาวนา', kind: 'mat', minQty: 1, sellMode: 'single', customPrice: 0, reserveQty: 0, enabled: true }
];

function mergeCMarketRulesDedup(existingRules, incomingRules) {
  const out = [];
  const seenIds = new Set();
  const seenNames = new Set();
  const addIfNew = (r) => {
    if (!r || typeof r !== "object") return;
    const idKey = String(r.itemId || "").trim().toLowerCase();
    const nmKey = String(r.itemName || "").trim().toLowerCase();
    if (!idKey && !nmKey) return;
    if ((idKey && seenIds.has(idKey)) || (nmKey && seenNames.has(nmKey))) return;
    if (idKey) seenIds.add(idKey);
    if (nmKey) seenNames.add(nmKey);
    out.push(r);
  };
  for (const r of (Array.isArray(existingRules) ? existingRules : [])) addIfNew(r);
  for (const r of (Array.isArray(incomingRules) ? incomingRules : [])) addIfNew(r);
  return out;
}

function sanitizePresetBotConfig(rawCfg) {
  let safeCfg = {};
  try {
    safeCfg = JSON.parse(JSON.stringify(rawCfg && typeof rawCfg === "object" ? rawCfg : {}));
  } catch (_) {
    safeCfg = Object.assign({}, rawCfg && typeof rawCfg === "object" ? rawCfg : {});
  }
  // Strictly strip all per-window farm/gather maps, Plan Script, Smart Auto-Quest & account/character/server identity so a Preset NEVER overwrites another profile's map, plan, login, character, or server!
  if (safeCfg.authConfig && typeof safeCfg.authConfig === "object") {
    safeCfg.authConfig = {
      enabled: safeCfg.authConfig.enabled !== false,
      autoResumeBot: Boolean(safeCfg.authConfig.autoResumeBot)
    };
  }
  if (safeCfg.gatherConfig && typeof safeCfg.gatherConfig === "object") {
    delete safeCfg.gatherConfig.targetMap;
  }
  delete safeCfg.targetFarmMap;
  delete safeCfg.targetMap;
  delete safeCfg.scriptPlan;
  delete safeCfg.planScriptEnabled;
  delete safeCfg.smartAutoQuestEnabled;
  delete safeCfg.username;
  delete safeCfg.password;
  delete safeCfg.account;
  delete safeCfg.loginPassword;
  delete safeCfg.charName;
  delete safeCfg.serverName;
  return safeCfg;
}


// Job Lv. at which the plan changes to Class 1 / Class 2 (the bot also caps it at the class's max job level)
function planJobLevel(v, def) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 1 && n <= 99 ? n : def;
}

const META_PLAN_STAT_EXTENSIONS = {
  plan_meta_crusader_1_99: {
    appendQueue: [
      { stat: "INT", to: 70 },
      { stat: "STR", to: 70 },
      { stat: "DEX", to: 65 },
      { stat: "INT", to: 85 },
      { stat: "STR", to: 85 }
    ],
    targets: { STR: 85, AGI: 1, VIT: 99, INT: 85, DEX: 65, LUK: 1 }
  },
  plan_meta_priest_1_99: {
    appendQueue: [
      { stat: "VIT", to: 90 },
      { stat: "DEX", to: 85 },
      { stat: "VIT", to: 99 },
      { stat: "DEX", to: 99 }
    ],
    targets: { STR: 1, AGI: 1, VIT: 99, INT: 99, DEX: 99, LUK: 1 }
  },
  plan_meta_hunter_1_99: {
    appendQueue: [
      { stat: "AGI", to: 90 },
      { stat: "LUK", to: 65 },
      { stat: "VIT", to: 40 },
      { stat: "AGI", to: 99 },
      { stat: "LUK", to: 80 }
    ],
    targets: { STR: 1, AGI: 99, VIT: 40, INT: 25, DEX: 99, LUK: 80 }
  },
  plan_meta_bard_1_99: {
    appendQueue: [
      { stat: "VIT", to: 70 },
      { stat: "INT", to: 50 },
      { stat: "AGI", to: 90 },
      { stat: "VIT", to: 85 },
      { stat: "AGI", to: 99 }
    ],
    targets: { STR: 1, AGI: 99, VIT: 85, INT: 50, DEX: 99, LUK: 1 }
  },
  plan_meta_dancer_1_99: {
    appendQueue: [
      { stat: "VIT", to: 70 },
      { stat: "INT", to: 50 },
      { stat: "AGI", to: 90 },
      { stat: "VIT", to: 85 },
      { stat: "AGI", to: 99 }
    ],
    targets: { STR: 1, AGI: 99, VIT: 85, INT: 50, DEX: 99, LUK: 1 }
  },
  plan_meta_blacksmith_1_99: {
    appendQueue: [
      { stat: "AGI", to: 85 },
      { stat: "VIT", to: 70 },
      { stat: "DEX", to: 65 },
      { stat: "AGI", to: 95 },
      { stat: "VIT", to: 85 }
    ],
    targets: { STR: 99, AGI: 95, VIT: 85, INT: 1, DEX: 65, LUK: 1 }
  }
};

function buildDefaultNightcampPriestPlan() {
  return {
    id: "plan_nc_priest_bishop_1_50",
    name: "✨ [แนะนำอันดับ 1] พระ ➔ บิชอป ➔ นักบุญแสงดาว (สายเวทแสงอมตะ ฮีล+ระเบิดรอบตัว+บาเรีย ไม่เปลืองยา Lv.1–80+)",
    description: "สายฟาร์มโซโล่ที่เก่งและถึกที่สุดใน Season 2: ฮีลตัวเอง+ระเบิดแสงรอบตัว 340% MATK (0s CD) + บาเรียดูดซับดาเมจ + บัฟเร่งมานา 2 เท่า + แสงศักดิ์สิทธิ์แรง x2 กับมอนสุสาน/ความมืด ไม่ต้องซื้อยาแดง",
    autoQuestEnabled: true,
    autoJobChange: true,
    autoStatSkillEnabled: true,
    class1Target: "priest",
    class1JobLevel: 10,
    class2Target: "bishop",
    class2JobLevel: 50,
    class3Target: "starsaint",
    statBuild: {
      queue: [
        { stat: "INT", to: 30 },
        { stat: "DEX", to: 24 },
        { stat: "VIT", to: 24 },
        { stat: "INT", to: 45 },
        { stat: "DEX", to: 36 },
        { stat: "VIT", to: 36 },
        { stat: "INT", to: 60 },
        { stat: "DEX", to: 48 },
        { stat: "VIT", to: 48 },
        { stat: "INT", to: 80 },
        { stat: "DEX", to: 60 },
        { stat: "VIT", to: 60 }
      ],
      targets: { STR: 1, AGI: 1, VIT: 60, INT: 80, DEX: 60, LUK: 1 },
      priorityOrder: ["INT", "VIT", "DEX", "LUK", "AGI", "STR"]
    },
    skillBuild: {
      skillPointQueue: [
        // Traveler (9 pts)
        "mastery", "mastery", "mastery", "mastery", "mastery",
        "body", "body", "body", "body",
        // Class 1 Priest (49 pts)
        "holylight", "holylight", "holylight", "holylight", "holylight", "holylight", "holylight", "holylight", "holylight",
        "pr_heal", "pr_heal", "pr_heal", "pr_heal",
        "blessing", "blessing", "blessing", "blessing",
        "pr_agi", "pr_agi", "pr_agi", "pr_agi", "pr_agi",
        "pr_demonbane", "pr_demonbane", "pr_demonbane", "pr_demonbane",
        "magnus", "magnus", "magnus", "magnus", "magnus",
        "pr_protect", "pr_protect", "pr_protect", "pr_protect", "pr_protect",
        "pr_angelus", "pr_angelus", "pr_angelus",
        "pr_heal", "pr_heal", "pr_heal", "pr_heal", "pr_heal",
        "blessing", "blessing", "blessing", "blessing", "blessing",
        // Class 2 Bishop (49 pts)
        "bi_heal", "bi_heal", "bi_heal", "bi_heal", "bi_heal", "bi_heal", "bi_heal", "bi_heal", "bi_heal",
        "bi_barrier", "bi_barrier", "bi_barrier", "bi_barrier", "bi_barrier",
        "bi_meditatio", "bi_meditatio", "bi_meditatio", "bi_meditatio", "bi_meditatio",
        "bi_magnificat", "bi_magnificat", "bi_magnificat", "bi_magnificat", "bi_magnificat",
        "bi_sanctuary", "bi_sanctuary", "bi_sanctuary", "bi_sanctuary", "bi_sanctuary",
        "bi_turnundead", "bi_turnundead", "bi_turnundead", "bi_turnundead", "bi_turnundead",
        "bi_turnundead", "bi_turnundead", "bi_turnundead", "bi_turnundead", "bi_turnundead",
        "bi_lexdivina",
        "bi_miracle", "bi_miracle", "bi_miracle", "bi_miracle", "bi_miracle",
        "bi_barrier", "bi_barrier", "bi_barrier", "bi_barrier",
        // Class 3 Star Saint (49 pts)
        "ss_faith", "ss_faith", "ss_faith", "ss_faith", "ss_faith", "ss_faith", "ss_faith", "ss_faith", "ss_faith",
        "ss_heal", "ss_heal", "ss_heal", "ss_heal", "ss_heal", "ss_heal", "ss_heal", "ss_heal", "ss_heal", "ss_heal",
        "ss_turn", "ss_turn", "ss_turn", "ss_turn", "ss_turn", "ss_turn", "ss_turn", "ss_turn", "ss_turn", "ss_turn",
        "ss_sanct", "ss_sanct", "ss_sanct", "ss_sanct", "ss_sanct", "ss_sanct", "ss_sanct", "ss_sanct", "ss_sanct", "ss_sanct",
        "ss_awaken", "ss_awaken", "ss_awaken", "ss_awaken", "ss_awaken",
        "ss_lex", "ss_lex", "ss_lex", "ss_lex", "ss_lex"
      ],
      plannedLevels: {
        mastery: 5, body: 4,
        holylight: 9, pr_heal: 9, blessing: 9, pr_agi: 5, pr_demonbane: 4, magnus: 5, pr_protect: 5, pr_angelus: 3,
        bi_heal: 9, bi_barrier: 9, bi_meditatio: 5, bi_magnificat: 5, bi_sanctuary: 5, bi_turnundead: 10, bi_lexdivina: 1, bi_miracle: 5,
        ss_faith: 9, ss_heal: 10, ss_turn: 10, ss_sanct: 10, ss_awaken: 5, ss_lex: 5
      },
      facets: {}
    },
    triggers: [
      {
        id: "trig_nc_lv1",
        type: "base_level",
        targetLevel: 1,
        actions: [
          { id: "act_nc_aq1", type: "auto_quest", questMode: "until_level", untilLevel: 12, untilQuest: "MQ08" },
          { id: "act_nc_eq1", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_job10",
        type: "job_level",
        classId: "traveler",
        targetLevel: 10,
        actions: [
          { id: "act_nc_c1", type: "change_class", targetClass: "priest" },
          { id: "act_nc_eq2", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv12",
        type: "base_level",
        targetLevel: 12,
        actions: [
          { id: "act_nc_sell12", type: "sell_trip", sellMaterials: true, redQty: 15, blueQty: 20 },
          { id: "act_nc_map12", type: "change_map", targetMap: "graveyard", targetMonster: "" },
          { id: "act_nc_eq12", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv24",
        type: "base_level",
        targetLevel: 24,
        actions: [
          { id: "act_nc_map24", type: "change_map", targetMap: "giantbones", targetMonster: "" },
          { id: "act_nc_eq24", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv30",
        type: "base_level",
        targetLevel: 30,
        actions: [
          { id: "act_nc_sell30", type: "sell_trip", sellMaterials: true, redQty: 15, blueQty: 25 },
          { id: "act_nc_map30", type: "change_map", targetMap: "coffinhollow", targetMonster: "" },
          { id: "act_nc_eq30", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv36",
        type: "base_level",
        targetLevel: 36,
        actions: [
          { id: "act_nc_sell36", type: "sell_trip", sellMaterials: true, redQty: 15, blueQty: 25 },
          { id: "act_nc_map36", type: "change_map", targetMap: "crypt1", targetMonster: "" },
          { id: "act_nc_eq36", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_job50_c1",
        type: "job_level",
        classId: "priest",
        targetLevel: 50,
        actions: [
          { id: "act_nc_c2", type: "change_class", targetClass: "bishop" },
          { id: "act_nc_eq_c2", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv48",
        type: "base_level",
        targetLevel: 48,
        actions: [
          { id: "act_nc_sell48", type: "sell_trip", sellMaterials: true, redQty: 15, blueQty: 25 },
          { id: "act_nc_map48", type: "change_map", targetMap: "crypt2", targetMonster: "" },
          { id: "act_nc_eq48", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv58",
        type: "base_level",
        targetLevel: 58,
        actions: [
          { id: "act_nc_map58", type: "change_map", targetMap: "poisonvillage", targetMonster: "" },
          { id: "act_nc_eq58", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv64",
        type: "base_level",
        targetLevel: 64,
        actions: [
          { id: "act_nc_map64", type: "change_map", targetMap: "silentfarm", targetMonster: "" },
          { id: "act_nc_eq64", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv73",
        type: "base_level",
        targetLevel: 73,
        actions: [
          { id: "act_nc_map73", type: "change_map", targetMap: "nightmarket", targetMonster: "" },
          { id: "act_nc_eq73", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv80",
        type: "base_level",
        targetLevel: 80,
        actions: [
          { id: "act_nc_map80", type: "change_map", targetMap: "warehouses", targetMonster: "" },
          { id: "act_nc_eq80", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv87",
        type: "base_level",
        targetLevel: 87,
        actions: [
          { id: "act_nc_map87", type: "change_map", targetMap: "shipgrave", targetMonster: "" },
          { id: "act_nc_eq87", type: "equip_best", itemName: "" }
        ]
      }
    ],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampPriestWispPlan() {
  return {
    id: "plan_nc_priest_wisp_1_50",
    name: "🧚 [แนะนำสายฟาร์มไว] พระ ➔ ผู้เลี้ยงดวงไฟ ➔ ผู้เลี้ยงดวงดาว (ดวงไฟวิญญาณ 5 ดวงยิงออโต้ฟรี + ระเบิดหมู่ + โล่ฮีล Lv.1–80+)",
    description: "ถือกระดิ่งวิญญาณ + โล่: ดวงไฟวิญญาณ 5 ดวงลอยรอบตัวยิงมอนเองฟรี (0 SP) + แปะดวงไฟระเบิดหมู่ทุก 0.3 วิ + ดวงไฟโอบกายเป็นโล่และฮีลตัวเองอัตโนมัติ",
    autoQuestEnabled: true,
    autoJobChange: true,
    autoStatSkillEnabled: true,
    class1Target: "priest",
    class1JobLevel: 10,
    class2Target: "wisp",
    class2JobLevel: 50,
    class3Target: "starshepherd",
    statBuild: {
      queue: [
        { stat: "INT", to: 30 },
        { stat: "AGI", to: 24 },
        { stat: "VIT", to: 20 },
        { stat: "DEX", to: 20 },
        { stat: "INT", to: 45 },
        { stat: "AGI", to: 36 },
        { stat: "VIT", to: 30 },
        { stat: "DEX", to: 30 },
        { stat: "INT", to: 65 },
        { stat: "AGI", to: 50 },
        { stat: "VIT", to: 45 },
        { stat: "DEX", to: 45 },
        { stat: "INT", to: 80 }
      ],
      targets: { STR: 1, AGI: 50, VIT: 45, INT: 80, DEX: 45, LUK: 1 },
      priorityOrder: ["INT", "AGI", "VIT", "DEX", "LUK", "STR"]
    },
    skillBuild: {
      skillPointQueue: [
        // Traveler (9 pts)
        "mastery", "mastery", "mastery", "mastery", "mastery",
        "body", "body", "body", "body",
        // Class 1 Priest (49 pts): includes pr_macemastery Lv 3 + pr_duple Lv 10 to unlock ws_call & auto-proc holy light
        "holylight", "holylight", "holylight", "holylight", "holylight", "holylight", "holylight", "holylight", "holylight",
        "pr_heal", "pr_heal", "pr_heal", "pr_heal",
        "blessing", "blessing", "blessing", "blessing",
        "pr_agi", "pr_agi", "pr_agi", "pr_agi", "pr_agi",
        "pr_macemastery", "pr_macemastery", "pr_macemastery",
        "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple",
        "pr_protect", "pr_protect", "pr_protect", "pr_protect", "pr_protect",
        "blessing", "blessing", "blessing", "blessing", "blessing",
        "pr_agi", "pr_agi", "pr_agi", "pr_agi",
        // Class 2 Wisp (49 pts)
        "ws_flock", "ws_flock", "ws_flock", "ws_flock", "ws_flock", "ws_flock", "ws_flock", "ws_flock", "ws_flock",
        "ws_swarm", "ws_swarm", "ws_swarm", "ws_swarm", "ws_swarm", "ws_swarm", "ws_swarm", "ws_swarm", "ws_swarm", "ws_swarm",
        "ws_heart", "ws_heart", "ws_heart", "ws_heart", "ws_heart",
        "ws_latch", "ws_latch", "ws_latch", "ws_latch",
        "ws_burst",
        "ws_call", "ws_call", "ws_call", "ws_call", "ws_call",
        "ws_mark", "ws_mark", "ws_mark", "ws_mark", "ws_mark",
        "ws_rush", "ws_rush", "ws_rush", "ws_rush", "ws_rush",
        "ws_night", "ws_night", "ws_night", "ws_night", "ws_night",
        // Class 3 Star Shepherd (49 pts)
        "st_merge", "st_merge", "st_merge", "st_merge", "st_merge", "st_merge", "st_merge", "st_merge", "st_merge",
        "st_mark", "st_mark", "st_mark", "st_mark", "st_mark", "st_mark", "st_mark", "st_mark", "st_mark", "st_mark",
        "st_rush", "st_rush", "st_rush", "st_rush", "st_rush", "st_rush", "st_rush", "st_rush", "st_rush", "st_rush",
        "st_latch", "st_latch", "st_latch", "st_latch", "st_latch", "st_latch", "st_latch", "st_latch", "st_latch", "st_latch",
        "st_awaken", "st_awaken", "st_awaken", "st_awaken", "st_awaken",
        "st_burst", "st_burst", "st_burst", "st_burst", "st_burst"
      ],
      plannedLevels: {
        mastery: 5, body: 4,
        holylight: 9, pr_heal: 4, blessing: 9, pr_agi: 9, pr_macemastery: 3, pr_duple: 10, pr_protect: 5,
        ws_flock: 9, ws_swarm: 10, ws_heart: 5, ws_latch: 4, ws_burst: 1, ws_call: 5, ws_mark: 5, ws_rush: 5, ws_night: 5,
        st_merge: 9, st_mark: 10, st_rush: 10, st_latch: 10, st_awaken: 5, st_burst: 5
      },
      facets: {}
    },
    triggers: buildDefaultNightcampPriestPlan().triggers.map(t =>
      t.id === "trig_nc_job50_c1"
        ? { ...t, actions: [{ id: "act_nc_c2", type: "change_class", targetClass: "wisp" }, { id: "act_nc_eq_c2", type: "equip_best", itemName: "" }] }
        : t
    ),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampPriestMonkPlan() {
  return {
    id: "plan_nc_priest_monk_1_50",
    name: "👊 [แนะนำสายพระบู๊ประชิด] พระ ➔ นักพรต ➔ ปรมาจารย์หมัดดาวตก (กายเหล็กถึก 45% + หมัดสามดาว + คอมโบ 0 มานา Lv.1–80+)",
    description: "พระสายหมัดประชิด HP สูง: กายเหล็กลดดาเมจ 45% + หมัดสามดาวติดลูกปราณฟรี + ชุดหมัดพายุไม่เสีย SP หลังหมัดสามดาว + ฝ่ามือทะลวงปราณคริติคอล 100%",
    autoQuestEnabled: true,
    autoJobChange: true,
    autoStatSkillEnabled: true,
    class1Target: "priest",
    class1JobLevel: 10,
    class2Target: "monk",
    class2JobLevel: 50,
    class3Target: "meteorfist",
    statBuild: {
      queue: [
        { stat: "STR", to: 30 },
        { stat: "AGI", to: 28 },
        { stat: "VIT", to: 22 },
        { stat: "DEX", to: 20 },
        { stat: "STR", to: 45 },
        { stat: "AGI", to: 42 },
        { stat: "VIT", to: 34 },
        { stat: "DEX", to: 30 },
        { stat: "STR", to: 65 },
        { stat: "AGI", to: 60 },
        { stat: "VIT", to: 45 },
        { stat: "DEX", to: 42 },
        { stat: "STR", to: 80 }
      ],
      targets: { STR: 80, AGI: 60, VIT: 45, INT: 1, DEX: 42, LUK: 1 },
      priorityOrder: ["STR", "AGI", "VIT", "DEX", "LUK", "INT"]
    },
    skillBuild: {
      skillPointQueue: [
        // Traveler (9 pts)
        "mastery", "mastery", "mastery", "mastery", "mastery",
        "body", "body", "body", "body",
        // Class 1 Priest (49 pts)
        "pr_macemastery", "pr_macemastery", "pr_macemastery", "pr_macemastery", "pr_macemastery",
        "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple", "pr_duple",
        "pr_macemastery", "pr_macemastery", "pr_macemastery", "pr_macemastery", "pr_macemastery",
        "pr_heal", "pr_heal", "pr_heal", "pr_heal",
        "blessing", "blessing", "blessing", "blessing", "blessing", "blessing", "blessing", "blessing", "blessing",
        "pr_agi", "pr_agi", "pr_agi", "pr_agi", "pr_agi", "pr_agi", "pr_agi", "pr_agi", "pr_agi", "pr_agi",
        "pr_protect", "pr_protect", "pr_protect", "pr_protect", "pr_protect", "pr_protect",
        // Class 2 Monk (49 pts)
        "mo_spheres", "mo_spheres", "mo_spheres", "mo_spheres", "mo_spheres",
        "mo_triple", "mo_triple", "mo_triple", "mo_triple", "mo_triple", "mo_triple", "mo_triple", "mo_triple", "mo_triple", "mo_triple",
        "mo_ironfist", "mo_ironfist", "mo_ironfist", "mo_ironfist", "mo_ironfist",
        "mo_ironbody", "mo_ironbody", "mo_ironbody", "mo_ironbody", "mo_ironbody",
        "mo_chi", "mo_chi", "mo_chi", "mo_chi",
        "mo_impact", "mo_impact", "mo_impact",
        "mo_asura",
        "mo_palms", "mo_palms", "mo_palms", "mo_palms", "mo_palms",
        "mo_combo", "mo_combo", "mo_combo", "mo_combo", "mo_combo", "mo_combo",
        "mo_fury", "mo_fury", "mo_fury", "mo_fury", "mo_fury",
        // Class 3 Meteorfist (49 pts)
        "mf_combo", "mf_combo", "mf_combo", "mf_combo", "mf_combo", "mf_combo", "mf_combo", "mf_combo", "mf_combo",
        "mf_storm", "mf_storm", "mf_storm", "mf_storm", "mf_storm", "mf_storm", "mf_storm", "mf_storm", "mf_storm", "mf_storm",
        "mf_palms", "mf_palms", "mf_palms", "mf_palms", "mf_palms", "mf_palms", "mf_palms", "mf_palms", "mf_palms", "mf_palms",
        "mf_impact", "mf_impact", "mf_impact", "mf_impact", "mf_impact", "mf_impact", "mf_impact", "mf_impact", "mf_impact", "mf_impact",
        "mf_awaken", "mf_awaken", "mf_awaken", "mf_awaken", "mf_awaken",
        "mf_crush", "mf_crush", "mf_crush", "mf_crush", "mf_crush"
      ],
      plannedLevels: {
        mastery: 5, body: 4,
        pr_macemastery: 10, pr_duple: 10, pr_heal: 4, blessing: 9, pr_agi: 10, pr_protect: 6,
        mo_spheres: 5, mo_triple: 10, mo_ironfist: 5, mo_ironbody: 5, mo_chi: 4, mo_impact: 3, mo_asura: 1, mo_palms: 5, mo_combo: 6, mo_fury: 5,
        mf_combo: 9, mf_storm: 10, mf_palms: 10, mf_impact: 10, mf_awaken: 5, mf_crush: 5
      },
      facets: {}
    },
    triggers: buildDefaultNightcampPriestPlan().triggers.map(t =>
      t.id === "trig_nc_job50_c1"
        ? { ...t, actions: [{ id: "act_nc_c2", type: "change_class", targetClass: "monk" }, { id: "act_nc_eq_c2", type: "equip_best", itemName: "" }] }
        : t
    ),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampRoguePuppeteerPlan() {
  return {
    id: "plan_nc_rogue_puppeteer_1_50",
    name: "🎎 [Top 1 เซิร์ฟ Lv.66] โจร ➔ นักเชิดหุ่น ➔ จ้าวโรงหุ่นราตรี (สร้างหุ่นรบถาวรตีตามทุกฮิต + เชิดมอน 2 ตัวตีกันเอง + โรงละครหุ่นเชิด Lv.1–80+)",
    description: "บิ้ววิจัยจากอันดับ 1 เซิร์ฟ (Milo Lv.66): ถือไม้เชิดหุ่น+โล่ เรียกหุ่นไม้ยักษ์สู้ข้างเราถาวร (0 SP) + ชักใยหุ่นตีตามทุกครั้งที่เราตีปกติ + ระบำหุ่นหมุนฟาดรอบตัว + เชิดมอน 2 ตัวให้ตีพวกเดียวกันเอง + อัลติโรงละครหุ่นเชิดปิดม่าน 5800% ATK",
    autoQuestEnabled: true,
    autoJobChange: true,
    autoStatSkillEnabled: true,
    class1Target: "rogue",
    class1JobLevel: 10,
    class2Target: "puppeteer",
    class2JobLevel: 50,
    class3Target: "showmaster",
    statBuild: {
      queue: [
        { stat: "STR", to: 30 },
        { stat: "AGI", to: 30 },
        { stat: "DEX", to: 22 },
        { stat: "VIT", to: 20 },
        { stat: "STR", to: 48 },
        { stat: "AGI", to: 45 },
        { stat: "DEX", to: 32 },
        { stat: "LUK", to: 24 },
        { stat: "STR", to: 68 },
        { stat: "AGI", to: 62 },
        { stat: "VIT", to: 35 },
        { stat: "DEX", to: 45 },
        { stat: "STR", to: 80 },
        { stat: "AGI", to: 80 },
        { stat: "LUK", to: 45 }
      ],
      targets: { STR: 80, AGI: 80, VIT: 35, INT: 1, DEX: 45, LUK: 45 },
      priorityOrder: ["STR", "AGI", "DEX", "LUK", "VIT", "INT"]
    },
    preferredWeaponType: "puppet",
    skillBuild: {
      skillPointQueue: [
        // Round 0 (ก่อนรีสกิล - ช่วงโจร Class 1 Job 1->50: ข้ามโนวิซ 0 แต้ม เทลงมีดโจร 58 แต้มฟาร์มไวสุด)
        "ro_dagger", "ro_dagger", "ro_dagger", "ro_dagger", "ro_dagger", "ro_dagger", "ro_dagger", "ro_dagger", "ro_dagger", "ro_dagger",
        "ro_double", "ro_double", "ro_double", "ro_double", "ro_double", "ro_double", "ro_double", "ro_double", "ro_double", "ro_double",
        "ro_vital", "ro_vital", "ro_vital", "ro_vital", "ro_vital", "ro_vital", "ro_vital", "ro_vital", "ro_vital", "ro_vital",
        "sonic", "sonic", "sonic", "sonic", "sonic",
        "envenom", "envenom", "envenom", "envenom", "envenom", "envenom", "envenom", "envenom", "envenom",
        "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart",
        "body", "body", "body", "body"
      ],
      plannedLevels: {
        ro_dagger: 10, ro_double: 10, ro_vital: 10, sonic: 5, envenom: 9, ro_venomheart: 10, body: 4
      },
      autoOff: ["ro_hide"],
      facets: {},
      resetRounds: [
        {
          round: 1,
          label: "รีสกิล #1",
          skillPointQueue: [
            // 58 แต้มแรกหลังรีสกิลที่ลุงโกโก้ทันทีที่เปลี่ยนเป็น นักเชิดหุ่น Job Lv.1:
            "pp_puppet", "pp_puppet", "pp_puppet", "pp_puppet", "pp_puppet", "pp_puppet", "pp_puppet", "pp_puppet", "pp_puppet",
            "pp_strings", "pp_strings", "pp_strings", "pp_strings", "pp_strings", "pp_strings", "pp_strings", "pp_strings", "pp_strings", "pp_strings",
            "pp_dance", "pp_dance", "pp_dance", "pp_dance", "pp_dance", "pp_dance", "pp_dance", "pp_dance", "pp_dance", "pp_dance",
            "pp_theatre", "pp_theatre", "pp_theatre", "pp_theatre", "pp_theatre",
            "shadowstep", "shadowstep", "ro_hide",
            "pp_control", "pp_control", "pp_control", "pp_control", "pp_control", "pp_control", "pp_control", "pp_control", "pp_control", "pp_control",
            "pp_soulstring", "pp_soulstring", "pp_soulstring", "pp_soulstring", "pp_soulstring",
            "pp_guide", "pp_guide", "pp_guide", "pp_guide", "pp_guide", "pp_guide",
            // อีก 49 แต้มระหว่างเก็บ Job นักเชิดหุ่น (รวม 107 แต้ม):
            "pp_guide", "pp_guide", "pp_guide", "pp_guide",
            "pp_swap", "pp_swap", "pp_swap", "pp_swap", "pp_swap",
            "body", "body", "body", "body", "body", "body", "body", "body", "body", "body",
            "mastery", "mastery", "mastery", "mastery", "mastery", "mastery", "mastery", "mastery", "mastery", "mastery",
            "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart", "ro_venomheart",
            "mind", "mind", "mind", "mind", "mind", "mind", "mind", "mind", "mind", "mind",
            // อีก 49 แต้มตอนขึ้น Class 3 จ้าวโรงหุ่นราตรี (รวม 156 แต้ม สายไม้เชิดหุ่น+โล่ 100%):
            "so_acts", "so_acts", "so_acts", "so_acts", "so_acts", "so_acts", "so_acts", "so_acts", "so_acts",
            "so_awaken", "so_awaken", "so_awaken", "so_awaken", "so_awaken",
            "so_dance", "so_dance", "so_dance", "so_dance", "so_dance", "so_dance", "so_dance", "so_dance", "so_dance", "so_dance",
            "so_swap", "so_swap", "so_swap", "so_swap", "so_swap", "so_swap", "so_swap", "so_swap", "so_swap", "so_swap",
            "envenom", "envenom", "envenom", "envenom", "envenom", "envenom", "envenom", "envenom", "envenom",
            "venomdust", "venomdust", "venomdust", "venomdust", "venomdust", "venomdust"
          ],
          plannedLevels: {
            pp_puppet: 9, pp_strings: 10, pp_dance: 10, pp_theatre: 5,
            shadowstep: 2, ro_hide: 1, pp_control: 10, pp_soulstring: 5,
            pp_guide: 10, pp_swap: 5, body: 10, mastery: 10, ro_venomheart: 10, mind: 10,
            so_acts: 9, so_awaken: 5, so_dance: 10, so_swap: 10, envenom: 9, venomdust: 6
          },
          autoOff: ["ro_hide", "shadowstep", "pp_stretch", "pp_bind"],
          facets: {}
        }
      ]
    },
    triggers: [
      {
        id: "trig_nc_lv1",
        type: "base_level",
        targetLevel: 1,
        actions: [
          { id: "act_nc_aq1", type: "auto_quest", questMode: "until_level", untilLevel: 12, untilQuest: "MQ08" },
          { id: "act_nc_eq1", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_job10",
        type: "job_level",
        classId: "traveler",
        targetLevel: 10,
        actions: [
          { id: "act_nc_c1", type: "change_class", targetClass: "rogue" },
          { id: "act_nc_eq2", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv12",
        type: "base_level",
        targetLevel: 12,
        actions: [
          { id: "act_nc_sell12", type: "sell_trip", sellMaterials: true, redQty: 30, blueQty: 20 },
          { id: "act_nc_map12", type: "change_map", targetMap: "farm2", targetMonster: "" },
          { id: "act_nc_eq12", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv16",
        type: "base_level",
        targetLevel: 16,
        actions: [
          { id: "act_nc_sell16", type: "sell_trip", sellMaterials: true, redQty: 30, blueQty: 20 },
          { id: "act_nc_map16", type: "change_map", targetMap: "marsh", targetMonster: "" },
          { id: "act_nc_eq16", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv21",
        type: "base_level",
        targetLevel: 21,
        actions: [
          { id: "act_nc_sell21", type: "sell_trip", sellMaterials: true, redQty: 35, blueQty: 25 },
          { id: "act_nc_map21", type: "change_map", targetMap: "graveyard", targetMonster: "" },
          { id: "act_nc_eq21", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv27",
        type: "base_level",
        targetLevel: 27,
        actions: [
          { id: "act_nc_sell27", type: "sell_trip", sellMaterials: true, redQty: 35, blueQty: 25 },
          { id: "act_nc_map27", type: "change_map", targetMap: "giantbones", targetMonster: "" },
          { id: "act_nc_eq27", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_job50_c1",
        type: "job_level",
        classId: "rogue",
        targetLevel: 50,
        actions: [
          { id: "act_nc_c2", type: "change_class", targetClass: "puppeteer" },
          { id: "act_nc_rst_c2", type: "reset_skills", resetMode: "auto" },
          { id: "act_nc_eq_c2", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv35",
        type: "base_level",
        targetLevel: 35,
        actions: [
          { id: "act_nc_sell35", type: "sell_trip", sellMaterials: true, redQty: 35, blueQty: 30 },
          { id: "act_nc_map35", type: "change_map", targetMap: "coffinhollow", targetMonster: "" },
          { id: "act_nc_eq35", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv42",
        type: "base_level",
        targetLevel: 42,
        actions: [
          { id: "act_nc_sell42", type: "sell_trip", sellMaterials: true, redQty: 35, blueQty: 30 },
          { id: "act_nc_map42", type: "change_map", targetMap: "crypt1", targetMonster: "" },
          { id: "act_nc_eq42", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv50",
        type: "base_level",
        targetLevel: 50,
        actions: [
          { id: "act_nc_sell50", type: "sell_trip", sellMaterials: true, redQty: 35, blueQty: 30 },
          { id: "act_nc_map50", type: "change_map", targetMap: "crypt2", targetMonster: "" },
          { id: "act_nc_eq50", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv59",
        type: "base_level",
        targetLevel: 59,
        actions: [
          { id: "act_nc_sell59", type: "sell_trip", sellMaterials: true, redQty: 35, blueQty: 30 },
          { id: "act_nc_map59", type: "change_map", targetMap: "poisonvillage", targetMonster: "" },
          { id: "act_nc_eq59", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv66",
        type: "base_level",
        targetLevel: 66,
        actions: [
          { id: "act_nc_sell66", type: "sell_trip", sellMaterials: true, redQty: 35, blueQty: 30 },
          { id: "act_nc_map66", type: "change_map", targetMap: "silentfarm", targetMonster: "" },
          { id: "act_nc_eq66", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv74",
        type: "base_level",
        targetLevel: 74,
        actions: [
          { id: "act_nc_sell74", type: "sell_trip", sellMaterials: true, redQty: 35, blueQty: 30 },
          { id: "act_nc_map74", type: "change_map", targetMap: "nightmarket", targetMonster: "" },
          { id: "act_nc_eq74", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_job50_c2",
        type: "job_level",
        classId: "puppeteer",
        targetLevel: 50,
        actions: [
          { id: "act_nc_c3", type: "change_class", targetClass: "showmaster" },
          { id: "act_nc_eq_c3", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv81",
        type: "base_level",
        targetLevel: 81,
        actions: [
          { id: "act_nc_sell81", type: "sell_trip", sellMaterials: true, redQty: 35, blueQty: 30 },
          { id: "act_nc_map81", type: "change_map", targetMap: "warehouses", targetMonster: "" },
          { id: "act_nc_eq81", type: "equip_best", itemName: "" }
        ]
      },
      {
        id: "trig_nc_lv88",
        type: "base_level",
        targetLevel: 88,
        actions: [
          { id: "act_nc_sell88", type: "sell_trip", sellMaterials: true, redQty: 35, blueQty: 30 },
          { id: "act_nc_map88", type: "change_map", targetMap: "shipgrave", targetMonster: "" },
          { id: "act_nc_eq88", type: "equip_best", itemName: "" }
        ]
      }
    ],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampPriestLightkeeperPlan() {
  return {
    id: "plan_nc_priest_lightkeeper_1_50",
    name: "🕯️ [Top 1 สายพระ Lv.62] พระ ➔ ผู้จุดตะเกียง ➔ ผู้เฝ้าประภาคาร (รัศมีแสงเผาผีรอบตัว 0 SP + โคมแก้วฮีล + ปักคบเพลิงคู่ Lv.1–80+)",
    description: "บิ้ววิจัยจากอันดับ 1 สายพระ (ถึงคิว Lv.62): ถือคบเพลิง+โล่ รัศมีแสงเผามอนอมตะ/ความมืดรอบตัวทุกวินาทีฟรี (0 SP) + วางโคมแก้วฮีลต่อเนื่อง + ปักคบเพลิง 2 เสาช่วยเผาหมู่ + รุ่งอรุณรัศมี 1000",
    autoQuestEnabled: true,
    autoJobChange: true,
    autoStatSkillEnabled: true,
    class1Target: "priest",
    class1JobLevel: 10,
    class2Target: "lightkeeper",
    class2JobLevel: 50,
    class3Target: "beacon",
    statBuild: {
      queue: [
        { stat: "INT", to: 30 },
        { stat: "VIT", to: 25 },
        { stat: "DEX", to: 22 },
        { stat: "INT", to: 48 },
        { stat: "VIT", to: 38 },
        { stat: "DEX", to: 34 },
        { stat: "INT", to: 68 },
        { stat: "VIT", to: 52 },
        { stat: "DEX", to: 48 },
        { stat: "INT", to: 80 },
        { stat: "VIT", to: 65 },
        { stat: "DEX", to: 60 }
      ],
      targets: { STR: 1, AGI: 1, VIT: 65, INT: 80, DEX: 60, LUK: 1 },
      priorityOrder: ["INT", "VIT", "DEX", "AGI", "LUK", "STR"]
    },
    skillBuild: {
      skillPointQueue: [
        // Traveler (9 pts)
        "mastery", "mastery", "mastery", "mastery", "mastery",
        "body", "body", "body", "body",
        // Class 1 Priest (49 pts)
        "holylight", "holylight", "holylight", "holylight", "holylight", "holylight", "holylight", "holylight", "holylight",
        "pr_heal", "pr_heal", "pr_heal", "pr_heal",
        "blessing", "blessing", "blessing", "blessing",
        "pr_agi", "pr_agi", "pr_agi", "pr_agi", "pr_agi",
        "pr_macemastery", "pr_macemastery", "pr_macemastery",
        "pr_demonbane", "pr_demonbane", "pr_demonbane", "pr_demonbane", "pr_demonbane",
        "magnus", "magnus", "magnus", "magnus", "magnus",
        "pr_protect", "pr_protect", "pr_protect", "pr_protect", "pr_protect",
        "pr_heal", "pr_heal", "pr_heal", "pr_heal",
        "blessing", "blessing", "blessing", "blessing", "blessing",
        // Class 2 Lightkeeper (49 pts)
        "lk_radiance", "lk_radiance", "lk_radiance", "lk_radiance", "lk_radiance", "lk_radiance", "lk_radiance", "lk_radiance", "lk_radiance", "lk_radiance",
        "lk_lighthouse", "lk_lighthouse", "lk_lighthouse", "lk_lighthouse", "lk_lighthouse",
        "lk_torchmastery", "lk_torchmastery", "lk_torchmastery", "lk_torchmastery", "lk_torchmastery",
        "lk_swing", "lk_swing", "lk_swing", "lk_swing",
        "lk_plant", "lk_plant", "lk_plant", "lk_plant", "lk_plant",
        "lk_faith", "lk_faith", "lk_faith", "lk_faith", "lk_faith",
        "lk_lamp", "lk_lamp", "lk_lamp", "lk_lamp",
        "lk_flare", "lk_flare", "lk_flare", "lk_flare", "lk_flare",
        "lk_flash",
        "lk_dawn", "lk_dawn", "lk_dawn", "lk_dawn", "lk_dawn",
        // Class 3 Beacon (49 pts)
        "bc_beam", "bc_beam", "bc_beam", "bc_beam", "bc_beam", "bc_beam", "bc_beam", "bc_beam", "bc_beam",
        "bc_swing", "bc_swing", "bc_swing", "bc_swing", "bc_swing", "bc_swing", "bc_swing", "bc_swing", "bc_swing", "bc_swing",
        "bc_flare", "bc_flare", "bc_flare", "bc_flare", "bc_flare", "bc_flare", "bc_flare", "bc_flare", "bc_flare", "bc_flare",
        "bc_dawn", "bc_dawn", "bc_dawn", "bc_dawn", "bc_dawn", "bc_dawn", "bc_dawn", "bc_dawn", "bc_dawn", "bc_dawn",
        "bc_awaken", "bc_awaken", "bc_awaken", "bc_awaken", "bc_awaken",
        "bc_flash", "bc_flash", "bc_flash", "bc_flash", "bc_flash"
      ],
      plannedLevels: {
        mastery: 5, body: 4,
        holylight: 9, pr_heal: 8, blessing: 9, pr_agi: 5, pr_macemastery: 3, pr_demonbane: 5, magnus: 5, pr_protect: 5,
        lk_radiance: 10, lk_lighthouse: 5, lk_torchmastery: 5, lk_swing: 4, lk_plant: 5, lk_faith: 5, lk_lamp: 4, lk_flare: 5, lk_flash: 1, lk_dawn: 5,
        bc_beam: 9, bc_swing: 10, bc_flare: 10, bc_dawn: 10, bc_awaken: 5, bc_flash: 5
      },
      facets: {}
    },
    triggers: buildDefaultNightcampPriestPlan().triggers.map(t =>
      t.id === "trig_nc_job50_c1"
        ? { ...t, actions: [{ id: "act_nc_c2", type: "change_class", targetClass: "lightkeeper" }, { id: "act_nc_eq_c2", type: "equip_best", itemName: "" }] }
        : t
    ),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampKnightBerserkerPlan() {
  return {
    id: "plan_nc_knight_berserker_1_50",
    name: "🩸 [Top 1 สายอัศวิน Lv.61] อัศวิน ➔ เบอร์เซิร์กเกอร์ ➔ จอมคลั่งจันทร์เลือด (ดูดเลือดอมตะ + ดาบพายุหมุน + เลือดเดือดคูณดาเมจ Lv.1–80+)",
    description: "บิ้ววิจัยจากอันดับ 1 สายอัศวิน (แมงแปะ Lv.61): ถือขวานยักษ์/ดาบใหญ่ สัญญาเลือดดูดเลือดทุกฮิตที่ทำดาเมจ + ดาบพายุหมุนกวาดรอบตัว + ฟันประหารคริแรง + ร่างยักษ์จันทร์เลือด",
    autoQuestEnabled: true,
    autoJobChange: true,
    autoStatSkillEnabled: true,
    class1Target: "knight",
    class1JobLevel: 10,
    class2Target: "berserker",
    class2JobLevel: 50,
    class3Target: "bloodmoon",
    statBuild: {
      queue: [
        { stat: "STR", to: 32 },
        { stat: "AGI", to: 28 },
        { stat: "VIT", to: 24 },
        { stat: "DEX", to: 20 },
        { stat: "STR", to: 50 },
        { stat: "AGI", to: 42 },
        { stat: "VIT", to: 36 },
        { stat: "DEX", to: 30 },
        { stat: "STR", to: 68 },
        { stat: "AGI", to: 58 },
        { stat: "VIT", to: 50 },
        { stat: "STR", to: 80 },
        { stat: "AGI", to: 72 },
        { stat: "VIT", to: 65 }
      ],
      targets: { STR: 80, AGI: 72, VIT: 65, INT: 1, DEX: 30, LUK: 1 },
      priorityOrder: ["STR", "AGI", "VIT", "DEX", "LUK", "INT"]
    },
    skillBuild: {
      skillPointQueue: [
        // Traveler (9 pts)
        "mastery", "mastery", "mastery", "mastery", "mastery",
        "body", "body", "body", "body",
        // Class 1 Knight (49 pts)
        "kn_swordmastery", "kn_swordmastery", "kn_swordmastery", "kn_swordmastery", "kn_swordmastery", "kn_swordmastery", "kn_swordmastery", "kn_swordmastery", "kn_swordmastery", "kn_swordmastery",
        "kn_quicken", "kn_quicken", "kn_quicken", "kn_quicken", "kn_quicken", "kn_quicken", "kn_quicken", "kn_quicken", "kn_quicken", "kn_quicken",
        "kn_cleave", "kn_cleave", "kn_cleave", "kn_cleave", "kn_cleave", "kn_cleave", "kn_cleave", "kn_cleave", "kn_cleave", "kn_cleave",
        "kn_aurablade", "kn_aurablade", "kn_aurablade", "kn_aurablade", "kn_aurablade",
        "kn_ironskin", "kn_ironskin", "kn_ironskin", "kn_ironskin", "kn_ironskin", "kn_ironskin", "kn_ironskin", "kn_ironskin", "kn_ironskin",
        "kn_berserk", "kn_berserk", "kn_berserk", "kn_berserk", "kn_berserk",
        // Class 2 Berserker (49 pts)
        "bk_crosscut", "bk_crosscut", "bk_crosscut", "bk_crosscut",
        "bk_whirlwind", "bk_whirlwind", "bk_whirlwind", "bk_whirlwind", "bk_whirlwind", "bk_whirlwind", "bk_whirlwind", "bk_whirlwind", "bk_whirlwind", "bk_whirlwind",
        "bk_guillotine", "bk_guillotine", "bk_guillotine", "bk_guillotine", "bk_guillotine", "bk_guillotine", "bk_guillotine", "bk_guillotine", "bk_guillotine", "bk_guillotine",
        "bk_frenzy", "bk_frenzy", "bk_frenzy", "bk_frenzy", "bk_frenzy", "bk_frenzy", "bk_frenzy", "bk_frenzy", "bk_frenzy", "bk_frenzy",
        "bk_pact", "bk_pact", "bk_pact", "bk_pact", "bk_pact",
        "bk_smash", "bk_smash",
        "bk_leap", "bk_leap", "bk_leap",
        "bk_titan", "bk_titan", "bk_titan", "bk_titan", "bk_titan",
        // Class 3 Bloodmoon (49 pts)
        "bm_moon", "bm_moon", "bm_moon", "bm_moon", "bm_moon", "bm_moon", "bm_moon", "bm_moon", "bm_moon",
        "bm_cross", "bm_cross", "bm_cross", "bm_cross", "bm_cross", "bm_cross", "bm_cross", "bm_cross", "bm_cross", "bm_cross",
        "bm_guillotine", "bm_guillotine", "bm_guillotine", "bm_guillotine", "bm_guillotine", "bm_guillotine", "bm_guillotine", "bm_guillotine", "bm_guillotine", "bm_guillotine",
        "bm_smash", "bm_smash", "bm_smash", "bm_smash", "bm_smash", "bm_smash", "bm_smash", "bm_smash", "bm_smash", "bm_smash",
        "bm_awaken", "bm_awaken", "bm_awaken", "bm_awaken", "bm_awaken",
        "bm_leap", "bm_leap", "bm_leap", "bm_leap", "bm_leap"
      ],
      plannedLevels: {
        mastery: 5, body: 4,
        kn_swordmastery: 10, kn_quicken: 10, kn_cleave: 10, kn_aurablade: 5, kn_ironskin: 9, kn_berserk: 5,
        bk_crosscut: 4, bk_whirlwind: 10, bk_guillotine: 10, bk_frenzy: 10, bk_pact: 5, bk_smash: 2, bk_leap: 3, bk_titan: 5,
        bm_moon: 9, bm_cross: 10, bm_guillotine: 10, bm_smash: 10, bm_awaken: 5, bm_leap: 5
      },
      facets: {}
    },
    triggers: buildDefaultNightcampPriestPlan().triggers.map(t => {
      if (t.id === "trig_nc_job10") return { ...t, actions: [{ id: "act_nc_c1", type: "change_class", targetClass: "knight" }, { id: "act_nc_eq2", type: "equip_best", itemName: "" }] };
      if (t.id === "trig_nc_job50_c1") return { ...t, classId: "knight", actions: [{ id: "act_nc_c2", type: "change_class", targetClass: "berserker" }, { id: "act_nc_eq_c2", type: "equip_best", itemName: "" }] };
      return t;
    }),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampMageArchmagePlan() {
  return {
    id: "plan_nc_mage_archmage_1_50",
    name: "🔮 [Top 1 สายจอมเวท Lv.59] จอมเวท ➔ อาร์คเมจ ➔ จอมเวทดาราจักร (ลูกแก้ว 3 ธาตุยิงฟรี + สายฟ้าลูกโซ่ชิ่ง + มหาเวทสามธาตุ Lv.1–80+)",
    description: "บิ้ววิจัยจากอันดับ 1 สายจอมเวท (Guschu Lv.59): ถือคทา/ออร์บ เปิดลูกแก้วไฟ+น้ำ+ลมลอยรอบตัวยิงปฏิกิริยาลูกโซ่อัตโนมัติ + สายฟ้าลูกโซ่ชิ่งกวาดมอนทั้งจอ + เจ้าแห่งอสนี + มหาเวทสามธาตุ",
    autoQuestEnabled: true,
    autoJobChange: true,
    autoStatSkillEnabled: true,
    class1Target: "mage",
    class1JobLevel: 10,
    class2Target: "archmage",
    class2JobLevel: 50,
    class3Target: "astral",
    statBuild: {
      queue: [
        { stat: "INT", to: 32 },
        { stat: "DEX", to: 26 },
        { stat: "VIT", to: 20 },
        { stat: "INT", to: 50 },
        { stat: "DEX", to: 38 },
        { stat: "VIT", to: 30 },
        { stat: "INT", to: 68 },
        { stat: "DEX", to: 52 },
        { stat: "VIT", to: 42 },
        { stat: "INT", to: 80 },
        { stat: "DEX", to: 65 },
        { stat: "VIT", to: 55 }
      ],
      targets: { STR: 1, AGI: 1, VIT: 55, INT: 80, DEX: 65, LUK: 1 },
      priorityOrder: ["INT", "DEX", "VIT", "AGI", "LUK", "STR"]
    },
    skillBuild: {
      skillPointQueue: [
        // Traveler (9 pts)
        "mastery", "mastery", "mastery", "mastery", "mastery",
        "body", "body", "body", "body",
        // Class 1 Mage (49 pts)
        "thunder", "thunder", "thunder", "thunder", "thunder", "thunder", "thunder", "thunder", "thunder",
        "mg_stormheart", "mg_stormheart", "mg_stormheart", "mg_stormheart", "mg_stormheart", "mg_stormheart", "mg_stormheart", "mg_stormheart", "mg_stormheart", "mg_stormheart",
        "mg_fireheart", "mg_fireheart", "mg_fireheart", "mg_fireheart", "mg_fireheart",
        "mg_staffmastery", "mg_staffmastery", "mg_staffmastery", "mg_staffmastery", "mg_staffmastery",
        "mg_autospell", "mg_autospell", "mg_autospell", "mg_autospell", "mg_autospell",
        "mg_sprecovery", "mg_sprecovery", "mg_sprecovery", "mg_sprecovery", "mg_sprecovery",
        "mg_memorize", "mg_memorize", "mg_memorize", "mg_memorize", "mg_memorize",
        "meteor", "meteor", "meteor", "meteor", "meteor",
        // Class 2 Archmage (49 pts)
        "am_chain", "am_chain", "am_chain", "am_chain", "am_chain", "am_chain", "am_chain", "am_chain", "am_chain", "am_chain",
        "am_lordthunder", "am_lordthunder", "am_lordthunder", "am_lordthunder", "am_lordthunder", "am_lordthunder", "am_lordthunder", "am_lordthunder", "am_lordthunder", "am_lordthunder",
        "am_overcharge",
        "am_orbfire", "am_orbfire", "am_orbfire", "am_orbfire", "am_orbfire",
        "am_orbwater", "am_orbwater", "am_orbwater", "am_orbwater", "am_orbwater",
        "am_orbwind", "am_orbwind", "am_orbwind",
        "am_chainreact", "am_chainreact", "am_chainreact", "am_chainreact", "am_chainreact",
        "am_convergence", "am_convergence", "am_convergence", "am_convergence", "am_convergence",
        "am_trinity", "am_trinity", "am_trinity", "am_trinity", "am_trinity",
        // Class 3 Astral (49 pts)
        "ax_planets", "ax_planets", "ax_planets", "ax_planets", "ax_planets", "ax_planets", "ax_planets", "ax_planets", "ax_planets",
        "ax_chain", "ax_chain", "ax_chain", "ax_chain", "ax_chain", "ax_chain", "ax_chain", "ax_chain", "ax_chain", "ax_chain",
        "ax_lord", "ax_lord", "ax_lord", "ax_lord", "ax_lord", "ax_lord", "ax_lord", "ax_lord", "ax_lord", "ax_lord",
        "ax_orbs", "ax_orbs", "ax_orbs", "ax_orbs", "ax_orbs", "ax_orbs", "ax_orbs", "ax_orbs", "ax_orbs", "ax_orbs",
        "ax_awaken", "ax_awaken", "ax_awaken", "ax_awaken", "ax_awaken",
        "ax_recall", "ax_recall", "ax_recall", "ax_recall", "ax_recall"
      ],
      plannedLevels: {
        mastery: 5, body: 4,
        thunder: 9, mg_stormheart: 10, mg_fireheart: 5, mg_staffmastery: 5, mg_autospell: 5, mg_sprecovery: 5, mg_memorize: 5, meteor: 5,
        am_chain: 10, am_lordthunder: 10, am_overcharge: 1, am_orbfire: 5, am_orbwater: 5, am_orbwind: 3, am_chainreact: 5, am_convergence: 5, am_trinity: 5,
        ax_planets: 9, ax_chain: 10, ax_lord: 10, ax_orbs: 10, ax_awaken: 5, ax_recall: 5
      },
      facets: {}
    },
    triggers: buildDefaultNightcampPriestPlan().triggers.map(t => {
      if (t.id === "trig_nc_job10") return { ...t, actions: [{ id: "act_nc_c1", type: "change_class", targetClass: "mage" }, { id: "act_nc_eq2", type: "equip_best", itemName: "" }] };
      if (t.id === "trig_nc_job50_c1") return { ...t, classId: "mage", actions: [{ id: "act_nc_c2", type: "change_class", targetClass: "archmage" }, { id: "act_nc_eq_c2", type: "equip_best", itemName: "" }] };
      return t;
    }),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampParty5Slot1PaladinPlan() {
  const base = buildDefaultNightcampRoguePuppeteerPlan();
  const rep = (id, n) => Array(n).fill(id);
  return {
    ...base,
    id: "plan_nc_party5_slot1_tank_paladin",
    name: "👑 [ตี้ 5 คน · ช่อง 1 หัวตี้พาราสายปาโล่ คอมโบธาตุ ไฟ-พิษ-สายฟ้า] อัศวิน ➔ พาลาดิน ➔ ผู้พิทักษ์รุ่งสาง (สร้างตี้ TEAM1 + โล่พิฆาตชิ่ง 6 ตัว 0 วิ + กางเขนไฟ-พิษ + สายฟ้าแตก + สายใยพิทักษ์)",
    description: "แผนปาร์ตี้ 5 คน (ช่อง 1 หัวตี้แทงค์สายปาโล่ คอมโบธาตุ ไฟ-พิษ-สายฟ้า): สร้างปาร์ตี้ [TEAM1] อัตโนมัติตั้งแต่ Lv.1 · พอเปลี่ยนพาลาดินรีสกิลเทแต้มลง โล่พิฆาต Lv.10 ทันที (คูลดาวน์ 0 วิ ปาโล่ชิ่ง 6 ตัว 500% ATK ใส่รูนสายฟ้าแตก+รูนสาป รับธาตุอาวุธพิษ/ไฟเต็มๆ) + แสงกากบาทเผาผลาญ Lv.10 (รูนเผา+รูนกัดกร่อน จุดระเบิดพิษลุกไหม้ 8x ➔ ไฟลามทุ่ง ➔ โอเวอร์โหลด) + ตะโกนท้าทายรูนดูดรวบมอน + สายใยพิทักษ์รูนแบ่งปันบัฟทั้งตี้ + คลาส 3 โล่ตะวันพิฆาตปล่อยสายฟ้าทองชิ่งซ้ำ!",
    class1Target: "knight",
    class1JobLevel: 10,
    class2Target: "paladin",
    class2JobLevel: 50,
    class3Target: "dawnwarden",
    preferredWeaponType: "mace",
    partyConfig: {
      enabled: true,
      role: "leader",
      partyTag: "TEAM1",
      lootMode: "t",
      groupMode: "g",
      minLevel: 1,
      syncChannelAndMap: true,
      supFight: true,
      supHealPct: 75
    },
    statBuild: {
      queue: [
        { stat: "STR", to: 28 }, { stat: "VIT", to: 30 }, { stat: "DEX", to: 22 },
        { stat: "STR", to: 48 }, { stat: "VIT", to: 48 }, { stat: "DEX", to: 32 }, { stat: "INT", to: 22 },
        { stat: "STR", to: 68 }, { stat: "VIT", to: 65 }, { stat: "DEX", to: 40 },
        { stat: "STR", to: 78 }, { stat: "VIT", to: 78 }, { stat: "DEX", to: 45 }, { stat: "INT", to: 30 }
      ],
      targets: { STR: 78, AGI: 15, VIT: 78, INT: 30, DEX: 45, LUK: 1 },
      priorityOrder: ["STR", "VIT", "DEX", "INT", "AGI", "LUK"]
    },
    skillBuild: {
      skillPointQueue: [
        ...rep("kn_swordmastery", 10), ...rep("kn_quicken", 10), ...rep("kn_cleave", 10),
        ...rep("kn_ironskin", 10), ...rep("guard", 9), ...rep("kn_provoke", 5), ...rep("magnum", 4)
      ],
      plannedLevels: {
        kn_swordmastery: 10, kn_quicken: 10, kn_cleave: 10, kn_ironskin: 10, guard: 9, kn_provoke: 5, magnum: 4
      },
      autoOff: ["kn_berserk"],
      facets: {}
    },
    triggers: base.triggers.map(t => {
      if (t.id === "trig_nc_lv1") return {
        ...t,
        actions: [
          { id: "act_nc_p5_1", type: "party_setup", role: "leader", partyTag: "TEAM1", lootMode: "t", groupMode: "g" },
          ...t.actions
        ]
      };
      if (t.id === "trig_nc_job10") return { ...t, actions: [{ id: "act_nc_c1", type: "change_class", targetClass: "knight" }, { id: "act_nc_eq2", type: "equip_best", itemName: "" }] };
      if (t.id === "trig_nc_job50_c1") return { ...t, classId: "knight", actions: [{ id: "act_nc_c2", type: "change_class", targetClass: "paladin" }, { id: "act_nc_eq_c2", type: "equip_best", itemName: "" }] };
      return t;
    }),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampParty5Slot2BishopPlan() {
  const base = buildDefaultNightcampRoguePuppeteerPlan();
  const rep = (id, n) => Array(n).fill(id);
  return {
    ...base,
    id: "plan_nc_party5_slot2_support_bishop",
    name: "✨ [ตี้ 5 คน · ช่อง 2 พระซัพพอร์ตเต็มตัว] พระ ➔ บิชอป ➔ นักบุญแสงดาว (เข้าตี้ TEAM1 โหมดซัพเดินตาม + ชุบชีวิต + ฮีลหมู่ + เร่งมานา x2 ทั้งตี้)",
    description: "แผนปาร์ตี้ 5 คน (ช่อง 2 พระซัพหลัก): เข้าปาร์ตี้ [TEAM1] + เปิดโหมดพระซัพพอร์ตเดินตามหัวตี้ (ได้โบนัสพระซัพ +30% EXP ทั้งตี้ และยืดเวลาเพื่อนสลบเป็น 10 วิรอชุบ) · อัปชุบชีวิต Lv.5 + พรทั่วทัพ + บทเพลงเท้าไว + บทสวดฟื้นมานา x2 + ม่านแสงคุ้มภัย + ปาฏิหาริย์ชุบหมู่",
    class1Target: "priest",
    class1JobLevel: 10,
    class2Target: "bishop",
    class2JobLevel: 50,
    class3Target: "starsaint",
    partyConfig: {
      enabled: true,
      role: "support",
      partyTag: "TEAM1",
      lootMode: "t",
      groupMode: "g",
      minLevel: 1,
      syncChannelAndMap: true,
      supFight: true,
      supHealPct: 75
    },
    statBuild: {
      queue: [
        { stat: "INT", to: 32 }, { stat: "VIT", to: 26 }, { stat: "DEX", to: 22 },
        { stat: "INT", to: 52 }, { stat: "VIT", to: 42 }, { stat: "DEX", to: 36 },
        { stat: "INT", to: 72 }, { stat: "VIT", to: 58 }, { stat: "DEX", to: 48 },
        { stat: "INT", to: 80 }, { stat: "VIT", to: 70 }, { stat: "DEX", to: 60 }
      ],
      targets: { STR: 1, AGI: 1, VIT: 70, INT: 80, DEX: 60, LUK: 1 },
      priorityOrder: ["INT", "VIT", "DEX", "LUK", "AGI", "STR"]
    },
    skillBuild: {
      skillPointQueue: [
        ...rep("mind", 5), ...rep("body", 4),
        ...rep("pr_heal", 9), ...rep("pr_resurrect", 5), ...rep("blessing", 9), ...rep("pr_agi", 10),
        ...rep("pr_protect", 3), ...rep("pr_angelus", 3), ...rep("pr_gloria", 3), ...rep("pr_suffragium", 3), ...rep("holylight", 4),
        ...rep("bi_heal", 9), ...rep("bi_sanctuary", 5), ...rep("bi_miracle", 5), ...rep("bi_meditatio", 5),
        ...rep("bi_clementia", 5), ...rep("bi_canto", 5), ...rep("bi_magnificat", 5), ...rep("bi_barrier", 5),
        ...rep("bi_assumptio", 1), ...rep("bi_turnundead", 3), ...rep("bi_lexdivina", 1),
        ...rep("ss_faith", 9), ...rep("ss_awaken", 5), ...rep("ss_heal", 10), ...rep("ss_sanct", 10), ...rep("ss_turn", 10), ...rep("ss_lex", 5)
      ],
      plannedLevels: {
        mind: 5, body: 4,
        pr_heal: 9, pr_resurrect: 5, blessing: 9, pr_agi: 10, pr_protect: 3, pr_angelus: 3, pr_gloria: 3, pr_suffragium: 3, holylight: 4,
        bi_heal: 9, bi_sanctuary: 5, bi_miracle: 5, bi_meditatio: 5, bi_clementia: 5, bi_canto: 5, bi_magnificat: 5, bi_barrier: 5, bi_assumptio: 1, bi_turnundead: 3, bi_lexdivina: 1,
        ss_faith: 9, ss_awaken: 5, ss_heal: 10, ss_sanct: 10, ss_turn: 10, ss_lex: 5
      },
      autoOff: [],
      facets: {}
    },
    triggers: base.triggers.map(t => {
      if (t.id === "trig_nc_lv1") return {
        ...t,
        actions: [
          { id: "act_nc_p5_2", type: "party_setup", role: "support", partyTag: "TEAM1", lootMode: "t", groupMode: "g", supFight: true, supHealPct: 75 },
          ...t.actions
        ]
      };
      if (t.id === "trig_nc_job10") return { ...t, actions: [{ id: "act_nc_c1", type: "change_class", targetClass: "priest" }, { id: "act_nc_eq2", type: "equip_best", itemName: "" }] };
      if (t.id === "trig_nc_job50_c1") return { ...t, classId: "priest", actions: [{ id: "act_nc_c2", type: "change_class", targetClass: "bishop" }, { id: "act_nc_eq_c2", type: "equip_best", itemName: "" }] };
      return t;
    }),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampParty5Slot3PuppeteerPlan() {
  const base = buildDefaultNightcampRoguePuppeteerPlan();
  return {
    ...base,
    id: "plan_nc_party5_slot3_dps_puppeteer",
    name: "🎎 [ตี้ 5 คน · ช่อง 3 ดาเมจหุ่นรบ & รวบมอน] โจร ➔ นักเชิดหุ่น ➔ จ้าวโรงหุ่นราตรี (เข้าตี้ TEAM1 เกาะกลุ่ม + หุ่นรบถาวร + โรงละครหุ่นรวบมอนให้ตี้)",
    description: "แผนปาร์ตี้ 5 คน (ช่อง 3 ดาเมจหลัก & รวบมอน): เข้าปาร์ตี้ [TEAM1] ยืนเกาะกลุ่มหัวตี้เชื่อมด้ายแดง (+EXP/+Drop) · เรียกหุ่นไม้ยักษ์สู้ถาวร (0 SP) + เชิดมอน 2 ตัวช่วยตี้ + กางโรงละครหุ่นเชิดรวบมอนทั้งจอเข้ากลางวงให้ตี้รุมปั่น",
    partyConfig: {
      enabled: true,
      role: "member",
      partyTag: "TEAM1",
      lootMode: "t",
      groupMode: "g",
      minLevel: 1,
      syncChannelAndMap: true,
      supFight: true,
      supHealPct: 75
    },
    triggers: base.triggers.map(t => {
      if (t.id === "trig_nc_lv1") return {
        ...t,
        actions: [
          { id: "act_nc_p5_3", type: "party_setup", role: "member", partyTag: "TEAM1", lootMode: "t", groupMode: "g" },
          ...t.actions
        ]
      };
      return t;
    }),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampParty5Slot4ArchmagePlan() {
  const base = buildDefaultNightcampMageArchmagePlan();
  return {
    ...base,
    id: "plan_nc_party5_slot4_dps_archmage",
    name: "🔮 [ตี้ 5 คน · ช่อง 4 เวทหมู่ล้างจอ] จอมเวท ➔ อาร์คเมจ ➔ จอมเวทดาราจักร (เข้าตี้ TEAM1 เกาะกลุ่ม + สายฟ้าลูกโซ่ + ฝนดาวตก + มหาเวทสามธาตุ)",
    description: "แผนปาร์ตี้ 5 คน (ช่อง 4 ดาเมจเวทหมู่ AoE): เข้าปาร์ตี้ [TEAM1] ยืนเกาะกลุ่มหัวตี้รับบัฟเร่งร่าย/เร่งมานาจากพระซัพ · สาดสายฟ้าลูกโซ่ชิ่งทั้งฝูง + ฝนดาวตก + พายุหิมะแช่แข็ง + มหาเวทสามธาตุกวาดมอนที่แทงค์และหุ่นเชิดรวบไว้",
    partyConfig: {
      enabled: true,
      role: "member",
      partyTag: "TEAM1",
      lootMode: "t",
      groupMode: "g",
      minLevel: 1,
      syncChannelAndMap: true,
      supFight: true,
      supHealPct: 75
    },
    triggers: base.triggers.map(t => {
      if (t.id === "trig_nc_lv1") return {
        ...t,
        actions: [
          { id: "act_nc_p5_4", type: "party_setup", role: "member", partyTag: "TEAM1", lootMode: "t", groupMode: "g" },
          ...t.actions
        ]
      };
      return t;
    }),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampParty5Slot5BardPlan() {
  const base = buildDefaultNightcampRoguePuppeteerPlan();
  const rep = (id, n) => Array(n).fill(id);
  return {
    ...base,
    id: "plan_nc_party5_slot5_bard_maestro",
    name: "🎵 [ตี้ 5 คน · ช่อง 5 นักกวีบัฟเพลงครบ 5 สาย] นักธนู ➔ นักกวี ➔ วาทยกรแห่งป่า (เข้าตี้ TEAM1 + เล่น 2 เพลงเร่งดาเมจ/ลดคูลดาวน์ + ครบโบนัสคละ 5 สายอาชีพ)",
    description: "แผนปาร์ตี้ 5 คน (ช่อง 5 บัฟเพลง & ครบ 5 สายอาชีพ): เข้าปาร์ตี้ [TEAM1] เติมเต็มสายนักธนูให้ตี้ครบ 5 สายอาชีพหลัก (รับโบนัสคละสาย +10% EXP เต็มขั้น) · เล่น 2 เพลงพร้อมกัน (เพลงเร่งจังหวะเพื่อนตีแรง +30% & เพลงอุ่นไอไฟฮีลทีม) + เพลงดาวค้างฟ้าลดคูลดาวน์สกิลใหญ่ 30% + มหกรรมรอบกองไฟเพื่อนตีแรงขึ้นอีก 25%",
    class1Target: "archer",
    class1JobLevel: 10,
    class2Target: "bard",
    class2JobLevel: 50,
    class3Target: "maestro",
    partyConfig: {
      enabled: true,
      role: "member",
      partyTag: "TEAM1",
      lootMode: "t",
      groupMode: "g",
      minLevel: 1,
      syncChannelAndMap: true,
      supFight: true,
      supHealPct: 75
    },
    statBuild: {
      queue: [
        { stat: "DEX", to: 32 }, { stat: "INT", to: 26 }, { stat: "VIT", to: 20 },
        { stat: "DEX", to: 52 }, { stat: "INT", to: 42 }, { stat: "AGI", to: 28 },
        { stat: "DEX", to: 70 }, { stat: "INT", to: 55 }, { stat: "VIT", to: 38 },
        { stat: "DEX", to: 80 }, { stat: "INT", to: 65 }, { stat: "VIT", to: 50 }, { stat: "AGI", to: 40 }
      ],
      targets: { STR: 1, AGI: 40, VIT: 50, INT: 65, DEX: 80, LUK: 1 },
      priorityOrder: ["DEX", "INT", "VIT", "AGI", "LUK", "STR"]
    },
    skillBuild: {
      skillPointQueue: [
        ...rep("mastery", 5), ...rep("mind", 4),
        ...rep("double", 9), ...rep("shower", 9), ...rep("ar_owl", 10), ...rep("ar_concentrate", 5),
        ...rep("ar_bowmastery", 10), ...rep("starshot", 5), ...rep("gale", 1),
        ...rep("bd_tempo", 9), ...rep("bd_warm", 5), ...rep("bd_band", 5), ...rep("bd_stars", 5),
        ...rep("bd_twirl", 4), ...rep("bd_lure", 5), ...rep("bd_festival", 5), ...rep("bd_lash", 1),
        ...rep("bd_note", 5), ...rep("bd_noterain", 5),
        ...rep("mt_band", 9), ...rep("mt_awaken", 5), ...rep("mt_note", 10), ...rep("mt_rain", 10), ...rep("mt_twirl", 10), ...rep("mt_lash", 5)
      ],
      plannedLevels: {
        mastery: 5, mind: 4,
        double: 9, shower: 9, ar_owl: 10, ar_concentrate: 5, ar_bowmastery: 10, starshot: 5, gale: 1,
        bd_tempo: 9, bd_warm: 5, bd_band: 5, bd_stars: 5, bd_twirl: 4, bd_lure: 5, bd_festival: 5, bd_lash: 1, bd_note: 5, bd_noterain: 5,
        mt_band: 9, mt_awaken: 5, mt_note: 10, mt_rain: 10, mt_twirl: 10, mt_lash: 5
      },
      autoOff: [],
      facets: {}
    },
    triggers: base.triggers.map(t => {
      if (t.id === "trig_nc_lv1") return {
        ...t,
        actions: [
          { id: "act_nc_p5_5a", type: "party_setup", role: "member", partyTag: "TEAM1", lootMode: "t", groupMode: "g" },
          ...t.actions
        ]
      };
      if (t.id === "trig_nc_job10") return { ...t, actions: [{ id: "act_nc_c1", type: "change_class", targetClass: "archer" }, { id: "act_nc_eq2", type: "equip_best", itemName: "" }] };
      if (t.id === "trig_nc_job50_c1") return { ...t, classId: "archer", actions: [{ id: "act_nc_c2", type: "change_class", targetClass: "bard" }, { id: "act_nc_eq_c2", type: "equip_best", itemName: "" }] };
      return t;
    }),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampParty5Slot5LightkeeperPlan() {
  const base = buildDefaultNightcampPriestLightkeeperPlan();
  return {
    ...base,
    id: "plan_nc_party5_slot5_aura_lightkeeper",
    name: "🕯️ [ตี้ 5 คน · ช่อง 5 ทางเลือกพระตะเกียงบัฟอาวุธแสง] พระ ➔ ผู้จุดตะเกียง ➔ ผู้เฝ้าประภาคาร (เข้าตี้ TEAM1 + เคลือบไฟศรัทธาทั้งตี้ + โคมแก้ว 4 ดวงลอยตามเพื่อน)",
    description: "แผนปาร์ตี้ 5 คน (ช่อง 5 ทางเลือกสายออร่าตะเกียง): เข้าปาร์ตี้ [TEAM1] เกาะกลุ่มหัวตี้ · เคลือบไฟศรัทธาให้อาวุธเพื่อนทั้งตี้ติดโบนัสแสง + โคมแก้ว 4 ดวงลอยตามเพื่อนช่วยยิงแสงและฮีลอัตโนมัติ + รุ่งอรุณเร่งฮีลทั้งตี้แรงขึ้น 50% (เหมาะมากสำหรับดันเจี้ยนสุสาน/วิหารมืด)",
    partyConfig: {
      enabled: true,
      role: "member",
      partyTag: "TEAM1",
      lootMode: "t",
      groupMode: "g",
      minLevel: 1,
      syncChannelAndMap: true,
      supFight: true,
      supHealPct: 75
    },
    triggers: base.triggers.map(t => {
      if (t.id === "trig_nc_lv1") return {
        ...t,
        actions: [
          { id: "act_nc_p5_5b", type: "party_setup", role: "member", partyTag: "TEAM1", lootMode: "t", groupMode: "g" },
          ...t.actions
        ]
      };
      return t;
    }),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function buildDefaultNightcampWolfHunterPlan() {
  return buildDefaultNightcampPriestPlan();
}


// Complete v2.0.9 built-in plan upgrade specs (2-round skill builds + Class 1/2 Weapon Type locks + Class 3 triggers)
const BUILTIN_PLAN_V209_SPECS = {
  "plan_nc_priest_bishop_1_50": {"c1w":"staff","c2w":"book","r0":[["holylight",9],["pr_demonbane",10],["magnus",5],["pr_heal",9],["blessing",9],["pr_agi",10],["pr_protect",3],["pr_angelus",3]],"r0Off":["pr_resurrect"],"r1":[["pr_heal",9],["blessing",9],["holylight",4],["pr_protect",3],["pr_angelus",3],["bi_heal",9],["bi_barrier",10],["bi_meditatio",5],["bi_magnificat",5],["bi_turnundead",10],["bi_sanctuary",10],["bi_miracle",5],["bi_assumptio",5],["bi_lexdivina",5],["pr_demonbane",10],["body",5],["ss_faith",9],["ss_awaken",5],["ss_heal",10],["ss_turn",10],["ss_sanct",10],["ss_lex",5]],"r1Off":["pr_resurrect"]},
  "plan_nc_priest_wisp_1_50": {"c1w":"staff","c2w":"bell","r0":[["holylight",9],["pr_demonbane",10],["magnus",5],["pr_heal",9],["blessing",9],["pr_agi",10],["pr_protect",6]],"r0Off":["pr_resurrect"],"r1":[["pr_macemastery",1],["ws_flock",9],["ws_swarm",10],["ws_swift",10],["ws_heart",5],["ws_call",10],["ws_rush",10],["ws_mark",5],["ws_latch",9],["ws_embrace",10],["ws_burst",5],["ws_night",5],["blessing",9],["pr_protect",9],["st_merge",9],["st_awaken",5],["st_rush",10],["st_mark",10],["st_latch",10],["st_burst",5]],"r1Off":["pr_resurrect"]},
  "plan_nc_priest_monk_1_50": {"c1w":"mace","c2w":"knuckle","r0":[["pr_macemastery",10],["pr_duple",10],["blessing",9],["pr_heal",9],["pr_agi",10],["pr_protect",10]],"r0Off":["pr_resurrect"],"r1":[["pr_macemastery",3],["mo_triple",10],["mo_ironfist",10],["mo_ironbody",5],["mo_fury",5],["mo_spheres",5],["mo_chi",9],["mo_palms",10],["mo_combo",10],["mo_impact",10],["mo_asura",5],["mo_dodge",10],["pr_duple",10],["body",5],["mf_combo",9],["mf_awaken",5],["mf_storm",10],["mf_palms",10],["mf_impact",10],["mf_crush",5]],"r1Off":["pr_resurrect"]},
  "plan_1795450519812_17": {"c1w":"dagger","c2w":"puppet","r0":[["ro_dagger",10],["ro_double",10],["ro_vital",10],["sonic",5],["envenom",9],["ro_venomheart",10],["body",4]],"r0Off":["ro_hide"],"r1":[["pp_puppet",9],["pp_strings",10],["pp_dance",10],["pp_theatre",5],["shadowstep",2],["ro_hide",1],["pp_control",10],["pp_soulstring",5],["envenom",9],["ro_venomheart",10],["venomdust",6],["pp_guide",10],["pp_swap",5],["body",10],["mastery",5],["so_acts",9],["so_awaken",5],["so_dance",10],["so_swap",10],["mastery",5],["mind",10]],"r1Off":["ro_hide","shadowstep","pp_stretch","pp_bind"]},
  "plan_nc_rogue_puppeteer_1_50": {"c1w":"dagger","c2w":"puppet","r0":[["ro_dagger",10],["ro_double",10],["ro_vital",10],["sonic",5],["envenom",9],["ro_venomheart",10],["body",4]],"r0Off":["ro_hide"],"r1":[["pp_puppet",9],["pp_strings",10],["pp_dance",10],["pp_theatre",5],["shadowstep",2],["ro_hide",1],["pp_control",10],["pp_soulstring",5],["envenom",9],["ro_venomheart",10],["venomdust",6],["pp_guide",10],["pp_swap",5],["body",10],["mastery",5],["so_acts",9],["so_awaken",5],["so_dance",10],["so_swap",10],["mastery",5],["mind",10]],"r1Off":["ro_hide","shadowstep","pp_stretch","pp_bind"]},
  "plan_nc_priest_lightkeeper_1_50": {"c1w":"staff","c2w":"torch","r0":[["holylight",9],["pr_demonbane",10],["magnus",5],["pr_heal",9],["blessing",9],["pr_agi",10],["pr_protect",6]],"r0Off":["pr_resurrect"],"r1":[["pr_macemastery",1],["holylight",2],["lk_radiance",10],["lk_lighthouse",5],["lk_torchmastery",10],["lk_swing",9],["lk_plant",5],["lk_faith",10],["lk_lamp",9],["lk_flare",10],["lk_wick",10],["lk_flash",10],["lk_dawn",5],["pr_demonbane",10],["body",1],["bc_beam",9],["bc_awaken",5],["bc_swing",10],["bc_flare",10],["bc_dawn",10],["bc_flash",5]],"r1Off":["pr_resurrect"]},
  "plan_nc_knight_berserker_1_50": {"c1w":"gsword","c2w":"gaxe","r0":[["kn_swordmastery",10],["kn_quicken",10],["kn_cleave",10],["kn_aurablade",5],["kn_ironskin",10],["bash",9],["kn_bowling",4]],"r0Off":["kn_berserk"],"r1":[["kn_swordmastery",3],["kn_quicken",1],["bk_smash",9],["bk_leap",10],["bk_hurl",10],["bk_frenzy",10],["bk_pact",5],["bk_titan",5],["bk_warcry",10],["bk_roar",5],["kn_ironskin",10],["body",10],["mastery",10],["mind",9],["bm_moon",9],["bm_awaken",5],["bm_smash",10],["bm_leap",10],["bk_crosscut",1],["bm_cross",10],["mind",1],["kn_provoke",3]],"r1Off":["kn_berserk"]},
  "plan_nc_mage_archmage_1_50": {"c1w":"staff","c2w":"staff","r0":[["thunder",9],["mg_stormheart",10],["meteor",5],["mg_staffmastery",10],["mg_autospell",10],["mg_sprecovery",9],["mg_memorize",5]],"r0Off":[],"r1":[["thunder",4],["mg_stormheart",10],["mg_staffmastery",5],["mg_autospell",5],["am_chain",10],["am_lordthunder",10],["am_overcharge",1],["am_orbfire",5],["am_orbwater",5],["am_chainreact",3],["am_trinity",5],["am_chainreact",2],["am_orbwind",1],["am_arcaneflux",10],["mg_fireheart",5],["am_convergence",5],["am_doublecast",10],["am_orbfire",5],["am_orbwater",5],["am_orbwind",1],["ax_planets",9],["ax_awaken",5],["ax_chain",10],["ax_lord",10],["ax_orbs",10],["ax_recall",5]],"r1Off":[]},
  "plan_nc_party5_slot1_tank_paladin": {"c1w":"sword","c2w":"mace","r0":[["kn_swordmastery",10],["kn_quicken",10],["kn_cleave",10],["kn_ironskin",10],["guard",9],["kn_provoke",5],["magnum",4]],"r0Off":["kn_berserk"],"r1":[["guard",5],["pal_strike",4],["pal_shieldchain",10],["pal_cross",10],["pal_heaven",5],["kn_provoke",5],["kn_ironskin",10],["pal_faith",9],["pal_faith",1],["pal_aegis",5],["pal_devotion",5],["pal_layhands",10],["pal_reflect",5],["magnum",4],["guard",4],["kn_swordmastery",10],["pal_holyblade",5],["dw_chain",10],["dw_dawn",9],["dw_awaken",5],["dw_cross",10],["dw_hands",10],["dw_strike",5]],"r1Off":["kn_berserk"]},
  "plan_nc_party5_slot2_support_bishop": {"c1w":"staff","c2w":"book","r0":[["holylight",9],["pr_heal",9],["pr_resurrect",5],["blessing",9],["pr_agi",10],["pr_protect",5],["pr_angelus",5],["pr_demonbane",3],["magnus",3]],"r0Off":[],"r1":[["pr_heal",9],["pr_resurrect",5],["blessing",9],["pr_agi",10],["pr_protect",3],["pr_angelus",3],["bi_heal",9],["bi_barrier",5],["bi_magnificat",5],["bi_barrier",5],["bi_assumptio",5],["bi_sanctuary",10],["bi_miracle",5],["bi_meditatio",5],["bi_clementia",10],["bi_canto",5],["holylight",4],["bi_turnundead",3],["bi_lexdivina",1],["ss_faith",9],["ss_awaken",5],["ss_heal",10],["ss_sanct",10],["ss_turn",10],["ss_lex",1]],"r1Off":[]},
  "plan_nc_party5_slot3_dps_puppeteer": {"c1w":"dagger","c2w":"puppet","r0":[["ro_dagger",10],["ro_double",10],["ro_vital",10],["sonic",5],["envenom",9],["ro_venomheart",10],["body",4]],"r0Off":["ro_hide"],"r1":[["pp_puppet",9],["pp_strings",10],["pp_dance",10],["pp_theatre",5],["shadowstep",2],["ro_hide",1],["pp_control",10],["pp_soulstring",5],["envenom",9],["ro_venomheart",10],["venomdust",6],["pp_guide",10],["pp_swap",5],["body",10],["mastery",5],["so_acts",9],["so_awaken",5],["so_dance",10],["so_swap",10],["mastery",5],["mind",10]],"r1Off":["ro_hide","shadowstep","pp_stretch","pp_bind"]},
  "plan_nc_party5_slot4_dps_archmage": {"c1w":"staff","c2w":"staff","r0":[["thunder",9],["mg_stormheart",10],["meteor",5],["mg_staffmastery",10],["mg_autospell",10],["mg_sprecovery",9],["mg_memorize",5]],"r0Off":[],"r1":[["thunder",4],["mg_stormheart",10],["mg_staffmastery",5],["mg_autospell",5],["am_chain",10],["am_lordthunder",10],["am_overcharge",1],["am_orbfire",5],["am_orbwater",5],["am_chainreact",3],["am_trinity",5],["am_chainreact",2],["am_orbwind",1],["am_arcaneflux",10],["mg_fireheart",5],["am_convergence",5],["am_doublecast",10],["am_orbfire",5],["am_orbwater",5],["am_orbwind",1],["ax_planets",9],["ax_awaken",5],["ax_chain",10],["ax_lord",10],["ax_orbs",10],["ax_recall",5]],"r1Off":[]},
  "plan_nc_party5_slot5_bard_maestro": {"c1w":"bow","c2w":"instrument","r0":[["ar_bowmastery",10],["ar_doubleshot",10],["double",9],["shower",9],["ar_owl",10],["ar_concentrate",5],["starshot",5]],"r0Off":[],"r1":[["double",2],["bd_tempo",9],["bd_warm",10],["bd_band",5],["bd_stars",10],["bd_note",10],["bd_noterain",7],["bd_festival",5],["bd_noterain",3],["bd_groove",5],["ar_owl",10],["ar_concentrate",5],["body",10],["mind",10],["mastery",6],["mt_band",9],["mt_awaken",5],["mt_note",10],["mt_rain",10],["mastery",4],["bd_twirl",1],["mt_twirl",10]],"r1Off":[]},
  "plan_nc_party5_slot5_aura_lightkeeper": {"c1w":"staff","c2w":"torch","r0":[["holylight",9],["pr_demonbane",10],["magnus",5],["pr_heal",9],["blessing",9],["pr_agi",10],["pr_protect",6]],"r0Off":["pr_resurrect"],"r1":[["pr_macemastery",1],["holylight",2],["lk_radiance",10],["lk_lighthouse",5],["lk_torchmastery",10],["lk_swing",9],["lk_plant",5],["lk_faith",10],["lk_lamp",9],["lk_flare",10],["lk_wick",10],["lk_flash",10],["lk_dawn",5],["pr_demonbane",10],["body",1],["bc_beam",9],["bc_awaken",5],["bc_swing",10],["bc_flare",10],["bc_dawn",10],["bc_flash",5]],"r1Off":["pr_resurrect"]}
};

function expandSkillPairsV209(pairs) {
  const queue = [];
  const plannedLevels = {};
  for (const [sid, cnt] of (pairs || [])) {
    const n = Number(cnt) || 0;
    for (let i = 0; i < n; i++) queue.push(sid);
    if (n > 0) plannedLevels[sid] = (plannedLevels[sid] || 0) + n;
  }
  return { queue, plannedLevels };
}

function applyV209BuiltinPlanUpgrade(p) {
  if (!p || typeof p !== "object") return false;
  const spec = BUILTIN_PLAN_V209_SPECS[p.id];
  if (!spec) return false;
  if ((Number(p.planSchemaVersion) || 0) >= 209) return false;

  p.preferredWeaponType = spec.c2w;

  // Upgrade 2-round skill build (R0 58 pts Class 1 + R1 156 pts post-reset Class 2/3)
  if (Array.isArray(spec.r0) && spec.r0.length > 0 && Array.isArray(spec.r1) && spec.r1.length > 0) {
    const r0 = expandSkillPairsV209(spec.r0);
    const r1 = expandSkillPairsV209(spec.r1);
    const existingFacets = (p.skillBuild && p.skillBuild.facets) ? p.skillBuild.facets : {};
    const existingR1Facets = (p.skillBuild && Array.isArray(p.skillBuild.resetRounds) && p.skillBuild.resetRounds[0] && p.skillBuild.resetRounds[0].facets)
      ? p.skillBuild.resetRounds[0].facets
      : {};
    p.skillBuild = {
      skillPointQueue: r0.queue,
      plannedLevels: r0.plannedLevels,
      autoOff: Array.isArray(spec.r0Off) ? spec.r0Off.slice() : [],
      facets: existingFacets,
      resetRounds: [
        {
          round: 1,
          label: "รีสกิล #1",
          skillPointQueue: r1.queue,
          plannedLevels: r1.plannedLevels,
          autoOff: Array.isArray(spec.r1Off) ? spec.r1Off.slice() : [],
          facets: existingR1Facets
        }
      ]
    };
  }

  // Upgrade triggers: Class 1 Weapon Type lock, Class 2 Reset Skills + Weapon Type lock, Class 3 Job 50 promotion
  const trigs = Array.isArray(p.triggers) ? p.triggers : (p.triggers = []);
  const t10 = trigs.find(t => t && t.type === "job_level" && Number(t.targetLevel) === 10 && (!t.classId || t.classId === "traveler" || t.classId === "novice"));
  if (t10) {
    t10.actions = (t10.actions || []).filter(a => a && a.type !== "set_weapon_type");
    const cIdx = t10.actions.findIndex(a => a.type === "change_class");
    const wt1 = { id: "act_nc_wt_c1", type: "set_weapon_type", weaponType: spec.c1w };
    if (cIdx >= 0) t10.actions.splice(cIdx + 1, 0, wt1);
    else t10.actions.unshift(wt1);
  }

  const c1Lower = String(p.class1Target || "").toLowerCase();
  const c2Lower = String(p.class2Target || "").toLowerCase();
  const t50c1 = trigs.find(t => t && t.type === "job_level" && Number(t.targetLevel) === 50 && String(t.classId || "").toLowerCase() === c1Lower);
  if (t50c1) {
    t50c1.actions = [
      { id: "act_nc_c2", type: "change_class", targetClass: p.class2Target },
      { id: "act_nc_rst_c2", type: "reset_skills", resetMode: "auto" },
      { id: "act_nc_wt_c2", type: "set_weapon_type", weaponType: spec.c2w },
      { id: "act_nc_eq_c2", type: "equip_best", itemName: "" }
    ];
  }

  const hasT50c2 = trigs.some(t => t && t.type === "job_level" && Number(t.targetLevel) === 50 && String(t.classId || "").toLowerCase() === c2Lower);
  if (!hasT50c2 && p.class3Target) {
    const idx80 = trigs.findIndex(t => t && t.type === "base_level" && Number(t.targetLevel) >= 80);
    const t50c2 = {
      id: "trig_nc_job50_c2",
      type: "job_level",
      classId: p.class2Target,
      targetLevel: 50,
      actions: [
        { id: "act_nc_c3", type: "change_class", targetClass: p.class3Target },
        { id: "act_nc_eq_c3", type: "equip_best", itemName: "" }
      ]
    };
    if (idx80 >= 0) trigs.splice(idx80, 0, t50c2);
    else trigs.push(t50c2);
  }

  p.planSchemaVersion = 209;
  p.updatedAt = Date.now();
  return true;
}

// v2.1.7: Fast-Climb Party 5 route — moves up 2–4 levels earlier to stay inside Nightcamp's optimal +0..+4 level-gap zone
// while preserving canonical trigger IDs so already-completed lower-level sell trips never re-trigger.
const PARTY5_FAST_LEVELS_BY_MAP = {
  graveyard: 12,
  giantbones: 22,
  coffinhollow: 29,
  crypt1: 35,
  crypt2: 44,
  poisonvillage: 54,
  silentfarm: 61,
  nightmarket: 69,
  warehouses: 76,
  shipgrave: 84
};

function applyV217FastParty5Upgrade(p) {
  if (!p || typeof p !== "object") return false;
  if (!/^plan_nc_party5_/.test(String(p.id || ""))) return false;
  if ((Number(p.planSchemaVersion) || 0) >= 217) return false;
  const trigs = Array.isArray(p.triggers) ? p.triggers : [];
  let changed = false;
  for (const t of trigs) {
    if (!t || t.type !== "base_level" || !Array.isArray(t.actions)) continue;
    const mapAct = t.actions.find(a => a && a.type === "change_map" && a.targetMap);
    if (!mapAct) continue;
    const fastLv = PARTY5_FAST_LEVELS_BY_MAP[String(mapAct.targetMap).toLowerCase()];
    if (typeof fastLv === "number" && Number(t.targetLevel) !== fastLv) {
      t.targetLevel = fastLv;
      changed = true;
    }
  }
  p.planSchemaVersion = 217;
  if (changed) p.updatedAt = Date.now();
  return true;
}

// v2.1.8: Fix Archmage R0/R1 skill order (`am_trinity` Lv.5 unlocked right at Job Lv.1–6 + `mg_fireheart` Lv.5 unlocking `am_convergence`)
// and give Paladin earlier Ulti (`pal_heaven` Lv.5 right after `pal_layhands` Lv.5).
const V218_SKILL_UPGRADE_IDS = new Set([
  "plan_nc_mage_archmage_1_50",
  "plan_nc_party5_slot4_dps_archmage",
  "plan_nc_party5_slot1_tank_paladin"
]);

function applyV218ArchmagePaladinSkillUpgrade(p) {
  if (!p || typeof p !== "object") return false;
  if (!V218_SKILL_UPGRADE_IDS.has(String(p.id || ""))) return false;
  if ((Number(p.planSchemaVersion) || 0) >= 218) return false;
  const spec = BUILTIN_PLAN_V209_SPECS[p.id];
  if (!spec || !Array.isArray(spec.r0) || !Array.isArray(spec.r1)) return false;
  const r0 = expandSkillPairsV209(spec.r0);
  const r1 = expandSkillPairsV209(spec.r1);
  const existingFacets = (p.skillBuild && p.skillBuild.facets) ? p.skillBuild.facets : {};
  const existingR1Facets = (p.skillBuild && Array.isArray(p.skillBuild.resetRounds) && p.skillBuild.resetRounds[0] && p.skillBuild.resetRounds[0].facets)
    ? p.skillBuild.resetRounds[0].facets
    : {};
  p.skillBuild = {
    skillPointQueue: r0.queue,
    plannedLevels: r0.plannedLevels,
    autoOff: Array.isArray(spec.r0Off) ? spec.r0Off.slice() : [],
    facets: existingFacets,
    resetRounds: [
      {
        round: 1,
        label: "รีสกิล #1",
        skillPointQueue: r1.queue,
        plannedLevels: r1.plannedLevels,
        autoOff: Array.isArray(spec.r1Off) ? spec.r1Off.slice() : [],
        facets: existingR1Facets
      }
    ]
  };
  p.planSchemaVersion = 218;
  p.updatedAt = Date.now();
  return true;
}

// v2.3.54: Elemental Combo (`ไฟ - พิษ - สายฟ้า`) + Paladin Shield Throw (`พารา สายปาโล่`) + Puppeteer Elemental Build Upgrade
const V2354_PALADIN_SHIELD_THROW_RUNE_QUEUE = [
  { id: "rq_pal_chain_0_arc", skillId: "pal_shieldchain", skillName: "โล่พิฆาต", skillSlot: 0, minSkillLv: 5, runeKind: "arc", runeName: "รูนสายฟ้าแตก", tier: 1, reserveCoins: 10000 },
  { id: "rq_pal_chain_1_curse", skillId: "pal_shieldchain", skillName: "โล่พิฆาต", skillSlot: 1, minSkillLv: 10, runeKind: "curse", runeName: "รูนสาป", tier: 1, reserveCoins: 10000 },
  { id: "rq_pal_cross_0_burn", skillId: "pal_cross", skillName: "แสงกากบาทเผาผลาญ", skillSlot: 0, minSkillLv: 5, runeKind: "burn", runeName: "รูนเผา", tier: 1, reserveCoins: 10000 },
  { id: "rq_pal_cross_1_corrode", skillId: "pal_cross", skillName: "แสงกากบาทเผาผลาญ", skillSlot: 1, minSkillLv: 10, runeKind: "corrode", runeName: "รูนกัดกร่อน", tier: 1, reserveCoins: 10000 },
  { id: "rq_pal_provoke_0_pull", skillId: "kn_provoke", skillName: "ตะโกนท้าทาย", skillSlot: 0, minSkillLv: 5, runeKind: "pull", runeName: "รูนดูด", tier: 1, reserveCoins: 10000 },
  { id: "rq_pal_heaven_0_spthunder", skillId: "pal_heaven", skillName: "ดาบสวรรค์พิพากษา", skillSlot: 0, minSkillLv: 3, runeKind: "spthunder", runeName: "รูนสายฟ้าฟาด", tier: 1, reserveCoins: 10000 },
  { id: "rq_pal_heaven_1_wildfire", skillId: "pal_heaven", skillName: "ดาบสวรรค์พิพากษา", skillSlot: 1, minSkillLv: 5, runeKind: "wildfire", runeName: "รูนไฟลาม", tier: 1, reserveCoins: 10000 },
  { id: "rq_pal_aegis_0_shell", skillId: "pal_aegis", skillName: "โล่อีจิส", skillSlot: 0, minSkillLv: 5, runeKind: "shell", runeName: "รูนเปลือก", tier: 1, reserveCoins: 10000 },
  { id: "rq_pal_devotion_0_share", skillId: "pal_devotion", skillName: "สายใยพิทักษ์", skillSlot: 0, minSkillLv: 5, runeKind: "share", runeName: "รูนแบ่งปัน", tier: 1, reserveCoins: 10000 },
  { id: "rq_pal_basic_0_arc", skillId: "bl_basic", skillName: "ตีปกติ (Lv.40)", skillSlot: 0, minSkillLv: 40, runeKind: "arc", runeName: "รูนสายฟ้าแตก", tier: 1, reserveCoins: 10000 },
  { id: "rq_pal_basic_1_skillrhythm", skillId: "bl_basic", skillName: "ตีปกติ (Lv.70)", skillSlot: 1, minSkillLv: 70, runeKind: "skillrhythm", runeName: "รูนจังหวะสกิล", tier: 1, reserveCoins: 10000 },
  { id: "rq_pal_basic_2_charge", skillId: "bl_basic", skillName: "ตีปกติ (Lv.90)", skillSlot: 2, minSkillLv: 90, runeKind: "charge", runeName: "รูนสะสมพลัง", tier: 1, reserveCoins: 10000 }
];

const V2354_PUPPETEER_ELEMENTAL_RUNE_QUEUE = [
  { id: "rq_pp_dance_0_burn", skillId: "pp_dance", skillName: "ระบำหุ่น", skillSlot: 0, minSkillLv: 5, runeKind: "burn", runeName: "รูนเผา", tier: 1, reserveCoins: 10000 },
  { id: "rq_pp_dance_1_arc", skillId: "pp_dance", skillName: "ระบำหุ่น", skillSlot: 1, minSkillLv: 10, runeKind: "arc", runeName: "รูนสายฟ้าแตก", tier: 1, reserveCoins: 10000 },
  { id: "rq_pp_theatre_0_apierce", skillId: "pp_theatre", skillName: "โรงละครหุ่นเชิด", skillSlot: 0, minSkillLv: 3, runeKind: "apierce", runeName: "รูนเจาะเกราะ", tier: 1, reserveCoins: 10000 },
  { id: "rq_pp_theatre_1_corrode", skillId: "pp_theatre", skillName: "โรงละครหุ่นเชิด", skillSlot: 1, minSkillLv: 5, runeKind: "corrode", runeName: "รูนกัดกร่อน", tier: 1, reserveCoins: 10000 },
  { id: "rq_pp_control_0_curse", skillId: "pp_control", skillName: "เชิดมอน", skillSlot: 0, minSkillLv: 5, runeKind: "curse", runeName: "รูนสาป", tier: 1, reserveCoins: 10000 },
  { id: "rq_pp_control_1_execute", skillId: "pp_control", skillName: "เชิดมอน", skillSlot: 1, minSkillLv: 10, runeKind: "execute", runeName: "รูนประหาร", tier: 1, reserveCoins: 10000 },
  { id: "rq_pp_envenom_0_arc", skillId: "envenom", skillName: "ฟันพิษ", skillSlot: 0, minSkillLv: 5, runeKind: "arc", runeName: "รูนสายฟ้าแตก", tier: 1, reserveCoins: 10000 },
  { id: "rq_pp_venomdust_0_wildfire", skillId: "venomdust", skillName: "ม่านควันพิษ", skillSlot: 0, minSkillLv: 5, runeKind: "wildfire", runeName: "รูนไฟลาม", tier: 1, reserveCoins: 10000 },
  { id: "rq_pp_puppet_0_shell", skillId: "pp_puppet", skillName: "สร้างหุ่นรบ", skillSlot: 0, minSkillLv: 5, runeKind: "shell", runeName: "รูนเปลือก", tier: 1, reserveCoins: 10000 },
  { id: "rq_pp_basic_0_arc", skillId: "bl_basic", skillName: "ตีปกติ (Lv.40)", skillSlot: 0, minSkillLv: 40, runeKind: "arc", runeName: "รูนสายฟ้าแตก", tier: 1, reserveCoins: 10000 },
  { id: "rq_pp_basic_1_venom", skillId: "bl_basic", skillName: "ตีปกติ (Lv.70)", skillSlot: 1, minSkillLv: 70, runeKind: "venom", runeName: "รูนพิษซ้อน", tier: 1, reserveCoins: 10000 },
  { id: "rq_pp_basic_2_charge", skillId: "bl_basic", skillName: "ตีปกติ (Lv.90)", skillSlot: 2, minSkillLv: 90, runeKind: "charge", runeName: "รูนสะสมพลัง", tier: 1, reserveCoins: 10000 }
];

const V2354_ARCHMAGE_ELEMENTAL_RUNE_QUEUE = [
  { id: "rq_am_chain_0_wpierce", skillId: "am_chain", skillName: "สายฟ้าลูกโซ่", skillSlot: 0, minSkillLv: 5, runeKind: "wpierce", runeName: "รูนเจาะเวท", tier: 1, reserveCoins: 10000 },
  { id: "rq_am_chain_1_corrode", skillId: "am_chain", skillName: "สายฟ้าลูกโซ่", skillSlot: 1, minSkillLv: 10, runeKind: "corrode", runeName: "รูนกัดกร่อน", tier: 1, reserveCoins: 10000 },
  { id: "rq_am_lord_0_burn", skillId: "am_lordthunder", skillName: "เจ้าแห่งอสนี", skillSlot: 0, minSkillLv: 5, runeKind: "burn", runeName: "รูนเผา", tier: 1, reserveCoins: 10000 },
  { id: "rq_am_lord_1_curse", skillId: "am_lordthunder", skillName: "เจ้าแห่งอสนี", skillSlot: 1, minSkillLv: 10, runeKind: "curse", runeName: "รูนสาป", tier: 1, reserveCoins: 10000 },
  { id: "rq_am_trinity_0_wildfire", skillId: "am_trinity", skillName: "มหาเวทสามธาตุ", skillSlot: 0, minSkillLv: 3, runeKind: "wildfire", runeName: "รูนไฟลาม", tier: 1, reserveCoins: 10000 },
  { id: "rq_am_trinity_1_echo", skillId: "am_trinity", skillName: "มหาเวทสามธาตุ", skillSlot: 1, minSkillLv: 5, runeKind: "echo", runeName: "รูนก้อง", tier: 1, reserveCoins: 10000 },
  { id: "rq_am_basic_0_arc", skillId: "bl_basic", skillName: "ตีปกติ (Lv.40)", skillSlot: 0, minSkillLv: 40, runeKind: "arc", runeName: "รูนสายฟ้าแตก", tier: 1, reserveCoins: 10000 },
  { id: "rq_am_basic_1_venom", skillId: "bl_basic", skillName: "ตีปกติ (Lv.70)", skillSlot: 1, minSkillLv: 70, runeKind: "venom", runeName: "รูนพิษซ้อน", tier: 1, reserveCoins: 10000 },
  { id: "rq_am_basic_2_charge", skillId: "bl_basic", skillName: "ตีปกติ (Lv.90)", skillSlot: 2, minSkillLv: 90, runeKind: "charge", runeName: "รูนสะสมพลัง", tier: 1, reserveCoins: 10000 }
];

const V2354_BISHOP_ELEMENTAL_RUNE_QUEUE = [
  { id: "rq_bi_barrier_0_share", skillId: "bi_barrier", skillName: "ม่านแสงคุ้มภัย", skillSlot: 0, minSkillLv: 5, runeKind: "share", runeName: "รูนแบ่งปัน", tier: 1, reserveCoins: 10000 },
  { id: "rq_bi_barrier_1_shell", skillId: "bi_barrier", skillName: "ม่านแสงคุ้มภัย", skillSlot: 1, minSkillLv: 10, runeKind: "shell", runeName: "รูนเปลือก", tier: 1, reserveCoins: 10000 },
  { id: "rq_bi_mag_0_share", skillId: "bi_magnificat", skillName: "บทสวดฟื้นมานา", skillSlot: 0, minSkillLv: 3, runeKind: "share", runeName: "รูนแบ่งปัน", tier: 1, reserveCoins: 10000 },
  { id: "rq_bi_heal_0_haste", skillId: "bi_heal", skillName: "วงแสงเยียวยา", skillSlot: 0, minSkillLv: 5, runeKind: "haste", runeName: "รูนเร็ว", tier: 1, reserveCoins: 10000 },
  { id: "rq_bi_basic_0_arc", skillId: "bl_basic", skillName: "ตีปกติ (Lv.40)", skillSlot: 0, minSkillLv: 40, runeKind: "arc", runeName: "รูนสายฟ้าแตก", tier: 1, reserveCoins: 10000 },
  { id: "rq_bi_basic_1_wildfire", skillId: "bl_basic", skillName: "ตีปกติ (Lv.70)", skillSlot: 1, minSkillLv: 70, runeKind: "wildfire", runeName: "รูนไฟลาม", tier: 1, reserveCoins: 10000 }
];

const V2354_BARD_ELEMENTAL_RUNE_QUEUE = [
  { id: "rq_bd_tempo_0_share", skillId: "bd_tempo", skillName: "เพลงเร่งจังหวะ", skillSlot: 0, minSkillLv: 5, runeKind: "share", runeName: "รูนแบ่งปัน", tier: 1, reserveCoins: 10000 },
  { id: "rq_bd_stars_0_shell", skillId: "bd_stars", skillName: "เพลงดาวค้างฟ้า", skillSlot: 0, minSkillLv: 5, runeKind: "shell", runeName: "รูนเปลือก", tier: 1, reserveCoins: 10000 },
  { id: "rq_bd_rain_0_burn", skillId: "bd_noterain", skillName: "ฝนโน้ตดนตรี", skillSlot: 0, minSkillLv: 5, runeKind: "burn", runeName: "รูนเผา", tier: 1, reserveCoins: 10000 },
  { id: "rq_bd_rain_1_corrode", skillId: "bd_noterain", skillName: "ฝนโน้ตดนตรี", skillSlot: 1, minSkillLv: 10, runeKind: "corrode", runeName: "รูนกัดกร่อน", tier: 1, reserveCoins: 10000 },
  { id: "rq_bd_note_0_arc", skillId: "bd_note", skillName: "โน้ตเด้ง", skillSlot: 0, minSkillLv: 5, runeKind: "arc", runeName: "รูนสายฟ้าแตก", tier: 1, reserveCoins: 10000 },
  { id: "rq_bd_note_1_curse", skillId: "bd_note", skillName: "โน้ตเด้ง", skillSlot: 1, minSkillLv: 10, runeKind: "curse", runeName: "รูนสาป", tier: 1, reserveCoins: 10000 },
  { id: "rq_bd_basic_0_arc", skillId: "bl_basic", skillName: "ตีปกติ (Lv.40)", skillSlot: 0, minSkillLv: 40, runeKind: "arc", runeName: "รูนสายฟ้าแตก", tier: 1, reserveCoins: 10000 },
  { id: "rq_bd_basic_1_venom", skillId: "bl_basic", skillName: "ตีปกติ (Lv.70)", skillSlot: 1, minSkillLv: 70, runeKind: "venom", runeName: "รูนพิษซ้อน", tier: 1, reserveCoins: 10000 },
  { id: "rq_bd_basic_2_skillrhythm", skillId: "bl_basic", skillName: "ตีปกติ (Lv.90)", skillSlot: 2, minSkillLv: 90, runeKind: "skillrhythm", runeName: "รูนจังหวะสกิล", tier: 1, reserveCoins: 10000 }
];

const V2354_LIGHTKEEPER_ELEMENTAL_RUNE_QUEUE = [
  { id: "rq_lk_faith_0_share", skillId: "lk_faith", skillName: "ไฟศรัทธา", skillSlot: 0, minSkillLv: 5, runeKind: "share", runeName: "รูนแบ่งปัน", tier: 1, reserveCoins: 10000 },
  { id: "rq_lk_faith_1_shell", skillId: "lk_faith", skillName: "ไฟศรัทธา", skillSlot: 1, minSkillLv: 10, runeKind: "shell", runeName: "รูนเปลือก", tier: 1, reserveCoins: 10000 },
  { id: "rq_lk_swing_0_burn", skillId: "lk_swing", skillName: "เหวี่ยงคบเพลิง", skillSlot: 0, minSkillLv: 5, runeKind: "burn", runeName: "รูนเผา", tier: 1, reserveCoins: 10000 },
  { id: "rq_lk_swing_1_corrode", skillId: "lk_swing", skillName: "เหวี่ยงคบเพลิง", skillSlot: 1, minSkillLv: 10, runeKind: "corrode", runeName: "รูนกัดกร่อน", tier: 1, reserveCoins: 10000 },
  { id: "rq_lk_flare_0_arc", skillId: "lk_flare", skillName: "โคมระเบิดแสง", skillSlot: 0, minSkillLv: 5, runeKind: "arc", runeName: "รูนสายฟ้าแตก", tier: 1, reserveCoins: 10000 },
  { id: "rq_lk_flare_1_curse", skillId: "lk_flare", skillName: "โคมระเบิดแสง", skillSlot: 1, minSkillLv: 10, runeKind: "curse", runeName: "รูนสาป", tier: 1, reserveCoins: 10000 },
  { id: "rq_lk_basic_0_arc", skillId: "bl_basic", skillName: "ตีปกติ (Lv.40)", skillSlot: 0, minSkillLv: 40, runeKind: "arc", runeName: "รูนสายฟ้าแตก", tier: 1, reserveCoins: 10000 },
  { id: "rq_lk_basic_1_wildfire", skillId: "bl_basic", skillName: "ตีปกติ (Lv.70)", skillSlot: 1, minSkillLv: 70, runeKind: "wildfire", runeName: "รูนไฟลาม", tier: 1, reserveCoins: 10000 },
  { id: "rq_lk_basic_2_charge", skillId: "bl_basic", skillName: "ตีปกติ (Lv.90)", skillSlot: 2, minSkillLv: 90, runeKind: "charge", runeName: "รูนสะสมพลัง", tier: 1, reserveCoins: 10000 }
];

function buildV2354PaladinShieldThrowGearPlan() {
  const tier1Steps = [
    { id: "gp_pal_t1_w", type: "buy_equip", slot: "weapon", mode: "exact", itemId: "mc_mushcap,ax_charcoal,mc_ashwisp,mc_crystal", itemName: "กระบองหมวกเห็ดราชา (ธาตุพิษ · โล่พิฆาต +25%) / ขวานถ่านคุ (ธาตุไฟ)", minGrade: 2, targetRefine: 3, maxBuyPrice: 50000, minLevel: 38 },
    { id: "gp_pal_t1_sh", type: "buy_equip", slot: "shield", mode: "exact", itemId: "sh_owlstone,kiteshield,sh_skull", itemName: "โล่นกฮูกศิลา / โล่อัศวินกางเขนทอง", minGrade: 2, targetRefine: 3, maxBuyPrice: 35000, minLevel: 35 },
    { id: "gp_pal_t1_top", type: "buy_equip", slot: "top", mode: "exact", itemId: "top_of_lt_snake,top_of_hv_iron", itemName: "เสื้อหนังงูเขียว (เซ็ตงูเขียว 3 ชิ้น: ตีติดพิษ 8% + ตีมอนติดพิษแรงขึ้น 15%)", minGrade: 2, targetRefine: 3, maxBuyPrice: 35000, minLevel: 32 },
    { id: "gp_pal_t1_pants", type: "buy_equip", slot: "pants", mode: "exact", itemId: "pants_of_lt_snake,pants_of_hv_iron", itemName: "กางเกงหนังงูเขียว (เซ็ตงูเขียว 2/3)", minGrade: 2, targetRefine: 3, maxBuyPrice: 35000, minLevel: 32 },
    { id: "gp_pal_t1_acc1", type: "buy_equip", slot: "acc1", mode: "exact", itemId: "acc_of_lt_snake,acc_of_hv_iron", itemName: "กำไลงูพัน (ครบเซ็ตงูเขียว 3/3: ตีติดพิษ 8% & ตีมอนติดพิษ +15%)", minGrade: 2, targetRefine: 0, maxBuyPrice: 35000, minLevel: 32 },
    { id: "gp_pal_t1_acc2", type: "buy_equip", slot: "acc2", mode: "exact", itemId: "acc_of_hv_iron,acc_of_lt_wolf,acc_of_hv_boar", itemName: "แหวนตราเหล็ก / เขี้ยวหมาป่าเงิน", minGrade: 2, targetRefine: 0, maxBuyPrice: 30000, minLevel: 32 },
    { id: "gp_pal_t1_hat", type: "buy_equip", slot: "hat", mode: "exact", itemId: "hat_hc_boss_antcrown,hat_hc_boss_batcrown,hat_ironhelm", itemName: "มงกุฎราชินีมด / มงกุฎราชาค้างคาว", minGrade: 2, targetRefine: 3, maxBuyPrice: 40000, minLevel: 35 },
    { id: "gp_pal_c1", type: "buy_card", monType: "zombie", itemName: "การ์ดซอมบี้ชาวนา (ดูดเลือด 1.5% + เรียกผีซอมบี้ช่วยชน)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 30000, minLevel: 30 },
    { id: "gp_pal_c2", type: "buy_card", monType: "mosquito", itemName: "การ์ดยุงยักษ์ (ดาเมจธาตุพิษ +9% & ดูดเลือด 1.7%)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 30000, minLevel: 35 },
    { id: "gp_pal_c3", type: "buy_card", monType: "maneater", itemName: "การ์ดดอกไม้กินคน (ปฏิกิริยาธาตุแรงขึ้น +9% & ตีโดนมอนทำดาเมจลด 15%)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 35000, minLevel: 38 },
    { id: "gp_pal_c4", type: "buy_card", monType: "ghost", itemName: "การ์ดผีดวงไฟ (กดใช้: สาปมอนรับดาเมจเพิ่ม +25%)", equipMode: "act", targetLevel: 1, maxBuyPrice: 30000, minLevel: 35 },
    { id: "gp_pal_c5", type: "buy_card", monType: "bone_knight", itemName: "การ์ดอัศวินกระดูก (กดใช้: คู่เผ่าผีดิบลดคูลดาวน์การ์ด)", equipMode: "act", targetLevel: 1, maxBuyPrice: 35000, minLevel: 40 }
  ];
  const tier2Steps = [
    { id: "gp_pal_t2_w", type: "buy_equip", slot: "weapon", mode: "exact", itemId: "aw_rock_armadillo,mc_mushcap,mc_ashwisp,ax_charcoal", itemName: "กระบองเกราะตัวนิ่ม (โล่พิฆาต +10%) / กระบองหมวกเห็ดราชา (ธาตุพิษ · โล่พิฆาต +25%)", minGrade: 2, targetRefine: 5, maxBuyPrice: 80000, minLevel: 55 },
    { id: "gp_pal_t2_sh", type: "buy_equip", slot: "shield", mode: "exact", itemId: "sh_geode,sh_owlstone,kiteshield", itemName: "โล่จีโอดผลึก / โล่นกฮูกศิลา", minGrade: 2, targetRefine: 5, maxBuyPrice: 65000, minLevel: 52 },
    { id: "gp_pal_t2_top", type: "buy_equip", slot: "top", mode: "exact", itemId: "top_of_hv_turtle,top_of_hv_owl,top_of_lt_panther", itemName: "เกราะกระดองเต่ายักษ์ (กันดาเมจ 60%) / เกราะนกฮูกราตรี", minGrade: 2, targetRefine: 4, maxBuyPrice: 70000, minLevel: 54 },
    { id: "gp_pal_t2_pants", type: "buy_equip", slot: "pants", mode: "exact", itemId: "pants_of_hv_turtle,pants_of_hv_owl,pants_of_lt_panther", itemName: "กางเกงกระดองเต่ายักษ์ / กางเกงนกฮูกราตรี", minGrade: 2, targetRefine: 4, maxBuyPrice: 70000, minLevel: 54 },
    { id: "gp_pal_t2_acc1", type: "buy_equip", slot: "acc1", mode: "exact", itemId: "acc_of_hv_turtle,acc_of_hv_owl,acc_of_lt_panther", itemName: "จี้กระดองเต่าโบราณ (ครบเซ็ต 3/3) / ตรานกฮูกราตรี", minGrade: 2, targetRefine: 0, maxBuyPrice: 65000, minLevel: 54 },
    { id: "gp_pal_t2_acc2", type: "buy_equip", slot: "acc2", mode: "exact", itemId: "acc_of_lt_snake,acc_of_hv_iron", itemName: "กำไลงูพัน / แหวนตราเหล็ก", minGrade: 2, targetRefine: 0, maxBuyPrice: 45000, minLevel: 54 }
  ];
  const tier3Steps = [
    { id: "gp_pal_t3_w", type: "buy_equip", slot: "weapon", mode: "exact", itemId: "aw_tar_blob,mc_lavadragon,mc_saintlamp,ax_starfall,aw_rock_armadillo", itemName: "กระบองก้อนน้ำมันดิน (โล่พิฆาต +15%) / กระบองมังกรลาวา (ธาตุไฟ) / ขวานเศษดาวตก", minGrade: 3, targetRefine: 7, maxBuyPrice: 250000, minLevel: 75 },
    { id: "gp_pal_t3_sh", type: "buy_equip", slot: "shield", mode: "exact", itemId: "sh_hollowcrest,sh_dragonscale,sh_geode", itemName: "โล่หอคอยเมืองร้าง / โล่เกล็ดมังกร", minGrade: 3, targetRefine: 7, maxBuyPrice: 180000, minLevel: 72 },
    { id: "gp_pal_t3_top", type: "buy_equip", slot: "top", mode: "exact", itemId: "top_of_hv_wyrmmother,top_of_mg_puppeteer,top_of_hv_guardian,top_of_hv_turtle", itemName: "เสื้อเกราะเกล็ดมารดาไพร (บอส Lv.97 อมตะกันตาย) / เสื้อนักเชิดร้อยสาย (ทุกธาตุ +18.4%)", minGrade: 3, targetRefine: 6, maxBuyPrice: 250000, minLevel: 75 },
    { id: "gp_pal_t3_pants", type: "buy_equip", slot: "pants", mode: "exact", itemId: "pants_of_hv_wyrmmother,pants_of_mg_puppeteer,pants_of_hv_guardian,pants_of_hv_turtle", itemName: "กางเกงเกราะเกล็ดมารดาไพร / กางเกงนักเชิดร้อยสาย", minGrade: 3, targetRefine: 6, maxBuyPrice: 250000, minLevel: 75 },
    { id: "gp_pal_t3_acc1", type: "buy_equip", slot: "acc1", mode: "exact", itemId: "acc_of_hv_wyrmmother,acc_of_mg_puppeteer,acc_of_hv_guardian,acc_of_hv_turtle", itemName: "หัวใจเกล็ดมารดาไพร / กระดิ่งร้อยสาย (ครบเซ็ต 3/3)", minGrade: 3, targetRefine: 0, maxBuyPrice: 250000, minLevel: 75 }
  ];
  return {
    enabled: true,
    startClass: "paladin",
    reserveCoins: 15000,
    sets: [
      { id: "set_pal_elem_t1", name: "🛡️ เซ็ต #1 (Lv.32–53): พาราปาโล่พิษ-ไฟ-สายฟ้า (กระบองหมวกเห็ดราชา โล่พิฆาต+25% + เซ็ตงูเขียว 3 ชิ้น)", minLv: 32, steps: tier1Steps },
      { id: "set_pal_elem_t2", name: "⚡ เซ็ต #2 (Lv.54–74): พาราปาโล่เกราะตัวนิ่ม (กระบองเกราะตัวนิ่ม โล่พิฆาต+10% + โล่จีโอด + เซ็ตกระดองเต่า)", minLv: 54, steps: tier2Steps },
      { id: "set_pal_elem_t3", name: "👑 เซ็ต #3 (Lv.75–99): พาราปาโล่ตะวันพิฆาต Endgame (กระบองน้ำมันดิน โล่พิฆาต+15% / มังกรลาวา + เซ็ตบอส Lv.97)", minLv: 75, steps: tier3Steps }
    ],
    steps: tier1Steps
  };
}

function buildV2354PuppeteerElementalGearPlan() {
  const tier1Steps = [
    { id: "gp_pp_t1_w", type: "buy_equip", slot: "weapon", mode: "exact", itemId: "pp_foxtails,pp_bone,pp_cursed", itemName: "ไม้เชิดหุ่นหางจิ้งจอก (ธาตุไฟ · ระบำหุ่น +15%) / ไม้เชิดหุ่นโครงกระดูก", minGrade: 2, targetRefine: 4, maxBuyPrice: 55000, minLevel: 35 },
    { id: "gp_pp_t1_sh", type: "buy_equip", slot: "shield", mode: "exact", itemId: "sh_owlstone,kiteshield,sh_skull", itemName: "โล่นกฮูกศิลา / โล่อัศวินกางเขนทอง", minGrade: 2, targetRefine: 3, maxBuyPrice: 35000, minLevel: 35 },
    { id: "gp_pp_t1_top", type: "buy_equip", slot: "top", mode: "exact", itemId: "top_of_lt_snake,top_of_lt_wolf", itemName: "เสื้อหนังงูเขียว (เซ็ตงูเขียว 3 ชิ้น: ตีติดพิษ 8% + ตีมอนติดพิษแรงขึ้น 15%)", minGrade: 2, targetRefine: 3, maxBuyPrice: 35000, minLevel: 32 },
    { id: "gp_pp_t1_pants", type: "buy_equip", slot: "pants", mode: "exact", itemId: "pants_of_lt_snake,pants_of_lt_wolf", itemName: "กางเกงหนังงูเขียว (เซ็ตงูเขียว 2/3)", minGrade: 2, targetRefine: 3, maxBuyPrice: 35000, minLevel: 32 },
    { id: "gp_pp_t1_acc1", type: "buy_equip", slot: "acc1", mode: "exact", itemId: "acc_of_lt_snake,acc_of_lt_wolf", itemName: "กำไลงูพัน (ครบเซ็ตงูเขียว 3/3: คอมโบไม้เชิดไฟ จุดระเบิดพิษลุกไหม้ 8x!)", minGrade: 2, targetRefine: 0, maxBuyPrice: 35000, minLevel: 32 },
    { id: "gp_pp_t1_acc2", type: "buy_equip", slot: "acc2", mode: "exact", itemId: "acc_of_lt_wolf,acc_of_lt_thief,acc_of_hv_iron", itemName: "เขี้ยวหมาป่าเงิน / แหวนโจรป่า", minGrade: 2, targetRefine: 0, maxBuyPrice: 30000, minLevel: 32 },
    { id: "gp_pp_t1_hat", type: "buy_equip", slot: "hat", mode: "exact", itemId: "hat_hc_boss_antcrown,hat_hc_boss_batcrown,hat_wolfears", itemName: "มงกุฎราชินีมด / มงกุฎราชาค้างคาว", minGrade: 2, targetRefine: 3, maxBuyPrice: 40000, minLevel: 35 },
    { id: "gp_pp_c1", type: "buy_card", monType: "zombie", itemName: "การ์ดซอมบี้ชาวนา (ดูดเลือด 1.5% + เรียกผีซอมบี้)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 30000, minLevel: 30 },
    { id: "gp_pp_c2", type: "buy_card", monType: "mosquito", itemName: "การ์ดยุงยักษ์ (ดาเมจธาตุพิษ +9% & ดูดเลือด 1.7%)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 30000, minLevel: 35 },
    { id: "gp_pp_c3", type: "buy_card", monType: "sb_morrow", itemName: "การ์ดหมอมอร์โรว์ (ดาเมจธาตุพิษ +8% & ปฏิกิริยาธาตุแรงขึ้น +8%)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 45000, minLevel: 40 },
    { id: "gp_pp_c4", type: "buy_card", monType: "ghost", itemName: "การ์ดผีดวงไฟ (กดใช้: สาปมอนรับดาเมจเพิ่ม +25%)", equipMode: "act", targetLevel: 1, maxBuyPrice: 30000, minLevel: 35 },
    { id: "gp_pp_c5", type: "buy_card", monType: "bone_knight", itemName: "การ์ดอัศวินกระดูก (กดใช้: คู่เผ่าผีดิบลดคูลดาวน์การ์ด)", equipMode: "act", targetLevel: 1, maxBuyPrice: 35000, minLevel: 40 }
  ];
  const tier2Steps = [
    { id: "gp_pp_t2_w", type: "buy_equip", slot: "weapon", mode: "exact", itemId: "pp_snakes,pp_salamander,pp_foxtails", itemName: "ไม้เชิดหุ่นงูไขว้ (ธาตุพิษ) / ไม้เชิดหุ่นซาลาแมนเดอร์ (ธาตุไฟ · ระบำหุ่น +20%)", minGrade: 2, targetRefine: 5, maxBuyPrice: 85000, minLevel: 56 },
    { id: "gp_pp_t2_sh", type: "buy_equip", slot: "shield", mode: "exact", itemId: "sh_geode,sh_owlstone", itemName: "โล่จีโอดผลึก / โล่นกฮูกศิลา", minGrade: 2, targetRefine: 5, maxBuyPrice: 65000, minLevel: 54 },
    { id: "gp_pp_t2_top", type: "buy_equip", slot: "top", mode: "exact", itemId: "top_of_lt_panther,top_of_lt_snake", itemName: "เสื้อหนังเสือดำ (เซ็ตเสือดำ 3 ชิ้น: ดาเมจคริติคอล +40%)", minGrade: 2, targetRefine: 4, maxBuyPrice: 70000, minLevel: 56 },
    { id: "gp_pp_t2_pants", type: "buy_equip", slot: "pants", mode: "exact", itemId: "pants_of_lt_panther,pants_of_lt_snake", itemName: "กางเกงหนังเสือดำ (เซ็ตเสือดำ 2/3)", minGrade: 2, targetRefine: 4, maxBuyPrice: 70000, minLevel: 56 },
    { id: "gp_pp_t2_acc1", type: "buy_equip", slot: "acc1", mode: "exact", itemId: "acc_of_lt_panther,acc_of_lt_snake", itemName: "เล็บเสือดำ (ครบเซ็ตเสือดำ 3/3: คริแรง +40%)", minGrade: 2, targetRefine: 0, maxBuyPrice: 65000, minLevel: 56 },
    { id: "gp_pp_t2_acc2", type: "buy_equip", slot: "acc2", mode: "exact", itemId: "acc_of_lt_snake,acc_of_lt_wolf", itemName: "กำไลงูพัน", minGrade: 2, targetRefine: 0, maxBuyPrice: 45000, minLevel: 56 }
  ];
  const tier3Steps = [
    { id: "gp_pp_t3_w", type: "buy_equip", slot: "weapon", mode: "exact", itemId: "pp_lavadragon,pp_magma,pp_salamander,pp_snakes", itemName: "ไม้เชิดหุ่นมังกรลาวา (ธาตุไฟ Legend) / ไม้เชิดหุ่นหินลาวา (ธาตุไฟ)", minGrade: 3, targetRefine: 7, maxBuyPrice: 250000, minLevel: 75 },
    { id: "gp_pp_t3_sh", type: "buy_equip", slot: "shield", mode: "exact", itemId: "sh_hollowcrest,sh_dragonscale,sh_geode", itemName: "โล่หอคอยเมืองร้าง / โล่เกล็ดมังกร", minGrade: 3, targetRefine: 7, maxBuyPrice: 180000, minLevel: 72 },
    { id: "gp_pp_t3_top", type: "buy_equip", slot: "top", mode: "exact", itemId: "top_of_mg_puppeteer,top_of_lt_starthief,top_of_lt_mantis,top_of_lt_panther", itemName: "เสื้อนักเชิดร้อยสาย (บอส Lv.97 ทุกธาตุแรงขึ้น +18.4%) / เสื้อตั๊กแตนตำข้าว (คริแรง +50%)", minGrade: 3, targetRefine: 6, maxBuyPrice: 250000, minLevel: 75 },
    { id: "gp_pp_t3_pants", type: "buy_equip", slot: "pants", mode: "exact", itemId: "pants_of_mg_puppeteer,pants_of_lt_starthief,pants_of_lt_mantis,pants_of_lt_panther", itemName: "กางเกงนักเชิดร้อยสาย / กางเกงตั๊กแตนตำข้าว", minGrade: 3, targetRefine: 6, maxBuyPrice: 250000, minLevel: 75 },
    { id: "gp_pp_t3_acc1", type: "buy_equip", slot: "acc1", mode: "exact", itemId: "acc_of_mg_puppeteer,acc_of_lt_starthief,acc_of_lt_mantis,acc_of_lt_panther", itemName: "กระดิ่งร้อยสาย (ครบเซ็ตบอส 3/3 ทุกธาตุ +18.4%) / เคียวตั๊กแตน", minGrade: 3, targetRefine: 0, maxBuyPrice: 250000, minLevel: 75 },
    { id: "gp_pp_t3_hat", type: "buy_equip", slot: "hat", mode: "exact", itemId: "hat_hc_bg_puppethood,hat_hc_cool_shinobi,hat_hc_boss_antcrown", itemName: "ฮู้ดนักเชิดหุ่นเงา (หมวกบอสหุ่นร้อยเชือก Lv.97)", minGrade: 3, targetRefine: 6, maxBuyPrice: 250000, minLevel: 75 }
  ];
  return {
    enabled: true,
    startClass: "puppeteer",
    reserveCoins: 15000,
    sets: [
      { id: "set_pp_elem_t1", name: "🔥 เซ็ต #1 (Lv.32–55): หุ่นเชิดคอมโบไฟ-พิษ-สายฟ้า (ไม้เชิดหางจิ้งจอกธาตุไฟ + เซ็ตงูเขียว 3 ชิ้น)", minLv: 32, steps: tier1Steps },
      { id: "set_pp_elem_t2", name: "🐍 เซ็ต #2 (Lv.56–74): หุ่นเชิดงูไขว้ & ซาลาแมนเดอร์ (ไม้เชิดพิษ/ไฟ + โล่จีโอด + เซ็ตเสือดำคริแรง +40%)", minLv: 56, steps: tier2Steps },
      { id: "set_pp_elem_t3", name: "👑 เซ็ต #3 (Lv.75–99): จ้าวโรงหุ่นมังกรลาวา & ร้อยสาย Endgame (ไม้เชิดมังกรลาวา + เซ็ตบอสนักเชิดร้อยสาย ทุกธาตุ +18.4%)", minLv: 75, steps: tier3Steps }
    ],
    steps: tier1Steps
  };
}

function applyV2354ElementalComboPartyAndPuppetUpgrade(p) {
  if (!p || typeof p !== "object") return false;
  const pid = String(p.id || "");
  if ((Number(p.planSchemaVersion) || 0) >= 2354) return false;

  const isPaladinParty1 = pid === "plan_nc_party5_slot1_tank_paladin";
  const isSoloPuppet = pid === "plan_1795450519812_17" || pid === "plan_nc_rogue_puppeteer_1_50";
  const isPartyPuppet = pid === "plan_nc_party5_slot3_dps_puppeteer";
  const isPartyBishop = pid === "plan_nc_party5_slot2_support_bishop";
  const isArchmage = pid === "plan_nc_party5_slot4_dps_archmage" || pid === "plan_nc_mage_archmage_1_50";
  const isPartyBard = pid === "plan_nc_party5_slot5_bard_maestro";
  const isLightkeeper = pid === "plan_nc_party5_slot5_aura_lightkeeper" || pid === "plan_nc_priest_lightkeeper_1_50";

  if (!isPaladinParty1 && !isSoloPuppet && !isPartyPuppet && !isPartyBishop && !isArchmage && !isPartyBard && !isLightkeeper) {
    return false;
  }

  const spec = BUILTIN_PLAN_V209_SPECS[pid];
  if (spec && Array.isArray(spec.r0) && Array.isArray(spec.r1)) {
    const r0 = expandSkillPairsV209(spec.r0);
    const r1 = expandSkillPairsV209(spec.r1);
    const existingFacets = (p.skillBuild && p.skillBuild.facets) ? p.skillBuild.facets : {};
    const existingR1Facets = (p.skillBuild && Array.isArray(p.skillBuild.resetRounds) && p.skillBuild.resetRounds[0] && p.skillBuild.resetRounds[0].facets)
      ? p.skillBuild.resetRounds[0].facets
      : {};
    let rq = [];
    if (isPaladinParty1) rq = V2354_PALADIN_SHIELD_THROW_RUNE_QUEUE;
    else if (isSoloPuppet || isPartyPuppet) rq = V2354_PUPPETEER_ELEMENTAL_RUNE_QUEUE;
    else if (isArchmage) rq = V2354_ARCHMAGE_ELEMENTAL_RUNE_QUEUE;
    else if (isPartyBishop) rq = V2354_BISHOP_ELEMENTAL_RUNE_QUEUE;
    else if (isPartyBard) rq = V2354_BARD_ELEMENTAL_RUNE_QUEUE;
    else if (isLightkeeper) rq = V2354_LIGHTKEEPER_ELEMENTAL_RUNE_QUEUE;

    p.preferredWeaponType = spec.c2w;
    p.skillBuild = {
      skillPointQueue: r0.queue,
      plannedLevels: r0.plannedLevels,
      autoOff: Array.isArray(spec.r0Off) ? spec.r0Off.slice() : [],
      facets: existingFacets,
      resetRounds: [
        {
          round: 1,
          label: "รีสกิล #1 (คอมโบธาตุ ไฟ - พิษ - สายฟ้า)",
          skillPointQueue: r1.queue,
          plannedLevels: r1.plannedLevels,
          runeReserveCoins: 10000,
          runeQueue: JSON.parse(JSON.stringify(rq)),
          autoOff: Array.isArray(spec.r1Off) ? spec.r1Off.slice() : [],
          facets: existingR1Facets
        }
      ]
    };
  }

  if (isPaladinParty1) {
    p.name = "👑 [ตี้ 5 คน · ช่อง 1 หัวตี้พาราสายปาโล่ คอมโบธาตุ ไฟ-พิษ-สายฟ้า] อัศวิน ➔ พาลาดิน ➔ ผู้พิทักษ์รุ่งสาง (สร้างตี้ TEAM1 + โล่พิฆาตชิ่ง 6 ตัว 0 วิ + กางเขนไฟ-พิษ + สายฟ้าแตก + สายใยพิทักษ์)";
    p.description = "แผนปาร์ตี้ 5 คน (ช่อง 1 หัวตี้แทงค์สายปาโล่ คอมโบธาตุ ไฟ-พิษ-สายฟ้า): สร้างปาร์ตี้ [TEAM1] อัตโนมัติตั้งแต่ Lv.1 · พอเปลี่ยนพาลาดินรีสกิลเทแต้มลง โล่พิฆาต Lv.10 ทันที (คูลดาวน์ 0 วิ ปาโล่ชิ่ง 6 ตัว 500% ATK ใส่รูนสายฟ้าแตก+รูนสาป รับธาตุอาวุธพิษ/ไฟเต็มๆ) + แสงกากบาทเผาผลาญ Lv.10 (รูนเผา+รูนกัดกร่อน จุดระเบิดพิษลุกไหม้ 8x ➔ ไฟลามทุ่ง ➔ โอเวอร์โหลด) + ตะโกนท้าทายรูนดูดรวบมอน + สายใยพิทักษ์รูนแบ่งปันบัฟทั้งตี้ + คลาส 3 โล่ตะวันพิฆาตปล่อยสายฟ้าทองชิ่งซ้ำ!";
    p.statBuild = {
      queue: [
        { stat: "STR", to: 28 }, { stat: "VIT", to: 30 }, { stat: "DEX", to: 22 },
        { stat: "STR", to: 48 }, { stat: "VIT", to: 48 }, { stat: "DEX", to: 32 }, { stat: "INT", to: 22 },
        { stat: "STR", to: 68 }, { stat: "VIT", to: 65 }, { stat: "DEX", to: 40 },
        { stat: "STR", to: 78 }, { stat: "VIT", to: 78 }, { stat: "DEX", to: 45 }, { stat: "INT", to: 30 }
      ],
      targets: { STR: 78, AGI: 15, VIT: 78, INT: 30, DEX: 45, LUK: 1 },
      priorityOrder: ["STR", "VIT", "DEX", "INT", "AGI", "LUK"]
    };
    p.gearPlan = buildV2354PaladinShieldThrowGearPlan();
  } else if (isSoloPuppet || isPartyPuppet) {
    if (pid === "plan_1795450519812_17") {
      p.name = "🎎 [ลุยเดี่ยวหุ่นเชิด คอมโบธาตุ ไฟ-พิษ-สายฟ้า] ฟาร์มเดี่ยว | โจร ➔ นักเชิดหุ่น ➔ จ้าวโรงหุ่นราตรี (ระบำหุ่นรูนเผา+สายฟ้าแตก + ฟันพิษ/ควันพิษ + โรงละครหุ่นเจาะเกราะ+กัดกร่อน Lv.1–99)";
    } else if (pid === "plan_nc_rogue_puppeteer_1_50") {
      p.name = "🎎 [Top 1 สายโจร · หุ่นเชิดคอมโบธาตุ ไฟ-พิษ-สายฟ้า] โจร ➔ นักเชิดหุ่น ➔ จ้าวโรงหุ่นราตรี (ระบำหุ่นไฟ+สายฟ้า + ฟันพิษ/ควันพิษ + โรงละครหุ่นเจาะเกราะ+กัดกร่อน Lv.1–99)";
    } else if (isPartyPuppet) {
      p.name = "🎎 [ตี้ 5 คน · ช่อง 3 หุ่นเชิดคอมโบธาตุ ไฟ-พิษ-สายฟ้า & รวบมอน] โจร ➔ นักเชิดหุ่น ➔ จ้าวโรงหุ่นราตรี (เข้าตี้ TEAM1 + ระบำหุ่นไฟ-สายฟ้า + ฟันพิษ/ควันพิษ + โรงละครหุ่นรวบมอน)";
    }
    p.description = "บิ้วหุ่นเชิดสายไม้เชิดหุ่น+โล่ คอมโบธาตุ ไฟ-พิษ-สายฟ้า (พิษลุกไหม้ 8x ➔ ไฟลามทุ่ง ➔ โอเวอร์โหลด): ถือไม้เชิดหุ่นธาตุไฟ/พิษ + เซ็ตหนังงูเขียว 3 ชิ้น (ตีติดพิษ 8% & ตีมอนติดพิษแรงขึ้น 15%) ➔ เซ็ตเสือดำ/ตั๊กแตน/เซ็ตบอสนักเชิดร้อยสาย (ทุกธาตุ +18.4%) · ระบำหุ่นใส่รูนเผา+รูนสายฟ้าแตก + โรงละครหุ่นใส่รูนเจาะเกราะ+รูนกัดกร่อน + เชิดมอนใส่รูนสาป+รูนประหาร + ฟันพิษ/ม่านควันพิษ/ใจพิษ + การ์ดซอมบี้ชาวนา/ยุงยักษ์/หมอมอร์โรว์!";
    p.gearPlan = buildV2354PuppeteerElementalGearPlan();
  } else if (isArchmage) {
    p.gearPlan = {
      enabled: true,
      startClass: "archmage",
      reserveCoins: 15000,
      sets: [
        {
          id: "set_am_elem_t1",
          name: "🔥 เซ็ต #1 (Lv.32–55): อาร์คเมจคอมโบธาตุ ไฟ-พิษ-สายฟ้า (คทาไฟถ่านคุ/ภูตเถ้าถ่าน + เซ็ตงูเขียว 3 ชิ้น)",
          minLv: 32,
          steps: [
            { id: "gp_am_t1_w", type: "buy_equip", slot: "weapon", mode: "exact", itemId: "st_charcoal,st_ashwisp,st_crystal", itemName: "คทาถ่านคุ (ธาตุไฟ · เสาเพลิง +15%) / คทาภูตเถ้าถ่าน (ธาตุไฟ)", minGrade: 2, targetRefine: 4, maxBuyPrice: 50000, minLevel: 38 },
            { id: "gp_am_t1_top", type: "buy_equip", slot: "top", mode: "exact", itemId: "top_of_lt_snake,top_of_mg_ink", itemName: "เสื้อหนังงูเขียว (เซ็ตงูเขียว 3 ชิ้น: ตีติดพิษ 8% + ตีมอนติดพิษแรงขึ้น 15%)", minGrade: 2, targetRefine: 3, maxBuyPrice: 35000, minLevel: 32 },
            { id: "gp_am_t1_pants", type: "buy_equip", slot: "pants", mode: "exact", itemId: "pants_of_lt_snake,pants_of_mg_ink", itemName: "กางเกงหนังงูเขียว (เซ็ตงูเขียว 2/3)", minGrade: 2, targetRefine: 3, maxBuyPrice: 35000, minLevel: 32 },
            { id: "gp_am_t1_acc1", type: "buy_equip", slot: "acc1", mode: "exact", itemId: "acc_of_lt_snake,acc_of_mg_ink", itemName: "กำไลงูพัน (ครบเซ็ตงูเขียว 3/3)", minGrade: 2, targetRefine: 0, maxBuyPrice: 35000, minLevel: 32 },
            { id: "gp_am_c1", type: "buy_card", monType: "zombie", itemName: "การ์ดซอมบี้ชาวนา (ดูดเลือด 1.5% + เรียกผีซอมบี้)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 30000, minLevel: 30 },
            { id: "gp_am_c2", type: "buy_card", monType: "bat_king", itemName: "การ์ดราชาค้างคาว (ดาเมจธาตุลม/สายฟ้า +6% & ร่ายเร็ว +6%)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 40000, minLevel: 35 },
            { id: "gp_am_c3", type: "buy_card", monType: "maneater", itemName: "การ์ดดอกไม้กินคน (ปฏิกิริยาธาตุแรงขึ้น +9% & ลดดาเมจมอน 15%)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 35000, minLevel: 38 },
            { id: "gp_am_c4", type: "buy_card", monType: "ghost", itemName: "การ์ดผีดวงไฟ (กดใช้: สาปมอนรับดาเมจเพิ่ม +25%)", equipMode: "act", targetLevel: 1, maxBuyPrice: 30000, minLevel: 35 },
            { id: "gp_am_c5", type: "buy_card", monType: "bone_knight", itemName: "การ์ดอัศวินกระดูก (กดใช้: คู่เผ่าผีดิบลดคูลดาวน์การ์ด)", equipMode: "act", targetLevel: 1, maxBuyPrice: 35000, minLevel: 40 }
          ]
        },
        {
          id: "set_am_elem_t2",
          name: "⚡ เซ็ต #2 (Lv.56–99): อาร์คเมจจารึกรูน & เซ็ตบอสนักเชิดร้อยสาย (ทุกธาตุแรงขึ้น +18.4%)",
          minLv: 56,
          steps: [
            { id: "gp_am_t2_w", type: "buy_equip", slot: "weapon", mode: "exact", itemId: "st_lavadragon,st_wyrmhorn,st_salamander,st_ashwisp", itemName: "คทามังกรลาวา / คทาเขามังกรไพร (บอส Lv.99) / คทาซาลาแมนเดอร์", minGrade: 3, targetRefine: 6, maxBuyPrice: 200000, minLevel: 56 },
            { id: "gp_am_t2_top", type: "buy_equip", slot: "top", mode: "exact", itemId: "top_of_mg_puppeteer,top_of_mg_prism,top_of_mg_rune", itemName: "เสื้อนักเชิดร้อยสาย (บอส Lv.97 ทุกธาตุ +18.4%) / เสื้อจารึกรูน (สกิล +16%)", minGrade: 2, targetRefine: 5, maxBuyPrice: 180000, minLevel: 56 },
            { id: "gp_am_t2_pants", type: "buy_equip", slot: "pants", mode: "exact", itemId: "pants_of_mg_puppeteer,pants_of_mg_prism,pants_of_mg_rune", itemName: "กางเกงนักเชิดร้อยสาย / กางเกงจารึกรูน", minGrade: 2, targetRefine: 5, maxBuyPrice: 180000, minLevel: 56 },
            { id: "gp_am_t2_acc1", type: "buy_equip", slot: "acc1", mode: "exact", itemId: "acc_of_mg_puppeteer,acc_of_mg_prism,acc_of_mg_rune", itemName: "กระดิ่งร้อยสาย (ครบเซ็ตบอส 3/3 ทุกธาตุ +18.4%) / จี้รูนโบราณ", minGrade: 2, targetRefine: 0, maxBuyPrice: 180000, minLevel: 56 },
            { id: "gp_am_t2_hat", type: "buy_equip", slot: "hat", mode: "exact", itemId: "hat_hc_bg_candlehelm,hat_hc_cool_winghelm,hat_hc_boss_antcrown", itemName: "หมวกปีกแสงเทียน (หมวกบอส Lv.97 INT +7)", minGrade: 2, targetRefine: 5, maxBuyPrice: 180000, minLevel: 56 }
          ]
        }
      ],
      steps: []
    };
  } else if (isPartyBard) {
    p.gearPlan = {
      enabled: true,
      startClass: "bard",
      reserveCoins: 15000,
      sets: [
        {
          id: "set_bd_elem_t1",
          name: "🎵 เซ็ต #1 (Lv.32–99): นักกวีคอมโบธาตุ ไฟ-พิษ-สายฟ้า (เครื่องดนตรี/แส้บอส + เซ็ตงูเขียว ➔ เซ็ตบอสนักเชิดร้อยสาย ทุกธาตุ +18.4%)",
          minLv: 32,
          steps: [
            { id: "gp_bd_w", type: "buy_equip", slot: "weapon", mode: "exact", itemId: "wp_puppetstorm,in_lavadragon,in_salamander,in_charcoal,in_crystal", itemName: "แส้เชือกเชิดพายุ (บอส Lv.99) / พิณมังกรลาวา / พิณซาลาแมนเดอร์ (ธาตุไฟ)", minGrade: 2, targetRefine: 4, maxBuyPrice: 120000, minLevel: 38 },
            { id: "gp_bd_top", type: "buy_equip", slot: "top", mode: "exact", itemId: "top_of_mg_puppeteer,top_of_rg_starweb,top_of_lt_snake", itemName: "เสื้อนักเชิดร้อยสาย (ทุกธาตุ +18.4%) / เสื้อหนังงูเขียว (ติดพิษ 8% + ตีมอนติดพิษ +15%)", minGrade: 2, targetRefine: 4, maxBuyPrice: 120000, minLevel: 32 },
            { id: "gp_bd_pants", type: "buy_equip", slot: "pants", mode: "exact", itemId: "pants_of_mg_puppeteer,pants_of_rg_starweb,pants_of_lt_snake", itemName: "กางเกงนักเชิดร้อยสาย / กางเกงหนังงูเขียว", minGrade: 2, targetRefine: 4, maxBuyPrice: 120000, minLevel: 32 },
            { id: "gp_bd_acc1", type: "buy_equip", slot: "acc1", mode: "exact", itemId: "acc_of_mg_puppeteer,acc_of_rg_starweb,acc_of_lt_snake", itemName: "กระดิ่งร้อยสาย / กำไลงูพัน", minGrade: 2, targetRefine: 0, maxBuyPrice: 120000, minLevel: 32 },
            { id: "gp_bd_c1", type: "buy_card", monType: "zombie", itemName: "การ์ดซอมบี้ชาวนา (ดูดเลือด 1.5% + เรียกผีซอมบี้)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 30000, minLevel: 30 },
            { id: "gp_bd_c2", type: "buy_card", monType: "mosquito", itemName: "การ์ดยุงยักษ์ (ดาเมจธาตุพิษ +9% & ดูดเลือด 1.7%)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 30000, minLevel: 35 },
            { id: "gp_bd_c3", type: "buy_card", monType: "maneater", itemName: "การ์ดดอกไม้กินคน (ปฏิกิริยาธาตุแรงขึ้น +9% & ลดดาเมจมอน 15%)", equipMode: "pas", targetLevel: 1, maxBuyPrice: 35000, minLevel: 38 },
            { id: "gp_bd_c4", type: "buy_card", monType: "ghost", itemName: "การ์ดผีดวงไฟ (กดใช้: สาปมอนรับดาเมจเพิ่ม +25%)", equipMode: "act", targetLevel: 1, maxBuyPrice: 30000, minLevel: 35 },
            { id: "gp_bd_c5", type: "buy_card", monType: "bone_knight", itemName: "การ์ดอัศวินกระดูก (กดใช้: คู่เผ่าผีดิบลดคูลดาวน์การ์ด)", equipMode: "act", targetLevel: 1, maxBuyPrice: 35000, minLevel: 40 }
          ]
        }
      ],
      steps: []
    };
  }

  p.planSchemaVersion = 2354;
  p.updatedAt = Date.now();
  return true;
}

const BUILTIN_PARTY5_GROUP_ID = "plan_nc_party5_group_elemental_combo";
const BUILTIN_PARTY5_SLOT_IDS = [
  "plan_nc_party5_slot1_tank_paladin",
  "plan_nc_party5_slot2_support_bishop",
  "plan_nc_party5_slot3_dps_puppeteer",
  "plan_nc_party5_slot4_dps_archmage",
  "plan_nc_party5_slot5_bard_maestro"
];
const BUILTIN_PARTY5_ALL_SUBPLAN_IDS = [
  ...BUILTIN_PARTY5_SLOT_IDS,
  "plan_nc_party5_slot5_aura_lightkeeper"
];

function buildDefaultNightcampParty5GroupPlan(availableSlotIds = BUILTIN_PARTY5_SLOT_IDS) {
  return {
    id: BUILTIN_PARTY5_GROUP_ID,
    name: "👑 [กลุ่มปาร์ตี้ 5 คน · คอมโบธาตุ ไฟ-พิษ-สายฟ้า] พาราปาโล่ + พระบิชอป + หุ่นเชิด + อาร์คเมจ + นักกวี (Lv.1–99)",
    description: "กลุ่มแผนปาร์ตี้ 5 ตำแหน่ง (ช่อง 1 หัวตี้พาราสายปาโล่ · ช่อง 2 พระบิชอปซัพ · ช่อง 3 หุ่นเชิดไฟ-พิษ · ช่อง 4 อาร์คเมจสายฟ้า-ไฟ · ช่อง 5 นักกวีบัฟเพลงครบ 5 สาย) — กดใช้งานเพื่อเลือก 5 จอ ยัดแผนแต่ละช่องและสร้างปาร์ตี้อัตโนมัติ",
    planType: "party_group",
    partySlots: availableSlotIds.slice(0, 5),
    class1Target: "knight",
    class2Target: "paladin",
    class3Target: "dawnwarden",
    autoQuestEnabled: true,
    autoJobChange: true,
    autoStatSkillEnabled: true,
    partyConfig: {
      enabled: true,
      role: "leader",
      partyTag: "TEAM1",
      lootMode: "f",
      groupMode: "g",
      minLevel: 1,
      syncChannelAndMap: true,
      supFight: true,
      supHealPct: 75
    },
    triggers: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

function ensureBuiltinPartyGroup5Bundled(profiles, deletedBuiltinIds = []) {
  if (!Array.isArray(profiles)) return false;
  let changed = false;
  const presentSubIds = new Set();
  let firstSlotIdx = -1;

  profiles.forEach((p, idx) => {
    if (!p || !p.id) return;
    if (BUILTIN_PARTY5_ALL_SUBPLAN_IDS.includes(p.id)) {
      presentSubIds.add(p.id);
      if (firstSlotIdx === -1) firstSlotIdx = idx;
      if (p.hiddenInMainList !== true || p.parentGroupId !== BUILTIN_PARTY5_GROUP_ID) {
        p.hiddenInMainList = true;
        p.parentGroupId = BUILTIN_PARTY5_GROUP_ID;
        changed = true;
      }
    }
  });

  if (presentSubIds.size === 0) return changed;
  const isDeleted = Array.isArray(deletedBuiltinIds) && deletedBuiltinIds.includes(BUILTIN_PARTY5_GROUP_ID);
  let grp = profiles.find(p => p && p.id === BUILTIN_PARTY5_GROUP_ID);
  if (!grp && !isDeleted) {
    const slotIds = BUILTIN_PARTY5_SLOT_IDS.map(sid => presentSubIds.has(sid) ? sid : "");
    grp = buildDefaultNightcampParty5GroupPlan(slotIds);
    if (firstSlotIdx >= 0) {
      profiles.splice(firstSlotIdx, 0, grp);
    } else {
      profiles.push(grp);
    }
    changed = true;
  } else if (grp) {
    if (grp.planType !== "party_group") {
      grp.planType = "party_group";
      changed = true;
    }
    if (!Array.isArray(grp.partySlots) || grp.partySlots.length === 0) {
      grp.partySlots = BUILTIN_PARTY5_SLOT_IDS.slice(0, 5);
      changed = true;
    }
  }
  return changed;
}

function normalizePlansData(raw) {
  if (raw && Array.isArray(raw.profiles)) {
    const profiles = raw.profiles.filter(p => p && typeof p === "object");
    const deletedBuiltinIds = Array.isArray(raw.deletedBuiltinIds) ? raw.deletedBuiltinIds : [];
    let upgradedAny = false;
    for (const p of profiles) {
      if (applyV2354ElementalComboPartyAndPuppetUpgrade(p)) {
        upgradedAny = true;
      }
    }
    if (ensureBuiltinPartyGroup5Bundled(profiles, deletedBuiltinIds)) {
      upgradedAny = true;
    }
    const result = {
      profiles,
      assignments: (raw.assignments && typeof raw.assignments === "object") ? raw.assignments : {},
      pendingEnable: (raw.pendingEnable && typeof raw.pendingEnable === "object") ? raw.pendingEnable : {},
      userDisabled: (raw.userDisabled && typeof raw.userDisabled === "object") ? raw.userDisabled : {},
      deletedBuiltinIds,
      builtinsSeeded: true
    };
    if (upgradedAny) {
      try { writeJsonAtomic(PLANS_FILE, result); } catch (_) {}
      try { writeJsonAtomic(PLANS_BACKUP_FILE, result); } catch (_) {}
    }
    return result;
  }

  // First-time install only (when no plans.json exists yet): seed starter plans once, and allow deleting any of them freely.
  const defaultProfiles = [
    buildDefaultNightcampPriestPlan(),
    buildDefaultNightcampRoguePuppeteerPlan(),
    buildDefaultNightcampPriestLightkeeperPlan(),
    buildDefaultNightcampPriestWispPlan(),
    buildDefaultNightcampPriestMonkPlan(),
    buildDefaultNightcampKnightBerserkerPlan(),
    buildDefaultNightcampMageArchmagePlan(),
    buildDefaultNightcampParty5Slot1PaladinPlan(),
    buildDefaultNightcampParty5Slot2BishopPlan(),
    buildDefaultNightcampParty5Slot3PuppeteerPlan(),
    buildDefaultNightcampParty5Slot4ArchmagePlan(),
    buildDefaultNightcampParty5Slot5BardPlan(),
    buildDefaultNightcampParty5Slot5LightkeeperPlan()
  ];
  defaultProfiles.forEach(p => {
    applyV209BuiltinPlanUpgrade(p);
    applyV217FastParty5Upgrade(p);
    applyV218ArchmagePaladinSkillUpgrade(p);
    applyV2354ElementalComboPartyAndPuppetUpgrade(p);
  });
  ensureBuiltinPartyGroup5Bundled(defaultProfiles, []);
  const seeded = {
    profiles: defaultProfiles,
    assignments: {},
    pendingEnable: {},
    userDisabled: {},
    deletedBuiltinIds: [],
    builtinsSeeded: true
  };
  try { writeJsonAtomic(PLANS_FILE, seeded); } catch (_) {}
  try { writeJsonAtomic(PLANS_BACKUP_FILE, seeded); } catch (_) {}
  return seeded;
}

let lastValidPlansCache = null;
function loadPlans() {
  if (fs.existsSync(PLANS_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(PLANS_FILE, "utf8"));
      if (raw && Array.isArray(raw.profiles)) {
        const norm = normalizePlansData(raw);
        lastValidPlansCache = norm;
        if (!fs.existsSync(PLANS_BACKUP_FILE)) {
          try { writeJsonAtomic(PLANS_BACKUP_FILE, norm); } catch (_) {}
        }
        return norm;
      }
    } catch (e) {}
  }
  if (fs.existsSync(PLANS_BACKUP_FILE)) {
    try {
      const backup = JSON.parse(fs.readFileSync(PLANS_BACKUP_FILE, "utf8"));
      if (backup && Array.isArray(backup.profiles)) {
        const norm = normalizePlansData(backup);
        lastValidPlansCache = norm;
        try { writeJsonAtomic(PLANS_FILE, norm); } catch (_) {}
        return norm;
      }
    } catch (_) {}
  }
  if (lastValidPlansCache) return lastValidPlansCache;
  return normalizePlansData({});
}
function savePlans(plans) {
  if (!plans || typeof plans !== "object") return;
  lastValidPlansCache = plans;
  writeJsonAtomic(PLANS_FILE, plans);
  try { writeJsonAtomic(PLANS_BACKUP_FILE, plans); } catch (_) {}
}

const SESSIONS_DIR = path.join(BASE_DIR, "sessions");
const PUBLIC_DIR = path.join(__dirname, "public");

// Game executable on *this* PC: the patcher's saved folder if it exists, else %LOCALAPPDATA%/Programs/Aetheria Online
const getGameExe = () => path.join(installer.getEffectiveGamePath(), "Aetheria Online.exe");
// Why opening a game window would not work (null = fine)
function gameLaunchProblem() {
  const exe = getGameExe();
  if (!fs.existsSync(exe)) return `ไม่พบตัวเกม (${exe}) — กดปุ่ม "สคริปต์เกม" แล้วกด Auto-Detect หรือ Browse เลือกโฟลเดอร์เกม`;
  const st = installer.checkStatus();
  if (!st.isInstalled) return `ยังไม่ได้ติดตั้งสคริปต์ PmheeAether ในโฟลเดอร์เกม (${st.gamePath}) — กดปุ่ม "สคริปต์เกม" แล้วกด "ติดตั้ง" ก่อน`;
  if (st.asarActive) return `ตัวเกมยังใช้ไฟล์ app.asar เดิมอยู่ บอทจะไม่ทำงาน — กดปุ่ม "สคริปต์เกม" แล้วกด "ติดตั้ง" อีกครั้ง (อาจมีหน้าต่างขอสิทธิ์ผู้ดูแลระบบ ให้กด Yes)`;
  return null;
}

// Ensure sessions directory exists
if (!fs.existsSync(SESSIONS_DIR)) {
  fs.mkdirSync(SESSIONS_DIR, { recursive: true });
}

// Track running processes in memory: { [profileId]: { pid, startTime } }
const runningProcesses = {};
const windowStates = {}; // profileId -> { isHidden: boolean }
let allWindowsHidden = false;

const DEFAULT_WHITELIST_STR = "Phracon, Rough Elunium, Enchant Rune, Composite Bow, Crossbow, Gakkung, Hunter Bow";

function getDefaultMockProfiles() {
  return [
    {
      id: "profile_1",
      name: "Hunter Main",
      account: "Main Account",
      charClass: "Hunter",
      targetMap: "ซากโบราณสถาน Lv.45–55",
      debugPort: 48876,
      autoStart: true,
      notes: "ฟาร์มหลัก ธนูเพลิง / Arrow Crafting",
      createdAt: Date.now()
    },
    {
      id: "profile_2",
      name: "Farmer Alt",
      account: "Second Account",
      charClass: "Archer / Rogue",
      targetMap: "ถนนต้นหลิว",
      debugPort: 48877,
      autoStart: true,
      notes: "ฟาร์มหาขยะและวัตถุดิบทำยา",
      createdAt: Date.now()
    }
  ];
}

function isSingleDefaultMockProfile(p) {
  if (!p || typeof p !== "object") return false;
  if (p.lastCharName || p.generatedAccount) return false;
  if (p.id === "profile_1" && p.name === "Hunter Main" && p.account === "Main Account") return true;
  if (p.id === "profile_2" && p.name === "Farmer Alt" && p.account === "Second Account") return true;
  return false;
}

function isUntouchedDefaultMockProfiles(profiles) {
  if (loadDeletedProfileIds().size > 0) return false;
  if (!Array.isArray(profiles) || profiles.length === 0) return true;
  if (profiles.length > 2) return false;
  return profiles.every(isSingleDefaultMockProfile);
}

const DELETED_PROFILES_FILE = path.join(__dirname, "data", "deleted_profiles.json");
let deletedProfilesCacheSet = null;
let deletedProfilesCacheMtimeMs = -1;
let deletedProfilesCacheCheckedAt = 0;
function getDeletedProfilesMtimeMs() {
  try {
    return fs.statSync(DELETED_PROFILES_FILE).mtimeMs;
  } catch (_) {
    return -1;
  }
}
function loadDeletedProfileIds() {
  const now = Date.now();
  if (deletedProfilesCacheSet !== null && (now - deletedProfilesCacheCheckedAt < 5000)) {
    return deletedProfilesCacheSet;
  }
  const mtime = getDeletedProfilesMtimeMs();
  if (deletedProfilesCacheSet !== null && mtime === deletedProfilesCacheMtimeMs) {
    deletedProfilesCacheCheckedAt = now;
    return deletedProfilesCacheSet;
  }
  try {
    if (mtime < 0) {
      deletedProfilesCacheSet = new Set();
      deletedProfilesCacheMtimeMs = -1;
      deletedProfilesCacheCheckedAt = now;
      return deletedProfilesCacheSet;
    }
    const arr = JSON.parse(fs.readFileSync(DELETED_PROFILES_FILE, "utf8"));
    deletedProfilesCacheSet = new Set(Array.isArray(arr) ? arr.map(String) : []);
    deletedProfilesCacheMtimeMs = mtime;
    deletedProfilesCacheCheckedAt = now;
    return deletedProfilesCacheSet;
  } catch (_) {
    deletedProfilesCacheSet = new Set();
    deletedProfilesCacheCheckedAt = now;
    return deletedProfilesCacheSet;
  }
}
function recordDeletedProfileId(id) {
  if (!id) return;
  recordDeletedProfileIds([id]);
}
function recordDeletedProfileIds(ids) {
  if (!Array.isArray(ids) || !ids.length) return;
  try {
    const set = new Set(loadDeletedProfileIds());
    for (const id of ids) {
      if (id) set.add(String(id));
    }
    writeJsonAtomic(DELETED_PROFILES_FILE, Array.from(set));
    deletedProfilesCacheSet = set;
    deletedProfilesCacheMtimeMs = getDeletedProfilesMtimeMs();
    deletedProfilesCacheCheckedAt = Date.now();
  } catch (_) {}
}
function clearDeletedProfileIds(ids) {
  if (!Array.isArray(ids) || !ids.length) return;
  try {
    const set = new Set(loadDeletedProfileIds());
    let changed = false;
    for (const id of ids) {
      if (id && set.delete(String(id))) changed = true;
    }
    if (!changed) return;
    writeJsonAtomic(DELETED_PROFILES_FILE, Array.from(set));
    deletedProfilesCacheSet = set;
    deletedProfilesCacheMtimeMs = getDeletedProfilesMtimeMs();
    deletedProfilesCacheCheckedAt = Date.now();
  } catch (_) {}
}

function isPlaceholderCharName(name) {
  const s = String(name || "").trim();
  if (!s) return true;
  const low = s.toLowerCase();
  if (
    low === "traveler" || low === "guest" || low === "player" ||
    low === "unnamed" || low === "loading" ||
    s === "ผู้มาเยือน" || s === "กำลังโหลด" || s === "ไม่ทราบ"
  ) return true;
  return /^[\s.\u2026\-—–_•·?]+$/.test(s);
}

function isVerifiedAuthConfig(auth) {
  if (!auth || typeof auth !== "object") return false;
  const u = String(auth.username || "").trim();
  const pw = String(auth.password || "").trim();
  if (!u && !pw) return false;
  if (auth.register === true) return false;
  if (auth.registerError && String(auth.registerError).trim() && !auth.registerDone && !auth.verifiedLoginAt && !auth.userEditedAt) return false;
  if (auth.generatedUser && !auth.registerDone && !auth.verifiedLoginAt && !auth.userEditedAt) return false;
  return true;
}

function writeOrMergeProfileStorageFile(pid, incomingMap) {
  if (!pid || !incomingMap || typeof incomingMap !== "object") return false;
  if (loadDeletedProfileIds().has(String(pid))) return false;
  try {
    const bsDir = path.join(SESSIONS_DIR, "_browser_storage");
    fs.mkdirSync(bsDir, { recursive: true });
    const f = path.join(bsDir, `${pid}.json`);
    let cur = {};
    if (fs.existsSync(f)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(f, "utf8"));
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) cur = parsed;
      } catch (_) {}
    }
    let changed = false;
    for (const [k, v] of Object.entries(incomingMap)) {
      if (typeof v !== "string") continue;
      if (k.endsWith("__auth_cfg") || k === "pelican_auth_cfg") {
        const merged = mergeAuthConfigString(cur[k], v);
        if (merged !== cur[k]) {
          cur[k] = merged;
          changed = true;
        }
        try {
          const auth = JSON.parse(cur[k]);
          if (isVerifiedAuthConfig(auth) && auth.password && String(auth.password).trim() && !credentials.getPassword(pid)) {
            credentials.setPassword(pid, String(auth.password).trim());
          }
        } catch (_) {}
      } else if (k.endsWith("__sell_cfg") || k === "pelican_sell_cfg") {
        const merged = mergeSellConfigString(cur[k], v);
        if (merged !== cur[k]) {
          cur[k] = merged;
          changed = true;
        }
      } else if (cur[k] !== v) {
        cur[k] = v;
        changed = true;
      }
    }
    if (changed) {
      writeJsonAtomic(f, cur);
    }
    return changed;
  } catch (_) {
    return false;
  }
}

function recoverProfilesFromLocalEvidence() {
  const deletedIds = loadDeletedProfileIds();
  try {
    const dataDir = path.join(__dirname, "data");
    const map = new Map();
    let seededFromBackup = false;
    const ensure = (id, allowCreate = true) => {
      const s = String(id || "").trim();
      if (!s.startsWith("profile_") || deletedIds.has(s)) return null;
      if (!map.has(s)) {
        if (!allowCreate || seededFromBackup) return null;
        map.set(s, { id: s });
      }
      return map.get(s);
    };

    // 1. Seed from dedicated backup file if present (enrich existing IDs only; do not resurrect unreferenced old session dirs)
    if (fs.existsSync(PROFILES_BACKUP_FILE)) {
      try {
        const backup = JSON.parse(fs.readFileSync(PROFILES_BACKUP_FILE, "utf8"));
        const filteredBackup = Array.isArray(backup) ? backup.filter(p => {
          if (!p || !p.id || deletedIds.has(String(p.id))) return false;
          if (!p.account && !p.lastCharName && /^Client \d+$/i.test(String(p.name || "").trim())) return false;
          return true;
        }) : [];
        if (filteredBackup.length > 0 && !isUntouchedDefaultMockProfiles(filteredBackup)) {
          for (const bp of filteredBackup) {
            const p = ensure(bp.id, true);
            if (!p) continue;
            Object.assign(p, bp, { id: String(bp.id).trim(), hasRealEvidence: true });
          }
          if (map.size > 0) seededFromBackup = true;
        }
      } catch (_) {}
    }

    // 2.0 Harvest Chromium LevelDB directly from disk into sessions/_browser_storage/*.json
    try {
      const browserLdbDir = path.join(SESSIONS_DIR, "_browser", "Default", "Local Storage", "leveldb");
      if (fs.existsSync(browserLdbDir)) {
        const diskHarvest = extractPelicanStorageFromLevelDb(browserLdbDir);
        if (diskHarvest && diskHarvest.byProfile) {
          for (const [pid, entries] of Object.entries(diskHarvest.byProfile)) {
            writeOrMergeProfileStorageFile(pid, entries);
          }
        }
      }
    } catch (_) {}

    // 2a. sessions/_browser_storage/*.json
    const bsDir = path.join(SESSIONS_DIR, "_browser_storage");
    const seenRecoveredUsers = new Set();
    if (fs.existsSync(bsDir)) {
      for (const f of fs.readdirSync(bsDir)) {
        if (!f.endsWith(".json")) continue;
        const id = f.slice(0, -5);
        const p = ensure(id);
        if (!p) continue;
        try {
          const d = JSON.parse(fs.readFileSync(path.join(bsDir, f), "utf8"));
          const pfx = `pelican_${id}__`;
          const rawAuth = d[`${pfx}auth_cfg`];
          if (rawAuth) {
            try {
              const auth = JSON.parse(rawAuth);
              if (auth && typeof auth === "object") {
                const verified = isVerifiedAuthConfig(auth);
                const candUser = auth.username ? String(auth.username).trim() : "";
                const candLower = candUser.toLowerCase();
                const isDupUser = Boolean(candLower && seenRecoveredUsers.has(candLower));
                if (verified && candUser && !isDupUser) {
                  seenRecoveredUsers.add(candLower);
                  p.account = candUser;
                  p.hasRealEvidence = true;
                }
                if (verified && !isDupUser && auth.charName && !isPlaceholderCharName(auth.charName)) {
                  p.lastCharName = String(auth.charName).trim();
                  p.hasRealEvidence = true;
                }
                if (verified && !isDupUser && auth.password && String(auth.password).trim() && !credentials.getPassword(id)) {
                  credentials.setPassword(id, String(auth.password).trim());
                  p.hasRealEvidence = true;
                }
              }
            } catch (_) {}
          }
          const farmMap = d[`${pfx}farm_map`] || d[`${pfx}target_map`] || d[`${pfx}last_farm_map`];
          if (farmMap && typeof farmMap === "string" && farmMap.trim()) {
            p.targetMap = farmMap.trim();
            p.hasRealEvidence = true;
          }
          const rawSell = d[`${pfx}sell_cfg`];
          if (rawSell) {
            try {
              const sell = JSON.parse(rawSell);
              if (sell && typeof sell.whitelist === "string" && sell.whitelist.trim()) {
                p.whitelist = sell.whitelist.trim();
              }
            } catch (_) {}
          }
          if (!p.lastCharName) {
            for (const k of Object.keys(d)) {
              const m = k.match(new RegExp(`^pelican_${id}__plan_state_(.+)_plan_`));
              if (m && m[1]) {
                p.lastCharName = m[1];
                p.hasRealEvidence = true;
                break;
              }
            }
          }
        } catch (_) {}
      }
    }

    // 2b. credentials.json
    if (typeof credentials.listProfileIds === "function") {
      for (const id of credentials.listProfileIds()) {
        const p = ensure(id);
        if (p) {
          p.hasSavedPassword = true;
          p.hasRealEvidence = true;
        }
      }
    }

    // 2c. proxy_register_state_v1.json
    const proxyRegFile = path.join(dataDir, "proxy_register_state_v1.json");
    if (fs.existsSync(proxyRegFile)) {
      try {
        const prx = JSON.parse(fs.readFileSync(proxyRegFile, "utf8"))?.entries || {};
        for (const [id, entry] of Object.entries(prx)) {
          const p = ensure(id);
          if (p && entry && entry.username) {
            if (!p.account) p.account = String(entry.username).trim();
            p.generatedAccount = true;
            p.hasRealEvidence = true;
          }
        }
      } catch (_) {}
    }

    // 2d. zeny_rate_state.json
    const zenyFile = path.join(dataDir, "zeny_rate_state.json");
    if (fs.existsSync(zenyFile)) {
      try {
        const trackers = JSON.parse(fs.readFileSync(zenyFile, "utf8"))?.trackers || {};
        for (const [id, trk] of Object.entries(trackers)) {
          const p = ensure(id);
          if (p && trk && trk.charName) {
            if (!p.lastCharName) p.lastCharName = String(trk.charName).trim();
            p.hasRealEvidence = true;
          }
        }
      } catch (_) {}
    }

    // 2e. guilds.json
    const guildsFile = path.join(dataDir, "guilds.json");
    if (fs.existsSync(guildsFile)) {
      try {
        const guilds = JSON.parse(fs.readFileSync(guildsFile, "utf8"))?.guilds || [];
        for (const g of guilds) {
          for (const [id, m] of Object.entries(g?.members || {})) {
            const p = ensure(id);
            if (p && m) {
              if (m.charName && !p.lastCharName) p.lastCharName = String(m.charName).trim();
              if (m.charClass && !p.charClass) p.charClass = String(m.charClass).trim();
              p.hasRealEvidence = true;
            }
          }
        }
      } catch (_) {}
    }

    // 2f. parties.json & premium.json & plans.json
    const partiesFile = path.join(dataDir, "parties.json");
    if (fs.existsSync(partiesFile)) {
      try {
        const parties = JSON.parse(fs.readFileSync(partiesFile, "utf8"))?.parties || [];
        for (const pt of parties) {
          for (const id of [pt?.leaderId, ...(pt?.memberIds || []), ...(pt?.excludedIds || [])]) {
            const p = ensure(id);
            if (p) p.hasRealEvidence = true;
          }
        }
      } catch (_) {}
    }
    const premiumFile = path.join(premiumDirOrData(dataDir), "premium.json");
    if (fs.existsSync(premiumFile)) {
      try {
        const clients = JSON.parse(fs.readFileSync(premiumFile, "utf8"))?.clients || {};
        for (const id of Object.keys(clients)) {
          const p = ensure(id);
          if (p) p.hasRealEvidence = true;
        }
      } catch (_) {}
    }
    if (fs.existsSync(PLANS_FILE)) {
      try {
        const assignments = JSON.parse(fs.readFileSync(PLANS_FILE, "utf8"))?.assignments || {};
        for (const id of Object.keys(assignments)) {
          const p = ensure(id);
          if (p) p.hasRealEvidence = true;
        }
      } catch (_) {}
    }

    // 2g. screen_proxy_leases.json (preserve assigned debugPort)
    const leasesFile = path.join(dataDir, "screen_proxy_leases.json");
    if (fs.existsSync(leasesFile)) {
      try {
        const leases = JSON.parse(fs.readFileSync(leasesFile, "utf8"))?.leases || {};
        for (const [id, l] of Object.entries(leases)) {
          if (map.has(id) && Number(l?.debugPort) >= 1024) {
            map.get(id).debugPort = Number(l.debugPort);
          }
        }
      } catch (_) {}
    }

    // 2h. sessions/profile_* folders (for Electron mode)
    if (fs.existsSync(SESSIONS_DIR)) {
      for (const entry of fs.readdirSync(SESSIONS_DIR, { withFileTypes: true })) {
        if (!entry.isDirectory() || !entry.name.startsWith("profile_")) continue;
        const id = entry.name;
        const ldbDir = path.join(SESSIONS_DIR, id, "Local Storage", "leveldb");
        const hasLevelDb = fs.existsSync(path.join(SESSIONS_DIR, id, "Local Storage"));
        let p = null;
        if (id !== "profile_1" && id !== "profile_2") {
          p = ensure(id);
          if (p) p.hasRealEvidence = true;
        } else if (hasLevelDb) {
          p = ensure(id);
          if (p) p.hasRealEvidence = true;
        }
        if (p && fs.existsSync(ldbDir)) {
          try {
            const parsedLdb = extractPelicanStorageFromLevelDb(ldbDir, id);
            if (parsedLdb && parsedLdb.byProfile && parsedLdb.byProfile[id]) {
              writeOrMergeProfileStorageFile(id, parsedLdb.byProfile[id]);
              const rawAuth = parsedLdb.byProfile[id][`pelican_${id}__auth_cfg`] || parsedLdb.byProfile[id]["pelican_auth_cfg"];
              if (rawAuth) {
                try {
                  const auth = JSON.parse(rawAuth);
                  if (auth && auth.username && !p.account) p.account = String(auth.username).trim();
                  if (auth && auth.charName && !p.lastCharName) p.lastCharName = String(auth.charName).trim();
                  if (auth && auth.password && !credentials.getPassword(id)) credentials.setPassword(id, String(auth.password).trim());
                  p.hasRealEvidence = true;
                } catch (_) {}
              }
            }
            let foundCred = null;
            for (const f of fs.readdirSync(ldbDir)) {
              if (!f.endsWith(".ldb") && !f.endsWith(".log")) continue;
              const str = fs.readFileSync(path.join(ldbDir, f)).toString("latin1");
              const re = /username\x22:\x22([a-zA-Z0-9_.-]{3,32})\x22,\x22password\x22:\x22([^\x22\x00-\x1f]{3,64})\x22/g;
              let m;
              while ((m = re.exec(str)) !== null) {
                foundCred = { username: m[1], password: m[2] };
              }
            }
            if (foundCred) {
              if (!p.account) p.account = foundCred.username;
              if (!credentials.getPassword(id)) credentials.setPassword(id, foundCred.password);
              p.hasRealEvidence = true;
            }
          } catch (_) {}
        }
      }
    }

    const validCandidates = Array.from(map.values()).filter(p => {
      if (!p.hasRealEvidence) return false;
      // Never recover blank unconfigured shells that have neither an account username nor a character name
      return Boolean(p.account || p.lastCharName || p.id === "profile_main");
    });
    if (validCandidates.length === 0) return null;

    // Sort: profile_main first, profile_1, profile_2, then profile_<ts> by timestamp
    validCandidates.sort((a, b) => {
      const rank = (id) => {
        if (id === "profile_main") return 0;
        if (id === "profile_1") return 1;
        if (id === "profile_2") return 2;
        const m = id.match(/^profile_(\d+)/);
        return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER;
      };
      return rank(a.id) - rank(b.id) || a.id.localeCompare(b.id);
    });

    const usedPorts = new Set();
    let nextPort = 48876;
    const recovered = validCandidates.map((c, idx) => {
      let port = Number(c.debugPort) || 0;
      if (port < 1024 || usedPorts.has(port)) {
        while (usedPorts.has(nextPort)) nextPort++;
        port = nextPort++;
      }
      usedPorts.add(port);
      const tsMatch = c.id.match(/^profile_(\d{10,})/);
      const createdAt = Number(c.createdAt) || (tsMatch ? Number(tsMatch[1]) : (Date.now() - (validCandidates.length - idx) * 1000));
      const wl = c.whitelist || DEFAULT_WHITELIST_STR;
      const isMain = Boolean(c.isMain) || c.id === "profile_main";
      const existingCustomName = c.name && !/^Client \d+$/.test(c.name) ? c.name : "";
      const displayName = existingCustomName || (isMain
        ? (c.lastCharName ? `Main (${c.lastCharName})` : "Main")
        : (c.lastCharName || c.account || (c.id === "profile_2" ? "Farmer Alt" : `Client ${idx + 1}`)));
      const { hasRealEvidence, hasSavedPassword, ...rest } = c;
      return {
        ...rest,
        id: c.id,
        name: displayName,
        account: c.account || "",
        autoRegister: Boolean(c.autoRegister),
        ...(c.generatedAccount ? { generatedAccount: true } : {}),
        charClass: c.charClass || "Hunter",
        targetMap: c.targetMap || "ถนนต้นหลิว",
        debugPort: port,
        autoStart: c.autoStart !== undefined ? Boolean(c.autoStart) : !isMain,
        ...(isMain ? { isMain: true } : {}),
        notes: c.notes !== undefined ? c.notes : (isMain ? "จอหลัก (Main Session)" : ""),
        createdAt,
        whitelist: wl,
        sellConfig: c.sellConfig && typeof c.sellConfig === "object" ? c.sellConfig : { whitelist: wl },
        ...(c.lastCharName ? { lastCharName: c.lastCharName } : {}),
        ...(c.charClass ? { lastCharClass: c.charClass } : {})
      };
    });

    console.log(`[PmheeAether Manager] 🛡️ กู้คืนโปรไฟล์อัตโนมัติ ${recovered.length} จอจากข้อมูลในเครื่อง (sessions / data) สำเร็จ!`);
    return recovered;
  } catch (e) {
    console.warn(`[PmheeAether Manager] ⚠️ Auto-recovery check failed: ${e.message}`);
    return null;
  }
}
function premiumDirOrData(dataDir) { return dataDir; }

let lastValidProfilesCache = null;
let profilesDiskCache = null;
let profilesDiskMtimeMs = -1;
let profilesBackupExistsKnown = false;

function getProfilesFileMtimeMs() {
  try {
    return fs.statSync(PROFILES_FILE).mtimeMs;
  } catch (_) {
    return -1;
  }
}

function loadProfiles() {
  const diskMtime = getProfilesFileMtimeMs();
  if (profilesDiskCache !== null && diskMtime >= 0 && diskMtime === profilesDiskMtimeMs) {
    return profilesDiskCache.map(p => ({ ...p }));
  }
  let parsed = null;
  let readFailed = false;
  if (diskMtime >= 0) {
    try {
      const raw = JSON.parse(fs.readFileSync(PROFILES_FILE, "utf8"));
      if (Array.isArray(raw)) parsed = raw;
      else readFailed = true;
    } catch (e) {
      readFailed = true;
    }
  }

  // If file was transiently unreadable or corrupted mid-write, never return [] when we have cache/backup
  if (readFailed) {
    if (lastValidProfilesCache && lastValidProfilesCache.length > 0) {
      return lastValidProfilesCache.map(p => ({ ...p }));
    }
    if (fs.existsSync(PROFILES_BACKUP_FILE)) {
      try {
        const backup = JSON.parse(fs.readFileSync(PROFILES_BACKUP_FILE, "utf8"));
        if (Array.isArray(backup) && backup.length > 0) {
          lastValidProfilesCache = backup.map(p => ({ ...p }));
          try { writeJsonAtomic(PROFILES_FILE, backup); } catch (_) {}
          profilesDiskCache = backup.map(p => ({ ...p }));
          profilesDiskMtimeMs = getProfilesFileMtimeMs();
          return backup;
        }
      } catch (_) {}
    }
  }

  // If file does not exist yet (fresh unzip), check local backup file in the same folder or initialize default profiles
  if (!parsed) {
    if (fs.existsSync(PROFILES_BACKUP_FILE)) {
      try {
        const backup = JSON.parse(fs.readFileSync(PROFILES_BACKUP_FILE, "utf8"));
        if (Array.isArray(backup) && backup.length > 0) {
          lastValidProfilesCache = backup.map(p => ({ ...p }));
          try { writeJsonAtomic(PROFILES_FILE, backup); } catch (_) {}
          profilesDiskCache = backup.map(p => ({ ...p }));
          profilesDiskMtimeMs = getProfilesFileMtimeMs();
          return backup;
        }
      } catch (_) {}
    }
    const defaultProfiles = getDefaultMockProfiles();
    writeJsonAtomic(PROFILES_FILE, defaultProfiles);
    profilesDiskCache = defaultProfiles.map(p => ({ ...p }));
    profilesDiskMtimeMs = getProfilesFileMtimeMs();
    return defaultProfiles;
  }

  profilesDiskCache = parsed.map(p => ({ ...p }));
  profilesDiskMtimeMs = diskMtime;
  lastValidProfilesCache = parsed.map(p => ({ ...p }));
  if (!profilesBackupExistsKnown) {
    if (!fs.existsSync(PROFILES_BACKUP_FILE)) {
      try { writeJsonAtomic(PROFILES_BACKUP_FILE, parsed); } catch (_) {}
    }
    profilesBackupExistsKnown = true;
  }
  return parsed;
}

function saveProfiles(profiles, options = {}) {
  if (!Array.isArray(profiles)) return;
  const allowEmpty = Boolean(options && options.allowEmpty);
  if (profiles.length === 0 && !allowEmpty && lastValidProfilesCache && lastValidProfilesCache.length > 0) {
    console.warn("[PmheeAether Manager] ⚠️ ป้องกันการเขียนทับ profiles.json ด้วยรายการว่างเปล่า (Preserved existing profiles)");
    return;
  }
  try { writeJsonAtomic(PROFILES_FILE, profiles); } catch (_) {}
  profilesDiskCache = profiles.map(p => ({ ...p }));
  profilesDiskMtimeMs = getProfilesFileMtimeMs();
  if (!isUntouchedDefaultMockProfiles(profiles)) {
    lastValidProfilesCache = profiles.map(p => ({ ...p }));
    try { writeJsonAtomic(PROFILES_BACKUP_FILE, profiles); profilesBackupExistsKnown = true; } catch (_) {}
    if (typeof scheduleCentralProfileBackupSync === "function") {
      scheduleCentralProfileBackupSync();
    }
  } else if (allowEmpty && profiles.length === 0) {
    lastValidProfilesCache = [];
  }
}

const AUTOFARM_STATE_FILE = path.join(__dirname, "data", "autofarm_state.json");
let autoFarmStateCache = null;

function getDefaultAutoFarmConfig() {
  return {
    running: false,
    vaultRushEnabled: true,
    takeGems20: true,
    depositPassCoins: true,
    autoLaunchClosed: true,
    organicModeEnabled: true,
    minCycleMin: 10,
    maxCycleMin: 18,
    alternateMainChar: true,
    mainBreaksMin: 1,
    mainBreaksMax: 2,
    staggerStartOnMain: true,
    totalCycles: 0,
    totalGemsEarned: 0,
    totalCoinsDeposited: 0,
    lastStatusText: "พร้อมดึงโปรไฟล์จากหน้าหลักเพื่อปั๊มเพชรจันทร์ / เงิน 3,500g (โหมดสุ่มจังหวะ & สลับตัวหลัก)"
  };
}

function buildGemRushSyncFields(afConfig) {
  const c = afConfig || getDefaultAutoFarmConfig();
  const minCycleMin = Math.max(2, Math.min(180, Number(c.minCycleMin) || 10));
  const maxCycleMin = Math.max(minCycleMin, Math.min(240, Number(c.maxCycleMin) || Math.max(minCycleMin, 18)));
  const mainBreaksMin = Math.max(0, Math.min(4, Number(c.mainBreaksMin ?? 1)));
  const mainBreaksMax = Math.max(mainBreaksMin, Math.min(4, Number(c.mainBreaksMax ?? Math.max(mainBreaksMin, 2))));
  return {
    vaultRushEnabled: c.vaultRushEnabled !== false,
    takeGems20: c.takeGems20 !== false,
    depositPassCoins: c.depositPassCoins !== false,
    organicModeEnabled: c.organicModeEnabled !== false,
    minCycleMin,
    maxCycleMin,
    alternateMainChar: c.alternateMainChar !== false,
    mainBreaksMin,
    mainBreaksMax,
    staggerStartOnMain: c.staggerStartOnMain !== false
  };
}

function mergeEntryTempMemory(entry, gr) {
  if (!entry || !gr || typeof gr !== "object") return false;
  let changed = false;
  const dedSlot = Number.isInteger(gr.dedicatedTempSlot) && gr.dedicatedTempSlot >= 0
    ? gr.dedicatedTempSlot
    : (Number.isInteger(gr.tempSlot) && gr.tempSlot >= 0 ? gr.tempSlot : -1);
  if (dedSlot >= 0 && entry.dedicatedTempSlot !== dedSlot) {
    entry.dedicatedTempSlot = dedSlot;
    changed = true;
  }
  if (Number.isInteger(gr.tempSlot) && gr.tempSlot >= 0 && entry.tempSlot !== gr.tempSlot) {
    entry.tempSlot = gr.tempSlot;
    changed = true;
  } else if (gr.tempSlot === -1 && !gr.tempCharName && entry.tempSlot !== -1) {
    entry.tempSlot = -1;
    changed = true;
  }
  if (gr.tempCharName !== undefined) {
    const nextTemp = String(gr.tempCharName || "").trim();
    if (entry.tempCharName !== nextTemp) {
      entry.tempCharName = nextTemp;
      changed = true;
    }
    if (nextTemp && entry.lastTempCharName !== nextTemp) {
      entry.lastTempCharName = nextTemp;
      changed = true;
    }
  }
  const reuseNm = String(gr.reuseTempName || "").trim();
  if (reuseNm && !entry.lastTempCharName) {
    entry.lastTempCharName = reuseNm;
    changed = true;
  }
  const prevNames = Array.isArray(entry.createdTempNames) ? entry.createdTempNames : [];
  const nextSet = new Set(prevNames.map(x => String(x || "").trim()).filter(Boolean));
  const beforeSize = nextSet.size;
  if (Array.isArray(gr.createdTempNames)) {
    for (const nm of gr.createdTempNames) {
      const s = String(nm || "").trim();
      if (s) nextSet.add(s);
    }
  }
  if (entry.tempCharName) nextSet.add(entry.tempCharName);
  if (reuseNm) nextSet.add(reuseNm);
  if (nextSet.size !== beforeSize) {
    entry.createdTempNames = Array.from(nextSet).slice(-40);
    changed = true;
  }
  return changed;
}

function buildGemRushEntryMemoryPatch(entry) {
  if (!entry || typeof entry !== "object") return {};
  const names = new Set();
  if (Array.isArray(entry.createdTempNames)) {
    for (const nm of entry.createdTempNames) {
      const s = String(nm || "").trim();
      if (s) names.add(s);
    }
  }
  if (entry.tempCharName) names.add(String(entry.tempCharName).trim());
  if (entry.lastTempCharName) names.add(String(entry.lastTempCharName).trim());
  const patch = {};
  if (names.size > 0) patch.knownTempNames = Array.from(names).slice(-40);
  if (Number.isInteger(entry.dedicatedTempSlot) && entry.dedicatedTempSlot >= 0) {
    patch.knownDedicatedTempSlot = entry.dedicatedTempSlot;
  }
  if (Number.isInteger(entry.tempSlot) && entry.tempSlot >= 0) {
    patch.knownTempSlot = entry.tempSlot;
  }
  const latestNm = String(entry.tempCharName || entry.lastTempCharName || "").trim();
  if (latestNm) patch.knownTempCharName = latestNm;
  return patch;
}

function loadAutoFarmState() {
  if (autoFarmStateCache && typeof autoFarmStateCache === "object") {
    return autoFarmStateCache;
  }
  let parsed = null;
  if (fs.existsSync(AUTOFARM_STATE_FILE)) {
    try {
      const raw = JSON.parse(fs.readFileSync(AUTOFARM_STATE_FILE, "utf8"));
      if (raw && typeof raw === "object" && raw.schemaVersion === 2 && Array.isArray(raw.entries)) {
        parsed = raw;
      }
    } catch (_) {}
  }
  const state = {
    schemaVersion: 2,
    config: { ...getDefaultAutoFarmConfig(), ...(parsed && parsed.config ? parsed.config : {}) },
    entries: Array.isArray(parsed && parsed.entries)
      ? parsed.entries.filter(e => e && e.profileId).map(e => {
          // Lv.45 requirement removed (v2.3.50): auto-clear any stale `no_lv45` stamp!
          if (e.ineligibleReason === "no_lv45") {
            return { ...e, ineligibleReason: "", eligible: null, statusText: "พร้อมเริ่มรัน (ปลดล็อกเงื่อนไขเลเวลแล้ว)" };
          }
          return e;
        })
      : []
  };
  autoFarmStateCache = state;
  return state;
}

function saveAutoFarmState(state) {
  if (!state || typeof state !== "object") return;
  state.schemaVersion = 2;
  if (!Array.isArray(state.entries)) state.entries = [];
  if (!state.config || typeof state.config !== "object") state.config = getDefaultAutoFarmConfig();
  autoFarmStateCache = state;
  try { writeJsonAtomic(AUTOFARM_STATE_FILE, state); } catch (_) {}
}

function isProfileActivelyRunningAutoFarm(profileId, liveStateOverride = null) {
  if (!profileId) return false;
  try {
    const afState = loadAutoFarmState();
    const entry = Array.isArray(afState?.entries)
      ? afState.entries.find(e => e && e.profileId === profileId)
      : null;
    if (afState?.config?.running && entry && !entry.manualPaused && !entry.ineligibleReason) {
      return true;
    }
    // Also protect screens still finishing Gem Rush or returning from temp char to main char!
    const live = liveStateOverride || (() => {
      const prof = (loadProfiles() || []).find(p => p && p.id === profileId);
      return prof?.debugPort ? clientStateCacheByPort.get(prof.debugPort)?.state : null;
    })();
    const gr = live && live.gemRush ? live.gemRush : null;
    if (gr) {
      if (gr.enabled || (gr.phase && gr.phase !== "idle")) return true;
      return false;
    }
    if (entry && entry.stopEnforceUntil && Date.now() < Number(entry.stopEnforceUntil)) {
      return true;
    }
  } catch (_) {}
  return false;
}

function loadAllRuntimeProfiles() {
  return loadProfiles() || [];
}

function saveAllRuntimeProfiles(mixedList, options = {}) {
  if (!Array.isArray(mixedList)) return;
  const reg = mixedList.filter(p => p && p.id && !p.isAutoFarmProfile && !String(p.id).startsWith("af_"));
  if (reg.length > 0 || options.allowEmpty) {
    saveProfiles(reg, options);
  }
}

function isProcessAlive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return false;
  }
}

// Extra HUD details read straight from the game DOM (portrait, EXP, levels, unspent points)
// plus pre-game screen phase detection (Login / Character Select / HTTP 502 / Loading) and safe delayed auto-refresh.
// Evaluated alongside __getClientLiveState so it works without reinstalling bot.js.
const LIVE_STATE_EVAL = `(() => {
  let s = (typeof window.__getClientLiveState === 'function') ? window.__getClientLiveState() : null;
  if (!s) {
    s = {
      isBotRunning: false,
      autoLoop: false,
      botStatus: '⏳ กำลังโหลดเข้าเกม...',
      map: 'ไม่ทราบแมพ',
      charName: '',
      charClass: 'Novice',
      coords: '--',
      weight: '--',
      zeny: null
    };
  }
  try {
    if (!window.__pmCaptchaPolicyInstalled) {
      let savedPol = null;
      try {
        const rawPol = localStorage.getItem('pelican_captcha_policy_v1');
        if (rawPol) savedPol = JSON.parse(rawPol);
      } catch (_) {}
      if (savedPol && typeof savedPol === 'object') {
        window.__pmCaptchaPolicy = savedPol;
        window.__pmEvaluateCaptchaPolicy = window.__pmEvaluateCaptchaPolicy || function () {
          const p = window.__pmCaptchaPolicy || {};
          if (p.autoAnswer === false) { window.__pmHumanCheckPauseReason = 'ปิด Auto ตอบคำถามไว้'; return false; }
          const isAuto = Boolean(window.__isBotRunning || document.querySelector('.btn-auto.active, .hud-auto.active, button.active[title*="Auto"]'));
          let curMap = '';
          try { if (typeof window.__getClientLiveState === 'function') curMap = String(window.__getClientLiveState()?.map || '').trim(); } catch (_) {}
          if (!curMap) {
            try { curMap = String(document.querySelector('.minimap-name, .minimap-title, [class*="map-name"]')?.textContent || '').trim(); } catch (_) {}
          }
          const hasHud = Boolean(document.querySelector('.hud, .hud-status, .hud-name') || window.__nightcampBotVersion);
          const isUnknownMap = !curMap || curMap === '--' || /ไม่ทราบแมพ|unknown|loading|กำลังโหลด/i.test(curMap);
          const isTown = /เมืองหลวง|โซลเฮเวน|ตลาดคาราวาน|\\bsolhaven\\b|\\btown\\b/i.test(curMap);
          const isJail = !/คุกใต้ดิน/i.test(curMap) && /คุก|เรือนจำ|\\bprison\\b|\\bjail\\b/i.test(curMap);
          const isTower = /หอคอย|endless\\s*tower/i.test(curMap);
          const isFarmMap = hasHud && !isUnknownMap && !isTown && !isJail && !isTower;
          if (p.skipWhenAutoInFarmMap && isAuto && isFarmMap) { window.__pmHumanCheckPauseReason = 'งดตอบอัตโนมัติ (บอท Auto อยู่ในแมพฟาร์ม)'; return false; }
          if (p.skipWhenBotStopped && !isAuto) { window.__pmHumanCheckPauseReason = 'งดตอบอัตโนมัติ (บอทไม่ได้กด START)'; return false; }
          if (p.skipWhenInTown && isTown) { window.__pmHumanCheckPauseReason = 'งดตอบอัตโนมัติ (อยู่ในเมือง)'; return false; }
          window.__pmHumanCheckPauseReason = null;
          return true;
        };
        try {
          Object.defineProperty(window, '__autoHumanCheckEnabled', {
            configurable: true,
            enumerable: true,
            get() { return window.__pmEvaluateCaptchaPolicy(); },
            set(v) { if (!window.__pmCaptchaPolicy) window.__pmCaptchaPolicy = {}; window.__pmCaptchaPolicy.autoAnswer = Boolean(v); }
          });
          window.__pmCaptchaPolicyInstalled = true;
        } catch (_) {}
      }
    }
  } catch (_) {}
  if (!window.__nightcampBotVersion) {
  try {
    const isBadMap = (t) => !t || t === 'ไม่ทราบแมพ' || /^(?:\\d+|[-—–]+)\\s*ms$/i.test(t) || /\\b\\d+\\s*ms\\b/i.test(t) || /^CH\\b/i.test(t) || /▾/.test(t);
    if (isBadMap(String(s.map || '').trim())) {
      const mapEl = document.querySelector('.minimap-name, .minimap-title, [class*="map-name"], [class*="map-title"]');
      const directMap = mapEl ? String(mapEl.textContent || mapEl.innerText || '').replace(/\\s+/g, ' ').trim() : '';
      if (directMap && !isBadMap(directMap)) {
        s.map = directMap;
      } else {
        const roomState = window.__gameRoom?.state || (typeof window.getColyseusRoom === 'function' ? window.getColyseusRoom()?.state : null);
        const roomMap = String(roomState?.displayName || roomState?.mapName || '').replace(/\\s+/g, ' ').trim();
        if (roomMap && !isBadMap(roomMap)) s.map = roomMap;
      }
    }
    const hud = document.querySelector('.hud-status');
    if (hud) {
      const img = hud.querySelector('img.portrait');
      if (img && img.src) s.portrait = img.src;
      const lv = Array.from(hud.querySelectorAll('.hud-levels span')).map(e => (e.textContent || e.innerText || '').trim());
      const num = t => { const m = String(t || '').match(/(\\d+)/); return m ? Number(m[1]) : null; };
      const bLv = num(lv[0]);
      const jLv = num(lv[1]);
      if (bLv != null) s.baseLv = bLv;
      if (jLv != null) s.jobLv = jLv;
      if (!s.levels && lv.filter(Boolean).length) s.levels = lv.filter(Boolean).join('\\n');
      const exp = Array.from(hud.querySelectorAll('.bar-exp .bar-num')).map(e => (e.textContent || e.innerText || '').trim());
      s.baseExp = exp[0] || null;
      s.jobExp = exp[1] || null;
      Array.from(hud.querySelectorAll('.hud-alerts button')).forEach(b => {
        const t = (b.textContent || b.innerText || '').trim();
        if (t.includes('สถานะ')) s.statPoints = num(t);
        else if (t.includes('สกิล')) s.skillPoints = num(t);
      });
    }
  } catch (e) {}
  try {
    const hasNightcampHud = Boolean(window.__nightcampBotVersion && (s?.screenPhase === 'in_game' || s?.hp != null || s?.connected));
    const hasHud = Boolean(document.querySelector('.hud, .hud-status, .hud-name') || hasNightcampHud);
    const charPanel = document.querySelector('.panel.char-select, .char-select');
    const loginQueue = document.querySelector('.login-queue, .panel.reconnecting');
    const loginForm = document.querySelector('form.login-form, .login-card, .login-panel');
    const charCards = Array.from(document.querySelectorAll('.char-card:not(.empty):not(.pending-delete)')).filter(el => el.offsetWidth > 0 && el.offsetHeight > 0);
    const emptyCards = Array.from(document.querySelectorAll('.char-card.empty')).filter(el => el.offsetWidth > 0 && el.offsetHeight > 0);
    const createForm = document.querySelector('form.char-create');
    const errEl = (charPanel && charPanel.querySelector('p.error, .error, [class*="error"]')) ||
                  (loginForm && loginForm.querySelector('p.error, .error, [class*="error"]')) ||
                  document.querySelector('body > .cs-root .cs-msg, body > .cs-root .cs-err, #sq [data-p="door"] [data-f="err"], .panel p.error, .login-card p.error, p.error');
    const errText = errEl ? String(errEl.innerText || errEl.textContent || '').replace(/\\s+/g, ' ').trim() : '';
    const hasSessionToken = Boolean((() => { try { return sessionStorage.getItem('aetheria.session'); } catch (_) { return null; } })());
    const authCfg = window.__authConfig || (() => { try { return JSON.parse(localStorage.getItem('pelican_auth_cfg') || '{}'); } catch (_) { return {}; } })() || {};

    let screenPhase = 'in_game';
    let baseLabel = '';
    let detail = '';
    let autoReloadAfterMs = 0;

    if (hasHud && !charPanel && !loginForm && !loginQueue) {
      screenPhase = 'in_game';
      window.__pmScreenPhaseTracker = null;
    } else if (loginQueue) {
      const isQueue = loginQueue.classList.contains('login-queue') || /กำลังรอคิวเข้าเกม/.test(loginQueue.innerText || '');
      if (isQueue) {
        const qPlace = String(loginQueue.querySelector('.login-queue-place')?.innerText || '').replace(/\\s+/g, ' ').trim();
        const qEtaMatch = String(loginQueue.querySelector('.login-tagline')?.innerText || '').match(/ประมาณ\\s*\\d+\\s*วินาที/);
        screenPhase = 'login_queue';
        baseLabel = '⏳ รอคิวเข้าเกม' + (qPlace ? ' (' + qPlace + ')' : '') + (qEtaMatch ? ' · ' + qEtaMatch[0] : '');
        detail = '⏳ กำลังรอคิวเข้าเกม: ' + [qPlace, qEtaMatch ? qEtaMatch[0] : 'ระบบจะพาเข้าเกมเองเมื่อถึงคิว'].filter(Boolean).join(' · ');
        autoReloadAfterMs = 0;
      } else {
        screenPhase = 'reconnecting';
        baseLabel = '🔄 กำลังเชื่อมต่อเซิร์ฟเวอร์ใหม่...';
        detail = '🔄 กำลังเชื่อมต่อใหม่: เกมจะพากลับเข้าไปเองเมื่อพร้อม';
        autoReloadAfterMs = (Date.now() - (window.__lastWorldEnter409At || 0) < 25000) ? 10000 : 18000;
      }
    } else if (charPanel) {
      try {
        const selCard = charPanel.querySelector('.char-card.selected:not(.empty)') || charCards[0] || null;
        if (selCard) {
          const cName = String(selCard.querySelector('.char-name')?.innerText || '').trim();
          const cSub = String(selCard.querySelector('.char-sub')?.innerText || '').trim();
          const cMap = String(selCard.querySelector('.char-map')?.innerText || '').trim();
          if (cName && !s.charName) s.charName = cName;
          if (cSub && (!s.charClass || s.charClass === 'Novice')) {
            const clsM = cSub.split('·')[0]?.trim();
            if (clsM) s.charClass = clsM;
          }
          if (cSub && s.baseLv == null) {
            const lvM = cSub.match(/(?:Lv\\.?|เลเวล)\\s*(\\d+)/i);
            if (lvM) s.baseLv = Number(lvM[1]);
          }
          if (cMap && /คุก|เรือนจำ|prison|jail/i.test(cMap) && !/คุกใต้ดิน/i.test(cMap)) {
            s.charSelectInJail = true;
            s.map = 'คุก';
          }
        }
      } catch (_) {}
      if (errText) {
        if (/บัญชี(?:นี้)?ถูกระงับ|ถูกระงับ(?:ถาวร|ชั่วคราว|ถึง|การใช้งาน)|ระงับการใช้งาน|ไอดี(?:นี้)?ถูก(?:ระงับ|แบน)|บัญชี(?:นี้)?ถูกแบน|account\s*(?:is\s*)?(?:banned|suspended)/i.test(errText)) {
          screenPhase = 'account_banned';
          s.accountBanned = true;
          s.banReason = errText;
          baseLabel = '🚫 บัญชีถูกระงับ (' + errText.slice(0, 42) + ')';
          detail = '🚫 หน้าเลือกตัวละคร: ' + errText;
          autoReloadAfterMs = 0;
          window.__isBotRunning = false;
          window.__autoLoopEnabled = false;
          if (typeof window.stopMasterBot === 'function') { try { window.stopMasterBot(); } catch (_) {} }
        } else if (/ตัวละครนี้ออนไลน์อยู่แล้ว|ตัวนี้ออนไลน์อยู่|already online/i.test(errText)) {
          screenPhase = 'char_select_online';
          baseLabel = '⚠️ ตัวละครค้างออนไลน์ (กำลังเคลียร์...)';
          detail = '⚠️ หน้าเลือกตัวละคร: ' + errText;
          autoReloadAfterMs = 16000;
        } else if (/เครื่องนี้เล่นพร้อมกันได้สูงสุด|เครื่องนี้เปิดเกมครบ|ออกจากตัวละครอื่นก่อน/i.test(errText)) {
          screenPhase = 'char_select_limit';
          baseLabel = '🔑 จำกัด 2 จอ (กำลังสลับ Device ID...)';
          detail = '🔑 หน้าเลือกตัวละคร: ' + errText;
          autoReloadAfterMs = 16000;
        } else {
          screenPhase = 'char_select_error';
          const httpMatch = errText.match(/HTTP\\s*\\d+/i);
          const httpTag = httpMatch ? ' (' + httpMatch[0].toUpperCase() + ')' : '';
          baseLabel = '⚠️ โหลดตัวละครพลาด' + httpTag;
          detail = '⚠️ หน้าเลือกตัวละคร: ' + errText;
          autoReloadAfterMs = 15000;
        }
      } else if (createForm || (authCfg.autoCreateChar && emptyCards.length > 0 && charCards.length === 0)) {
        screenPhase = 'char_create';
        baseLabel = '🧝 กำลังสร้างตัวละครใหม่...';
        detail = '🧝 หน้าเลือกตัวละคร: กำลังสร้างตัวละครใหม่';
        autoReloadAfterMs = 0;
      } else if (charCards.length > 0) {
        screenPhase = 'char_select';
        baseLabel = '👤 หน้าเลือกตัวละคร (กำลังเข้าเกม...)';
        detail = '👤 หน้าเลือกตัวละคร (' + charCards.length + ' ตัวละคร) — กำลังกดเข้าสู่โลก';
        autoReloadAfterMs = (authCfg.enabled || hasSessionToken || window.__isBotRunning || window.__autoLoopEnabled) ? 18000 : 0;
      } else {
        screenPhase = 'char_select_loading';
        baseLabel = '⏳ กำลังโหลดตัวละคร...';
        detail = '⏳ หน้าเลือกตัวละคร: กำลังดึงรายชื่อตัวละครจากเซิร์ฟเวอร์...';
        autoReloadAfterMs = 18000;
      }
    } else if (loginForm) {
      const regQ = window.__pmRegisterQueueState;
      const inputs = Array.from(loginForm.querySelectorAll('input'));
      const isRegisterForm = inputs.length >= 3 || Boolean(authCfg && authCfg.register);
      const submitBtn = loginForm.querySelector('button.login-go, button[type="submit"]');
      const isSubmitting = Boolean(submitBtn && submitBtn.disabled);
      if (regQ && regQ.waiting) {
        screenPhase = 'register_queue';
        const targetMs = regQ.startingSoon ? (Number(regQ.readyAt) || 0) : (Number(regQ.nextWaveAt) || 0);
        const remSec = Math.max(0, Math.ceil((targetMs - Date.now()) / 1000));
        const remTxt = String(Math.floor(remSec / 60)).padStart(2, '0') + ':' + String(remSec % 60).padStart(2, '0');
        if (regQ.startingSoon) {
          baseLabel = '⚡ ถึงคิวสมัครรอบนี้ (' + (regQ.waveSlot || 1) + '/' + (regQ.waveTargetSize || 1) + ' · อีก ' + remTxt + ')';
          detail = '⚡ กำลังเตรียมสมัครไอดีในกลุ่ม 1–3 จอ (เริ่มในอีก ' + remTxt + ')';
        } else {
          baseLabel = '⏳ กำลังรอคิวสมัคร (คิว #' + (regQ.position || 1) + ' · อีก ' + remTxt + ')';
          detail = '⏳ รอคิวสมัครไอดีอัตโนมัติ ลำดับ #' + (regQ.position || 1) + (regQ.totalWaiting ? '/' + regQ.totalWaiting : '') + ' (ชุดถัดไปในอีก ' + remTxt + ')';
        }
        autoReloadAfterMs = 0;
      } else if (isRegisterForm) {
        screenPhase = 'register';
        baseLabel = errText ? ('⚠️ สมัครไอดี: ' + errText.slice(0, 28)) : '📝 กำลังสมัครบัญชีใหม่...';
        detail = errText ? ('⚠️ หน้าสมัครสมาชิก: ' + errText) : '📝 หน้าสมัครสมาชิก: กำลังกรอกข้อมูลสมัครบัญชีใหม่';
        autoReloadAfterMs = 0;
      } else if (errText) {
        if (/บัญชี(?:นี้)?ถูกระงับ|ถูกระงับ(?:ถาวร|ชั่วคราว|ถึง|การใช้งาน)|ระงับการใช้งาน|ไอดี(?:นี้)?ถูก(?:ระงับ|แบน)|บัญชี(?:นี้)?ถูกแบน|account\s*(?:is\s*)?(?:banned|suspended)/i.test(errText)) {
          screenPhase = 'account_banned';
          s.accountBanned = true;
          s.banReason = errText;
          baseLabel = '🚫 บัญชีถูกระงับ (' + errText.slice(0, 42) + ')';
          detail = '🚫 หน้า Login: ' + errText;
          autoReloadAfterMs = 0;
          window.__isBotRunning = false;
          window.__autoLoopEnabled = false;
        } else {
          const isServerLoginErr = /เชื่อมต่อเซิร์ฟเวอร์ไม่ได้|เซิร์ฟเวอร์ไม่ตอบ|เซิร์ฟเวอร์เกมไม่ตอบ|HTTP\\s*5\\d\\d|network|failed to fetch|timeout|ลองเข้าเกมใหม่อีกครั้ง|เชื่อมต่อไม่ได้/i.test(errText);
          if (isServerLoginErr) {
            screenPhase = 'login_error';
            baseLabel = '⚠️ เซิร์ฟเกมไม่ตอบ (Login Error)';
            detail = '⚠️ หน้า Login: ' + errText;
            autoReloadAfterMs = 15000;
          } else {
            screenPhase = 'login_auth_error';
            baseLabel = '❌ ล็อกอินไม่ผ่าน: ' + errText.slice(0, 26);
            detail = '❌ หน้า Login: ' + errText;
            autoReloadAfterMs = 0;
          }
        }
      } else if (isSubmitting) {
        screenPhase = 'login_loading';
        baseLabel = '🔄 กำลังเข้าสู่ระบบ (Login)...';
        detail = '🔄 หน้า Login: กำลังส่งข้อมูลเข้าสู่ระบบ...';
        autoReloadAfterMs = 20000;
      } else {
        screenPhase = 'login';
        const hasAutoLogin = Boolean(authCfg && authCfg.enabled && authCfg.username && authCfg.password);
        baseLabel = hasAutoLogin ? '🔑 หน้า Login (กำลัง Auto-Login...)' : (hasSessionToken ? '🔑 หน้า Login (มี Session ค้าง)' : '🔑 หน้า Login (รอเข้าสู่ระบบ)');
        detail = hasAutoLogin
          ? ('🔑 หน้า Login: กำลังเข้าสู่ระบบด้วย ID ' + authCfg.username)
          : (hasSessionToken ? '🔑 หน้า Login: พบ Session เดิมในระบบ กำลังเตรียมรีเฟรชเข้าเกม...' : '🔑 หน้า Login: รอเข้าสู่ระบบ หรือตั้งค่า Auto-Login');
        autoReloadAfterMs = (hasSessionToken || hasAutoLogin) ? 18000 : 0;
      }
    } else {
      screenPhase = 'loading';
      baseLabel = errText ? ('⚠️ โหลดเกมค้าง: ' + errText.slice(0, 26)) : '⏳ กำลังโหลดเข้าเกม...';
      detail = errText ? ('⚠️ หน้าโหลดเกม: ' + errText) : '⏳ กำลังโหลดข้อมูลแผนที่และเชื่อมต่อเซิร์ฟเวอร์เกม...';
      autoReloadAfterMs = 20000;
    }

    s.screenPhase = screenPhase;
    s.screenError = errText || null;

    if (screenPhase === 'char_create' || screenPhase === 'register' || screenPhase === 'register_queue' || createForm || (authCfg && (authCfg.autoCreateChar || authCfg.register))) {
      window.__pmLastCharCreateAt = Date.now();
      try { sessionStorage.setItem('__pm_last_char_create_at', String(window.__pmLastCharCreateAt)); } catch (_) {}
    }
    let lastCharCreateAt = Number(window.__pmLastCharCreateAt || 0);
    if (!lastCharCreateAt) {
      try { lastCharCreateAt = Number(sessionStorage.getItem('__pm_last_char_create_at') || 0); } catch (_) {}
    }
    s.lastCharCreateAt = lastCharCreateAt > 0 ? lastCharCreateAt : null;

    if (screenPhase !== 'in_game') {
      const now = Date.now();
      window.__pmScreenPhaseTracker = { phase: screenPhase, since: now, reloaded: true };
      s.autoRefreshInSec = null;
      s.screenPhaseLabel = baseLabel;
      s.screenDetail = detail;
      s.botStatus = baseLabel;
      s.map = s.charSelectInJail ? 'คุก' : 'ไม่ทราบแมพ';
    } else {
      s.screenPhaseLabel = null;
      s.screenDetail = null;
      s.autoRefreshInSec = null;
    }
    if (!window.__pmAutoReloadDisabledV1 && typeof window.__evaluateGameScreenPhase === 'function') {
      const __origEvalPhase = window.__evaluateGameScreenPhase;
      window.__evaluateGameScreenPhase = function () {
        const __now = Date.now();
        if (window.__pmScreenPhaseTracker) {
          window.__pmScreenPhaseTracker.since = __now;
          window.__pmScreenPhaseTracker.reloaded = true;
        }
        const __r = __origEvalPhase.apply(this, arguments);
        if (window.__pmScreenPhaseTracker) {
          window.__pmScreenPhaseTracker.since = __now;
          window.__pmScreenPhaseTracker.reloaded = true;
        }
        if (__r && typeof __r === 'object') {
          __r.autoRefreshInSec = null;
          if (typeof __r.screenPhaseLabel === 'string') {
            __r.screenPhaseLabel = __r.screenPhaseLabel.replace(/\\s*·\\s*รีเฟรชใน\\s*\\d+\\s*วิ/g, '');
          }
        }
        try {
          const __mEl = document.getElementById('p-cur-map-display');
          if (__mEl && __mEl.innerText) __mEl.innerText = __mEl.innerText.replace(/\\s*·\\s*รีเฟรชใน\\s*\\d+\\s*วิ/g, '');
          const __sEl = document.getElementById('p-char-state');
          if (__sEl && __sEl.innerText) __sEl.innerText = __sEl.innerText.replace(/\\s*·\\s*รีเฟรชใน\\s*\\d+\\s*วิ/g, '');
        } catch (_) {}
        return __r;
      };
      window.__pmAutoReloadDisabledV1 = true;
    }
    if (window.__pmScreenPhaseTracker) {
      window.__pmScreenPhaseTracker.since = Date.now();
      window.__pmScreenPhaseTracker.reloaded = true;
    }
  } catch (e) {}
  }
  try {
    const hc = document.querySelector('.human-check');
    if (hc) {
      if (typeof window.triggerHumanCheckTickNow === 'function') {
        try { window.triggerHumanCheckTickNow(); } catch (_) {}
      }
      const promptEl = hc.querySelector('.human-check-prompt');
      const metaEl = hc.querySelector('.human-check-meta');
      const promptStr = (promptEl ? (promptEl.innerText || '').trim() : '') || (window.__latestHumanCheck?.prompt || '');
      const isCountChallenge = /กี่อัน|กี่ชิ้น|มีของแบบในกรอบ/i.test(promptStr);
      const isRotateChallenge = Boolean(hc.querySelector('.human-check-dial') || /หมุนรูป|หมุนภาพ|ตั้งตรง/i.test(promptStr));
      const btns = Array.from(hc.querySelectorAll('.human-check-pick'));
      const numBtns = isCountChallenge
        ? Array.from(hc.querySelectorAll('button')).filter(b => /^[1-6]$/.test((b.textContent || b.innerText || '').trim()))
        : [];
      const countValues = isCountChallenge
        ? (numBtns.length > 0 ? numBtns.map((b, idx) => Number((b.textContent || b.innerText || '').trim()) || (idx + 1)) : [1, 2, 3, 4, 5, 6])
        : null;
      const boardEl = hc.querySelector('.human-check-board') || hc.querySelector('.human-check-dial');
      const boardImg = boardEl ? boardEl.querySelector('img') : null;
      const isBoard = Boolean(boardEl || boardImg || (window.__latestHumanCheck && window.__latestHumanCheck.image));
      const isUpdatedFormat = Boolean(window.__humanCheckFormatUpdated || (!isBoard && (!Array.isArray(window.__latestHumanCheck?.items) || !window.__latestHumanCheck.items.length)));

      const options = isCountChallenge
        ? countValues.map((cnt, i) => ({
            index: i,
            count: cnt,
            label: 'คำตอบ ' + (i + 1) + ' (' + cnt + ' อัน)',
            itemName: 'คำตอบ ' + (i + 1) + ' (' + cnt + ' อัน)',
            icon: '',
            itemId: null
          }))
        : (btns.length > 0
          ? btns.map((b, i) => {
              const img = b.querySelector('img');
              let icon = img ? (img.getAttribute('src') || img.src || '') : '';
              let itemId = (window.__latestHumanCheck && window.__latestHumanCheck.items) ? window.__latestHumanCheck.items[i] : null;
              if (itemId == null) {
                try {
                  const fk = Object.keys(b).find(k => k.startsWith('__reactFiber'));
                  if (fk && b[fk]) {
                    const cp = b[fk].child?.memoizedProps;
                    if (cp && cp.itemId != null) itemId = Number(cp.itemId);
                  }
                } catch (e) {}
              }
              return {
                index: i,
                label: b.getAttribute('aria-label') || ('ตัวเลือกที่ ' + (i + 1)),
                icon,
                itemId: itemId != null ? itemId : null
              };
            })
          : (isBoard
            ? [0, 1, 2, 3].map(i => ({
                index: i,
                label: 'ตัวเลือกที่ ' + (i + 1),
                icon: '',
                itemId: null
              }))
            : []));

      let imageDataUrl = null;
      try {
        const canvas = document.createElement('canvas');
        const w = 580;
        const h = 210;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(0, 0, w, h, 12); else ctx.rect(0, 0, w, h);
          ctx.fill();
          ctx.strokeStyle = '#334155';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = '#ef4444';
          ctx.font = 'bold 14px "Segoe UI", Tahoma, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText('🚨 ตรวจพบเช็คผู้เล่น (Human Check) - Aetheria Online', 20, 28);

          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 16px "Segoe UI", Tahoma, sans-serif';
          const pText = (promptEl ? (promptEl.innerText || '').trim() : '') || 'กดเลือกรูปภาพที่ถูกต้อง';
          ctx.fillText('❓ โจทย์คำถาม: ' + pText, 20, 54);

          ctx.fillStyle = '#94a3b8';
          ctx.font = '12px "Segoe UI", Tahoma, sans-serif';
          const mText = (metaEl ? (metaEl.innerText || '').trim() : '') || 'กรุณาตอบภายในเวลา';
          ctx.fillText('⏱️ ' + mText, 20, 74);

          const cardW = 125;
          const cardH = 110;
          const startX = 20;
          const startY = 86;
          const gap = 12;

          btns.forEach((b, i) => {
            if (i >= 4) return;
            const x = startX + i * (cardW + gap);
            const y = startY;

            ctx.fillStyle = '#1e293b';
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(x, y, cardW, cardH, 8); else ctx.rect(x, y, cardW, cardH);
            ctx.fill();

            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.fillStyle = '#94a3b8';
            ctx.font = 'bold 12px "Segoe UI", Tahoma, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('ข้อ ' + (i + 1), x + cardW / 2, y + 18);

            const bImg = b.querySelector('img');
            if (bImg && bImg.complete && bImg.naturalWidth > 0) {
              ctx.drawImage(bImg, x + (cardW - 44) / 2, y + 26, 44, 44);
            } else {
              ctx.fillStyle = '#334155';
              ctx.fillRect(x + (cardW - 44) / 2, y + 26, 44, 44);
            }
          });

          imageDataUrl = canvas.toDataURL('image/png');
        }
      } catch (err) {}

      if (boardImg && boardImg.src && boardImg.src.startsWith('data:image/')) {
        imageDataUrl = boardImg.src;
        try {
          if (boardImg.complete && boardImg.naturalWidth > 0) {
            if (isRotateChallenge) {
              const rCanvas = document.createElement('canvas');
              rCanvas.width = 256;
              rCanvas.height = 256;
              const rCtx = rCanvas.getContext('2d');
              if (rCtx) {
                rCtx.fillStyle = '#0f172a';
                rCtx.fillRect(0, 0, 256, 256);
                rCtx.drawImage(boardImg, 18, 10, 220, 220);
                rCtx.fillStyle = '#38bdf8';
                rCtx.font = 'bold 12px "Segoe UI", Tahoma, sans-serif';
                rCtx.textAlign = 'center';
                rCtx.fillText('หมุนรูปให้ตั้งตรง แล้วกดยืนยัน', 128, 245);
                imageDataUrl = rCanvas.toDataURL('image/png');
              }
            } else {
              const bw = boardImg.naturalWidth || 480;
              const bh = isCountChallenge ? (boardImg.naturalHeight || 360) : (boardImg.naturalHeight || 330);
              const stripH = 38;
              const bCanvas = document.createElement('canvas');
              bCanvas.width = bw;
              bCanvas.height = bh + stripH;
              const bCtx = bCanvas.getContext('2d');
              if (bCtx) {
                bCtx.fillStyle = '#0f172a';
                bCtx.fillRect(0, 0, bw, bh + stripH);
                bCtx.drawImage(boardImg, 0, 0, bw, bh);
                if (isCountChallenge && Array.isArray(countValues)) {
                  const nOpts = countValues.length >= 6 ? 6 : 4;
                  const boxW = nOpts === 6 ? 74 : 110;
                  const gap = (bw - nOpts * boxW) / (nOpts + 1);
                  for (let i = 0; i < nOpts; i++) {
                    const cntVal = countValues[i] || (i + 1);
                    const bx = Math.round(gap + i * (boxW + gap));
                    const by = bh + 5;
                    const cx = Math.round(bx + boxW / 2);
                    bCtx.fillStyle = '#1e293b';
                    bCtx.strokeStyle = '#38bdf8';
                    bCtx.lineWidth = 1.5;
                    bCtx.beginPath();
                    if (bCtx.roundRect) bCtx.roundRect(bx, by, boxW, 28, 6); else bCtx.rect(bx, by, boxW, 28);
                    bCtx.fill();
                    bCtx.stroke();
                    bCtx.fillStyle = '#f8fafc';
                    bCtx.font = nOpts === 6 ? 'bold 10.5px "Segoe UI", Tahoma, sans-serif' : 'bold 12px "Segoe UI", Tahoma, sans-serif';
                    bCtx.textAlign = 'center';
                    bCtx.fillText('คำตอบ ' + (i + 1) + ' (' + cntVal + ' อัน)', cx, by + 19, boxW - 4);
                  }
                } else {
                  const colCenters = [68, 181, 300, 416];
                  for (let i = 0; i < 4; i++) {
                    const cx = colCenters[i];
                    const bx = cx - 44;
                    const by = bh + 5;
                    bCtx.fillStyle = '#1e293b';
                    bCtx.strokeStyle = '#38bdf8';
                    bCtx.lineWidth = 1.5;
                    bCtx.beginPath();
                    if (bCtx.roundRect) bCtx.roundRect(bx, by, 88, 28, 6); else bCtx.rect(bx, by, 88, 28);
                    bCtx.fill();
                    bCtx.stroke();
                    bCtx.fillStyle = '#f8fafc';
                    bCtx.font = 'bold 13px "Segoe UI", Tahoma, sans-serif';
                    bCtx.textAlign = 'center';
                    bCtx.fillText('ตัวเลือก ' + (i + 1), cx, by + 19);
                  }
                }
                imageDataUrl = bCanvas.toDataURL('image/png');
              }
            }
          }
        } catch (err) {}
      }

      const rawMetaStr = (metaEl ? (metaEl.innerText || '').trim() : '');
      const fallbackHcStr = (typeof hc.innerText === 'string' ? hc.innerText : (typeof hc.textContent === 'string' ? hc.textContent : '')) || '';
      const resolvedMetaStr = /ตอบผิดได้อีก\\s*\\d+/.test(rawMetaStr)
        ? rawMetaStr
        : ((fallbackHcStr.match(/[^\\n]*ตอบผิดได้อีก\\s*\\d+[^\\n]*/)?.[0] || '').trim() || rawMetaStr);

      const pausedByPolicyNow = (window.__autoHumanCheckEnabled === false);
      const pauseReasonNow = (pausedByPolicyNow && typeof window.__pmHumanCheckPauseReason === 'string' && window.__pmHumanCheckPauseReason)
        ? window.__pmHumanCheckPauseReason
        : (pausedByPolicyNow ? 'งดตอบอัตโนมัติตามตั้งค่า' : null);

      s.humanCheck = {
        active: true,
        id: window.__latestHumanCheck?.id ?? null,
        prompt: promptStr,
        meta: resolvedMetaStr,
        autoSolved: !!window.__lastHumanCheckSolved && window.__lastHumanCheckSolved.verified !== 'wrong' && (Date.now() - window.__lastHumanCheckSolved.timestamp < 15000),
        pausedByPolicy: pausedByPolicyNow,
        pauseReason: pauseReasonNow,
        lastSolved: window.__lastHumanCheckSolved || null,
        items: (window.__latestHumanCheck && Array.isArray(window.__latestHumanCheck.items)) ? window.__latestHumanCheck.items : null,
        image: (boardImg && (boardImg.getAttribute('src') || boardImg.src)) || window.__latestHumanCheck?.image || null,
        isBoard,
        isUpdatedFormat,
        options,
        imageDataUrl
      };
    } else {
      s.humanCheck = null;
      const inJailNow = /คุก|jail|prison/i.test(String(s.map || ''));
      if (window.__lastHumanCheckSolved && window.__lastHumanCheckSolved.verified !== 'wrong' && Date.now() - (window.__lastHumanCheckSolved.timestamp || 0) < 30000) {
        if (inJailNow) {
          const lastS = window.__lastHumanCheckSolved;
          lastS.verified = 'wrong';
          lastS.isCorrect = false;
          if (!lastS._jailWrongQueued) {
            lastS._jailWrongQueued = true;
            if (!Array.isArray(window.__pmWrongHumanCheckQueue)) window.__pmWrongHumanCheckQueue = [];
            window.__pmWrongHumanCheckQueue.push({
              timestamp: lastS.timestamp,
              checkId: lastS.checkId || null,
              prompt: lastS.prompt || '',
              type: lastS.type || null,
              count: lastS.count ?? null,
              turn: lastS.turn ?? null,
              clicks: lastS.clicks ?? null,
              direction: lastS.direction || null,
              optionCounts: lastS.optionCounts || null,
              pickIndex: lastS.pickIndex ?? 0,
              slot: lastS.slot || (Number.isInteger(lastS.pickIndex) && lastS.pickIndex >= 0 ? lastS.pickIndex + 1 : 1),
              x: lastS.x ?? null,
              y: lastS.y ?? null,
              confidence: lastS.confidence ?? null,
              matchedName: lastS.matchedName || '',
              source: lastS.source || 'embedded-local-catalog',
              manual: Boolean(lastS.manual),
              answeredBy: lastS.answeredBy || null,
              triesLeftBefore: lastS.triesLeftBefore ?? 1,
              triesLeftAfter: 0,
              metaText: 'ตอบผิดครบ 3 ครั้ง (ถูกส่งเข้าคุก)',
              imageDataUrl: lastS.annotatedImageDataUrl || lastS.rawSrc || null
            });
          }
        } else if (window.__lastHumanCheckSolved.triesLeftBefore !== 1 || Date.now() - (window.__lastHumanCheckSolved.timestamp || 0) >= 1350) {
          window.__lastHumanCheckSolved.verified = 'correct';
          window.__lastHumanCheckSolved.isCorrect = true;
        }
      }
    }
    if (hc && window.__lastHumanCheckSolved) {
      const sLast = window.__lastHumanCheckSolved;
      const elapsedS = Date.now() - (sLast.timestamp || 0);
      const rawMetaS = (hc.querySelector('.human-check-meta')?.innerText || '').trim();
      const fallbackS = (typeof hc.innerText === 'string' ? hc.innerText : '') || '';
      const curMetaS = /ตอบผิดได้อีก\\s*\\d+/.test(rawMetaS) ? rawMetaS : ((fallbackS.match(/[^\\n]*ตอบผิดได้อีก\\s*\\d+[^\\n]*/)?.[0] || '').trim() || rawMetaS);
      const curTriesMatchS = curMetaS.match(/ตอบผิดได้อีก\\s*(\\d+)/);
      const curTriesS = curTriesMatchS ? Number(curTriesMatchS[1]) : null;
      const triesBeforeS = sLast.triesLeftBefore != null ? sLast.triesLeftBefore : ((curTriesS != null && curTriesS <= 2) ? 3 : 1);
      if (curTriesS != null && curTriesS >= triesBeforeS && elapsedS < 5800) {
        if (sLast.verified === 'wrong') {
          sLast.verified = null;
          delete sLast.isCorrect;
        }
        if (!sLast.retriedLagSend && elapsedS >= 1800) {
          sLast.retriedLagSend = true;
          try {
            if (typeof window.submitHumanCheckBoardAnswer === 'function' && typeof sLast.x === 'number' && typeof sLast.y === 'number') {
              window.submitHumanCheckBoardAnswer(hc, hc.querySelector('.human-check-board'), window.__latestHumanCheck, sLast.x, sLast.y);
            } else {
              const pkt = window.__latestHumanCheck;
              const room = (typeof window.getColyseusRoom === 'function' ? window.getColyseusRoom() : null)
                || (typeof window.getGameRoom === 'function' ? window.getGameRoom() : null)
                || window.__colyseusRoom || window.__gameRoom || null;
              if (room && typeof room.send === 'function' && pkt && pkt.id != null) {
                if (typeof sLast.x === 'number' && typeof sLast.y === 'number') {
                  room.send('human_check_answer', { id: pkt.id, x: sLast.x, y: sLast.y });
                } else if (sLast.type === 'rotate' && typeof sLast.turn === 'number') {
                  room.send('human_check_answer', { id: pkt.id, turn: sLast.turn });
                } else if (sLast.type === 'count' && typeof sLast.count === 'number') {
                  room.send('human_check_answer', { id: pkt.id, value: sLast.count, count: sLast.count });
                }
              }
            }
          } catch (e) {}
        }
      }
    }
    if (Array.isArray(window.__pmWrongHumanCheckQueue) && window.__pmWrongHumanCheckQueue.length) {
      const confirmedWrong = [];
      const stillPending = [];
      const rawMetaQ = hc ? ((hc.querySelector('.human-check-meta')?.innerText || '').trim()) : '';
      const fallbackQ = hc ? ((typeof hc.innerText === 'string' ? hc.innerText : '') || '') : '';
      const curMeta = /ตอบผิดได้อีก\\s*\\d+/.test(rawMetaQ) ? rawMetaQ : ((fallbackQ.match(/[^\\n]*ตอบผิดได้อีก\\s*\\d+[^\\n]*/)?.[0] || '').trim() || rawMetaQ);
      const curTriesMatch = curMeta.match(/ตอบผิดได้อีก\\s*(\\d+)/);
      const curTriesLeft = curTriesMatch ? Number(curTriesMatch[1]) : null;
      const inJailNowQ = /คุก|jail|prison/i.test(String(s.map || ''));
      for (const att of window.__pmWrongHumanCheckQueue) {
        if (!att) continue;
        const triesBefore = att.triesLeftBefore != null
          ? att.triesLeftBefore
          : (((att.triesLeftAfter ?? curTriesLeft) != null && (att.triesLeftAfter ?? curTriesLeft) <= 2) ? 3 : 1);
        const alreadyDroppedAtQueueTime = Boolean(att.confirmedWrong) || (att.triesLeftAfter != null && triesBefore != null && att.triesLeftAfter < triesBefore);
        if (!hc) {
          if (alreadyDroppedAtQueueTime || inJailNowQ) {
            if (inJailNowQ) {
              att.triesLeftAfter = 0;
              if (!att.metaText) att.metaText = 'ตอบผิดครบ 3 ครั้ง (ถูกส่งเข้าคุก)';
            }
            confirmedWrong.push(att);
          } else if (window.__lastHumanCheckSolved && window.__lastHumanCheckSolved.timestamp === att.timestamp && window.__lastHumanCheckSolved.verified !== 'wrong') {
            window.__lastHumanCheckSolved.verified = 'correct';
            window.__lastHumanCheckSolved.isCorrect = true;
          }
          continue;
        }
        const elapsed = Date.now() - (att.timestamp || 0);
        const triesNow = curTriesLeft ?? att.triesLeftAfter ?? null;
        const triesDropped = (triesNow != null && triesBefore != null && triesNow < triesBefore);
        if (triesDropped && (elapsed >= 850 || alreadyDroppedAtQueueTime)) {
          att.triesLeftAfter = triesNow;
          if (curMeta && !att.metaText) att.metaText = curMeta;
          confirmedWrong.push(att);
        } else if (elapsed < 5800) {
          stillPending.push(att);
        }
      }
      window.__pmWrongHumanCheckQueue = stillPending;
      s.humanCheckWrongAttempts = confirmedWrong.length ? confirmedWrong : null;
    } else {
      s.humanCheckWrongAttempts = null;
    }
  } catch (e) {}
  try {
    if (window.__unexpectedTownWaiting) {
      s.unexpectedTown = {
        active: true,
        waitUntil: window.__unexpectedTownWaitUntil || 0,
        reason: window.__unexpectedTownReason || ''
      };
    } else {
      s.unexpectedTown = null;
    }
  } catch (e) {}
  try {
    s.bandwidth = (typeof window.__pmGetBandwidth === 'function') ? window.__pmGetBandwidth() : null;
  } catch (e) {}
  try {
    let pUntil = 0;
    let pActive = false;
    const exUntil = Number(window.__pmExchange && window.__pmExchange.premiumUntil) || 0;
    if (exUntil > Date.now()) {
      pUntil = exUntil;
      pActive = true;
    }
    let rStore = (typeof getReactStore === 'function') ? getReactStore() : null;
    const buffs = rStore && rStore.character && Array.isArray(rStore.character.buffs) ? rStore.character.buffs : [];
    const pBuff = buffs.find(b => b && (b.skillId === 'ui:token' || /premium/i.test(String(b.name || ''))));
    if (pBuff) {
      const ends = Number(pBuff.endsAt) || (Number(pBuff.remainingMs) > 0 ? (Date.now() + Number(pBuff.remainingMs)) : 0);
      if (ends > Date.now() || Number(pBuff.remainingMs) > 0) {
        pActive = true;
        if (ends > pUntil) pUntil = ends;
      }
    }
    if (!pActive) {
      const domBuff = document.querySelector('.hud-buffs img[src*="token"], .hud-buffs [title*="Premium" i]');
      if (domBuff) pActive = true;
    }
    s.hasPremium = pActive;
    s.premiumUntil = pUntil > 0 ? pUntil : null;
  } catch (e) {}
  try {
    s.zeroRender = Boolean(window.__pmZeroRender);
  } catch (e) {}
  try {
    if (typeof window.recordGrossZeny !== 'function') {
      window.recordGrossZeny = function(newZeny) {
        if (typeof newZeny !== 'number' || !Number.isFinite(newZeny) || newZeny < 0) return;
        const charKey = String((window.__latestCharacterData && window.__latestCharacterData.name) || window.__charName || '').trim();
        if (charKey && window.__grossZenyCharName && window.__grossZenyCharName !== charKey) {
          window.__lastGrossBaseZeny = newZeny;
          window.__grossZenyGained = 0;
          window.__grossZenyInitAt = Date.now();
        }
        if (charKey) window.__grossZenyCharName = charKey;
        if (typeof window.__grossZenyGained !== 'number' || !Number.isFinite(window.__grossZenyGained)) {
          window.__grossZenyGained = 0;
        }
        if (typeof window.__lastGrossBaseZeny !== 'number' || !Number.isFinite(window.__lastGrossBaseZeny)) {
          window.__lastGrossBaseZeny = newZeny;
          window.__grossZenyInitAt = Date.now();
          return;
        }
        if (window.__lastGrossBaseZeny === 0 && newZeny > 0 && (Date.now() - (window.__grossZenyInitAt || 0) < 8000)) {
          window.__lastGrossBaseZeny = newZeny;
          return;
        }
        const delta = newZeny - window.__lastGrossBaseZeny;
        if (delta > 0 && !window.__consolidationReceiverMode && !window.__isConsolidating) {
          window.__grossZenyGained += delta;
        }
        window.__lastGrossBaseZeny = newZeny;
      };
    }
    if (typeof window.__pmForceSyncCharZeny !== 'function') {
      window.__pmForceSyncCharZeny = function() {
        try {
          const root = document.querySelector('#root');
          const key = root ? Object.keys(root).find(k => k.startsWith('__reactContainer') || k.startsWith('__reactFiber')) : null;
          let fiber = (root && key) ? root[key] : null;
          let charData = null, visited = 0;
          function walk(n, depth) {
            if (!n || depth > 40 || charData || ++visited > 350) return;
            if (n.memoizedProps) {
              if (n.memoizedProps.character && n.memoizedProps.character.stats) charData = n.memoizedProps.character;
              else if (n.memoizedProps.stats && n.memoizedProps.skills) charData = n.memoizedProps;
            }
            if (!charData && n.memoizedState) {
              let st = n.memoizedState, steps = 0;
              while (st && ++steps < 25) {
                const ms = st.memoizedState;
                if (ms && typeof ms === 'object') {
                  if (ms.character && ms.character.stats) { charData = ms.character; break; }
                  if (ms.stats && ms.skills) { charData = ms; break; }
                }
                st = st.next;
              }
            }
            if (n.child) walk(n.child, depth + 1);
            if (n.sibling) walk(n.sibling, depth + 1);
          }
          if (fiber) walk(fiber, 0);
          if (charData && typeof charData.zeny === 'number') {
            window.__latestCharacterData = charData;
            window.__currentZeny = charData.zeny;
            if (typeof window.recordGrossZeny === 'function') window.recordGrossZeny(charData.zeny);
          }
        } catch (_) {}
      };
    }
    if (!window.__grossZenyNative && !window.__pmGrossZenyHooked && typeof window.applyLiveCharacterPacket === 'function') {
      window.__pmGrossZenyHooked = true;
      const origApplyChar = window.applyLiveCharacterPacket;
      window.applyLiveCharacterPacket = function(charDec) {
        try {
          if (charDec && typeof charDec.zeny === 'number' && typeof window.recordGrossZeny === 'function') {
            window.recordGrossZeny(charDec.zeny);
          }
        } catch (_) {}
        return origApplyChar.apply(this, arguments);
      };
    }
    if (!window.__pmGrossClickHooked && typeof document !== 'undefined') {
      window.__pmGrossClickHooked = true;
      document.addEventListener('click', (ev) => {
        try {
          const el = ev.target && ev.target.closest ? ev.target.closest('button, div, span') : null;
          if (!el || (el.closest && el.closest('#pelican-hud'))) return;
          const txt = (el.innerText || '').trim();
          if (txt.includes('ยืนยันขาย') || txt === 'ซื้อ' || txt === 'ขาย' || txt.includes('รับเงิน') || txt.includes('รับทั้งหมด')) {
            if (typeof window.__pmForceSyncCharZeny === 'function') window.__pmForceSyncCharZeny();
            setTimeout(() => { try { if (typeof window.__pmForceSyncCharZeny === 'function') window.__pmForceSyncCharZeny(); } catch (_) {} }, 220);
            setTimeout(() => { try { if (typeof window.__pmForceSyncCharZeny === 'function') window.__pmForceSyncCharZeny(); } catch (_) {} }, 480);
            setTimeout(() => { try { if (typeof window.__pmForceSyncCharZeny === 'function') window.__pmForceSyncCharZeny(); } catch (_) {} }, 680);
          }
        } catch (_) {}
      }, true);
    }
    const room = (typeof window.getColyseusRoom === 'function' ? window.getColyseusRoom() : null) || window.__gameRoom || null;
    if (room && typeof room.send === 'function' && !room.__pmGrossSendHooked) {
      room.__pmGrossSendHooked = true;
      const origRoomSend = room.send;
      room.send = function(type) {
        try {
          const cmd = String(type || '');
          if (/shop_buy|shop_sell|market_buy|market_claim|market_collect|exchange|refine|warp|npc_option|trade/i.test(cmd)) {
            if (typeof window.__pmForceSyncCharZeny === 'function') window.__pmForceSyncCharZeny();
            setTimeout(() => { try { if (typeof window.__pmForceSyncCharZeny === 'function') window.__pmForceSyncCharZeny(); } catch (_) {} }, 250);
            setTimeout(() => { try { if (typeof window.__pmForceSyncCharZeny === 'function') window.__pmForceSyncCharZeny(); } catch (_) {} }, 600);
          }
        } catch (_) {}
        return origRoomSend.apply(this, arguments);
      };
    }
    try {
      const ncp = window.NC && window.NC.game && window.NC.game.player;
      if (ncp && typeof ncp.coins === 'number') {
        s.zeny = ncp.coins;
        s.coins = ncp.coins;
        const freeG = (window.NC?.Bound && typeof window.NC.Bound.free === 'function')
          ? Math.max(0, window.NC.Bound.free(ncp, 'gold') | 0)
          : ncp.coins;
        s.freeGold = freeG;
        s.coinsOnHand = freeG;
        s.boundCoins = Math.max(0, ncp.coins - freeG);
      }
      const vCoins = (window.NC && window.NC.PremiumOnline && typeof window.NC.PremiumOnline.state === 'function')
        ? (window.NC.PremiumOnline.state()?.vault?.coins)
        : window.__lastKnownVaultCoins;
      if (typeof vCoins === 'number') {
        window.__lastKnownVaultCoins = vCoins;
        s.vaultCoins = vCoins;
      }
      const vNum = (typeof s.vaultCoins === 'number') ? Math.max(0, s.vaultCoins | 0) : 0;
      const fgNum = (typeof s.freeGold === 'number') ? s.freeGold : (typeof s.zeny === 'number' ? s.zeny : 0);
      s.totalCoins = fgNum + vNum;
      if (window.NC && window.NC.FreeTrade) {
        const prem = Boolean(window.NC.FreeTrade.premium && window.NC.FreeTrade.premium());
        const premDays = Number(window.NC?.PremiumOnline?.days?.() || 0);
        const rawTlv = Number(window.NC.FreeTrade.tradeLevel ? window.NC.FreeTrade.tradeLevel() : 31) || 31;
        const tlv = rawTlv === 45 ? 31 : rawTlv;
        const tLock = typeof window.NC.FreeTrade.lock === 'function' ? String(window.NC.FreeTrade.lock() || '') : '';
        const tBlocked = typeof window.NC.FreeTrade.blocked === 'function' ? Boolean(window.NC.FreeTrade.blocked('trade')) : false;
        s.hasPremium = prem;
        if (prem) {
          s.premiumUntil = Date.now() + Math.max(1, premDays || 1) * 86400000;
        }
        s.tradeLevel = tlv;
        s.tradeLockMsg = tLock;
        s.canFreeTrade = Boolean(!tLock && !tBlocked && ((Number(ncp?.lv || s.baseLv || 1) >= tlv)));
      }
      const ncCh = Number(window.NC?.OnlineChannels?.current?.() || window.NC?.Online?.snap?.channelId || 0);
      if (Number.isFinite(ncCh) && ncCh > 0) {
        s.channel = ncCh;
        s.channelText = 'CH ' + ncCh;
      }
      if (window.NC?.game?.mapId) {
        s.mapId = String(window.NC.game.mapId);
      }
    } catch (_) {}
    if (window.__isShopping && typeof window.__pmForceSyncCharZeny === 'function') {
      window.__pmForceSyncCharZeny();
      if (typeof window.__currentZeny === 'number') s.zeny = window.__currentZeny;
    } else if (typeof s.zeny === 'number' && typeof window.recordGrossZeny === 'function') {
      window.recordGrossZeny(s.zeny);
    }
    s.grossZenyGained = (typeof window.__grossZenyGained === 'number' && Number.isFinite(window.__grossZenyGained)) ? window.__grossZenyGained : null;
    s.consolidationReceiverMode = Boolean(window.__consolidationReceiverMode || window.__isConsolidating);
  } catch (e) {}
  return s;
})()`;

const clientStateCacheByPort = new Map();
const clientStateInFlightByPort = new Map();
const clientStateLastFailureByPort = new Map();
const pendingWrongAttemptsByPort = new Map();

async function mapWithConcurrency(items, limit, fn) {
  const arr = Array.isArray(items) ? items : [];
  if (arr.length === 0) return [];
  const maxWorkers = Math.max(1, Math.min(Number(limit) || 8, arr.length));
  const results = new Array(arr.length);
  let nextIdx = 0;
  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= arr.length) break;
      results[idx] = await fn(arr[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: maxWorkers }, () => worker()));
  return results;
}

// Ultra-lightweight Nightcamp live-state probe (~2 KB vs 38 KB Aetheria DOM scraper) — keeps 30+ screen polling fast (<50ms) and fits browser_mode.js inFlightEvals deduplication (<4096 bytes)
const NIGHTCAMP_LIVE_STATE_EVAL = `(() => {
  let s = null;
  try {
    s = (typeof window.__getClientLiveState === 'function') ? window.__getClientLiveState() : null;
  } catch (_) { s = null; }
  if (!s || typeof s !== 'object') {
    s = { isBotRunning: false, autoLoop: false, screenPhase: 'loading', botStatus: '⏳ กำลังโหลดหน้าเกม...', map: 'ไม่ทราบแมพ', charName: '', charClass: 'Traveler', coords: '--', weight: '--', zeny: null };
  }
  try {
    const ncp = window.NC && window.NC.game && window.NC.game.player;
    if (ncp && typeof ncp.coins === 'number') {
      s.zeny = ncp.coins;
      s.coins = ncp.coins;
      const freeG = (window.NC?.Bound && typeof window.NC.Bound.free === 'function') ? Math.max(0, window.NC.Bound.free(ncp, 'gold') | 0) : ncp.coins;
      s.freeGold = freeG;
      s.coinsOnHand = freeG;
      s.boundCoins = Math.max(0, ncp.coins - freeG);
    }
    const vCoins = (window.NC?.PremiumOnline && typeof window.NC.PremiumOnline.state === 'function') ? (window.NC.PremiumOnline.state()?.vault?.coins) : window.__lastKnownVaultCoins;
    if (typeof vCoins === 'number') { window.__lastKnownVaultCoins = vCoins; s.vaultCoins = vCoins; }
    const vNum = (typeof s.vaultCoins === 'number') ? Math.max(0, s.vaultCoins | 0) : 0;
    const fgNum = (typeof s.freeGold === 'number') ? s.freeGold : (typeof s.zeny === 'number' ? s.zeny : 0);
    s.totalCoins = fgNum + vNum;
    if (window.NC?.FreeTrade) {
      const prem = Boolean(window.NC.FreeTrade.premium && window.NC.FreeTrade.premium());
      const premDays = Number(window.NC?.PremiumOnline?.days?.() || 0);
      const rawTlv = Number(window.NC.FreeTrade.tradeLevel ? window.NC.FreeTrade.tradeLevel() : 31) || 31;
      const tlv = rawTlv === 45 ? 31 : rawTlv;
      const tLock = typeof window.NC.FreeTrade.lock === 'function' ? String(window.NC.FreeTrade.lock() || '') : '';
      const tBlocked = typeof window.NC.FreeTrade.blocked === 'function' ? Boolean(window.NC.FreeTrade.blocked('trade')) : false;
      s.hasPremium = prem;
      if (prem) s.premiumUntil = Date.now() + Math.max(1, premDays || 1) * 86400000;
      s.tradeLevel = tlv;
      s.tradeLockMsg = tLock;
      s.canFreeTrade = Boolean(!tLock && !tBlocked && ((Number(ncp?.lv || s.baseLv || 1) >= tlv)));
    }
    const ncCh = Number(window.NC?.OnlineChannels?.current?.() || window.NC?.Online?.snap?.channelId || 0);
    if (Number.isFinite(ncCh) && ncCh > 0) { s.channel = ncCh; s.channelText = 'CH ' + ncCh; }
    if (window.NC?.game?.mapId) s.mapId = String(window.NC.game.mapId);
    const curTotal = Number(s.totalCoins ?? s.zeny);
    if (Number.isFinite(curTotal)) {
      if (typeof window.__grossZenyGained !== 'number' || !Number.isFinite(window.__grossZenyGained)) window.__grossZenyGained = 0;
      if (typeof window.__lastGrossZenySample === 'number' && curTotal > window.__lastGrossZenySample && (curTotal - window.__lastGrossZenySample) < 50000000) {
        window.__grossZenyGained += (curTotal - window.__lastGrossZenySample);
      }
      window.__lastGrossZenySample = curTotal;
    }
    s.grossZenyGained = (typeof window.__grossZenyGained === 'number' && Number.isFinite(window.__grossZenyGained)) ? window.__grossZenyGained : null;
    s.consolidationReceiverMode = Boolean(window.__consolidationReceiverMode || window.__isConsolidating);
    s.stealthMarketBusy = Boolean(window.__stealthMarketBusy);
    s.stealthSavedBotRunning = Boolean(window.__stealthSavedBotRunning);
    s.registerQueueWaiting = Boolean(window.__pmRegisterQueueState && window.__pmRegisterQueueState.waiting);
    if (ncp && typeof s.isDead !== 'boolean') {
      s.isDead = Boolean(Number(ncp.dead || 0) > 0 || (typeof ncp.hp === 'number' && typeof ncp.maxHp === 'number' && ncp.maxHp > 0 && ncp.hp <= 0));
    }
    if (!s.charRenew) {
      if (typeof window.__getCharRenewState === 'function') s.charRenew = window.__getCharRenewState();
      else if (window.__charRenewState && typeof window.__charRenewState === 'object') s.charRenew = Object.assign({}, window.__charRenewState);
    }
    if (window.__pmForceRegisterNow) {
      s.forceRegisterNow = true;
      window.__pmForceRegisterNow = false;
    }
  } catch (_) {}
  return s;
})()`;

function queryClientState(port) {
  if (!port) return Promise.resolve(null);
  const now = Date.now();
  const cached = clientStateCacheByPort.get(port);
  if (cached && now - cached.ts < 1750) {
    return Promise.resolve(cached.state);
  }
  const lastFail = clientStateLastFailureByPort.get(port);
  if (lastFail && now - lastFail.ts < (lastFail.reason === 'ECONNREFUSED' ? 2500 : 1800)) {
    return Promise.resolve(null);
  }
  if (clientStateInFlightByPort.has(port)) {
    return clientStateInFlightByPort.get(port);
  }
  const promise = new Promise((resolve) => {
    const accSt = typeof humanCheckSolver?.getAccessState === 'function' ? humanCheckSolver.getAccessState() : null;
    const trainerUnlocked = Boolean(accSt?.secretAccess?.trainer || accSt?.secretAccess?.features?.trainer);
    const evalCode = `try { if (typeof window.__setTrainerAccessUnlocked === 'function') window.__setTrainerAccessUnlocked(${trainerUnlocked}); } catch (_) {}\n` + NIGHTCAMP_LIVE_STATE_EVAL;
    const payload = JSON.stringify({ code: evalCode });
    const req = http.request({
      hostname: '127.0.0.1',
      port: port,
      path: '/api/eval',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      },
      timeout: 9500
    }, (res) => {
      let data = "";
      res.setEncoding('utf8');
      res.on("data", chunk => data += chunk);
      res.on("end", () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed && parsed.success && parsed.result) {
            clientStateLastFailureByPort.delete(port);
            return resolve(parsed.result);
          }
        } catch (e) {}
        // Only fall back to GET /api/state if /api/eval returned 404/405 (legacy loader).
        // If /api/eval returned 500 (e.g. renderer evaluation timeout), do not double-hit the busy renderer.
        if (res.statusCode === 404 || res.statusCode === 405) {
          queryStandardState(port).then(resolve);
        } else {
          clientStateLastFailureByPort.set(port, { ts: Date.now(), reason: 'eval_error' });
          resolve(null);
        }
      });
    });
    req.on("error", (err) => {
      const code = String((err && err.code) || '');
      if (code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'EPIPE') {
        if (typeof browserMode !== 'undefined' && browserMode && typeof browserMode.evalByPort === 'function') {
          browserMode.evalByPort(port, evalCode, 8000).then(fb => {
            if (fb && fb.success && fb.result) {
              clientStateLastFailureByPort.delete(port);
              return resolve(fb.result);
            }
            clientStateLastFailureByPort.set(port, { ts: Date.now(), reason: code });
            resolve(null);
          }).catch(() => {
            clientStateLastFailureByPort.set(port, { ts: Date.now(), reason: code });
            resolve(null);
          });
          return;
        }
        clientStateLastFailureByPort.set(port, { ts: Date.now(), reason: code });
        return resolve(null);
      }
      queryStandardState(port).then(resolve);
    });
    req.on("timeout", () => {
      req.destroy();
      clientStateLastFailureByPort.set(port, { ts: Date.now(), reason: 'timeout' });
      resolve(null);
    });
    req.write(payload);
    req.end();
  }).then((state) => {
    clientStateInFlightByPort.delete(port);
    if (state) {
      clientStateLastFailureByPort.delete(port);
      const m = String(state.map || '').trim();
      if (/^(?:\d+|[-—–]+)\s*ms$/i.test(m) || /\b\d+\s*ms\b/i.test(m) || /^CH\b/i.test(m) || /▾/.test(m)) {
        state.map = state.targetMap || 'ไม่ทราบแมพ';
      }
      if (Array.isArray(state.humanCheckWrongAttempts) && state.humanCheckWrongAttempts.length > 0) {
        const list = pendingWrongAttemptsByPort.get(port) || [];
        for (const att of state.humanCheckWrongAttempts) {
          if (!att) continue;
          const sig = `${att.timestamp || 0}:${att.pickIndex ?? ''}:${att.turn ?? ''}:${att.count ?? ''}:${att.triesLeftAfter ?? ''}`;
          if (!list.some(x => x._sig === sig)) {
            list.push({ ...att, _sig: sig });
          }
        }
        pendingWrongAttemptsByPort.set(port, list.slice(-20));
      }
      clientStateCacheByPort.set(port, { ts: Date.now(), state });
    }
    return state;
  }).catch(() => {
    clientStateInFlightByPort.delete(port);
    return null;
  });
  clientStateInFlightByPort.set(port, promise);
  return promise;
}

function queryStandardState(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/api/state`, { timeout: 3500 }, (res) => {
      let data = "";
      res.setEncoding('utf8');
      res.on("data", chunk => data += chunk);
      res.on("end", () => {
        try { resolve(JSON.parse(data)); } catch (e) { resolve(null); }
      });
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => {
      req.destroy();
      resolve(null);
    });
  });
}

// Windows can reserve blocks of ports for Hyper-V / WSL / Docker (`netsh int ipv4 show excludedportrange
// protocol=tcp`) or give a port in the dynamic range (49152+) to another program. The game loader then cannot
// listen on the profile's debugPort and the Manager gets ECONNREFUSED (card stuck on "connecting"). Before
// launching, move such a profile to a free port below the dynamic range.
const reservedDebugPorts = new Set();
function canListenOn(port) {
  return new Promise((resolve) => {
    const srv = require("net").createServer();
    srv.once("error", () => resolve(false));
    srv.listen(port, "127.0.0.1", () => srv.close(() => resolve(true)));
  });
}
function portAnswers(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/`, { timeout: 1500 }, (res) => { res.resume(); resolve(true); });
    req.on("error", () => resolve(false));
    req.on("timeout", () => { req.destroy(); resolve(false); });
  });
}
// Is this profile's game window already open? runningProcesses is lost when the Manager restarts (updates)
// while the detached game windows keep running, so also ask the profile's port (loader or browser proxy).
async function clientAlreadyOpen(p) {
  if (browserMode.isOpen(p.id)) return true;
  if (runningProcesses[p.id] && isProcessAlive(runningProcesses[p.id].pid)) return true;
  return Boolean(p.debugPort) && await portAnswers(p.debugPort);
}

async function ensureUsableDebugPort(profileId) {
  const profiles = loadAllRuntimeProfiles();
  const p = profiles.find(x => x.id === profileId);
  if (!p) return null;
  const port = Number(p.debugPort) || 48876;
  if (await canListenOn(port) || await portAnswers(port)) return p;   // free, or one of our clients already answers there
  const used = new Set([...profiles.map(x => Number(x.debugPort)).filter(Boolean), ...reservedDebugPorts]);
  for (let cand = 38760; cand < 39760; cand++) {
    if (used.has(cand) || !(await canListenOn(cand))) continue;
    reservedDebugPorts.add(cand);
    const fresh = loadAllRuntimeProfiles();
    const target = fresh.find(x => x.id === profileId);
    if (!target) return p;
    target.debugPort = cand;
    saveAllRuntimeProfiles(fresh);
    console.log(`[PmheeAether Manager] 🔌 Port ${port} of "${target.name}" cannot be used on this PC (reserved by Windows or taken) -> moved to ${cand}`);
    return { ...target, movedFromPort: port };
  }
  return p;
}

// ---------- game item data for the gear set editor (GET /api/game-items) ----------
const GAME_SITE = "https://play.nightcamp.app";
const GAME_ITEMS_CACHE = path.join(__dirname, "data", "game_items_cache.json");
let gameItemsMem = null, gameItemsLoading = null;
function getUrlJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { "User-Agent": "PmheeNightcamp-Manager" }, timeout: 20000 }, res => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`HTTP ${res.statusCode}`)); }
      let d = "";
      res.setEncoding("utf8");
      res.on("data", c => d += c);
      res.on("end", () => { try { resolve(JSON.parse(d)); } catch (e) { reject(e); } });
    }).on("error", reject).on("timeout", function () { this.destroy(new Error("timeout")); });
  });
}
async function getGameItems() {
  const fresh = x => x && Array.isArray(x.cards) && x.cards[0] && Array.isArray(x.cards[0].maps) && Date.now() - (x.retryAt || x.fetchedAt + 6 * 3600 * 1000) < 0;
  if (fresh(gameItemsMem)) return gameItemsMem;
  if (!gameItemsLoading) gameItemsLoading = fetchGameItems().finally(() => { gameItemsLoading = null; });
  return gameItemsLoading;
}
async function fetchGameItems() {
  try {
    const [wiki, icons] = await Promise.all([getUrlJson(`${GAME_SITE}/wiki-data`), getUrlJson(`${GAME_SITE}/art/icons/manifest.json`).catch(() => ({}))]);
    const iconOf = id => { const p = icons && icons.items && icons.items[id]; return p ? `${GAME_SITE}/art/icons/${p}` : null; };
    const monsterById = new Map((wiki.monsters || []).map(m => [Number(m.id), m]));
    const items = (wiki.items || []).filter(i => i.type === "Equipment" && i.equipmentType && i.equipmentType !== "Ammo" && !/^Costume/.test(i.equipmentType))
      .map(i => ({
        id: i.id, name: i.name, slotType: i.equipmentType, weaponType: i.weaponType, level: i.equipLevelMin || 0,
        rarity: i.rarity, refineable: !!i.refineable, slots: i.slots || 0, weaponLevel: i.weaponLevel || 0, accSlot: i.accSlot || null,
        jobs: i.jobs || [], attributes: (i.attributes || []).slice(0, 4).map(a => ({ type: a.type, value: a.value, perRefine: a.perRefine || 0 })),
        specials: (i.specials || []).slice(0, 2), soldBy: (i.soldBy || []).map(x => x.shop).slice(0, 1), icon: iconOf(i.id)
      }));
    const classes = (wiki.classes || []).map(c => ({ id: c.id, name: c.name, tier: c.tier }));
    const cards = (wiki.items || []).filter(i => i.type === "Card").map(i => {
      const monsters = [];
      const mapAcc = new Map();
      for (const db of (i.droppedBy || [])) {
        const m = monsterById.get(Number(db.monsterId));
        if (!m) continue;
        const mMaps = new Map();
        for (const sp of (m.spawns || [])) {
          if (!sp || !sp.map) continue;
          const key = String(sp.map).trim();
          const prev = mMaps.get(key) || { map: key, mapId: sp.mapId || '', count: 0 };
          prev.count += (Number(sp.count) || 0);
          mMaps.set(key, prev);
          const gPrev = mapAcc.get(key) || {
            map: key,
            mapId: sp.mapId || '',
            count: 0,
            monsterName: m.name,
            monsterLevel: m.level || 1,
            boss: !!m.boss
          };
          gPrev.count += (Number(sp.count) || 0);
          mapAcc.set(key, gPrev);
        }
        monsters.push({
          id: m.id,
          name: m.name,
          level: m.level || 1,
          boss: !!m.boss,
          element: m.element || null,
          race: m.race || null,
          chance: db.chance || 0.0001,
          maps: Array.from(mMaps.values()).sort((a, b) => b.count - a.count)
        });
      }
      return {
        id: i.id,
        name: i.name,
        rarity: i.rarity,
        cardSlotTypes: i.cardSlotTypes || [],
        attributes: (i.attributes || []).slice(0, 6).map(a => ({ type: a.type, value: a.value, perRefine: a.perRefine || 0, mode: a.mode || null })),
        specials: (i.specials || []).slice(0, 4),
        album: (i.album || []).slice(0, 4),
        monsters,
        maps: Array.from(mapAcc.values()).sort((a, b) => b.count - a.count),
        icon: iconOf(i.id)
      };
    });
    gameItemsMem = { fetchedAt: Date.now(), items, classes, cards };
    try { fs.mkdirSync(path.dirname(GAME_ITEMS_CACHE), { recursive: true }); fs.writeFileSync(GAME_ITEMS_CACHE, JSON.stringify(gameItemsMem)); } catch (e) {}
    return gameItemsMem;
  } catch (e) {
    if (!gameItemsMem) { try { gameItemsMem = JSON.parse(fs.readFileSync(GAME_ITEMS_CACHE, "utf8")); } catch (e2) {} }
    if (gameItemsMem) { gameItemsMem.retryAt = Date.now() + 30 * 60 * 1000; return gameItemsMem; }
    throw new Error("โหลดรายการไอเทมจากเว็บเกมไม่สำเร็จ: " + e.message);
  }
}

function evalProfilePortOnce(port, code, timeoutMs = 8000) {
  return new Promise((resolve) => {
    if (!port) return resolve({ success: false, error: 'No debug port' });
    const payload = JSON.stringify({ code, timeoutMs });
    const req = http.request({
      hostname: '127.0.0.1',
      port: port,
      path: '/api/eval',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      },
      timeout: timeoutMs
    }, (res) => {
      let d = '';
      res.setEncoding('utf8');
      res.on('data', chunk => d += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(d)); } catch(e) { resolve({ success: true, result: d }); }
      });
    });
    req.on('error', err => resolve({ success: false, error: err.message }));
    req.on('timeout', () => {
      req.destroy();
      resolve({ success: false, error: 'Timeout' });
    });
    req.write(payload);
    req.end();
  });
}

async function evalProfilePort(port, code, timeoutMs = 8000) {
  const first = await evalProfilePortOnce(port, code, timeoutMs);
  if (first && first.success !== false) return first;
  const errMsg = String((first && first.error) || '');
  const isProbe = typeof code === 'string' && code.includes('__getClientLiveState') && code.includes('grossZenyGained');
  if (/ECONNREFUSED|ECONNRESET|socket hang up|EPIPE/i.test(errMsg) && typeof browserMode !== 'undefined' && browserMode && typeof browserMode.evalByPort === 'function') {
    const direct = await browserMode.evalByPort(port, code, timeoutMs).catch(() => null);
    if (direct && direct.success !== false) return direct;
  }
  if (!isProbe && /timeout cooldown|queue timeout|queue busy|ECONNRESET|socket hang up/i.test(errMsg)) {
    await new Promise(r => setTimeout(r, 1200));
    return evalProfilePortOnce(port, code, timeoutMs);
  }
  return first;
}

const profileClientActionQueues = new Map();
function enqueueProfileClientAction(profileId, taskFn) {
  const key = String(profileId || '');
  const prev = profileClientActionQueues.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => taskFn());
  profileClientActionQueues.set(key, next.finally(() => {
    if (profileClientActionQueues.get(key) === next) {
      profileClientActionQueues.delete(key);
    }
  }));
  return next;
}

function buildClientActionEvalCode(payload) {
  if (!payload || typeof payload !== 'object') return '';
  if (payload.type === 'set-farm-map') {
    return `(() => {
      const map = ${JSON.stringify(payload.map)};
      if (typeof window.clearSafeMap === 'function') window.clearSafeMap('เลือกแมพจาก Manager');
      window.__overrideFarmMap = '';
      try {
        localStorage.removeItem('pelican_override_farm_map');
        localStorage.removeItem('pelican_job_return_map');
        localStorage.removeItem('pelican_gohome_keep_farm');
      } catch(e){}
      window.__targetFarmMap = map;
      try { localStorage.setItem('pelican_farm_map', map); } catch(e){}
      const mapSelect = document.getElementById('p-target-map-select');
      if (mapSelect) mapSelect.value = map;
      if (typeof window.rememberFarmMap === 'function') window.rememberFarmMap(map);
      if (typeof window.setPlanManualMap === 'function') window.setPlanManualMap(map);
      if (typeof window.setTargetFarmMap === 'function') window.setTargetFarmMap(map);
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true };
    })()`;
  } else if (payload.type === 'toggle-auto-loop') {
    return `(() => {
      const en = ${Boolean(payload.enabled)};
      window.__autoLoopEnabled = en;
      try { localStorage.setItem('pelican_auto_loop', String(en)); } catch(e){}
      const loopCb = document.getElementById('p-auto-loop');
      if (loopCb) loopCb.checked = en;
      if (typeof updateMasterBotUI === 'function') updateMasterBotUI();
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true, autoLoopEnabled: en };
    })()`;
  } else if (payload.type === 'toggle-plan-script') {
    return `(() => {
      const en = ${Boolean(payload.enabled)};
      window.__planScriptEnabled = en;
      try {
        localStorage.setItem('pelican_plan_script_enabled', String(en));
        localStorage.setItem('pelican_plan_user_disabled', String(!en));
      } catch(e){}
      const planCb = document.getElementById('p-plan-script-enabled');
      if (planCb) planCb.checked = en;
      if (en) {
        if (typeof window.applyPelicanSettings === 'function') window.applyPelicanSettings();
        if (typeof window.autoConfigureCombat === 'function') window.autoConfigureCombat();
      } else {
        try {
          localStorage.removeItem('pelican_gear_trip');
          if (window.__targetFarmMap && !/เมืองหลวง|โซลเฮเวน|ตลาดคาราวาน/.test(window.__targetFarmMap)) {
            localStorage.removeItem('pelican_job_return_map');
          }
        } catch(e){}
        if (typeof window.cleanupPlanTransientState === 'function') window.cleanupPlanTransientState('ปิด Plan Script จาก Manager');
      }
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true, planScriptEnabled: en };
    })()`;
  } else if (payload.type === 'update-travel') {
    return `(() => {
      if (!window.__travelConfig) {
        try { window.__travelConfig = JSON.parse(localStorage.getItem('pelican_travel_cfg') || '{}') || {}; } catch (_) { window.__travelConfig = {}; }
      }
      const minZ = Math.max(0, parseInt(${JSON.stringify(payload.minZenyForWarp)}, 10) || 0);
      window.__travelConfig.minZenyForWarp = minZ;
      try { localStorage.setItem('pelican_travel_cfg', JSON.stringify(window.__travelConfig)); } catch(e){}
      if (typeof window.saveTravelConfig === 'function') window.saveTravelConfig();
      const inp = document.getElementById('p-warp-min-zeny');
      if (inp) inp.value = String(minZ);
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true, minZenyForWarp: minZ };
    })()`;
  } else if (payload.type === 'toggle-unexpected-town-guard') {
    return `(() => {
      const en = ${Boolean(payload.enabled)};
      window.__unexpectedTownGuardEnabled = en;
      try { localStorage.setItem('pelican_unexpected_town_guard', String(en)); } catch(e){}
      const cb = document.getElementById('p-unexpected-town-guard');
      if (cb) cb.checked = en;
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true, enabled: en };
    })()`;
  } else if (payload.type === 'skip-unexpected-wait') {
    return `(() => {
      if (typeof window.skipUnexpectedTownWait === 'function') window.skipUnexpectedTownWait();
      return { success: true };
    })()`;
  } else if (payload.type === 'update-humanize') {
    return `(() => {
      if (!window.__humanizeConfig) {
        try { window.__humanizeConfig = JSON.parse(localStorage.getItem('pelican_humanize_cfg') || localStorage.getItem('pelican_humanize_config') || '{}') || {}; } catch (_) { window.__humanizeConfig = {}; }
      }
      const patch = ${JSON.stringify(payload.config || {})};
      Object.assign(window.__humanizeConfig, patch);
      if (patch.chance !== undefined) window.__humanizeConfig.chancePercent = Number(patch.chance);
      if (patch.chancePercent !== undefined) window.__humanizeConfig.chance = Number(patch.chancePercent);
      if (patch.buyBlacksmith !== undefined) window.__humanizeConfig.visitBlacksmith = !!patch.buyBlacksmith;
      if (patch.visitBlacksmith !== undefined) window.__humanizeConfig.buyBlacksmith = !!patch.visitBlacksmith;
      if (patch.buySundries !== undefined) window.__humanizeConfig.visitSundries = !!patch.buySundries;
      if (patch.visitSundries !== undefined) window.__humanizeConfig.buySundries = !!patch.visitSundries;
      if (patch.storeDeposit !== undefined) window.__humanizeConfig.openStorage = !!patch.storeDeposit;
      if (patch.openStorage !== undefined) window.__humanizeConfig.storeDeposit = !!patch.openStorage;
      try {
        localStorage.setItem('pelican_humanize_cfg', JSON.stringify(window.__humanizeConfig));
        localStorage.setItem('pelican_humanize_config', JSON.stringify(window.__humanizeConfig));
      } catch(e){}
      const c = window.__humanizeConfig;
      const setCb = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.checked = !!v; };
      if (patch.enabled !== undefined) setCb('p-humanize-enabled', c.enabled);
      if (patch.buyBlacksmith !== undefined || patch.visitBlacksmith !== undefined) setCb('p-humanize-blacksmith', c.buyBlacksmith ?? c.visitBlacksmith);
      if (patch.buySundries !== undefined || patch.visitSundries !== undefined) setCb('p-humanize-sundries', c.buySundries ?? c.visitSundries);
      if (patch.randomWalk !== undefined) setCb('p-humanize-walk', c.randomWalk);
      if (patch.storeDeposit !== undefined || patch.openStorage !== undefined) setCb('p-humanize-storage', c.storeDeposit ?? c.openStorage);
      const chEl = document.getElementById('p-humanize-chance');
      if (chEl && (patch.chance !== undefined || patch.chancePercent !== undefined)) chEl.value = String(c.chance ?? c.chancePercent);
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true };
    })()`;
  } else if (payload.type === 'test-humanize') {
    return `(() => {
      window.__isManualTestingHumanize = true;
      if (typeof window.runHumanizeRoutine === 'function') window.runHumanizeRoutine(() => {});
      return { success: true };
    })()`;
  } else if (payload.type === 'toggle-ultra-low-spec') {
    return `(() => {
      const en = ${Boolean(payload.enabled)};
      window.__ultraLowSpecEnabled = en;
      try { localStorage.setItem('pelican_ultra_low_spec', en ? 'true' : 'false'); } catch(e){}
      if (typeof window.setUltraLowSpecMode === 'function') window.setUltraLowSpecMode(en);
      const cb = document.getElementById('p-ultra-low-spec');
      if (cb) cb.checked = en;
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true, ultraLowSpecEnabled: en };
    })()`;
  } else if (payload.type === 'update-auto-config') {
    return `(() => {
      const cfg = ${JSON.stringify(payload.config || {})};
      if (cfg.autoConfigCharEnabled !== undefined) {
        window.__autoConfigCharEnabled = !!cfg.autoConfigCharEnabled;
        try { localStorage.setItem('pelican_auto_config_char_enabled', String(!!cfg.autoConfigCharEnabled)); } catch(e){}
        const el = document.getElementById('p-auto-config-char');
        if (el) el.checked = !!cfg.autoConfigCharEnabled;
        if (cfg.autoConfigCharEnabled && typeof window.autoConfigureCombat === 'function') window.autoConfigureCombat(true);
      }
      if (cfg.autoMuteDisplayEnabled !== undefined) {
        window.__autoMuteDisplayEnabled = !!cfg.autoMuteDisplayEnabled;
        try { localStorage.setItem('pelican_auto_mute_display_enabled', String(!!cfg.autoMuteDisplayEnabled)); } catch(e){}
        const el = document.getElementById('p-auto-mute-display');
        if (el) el.checked = !!cfg.autoMuteDisplayEnabled;
        if (cfg.autoMuteDisplayEnabled && typeof window.applyPelicanSettings === 'function') window.applyPelicanSettings(true);
      }
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true };
    })()`;
  } else if (payload.type === 'apply-autoconfig-now') {
    return `(async () => {
      if (typeof window.applyPelicanSettings === 'function') window.applyPelicanSettings(true);
      let ok = false;
      if (typeof window.autoConfigureCombat === 'function') ok = await window.autoConfigureCombat(true);
      return { success: true, applied: ok };
    })()`;
  } else if (payload.type === 'update-ingame-auto-config') {
    const patch = payload.config || {};
    return `(() => {
      const patch = ${JSON.stringify(patch)};
      if (!window.__inGameAutoCombatConfig || typeof window.__inGameAutoCombatConfig !== 'object') {
        try {
          window.__inGameAutoCombatConfig = JSON.parse(localStorage.getItem('pelican_ingame_auto_cfg') || '{}') || {};
        } catch (e) {
          window.__inGameAutoCombatConfig = {};
        }
      }
      const defaultOrder = ['self', 'party', 'players', 'free', 'others'];
      const normOrder = (arr) => {
        const valid = new Set(defaultOrder);
        const out = [];
        if (Array.isArray(arr)) {
          for (const k of arr) {
            const key = String(k || '').trim();
            if (valid.has(key) && !out.includes(key)) out.push(key);
          }
        }
        for (const k of defaultOrder) {
          if (!out.includes(k)) out.push(k);
        }
        return out;
      };
      if (patch && typeof patch === 'object') {
        if (patch.basicAttack !== undefined) window.__inGameAutoCombatConfig.basicAttack = !!patch.basicAttack;
        if (patch.targetOrder !== undefined) window.__inGameAutoCombatConfig.targetOrder = normOrder(patch.targetOrder);
        if (patch.buffParty !== undefined) window.__inGameAutoCombatConfig.buffParty = !!patch.buffParty;
        if (patch.acceptParty !== undefined) window.__inGameAutoCombatConfig.acceptParty = !!patch.acceptParty;
        if (patch.joinOthers !== undefined) window.__inGameAutoCombatConfig.joinOthers = !!patch.joinOthers;
        if (patch.autoQuiver !== undefined) window.__inGameAutoCombatConfig.autoQuiver = !!patch.autoQuiver;
        if (patch.autoRevive !== undefined) window.__inGameAutoCombatConfig.autoRevive = !!patch.autoRevive;
        if (patch.autoReviveMax !== undefined) window.__inGameAutoCombatConfig.autoReviveMax = Math.max(1, Math.min(99, Math.round(Number(patch.autoReviveMax) || 10)));
        if (patch.pickupLoot !== undefined) window.__inGameAutoCombatConfig.pickupLoot = !!patch.pickupLoot;
        if (patch.lootWhen === 'clear' || patch.lootWhen === 'first') {
          const hasPet = (typeof window.hasCharacterPet === 'function') ? window.hasCharacterPet() : false;
          window.__inGameAutoCombatConfig.lootWhen = (patch.lootWhen === 'clear' && hasPet) ? 'clear' : 'first';
        }
        if (patch.flyWing !== undefined) window.__inGameAutoCombatConfig.flyWing = !!patch.flyWing;
      }
      try { localStorage.setItem('pelican_ingame_auto_cfg', JSON.stringify(window.__inGameAutoCombatConfig)); } catch (e) {}
      if (typeof window.applyInGameAutoCombatSettings === 'function') {
        return window.applyInGameAutoCombatSettings(patch, true);
      }
      const room = (typeof window.getColyseusRoom === 'function') ? window.getColyseusRoom() : (window.__colyseusRoom || window.__gameRoom || null);
      const charData = (typeof window.getLiveCharacterData === 'function') ? window.getLiveCharacterData() : (window.__latestCharacterData || null);
      const currentConfig = (charData && charData.auto && charData.auto.config) ? charData.auto.config : {};
      const nextConfig = Object.assign({}, currentConfig, window.__inGameAutoCombatConfig);
      let sent = false;
      if (room && typeof room.send === 'function') {
        try {
          room.send('auto_set', { config: nextConfig });
          sent = true;
        } catch (e) {}
      }
      if (charData && charData.auto) {
        charData.auto.config = Object.assign({}, charData.auto.config || {}, nextConfig);
      }
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true, sent, config: window.__inGameAutoCombatConfig };
    })()`;
  } else if (payload.type === 'walk-to-map') {
    return `(() => {
      const select = document.getElementById('p-target-map-select');
      const targetMap = (select ? select.value : '') || window.__targetFarmMap;
      if (typeof window.walkToTargetMap === 'function') window.walkToTargetMap(targetMap, true);
      else if (typeof window.startWalkToTargetMap === 'function') window.startWalkToTargetMap();
      return { success: true };
    })()`;
  } else if (payload.type === 'open-world-map') {
    return `(() => {
      if (typeof window.openWorldMap === 'function') window.openWorldMap();
      else if (typeof window.toggleWorldMapModal === 'function') window.toggleWorldMapModal();
      return { success: true };
    })()`;
  } else if (payload.type === 'update-archer') {
    const cfg = payload.config || {};
    return `(() => {
      if (!window.__archerConfig) {
        try { window.__archerConfig = JSON.parse(localStorage.getItem('pelican_archer_cfg') || '{}') || {}; } catch (_) { window.__archerConfig = {}; }
      }
      const patch = ${JSON.stringify(cfg)};
      Object.assign(window.__archerConfig, patch);
      try { localStorage.setItem('pelican_archer_cfg', JSON.stringify(window.__archerConfig)); } catch(e){}
      const reqEl = document.getElementById('p-archer-req');
      if (reqEl && patch.requireArrow !== undefined) reqEl.checked = !!window.__archerConfig.requireArrow;
      const smartEl = document.getElementById('p-archer-smart');
      if (smartEl && patch.smartArrow !== undefined) smartEl.checked = !!window.__archerConfig.smartArrow;
      const autoEqEl = document.getElementById('p-archer-auto-equip');
      if (autoEqEl && patch.autoEquipArrow !== undefined) autoEqEl.checked = !!window.__archerConfig.autoEquipArrow;
      const typeEl = document.getElementById('p-archer-type');
      if (typeEl && patch.arrowType !== undefined) typeEl.value = String(window.__archerConfig.arrowType);
      const qtyEl = document.getElementById('p-archer-qty');
      if (qtyEl && patch.arrowBuyQty !== undefined) qtyEl.value = String(window.__archerConfig.arrowBuyQty);
      const threshEl = document.getElementById('p-archer-threshold');
      if (threshEl && patch.ammoThreshold !== undefined) threshEl.value = String(window.__archerConfig.ammoThreshold);
      const bwingEl = document.getElementById('p-archer-bwing');
      if (bwingEl && patch.useBwing !== undefined) bwingEl.checked = !!window.__archerConfig.useBwing;
      const bwingQtyEl = document.getElementById('p-archer-bwing-qty');
      if (bwingQtyEl && patch.bwingBuyQty !== undefined) bwingQtyEl.value = String(window.__archerConfig.bwingBuyQty);
      if (window.__archerConfig.smartArrow && typeof window.syncSmartArrowForTargetMap === 'function') {
        try { window.syncSmartArrowForTargetMap(); } catch (e) {}
      }
      if (typeof updateMasterBotUI === 'function') updateMasterBotUI();
      if (typeof updateAmmoHUD === 'function') updateAmmoHUD();
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true };
    })()`;
  } else if (payload.type === 'sync-ammo') {
    return `(() => {
      if (typeof window.syncAmmoFromDOM === 'function') window.syncAmmoFromDOM();
      if (typeof window.updateAmmoHUD === 'function') window.updateAmmoHUD();
      return { ammo: window.__currentAmmo };
    })()`;
  } else if (payload.type === 'zero-ammo') {
    return `(() => {
      window.__currentAmmo = 0;
      try { localStorage.setItem('pelican_current_ammo', '0'); } catch(e){}
      if (typeof window.updateAmmoHUD === 'function') window.updateAmmoHUD();
      return { ammo: 0 };
    })()`;
  } else if (payload.type === 'update-buff-potions') {
    const cfg = payload.config || {};
    return `(() => {
      if (!window.__buffPotionConfig) {
        try { window.__buffPotionConfig = JSON.parse(localStorage.getItem('pelican_buff_potions_cfg') || '{}') || {}; } catch (_) { window.__buffPotionConfig = {}; }
      }
      const patch = ${JSON.stringify(cfg)};
      for (const k of Object.keys(patch)) {
        if (patch[k] && typeof patch[k] === 'object') {
          window.__buffPotionConfig[k] = Object.assign({}, window.__buffPotionConfig[k] || {}, patch[k]);
          const pCfg = window.__buffPotionConfig[k];
          const enEl = document.getElementById('p-potion-enable-' + k);
          if (enEl && pCfg.enabled !== undefined) enEl.checked = !!pCfg.enabled;
          const qtyEl = document.getElementById('p-potion-qty-' + k);
          if (qtyEl && pCfg.targetQty !== undefined) qtyEl.value = String(pCfg.targetQty);
        }
      }
      try { localStorage.setItem('pelican_buff_potions_cfg', JSON.stringify(window.__buffPotionConfig)); } catch(e){}
      if (typeof window.saveBuffPotionConfig === 'function') window.saveBuffPotionConfig();
      if (typeof window.syncBuffPotionsToGame === 'function') window.syncBuffPotionsToGame();
      if (typeof window.updatePotionHUD === 'function') window.updatePotionHUD();
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true };
    })()`;
  } else if (payload.type === 'sync-buff-potions') {
    return `(() => {
      if (typeof window.syncBuffPotionsToGame === 'function') window.syncBuffPotionsToGame(true);
      return { success: true };
    })()`;
  } else if (payload.type === 'buy-buff-potions') {
    return `(() => {
      if (typeof window.manualRestockBuffPotions === 'function') window.manualRestockBuffPotions();
      return { success: true };
    })()`;
  } else if (payload.type === 'update-sell') {
    const cfg = payload.config || {};
    return `(() => {
      if (!window.__sellConfig || typeof window.__sellConfig.weaponRarity !== 'string') {
        try {
          const s = JSON.parse(localStorage.getItem('pelican_sell_cfg') || localStorage.getItem('pelican_sell_cfg_backup') || '{}') || {};
          window.__sellConfig = Object.assign({}, s, window.__sellConfig || {});
        } catch (_) {
          if (!window.__sellConfig) window.__sellConfig = {};
        }
      }
      const patch = ${JSON.stringify(cfg)};
      const sfPatch = (patch.statsFilterPatch && typeof patch.statsFilterPatch === 'object') ? patch.statsFilterPatch : null;
      if (sfPatch) {
        if (!window.__sellConfig.statsFilter || typeof window.__sellConfig.statsFilter !== 'object') {
          window.__sellConfig.statsFilter = {};
        }
        Object.assign(window.__sellConfig.statsFilter, sfPatch);
        delete patch.statsFilterPatch;
      }
      Object.assign(window.__sellConfig, patch);
      if (patch.weaponRarity !== undefined) {
        window.__sellConfig.sellWeapons = window.__sellConfig.weaponRarity !== 'none';
      }
      if (patch.armorRarity !== undefined) {
        window.__sellConfig.sellArmors = window.__sellConfig.armorRarity !== 'none';
      }
      window.__sellConfig.__userSavedAt = Date.now();
      try {
        const raw = JSON.stringify(window.__sellConfig);
        localStorage.setItem('pelican_sell_cfg', raw);
        if (typeof window.__sellConfig.weaponRarity === 'string') {
          localStorage.setItem('pelican_sell_cfg_backup', raw);
        }
      } catch(e){}
      if (typeof window.refreshStoreHud === 'function') window.refreshStoreHud();
      const trashEl = document.getElementById('p-sell-enabled') || document.getElementById('p-sell-trash');
      if (trashEl && patch.enabled !== undefined) trashEl.checked = !!window.__sellConfig.enabled;
      const wChkEl = document.getElementById('p-weight-check-enabled');
      if (wChkEl && patch.weightCheckEnabled !== undefined) wChkEl.checked = !!window.__sellConfig.weightCheckEnabled;
      const weightEl = document.getElementById('p-weight-threshold') || document.getElementById('p-sell-weight');
      if (weightEl && patch.weightThreshold !== undefined) weightEl.value = String(window.__sellConfig.weightThreshold);
      const weapEl = document.getElementById('p-sell-rarity-weap') || document.getElementById('p-sell-weap');
      if (weapEl && patch.weaponRarity !== undefined) weapEl.value = String(window.__sellConfig.weaponRarity);
      const armorEl = document.getElementById('p-sell-rarity-armor') || document.getElementById('p-sell-armor');
      if (armorEl && patch.armorRarity !== undefined) armorEl.value = String(window.__sellConfig.armorRarity);
      const accEl = document.getElementById('p-sell-rarity-acc');
      if (accEl && patch.accRarity !== undefined) accEl.value = String(window.__sellConfig.accRarity);
      const matEl = document.getElementById('p-sell-rarity-mat');
      if (matEl && (patch.sellMaterials !== undefined || patch.materialMode !== undefined)) {
        matEl.value = !window.__sellConfig.sellMaterials ? 'none' : (window.__sellConfig.materialMode === 'common' ? 'common' : 'all');
      }
      const oreEl = document.getElementById('p-sell-refine-ores');
      if (oreEl && patch.sellRefineOres !== undefined) {
        oreEl.value = window.__sellConfig.sellRefineOres ? 'unlisted' : 'keep';
      }
      const consEl = document.getElementById('p-sell-consumables');
      if (consEl && patch.sellConsumables !== undefined) {
        consEl.value = window.__sellConfig.sellConsumables ? 'unlisted' : 'keep';
      }
      const refEl = document.getElementById('p-sell-keep-refined');
      if (refEl && patch.keepRefined !== undefined) refEl.checked = !!window.__sellConfig.keepRefined;
      const specEl = document.getElementById('p-sell-keep-special');
      if (specEl && patch.keepSpecial !== undefined) specEl.checked = !!window.__sellConfig.keepSpecial;
      const sockEl = document.getElementById('p-sell-keep-sockets');
      if (sockEl && patch.keepSockets !== undefined) sockEl.checked = !!window.__sellConfig.keepSockets;
      [
        ['p-store-enabled', 'storeEnabled'],
        ['p-store-weapon', 'storeWeapon'],
        ['p-store-armor', 'storeArmor'],
        ['p-store-acc', 'storeAcc'],
        ['p-store-refine', 'storeRefine'],
        ['p-store-skip-locked', 'storeSkipLocked'],
        ['p-store-refined', 'storeRefined'],
        ['p-store-special', 'storeSpecial'],
        ['p-store-sockets', 'storeSockets'],
        ['p-store-cards', 'storeCards'],
        ['p-store-whitelist', 'storeWhitelist']
      ].forEach(([elId, key]) => {
        if (patch[key] !== undefined) {
          const el = document.getElementById(elId);
          if (el) el.checked = !!window.__sellConfig[key];
        }
      });
      const wlEl = document.getElementById('p-sell-whitelist');
      if (wlEl && patch.whitelist !== undefined) wlEl.value = String(window.__sellConfig.whitelist);
      const fsEl = document.getElementById('p-sell-force-list');
      if (fsEl && patch.forceSellList !== undefined) fsEl.value = String(window.__sellConfig.forceSellList || '');
      if (sfPatch) {
        const sf = window.__sellConfig.statsFilter || {};
        const setSfCb = (id, v) => { const el = document.getElementById(id); if (el && v !== undefined) el.checked = !!v; };
        if (sfPatch.enabled !== undefined) setSfCb('p-statfilter-toggle', sf.enabled);
        if (sfPatch.filterWeapons !== undefined) setSfCb('p-statfilter-weap', sf.filterWeapons);
        if (sfPatch.filterArmors !== undefined) setSfCb('p-statfilter-armor', sf.filterArmors);
        if (sfPatch.filterAccessories !== undefined) setSfCb('p-statfilter-acc', sf.filterAccessories);
        if (sfPatch.protectGems !== undefined) setSfCb('p-statfilter-protect-gems', sf.protectGems);
        if (sfPatch.minOptions !== undefined) {
          const minEl = document.getElementById('p-statfilter-min-opts');
          if (minEl) minEl.value = String(sf.minOptions || 2);
        }
      }
      if (typeof window.renderSellStatsFilterUI === 'function') window.renderSellStatsFilterUI();
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true };
    })()`;
  } else if (payload.type === 'sort-inventory') {
    return `if (typeof window.refreshInventoryAndWeight === 'function') window.refreshInventoryAndWeight(null, true);`;
  } else if (payload.type === 'test-sell') {
    return `if (typeof window.testSellTrash === 'function') window.testSellTrash(); else if (typeof window.executeSellTrashAtNpc === 'function') window.executeSellTrashAtNpc(true);`;
  } else if (payload.type === 'update-auth') {
    const cfg = payload.config || {};
    return `(() => {
      if (!window.__authConfig) {
        try { window.__authConfig = JSON.parse(localStorage.getItem('pelican_auth_cfg') || '{}') || {}; } catch (_) { window.__authConfig = {}; }
      }
      const patch = ${JSON.stringify(cfg)};
      if (patch.enabled === true) {
        window.__ncAllowEnableAutoLogin = true;
        window.__ncUserDisabledAutoLogin = false;
        window.__ncQueueCancelledOnDisable = false;
      } else if (patch.enabled === false) {
        window.__ncUserDisabledAutoLogin = true;
        window.__ncQueueCancelledOnDisable = true;
      }
      try {
        Object.assign(window.__authConfig, patch);
        if (patch.enabled === false) {
          window.__authConfig.userDisabledAutoLogin = true;
        } else if (patch.enabled === true) {
          window.__authConfig.userDisabledAutoLogin = false;
        }
      } finally {
        window.__ncAllowEnableAutoLogin = false;
      }
      if (patch.username !== undefined || patch.password !== undefined) {
        window.__authConfig.userEditedAt = Date.now();
        window.__authConfig.generatedUser = false;
        window.__authConfig.register = false;
        delete window.__authConfig.registerError;
      }
      if (patch.enabled !== undefined) {
        window.__authConfig.userToggledAt = Date.now();
        try { localStorage.setItem('pelican_autologin_user_lock', JSON.stringify({ enabled: !!window.__authConfig.enabled, ts: window.__authConfig.userToggledAt })); } catch(e){}
      }
      if (patch.charName !== undefined) {
        window.__authConfig.charEditedAt = 0;
      }
      try { localStorage.setItem('pelican_auth_cfg', JSON.stringify(window.__authConfig)); } catch(e){}
      const authEn = document.getElementById('p-auth-enabled');
      if (authEn && patch.enabled !== undefined) authEn.checked = !!window.__authConfig.enabled;
      const authUs = document.getElementById('p-auth-user');
      if (authUs && patch.username !== undefined) authUs.value = String(window.__authConfig.username);
      const authPs = document.getElementById('p-auth-pass');
      if (authPs && patch.password !== undefined) authPs.value = String(window.__authConfig.password);
      const authCh = document.getElementById('p-auth-char');
      if (authCh && patch.charName !== undefined) authCh.value = String(window.__authConfig.charName || '');
      const authSrv = document.getElementById('p-auth-server');
      if (authSrv && patch.serverName !== undefined) authSrv.value = String(window.__authConfig.serverName || '');
      const authRes = document.getElementById('p-auth-resume');
      if (authRes && patch.autoResumeBot !== undefined) authRes.checked = !!window.__authConfig.autoResumeBot;
      window.__ncLastFailedAuthKey = '';
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      if (patch.charName !== undefined && typeof window.ensureConfiguredCharacterActive === 'function') {
        window.ensureConfiguredCharacterActive(true);
      }
      if (patch.triggerNow === true && typeof window.executeAutoLogin === 'function') {
        setTimeout(() => { window.executeAutoLogin(true).catch(() => {}); }, 100);
      }
      return { success: true };
    })()`;
  } else if (payload.type === 'update-autosell') {
    return `(() => {
      let storedCfg = null;
      try {
        const pid = window.__pmProfileId;
        const raw = (pid && localStorage.getItem('pelican_' + pid + '__auto_market_sell_cfg')) || localStorage.getItem('pelican_auto_market_sell_cfg');
        if (raw) storedCfg = JSON.parse(raw);
      } catch (_) {}
      if (!window.__autoMarketSellConfig || typeof window.__autoMarketSellConfig !== 'object') {
        window.__autoMarketSellConfig = Object.assign({ enabled: false, rules: [] }, storedCfg || {});
      } else if ((!Array.isArray(window.__autoMarketSellConfig.rules) || window.__autoMarketSellConfig.rules.length === 0) && storedCfg && Array.isArray(storedCfg.rules) && storedCfg.rules.length > 0 && !window.__autoMarketSellConfig.__userClearedAt) {
        window.__autoMarketSellConfig.rules = storedCfg.rules;
      }
      const patch = ${JSON.stringify(payload.config || {})};
      if (Array.isArray(patch.rules) && patch.rules.length === 0 && Array.isArray(window.__autoMarketSellConfig.rules) && window.__autoMarketSellConfig.rules.length > 0 && !patch.__userClearedAt) {
        delete patch.rules;
      }
      Object.assign(window.__autoMarketSellConfig, patch);
      try { localStorage.setItem('pelican_auto_market_sell_cfg', JSON.stringify(window.__autoMarketSellConfig)); } catch(e){}
      const en = !!window.__autoMarketSellConfig.enabled;
      const t1 = document.getElementById('p-autosell-toggle');
      if (t1) t1.checked = en;
      const t2 = document.getElementById('p-autosell-toggle-hud');
      if (t2) t2.checked = en;
      const badge = document.getElementById('p-subtab-autosell-count');
      if (badge && Array.isArray(window.__autoMarketSellConfig.rules)) badge.innerText = String(window.__autoMarketSellConfig.rules.length);
      if (typeof window.renderAutoSellHudRulesHtml === 'function') {
        const hudContainer = document.getElementById('p-autosell-hud-rules-container');
        if (hudContainer) hudContainer.innerHTML = window.renderAutoSellHudRulesHtml();
      }
      if (typeof window.renderAutoSellRulesRows === 'function') {
        const tbody = document.getElementById('p-autosell-rules-tbody');
        if (tbody) tbody.innerHTML = window.renderAutoSellRulesRows();
      }
      if (typeof updateMasterBotUI === 'function') updateMasterBotUI();
      if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
      return { success: true };
    })()`;
  } else if (payload.type === 'add-autosell-rule') {
    return `if (typeof window.addAutoMarketSellRule === 'function') window.addAutoMarketSellRule(${JSON.stringify(payload.itemName || '')});`;
  } else if (payload.type === 'remove-autosell-rule') {
    return `if (typeof window.removeAutoMarketSellRule === 'function') window.removeAutoMarketSellRule(${JSON.stringify(payload.ruleId)});`;
  } else if (payload.type === 'trigger-autosell-now') {
    return `if (typeof window.runAutoMarketSellCycle === 'function') window.runAutoMarketSellCycle(true);`;
  } else if (payload.type === 'market-search') {
    return `(() => {
      const kw = ${JSON.stringify(payload.keyword || '')};
      const input = document.getElementById('p-mk-keyword');
      if (input) input.value = kw;
      if (kw && typeof window.searchMarketByKeyword === 'function') {
        window.searchMarketByKeyword(kw);
      } else if (typeof window.startMarketSearch === 'function') {
        window.startMarketSearch();
      }
      return { success: true };
    })()`;
  } else if (payload.type === 'export-config') {
    return `(typeof window.exportAllBotSettings === 'function' ? window.exportAllBotSettings() : null)`;
  } else if (payload.type === 'import-config') {
    return `(() => {
      try {
        if (typeof window.freeBotLocalStorageSpace === 'function') window.freeBotLocalStorageSpace(true);
        const s = Object.getPrototypeOf(window.localStorage);
        const len = window.localStorage.length;
        const drop = [];
        for (let i = 0; i < len; i++) {
          const k = s.key.call(window.localStorage, i);
          if (k && (k.startsWith('webgame.chat.') || k === 'pelican_item_catalog' || k === 'pelican_latest_inventory' || k === 'pelican_icon_manifest' || /__(?:icon_manifest|item_catalog|latest_inventory|packet_logs|last_weight)$/.test(k))) drop.push(k);
        }
        drop.forEach(k => s.removeItem.call(window.localStorage, k));
      } catch (e) {}
      return typeof window.importAllBotSettings === 'function' ? window.importAllBotSettings(${JSON.stringify(payload.configJson)}) : { success: false, error: 'import function not available' };
    })()`;
  } else if (payload.type === 'update-trainer') {
    return `if (typeof window.__setTrainerConfig === 'function') window.__setTrainerConfig(${JSON.stringify(payload.config || {})});`;
  } else if (payload.type === 'pull-mob-now') {
    return `if (typeof window.__triggerPullMobNow === 'function') window.__triggerPullMobNow();`;
  } else if (payload.type === 'pull-item-now') {
    return `if (typeof window.__triggerPullItemNow === 'function') window.__triggerPullItemNow();`;
  } else if (payload.type === 'eval' && payload.code) {
    return payload.code;
  }
  return '';
}

// ==========================================
// STASH-ONLY & CONSOLIDATION ITEM SETTINGS
// ==========================================
const CONSOLIDATION_ITEMS_FILE = path.join(__dirname, "data", "consolidation_items.json");
const DEFAULT_CONSOLIDATION_ITEMS_CFG = {
  storeOnlyEnabled: false,
  tradeOnConsolidate: false,
  items: ["รูนทั้งหมด"]
};

function sanitizeConsolidationItemsList(items) {
  const raw = Array.isArray(items)
    ? items
    : (typeof items === "string" ? items.split(",") : DEFAULT_CONSOLIDATION_ITEMS_CFG.items);
  const seen = new Set();
  const out = [];
  for (const x of raw) {
    const s = String(x || "").trim();
    if (!s) continue;
    const key = s.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out.length > 0 ? out : ["รูนทั้งหมด"];
}

function loadConsolidationItemSettings() {
  try {
    if (fs.existsSync(CONSOLIDATION_ITEMS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONSOLIDATION_ITEMS_FILE, "utf8") || "{}");
      return {
        storeOnlyEnabled: Boolean(parsed.storeOnlyEnabled),
        tradeOnConsolidate: Boolean(parsed.tradeOnConsolidate),
        items: sanitizeConsolidationItemsList(parsed.items)
      };
    }
  } catch (e) {}
  return { ...DEFAULT_CONSOLIDATION_ITEMS_CFG, items: [...DEFAULT_CONSOLIDATION_ITEMS_CFG.items] };
}

function saveConsolidationItemSettings(cfg = {}) {
  const cur = loadConsolidationItemSettings();
  const next = {
    storeOnlyEnabled: typeof cfg.storeOnlyEnabled === "boolean" ? cfg.storeOnlyEnabled : cur.storeOnlyEnabled,
    tradeOnConsolidate: typeof cfg.tradeOnConsolidate === "boolean" ? cfg.tradeOnConsolidate : cur.tradeOnConsolidate,
    items: cfg.items !== undefined ? sanitizeConsolidationItemsList(cfg.items) : cur.items
  };
  try {
    fs.mkdirSync(path.dirname(CONSOLIDATION_ITEMS_FILE), { recursive: true });
    fs.writeFileSync(CONSOLIDATION_ITEMS_FILE, JSON.stringify(next, null, 2), "utf8");
  } catch (e) {}
  return next;
}

// Build eval code to sync stashTradeConfig AND ensure standalone helpers exist on clients that haven't reloaded yet
function buildStashTradeSyncEvalCode(cfg) {
  const safeCfg = {
    storeOnlyEnabled: Boolean(cfg && cfg.storeOnlyEnabled),
    tradeOnConsolidate: Boolean(cfg && cfg.tradeOnConsolidate),
    items: sanitizeConsolidationItemsList(cfg && cfg.items)
  };
  return `(() => {
    const cfg = ${JSON.stringify(safeCfg)};
    window.__stashTradeConfig = cfg;
    try { localStorage.setItem('pelican_stash_trade_cfg', JSON.stringify(cfg)); } catch (e) {}

    const isRealBagInv = (o) => Boolean(
      o && typeof o === 'object' && Array.isArray(o.items) &&
      o.feeZeny === undefined &&
      (typeof o.weight === 'number' || typeof o.weightLimit === 'number')
    );

    if (typeof window.applyLiveInventoryPacket === 'function' && !window.applyLiveInventoryPacket.__storageGuarded) {
      const origApply = window.applyLiveInventoryPacket;
      const guarded = function(dec, silent) {
        if (!isRealBagInv(dec)) {
          if (dec && typeof dec === 'object' && Array.isArray(dec.items) && dec.feeZeny !== undefined) {
            window.__latestStorage = dec;
          }
          return;
        }
        return origApply.apply(this, arguments);
      };
      guarded.__storageGuarded = true;
      window.applyLiveInventoryPacket = guarded;
    }

    const readAuthoritativeBagInventory = () => {
      try {
        const root = document.querySelector('#root');
        const key = root ? Object.keys(root).find(k => k.startsWith('__reactContainer') || k.startsWith('__reactFiber')) : null;
        const fiber = (root && key) ? root[key] : null;
        let invData = null;
        let visited = 0;
        function walk(n, depth = 0) {
          if (!n || depth > 45 || invData || ++visited > 900) return;
          if (n.memoizedProps) {
            if (isRealBagInv(n.memoizedProps.inventory)) { invData = n.memoizedProps.inventory; return; }
            if (isRealBagInv(n.memoizedProps)) { invData = n.memoizedProps; return; }
          }
          if (!invData && n.memoizedState) {
            let s = n.memoizedState, steps = 0;
            while (s && ++steps < 30) {
              const ms = s.memoizedState;
              if (ms && typeof ms === 'object') {
                if (isRealBagInv(ms.inventory)) { invData = ms.inventory; break; }
                if (isRealBagInv(ms)) { invData = ms; break; }
              }
              s = s.next;
            }
          }
          if (n.child) walk(n.child, depth + 1);
          if (n.sibling) walk(n.sibling, depth + 1);
        }
        if (fiber) walk(fiber);
        if (isRealBagInv(invData)) {
          window.__latestInventory = invData;
          return invData;
        }
      } catch (e) {}
      if (isRealBagInv(window.__latestInventory)) return window.__latestInventory;
      return null;
    };
    window.__readAuthoritativeBagInventory = readAuthoritativeBagInventory;
    readAuthoritativeBagInventory();

    const KNOWN_IDS = { 'enchant rune': 90340, 'accessory enchant rune': 90341, 'rough elunium': 90204, 'elunium': 90205, 'enriched elunium': 90206, 'oridecon': 90203, 'phracon': 90201, 'emveretarcon': 90202 };
    window.matchesStashItemList = function(itemOrName, listOverride) {
      const list = Array.isArray(listOverride) ? listOverride : (window.__stashTradeConfig && Array.isArray(window.__stashTradeConfig.items) ? window.__stashTradeConfig.items : []);
      if (!list.length) return false;
      const raw = (itemOrName && typeof itemOrName === 'object') ? (itemOrName.raw || itemOrName) : null;
      const itemId = raw ? Number(raw.itemId ?? raw.id ?? itemOrName.itemId ?? itemOrName.id) : NaN;
      const rawName = typeof itemOrName === 'string'
        ? itemOrName
        : String((raw && (raw.refinedName || raw.name)) || (itemOrName && itemOrName.name) || '');
      const cleanName = rawName.replace(/\\+\\d+\\s*/g, '').replace(/\\[\\d+\\]/g, '').replace(/\\s*x\\d+$/i, '').trim().toLowerCase();
      for (const entry of list) {
        const w = String(entry || '').trim().toLowerCase();
        if (!w) continue;
        if (cleanName && (cleanName === w || rawName.trim().toLowerCase() === w)) return true;
        if (Number.isFinite(itemId) && KNOWN_IDS[w] && itemId === KNOWN_IDS[w]) return true;
      }
      return false;
    };

    window.isStashOnlyItem = function(itemOrName) {
      if (!window.__stashTradeConfig || !window.__stashTradeConfig.storeOnlyEnabled) return false;
      return window.matchesStashItemList(itemOrName);
    };

    window.hasStashOnlyItemsInBag = function() {
      if (!window.__stashTradeConfig || !window.__stashTradeConfig.storeOnlyEnabled) return false;
      const authInv = readAuthoritativeBagInventory();
      const bag = (authInv && Array.isArray(authInv.items)) ? authInv.items : ((typeof window.getBagItems === 'function') ? window.getBagItems() : []);
      return bag.some(it => it && !it.locked && !it.equipped && window.isStashOnlyItem(it.raw || it));
    };

    if (typeof window.setStashTradeConfig === 'function') {
      window.setStashTradeConfig(cfg);
    }
    // Wrap isItemOnMarketSellList & sellSingleRuleNow on older clients so stash-only items are never market-sold
    if (typeof window.isItemOnMarketSellList === 'function' && !window.isItemOnMarketSellList.__stashWrapped) {
      const origMarketCheck = window.isItemOnMarketSellList;
      const wrapped = function(itemName) {
        if (typeof window.isStashOnlyItem === 'function' && window.isStashOnlyItem(itemName)) return false;
        return origMarketCheck.apply(this, arguments);
      };
      wrapped.__stashWrapped = true;
      window.isItemOnMarketSellList = wrapped;
    }
    if (typeof window.sellSingleRuleNow === 'function' && !window.sellSingleRuleNow.__stashWrapped) {
      const origSellSingle = window.sellSingleRuleNow;
      const wrappedSingle = async function(rule) {
        if (rule && rule.itemName && typeof window.isStashOnlyItem === 'function' && window.isStashOnlyItem(rule.itemName)) {
          return { success: false, message: 'ไอเทมนี้ถูกตั้งค่าเป็น "เก็บเข้าคลังอย่างเดียว" (ห้ามขายตลาดกลาง)' };
        }
        return origSellSingle.apply(this, arguments);
      };
      wrappedSingle.__stashWrapped = true;
      window.sellSingleRuleNow = wrappedSingle;
    }
    window.getConsolidationMatchingBagItems = function(itemList) {
      const list = Array.isArray(itemList) ? itemList : (window.__stashTradeConfig && window.__stashTradeConfig.items) || [];
      const authInv = (typeof window.__readAuthoritativeBagInventory === 'function') ? window.__readAuthoritativeBagInventory() : null;
      const bag = (authInv && Array.isArray(authInv.items)) ? authInv.items : ((typeof window.getBagItems === 'function') ? window.getBagItems() : []);
      const matched = [];
      let totalQty = 0, totalWeight = 0;
      for (const it of bag) {
        if (!it || it.locked || it.equipped) continue;
        const raw = it.raw || it;
        if (raw.locked || raw.equipped) continue;
        if (!window.matchesStashItemList(raw, list)) continue;
        const qty = Math.max(1, Number(it.qty ?? raw.qty ?? 1) || 1);
        const unitW = Math.max(0, Number(raw.weight ?? it.weight ?? 1) || 1);
        matched.push({ slot: Number(it.slot ?? raw.slot), id: raw.itemId ?? raw.id ?? it.id, name: it.name || raw.name || 'Item', qty, unitWeight: unitW, totalWeight: qty * unitW });
        totalQty += qty;
        totalWeight += qty * unitW;
      }
      matched.sort((a, b) => (b.qty || 0) - (a.qty || 0));
      return { items: matched, totalQty, totalWeight };
    };
    return { success: true, config: window.__stashTradeConfig };
  })()`;
}

async function syncStashTradeConfigToPort(port, cfg = null) {
  if (!port) return { success: false, error: "No port" };
  const effectiveCfg = cfg || loadConsolidationItemSettings();
  return evalProfilePort(port, buildStashTradeSyncEvalCode(effectiveCfg), 5000);
}

async function syncStashTradeConfigToAllClients(cfg = null) {
  const effectiveCfg = cfg || loadConsolidationItemSettings();
  const profiles = loadProfiles();
  const online = profiles.filter(p => p.debugPort);
  const results = await Promise.allSettled(online.map(p => syncStashTradeConfigToPort(p.debugPort, effectiveCfg)));
  const syncedCount = results.filter(r => r.status === "fulfilled" && r.value && r.value.success && r.value.result && r.value.result.success).length;
  return { syncedCount, totalChecked: online.length };
}

// Install consolidation storage/trade helpers onto a client port (always ensures latest fixed storage/trade helpers)
async function ensureClientConsolidationItemHelpers(port, cfg = null) {
  await syncStashTradeConfigToPort(port, cfg);
  const helperCode = `(() => {
    const tradeRoom = () => (typeof window.getGameRoom === 'function') ? window.getGameRoom() : (typeof window.getColyseusRoom === 'function' ? window.getColyseusRoom() : null);
    const tradeZeny = () => Number(((typeof window.getLiveCharacterData === 'function' && window.getLiveCharacterData()) || {}).zeny);
    const sameName = (x, y) => String(x || '').trim().toLowerCase() === String(y || '').trim().toLowerCase();
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const readBagInv = () => (typeof window.__readAuthoritativeBagInventory === 'function') ? window.__readAuthoritativeBagInventory() : window.__latestInventory;

    const getPlayerPixelPos = (room) => {
      const r = room || tradeRoom();
      const me = r && r.state && r.state.players && r.state.players.get(r.sessionId);
      if (me && Number.isFinite(me.x) && Number.isFinite(me.y)) {
        return { x: Number(me.x), y: Number(me.y) };
      }
      return null;
    };

    const getRealWeightInfo = () => {
      const inv = readBagInv() || {};
      const live = (typeof window.getLiveCharacterData === 'function' && window.getLiveCharacterData()) || {};
      const weight = Number(inv.weight ?? live.weight) || 0;
      const weightLimit = Number(inv.weightLimit ?? live.weightLimit) || 2000;
      return { weight, weightLimit };
    };

    const findStorageNpc = (room) => {
      const r = room || tradeRoom();
      const alice = (typeof window.getAliceNpc === 'function') ? window.getAliceNpc() : null;
      if (alice && alice.key) return alice;
      if (r && r.state && r.state.npcs && typeof r.state.npcs.forEach === 'function') {
        let found = null;
        r.state.npcs.forEach((n, k) => {
          if (!found && n && /Alice|อลิซ|Kafra|Storage|Banker|คลัง/i.test(n.name || '')) {
            found = { key: k, name: n.name, x: Number(n.x), y: Number(n.y) };
          }
        });
        if (found) return found;
      }
      return null;
    };

    const closeStorageAndDialogs = () => {
      try {
        document.querySelectorAll('.storage-window .win-close, .npc-dialog .win-close').forEach(b => { try { b.click(); } catch (e) {} });
      } catch (e) {}
      if (typeof window.closeShopUI === 'function') { try { window.closeShopUI(); } catch (e) {} }
      if (typeof window.sendNpcClose === 'function') { try { window.sendNpcClose(); } catch (e) {} }
    };

    // Clear any poisoned refused entries for refine ores in pelican_storage_state
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.includes('storage_state')) {
          const obj = JSON.parse(localStorage.getItem(k) || '{}');
          if (obj && obj.refused && typeof obj.refused === 'object') {
            for (const id of ['90201', '90202', '90203', '90204', '90205', '90206', '90340', '90341']) {
              delete obj.refused[id];
            }
            localStorage.setItem(k, JSON.stringify(obj));
          }
        }
      }
    } catch (e) {}

    window.openStorageWindow = async function(roomOrTimeout, stopped) {
      const room = (roomOrTimeout && typeof roomOrTimeout === 'object' && typeof roomOrTimeout.send === 'function')
        ? roomOrTimeout
        : tradeRoom();
      const isStopped = (typeof stopped === 'function') ? stopped : () => false;
      if (!room) return null;

      closeStorageAndDialogs();
      await sleep(250);

      let npc = null;
      for (let i = 0; i < 15 && !isStopped(); i++) {
        npc = findStorageNpc(room);
        if (npc) break;
        await sleep(300);
      }
      if (!npc || isStopped()) return null;

      if (Number.isFinite(npc.x) && Number.isFinite(npc.y)) {
        const walkStart = Date.now();
        let lastSend = 0;
        while (Date.now() - walkStart < 18000 && !isStopped()) {
          const p = getPlayerPixelPos(room);
          const dist = p ? Math.hypot(p.x - npc.x, p.y - npc.y) : Infinity;
          if (dist <= 115) break;
          if (Date.now() - lastSend > 1800) {
            lastSend = Date.now();
            try { room.send('move_to', { x: npc.x, y: npc.y }); } catch (e) {}
          }
          await sleep(250);
        }
        await sleep(200);
      }
      if (isStopped()) return null;

      for (let attempt = 0; attempt < 3 && !isStopped(); attempt++) {
        let latestStorage = null;
        let unsub = null;
        const waitStorage = new Promise(resolve => {
          const timer = setTimeout(() => { if (typeof unsub === 'function') unsub(); resolve(null); }, 5500);
          unsub = (typeof room.onMessage === 'function')
            ? room.onMessage('storage', (msg) => {
                if (msg && Array.isArray(msg.items)) {
                  clearTimeout(timer);
                  if (typeof unsub === 'function') unsub();
                  latestStorage = msg;
                  window.__latestStorage = msg;
                  resolve(msg);
                }
              })
            : null;
        });
        try {
          document.querySelectorAll('.npc-dialog .win-close').forEach(b => { try { b.click(); } catch (e) {} });
          await sleep(150);
          try { room.send('npc_talk', { npcKey: npc.key }); } catch (e) {}
          let dlg = null;
          for (let i = 0; i < 25 && !dlg && !latestStorage && !isStopped(); i++) {
            await sleep(180);
            const d = document.querySelector('.npc-dialog, .npc-dialog-window');
            if (d && d.querySelector('.npc-options button, .npc-dialog-choices button, button')) {
              dlg = d;
              break;
            }
          }
          if (!latestStorage && dlg) {
            const optBtns = Array.from(dlg.querySelectorAll('.npc-options button, .npc-dialog-choices button'));
            const idx = optBtns.findIndex(b => {
              const t = (b.innerText || b.textContent || '').replace(/^\\s*\\d+\\s*/, '').trim();
              return /คลัง|ฝากของ|storage/i.test(t) && !/กิลด์|guild/i.test(t);
            });
            if (idx >= 0) {
              room.send('npc_option', { index: idx });
            } else {
              document.querySelectorAll('.npc-dialog .win-close').forEach(b => { try { b.click(); } catch (e) {} });
              if (typeof unsub === 'function') unsub();
              await sleep(300);
              continue;
            }
          } else if (!latestStorage) {
            if (typeof unsub === 'function') unsub();
            if (Number.isFinite(npc.x) && Number.isFinite(npc.y)) {
              try { room.send('move_to', { x: npc.x, y: npc.y }); } catch (e) {}
            }
            await sleep(500);
            continue;
          }
          const msg = await waitStorage;
          if (msg && Array.isArray(msg.items)) {
            readBagInv();
            return msg;
          }
        } finally {
          if (typeof unsub === 'function') { try { unsub(); } catch (e) {} }
        }
        await sleep(350);
      }
      return null;
    };

    window.getConsolidationMatchingBagItems = function(itemList) {
      const list = Array.isArray(itemList) ? itemList : (window.__stashTradeConfig && window.__stashTradeConfig.items) || [];
      const authInv = readBagInv();
      const bag = (authInv && Array.isArray(authInv.items))
        ? authInv.items
        : ((typeof window.getBagItems === 'function') ? window.getBagItems() : []);
      const matched = [];
      let totalQty = 0;
      let totalWeight = 0;
      for (const it of bag) {
        if (!it || it.locked || it.equipped) continue;
        const raw = it.raw || it;
        if (raw.locked || raw.equipped) continue;
        if (!window.matchesStashItemList(raw, list)) continue;
        const qty = Math.max(1, Number(it.qty ?? raw.qty ?? 1) || 1);
        const unitW = Math.max(0, Number(raw.weight ?? it.weight ?? 1) || 1);
        matched.push({
          slot: Number(it.slot ?? raw.slot),
          id: raw.itemId ?? raw.id ?? it.id,
          name: it.name || raw.name || 'Item',
          qty,
          unitWeight: unitW,
          totalWeight: qty * unitW
        });
        totalQty += qty;
        totalWeight += qty * unitW;
      }
      matched.sort((a, b) => (b.qty || 0) - (a.qty || 0));
      return { items: matched, totalQty, totalWeight };
    };

    window.runConsolidationQuickSellTrash = async function(timeoutMs = 28000, force = false) {
      try {
        const authInv = readBagInv();
        const wInfo = getRealWeightInfo();
        const live = (typeof window.getLiveCharacterData === 'function' && window.getLiveCharacterData()) || {};
        const zeny = Number(live.zeny) || 0;
        const freeWeight = Math.max(0, wInfo.weightLimit - wInfo.weight);
        const heavyRatio = wInfo.weightLimit > 0 ? (wInfo.weight / wInfo.weightLimit) : 0;
        const maxSlots = Number(authInv?.slots ?? authInv?.maxSlots) || 100;
        const usedSlots = Array.isArray(authInv?.items) ? authInv.items.filter(Boolean).length : 0;
        const freeSlots = Math.max(0, maxSlots - usedSlots);

        // Skip walking to Shopkeeper Bor if character already has plenty of free bag weight/slots and >= 40 zeny for storage fee
        if (!force && freeWeight >= 800 && heavyRatio < 0.80 && freeSlots > 4 && zeny >= 40) {
          return { success: true, skipped: true, sold: false, weight: wInfo.weight, weightLimit: wInfo.weightLimit, zeny };
        }

        if (typeof window.triggerAutoSellTrash !== 'function') return { success: false, error: 'No triggerAutoSellTrash' };
        const room = tradeRoom();
        if (room && !document.querySelector('.shop-window')) {
          let shopNpc = null;
          if (room.state && room.state.npcs && typeof room.state.npcs.forEach === 'function') {
            room.state.npcs.forEach((n, k) => {
              if (!shopNpc && n && (k === 'n2' || /Shopkeeper|Bor|ร้านค้า/i.test(n.name || ''))) {
                shopNpc = { key: k, x: Number(n.x), y: Number(n.y) };
              }
            });
          }
          if (shopNpc && Number.isFinite(shopNpc.x) && Number.isFinite(shopNpc.y)) {
            const walkStart = Date.now();
            let lastSend = 0;
            while (Date.now() - walkStart < 15000) {
              const p = getPlayerPixelPos(room);
              if (p && Math.hypot(p.x - shopNpc.x, p.y - shopNpc.y) <= 115) break;
              if (Date.now() - lastSend > 1800) {
                lastSend = Date.now();
                try { room.send('move_to', { x: shopNpc.x, y: shopNpc.y }); } catch (e) {}
              }
              await sleep(250);
            }
            await sleep(200);
            try { room.send('npc_talk', { npcKey: shopNpc.key }); } catch (e) {}
            await sleep(550);
            try { room.send('npc_option', { index: 0 }); } catch (e) {}
            for (let i = 0; i < 15 && !document.querySelector('.shop-window'); i++) {
              await sleep(200);
            }
          }
        }

        window.__isManualSelling = true;
        await new Promise((resolve) => {
          let done = false;
          const t = setTimeout(() => { if (!done) { done = true; resolve(); } }, Math.min(timeoutMs, 20000));
          try {
            window.triggerAutoSellTrash(() => {
              if (!done) { done = true; clearTimeout(t); resolve(); }
            });
          } catch (e) {
            if (!done) { done = true; clearTimeout(t); resolve(); }
          }
        });
        try {
          const cfg = window.__archerConfig || {};
          if (cfg.useBwing !== false && typeof window.sendShopBuy === 'function') {
            const bwingId = parseInt(cfg.bwingItemId) || 90311;
            const targetBwing = Math.max(1, parseInt(cfg.bwingBuyQty) || 5);
            const curBwing = typeof window.getBagItemCount === 'function' ? window.getBagItemCount(bwingId) : 0;
            const liveMid = (typeof window.getLiveCharacterData === 'function' && window.getLiveCharacterData()) || {};
            const zenyMid = Number(liveMid.zeny) || 0;
            if (curBwing < targetBwing && zenyMid >= 1500) {
              window.sendShopBuy(bwingId, targetBwing - curBwing);
              await sleep(450);
            }
          }
        } catch (e) {}
        window.__isManualSelling = false;
        closeStorageAndDialogs();
        await sleep(250);
        readBagInv();
        const liveAfter = (typeof window.getLiveCharacterData === 'function' && window.getLiveCharacterData()) || {};
        const wAfter = getRealWeightInfo();
        return { success: true, sold: true, weight: wAfter.weight, weightLimit: wAfter.weightLimit, zeny: Number(liveAfter.zeny) || 0 };
      } catch (err) {
        window.__isManualSelling = false;
        return { success: false, error: err.message };
      }
    };

    window.withdrawConsolidationItemsFromStorage = async function(itemList) {
      const list = Array.isArray(itemList) && itemList.length > 0 ? itemList : ((window.__stashTradeConfig && window.__stashTradeConfig.items) || ['Enchant Rune']);
      const room = tradeRoom();
      if (!room) return { success: false, error: 'No room connection', withdrawnQty: 0 };
      try {
        let st = await window.openStorageWindow(room, () => false);
        if (!st || !Array.isArray(st.items)) {
          const z = tradeZeny();
          const errReason = (Number.isFinite(z) && z < 40) ? 'เงินไม่พอค่าเปิดคลัง (ต้องมีอย่างน้อย 40 z)' : 'เปิดคลังไม่สำเร็จ';
          return { success: false, error: errReason, withdrawnQty: 0 };
        }
        let withdrawnQty = 0;
        const withdrawnDetails = [];
        for (let pass = 0; pass < 60; pass++) {
          const authInv = readBagInv();
          const wInfo = getRealWeightInfo();
          const safeAvailWeight = Math.max(0, wInfo.weightLimit - wInfo.weight - 20);
          if (safeAvailWeight <= 0) break;
          if (authInv && Array.isArray(authInv.items)) {
            const maxSlots = Number(authInv.slots ?? authInv.maxSlots) || 100;
            const usedSlots = authInv.items.filter(Boolean).length;
            if (maxSlots > 0 && usedSlots >= maxSlots - 1) break;
          }
          const stItems = Array.isArray(st.items) ? st.items : [];
          const candidates = stItems
            .filter(it => it && window.matchesStashItemList(it, list) && (Number(it.qty) || 0) > 0)
            .sort((a, b) => (Number(b.qty) || 0) - (Number(a.qty) || 0));
          const target = candidates[0];
          if (!target) break;
          const unitW = Math.max(0.1, Number(target.weight) || 1);
          const maxByWeight = unitW > 0 ? Math.floor(safeAvailWeight / unitW) : target.qty;
          const takeQty = Math.min(Number(target.qty) || 1, maxByWeight);
          if (takeQty <= 0) break;
          const nextPromise = new Promise(resolve => {
            let done = false;
            const unsub = room.onMessage('storage', msg => { if (done) return; done = true; if (typeof unsub === 'function') unsub(); resolve(msg); });
            setTimeout(() => { if (done) return; done = true; if (typeof unsub === 'function') unsub(); resolve(null); }, 3000);
          });
          room.send('storage_take', { slot: Number(target.slot), qty: Number(takeQty) });
          const updated = await nextPromise;
          withdrawnQty += takeQty;
          withdrawnDetails.push((target.name || 'Item') + ' x' + takeQty);
          await sleep(220);
          readBagInv();
          if (updated && Array.isArray(updated.items)) st = updated;
          else { await sleep(350); break; }
        }
        closeStorageAndDialogs();
        await sleep(300);
        readBagInv();
        const bagMatch = window.getConsolidationMatchingBagItems(list);
        const wAfter = getRealWeightInfo();
        return { success: true, withdrawnQty, withdrawnDetails, bagMatchingQty: bagMatch.totalQty, bagMatchingWeight: bagMatch.totalWeight, weight: wAfter.weight, weightLimit: wAfter.weightLimit };
      } catch (err) {
        closeStorageAndDialogs();
        return { success: false, error: err.message, withdrawnQty: 0 };
      }
    };

    window.depositConsolidationItemsToStorage = async function(itemList, returnTileCoords = null) {
      const list = Array.isArray(itemList) && itemList.length > 0 ? itemList : ((window.__stashTradeConfig && window.__stashTradeConfig.items) || ['Enchant Rune']);
      const room = tradeRoom();
      if (!room) return { success: false, error: 'No room connection', depositedQty: 0 };
      const beforePos = getPlayerPixelPos(room);
      try {
        let st = await window.openStorageWindow(room, () => false);
        if (!st || !Array.isArray(st.items)) return { success: false, error: 'เปิดคลังไม่สำเร็จ', depositedQty: 0 };
        readBagInv();
        const bagMatch = window.getConsolidationMatchingBagItems(list);
        let depositedQty = 0;
        for (const it of bagMatch.items) {
          if (!Number.isFinite(it.slot) || it.qty <= 0) continue;
          room.send('storage_put', { slot: Number(it.slot), qty: Number(it.qty) });
          depositedQty += it.qty;
          await sleep(260);
        }
        closeStorageAndDialogs();
        await sleep(250);
        readBagInv();
        const backTarget = returnTileCoords || beforePos;
        if (backTarget && Number.isFinite(backTarget.x) && Number.isFinite(backTarget.y)) {
          const tx = backTarget.x > 250 ? backTarget.x : (backTarget.x * 32 + 16);
          const ty = backTarget.y > 250 ? backTarget.y : (backTarget.y * 32 + 16);
          room.send('move_to', { x: tx, y: ty });
          const backStart = Date.now();
          while (Date.now() - backStart < 12000) {
            await sleep(350);
            const p = getPlayerPixelPos(room);
            if (p && Math.hypot(p.x - tx, p.y - ty) <= 96) break;
          }
        }
        const wAfter = getRealWeightInfo();
        return { success: true, depositedQty, weight: wAfter.weight, weightLimit: wAfter.weightLimit };
      } catch (err) {
        closeStorageAndDialogs();
        return { success: false, error: err.message, depositedQty: 0 };
      }
    };

    const hasButterflyWingInBag = () => {
      try {
        if (typeof window.getBagItemCount === 'function' && window.getBagItemCount(90311) > 0) return true;
        const inv = (typeof window.__readAuthoritativeBagInventory === 'function' ? window.__readAuthoritativeBagInventory() : window.__latestInventory) || {};
        const items = Array.isArray(inv.items) ? inv.items : [];
        return items.some(it => it && Number(it.qty ?? 1) > 0 && (
          Number(it.itemId || it.id || it.item_id) === 90311 ||
          it.id === 'butterfly_wing' ||
          String(it.name || it.itemName || '').toLowerCase().includes('butterfly wing')
        ));
      } catch (e) {
        return false;
      }
    };

    const isScreenReconnectingNow = () => {
      try {
        const el = document.querySelector('.login-reconnecting, .panel.reconnecting');
        if (el && (el.offsetWidth > 0 || el.offsetHeight > 0)) return true;
        const bodyTxt = document.body ? (document.body.innerText || '') : '';
        if (bodyTxt.includes('กำลังเชื่อมต่อใหม่')) return true;
      } catch (e) {}
      return false;
    };

    window.executeBwingHome = async function(timeoutMs = 12000) {
      window.__consolidationAborted = false;
      window.__isConsolidating = true;
      window.__isBotRunning = false;
      window.__autoLoopEnabled = false;
      const room = tradeRoom();
      if (room) {
        try {
          if (typeof window.sendAutoSetPacket === 'function') window.sendAutoSetPacket(false);
          else room.send('auto_set', { enabled: false });
          room.send('target', { targetId: null });
          const me0 = room.state && room.state.players && room.state.players.get ? room.state.players.get(room.sessionId) : null;
          if (me0 && Number.isFinite(me0.x) && Number.isFinite(me0.y)) {
            room.send('move_to', { x: Math.round(me0.x), y: Math.round(me0.y) });
          }
        } catch (e) {}
      }
      closeStorageAndDialogs();
      if (typeof window.keepFarmMapForTrip === 'function') window.keepFarmMapForTrip();
      if (typeof window.isInCapital === 'function' && window.isInCapital()) {
        return { success: true, alreadyHome: true };
      }
      if (window.__bwingConsolidationRetryTimer) {
        clearInterval(window.__bwingConsolidationRetryTimer);
        window.__bwingConsolidationRetryTimer = null;
      }
      if (hasButterflyWingInBag() && typeof window.useButterflyWing === 'function') {
        window.__goHomeWingAt = Date.now();
        window.useButterflyWing();
        let retryCount = 0;
        window.__bwingConsolidationRetryTimer = setInterval(() => {
          retryCount++;
          if (
            retryCount > 3 ||
            window.__consolidationAborted ||
            !window.__isConsolidating ||
            (typeof window.isInCapital === 'function' && window.isInCapital())
          ) {
            clearInterval(window.__bwingConsolidationRetryTimer);
            window.__bwingConsolidationRetryTimer = null;
            return;
          }
          if (isScreenReconnectingNow()) return;
          if (hasButterflyWingInBag() && typeof window.useButterflyWing === 'function') {
            closeStorageAndDialogs();
            window.useButterflyWing();
          } else {
            clearInterval(window.__bwingConsolidationRetryTimer);
            window.__bwingConsolidationRetryTimer = null;
            if (!window.__isNavigating && typeof window.goToCapital === 'function') {
              window.goToCapital('รวมเงิน', { allowDuringConsolidation: true, noWing: true });
            }
          }
        }, 4500);
        return { success: true, usedWing: true };
      }
      if (typeof window.goToCapital === 'function') {
        window.goToCapital('รวมเงิน', { allowDuringConsolidation: true, noWing: true });
      }
      return { success: false, walking: true };
    };

    window.ensureInCapital = async function(timeoutMs = 180000) {
      if (typeof window.isInCapital === 'function' && window.isInCapital()) return { success: true, already: true };
      if (isScreenReconnectingNow()) {
        let initReconnTicks = 0;
        while (initReconnTicks < 6 && isScreenReconnectingNow()) {
          await sleep(1000);
          initReconnTicks++;
        }
        if (isScreenReconnectingNow()) {
          return { success: false, reconnecting: true, error: 'จอค้างหน้า "กำลังเชื่อมต่อใหม่..."' };
        }
      }
      window.__consolidationAborted = false;
      window.__isConsolidating = true;
      window.__isBotRunning = false;
      window.__autoLoopEnabled = false;
      if (typeof window.keepFarmMapForTrip === 'function') window.keepFarmMapForTrip();
      const room = tradeRoom();
      if (room) {
        try {
          if (typeof window.sendAutoSetPacket === 'function') window.sendAutoSetPacket(false);
          else room.send('auto_set', { enabled: false });
          room.send('target', { targetId: null });
          const me0 = room.state && room.state.players && room.state.players.get ? room.state.players.get(room.sessionId) : null;
          if (me0 && Number.isFinite(me0.x) && Number.isFinite(me0.y)) {
            room.send('move_to', { x: Math.round(me0.x), y: Math.round(me0.y) });
          }
        } catch (e) {}
      }
      closeStorageAndDialogs();
      const start = Date.now();
      let wingRetries = 0;
      let kickAt = Date.now();
      let lastPosKey = '';
      let lastMovedAt = Date.now();
      let reconnTicks = 0;
      if (hasButterflyWingInBag() && typeof window.useButterflyWing === 'function') {
        window.__goHomeWingAt = Date.now();
        window.useButterflyWing();
      } else if (typeof window.goToCapital === 'function') {
        window.goToCapital('รวมเงิน', { allowDuringConsolidation: true, noWing: true });
      }
      while (Date.now() - start < timeoutMs) {
        await sleep(1000);
        if (typeof window.isInCapital === 'function' && window.isInCapital()) return { success: true };
        if (window.__consolidationAborted || !window.__isConsolidating) {
          return { success: false, aborted: true, error: 'ยกเลิกการรวมเงินแล้ว' };
        }
        if (isScreenReconnectingNow()) {
          reconnTicks++;
          if (reconnTicks >= 8) {
            return { success: false, reconnecting: true, error: 'จอค้างหน้า "กำลังเชื่อมต่อใหม่..."' };
          }
          continue;
        }
        reconnTicks = 0;
        const r = tradeRoom();
        const me = r && r.state && r.state.players && r.state.players.get ? r.state.players.get(r.sessionId) : null;
        const curMap = typeof window.getCurrentMapName === 'function' ? window.getCurrentMapName() : '';
        const posKey = curMap + ':' + (me ? Math.round(me.x || 0) : 0) + ',' + (me ? Math.round(me.y || 0) : 0);
        if (posKey !== lastPosKey) {
          lastPosKey = posKey;
          lastMovedAt = Date.now();
        }
        const hasBwing = hasButterflyWingInBag();
        if (hasBwing && Date.now() - kickAt >= 4500 && wingRetries < 3 && typeof window.useButterflyWing === 'function') {
          wingRetries++;
          try {
            if (typeof window.sendAutoSetPacket === 'function') window.sendAutoSetPacket(false);
            else if (r && typeof r.send === 'function') r.send('auto_set', { enabled: false });
            if (r && typeof r.send === 'function') {
              r.send('target', { targetId: null });
              if (me && Number.isFinite(me.x) && Number.isFinite(me.y)) {
                r.send('move_to', { x: Math.round(me.x), y: Math.round(me.y) });
              }
            }
          } catch (e) {}
          closeStorageAndDialogs();
          window.__goHomeWingAt = Date.now();
          window.useButterflyWing();
          kickAt = Date.now();
          continue;
        }
        const navStalled = window.__isNavigating && (Date.now() - lastMovedAt > 12000);
        if ((!hasBwing || wingRetries >= 3) && ((!window.__isNavigating && Date.now() - kickAt >= 6000) || navStalled) && typeof window.goToCapital === 'function') {
          if (navStalled) {
            window.__isNavigating = false;
            window.__isWalkingToMap = false;
            if (typeof window.stopArrivalWatcher === 'function') window.stopArrivalWatcher();
          }
          kickAt = Date.now();
          lastMovedAt = Date.now();
          window.goToCapital('รวมเงิน', { allowDuringConsolidation: true, noWing: true });
        }
      }
      return { success: typeof window.isInCapital === 'function' ? window.isInCapital() : false, error: 'กลับเมืองหลวงไม่สำเร็จภายในเวลาที่กำหนด' };
    };

    window.setupReceiverTradeWatcher = function(allowedSenderName, timeoutMs = 60000) {
      if (typeof window.stopReceiverTradeWatcher === 'function') window.stopReceiverTradeWatcher();
      return new Promise((resolve) => {
        const room = tradeRoom();
        if (!room) return resolve({ success: false, error: 'No room connection' });
        const expected = allowedSenderName ? String(allowedSenderName).trim() : '';
        if (!expected) return resolve({ success: false, error: 'Missing sender name' });
        closeStorageAndDialogs();
        window.__consolidationReceiverMode = true;
        window.__consolidationExpectedSender = expected.toLowerCase();
        const zenyBefore = tradeZeny();
        let windowOpened = false, lastAcceptAt = 0, lockSent = false, confirmSent = false, finished = false, receivedOffer = 0, receivedItemsCount = 0;
        let lastTrState = null;
        let unsubInvite = null, unsubTrade = null, watchdogTimer = null;
        const finish = (result) => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          if (watchdogTimer) clearInterval(watchdogTimer);
          if (typeof unsubInvite === 'function') unsubInvite();
          if (typeof unsubTrade === 'function') unsubTrade();
          if (window.__receiverWatcherStop === stop) {
            window.__receiverWatcherStop = null;
            window.__consolidationReceiverMode = false;
            window.__consolidationExpectedSender = null;
          }
          resolve(result);
        };
        const stop = reason => finish({ success: false, error: 'Receiver watcher ' + reason });
        window.__receiverWatcherStop = stop;
        const timer = setTimeout(() => finish({ success: false, error: 'Receiver timeout waiting for trade' }), timeoutMs);
        unsubInvite = room.onMessage('invite', (inv) => {
          if (finished || !inv || inv.kind !== 'trade' || windowOpened) return;
          if (!sameName(inv.from, expected)) return;
          const nowTs = Date.now();
          if (nowTs - lastAcceptAt < 800) return;
          lastAcceptAt = nowTs;
          closeStorageAndDialogs();
          room.send('trade', { action: 'accept' });
        });
        const evaluateReceiverState = (tr) => {
          if (finished || !tr) return;
          if (!sameName(tr.partner, expected)) {
            try { room.send('trade', { action: 'cancel' }); } catch (e) {}
            return;
          }
          windowOpened = true;
          lastTrState = tr;
          if (tr.theirs && typeof tr.theirs.zeny === 'number') receivedOffer = tr.theirs.zeny;
          if (tr.theirs && Array.isArray(tr.theirs.items)) {
            receivedItemsCount = tr.theirs.items.reduce((sum, x) => sum + (Number(x && x.qty) || 0), 0);
          }
          if (tr.theirs && tr.theirs.locked && tr.mine && !tr.mine.locked && !lockSent) {
            lockSent = true;
            setTimeout(() => { if (!finished) room.send('trade', { action: 'lock' }); }, 250);
          }
          if (tr.theirs && tr.theirs.locked && tr.mine && tr.mine.locked && !tr.mine.confirmed && !confirmSent) {
            confirmSent = true;
            setTimeout(() => { if (!finished) room.send('trade', { action: 'confirm' }); }, 350);
          }
        };
        watchdogTimer = setInterval(() => {
          if (finished || !lastTrState) return;
          if (lastTrState.theirs && lastTrState.theirs.locked && lastTrState.mine && !lastTrState.mine.locked) {
            room.send('trade', { action: 'lock' });
          } else if (lastTrState.theirs && lastTrState.theirs.locked && lastTrState.mine && lastTrState.mine.locked && !lastTrState.mine.confirmed) {
            confirmSent = true;
            room.send('trade', { action: 'confirm' });
          }
        }, 1200);
        unsubTrade = room.onMessage('trade', (tr) => {
          if (finished) return;
          if (!tr) {
            if (!confirmSent) {
              windowOpened = false;
              lockSent = false;
              lastTrState = null;
              return;
            }
            setTimeout(() => {
              const now = tradeZeny();
              const got = (isFinite(now) && isFinite(zenyBefore)) ? now - zenyBefore : receivedOffer;
              finish((got > 0 || receivedItemsCount > 0)
                ? { success: true, receivedZeny: Math.max(0, got), receivedItemsCount }
                : { success: false, error: 'หน้าต่างเทรดปิดแต่เงิน/ไอเทมไม่เข้า' });
            }, 1000);
            return;
          }
          evaluateReceiverState(tr);
        });
      });
    };

    window.executeSenderTrade = function(receiverCharName, zenyAmount, timeoutMs = 45000, itemNamesToOffer = null, maxReceiverExtraWeight = null) {
      if (window.__senderTradeBusy) return Promise.resolve({ success: false, error: 'กำลังเทรดอยู่แล้ว (ไม่ส่งซ้ำ)' });
      return new Promise((resolve) => {
        const room = tradeRoom();
        if (!room) return resolve({ success: false, error: 'No room connection' });
        if (!receiverCharName) return resolve({ success: false, error: 'Missing receiver name' });
        closeStorageAndDialogs();
        const amount = Math.max(0, parseInt(zenyAmount) || 0);
        const zenyBefore = tradeZeny();
        if (isFinite(zenyBefore) && amount > zenyBefore) return resolve({ success: false, error: 'เงินไม่พอ' });
        const offerItems = [];
        let offerItemsTotalQty = 0;
        if (Array.isArray(itemNamesToOffer) && itemNamesToOffer.length > 0 && typeof window.getConsolidationMatchingBagItems === 'function') {
          const bagMatch = window.getConsolidationMatchingBagItems(itemNamesToOffer);
          let remWeight = (typeof maxReceiverExtraWeight === 'number' && Number.isFinite(maxReceiverExtraWeight)) ? Math.max(0, maxReceiverExtraWeight) : Infinity;
          for (const it of bagMatch.items) {
            if (offerItems.length >= 10) break;
            if (!Number.isFinite(it.slot) || it.qty <= 0) continue;
            const unitW = Math.max(0, Number(it.unitWeight) || 1);
            const allowedQty = (unitW > 0 && Number.isFinite(remWeight)) ? Math.min(it.qty, Math.floor(remWeight / unitW)) : it.qty;
            if (allowedQty <= 0) continue;
            offerItems.push({ slot: Number(it.slot), qty: Number(allowedQty) });
            offerItemsTotalQty += allowedQty;
            if (Number.isFinite(remWeight)) remWeight = Math.max(0, remWeight - allowedQty * unitW);
          }
        }
        if (amount <= 0 && offerItems.length === 0) return resolve({ success: false, error: 'ไม่มีเงินหรือไอเทมที่จะเทรด' });
        const bagMatchBefore = (offerItems.length > 0 && typeof window.getConsolidationMatchingBagItems === 'function')
          ? window.getConsolidationMatchingBagItems(itemNamesToOffer).totalQty : 0;
        window.__senderTradeBusy = true;
        let opened = false, offerSent = false, lockSent = false, confirmSent = false, finished = false;
        let lastTrState = null;
        let unsubTrade = null, requestRetryTimer = null, stateWatchdogTimer = null;
        const finish = (result) => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          clearTimeout(noAnswer);
          if (requestRetryTimer) clearInterval(requestRetryTimer);
          if (stateWatchdogTimer) clearInterval(stateWatchdogTimer);
          if (typeof unsubTrade === 'function') unsubTrade();
          window.__senderTradeBusy = false;
          resolve(result);
        };
        const nudgeAndRequestTrade = () => {
          if (finished || opened) return;
          try {
            closeStorageAndDialogs();
            const players = room && room.state && room.state.players;
            const me = players && players.get ? players.get(room.sessionId) : null;
            let target = null;
            if (players && players.forEach) {
              players.forEach(p => { if (!target && p && sameName(p.name, receiverCharName)) target = p; });
            }
            if (me && target) {
              const dist = Math.hypot((me.x || 0) - (target.x || 0), (me.y || 0) - (target.y || 0));
              if (dist > 88) {
                room.send('move_to', { x: target.x, y: target.y });
              }
            }
            room.send('trade', { action: 'request', name: receiverCharName });
          } catch (e) {}
        };
        const timer = setTimeout(() => { try { room.send('trade', { action: 'cancel' }); } catch (e) {} finish({ success: false, error: 'Sender timeout in trade process' }); }, timeoutMs);
        const noAnswer = setTimeout(() => { if (!opened) finish({ success: false, error: 'ตัวรับไม่ตอบรับคำขอเทรด (ส่งคำขอซ้ำแล้ว)' }); }, 16500);
        const evaluateSenderState = (tr) => {
          if (finished || !tr) return;
          if (!sameName(tr.partner, receiverCharName)) {
            try { room.send('trade', { action: 'cancel' }); } catch (e) {}
            return;
          }
          opened = true;
          lastTrState = tr;
          if (requestRetryTimer) { clearInterval(requestRetryTimer); requestRetryTimer = null; }
          if (!offerSent) {
            offerSent = true;
            setTimeout(() => { if (!finished) room.send('trade', { action: 'offer', items: offerItems, zeny: amount }); }, 300);
            return;
          }
          const zenyMatched = tr.mine && tr.mine.zeny === amount;
          const itemsMatched = offerItems.length === 0 || (tr.mine && Array.isArray(tr.mine.items) && tr.mine.items.length === offerItems.length);
          if (!lockSent && zenyMatched && itemsMatched && !tr.mine.locked) {
            lockSent = true;
            setTimeout(() => { if (!finished) room.send('trade', { action: 'lock' }); }, 350);
            return;
          }
          if (lockSent && !confirmSent && tr.mine && tr.mine.locked && tr.theirs && tr.theirs.locked && !tr.mine.confirmed) {
            confirmSent = true;
            setTimeout(() => { if (!finished) room.send('trade', { action: 'confirm' }); }, 350);
          }
        };
        stateWatchdogTimer = setInterval(() => {
          if (finished || !opened || !lastTrState) return;
          const tr = lastTrState;
          const zenyMatched = tr.mine && tr.mine.zeny === amount;
          const itemsMatched = offerItems.length === 0 || (tr.mine && Array.isArray(tr.mine.items) && tr.mine.items.length === offerItems.length);
          if (!zenyMatched || !itemsMatched) {
            room.send('trade', { action: 'offer', items: offerItems, zeny: amount });
          } else if (tr.mine && !tr.mine.locked) {
            lockSent = true;
            room.send('trade', { action: 'lock' });
          } else if (tr.mine && tr.mine.locked && tr.theirs && tr.theirs.locked && !tr.mine.confirmed) {
            confirmSent = true;
            room.send('trade', { action: 'confirm' });
          }
        }, 1200);
        unsubTrade = room.onMessage('trade', (tr) => {
          if (finished) return;
          if (!tr) {
            if (!opened) return;
            if (!confirmSent) return finish({ success: false, error: 'อีกฝ่ายยกเลิก/ปิดหน้าต่างเทรด' });
            setTimeout(() => {
              const now = tradeZeny();
              const sent = (isFinite(now) && isFinite(zenyBefore)) ? zenyBefore - now : null;
              const bagMatchAfter = (offerItems.length > 0 && typeof window.getConsolidationMatchingBagItems === 'function')
                ? window.getConsolidationMatchingBagItems(itemNamesToOffer).totalQty : 0;
              const sentItems = Math.max(0, bagMatchBefore - bagMatchAfter);
              if (sent === null && offerItems.length === 0) finish({ success: true, transferredZeny: amount, transferredItemsQty: offerItemsTotalQty, unverified: true });
              else if ((sent !== null && sent > 0) || sentItems > 0) finish({ success: true, transferredZeny: Math.max(0, sent || 0), transferredItemsQty: sentItems });
              else finish({ success: false, error: 'หน้าต่างเทรดปิดแต่เงิน/ไอเทมไม่ลด (เทรดไม่สำเร็จ)' });
            }, 1000);
            return;
          }
          evaluateSenderState(tr);
        });
        setTimeout(() => nudgeAndRequestTrade(), 400);
        requestRetryTimer = setInterval(() => nudgeAndRequestTrade(), 3400);
      });
    };
    return { success: true };
  })()`;
  return evalProfilePort(port, helperCode, 6000);
}

// ==========================================
// CENTRALIZED ZENY CONSOLIDATION WORKFLOW
// ==========================================
function getProfileIpGroupKey(profileId) {
  try {
    const snap = screenProxy.getProfileLeaseSnapshot(profileId);
    if (snap && snap.active && (snap.ip || snap.proxyHost)) {
      return String(snap.ip || snap.proxyHost).trim();
    }
  } catch (_) {}
  return 'LOCAL';
}

let consolidationState = {
  running: false,
  isPremiumConsolidation: false,
  premiumGoal: null,
  sameIpOnly: false,
  ipGroupMode: false,
  currentIpGroup: null,
  ipGroupIndex: 0,
  totalIpGroups: 0,
  ipGroupSummaries: [],
  activeTasks: [],
  runningIps: [],
  busyProfileIds: [],
  activeProfileIds: [],
  activeSenders: [],
  status: 'idle', // 'idle' | 'running' | 'completed' | 'stopped' | 'error'
  step: 'พร้อมทำงาน',
  stepIndex: 0,
  totalSteps: 5,
  receiver: null,
  currentSender: null,
  completedSenders: [],
  totalTransferredZeny: 0,
  totalTransferredItems: 0,
  tradeItemsEnabled: false,
  tradeItemsList: [],
  logs: [],
  startTime: 0,
  endTime: 0
};
let consolidationAborted = false;
let consolidationTaskSeq = 0;
const activeConsolidationTasks = new Map(); // taskId -> taskObj
const activeConsolidationProfiles = new Map(); // profileId -> taskId
const activeConsolidationChannels = new Map(); // channelNum -> taskId

function syncConsolidationGlobalState() {
  const tasks = Array.from(activeConsolidationTasks.values());
  const isRunning = tasks.length > 0;
  consolidationState.running = isRunning;
  consolidationState.activeTasks = tasks.map(t => ({
    taskId: t.taskId,
    ip: t.ip,
    sameIpOnly: t.sameIpOnly,
    isPremiumConsolidation: t.isPremiumConsolidation,
    status: t.status,
    stepIndex: t.stepIndex,
    totalSteps: t.totalSteps || 5,
    step: t.step,
    receiver: t.receiver,
    currentSender: t.currentSender,
    completedSenders: Array.isArray(t.completedSenders) ? [...t.completedSenders] : [],
    completedSendersCount: Array.isArray(t.completedSenders) ? t.completedSenders.length : 0,
    totalSenders: t.totalSenders || 0,
    transferredZeny: t.transferredZeny || 0,
    transferredItems: t.transferredItems || 0,
    targetChannel: t.targetChannel || null,
    startTime: t.startTime
  }));
  consolidationState.runningIps = Array.from(new Set(tasks.map(t => t.ip).filter(Boolean)));
  consolidationState.busyProfileIds = Array.from(activeConsolidationProfiles.keys());
  consolidationState.activeProfileIds = consolidationState.busyProfileIds;
  consolidationState.activeSenders = tasks.map(t => t.currentSender).filter(Boolean);

  if (isRunning) {
    consolidationState.status = 'running';
    const primary = tasks[tasks.length - 1];
    consolidationState.receiver = primary.receiver;
    consolidationState.currentSender = primary.currentSender;
    consolidationState.currentIpGroup = primary.ip;
    if (tasks.length === 1) {
      consolidationState.stepIndex = primary.stepIndex;
      consolidationState.step = primary.step;
    } else {
      const avgStep = Math.max(1, Math.min(5, Math.round(tasks.reduce((s, t) => s + (t.stepIndex || 1), 0) / tasks.length)));
      consolidationState.stepIndex = avgStep;
      const ipBriefs = tasks.map(t => `[${t.ip}: ขั้น ${t.stepIndex}/5${t.targetChannel ? ' CH' + t.targetChannel : ''}]`).join(' · ');
      consolidationState.step = `⚡ กำลังเทรดพร้อมกัน ${tasks.length} วง IP: ${ipBriefs}`;
    }
  } else {
    consolidationState.currentSender = null;
    consolidationState.currentIpGroup = null;
  }
}

function addConsolidationLog(text, level = 'info') {
  const time = new Date().toLocaleTimeString('th-TH');
  consolidationState.logs.push({ time, text, level });
  if (consolidationState.logs.length > 400) consolidationState.logs.shift();
  console.log(`[Consolidation] [${level.toUpperCase()}] ${text}`);
}

async function runConsolidationWorkflow(receiverProfileId, senderProfileIds, keepZeny = 0, tradeItemsOpts = null) {
  const batchCtx = (tradeItemsOpts && tradeItemsOpts.batchContext) ? tradeItemsOpts.batchContext : null;
  const premiumGoal = (tradeItemsOpts && tradeItemsOpts.premiumGoal) ? tradeItemsOpts.premiumGoal : null;
  const sameIpOnly = Boolean((tradeItemsOpts && tradeItemsOpts.sameIpOnly) || (batchCtx && batchCtx.sameIpOnly));
  const roundHundredK = Boolean(tradeItemsOpts && tradeItemsOpts.roundHundredK);
  const lobbyWaitAfterTrade = tradeItemsOpts ? (tradeItemsOpts.lobbyWaitAfterTrade !== false) : true;
  const calcSenderTransferZeny = (z) => {
    const cur = Math.max(0, Number(z) || 0);
    const keep = Math.max(0, Number(keepZeny) || 0);
    if (!roundHundredK) return Math.max(0, cur - keep);
    if (keep <= 100000) {
      let rounded = Math.floor(cur / 100000) * 100000;
      if (keep > 0 && (cur - rounded) < 10000 && rounded >= 100000) {
        rounded -= 100000;
      }
      return Math.max(0, rounded);
    }
    return Math.floor(Math.max(0, cur - keep) / 100000) * 100000;
  };
  const savedItemCfg = loadConsolidationItemSettings();
  const tradeItemsEnabled = premiumGoal
    ? false
    : ((tradeItemsOpts && typeof tradeItemsOpts.enabled === 'boolean')
      ? tradeItemsOpts.enabled
      : Boolean(savedItemCfg.tradeOnConsolidate));
  const tradeItemsList = premiumGoal
    ? []
    : ((tradeItemsOpts && Array.isArray(tradeItemsOpts.items) && tradeItemsOpts.items.length > 0)
      ? sanitizeConsolidationItemsList(tradeItemsOpts.items)
      : sanitizeConsolidationItemsList(savedItemCfg.items));

  const allProfiles = loadProfiles();
  const receiverProfile = allProfiles.find(p => p.id === receiverProfileId);
  if (!receiverProfile || !receiverProfile.debugPort) {
    addConsolidationLog('❌ ไม่พบโปรไฟล์ตัวรับเงิน (Receiver) หรือไม่ได้เปิดจอเกม', 'error');
    return { ok: false, error: 'receiver_not_online', groupTransferredZeny: 0, groupTransferredItems: 0 };
  }

  if (activeConsolidationProfiles.has(receiverProfile.id)) {
    return { ok: false, error: `ตัวรับเงิน (${receiverProfile.name}) กำลังอยู่ในกระบวนการเทรดรวมเงินอยู่แล้ว`, groupTransferredZeny: 0, groupTransferredItems: 0 };
  }

  if (isProfileActivelyRunningAutoFarm(receiverProfile.id)) {
    addConsolidationLog(`💎 ข้ามตัวรับเงิน (${receiverProfile.name}) เนื่องจากกำลังรันระบบฟาร์มเพชรอยู่`, 'warning');
    return { ok: false, error: `ตัวรับเงิน (${receiverProfile.name}) กำลังรันระบบฟาร์มเพชรอยู่ — ข้ามอัตโนมัติเพื่อไม่ให้กระทบ`, groupTransferredZeny: 0, groupTransferredItems: 0 };
  }

  const receiverIpKey = getProfileIpGroupKey(receiverProfile.id);
  const skippedAutoFarmSenders = [];
  let senderProfiles = allProfiles.filter(p => {
    if (!senderProfileIds.includes(p.id) || p.id === receiverProfileId || !p.debugPort || activeConsolidationProfiles.has(p.id)) {
      return false;
    }
    if (isProfileActivelyRunningAutoFarm(p.id)) {
      skippedAutoFarmSenders.push(p.name || p.id);
      return false;
    }
    return true;
  });
  if (skippedAutoFarmSenders.length > 0) {
    addConsolidationLog(`💎 ข้ามจอที่กำลังรันระบบฟาร์มเพชร ${skippedAutoFarmSenders.length} จอ (${skippedAutoFarmSenders.join(', ')}) เพื่อไม่ให้กระทบการทำงาน`, 'info');
  }

  if (sameIpOnly) {
    const beforeCount = senderProfiles.length;
    senderProfiles = senderProfiles.filter(s => getProfileIpGroupKey(s.id) === receiverIpKey);
    const filteredOut = beforeCount - senderProfiles.length;
    if (filteredOut > 0) {
      addConsolidationLog(`🛡️ โหมดจำกัดเฉพาะในวง IP [${receiverIpKey}]: กรองจอที่อยู่คนละวง IP ออก ${filteredOut} จอ`, 'info');
    }
  }

  if (senderProfiles.length === 0) {
    addConsolidationLog('⚠️ ไม่มีจอผู้โอนที่พร้อมโอน (ถูกกรองออกหรือกำลังรันระบบฟาร์มเพชรอยู่ทั้งหมด)', 'warning');
    return { ok: false, error: 'ไม่มีจอผู้โอนที่พร้อมโอน (จอที่เลือกอาจกำลังรันระบบฟาร์มเพชรอยู่)', groupTransferredZeny: 0, groupTransferredItems: 0 };
  }

  const wasIdle = activeConsolidationTasks.size === 0;
  if (wasIdle && !(batchCtx && batchCtx.isSubBatch)) {
    consolidationAborted = false;
    consolidationState.isPremiumConsolidation = Boolean(premiumGoal);
    consolidationState.sameIpOnly = sameIpOnly;
    consolidationState.ipGroupMode = Boolean(batchCtx && batchCtx.isSubBatch);
    consolidationState.ipGroupSummaries = [];
    consolidationState.premiumGoal = premiumGoal ? {
      receiverId: receiverProfileId,
      needTokens: premiumGoal.needTokens || 0,
      planDays: premiumGoal.planDays || 7,
      planTokens: premiumGoal.planTokens || 1000,
      underHours: premiumGoal.underHours || 10,
      keepZeny: Number(keepZeny) || 0
    } : null;
    consolidationState.completedSenders = [];
    consolidationState.totalTransferredZeny = 0;
    consolidationState.totalTransferredItems = 0;
    consolidationState.tradeItemsEnabled = tradeItemsEnabled;
    consolidationState.tradeItemsList = tradeItemsList;
    consolidationState.logs = [];
    consolidationState.startTime = Date.now();
    consolidationState.endTime = 0;
  }

  const taskId = `task_${++consolidationTaskSeq}_${Date.now()}`;
  const task = {
    taskId,
    ip: receiverIpKey,
    sameIpOnly,
    isPremiumConsolidation: Boolean(premiumGoal),
    status: 'running',
    aborted: false,
    stepIndex: 1,
    totalSteps: 5,
    step: `[${receiverIpKey}] เตรียมพร้อมและหยุดบอทในกลุ่ม...`,
    receiver: {
      id: receiverProfile.id,
      name: receiverProfile.name,
      port: receiverProfile.debugPort,
      ip: receiverIpKey
    },
    currentSender: null,
    completedSenders: [],
    totalSenders: senderProfiles.length,
    transferredZeny: 0,
    transferredItems: 0,
    targetChannel: null,
    startTime: Date.now(),
    endTime: 0
  };
  const isTaskAborted = () => Boolean(consolidationAborted || task.aborted);
  const setTaskStep = (stepIndex, stepText) => {
    if (typeof stepIndex === 'number') task.stepIndex = stepIndex;
    task.step = stepText;
    syncConsolidationGlobalState();
  };
  const markSenderCompleted = (senderId) => {
    if (!task.completedSenders.includes(senderId)) task.completedSenders.push(senderId);
    if (!consolidationState.completedSenders.includes(senderId)) consolidationState.completedSenders.push(senderId);
    syncConsolidationGlobalState();
  };

  let groupTransferredZeny = 0;
  let groupTransferredItems = 0;

  const ipGroupBadgeText = ` [วง IP: ${receiverIpKey}${batchCtx && batchCtx.totalGroups > 1 ? ` (${batchCtx.groupIndex}/${batchCtx.totalGroups})` : ''}]`;
  const logTask = (msg, level = 'info') => addConsolidationLog(`[${receiverIpKey} · ${receiverProfile.name}] ${msg}`, level);

  const itemModeMsg = tradeItemsEnabled ? ` + เบิกคลังและเทรดไอเทม [${tradeItemsList.join(', ')}]` : '';
  if (premiumGoal) {
    logTask(`💎 เริ่มต้นระบบรวมเงินซื้อ Premium ก่อนหมดเวลา (< ${premiumGoal.underHours || 10} ชม.) ให้ตัวละคร ${receiverProfile.name} · เหลือเงินติดตัวคนโอน ${Number(keepZeny || 0).toLocaleString()} z`, 'info');
  } else {
    logTask(`🚀 เริ่มต้นระบบรวมเงินเข้าตัวรับ ${receiverProfile.name} (${senderProfiles.length} จอโอน)${itemModeMsg}`, 'info');
  }

  if (senderProfiles.length === 0) {
    logTask(`⚠️ ไม่มีจอผู้โอนที่ว่างและอยู่ในเงื่อนไขสำหรับตัวรับ ${receiverProfile.name}`, 'warning');
    syncConsolidationGlobalState();
    if (activeConsolidationTasks.size === 0) {
      consolidationState.status = 'completed';
      consolidationState.endTime = Date.now();
    }
    return { ok: true, taskId, groupTransferredZeny: 0, groupTransferredItems: 0 };
  }

  activeConsolidationTasks.set(taskId, task);
  activeConsolidationProfiles.set(receiverProfile.id, taskId);
  for (const s of senderProfiles) activeConsolidationProfiles.set(s.id, taskId);
  syncConsolidationGlobalState();

  try {
    const getOccupiedChannelsForServer = (recProf, excludePid) => {
      const chs = [];
      try {
        const recSrv = String(recProf?.serverName || recProf?.lastServerName || '').trim().toLowerCase();
        const allProfs = loadProfiles() || [];
        for (const op of allProfs) {
          if (!op || !op.debugPort || String(op.id) === String(excludePid)) continue;
          const cached = clientStateCacheByPort.get(op.debugPort);
          const st = cached && cached.state;
          if (!st || st.error) continue;
          const opSrv = String(st.serverName || op.serverName || op.lastServerName || '').trim().toLowerCase();
          if (recSrv && opSrv && recSrv !== opSrv) continue;
          const ch = Number(st.channel || st.postTradeLobbyHold?.targetChannel || 0);
          if (Number.isInteger(ch) && ch > 0) chs.push(ch);
        }
      } catch (_) {}
      return chs;
    };

    // Native Nightcamp Coin & Item Consolidation Engine (Vault + Mail + Camp + CH + xtrade)
    const ncResult = await runNightcampConsolidationWorkflow({
      taskId,
      task,
      receiverProfile,
      senderProfiles,
      receiverIpKey,
      keepZeny,
      roundHundredK,
      lobbyWaitAfterTrade,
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
      ipGroupBadgeText
    });
    groupTransferredZeny = ncResult.groupTransferredZeny || 0;
    groupTransferredItems = ncResult.groupTransferredItems || 0;
    const ncSummaryIdx = consolidationState.ipGroupSummaries.findIndex(x => x.ip === receiverIpKey);
    const ncSummaryEntry = {
      ip: receiverIpKey,
      receiverId: receiverProfile.id,
      receiverName: ncResult.receiverName || receiverProfile.name,
      transferredZeny: groupTransferredZeny,
      transferredItems: groupTransferredItems,
      ok: Boolean(ncResult.ok)
    };
    if (ncSummaryIdx >= 0) consolidationState.ipGroupSummaries[ncSummaryIdx] = ncSummaryEntry;
    else consolidationState.ipGroupSummaries.push(ncSummaryEntry);
    return ncResult;
    // (legacy fallback below is unreachable on Nightcamp)
    // Ensure all involved clients have up-to-date stash/consolidation item & trade helpers
    await Promise.all([receiverProfile, ...senderProfiles].map(p =>
      ensureClientConsolidationItemHelpers(p.debugPort, {
        ...savedItemCfg,
        tradeOnConsolidate: tradeItemsEnabled,
        items: tradeItemsList
      }).catch(() => {})
    ));

    // -------------------------------------------------------------
    // STEP 0: ตรวจสอบและเคลียร์สถานะค้าง (เช่น __isShopping ค้างตอนหยุดบอท) และรองานสำคัญสั้นๆ
    // -------------------------------------------------------------
    setTaskStep(1, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}เตรียมความพร้อมและเคลียร์หน้าต่างค้างของแต่ละจอ...`);
    const BUSY_JS = `(() => {
      window.__consolidationPending = true;
      if (window.__townQueueTimer) {
        clearTimeout(window.__townQueueTimer);
        window.__townQueueTimer = null;
      }
      const curMap = (typeof window.getCurrentMapName === 'function' ? window.getCurrentMapName() : '') || '';
      const inTown = /เมืองหลวง|โซลเฮเวน|คาราวาน/.test(curMap);
      if (!inTown || !window.__isBotRunning) {
        window.__isShopping = false;
        window.__isStoring = false;
      }
      const hard = [];
      const soft = [];
      const reconnEl = document.querySelector('.login-reconnecting, .panel.reconnecting');
      const bodyTxt = document.body ? (document.body.innerText || '') : '';
      const reconnecting = Boolean(
        (reconnEl && (reconnEl.offsetWidth > 0 || reconnEl.offsetHeight > 0)) ||
        bodyTxt.includes('กำลังเชื่อมต่อใหม่')
      );
      if (reconnecting) hard.push('ค้างหน้ากำลังเชื่อมต่อใหม่ (Reconnecting)');
      const hc = document.querySelector('.human-check');
      if (hc && hc.offsetParent !== null) hard.push('เช็คผู้เล่น (Human Check)');
      if (inTown && window.__isGearRefining) hard.push('ตีบวก (เซ็ตอุปกรณ์)');
      if (window.__planMarketBuyInFlight) hard.push('ซื้อของในตลาดตามแผน');
      if (inTown && window.__isChangingJob) hard.push('เปลี่ยนอาชีพ');
      if (inTown && window.__isShopping) soft.push('ขาย/ซื้อของกับ NPC');
      if (inTown && window.__isStoring) soft.push('ฝากของเข้าคลัง');
      if (window.__isWeightScrollBusy) soft.push('ซื้อ/ใช้ Weight Limit Scroll');
      if (window.__isManualSelling) soft.push('ลงขายของ');
      return { hard, soft, reconnecting };
    })()`;
    const busyOf = async p => {
      const r = await evalProfilePort(p.debugPort, BUSY_JS, 4500);
      return (r && r.success && r.result && typeof r.result === 'object')
        ? {
            hard: Array.isArray(r.result.hard) ? r.result.hard : [],
            soft: Array.isArray(r.result.soft) ? r.result.soft : [],
            reconnecting: Boolean(r.result.reconnecting)
          }
        : { hard: ['จอไม่ตอบสนอง / ออฟไลน์'], soft: [], reconnecting: true };
    };
    const stillBusy = new Map();
    await Promise.all([receiverProfile, ...senderProfiles].map(async p => {
      let b = await busyOf(p);
      const allBusy = [...b.hard, ...b.soft];
      if (allBusy.length) {
        logTask(`⏳ ${p.name}: รอ "${allBusy.join(', ')}" ให้เสร็จก่อน...`, 'info');
      }
      for (let i = 0; i < 20 && (b.hard.length || b.soft.length) && !isTaskAborted(); i++) {
        await new Promise(r => setTimeout(r, 1500));
        b = await busyOf(p);
        // Fast-skip screens stuck at "กำลังเชื่อมต่อใหม่..." after ~6s (4 polls) instead of holding up consolidation
        if (i >= 3 && b.reconnecting) {
          break;
        }
        // After ~15s (i >= 9), if only soft tasks (NPC shop / storage / manual sell) remain, force-close & clear them so the character is never skipped!
        if (i >= 9 && b.soft.length > 0 && b.hard.length === 0) {
          await evalProfilePort(p.debugPort, `(() => {
            window.__isShopping = false;
            window.__isStoring = false;
            window.__isManualSelling = false;
            window.__isWeightScrollBusy = false;
            if (typeof window.closeShopUI === 'function') window.closeShopUI();
            if (typeof window.sendNpcClose === 'function') window.sendNpcClose();
            return true;
          })()`, 3500);
          b.soft = [];
          break;
        }
        const curList = [...b.hard, ...b.soft];
        if (curList.length && (i + 1) % 4 === 0) {
          setTaskStep(1, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}รอ ${p.name} ทำ "${curList.join(', ')}" (${Math.round((i + 1) * 1.5)} วิ)...`);
        }
      }
      if (b.hard.length) stillBusy.set(p.id, b.hard);
    }));
    const clearPending = p => evalProfilePort(p.debugPort, `(() => { window.__consolidationPending = false; return true; })()`, 4000);
    if (isTaskAborted()) {
      await Promise.all([receiverProfile, ...senderProfiles].map(clearPending));
      throw new Error('ผู้ใช้ยกเลิกการรวมเงิน');
    }
    if (stillBusy.has(receiverProfile.id)) {
      await Promise.all([receiverProfile, ...senderProfiles].map(clearPending));
      throw new Error(`ตัวรับเงิน (${receiverProfile.name}) ติดสถานะ "${stillBusy.get(receiverProfile.id).join(', ')}" — ลองรวมเงินใหม่อีกครั้งภายหลัง`);
    }
    for (const s of senderProfiles.filter(x => stillBusy.has(x.id))) {
      logTask(`⏭️ ${s.name}: ติดสถานะสำคัญ "${stillBusy.get(s.id).join(', ')}" -> ข้ามจอนี้ในรอบนี้`, 'warning');
      activeConsolidationProfiles.delete(s.id);
      markSenderCompleted(s.id);
      await clearPending(s);
    }
    for (let i = senderProfiles.length - 1; i >= 0; i--) if (stillBusy.has(senderProfiles[i].id)) senderProfiles.splice(i, 1);
    if (senderProfiles.length === 0) {
      await clearPending(receiverProfile);
      logTask(`⚠️ ไม่มีจอผู้โอนที่พร้อมทำงานในรอบนี้สำหรับตัวรับ ${receiverProfile.name}`, 'warning');
      return { ok: true, taskId, ip: receiverIpKey, receiverId: receiverProfile.id, receiverName: receiverProfile.name, groupTransferredZeny: 0, groupTransferredItems: 0 };
    }

    // -------------------------------------------------------------
    // STEP 1: สั่ง Stop Bot และหยุดโจมตีทุกจอที่เกี่ยวข้องพร้อมกัน
    // -------------------------------------------------------------
    setTaskStep(1, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}หยุดการทำงานของบอททุกจอในรอบนี้ (Stop Bot)...`);
    logTask(`⏹️ ขั้นตอนที่ 1/5: กำลังสั่งหยุดบอทและหยุดโจมตีทุกจอในกลุ่ม (${senderProfiles.length + 1} จอ)...`, 'info');

    const involvedProfiles = [receiverProfile, ...senderProfiles];
    await Promise.all(involvedProfiles.map(async (p) => {
      if (isTaskAborted()) return;
      await evalProfilePort(p.debugPort, `(() => {
        window.__consolidationAborted = false;
        window.__isConsolidating = true;
        window.__consolidationPending = true;
        window.__isBotRunning = false;
        window.__autoLoopEnabled = false;
        window.__isWalkingToMap = false;
        window.__isNavigating = false;
        window.__isShopping = false;
        window.__isStoring = false;
        window.__isRecovering = false;
        if (window.__townQueueTimer) { clearTimeout(window.__townQueueTimer); window.__townQueueTimer = null; }
        if (typeof window.stopMasterBot === 'function') window.stopMasterBot();
        if (typeof window.stopPelicanBot === 'function') window.stopPelicanBot();
        if (typeof window.stopArrivalWatcher === 'function') window.stopArrivalWatcher();
        if (typeof window.clearAllBotTimers === 'function') window.clearAllBotTimers();
        if (typeof window.deactivateInGameAuto === 'function') window.deactivateInGameAuto();
        try {
          const room = typeof window.getGameRoom === 'function' ? window.getGameRoom() : null;
          if (typeof window.sendAutoSetPacket === 'function') window.sendAutoSetPacket(false);
          else if (room && typeof room.send === 'function') room.send('auto_set', { enabled: false });
          if (room && typeof room.send === 'function') {
            room.send('target', { targetId: null });
            const me = room.state && room.state.players && room.state.players.get ? room.state.players.get(room.sessionId) : null;
            if (me && Number.isFinite(me.x) && Number.isFinite(me.y)) {
              room.send('move_to', { x: Math.round(me.x), y: Math.round(me.y) });
            }
          }
        } catch (e) {}
        if (typeof window.closeShopUI === 'function') window.closeShopUI();
        if (typeof window.sendNpcClose === 'function') window.sendNpcClose();
        try { localStorage.setItem('pelican_bot_running', 'false'); } catch(e){}
        try { localStorage.setItem('pelican_auto_loop', 'false'); } catch(e){}
        const loopCheckbox = document.getElementById('p-auto-loop');
        if (loopCheckbox) loopCheckbox.checked = false;
        if (typeof updateMasterBotUI === 'function') updateMasterBotUI();
        return { success: true };
      })()`, 6000);
    }));
    logTask(`🛑 สั่งหยุดบอทครบ ${involvedProfiles.length} จอเรียบร้อย`, 'info');
    await new Promise(r => setTimeout(r, 450));

    // -------------------------------------------------------------
    // STEP 2: ทยอยกด Butterfly Wing กลับบ้าน (โซลเฮเวน)
    // -------------------------------------------------------------
    if (isTaskAborted()) throw new Error('ผู้ใช้ยกเลิกการรวมเงิน');
    setTaskStep(2, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}วาร์ปกลับเมืองหลวง (โซลเฮเวน) ด้วย Butterfly Wing...`);
    logTask('🦋 ขั้นตอนที่ 2/5: สั่งกด Butterfly Wing / เดินทางกลับเมืองหลวงโซลเฮเวน...', 'info');

    const triggerBwingOnProfile = (p) => evalProfilePort(p.debugPort, `(() => {
      window.__consolidationAborted = false;
      window.__isConsolidating = true;
      window.__isBotRunning = false;
      window.__autoLoopEnabled = false;
      window.__isWalkingToMap = false;
      window.__isNavigating = false;
      window.__goHomeWingAt = 0;
      window.__goHomeWingFails = 0;
      try {
        const room = typeof window.getGameRoom === 'function' ? window.getGameRoom() : null;
        if (typeof window.sendAutoSetPacket === 'function') window.sendAutoSetPacket(false);
        else if (room && typeof room.send === 'function') room.send('auto_set', { enabled: false });
        if (room && typeof room.send === 'function') {
          room.send('target', { targetId: null });
          const me = room.state && room.state.players && room.state.players.get ? room.state.players.get(room.sessionId) : null;
          if (me && Number.isFinite(me.x) && Number.isFinite(me.y)) {
            room.send('move_to', { x: Math.round(me.x), y: Math.round(me.y) });
          }
        }
      } catch (e) {}
      if (typeof window.keepFarmMapForTrip === 'function') window.keepFarmMapForTrip();
      if (typeof window.isInCapital === 'function' && window.isInCapital()) {
        return { success: true, alreadyInCapital: true };
      }
      if (typeof window.executeBwingHome === 'function') {
        Promise.resolve(window.executeBwingHome(12000)).catch(() => {});
      } else if (typeof window.useButterflyWing === 'function') {
        window.useButterflyWing();
      } else if (typeof window.goToCapital === 'function') {
        window.goToCapital('รวมเงิน', { allowDuringConsolidation: true });
      }
      return { success: true };
    })()`, 6000);

    await Promise.all(involvedProfiles.map(async (p, idx) => {
      if (isTaskAborted()) return;
      if (idx > 0) await new Promise(r => setTimeout(r, idx * 120));
      await triggerBwingOnProfile(p);
    }));

    logTask('⏳ รอตัวละครโหลดเข้าสู่เมืองหลวง (2.5 วินาที)...', 'info');
    await new Promise(r => setTimeout(r, 2500));

    // Second Butterfly Wing pulse for any character that was interrupted by monster attack / animation on first pulse
    await Promise.all(involvedProfiles.map(async (p) => {
      if (isTaskAborted()) return;
      await evalProfilePort(p.debugPort, `(() => {
        if (typeof window.isInCapital === 'function' && window.isInCapital()) return { inCap: true };
        const wings = typeof window.getBagItemCount === 'function' ? window.getBagItemCount(90311) : 0;
        if (wings > 0 && typeof window.useButterflyWing === 'function') {
          window.useButterflyWing();
          return { retriedWing: true };
        }
        return { inCap: false };
      })()`, 5000).catch(() => {});
    }));
    await new Promise(r => setTimeout(r, 1500));

    // Kick off ensureInCapital in the background for all senders right at Step 2 so senders with 0 Butterfly Wings start walking via World Map immediately in parallel!
    const senderHomePromises = new Map();
    for (const s of senderProfiles) {
      senderHomePromises.set(s.id, evalProfilePort(s.debugPort, `(() => {
        window.__consolidationAborted = false;
        window.__isConsolidating = true;
        window.__isBotRunning = false;
        window.__autoLoopEnabled = false;
        return window.ensureInCapital ? window.ensureInCapital(180000) : { success: true };
      })()`, 190000).catch(() => null));
    }

    // The receiver must be in the capital before it changes channel (no Butterfly Wing: it walks home first)
    const recvInCapCheck = await evalProfilePort(receiverProfile.debugPort, `window.isInCapital ? window.isInCapital() : true`, 5000);
    if (recvInCapCheck && recvInCapCheck.result === false) {
      logTask(`🗺️ ตัวรับเงิน (${receiverProfile.name}) ยังไม่ถึงเมืองหลวง — กำลังรอให้เดินถึงเมืองหลวง...`, 'info');
      setTaskStep(2, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}รอตัวรับเงิน (${receiverProfile.name}) เดินทางถึงเมืองหลวง...`);
    }
    let recvHome = await evalProfilePort(receiverProfile.debugPort, `(() => {
      window.__consolidationAborted = false;
      window.__isConsolidating = true;
      return window.ensureInCapital ? window.ensureInCapital(240000) : { success: true };
    })()`, 250000);
    if (!(recvHome && recvHome.result && recvHome.result.success) && !(recvHome && recvHome.result && recvHome.result.reconnecting) && !isTaskAborted()) {
      await triggerBwingOnProfile(receiverProfile);
      await new Promise(r => setTimeout(r, 1500));
      recvHome = await evalProfilePort(receiverProfile.debugPort, `window.ensureInCapital ? window.ensureInCapital(180000) : { success: true }`, 190000);
    }
    if (!(recvHome && recvHome.result && recvHome.result.success)) {
      const recvErr = (recvHome && recvHome.result && recvHome.result.error) || (recvHome && recvHome.error) || 'ไม่ทราบสาเหตุ';
      throw new Error(`ตัวรับเงิน (${receiverProfile.name}) ไปไม่ถึงเมืองหลวง: ${recvErr}`);
    }

    // If tradeItemsEnabled, have the Receiver also sell trash & deposit any current matching items to free bag space before receiving trades
    if (tradeItemsEnabled) {
      logTask(`🧹 ตัวรับเงิน (${receiverProfile.name}): แวะขายขยะและเคลียร์น้ำหนักกระเป๋าเตรียมรับไอเทม...`, 'info');
      await evalProfilePort(receiverProfile.debugPort, `window.runConsolidationQuickSellTrash ? window.runConsolidationQuickSellTrash(25000) : null`, 30000);
      const recvInitDeposit = await evalProfilePort(receiverProfile.debugPort, `(async () => {
        const list = ${JSON.stringify(tradeItemsList)};
        const m = typeof window.getConsolidationMatchingBagItems === 'function' ? window.getConsolidationMatchingBagItems(list) : { totalQty: 0 };
        if (m.totalQty > 0 && typeof window.depositConsolidationItemsToStorage === 'function') {
          return await window.depositConsolidationItemsToStorage(list);
        }
        return { success: true, depositedQty: 0 };
      })()`, 30000);
      if (recvInitDeposit?.result?.depositedQty > 0) {
        logTask(`📥 ตัวรับเงิน (${receiverProfile.name}) เก็บไอเทมเดิมในกระเป๋าเข้าคลังแล้ว ${recvInitDeposit.result.depositedQty} ชิ้น`, 'info');
      }
    }

    // -------------------------------------------------------------
    // STEP 3: ตัวรับเงินหา Channel ที่คนน้อยสุด (และไม่ชนกับวง IP อื่นที่กำลังเทรดอยู่) และย้ายไป Channel นั้น
    // -------------------------------------------------------------
    if (isTaskAborted()) throw new Error('ผู้ใช้ยกเลิกการรวมเงิน');
    setTaskStep(3, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}ตัวรับเงินกำลังค้นหา Channel คนน้อยสุด (แยกแชนเนลไม่ให้ชนวงอื่น)...`);
    logTask(`🔍 ขั้นตอนที่ 3/5: ตัวรับเงิน (${receiverProfile.name}) กำลังสแกนหา Channel ที่คนน้อยสุดและไม่ชนกับวงอื่น...`, 'info');

    let targetChannel = 1;
    const otherReservedChannels = [];
    for (const [ch, tid] of activeConsolidationChannels.entries()) {
      if (tid !== taskId) otherReservedChannels.push(ch);
    }

    const chFindRes = await evalProfilePort(receiverProfile.debugPort, `
      (async () => {
        const reserved = ${JSON.stringify(otherReservedChannels)};
        if (typeof window.getChannelsList === 'function') {
          const list = await window.getChannelsList(4000);
          if (Array.isArray(list) && list.length > 0) {
            const safe = list
              .filter(c => c && typeof c.channel === 'number' && c.channel > 0 && !c.locked && (c.players || 0) < ((c.maxPlayers || 80) - 5))
              .sort((a, b) => (a.players || 0) - (b.players || 0));
            const unreserved = safe.find(c => !reserved.includes(c.channel));
            if (unreserved) return unreserved.channel;
            if (safe[0]) return safe[0].channel;
          }
        }
        if (typeof window.findLeastPopulatedChannel === 'function') {
          return await window.findLeastPopulatedChannel();
        }
        return null;
      })()
    `, 6500);

    if (chFindRes && typeof chFindRes.result === 'number' && chFindRes.result > 0) {
      targetChannel = chFindRes.result;
      activeConsolidationChannels.set(targetChannel, taskId);
      task.targetChannel = targetChannel;
      syncConsolidationGlobalState();
      logTask(`📊 สแกน Channel สำเร็จ: เลือก CH ${targetChannel} (คนน้อยและไม่ชนกับวง IP อื่น)!`, 'success');
    } else {
      const curChRes = await evalProfilePort(receiverProfile.debugPort, `
        window.getCurrentChannel ? window.getCurrentChannel() : 1
      `);
      targetChannel = (curChRes && typeof curChRes.result === 'number') ? curChRes.result : 1;
      activeConsolidationChannels.set(targetChannel, taskId);
      task.targetChannel = targetChannel;
      syncConsolidationGlobalState();
      logTask(`ℹ️ ใช้ Channel ปัจจุบันของตัวรับเงิน: CH ${targetChannel}`, 'info');
    }

    logTask(`👑 ตัวรับเงิน (${receiverProfile.name}) กำลังเปลี่ยนไป Channel ${targetChannel}...`, 'info');
    await evalProfilePort(receiverProfile.debugPort, `
      window.moveToChannel ? window.moveToChannel(${targetChannel}, 35000) : (window.switchChannel ? window.switchChannel(${targetChannel}) : null)
    `, 40000);
    await new Promise(r => setTimeout(r, 1500));
    const recvCh = await evalProfilePort(receiverProfile.debugPort, `window.getCurrentChannel ? window.getCurrentChannel() : null`, 5000);
    if (recvCh && typeof recvCh.result === 'number' && recvCh.result > 0) {
      if (recvCh.result !== targetChannel) {
        logTask(`ℹ️ ตัวรับเงินย้ายไป CH ${targetChannel} ไม่ได้ ยังอยู่ CH ${recvCh.result} -> ให้จอรองมาที่ CH ${recvCh.result}`, 'warning');
        if (activeConsolidationChannels.get(targetChannel) === taskId) activeConsolidationChannels.delete(targetChannel);
      }
      targetChannel = recvCh.result;
      activeConsolidationChannels.set(targetChannel, taskId);
      task.targetChannel = targetChannel;
      syncConsolidationGlobalState();
    }
    logTask(`📍 ตัวรับเงินประจำอยู่ที่ CH ${targetChannel}`, 'info');

    // -------------------------------------------------------------
    // STEP 4: จอรองทยอยย้าย Channel ตามมาทีละจอ และเรียงคิวเทรดเงิน/ไอเทมให้ตัวหลัก
    // -------------------------------------------------------------
    if (isTaskAborted()) throw new Error('ผู้ใช้ยกเลิกการรวมเงิน');
    setTaskStep(4, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}จอรองทยอยวาร์ปมา CH ${targetChannel} และเรียงคิวเทรด${tradeItemsEnabled ? 'เงิน + ไอเทม' : 'เงิน'}...`);
    logTask(`🤝 ขั้นตอนที่ 4/5: เริ่มเรียงคิวจอรอง (${senderProfiles.length} จอ) เทรด${tradeItemsEnabled ? 'เงินและไอเทม (' + tradeItemsList.join(', ') + ')' : 'เงิน'}ให้ตัวหลักที่ CH ${targetChannel}...`, 'info');

    const receiverLive = await queryClientState(receiverProfile.debugPort);
    const receiverCharName = receiverLive?.charName || receiverProfile.name;
    task.receiverName = receiverCharName;

    const SENDER_SLOTS = 2;
    const restarted = new Set();
    const queue = [];
    for (const s of senderProfiles) {
      const live = await queryClientState(s.debugPort);
      const charName = live?.charName || s.name;
      const zeny = (live && typeof live.zeny === 'number') ? live.zeny : 0;
      if (!tradeItemsEnabled && calcSenderTransferZeny(zeny) <= 0) {
        logTask(`⏭️ จอ ${s.name} (${charName}) มีเงิน ${zeny.toLocaleString()} z (ไม่พอโอนหรือติดเก็บสำรอง) -> ข้ามและปล่อยกลับไปฟาร์ม`, 'warning');
        activeConsolidationProfiles.delete(s.id);
        markSenderCompleted(s.id);
        await evalProfilePort(s.debugPort, `(() => {
          window.__consolidationAborted = true; window.__isConsolidating = false; window.__consolidationPending = false; window.__isWalkingToMap = false; window.__isNavigating = false;
          if (typeof window.restoreKeptFarmMap === 'function') window.restoreKeptFarmMap();
          window.__autoLoopEnabled = true; window.__isBotRunning = true;
          try { localStorage.setItem('pelican_auto_loop', 'true'); localStorage.setItem('pelican_bot_running', 'true'); } catch(e){}
          const cb = document.getElementById('p-auto-loop'); if (cb) cb.checked = true;
          if (typeof window.startMasterBot === 'function') window.startMasterBot(); else if (typeof window.startBot === 'function') window.startBot();
          return { success: true };
        })()`, 4000).catch(() => {});
        restarted.add(s.id);
        continue;
      }
      queue.push(s);
    }
    const startBotJs = `(() => {
      window.__consolidationAborted = true; window.__isConsolidating = false; window.__consolidationPending = false; window.__isWalkingToMap = false; window.__isNavigating = false;
      if (typeof window.restoreKeptFarmMap === 'function') window.restoreKeptFarmMap();
      window.__autoLoopEnabled = true; window.__isBotRunning = true;
      try { localStorage.setItem('pelican_auto_loop', 'true'); localStorage.setItem('pelican_bot_running', 'true'); } catch(e){}
      const cb = document.getElementById('p-auto-loop'); if (cb) cb.checked = true;
      if (typeof window.startMasterBot === 'function') window.startMasterBot(); else if (typeof window.startBot === 'function') window.startBot();
      if (typeof updateMasterBotUI === 'function') updateMasterBotUI();
      return { success: true };
    })()`;
    let consolidationEarlyStop = false;
    let premiumActivated = false;

    const prepareSender = async (s) => {
      if (isTaskAborted() || consolidationEarlyStop) return { ok: false, homeChannel: null, earlyStop: true };
      const sStatus = await evalProfilePort(s.debugPort, `(() => {
        const reconnEl = document.querySelector('.login-reconnecting, .panel.reconnecting');
        const bodyTxt = document.body ? (document.body.innerText || '') : '';
        const reconnecting = Boolean(
          (reconnEl && (reconnEl.offsetWidth > 0 || reconnEl.offsetHeight > 0)) ||
          bodyTxt.includes('กำลังเชื่อมต่อใหม่')
        );
        const inCap = typeof window.isInCapital === 'function' ? window.isInCapital() : true;
        return { reconnecting, inCap };
      })()`, 5000);
      if (!sStatus || !sStatus.success || (sStatus.result && sStatus.result.reconnecting)) {
        return { ok: false, homeChannel: null, error: 'จอค้างหน้า "กำลังเชื่อมต่อใหม่..." หรือไม่ตอบสนอง' };
      }
      if (sStatus.result && sStatus.result.inCap === false) {
        logTask(`🗺️ จอ ${s.name} ยังไม่ถึงเมืองหลวง (กำลังเดินทางกลับเมืองหลวง)...`, 'info');
      }
      let home = senderHomePromises.has(s.id) ? await senderHomePromises.get(s.id) : null;
      if (!(home && home.result && home.result.success) && !(home && home.result && home.result.reconnecting) && !isTaskAborted() && !consolidationEarlyStop) {
        home = await evalProfilePort(s.debugPort, `(() => {
          window.__consolidationAborted = false;
          window.__isConsolidating = true;
          window.__isBotRunning = false;
          window.__autoLoopEnabled = false;
          return window.ensureInCapital ? window.ensureInCapital(180000) : { success: true };
        })()`, 190000);
      }
      if (!(home && home.result && home.result.success) && !(home && home.result && home.result.reconnecting) && !isTaskAborted() && !consolidationEarlyStop) {
        await triggerBwingOnProfile(s);
        await new Promise(r => setTimeout(r, 1500));
        home = await evalProfilePort(s.debugPort, `window.ensureInCapital ? window.ensureInCapital(120000) : { success: true }`, 130000);
      }
      if (!(home && home.result && home.result.success)) {
        const errDetail = (home && home.result && home.result.error) || (home && home.error) || 'ไม่ทราบสาเหตุ';
        return { ok: false, homeChannel: null, error: `ยังไม่ถึงเมืองหลวง: ${errDetail}` };
      }
      const fromCh = await evalProfilePort(s.debugPort, `window.getCurrentChannel ? window.getCurrentChannel() : null`, 5000);
      const homeChannel = (fromCh && typeof fromCh.result === 'number') ? fromCh.result : null;
      if (isTaskAborted() || consolidationEarlyStop) return { ok: false, homeChannel, earlyStop: true };

      let bagMatchingQty = 0;
      let bagMatchingWeight = 0;
      if (tradeItemsEnabled) {
        const sellRes = await evalProfilePort(s.debugPort, `window.runConsolidationQuickSellTrash ? window.runConsolidationQuickSellTrash(28000) : { success: false }`, 32000);
        if (sellRes?.result?.sold) {
          logTask(`🧹 จอ ${s.name}: แวะขายขยะเคลียร์กระเป๋าแล้ว (น้ำหนัก ${sellRes.result.weight}/${sellRes.result.weightLimit})`, 'info');
        }
        logTask(`📦 จอ ${s.name}: เปิดคลังเบิกไอเทม (${tradeItemsList.join(', ')})...`, 'info');
        const wdRes = await evalProfilePort(
          s.debugPort,
          `window.withdrawConsolidationItemsFromStorage ? window.withdrawConsolidationItemsFromStorage(${JSON.stringify(tradeItemsList)}) : { success: false, error: 'No withdraw helper' }`,
          40000
        );
        const wd = wdRes?.result || {};
        if (wd.success === false) {
          logTask(`⚠️ จอ ${s.name}: เบิกไอเทมจากคลังไม่สำเร็จ (${wd.error || 'ไม่ทราบสาเหตุ'})`, 'warning');
          const fallbackBag = await evalProfilePort(
            s.debugPort,
            `window.getConsolidationMatchingBagItems ? window.getConsolidationMatchingBagItems(${JSON.stringify(tradeItemsList)}) : { totalQty: 0, totalWeight: 0 }`,
            4000
          );
          bagMatchingQty = Number(fallbackBag?.result?.totalQty) || 0;
          bagMatchingWeight = Number(fallbackBag?.result?.totalWeight) || 0;
        } else {
          bagMatchingQty = Number(wd.bagMatchingQty) || 0;
          bagMatchingWeight = Number(wd.bagMatchingWeight) || 0;
        }
        if (wd.withdrawnQty > 0) {
          logTask(`📦 จอ ${s.name}: เบิกไอเทมจากคลังสำเร็จ +${wd.withdrawnQty} ชิ้น (รวมในกระเป๋า ${bagMatchingQty} ชิ้น, น้ำหนัก ${wd.weight}/${wd.weightLimit})`, 'success');
        } else if (bagMatchingQty > 0) {
          logTask(`🎒 จอ ${s.name}: มีไอเทมในกระเป๋าพร้อมเทรด ${bagMatchingQty} ชิ้น (ไม่มีเพิ่มในคลัง)`, 'info');
        } else if (wd.success !== false) {
          logTask(`ℹ️ จอ ${s.name}: ไม่มีไอเทม (${tradeItemsList.join(', ')}) ในคลังหรือในกระเป๋า`, 'info');
        }

        const sLiveNow = await queryClientState(s.debugPort);
        const zenyNow = (sLiveNow && typeof sLiveNow.zeny === 'number') ? sLiveNow.zeny : 0;
        if (calcSenderTransferZeny(zenyNow) <= 0 && bagMatchingQty <= 0) {
          return { ok: true, nothingToTrade: true, homeChannel, bagMatchingQty: 0, bagMatchingWeight: 0 };
        }
      }

      if (isTaskAborted() || consolidationEarlyStop) return { ok: false, homeChannel, earlyStop: true };
      logTask(`🔄 จอ ${s.name} เตรียมย้ายไป CH ${targetChannel}...`, 'info');
      const mv = await evalProfilePort(s.debugPort, `window.moveToChannel ? window.moveToChannel(${targetChannel}, 38000) : (window.switchChannel ? window.switchChannel(${targetChannel}) : null)`, 42000);
      const there = mv && mv.result && mv.result.success;
      if (!there) {
        // Do NOT fail/skip here: defer channel alignment to live sync when it's this sender's actual turn!
        logTask(`ℹ️ จอ ${s.name} ยังย้ายไป CH ${targetChannel} ล่วงหน้าไม่ได้ (${(mv && mv.result && mv.result.error) || 'ติดคูลดาวน์/เต็ม'}) — จะซิงค์แชนเนลให้อีกครั้งเมื่อถึงคิวเทรดจริง`, 'info');
        return { ok: true, channelSwitchDeferred: true, homeChannel, bagMatchingQty, bagMatchingWeight };
      }
      if (isTaskAborted() || consolidationEarlyStop) return { ok: false, homeChannel, earlyStop: true };
      await new Promise(r => setTimeout(r, 1200));
      if (isTaskAborted() || consolidationEarlyStop) return { ok: false, homeChannel, earlyStop: true };
      const rPosRes = await evalProfilePort(receiverProfile.debugPort, `(() => {
        const r = typeof window.getGameRoom === 'function' ? window.getGameRoom() : null;
        const me = r && r.state && r.state.players && r.state.players.get ? r.state.players.get(r.sessionId) : null;
        return me && Number.isFinite(me.x) && Number.isFinite(me.y) ? { x: Math.round(me.x), y: Math.round(me.y) } : { x: 1664, y: 1968 };
      })()`, 4000);
      const recvPos = (rPosRes && rPosRes.result && Number.isFinite(rPosRes.result.x)) ? rPosRes.result : { x: 1664, y: 1968 };
      // Quick prefetch walk (max 9s) so we never hang 45s on stale coordinates before our turn
      await evalProfilePort(s.debugPort, `(async () => {
        if (typeof window.closeShopUI === 'function') window.closeShopUI();
        if (typeof window.sendNpcClose === 'function') window.sendNpcClose();
        const want = ${JSON.stringify(receiverCharName)}.trim().toLowerCase();
        const hintX = ${recvPos.x}, hintY = ${recvPos.y}, nearPx = 92, maxMs = 9000;
        const start = Date.now();
        let lastSend = 0;
        while (Date.now() - start < maxMs) {
          const room = typeof window.getGameRoom === 'function' ? window.getGameRoom() : null;
          const players = room && room.state && room.state.players;
          const me = players && players.get ? players.get(room.sessionId) : null;
          let target = null;
          if (players && players.forEach) players.forEach(p => { if (!target && p && String(p.name || '').trim().toLowerCase() === want) target = p; });
          if (me && target) {
            const dist = Math.hypot((me.x || 0) - (target.x || 0), (me.y || 0) - (target.y || 0));
            if (dist <= nearPx) return { success: true, distance: Math.round(dist) };
            if (Date.now() - lastSend > 1800) {
              lastSend = Date.now();
              room.send('move_to', { x: target.x, y: target.y });
            }
          } else if (me && Number.isFinite(hintX) && Number.isFinite(hintY)) {
            const distHint = Math.hypot((me.x || 0) - hintX, (me.y || 0) - hintY);
            if (distHint <= nearPx) return { success: true, reachedHint: true };
            if (Date.now() - lastSend > 1800) {
              lastSend = Date.now();
              room.send('move_to', { x: hintX, y: hintY });
            }
          }
          await new Promise(r => setTimeout(r, 400));
        }
        return { success: true };
      })()`, 12000).catch(() => {});
      return { ok: true, homeChannel, bagMatchingQty, bagMatchingWeight };
    };

    // Live Channel & Proximity Sync right before trade (and before retry attempt 2)
    const syncSenderAndReceiverForTrade = async (s, sCharName) => {
      // 1. Ensure both are in Capital and all dialogs closed
      await Promise.all([
        evalProfilePort(receiverProfile.debugPort, `window.ensureInCapital ? window.ensureInCapital(40000) : { success: true }`, 45000),
        evalProfilePort(s.debugPort, `window.ensureInCapital ? window.ensureInCapital(40000) : { success: true }`, 45000)
      ]);
      // 2. Check live channels of Receiver and Sender
      const [rChRes, sChRes] = await Promise.all([
        evalProfilePort(receiverProfile.debugPort, `window.getCurrentChannel ? window.getCurrentChannel() : null`, 4000),
        evalProfilePort(s.debugPort, `window.getCurrentChannel ? window.getCurrentChannel() : null`, 4000)
      ]);
      let rCh = (rChRes && typeof rChRes.result === 'number' && rChRes.result > 0) ? rChRes.result : targetChannel;
      let sCh = (sChRes && typeof sChRes.result === 'number' && sChRes.result > 0) ? sChRes.result : null;
      targetChannel = rCh;
      task.targetChannel = rCh;

      if (sCh !== rCh) {
        logTask(`🔄 ซิงค์แชนเนล: ย้ายจอ ${s.name} (CH ${sCh || '?'}) มาหาตัวรับที่ CH ${rCh}...`, 'info');
        const mvSender = await evalProfilePort(s.debugPort, `window.moveToChannel ? window.moveToChannel(${rCh}, 35000) : null`, 40000);
        const sChAfterRes = await evalProfilePort(s.debugPort, `window.getCurrentChannel ? window.getCurrentChannel() : null`, 4000);
        sCh = (sChAfterRes && typeof sChAfterRes.result === 'number' && sChAfterRes.result > 0) ? sChAfterRes.result : sCh;
        if (sCh !== rCh && sCh && sCh > 0) {
          logTask(`🔄 CH ${rCh} เข้าไม่ได้ (${mvSender?.result?.error || 'เต็ม/คูลดาวน์'}) -> ย้ายตัวรับเงิน (${receiverCharName}) ไปหาที่ CH ${sCh} แทน!`, 'warning');
          await evalProfilePort(receiverProfile.debugPort, `window.moveToChannel ? window.moveToChannel(${sCh}, 35000) : null`, 40000);
          await new Promise(r => setTimeout(r, 1500));
          const rChAfterRes = await evalProfilePort(receiverProfile.debugPort, `window.getCurrentChannel ? window.getCurrentChannel() : null`, 4000);
          if (rChAfterRes && typeof rChAfterRes.result === 'number' && rChAfterRes.result > 0) {
            if (activeConsolidationChannels.get(targetChannel) === taskId) activeConsolidationChannels.delete(targetChannel);
            rCh = rChAfterRes.result;
            targetChannel = rCh;
            task.targetChannel = rCh;
            activeConsolidationChannels.set(targetChannel, taskId);
            syncConsolidationGlobalState();
          }
        }
      }

      // 3. Walk Sender and Receiver within trade range (<= 88px / < 3 tiles)
      const rPosRes = await evalProfilePort(receiverProfile.debugPort, `(() => {
        if (typeof window.closeShopUI === 'function') window.closeShopUI();
        if (typeof window.sendNpcClose === 'function') window.sendNpcClose();
        const r = typeof window.getGameRoom === 'function' ? window.getGameRoom() : null;
        const me = r && r.state && r.state.players && r.state.players.get ? r.state.players.get(r.sessionId) : null;
        return me && Number.isFinite(me.x) && Number.isFinite(me.y) ? { x: Math.round(me.x), y: Math.round(me.y) } : { x: 1664, y: 1968 };
      })()`, 4000);
      const recvPos = (rPosRes && rPosRes.result && Number.isFinite(rPosRes.result.x)) ? rPosRes.result : { x: 1664, y: 1968 };

      const walkRes = await evalProfilePort(s.debugPort, `(async () => {
        if (typeof window.closeShopUI === 'function') window.closeShopUI();
        if (typeof window.sendNpcClose === 'function') window.sendNpcClose();
        const want = ${JSON.stringify(receiverCharName)}.trim().toLowerCase();
        const hintX = ${recvPos.x}, hintY = ${recvPos.y}, nearPx = 88, maxMs = 14000;
        const start = Date.now();
        let lastSend = 0, seen = false, lastDist = 9999;
        while (Date.now() - start < maxMs) {
          const room = typeof window.getGameRoom === 'function' ? window.getGameRoom() : null;
          const players = room && room.state && room.state.players;
          const me = players && players.get ? players.get(room.sessionId) : null;
          let target = null;
          if (players && players.forEach) players.forEach(p => { if (!target && p && String(p.name || '').trim().toLowerCase() === want) target = p; });
          if (me && target) {
            seen = true;
            const dist = Math.hypot((me.x || 0) - (target.x || 0), (me.y || 0) - (target.y || 0));
            lastDist = Math.round(dist);
            if (dist <= nearPx) return { success: true, distance: lastDist, seen: true };
            if (Date.now() - lastSend > 1500) {
              lastSend = Date.now();
              room.send('move_to', { x: target.x, y: target.y });
            }
          } else if (me && Number.isFinite(hintX) && Number.isFinite(hintY)) {
            const distHint = Math.hypot((me.x || 0) - hintX, (me.y || 0) - hintY);
            lastDist = Math.round(distHint);
            if (Date.now() - lastSend > 1500) {
              lastSend = Date.now();
              room.send('move_to', { x: hintX, y: hintY });
            }
          }
          await new Promise(r => setTimeout(r, 350));
        }
        return { success: false, seen, distance: lastDist };
      })()`, 17000);

      // If still not within 88px, have Receiver also step toward Sender so they meet!
      if (!(walkRes && walkRes.result && walkRes.result.success)) {
        await evalProfilePort(receiverProfile.debugPort, `(async () => {
          const want = ${JSON.stringify(sCharName)}.trim().toLowerCase();
          const room = typeof window.getGameRoom === 'function' ? window.getGameRoom() : null;
          const players = room && room.state && room.state.players;
          const me = players && players.get ? players.get(room.sessionId) : null;
          let target = null;
          if (players && players.forEach) players.forEach(p => { if (!target && p && String(p.name || '').trim().toLowerCase() === want) target = p; });
          if (me && target) {
            const dist = Math.hypot((me.x || 0) - (target.x || 0), (me.y || 0) - (target.y || 0));
            if (dist > 80) {
              room.send('move_to', { x: target.x, y: target.y });
              await new Promise(r => setTimeout(r, 1800));
            }
          }
          return true;
        })()`, 4000).catch(() => {});
      }
    };

    // Release sender immediately to start its bot and walk/warp out of Capital back to its farm map without blocking the queue for 60s
    const releaseSender = async (s, homeChannel) => {
      activeConsolidationProfiles.delete(s.id);
      syncConsolidationGlobalState();
      await evalProfilePort(s.debugPort, startBotJs, 5000).catch(() => {});
      restarted.add(s.id);
      logTask(`▶️ จอ ${s.name} เริ่มบอทเดินทางกลับไปฟาร์มทันที`, 'success');
      if (homeChannel && homeChannel !== targetChannel) {
        await evalProfilePort(s.debugPort, `(() => {
          window.__ncPendingChannelSpread = {
            reason: 'post_consolidation',
            preferredChannel: ${homeChannel},
            avoidChannel: ${targetChannel},
            setAt: Date.now()
          };
          window.__ncLeastChannelLockedCh = null;
          return true;
        })()`, 4000).catch(() => {});
        // Non-blocking background channel restore if cooldown is already clear
        setTimeout(() => {
          evalProfilePort(s.debugPort, `(() => {
            if (!window.__isConsolidating && typeof window.isInCapital === 'function' && !window.isInCapital() && typeof window.moveToChannel === 'function') {
              window.moveToChannel(${homeChannel}, 25000);
            }
          })()`, 4000).catch(() => {});
        }, 12000);
      }
    };

    // Helper: check Receiver bag weight and deposit matching items to Receiver's storage if needed
    const ensureReceiverWeightReady = async (incomingWeight = 0) => {
      if (!tradeItemsEnabled) return Infinity;
      const rStat = await evalProfilePort(receiverProfile.debugPort, `(() => {
        const inv = (typeof window.__readAuthoritativeBagInventory === 'function' ? window.__readAuthoritativeBagInventory() : window.__latestInventory) || {};
        const live = (typeof window.getLiveCharacterData === 'function' && window.getLiveCharacterData()) || {};
        const room = (typeof window.getGameRoom === 'function') ? window.getGameRoom() : null;
        const me = room && room.state && room.state.players && room.state.players.get ? room.state.players.get(room.sessionId) : null;
        const pos = (me && Number.isFinite(me.x) && Number.isFinite(me.y)) ? { x: Number(me.x), y: Number(me.y) } : null;
        const m = (typeof window.getConsolidationMatchingBagItems === 'function')
          ? window.getConsolidationMatchingBagItems(${JSON.stringify(tradeItemsList)})
          : { totalQty: 0, totalWeight: 0 };
        return {
          weight: Number(inv.weight ?? live.weight) || 0,
          weightLimit: Number(inv.weightLimit ?? live.weightLimit) || 2000,
          matchingQty: m.totalQty,
          pos
        };
      })()`, 5000);
      const st = rStat?.result || { weight: 0, weightLimit: 2000, matchingQty: 0, pos: null };
      const avail = Math.max(0, st.weightLimit - st.weight - 25);
      const heavyRatio = st.weightLimit > 0 ? (st.weight / st.weightLimit) : 0;
      if (st.matchingQty > 0 && (heavyRatio >= 0.65 || incomingWeight > avail)) {
        logTask(`📥 กระเป๋าตัวรับเงิน (${receiverCharName}) เริ่มหนัก (${st.weight}/${st.weightLimit}) -> เดินไปฝากไอเทมเข้าคลังก่อนรับเทรด...`, 'info');
        const dep = await evalProfilePort(
          receiverProfile.debugPort,
          `window.depositConsolidationItemsToStorage ? window.depositConsolidationItemsToStorage(${JSON.stringify(tradeItemsList)}, ${JSON.stringify(st.pos)}) : { success: false }`,
          35000
        );
        if (dep?.result?.success) {
          logTask(`✅ ตัวรับเงินฝากไอเทมเข้าคลังแล้ว ${dep.result.depositedQty} ชิ้น (น้ำหนักเหลือ ${dep.result.weight}/${dep.result.weightLimit})`, 'success');
          return Math.max(0, (Number(dep.result.weightLimit) || 2000) - (Number(dep.result.weight) || 0) - 25);
        }
      }
      return avail;
    };

    const prep = new Map();
    const startPrep = (s) => { if (s && !prep.has(s.id) && !consolidationEarlyStop) prep.set(s.id, prepareSender(s).catch(e => ({ ok: false, error: e.message }))); };
    queue.slice(0, SENDER_SLOTS).forEach(startPrep);

    for (let i = 0; i < queue.length; i++) {
      if (isTaskAborted()) throw new Error('ผู้ใช้ยกเลิกการรวมเงิน');
      if (consolidationEarlyStop) break;
      const sender = queue[i];
      task.currentSender = sender.name;
      setTaskStep(4, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}กำลังเทรดลำดับที่ ${i + 1}/${queue.length}: ${sender.name} -> ${receiverProfile.name} (CH ${targetChannel})...`);
      logTask(`----------------------------------------`, 'info');
      logTask(`▶️ ลำดับที่ ${i + 1}/${queue.length}: จอ ${sender.name}...`, 'info');
      startPrep(sender);
      const ready = await prep.get(sender.id);
      if (consolidationEarlyStop || (ready && ready.earlyStop)) {
        await releaseSender(sender, ready && ready.homeChannel);
        break;
      }

      const senderLive = await queryClientState(sender.debugPort);
      const senderCharName = senderLive?.charName || sender.name;
      const curZeny = (senderLive && typeof senderLive.zeny === 'number') ? senderLive.zeny : 0;
      const zenyToTransfer = calcSenderTransferZeny(curZeny);

      if (ready && ready.nothingToTrade) {
        logTask(`⏭️ จอ ${sender.name} (${senderCharName}): ไม่มีเงินเกินสำรองและไม่มีไอเทมในคลัง/กระเป๋า -> ข้ามและกลับไปฟาร์ม`, 'warning');
        markSenderCompleted(sender.id);
        await releaseSender(sender, ready.homeChannel);
        startPrep(queue[i + SENDER_SLOTS]);
        continue;
      }

      let senderItemsQty = Number(ready && ready.bagMatchingQty) || 0;
      let senderItemsWeight = Number(ready && ready.bagMatchingWeight) || 0;
      if (tradeItemsEnabled) {
        const bagCheck = await evalProfilePort(
          sender.debugPort,
          `window.getConsolidationMatchingBagItems ? window.getConsolidationMatchingBagItems(${JSON.stringify(tradeItemsList)}) : { totalQty: 0, totalWeight: 0 }`,
          4000
        );
        if (bagCheck?.result) {
          senderItemsQty = Number(bagCheck.result.totalQty) || 0;
          senderItemsWeight = Number(bagCheck.result.totalWeight) || 0;
        }
      }

      if (!ready || !ready.ok || (zenyToTransfer <= 0 && senderItemsQty <= 0)) {
        logTask(`⚠️ จอ ${sender.name}: ${(ready && ready.error) || 'ไม่มีเงินหรือไอเทมให้โอน'} — ข้าม`, 'error');
        await releaseSender(sender, ready && ready.homeChannel);
        startPrep(queue[i + SENDER_SLOTS]);
        continue;
      }

      // Ensure Receiver has enough free weight BEFORE syncing positions and initiating trade
      const receiverAvailWeight = tradeItemsEnabled && senderItemsQty > 0
        ? await ensureReceiverWeightReady(senderItemsWeight)
        : null;

      let attempt = 0, movedZeny = 0, movedItems = 0, lastErr = '';
      while (attempt < 2 && movedZeny <= 0 && movedItems <= 0) {
        attempt++;
        if (isTaskAborted()) throw new Error('ผู้ใช้ยกเลิกการรวมเงิน');
        // Always verify same channel + close proximity right before sending trade request!
        await syncSenderAndReceiverForTrade(sender, senderCharName);

        logTask(`👑 ตัวรับเงิน (${receiverCharName}) รอรับคำขอเทรดจาก '${senderCharName}'${attempt > 1 ? ' (ลองใหม่ครั้งที่ 2)' : ''}...`, 'info');
        await evalProfilePort(receiverProfile.debugPort, `(() => {
          if (typeof window.setupReceiverTradeWatcher === 'function') {
            Promise.resolve(window.setupReceiverTradeWatcher(${JSON.stringify(senderCharName)}, 45000)).catch(() => {});
          }
          return { success: true };
        })()`, 5000);
        await new Promise(r => setTimeout(r, 350));

        const itemOfferNote = (tradeItemsEnabled && senderItemsQty > 0) ? ` + ไอเทม ${senderItemsQty} ชิ้น` : '';
        logTask(`📤 จอ ${sender.name} (${senderCharName}) ส่งคำขอเทรดเงิน ${zenyToTransfer.toLocaleString()} z${itemOfferNote}...`, 'info');
        const tradeRes = await evalProfilePort(sender.debugPort, `
          (async () => {
            if (typeof window.executeSenderTrade === 'function') {
              return await window.executeSenderTrade(
                ${JSON.stringify(receiverCharName)},
                ${zenyToTransfer},
                38000,
                ${tradeItemsEnabled ? JSON.stringify(tradeItemsList) : 'null'},
                ${typeof receiverAvailWeight === 'number' && Number.isFinite(receiverAvailWeight) ? receiverAvailWeight : 'null'}
              );
            }
            return { success: false, error: 'No executeSenderTrade function' };
          })()
        `, 44000);
        await new Promise(r => setTimeout(r, 1200));
        const after = await queryClientState(sender.debugPort);
        const afterZeny = (after && typeof after.zeny === 'number') ? after.zeny : null;
        movedZeny = afterZeny === null ? 0 : Math.max(0, curZeny - afterZeny);
        movedItems = Number(tradeRes?.result?.transferredItemsQty) || 0;
        if (tradeItemsEnabled && senderItemsQty > 0 && movedItems === 0) {
          const afterBag = await evalProfilePort(
            sender.debugPort,
            `window.getConsolidationMatchingBagItems ? window.getConsolidationMatchingBagItems(${JSON.stringify(tradeItemsList)}) : { totalQty: 0 }`,
            4000
          );
          if (afterBag?.result && typeof afterBag.result.totalQty === 'number') {
            movedItems = Math.max(0, senderItemsQty - afterBag.result.totalQty);
          }
        }
        lastErr = tradeRes?.result?.error || tradeRes?.error || '';
        if (movedZeny > 0 || movedItems > 0) break;
        if (tradeRes?.result?.success && afterZeny === null) { movedZeny = zenyToTransfer; break; }
        if (afterZeny === null || /No executeSenderTrade/.test(lastErr)) break;
        if (attempt < 2) {
          logTask(`⚠️ จอ ${sender.name} เทรดไม่สำเร็จ (${lastErr || 'เงิน/ไอเทมไม่ลด'}) — กำลังจัดตำแหน่งและลองใหม่อีก 1 ครั้ง`, 'warning');
          await new Promise(r => setTimeout(r, 2200));
        }
      }

      if (movedZeny > 0 || movedItems > 0) {
        groupTransferredZeny += movedZeny;
        groupTransferredItems += movedItems;
        task.transferredZeny = groupTransferredZeny;
        task.transferredItems = groupTransferredItems;
        consolidationState.totalTransferredZeny += movedZeny;
        consolidationState.totalTransferredItems += movedItems;
        markSenderCompleted(sender.id);
        const parts = [];
        if (movedZeny > 0) parts.push(`เงิน ${movedZeny.toLocaleString()} z`);
        if (movedItems > 0) parts.push(`ไอเทม ${movedItems.toLocaleString()} ชิ้น`);
        logTask(`✅ โอนจาก [${senderCharName}] ให้ [${receiverCharName}] สำเร็จ: ${parts.join(' + ')}`, 'success');
      } else {
        logTask(`⚠️ จอ ${sender.name} (${senderCharName}) เทรดไม่สำเร็จ: ${lastErr || 'เงิน/ไอเทมไม่ลด'} — ข้ามไปจอถัดไป`, 'error');
      }
      evalProfilePort(receiverProfile.debugPort, `window.stopReceiverTradeWatcher ? window.stopReceiverTradeWatcher() : null`, 3000);
      await releaseSender(sender, ready.homeChannel);

      if (premiumGoal && typeof premiumGoal.onAfterSenderTrade === 'function') {
        if (movedZeny > 0 || i === queue.length - 1) {
          logTask(`💎 ตัวรับเงิน (${receiverCharName}) กำลังนำเงินที่รวมได้ไปซื้อ Token / ต่ออายุ VIP...`, 'info');
          setTaskStep(4, `ตัวรับเงิน (${receiverCharName}) กำลังซื้อ Token / ต่ออายุ VIP...`);
        }
        try {
          const pgRes = await premiumGoal.onAfterSenderTrade(receiverProfile, {
            movedZeny,
            totalTransferredZeny: groupTransferredZeny,
            isLastSender: i === queue.length - 1,
            senderIndex: i,
            totalSenders: queue.length
          });
          if (pgRes && pgRes.bought > 0) {
            logTask(`🛒 ตัวรับเงิน (${receiverCharName}) ซื้อ Token ได้ +${pgRes.bought.toLocaleString()} เหรียญ (รวมมี ${Number(pgRes.tokens || 0).toLocaleString()} Token)`, 'success');
          }
          if (pgRes && pgRes.stopConsolidation) {
            premiumActivated = Boolean(pgRes.activated);
            consolidationEarlyStop = true;
            logTask(`🎉 ตัวรับเงิน (${receiverCharName}) ได้รับ VIP เรียบร้อยแล้ว! หยุดการรวมเงินของวงนี้และปล่อยจอที่เหลือกลับไปฟาร์มทันที`, 'success');
            break;
          }
        } catch (pgErr) {
          logTask(`⚠️ ตรวจสอบการซื้อ VIP หลังเทรด: ${pgErr.message}`, 'warning');
        }
      }

      startPrep(queue[i + SENDER_SLOTS]);
      await new Promise(r => setTimeout(r, 600));
    }

    if (consolidationEarlyStop && prep.size > 0) {
      for (const s of queue) {
        if (!restarted.has(s.id) && prep.has(s.id)) {
          try {
            const r = await prep.get(s.id);
            await releaseSender(s, r && r.homeChannel);
          } catch (e) {}
        }
      }
    }

    // If tradeItemsEnabled, have the Receiver deposit all collected items into its storage at the end of Step 4
    if (tradeItemsEnabled) {
      const endCheck = await evalProfilePort(
        receiverProfile.debugPort,
        `window.getConsolidationMatchingBagItems ? window.getConsolidationMatchingBagItems(${JSON.stringify(tradeItemsList)}) : { totalQty: 0 }`,
        5000
      );
      const endQty = Number(endCheck?.result?.totalQty) || 0;
      if (endQty > 0) {
        setTaskStep(4, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}ตัวรับเงิน (${receiverCharName}) กำลังนำไอเทมที่รับมา (${endQty} ชิ้น) ไปฝากเข้าคลัง...`);
        logTask(`📦 ตัวรับเงิน (${receiverCharName}) กำลังนำไอเทมที่รับมาทั้งหมด (${endQty} ชิ้น) ไปฝากเข้าคลัง...`, 'info');
        const endDep = await evalProfilePort(
          receiverProfile.debugPort,
          `window.depositConsolidationItemsToStorage ? window.depositConsolidationItemsToStorage(${JSON.stringify(tradeItemsList)}) : { success: false }`,
          35000
        );
        if (endDep?.result?.success) {
          logTask(`✅ ตัวรับเงิน (${receiverCharName}) ฝากไอเทมเข้าคลังเรียบร้อย (${endDep.result.depositedQty} ชิ้น)`, 'success');
        }
      }
    }

    // -------------------------------------------------------------
    // STEP 5: เสร็จสิ้นการโอนเงิน และสั่งเริ่มบอท (START BOT) ทุกจอกลับไปฟาร์ม
    // -------------------------------------------------------------
    setTaskStep(5, `${ipGroupBadgeText ? ipGroupBadgeText + ' · ' : ''}เสร็จสิ้นการรวมเงิน! กำลังเปิดบอทให้ทุกจอเดินทางกลับไปฟาร์ม...`);
    const summaryItemsText = groupTransferredItems > 0
      ? ` | ไอเทมรวม: ${groupTransferredItems.toLocaleString()} ชิ้น`
      : '';
    logTask(`🎉 รวมเงินเสร็จสมบูรณ์! ยอดโอนให้ ${receiverCharName}: ${groupTransferredZeny.toLocaleString()} z${summaryItemsText}`, 'success');
    logTask(`🚀 ขั้นตอนที่ 5/5: เริ่มสั่งเปิดบอท (START BOT) จอที่เหลือเพื่อเดินทางกลับไปฟาร์ม...`, 'info');

    for (const p of involvedProfiles.filter(x => !restarted.has(x.id))) {
      try {
        const startRes = await evalProfilePort(p.debugPort, startBotJs, 5000);
        if (startRes && startRes.result && startRes.result.success) {
          logTask(`▶️ สั่งเริ่มบอทหน้าจอ ${p.name} เดินทางกลับไปฟาร์มเรียบร้อย`, 'success');
        } else {
          logTask(`▶️ ส่งคำสั่งเริ่มบอทหน้าจอ ${p.name} สำเร็จ`, 'info');
        }
        await new Promise(r => setTimeout(r, 400));
      } catch(e) {
        logTask(`⚠️ ไม่สามารถเริ่มบอทจอ ${p.name}: ${e.message}`, 'warning');
      }
    }

    if (premiumGoal && typeof premiumGoal.onConsolidationFinished === 'function') {
      try {
        await premiumGoal.onConsolidationFinished({
          ok: true,
          activated: premiumActivated,
          totalTransferredZeny: groupTransferredZeny
        });
      } catch (e) {}
    }

    // Record summary for this IP group
    const summaryIdx = consolidationState.ipGroupSummaries.findIndex(x => x.ip === receiverIpKey);
    const summaryEntry = {
      ip: receiverIpKey,
      receiverId: receiverProfile.id,
      receiverName: receiverCharName,
      transferredZeny: groupTransferredZeny,
      transferredItems: groupTransferredItems,
      ok: true
    };
    if (summaryIdx >= 0) consolidationState.ipGroupSummaries[summaryIdx] = summaryEntry;
    else consolidationState.ipGroupSummaries.push(summaryEntry);

    return {
      ok: true,
      taskId,
      ip: receiverIpKey,
      receiverId: receiverProfile.id,
      receiverName: receiverCharName,
      groupTransferredZeny,
      groupTransferredItems
    };

  } catch (err) {
    logTask(`⛔ การรวมเงินหยุดทำงาน: ${err.message}`, 'error');
    if (premiumGoal && typeof premiumGoal.onConsolidationFinished === 'function') {
      try {
        await premiumGoal.onConsolidationFinished({
          ok: false,
          aborted: isTaskAborted(),
          activated: false,
          totalTransferredZeny: groupTransferredZeny,
          error: err.message
        });
      } catch (e) {}
    }
    const involvedProfiles = [receiverProfile, ...senderProfiles];
    for (const p of involvedProfiles) {
      try {
        evalProfilePort(p.debugPort, `(() => { window.__isConsolidating = false; window.__consolidationPending = false; if (typeof window.restoreKeptFarmMap === 'function') window.restoreKeptFarmMap(); })()`);
      } catch(e) {}
    }
    const summaryIdx = consolidationState.ipGroupSummaries.findIndex(x => x.ip === receiverIpKey);
    const summaryEntry = {
      ip: receiverIpKey,
      receiverId: receiverProfile.id,
      receiverName: task.receiverName || receiverProfile.name,
      transferredZeny: groupTransferredZeny,
      transferredItems: groupTransferredItems,
      ok: false
    };
    if (summaryIdx >= 0) consolidationState.ipGroupSummaries[summaryIdx] = summaryEntry;
    else consolidationState.ipGroupSummaries.push(summaryEntry);

    return { ok: false, taskId, ip: receiverIpKey, error: err.message, groupTransferredZeny, groupTransferredItems };
  } finally {
    activeConsolidationTasks.delete(taskId);
    if (activeConsolidationProfiles.get(receiverProfile.id) === taskId) {
      activeConsolidationProfiles.delete(receiverProfile.id);
    }
    for (const s of senderProfiles) {
      if (activeConsolidationProfiles.get(s.id) === taskId) {
        activeConsolidationProfiles.delete(s.id);
      }
    }
    for (const [ch, tid] of activeConsolidationChannels.entries()) {
      if (tid === taskId) activeConsolidationChannels.delete(ch);
    }
    syncConsolidationGlobalState();
    if (activeConsolidationTasks.size === 0) {
      consolidationState.running = false;
      consolidationState.endTime = Date.now();
      if (isTaskAborted()) {
        consolidationState.status = 'stopped';
        consolidationState.step = 'ยกเลิกการรวมเงินเรียบร้อยแล้ว';
      } else {
        consolidationState.status = 'completed';
        consolidationState.stepIndex = 5;
        consolidationState.step = `เสร็จสิ้นการรวมเงินและเริ่มบอทกลับฟาร์มเรียบร้อย! (รวม ${consolidationState.totalTransferredZeny.toLocaleString()} z)`;
      }
    }
  }
}

async function runIpGroupsConsolidationWorkflow(groups, keepZeny = 0, tradeItemsOpts = null) {
  const validGroups = Array.isArray(groups)
    ? groups
        .filter(g => g && g.receiverProfileId && !activeConsolidationProfiles.has(g.receiverProfileId) && !isProfileActivelyRunningAutoFarm(g.receiverProfileId) && Array.isArray(g.senderProfileIds))
        .map(g => ({
          ...g,
          senderProfileIds: g.senderProfileIds.filter(sid => sid && !activeConsolidationProfiles.has(sid) && !isProfileActivelyRunningAutoFarm(sid))
        }))
        .filter(g => g.senderProfileIds.length > 0)
    : [];
  if (validGroups.length === 0) return;

  const savedItemCfg = loadConsolidationItemSettings();
  const tradeItemsEnabled = (tradeItemsOpts && typeof tradeItemsOpts.enabled === 'boolean')
    ? tradeItemsOpts.enabled
    : Boolean(savedItemCfg.tradeOnConsolidate);
  const tradeItemsList = (tradeItemsOpts && Array.isArray(tradeItemsOpts.items) && tradeItemsOpts.items.length > 0)
    ? sanitizeConsolidationItemsList(tradeItemsOpts.items)
    : sanitizeConsolidationItemsList(savedItemCfg.items);

  consolidationAborted = false;
  if (activeConsolidationTasks.size === 0) {
    consolidationState.completedSenders = [];
    consolidationState.totalTransferredZeny = 0;
    consolidationState.totalTransferredItems = 0;
    consolidationState.ipGroupSummaries = [];
    consolidationState.logs = [];
    consolidationState.startTime = Date.now();
  }
  consolidationState.running = true;
  consolidationState.sameIpOnly = true;
  consolidationState.ipGroupMode = true;
  consolidationState.totalIpGroups = validGroups.length + activeConsolidationTasks.size;
  consolidationState.status = 'running';
  consolidationState.tradeItemsEnabled = tradeItemsEnabled;
  consolidationState.tradeItemsList = tradeItemsList;
  consolidationState.endTime = 0;

  addConsolidationLog(`🌐 เริ่มต้นระบบรวมเงินแบบ Multi-Task แยกตามวง IP พร้อมกัน (${validGroups.length} วง IP — แยก Channel อัตโนมัติไม่ให้ชนกัน)`, 'info');

  await Promise.all(validGroups.map(async (g, idx) => {
    if (idx > 0) await new Promise(r => setTimeout(r, idx * 450));
    if (consolidationAborted) return;
    const ipLabel = g.ip || getProfileIpGroupKey(g.receiverProfileId);
    addConsolidationLog(`🛡️ เริ่มวง IP ที่ ${idx + 1}/${validGroups.length}: [${ipLabel}] (ผู้โอน ${g.senderProfileIds.length} จอ)`, 'info');
    await runConsolidationWorkflow(g.receiverProfileId, g.senderProfileIds, keepZeny, {
      enabled: tradeItemsEnabled,
      items: tradeItemsList,
      sameIpOnly: true,
      roundHundredK: Boolean(tradeItemsOpts && tradeItemsOpts.roundHundredK),
      lobbyWaitAfterTrade: tradeItemsOpts ? (tradeItemsOpts.lobbyWaitAfterTrade !== false) : true,
      batchContext: {
        isSubBatch: true,
        sameIpOnly: true,
        groupIndex: idx + 1,
        totalGroups: validGroups.length,
        ip: ipLabel
      }
    });
  }));
}

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml"
};

// ==========================================
// CHARACTER PORTRAIT CACHE (game art proxied & stored on disk)
// ==========================================
const PORTRAIT_HOST = "play.nightcamp.app";
const PORTRAIT_DIR = path.join(__dirname, "data", "portraits");

// Only allow game class art: /art/classes/<name>.webp
function portraitPathFromSrc(src) {
  try {
    const u = new URL(src, `https://${PORTRAIT_HOST}`);
    if (u.hostname !== PORTRAIT_HOST) return null;
    if (!/^\/art\/classes\/[a-z0-9_-]+\.(webp|png)$/i.test(u.pathname)) return null;
    return u.pathname;
  } catch (e) {
    return null;
  }
}

function fetchPortrait(artPath) {
  const file = path.join(PORTRAIT_DIR, path.basename(artPath));
  if (fs.existsSync(file)) return Promise.resolve(file);
  return new Promise((resolve) => {
    https.get(`https://${PORTRAIT_HOST}${artPath}`, { timeout: 5000 }, (r) => {
      if (r.statusCode !== 200) { r.resume(); return resolve(null); }
      const chunks = [];
      r.on("data", c => chunks.push(c));
      r.on("end", () => {
        try {
          fs.mkdirSync(PORTRAIT_DIR, { recursive: true });
          fs.writeFileSync(file, Buffer.concat(chunks));
          resolve(file);
        } catch (e) { resolve(null); }
      });
    }).on("error", () => resolve(null)).on("timeout", function () { this.destroy(); resolve(null); });
  });
}


function runPowerShell(script) {
  return new Promise((resolve) => {
    const b64 = Buffer.from(script, 'utf16le').toString('base64');
    exec(`powershell -NoProfile -EncodedCommand ${b64}`, (err, stdout, stderr) => {
      resolve({ err, stdout, stderr, success: !err });
    });
  });
}

// Per-profile Zeny farming rate tracker (GP/M & GP/H — Gross income only, never deducting purchases/Tokens)
const ZENY_RATE_STATE_FILE = path.join(__dirname, "data", "zeny_rate_state.json");
const zenyRateTrackers = {};
let zenyRateStateDirty = false;
let lastProfilesZenyPollAt = 0;

function loadZenyRateState() {
  try {
    if (fs.existsSync(ZENY_RATE_STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ZENY_RATE_STATE_FILE, "utf8"));
      if (parsed && parsed.trackers && typeof parsed.trackers === "object") {
        const now = Date.now();
        const cutoff = now - 60 * 60 * 1000;
        for (const [pid, tr] of Object.entries(parsed.trackers)) {
          if (!tr || typeof tr !== "object") continue;
          if (now - (Number(tr.lastTime) || 0) > 6 * 60 * 60 * 1000) continue;
          const samples = Array.isArray(tr.samples)
            ? tr.samples.filter(s => s && typeof s.t === "number" && typeof s.gain === "number" && s.gain > 0 && s.t >= cutoff)
            : [];
          zenyRateTrackers[pid] = {
            charName: String(tr.charName || ""),
            startTime: Number(tr.startTime) || now,
            lastTime: Number(tr.lastTime) || now,
            lastZeny: typeof tr.lastZeny === "number" ? tr.lastZeny : null,
            lastGrossGained: typeof tr.lastGrossGained === "number" ? tr.lastGrossGained : null,
            totalGained: Math.max(0, Number(tr.totalGained) || 0),
            samples
          };
        }
      }
    }
  } catch (e) {}
}

function saveZenyRateStateNow() {
  try {
    fs.mkdirSync(path.dirname(ZENY_RATE_STATE_FILE), { recursive: true });
    const tmpFile = ZENY_RATE_STATE_FILE + ".tmp";
    fs.writeFileSync(tmpFile, JSON.stringify({ updatedAt: Date.now(), trackers: zenyRateTrackers }, null, 2), "utf8");
    fs.renameSync(tmpFile, ZENY_RATE_STATE_FILE);
    zenyRateStateDirty = false;
  } catch (e) {}
}

loadZenyRateState();
setInterval(() => {
  if (zenyRateStateDirty) saveZenyRateStateNow();
}, 10000);
process.on("exit", () => {
  if (zenyRateStateDirty) saveZenyRateStateNow();
});

function updateZenyRateTracker(profileId, liveState) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000; // 60-minute rolling window
  const cutoff = now - windowMs;
  if (!liveState || liveState.error || typeof liveState.zeny !== 'number') {
    const existing = zenyRateTrackers[profileId];
    if (!existing) return { gpm: 0, gph: 0, totalGained: 0, elapsedSec: 0 };
    if (Array.isArray(existing.samples) && existing.samples.length > 0 && existing.samples[0].t < cutoff) {
      existing.samples = existing.samples.filter(s => s.t >= cutoff);
    }
    const windowStart = Math.max(existing.startTime || now, cutoff);
    const elapsedMs = Math.max(0, (existing.lastTime || now) - windowStart);
    const effectiveMin = Math.max(elapsedMs / 60000, 0.25);
    const windowGain = Array.isArray(existing.samples) ? existing.samples.reduce((sum, s) => sum + s.gain, 0) : 0;
    const gpm = (elapsedMs >= 3000 && windowGain > 0) ? Math.round(windowGain / effectiveMin) : 0;
    return { gpm, gph: gpm * 60, totalGained: existing.totalGained || 0, elapsedSec: Math.round(Math.max(0, (existing.lastTime || now) - existing.startTime) / 1000) };
  }
  const z = liveState.zeny;
  const gross = (typeof liveState.grossZenyGained === 'number' && Number.isFinite(liveState.grossZenyGained)) ? liveState.grossZenyGained : null;
  const isConsolReceiver = Boolean(liveState.consolidationReceiverMode);
  const charName = liveState.charName || '';
  let tr = zenyRateTrackers[profileId];
  if (!tr || (charName && tr.charName && tr.charName !== charName)) {
    tr = zenyRateTrackers[profileId] = {
      charName,
      startTime: now,
      lastTime: now,
      lastZeny: z,
      lastGrossGained: gross,
      totalGained: 0,
      samples: []
    };
    zenyRateStateDirty = true;
  } else {
    if (charName && !tr.charName) {
      tr.charName = charName;
      zenyRateStateDirty = true;
    }
    let gainDelta = 0;
    if (gross !== null) {
      if (typeof tr.lastGrossGained === 'number' && gross >= tr.lastGrossGained) {
        gainDelta = gross - tr.lastGrossGained;
      } else if (typeof tr.lastGrossGained === 'number' && gross > 0 && gross < tr.lastGrossGained) {
        // Client page reloaded and already accumulated new gross Zeny since reload
        gainDelta = gross;
      } else if (tr.lastGrossGained == null && typeof tr.lastZeny === 'number') {
        // First time attaching gross tracker to an already-tracked profile
        const rawDelta = z - tr.lastZeny;
        if (rawDelta > 0 && !isConsolReceiver) gainDelta = rawDelta;
      }
      if (tr.lastGrossGained !== gross) {
        tr.lastGrossGained = gross;
        zenyRateStateDirty = true;
      }
    } else if (typeof tr.lastZeny === 'number') {
      const rawDelta = z - tr.lastZeny;
      if (rawDelta > 0 && !isConsolReceiver) {
        gainDelta = rawDelta;
      }
    }
    if (tr.lastZeny !== z) {
      tr.lastZeny = z;
      zenyRateStateDirty = true;
    }
    tr.lastTime = now;
    if (gainDelta > 0 && !isConsolReceiver) {
      tr.totalGained += gainDelta;
      tr.samples.push({ t: now, gain: gainDelta });
      zenyRateStateDirty = true;
    }
  }
  if (tr.samples.length > 0 && tr.samples[0].t < cutoff) {
    tr.samples = tr.samples.filter(s => s.t >= cutoff);
  }
  const windowStart = Math.max(tr.startTime, cutoff);
  const elapsedMs = Math.max(0, now - windowStart);
  const windowGain = tr.samples.reduce((sum, s) => sum + s.gain, 0);
  let gpm = 0;
  if (elapsedMs >= 3000 && windowGain > 0) {
    const effectiveMin = Math.max(elapsedMs / 60000, 0.25);
    gpm = Math.round(windowGain / effectiveMin);
  }
  return {
    gpm,
    gph: gpm * 60,
    totalGained: tr.totalGained,
    elapsedSec: Math.round((now - tr.startTime) / 1000)
  };
}

let zenyBgPollInFlight = false;
setInterval(async () => {
  if (zenyBgPollInFlight) return;
  if (Date.now() - lastProfilesZenyPollAt < 4500) return;
  zenyBgPollInFlight = true;
  try {
    const profiles = loadProfiles();
    await Promise.all(profiles.map(async (p) => {
      if (!p || !p.debugPort) return;
      const proc = runningProcesses[p.id];
      const hasKnownProc = proc && isProcessAlive(proc.pid);
      const hasTracker = Boolean(zenyRateTrackers[p.id]);
      if (!hasKnownProc && !hasTracker && !browserMode.isOpen(p.id)) return;
      const liveState = await queryClientState(p.debugPort);
      if (liveState && !liveState.error && typeof liveState.zeny === "number") {
        updateZenyRateTracker(p.id, liveState);
      }
    }));
  } catch (e) {} finally {
    zenyBgPollInFlight = false;
  }
}, 4000);

// ==========================================
// PER-PROFILE & DAILY BANDWIDTH MONITOR (WebSocket + HTTP)
// ==========================================
const BANDWIDTH_STATS_FILE = path.join(__dirname, "data", "bandwidth_stats.json");
const bandwidthRateTrackers = {};
const bwProbeInstallCooldown = {};
let bandwidthStatsDirty = false;
let bandwidthStatsCache = null;

const BANDWIDTH_PROBE_INSTALL_JS = `(() => {
  if (typeof window.__pmGetBandwidth === 'function' && window.__pmBwState && window.__pmBwProbeVersion === 2) {
    return window.__pmGetBandwidth();
  }
  window.__pmBwProbeVersion = 2;
  const sessionId = Math.round((typeof performance !== 'undefined' && performance.timeOrigin) ? performance.timeOrigin : Date.now());
  const st = window.__pmBwState = window.__pmBwState || {
    sessionId,
    startedAt: Date.now(),
    wsRxBytes: 0,
    wsTxBytes: 0,
    wsRxPackets: 0,
    wsTxPackets: 0,
    httpRxBytes: 0,
    httpTxBytes: 0,
    httpRequests: 0,
    cachedRxBytes: 0,
    cachedRequests: 0,
    navCounted: false
  };
  if (typeof st.cachedRxBytes !== 'number') st.cachedRxBytes = 0;
  if (typeof st.cachedRequests !== 'number') st.cachedRequests = 0;

  function byteLen(data) {
    if (!data) return 0;
    if (typeof data.byteLength === 'number') return data.byteLength;
    if (data.buffer && typeof data.buffer.byteLength === 'number') return data.buffer.byteLength;
    if (typeof Blob !== 'undefined' && data instanceof Blob) return data.size || 0;
    if (typeof data === 'string') return data.length;
    return 0;
  }

  const STATIC_ASSET_RE = /\\.(?:png|webp|jpg|jpeg|gif|svg|avif|ico|mp3|ogg|wav|m4a|aac|flac|woff2|woff|ttf|otf|eot)(?:$|\\?)/i;

  function consumeResourceEntries(entries) {
    if (!entries || !entries.length) return;
    const localCacheOn = window.__pmLocalAssetCacheEnabled !== false;
    for (let i = 0; i < entries.length; i++) {
      const r = entries[i];
      if (!r) continue;
      const name = String(r.name || '');
      if (name.includes('127.0.0.1') || name.includes('localhost')) continue;
      const transfer = Number(r.transferSize) || 0;
      const encoded = Number(r.encodedBodySize) || 0;
      if (localCacheOn && STATIC_ASSET_RE.test(name)) {
        const saved = transfer > 0 ? transfer : encoded;
        if (saved > 0) {
          st.cachedRxBytes += saved;
          st.cachedRequests += 1;
        }
        continue;
      }
      if (transfer > 0) {
        st.httpRxBytes += transfer;
        st.httpTxBytes += 160;
        st.httpRequests += 1;
      } else if (encoded > 0 && (r.initiatorType === 'fetch' || r.initiatorType === 'xmlhttprequest')) {
        st.httpRxBytes += encoded + 120;
        st.httpTxBytes += 160;
        st.httpRequests += 1;
      }
    }
  }

  try {
    if (!st.navCounted && typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
      st.navCounted = true;
      consumeResourceEntries(performance.getEntriesByType('navigation'));
      consumeResourceEntries(performance.getEntriesByType('resource'));
      if (typeof performance.clearResourceTimings === 'function') {
        performance.clearResourceTimings();
      }
    }
  } catch (e) {}

  try {
    if (st.observer && typeof st.observer.disconnect === 'function') {
      st.observer.disconnect();
      st.observer = null;
    }
    if (typeof PerformanceObserver === 'function' && !st.observer) {
      const obs = new PerformanceObserver((list) => {
        try {
          consumeResourceEntries(list.getEntries());
          if (typeof performance.clearResourceTimings === 'function') {
            performance.clearResourceTimings();
          }
        } catch (e) {}
      });
      obs.observe({ type: 'resource', buffered: false });
      st.observer = obs;
    }
  } catch (e) {}

  function hookSocket(ws) {
    if (!ws || ws.__pmBwHooked) return;
    const url = String(ws.url || '');
    if (url.includes('127.0.0.1') || url.includes('localhost')) return;
    ws.__pmBwHooked = true;
    try {
      ws.addEventListener('message', (ev) => {
        const len = byteLen(ev && ev.data);
        if (len > 0) {
          st.wsRxBytes += len + 28;
          st.wsRxPackets += 1;
        }
      });
    } catch (e) {}
    try {
      const prevSend = ws.send;
      if (typeof prevSend === 'function') {
        ws.send = function(data) {
          try {
            const len = byteLen(data);
            if (len > 0) {
              st.wsTxBytes += len + 32;
              st.wsTxPackets += 1;
            }
          } catch (e) {}
          return prevSend.apply(this, arguments);
        };
      }
    } catch (e) {}
  }

  window.__pmHookSocketBandwidth = hookSocket;
  if (window.__gameSocket) hookSocket(window.__gameSocket);

  try {
    const wsProto = window.WebSocket && window.WebSocket.prototype;
    if (wsProto && !wsProto.__pmBwProtoHooked) {
      wsProto.__pmBwProtoHooked = true;
      const prevAdd = wsProto.addEventListener;
      if (typeof prevAdd === 'function') {
        wsProto.addEventListener = function(type, listener, options) {
          if (type === 'message' && !this.__pmBwHooked) {
            hookSocket(this);
          }
          return prevAdd.apply(this, arguments);
        };
      }
    }
  } catch (e) {}

  if (!st.watchTimer) {
    st.watchTimer = setInterval(() => {
      if (window.__gameSocket && !window.__gameSocket.__pmBwHooked) {
        hookSocket(window.__gameSocket);
      }
    }, 1000);
  }

  window.__pmGetBandwidth = function() {
    if (window.__gameSocket && !window.__gameSocket.__pmBwHooked) {
      hookSocket(window.__gameSocket);
    }
    const rxBytes = st.wsRxBytes + st.httpRxBytes;
    const txBytes = st.wsTxBytes + st.httpTxBytes;
    return {
      probeVersion: 2,
      sessionId: st.sessionId,
      rxBytes,
      txBytes,
      totalBytes: rxBytes + txBytes,
      wsRxBytes: st.wsRxBytes,
      wsTxBytes: st.wsTxBytes,
      httpRxBytes: st.httpRxBytes,
      httpTxBytes: st.httpTxBytes,
      cachedRxBytes: st.cachedRxBytes || 0,
      cachedRequests: st.cachedRequests || 0,
      wsRxPackets: st.wsRxPackets,
      wsTxPackets: st.wsTxPackets,
      httpRequests: st.httpRequests
    };
  };

  return window.__pmGetBandwidth();
})()`;

function loadBandwidthStats() {
  if (bandwidthStatsCache) return bandwidthStatsCache;
  const curHwid = typeof humanCheckSolver?.getMachineFingerprint === "function"
    ? humanCheckSolver.getMachineFingerprint()
    : "";
  try {
    if (fs.existsSync(BANDWIDTH_STATS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(BANDWIDTH_STATS_FILE, "utf8"));
      if (parsed && typeof parsed === "object") {
        // Anti-Clone HWID Guard: if bandwidth_stats.json came from another cloned PC, reset for this PC
        if (parsed.machineHwid && curHwid && parsed.machineHwid !== curHwid) {
          console.warn("[Anti-Clone Guard] 🛡️ ตรวจพบไฟล์สถิติแบนด์วิดท์ (bandwidth_stats.json) จากเครื่องอื่น -> รีเซ็ตตัวนับแบนด์วิดท์ใหม่สำหรับเครื่องนี้!");
          bandwidthStatsCache = { machineHwid: curHwid, updatedAt: Date.now(), lastSession: {}, daily: {} };
          bandwidthStatsDirty = true;
          saveBandwidthStatsNow();
          return bandwidthStatsCache;
        }
        bandwidthStatsCache = {
          machineHwid: curHwid || parsed.machineHwid || "",
          updatedAt: parsed.updatedAt || Date.now(),
          lastSession: (parsed.lastSession && typeof parsed.lastSession === "object") ? parsed.lastSession : {},
          daily: (parsed.daily && typeof parsed.daily === "object") ? parsed.daily : {}
        };
        if (!parsed.machineHwid && curHwid) {
          bandwidthStatsDirty = true;
        }
        return bandwidthStatsCache;
      }
    }
  } catch (e) {}
  bandwidthStatsCache = { machineHwid: curHwid, updatedAt: Date.now(), lastSession: {}, daily: {} };
  return bandwidthStatsCache;
}

function saveBandwidthStatsNow() {
  if (!bandwidthStatsCache) return;
  try {
    fs.mkdirSync(path.dirname(BANDWIDTH_STATS_FILE), { recursive: true });
    const keys = Object.keys(bandwidthStatsCache.daily || {}).sort();
    while (keys.length > 30) {
      const oldKey = keys.shift();
      delete bandwidthStatsCache.daily[oldKey];
    }
    if (!bandwidthStatsCache.machineHwid && typeof humanCheckSolver?.getMachineFingerprint === "function") {
      bandwidthStatsCache.machineHwid = humanCheckSolver.getMachineFingerprint();
    }
    bandwidthStatsCache.updatedAt = Date.now();
    const tmpFile = BANDWIDTH_STATS_FILE + ".tmp";
    fs.writeFileSync(tmpFile, JSON.stringify(bandwidthStatsCache, null, 2), "utf8");
    fs.renameSync(tmpFile, BANDWIDTH_STATS_FILE);
    bandwidthStatsDirty = false;
  } catch (e) {}
}

setInterval(() => {
  if (bandwidthStatsDirty) saveBandwidthStatsNow();
}, 10000);
process.on("exit", () => {
  if (bandwidthStatsDirty) saveBandwidthStatsNow();
});

async function updateBandwidthTracker(profileId, liveState, debugPort) {
  const store = loadBandwidthStats();
  const now = Date.now();
  const todayKey = getThaiDateKey(now);
  if (!store.daily[todayKey]) {
    store.daily[todayKey] = {
      date: todayKey,
      rxBytes: 0,
      txBytes: 0,
      totalBytes: 0,
      wsRxBytes: 0,
      wsTxBytes: 0,
      httpRxBytes: 0,
      httpTxBytes: 0,
      byProfile: {}
    };
  }
  const dayBucket = store.daily[todayKey];
  if (!dayBucket.byProfile[profileId]) {
    dayBucket.byProfile[profileId] = {
      rxBytes: 0,
      txBytes: 0,
      totalBytes: 0,
      wsRxBytes: 0,
      wsTxBytes: 0,
      httpRxBytes: 0,
      httpTxBytes: 0,
      activeSec: 0,
      updatedAt: now
    };
  }
  const profDaily = dayBucket.byProfile[profileId];

  if (liveState && !liveState.error && !liveState._cachedFallback && !liveState._syntheticLoading && (!liveState.bandwidth || liveState.bandwidth.probeVersion !== 2) && debugPort) {
    const lastTry = bwProbeInstallCooldown[debugPort] || 0;
    if (now - lastTry > 5000) {
      bwProbeInstallCooldown[debugPort] = now;
      try {
        const res = await evalProfilePort(debugPort, BANDWIDTH_PROBE_INSTALL_JS, 1500);
        if (res && res.success && res.result && typeof res.result.totalBytes === "number") {
          liveState.bandwidth = res.result;
        }
      } catch (e) {}
    }
  }

  const isOnline = Boolean(liveState && !liveState.error);
  const bw = (isOnline && liveState.bandwidth && typeof liveState.bandwidth.totalBytes === "number") ? liveState.bandwidth : null;

  if (bw) {
    const prevSess = store.lastSession[profileId];
    const sameSession = Boolean(
      prevSess &&
      prevSess.sessionId === bw.sessionId &&
      bw.rxBytes >= (prevSess.rxBytes || 0) &&
      bw.txBytes >= (prevSess.txBytes || 0)
    );

    const deltaRx = sameSession ? Math.max(0, bw.rxBytes - (prevSess.rxBytes || 0)) : Math.max(0, bw.rxBytes || 0);
    const deltaTx = sameSession ? Math.max(0, bw.txBytes - (prevSess.txBytes || 0)) : Math.max(0, bw.txBytes || 0);
    const deltaWsRx = sameSession ? Math.max(0, (bw.wsRxBytes || 0) - (prevSess.wsRxBytes || 0)) : Math.max(0, bw.wsRxBytes || 0);
    const deltaWsTx = sameSession ? Math.max(0, (bw.wsTxBytes || 0) - (prevSess.wsTxBytes || 0)) : Math.max(0, bw.wsTxBytes || 0);
    const deltaHttpRx = sameSession ? Math.max(0, (bw.httpRxBytes || 0) - (prevSess.httpRxBytes || 0)) : Math.max(0, bw.httpRxBytes || 0);
    const deltaHttpTx = sameSession ? Math.max(0, (bw.httpTxBytes || 0) - (prevSess.httpTxBytes || 0)) : Math.max(0, bw.httpTxBytes || 0);
    const deltaTotal = deltaRx + deltaTx;

    store.lastSession[profileId] = {
      sessionId: bw.sessionId,
      rxBytes: bw.rxBytes || 0,
      txBytes: bw.txBytes || 0,
      wsRxBytes: bw.wsRxBytes || 0,
      wsTxBytes: bw.wsTxBytes || 0,
      httpRxBytes: bw.httpRxBytes || 0,
      httpTxBytes: bw.httpTxBytes || 0,
      updatedAt: now
    };

    if (deltaTotal > 0) {
      profDaily.rxBytes = (profDaily.rxBytes || 0) + deltaRx;
      profDaily.txBytes = (profDaily.txBytes || 0) + deltaTx;
      profDaily.totalBytes = (profDaily.rxBytes || 0) + (profDaily.txBytes || 0);
      profDaily.wsRxBytes = (profDaily.wsRxBytes || 0) + deltaWsRx;
      profDaily.wsTxBytes = (profDaily.wsTxBytes || 0) + deltaWsTx;
      profDaily.httpRxBytes = (profDaily.httpRxBytes || 0) + deltaHttpRx;
      profDaily.httpTxBytes = (profDaily.httpTxBytes || 0) + deltaHttpTx;
      profDaily.updatedAt = now;

      dayBucket.rxBytes = (dayBucket.rxBytes || 0) + deltaRx;
      dayBucket.txBytes = (dayBucket.txBytes || 0) + deltaTx;
      dayBucket.totalBytes = (dayBucket.rxBytes || 0) + (dayBucket.txBytes || 0);
      dayBucket.wsRxBytes = (dayBucket.wsRxBytes || 0) + deltaWsRx;
      dayBucket.wsTxBytes = (dayBucket.wsTxBytes || 0) + deltaWsTx;
      dayBucket.httpRxBytes = (dayBucket.httpRxBytes || 0) + deltaHttpRx;
      dayBucket.httpTxBytes = (dayBucket.httpTxBytes || 0) + deltaHttpTx;
      bandwidthStatsDirty = true;
    }

    let rt = bandwidthRateTrackers[profileId];
    if (!rt || rt.sessionId !== bw.sessionId) {
      rt = bandwidthRateTrackers[profileId] = {
        sessionId: bw.sessionId,
        startTime: now,
        lastTime: now,
        samples: []
      };
    } else {
      const dtMs = now - rt.lastTime;
      rt.lastTime = now;
      if (dtMs > 0 && dtMs <= 30000) {
        profDaily.activeSec = (profDaily.activeSec || 0) + (dtMs / 1000);
        bandwidthStatsDirty = true;
      }
      if (deltaTotal > 0) {
        rt.samples.push({ t: now, bytes: deltaTotal, rx: deltaRx, tx: deltaTx });
      }
    }
  }

  let bps = 0;
  let rxBps = 0;
  let txBps = 0;
  const rt = bandwidthRateTrackers[profileId];
  if (isOnline && rt && Array.isArray(rt.samples)) {
    const windowMs = 10 * 60 * 1000;
    const cutoff = now - windowMs;
    if (rt.samples.length > 0 && rt.samples[0].t < cutoff) {
      rt.samples = rt.samples.filter(s => s.t >= cutoff);
    }
    const windowStart = Math.max(rt.startTime, cutoff);
    const elapsedSec = Math.max(0, (now - windowStart) / 1000);
    if (elapsedSec >= 1.5 && rt.samples.length > 0) {
      const sumBytes = rt.samples.reduce((acc, s) => acc + s.bytes, 0);
      const sumRx = rt.samples.reduce((acc, s) => acc + s.rx, 0);
      const sumTx = rt.samples.reduce((acc, s) => acc + s.tx, 0);
      bps = Math.round(sumBytes / elapsedSec);
      rxBps = Math.round(sumRx / elapsedSec);
      txBps = Math.round(sumTx / elapsedSec);
    }
  }

  const bytesPerHour = bps > 0
    ? bps * 3600
    : ((profDaily.activeSec >= 30 && profDaily.totalBytes > 0)
        ? Math.round((profDaily.totalBytes / profDaily.activeSec) * 3600)
        : 0);
  const estDayBytes = bytesPerHour * 24;

  return {
    date: todayKey,
    todayBytes: profDaily.totalBytes || 0,
    todayRxBytes: profDaily.rxBytes || 0,
    todayTxBytes: profDaily.txBytes || 0,
    todayWsBytes: (profDaily.wsRxBytes || 0) + (profDaily.wsTxBytes || 0),
    todayHttpBytes: (profDaily.httpRxBytes || 0) + (profDaily.httpTxBytes || 0),
    cachedRxBytes: (bw && typeof bw.cachedRxBytes === "number") ? bw.cachedRxBytes : 0,
    activeSec: Math.round(profDaily.activeSec || 0),
    bps,
    rxBps,
    txBps,
    bytesPerHour,
    estDayBytes
  };
}

function resetBandwidthTracker(profileId) {
  const store = loadBandwidthStats();
  const now = Date.now();
  const todayKey = getThaiDateKey(now);
  const dayBucket = store.daily[todayKey];
  if (profileId === "all") {
    store.daily[todayKey] = {
      date: todayKey,
      rxBytes: 0,
      txBytes: 0,
      totalBytes: 0,
      wsRxBytes: 0,
      wsTxBytes: 0,
      httpRxBytes: 0,
      httpTxBytes: 0,
      byProfile: {}
    };
    for (const k of Object.keys(bandwidthRateTrackers)) {
      bandwidthRateTrackers[k].startTime = now;
      bandwidthRateTrackers[k].lastTime = now;
      bandwidthRateTrackers[k].samples = [];
    }
    try {
      if (typeof screenProxy !== "undefined" && screenProxy && typeof screenProxy.resetTrafficStats === "function") {
        screenProxy.resetTrafficStats();
      }
    } catch (_) {}
  } else {
    if (dayBucket && dayBucket.byProfile && dayBucket.byProfile[profileId]) {
      const p = dayBucket.byProfile[profileId];
      dayBucket.rxBytes = Math.max(0, (dayBucket.rxBytes || 0) - (p.rxBytes || 0));
      dayBucket.txBytes = Math.max(0, (dayBucket.txBytes || 0) - (p.txBytes || 0));
      dayBucket.totalBytes = dayBucket.rxBytes + dayBucket.txBytes;
      dayBucket.wsRxBytes = Math.max(0, (dayBucket.wsRxBytes || 0) - (p.wsRxBytes || 0));
      dayBucket.wsTxBytes = Math.max(0, (dayBucket.wsTxBytes || 0) - (p.wsTxBytes || 0));
      dayBucket.httpRxBytes = Math.max(0, (dayBucket.httpRxBytes || 0) - (p.httpRxBytes || 0));
      dayBucket.httpTxBytes = Math.max(0, (dayBucket.httpTxBytes || 0) - (p.httpTxBytes || 0));
      dayBucket.byProfile[profileId] = {
        rxBytes: 0,
        txBytes: 0,
        totalBytes: 0,
        wsRxBytes: 0,
        wsTxBytes: 0,
        httpRxBytes: 0,
        httpTxBytes: 0,
        activeSec: 0,
        updatedAt: now
      };
    }
    if (bandwidthRateTrackers[profileId]) {
      bandwidthRateTrackers[profileId].startTime = now;
      bandwidthRateTrackers[profileId].lastTime = now;
      bandwidthRateTrackers[profileId].samples = [];
    }
  }
  bandwidthStatsDirty = true;
  saveBandwidthStatsNow();
}

const planSync = createPlanSync({ loadPlans, savePlans, loadProfiles, evalProfilePort });
// Observation only by default. Pilot keys/profile IDs require a separately reviewed activation.
const scriptRollout = loadScriptRollout({dataDir:path.join(__dirname,'data'),serviceOrigin:humanCheckSolver.serviceOrigin});
const legacyScriptCoordinator = createScriptCoordinator({ dataDir: path.join(__dirname, 'data'), loadProfiles, evalProfilePort, service: humanCheckSolver, ...scriptRollout, reloadRollout:()=>loadScriptRollout({dataDir:path.join(__dirname,'data'),serviceOrigin:humanCheckSolver.serviceOrigin}) });
const {createOfflineCoordinator}=require('./offline_coordinator');
function getProfileIpIsolationInfo(profileId) {
  try {
    if (typeof screenProxy === 'undefined' || !screenProxy || typeof browserMode === 'undefined' || !browserMode) return null;
    const spSettings = screenProxy.loadSettings();
    const meta = typeof browserMode.getProfileIpIsolationMeta === 'function'
      ? browserMode.getProfileIpIsolationMeta(profileId, spSettings.maxScreensPerIp)
      : null;
    if (!meta) return null;
    const sc = typeof screenProxy.getSurchargeConfig === 'function' ? screenProxy.getSurchargeConfig() : null;
    const isHomeIp = Boolean(meta.useHomeIp || meta.ipMode === 'home' || String(meta.ipGroupKey || '').startsWith('home:'));
    let surchargePct = 0;
    if (!isHomeIp && sc && sc.enabled !== false && (spSettings.enabled || meta.isCustom)) {
      const n = Math.max(1, Math.min(20, Number(meta.shareCount) || 6));
      const base = Math.max(1, Math.min(20, Number(sc.baseline) || 6));
      if (n < base && sc.tiers && Number.isFinite(Number(sc.tiers[String(n)]))) {
        surchargePct += Math.max(0, Number(sc.tiers[String(n)]));
      }
      if (meta.isCustom && Number(sc.customExtraPct) > 0) {
        surchargePct += Number(sc.customExtraPct);
      }
    }
    return {
      ...meta,
      useHomeIp: isHomeIp,
      proxyEnabled: Boolean(spSettings.enabled && !isHomeIp),
      surchargePct: isHomeIp ? 0 : (Math.round(surchargePct * 100) / 100)
    };
  } catch (_) {
    return null;
  }
}
const offlineCoordinator = createOfflineCoordinator({dataDir:path.join(__dirname,'data'),loadProfiles:loadAllRuntimeProfiles,evalProfilePort,service:humanCheckSolver,trustedKeys:require('./script_release_keys'),legacyCoordinator:legacyScriptCoordinator,getProfileIpIsolationMeta:(pid)=>getProfileIpIsolationInfo(pid),autoBindWallet:false});
humanCheckSolver.setDeviceNameProvider?.(() => getEffectiveDeviceNickname());

const { createCoordinatedScriptCoordinator } = require('./coordinated_coordinator');

const scriptCoordinator = createCoordinatedScriptCoordinator({
  legacyCoordinator: legacyScriptCoordinator,
  offlineCoordinator,
  service: humanCheckSolver,
  getSettings: () => ({ ...installer.loadSettings(), accountId: humanCheckSolver.loadSettings()?.accountId || null }),
  dataDir: path.join(__dirname, 'data')
});
humanCheckSolver.setOnAccountChanged?.(() => { scriptCoordinator.cycle?.().catch(() => {}); });

const botAutoUpdater = createBotAutoUpdater({
  loadProfiles: loadAllRuntimeProfiles,
  evalProfilePort,
  getGameDir: () => installer.getEffectiveGamePath(),
  getManagedRelease: (force) => scriptCoordinator.refreshRelease ? scriptCoordinator.refreshRelease(force) : scriptCoordinator.release?.(),
  getCachedManagedRelease: () => scriptCoordinator.release?.(),
  isConsolidating: () => Boolean((typeof consolidationState !== 'undefined' && consolidationState && consolidationState.running) || (typeof fleetZenyService !== 'undefined' && fleetZenyService && fleetZenyService.getState()?.running) || (typeof stockMoneyClient !== 'undefined' && stockMoneyClient && stockMoneyClient.hasActiveTradeLock()) || (typeof stealthConsolidator !== 'undefined' && stealthConsolidator && stealthConsolidator.hasActiveBurstLock())),
  dataDir: path.join(__dirname, "data")
});
// Auto-login / auto-register: game clients get their profile's ID + password (manager/auth_sync.js)
async function ensureScreenProxyForRegister(profile) {
  if (typeof screenProxy === "undefined" || !screenProxy || !screenProxy.isEnabled()) {
    return { ok: true, proxied: false };
  }
  const profileId = profile?.id;
  if (!profileId) return { ok: false, error: "INVALID_PROFILE" };
  try {
    const acquired = await screenProxy.acquireForProfile(profileId, { debugPort: profile.debugPort || 48876 });
    if (!acquired || !acquired.lease || !acquired.lease.assigned) {
      return { ok: false, error: acquired?.error || "ไม่สามารถจอง Proxy IP สำหรับสมัครไอดีได้" };
    }
    if (acquired.lease.useHomeIp || acquired.lease.directHomeIp) {
      return { ok: true, proxied: false, useHomeIp: true, ip: acquired.lease.ip || "IP บ้าน" };
    }
    if (
      typeof isBrowserMode === "function" &&
      isBrowserMode() &&
      typeof browserMode !== "undefined" &&
      browserMode &&
      browserMode.isOpen(profileId) &&
      typeof browserMode.hasProxyContext === "function" &&
      !browserMode.hasProxyContext(profileId)
    ) {
      const applied = await browserMode.applyProxyModeToOpenWindows({ onlyProfileIds: [profileId] });
      const migrated = Number(applied?.switched || 0) > 0;
      if (!browserMode.hasProxyContext(profileId)) {
        return { ok: false, error: "ยังสลับหน้าต่างเข้า Proxy BrowserContext ไม่สำเร็จ" };
      }
      return { ok: true, proxied: true, migrated, ip: acquired.lease.ip || acquired.lease.proxyHost || "" };
    }
    return { ok: true, proxied: true, migrated: false, ip: acquired.lease.ip || acquired.lease.proxyHost || "" };
  } catch (e) {
    return { ok: false, error: e.message || "PROXY_REGISTER_PREPARE_FAILED" };
  }
}

const smailproService = createSmailProService({
  dataDir: path.join(__dirname, "data"),
  rootDir: path.resolve(__dirname, ".."),
  loadProfiles: loadAllRuntimeProfiles,
  humanCheckSolver,
  getMachineName: () => typeof getEffectiveDeviceNickname === "function" ? getEffectiveDeviceNickname() : os.hostname()
});

const authSync = createAuthSync({
  loadProfiles: loadAllRuntimeProfiles,
  saveProfiles: saveAllRuntimeProfiles,
  evalProfilePort,
  credentials,
  proxyRegister,
  smailproService,
  isScreenProxyEnabled: () => Boolean(typeof screenProxy !== "undefined" && screenProxy && screenProxy.isEnabled()),
  ensureScreenProxyForRegister,
  requireOnlineWindowForQueue: true,
  waveOptions: {
    minBatchSize: 1,
    maxBatchSize: 3,
    minCooldownMs: 1 * 60 * 1000,
    maxCooldownMs: 30 * 60 * 1000,
    intraWaveStaggerMinMs: 6000,
    intraWaveStaggerMaxMs: 15000,
    slotMaxActiveMs: 10 * 60 * 1000
  }
});
// Per-screen IP queue & split-tunnel forwarder (1 IP : 6 screens default)
const screenProxy = createScreenProxyManager({
  dataDir: path.join(__dirname, "data"),
  solver: humanCheckSolver,
  loadProfiles: loadAllRuntimeProfiles
});
// Browser mode: game windows in one real Chrome / Edge instead of one Electron app each (manager/browser_mode.js)
const browserMode = createBrowserMode({ rootDir: path.resolve(__dirname, ".."), sessionsDir: SESSIONS_DIR, getSettings: () => installer.loadSettings(), loadProfiles: loadAllRuntimeProfiles, ...(TEST_INSTANCE?{cdpPort:testCdpPort,browserUserDataDir:path.join(SESSIONS_DIR,'_isolated_test_browser')}:{ }), profileScriptSource: id => scriptCoordinator.profileScriptSource(id), screenProxy });
if (typeof smailproService.setBrowserMode === "function") {
  smailproService.setBrowserMode(browserMode);
}
if (typeof screenProxy.setCustomIpGroupsProvider === "function") {
  screenProxy.setCustomIpGroupsProvider(() => browserMode.getCustomIpDeviceConfig());
}
setTimeout(() => {
  try {
    const cfg = browserMode.getCustomIpDeviceConfig();
    if (cfg && Array.isArray(cfg.ipGroups) && cfg.ipGroups.length > 0) {
      screenProxy.reserveCustomIpGroupsNow?.().catch(() => {});
    }
  } catch (_) {}
}, 1500).unref?.();
const isBrowserMode = () => {
  const st = installer.loadSettings() || {};
  return (st.launchMode || "browser") === "browser";
};

// Register unban detection callback — plays notification sound via SSE, clears jail status, and emits event
if (typeof browserMode.setUnbanCallback === "function") {
  browserMode.setUnbanCallback((profileId, session) => {
    try { clearProfileJailStatus(profileId, false); } catch (_) {}
    const profiles = loadProfiles() || [];
    const profile = profiles.find(p => p && p.id === profileId);
    const name = profile ? (profile.name || profileId) : profileId;
    const charName = profile?.lastCharName ? ` (${profile.lastCharName})` : '';
    const mapStr = session?.currentMap ? ` แมพ: ${session.currentMap}` : '';
    console.log(`[UnbanMode] 🔔 Character "${name}"${charName} has been unbanned!${mapStr}`);
    // Broadcast to all connected SSE clients
    broadcastUnbanEvent({
      type: 'unban-success',
      profileId,
      profileName: name,
      charName: profile?.lastCharName || '',
      currentMap: session?.currentMap || '',
      deviceModel: session?.deviceSpec?.model || '',
      message: `🔔 ปลดสำเร็จ! "${name}"${charName} ออกจากคุกแล้ว (${session?.currentMap || 'แมพปกติ'}) — ปิดจอและถอดออกจากวง DataImpulse เรียบร้อย`
    });
  });
}

// SSE for unban events
const unbanSSEClients = new Set();
function broadcastUnbanEvent(data) {
  const msg = `data: ${JSON.stringify(data)}\n\n`;
  for (const res of unbanSSEClients) {
    try { res.write(msg); } catch (_) { unbanSSEClients.delete(res); }
  }
}

async function syncScreenProxyForOpenProfiles() {
  const profiles = loadProfiles() || [];
  let knownBrowserTargetIds = {};
  try {
    const ktFile = path.join(SESSIONS_DIR, "_browser_targets.json");
    if (fs.existsSync(ktFile)) {
      knownBrowserTargetIds = JSON.parse(fs.readFileSync(ktFile, "utf8")) || {};
    }
  } catch (_) {}
  const openProfiles = [];
  for (const p of profiles) {
    const isOpen = browserMode.isOpen(p.id) || Boolean(knownBrowserTargetIds[p.id]) || (runningProcesses[p.id] && isProcessAlive(runningProcesses[p.id].pid)) || (p.debugPort && await portAnswers(p.debugPort));
    if (isOpen) openProfiles.push(p);
  }
  if (openProfiles.length === 0) return [];
  if (!screenProxy.isEnabled()) {
    for (const p of openProfiles) {
      try { await screenProxy.ensureProfileTunnel(p.id, p.debugPort); } catch (_) {}
    }
    return [];
  }
  try {
    await screenProxy.acquireLeasesForProfiles(openProfiles.map(p => p.id));
  } catch (_) {}
  const results = [];
  for (const p of openProfiles) {
    try {
      const tunnel = await screenProxy.ensureProfileTunnel(p.id, p.debugPort);
      const lease = screenProxy.getProfileLeaseSnapshot(p.id);
      results.push({ profileId: p.id, name: p.name, lease, proxyServerUrl: tunnel?.proxyUrl || null });
    } catch (e) {
      results.push({ profileId: p.id, name: p.name, error: e.message });
    }
  }
  return results;
}

const managerUpdater = createManagerSelfUpdater({
  managerDir: __dirname,
  dataDir: path.join(__dirname, "data"),
  // Never restart in the middle of reloading game clients or a zeny consolidation run
  isBusy: () => botAutoUpdater.isBusy() || consolidationState.running || Boolean(typeof fleetZenyService !== 'undefined' && fleetZenyService && fleetZenyService.getState()?.running) || Boolean(typeof stockMoneyClient !== 'undefined' && stockMoneyClient && stockMoneyClient.hasActiveTradeLock()) || Boolean(typeof stealthConsolidator !== 'undefined' && stealthConsolidator && stealthConsolidator.hasActiveBurstLock())
});

const VALID_CHANNEL_CHECK_MODES = ["no_overlap", "always", "all", "party_only", "solo_only", "off"];

function getEffectiveChannelCheckMode() {
  const st = installer.loadSettings() || {};
  const raw = typeof st.channelCheckMode === "string" ? st.channelCheckMode.trim() : "";
  return VALID_CHANNEL_CHECK_MODES.includes(raw) ? raw : "no_overlap";
}

function saveChannelCheckMode(mode) {
  const valid = VALID_CHANNEL_CHECK_MODES.includes(mode) ? mode : "no_overlap";
  const st = installer.loadSettings() || {};
  st.channelCheckMode = valid;
  installer.saveSettings(st);
  return valid;
}

async function syncChannelCheckModeToAllClients(mode) {
  const valid = VALID_CHANNEL_CHECK_MODES.includes(mode) ? mode : getEffectiveChannelCheckMode();
  const profiles = loadProfiles();
  let syncedCount = 0;
  let totalChecked = 0;
  const evalCode = `(() => {
    if (typeof window.setChannelCheckMode === 'function') return window.setChannelCheckMode(${JSON.stringify(valid)});
    window.__channelCheckMode = ${JSON.stringify(valid)};
    try { localStorage.setItem('pelican_channel_check_mode', ${JSON.stringify(valid)}); } catch (_) {}
    return { success: true, mode: ${JSON.stringify(valid)} };
  })()`;
  await Promise.all(profiles.map(async (p) => {
    if (!p || !p.debugPort) return;
    totalChecked++;
    try {
      const r = await evalProfilePort(p.debugPort, evalCode, 3500);
      if (r && r.success !== false) syncedCount++;
    } catch (_) {}
  }));
  return { mode: valid, syncedCount, totalChecked };
}

// Party system: auto-form in-game parties from Manager clients (manager/party_api.js)
const partyService = createPartyService({
  loadProfiles,
  evalProfilePort,
  dataFile: path.join(__dirname, "data", "parties.json"),
  isBusy: () => consolidationState.running,
  isProfileExcluded: (id) => isProfileActivelyRunningAutoFarm(id),
  getChannelCheckMode: getEffectiveChannelCheckMode
});

// Auto Premium (VIP): buy Token with zeny and keep Premium going (manager/premium_api.js)
const premiumService = createPremiumService({
  loadProfiles,
  evalProfilePort,
  queryProfileState: async (p) => (p && p.debugPort) ? await queryClientState(p.debugPort) : null,
  startPremiumConsolidation: async (opts) => {
    const recvId = opts && opts.receiverProfile && opts.receiverProfile.id;
    const senderIds = ((opts && opts.senderProfiles) || []).map(s => s.id).filter(sid => !activeConsolidationProfiles.has(sid) && !isProfileActivelyRunningAutoFarm(sid));
    if (!recvId || !senderIds.length) {
      return { started: false, error: 'ไม่พบตัวรับหรือตัวโอนเงินที่ว่างอยู่' };
    }
    if (isProfileActivelyRunningAutoFarm(recvId)) {
      return { started: false, error: 'ตัวรับกำลังรันระบบฟาร์มเพชรอยู่ — ข้ามอัตโนมัติเพื่อไม่ให้กระทบ' };
    }
    if (activeConsolidationProfiles.has(recvId)) {
      return { started: false, error: 'ตัวรับกำลังดำเนินการรวมเงินอยู่ในขณะนี้' };
    }
    runConsolidationWorkflow(recvId, senderIds, opts.keepZeny || 0, {
      enabled: false,
      items: [],
      premiumGoal: opts
    });
    return { started: true };
  },
  stopPremiumConsolidation: async () => {
    let stoppedAny = false;
    for (const t of activeConsolidationTasks.values()) {
      if (t.isPremiumConsolidation) {
        t.aborted = true;
        stoppedAny = true;
      }
    }
    if (stoppedAny || consolidationState.isPremiumConsolidation) {
      if (activeConsolidationTasks.size <= 1) consolidationAborted = true;
      addConsolidationLog('🛑 ผู้ใช้สั่งหยุดการรวมเงินซื้อ Premium...', 'warning');
    }
    return { stopped: true };
  },
  getConsolidationStatus: () => ({
    running: consolidationState.running,
    isPremiumConsolidation: Boolean(consolidationState.isPremiumConsolidation),
    status: consolidationState.status,
    step: consolidationState.step,
    stepIndex: consolidationState.stepIndex,
    totalSteps: consolidationState.totalSteps,
    receiver: consolidationState.receiver,
    currentSender: consolidationState.currentSender,
    completedSenders: consolidationState.completedSenders,
    totalTransferredZeny: consolidationState.totalTransferredZeny,
    premiumGoal: consolidationState.premiumGoal || null
  }),
  dataFile: path.join(__dirname, "data", "premium.json"),
  isBusy: () => botAutoUpdater.isBusy() || consolidationState.running || Boolean(typeof fleetZenyService !== 'undefined' && fleetZenyService && fleetZenyService.getState()?.running) || Boolean(typeof stockMoneyClient !== 'undefined' && stockMoneyClient && stockMoneyClient.hasActiveTradeLock()) || Boolean(typeof stealthConsolidator !== 'undefined' && stealthConsolidator && stealthConsolidator.hasActiveBurstLock())
});

// Auto Guild & Daily Material Donation (manager/guild_api.js)
const guildService = createGuildService({
  loadProfiles,
  evalProfilePort,
  dataFile: path.join(__dirname, "data", "guilds.json"),
  isBusy: () => botAutoUpdater.isBusy() || consolidationState.running || Boolean(typeof fleetZenyService !== 'undefined' && fleetZenyService && fleetZenyService.getState()?.running) || Boolean(typeof stockMoneyClient !== 'undefined' && stockMoneyClient && stockMoneyClient.hasActiveTradeLock()) || Boolean(typeof stealthConsolidator !== 'undefined' && stealthConsolidator && stealthConsolidator.hasActiveBurstLock())
});

// Card Market Price & Velocity Tracker + Farm Map Switcher (manager/card_market_api.js)
const cardMarketService = createCardMarketService({
  loadProfiles,
  saveProfiles,
  evalProfilePort,
  queryProfileState: async (p) => (p && p.debugPort) ? await queryClientState(p.debugPort) : null,
  getGameItems,
  humanCheckSolver
});

// Centralized Market Misprice Sniper & Auto-Flip Engine (manager/market_sniper_api.js)
const marketSniperService = createMarketSniperService({
  loadProfiles,
  evalProfilePort,
  isBusy: () => botAutoUpdater.isBusy() || consolidationState.running || Boolean(typeof fleetZenyService !== 'undefined' && fleetZenyService && fleetZenyService.getState()?.running) || Boolean(typeof stockMoneyClient !== 'undefined' && stockMoneyClient && stockMoneyClient.hasActiveTradeLock()) || Boolean(typeof stealthConsolidator !== 'undefined' && stealthConsolidator && stealthConsolidator.hasActiveBurstLock())
});

// Endless Tower 100-Floor Carry System (manager/tower_carry.js)
const towerCarryService = createTowerCarryService({
  loadProfiles,
  evalProfilePort,
  dataFile: path.join(__dirname, "data", "tower_carry.json")
});

function getDefaultDeviceNickname() {
  const user = String(process.env.USERNAME || (typeof os.userInfo === 'function' ? os.userInfo()?.username : '') || '').trim();
  const host = String(os.hostname() || '').trim();
  if (user && !/^administrator$/i.test(user)) return user;
  if (host && !/^administrator$/i.test(host)) return host;
  return user || host || 'PmheeUser';
}

function getEffectiveDeviceNickname() {
  const st = installer.loadSettings() || {};
  if (st.deviceNickname && typeof st.deviceNickname === 'string' && st.deviceNickname.trim()) {
    return st.deviceNickname.trim();
  }
  return getDefaultDeviceNickname();
}

const CAPTCHA_STATS_FILE = path.join(__dirname, "data", "captcha_stats.json");

function getThaiDateKey(timestamp = Date.now()) {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date(Number(timestamp)));
  } catch (e) {
    const d = new Date(Number(timestamp) + 7 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  }
}

function bootstrapDailyFromRequests() {
  const daily = {};
  try {
    const reqStateFile = path.join(__dirname, "data", "aetheria_request_state.json");
    if (fs.existsSync(reqStateFile)) {
      const reqs = JSON.parse(fs.readFileSync(reqStateFile, "utf8")) || {};
      for (const [pid, entry] of Object.entries(reqs)) {
        if (!entry) continue;
        const ts = entry.seenAt || Date.now();
        const dateKey = getThaiDateKey(ts);
        if (!daily[dateKey]) {
          daily[dateKey] = { date: dateKey, total: 0, byProfile: {} };
        }
        daily[dateKey].total += 1;
        daily[dateKey].byProfile[pid] = (daily[dateKey].byProfile[pid] || 0) + 1;
      }
    }
  } catch (e) {}
  return daily;
}

// Real implementation lives in captcha_stats.js (tested directly by tests/captcha_stats_delayed.test.js).
const captchaStats = require('./captcha_stats').createCaptchaStats({ file: CAPTCHA_STATS_FILE, bootstrapDaily: bootstrapDailyFromRequests });
function getCaptchaStats() { return captchaStats.get(); }
function recordCaptchaSolved(profileId, details = {}) { return captchaStats.record(profileId, details); }
const ADMIN_PEERS_FILE = path.join(__dirname, "data", "admin_peers.json");
function loadAdminPeers() {
  try {
    if (fs.existsSync(ADMIN_PEERS_FILE)) {
      const data = JSON.parse(fs.readFileSync(ADMIN_PEERS_FILE, 'utf8'));
      if (Array.isArray(data)) return data;
    }
  } catch (_) {}
  return [];
}
function saveAdminPeers(peers) {
  try {
    fs.writeFileSync(ADMIN_PEERS_FILE, JSON.stringify(peers, null, 2), 'utf8');
    return true;
  } catch (_) { return false; }
}

async function stopSingleProfile(id) {
  await screenProxy.releaseProfile(id, 'stopped').catch(() => {});
  const wasBrowserOpen = browserMode.isOpen(id);
  const stoppedBrowser = await browserMode.stop(id).catch(() => false);
  const profile = loadAllRuntimeProfiles().find(p => p.id === id);
  if (profile && profile.debugPort) {
    await evalProfilePort(profile.debugPort, 'try { window.close(); } catch (_) {}', 1200).catch(() => {});
  }
  if (wasBrowserOpen || stoppedBrowser) {
    return { success: true };
  }
  const proc = runningProcesses[id];
  if (proc && proc.pid) {
    try { exec(`taskkill /pid ${proc.pid} /f /t`); } catch (_) {}
  }
  delete runningProcesses[id];
  return { success: true };
}

async function stopAllProfiles() {
  await screenProxy.releaseAll().catch(() => {});
  if (typeof browserMode.stopAll === 'function') {
    await browserMode.stopAll().catch(() => {});
  } else {
    for (const p of loadProfiles()) {
      await browserMode.stop(p.id).catch(() => {});
    }
  }
  const allProfiles = loadProfiles();
  await Promise.allSettled(
    allProfiles
      .filter(p => p && p.debugPort)
      .map(p => evalProfilePort(p.debugPort, 'try { window.close(); } catch (_) {}', 1200))
  );
  for (const id in runningProcesses) {
    const proc = runningProcesses[id];
    if (proc && proc.pid) {
      try { exec(`taskkill /pid ${proc.pid} /f /t`); } catch (_) {}
    }
    delete runningProcesses[id];
  }
  try { exec('taskkill /im "Aetheria Online.exe" /f /t'); } catch (_) {}
  return { success: true };
}

// ============================================================================
// 🪽 CHARACTER RENEW, DEATH-TO-TRASH DETECTION & AUTO RENEW ENGINE
// ============================================================================
const AUTO_RENEW_SETTINGS_FILE = path.join(DATA_DIR, "auto_renew_settings.json");
const DEFAULT_AUTO_RENEW_SETTINGS = {
  enabled: false,
  deathCountThreshold: 5,
  deathWindowMinutes: 5,
  planIds: [],
  rotationIndex: 0,
  vaultSaveEnabled: true,
  vaultMinPrice: 10000,
  vaultSaveAllCardsAndRareRunes: true,
  vaultSaveCoins: true,
  vaultProtectFreeValuables: true
};
let cachedAutoRenewSettings = null;
const deathTrackerByProfile = new Map();
const renewStateByProfile = new Map();
const renewTriggerInFlight = new Set();

function sanitizeAutoRenewSettings(raw) {
  const src = (raw && typeof raw === "object") ? raw : {};
  const deathCountThreshold = Math.max(1, Math.min(100, Math.round(Number(src.deathCountThreshold) || DEFAULT_AUTO_RENEW_SETTINGS.deathCountThreshold)));
  const deathWindowMinutes = Math.max(1, Math.min(180, Math.round(Number(src.deathWindowMinutes) || DEFAULT_AUTO_RENEW_SETTINGS.deathWindowMinutes)));
  const planIds = Array.isArray(src.planIds)
    ? src.planIds.map(x => String(x || "").trim()).filter(Boolean).slice(0, 50)
    : [];
  const rawRot = Math.floor(Number(src.rotationIndex) || 0);
  const rotationIndex = planIds.length > 0 ? ((rawRot % planIds.length) + planIds.length) % planIds.length : 0;
  const rawMinPrice = Number(src.vaultMinPrice);
  const vaultMinPrice = Number.isFinite(rawMinPrice)
    ? Math.max(0, Math.min(10000000, Math.round(rawMinPrice)))
    : DEFAULT_AUTO_RENEW_SETTINGS.vaultMinPrice;
  return {
    enabled: Boolean(src.enabled),
    deathCountThreshold,
    deathWindowMinutes,
    planIds,
    rotationIndex,
    vaultSaveEnabled: src.vaultSaveEnabled !== undefined ? Boolean(src.vaultSaveEnabled) : DEFAULT_AUTO_RENEW_SETTINGS.vaultSaveEnabled,
    vaultMinPrice,
    vaultSaveAllCardsAndRareRunes: src.vaultSaveAllCardsAndRareRunes !== undefined ? Boolean(src.vaultSaveAllCardsAndRareRunes) : DEFAULT_AUTO_RENEW_SETTINGS.vaultSaveAllCardsAndRareRunes,
    vaultSaveCoins: src.vaultSaveCoins !== undefined ? Boolean(src.vaultSaveCoins) : DEFAULT_AUTO_RENEW_SETTINGS.vaultSaveCoins,
    vaultProtectFreeValuables: src.vaultProtectFreeValuables !== undefined ? Boolean(src.vaultProtectFreeValuables) : DEFAULT_AUTO_RENEW_SETTINGS.vaultProtectFreeValuables
  };
}

function loadAutoRenewSettings() {
  if (cachedAutoRenewSettings) return cachedAutoRenewSettings;
  try {
    if (fs.existsSync(AUTO_RENEW_SETTINGS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(AUTO_RENEW_SETTINGS_FILE, "utf8"));
      cachedAutoRenewSettings = sanitizeAutoRenewSettings(parsed);
      return cachedAutoRenewSettings;
    }
  } catch (_) {}
  cachedAutoRenewSettings = sanitizeAutoRenewSettings(DEFAULT_AUTO_RENEW_SETTINGS);
  return cachedAutoRenewSettings;
}

function saveAutoRenewSettings(patch) {
  const cur = loadAutoRenewSettings();
  const next = sanitizeAutoRenewSettings({ ...cur, ...(patch && typeof patch === "object" ? patch : {}) });
  cachedAutoRenewSettings = next;
  try {
    writeJsonAtomic(AUTO_RENEW_SETTINGS_FILE, next);
  } catch (_) {}
  return next;
}

function getOrCreateDeathTracker(profileId) {
  const key = String(profileId || "");
  let tr = deathTrackerByProfile.get(key);
  if (!tr) {
    tr = {
      charName: "",
      timestamps: [],
      wasDead: false,
      lastDeathAt: 0,
      trashMarked: false,
      trashMarkedAt: 0,
      trashReason: "",
      dismissedAt: 0
    };
    deathTrackerByProfile.set(key, tr);
  }
  return tr;
}

function getRenewStateSnapshot(profileId) {
  const rs = renewStateByProfile.get(String(profileId || ""));
  if (!rs) {
    return {
      active: false,
      celebrating: false,
      phase: "idle",
      source: "manual",
      planId: "",
      planName: "",
      oldCharName: "",
      newCharName: "",
      deletedOldChar: false,
      deleteNote: "",
      statusText: "",
      error: "",
      startedAt: 0,
      completedAt: 0
    };
  }
  const now = Date.now();
  if (rs.active && rs.startedAt > 0 && (now - rs.startedAt > 240000)) {
    rs.active = false;
    rs.phase = "error";
    rs.error = "หมดเวลารอ Renew (4 นาที)";
    rs.statusText = "⚠️ หมดเวลารอ Renew (4 นาที)";
  }
  return {
    active: Boolean(rs.active),
    celebrating: Boolean(!rs.active && rs.celebratingUntil && now < rs.celebratingUntil),
    phase: rs.phase || "idle",
    source: rs.source || "manual",
    planId: rs.planId || "",
    planName: rs.planName || "",
    oldCharName: rs.oldCharName || "",
    newCharName: rs.newCharName || "",
    deletedOldChar: Boolean(rs.deletedOldChar),
    deleteNote: rs.deleteNote || "",
    statusText: rs.statusText || "",
    error: rs.error || "",
    startedAt: rs.startedAt || 0,
    completedAt: rs.completedAt || 0
  };
}

function pickNextAutoRenewPlan() {
  const settings = loadAutoRenewSettings();
  const plansData = loadPlans();
  const planMap = new Map((plansData.profiles || []).map(pl => [String(pl.id), pl]));
  const validEntries = [];
  for (let i = 0; i < settings.planIds.length; i++) {
    const pid = String(settings.planIds[i]);
    const pl = planMap.get(pid);
    if (pl && !pl.isPartyGroup) {
      validEntries.push({ planId: pid, plan: pl, listIdx: i });
    }
  }
  if (validEntries.length === 0) {
    return { planId: "", planName: "" };
  }
  const startIdx = settings.rotationIndex % settings.planIds.length;
  // Find first valid plan at or after startIdx (wrap around)
  let chosen = null;
  for (let step = 0; step < settings.planIds.length; step++) {
    const idx = (startIdx + step) % settings.planIds.length;
    const hit = validEntries.find(e => e.listIdx === idx);
    if (hit) {
      chosen = hit;
      saveAutoRenewSettings({ rotationIndex: (idx + 1) % settings.planIds.length });
      break;
    }
  }
  if (!chosen) chosen = validEntries[0];
  return { planId: chosen.planId, planName: chosen.plan.name || chosen.planId };
}

function syncRenewedCharNameToProfile(profileId, newCharName, oldCharNameToClear = "") {
  try {
    const pid = String(profileId || "");
    const nextName = String(newCharName || "").trim();
    const clearOld = String(oldCharNameToClear || "").trim().toLowerCase();
    const list = loadProfiles();
    const idx = list.findIndex(x => x && String(x.id) === pid);
    if (idx < 0) return false;
    const p = list[idx];
    let dirty = false;
    if (nextName) {
      if (String(p.charName || "").trim() !== nextName) { p.charName = nextName; dirty = true; }
      if (String(p.lastCharName || "").trim() !== nextName) { p.lastCharName = nextName; dirty = true; }
      p.charEditedAt = Date.now();
    } else if (clearOld) {
      if (String(p.charName || "").trim().toLowerCase() === clearOld) { p.charName = ""; dirty = true; }
    }
    if (dirty) {
      saveProfiles(list);
    }
    return dirty;
  } catch (_) {
    return false;
  }
}

function buildRenewValuablesScanExpr(optsObj) {
  return `(async () => {
    const o = ${JSON.stringify(optsObj || {})};
    if (typeof window.__scanRenewValuables === 'function') {
      return await window.__scanRenewValuables(o);
    }
    const NC = window.NC, game = NC?.game, p = game?.player;
    if (!NC || !game || !p) return { ok: false, error: 'ตัวละครยังไม่เข้าสู่โลกเกม', valuables: [], totalEstValue: 0, freeGold: 0, hasPremium: false };
    const minPrice = Math.max(0, Math.floor(Number(o.vaultMinPrice ?? o.minPrice ?? 10000) || 0));
    const saveAllCR = o.vaultSaveAllCardsAndRareRunes !== false;
    const hasPremium = Boolean(NC.PremiumOnline?.has?.() || NC.FreeTrade?.premium?.());
    const freeGold = (typeof NC.Bound?.free === 'function') ? Math.max(0, NC.Bound.free(p, 'gold') | 0) : Math.max(0, p.coins | 0);
    const BD = NC.Bound || null, F = NC.FreeTrade || {}, G = NC.GEAR || {}, RP = NC.RunePouch || null;
    const cands = [];
    try {
      for (const r of ((RP && typeof RP.list === 'function') ? (RP.list() || []) : [])) {
        if (!r || !r.id || !r.kind) continue;
        const tier = Math.max(1, Number(r.tier) || 1);
        const rid = 'bl_rune_' + r.kind + '_' + tier;
        const rDef = NC.BL?.RUNES?.[r.kind] || {};
        const rarity = String(rDef.rarity || rDef.r || (tier >= 3 ? 'legend' : (tier >= 2 ? 'rare' : 'common'))).toLowerCase();
        const name = (RP?.name ? RP.name(r) : '') || rDef.n || rDef.name || rid;
        const refPrice = (typeof F.refOf === 'function') ? (Number(F.refOf('rune', rid)) || 0) : 0;
        cands.push({ k: 'rune', id: rid, u: r.id, n: 1, st: '', own: Boolean(r.lk), priceKey: 'rune:' + rid, name: String(name), catLabel: 'รูน', rarity, tier, isRareRune: Boolean(tier >= 2 || ['legend','mythic','epic','rare'].includes(rarity)), isCard: false, refPrice });
      }
    } catch (_) {}
    try {
      const hasRP = Boolean(RP && typeof RP.list === 'function');
      for (const [mid, rawQ] of Object.entries(p.mats || {})) {
        const total = Math.max(0, rawQ | 0);
        if (total <= 0 || (NC.matLocked && NC.matLocked(p, mid))) continue;
        const isRM = Boolean(NC.BL?.isRune && NC.BL.isRune(mid));
        if (isRM && hasRP) continue;
        const M = NC.MATERIALS?.[mid] || NC.ITEMS?.[mid] || {};
        const name = String(M.name || mid);
        const isCard = Boolean(/^(bl_card_|card_|mc_)/i.test(mid) || M.cat === 'card' || M.kind === 'card' || /การ์ด/.test(name));
        const rarity = String(M.rarity || (M.rare ? 'rare' : 'common')).toLowerCase();
        const refPrice = (typeof F.refOf === 'function') ? (Number(F.refOf(isRM ? 'rune' : 'mat', mid)) || 0) : 0;
        const unit = 'mat:' + mid;
        const freeN = BD?.free ? Math.max(0, BD.free(p, unit) | 0) : total;
        const boundN = Math.max(0, total - freeN);
        const stks = [];
        if (freeN > 0) stks.push({ n: freeN, own: false, st: boundN > 0 ? 'o' : '' });
        if (boundN > 0) stks.push({ n: boundN, own: true, st: (BD?.st ? BD.st(p, unit, undefined, true) : 'b') || 'b' });
        for (const s of stks) cands.push({ k: 'mat', id: mid, u: 0, n: s.n, st: s.st, own: s.own, priceKey: (isRM ? 'rune:' : 'mat:') + mid, name, catLabel: isCard ? 'การ์ด' : 'วัสดุ', rarity, tier: 1, isRareRune: false, isCard, refPrice });
      }
    } catch (_) {}
    try {
      const bag = (typeof G.bag === 'function' ? G.bag(p) : p.bag) || [];
      const wornSlotByUid = new Map();
      for (const [sk, uv] of Object.entries(p.wu || {})) if (uv) wornSlotByUid.set(Number(uv), sk);
      for (const c of bag) {
        if (!c || !c.id || !c.u) continue;
        if ((NC.isKitPiece && NC.isKitPiece(c.id)) || (NC.isHeroBound && NC.isHeroBound(c.id))) continue;
        const it = NC.ITEMS?.[c.id] || {};
        const wornSlot = wornSlotByUid.get(Number(c.u)) || '';
        const name = (typeof NC.copyName === 'function') ? NC.copyName(c) : String(it.name || c.id);
        const rarity = String(it.rarity || 'common').toLowerCase();
        const ref = Math.max(0, Number(c.ref || 0));
        const hasRunes = Array.isArray(c.runes) && c.runes.some(Boolean);
        const refPrice = (typeof F.refOf === 'function') ? (Number(F.refOf('item', c.id, c)) || 0) : 0;
        cands.push({ k: 'item', id: c.id, u: Number(c.u), n: 1, st: '', own: Boolean(c.bd || c.lk), isWorn: Boolean(wornSlot), wornSlot, priceKey: 'item:' + c.id, name, catLabel: wornSlot ? 'สวมใส่อยู่' : 'อุปกรณ์', rarity, ref, hasRunes, isRareRune: false, isCard: false, refPrice });
      }
    } catch (_) {}
    const pMap = new Map();
    const cmMed = (typeof NC.CMarket?.state === 'function' ? NC.CMarket.state()?.med : null) || {};
    const uKeys = Array.from(new Set(cands.map(c => c.priceKey).filter(Boolean)));
    for (const k of uKeys) if (cmMed[k]) pMap.set(k, cmMed[k]);
    if (NC.Online?.rpc && uKeys.length > 0) {
      for (let i = 0; i < uKeys.length; i += 40) {
        try {
          const res = await Promise.race([NC.Online.rpc('nc_market', { op: 'prices', keys: uKeys.slice(i, i + 40) }), new Promise(r => setTimeout(() => r(null), 4000))]);
          for (const rec of (Array.isArray(res?.prices) ? res.prices : [])) if (rec && rec.key) pMap.set(rec.key, rec);
        } catch (_) {}
      }
    }
    const valuables = [];
    for (const c of cands) {
      const rec = pMap.get(c.priceKey) || null;
      const med = Number(rec?.median || rec?.med7d || 0) || 0;
      const last = Number(rec?.last || 0) || 0;
      const mktU = Math.max(med, last);
      const unitPrice = mktU > 0 ? mktU : Math.max(0, Number(c.refPrice || 0));
      const totalPrice = unitPrice * Math.max(1, Number(c.n || 1));
      let reason = '';
      if (totalPrice >= minPrice && minPrice > 0) reason = mktU > 0 ? ('ราคาตลาด ~' + totalPrice.toLocaleString() + 'g') : ('มูลค่าอ้างอิง ~' + totalPrice.toLocaleString() + 'g');
      else if (saveAllCR) {
        if (c.isCard) reason = 'การ์ดหายาก';
        else if (c.isRareRune) reason = 'รูนระดับหายาก/ตำนาน';
        else if (c.k === 'item' && (c.ref >= 5 || c.hasRunes || ['legend','mythic'].includes(c.rarity))) reason = c.hasRunes ? 'อุปกรณ์ใส่รูน' : (c.ref >= 5 ? ('ตีบวก +' + c.ref) : 'อุปกรณ์ตำนาน');
      }
      if (reason) valuables.push({ k: c.k, id: c.id, u: c.u || 0, n: c.n, st: c.st || '', own: c.own, isWorn: !!c.isWorn, wornSlot: c.wornSlot || '', name: c.name, catLabel: c.catLabel, rarity: c.rarity, unitPrice, totalPrice, marketMedian: med, marketLast: last, reason });
    }
    valuables.sort((a, b) => (b.totalPrice - a.totalPrice));
    return { ok: true, charName: String(p.name || ''), lv: Number(p.lv || 1), hasPremium, freeGold, saveCoins: o.vaultSaveCoins !== false, minPrice, totalItemsCount: valuables.length, totalEstValue: valuables.reduce((s, x) => s + x.totalPrice, 0), valuables };
  })()`;
}

async function triggerProfileRenew(profileId, opts = {}) {
  const pid = String(profileId || "");
  if (!pid) return { success: false, error: "ไม่พบรหัสโปรไฟล์" };
  if (renewTriggerInFlight.has(pid)) {
    return { success: false, error: "กำลังดำเนินการสั่ง Renew จอนี้อยู่แล้ว" };
  }
  renewTriggerInFlight.add(pid);
  try {
    const profiles = loadProfiles();
    const profile = profiles.find(p => p && String(p.id) === pid);
    if (!profile) return { success: false, error: "ไม่พบโปรไฟล์ที่ต้องการ" };
    if (!profile.debugPort) return { success: false, error: "โปรไฟล์นี้ยังไม่มี Debug Port" };
    const proc = runningProcesses[profile.id];
    const isOpen = Boolean((proc && isProcessAlive(proc.pid)) || (browserMode && typeof browserMode.isOpen === "function" && browserMode.isOpen(profile.id)));
    if (!isOpen) return { success: false, error: "จอเกมนี้ปิดอยู่ กรุณาเปิดจอเกมก่อนกด Renew" };

    const source = opts.source === "auto_renew" ? "auto_renew" : "manual";
    const customName = String(opts.customName || "").trim();
    const rawPlanId = String(opts.planId || "").trim();
    let assignedPlan = null;
    let planId = "";
    let planName = "";

    const plansData = loadPlans();
    if (rawPlanId && rawPlanId !== "__keep__") {
      assignedPlan = (plansData.profiles || []).find(pl => pl && String(pl.id) === rawPlanId) || null;
      if (!assignedPlan) return { success: false, error: "ไม่พบ Plan ที่เลือกไว้" };
      planId = assignedPlan.id;
      planName = assignedPlan.name || assignedPlan.id;
      if (!plansData.assignments) plansData.assignments = {};
      if (!plansData.pendingEnable) plansData.pendingEnable = {};
      if (!plansData.userDisabled) plansData.userDisabled = {};
      plansData.assignments[pid] = planId;
      delete plansData.userDisabled[pid];
      delete plansData.pendingEnable[pid];
      savePlans(plansData);
      try {
        await planSync.push(profile, assignedPlan, true);
      } catch (_) {}
    } else {
      const existingPlanId = plansData.assignments?.[pid] || "";
      const existingPlan = existingPlanId ? (plansData.profiles || []).find(pl => pl && String(pl.id) === existingPlanId) : null;
      planId = existingPlan ? existingPlan.id : "";
      planName = existingPlan ? (existingPlan.name || existingPlan.id) : "คง Plan เดิม";
    }

    // Clear trash mark & death timestamps immediately when Renew begins
    const tr = getOrCreateDeathTracker(pid);
    tr.timestamps = [];
    tr.trashMarked = false;
    tr.trashMarkedAt = 0;
    tr.trashReason = "";
    tr.dismissedAt = Date.now();
    tr.wasDead = false;

    const now = Date.now();
    const prevRs = renewStateByProfile.get(pid) || {};
    const oldCharName = String(opts.oldCharName || profile.lastCharName || tr.charName || "").trim();
    // Clear old pinned charName in profiles.json right away so auth_sync & browser_mode NEVER revert back to the old hero during reload!
    if (oldCharName) {
      syncRenewedCharNameToProfile(pid, "", oldCharName);
    }
    renewStateByProfile.set(pid, {
      ...prevRs,
      active: true,
      phase: "leaving_world",
      source,
      planId,
      planName,
      oldCharName,
      newCharName: "",
      deletedOldChar: false,
      deleteNote: "",
      statusText: source === "auto_renew"
        ? `✨ Auto Renew เริ่มทำงาน (Plan: ${planName || "เดิม"})...`
        : `🕊️ กำลัง Renew ตัวละครใหม่ (Plan: ${planName || "เดิม"})...`,
      error: "",
      startedAt: now,
      completedAt: 0,
      celebratingUntil: 0,
      lastRenewAt: now,
      planPushedForNewChar: false,
      syncedNewCharName: ""
    });

    const arSettings = loadAutoRenewSettings();
    const vaultSaveEnabled = opts.vaultSaveEnabled !== undefined ? Boolean(opts.vaultSaveEnabled) : (arSettings.vaultSaveEnabled !== false);
    const vaultMinPrice = opts.vaultMinPrice !== undefined ? Math.max(0, Math.floor(Number(opts.vaultMinPrice) || 0)) : arSettings.vaultMinPrice;
    const vaultSaveAllCardsAndRareRunes = opts.vaultSaveAllCardsAndRareRunes !== undefined ? Boolean(opts.vaultSaveAllCardsAndRareRunes) : (arSettings.vaultSaveAllCardsAndRareRunes !== false);
    const vaultSaveCoins = opts.vaultSaveCoins !== undefined ? Boolean(opts.vaultSaveCoins) : (arSettings.vaultSaveCoins !== false);
    const vaultProtectFreeValuables = opts.vaultProtectFreeValuables !== undefined ? Boolean(opts.vaultProtectFreeValuables) : (arSettings.vaultProtectFreeValuables !== false);

    const evalPayload = JSON.stringify({
      source,
      targetPlanId: planId,
      targetPlanName: planName,
      customName,
      vaultSaveEnabled,
      vaultMinPrice,
      vaultSaveAllCardsAndRareRunes,
      vaultSaveCoins,
      vaultProtectFreeValuables
    });
    const scanFnExpr = buildRenewValuablesScanExpr({
      vaultMinPrice,
      vaultSaveAllCardsAndRareRunes,
      vaultSaveCoins
    });
    const evalCode = `(() => {
      const opts = ${evalPayload};
      if (Number(window.__charRenewEngineVer) >= 3 && typeof window.__startCharRenew === 'function') {
        return window.__startCharRenew(opts);
      }
      // Self-contained v3 atomic Renew runner (with Pre-Renew Valuable Scan & Shared Vault Deposit!) for tabs still running older bot.js:
      try {
        const KEY = 'pelican_char_renew_state_v1';
        const liveName = String(window.NC?.game?.player?.name || window.__authConfig?.charName || '').trim();
        const oldName = (liveName && liveName !== '…') ? liveName : '';
        let oldSlot = Number.isInteger(window.NC?.Online?.activeSlot) ? window.NC.Online.activeSlot : -1;
        const st = {
          active: true,
          phase: 'leaving_world',
          source: opts.source || 'manual',
          oldCharName: oldName,
          oldSlot,
          newCharName: '',
          newSlot: -1,
          customName: String(opts.customName || '').trim(),
          targetPlanId: String(opts.targetPlanId || '').trim(),
          targetPlanName: String(opts.targetPlanName || '').trim(),
          vaultSaveEnabled: opts.vaultSaveEnabled !== false,
          vaultMinPrice: Number(opts.vaultMinPrice ?? 10000) || 0,
          vaultSaveAllCardsAndRareRunes: opts.vaultSaveAllCardsAndRareRunes !== false,
          vaultSaveCoins: opts.vaultSaveCoins !== false,
          vaultProtectFreeValuables: opts.vaultProtectFreeValuables !== false,
          skipDeleteOldChar: false,
          vaultDepositSummary: '',
          deletedOldChar: false,
          deleteNote: '',
          startedAt: Date.now(),
          completedAt: 0,
          updatedAt: Date.now(),
          statusText: opts.vaultSaveEnabled !== false
            ? '🔍 กำลังเตรียมเช็กของราคาแพงฝากเข้าคลังร่วมก่อน Renew...'
            : '🕊️ กำลังเตรียมออกจากแมพเพื่อสร้างตัวใหม่ + ลบตัวเก่า...',
          error: ''
        };
        const saveSt = (patch) => {
          Object.assign(st, patch || {}, { updatedAt: Date.now() });
          window.__charRenewState = st;
          try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (_) {}
          return st;
        };
        window.__charRenewState = st;
        window.__getCharRenewState = () => Object.assign({}, window.__charRenewState || st);
        saveSt();

        const sleep = (ms) => new Promise(r => setTimeout(r, ms));
        const genName = (avoid) => {
          const av = new Set((avoid || []).map(x => String(x || '').trim().toLowerCase()));
          for (let i = 0; i < 16; i++) {
            let c = '';
            try { if (typeof window.__generateNightcampCharName === 'function') c = String(window.__generateNightcampCharName(5, 12) || '').trim(); } catch (_) {}
            if (!c) {
              const p1 = ['Dark','Shadow','Blood','Frost','Flame','Storm','Void','Crimson','Silver','Night','Kuro','Yami','Ashen','Silent','Iron','Chaos'];
              const p2 = ['Lord','King','Knight','Reaper','Slayer','Wolf','Raven','Blade','Fang','Walker','Hunter','Mage','Viper','Hawk','Soul','Crown'];
              c = p1[Math.floor(Math.random() * p1.length)] + p2[Math.floor(Math.random() * p2.length)];
            }
            if (c.length >= 2 && c.length <= 16 && !av.has(c.toLowerCase())) return c;
          }
          const fp1 = ['Dark','Shadow','Blood','Frost','Flame','Storm','Void','Crimson','Silver','Night'];
          const fp2 = ['Reign','Lord','Knight','Reaper','Blade','Fang','Hunter','Viper','Soul','Crown'];
          return fp1[Math.floor(Math.random() * fp1.length)] + fp2[Math.floor(Math.random() * fp2.length)];
        };

        (async () => {
          try {
            const NC = window.NC;
            const O = NC?.Online;
            const game = NC?.game;
            const p = game?.player;

            // 1. Stop auto/quest & escape combat if in-world
            window.__isBotRunning = false;
            try { if (NC?.QuestAuto?.on) NC.QuestAuto.stop?.('Char Renew'); } catch (_) {}
            try { if (NC?.Auto?.on) { if (typeof NC.Auto.stop === 'function') NC.Auto.stop(game); else NC.Auto.toggle?.(game); } } catch (_) {}
            if (p && NC?.OnlineLobby?.entered) {
              const waitStart = Date.now();
              while (Date.now() - waitStart < 18000) {
                if ((p.dead || 0) > 0) {
                  saveSt({ statusText: '🕊️ ตัวละครตายอยู่ — กำลังเกิดกลับค่าย...' });
                  try { NC?.OnlineFlow?.respawn?.(); } catch (_) {}
                  try { document.querySelector('.dead-btn, [data-a="respawn"]')?.click?.(); } catch (_) {}
                  await sleep(1200);
                  continue;
                }
                const fl = (NC?.OnlineFlow && typeof NC.OnlineFlow.fightLeft === 'function') ? Number(NC.OnlineFlow.fightLeft() || 0) : 0;
                if (fl > 0) {
                  if (game?.mapId && game.mapId !== 'camp' && game.mapId !== 'homefarm') {
                    try { NC.Econ?.warp?.(game, 'camp', { auto: true }); } catch (_) {}
                  }
                  saveSt({ statusText: '🕊️ รอพ้นสถานะต่อสู้ ' + Math.ceil(fl) + ' วิ...' });
                  await sleep(1200);
                  continue;
                }
                break;
              }
              try { if (NC?.Travel?.on) NC.Travel.stop?.(''); } catch (_) {}

              // Pre-Renew Valuable Scan & Shared Account Vault Deposit BEFORE leaving world!
              if (st.vaultSaveEnabled && NC?.OnlineWorld?.ready) {
                try {
                  saveSt({ statusText: '🔍 กำลังเช็กราคาตลาดของราคาแพงในตัวก่อน Renew...' });
                  const scan = await ${scanFnExpr};
                  const wantCoins = Boolean(st.vaultSaveCoins && scan && scan.freeGold >= 500);
                  if (scan && scan.ok && ((scan.valuables && scan.valuables.length > 0) || wantCoins)) {
                    if (!scan.hasPremium) {
                      if (scan.valuables.length > 0 && st.vaultProtectFreeValuables) {
                        const topP = scan.valuables.slice(0, 3).map(x => x.name + (x.totalPrice > 0 ? ' (~' + x.totalPrice.toLocaleString() + 'g)' : '')).join(', ');
                        saveSt({
                          skipDeleteOldChar: true,
                          vaultDepositSummary: 'ไม่มี Premium ฝากคลังไม่ได้ · เก็บตัวเก่าไว้ไม่ลบ (มีของแพง ' + scan.valuables.length + ' ชิ้น: ' + topP + ')',
                          statusText: '🛡️ พบของแพง ' + scan.valuables.length + ' ชิ้น (~' + scan.totalEstValue.toLocaleString() + 'g) แต่ไม่มี Premium ➔ จะเก็บตัวเก่าไว้ไม่ลบ!'
                        });
                        await sleep(800);
                      }
                    } else {
                      saveSt({ statusText: '🏃 กำลังกลับค่ายหาลุงโกโก้เพื่อฝากของแพง ' + scan.valuables.length + ' ชิ้นเข้าคลังร่วม...' });
                      const W = NC.OnlineWorld;
                      if (game.mapId !== 'camp') {
                        const wDl = Date.now() + 26000; let wSent = 0, wTry = 0;
                        while (game.mapId !== 'camp' && Date.now() < wDl) {
                          if ((p.dead || 0) > 0) { try { W.send({ action: 'respawn' }); } catch (_) {} await sleep(1200); continue; }
                          if (wTry < 3 && Date.now() - wSent > 2000 && typeof NC.Econ?.warp === 'function') { wSent = Date.now(); wTry++; try { NC.Econ.warp(game, 'camp', { auto: true }); } catch (_) {} }
                          else if (wTry >= 3 && (!NC.Travel?.on || NC.Travel?.target?.map !== 'camp')) { const cc = NC.Shop?.npc || { x: 1604, y: 2562 }; try { NC.Travel?.go?.(game, { map: 'camp', x: cc.x + 50, y: cc.y + 40, r: 40, name: 'ลุงโกโก้' }); } catch (_) {} }
                          await sleep(400);
                        }
                        try { NC.Travel?.stop?.(''); } catch (_) {}
                      }
                      if (game.mapId === 'camp') {
                        const coco = NC.Shop?.npc || { x: 1604, y: 2562 };
                        if (Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y) > 155) {
                          const walkDl = Date.now() + 13000;
                          try { NC.Travel?.go?.(game, { map: 'camp', x: coco.x + 55, y: coco.y + 35, r: 35, name: 'ลุงโกโก้' }); } catch (_) {}
                          while (Date.now() < walkDl && Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y) > 150) await sleep(240);
                          try { NC.Travel?.stop?.(''); NC.Travel?.cancel?.(game); } catch (_) {}
                        }
                        for (const it of scan.valuables) {
                          if (it.k === 'item' && it.isWorn && it.id && typeof NC.equip === 'function') {
                            try { NC.equip(game, it.id); await sleep(300); } catch (_) {}
                          }
                        }
                        try { W.send({ action: 'vault', kind: 'open' }); } catch (_) {}
                        await sleep(950);
                        const vault = NC.PremiumOnline?.state?.()?.vault || null;
                        if (vault && vault.premium !== false) {
                          let freeSlots = Math.max(0, (Number(vault.slots) || 50) - (Number(vault.used) || 0));
                          const exMats = new Set((Array.isArray(vault.items) ? vault.items : []).filter(x => x && x.k === 'mat').map(x => x.id + '|' + ((x.b | 0) > 0 ? 'b' : 'o')));
                          let depCnt = 0, depVal = 0, unsaved = 0;
                          for (const it of scan.valuables) {
                            const isSingle = (it.k === 'item' || it.k === 'rune' || it.u > 0);
                            const sk = it.id + '|' + (it.own ? 'b' : 'o');
                            const needSlot = isSingle || !exMats.has(sk);
                            if (needSlot && freeSlots <= 0) { unsaved++; continue; }
                            try {
                              const thing = isSingle ? { k: it.k, id: it.id, u: it.u } : Object.assign({ k: it.k, id: it.id, n: it.n }, it.st ? { st: it.st } : {});
                              W.send({ action: 'vault', kind: 'put', thing });
                              depCnt++; depVal += Number(it.totalPrice || 0);
                              if (needSlot) { freeSlots = Math.max(0, freeSlots - 1); if (!isSingle) exMats.add(sk); }
                              await sleep(280);
                            } catch (_) { unsaved++; }
                          }
                          let depCoins = 0;
                          if (st.vaultSaveCoins) {
                            const fg = NC.Bound?.free ? Math.max(0, NC.Bound.free(p, 'gold') | 0) : Math.max(0, p.coins | 0);
                            if (fg > 0) {
                              const bc = Number(p.coins || 0);
                              try { W.send({ action: 'vault', kind: 'coinsIn', coins: fg }); } catch (_) {}
                              const t0 = Date.now();
                              while (Date.now() - t0 < 2500 && Number(p.coins || 0) >= bc) await sleep(200);
                              depCoins = Math.max(0, bc - Number(p.coins || 0)) || fg;
                            }
                          }
                          await sleep(450);
                          try { W.send({ action: 'vault', kind: 'close' }); } catch (_) {}
                          await sleep(400);
                          const pts = [];
                          if (depCnt > 0) pts.push('ฝากของแพง ' + depCnt + ' ชิ้น (~' + depVal.toLocaleString() + 'g)');
                          if (depCoins > 0) pts.push('เหรียญ ' + depCoins.toLocaleString() + 'g');
                          if (unsaved > 0) pts.push('คลังเต็มค้าง ' + unsaved + ' ชิ้น');
                          const sumTxt = pts.length ? ('🏦 ' + pts.join(' · ') + ' เข้าคลังร่วมแล้ว') : '';
                          saveSt({
                            vaultDepositSummary: unsaved > 0 && st.vaultProtectFreeValuables ? (sumTxt + ' (เก็บตัวเก่าไว้ไม่ลบ)') : sumTxt,
                            skipDeleteOldChar: Boolean(unsaved > 0 && st.vaultProtectFreeValuables),
                            statusText: (sumTxt || '🏦 ฝากคลังร่วมแล้ว') + ' ➔ กำลังออกจากแมพเพื่อ Renew...'
                          });
                        } else if (scan.valuables.length > 0 && st.vaultProtectFreeValuables) {
                          saveSt({ skipDeleteOldChar: true, vaultDepositSummary: 'เปิดคลังร่วมไม่ได้ — เก็บตัวเก่าไว้ไม่ลบ (มีของแพง ' + scan.valuables.length + ' ชิ้น)' });
                        }
                      } else if (scan.valuables.length > 0 && st.vaultProtectFreeValuables) {
                        saveSt({ skipDeleteOldChar: true, vaultDepositSummary: 'กลับค่ายฝากคลังไม่สำเร็จ — เก็บตัวเก่าไว้ไม่ลบ (มีของแพง ' + scan.valuables.length + ' ชิ้น)' });
                      }
                    }
                  }
                } catch (_) {}
              }

              saveSt({ phase: 'lobby_renew', statusText: '🕊️ กำลังออกจากแมพเพื่อสร้างตัวใหม่...' });
              try { if (O?.socket?.open && O?.matchId) await O.socket.leaveMatch(O.matchId); } catch (_) {}
              try { O?.forgetMachine?.(); } catch (_) {}
              try { O?.stop?.(); } catch (_) {}
              await sleep(1500);
            }

            if (!O || typeof O.characters !== 'function') {
              saveSt({ active: false, phase: 'error', error: 'ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์เกม', statusText: '⚠️ ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์เกม' });
              return;
            }
            if (!O.session && typeof O.prepare === 'function') { try { await O.prepare(); } catch (_) {} }
            if (!O.session && typeof O.renewSession === 'function') { try { await O.renewSession(); } catch (_) {} }

            saveSt({ phase: 'lobby_renew', statusText: '🕊️ กำลังโหลดช่องตัวละคร...' });
            let slotsData = null;
            for (let i = 0; i < 3; i++) {
              try {
                slotsData = await O.characters();
                if (slotsData && Array.isArray(slotsData.slots) && slotsData.slots.length) break;
              } catch (_) {
                if (i === 0 && typeof O.renewSession === 'function') { try { await O.renewSession(); } catch (__) {} }
                if (i < 2) await sleep(1500);
              }
            }
            const slots = Array.isArray(slotsData?.slots) ? slotsData.slots : [];
            const filled = slots.filter(s => s && !s.empty);
            let empty = slots.filter(s => s && s.empty);
            const oldLow = oldName.toLowerCase();
            let oldObj = (oldLow ? filled.find(s => String(s.name || '').trim().toLowerCase() === oldLow) : null)
              || (oldSlot >= 0 ? filled.find(s => Number(s.slot) === oldSlot) : null)
              || (Number.isInteger(slotsData?.active) ? filled.find(s => Number(s.slot) === Number(slotsData.active)) : null)
              || filled[0] || null;

            const tryDel = async (obj, tries) => {
              if (!obj || obj.empty || !obj.name) return { deleted: false, note: 'ไม่มีตัวเก่าให้ลบ' };
              for (let a = 0; a < tries; a++) {
                try {
                  await O.deleteSlot(Number(obj.slot), String(obj.name));
                  return { deleted: true, note: 'ลบตัวเก่า "' + obj.name + '" เรียบร้อย' };
                } catch (e) {
                  const m = String(e && e.message || e);
                  if (/still in play|in play|busy|active|session|online|อยู่ในเกม|กำลังเล่น/i.test(m) && a < tries - 1) {
                    await sleep(2000);
                    continue;
                  }
                  break;
                }
              }
              return { deleted: false, note: 'ลบตัวเก่า "' + obj.name + '" ไม่ได้ (ปล่อยไว้ตามเดิม)' };
            };

            let delEarly = false, delNote = '';
            if (empty.length === 0) {
              if (st.skipDeleteOldChar) {
                const pMsg = '🛡️ หยุด Renew: ช่องตัวละครเต็ม (3/3) และตัวเก่ามีของราคาแพงที่ยังไม่ได้ฝากคลัง — ' + (st.vaultDepositSummary || 'เก็บตัวเก่าไว้ปลอดภัยแล้ว');
                saveSt({ active: false, phase: 'error', error: pMsg, deleteNote: st.vaultDepositSummary || '', statusText: pMsg });
                setTimeout(() => { window.location.reload(); }, 500);
                return;
              }
              saveSt({ statusText: '🗑️ ช่องเต็ม (3/3) — กำลังพยายามลบตัวเก่า...' });
              const cands = [];
              if (oldObj) cands.push(oldObj);
              cands.push(...filled.filter(s => !oldObj || s.slot !== oldObj.slot).sort((a, b) => (Number(a.lv) || 0) - (Number(b.lv) || 0)));
              for (const c of cands) {
                const r = await tryDel(c, 4);
                delNote = r.note;
                if (r.deleted) { delEarly = true; break; }
              }
              if (delEarly) {
                try { slotsData = await O.characters(); empty = (slotsData?.slots || []).filter(s => s && s.empty); } catch (_) {}
              }
              if (empty.length === 0) {
                saveSt({ active: false, phase: 'error', error: 'ช่องตัวละครเต็ม (3/3) ลบตัวเก่าไม่ได้', statusText: '⚠️ ช่องตัวละครเต็ม (3/3) ลบตัวเก่าไม่ได้' });
                setTimeout(() => { window.location.reload(); }, 400);
                return;
              }
            }

            const targetSlot = Number(empty[0].slot);
            const avoid = (slotsData?.slots || []).filter(s => s && !s.empty && s.name).map(s => String(s.name).trim());
            const look = (NC?.Look && typeof NC.Look.random === 'function') ? NC.Look.random() : { g: 'f', hair: 'bun', hc: 'pink', eyes: 'round', ec: 'blue', mouth: 'smile' };
            let createdName = '', lastErr = '';
            for (let rd = 0; rd < 5 && !createdName; rd++) {
              if (rd > 0) {
                saveSt({ statusText: '⏳ ลองสร้างตัวละครใหม่อีกครั้ง (รอบ ' + (rd + 1) + '/5)...' });
                await sleep(2200);
                try {
                  const chk = await O.characters();
                  const hit = (chk?.slots || []).find(s => s && Number(s.slot) === targetSlot && !s.empty && s.name);
                  if (hit) { createdName = String(hit.name).trim(); break; }
                } catch (_) {}
              }
              for (let nt = 0; nt < 8; nt++) {
                let cand = (rd === 0 && nt === 0 && st.customName.length >= 2) ? st.customName : '';
                if (!cand && typeof window.__pickFreeNightcampCharName === 'function') {
                  try {
                    const pickedFree = String(await window.__pickFreeNightcampCharName(5, 13) || '').trim();
                    if (pickedFree && !avoid.some(x => String(x || '').toLowerCase() === pickedFree.toLowerCase())) cand = pickedFree;
                  } catch (_) {}
                }
                if (!cand) cand = genName(avoid);
                avoid.push(cand);
                saveSt({ newSlot: targetSlot, newCharName: cand, statusText: '🕊️ กำลังสร้างตัวใหม่ "' + cand + '" (ช่อง ' + (targetSlot + 1) + ')...' });
                try {
                  await O.createHero(targetSlot, cand, look);
                  createdName = cand;
                  break;
                } catch (e) {
                  lastErr = String(e && e.message || e);
                  if (/name|ชื่อ|duplicate|ซ้ำ|invalid|คำ|already|taken|length|ตัวอักษร/i.test(lastErr)) continue;
                  break;
                }
              }
            }

            if (!createdName) {
              saveSt({ active: false, phase: 'error', error: lastErr || 'สร้างตัวใหม่ไม่สำเร็จ', statusText: '⚠️ สร้างตัวใหม่ไม่สำเร็จ: ' + lastErr.slice(0, 50) });
              return;
            }

            let deletedOld = delEarly;
            if (!delEarly && st.skipDeleteOldChar) {
              deletedOld = false;
              delNote = st.vaultDepositSummary || 'เก็บตัวเก่าไว้ไม่ลบเพราะมีของแพง';
            } else if (!delEarly && oldObj && Number(oldObj.slot) !== targetSlot && oldObj.name) {
              saveSt({ newSlot: targetSlot, newCharName: createdName, statusText: '✨ สร้างตัว "' + createdName + '" แล้ว — กำลังลบตัวเก่า "' + oldObj.name + '"...' });
              const dr = await tryDel(oldObj, 3);
              deletedOld = dr.deleted;
              delNote = dr.note;
            }

            for (let pt = 0; pt < 3; pt++) {
              try { await O.pickSlot(targetSlot); break; } catch (_) { if (pt < 2) await sleep(800); }
            }

            try {
              const rawAuth = localStorage.getItem('pelican_auth_cfg');
              const ac = rawAuth ? (JSON.parse(rawAuth) || {}) : {};
              ac.charName = createdName;
              ac.charEditedAt = Date.now();
              localStorage.setItem('pelican_auth_cfg', JSON.stringify(ac));
              if (window.__authConfig) { window.__authConfig.charName = createdName; window.__authConfig.charEditedAt = ac.charEditedAt; }
              localStorage.setItem('pelican_plan_script_enabled', 'true');
              localStorage.setItem('pelican_plan_user_disabled', 'false');
              localStorage.setItem('pelican_bot_running', 'true');
            } catch (_) {}

            saveSt({
              phase: 'entering_new_char',
              newSlot: targetSlot,
              newCharName: createdName,
              deletedOldChar: deletedOld,
              deleteNote: delNote,
              error: '',
              statusText: '🚀 สร้างตัว "' + createdName + '" สำเร็จ' + (st.vaultDepositSummary ? ' (' + st.vaultDepositSummary + (deletedOld ? ' · ลบตัวเก่าแล้ว' : '') + ')' : (deletedOld ? ' (ลบตัวเก่าแล้ว)' : '')) + ' — กำลังเข้าเกม...'
            });
            await sleep(400);
            try {
              const U = window.NC?.OnlineUpdate;
              if (U && typeof U.leave === 'function') U.leave();
              else window.location.reload();
            } catch (_) {
              window.location.reload();
            }
          } catch (err) {
            saveSt({ active: false, phase: 'error', error: String(err && err.message || err), statusText: '⚠️ Renew ผิดพลาด: ' + String(err && err.message || err).slice(0, 60) });
          }
        })();

        return { success: true, fallbackV2: true, state: st };
      } catch (e) {
        return { success: false, error: String(e && e.message || e) };
      }
    })()`;

    const res = await evalProfilePort(profile.debugPort, evalCode, 8000);
    if (!res || res.success === false || (res.result && res.result.success === false)) {
      const errMsg = res?.result?.error || res?.error || "ส่งคำสั่ง Renew ไปที่จอเกมไม่สำเร็จ";
      const curRs = renewStateByProfile.get(pid);
      if (curRs) {
        curRs.active = false;
        curRs.phase = "error";
        curRs.error = errMsg;
        curRs.statusText = `⚠️ ${errMsg}`;
      }
      return { success: false, error: errMsg };
    }

    return {
      success: true,
      planId,
      planName,
      source,
      renewState: getRenewStateSnapshot(pid)
    };
  } finally {
    renewTriggerInFlight.delete(pid);
  }
}

async function dismissProfileTrash(profileId) {
  const pid = String(profileId || "");
  const tr = getOrCreateDeathTracker(pid);
  tr.timestamps = [];
  tr.trashMarked = false;
  tr.trashMarkedAt = 0;
  tr.trashReason = "";
  tr.dismissedAt = Date.now();
  tr.wasDead = false;
  try {
    const profile = loadProfiles().find(p => p && String(p.id) === pid);
    if (profile && profile.debugPort) {
      evalProfilePort(profile.debugPort, `(() => { try { if (typeof window.__resetNcDeathTracker === 'function') window.__resetNcDeathTracker(); } catch (_) {} return true; })()`, 2500).catch(() => {});
    }
  } catch (_) {}
  return { success: true };
}

async function cancelProfileRenew(profileId) {
  const pid = String(profileId || "");
  const rs = renewStateByProfile.get(pid);
  if (rs) {
    rs.active = false;
    rs.phase = "idle";
    rs.celebratingUntil = 0;
    rs.error = "";
    rs.statusText = "⏹️ ยกเลิกการ Renew แล้ว";
  }
  try {
    const profile = loadProfiles().find(p => p && String(p.id) === pid);
    if (profile && profile.debugPort) {
      await evalProfilePort(profile.debugPort, `(() => { try { if (typeof window.__cancelCharRenew === 'function') return window.__cancelCharRenew(); } catch (_) {} return true; })()`, 3500).catch(() => {});
    }
  } catch (_) {}
  return { success: true };
}

function processProfileDeathAndRenew(profile, liveState, isOnline) {
  const pid = String(profile.id || "");
  const settings = loadAutoRenewSettings();
  const threshold = settings.deathCountThreshold;
  const windowMinutes = settings.deathWindowMinutes;
  const windowMs = windowMinutes * 60 * 1000;
  const now = Date.now();

  const tr = getOrCreateDeathTracker(pid);
  let rs = renewStateByProfile.get(pid) || null;

  // 1. Sync Renew state from client liveState.charRenew
  const cr = (isOnline && liveState && liveState.charRenew && typeof liveState.charRenew === "object")
    ? liveState.charRenew
    : null;
  if (cr) {
    if (cr.active && cr.phase && cr.phase !== "idle" && cr.phase !== "done" && cr.phase !== "error") {
      if (!rs) {
        rs = {
          active: true,
          phase: cr.phase,
          source: cr.source || "manual",
          planId: cr.targetPlanId || "",
          planName: cr.targetPlanName || "",
          oldCharName: cr.oldCharName || "",
          newCharName: cr.newCharName || "",
          deletedOldChar: Boolean(cr.deletedOldChar),
          deleteNote: cr.deleteNote || "",
          statusText: cr.statusText || "🕊️ กำลัง Renew ตัวละคร...",
          error: "",
          startedAt: cr.startedAt || now,
          completedAt: 0,
          celebratingUntil: 0,
          lastRenewAt: cr.startedAt || now,
          planPushedForNewChar: false,
          syncedNewCharName: ""
        };
        renewStateByProfile.set(pid, rs);
      } else {
        rs.active = true;
        rs.phase = cr.phase;
        if (cr.source) rs.source = cr.source;
        if (cr.targetPlanId) rs.planId = cr.targetPlanId;
        if (cr.targetPlanName) rs.planName = cr.targetPlanName;
        if (cr.oldCharName) rs.oldCharName = cr.oldCharName;
        if (cr.newCharName) rs.newCharName = cr.newCharName;
        rs.deletedOldChar = Boolean(cr.deletedOldChar);
        if (cr.deleteNote) rs.deleteNote = cr.deleteNote;
        if (cr.statusText) rs.statusText = cr.statusText;
        rs.error = cr.error || "";
      }
      // Immediately persist the newly created hero name into profiles.json so auth_sync & browser_mode lock onto the new hero!
      if (cr.phase === "entering_new_char" && cr.newCharName && rs.syncedNewCharName !== cr.newCharName) {
        rs.syncedNewCharName = cr.newCharName;
        syncRenewedCharNameToProfile(pid, cr.newCharName);
      }
      // Ensure trash mark stays cleared while renewing
      tr.trashMarked = false;
      tr.timestamps = [];
    } else if (cr.phase === "done" && Number(cr.completedAt) > 0) {
      const prevCompleted = Number(rs?.completedAt) || 0;
      const isFreshDone = Number(cr.completedAt) > prevCompleted && (now - Number(cr.completedAt) < 120000);
      if (isFreshDone) {
        if (!rs) {
          rs = { lastRenewAt: Number(cr.completedAt) };
          renewStateByProfile.set(pid, rs);
        }
        rs.active = false;
        rs.phase = "done";
        rs.source = cr.source || rs.source || "manual";
        rs.planId = cr.targetPlanId || rs.planId || "";
        rs.planName = cr.targetPlanName || rs.planName || "";
        rs.oldCharName = cr.oldCharName || rs.oldCharName || "";
        rs.newCharName = cr.newCharName || rs.newCharName || "";
        rs.deletedOldChar = Boolean(cr.deletedOldChar);
        rs.deleteNote = cr.deleteNote || "";
        rs.statusText = cr.statusText || `✨ Renew สำเร็จ! สร้างตัว "${rs.newCharName}"`;
        rs.error = "";
        rs.completedAt = Number(cr.completedAt);
        rs.celebratingUntil = now + 10000;
        rs.lastRenewAt = now;
        tr.timestamps = [];
        tr.trashMarked = false;
        tr.trashMarkedAt = 0;
        tr.trashReason = "";
        tr.dismissedAt = now;
        if (rs.newCharName) {
          tr.charName = rs.newCharName;
          if (rs.syncedNewCharName !== rs.newCharName) {
            rs.syncedNewCharName = rs.newCharName;
            syncRenewedCharNameToProfile(pid, rs.newCharName);
          }
        }

        // Re-push assigned Plan once the new character is in-world so Plan Script definitely starts fresh!
        if (rs.planId && !rs.planPushedForNewChar) {
          rs.planPushedForNewChar = true;
          const planToPush = (loadPlans().profiles || []).find(pl => pl && String(pl.id) === String(rs.planId));
          if (planToPush) {
            setImmediate(() => {
              planSync.push(profile, planToPush, true).catch(() => {});
            });
          }
        }
      }
    } else if (cr.phase === "error" && rs && rs.active) {
      rs.active = false;
      rs.phase = "error";
      rs.error = cr.error || "Renew ไม่สำเร็จ";
      rs.statusText = cr.statusText || `⚠️ ${rs.error}`;
    }
  }

  // Server-side completion detector (handles tabs running older bot.js that finished reload & entered world on the brand-new hero!)
  if (rs && rs.active && rs.phase === "entering_new_char" && rs.newCharName && isOnline && liveState && liveState.screenPhase === "in_game") {
    const liveChar = String(liveState.charName || "").trim();
    if (liveChar && liveChar.toLowerCase() === String(rs.newCharName).trim().toLowerCase()) {
      rs.active = false;
      rs.phase = "done";
      rs.completedAt = now;
      rs.celebratingUntil = now + 10000;
      rs.lastRenewAt = now;
      rs.statusText = `✨ Renew สำเร็จ! สร้างตัว "${liveChar}"${rs.deletedOldChar ? " (ลบตัวเก่าแล้ว)" : ""}`;
      tr.timestamps = [];
      tr.trashMarked = false;
      tr.charName = liveChar;
      syncRenewedCharNameToProfile(pid, liveChar);
      if (rs.planId && !rs.planPushedForNewChar) {
        rs.planPushedForNewChar = true;
        const planToPush = (loadPlans().profiles || []).find(pl => pl && String(pl.id) === String(rs.planId));
        if (planToPush) {
          setImmediate(() => {
            planSync.push(profile, planToPush, true).catch(() => {});
          });
        }
      }
      if (profile.debugPort && !liveState.isBotRunning) {
        evalProfilePort(profile.debugPort, `(() => { try { localStorage.removeItem('pelican_char_renew_state_v1'); if (typeof window.startMasterBot === 'function') window.startMasterBot('bot'); } catch (_) {} return true; })()`, 3000).catch(() => {});
      }
    }
  }

  const renewSnap = getRenewStateSnapshot(pid);

  // 2. Track player deaths when online & in-game (and not currently renewing)
  const inGameNow = Boolean(isOnline && liveState && liveState.screenPhase === "in_game");
  if (inGameNow && !renewSnap.active) {
    const curChar = String(liveState.charName || "").trim();
    if (curChar && curChar !== "…") {
      if (tr.charName && tr.charName !== curChar) {
        tr.timestamps = [];
        tr.trashMarked = false;
        tr.trashMarkedAt = 0;
        tr.trashReason = "";
        tr.wasDead = false;
      }
      tr.charName = curChar;
    }

    // Merge client-side rising-edge death timestamps (works accurately even between 2s server polls!)
    if (Array.isArray(liveState.recentDeathTimestamps)) {
      for (const rawTs of liveState.recentDeathTimestamps) {
        const ts = Number(rawTs);
        if (!Number.isFinite(ts) || ts <= tr.dismissedAt || (now - ts) > windowMs) continue;
        if (!tr.timestamps.some(existing => Math.abs(existing - ts) < 3500)) {
          tr.timestamps.push(ts);
          if (ts > tr.lastDeathAt) tr.lastDeathAt = ts;
        }
      }
    }

    // Fallback server-side edge detection (works even on tabs running older bot.js)
    const isDeadNow = Boolean(
      liveState.isDead ||
      (typeof liveState.hp === "number" && typeof liveState.hpMax === "number" && liveState.hpMax > 0 && liveState.hp <= 0)
    );
    if (isDeadNow && !tr.wasDead && (now - tr.lastDeathAt >= 4000)) {
      if (!tr.timestamps.some(existing => Math.abs(existing - now) < 3500)) {
        tr.timestamps.push(now);
      }
      tr.lastDeathAt = now;
    }
    tr.wasDead = isDeadNow;

    // Prune timestamps outside the configured sliding window
    tr.timestamps = tr.timestamps
      .filter(ts => (now - ts) <= windowMs && ts > tr.dismissedAt)
      .sort((a, b) => a - b);

    // Check Trash threshold (e.g. 5 deaths in 5 minutes)
    if (!tr.trashMarked && tr.timestamps.length >= threshold) {
      tr.trashMarked = true;
      tr.trashMarkedAt = now;
      tr.trashReason = `ตาย ${tr.timestamps.length}/${threshold} รอบ ภายใน ${windowMinutes} นาที`;
    }

    // 3. Auto Renew trigger: ONLY fires when profile is marked "ขยะ" AND Auto Renew is ON!
    const lastRenewAt = Number(rs?.lastRenewAt) || 0;
    const canAutoRenew = Boolean(
      settings.enabled &&
      tr.trashMarked &&
      !renewSnap.active &&
      !renewTriggerInFlight.has(pid) &&
      !profile.isBanned &&
      !profile.isJailed &&
      !profile.isIpDeviceBlocked &&
      !liveState?.gemRush?.enabled &&
      (now - lastRenewAt >= 60000)
    );
    if (canAutoRenew) {
      const nextPlan = pickNextAutoRenewPlan();
      setImmediate(() => {
        triggerProfileRenew(pid, {
          planId: nextPlan.planId,
          source: "auto_renew",
          oldCharName: curChar || profile.lastCharName || ""
        }).catch(() => {});
      });
    }
  } else if (!inGameNow) {
    tr.wasDead = false;
  }

  return {
    trashState: {
      marked: Boolean(tr.trashMarked && !renewSnap.active),
      deathCount: tr.timestamps.length,
      threshold,
      windowMinutes,
      markedAt: tr.trashMarkedAt || 0,
      reason: tr.trashReason || (tr.timestamps.length > 0 ? `ตาย ${tr.timestamps.length}/${threshold} รอบ ใน ${windowMinutes} นาที` : "")
    },
    renewState: renewSnap
  };
}

function getAutoRenewPublicSummary(enrichedProfiles = []) {
  const settings = loadAutoRenewSettings();
  const plansData = loadPlans();
  const planMap = new Map((plansData.profiles || []).map(pl => [String(pl.id), pl]));
  const resolvedPlans = settings.planIds.map((pid, idx) => {
    const pl = planMap.get(String(pid));
    return {
      index: idx,
      planId: String(pid),
      name: pl ? (pl.name || pid) : `(ไม่พบ Plan: ${pid})`,
      missing: !pl,
      class1Target: pl?.class1Target || "",
      class2Target: pl?.class2Target || "",
      isNext: settings.planIds.length > 0 && idx === (settings.rotationIndex % settings.planIds.length)
    };
  });
  let trashCount = 0;
  let activeRenewCount = 0;
  for (const p of (enrichedProfiles || [])) {
    if (p?.trashState?.marked) trashCount++;
    if (p?.renewState?.active || p?.renewState?.celebrating) activeRenewCount++;
  }
  return {
    ...settings,
    resolvedPlans,
    trashCount,
    activeRenewCount
  };
}

// ============================================================================
// ⏱️ DELAY LAUNCH ENGINE (Auto Close All & Randomized Staggered Relaunch on Non-Update Mass Disconnect)
// ============================================================================
const DELAY_LAUNCH_CONFIG_FILE = path.join(DATA_DIR, "delay_launch_config.json");
const DEFAULT_DELAY_LAUNCH_CONFIG = {
  enabled: false, // ค่าเริ่มต้น: ปิด (Default OFF)
  launchUnit: "per_screen", // 'per_screen' (ต่อ 1 จอ) | 'per_device' (ต่อ 1 Device = 2 จอ)
  minDelayMinutes: 1, // สุ่มขั้นต่ำกี่นาที (เช่น 1 นาที)
  maxDelayMinutes: 10, // สุ่มสูงสุดกี่นาที (เช่น 10 นาที)
  intraDeviceMinSec: 5, // ดีเลย์เปิดจอที่ 2 ใน Device เดียวกัน ขั้นต่ำ (วินาที)
  intraDeviceMaxSec: 10, // ดีเลย์เปิดจอที่ 2 ใน Device เดียวกัน สูงสุด (วินาที)
  minSimultaneousDisconnects: 2, // จำนวนจอหลุดพร้อมกันขั้นต่ำที่จะทริกเกอร์ระบบ
  disconnectWindowSec: 25 // หน้าต่างเวลาตรวจจับว่าหลุดพร้อมกัน (วินาที)
};

let cachedDelayLaunchConfig = null;
const delayLaunchProfileTracker = new Map(); // profileId -> { confirmedInGameAt, lastInGameAt, wasBotRunning, disconnectedAt, lastPhase }
const userManualStopAtByProfile = new Map();
let lastUserStopAllAt = 0;
let lastServerUpdateOrMaintDetectedAt = 0;
let delayLaunchTriggerInFlight = false;

const delayLaunchQueueState = {
  active: false,
  triggeredAt: 0,
  triggerReason: "",
  triggerType: "", // 'auto_disconnect' | 'manual_trigger'
  launchUnit: "per_screen",
  minDelayMinutes: 1,
  maxDelayMinutes: 10,
  intraDeviceMinSec: 5,
  intraDeviceMaxSec: 10,
  totalCount: 0,
  launchedCount: 0,
  items: [], // [{ profileId, profileName, charName, deviceKey, deviceLabel, slotInDevice, delayMsFromPrev, scheduledAt, status: 'pending'|'launching'|'launched'|'failed', launchedAt, error }]
  lastEvent: null
};

function sanitizeDelayLaunchConfig(raw = {}) {
  const base = Object.assign({}, DEFAULT_DELAY_LAUNCH_CONFIG, (raw && typeof raw === "object") ? raw : {});
  const enabled = Boolean(base.enabled);
  const launchUnit = base.launchUnit === "per_device" ? "per_device" : "per_screen";
  let minDelayMinutes = Number(base.minDelayMinutes);
  if (!Number.isFinite(minDelayMinutes) || minDelayMinutes < 0.1) minDelayMinutes = 1;
  minDelayMinutes = Math.min(180, Math.round(minDelayMinutes * 10) / 10);
  let maxDelayMinutes = Number(base.maxDelayMinutes);
  if (!Number.isFinite(maxDelayMinutes) || maxDelayMinutes < minDelayMinutes) maxDelayMinutes = Math.max(minDelayMinutes, 10);
  maxDelayMinutes = Math.min(240, Math.round(maxDelayMinutes * 10) / 10);
  let intraDeviceMinSec = Math.round(Number(base.intraDeviceMinSec));
  if (!Number.isFinite(intraDeviceMinSec) || intraDeviceMinSec < 1) intraDeviceMinSec = 5;
  intraDeviceMinSec = Math.min(300, intraDeviceMinSec);
  let intraDeviceMaxSec = Math.round(Number(base.intraDeviceMaxSec));
  if (!Number.isFinite(intraDeviceMaxSec) || intraDeviceMaxSec < intraDeviceMinSec) intraDeviceMaxSec = Math.max(intraDeviceMinSec, 10);
  intraDeviceMaxSec = Math.min(600, intraDeviceMaxSec);
  let minSimultaneousDisconnects = Math.round(Number(base.minSimultaneousDisconnects));
  if (!Number.isFinite(minSimultaneousDisconnects) || minSimultaneousDisconnects < 1) minSimultaneousDisconnects = 2;
  minSimultaneousDisconnects = Math.min(50, minSimultaneousDisconnects);
  let disconnectWindowSec = Math.round(Number(base.disconnectWindowSec));
  if (!Number.isFinite(disconnectWindowSec) || disconnectWindowSec < 8) disconnectWindowSec = 25;
  disconnectWindowSec = Math.min(120, disconnectWindowSec);

  return {
    enabled,
    launchUnit,
    minDelayMinutes,
    maxDelayMinutes,
    intraDeviceMinSec,
    intraDeviceMaxSec,
    minSimultaneousDisconnects,
    disconnectWindowSec
  };
}

function loadDelayLaunchConfig() {
  if (cachedDelayLaunchConfig) return cachedDelayLaunchConfig;
  try {
    if (fs.existsSync(DELAY_LAUNCH_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DELAY_LAUNCH_CONFIG_FILE, "utf8"));
      cachedDelayLaunchConfig = sanitizeDelayLaunchConfig(parsed);
      return cachedDelayLaunchConfig;
    }
  } catch (_) {}
  cachedDelayLaunchConfig = sanitizeDelayLaunchConfig(DEFAULT_DELAY_LAUNCH_CONFIG);
  return cachedDelayLaunchConfig;
}

function saveDelayLaunchConfig(patch = {}) {
  const current = loadDelayLaunchConfig();
  const next = sanitizeDelayLaunchConfig(Object.assign({}, current, patch));
  cachedDelayLaunchConfig = next;
  try {
    writeJsonAtomic(DELAY_LAUNCH_CONFIG_FILE, next);
  } catch (_) {}
  return next;
}

async function syncDelayLaunchFlagToOpenClients(enabledVal) {
  const en = Boolean(enabledVal);
  const profiles = loadProfiles() || [];
  await Promise.allSettled(
    profiles
      .filter(p => p && p.debugPort && browserMode.isOpen(p.id))
      .map(p => evalProfilePort(p.debugPort, `window.__pmDelayLaunchEnabled = ${en};`, 1800))
  );
}

function markProfileBotResumeInStorage(profileId) {
  if (!profileId) return;
  try {
    const bsDir = path.join(SESSIONS_DIR, "_browser_storage");
    if (!fs.existsSync(bsDir)) fs.mkdirSync(bsDir, { recursive: true });
    const bsFile = path.join(bsDir, `${profileId}.json`);
    let bsData = {};
    if (fs.existsSync(bsFile)) {
      try { bsData = JSON.parse(fs.readFileSync(bsFile, "utf8")) || {}; } catch (_) { bsData = {}; }
    }
    bsData[`pelican_${profileId}__bot_running`] = "true";
    bsData[`pelican_${profileId}__auto_loop`] = "true";
    const authKey = `pelican_${profileId}__auth_cfg`;
    try {
      const prevAuth = JSON.parse(bsData[authKey] || "{}") || {};
      prevAuth.autoResumeBot = true;
      bsData[authKey] = JSON.stringify(prevAuth);
    } catch (_) {}
    writeJsonAtomic(bsFile, bsData);
  } catch (_) {}
}

async function launchSingleProfileFromDelayQueue(profileId, { resumeBot = true } = {}) {
  const allProfiles = loadAllRuntimeProfiles();
  const p0 = allProfiles.find(p => p && p.id === profileId);
  if (!p0) throw new Error("ไม่พบโปรไฟล์ " + profileId);
  if (p0.isBanned || p0.isJailed || p0.isIpDeviceBlocked) {
    throw new Error("ข้ามการเปิดจอเนื่องจากติดสถานะระงับ/คุก/มะเร็ง");
  }
  if (resumeBot) {
    markProfileBotResumeInStorage(profileId);
  }
  const profile = (!browserMode.isOpen(profileId)) ? ((await ensureUsableDebugPort(profileId)) || p0) : p0;
  if (isBrowserMode()) {
    const res = await browserMode.launch(profile);
    const delayCfg = loadDelayLaunchConfig();
    setTimeout(() => {
      evalProfilePort(
        profile.debugPort,
        `(() => {
          window.__pmDelayLaunchEnabled = ${Boolean(delayCfg.enabled)};
          if (${Boolean(resumeBot)}) {
            try { localStorage.setItem('pelican_bot_running', 'true'); localStorage.setItem('pelican_auto_loop', 'true'); } catch (_) {}
            if (window.__authConfig) window.__authConfig.autoResumeBot = true;
          }
        })()`,
        2500
      ).catch(() => {});
      scriptCoordinator.cycle?.().catch(() => {});
    }, 2200);
    if (profile.autoRegister || profile.loginSyncPending) {
      setImmediate(() => authSync.syncOne(loadAllRuntimeProfiles().find(x => x.id === profile.id) || profile).catch(() => {}));
      setTimeout(() => authSync.syncOne(loadAllRuntimeProfiles().find(x => x.id === profile.id) || profile).catch(() => {}), 3000);
    }
    return res;
  }
  return { success: false, error: "Unsupported mode" };
}

function getDelayLaunchQueueSnapshot() {
  const now = Date.now();
  const pendingItems = delayLaunchQueueState.items.filter(it => it.status === "pending");
  const nextItem = pendingItems[0] || null;
  return {
    active: Boolean(delayLaunchQueueState.active),
    triggeredAt: delayLaunchQueueState.triggeredAt || 0,
    triggerReason: delayLaunchQueueState.triggerReason || "",
    triggerType: delayLaunchQueueState.triggerType || "",
    launchUnit: delayLaunchQueueState.launchUnit || "per_screen",
    minDelayMinutes: delayLaunchQueueState.minDelayMinutes,
    maxDelayMinutes: delayLaunchQueueState.maxDelayMinutes,
    intraDeviceMinSec: delayLaunchQueueState.intraDeviceMinSec,
    intraDeviceMaxSec: delayLaunchQueueState.intraDeviceMaxSec,
    totalCount: delayLaunchQueueState.totalCount || 0,
    launchedCount: delayLaunchQueueState.items.filter(it => it.status === "launched").length,
    pendingCount: pendingItems.length,
    nextProfileId: nextItem ? nextItem.profileId : null,
    nextProfileName: nextItem ? nextItem.profileName : null,
    nextDeviceLabel: nextItem ? nextItem.deviceLabel : null,
    nextScheduledAt: nextItem ? nextItem.scheduledAt : 0,
    nextRemainingSec: nextItem ? Math.max(0, Math.ceil((nextItem.scheduledAt - now) / 1000)) : 0,
    items: delayLaunchQueueState.items.map(it => ({
      ...it,
      remainingSec: it.status === "pending" ? Math.max(0, Math.ceil((it.scheduledAt - now) / 1000)) : 0
    })),
    lastEvent: delayLaunchQueueState.lastEvent || null
  };
}

function buildDelayLaunchSchedule(profilesToQueue, cfg) {
  const minMs = Math.max(5000, Math.round(cfg.minDelayMinutes * 60 * 1000));
  const maxMs = Math.max(minMs, Math.round(cfg.maxDelayMinutes * 60 * 1000));
  const intraMinMs = Math.max(1000, Math.round(cfg.intraDeviceMinSec * 1000));
  const intraMaxMs = Math.max(intraMinMs, Math.round(cfg.intraDeviceMaxSec * 1000));
  const randInt = (a, b) => Math.floor(a + Math.random() * Math.max(1, b - a + 1));

  const now = Date.now();
  let cursorMs = now;
  const items = [];

  if (cfg.launchUnit === "per_device") {
    // Group profiles by Device Group (max 2 screens per Device bucket)
    const buckets = [];
    const byDevKey = new Map();
    for (const p of profilesToQueue) {
      const rawKey = String(
        (p.ipIsolation && p.ipIsolation.deviceGroupId) ||
        (p.deviceGroupIndex ? `dev_grp_${p.deviceGroupIndex}` : "") ||
        p.deviceId ||
        p.id
      );
      let bucket = byDevKey.get(rawKey);
      if (!bucket || bucket.members.length >= 2) {
        const subIdx = bucket ? (bucket.subIdx + 1) : 1;
        const devLabel = (p.ipIsolation && p.ipIsolation.deviceGroupName)
          ? p.ipIsolation.deviceGroupName
          : (p.deviceGroupIndex ? `Device Group #${p.deviceGroupIndex}` : `Device #${buckets.length + 1}`);
        bucket = {
          key: `${rawKey}_${subIdx}`,
          subIdx,
          label: devLabel,
          members: []
        };
        buckets.push(bucket);
        byDevKey.set(rawKey, bucket);
      }
      bucket.members.push(p);
    }

    buckets.forEach((b, bIdx) => {
      const deviceDelayMs = randInt(minMs, maxMs);
      cursorMs += deviceDelayMs;
      b.members.forEach((p, mIdx) => {
        let stepWaitMs = deviceDelayMs;
        if (mIdx > 0) {
          stepWaitMs = randInt(intraMinMs, intraMaxMs);
          cursorMs += stepWaitMs;
        }
        items.push({
          profileId: p.id,
          profileName: p.name || p.id,
          charName: (p.liveState && p.liveState.charName) || p.lastCharName || p.charName || "",
          deviceKey: b.key,
          deviceIndex: bIdx + 1,
          deviceLabel: b.label,
          slotInDevice: mIdx + 1,
          screensInDevice: b.members.length,
          delayMsFromPrev: stepWaitMs,
          scheduledAt: cursorMs,
          resumeBot: p._shouldResumeBot !== false,
          status: "pending",
          launchedAt: 0,
          error: ""
        });
      });
    });
  } else {
    // 'per_screen' (ต่อ 1 จอ)
    profilesToQueue.forEach((p, idx) => {
      const waitMs = randInt(minMs, maxMs);
      cursorMs += waitMs;
      const devLabel = (p.ipIsolation && p.ipIsolation.deviceGroupName)
        ? p.ipIsolation.deviceGroupName
        : (p.deviceGroupIndex ? `Device #${p.deviceGroupIndex}` : `จอที่ ${idx + 1}`);
      items.push({
        profileId: p.id,
        profileName: p.name || p.id,
        charName: (p.liveState && p.liveState.charName) || p.lastCharName || p.charName || "",
        deviceKey: `screen_${p.id}`,
        deviceIndex: idx + 1,
        deviceLabel: devLabel,
        slotInDevice: 1,
        screensInDevice: 1,
        delayMsFromPrev: waitMs,
        scheduledAt: cursorMs,
        resumeBot: p._shouldResumeBot !== false,
        status: "pending",
        launchedAt: 0,
        error: ""
      });
    });
  }

  return items;
}

async function startDelayLaunchQueueFromProfiles(targetProfiles, { reason = "ตรวจพบตัวละครหลุดพร้อมกัน", triggerType = "auto_disconnect" } = {}) {
  if (delayLaunchTriggerInFlight) return getDelayLaunchQueueSnapshot();
  delayLaunchTriggerInFlight = true;
  try {
    const cfg = loadDelayLaunchConfig();
    const eligible = (Array.isArray(targetProfiles) ? targetProfiles : []).filter(p => p && p.id && !p.isBanned && !p.isJailed && !p.isIpDeviceBlocked);
    if (eligible.length === 0) {
      return getDelayLaunchQueueSnapshot();
    }

    // 1. Mark bot resume in storage for every profile before closing all screens
    for (const p of eligible) {
      if (p._shouldResumeBot !== false) {
        markProfileBotResumeInStorage(p.id);
      }
      delayLaunchProfileTracker.delete(p.id);
    }

    // 2. Immediately close all open game windows so no client stays stuck on reconnect / character select logging simultaneous attempts
    console.warn(`[DelayLaunch] 🚨 ${reason} -> สั่งปิดทุกจอทันที (${eligible.length} จอ) และเริ่มคิวทยอยเปิดแบบสุ่มเวลา (${cfg.minDelayMinutes}–${cfg.maxDelayMinutes} นาที · โหมด ${cfg.launchUnit === "per_device" ? "ต่อ 1 Device (2 จอ)" : "ต่อ 1 จอ"})`);
    await stopAllProfiles().catch(() => {});

    // 3. Build randomized schedule
    const scheduleItems = buildDelayLaunchSchedule(eligible, cfg);
    delayLaunchQueueState.active = scheduleItems.length > 0;
    delayLaunchQueueState.triggeredAt = Date.now();
    delayLaunchQueueState.triggerReason = reason;
    delayLaunchQueueState.triggerType = triggerType;
    delayLaunchQueueState.launchUnit = cfg.launchUnit;
    delayLaunchQueueState.minDelayMinutes = cfg.minDelayMinutes;
    delayLaunchQueueState.maxDelayMinutes = cfg.maxDelayMinutes;
    delayLaunchQueueState.intraDeviceMinSec = cfg.intraDeviceMinSec;
    delayLaunchQueueState.intraDeviceMaxSec = cfg.intraDeviceMaxSec;
    delayLaunchQueueState.totalCount = scheduleItems.length;
    delayLaunchQueueState.launchedCount = 0;
    delayLaunchQueueState.items = scheduleItems;
    delayLaunchQueueState.lastEvent = {
      at: Date.now(),
      type: "triggered",
      reason,
      totalCount: scheduleItems.length,
      launchUnit: cfg.launchUnit
    };

    return getDelayLaunchQueueSnapshot();
  } finally {
    delayLaunchTriggerInFlight = false;
  }
}

function cancelDelayLaunchQueue(reason = "ผู้ใช้งานสั่งยกเลิกคิวทยอยเปิดจอ") {
  delayLaunchQueueState.active = false;
  for (const it of delayLaunchQueueState.items) {
    if (it.status === "pending") {
      it.status = "cancelled";
    }
  }
  delayLaunchQueueState.lastEvent = {
    at: Date.now(),
    type: "cancelled",
    reason
  };
  return getDelayLaunchQueueSnapshot();
}

async function launchNextInDelayQueueNow() {
  if (!delayLaunchQueueState.active) return getDelayLaunchQueueSnapshot();
  const pending = delayLaunchQueueState.items.filter(it => it.status === "pending");
  if (pending.length === 0) {
    delayLaunchQueueState.active = false;
    return getDelayLaunchQueueSnapshot();
  }
  const first = pending[0];
  const now = Date.now();
  const timeSavedMs = Math.max(0, first.scheduledAt - now);
  first.scheduledAt = now;
  // If per_device mode and there's a 2nd screen in the same device, shift it to now + 5-10s, and shift subsequent items by timeSavedMs
  for (let i = 1; i < pending.length; i++) {
    pending[i].scheduledAt = Math.max(now + 2000, pending[i].scheduledAt - timeSavedMs);
  }
  await tickDelayLaunchQueue();
  return getDelayLaunchQueueSnapshot();
}

let delayLaunchTickInFlight = false;
async function tickDelayLaunchQueue() {
  if (!delayLaunchQueueState.active || delayLaunchTickInFlight) return;
  const now = Date.now();
  const dueItem = delayLaunchQueueState.items.find(it => it.status === "pending" && now >= it.scheduledAt);
  if (!dueItem) {
    if (!delayLaunchQueueState.items.some(it => it.status === "pending" || it.status === "launching")) {
      delayLaunchQueueState.active = false;
      delayLaunchQueueState.lastEvent = {
        at: Date.now(),
        type: "completed",
        reason: `ทยอยเปิดจอครบทั้งหมด ${delayLaunchQueueState.totalCount} จอเรียบร้อยแล้ว`
      };
    }
    return;
  }

  delayLaunchTickInFlight = true;
  dueItem.status = "launching";
  try {
    console.log(`[DelayLaunch] 🚀 ถึงคิวเปิดจอ "${dueItem.profileName}" (${dueItem.deviceLabel} · จอ ${dueItem.slotInDevice}/${dueItem.screensInDevice})`);
    await launchSingleProfileFromDelayQueue(dueItem.profileId, { resumeBot: dueItem.resumeBot !== false });
    dueItem.status = "launched";
    dueItem.launchedAt = Date.now();
    delayLaunchQueueState.launchedCount = delayLaunchQueueState.items.filter(it => it.status === "launched").length;
  } catch (err) {
    dueItem.status = "failed";
    dueItem.error = err && err.message ? err.message : String(err);
    dueItem.launchedAt = Date.now();
  } finally {
    delayLaunchTickInFlight = false;
    if (!delayLaunchQueueState.items.some(it => it.status === "pending" || it.status === "launching")) {
      delayLaunchQueueState.active = false;
      delayLaunchQueueState.lastEvent = {
        at: Date.now(),
        type: "completed",
        reason: `ทยอยเปิดจอครบทั้งหมด ${delayLaunchQueueState.totalCount} จอเรียบร้อยแล้ว`
      };
    }
  }
}

setInterval(() => {
  tickDelayLaunchQueue().catch(() => {});
}, 1000).unref?.();

function evaluateMassDisconnectAndTriggerDelayLaunch(enrichedProfiles) {
  const cfg = loadDelayLaunchConfig();
  if (!cfg.enabled) {
    return;
  }
  if (delayLaunchQueueState.active || delayLaunchTriggerInFlight) {
    return;
  }
  const now = Date.now();
  if (now - lastUserStopAllAt < 30000) {
    return;
  }

  const list = Array.isArray(enrichedProfiles) ? enrichedProfiles : [];
  // 1. Check if any open screen reports a Game Patch Update or Server Maintenance notice
  const anyServerUpdateOrMaint = list.some(p => {
    if (!p || !p.isRunning || !p.liveState) return false;
    const s = p.liveState;
    if (s.isGameUpdateOffer || s.isServerMaintNotice) return true;
    const combinedTxt = [s.screenPhaseLabel, s.screenDetail, s.screenError, s.botStatus].filter(Boolean).join(" ");
    return /ต้องอัปเดตเกมก่อนเล่นต่อ|กดอัปเดตเพื่อเล่นต่อ|ประกาศอัปเดต|กำลังอัปเดต|ปิดปรับปรุง|maintenance/i.test(combinedTxt);
  });

  if (anyServerUpdateOrMaint) {
    lastServerUpdateOrMaintDetectedAt = now;
    for (const trk of delayLaunchProfileTracker.values()) {
      trk.disconnectedAt = 0;
    }
    return;
  }
  // Cool down for 90s after a server update / maintenance notice so normal patch reloads never trigger mass-close
  if (now - lastServerUpdateOrMaintDetectedAt < 90000) {
    return;
  }

  const windowMs = Math.max(10000, (Number(cfg.disconnectWindowSec) || 25) * 1000);
  const activeInGameOrRecent = [];
  const disconnectedInWindow = [];

  for (const p of list) {
    if (!p || !p.id) continue;
    if (p.isBanned || p.isJailed || p.isIpDeviceBlocked) {
      delayLaunchProfileTracker.delete(p.id);
      continue;
    }
    const manualStopAt = userManualStopAtByProfile.get(p.id) || 0;
    if (now - manualStopAt < 35000) {
      delayLaunchProfileTracker.delete(p.id);
      continue;
    }

    let trk = delayLaunchProfileTracker.get(p.id);
    if (!trk) {
      trk = { confirmedInGameAt: 0, lastInGameAt: 0, wasBotRunning: false, disconnectedAt: 0, lastPhase: "" };
      delayLaunchProfileTracker.set(p.id, trk);
    }

    const s = p.liveState;
    const isRealInGame = Boolean(
      p.isRunning &&
      s &&
      !s.error &&
      !s._syntheticLoading &&
      !s._cachedFallback &&
      (!s.screenPhase || s.screenPhase === "in_game")
    );

    if (isRealInGame) {
      if (!trk.confirmedInGameAt) trk.confirmedInGameAt = now;
      trk.lastInGameAt = now;
      trk.disconnectedAt = 0;
      trk.lastPhase = "in_game";
      if (s.isBotRunning || s.autoLoop || p.isAutoFarmRunning) {
        trk.wasBotRunning = true;
      }
      activeInGameOrRecent.push({ profile: p, trk });
      continue;
    }

    // Was this profile confirmed in-game within the last 90 seconds?
    const wasRecentlyInGame = trk.lastInGameAt > 0 && (now - trk.lastInGameAt < 90000);
    if (!wasRecentlyInGame) continue;

    // Ignore intentional Humanize AFK idle breaks & Post-Trade 5-min Lobby Hold
    if (s && (s.isHumanizeIdleDisconnect || s.isPostTradeLobbyHold || s.screenPhase === 'post_trade_lobby_hold')) {
      trk.disconnectedAt = 0;
      continue;
    }

    activeInGameOrRecent.push({ profile: p, trk });

    // It dropped out of in_game (either to reconnecting / char_select / login / loading / cachedFallback / closed unexpectedly)
    const droppedOut = Boolean(
      !p.isRunning ||
      !s ||
      s._cachedFallback ||
      s._syntheticLoading ||
      (s.screenPhase && s.screenPhase !== "in_game") ||
      (s.unexpectedDisconnectAt && Number(s.unexpectedDisconnectAt) > 0)
    );
    if (droppedOut) {
      if (!trk.disconnectedAt) {
        trk.disconnectedAt = (s && Number(s.unexpectedDisconnectAt) > 0) ? Number(s.unexpectedDisconnectAt) : now;
      }
      trk.lastPhase = (s && s.screenPhase) ? s.screenPhase : (!p.isRunning ? "window_closed" : "disconnected");
      if (now - trk.disconnectedAt <= windowMs) {
        disconnectedInWindow.push({ profile: p, trk });
      }
    }
  }

  if (activeInGameOrRecent.length === 0 || disconnectedInWindow.length === 0) {
    return;
  }

  const requiredCount = Math.min(
    Math.max(1, Number(cfg.minSimultaneousDisconnects) || 2),
    activeInGameOrRecent.length
  );

  if (disconnectedInWindow.length >= requiredCount) {
    // Collect ALL open / recently-in-game profiles to close and queue for staggered relaunch
    const allOpenOrRecent = list.filter(p => {
      if (!p || !p.id || p.isBanned || p.isJailed || p.isIpDeviceBlocked) return false;
      const trk = delayLaunchProfileTracker.get(p.id);
      return Boolean(p.isRunning || (trk && trk.lastInGameAt > 0 && (now - trk.lastInGameAt < 120000)));
    }).map(p => {
      const trk = delayLaunchProfileTracker.get(p.id);
      return {
        ...p,
        _shouldResumeBot: Boolean((trk && trk.wasBotRunning) || (p.liveState && (p.liveState.isBotRunning || p.liveState.autoLoop)) || p.isAutoFarmRunning || p.autoResumeBot || p.autoStart !== false)
      };
    });

    const reasonMsg = `ตรวจพบตัวละครหลุดออกจากเซิร์ฟเวอร์พร้อมกัน ${disconnectedInWindow.length}/${activeInGameOrRecent.length} จอ (โดยไม่ใช่การอัปเดตเซิร์ฟเวอร์)`;
    startDelayLaunchQueueFromProfiles(allOpenOrRecent, {
      reason: reasonMsg,
      triggerType: "auto_disconnect"
    }).catch(err => console.error("[DelayLaunch] Auto trigger failed:", err));
  }
}


const discordService = createDiscordBotService({
  dataDir: path.join(__dirname, "data"),
  loadProfiles,
  evalProfilePort,
  focusProfileWindow: (profileId) => {
    const profile = loadProfiles().find(p => p.id === profileId);
    if (profile && profile.debugPort) {
      http.get(`http://127.0.0.1:${profile.debugPort}/api/window?action=top`, () => {}).on('error', () => {});
    }
  },
  humanCheckSolver,
  getDeviceNickname: getEffectiveDeviceNickname,
  onCaptchaSolved: recordCaptchaSolved,
  stopProfile: stopSingleProfile,
  stopAll: stopAllProfiles
});

const embeddedHumanCheckBridge = createEmbeddedHumanCheckBridge({
  evalProfilePort,
  recordCaptchaSolved,
  getConfig: () => {
    const hc = humanCheckSolver.loadSettings();
    const dc = discordService.loadSettings();
    return {
      autoAnswer: hc.autoAnswer !== false && dc.autoAnswer !== false,
      answerDelayMs: hc.answerDelayMs,
      skipWhenAutoInFarmMap: Boolean(hc.skipWhenAutoInFarmMap),
      skipWhenBotStopped: Boolean(hc.skipWhenBotStopped),
      skipWhenInTown: Boolean(hc.skipWhenInTown)
    };
  }
});

// ปิดเสียงแจ้งเตือน Captcha ระดับ OS จากตัว Manager เพื่อไม่ให้รบกวนผู้ใช้งาน
function triggerWindowsAlertBeep() {
  // No-op: disabled per user request
}

const humanCheckFirstSeenByProfile = new Map();
const prisonAlertedByProfile = new Map();
const lastEmbeddedBridgePollAt = new Map();
let humanCheckMonitorInFlight = false;

function isJailMapName(mapStr) {
  if (typeof mapStr !== 'string') return false;
  const s = mapStr.trim();
  if (!s || s === '--') return false;
  if (/คุกใต้ดิน/i.test(s)) return false;
  return /คุก|เรือนจำ|\bprison\b|\bjail\b/i.test(s);
}

function isConfirmedOutOfJailMap(state) {
  if (!state || typeof state.map !== 'string') return false;
  const s = state.map.trim();
  if (!s || s === '--' || s === '-' || /ไม่ทราบแมพ|unknown|loading|กำลังโหลด/i.test(s)) return false;
  if (isJailMapName(s)) return false;
  if (!state.charName) return false;
  return true;
}

const jailStoppingInFlight = new Set();
const banStoppingInFlight = new Set();
const recentCharCreationByProfile = new Map();
const NEW_CHAR_JAIL_WINDOW_MS = 20 * 60 * 1000;

function noteProfileCharCreationActivity(profileId, state) {
  if (!profileId || !state) return;
  const pid = String(profileId);
  const now = Date.now();
  if (
    state.screenPhase === 'char_create' ||
    state.screenPhase === 'register' ||
    state.screenPhase === 'register_queue'
  ) {
    recentCharCreationByProfile.set(pid, now);
  } else if (Number(state.lastCharCreateAt) > 0 && (now - Number(state.lastCharCreateAt) <= NEW_CHAR_JAIL_WINDOW_MS)) {
    const prev = recentCharCreationByProfile.get(pid) || 0;
    if (Number(state.lastCharCreateAt) > prev) {
      recentCharCreationByProfile.set(pid, Number(state.lastCharCreateAt));
    }
  }
}

function isNewCharacterSpawnJailed(profile, target, state, now = Date.now(), priorCharName = '') {
  const pid = String((profile && profile.id) || (target && target.id) || '');
  const lastCreateTs = Math.max(
    Number(state && state.lastCharCreateAt) || 0,
    Number(recentCharCreationByProfile.get(pid)) || 0,
    Number(target && target.lastCharCreateAt) || 0,
    Number(profile && profile.lastCharCreateAt) || 0,
    Number(target && target.registeredAt) || 0,
    Number(profile && profile.registeredAt) || 0,
    Number(target && target.identityChangedAt) || 0,
    Number(profile && profile.identityChangedAt) || 0,
    Number(target && target.createdAt) || 0,
    Number(profile && profile.createdAt) || 0
  );
  if (lastCreateTs > 0 && (now - lastCreateTs) <= NEW_CHAR_JAIL_WINDOW_MS) {
    return true;
  }
  const cls = String((state && state.charClass) || (target && target.lastCharClass) || (profile && profile.lastCharClass) || '').trim().toLowerCase();
  if (cls === 'novice') return true;
  const baseLv = Number(state && state.baseLv);
  if (Number.isFinite(baseLv) && baseLv >= 1 && baseLv <= 15) return true;
  const curChar = String((state && state.charName) || '').trim();
  const prevChar = String(priorCharName || '').trim();
  const firstSeenAt = Number((target && target.charFirstSeenAt) || (profile && profile.charFirstSeenAt) || 0);
  const charJustAppeared = (!prevChar && Boolean(curChar)) || (Boolean(prevChar) && Boolean(curChar) && prevChar !== curChar) || (firstSeenAt > 0 && (now - firstSeenAt) <= 15 * 60 * 1000);
  if (charJustAppeared && (!Number.isFinite(baseLv) || baseLv <= 25)) {
    return true;
  }
  return false;
}

let lastJailAutoCloseEvent = null;
const jailAutoCloseRecentByScope = new Map();

function getActiveUnbanProfileIds() {
  const out = new Set();
  try {
    const st = typeof browserMode !== 'undefined' && browserMode && typeof browserMode.getUnbanStatus === 'function'
      ? browserMode.getUnbanStatus()
      : null;
    for (const s of (st?.activeSessions || [])) {
      const pid = String(s?.profileId || '').trim();
      if (pid) out.add(pid);
    }
  } catch (_) {}
  return out;
}

function isProfileOpenForAutoClose(p) {
  if (!p || !p.id) return false;
  const proc = runningProcesses[p.id];
  if (proc && isProcessAlive(proc.pid)) return true;
  if (typeof browserMode !== 'undefined' && browserMode && typeof browserMode.isOpen === 'function' && browserMode.isOpen(p.id)) {
    return true;
  }
  if (p.debugPort) {
    const cached = clientStateCacheByPort.get(p.debugPort);
    if (cached && (Date.now() - cached.ts < 60000)) return true;
  }
  return false;
}

function resolveSameIpGroupTargets(triggerPid, {
  allProfiles = [],
  customCfg = null,
  deviceGroups = [],
  getLeaseSnapshot = null,
  maxScreensPerIp = 6
} = {}) {
  const pid = String(triggerPid || '').trim();
  const safeProfiles = Array.isArray(allProfiles) ? allProfiles : [];
  const targetSet = new Set(pid ? [pid] : []);
  const readLease = (id) => {
    try {
      return typeof getLeaseSnapshot === 'function' ? getLeaseSnapshot(id) : null;
    } catch (_) {
      return null;
    }
  };
  const triggerLease = pid ? readLease(pid) : null;
  const isRealProxyLease = (l) => Boolean(
    l && l.active && l.scheme !== 'direct' && (l.proxyHost || l.ip)
  );
  const sameRealProxyLease = (a, b) => {
    if (!isRealProxyLease(a) || !isRealProxyLease(b)) return false;
    if (a.proxyHost && b.proxyHost && a.proxyHost === b.proxyHost && Number(a.proxyPort || 0) === Number(b.proxyPort || 0)) {
      return true;
    }
    if (a.ip && (b.ip === a.ip || b.proxyHost === a.ip)) {
      return true;
    }
    return false;
  };

  // Case 1: Trigger profile belongs to a Custom IP Group
  const customIpGroups = Array.isArray(customCfg?.ipGroups) ? customCfg.ipGroups : [];
  let matchedCustomIg = null;
  const customMemberSet = new Set();
  for (const ig of customIpGroups) {
    const igPids = new Set(Array.isArray(ig?.profileIds) ? ig.profileIds.map(String) : []);
    for (const dg of (Array.isArray(ig?.deviceGroups) ? ig.deviceGroups : [])) {
      for (const id of (Array.isArray(dg?.profileIds) ? dg.profileIds : [])) {
        igPids.add(String(id));
      }
    }
    for (const id of igPids) customMemberSet.add(id);
    if (pid && igPids.has(pid)) {
      matchedCustomIg = { ig, igPids };
    }
  }

  if (matchedCustomIg) {
    const { ig, igPids } = matchedCustomIg;
    for (const id of igPids) targetSet.add(id);
    if (isRealProxyLease(triggerLease)) {
      for (const p of safeProfiles) {
        if (!p || !p.id) continue;
        const l = readLease(p.id);
        if (sameRealProxyLease(triggerLease, l)) {
          targetSet.add(String(p.id));
        }
      }
    }
    const suffix = isRealProxyLease(triggerLease)
      ? ` (${triggerLease.ip || triggerLease.proxyHost})`
      : (ig.useHomeIp ? ' (IP บ้าน)' : '');
    return {
      profileIds: Array.from(targetSet),
      groupLabel: `${ig.name || 'วง IP พิเศษ'}${suffix}`,
      scopeKey: `custom:${ig.id}`
    };
  }

  // Match Auto Device/IP Group snapshot if available (always include all members of the same Device Group as well as same IP Group)
  const safeDeviceGroups = Array.isArray(deviceGroups) ? deviceGroups : [];
  for (const g of safeDeviceGroups) {
    if (Array.isArray(g?.profileIds) && g.profileIds.map(String).includes(pid)) {
      for (const dPid of g.profileIds) {
        if (dPid) targetSet.add(String(dPid));
      }
    }
  }
  const autoGrp = safeDeviceGroups.find(g => {
    const ipPids = Array.isArray(g?.ipProfileIds) && g.ipProfileIds.length > 0 ? g.ipProfileIds : g?.profileIds;
    return Array.isArray(ipPids) && ipPids.map(String).includes(pid);
  }) || null;

  // Case 2: Auto Group with Active Real Proxy Lease
  if (isRealProxyLease(triggerLease)) {
    for (const p of safeProfiles) {
      if (!p || !p.id) continue;
      const l = readLease(p.id);
      if (sameRealProxyLease(triggerLease, l)) {
        targetSet.add(String(p.id));
      }
    }
    if (autoGrp) {
      const sameBlockIds = safeDeviceGroups
        .filter(g => Number(g?.ipIndex) === Number(autoGrp.ipIndex))
        .flatMap(g => Array.isArray(g?.ipProfileIds) && g.ipProfileIds.length > 0 ? g.ipProfileIds : (g?.profileIds || []));
      for (const rawSib of sameBlockIds) {
        const sibPid = String(rawSib || '').trim();
        if (!sibPid || customMemberSet.has(sibPid)) continue;
        const sibLease = readLease(sibPid);
        if (!sibLease || !sibLease.active) {
          targetSet.add(sibPid);
        }
      }
    }
    const ipLabel = triggerLease.ip || triggerLease.proxyHost;
    return {
      profileIds: Array.from(targetSet),
      groupLabel: `${autoGrp ? `IP #${autoGrp.ipIndex} · ` : ''}${ipLabel}`,
      scopeKey: `proxy:${triggerLease.proxyHost || triggerLease.ip}:${Number(triggerLease.proxyPort) || 0}`
    };
  }

  // Case 3: Fallback when Proxy is OFF or no real proxy lease
  if (autoGrp) {
    const ipIdx = Number(autoGrp.ipIndex) || 1;
    for (const g of safeDeviceGroups) {
      if (Number(g?.ipIndex) !== ipIdx) continue;
      const list = Array.isArray(g?.ipProfileIds) && g.ipProfileIds.length > 0 ? g.ipProfileIds : (g?.profileIds || []);
      for (const rawId of list) {
        const id = String(rawId || '').trim();
        if (id && !customMemberSet.has(id)) targetSet.add(id);
      }
    }
    return {
      profileIds: Array.from(targetSet),
      groupLabel: `IP #${ipIdx}${autoGrp.proxyIp ? ` (${autoGrp.proxyIp})` : ''}`,
      scopeKey: `auto-ip:${ipIdx}`
    };
  }

  const perIp = Math.max(1, Number(maxScreensPerIp) || 6);
  const unisolated = safeProfiles.filter(p => p && p.id && !customMemberSet.has(String(p.id)));
  const idx = unisolated.findIndex(p => String(p.id) === pid);
  const chunkIdx = idx >= 0 ? Math.floor(idx / perIp) : 0;
  if (idx >= 0) {
    for (const p of unisolated.slice(chunkIdx * perIp, (chunkIdx + 1) * perIp)) {
      if (p && p.id) targetSet.add(String(p.id));
    }
  }
  return {
    profileIds: Array.from(targetSet),
    groupLabel: `IP #${chunkIdx + 1}`,
    scopeKey: `auto-ip:${chunkIdx + 1}`
  };
}

async function executeJailAutoClose({ mode, triggerProfile, state, mapName, sameIpTargets }) {
  const normalizedMode = mode === 'all_ips' ? 'all_ips' : (mode === 'same_ip' ? 'same_ip' : 'off');
  if (normalizedMode === 'off' || !triggerProfile || !triggerProfile.id) return null;

  const triggerPid = String(triggerProfile.id);
  const scopeKey = normalizedMode === 'all_ips'
    ? 'all_ips'
    : (sameIpTargets?.scopeKey || `same_ip:${triggerPid}`);
  const now = Date.now();
  const prevAt = jailAutoCloseRecentByScope.get(scopeKey) || 0;
  if (now - prevAt < 5000) return null;
  jailAutoCloseRecentByScope.set(scopeKey, now);

  const allProfiles = loadProfiles() || [];
  const activeUnbanIds = getActiveUnbanProfileIds();

  let targetsToClose = [];
  if (normalizedMode === 'all_ips') {
    targetsToClose = allProfiles.filter(p =>
      p &&
      !activeUnbanIds.has(String(p.id)) &&
      (String(p.id) === triggerPid || isProfileOpenForAutoClose(p))
    );
  } else {
    const idSet = new Set(Array.isArray(sameIpTargets?.profileIds) ? sameIpTargets.profileIds.map(String) : [triggerPid]);
    targetsToClose = allProfiles.filter(p =>
      p &&
      idSet.has(String(p.id)) &&
      !activeUnbanIds.has(String(p.id)) &&
      (String(p.id) === triggerPid || isProfileOpenForAutoClose(p))
    );
  }

  if (normalizedMode === 'all_ips' && activeUnbanIds.size === 0) {
    await stopAllProfiles().catch(() => {});
  } else {
    await Promise.allSettled(targetsToClose.map(p => stopSingleProfile(p.id)));
  }

  for (const p of targetsToClose) {
    if (p && p.debugPort) {
      clientStateCacheByPort.delete(p.debugPort);
      clientStateLastFailureByPort.delete(p.debugPort);
    }
  }

  const groupLabel = normalizedMode === 'all_ips'
    ? 'ทุกวง IP ทั้งหมด'
    : (sameIpTargets?.groupLabel || 'วง IP เดียวกัน');
  const closedNames = targetsToClose.map(p => p.name || p.id);

  // Mark all sibling profiles closed in the same IP/Device group with `isIpDeviceBlocked = true` ("มะเร็ง")
  try {
    const fresh = loadProfiles() || [];
    let changed = false;
    const closedIdSet = new Set(targetsToClose.map(p => String(p.id)));
    for (const sib of fresh) {
      if (!sib || !sib.id) continue;
      const sibId = String(sib.id);
      if (sibId === triggerPid || !closedIdSet.has(sibId)) continue;
      if (sib.isBanned || sib.isJailed) continue;
      sib.isIpDeviceBlocked = true;
      sib.ipDeviceBlockedAt = now;
      sib.ipDeviceBlockedByPid = triggerPid;
      sib.ipDeviceBlockedByName = triggerProfile.name || triggerPid;
      sib.ipDeviceBlockedByChar = (state && state.charName) || triggerProfile.lastCharName || '';
      sib.ipDeviceBlockedGroup = groupLabel;
      sib.ipDeviceBlockedReason = `จอในวงเดียวกันติดคุก (${mapName})`;
      changed = true;
    }
    if (changed) saveProfiles(fresh);
  } catch (_) {}

  const ev = {
    id: `jac_${now}_${triggerPid}`,
    ts: now,
    mode: normalizedMode,
    triggerProfileId: triggerPid,
    triggerProfileName: triggerProfile.name || triggerPid,
    triggerCharName: (state && state.charName) || triggerProfile.lastCharName || '',
    mapName,
    groupLabel,
    closedCount: targetsToClose.length,
    closedProfileNames: closedNames
  };
  lastJailAutoCloseEvent = ev;

  console.warn(
    `[JAIL AUTO-CLOSE] 🚨 จอ "${ev.triggerProfileName}"${ev.triggerCharName ? ` (${ev.triggerCharName})` : ''} เข้าแมพคุก (${mapName}) — ` +
    `โหมด ${normalizedMode === 'all_ips' ? 'ปิดทุกวง IP' : `ปิดเฉพาะวง ${groupLabel}`} ` +
    `สั่งปิดแล้ว ${ev.closedCount} จอ (${closedNames.join(', ') || 'ไม่มีจอเปิดอยู่'})`
  );
  return ev;
}

async function recordProfileJailedAndStop(profile, state) {
  if (!profile || !profile.id) return false;
  const pid = String(profile.id);
  const now = Date.now();
  const mapName = (state && typeof state.map === 'string' && state.map.trim()) ? state.map.trim() : 'คุก';
  let newlyJailed = false;
  let priorCharName = String(profile.lastCharName || '').trim();
  let newCharJailed = false;
  let shouldBlockIpNow = false;
  const proxyActive = Boolean(
    typeof screenProxy !== 'undefined' &&
    screenProxy &&
    (
      (typeof screenProxy.isEnabled === 'function' && screenProxy.isEnabled()) ||
      (typeof screenProxy.getProfileLeaseSnapshot === 'function' && screenProxy.getProfileLeaseSnapshot(pid)?.active)
    )
  );
  try {
    const fresh = loadProfiles();
    const target = fresh.find(f => String(f.id) === pid);
    if (target) {
      if (target.jailDismissedAt) return false;
      priorCharName = String(target.lastCharName || priorCharName || '').trim();
      newCharJailed = isNewCharacterSpawnJailed(profile, target, state, now, priorCharName);
      newlyJailed = !target.isJailed;
      shouldBlockIpNow = Boolean(newCharJailed && proxyActive && !target.jailIpBlocked);
      let changed = !target.isJailed || target.jailedMap !== mapName || !target.jailedAt || Boolean(target.jailAutoStopped);
      target.isJailed = true;
      target.jailedAt = target.jailedAt || now;
      target.jailedMap = mapName;
      delete target.jailAutoStopped;
      if (shouldBlockIpNow) {
        target.jailIpBlocked = true;
        changed = true;
      }
      if (state && state.charName) {
        if (!target.charFirstSeenAt || (priorCharName && priorCharName !== String(state.charName).trim())) {
          target.charFirstSeenAt = now;
        }
        target.lastCharName = state.charName;
      }
      if (state && state.charClass) target.lastCharClass = state.charClass;
      if (changed) saveProfiles(fresh);
    } else {
      newCharJailed = isNewCharacterSpawnJailed(profile, null, state, now, priorCharName);
      shouldBlockIpNow = Boolean(newCharJailed && proxyActive && !profile.jailIpBlocked);
    }
  } catch (_) {}

  if ((newlyJailed || shouldBlockIpNow) && !jailStoppingInFlight.has(pid)) {
    jailStoppingInFlight.add(pid);
    try {
      const customCfg = typeof browserMode !== 'undefined' && browserMode && typeof browserMode.getCustomIpDeviceConfig === 'function'
        ? browserMode.getCustomIpDeviceConfig()
        : { ipGroups: [], jailAutoCloseMode: 'off' };
      const rawCloseMode = String(customCfg?.jailAutoCloseMode || 'off').trim().toLowerCase();
      const jailCloseMode = (rawCloseMode === 'same_ip' || rawCloseMode === 'all_ips') ? rawCloseMode : 'off';
      const activeUnbanIds = getActiveUnbanProfileIds();
      const shouldAutoClose = Boolean(newlyJailed && (jailCloseMode === 'same_ip' || jailCloseMode === 'all_ips') && !activeUnbanIds.has(pid));
      const sameIpTargets = (shouldAutoClose && jailCloseMode === 'same_ip')
        ? resolveSameIpGroupTargets(pid, {
            allProfiles: loadProfiles() || [],
            customCfg,
            deviceGroups: typeof browserMode !== 'undefined' && browserMode && typeof browserMode.getDeviceGroupsSnapshot === 'function'
              ? browserMode.getDeviceGroupsSnapshot()
              : [],
            getLeaseSnapshot: (id) => (typeof screenProxy !== 'undefined' && screenProxy && typeof screenProxy.getProfileLeaseSnapshot === 'function')
              ? screenProxy.getProfileLeaseSnapshot(id)
              : null,
            maxScreensPerIp: (typeof screenProxy !== 'undefined' && screenProxy && typeof screenProxy.loadSettings === 'function')
              ? (screenProxy.loadSettings().maxScreensPerIp || 6)
              : 6
          })
        : null;

      if (shouldBlockIpNow && typeof screenProxy !== 'undefined' && screenProxy && typeof screenProxy.blockProxyForProfile === 'function') {
        console.warn(`[JAIL IP BLOCK] 🚫 ตรวจพบจอ "${profile.name || pid}" สร้างตัวใหม่แล้วเข้าคุกทันที (${mapName}) ขณะเปิด Proxy — บล็อค Proxy IP ถาวร, ย้ายจออื่นออกจาก IP นี้ และสุ่ม Device/Machine ID ใหม่!`);
        screenProxy.blockProxyForProfile(pid, {
          reason: `สร้างตัวใหม่แล้วเข้าคุกทันที (${mapName}) — บล็อค IP ถาวร`,
          trigger: 'new_char_jailed',
          blockIpOnJail: true,
          stopBannedProfile: true,
          profileName: profile.name || pid,
          charName: (state && state.charName) || profile.lastCharName || '',
          account: profile.account || ''
        }).then(blockRes => {
          if (blockRes && blockRes.blocked && blockRes.entry) {
            console.warn(`[Proxy Blacklist] 🚫 บล็อค IP ${blockRes.entry.ip}:${blockRes.entry.port || ''} ถาวร (สร้างตัวใหม่เข้าคุกทันที)`);
          }
        }).catch(() => {});
      } else {
        console.warn(`[JAIL ALERT] 🚨 ตรวจพบจอ "${profile.name || pid}" อยู่ในแมพคุก (${mapName}) — หยุดบอทในเกม, พักคิวเปิดจอใหม่บน IP นี้ชั่วคราว 30 นาที (ไม่บล็อค IP ถาวร และไม่ตัดจอเดิม) และสุ่ม Device/Machine ID ใหม่`);
        if (typeof screenProxy !== 'undefined' && screenProxy && typeof screenProxy.markProxyJailCooldownForProfile === 'function') {
          screenProxy.markProxyJailCooldownForProfile(pid, {
            reason: `ตัวละครถูกดึงเข้าคุก (${mapName})`,
            profileName: profile.name || pid,
            charName: (state && state.charName) || profile.lastCharName || '',
            account: profile.account || ''
          }).catch(() => {});
        }
      }
      if (typeof browserMode !== 'undefined' && browserMode && typeof browserMode.rotateSingleProfileDeviceId === 'function') {
        browserMode.rotateSingleProfileDeviceId(pid).then(() => {
          if (windowStates[pid]) {
            delete windowStates[pid].syncedDeviceId;
            delete windowStates[pid].syncedMachineId;
          }
        }).catch(() => {});
      } else if (typeof browserMode !== 'undefined' && browserMode && typeof browserMode.rotateDeviceGroup === 'function') {
        browserMode.rotateDeviceGroup(pid).then(grp => {
          if (grp && Array.isArray(grp.profileIds)) {
            for (const gpid of grp.profileIds) {
              if (windowStates[gpid]) {
                delete windowStates[gpid].syncedDeviceId;
                delete windowStates[gpid].syncedMachineId;
              }
            }
          }
        }).catch(() => {});
      }
      if (profile.debugPort) {
        const stopPromise = evalProfilePort(profile.debugPort, 'if (typeof window.stopMasterBot === "function" && window.__isBotRunning) window.stopMasterBot();', 1200).catch(() => {});
        if (shouldAutoClose) await stopPromise;
      }
      if (shouldAutoClose) {
        await executeJailAutoClose({
          mode: jailCloseMode,
          triggerProfile: profile,
          state,
          mapName,
          sameIpTargets
        });
      }
    } catch (_) {} finally {
      setTimeout(() => jailStoppingInFlight.delete(pid), 4000);
    }
  }
  return newlyJailed;
}

const deviceLimitAutoRotateTracker = new Map(); // pid -> { lastAt, recent: number[] }
function isProfileDeviceLimitStuck(state) {
  if (!state || typeof state !== 'object') return false;
  if (state.screenPhase === 'in_game') return false;
  if (state.screenPhase === 'char_select_limit') return true;
  const msg = [state.screenDetail, state.screenError, state.screenPhaseLabel, state.botStatus]
    .filter(Boolean)
    .join(' ');
  return /เครื่องนี้เปิดเกมครบ|เครื่องนี้เล่นพร้อมกันได้สูงสุด|ออกจากตัวละครอื่นก่อน|already has \d+ game windows/i.test(msg);
}

function maybeAutoRotateDeviceLimitStuckProfile(profile, state) {
  if (!profile || !profile.id || !isProfileDeviceLimitStuck(state)) return false;
  const pid = String(profile.id);
  const now = Date.now();
  const prev = deviceLimitAutoRotateTracker.get(pid) || { lastAt: 0, recent: [] };
  const recent = prev.recent.filter(ts => (now - ts) < 10 * 60 * 1000);
  if ((now - prev.lastAt) < 60 * 1000 || recent.length >= 3) return false;
  recent.push(now);
  deviceLimitAutoRotateTracker.set(pid, { lastAt: now, recent });
  if (typeof browserMode !== 'undefined' && browserMode && typeof browserMode.rotateSingleProfileDeviceId === 'function') {
    console.warn(`[DeviceLimit] 🔑 ตรวจพบจอ "${profile.name || pid}" ติดข้อความจำกัด 2 จอ -> สุ่ม Device ID ใหม่เฉพาะจอนี้โดยไม่กระทบจออื่น`);
    browserMode.rotateSingleProfileDeviceId(pid, { reloadIfStuck: true }).then(() => {
      if (windowStates[pid]) {
        delete windowStates[pid].syncedDeviceId;
        delete windowStates[pid].syncedMachineId;
      }
    }).catch(() => {});
    return true;
  }
  return false;
}

function isAccountBannedState(state) {
  if (!state || typeof state !== 'object') return false;
  if (state.accountBanned || state.isBanned || state.screenPhase === 'account_banned') return true;
  const errStr = [
    state.banReason,
    state.screenError,
    state.screenDetail,
    state.screenPhaseLabel,
    state.botStatus
  ].filter(Boolean).join(' ').trim();
  return /บัญชี(?:นี้)?ถูกระงับ|ถูกระงับ(?:ถาวร|ชั่วคราว|ถึง|การใช้งาน)|ระงับการใช้งาน|ไอดี(?:นี้)?ถูก(?:ระงับ|แบน)|บัญชี(?:นี้)?ถูกแบน|account\s*(?:is\s*)?(?:banned|suspended)/i.test(errStr);
}

async function recordProfileBannedAndBlockIp(profile, state) {
  if (!profile || !profile.id || !isAccountBannedState(state)) return false;
  const pid = String(profile.id);
  const now = Date.now();
  const rawCandidate = [
    state.banReason,
    state.screenError,
    state.screenDetail,
    state.screenPhaseLabel,
    state.botStatus
  ].map(s => String(s || '').trim()).find(s => /บัญชี(?:นี้)?ถูกระงับ|ถูกระงับ(?:ถาวร|ชั่วคราว|ถึง|การใช้งาน)|ระงับการใช้งาน|ไอดี(?:นี้)?ถูก(?:ระงับ|แบน)|บัญชี(?:นี้)?ถูกแบน|account\s*(?:is\s*)?(?:banned|suspended)/i.test(s)) || 'บัญชีนี้ถูกระงับถาวร';
  const rawReason = String(rawCandidate)
    .replace(/^🚫\s*(?:หน้าเลือกตัวละคร|หน้า\s*Login):\s*/i, '')
    .replace(/^[❌🚫⏳⚠️🔧🔄•]+\s*/, '')
    .trim();
  const banReason = rawReason || 'บัญชีนี้ถูกระงับถาวร';
  const alsoInJail = Boolean(state.charSelectInJail || isJailMapName(state.map));

  const allProfilesSnap = loadProfiles() || [];
  const customCfg = typeof browserMode !== 'undefined' && browserMode && typeof browserMode.getCustomIpDeviceConfig === 'function'
    ? browserMode.getCustomIpDeviceConfig()
    : { ipGroups: [] };
  const deviceGroupsSnap = typeof browserMode !== 'undefined' && browserMode && typeof browserMode.getDeviceGroupsSnapshot === 'function'
    ? browserMode.getDeviceGroupsSnapshot()
    : [];
  const sameIpTargets = resolveSameIpGroupTargets(pid, {
    allProfiles: allProfilesSnap,
    customCfg,
    deviceGroups: deviceGroupsSnap,
    getLeaseSnapshot: (id) => (typeof screenProxy !== 'undefined' && screenProxy && typeof screenProxy.getProfileLeaseSnapshot === 'function')
      ? screenProxy.getProfileLeaseSnapshot(id)
      : null,
    maxScreensPerIp: (typeof screenProxy !== 'undefined' && screenProxy && typeof screenProxy.loadSettings === 'function')
      ? (screenProxy.loadSettings().maxScreensPerIp || 6)
      : 6
  });
  const affectedIdSet = new Set(Array.isArray(sameIpTargets?.profileIds) && sameIpTargets.profileIds.length > 0 ? sameIpTargets.profileIds.map(String) : [pid]);
  affectedIdSet.add(pid);
  const groupLabel = sameIpTargets?.groupLabel || 'วง IP / Device เดียวกัน';
  const activeUnbanIds = getActiveUnbanProfileIds();

  let newlyBanned = false;
  let shouldBlockAndClose = false;
  try {
    const fresh = loadProfiles();
    const target = fresh.find(f => String(f.id) === pid);
    if (target) {
      if (target.banDismissedAt) return false;
      newlyBanned = !target.isBanned;
      const anyAffectedOpen = fresh.some(f => f && affectedIdSet.has(String(f.id)) && !activeUnbanIds.has(String(f.id)) && isProfileOpenForAutoClose(f));
      shouldBlockAndClose = Boolean(newlyBanned || !target.banIpBlocked || anyAffectedOpen);
      let changed = !target.isBanned || target.banReason !== banReason || !target.bannedAt || !target.banIpBlocked;
      target.isBanned = true;
      target.bannedAt = target.bannedAt || now;
      target.banReason = banReason;
      target.banIpBlocked = true;
      target.bannedGroupLabel = groupLabel;
      delete target.isIpDeviceBlocked;
      delete target.ipDeviceBlockedAt;
      delete target.ipDeviceBlockedByPid;
      delete target.ipDeviceBlockedByName;
      delete target.ipDeviceBlockedByChar;
      delete target.ipDeviceBlockedGroup;
      delete target.ipDeviceBlockedReason;
      if (alsoInJail && !target.jailDismissedAt) {
        if (!target.isJailed) changed = true;
        target.isJailed = true;
        target.jailedAt = target.jailedAt || now;
        target.jailedMap = 'คุก';
      }
      if (state && state.charName) {
        if (target.lastCharName !== state.charName) changed = true;
        target.lastCharName = state.charName;
      }
      if (state && state.charClass) {
        if (target.lastCharClass !== state.charClass) changed = true;
        target.lastCharClass = state.charClass;
      }

      // Mark all other profiles inside the same Device and IP group with Red Cross (`isIpDeviceBlocked`) even if not banned themselves
      const triggerName = target.name || profile.name || pid;
      const triggerChar = (state && state.charName) || target.lastCharName || profile.lastCharName || '';
      for (const sib of fresh) {
        if (!sib || !sib.id) continue;
        const sibId = String(sib.id);
        if (sibId === pid || !affectedIdSet.has(sibId) || activeUnbanIds.has(sibId)) continue;
        if (sib.isBanned) continue;
        if (!sib.isIpDeviceBlocked || sib.ipDeviceBlockedByPid !== pid || sib.ipDeviceBlockedGroup !== groupLabel) {
          sib.isIpDeviceBlocked = true;
          sib.ipDeviceBlockedAt = sib.ipDeviceBlockedAt || now;
          sib.ipDeviceBlockedByPid = pid;
          sib.ipDeviceBlockedByName = triggerName;
          sib.ipDeviceBlockedByChar = triggerChar;
          sib.ipDeviceBlockedGroup = groupLabel;
          sib.ipDeviceBlockedReason = banReason;
          changed = true;
        }
      }
      if (changed) saveProfiles(fresh);
    }
  } catch (_) {}

  if ((newlyBanned || shouldBlockAndClose) && !banStoppingInFlight.has(pid)) {
    banStoppingInFlight.add(pid);
    try {
      const allProfilesNow = loadProfiles() || [];
      const targetsToClose = allProfilesNow.filter(p =>
        p &&
        affectedIdSet.has(String(p.id)) &&
        !activeUnbanIds.has(String(p.id)) &&
        (String(p.id) === pid || isProfileOpenForAutoClose(p))
      );
      const closedNames = targetsToClose.map(p => p.name || p.id);
      console.warn(
        `[BAN & IP/DEVICE BLOCK] 🚫 ตรวจพบจอ "${profile.name || pid}" โดนระงับ (${banReason}) — ` +
        `บล็อค Proxy IP ถาวร, สุ่ม Device/Machine ID ใหม่ และสั่งปิดจอในวง ${groupLabel} ทั้งหมด ${targetsToClose.length} จอ (${closedNames.join(', ') || pid})!`
      );

      if (typeof screenProxy !== 'undefined' && screenProxy && typeof screenProxy.blockProxyForProfile === 'function') {
        await screenProxy.blockProxyForProfile(pid, {
          reason: banReason,
          trigger: 'account_banned',
          stopBannedProfile: true,
          stopAllAffectedProfiles: true,
          profileName: profile.name || pid,
          charName: (state && state.charName) || profile.lastCharName || '',
          account: profile.account || ''
        }).then(blockRes => {
          if (blockRes && blockRes.blocked && blockRes.entry) {
            console.warn(`[Proxy Blacklist] 🚫 บล็อค IP ${blockRes.entry.ip}:${blockRes.entry.port || ''} ถาวร (สาเหตุ: ${banReason})`);
          }
        }).catch(() => {});
      }

      // Rotate Device / Machine IDs for every profile in the affected Device & IP group
      if (typeof browserMode !== 'undefined' && browserMode) {
        if (typeof browserMode.rotateDeviceGroup === 'function') {
          await browserMode.rotateDeviceGroup(pid).catch(() => {});
        }
        if (typeof browserMode.rotateSingleProfileDeviceId === 'function') {
          for (const targetId of affectedIdSet) {
            await browserMode.rotateSingleProfileDeviceId(targetId).catch(() => {});
            if (windowStates[targetId]) {
              delete windowStates[targetId].syncedDeviceId;
              delete windowStates[targetId].syncedMachineId;
            }
          }
        }
      }

      // Stop bots inside all affected windows first, then close all windows in the same Device & IP group
      await Promise.allSettled(targetsToClose.map(p => {
        if (!p || !p.debugPort) return Promise.resolve();
        return evalProfilePort(
          p.debugPort,
          'window.__isBotRunning = false; window.__autoLoopEnabled = false; if (typeof window.stopMasterBot === "function") window.stopMasterBot();',
          1500
        ).catch(() => {});
      }));

      await Promise.allSettled(targetsToClose.map(p => stopSingleProfile(p.id)));
      for (const p of targetsToClose) {
        if (p && p.debugPort) {
          clientStateCacheByPort.delete(p.debugPort);
          clientStateLastFailureByPort.delete(p.debugPort);
        }
      }
    } catch (_) {} finally {
      setTimeout(() => banStoppingInFlight.delete(pid), 4000);
    }
  }
  return newlyBanned;
}

function clearProfileBanStatus(profileId, resetDismissed = false) {
  const pid = String(profileId || '');
  const fresh = loadProfiles();
  let changed = false;
  for (const p of fresh) {
    if (!profileId || String(p.id) === pid) {
      if (
        p.isBanned || p.bannedAt || p.banReason || p.banIpBlocked || p.bannedGroupLabel ||
        p.isIpDeviceBlocked || p.ipDeviceBlockedAt || p.ipDeviceBlockedByPid || p.ipDeviceBlockedByName || p.ipDeviceBlockedByChar || p.ipDeviceBlockedGroup || p.ipDeviceBlockedReason ||
        (resetDismissed && p.banDismissedAt) || (!resetDismissed && !p.banDismissedAt)
      ) {
        delete p.isBanned;
        delete p.bannedAt;
        delete p.banReason;
        delete p.banIpBlocked;
        delete p.bannedGroupLabel;
        delete p.isIpDeviceBlocked;
        delete p.ipDeviceBlockedAt;
        delete p.ipDeviceBlockedByPid;
        delete p.ipDeviceBlockedByName;
        delete p.ipDeviceBlockedByChar;
        delete p.ipDeviceBlockedGroup;
        delete p.ipDeviceBlockedReason;
        if (resetDismissed) {
          delete p.banDismissedAt;
        } else {
          p.banDismissedAt = Date.now();
        }
        changed = true;
      }
    }
  }
  if (changed) saveProfiles(fresh);
  return changed;
}

function clearProfileJailStatus(profileId, resetDismissed = false) {
  const pid = String(profileId || '');
  const fresh = loadProfiles();
  let changed = false;
  const unjailedPids = [];
  for (const p of fresh) {
    if (!profileId || String(p.id) === pid) {
      if (
        p.isJailed || p.jailedAt || p.jailedMap || p.jailAutoStopped ||
        p.isBanned || p.bannedAt || p.banReason || p.banIpBlocked || p.bannedGroupLabel ||
        p.isIpDeviceBlocked || p.ipDeviceBlockedAt || p.ipDeviceBlockedByPid || p.ipDeviceBlockedByName || p.ipDeviceBlockedByChar || p.ipDeviceBlockedGroup || p.ipDeviceBlockedReason ||
        (resetDismissed && p.jailDismissedAt) || (!resetDismissed && !p.jailDismissedAt)
      ) {
        if (p.isJailed || p.isBanned || p.isIpDeviceBlocked) unjailedPids.push(String(p.id));
        delete p.isJailed;
        delete p.jailedAt;
        delete p.jailedMap;
        delete p.jailAutoStopped;
        delete p.isBanned;
        delete p.bannedAt;
        delete p.banReason;
        delete p.banIpBlocked;
        delete p.bannedGroupLabel;
        delete p.isIpDeviceBlocked;
        delete p.ipDeviceBlockedAt;
        delete p.ipDeviceBlockedByPid;
        delete p.ipDeviceBlockedByName;
        delete p.ipDeviceBlockedByChar;
        delete p.ipDeviceBlockedGroup;
        delete p.ipDeviceBlockedReason;
        if (resetDismissed) {
          delete p.jailDismissedAt;
          delete p.banDismissedAt;
        } else {
          p.jailDismissedAt = Date.now();
          p.banDismissedAt = Date.now();
        }
        changed = true;
      }
    }
  }
  if (changed) {
    saveProfiles(fresh);
    if (unjailedPids.length > 0 && typeof browserMode !== 'undefined' && browserMode && typeof browserMode.rotateSingleProfileDeviceId === 'function') {
      for (const upid of unjailedPids) {
        browserMode.rotateSingleProfileDeviceId(upid).then(() => {
          if (windowStates[upid]) {
            delete windowStates[upid].syncedDeviceId;
            delete windowStates[upid].syncedMachineId;
          }
        }).catch(() => {});
      }
    }
  }
  return changed;
}

// Background monitor for Human Check (alerts Discord + OS beep even if Manager UI is closed/idle)
setInterval(async () => {
  if (humanCheckMonitorInFlight) return;
  humanCheckMonitorInFlight = true;
  try {
    const profiles = loadProfiles().filter(p => {
      if (!p || !p.debugPort) return false;
      const proc = runningProcesses[p.id];
      if (proc && isProcessAlive(proc.pid)) return true;
      if (browserMode && typeof browserMode.isOpen === 'function' && browserMode.isOpen(p.id)) return true;
      const cached = clientStateCacheByPort.get(p.debugPort);
      return Boolean(cached && (Date.now() - cached.ts < 60000));
    });
    const BATCH_SIZE = 4;
    let shouldBeepNormal = false;
    let shouldBeepUrgent = false;

    for (let i = 0; i < profiles.length; i += BATCH_SIZE) {
      const batch = profiles.slice(i, i + BATCH_SIZE);
      await Promise.all(batch.map(async (p) => {
        try {
          const state = await queryClientState(p.debugPort);
          noteProfileCharCreationActivity(p.id, state);
          const nowPoll = Date.now();
          if (state && ((state.humanCheck && state.humanCheck.active) || (nowPoll - (lastEmbeddedBridgePollAt.get(p.id) || 0) >= 15000))) {
            lastEmbeddedBridgePollAt.set(p.id, nowPoll);
            await embeddedHumanCheckBridge.collect(p, state);
          }
          const bufferedWrong = pendingWrongAttemptsByPort.get(p.debugPort);
          const wrongList = (Array.isArray(bufferedWrong) && bufferedWrong.length > 0)
            ? bufferedWrong
            : ((state && Array.isArray(state.humanCheckWrongAttempts)) ? state.humanCheckWrongAttempts : []);
          if (wrongList.length > 0) {
            pendingWrongAttemptsByPort.delete(p.debugPort);
            if (state) state.humanCheckWrongAttempts = null;
            shouldBeepUrgent = true;
            if (typeof discordService.notifyHumanCheckWrongAttempt === 'function') {
              for (const attempt of wrongList) {
                discordService.notifyHumanCheckWrongAttempt({ profile: p, attempt });
              }
            }
          }
          if (state && state.humanCheck && state.humanCheck.active) {
            const now = Date.now();
            if (!humanCheckFirstSeenByProfile.has(p.id)) {
              humanCheckFirstSeenByProfile.set(p.id, now);
              shouldBeepNormal = true;
            } else if (now - humanCheckFirstSeenByProfile.get(p.id) >= 4000) {
              shouldBeepUrgent = true;
            }
            if (state.humanCheck.isUpdatedFormat) {
              console.warn(`[EMERGENCY STOP] ตรวจพบ Human Check รูปแบบใหม่บนจอ ${p.name || p.id} — ปิดทุกจออัตโนมัติทันที!`);
              stopAllProfiles();
              if (typeof discordService.notifyHumanCheckEmergency === 'function') {
                discordService.notifyHumanCheckEmergency({ profile: p, check: state.humanCheck, reason: 'ตรวจพบโจทย์รูปแบบใหม่ (Image Board / ไม่มีปุ่มเลือกไอคอนเดิม)' });
              }
            } else {
              discordService.notifyHumanCheck({ profile: p, check: state.humanCheck });
            }
          } else if (state) {
            humanCheckFirstSeenByProfile.delete(p.id);
            discordService.clearHumanCheck(p.id);
          }
          if (state && isAccountBannedState(state)) {
            if (!p.banDismissedAt) {
              await recordProfileBannedAndBlockIp(p, state);
            }
          } else if (state && state.screenPhase === 'in_game' && !isJailMapName(state.map) && (p.isBanned || p.banDismissedAt)) {
            clearProfileBanStatus(p.id, true);
          }
          if (state && isJailMapName(state.map)) {
            if (!p.jailDismissedAt) {
              if (!p.isJailed) {
                const lastPrisonBeep = prisonAlertedByProfile.get(p.id) || 0;
                if (Date.now() - lastPrisonBeep > 60000) {
                  prisonAlertedByProfile.set(p.id, Date.now());
                  shouldBeepUrgent = true;
                }
              }
              await recordProfileJailedAndStop(p, state);
            }
          } else if (isConfirmedOutOfJailMap(state)) {
            prisonAlertedByProfile.delete(p.id);
            if (p.isJailed || p.jailAutoStopped || p.jailDismissedAt) clearProfileJailStatus(p.id, true);
          }
          if (state && state.unexpectedTown && state.unexpectedTown.active) {
            discordService.notifyUnexpectedTown({ profile: p, unexpectedTown: state.unexpectedTown });
          }
        } catch (_) {}
      }));
    }

    if (shouldBeepUrgent) {
      triggerWindowsAlertBeep(true);
    } else if (shouldBeepNormal) {
      triggerWindowsAlertBeep(false);
    }
  } catch (e) {} finally {
    humanCheckMonitorInFlight = false;
  }
}, 3500);

// Cloud Profile & Credential (ID / Password) Backup Sync & Restore
let centralProfileBackupTimer = null;
let centralProfileBackupInFlight = false;

function normalizeNightcampServerName(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const low = s.toLowerCase();
  if (
    low === "-" || low === "auto" || low === "อัตโนมัติ" || low === "aetheria-main" ||
    low === "undefined" || low === "null" || low.startsWith("อัตโนมัติ")
  ) return "";
  if (low === "moonlight" || low === "s1" || low.includes("moonlight") || /^s1\b/.test(low)) return "Moonlight";
  if (low === "stardust" || low === "s2" || low.includes("stardust") || /^s2\b/.test(low)) return "Stardust";
  if (low === "nightfall" || low === "s3" || low.includes("nightfall") || /^s3\b/.test(low)) return "Nightfall";
  if (low === "sunflare" || low === "s4" || low.includes("sunflare") || /^s4\b/.test(low)) return "Sunflare";
  return s;
}

function isExcludedBackupStorageSuffix(suffix) {
  const s = String(suffix || "").trim();
  if (!s) return true;
  if (
    s === "aetheria_device" || s === "aetheria_machine" || s === "auth_cfg" ||
    s === "bot_running" || s === "auto_loop" || s === "pm_import_stamp" ||
    s === "icon_manifest" || s === "item_catalog" || s === "latest_inventory" ||
    s === "packet_logs" || s === "last_weight" || s === "embedded_human_check_cfg" ||
    s === "job_return_map" || s === "gohome_keep_farm" || s === "gear_trip" ||
    s === "town_needs" || s === "override_farm_map" || s === "weight_topup"
  ) return true;
  if (s.startsWith("nc__nightcamp.") || s.startsWith("__ss:") || s.startsWith("webgame.chat.")) return true;
  if (s.includes("gear_bought_") && s.endsWith("_pending")) return true;
  return false;
}

function extractExportableBrowserStorage(profileId) {
  const botStorage = {};
  let bsAuthCfg = null;
  if (!profileId) return { botStorage, bsAuthCfg };
  try {
    const bsFile = path.join(SESSIONS_DIR, "_browser_storage", `${profileId}.json`);
    if (!fs.existsSync(bsFile)) return { botStorage, bsAuthCfg };
    const raw = JSON.parse(fs.readFileSync(bsFile, "utf8"));
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { botStorage, bsAuthCfg };
    const pfx = `pelican_${profileId}__`;
    const authRaw = raw[`${pfx}auth_cfg`];
    if (typeof authRaw === "string" && authRaw.trim()) {
      try {
        const parsedAuth = JSON.parse(authRaw);
        if (parsedAuth && typeof parsedAuth === "object") bsAuthCfg = parsedAuth;
      } catch (_) {}
    }
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v !== "string") continue;
      if (!k.startsWith(pfx)) continue;
      const suffix = k.slice(pfx.length);
      if (isExcludedBackupStorageSuffix(suffix)) continue;
      botStorage[suffix] = v;
    }
  } catch (_) {}
  return { botStorage, bsAuthCfg };
}

function syncProfileAuthToBrowserStorage(profileId, profile, password, { clearSession = false } = {}) {
  if (!profileId || !profile) return;
  try {
    const bsDir = path.join(SESSIONS_DIR, "_browser_storage");
    if (!fs.existsSync(bsDir)) fs.mkdirSync(bsDir, { recursive: true });
    const bsFile = path.join(bsDir, `${profileId}.json`);
    let bsData = {};
    if (fs.existsSync(bsFile)) {
      try { bsData = JSON.parse(fs.readFileSync(bsFile, "utf8")) || {}; } catch (_) { bsData = {}; }
    }
    if (clearSession) {
      delete bsData["__ss:aetheria.session"];
      delete bsData["pelican_auth_cfg"];
      for (const bsKey of Object.keys(bsData)) {
        if (
          bsKey.startsWith(`pelican_${profileId}__nc__nightcamp.online.acct:`) ||
          bsKey.startsWith(`pelican_${profileId}__nc__nightcamp.online.heroes:`) ||
          bsKey === `pelican_${profileId}__nc__nightcamp.online.server` ||
          bsKey === `pelican_${profileId}__nc__nightcamp.online.lastPlayed`
        ) {
          delete bsData[bsKey];
        }
      }
    }
    const authKey = `pelican_${profileId}__auth_cfg`;
    let prevCfg = {};
    try { prevCfg = JSON.parse(bsData[authKey] || "{}") || {}; } catch (_) { prevCfg = {}; }
    const enabledVal = profile.autoLoginEnabled !== false;
    bsData[authKey] = JSON.stringify({
      ...prevCfg,
      enabled: enabledVal,
      userDisabledAutoLogin: !enabledVal,
      username: String(profile.account || "").trim(),
      password: String(password || ""),
      serverName: normalizeNightcampServerName(profile.serverName || ""),
      charName: String(profile.charName || "").trim(),
      autoResumeBot: Boolean(profile.autoResumeBot),
      register: Boolean(profile.autoRegister),
      registerDone: !profile.autoRegister && Boolean(String(profile.account || "").trim() && String(password || "")),
      registerError: "",
      autoCreateChar: true,
      generatedUser: Boolean(profile.generatedAccount),
      serverEditedAt: 0,
      lastManagerPushAt: Date.now()
    });
    writeJsonAtomic(bsFile, bsData);
  } catch (_) {}
}

function restoreProfileBrowserStorage(profileId, botStorage, finalProfile, password, { clearSession = true, stampImport = true } = {}) {
  let restoredConfigKeys = 0;
  if (!profileId || !finalProfile) return { restoredConfigKeys };
  try {
    const bsDir = path.join(SESSIONS_DIR, "_browser_storage");
    if (!fs.existsSync(bsDir)) fs.mkdirSync(bsDir, { recursive: true });
    const bsFile = path.join(bsDir, `${profileId}.json`);
    let bsData = {};
    if (fs.existsSync(bsFile)) {
      try { bsData = JSON.parse(fs.readFileSync(bsFile, "utf8")) || {}; } catch (_) { bsData = {}; }
    }
    if (botStorage && typeof botStorage === "object" && !Array.isArray(botStorage)) {
      const targetPfx = `pelican_${profileId}__`;
      for (const [rawKey, rawVal] of Object.entries(botStorage)) {
        if (typeof rawVal !== "string") continue;
        let suffix = String(rawKey || "").trim();
        if (!suffix) continue;
        if (suffix.startsWith("pelican_")) {
          const sepIdx = suffix.indexOf("__");
          if (sepIdx !== -1) suffix = suffix.slice(sepIdx + 2);
          else suffix = suffix.slice(8);
        }
        if (isExcludedBackupStorageSuffix(suffix)) continue;
        bsData[`${targetPfx}${suffix}`] = rawVal;
        restoredConfigKeys++;
      }
      if (stampImport && restoredConfigKeys > 0) {
        bsData[`${targetPfx}pm_import_stamp`] = String(Date.now());
      }
      writeJsonAtomic(bsFile, bsData);
    }
  } catch (_) {}
  syncProfileAuthToBrowserStorage(profileId, finalProfile, password, { clearSession });
  return { restoredConfigKeys };
}

function buildLocalProfileBackupPayload(options = {}) {
  const includeBotStorage = options.includeBotStorage !== false;
  const profiles = loadProfiles() || [];
  const deviceName = getEffectiveDeviceNickname();
  const hcSettings = humanCheckSolver.loadSettings() || {};
  const hwidCode = String(hcSettings.hwidCode || "").trim();
  const accountId = String(hcSettings.accountId || "").trim();
  const machineId = (hwidCode && hwidCode !== "UNKNOWN") ? hwidCode : (accountId || deviceName);
  const cleanProfiles = [];
  const credsMap = {};
  const seenBackupAccounts = new Set();
  for (const p of profiles) {
    if (!p || !p.id) continue;
    const password = credentials.getPassword(p.id) || "";
    const username = String(p.account || p.username || "").trim();
    const uLower = username.toLowerCase();
    // Never overwrite Central Backup with a clobbered duplicate account from another client
    if (uLower && seenBackupAccounts.has(uLower)) {
      continue;
    }
    if (uLower) seenBackupAccounts.add(uLower);
    const cached = p.debugPort ? clientStateCacheByPort.get(p.debugPort) : null;
    const live = (cached && cached.state) || p.liveState || null;
    const { botStorage, bsAuthCfg } = extractExportableBrowserStorage(p.id);
    const configuredServer = normalizeNightcampServerName(p.serverName || (bsAuthCfg && bsAuthCfg.serverName) || "");
    const detectedServer = normalizeNightcampServerName((live && live.serverName) || p.lastServerName || "");
    const legacyServer = normalizeNightcampServerName(p.server || "");
    const resolvedServerName = configuredServer || detectedServer || legacyServer;
    const targetCharName = String(p.charName || (bsAuthCfg && bsAuthCfg.charName) || "").trim();
    const characterName = String((live && live.charName) || p.lastCharName || targetCharName || "").trim();
    const autoLoginEnabled = p.autoLoginEnabled !== undefined
      ? Boolean(p.autoLoginEnabled)
      : (bsAuthCfg && bsAuthCfg.enabled !== undefined ? Boolean(bsAuthCfg.enabled) : true);
    const autoResumeBot = p.autoResumeBot !== undefined
      ? Boolean(p.autoResumeBot)
      : Boolean(bsAuthCfg && bsAuthCfg.autoResumeBot);
    const copy = { ...p };
    delete copy.liveState;
    delete copy.password;
    delete copy.isRunning;
    delete copy.windowState;
    delete copy.processId;
    if (username) {
      copy.account = username;
      copy.username = username;
    }
    if (characterName) copy.lastCharName = characterName;
    copy.charName = targetCharName;
    copy.serverName = resolvedServerName;
    if (detectedServer || resolvedServerName) copy.lastServerName = detectedServer || resolvedServerName;
    copy.autoLoginEnabled = autoLoginEnabled;
    copy.autoResumeBot = autoResumeBot;
    copy.autoRegister = password ? false : Boolean(p.autoRegister);
    const entry = {
      id: p.id,
      name: p.name || p.id,
      characterName,
      charName: targetCharName,
      username,
      account: username,
      password,
      serverName: resolvedServerName,
      lastServerName: detectedServer || resolvedServerName,
      server: resolvedServerName || p.server || "aetheria-main",
      autoLoginEnabled,
      autoResumeBot,
      profile: copy
    };
    if (includeBotStorage && Object.keys(botStorage).length > 0) {
      entry.botStorage = botStorage;
    }
    cleanProfiles.push(entry);
    if (username || password) {
      credsMap[p.id] = { username, password, serverName: resolvedServerName, updatedAt: Date.now() };
    }
  }
  return {
    format: "pmhee-nightcamp-profile-backup-v2",
    exportedAt: new Date().toISOString(),
    machineId,
    machineName: deviceName,
    hwidCode: hwidCode || undefined,
    profiles: cleanProfiles,
    credentials: credsMap
  };
}

function applyProfileBackupPayload(data, options = {}) {
  if (!data || typeof data !== "object") {
    return { restoredProfiles: 0, restoredCredentials: 0, restoredServers: 0, restoredConfigs: 0, totalProfiles: 0 };
  }
  const replaceExisting = Boolean(options && options.replaceExisting);
  const explicitUserImport = Boolean(options && options.explicitUserImport);
  const rawList = Array.isArray(data.profiles) ? data.profiles : [];
  if (rawList.length === 0) {
    return { restoredProfiles: 0, restoredCredentials: 0, restoredServers: 0, restoredConfigs: 0, totalProfiles: 0 };
  }
  const existing = loadProfiles() || [];
  const untouchedMock = isUntouchedDefaultMockProfiles(existing);
  const existingById = new Map(existing.map(p => [p.id, p]));
  const existingByAccount = new Map();
  if (!replaceExisting && !untouchedMock) {
    for (const ep of existing) {
      if (!ep || !ep.id || isSingleDefaultMockProfile(ep)) continue;
      const accLow = String(ep.account || ep.username || "").trim().toLowerCase();
      if (accLow && !existingByAccount.has(accLow)) existingByAccount.set(accLow, ep);
    }
  }
  const deletedIds = loadDeletedProfileIds();
  const merged = [];
  const seenIds = new Set();
  const importedIdsToUndelete = [];
  const usedPorts = new Set();
  if (!replaceExisting && !untouchedMock) {
    for (const ep of existing) {
      if (ep && ep.debugPort && !deletedIds.has(ep.id)) usedPorts.add(Number(ep.debugPort));
    }
  }
  const allocateFreePort = (preferredPort, ownPrevPort) => {
    const pref = Number(preferredPort) || 0;
    const own = Number(ownPrevPort) || 0;
    if (own >= 48876 && (!usedPorts.has(own) || own === pref)) {
      usedPorts.add(own);
      return own;
    }
    if (pref >= 48876 && !usedPorts.has(pref)) {
      usedPorts.add(pref);
      return pref;
    }
    let candidate = 48876;
    while (usedPorts.has(candidate)) candidate++;
    usedPorts.add(candidate);
    return candidate;
  };

  let restoredCredentials = 0;
  let restoredServers = 0;
  let restoredConfigs = 0;
  let impSeq = 1;
  const credsObj = (data.credentials && typeof data.credentials === "object") ? data.credentials : {};

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const base = (item.profile && typeof item.profile === "object") ? { ...item.profile } : { ...item };
    const origId = String(base.id || item.id || item.profileId || "").trim();
    if (!origId) continue;
    if (!explicitUserImport && deletedIds.has(origId)) continue;

    const credEntry = credsObj[origId] || null;
    let id = origId;
    let prevRaw = (replaceExisting || untouchedMock) ? null : (existingById.get(id) || null);
    if (prevRaw && isSingleDefaultMockProfile(prevRaw)) prevRaw = null;

    const rawUsername = String(
      item.username || item.account || base.account || base.username || (credEntry && credEntry.username) || ""
    ).trim();
    const rawUserLow = rawUsername.toLowerCase();

    if (explicitUserImport && !replaceExisting && !untouchedMock) {
      const prevAccLow = String((prevRaw && (prevRaw.account || prevRaw.username)) || "").trim().toLowerCase();
      if (prevRaw && prevAccLow && rawUserLow && prevAccLow !== rawUserLow) {
        // Different account already occupies this profile ID on destination PC -> do not clobber it!
        const accMatch = existingByAccount.get(rawUserLow);
        if (accMatch && !seenIds.has(accMatch.id)) {
          id = accMatch.id;
          prevRaw = accMatch;
        } else {
          do {
            id = `profile_imp_${Date.now()}_${impSeq++}`;
          } while (seenIds.has(id) || existingById.has(id));
          prevRaw = null;
        }
      } else if (!prevRaw && rawUserLow) {
        // Same account already exists on destination PC under a different ID (e.g. previous .txt import) -> merge cleanly!
        const accMatch = existingByAccount.get(rawUserLow);
        if (accMatch && !seenIds.has(accMatch.id)) {
          id = accMatch.id;
          prevRaw = accMatch;
        }
      }
    }

    if (seenIds.has(id)) continue;
    const prev = prevRaw || {};
    const username = rawUsername || String(prev.account || prev.username || "").trim();
    const password = String(item.password || (credEntry && credEntry.password) || "").trim();
    const charName = String(item.charName !== undefined ? item.charName : (base.charName !== undefined ? base.charName : (prev.charName || ""))).trim();
    const lastCharName = String(item.characterName || base.lastCharName || charName || prev.lastCharName || "").trim();
    const finalName = String(item.name || base.name || prev.name || id).trim();
    // Skip blank unconfigured Client X shells when restoring from backup
    if (!username && !lastCharName && /^Client \d+$/i.test(finalName)) continue;

    const resolvedServerName = normalizeNightcampServerName(
      item.serverName || base.serverName || (credEntry && credEntry.serverName) ||
      item.lastServerName || base.lastServerName ||
      item.server || base.server ||
      prev.serverName || prev.lastServerName || ""
    );
    const resolvedLastServer = normalizeNightcampServerName(
      item.lastServerName || base.lastServerName || resolvedServerName || prev.lastServerName || ""
    );
    const autoLoginEnabled = item.autoLoginEnabled !== undefined
      ? Boolean(item.autoLoginEnabled)
      : (base.autoLoginEnabled !== undefined ? Boolean(base.autoLoginEnabled) : (prev.autoLoginEnabled !== undefined ? Boolean(prev.autoLoginEnabled) : true));
    const autoResumeBot = item.autoResumeBot !== undefined
      ? Boolean(item.autoResumeBot)
      : (base.autoResumeBot !== undefined ? Boolean(base.autoResumeBot) : Boolean(prev.autoResumeBot));
    const effectivePassword = password || (prev.id ? (credentials.getPassword(prev.id) || "") : "");
    const nextAutoRegister = effectivePassword
      ? false
      : (base.autoRegister !== undefined ? Boolean(base.autoRegister) : (!username));

    seenIds.add(id);
    if (explicitUserImport && deletedIds.has(id)) importedIdsToUndelete.push(id);
    delete base.password;
    delete base.liveState;
    delete base.isRunning;
    delete base.windowState;
    delete base.processId;
    delete base.botStorage;

    const prevOwnPort = prev.debugPort ? Number(prev.debugPort) : 0;
    if (prevOwnPort) usedPorts.delete(prevOwnPort);
    const finalPort = allocateFreePort(base.debugPort || item.debugPort || prevOwnPort, prevOwnPort);
    const nowTs = Date.now();

    const finalProfile = {
      ...prev,
      ...base,
      id,
      name: finalName,
      debugPort: finalPort,
      serverName: resolvedServerName,
      ...(resolvedLastServer ? { lastServerName: resolvedLastServer } : {}),
      server: resolvedServerName || String(item.server || base.server || prev.server || "aetheria-main").trim(),
      charName,
      autoLoginEnabled,
      autoResumeBot,
      autoRegister: nextAutoRegister,
      lastAuthSyncPushAt: nowTs,
      ...(explicitUserImport && username && effectivePassword ? { loginSyncPending: true, registerError: "" } : {}),
      ...(username ? { account: username, username } : {}),
      ...(lastCharName ? { lastCharName } : {})
    };
    merged.push(finalProfile);

    if (password) {
      credentials.setPassword(id, password);
      restoredCredentials++;
    }
    if (resolvedServerName) restoredServers++;

    const botStorage = (item.botStorage && typeof item.botStorage === "object")
      ? item.botStorage
      : ((item.profile && item.profile.botStorage && typeof item.profile.botStorage === "object") ? item.profile.botStorage : null);
    const bsRes = restoreProfileBrowserStorage(id, botStorage, finalProfile, effectivePassword, {
      clearSession: explicitUserImport,
      stampImport: explicitUserImport
    });
    if (bsRes.restoredConfigKeys > 0) restoredConfigs++;
  }

  for (const [id, cred] of Object.entries(credsObj)) {
    if (!explicitUserImport && deletedIds.has(id)) continue;
    if (cred && cred.password && seenIds.has(id) && !credentials.getPassword(id)) {
      credentials.setPassword(id, String(cred.password));
      restoredCredentials++;
    }
  }

  if (importedIdsToUndelete.length > 0) {
    clearDeletedProfileIds(importedIdsToUndelete);
  }

  if (replaceExisting) {
    for (const oldP of existing) {
      if (oldP && oldP.id && !seenIds.has(oldP.id)) {
        try { credentials.setPassword(oldP.id, ""); } catch (_) {}
        try {
          const bsFile = path.join(SESSIONS_DIR, "_browser_storage", `${oldP.id}.json`);
          if (fs.existsSync(bsFile)) fs.unlinkSync(bsFile);
        } catch (_) {}
      }
    }
  } else if (!untouchedMock) {
    // Keep any existing non-mock profiles that were not in the backup
    for (const p of existing) {
      if (p && p.id && !seenIds.has(p.id) && !deletedIds.has(p.id)) {
        merged.push(p);
      }
    }
  }

  if (merged.length > 0) {
    saveProfiles(merged);
  }
  return {
    restoredProfiles: seenIds.size,
    totalProfiles: merged.length,
    restoredCredentials,
    restoredServers,
    restoredConfigs
  };
}

async function syncProfileBackupToCentral() {
  if (TEST_INSTANCE || centralProfileBackupInFlight) return null;
  centralProfileBackupInFlight = true;
  try {
    let accountSettings = humanCheckSolver.loadSettings();
    if (!accountSettings || !accountSettings.accountId) {
      await humanCheckSolver.refreshBalance().catch(() => {});
      accountSettings = humanCheckSolver.loadSettings();
    }
    if (!accountSettings || !accountSettings.accountId) return null;
    const currentProfiles = loadProfiles() || [];
    const deletedProfileIds = Array.from(loadDeletedProfileIds());
    if ((currentProfiles.length === 0 || isUntouchedDefaultMockProfiles(currentProfiles)) && deletedProfileIds.length === 0) return null;
    const payload = buildLocalProfileBackupPayload({ includeBotStorage: false });
    const res = await humanCheckSolver.serviceRequest('/v1/aetheria/pmheenc/machine/profile-backup', {
      machineId: payload.machineId,
      machineName: payload.machineName,
      profiles: payload.profiles,
      deletedProfileIds
    });
    return res;
  } catch (_) {
    return null;
  } finally {
    centralProfileBackupInFlight = false;
  }
}

function scheduleCentralProfileBackupSync(delayMs = 3500) {
  if (TEST_INSTANCE) return;
  if (centralProfileBackupTimer) clearTimeout(centralProfileBackupTimer);
  centralProfileBackupTimer = setTimeout(() => {
    centralProfileBackupTimer = null;
    syncProfileBackupToCentral().catch(() => {});
  }, delayMs);
}

async function restoreProfilesFromCentral(options = {}) {
  try {
    let accountSettings = humanCheckSolver.loadSettings();
    if (!accountSettings || !accountSettings.accountId) {
      await humanCheckSolver.refreshBalance().catch(() => {});
      accountSettings = humanCheckSolver.loadSettings();
    }
    if (!accountSettings || !accountSettings.accountId) return { success: false, error: 'NO_ACCOUNT' };
    const deviceId = getEffectiveDeviceNickname();
    const deletedProfileIds = Array.from(loadDeletedProfileIds());
    const res = await humanCheckSolver.serviceRequest('/v1/aetheria/pmheenc/machine/profile-restore', {
      machineId: deviceId,
      deletedProfileIds
    });
    if (res && res.success && Array.isArray(res.profiles) && res.profiles.length > 0) {
      const result = applyProfileBackupPayload(res, options);
      console.log(`[Central Admin] 🛡️ กู้คืนโปรไฟล์จากเซิร์ฟเวอร์สำเร็จ ${result.restoredProfiles} จอ (รหัสผ่าน ${result.restoredCredentials} จอ)`);
      return { success: true, ...result };
    }
    return { success: false, error: 'NO_CLOUD_BACKUP' };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

let diskEvidenceImportedOnce = false;

function importEvidenceFromOtherManagerDirsOnDisk() {
  if (diskEvidenceImportedOnce) return;
  diskEvidenceImportedOnce = true;
  try {
    const deletedIds = loadDeletedProfileIds();
    const home = os.homedir();
    const currentMgrDir = path.resolve(__dirname).toLowerCase();
    const currentHwid = typeof humanCheckSolver.getMachineFingerprint === "function"
      ? humanCheckSolver.getMachineFingerprint()
      : "";
    const currentAccountId = String(humanCheckSolver.loadSettings()?.accountId || "").trim();
    const searchRoots = new Set([
      path.resolve(__dirname, ".."),
      path.resolve(__dirname, "../.."),
      path.resolve(__dirname, "../../.."),
      path.join(home, "Desktop"),
      path.join(home, "Downloads"),
      path.join(home, "Documents"),
      path.join(home, "OneDrive", "Desktop"),
      path.join(home, "OneDrive", "Documents"),
      "C:\\",
      "D:\\",
      "E:\\"
    ]);
    const candidateMgrDirs = [];
    const seenDirs = new Set();
    const checkDir = (dir, depth = 0, maxDepth = 2) => {
      if (!dir || depth > maxDepth) return;
      let norm;
      try { norm = path.resolve(dir).toLowerCase(); } catch (_) { return; }
      if (seenDirs.has(norm) || norm.includes("$recycle.bin")) return;
      seenDirs.add(norm);
      if (!fs.existsSync(dir)) return;
      try {
        const hasServerJs = fs.existsSync(path.join(dir, "server.js"));
        const hasSubMgr = fs.existsSync(path.join(dir, "manager", "server.js"));
        const hasSessionsOnly = !hasServerJs && !hasSubMgr && (
          fs.existsSync(path.join(dir, "sessions", "_browser", "Default", "Local Storage", "leveldb")) ||
          fs.existsSync(path.join(dir, "sessions", "_browser_storage"))
        );
        if ((hasServerJs || hasSessionsOnly) && norm !== currentMgrDir) {
          candidateMgrDirs.push(dir);
        }
        if (hasSubMgr && path.resolve(dir, "manager").toLowerCase() !== currentMgrDir) {
          candidateMgrDirs.push(path.join(dir, "manager"));
        }
        if (depth < maxDepth) {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const e of entries) {
            if (!e.isDirectory()) continue;
            if (/^(windows|program files|program files \(x86\)|programdata|system volume information|node_modules|\.git|appdata|\$recycle\.bin)$/i.test(e.name)) continue;
            if (depth === 0 || /pelican|pmhee|aetheria|bot|manager|release/i.test(e.name)) {
              checkDir(path.join(dir, e.name), depth + 1, maxDepth);
            }
          }
        }
      } catch (_) {}
    };
    for (const r of searchRoots) {
      checkDir(r, 0, 2);
    }

    for (const mgrDir of candidateMgrDirs) {
      try {
        const otherRoot = path.resolve(mgrDir, "..");
        // Verify the candidate folder does not belong to a foreign machine or different service account
        let isForeignFolder = false;
        for (const saPath of [
          path.join(mgrDir, "data", "aetheria_service_account.json"),
          path.join(otherRoot, "manager", "data", "aetheria_service_account.json")
        ]) {
          if (!fs.existsSync(saPath)) continue;
          try {
            const sa = JSON.parse(fs.readFileSync(saPath, "utf8"));
            if (sa && typeof sa === "object") {
              if (sa.machineHwid && currentHwid && String(sa.machineHwid).trim() !== currentHwid) {
                isForeignFolder = true;
              }
              if (currentAccountId && sa.accountId && String(sa.accountId).trim() !== currentAccountId) {
                isForeignFolder = true;
              }
            }
          } catch (_) {}
        }
        if (isForeignFolder) continue;

        // Also include any deleted_profiles.json from the other folder so previously deleted profiles stay deleted
        for (const delPath of [path.join(mgrDir, "data", "deleted_profiles.json"), path.join(otherRoot, "manager", "data", "deleted_profiles.json")]) {
          if (!fs.existsSync(delPath)) continue;
          try {
            const otherDel = JSON.parse(fs.readFileSync(delPath, "utf8"));
            if (Array.isArray(otherDel)) {
              for (const did of otherDel) {
                if (did) {
                  deletedIds.add(String(did));
                  recordDeletedProfileId(String(did));
                }
              }
            }
          } catch (_) {}
        }

        // Collect configured profile IDs (those with account or lastCharName) from the other folder
        const configuredPidsInFolder = new Set();
        for (const pf of [path.join(mgrDir, "data", "profiles.backup.json"), path.join(mgrDir, "profiles.json")]) {
          if (!fs.existsSync(pf)) continue;
          try {
            const arr = JSON.parse(fs.readFileSync(pf, "utf8"));
            if (Array.isArray(arr)) {
              for (const item of arr) {
                if (item && item.id && !deletedIds.has(String(item.id)) && (item.account || item.lastCharName)) {
                  configuredPidsInFolder.add(String(item.id));
                }
              }
            }
          } catch (_) {}
        }

        // 1. Copy credentials.json entries if missing locally (only for non-deleted, configured profiles)
        for (const credPath of [path.join(mgrDir, "data", "credentials.json"), path.join(otherRoot, "manager", "data", "credentials.json")]) {
          if (!fs.existsSync(credPath)) continue;
          try {
            const raw = JSON.parse(fs.readFileSync(credPath, "utf8"));
            if (raw && typeof raw === "object") {
              for (const [pid, val] of Object.entries(raw)) {
                if (!pid.startsWith("profile_") || deletedIds.has(pid) || credentials.getPassword(pid)) continue;
                if (configuredPidsInFolder.size > 0 && !configuredPidsInFolder.has(pid)) continue;
                const pw = typeof val === "string" ? val : (val && val.password ? String(val.password) : "");
                if (pw) credentials.setPassword(pid, pw);
              }
            }
          } catch (_) {}
        }
        // 2. Merge _browser_storage/*.json and extract LevelDB directly
        for (const sessBase of [path.join(otherRoot, "sessions"), path.join(mgrDir, "sessions")]) {
          const otherBs = path.join(sessBase, "_browser_storage");
          if (fs.existsSync(otherBs)) {
            for (const f of fs.readdirSync(otherBs)) {
              if (!f.endsWith(".json")) continue;
              const pid = f.slice(0, -5);
              if (!pid.startsWith("profile_") || deletedIds.has(pid)) continue;
              try {
                const srcData = JSON.parse(fs.readFileSync(path.join(otherBs, f), "utf8"));
                writeOrMergeProfileStorageFile(pid, srcData);
              } catch (_) {}
            }
          }
          // 3. Extract _browser/Default/Local Storage/leveldb directly and merge into local _browser_storage
          const otherLdb = path.join(sessBase, "_browser", "Default", "Local Storage", "leveldb");
          if (fs.existsSync(otherLdb)) {
            try {
              const diskHarvest = extractPelicanStorageFromLevelDb(otherLdb);
              if (diskHarvest && diskHarvest.byProfile) {
                for (const [pid, entries] of Object.entries(diskHarvest.byProfile)) {
                  if (!deletedIds.has(pid)) {
                    writeOrMergeProfileStorageFile(pid, entries);
                  }
                }
              }
            } catch (_) {}
          }
          // 3b. Extract Electron sessions/profile_*/Local Storage/leveldb directly
          if (fs.existsSync(sessBase)) {
            for (const entry of fs.readdirSync(sessBase, { withFileTypes: true })) {
              if (!entry.isDirectory() || !entry.name.startsWith("profile_")) continue;
              const pid = entry.name;
              if (deletedIds.has(pid)) continue;
              const srcP = path.join(sessBase, pid, "Local Storage", "leveldb");
              if (fs.existsSync(srcP)) {
                try {
                  const diskHarvest = extractPelicanStorageFromLevelDb(srcP, pid);
                  if (diskHarvest && diskHarvest.byProfile && diskHarvest.byProfile[pid]) {
                    writeOrMergeProfileStorageFile(pid, diskHarvest.byProfile[pid]);
                  }
                } catch (_) {}
              }
            }
          }
        }
        // 4. Check profiles.backup.json or profiles.json in other folder
        for (const pf of [path.join(mgrDir, "data", "profiles.backup.json"), path.join(mgrDir, "profiles.json")]) {
          if (!fs.existsSync(pf)) continue;
          try {
            const rawArr = JSON.parse(fs.readFileSync(pf, "utf8"));
            const arr = Array.isArray(rawArr) ? rawArr.filter(x => x && x.id && !deletedIds.has(String(x.id)) && (x.account || x.lastCharName)) : [];
            if (arr.length > 0 && !isUntouchedDefaultMockProfiles(arr)) {
              const cur = loadProfiles() || [];
              if (isUntouchedDefaultMockProfiles(cur) && deletedIds.size === 0) {
                saveProfiles(arr);
              } else {
                let enriched = false;
                const byId = new Map(arr.filter(x => x && x.id).map(x => [String(x.id), x]));
                for (const p of cur) {
                  const donor = p && p.id ? byId.get(String(p.id)) : null;
                  if (!donor) continue;
                  if (!p.account && donor.account) {
                    p.account = String(donor.account).trim();
                    p.loginSyncPending = true;
                    enriched = true;
                  }
                  if (!p.lastCharName && donor.lastCharName) {
                    p.lastCharName = String(donor.lastCharName).trim();
                    enriched = true;
                  }
                }
                if (enriched) saveProfiles(cur);
              }
            }
          } catch (_) {}
        }
      } catch (_) {}
    }
  } catch (_) {}
}

function hasProfilesMissingCredentialsOrAccount(list) {
  return Array.isArray(list) && list.some(p => p && p.id && (!p.account || !credentials.getPassword(p.id)));
}

function hasDuplicateProfileAccounts(list) {
  if (!Array.isArray(list)) return false;
  const seen = new Set();
  for (const p of list) {
    const u = String(p && p.account || "").trim().toLowerCase();
    if (!u) continue;
    if (seen.has(u)) return true;
    seen.add(u);
  }
  return false;
}

async function healDuplicateClobberedProfiles(current) {
  if (!Array.isArray(current) || !hasDuplicateProfileAccounts(current)) return false;
  const byAccount = new Map();
  for (const p of current) {
    if (!p || !p.id) continue;
    const u = String(p.account || "").trim().toLowerCase();
    if (!u) continue;
    if (!byAccount.has(u)) byAccount.set(u, []);
    byAccount.get(u).push(p);
  }
  const dupGroups = Array.from(byAccount.entries()).filter(([, grp]) => grp.length > 1);
  if (dupGroups.length === 0) return false;

  const cloudById = new Map();
  try {
    const accountSettings = humanCheckSolver.loadSettings();
    if (accountSettings && accountSettings.accountId) {
      const restoreRes = await humanCheckSolver.serviceRequest("/v1/aetheria/pmheenc/machine/profile-restore", {
        machineId: getEffectiveDeviceNickname(),
        deletedProfileIds: Array.from(loadDeletedProfileIds())
      }).catch(() => null);
      if (restoreRes && restoreRes.success && Array.isArray(restoreRes.profiles)) {
        for (const item of restoreRes.profiles) {
          const id = String(item && (item.id || item.profileId) || "").trim();
          if (id) cloudById.set(id, item);
        }
      }
    }
  } catch (_) {}

  const localBackupById = new Map();
  try {
    const bFile = path.join(dataDir, "profiles.backup.json");
    if (fs.existsSync(bFile)) {
      const arr = JSON.parse(fs.readFileSync(bFile, "utf8"));
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (item && item.id) localBackupById.set(String(item.id), item);
        }
      }
    }
  } catch (_) {}

  const usedAccounts = new Set(current.map(p => String(p && p.account || "").trim().toLowerCase()).filter(Boolean));
  const bsDir = path.join(SESSIONS_DIR, "_browser_storage");
  let healedAny = false;

  for (const [uLower, group] of dupGroups) {
    let owner = group.find(p => {
      const cItem = cloudById.get(p.id);
      const cUser = String(cItem && (cItem.username || cItem.account) || "").trim().toLowerCase();
      return cUser === uLower;
    }) || group[0];

    for (const victim of group) {
      if (victim === owner) continue;
      let restoredUser = "";
      let restoredPass = "";
      let restoredChar = "";

      const cItem = cloudById.get(victim.id);
      if (cItem) {
        const cu = String(cItem.username || cItem.account || "").trim();
        if (cu && cu.toLowerCase() !== uLower && !usedAccounts.has(cu.toLowerCase())) {
          restoredUser = cu;
          restoredPass = String(cItem.password || "").trim();
          restoredChar = String(cItem.characterName || (cItem.profile && cItem.profile.lastCharName) || "").trim();
        }
      }

      if (!restoredUser) {
        const bItem = localBackupById.get(victim.id);
        if (bItem) {
          const bu = String(bItem.account || bItem.username || "").trim();
          if (bu && bu.toLowerCase() !== uLower && !usedAccounts.has(bu.toLowerCase())) {
            restoredUser = bu;
            restoredChar = String(bItem.lastCharName || "").trim();
          }
        }
      }

      if (!restoredUser && Array.isArray(victim.authHistory)) {
        for (const h of victim.authHistory) {
          const hu = String(h && h.username || "").trim();
          if (hu && hu.toLowerCase() !== uLower && !usedAccounts.has(hu.toLowerCase())) {
            restoredUser = hu;
            if (h.password) restoredPass = String(h.password).trim();
            if (h.charName) restoredChar = String(h.charName).trim();
            break;
          }
        }
      }

      if (restoredUser) {
        usedAccounts.add(restoredUser.toLowerCase());
        victim.account = restoredUser;
        victim.autoRegister = false;
        victim.generatedAccount = /^pm[a-z0-9]{8}$/i.test(restoredUser);
        victim.registerError = "";
        victim.loginSyncPending = true;
        victim.lastAuthSyncPushAt = Date.now();
        if (restoredChar) {
          victim.lastCharName = restoredChar;
        } else if (owner && victim.lastCharName && victim.lastCharName === owner.lastCharName) {
          victim.lastCharName = "";
        }
        if (restoredPass) {
          credentials.setPassword(victim.id, restoredPass);
        }
        try {
          const bsFile = path.join(bsDir, `${victim.id}.json`);
          if (fs.existsSync(bsFile)) {
            const bsData = JSON.parse(fs.readFileSync(bsFile, "utf8")) || {};
            delete bsData["__ss:aetheria.session"];
            delete bsData["pelican_auth_cfg"];
            const pfxKey = `pelican_${victim.id}__auth_cfg`;
            const finalPw = restoredPass || credentials.getPassword(victim.id) || "";
            bsData[pfxKey] = JSON.stringify({
              enabled: true,
              username: restoredUser,
              password: finalPw,
              charName: victim.lastCharName || "",
              register: false,
              registerDone: true,
              generatedUser: Boolean(victim.generatedAccount),
              lastManagerPushAt: Date.now(),
              userEditedAt: 0
            });
            fs.writeFileSync(bsFile + ".tmp", JSON.stringify(bsData), "utf8");
            fs.renameSync(bsFile + ".tmp", bsFile);
          }
        } catch (_) {}
        if (victim.debugPort) {
          const finalPw = restoredPass || credentials.getPassword(victim.id) || "";
          evalProfilePort(victim.debugPort, `(() => {
            try { window.sessionStorage && window.sessionStorage.removeItem('aetheria.session'); } catch (_) {}
            if (typeof window.applyPelicanAuthConfig === 'function') {
              return window.applyPelicanAuthConfig(${JSON.stringify({
                enabled: true,
                username: restoredUser,
                password: finalPw,
                register: false,
                registerDone: true,
                generatedUser: Boolean(victim.generatedAccount),
                autoResumeBot: Boolean(victim.autoResumeBot)
              })});
            }
            return { success: true };
          })()`, 3000).catch(() => {});
        }
        console.log(`[ProfileHeal] 🛡️ กู้คืนโปรไฟล์ที่ถูกเขียนทับ ${victim.name} (${victim.id}): "${uLower}" -> "${restoredUser}" (${victim.lastCharName || "-"})`);
        healedAny = true;
      }
    }
  }
  return healedAny;
}

async function recoverAndEnrichProfilesFromBrowserAndLocal() {
  try {
    const current = loadProfiles() || [];
    if (current.length === 0 || isUntouchedDefaultMockProfiles(current)) {
      return;
    }
    const harvestedAuthHistory = {};
    const mergeHistoryList = (pid, list) => {
      if (!pid || !Array.isArray(list) || list.length === 0) return;
      if (!harvestedAuthHistory[pid]) harvestedAuthHistory[pid] = [];
      for (const item of list) {
        if (!item || (!item.username && !item.password)) continue;
        const sig = (item.username || "") + ":" + (item.password || "");
        if (!harvestedAuthHistory[pid].some(x => ((x.username || "") + ":" + (x.password || "")) === sig)) {
          harvestedAuthHistory[pid].push(item);
        }
      }
    };
    try {
      const browserLdbDir = path.join(SESSIONS_DIR, "_browser", "Default", "Local Storage", "leveldb");
      if (fs.existsSync(browserLdbDir)) {
        const diskHarvest = extractPelicanStorageFromLevelDb(browserLdbDir);
        if (diskHarvest && diskHarvest.byProfile) {
          for (const [pid, entries] of Object.entries(diskHarvest.byProfile)) {
            writeOrMergeProfileStorageFile(pid, entries);
          }
        }
        if (diskHarvest && diskHarvest.authHistoryByProfile) {
          for (const [pid, list] of Object.entries(diskHarvest.authHistoryByProfile)) {
            mergeHistoryList(pid, list);
          }
        }
      }
      if (fs.existsSync(SESSIONS_DIR)) {
        for (const entry of fs.readdirSync(SESSIONS_DIR, { withFileTypes: true })) {
          if (!entry.isDirectory() || !entry.name.startsWith("profile_")) continue;
          const pid = entry.name;
          const ldbDir = path.join(SESSIONS_DIR, pid, "Local Storage", "leveldb");
          if (fs.existsSync(ldbDir)) {
            const diskHarvest = extractPelicanStorageFromLevelDb(ldbDir, pid);
            if (diskHarvest && diskHarvest.byProfile && diskHarvest.byProfile[pid]) {
              writeOrMergeProfileStorageFile(pid, diskHarvest.byProfile[pid]);
            }
            if (diskHarvest && diskHarvest.authHistoryByProfile && diskHarvest.authHistoryByProfile[pid]) {
              mergeHistoryList(pid, diskHarvest.authHistoryByProfile[pid]);
            }
          }
        }
      }
    } catch (_) {}
    if (typeof browserMode?.harvestAllFromBrowserLevelDb === "function") {
      await browserMode.harvestAllFromBrowserLevelDb().catch(() => {});
    }
    const bsDir = path.join(SESSIONS_DIR, "_browser_storage");
    let changed = false;
    let authChanged = false;
    for (const p of current) {
      if (!p || !p.id) continue;
      if (!p.account && !credentials.getPassword(p.id) && p.lastCharName && isPlaceholderCharName(p.lastCharName)) {
        p.lastCharName = "";
        if (!p.autoRegister && !p.lastZeny && !p.lastPortrait) {
          p.autoRegister = true;
          authChanged = true;
        }
        changed = true;
      }
      const f = path.join(bsDir, `${p.id}.json`);
      if (!fs.existsSync(f)) continue;
      try {
        const d = JSON.parse(fs.readFileSync(f, "utf8"));
        const pfx = `pelican_${p.id}__`;
        const rawAuth = d[`${pfx}auth_cfg`];
        if (harvestedAuthHistory[p.id] && harvestedAuthHistory[p.id].length > 0) {
          const prevJson = JSON.stringify(p.authHistory || []);
          const nextJson = JSON.stringify(harvestedAuthHistory[p.id]);
          if (prevJson !== nextJson) {
            p.authHistory = harvestedAuthHistory[p.id];
            changed = true;
          }
        }
        if (rawAuth) {
          const auth = JSON.parse(rawAuth);
          if (auth && typeof auth === "object") {
            const verified = isVerifiedAuthConfig(auth);
            const manualUserEditedAt = Number(auth.userEditedAt) || 0;
            const managerPushStamp = Number(auth.lastManagerPushAt) || 0;
            const candUser = auth.username ? String(auth.username).trim() : "";
            const ownedByOtherProfile = Boolean(
              candUser &&
              String(p.account || "").trim().toLowerCase() !== candUser.toLowerCase() &&
              current.some(o => o && o.id !== p.id && String(o.account || "").trim().toLowerCase() === candUser.toLowerCase())
            );
            const isNewerUserCred = verified && !auth.generatedUser && !ownedByOtherProfile && manualUserEditedAt > 0 && manualUserEditedAt > managerPushStamp;
            if (verified && candUser && !ownedByOtherProfile && (!p.account || isNewerUserCred)) {
              if (p.account !== candUser) {
                p.account = candUser;
                p.autoRegister = false;
                p.generatedAccount = Boolean(auth.generatedUser);
                p.loginSyncPending = true;
                changed = true;
                authChanged = true;
              }
            }
            if (verified && !ownedByOtherProfile && auth.charName && !isPlaceholderCharName(auth.charName) && (!p.lastCharName || isPlaceholderCharName(p.lastCharName))) {
              p.lastCharName = String(auth.charName).trim();
              if (/^Client \d+$/.test(p.name || "")) p.name = p.lastCharName;
              changed = true;
            }
            if (!verified && !p.account && !credentials.getPassword(p.id) && !p.lastZeny && !p.lastPortrait) {
              const leakedCandChar = Boolean(p.lastCharName && (isPlaceholderCharName(p.lastCharName) || (auth.charName && String(auth.charName).trim() === String(p.lastCharName).trim())));
              if (leakedCandChar) {
                p.lastCharName = "";
                if (!p.autoRegister) {
                  p.autoRegister = true;
                  authChanged = true;
                }
                changed = true;
              }
            }
            if (verified && !ownedByOtherProfile && auth.password && String(auth.password).trim() && (!credentials.getPassword(p.id) || isNewerUserCred)) {
              const nextPw = String(auth.password).trim();
              if (credentials.getPassword(p.id) !== nextPw) {
                credentials.setPassword(p.id, nextPw);
                p.loginSyncPending = true;
                changed = true;
                authChanged = true;
              }
            }
          }
        }
      } catch (_) {}
    }
    const healed = await healDuplicateClobberedProfiles(current).catch(() => false);
    if (healed) {
      changed = true;
      authChanged = true;
    }
    if (changed) {
      saveProfiles(current);
    }
    if (authChanged && typeof authSync?.tick === "function") {
      authSync.tick().catch(() => {});
    }
    await syncProfileBackupToCentral().catch(() => {});
  } catch (_) {}
}

if (!TEST_INSTANCE) {
  setTimeout(async () => {
    const cur = loadProfiles() || [];
    if (hasProfilesMissingCredentialsOrAccount(cur) || hasDuplicateProfileAccounts(cur)) {
      await recoverAndEnrichProfilesFromBrowserAndLocal().catch(() => {});
    }
  }, 5000);
  setInterval(async () => {
    const cur = loadProfiles() || [];
    if (hasProfilesMissingCredentialsOrAccount(cur) || hasDuplicateProfileAccounts(cur)) {
      await recoverAndEnrichProfilesFromBrowserAndLocal().catch(() => {});
    } else {
      await syncProfileBackupToCentral().catch(() => {});
    }
  }, 120000);
}

// Poll remote commands from Central Admin Dashboard (https://api.noggunsshop.xyz)
let centralCommandPollInFlight = false;
async function pollCentralCommands() {
  if (centralCommandPollInFlight) return;
  centralCommandPollInFlight = true;
  try {
    let accountSettings = humanCheckSolver.loadSettings();
    const deviceNickname = getEffectiveDeviceNickname();
    if ((!accountSettings || !accountSettings.accountId) && !accountSettings?.requiresLogin && !TEST_INSTANCE) {
      await humanCheckSolver.ensureAccount?.(deviceNickname).catch(() => {});
      accountSettings = humanCheckSolver.loadSettings();
    }
    if (!accountSettings || !accountSettings.accountId) return;
    const offlineStatus = typeof offlineCoordinator?.getStatus === 'function'
      ? offlineCoordinator.getStatus()
      : (typeof offlineCoordinator?.status === 'function' ? offlineCoordinator.status() : null);
    const primaryMachineId = (offlineStatus && offlineStatus.machineId) || deviceNickname;
    const prevAccessStatus = humanCheckSolver.getAccessStatus?.() || 'approved';
    const res = await humanCheckSolver.serviceRequest('/v1/aetheria/pmheenc/machine/commands', {
      machineId: primaryMachineId,
      altMachineId: deviceNickname,
      deviceName: deviceNickname
    });
    if (res && res.success) {
      const nextAccessStatus = humanCheckSolver.updateAccessStateFromServer?.(res) || prevAccessStatus;
      if (nextAccessStatus !== 'approved' && prevAccessStatus === 'approved') {
        console.warn(`[Central Admin] Machine access changed to ${nextAccessStatus} — stopping all profiles immediately`);
        await stopAllProfiles().catch(() => {});
        try { await offlineCoordinator?.cycle?.(); } catch (_) {}
      }
    }
    if (res && res.success && Array.isArray(res.commands) && res.commands.length > 0) {
      const ackIds = [];
      let stoppedAny = false;
      for (const cmd of res.commands) {
        console.log(`[Central Admin] Received remote command: ${cmd.action} target: ${cmd.target}`);
        if (cmd.action === 'stop') {
          if (cmd.target === 'all') {
            await stopAllProfiles();
          } else {
            await stopSingleProfile(cmd.target);
          }
          stoppedAny = true;
        } else if (cmd.action === 'update_bot' || cmd.action === 'refresh_payload') {
          botAutoUpdater.retryFailed().catch(() => {});
        } else if (cmd.action === 'restore_profiles') {
          await restoreProfilesFromCentral({ replaceExisting: cmd.target === 'replace' || cmd.target === 'all' }).catch(() => {});
          await recoverAndEnrichProfilesFromBrowserAndLocal().catch(() => {});
        }
        ackIds.push(cmd.id);
      }
      if (ackIds.length > 0) {
        await humanCheckSolver.serviceRequest('/v1/aetheria/pmheenc/machine/commands/ack', {
          commandIds: ackIds,
          machineId: primaryMachineId
        }).catch(() => {});
      }
      if (stoppedAny) {
        try { await offlineCoordinator?.cycle?.(); } catch (_) {}
        try { await offlineCoordinator?.wallet?.forceRefresh?.(); } catch (_) {}
      }
    }
  } catch (_) {} finally {
    centralCommandPollInFlight = false;
  }
}
setInterval(pollCentralCommands, 3000);

const remoteFleet = createRemoteFleetService({
  getPort: () => PORT,
  publicDir: PUBLIC_DIR,
  humanCheckSolver,
  loadProfiles,
  runningProcesses,
  browserMode,
  isProcessAlive,
  queryClientState,
  clientStateCacheByPort,
  updateZenyRateTracker,
  getEffectiveDeviceNickname,
  setLocalDeviceNickname: (nick) => {
    const clean = typeof nick === 'string' ? nick.trim().slice(0, 32) : '';
    if (!clean) return;
    const st = installer.loadSettings() || {};
    st.deviceNickname = clean;
    installer.saveSettings(st);
    if (discordService && typeof discordService.setDeviceNickname === 'function') {
      discordService.setDeviceNickname(clean);
    }
  },
  managerVersion: '4.63.15'
});
humanCheckSolver.addAccountChangedListener?.(() => { remoteFleet.poke(); });

const fleetZenyService = createFleetZenyConsolidationService({
  dataDir: path.join(__dirname, "data"),
  loadProfiles,
  queryClientState,
  evalProfilePort,
  getProfileIpGroupKey,
  ensureClientConsolidationItemHelpers,
  activeConsolidationProfiles,
  activeConsolidationTasks,
  activeConsolidationChannels,
  syncConsolidationGlobalState,
  getConsolidationState: () => consolidationState,
  stopLocalConsolidation: () => {
    consolidationAborted = true;
    for (const t of activeConsolidationTasks.values()) t.aborted = true;
    if (activeConsolidationTasks.size === 0) {
      consolidationState.running = false;
      consolidationState.status = 'stopped';
    }
    syncConsolidationGlobalState();
  },
  remoteFleet,
  humanCheckSolver,
  getEffectiveDeviceNickname,
  os,
  managerVersion: '4.63.15',
  runningProcesses,
  isProcessAlive,
  browserMode,
  clientStateCacheByPort,
  clientStateLastFailureByPort,
  isProfileRunningAutoFarm: (id, liveState) => isProfileActivelyRunningAutoFarm(id, liveState)
});

const stockMoneyClient = createStockMoneyClient({
  humanCheckSolver,
  loadProfiles,
  evalProfilePort,
  isProfileRunning: (p) => {
    if (!p || !p.id) return false;
    const proc = runningProcesses && runningProcesses[p.id];
    const isOpenBrowser = Boolean(browserMode && typeof browserMode.isOpen === 'function' && browserMode.isOpen(p.id));
    const cached = (p.debugPort && clientStateCacheByPort) ? clientStateCacheByPort.get(p.debugPort) : null;
    const freshState = (cached && cached.state && (Date.now() - Number(cached.ts || 0) < 60000)) ? cached.state : null;
    return Boolean((proc && isProcessAlive && isProcessAlive(proc.pid)) || isOpenBrowser || (freshState && !freshState.error));
  },
  getClientLiveState: (p) => {
    if (!p || !p.debugPort || !clientStateCacheByPort) return null;
    const cached = clientStateCacheByPort.get(p.debugPort);
    if (!cached || !cached.state || cached.state.error) return null;
    if (Date.now() - Number(cached.ts || 0) > 90000) return null;
    return cached.state;
  },
  getEffectiveDeviceNickname,
  getOccupiedChannelsForServer: (recProf, excludePid) => {
    const chs = [];
    try {
      const recSrv = String(recProf?.serverName || recProf?.lastServerName || '').trim().toLowerCase();
      const allProfs = loadProfiles() || [];
      for (const op of allProfs) {
        if (!op || !op.debugPort || String(op.id) === String(excludePid)) continue;
        const cached = clientStateCacheByPort.get(op.debugPort);
        const st = cached && cached.state;
        if (!st || st.error) continue;
        const opSrv = String(st.serverName || op.serverName || op.lastServerName || '').trim().toLowerCase();
        if (recSrv && opSrv && recSrv !== opSrv) continue;
        const ch = Number(st.channel || st.postTradeLobbyHold?.targetChannel || 0);
        if (Number.isInteger(ch) && ch > 0) chs.push(ch);
      }
    } catch (_) {}
    return chs;
  },
  isLocalConsolidating: () => Boolean(
    (typeof consolidationState !== 'undefined' && consolidationState && consolidationState.running) ||
    (typeof fleetZenyService !== 'undefined' && fleetZenyService && fleetZenyService.getState()?.running)
  )
});
humanCheckSolver.addAccountChangedListener?.(() => { stockMoneyClient.syncListingsNow().catch(() => {}); });
stockMoneyClient.start();

const stealthConsolidator = createStealthMarketConsolidator({
  dataDir: path.join(__dirname, 'data'),
  loadProfiles,
  evalProfilePort,
  isProfileRunning: (p) => {
    if (!p || !p.id) return false;
    const proc = runningProcesses && runningProcesses[p.id];
    const isOpenBrowser = Boolean(browserMode && typeof browserMode.isOpen === 'function' && browserMode.isOpen(p.id));
    const cached = (p.debugPort && clientStateCacheByPort) ? clientStateCacheByPort.get(p.debugPort) : null;
    const freshState = (cached && cached.state && (Date.now() - Number(cached.ts || 0) < 60000)) ? cached.state : null;
    return Boolean((proc && isProcessAlive && isProcessAlive(proc.pid)) || isOpenBrowser || (freshState && !freshState.error));
  },
  getClientLiveState: (p) => {
    if (!p || !p.debugPort || !clientStateCacheByPort) return null;
    const cached = clientStateCacheByPort.get(p.debugPort);
    if (!cached || !cached.state || cached.state.error) return null;
    if (Date.now() - Number(cached.ts || 0) > 90000) return null;
    return cached.state;
  },
  isExternalBusyForProfile: (pid) => Boolean(
    activeConsolidationProfiles.has(pid) ||
    consolidationState.running ||
    (typeof fleetZenyService !== 'undefined' && fleetZenyService && fleetZenyService.getState()?.running) ||
    (typeof stockMoneyClient !== 'undefined' && stockMoneyClient && stockMoneyClient.hasActiveTradeLock()) ||
    isProfileActivelyRunningAutoFarm(pid) ||
    botAutoUpdater.isBusy()
  )
});
stealthConsolidator.start();

const server = http.createServer(async (req, res) => {
  req.setEncoding('utf8');   // request bodies are built with += (Thai split across chunks -> U+FFFD)
  if (!allowLocalRequest(req, PORT)) {
    res.writeHead(403, { "Content-Type": "application/json; charset=utf-8" });
    return res.end(JSON.stringify({ success: false, error: "Forbidden request origin or host" }));
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = parsedUrl.pathname;

  // JSON helper
  const sendJSON = (data, code = 200) => {
    if (res.headersSent || res.writableEnded) return true;
    res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(data));
    return true;
  };

  if (req.headers['x-pmhee-remote-relay'] === '1' && (
    pathname === '/api/auth/logout' ||
    pathname === '/api/auth/login' ||
    pathname === '/api/auth/register' ||
    pathname === '/api/fleet' ||
    pathname.startsWith('/api/fleet/') ||
    pathname === '/api/support' ||
    pathname.startsWith('/api/support/') ||
    pathname === '/api/announcements' ||
    pathname.startsWith('/api/announcements/') ||
    pathname === '/api/game-install/browse' ||
    pathname === '/api/test' ||
    pathname.startsWith('/api/test/')
  )) {
    return sendJSON({
      success: false,
      code: pathname.startsWith('/api/auth/') ? 'REMOTE_AUTH_LOCKED' : 'REMOTE_ROUTE_BLOCKED',
      error: pathname.startsWith('/api/auth/')
        ? 'ไม่สามารถออกจากระบบหรือสลับบัญชีระหว่างการควบคุมระยะไกลได้'
        : 'ไม่อนุญาตให้เรียกใช้งานเส้นทางนี้จากระยะไกล'
    }, 403);
  }

  if (TEST_INSTANCE && pathname === '/api/test/outbound-blocked' && req.method === 'GET') {
    return sendJSON({ success: true, blocked: testIsolation.blocked() });
  }
  if (TEST_INSTANCE && pathname === '/api/test/outbound-probe' && req.method === 'POST') {
    // Proves the guard: each non-fixture destination must fail with TEST_OUTBOUND_BLOCKED before any socket opens.
    const attempt = (fn) => new Promise(resolve => { try { fn(resolve); } catch (e) { resolve('THROW ' + (e.code || e.message)); } });
    const viaHttp = (mod, url) => attempt(done => { const r = mod.get(url, { timeout: 3000 }, res => { res.resume(); done('STATUS ' + res.statusCode); }); r.on('error', e => done(e.code || e.message)); r.on('timeout', () => r.destroy(new Error('TIMEOUT'))); });
    const results = {
      githubHttps: await viaHttp(https, 'https://api.github.com/'),
      ownerApiHttps: await viaHttp(https, 'https://api.noggunsshop.xyz/v1/aetheria/pmheenc/health'),
      realGamePort: await viaHttp(http, 'http://127.0.0.1:48876/api/state'),
      fetchExternal: await fetch('https://example.com/').then(r => 'STATUS ' + r.status, e => e.code || e.message),
      fixture: await viaHttp(http, `http://127.0.0.1:${testFixturePort}/api/state`)
    };
    return sendJSON({ success: true, results, blocked: testIsolation.blocked() });
  }

  if (pathname.startsWith('/api/human-check/') && req.method === 'POST') {
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
      return sendJSON({ success: false, error: 'JSON body required' }, 415);
    }
    if (Number(req.headers['content-length']) > 16384) {
      return sendJSON({ success: false, error: 'Body too large' }, 413);
    }
  }

  // ==========================================
  // API ROUTING
  // ==========================================
  if (pathname.startsWith('/api/sim')) {
    const simApi = require('./sim_api.js');
    const handled = await simApi.handleSimApi(req, res, pathname, parsedUrl, {
      sendJSON,
      getProfile: (id) => loadProfiles().find(p => p && String(p.id) === String(id)),
      evalProfilePort,
    });
    if (handled) return;
  }
  if (pathname === '/api/script/status' && req.method === 'GET') return sendJSON(scriptCoordinator.status());
  if(pathname==='/api/script/pilot' && req.method==='GET')return sendJSON({success:true,profiles:loadProfiles().map(p=>({id:p.id,name:p.name})),...scriptCoordinator.status()});
  if(pathname==='/api/script/pilot' && req.method==='POST') {
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return sendJSON({success:false,error:'JSON body required'},415);
    try {
      let text='';for await(const chunk of req){text+=chunk;if(Buffer.byteLength(text)>16384)return sendJSON({success:false,error:'Body too large'},413);}
      const input=JSON.parse(text);
      if(Object.keys(input).some(k=>!['mode','pilotProfileIds','acknowledgePilot'].includes(k)))throw Error('INVALID_ROLLOUT_SELECTION');
      const saved=saveScriptRolloutSelection({dataDir:path.join(__dirname,'data'),serviceOrigin:humanCheckSolver.serviceOrigin,profiles:loadProfiles(),...input});
      // The coordinator picks this up at its next idle cycle; never replace its instance or queues.
      scriptCoordinator.cycle().catch(()=>{});
      return sendJSON({success:true,configurationCode:saved.configurationCode,pendingApply:true,message:'บันทึกแล้ว รอรอบตรวจสิทธิ์ที่ปลอดภัย จอเดิมยังไม่ถูกรีเฟรชหรือฉีดบอททับ'});
    }catch(error){return sendJSON({success:false,error:error.message},409);}
  }
  if (pathname === '/api/script/statement' && req.method === 'GET') {
    if(scriptCoordinator.statement)return sendJSON(scriptCoordinator.statement());
    try { return sendJSON(await humanCheckSolver.serviceRequest('/v1/aetheria/pmheenc/usage/statement')); }
    catch (_) { return sendJSON({ success: false, code: 'STATEMENT_UNAVAILABLE', message: 'ยังอ่านใบสรุปจากเซิร์ฟเวอร์ไม่ได้ โหมดสังเกตการณ์ไม่มีการเรียกเก็บเงิน' }, 503); }
  }
  if (pathname === '/api/script/terms' && req.method === 'POST') {
    try {
      let body = ''; for await (const chunk of req) { body += chunk; if (Buffer.byteLength(body) > 1024) return sendJSON({success:false,error:'Body too large'},413); }
      const input = JSON.parse(body);
      const statement = await humanCheckSolver.serviceRequest('/v1/aetheria/pmheenc/usage/statement');
      if (!statement.activationDay || input.termsVersion !== statement.termsVersion) return sendJSON({success:false,error:'ยังไม่ประกาศวันเริ่ม หรือเงื่อนไขเปลี่ยนแล้ว กรุณาอ่านใบสรุปใหม่'},409);
      return sendJSON(await humanCheckSolver.serviceRequest('/v1/aetheria/pmheenc/billing/accept', {termsVersion:input.termsVersion}));
    } catch (_) { return sendJSON({success:false,error:'ยังบันทึกความยินยอมบนเซิร์ฟเวอร์ไม่ได้'},503); }
  }

  // HWID & Machine Access Control Endpoints (/api/access/status, /api/access/request)
  if (pathname === '/api/access/status' && (req.method === 'GET' || req.method === 'POST')) {
    const forceSync = parsedUrl.searchParams.get('sync') === '1' || req.method === 'POST';
    const currentNick = getEffectiveDeviceNickname();
    const preSyncState = typeof humanCheckSolver.getAccessState === 'function' ? humanCheckSolver.getAccessState() : {};
    if (forceSync && preSyncState.accountId && typeof humanCheckSolver.syncAccessStatus === 'function') {
      const prevStatus = humanCheckSolver.getAccessStatus?.() || 'approved';
      await humanCheckSolver.syncAccessStatus(currentNick).catch(() => {});
      const afterStatus = humanCheckSolver.getAccessStatus?.() || 'approved';
      if (afterStatus === 'revoked' && prevStatus !== 'revoked' && !TEST_INSTANCE) {
        await stopAllProfiles().catch(() => {});
      }
    }
    const state = typeof humanCheckSolver.getAccessState === 'function' ? humanCheckSolver.getAccessState() : {};
    return sendJSON({
      success: true,
      nickname: currentNick,
      defaultNickname: getDefaultDeviceNickname(),
      ...state
    });
  }

  if (pathname === '/api/access/request' && req.method === 'POST') {
    req.resume();
    return sendJSON({
      success: false,
      code: 'USE_USER_REGISTER',
      error: 'ยกเลิกระบบขออนุมัติรายเครื่องแล้ว กรุณาสมัคร ID ผู้ใช้งาน (Username / Password) เพื่อให้แอดมินอนุมัติ ID แทน'
    }, 410);
  }

  if (pathname === '/api/auth/register' && req.method === 'POST') {
    let body = '';
    req.on('data', c => {
      body += c;
      if (Buffer.byteLength(body, 'utf8') > 16384) req.destroy();
    });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body || '{}');
        const rawNick = typeof data.nickname === 'string' && data.nickname.trim()
          ? data.nickname.trim().slice(0, 32)
          : (typeof data.deviceName === 'string' && data.deviceName.trim() ? data.deviceName.trim().slice(0, 32) : '');
        if (rawNick) {
          const st = installer.loadSettings() || {};
          st.deviceNickname = rawNick;
          installer.saveSettings(st);
          if (discordService && typeof discordService.setDeviceNickname === 'function') {
            discordService.setDeviceNickname(rawNick);
          }
        }
        const effectiveNick = getEffectiveDeviceNickname();
        const result = await humanCheckSolver.registerUserAccount({
          username: String(data.username || '').trim(),
          password: String(data.password || ''),
          deviceName: effectiveNick,
          note: typeof data.note === 'string' ? data.note.trim().slice(0, 240) : ''
        });
        offlineCoordinator.cycle?.().catch(() => {});
        remoteFleet.poke();
        return sendJSON({
          success: true,
          nickname: effectiveNick,
          defaultNickname: getDefaultDeviceNickname(),
          ...result
        });
      } catch (e) {
        return sendJSON({
          success: false,
          code: e?.code || 'AUTH_REGISTER_FAILED',
          error: e?.message || 'สมัครบัญชีไม่สำเร็จ'
        }, e?.status && e.status >= 400 ? e.status : 400);
      }
    });
    return;
  }

  if (pathname === '/api/auth/login' && req.method === 'POST') {
    let body = '';
    req.on('data', c => {
      body += c;
      if (Buffer.byteLength(body, 'utf8') > 16384) req.destroy();
    });
    req.on('end', async () => {
      try {
        const data = JSON.parse(body || '{}');
        const rawNick = typeof data.nickname === 'string' && data.nickname.trim()
          ? data.nickname.trim().slice(0, 32)
          : (typeof data.deviceName === 'string' && data.deviceName.trim() ? data.deviceName.trim().slice(0, 32) : '');
        if (rawNick) {
          const st = installer.loadSettings() || {};
          st.deviceNickname = rawNick;
          installer.saveSettings(st);
          if (discordService && typeof discordService.setDeviceNickname === 'function') {
            discordService.setDeviceNickname(rawNick);
          }
        }
        const effectiveNick = getEffectiveDeviceNickname();
        const result = await humanCheckSolver.loginUserAccount({
          username: String(data.username || '').trim(),
          password: String(data.password || ''),
          deviceName: effectiveNick
        });
        offlineCoordinator.cycle?.().catch(() => {});
        remoteFleet.poke();
        return sendJSON({
          success: true,
          nickname: effectiveNick,
          defaultNickname: getDefaultDeviceNickname(),
          ...result
        });
      } catch (e) {
        return sendJSON({
          success: false,
          code: e?.code || 'AUTH_LOGIN_FAILED',
          error: e?.message || 'เข้าสู่ระบบไม่สำเร็จ'
        }, e?.status && e.status >= 400 ? e.status : 401);
      }
    });
    return;
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    if (!TEST_INSTANCE) {
      await stopAllProfiles().catch(() => {});
    }
    const result = await humanCheckSolver.logoutUserAccount();
    return sendJSON({
      success: true,
      nickname: getEffectiveDeviceNickname(),
      defaultNickname: getDefaultDeviceNickname(),
      ...result
    });
  }

  // Multi-PC Fleet Card Dashboard & Remote Manager Relay — see remote_fleet.js
  if (await remoteFleet.handleRoute(req, res, pathname, parsedUrl, sendJSON)) return;

  // Stock Money Consignment & Merchant Cross-Machine Trade ("ฝากขายเอม") — see stock_money_client.js
  if (await stockMoneyClient.handleRoute(req, res, pathname, parsedUrl, sendJSON)) return;

  // Newรวมเงิน (Beta) — Stealth Market Consolidation Engine — see stealth_market_consolidator.js
  if (await stealthConsolidator.handleRoute(req, res, pathname, parsedUrl, sendJSON)) return;

  // Support Chat (Messenger synced by Username)
  if (pathname === '/api/support/poll' && req.method === 'GET') {
    try {
      const afterId = Math.max(0, Number.parseInt(parsedUrl.searchParams.get('afterId') || '0', 10) || 0);
      const result = await humanCheckSolver.supportRequest(`/v1/aetheria/pmheenc/machine/support/poll?afterId=${afterId}`, null);
      return sendJSON(result);
    } catch (e) {
      return sendJSON({
        success: false,
        code: e?.code || 'SUPPORT_POLL_FAILED',
        error: e?.message || 'โหลดประวัติแชทไม่สำเร็จ'
      }, e?.status && e.status >= 400 ? e.status : 500);
    }
  }

  if (pathname === '/api/support/send' && req.method === 'POST') {
    let body = '';
    let tooLarge = false;
    req.on('data', c => {
      if (tooLarge) return;
      body += c;
      if (Buffer.byteLength(body, 'utf8') > 750000) {
        tooLarge = true;
        sendJSON({ success: false, code: 'BODY_TOO_LARGE', error: 'รูปภาพหรือข้อความมีขนาดใหญ่เกินไป' }, 413);
        req.destroy();
      }
    });
    req.on('end', async () => {
      if (tooLarge) return;
      try {
        const data = JSON.parse(body || '{}');
        const result = await humanCheckSolver.supportRequest('/v1/aetheria/pmheenc/machine/support/send', {
          body: typeof data.body === 'string' ? data.body : (typeof data.text === 'string' ? data.text : ''),
          imageDataUrl: typeof data.imageDataUrl === 'string' ? data.imageDataUrl : '',
          machineName: getEffectiveDeviceNickname(),
          hwidCode: humanCheckSolver.getMachineHwidShort?.() || ''
        });
        return sendJSON(result);
      } catch (e) {
        return sendJSON({
          success: false,
          code: e?.code || 'SUPPORT_SEND_FAILED',
          error: e?.message || 'ส่งข้อความไม่สำเร็จ'
        }, e?.status && e.status >= 400 ? e.status : 400);
      }
    });
    return;
  }

  if (pathname === '/api/support/read' && req.method === 'POST') {
    let body = '';
    let tooLarge = false;
    req.on('data', c => {
      if (tooLarge) return;
      body += c;
      if (Buffer.byteLength(body, 'utf8') > 8192) {
        tooLarge = true;
        sendJSON({ success: false, code: 'BODY_TOO_LARGE', error: 'คำขอมีขนาดใหญ่เกินไป' }, 413);
        req.destroy();
      }
    });
    req.on('end', async () => {
      if (tooLarge) return;
      try {
        const data = JSON.parse(body || '{}');
        const upToId = Math.max(0, Number.parseInt(data.upToId ?? '0', 10) || 0);
        const result = await humanCheckSolver.supportRequest('/v1/aetheria/pmheenc/machine/support/read', { upToId });
        return sendJSON(result);
      } catch (e) {
        return sendJSON({
          success: false,
          code: e?.code || 'SUPPORT_READ_FAILED',
          error: e?.message || 'อัปเดตสถานะการอ่านไม่สำเร็จ'
        }, e?.status && e.status >= 400 ? e.status : 400);
      }
    });
    return;
  }

  // Realtime Broadcast Announcements (synced by Username ID) + Forced Full-Screen Game Browser Overlay
  if (pathname === '/api/announcements/poll' && req.method === 'GET') {
    try {
      const accessSt = typeof humanCheckSolver.getAccessState === 'function' ? humanCheckSolver.getAccessState() : {};
      if (accessSt.requiresLogin || !accessSt.isUserAccount || !accessSt.username) {
        syncForcedScreenAnnouncementToGameClients(null).catch(() => {});
        return sendJSON({
          success: true,
          requiresLogin: true,
          unackedAnnouncements: [],
          historyAnnouncements: [],
          forcedScreenAnnouncement: null
        });
      }
      const result = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/announcements/poll', null);
      syncForcedScreenAnnouncementToGameClients(result?.forcedScreenAnnouncement || null).catch(() => {});
      return sendJSON(result);
    } catch (e) {
      return sendJSON({
        success: false,
        code: e?.code || 'ANNOUNCEMENT_POLL_FAILED',
        error: e?.message || 'โหลดประกาศไม่สำเร็จ'
      }, e?.status && e.status >= 400 ? e.status : 500);
    }
  }

  if (pathname === '/api/announcements/ack' && req.method === 'POST') {
    let body = '';
    let tooLarge = false;
    req.on('data', c => {
      if (tooLarge) return;
      body += c;
      if (Buffer.byteLength(body, 'utf8') > 16384) {
        tooLarge = true;
        sendJSON({ success: false, code: 'BODY_TOO_LARGE', error: 'คำขอมีขนาดใหญ่เกินไป' }, 413);
        req.destroy();
      }
    });
    req.on('end', async () => {
      if (tooLarge) return;
      try {
        const data = JSON.parse(body || '{}');
        const ids = Array.isArray(data.ids) ? data.ids : (data.id ? [data.id] : []);
        const sObj = loadSettings();
        const machineName = String(sObj.machineName || os.hostname() || '').trim().slice(0, 80);
        const result = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/announcements/ack', {
          ids,
          machineName
        });
        return sendJSON(result);
      } catch (e) {
        return sendJSON({
          success: false,
          code: e?.code || 'ANNOUNCEMENT_ACK_FAILED',
          error: e?.message || 'บันทึกสถานะรับทราบไม่สำเร็จ'
        }, e?.status && e.status >= 400 ? e.status : 400);
      }
    });
    return;
  }

  // ============================================================================
  // Cloud Plan Community Sharing, Like/Dislike, Merit Pricing/Donation & Developer Messenger Chat
  // ============================================================================
  if (pathname.startsWith('/api/cloud-plans')) {
    const CLOUD_PLANS_COMMUNITY_FILE = path.join(dataDir, 'cloud_plans_community.json');
    const SOCIAL_SYNC_PREFIX = '__nc_social_sync__:';

    const loadCloudCommunityState = () => {
      try {
        if (fs.existsSync(CLOUD_PLANS_COMMUNITY_FILE)) {
          const parsed = JSON.parse(fs.readFileSync(CLOUD_PLANS_COMMUNITY_FILE, 'utf8'));
          if (parsed && typeof parsed === 'object') {
            return {
              planMeta: (parsed.planMeta && typeof parsed.planMeta === 'object') ? parsed.planMeta : {},
              votes: (parsed.votes && typeof parsed.votes === 'object') ? parsed.votes : {},
              unlocks: (parsed.unlocks && typeof parsed.unlocks === 'object') ? parsed.unlocks : {},
              donations: Array.isArray(parsed.donations) ? parsed.donations : [],
              chatMessages: Array.isArray(parsed.chatMessages) ? parsed.chatMessages : [],
              chatReadState: (parsed.chatReadState && typeof parsed.chatReadState === 'object') ? parsed.chatReadState : {},
              remoteSyncVersionByPlanId: (parsed.remoteSyncVersionByPlanId && typeof parsed.remoteSyncVersionByPlanId === 'object') ? parsed.remoteSyncVersionByPlanId : {}
            };
          }
        }
      } catch (_) {}
      return {
        planMeta: {},
        votes: {},
        unlocks: {},
        donations: [],
        chatMessages: [],
        chatReadState: {},
        remoteSyncVersionByPlanId: {}
      };
    };

    const saveCloudCommunityState = (st) => {
      try {
        writeJsonAtomic(CLOUD_PLANS_COMMUNITY_FILE, st);
      } catch (_) {}
    };

    const makeChatThreadKey = (u1, u2) => {
      const a = String(u1 || '').trim().toLowerCase();
      const b = String(u2 || '').trim().toLowerCase();
      return [a, b].sort().join('::');
    };

    const parseClassTagAndCost = (rawTag) => {
      const str = String(rawTag || '').trim();
      const m = str.match(/^(.*?)\s*\|\|COST:(\d+)\s*$/i);
      if (m) {
        return {
          cleanClassTag: String(m[1] || '').trim(),
          downloadCostMerit: Math.max(0, Math.floor(Number(m[2]) || 0))
        };
      }
      return { cleanClassTag: str, downloadCostMerit: 0 };
    };

    const buildClassTagWithCost = (cleanTag, costMerit) => {
      const base = parseClassTagAndCost(cleanTag).cleanClassTag.slice(0, 62);
      const c = Math.max(0, Math.min(100000, Math.floor(Number(costMerit) || 0)));
      return c > 0 ? `${base} ||COST:${c}` : base;
    };

    const computeUserCommunityMeritSummary = (st, usernameNorm) => {
      const uNorm = String(usernameNorm || '').trim().toLowerCase();
      let earned = 0;
      let spent = 0;
      if (uNorm && Array.isArray(st.donations)) {
        for (const d of st.donations) {
          if (!d) continue;
          const amt = Math.max(0, Number(d.amountMerit) || 0);
          if (!amt) continue;
          if (String(d.toUsernameNorm || '').toLowerCase() === uNorm && String(d.fromUsernameNorm || '').toLowerCase() !== uNorm) {
            earned += amt;
          }
          if (String(d.fromUsernameNorm || '').toLowerCase() === uNorm && String(d.toUsernameNorm || '').toLowerCase() !== uNorm) {
            spent += amt;
          }
        }
      }
      const rawBasePts = Number(humanCheckSolver.loadSettings()?.points || 0);
      const net = Math.round((earned - spent) * 100) / 100;
      return {
        earned: Math.round(earned * 100) / 100,
        spent: Math.round(spent * 100) / 100,
        net,
        basePoints: rawBasePts,
        availablePoints: Math.max(0, Math.round((rawBasePts + net) * 100) / 100)
      };
    };

    const mergeIncomingSocialPacket = (st, packet) => {
      if (!packet || typeof packet !== 'object') return false;
      let changed = false;
      if (packet.planMeta && typeof packet.planMeta === 'object') {
        for (const [pid, meta] of Object.entries(packet.planMeta)) {
          if (!pid || !meta || typeof meta !== 'object') continue;
          const cur = st.planMeta[pid];
          if (!cur || (Number(meta.updatedAt) || 0) >= (Number(cur.updatedAt) || 0)) {
            st.planMeta[pid] = {
              downloadCostMerit: Math.max(0, Math.floor(Number(meta.downloadCostMerit) || 0)),
              authorUsername: String(meta.authorUsername || cur?.authorUsername || ''),
              planName: String(meta.planName || cur?.planName || ''),
              updatedAt: Number(meta.updatedAt) || Date.now()
            };
            changed = true;
          }
        }
      }
      if (packet.votes && typeof packet.votes === 'object') {
        for (const [pid, userVotes] of Object.entries(packet.votes)) {
          if (!pid || !userVotes || typeof userVotes !== 'object') continue;
          if (!st.votes[pid]) st.votes[pid] = {};
          for (const [uNorm, vObj] of Object.entries(userVotes)) {
            const incomingVote = (typeof vObj === 'string') ? { vote: vObj, updatedAt: 1 } : vObj;
            if (!incomingVote || !incomingVote.vote) continue;
            const curVote = st.votes[pid][uNorm];
            const curObj = (typeof curVote === 'string') ? { vote: curVote, updatedAt: 0 } : curVote;
            if (!curObj || (Number(incomingVote.updatedAt) || 1) > (Number(curObj.updatedAt) || 0)) {
              st.votes[pid][uNorm] = {
                vote: incomingVote.vote === 'none' ? '' : incomingVote.vote,
                updatedAt: Number(incomingVote.updatedAt) || Date.now()
              };
              changed = true;
            }
          }
        }
      }
      if (packet.unlocks && typeof packet.unlocks === 'object') {
        for (const [pid, userUnlocks] of Object.entries(packet.unlocks)) {
          if (!pid || !userUnlocks || typeof userUnlocks !== 'object') continue;
          if (!st.unlocks[pid]) st.unlocks[pid] = {};
          for (const [uNorm, uInfo] of Object.entries(userUnlocks)) {
            if (!uInfo || st.unlocks[pid][uNorm]) continue;
            st.unlocks[pid][uNorm] = uInfo;
            changed = true;
          }
        }
      }
      if (Array.isArray(packet.donations)) {
        const seenDon = new Set(st.donations.map(d => d && d.id).filter(Boolean));
        for (const d of packet.donations) {
          if (!d || !d.id || seenDon.has(d.id)) continue;
          seenDon.add(d.id);
          st.donations.push(d);
          changed = true;
        }
        if (st.donations.length > 600) {
          st.donations.sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
          st.donations = st.donations.slice(-600);
        }
      }
      if (Array.isArray(packet.chatMessages)) {
        const seenMsg = new Set(st.chatMessages.map(m => m && m.id).filter(Boolean));
        for (const m of packet.chatMessages) {
          if (!m || !m.id || seenMsg.has(m.id)) continue;
          seenMsg.add(m.id);
          st.chatMessages.push(m);
          changed = true;
        }
        if (st.chatMessages.length > 1000) {
          st.chatMessages.sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
          st.chatMessages = st.chatMessages.slice(-1000);
        }
      }
      return changed;
    };

    const pushSocialSyncToCloudBackground = (username, usernameNorm) => {
      if (!usernameNorm) return;
      setImmediate(async () => {
        try {
          const st = loadCloudCommunityState();
          const myVotes = {};
          for (const [pid, map] of Object.entries(st.votes || {})) {
            if (map && map[usernameNorm]) {
              myVotes[pid] = { [usernameNorm]: map[usernameNorm] };
            }
          }
          const myUnlocks = {};
          for (const [pid, map] of Object.entries(st.unlocks || {})) {
            if (map && map[usernameNorm]) {
              myUnlocks[pid] = { [usernameNorm]: map[usernameNorm] };
            }
          }
          const myDonations = (st.donations || []).filter(d =>
            d && (String(d.fromUsernameNorm || '').toLowerCase() === usernameNorm || String(d.toUsernameNorm || '').toLowerCase() === usernameNorm)
          ).slice(-120);
          const myChats = (st.chatMessages || []).filter(m =>
            m && (String(m.senderUsernameNorm || '').toLowerCase() === usernameNorm || String(m.authorUsernameNorm || '').toLowerCase() === usernameNorm || String(m.peerUsernameNorm || '').toLowerCase() === usernameNorm)
          ).slice(-150).map(m => ({ ...m, imageDataUrl: m.imageDataUrl && m.imageDataUrl.length < 120000 ? m.imageDataUrl : '' }));
          const syncName = `${SOCIAL_SYNC_PREFIX}${usernameNorm}`;
          await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/cloud-plans/upload', {
            name: syncName,
            description: 'Nightcamp Community Social Sync',
            classTag: 'SYSTEM_SYNC',
            plan: {
              name: syncName,
              triggers: [],
              _socialPacket: {
                planMeta: st.planMeta || {},
                votes: myVotes,
                unlocks: myUnlocks,
                donations: myDonations,
                chatMessages: myChats,
                updatedAt: Date.now()
              }
            }
          }).catch(() => {});
        } catch (_) {}
      });
    };

    const enrichCloudPlanRowWithSocial = (rawRow, st, usernameNorm) => {
      if (!rawRow || !rawRow.planId) return null;
      const pid = String(rawRow.planId);
      const parsedTag = parseClassTagAndCost(rawRow.classTag);
      const metaCost = st.planMeta?.[pid]?.downloadCostMerit;
      const downloadCostMerit = (metaCost !== undefined && metaCost !== null)
        ? Math.max(0, Math.floor(Number(metaCost) || 0))
        : parsedTag.downloadCostMerit;

      const voteMap = (st.votes && st.votes[pid]) ? st.votes[pid] : {};
      let likesCount = 0;
      let dislikesCount = 0;
      let myVote = '';
      for (const [uNorm, vEntry] of Object.entries(voteMap)) {
        const v = (typeof vEntry === 'string') ? vEntry : (vEntry?.vote || '');
        if (v === 'like') likesCount++;
        else if (v === 'dislike') dislikesCount++;
        if (usernameNorm && uNorm.toLowerCase() === usernameNorm) {
          myVote = (v === 'like' || v === 'dislike') ? v : '';
        }
      }

      const planDonations = (st.donations || []).filter(d => d && d.planId === pid);
      const totalDonatedMerit = planDonations.reduce((sum, d) => sum + (Math.max(0, Number(d.amountMerit) || 0)), 0);
      const donationsCount = planDonations.filter(d => d.kind === 'donate').length;

      const isMine = Boolean(rawRow.isMine || (usernameNorm && String(rawRow.uploaderUsername || '').trim().toLowerCase() === usernameNorm));
      const unlockedRecord = st.unlocks?.[pid]?.[usernameNorm];
      const isUnlocked = Boolean(downloadCostMerit <= 0 || isMine || unlockedRecord);

      const authorNorm = String(rawRow.uploaderUsername || '').trim().toLowerCase();
      const threadKey = (usernameNorm && authorNorm) ? makeChatThreadKey(usernameNorm, authorNorm) : '';
      const lastReadAt = Number(st.chatReadState?.[`${threadKey}::${usernameNorm}`] || 0);
      const threadMsgs = (st.chatMessages || []).filter(m => m && (m.planId === pid || (threadKey && m.threadKey === threadKey)));
      const unreadChatCount = threadMsgs.filter(m =>
        String(m.senderUsernameNorm || '').toLowerCase() !== usernameNorm &&
        (Number(m.createdAt) || 0) > lastReadAt
      ).length;

      return {
        ...rawRow,
        isMine,
        classTag: parsedTag.cleanClassTag,
        downloadCostMerit,
        isUnlocked,
        likesCount,
        dislikesCount,
        myVote,
        totalDonatedMerit: Math.round(totalDonatedMerit * 100) / 100,
        donationsCount,
        chatCount: threadMsgs.length,
        unreadChatCount
      };
    };

    const accessSt = typeof humanCheckSolver.getAccessState === 'function' ? humanCheckSolver.getAccessState() : {};
    if (accessSt.requiresLogin || !accessSt.isUserAccount || !accessSt.username) {
      return sendJSON({
        success: false,
        code: 'LOGIN_REQUIRED',
        error: 'กรุณาเข้าสู่ระบบบัญชีผู้ใช้ (Username) ก่อนใช้งานคลังแผน Cloud'
      }, 401);
    }
    const currentUsername = String(accessSt.username || '').trim();
    const currentUsernameNorm = currentUsername.toLowerCase();

    // 1. GET /api/cloud-plans
    if (pathname === '/api/cloud-plans' && req.method === 'GET') {
      try {
        const result = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/cloud-plans', null);
        const st = loadCloudCommunityState();
        const rawPlans = Array.isArray(result?.plans) ? result.plans : [];
        const visibleRows = [];
        const syncRowsToPull = [];

        for (const r of rawPlans) {
          if (!r || !r.planId) continue;
          const pName = String(r.name || '').trim();
          if (pName.startsWith(SOCIAL_SYNC_PREFIX) || r.classTag === 'SYSTEM_SYNC') {
            const knownTs = Number(st.remoteSyncVersionByPlanId?.[r.planId] || 0);
            if ((Number(r.updatedAt) || 0) > knownTs) {
              syncRowsToPull.push(r);
            }
          } else {
            visibleRows.push(r);
          }
        }

        // Pull up to 20 updated peer social sync packets in parallel so all users' likes/donations appear on first load
        await Promise.all(syncRowsToPull.slice(0, 20).map(async (sr) => {
          try {
            const dl = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/cloud-plans/download', { planId: sr.planId });
            const pkt = dl?.cloudPlan?.plan?._socialPacket;
            if (pkt) {
              mergeIncomingSocialPacket(st, pkt);
            }
            st.remoteSyncVersionByPlanId[sr.planId] = Number(sr.updatedAt) || Date.now();
          } catch (_) {}
        }));
        if (syncRowsToPull.length > 0) {
          saveCloudCommunityState(st);
        }

        const enrichedPlans = visibleRows
          .map(r => enrichCloudPlanRowWithSocial(r, st, currentUsernameNorm))
          .filter(Boolean);

        return sendJSON({
          success: true,
          username: currentUsername,
          communityMerit: computeUserCommunityMeritSummary(st, currentUsernameNorm),
          plans: enrichedPlans
        });
      } catch (e) {
        return sendJSON({
          success: false,
          code: e?.code || 'CLOUD_PLANS_FETCH_FAILED',
          error: e?.message || 'โหลดรายการแผนจาก Cloud ไม่สำเร็จ'
        }, e?.status && e.status >= 400 ? e.status : 500);
      }
    }

    // 2. GET /api/cloud-plans/chat/poll (Messenger threads & unread counts for bottom-right Chat Heads)
    if (pathname === '/api/cloud-plans/chat/poll' && req.method === 'GET') {
      const st = loadCloudCommunityState();
      const targetUserParam = String(parsedUrl.query?.peer || '').trim().toLowerCase();
      const threadsByKey = new Map();

      for (const m of (st.chatMessages || [])) {
        if (!m || !m.threadKey) continue;
        const aNorm = String(m.authorUsernameNorm || '').toLowerCase();
        const pNorm = String(m.peerUsernameNorm || '').toLowerCase();
        const sNorm = String(m.senderUsernameNorm || '').toLowerCase();
        if (aNorm !== currentUsernameNorm && pNorm !== currentUsernameNorm && sNorm !== currentUsernameNorm) continue;

        const otherUsername = (sNorm === currentUsernameNorm)
          ? (aNorm === currentUsernameNorm ? (m.peerUsername || m.authorUsername) : (m.authorUsername || m.peerUsername))
          : (m.senderUsername || m.authorUsername || m.peerUsername);
        const otherNorm = String(otherUsername || '').trim().toLowerCase() || (aNorm === currentUsernameNorm ? pNorm : aNorm);
        if (!otherNorm) continue;

        const tKey = makeChatThreadKey(currentUsernameNorm, otherNorm);
        let thr = threadsByKey.get(tKey);
        const lastReadAt = Number(st.chatReadState?.[`${tKey}::${currentUsernameNorm}`] || 0);
        if (!thr) {
          thr = {
            threadKey: tKey,
            peerUsername: otherUsername || otherNorm,
            peerUsernameNorm: otherNorm,
            planId: m.planId || '',
            planName: m.planName || '',
            lastMessage: '',
            lastSender: '',
            lastMessageAt: 0,
            unreadCount: 0,
            messages: []
          };
          threadsByKey.set(tKey, thr);
        }
        if (m.planId && !thr.planId) thr.planId = m.planId;
        if (m.planName) thr.planName = m.planName;
        thr.messages.push(m);
        const msgTs = Number(m.createdAt) || 0;
        if (msgTs >= thr.lastMessageAt) {
          thr.lastMessageAt = msgTs;
          thr.lastMessage = m.body || (m.imageDataUrl ? '[ส่งรูปภาพ]' : (m.donatedMerit ? `🙏 บริจาค +${m.donatedMerit} ส่วนบุญ` : ''));
          thr.lastSender = m.senderUsername || '';
        }
        if (sNorm !== currentUsernameNorm && msgTs > lastReadAt) {
          thr.unreadCount++;
        }
      }

      const threads = Array.from(threadsByKey.values()).sort((a, b) => (b.lastMessageAt || 0) - (a.lastMessageAt || 0));
      for (const t of threads) {
        t.messages.sort((a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0));
      }
      const totalUnread = threads.reduce((sum, t) => sum + (t.unreadCount || 0), 0);
      const activeThread = targetUserParam
        ? (threadsByKey.get(makeChatThreadKey(currentUsernameNorm, targetUserParam)) || null)
        : null;

      return sendJSON({
        success: true,
        username: currentUsername,
        totalUnread,
        threads,
        activeThread,
        communityMerit: computeUserCommunityMeritSummary(st, currentUsernameNorm)
      });
    }

    // 3. POST routes under /api/cloud-plans/*
    if (req.method === 'POST') {
      let body = '';
      let tooLarge = false;
      req.on('data', c => {
        if (tooLarge) return;
        body += c;
        if (Buffer.byteLength(body, 'utf8') > 786432) {
          tooLarge = true;
          sendJSON({ success: false, code: 'BODY_TOO_LARGE', error: 'ข้อมูลมีขนาดใหญ่เกินไป' }, 413);
          req.destroy();
        }
      });
      req.on('end', async () => {
        if (tooLarge) return;
        try {
          const data = JSON.parse(body || '{}');
          const st = loadCloudCommunityState();

          // 3A. POST /api/cloud-plans/vote (Like ❤️ / Dislike 👎)
          if (pathname === '/api/cloud-plans/vote') {
            const planId = String(data.planId || '').trim();
            const rawVote = String(data.vote || '').trim().toLowerCase();
            if (!planId) return sendJSON({ success: false, error: 'ไม่พบรหัสแผน (planId)' }, 400);
            if (!['like', 'dislike', 'none', ''].includes(rawVote)) {
              return sendJSON({ success: false, error: 'ประเภทการโหวตไม่ถูกต้อง' }, 400);
            }
            if (!st.votes[planId]) st.votes[planId] = {};
            const curEntry = st.votes[planId][currentUsernameNorm];
            const curVote = (typeof curEntry === 'string') ? curEntry : (curEntry?.vote || '');
            const nextVote = (rawVote === 'none' || rawVote === '' || curVote === rawVote) ? '' : rawVote;
            st.votes[planId][currentUsernameNorm] = {
              vote: nextVote,
              updatedAt: Date.now()
            };
            saveCloudCommunityState(st);
            pushSocialSyncToCloudBackground(currentUsername, currentUsernameNorm);

            let likesCount = 0;
            let dislikesCount = 0;
            for (const vEntry of Object.values(st.votes[planId])) {
              const v = (typeof vEntry === 'string') ? vEntry : (vEntry?.vote || '');
              if (v === 'like') likesCount++;
              else if (v === 'dislike') dislikesCount++;
            }
            return sendJSON({
              success: true,
              planId,
              myVote: nextVote,
              likesCount,
              dislikesCount
            });
          }

          // 3B. POST /api/cloud-plans/donate (🙏 บริจาคส่วนบุญให้ผู้พัฒนาแผน)
          if (pathname === '/api/cloud-plans/donate') {
            const planId = String(data.planId || '').trim();
            const planName = String(data.planName || 'แผน Cloud').trim().slice(0, 140);
            const authorUsername = String(data.authorUsername || '').trim();
            const authorNorm = authorUsername.toLowerCase();
            const amountMerit = Math.floor(Number(data.amountMerit) || 0);
            const message = String(data.message || '').trim().slice(0, 300);

            if (!authorUsername) {
              return sendJSON({ success: false, error: 'ไม่พบชื่อผู้พัฒนาแผนที่จะรับบริจาค' }, 400);
            }
            if (authorNorm === currentUsernameNorm) {
              return sendJSON({ success: false, error: 'ไม่สามารถบริจาคส่วนบุญให้แผนของตัวเองได้ครับ' }, 400);
            }
            if (!Number.isFinite(amountMerit) || amountMerit < 1 || amountMerit > 100000) {
              return sendJSON({ success: false, error: 'กรุณาระบุจำนวนส่วนบุญที่ต้องการบริจาคตั้งแต่ 1 ขึ้นไป' }, 400);
            }
            const meritSum = computeUserCommunityMeritSummary(st, currentUsernameNorm);
            if (meritSum.availablePoints < amountMerit) {
              return sendJSON({
                success: false,
                code: 'INSUFFICIENT_MERIT',
                error: `ส่วนบุญของคุณไม่เพียงพอ (มีอยู่ ${meritSum.availablePoints.toLocaleString()} ส่วนบุญ · ต้องการ ${amountMerit.toLocaleString()} ส่วนบุญ)`
              }, 400);
            }

            const nowMs = Date.now();
            const donationObj = {
              id: 'don_' + nowMs + '_' + Math.random().toString(36).slice(2, 8),
              planId,
              planName,
              fromUsername: currentUsername,
              fromUsernameNorm: currentUsernameNorm,
              toUsername: authorUsername,
              toUsernameNorm: authorNorm,
              amountMerit,
              kind: 'donate',
              message,
              createdAt: nowMs
            };
            st.donations.push(donationObj);

            // Also drop a celebration message in the Messenger chat thread with the plan developer!
            const threadKey = makeChatThreadKey(currentUsernameNorm, authorNorm);
            const chatMsg = {
              id: 'cmsg_' + nowMs + '_' + Math.random().toString(36).slice(2, 8),
              threadKey,
              planId,
              planName,
              authorUsername,
              authorUsernameNorm: authorNorm,
              peerUsername: currentUsername,
              peerUsernameNorm: currentUsernameNorm,
              senderUsername: currentUsername,
              senderUsernameNorm: currentUsernameNorm,
              body: `🙏 บริจาค +${amountMerit.toLocaleString()} ส่วนบุญ ให้แผน "${planName}"${message ? `\n💬 "${message}"` : ''}`,
              imageDataUrl: '',
              donatedMerit: amountMerit,
              createdAt: nowMs
            };
            st.chatMessages.push(chatMsg);
            st.chatReadState[`${threadKey}::${currentUsernameNorm}`] = nowMs;

            saveCloudCommunityState(st);
            pushSocialSyncToCloudBackground(currentUsername, currentUsernameNorm);

            const planDonations = st.donations.filter(d => d && d.planId === planId);
            const totalDonatedMerit = planDonations.reduce((sum, d) => sum + (Math.max(0, Number(d.amountMerit) || 0)), 0);
            return sendJSON({
              success: true,
              planId,
              authorUsername,
              amountMerit,
              totalDonatedMerit,
              donationsCount: planDonations.filter(d => d.kind === 'donate').length,
              communityMerit: computeUserCommunityMeritSummary(st, currentUsernameNorm),
              donation: donationObj
            });
          }

          // 3C. POST /api/cloud-plans/chat/send (Send message to Plan Developer or reply to user)
          if (pathname === '/api/cloud-plans/chat/send') {
            const targetUsername = String(data.targetUsername || data.authorUsername || '').trim();
            const targetNorm = targetUsername.toLowerCase();
            const planId = String(data.planId || '').trim();
            const planName = String(data.planName || '').trim().slice(0, 140);
            const msgBody = String(data.body || '').trim().slice(0, 1500);
            const imageDataUrl = String(data.imageDataUrl || '').trim();

            if (!targetNorm) {
              return sendJSON({ success: false, error: 'กรุณาระบุชื่อผู้พัฒนาแผนหรือคู่สนทนา' }, 400);
            }
            if (!msgBody && !imageDataUrl) {
              return sendJSON({ success: false, error: 'กรุณาพิมพ์ข้อความหรือแนบรูปภาพ' }, 400);
            }
            if (imageDataUrl && (!imageDataUrl.startsWith('data:image/') || imageDataUrl.length > 600000)) {
              return sendJSON({ success: false, error: 'รูปภาพไม่ถูกต้องหรือมีขนาดใหญ่เกินไป' }, 400);
            }

            const nowMs = Date.now();
            const threadKey = makeChatThreadKey(currentUsernameNorm, targetNorm);
            const newMsg = {
              id: 'cmsg_' + nowMs + '_' + Math.random().toString(36).slice(2, 8),
              threadKey,
              planId,
              planName,
              authorUsername: targetUsername,
              authorUsernameNorm: targetNorm,
              peerUsername: currentUsername,
              peerUsernameNorm: currentUsernameNorm,
              senderUsername: currentUsername,
              senderUsernameNorm: currentUsernameNorm,
              body: msgBody,
              imageDataUrl,
              donatedMerit: 0,
              createdAt: nowMs
            };
            st.chatMessages.push(newMsg);
            st.chatReadState[`${threadKey}::${currentUsernameNorm}`] = nowMs;
            saveCloudCommunityState(st);
            pushSocialSyncToCloudBackground(currentUsername, currentUsernameNorm);

            return sendJSON({
              success: true,
              message: newMsg,
              threadKey
            });
          }

          // 3D. POST /api/cloud-plans/chat/read
          if (pathname === '/api/cloud-plans/chat/read') {
            const peerUsername = String(data.peerUsername || '').trim().toLowerCase();
            const threadKey = String(data.threadKey || (peerUsername ? makeChatThreadKey(currentUsernameNorm, peerUsername) : '')).trim();
            if (threadKey) {
              st.chatReadState[`${threadKey}::${currentUsernameNorm}`] = Date.now();
              saveCloudCommunityState(st);
            }
            return sendJSON({ success: true, threadKey });
          }

          // 3E. POST /api/cloud-plans/upload
          if (pathname === '/api/cloud-plans/upload') {
            const costMerit = Math.max(0, Math.min(100000, Math.floor(Number(data.downloadCostMerit ?? data.plan?.cloudDownloadCostMerit ?? 0) || 0)));
            const encodedClassTag = buildClassTagWithCost(data.classTag || '', costMerit);
            const planToUpload = (data.plan && typeof data.plan === 'object')
              ? { ...data.plan, cloudDownloadCostMerit: costMerit }
              : data.plan;

            const result = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/cloud-plans/upload', {
              ...data,
              classTag: encodedClassTag,
              plan: planToUpload
            });
            if (result?.success && result?.plan?.planId) {
              const pid = String(result.plan.planId);
              st.planMeta[pid] = {
                downloadCostMerit: costMerit,
                authorUsername: currentUsername,
                planName: String(result.plan.name || data.name || ''),
                updatedAt: Date.now()
              };
              saveCloudCommunityState(st);
              pushSocialSyncToCloudBackground(currentUsername, currentUsernameNorm);
              result.plan = enrichCloudPlanRowWithSocial(result.plan, st, currentUsernameNorm);
            }
            return sendJSON(result);
          }

          // 3F. POST /api/cloud-plans/download (Checks optional Merit Cost & unlocks plan)
          if (pathname === '/api/cloud-plans/download') {
            const planId = String(data.planId || '').trim();
            const result = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/cloud-plans/download', { planId });
            if (!result?.success || !result?.cloudPlan) {
              return sendJSON(result);
            }
            const cp = result.cloudPlan;
            const parsedTag = parseClassTagAndCost(cp.classTag);
            const rawPlanCost = Number(cp.plan?.cloudDownloadCostMerit);
            const metaCost = st.planMeta?.[planId]?.downloadCostMerit;
            const downloadCostMerit = Number.isFinite(rawPlanCost) && rawPlanCost >= 0
              ? Math.floor(rawPlanCost)
              : ((metaCost !== undefined && metaCost !== null) ? Math.max(0, Math.floor(Number(metaCost) || 0)) : parsedTag.downloadCostMerit);

            const authorUsername = String(cp.uploaderUsername || '').trim();
            const authorNorm = authorUsername.toLowerCase();
            const isMine = Boolean(cp.isMine || (authorNorm && authorNorm === currentUsernameNorm));
            const alreadyUnlocked = Boolean(downloadCostMerit <= 0 || isMine || st.unlocks?.[planId]?.[currentUsernameNorm]);

            if (!alreadyUnlocked && downloadCostMerit > 0) {
              if (data.confirmMeritPay !== true) {
                return sendJSON({
                  success: false,
                  code: 'MERIT_PAYMENT_REQUIRED',
                  planId,
                  planName: cp.name,
                  uploaderUsername: authorUsername,
                  downloadCostMerit,
                  error: `แผน "${cp.name}" กำหนดใช้ ${downloadCostMerit.toLocaleString()} ส่วนบุญในการดาวน์โหลด (มอบให้ผู้สร้าง @${authorUsername})`
                }, 402);
              }
              const meritSum = computeUserCommunityMeritSummary(st, currentUsernameNorm);
              if (meritSum.availablePoints < downloadCostMerit) {
                return sendJSON({
                  success: false,
                  code: 'INSUFFICIENT_MERIT',
                  error: `ส่วนบุญของคุณไม่เพียงพอสำหรับดาวน์โหลดแผนนี้ (มีอยู่ ${meritSum.availablePoints.toLocaleString()} ส่วนบุญ · ต้องใช้ ${downloadCostMerit.toLocaleString()} ส่วนบุญ)`
                }, 400);
              }
              const nowMs = Date.now();
              if (!st.unlocks[planId]) st.unlocks[planId] = {};
              st.unlocks[planId][currentUsernameNorm] = {
                unlockedAt: nowMs,
                paidMerit: downloadCostMerit,
                toUsername: authorUsername
              };
              st.donations.push({
                id: 'unl_' + nowMs + '_' + Math.random().toString(36).slice(2, 8),
                planId,
                planName: cp.name,
                fromUsername: currentUsername,
                fromUsernameNorm: currentUsernameNorm,
                toUsername: authorUsername,
                toUsernameNorm: authorNorm,
                amountMerit: downloadCostMerit,
                kind: 'unlock',
                message: `ปลดล็อกและดาวน์โหลดแผน "${cp.name}"`,
                createdAt: nowMs
              });
              const threadKey = makeChatThreadKey(currentUsernameNorm, authorNorm);
              st.chatMessages.push({
                id: 'cmsg_' + nowMs + '_' + Math.random().toString(36).slice(2, 8),
                threadKey,
                planId,
                planName: cp.name,
                authorUsername,
                authorUsernameNorm: authorNorm,
                peerUsername: currentUsername,
                peerUsernameNorm: currentUsernameNorm,
                senderUsername: currentUsername,
                senderUsernameNorm: currentUsernameNorm,
                body: `📥 ดาวน์โหลดแผน "${cp.name}" (สนับสนุน +${downloadCostMerit.toLocaleString()} ส่วนบุญ ให้ผู้สร้างแผน)`,
                imageDataUrl: '',
                donatedMerit: downloadCostMerit,
                createdAt: nowMs
              });
              saveCloudCommunityState(st);
              pushSocialSyncToCloudBackground(currentUsername, currentUsernameNorm);
            }

            result.cloudPlan = enrichCloudPlanRowWithSocial(cp, st, currentUsernameNorm);
            result.communityMerit = computeUserCommunityMeritSummary(st, currentUsernameNorm);
            return sendJSON(result);
          }

          // 3G. POST /api/cloud-plans/delete
          if (pathname === '/api/cloud-plans/delete') {
            const delPlanId = String(data.planId || '').trim();
            const result = await humanCheckSolver.announcementRequest('/v1/aetheria/pmheenc/machine/cloud-plans/delete', data);
            if (result?.success && delPlanId) {
              if (st.planMeta && st.planMeta[delPlanId]) delete st.planMeta[delPlanId];
              if (st.votes && st.votes[delPlanId]) delete st.votes[delPlanId];
              if (st.unlocks && st.unlocks[delPlanId]) delete st.unlocks[delPlanId];
              saveCloudCommunityState(st);
              pushSocialSyncToCloudBackground(currentUsername, currentUsernameNorm);
            }
            return sendJSON(result);
          }

          return sendJSON({ success: false, error: 'ไม่พบคำสั่ง Cloud Plan ที่ระบุ' }, 404);
        } catch (e) {
          return sendJSON({
            success: false,
            code: e?.code || 'CLOUD_PLANS_ACTION_FAILED',
            error: e?.message || 'ดำเนินการกับคลังแผน Cloud ไม่สำเร็จ'
          }, e?.status && e.status >= 400 ? e.status : 400);
        }
      });
      return;
    }
  }

  // Gatekeeper: Block game launch & bot control routes if machine access is pending/revoked or logged out
  const currentAccessStateObj = typeof humanCheckSolver.getAccessState === 'function' ? humanCheckSolver.getAccessState() : {};
  const currentMachineAccessStatus = currentAccessStateObj.accessStatus || 'approved';
  const requiresLogin = Boolean(currentAccessStateObj.requiresLogin || !currentAccessStateObj.isUserAccount || !currentAccessStateObj.username);
  if (requiresLogin || currentMachineAccessStatus !== 'approved') {
    const isBlockedActionRoute = (
      (req.method === 'POST' && pathname === '/api/launch-all') ||
      (req.method === 'POST' && /^\/api\/profiles\/[^/]+\/launch$/.test(pathname)) ||
      (req.method === 'POST' && pathname === '/api/bot-control/start-all') ||
      (req.method === 'POST' && pathname === '/api/consolidation/start') ||
      (req.method === 'POST' && pathname === '/api/fleet-zeny/start') ||
      (req.method === 'POST' && pathname === '/api/fleet-zeny/run-ring')
    );
    if (isBlockedActionRoute) {
      return sendJSON({
        success: false,
        code: requiresLogin ? 'AUTH_LOGIN_REQUIRED' : (currentMachineAccessStatus === 'revoked' ? 'ACCESS_REVOKED' : 'ACCESS_PENDING'),
        accessStatus: currentMachineAccessStatus,
        requiresLogin,
        machineHwidShort: humanCheckSolver.getMachineHwidShort?.() || '',
        error: requiresLogin
          ? 'กรุณาเข้าสู่ระบบบัญชีผู้ใช้งาน (Username / Password) ก่อนเปิดบอท'
          : (currentMachineAccessStatus === 'revoked'
            ? 'สิทธิ์การใช้งานของบัญชี/เครื่องนี้ถูกระงับโดยผู้ดูแลระบบ กรุณาติดต่อแอดมิน'
            : 'บัญชีนี้ยังไม่ได้รับอนุมัติสิทธิ์เข้าใช้งาน กรุณารอแอดมินอนุมัติหรือเข้าสู่ระบบด้วย ID ที่อนุมัติแล้ว')
      }, 403);
    }
  }

  // Multi-PC Cross-Machine Zeny Consolidation — see fleet_zeny_consolidation.js
  if (await fleetZenyService.handleRoute(req, res, pathname, parsedUrl, sendJSON)) return;

  // Plan Script live status / on-off switch per client — see plan_sync.js
  if (await planSync.handleRoute(req, res, pathname, sendJSON)) return;

  // Copy bot settings to other clients (no ID/password/character) — see config_copy_api.js
  if (await handleConfigCopyRoute(req, res, pathname, { loadProfiles, saveProfiles, evalProfilePort, sendJSON })) return;

  // Manager self-update (manager/ folder) — see manager_self_update.js
  if (await managerUpdater.handleRoute(req, res, pathname, sendJSON)) return;

  // Auto-reload game clients when bot.js changes on GitHub — see bot_auto_update.js
  if (await botAutoUpdater.handleRoute(req, res, pathname, sendJSON)) return;

  // Bag (inventory) & market endpoints — see inventory_market_api.js
  if (await handleInventoryMarketRoute(req, res, pathname, { loadProfiles, evalProfilePort, sendJSON })) return;

  // Party system — see party_api.js
  if (await partyService.handleRoute(req, res, pathname, sendJSON)) return;
  // Auto Premium — see premium_api.js
  if (await premiumService.handleRoute(req, res, pathname, sendJSON)) return;
  // Guild Manager & Auto Daily Donation — see guild_api.js
  if (await guildService.handleRoute(req, res, pathname, sendJSON)) return;
  // Card Market Price & Farm Map Switcher — see card_market_api.js
  if (await cardMarketService.handleRoute(req, res, pathname, sendJSON)) return;
  // Centralized Market Misprice Sniper & Auto-Flip — see market_sniper_api.js
  if (await marketSniperService.handleRoute(req, res, pathname, sendJSON)) return;
  // Endless Tower 100-Floor Carry System — see tower_carry.js
  if (await towerCarryService.handleRoute(req, res, pathname, sendJSON)) return;

  // Discord Bot & Webhook Settings & Controls
  if (pathname === "/api/discord/settings") {
    if (req.method === "GET") {
      return sendJSON({ success: true, settings: discordService.loadSettings() });
    }
    if (req.method === "POST") {
      let body = "";
      req.on("data", c => body += c);
      req.on("end", () => {
        try {
          const data = JSON.parse(body || "{}");
          const ok = discordService.saveSettings(data);
          sendJSON({ success: ok, settings: discordService.loadSettings() });
        } catch (e) {
          sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }
  }

  if (pathname === "/api/discord/test" && req.method === "POST") {
    const testResult = await discordService.testNotification();
    return sendJSON(testResult || { success: true });
  }

  if (pathname === "/api/discord/test-town" && req.method === "POST") {
    let body = "";
    req.on("data", c => body += c);
    req.on("end", async () => {
      try {
        const data = JSON.parse(body || "{}");
        const testResult = await discordService.testTownNotification(data.webhookUrl);
        sendJSON(testResult || { success: true });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  if (pathname === "/api/discord/test-topup" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
    });
    req.on("end", async () => {
      try {
        const data = JSON.parse(body || "{}");
        const testResult = await discordService.testTopupNotification(data.webhookUrl, data);
        sendJSON(testResult || { success: true });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // GET /api/captcha-stats
  if (req.method === "GET" && pathname === "/api/captcha-stats") {
    const stats = getCaptchaStats();
    const profiles = loadProfiles() || [];
    const profileMap = {};
    for (const p of profiles) {
      if (p && p.id) {
        profileMap[p.id] = {
          id: p.id,
          name: p.name || p.id,
          characterName: p.characterName || ""
        };
      }
    }
    const todayKey = getThaiDateKey();
    const todayTotal = (stats.daily && stats.daily[todayKey]) ? (stats.daily[todayKey].total || 0) : 0;
    return sendJSON({
      success: true,
      totalSolved: stats.totalSolved || 0,
      todaySolved: todayTotal,
      todayDate: todayKey,
      lastSolvedAt: stats.lastSolvedAt,
      daily: stats.daily || {},
      profiles: profileMap
    });
  }

  // Answer human check from Manager UI or remote link
  if (pathname === "/api/human-check/answer" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
        body += c;
        if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
      });
    req.on("end", async () => {
      try {
        const { profileId, pick } = JSON.parse(body || "{}");
        const res = await discordService.answerCheckInGame(profileId, pick);
        sendJSON(res);
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // Human Check Auto-Answer & Point System Endpoints
  if (pathname === "/api/human-check/settings") {
    if (req.method === "GET") {
      const s = await humanCheckSolver.refreshBalance();
      return sendJSON({ success: true, settings: humanCheckSolver.publicSettings(s), isDev: false });
    }
    if (req.method === "POST") {
      let body = "";
      req.on("data", c => {
        body += c;
        if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
      });
      req.on("end", async () => {
        try {
          const data = JSON.parse(body || "{}");
          const creditOverride = ['points', 'balance', 'pointsPerBaht', 'sig', 'claimedVouchers'].some(key => Object.prototype.hasOwnProperty.call(data, key)) || data.pointSystemEnabled === false;
          if (creditOverride) humanCheckSolver.reportSecurityEvent('local_credit_override', { profileId: data.profileId }).catch(() => {});
          const updated = humanCheckSolver.saveSettings(data);
          // Sync to Discord settings as well if autoAnswer changed
          if (data.autoAnswer !== undefined || data.answerDelayMs !== undefined) {
            const dCfg = discordService.loadSettings();
            discordService.saveSettings({
              ...dCfg,
              autoAnswer: updated.autoAnswer,
              answerDelayMs: updated.answerDelayMs
            });
          }
          // Sync autoHumanCheckEnabled & Captcha Policy into all running game clients
          const clientPolicyCode = buildClientCaptchaPolicyInstallSnippet(updated);
          const profiles = loadProfiles();
          for (const p of profiles) {
            if (p.debugPort) {
              evalProfilePort(p.debugPort, clientPolicyCode).catch(() => {});
            }
          }
          const publicUpdated = humanCheckSolver.publicSettings(updated);
          sendJSON({ success: true, settings: publicUpdated });
        } catch (e) {
          sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }
  }

  // Quick toggle for Auto-Answer (from Manager toolbar or UI button)
  if (pathname === "/api/human-check/toggle" && req.method === "POST") {
    try {
      const current = humanCheckSolver.loadSettings();
      const newAutoAnswer = !current.autoAnswer;
      const updated = humanCheckSolver.saveSettings({ ...current, autoAnswer: newAutoAnswer });
      // Keep discord settings in sync
      const dCfg = discordService.loadSettings();
      discordService.saveSettings({ ...dCfg, autoAnswer: newAutoAnswer });
      // Sync into all running clients
      const clientPolicyCode = buildClientCaptchaPolicyInstallSnippet(updated);
      const profiles = loadProfiles();
      for (const p of profiles) {
        if (p.debugPort) {
          evalProfilePort(p.debugPort, clientPolicyCode).catch(() => {});
        }
      }
      return sendJSON({ success: true, autoAnswer: newAutoAnswer, settings: humanCheckSolver.publicSettings(updated) });
    } catch (e) {
      return sendJSON({ success: false, error: e.message }, 500);
    }
  }

  // POST /api/human-check/simulate-board
  if (pathname === "/api/human-check/simulate-board" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 65536) req.destroy();
    });
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        let catalogSeed = null;
        try {
          catalogSeed = JSON.parse(fs.readFileSync(path.join(__dirname, "human_check_catalog_seed.json"), "utf8"));
        } catch (_) {}
        const prompt = payload.prompt || "เลือก Red Potion";
        const resolved = imageBoardSolver.resolveTargetItem(prompt, catalogSeed);
        return sendJSON({
          success: true,
          prompt,
          resolvedTarget: resolved,
          solverReady: true,
          boardWidth: 480,
          boardHeight: 330
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 500);
      }
    });
    return;
  }

  // Retired compatibility endpoint: never grants credits.
  if (pathname === "/api/human-check/add-points" && req.method === "POST") {
    humanCheckSolver.reportSecurityEvent("local_credit_override").catch(() => {});
    return sendJSON({ success: false, error: "ปิดการเติม Point ทดสอบ กรุณาเติมผ่านซองของขวัญ" }, 403);
  }

  // TrueMoney Gift Voucher Top-up (ซองของขวัญ / อั่งเปา TrueMoney Wallet)
  if (pathname === "/api/human-check/topup-voucher" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
        body += c;
        if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
      });
    req.on("end", async () => {
      try {
        const { voucherUrl } = JSON.parse(body || "{}");
        const beforeSettings = humanCheckSolver.loadSettings();
        const result = await humanCheckSolver.redeemTrueMoneyVoucher(voucherUrl);
        if (result && result.success && discordService && typeof discordService.notifyMeritTopup === "function") {
          const afterSettings = humanCheckSolver.loadSettings();
          const pointsAdded = Number(result.pointsAdded ?? result.amount ?? 0);
          const amountBaht = Number(result.amount ?? pointsAdded ?? 0);
          const netPoints = Number.isFinite(Number(afterSettings?.points))
            ? Number(afterSettings.points)
            : (Number.isFinite(Number(result.totalPoints))
                ? Number(result.totalPoints)
                : (Number.isSafeInteger(result.balanceUnits) ? result.balanceUnits / 100 : pointsAdded));
          const previousPoints = Number((netPoints - pointsAdded).toFixed(2));
          discordService.notifyMeritTopup({
            amount: amountBaht,
            pointsAdded,
            previousPoints,
            totalPoints: netPoints,
            balanceUnits: afterSettings?.balanceUnits ?? result.balanceUnits,
            accountId: afterSettings?.accountId || beforeSettings?.accountId || "",
            machineHwid: afterSettings?.machineHwid || beforeSettings?.machineHwid || ""
          }).catch(err => {
            console.warn("[Discord] Merit top-up notification failed:", err?.message || err);
          });
        }
        sendJSON(result, result.success ? 200 : 400);
      } catch (e) {
        sendJSON({ success: false, message: "เกิดข้อผิดพลาดในการประมวลผล: " + e.message }, 500);
      }
    });
    return;
  }

  // PromptPay QR Code Top-up (สแกนพร้อมเพย์กสิกรไทย ยืนยันยอดสตางค์อัตโนมัติ ฟรีค่าธรรมเนียม 0%)
  if (pathname === "/api/human-check/promptpay-order" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
    });
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const beforeSettings = humanCheckSolver.loadSettings();
        const result = await humanCheckSolver.serviceRequest("/v1/aetheria/pmheenc/machine/promptpay-order", payload);
        if (result && result.success && result.order && result.order.state === "paid") {
          try {
            const snapUnits = Number.isSafeInteger(result.balanceUnits)
              ? result.balanceUnits
              : (Number.isSafeInteger(result.order.balanceUnits) ? result.order.balanceUnits : null);
            const snapRev = Number.isSafeInteger(result.walletRevision)
              ? result.walletRevision
              : (Number.isSafeInteger(result.order.walletRevision) ? result.order.walletRevision : null);
            if (Number.isSafeInteger(snapUnits)) {
              humanCheckSolver.applyOfflineWalletSnapshot?.({
                ...result,
                unitScale: 100,
                balanceUnits: snapUnits,
                ...(Number.isSafeInteger(snapRev) ? { walletRevision: snapRev } : {})
              });
            }
            if (offlineCoordinator && offlineCoordinator.wallet && typeof offlineCoordinator.wallet.forceRefresh === "function") {
              await offlineCoordinator.wallet.forceRefresh().catch(() => {});
            }
            await humanCheckSolver.refreshBalance().catch(() => {});
          } catch (_) {}
          const afterSettings = humanCheckSolver.loadSettings();
          const serverUnits = Number.isSafeInteger(result.balanceUnits)
            ? result.balanceUnits
            : (Number.isSafeInteger(result.order?.balanceUnits) ? result.order.balanceUnits : null);
          const effectiveUnits = Number.isSafeInteger(serverUnits)
            ? serverUnits
            : (Number.isSafeInteger(afterSettings?.balanceUnits) ? afterSettings.balanceUnits : null);
          if (Number.isSafeInteger(effectiveUnits)) {
            result.balanceUnits = effectiveUnits;
            result.totalPoints = Number((effectiveUnits / 100).toFixed(2));
            if (result.order) {
              result.order.balanceUnits = effectiveUnits;
              result.order.totalPoints = result.totalPoints;
            }
          }
          const orderId = String(result.order.orderId || "");
          const notifiedFile = path.join(__dirname, "data", "notified_promptpay_orders.json");
          if (!global.__pmNotifiedPromptPayOrders) {
            global.__pmNotifiedPromptPayOrders = new Set();
            try {
              if (fs.existsSync(notifiedFile)) {
                const savedIds = JSON.parse(fs.readFileSync(notifiedFile, "utf8"));
                if (Array.isArray(savedIds)) savedIds.forEach(id => global.__pmNotifiedPromptPayOrders.add(String(id)));
              }
            } catch (_) {}
          }
          const paidAtMs = Number(result.order.paidAt || 0);
          const isRecentPaid = !paidAtMs || (Date.now() - paidAtMs < 15 * 60 * 1000);
          if (orderId && isRecentPaid && !result.order.discordNotified && !global.__pmNotifiedPromptPayOrders.has(orderId) && discordService && typeof discordService.notifyMeritTopup === "function") {
            global.__pmNotifiedPromptPayOrders.add(orderId);
            try {
              const allIds = Array.from(global.__pmNotifiedPromptPayOrders).slice(-200);
              fs.writeFileSync(notifiedFile, JSON.stringify(allIds), "utf8");
            } catch (_) {}
            const pointsAdded = Number(result.order.pointsAdded ?? result.pointsAdded ?? result.order.amountBaht ?? 0);
            const amountBaht = Number(result.order.amountBaht ?? result.amount ?? pointsAdded ?? 0);
            const netPoints = Number.isSafeInteger(effectiveUnits)
              ? Number((effectiveUnits / 100).toFixed(2))
              : (Number.isFinite(Number(afterSettings?.points))
                  ? Number(afterSettings.points)
                  : (Number.isFinite(Number(result.totalPoints)) ? Number(result.totalPoints) : pointsAdded));
            const previousPoints = Number((netPoints - pointsAdded).toFixed(2));
            discordService.notifyMeritTopup({
              amount: amountBaht,
              pointsAdded,
              previousPoints,
              totalPoints: netPoints,
              balanceUnits: effectiveUnits ?? afterSettings?.balanceUnits ?? result.balanceUnits,
              channel: "สแกน QR พร้อมเพย์ (กสิกรไทย)",
              accountId: afterSettings?.accountId || beforeSettings?.accountId || "",
              machineHwid: afterSettings?.machineHwid || beforeSettings?.machineHwid || ""
            }).catch(err => {
              console.warn("[Discord] PromptPay Merit top-up notification failed:", err?.message || err);
            });
          }
        }
        sendJSON(result, result && result.success ? 200 : 400);
      } catch (e) {
        sendJSON({ success: false, message: e?.message || "ไม่สามารถติดต่อเซิร์ฟเวอร์พร้อมเพย์ได้" }, 400);
      }
    });
    return;
  }

  // LAN Webhook relay for PmheePayBridge Android NotificationListenerService -> local owner-host
  if (pathname === "/api/promptpay/webhook" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 32768) req.destroy();
    });
    req.on("end", () => {
      try {
        const dataBuf = Buffer.from(body || "{}", "utf8");
        const forwardReq = http.request({
          hostname: "127.0.0.1",
          port: 5290,
          path: "/v1/aetheria/machine/promptpay-webhook",
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Content-Length": dataBuf.length
          },
          timeout: 8000
        }, forwardRes => {
          let respBody = "";
          forwardRes.setEncoding("utf8");
          forwardRes.on("data", chunk => { respBody += chunk; });
          forwardRes.on("end", () => {
            try {
              sendJSON(JSON.parse(respBody), forwardRes.statusCode || 200);
            } catch (_) {
              sendJSON({ success: true }, 200);
            }
          });
        });
        forwardReq.on("error", err => {
          sendJSON({ success: false, message: err.message }, 502);
        });
        forwardReq.end(dataBuf);
      } catch (e) {
        sendJSON({ success: false, message: e.message }, 400);
      }
    });
    return;
  }

  // Proxy Registration Endpoints (0.1 pt / registered account, Cloudflare IP slot coordination)
  if (pathname === "/api/proxy-register/settings") {
    if (req.method === "GET") {
      return sendJSON({ success: true, settings: proxyRegister.publicSettings() });
    }
    if (req.method === "POST") {
      let body = "";
      req.on("data", c => {
        body += c;
        if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
      });
      req.on("end", () => {
        try {
          const data = JSON.parse(body || "{}");
          const updated = proxyRegister.saveSettings(data);
          if (updated.enabled) {
            authSync.resetProxyFallback?.();
            setImmediate(() => authSync.tick().catch(() => {}));
          }
          sendJSON({ success: true, settings: proxyRegister.publicSettings() });
        } catch (e) {
          sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }
  }

  if (pathname === "/api/proxy-register/toggle" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 4096) req.destroy();
    });
    req.on("end", () => {
      try {
        const data = JSON.parse(body || "{}");
        const current = proxyRegister.loadSettings();
        const nextState = typeof data.enabled === "boolean" ? data.enabled : !current.enabled;
        const patch = { enabled: nextState };
        if (nextState && !current.configured && current.mode !== "owner-broker") {
          patch.mode = "owner-broker";
        }
        const updated = proxyRegister.saveSettings(patch);
        if (updated.enabled) {
          authSync.resetProxyFallback?.();
          setImmediate(() => authSync.tick().catch(() => {}));
        }
        sendJSON({ success: true, enabled: updated.enabled, settings: proxyRegister.publicSettings() });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  if (pathname === "/api/proxy-register/test" && req.method === "POST") {
    try {
      const result = await proxyRegister.testConnection();
      return sendJSON(result, result.success ? 200 : 502);
    } catch (e) {
      return sendJSON({ success: false, error: e.message }, 500);
    }
  }

  // ==========================================
  // PER-SCREEN IP QUEUE (1 IP : N SCREENS) API
  // ==========================================
  if (pathname === "/api/screen-proxy/status" && req.method === "GET") {
    try {
      const refresh = parsedUrl.searchParams.get("refresh") === "1";
      const st = await screenProxy.getQueueStatus({ refreshBackend: refresh });
      const deviceGroups = typeof browserMode.getDeviceGroupsSnapshot === "function"
        ? browserMode.getDeviceGroupsSnapshot()
        : [];
      const customIpConfig = typeof browserMode.getCustomIpDeviceConfig === "function"
        ? browserMode.getCustomIpDeviceConfig()
        : { ipGroups: [] };
      return sendJSON({ ...st, deviceGroups, customIpConfig });
    } catch (e) {
      return sendJSON({ success: false, error: e.message }, 500);
    }
  }

  if (pathname === "/api/screen-proxy/settings") {
    if (req.method === "GET") {
      try {
        const st = await screenProxy.getQueueStatus({ refreshBackend: false });
        const deviceGroups = typeof browserMode.getDeviceGroupsSnapshot === "function"
          ? browserMode.getDeviceGroupsSnapshot()
          : [];
        const customIpConfig = typeof browserMode.getCustomIpDeviceConfig === "function"
          ? browserMode.getCustomIpDeviceConfig()
          : { ipGroups: [] };
        return sendJSON({ ...st, deviceGroups, customIpConfig });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 500);
      }
    }
    if (req.method === "POST") {
      let body = "";
      req.on("data", c => {
        body += c;
        if (Buffer.byteLength(body, "utf8") > 262144) req.destroy();
      });
      req.on("end", async () => {
        try {
          const data = JSON.parse(body || "{}");
          const saved = await screenProxy.savePoolAndSettings(data);
          if (typeof browserMode.rebalanceDeviceGroups === "function") {
            browserMode.rebalanceDeviceGroups(null, true);
          }
          for (const wsState of Object.values(windowStates)) {
            if (wsState) {
              delete wsState.syncedDeviceId;
              delete wsState.syncedMachineId;
            }
          }
          if (saved.settings && saved.settings.enabled) {
            await syncScreenProxyForOpenProfiles().catch(() => {});
            if (isBrowserMode() && typeof browserMode.applyProxyModeToOpenWindows === "function") {
              await browserMode.applyProxyModeToOpenWindows().catch(() => {});
            }
          } else if (saved.settings && !saved.settings.enabled) {
            await screenProxy.releaseAll().catch(() => {});
            if (isBrowserMode() && typeof browserMode.applyProxyModeToOpenWindows === "function") {
              await browserMode.applyProxyModeToOpenWindows().catch(() => {});
            }
          }
          if (isBrowserMode() && typeof browserMode.syncAssetCacheToOpenWindows === "function") {
            await browserMode.syncAssetCacheToOpenWindows().catch(() => {});
          }
          const status = await screenProxy.getQueueStatus({ refreshBackend: true });
          const deviceGroups = typeof browserMode.getDeviceGroupsSnapshot === "function"
            ? browserMode.getDeviceGroupsSnapshot()
            : [];
          const customIpConfig = typeof browserMode.getCustomIpDeviceConfig === "function"
            ? browserMode.getCustomIpDeviceConfig()
            : { ipGroups: [] };
          sendJSON({ ...status, deviceGroups, customIpConfig, backendSync: saved.backendSync || null });
        } catch (e) {
          sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }
  }

  if (pathname === "/api/screen-proxy/toggle" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 8192) req.destroy();
    });
    req.on("end", async () => {
      try {
        const data = JSON.parse(body || "{}");
        const current = screenProxy.loadSettings();
        const nextState = typeof data.enabled === "boolean" ? data.enabled : !current.enabled;
        const updated = screenProxy.saveSettings({ enabled: nextState });
        let openApplied = null;
        if (updated.enabled) {
          await syncScreenProxyForOpenProfiles().catch(() => {});
          const shouldApplyOpen = data.applyToOpen !== false && data.applyToOpenWindows !== false;
          if (shouldApplyOpen && isBrowserMode()) {
            openApplied = await browserMode.applyProxyModeToOpenWindows().catch(err => ({ error: err.message }));
          }
        } else {
          await screenProxy.releaseAll().catch(() => {});
        }
        if (isBrowserMode() && typeof browserMode.syncAssetCacheToOpenWindows === "function") {
          await browserMode.syncAssetCacheToOpenWindows().catch(() => {});
        }
        const status = await screenProxy.getQueueStatus({ refreshBackend: false });
        sendJSON({
          ...status,
          success: true,
          enabled: updated.enabled,
          openApplied
        });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  if (pathname === "/api/screen-proxy/apply-open" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
    });
    req.on("end", async () => {
      try {
        const data = JSON.parse(body || "{}");
        if (!screenProxy.isEnabled()) {
          screenProxy.saveSettings({ enabled: true });
        }
        const applied = isBrowserMode()
          ? await browserMode.applyProxyModeToOpenWindows({ onlyProfileIds: data.profileIds })
          : { switched: 0, updatedTunnels: (await syncScreenProxyForOpenProfiles()).length };
        if (isBrowserMode() && typeof browserMode.syncAssetCacheToOpenWindows === "function") {
          await browserMode.syncAssetCacheToOpenWindows().catch(() => {});
        }
        const status = await screenProxy.getQueueStatus({ refreshBackend: false });
        sendJSON({
          ...status,
          success: true,
          applied
        });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 500);
      }
    });
    return;
  }

  if (pathname === "/api/screen-proxy/reset-traffic" && req.method === "POST") {
    try {
      screenProxy.resetTrafficStats();
      resetBandwidthTracker("all");
      if (isBrowserMode() && typeof browserMode.syncAssetCacheToOpenWindows === "function") {
        await browserMode.syncAssetCacheToOpenWindows().catch(() => {});
      }
      const status = await screenProxy.getQueueStatus({ refreshBackend: false });
      return sendJSON({ ...status, success: true });
    } catch (e) {
      return sendJSON({ success: false, error: e.message }, 500);
    }
  }

  // --- Shared Local Game Asset Cache API (accelerates BOTH Direct & Proxy windows) ---
  if (pathname === "/api/asset-cache/status" && req.method === "GET") {
    try {
      const ac = screenProxy && screenProxy.assetCache;
      if (!ac) return sendJSON({ success: false, error: "ASSET_CACHE_UNAVAILABLE" }, 503);
      return sendJSON({ success: true, assetCache: ac.getStatus() });
    } catch (e) {
      return sendJSON({ success: false, error: e.message }, 500);
    }
  }

  if (pathname === "/api/asset-cache/toggle" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 8192) req.destroy();
    });
    req.on("end", async () => {
      try {
        const ac = screenProxy && screenProxy.assetCache;
        if (!ac) return sendJSON({ success: false, error: "ASSET_CACHE_UNAVAILABLE" }, 503);
        const data = JSON.parse(body || "{}");
        const nextEnabled = typeof data.enabled === "boolean" ? data.enabled : !ac.isEnabled();
        screenProxy.saveSettings({ localAssetCache: nextEnabled });
        ac.setEnabled(nextEnabled);
        if (isBrowserMode() && typeof browserMode.syncAssetCacheToOpenWindows === "function") {
          await browserMode.syncAssetCacheToOpenWindows().catch(() => {});
        }
        return sendJSON({ success: true, enabled: nextEnabled, assetCache: ac.getStatus() });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  if (pathname === "/api/asset-cache/prewarm" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 8192) req.destroy();
    });
    req.on("end", async () => {
      try {
        const ac = screenProxy && screenProxy.assetCache;
        if (!ac || typeof ac.prewarmGameBootAssets !== "function") {
          return sendJSON({ success: false, error: "ASSET_CACHE_UNAVAILABLE" }, 503);
        }
        const data = JSON.parse(body || "{}");
        if (data.enable !== false && !ac.isEnabled()) {
          screenProxy.saveSettings({ localAssetCache: true });
          ac.setEnabled(true);
          if (isBrowserMode() && typeof browserMode.syncAssetCacheToOpenWindows === "function") {
            browserMode.syncAssetCacheToOpenWindows().catch(() => {});
          }
        }
        const concurrency = Math.max(2, Math.min(20, Number(data.concurrency) || 14));
        const p = ac.prewarmGameBootAssets({ concurrency });
        if (data.wait === true) {
          const result = await p;
          return sendJSON({ success: Boolean(result && result.success !== false), result, assetCache: ac.getStatus() });
        }
        p.catch(() => {});
        return sendJSON({ success: true, started: true, assetCache: ac.getStatus() });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 500);
      }
    });
    return;
  }

  if (pathname === "/api/asset-cache/clear" && req.method === "POST") {
    try {
      const ac = screenProxy && screenProxy.assetCache;
      if (!ac || typeof ac.clearCache !== "function") {
        return sendJSON({ success: false, error: "ASSET_CACHE_UNAVAILABLE" }, 503);
      }
      const res = ac.clearCache();
      return sendJSON({ success: true, removedFiles: res.removedFiles || 0, removedBytes: res.removedBytes || 0, assetCache: ac.getStatus() });
    } catch (e) {
      return sendJSON({ success: false, error: e.message }, 500);
    }
  }

  if (pathname === "/api/screen-proxy/test" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 8192) req.destroy();
    });
    req.on("end", async () => {
      try {
        const data = JSON.parse(body || "{}");
        const result = await screenProxy.testProxy({
          proxyLine: data.proxyLine || "",
          profileId: data.profileId || ""
        });
        sendJSON(result, result.success ? 200 : 502);
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 500);
      }
    });
    return;
  }

  if (pathname === "/api/screen-proxy/re-ip" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 65536) req.destroy();
    });
    req.on("end", async () => {
      try {
        const data = JSON.parse(body || "{}");
        const rotRes = await screenProxy.rotateIp(data);
        if (!rotRes || !rotRes.success) {
          return sendJSON({
            ...(rotRes || { success: false, error: "ไม่สามารถเปลี่ยน IP ใหม่ได้" }),
            screenProxySummary: screenProxy.publicSettings()
          }, rotRes?.code === "PROXY_DISABLED" || rotRes?.code === "HOME_IP_GROUP" ? 400 : 200);
        }
        const changedIds = Array.isArray(rotRes.changedProfileIds) ? rotRes.changedProfileIds : [];
        if (changedIds.length > 0 && screenProxy.isEnabled()) {
          const allProfiles = loadProfiles() || [];
          const byId = new Map(allProfiles.map(p => [p.id, p]));
          let knownTargets = {};
          try {
            const ktFile = path.join(SESSIONS_DIR, "_browser_targets.json");
            if (fs.existsSync(ktFile)) {
              knownTargets = JSON.parse(fs.readFileSync(ktFile, "utf8")) || {};
            }
          } catch (_) {}
          const openChangedIds = [];
          for (const pid of changedIds) {
            const p = byId.get(pid);
            if (!p) continue;
            const isOpen = browserMode.isOpen(p.id) || Boolean(knownTargets[p.id]) || (runningProcesses[p.id] && isProcessAlive(runningProcesses[p.id].pid));
            if (isOpen) {
              openChangedIds.push(p.id);
              await screenProxy.ensureProfileTunnel(p.id, p.debugPort).catch(() => {});
            }
          }
          if (openChangedIds.length > 0 && isBrowserMode() && typeof browserMode.applyProxyModeToOpenWindows === "function") {
            await browserMode.applyProxyModeToOpenWindows({ onlyProfileIds: openChangedIds }).catch(() => {});
          }
        }
        if (typeof browserMode.rebalanceDeviceGroups === "function") {
          browserMode.rebalanceDeviceGroups(null, true);
        }
        return sendJSON({
          ...rotRes,
          success: true,
          deviceGroups: typeof browserMode.getDeviceGroupsSnapshot === "function" ? browserMode.getDeviceGroupsSnapshot() : [],
          customIpConfig: typeof browserMode.getCustomIpDeviceConfig === "function" ? browserMode.getCustomIpDeviceConfig() : { ipGroups: [] },
          customGroupLeases: rotRes.customGroupLeases || screenProxy.getCustomGroupLeases(),
          surchargeConfig: rotRes.surchargeConfig || screenProxy.getSurchargeConfig(),
          screenProxySummary: screenProxy.publicSettings()
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  if (pathname === "/api/screen-proxy/block" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
    });
    req.on("end", async () => {
      try {
        const data = JSON.parse(body || "{}");
        const resBlock = data.profileId
          ? await screenProxy.blockProxyForProfile(data.profileId, {
              reason: data.reason || "บล็อค IP จากหน้าจัดการ",
              trigger: data.trigger || "manual",
              profileName: data.profileName || "",
              charName: data.charName || "",
              account: data.account || ""
            })
          : await screenProxy.blockProxyManual(data);
        const status = await screenProxy.getQueueStatus({ refreshBackend: false });
        sendJSON({ ...status, blockResult: resBlock, success: Boolean(resBlock?.success) });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  if (pathname === "/api/screen-proxy/unblock" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
    });
    req.on("end", async () => {
      try {
        const data = JSON.parse(body || "{}");
        const resUnblock = data.all
          ? screenProxy.clearAllBlockedProxies()
          : screenProxy.unblockProxy(data);
        const status = await screenProxy.getQueueStatus({ refreshBackend: false });
        sendJSON({ ...status, unblockResult: resUnblock, success: true });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  if (pathname === "/api/screen-proxy/prune-blocked" && req.method === "POST") {
    try {
      const pruned = screenProxy.pruneBlockedFromPool();
      const status = await screenProxy.getQueueStatus({ refreshBackend: false });
      return sendJSON({ ...status, pruneResult: pruned, success: true });
    } catch (e) {
      return sendJSON({ success: false, error: e.message }, 500);
    }
  }

  if (pathname === "/api/screen-proxy/billing-config" && req.method === "POST") {
    let body = "";
    req.on("data", c => {
      body += c;
      if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
    });
    req.on("end", async () => {
      try {
        const data = JSON.parse(body || "{}");
        const billing = screenProxy.updateBillingConfig(data);
        if (data.syncNow && typeof screenProxy.syncProxyBillingToServer === "function") {
          await screenProxy.syncProxyBillingToServer().catch(() => {});
        }
        const status = await screenProxy.getQueueStatus({ refreshBackend: false });
        sendJSON({ ...status, billing: screenProxy.getBillingStatus(), success: true });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // 1. GET /api/profiles
  if (req.method === "GET" && pathname === "/api/profiles") {
    lastProfilesZenyPollAt = Date.now();
    const profiles = loadProfiles();
    const isBrowserLaunchMode = (installer.loadSettings()?.launchMode || "browser") === "browser";
    try { browserMode?.rebalanceDeviceGroups?.(null, false); } catch (_) {}
    const enriched = await mapWithConcurrency(
      profiles,
      12,
      async (p) => {
        const proc = runningProcesses[p.id];
        const isBrowserOpen = Boolean(browserMode && typeof browserMode.isOpen === 'function' && browserMode.isOpen(p.id));
        let alive = Boolean((proc && isProcessAlive(proc.pid)) || isBrowserOpen);
        let liveState = null;
        let hasFreshLiveState = false;

        // Auto-detect online state if debugPort is responding.
        // IMPORTANT: On Windows TCP/IP, connecting to a closed loopback port takes ~2,030ms (SYN retries).
        // In Browser Mode, browserMode owns all client proxy ports inside this process, so probing closed
        // ports inside GET /api/profiles stalls the event loop and UI by 6-10+ seconds!
        let adoptedAuthFromClient = null;
        if (p.debugPort) {
          const hasWarmPortCache = clientStateCacheByPort.has(p.debugPort);
          const lastFail = clientStateLastFailureByPort.get(p.debugPort);
          const skipClosedPortProbe = !alive && (
            (!TEST_INSTANCE && isBrowserLaunchMode && !hasWarmPortCache) ||
            (lastFail && lastFail.reason === 'ECONNREFUSED' && (Date.now() - lastFail.ts < 30000))
          );
          if (!skipClosedPortProbe) {
            liveState = await queryClientState(p.debugPort);
            hasFreshLiveState = Boolean(liveState && !liveState.error);
            if (liveState && liveState.forceRegisterNow && typeof authSync?.forceRegisterNow === "function") {
              delete liveState.forceRegisterNow;
              setImmediate(() => authSync.forceRegisterNow(p.id).catch(() => {}));
            }
          }
          if ((!liveState || liveState.error) && alive) {
            const recentCached = clientStateCacheByPort.get(p.debugPort);
            if (recentCached && recentCached.state && (Date.now() - recentCached.ts < 300000)) {
              liveState = { ...JSON.parse(JSON.stringify(recentCached.state)), _cachedFallback: true };
            } else {
              liveState = {
                isOnline: true,
                isBotRunning: false,
                autoLoop: false,
                screenPhase: 'loading',
                screenPhaseLabel: '⏳ กำลังโหลดหน้าเกม...',
                botStatus: '⏳ กำลังโหลดหน้าเกม...',
                charName: p.lastCharName || '',
                charClass: p.lastCharClass || p.charClass || 'Hunter',
                map: p.targetMap || 'ไม่ทราบแมพ',
                coords: '--',
                weight: '--',
                zeny: null,
                _syntheticLoading: true
              };
            }
          }
          if (liveState && !liveState.error) {
            alive = true;
            if (liveState.authConfig && typeof liveState.authConfig === 'object') {
              const ca = liveState.authConfig;
              const cUser = String(ca.username || '').trim();
              const cPass = String(ca.password || '');
              const cChar = String(ca.charName || '').trim();
              // Never expose plaintext password over GET /api/profiles
              delete liveState.authConfig.password;
              liveState.authConfig.hasPassword = Boolean(cPass);
              const isUnverifiedGenClient = Boolean(ca.generatedUser && !ca.registerDone && !ca.verifiedLoginAt);
              const hasClientCreds = Boolean(cUser && cPass && !ca.register && !ca.registerError && !isUnverifiedGenClient);
              if (hasClientCreds) {
                const curProfPass = credentials.getPassword(p.id);
                const ownedByOtherProfile = Boolean(
                  cUser &&
                  String(p.account || '').trim().toLowerCase() !== cUser.toLowerCase() &&
                  profiles.some(o => o && o.id !== p.id && String(o.account || '').trim().toLowerCase() === cUser.toLowerCase())
                );
                const manualUserEditedAt = Number(ca.userEditedAt) || 0;
                const lastManagerPushAt = Number(p.lastAuthSyncPushAt) || 0;
                const identityChangedAt = Number(p.identityChangedAt) || 0;
                const staleClientCredsAfterReset = Boolean(p.autoRegister && identityChangedAt > 0 && manualUserEditedAt <= identityChangedAt);
                const managerMissingCreds = !p.account || !curProfPass;
                const managerHasExplicitUserCreds = Boolean(p.account && curProfPass && !p.autoRegister && !p.generatedAccount);
                const isSameGeneratedAccount = Boolean(p.generatedAccount && p.account && cUser === p.account);
                const shouldAdopt = !staleClientCredsAfterReset && !isSameGeneratedAccount && !ownedByOtherProfile && !(managerHasExplicitUserCreds && ca.generatedUser) && (
                  (!ca.generatedUser && manualUserEditedAt > 0 && manualUserEditedAt > lastManagerPushAt) ||
                  managerMissingCreds ||
                  (!ca.generatedUser && (p.autoRegister || p.generatedAccount))
                );
                if (shouldAdopt && (cUser !== p.account || cPass !== curProfPass || p.autoRegister || (p.generatedAccount && !ca.generatedUser))) {
                  credentials.setPassword(p.id, cPass);
                  p.account = cUser;
                  p.autoRegister = false;
                  p.generatedAccount = !!ca.generatedUser;
                  p.registerError = '';
                  p.loginSyncPending = false;
                  p.lastAuthSyncPushAt = Date.now();
                  const validCChar = (cChar && !isPlaceholderCharName(cChar)) ? cChar : '';
                  if (validCChar && (!p.lastCharName || isPlaceholderCharName(p.lastCharName))) p.lastCharName = validCChar;
                  adoptedAuthFromClient = {
                    account: cUser,
                    autoRegister: false,
                    generatedAccount: !!ca.generatedUser,
                    registerError: '',
                    loginSyncPending: false,
                    lastAuthSyncPushAt: p.lastAuthSyncPushAt,
                    ...(validCChar && (!p.lastCharName || isPlaceholderCharName(p.lastCharName)) ? { lastCharName: validCChar } : {})
                  };
                }
              }
              // Sync explicit in-game Auto-Login / Auto-Resume toggle and Server edits back to Manager profile so closing/reopening/exporting keeps them!
              const clientToggledAt = Number(ca.userToggledAt) || 0;
              const clientServerEditedAt = Number(ca.serverEditedAt) || 0;
              const lastMgrAuthPush = Number(p.lastAuthSyncPushAt) || 0;
              const hasToggleEdit = clientToggledAt > 0 && clientToggledAt > lastMgrAuthPush;
              const hasServerEdit = clientServerEditedAt > 0 && clientServerEditedAt > lastMgrAuthPush;
              if (hasToggleEdit || hasServerEdit) {
                const nextEn = hasToggleEdit && ca.enabled !== undefined ? Boolean(ca.enabled) : undefined;
                const nextRes = hasToggleEdit && ca.autoResumeBot !== undefined ? Boolean(ca.autoResumeBot) : undefined;
                const nextSrv = hasServerEdit && ca.serverName !== undefined ? normalizeNightcampServerName(ca.serverName) : undefined;
                const toggleDiff =
                  (nextEn !== undefined && nextEn !== (p.autoLoginEnabled !== false)) ||
                  (nextRes !== undefined && nextRes !== Boolean(p.autoResumeBot)) ||
                  (nextSrv !== undefined && nextSrv !== normalizeNightcampServerName(p.serverName || ""));
                if (toggleDiff) {
                  const nextStamp = Math.max(clientToggledAt, clientServerEditedAt);
                  if (nextEn !== undefined) p.autoLoginEnabled = nextEn;
                  if (nextRes !== undefined) p.autoResumeBot = nextRes;
                  if (nextSrv !== undefined) p.serverName = nextSrv;
                  p.lastAuthSyncPushAt = nextStamp;
                  adoptedAuthFromClient = Object.assign({}, adoptedAuthFromClient || {}, {
                    ...(nextEn !== undefined ? { autoLoginEnabled: nextEn } : {}),
                    ...(nextRes !== undefined ? { autoResumeBot: nextRes } : {}),
                    ...(nextSrv !== undefined ? { serverName: nextSrv } : {}),
                    lastAuthSyncPushAt: nextStamp
                  });
                  syncProfileAuthToBrowserStorage(p.id, p, credentials.getPassword(p.id) || "", { clearSession: false });
                }
              }
            }
          }
        }

        if (alive && liveState && !liveState.error && !liveState._syntheticLoading) {
          noteProfileCharCreationActivity(p.id, liveState);
          if (isAccountBannedState(liveState)) {
            if (!p.banDismissedAt) {
              if (!p.isBanned || !p.banIpBlocked || alive) {
                recordProfileBannedAndBlockIp(p, liveState).catch(() => {});
              }
              p.isBanned = true;
              p.bannedAt = p.bannedAt || Date.now();
              p.banReason = String(liveState.banReason || liveState.screenError || liveState.screenDetail || 'บัญชีนี้ถูกระงับถาวร').replace(/^🚫\s*หน้าเลือกตัวละคร:\s*/i, '').trim();
            }
          } else if (liveState.screenPhase === 'in_game' && !isJailMapName(liveState.map) && (p.isBanned || p.isIpDeviceBlocked || p.banDismissedAt)) {
            clearProfileBanStatus(p.id, true);
            p.isBanned = false;
            p.isIpDeviceBlocked = false;
            p.banDismissedAt = null;
            p.bannedAt = null;
            p.banReason = null;
          }
          if (isProfileDeviceLimitStuck(liveState)) {
            maybeAutoRotateDeviceLimitStuckProfile(p, liveState);
          }
          if (liveState.map) {
            if (isJailMapName(liveState.map)) {
              if (!p.jailDismissedAt) {
                if (!p.isJailed || p.jailedMap !== liveState.map) {
                  recordProfileJailedAndStop(p, liveState).catch(() => {});
                }
                p.isJailed = true;
                p.jailedAt = p.jailedAt || Date.now();
                p.jailedMap = liveState.map;
              }
            } else if (isConfirmedOutOfJailMap(liveState) && (p.isJailed || p.jailAutoStopped || p.jailDismissedAt)) {
              clearProfileJailStatus(p.id, true);
              p.isJailed = false;
              p.jailAutoStopped = false;
              p.jailDismissedAt = null;
              p.jailedAt = null;
              p.jailedMap = null;
            }
          }
        }

        if (!alive && proc) {
          delete runningProcesses[p.id];
        }

        const zenyRate = updateZenyRateTracker(p.id, alive ? liveState : null);
        const bandwidth = await updateBandwidthTracker(p.id, alive ? liveState : null, p.debugPort);

        const isInGameLive = Boolean(alive && liveState && !liveState.error && !liveState._syntheticLoading && (!liveState.screenPhase || liveState.screenPhase === 'in_game'));
        const liveHasPremium = !!(isInGameLive && liveState.hasPremium);
        const livePremiumUntil = (isInGameLive && Number(liveState.premiumUntil) > 0) ? Number(liveState.premiumUntil) : null;
        const effectivePremiumUntil = livePremiumUntil || (Number(p.lastPremiumUntil) > Date.now() ? Number(p.lastPremiumUntil) : null);
        const hasPremium = isInGameLive ? liveHasPremium : Boolean(effectivePremiumUntil && effectivePremiumUntil > Date.now());

        if (alive && liveState && typeof liveState.zeroRender === 'boolean') {
          if (!windowStates[p.id] || (Date.now() - (windowStates[p.id].updatedAt || 0) > 4000)) {
            windowStates[p.id] = { isHidden: liveState.zeroRender, zeroRender: liveState.zeroRender, updatedAt: windowStates[p.id]?.updatedAt || 0 };
          }
        }

        const assignedDeviceId = typeof browserMode.ensureProfileDeviceId === "function"
          ? browserMode.ensureProfileDeviceId(p.id)
          : null;
        const assignedMachineId = typeof browserMode.ensureProfileMachineId === "function"
          ? browserMode.ensureProfileMachineId(p.id)
          : null;
        const deviceGroupIndex = typeof browserMode.ensureProfileDeviceGroupIndex === "function"
          ? browserMode.ensureProfileDeviceGroupIndex(p.id)
          : 1;
        const assignedDeviceSpec = typeof browserMode.ensureProfileDeviceSpec === "function"
          ? browserMode.ensureProfileDeviceSpec(p.id)
          : null;

        if (alive && hasFreshLiveState && p.debugPort && assignedDeviceId && !browserMode.isOpen(p.id)) {
          if (!windowStates[p.id]) windowStates[p.id] = {};
          const specPlat = assignedDeviceSpec?.platform || 'pc';
          if (windowStates[p.id].syncedDeviceId !== assignedDeviceId || windowStates[p.id].syncedMachineId !== assignedMachineId || windowStates[p.id].syncedPlatform !== specPlat) {
            windowStates[p.id].syncedDeviceId = assignedDeviceId;
            windowStates[p.id].syncedMachineId = assignedMachineId;
            windowStates[p.id].syncedPlatform = specPlat;
            evalProfilePort(p.debugPort, `(() => {
              window.__pmManagedDeviceGroup = true;
              window.__pmDeviceId = ${JSON.stringify(assignedDeviceId)};
              window.__pmMachineId = ${JSON.stringify(assignedMachineId || '')};
              window.__pmDeviceSpec = ${JSON.stringify(assignedDeviceSpec || null)};
              try {
                if (window.localStorage) {
                  window.localStorage.setItem('aetheria.device', window.__pmDeviceId);
                  if (window.__pmMachineId) window.localStorage.setItem('aetheria.machine', window.__pmMachineId);
                }
              } catch (_) {}
              if (!window.__pmEnterWorldDeviceHookInstalled && typeof window.fetch === 'function') {
                window.__pmEnterWorldDeviceHookInstalled = true;
                const __origFetch = window.fetch;
                window.fetch = function(input, init) {
                  try {
                    const urlStr = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : '');
                    if (window.__pmDeviceId && init && typeof init.body === 'string' && (urlStr === '/world/enter' || urlStr.endsWith('/world/enter') || urlStr.includes('/world/enter?'))) {
                      const parsed = JSON.parse(init.body);
                      if (parsed && typeof parsed === 'object') {
                        parsed.deviceId = window.__pmDeviceId;
                        if (window.__pmMachineId) parsed.machineId = window.__pmMachineId;
                        if (window.__pmDeviceSpec && typeof window.__pmDeviceSpec === 'object') {
                          if (window.__pmDeviceSpec.gpu) parsed.gpu = window.__pmDeviceSpec.gpu;
                          if (window.__pmDeviceSpec.ua) parsed.ua = window.__pmDeviceSpec.ua;
                          if (typeof window.__pmDeviceSpec.touch === 'number') parsed.touch = window.__pmDeviceSpec.touch;
                        }
                        init = Object.assign({}, init, { body: JSON.stringify(parsed) });
                      }
                    }
                  } catch (_) {}
                  return __origFetch.call(this, input, init);
                };
              }
              return { success: true, deviceId: window.__pmDeviceId, machineId: window.__pmMachineId };
            })()`, 2500).catch(() => {});
          }
        }

        const effectiveMailCandidate = String(
          (liveState && liveState.verifiedEmail) ||
          p.email ||
          (String(p.account || '').includes('@') ? p.account : '') ||
          ''
        ).trim().toLowerCase();
        const isSmailProManaged = Boolean(
          effectiveMailCandidate &&
          smailproService &&
          typeof smailproService.isKnownManagedEmail === 'function' &&
          smailproService.isKnownManagedEmail(effectiveMailCandidate)
        );
        const effectiveEmailVerified = (liveState && liveState.emailVerifyReady)
          ? Boolean(liveState.emailVerified)
          : (typeof p.emailVerified === 'boolean' ? p.emailVerified : null);
        const effectiveEmailVerifySource = isSmailProManaged
          ? 'smailpro'
          : (p.userOwnEmail || effectiveEmailVerified === true ? 'user_own' : (p.emailVerifySource || ''));

        const deathRenewRes = processProfileDeathAndRenew(p, liveState, alive);

        return {
          ...p,
          emailVerified: effectiveEmailVerified,
          emailVerifySource: effectiveEmailVerifySource,
          smailproManaged: isSmailProManaged,
          _adoptedAuthFromClient: adoptedAuthFromClient,
          deviceId: assignedDeviceId,
          machineId: assignedMachineId,
          deviceGroupIndex,
          devicePlatform: assignedDeviceSpec?.platform || 'pc',
          deviceModel: assignedDeviceSpec?.model || null,
          deviceGpu: assignedDeviceSpec?.gpu || null,
          hasLoginPassword: !!credentials.getPassword(p.id),
          loginPassword: credentials.getPassword(p.id) || "",
          isRunning: alive,
          pid: alive ? (proc ? proc.pid : null) : null,
          uptime: alive ? (proc ? Math.round((Date.now() - proc.startTime) / 1000) : 0) : 0,
          liveState,
          isAutoFarmRunning: isProfileActivelyRunningAutoFarm(p.id, liveState),
          hasPremium,
          premiumUntil: effectivePremiumUntil,
          zenyRate,
          bandwidth,
          trashState: deathRenewRes.trashState,
          renewState: deathRenewRes.renewState,
          screenProxy: screenProxy.getProfileLeaseSnapshot(p.id),
          ipIsolation: getProfileIpIsolationInfo(p.id),
          windowState: windowStates[p.id] || { isHidden: false, zeroRender: false }
        };
      }
    );

    // Propagate "มะเร็ง" (`isIpDeviceBlocked`) to all sibling cards sharing the same Proxy IP / Device Group / IP Group
    // with any banned (`isBanned`) or jailed (`isJailed`) profile, and ensure any still-open screen on a banned IP/Device is closed & IP-blocked!
    try {
      const customCfgNow = typeof browserMode !== 'undefined' && browserMode && typeof browserMode.getCustomIpDeviceConfig === 'function'
        ? browserMode.getCustomIpDeviceConfig()
        : { ipGroups: [] };
      const deviceGroupsNow = typeof browserMode !== 'undefined' && browserMode && typeof browserMode.getDeviceGroupsSnapshot === 'function'
        ? browserMode.getDeviceGroupsSnapshot()
        : [];
      const maxPerIpNow = (typeof screenProxy !== 'undefined' && screenProxy && typeof screenProxy.loadSettings === 'function')
        ? (screenProxy.loadSettings().maxScreensPerIp || 6)
        : 6;
      const activeUnbanIdsNow = getActiveUnbanProfileIds();
      let contagionDirty = false;
      const contagionUpdates = new Map();

      for (const triggerP of enriched) {
        if (!triggerP || (!triggerP.isBanned && !triggerP.isJailed)) continue;
        if (triggerP.isBanned && (!triggerP.banIpBlocked || triggerP.isRunning)) {
          recordProfileBannedAndBlockIp(triggerP, {
            accountBanned: true,
            isBanned: true,
            banReason: triggerP.banReason || 'บัญชีนี้ถูกระงับถาวร',
            charName: triggerP.lastCharName || ''
          }).catch(() => {});
        }
        const sameTargets = resolveSameIpGroupTargets(triggerP.id, {
          allProfiles: enriched,
          customCfg: customCfgNow,
          deviceGroups: deviceGroupsNow,
          getLeaseSnapshot: (id) => (typeof screenProxy !== 'undefined' && screenProxy && typeof screenProxy.getProfileLeaseSnapshot === 'function')
            ? screenProxy.getProfileLeaseSnapshot(id)
            : null,
          maxScreensPerIp: maxPerIpNow
        });
        const sameIdSet = new Set(Array.isArray(sameTargets?.profileIds) ? sameTargets.profileIds.map(String) : []);
        const trigHost = String(triggerP.screenProxy?.proxyHost || triggerP.screenProxy?.ip || '').trim();
        const trigTs = Number(triggerP.bannedAt || triggerP.jailedAt) || Date.now();
        const grpLbl = trigHost ? `IP ${trigHost}` : (sameTargets?.groupLabel || 'วง IP / Device เดียวกัน');

        for (const sib of enriched) {
          if (!sib || sib.id === triggerP.id) continue;
          if (sib.isBanned || sib.isJailed || activeUnbanIdsNow.has(String(sib.id))) continue;
          const sibHost = String(sib.screenProxy?.proxyHost || sib.screenProxy?.ip || '').trim();
          const sharesProxyIp = Boolean(trigHost && sibHost && trigHost === sibHost && !triggerP.screenProxy?.useHomeIp && !sib.screenProxy?.useHomeIp);
          const sharesDevice = Boolean(
            (triggerP.deviceId && sib.deviceId && triggerP.deviceId === sib.deviceId) ||
            (triggerP.deviceGroupIndex && sib.deviceGroupIndex && Number(triggerP.deviceGroupIndex) === Number(sib.deviceGroupIndex))
          );
          if (!sameIdSet.has(String(sib.id)) && !sharesProxyIp && !sharesDevice) continue;

          // For a jailed trigger, only mark siblings that were closed/offline (or in the same device/IP when closed); for a banned trigger, always mark & close siblings!
          if (!triggerP.isBanned && sib.isRunning) continue;

          const sibDismissTs = Number(sib.banDismissedAt || sib.jailDismissedAt) || 0;
          if (sibDismissTs > 0 && sibDismissTs >= trigTs) continue;

          if (triggerP.isBanned && sib.isRunning && !banStoppingInFlight.has(String(sib.id))) {
            stopSingleProfile(sib.id).catch(() => {});
          }

          if (!sib.isIpDeviceBlocked) {
            sib.isIpDeviceBlocked = true;
            sib.ipDeviceBlockedAt = sib.ipDeviceBlockedAt || trigTs;
            sib.ipDeviceBlockedByPid = triggerP.id;
            sib.ipDeviceBlockedByName = triggerP.name || triggerP.id;
            sib.ipDeviceBlockedByChar = triggerP.lastCharName || '';
            sib.ipDeviceBlockedGroup = sibHost ? `IP ${sibHost}` : grpLbl;
            sib.ipDeviceBlockedReason = triggerP.isBanned
              ? (triggerP.banReason || 'บัญชีในวงเดียวกันโดนระงับ')
              : `จอในวงเดียวกันติดคุก (${triggerP.jailedMap || 'คุก'})`;
            contagionUpdates.set(String(sib.id), {
              isIpDeviceBlocked: true,
              ipDeviceBlockedAt: sib.ipDeviceBlockedAt,
              ipDeviceBlockedByPid: sib.ipDeviceBlockedByPid,
              ipDeviceBlockedByName: sib.ipDeviceBlockedByName,
              ipDeviceBlockedByChar: sib.ipDeviceBlockedByChar,
              ipDeviceBlockedGroup: sib.ipDeviceBlockedGroup,
              ipDeviceBlockedReason: sib.ipDeviceBlockedReason
            });
            contagionDirty = true;
          }
        }
      }
      if (contagionDirty && contagionUpdates.size > 0) {
        const freshProfiles = loadProfiles() || [];
        let savedAny = false;
        for (const fp of freshProfiles) {
          if (!fp || !fp.id) continue;
          const patch = contagionUpdates.get(String(fp.id));
          if (patch && !fp.isBanned && !fp.isJailed && !fp.isIpDeviceBlocked) {
            Object.assign(fp, patch);
            savedAny = true;
          }
        }
        if (savedAny) saveProfiles(freshProfiles);
      }
    } catch (_) {}

    // Remember last-seen portrait / character / premiumUntil so offline cards still show them.
    // Re-read the file here: other requests may have saved profiles while we awaited.
    const changed = enriched.filter(p => {
      if (p._adoptedAuthFromClient) return true;
      const s = p.liveState;
      if (!s || s.error || s._syntheticLoading || s._cachedFallback) return false;
      const inGamePhase = !s.screenPhase || s.screenPhase === 'in_game';
      const hasChar = Boolean(s.charName && !isPlaceholderCharName(s.charName) && (inGamePhase || Boolean(p.account)));
      const portrait = hasChar && s.portrait && portraitPathFromSrc(s.portrait);
      const premChanged = (Number(s.premiumUntil) > 0 && Number(s.premiumUntil) !== Number(p.lastPremiumUntil || 0)) ||
                          (inGamePhase && hasChar && s.hasPremium === false && Number(p.lastPremiumUntil || 0) > Date.now());
      const zenyChanged = inGamePhase && typeof s.zeny === 'number' && s.zeny !== p.lastZeny;
      const vaultChanged = inGamePhase && typeof s.vaultCoins === 'number' && s.vaultCoins !== p.lastVaultCoins;
      const liveSrvClean = (inGamePhase && s.serverName) ? String(s.serverName).trim() : '';
      const srvLastChanged = Boolean(liveSrvClean && liveSrvClean !== String(p.lastServerName || '').trim());
      return (portrait && portrait !== p.lastPortrait) || (hasChar && s.charName !== p.lastCharName) || (hasChar && s.charClass && s.charClass !== p.lastCharClass) || premChanged || zenyChanged || vaultChanged || srvLastChanged;
    });
    if (changed.length > 0) {
      const fresh = loadProfiles();
      changed.forEach(p => {
        const target = fresh.find(f => f.id === p.id);
        if (!target) return;
        if (p._adoptedAuthFromClient) {
          Object.assign(target, p._adoptedAuthFromClient);
        }
        if (p.liveState && !p.liveState.error) {
          const inGamePhase = !p.liveState.screenPhase || p.liveState.screenPhase === 'in_game';
          const hasChar = Boolean(p.liveState.charName && !isPlaceholderCharName(p.liveState.charName) && (inGamePhase || Boolean(target.account)));
          const liveCharLower = hasChar ? String(p.liveState.charName).trim().toLowerCase() : '';
          const liveAuthLower = (p.liveState.authConfig && p.liveState.authConfig.username) ? String(p.liveState.authConfig.username).trim().toLowerCase() : '';
          const charOrAuthOwnedByOther = fresh.some(o => {
            if (!o || o.id === p.id) return false;
            if (liveAuthLower && String(o.account || '').trim().toLowerCase() === liveAuthLower && String(target.account || '').trim().toLowerCase() !== liveAuthLower) return true;
            if (liveCharLower && String(o.lastCharName || '').trim().toLowerCase() === liveCharLower && String(target.lastCharName || '').trim().toLowerCase() !== liveCharLower) return true;
            return false;
          });
          if (!charOrAuthOwnedByOther) {
            const portrait = hasChar && p.liveState.portrait && portraitPathFromSrc(p.liveState.portrait);
            if (portrait) target.lastPortrait = p.lastPortrait = portrait;
            if (hasChar) target.lastCharName = p.lastCharName = p.liveState.charName;
            if (hasChar && p.liveState.charClass) target.lastCharClass = p.lastCharClass = p.liveState.charClass;
            if (inGamePhase && typeof p.liveState.zeny === 'number') {
              target.lastZeny = p.lastZeny = p.liveState.zeny;
            }
            if (inGamePhase && typeof p.liveState.vaultCoins === 'number') {
              target.lastVaultCoins = p.lastVaultCoins = p.liveState.vaultCoins;
            }
            const liveSrvClean = (inGamePhase && p.liveState.serverName) ? String(p.liveState.serverName).trim() : '';
            if (liveSrvClean) {
              target.lastServerName = p.lastServerName = liveSrvClean;
            }
            if (Number(p.liveState.premiumUntil) > 0) {
              target.lastPremiumUntil = p.lastPremiumUntil = Number(p.liveState.premiumUntil);
            } else if (inGamePhase && hasChar && p.liveState.hasPremium === false && Number(target.lastPremiumUntil || 0) > Date.now()) {
              target.lastPremiumUntil = p.lastPremiumUntil = 0;
            }
          }
        }
      });
      saveProfiles(fresh);
    }
    enriched.forEach(p => { delete p._adoptedAuthFromClient; });

    const bandwidthSummary = enriched.reduce((acc, p) => {
      const bw = p.bandwidth || {};
      acc.todayBytes += (bw.todayBytes || 0);
      acc.todayRxBytes += (bw.todayRxBytes || 0);
      acc.todayTxBytes += (bw.todayTxBytes || 0);
      acc.totalBps += (bw.bps || 0);
      acc.totalBytesPerHour += (bw.bytesPerHour || 0);
      acc.totalEstDayBytes += (bw.estDayBytes || 0);
      return acc;
    }, {
      date: getThaiDateKey(),
      todayBytes: 0,
      todayRxBytes: 0,
      todayTxBytes: 0,
      totalBps: 0,
      totalBytesPerHour: 0,
      totalEstDayBytes: 0
    });

    try {
      evaluateMassDisconnectAndTriggerDelayLaunch(enriched);
    } catch (_) {}

    return sendJSON({
      success: true,
      profiles: enriched,
      deviceGroups: typeof browserMode.getDeviceGroupsSnapshot === "function" ? browserMode.getDeviceGroupsSnapshot() : [],
      customIpConfig: typeof browserMode.getCustomIpDeviceConfig === "function" ? browserMode.getCustomIpDeviceConfig() : { ipGroups: [] },
      customGroupLeases: typeof screenProxy.getCustomGroupLeases === "function" ? screenProxy.getCustomGroupLeases() : [],
      ipSurchargeConfig: typeof screenProxy.getSurchargeConfig === "function" ? screenProxy.getSurchargeConfig() : null,
      bandwidthSummary,
      screenProxySummary: screenProxy.publicSettings(),
      proxyBilling: typeof screenProxy.getBillingStatus === "function" ? screenProxy.getBillingStatus() : null,
      blockedProxies: typeof screenProxy.getBlockedProxies === "function" ? screenProxy.getBlockedProxies() : [],
      gameExe: getGameExe(),
      allWindowsHidden,
      captchaStats: getCaptchaStats(),
      channelCheckMode: getEffectiveChannelCheckMode(),
      lastJailAutoCloseEvent,
      delayLaunchConfig: loadDelayLaunchConfig(),
      delayLaunchQueue: getDelayLaunchQueueSnapshot(),
      autoRenewSummary: getAutoRenewPublicSummary(enriched)
    });
  }

  // GET /api/auto-renew/settings
  if (req.method === "GET" && pathname === "/api/auto-renew/settings") {
    return sendJSON({
      success: true,
      settings: getAutoRenewPublicSummary([])
    });
  }

  // POST /api/auto-renew/settings
  if (req.method === "POST" && pathname === "/api/auto-renew/settings") {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (Buffer.byteLength(body, "utf8") > 32768) req.destroy();
    });
    req.on("end", () => {
      try {
        const payload = JSON.parse(body || "{}");
        saveAutoRenewSettings(payload);
        return sendJSON({
          success: true,
          settings: getAutoRenewPublicSummary([])
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // GET /api/profiles/:id/renew-valuables-preview — Live scan of expensive items in current char before Renew
  if (req.method === "GET" && pathname.match(/^\/api\/profiles\/[^/]+\/renew-valuables-preview$/)) {
    const id = pathname.split("/")[3];
    const profiles = loadProfiles();
    const profile = profiles.find(p => p && String(p.id) === String(id));
    if (!profile || !profile.debugPort) {
      return sendJSON({ success: false, error: "ไม่พบโปรไฟล์หรือจอยังไม่เปิด" }, 404);
    }
    const ar = loadAutoRenewSettings();
    const minPriceParam = parsedUrl.searchParams.get("minPrice");
    const saveCardsParam = parsedUrl.searchParams.get("saveCards");
    const saveCoinsParam = parsedUrl.searchParams.get("saveCoins");
    const scanOpts = {
      vaultMinPrice: minPriceParam !== null ? Math.max(0, Math.floor(Number(minPriceParam) || 0)) : ar.vaultMinPrice,
      vaultSaveAllCardsAndRareRunes: saveCardsParam !== null ? (saveCardsParam !== "0" && saveCardsParam !== "false") : (ar.vaultSaveAllCardsAndRareRunes !== false),
      vaultSaveCoins: saveCoinsParam !== null ? (saveCoinsParam !== "0" && saveCoinsParam !== "false") : (ar.vaultSaveCoins !== false)
    };
    try {
      const evalRes = await evalProfilePort(profile.debugPort, buildRenewValuablesScanExpr(scanOpts), 14000);
      const preview = evalRes && evalRes.result ? evalRes.result : evalRes;
      if (!preview || preview.ok === false) {
        return sendJSON({ success: false, error: preview?.error || "สแกนของในกระเป๋าไม่สำเร็จ" }, 400);
      }
      return sendJSON({ success: true, settings: ar, preview });
    } catch (e) {
      return sendJSON({ success: false, error: e.message || String(e) }, 500);
    }
  }

  // POST /api/profiles/:id/renew
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/renew$/)) {
    const id = pathname.split("/")[3];
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
    });
    req.on("end", async () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        const renewOpts = {
          planId: payload.planId || "",
          customName: payload.customName || "",
          source: payload.source === "auto_renew" ? "auto_renew" : "manual"
        };
        if (payload.vaultSaveEnabled !== undefined) renewOpts.vaultSaveEnabled = Boolean(payload.vaultSaveEnabled);
        if (payload.vaultMinPrice !== undefined) renewOpts.vaultMinPrice = Number(payload.vaultMinPrice);
        if (payload.vaultSaveAllCardsAndRareRunes !== undefined) renewOpts.vaultSaveAllCardsAndRareRunes = Boolean(payload.vaultSaveAllCardsAndRareRunes);
        if (payload.vaultSaveCoins !== undefined) renewOpts.vaultSaveCoins = Boolean(payload.vaultSaveCoins);
        if (payload.vaultProtectFreeValuables !== undefined) renewOpts.vaultProtectFreeValuables = Boolean(payload.vaultProtectFreeValuables);
        const result = await triggerProfileRenew(id, renewOpts);
        return sendJSON(result, result.success ? 200 : 400);
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/profiles/:id/dismiss-trash
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/dismiss-trash$/)) {
    const id = pathname.split("/")[3];
    const result = await dismissProfileTrash(id);
    return sendJSON(result);
  }

  // POST /api/profiles/:id/cancel-renew
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/cancel-renew$/)) {
    const id = pathname.split("/")[3];
    const result = await cancelProfileRenew(id);
    return sendJSON(result);
  }

  // POST /api/profiles/:id/cancel-post-trade-hold
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/cancel-post-trade-hold$/)) {
    const id = pathname.split("/")[3];
    const prof = (loadProfiles() || []).find(p => p && String(p.id) === String(id));
    if (!prof || !prof.debugPort) return sendJSON({ success: false, error: "ไม่พบจอเกม" }, 404);
    await evalProfilePort(
      prof.debugPort,
      `(() => { try { if (typeof window.__cancelPostTradeLobbyHold === 'function') return window.__cancelPostTradeLobbyHold(); localStorage.removeItem('pelican_post_trade_lobby_hold_v1'); if (typeof window.executeAutoLogin === 'function') window.executeAutoLogin(true).catch(()=>{}); } catch (_) {} return { success: true }; })()`,
      4000
    ).catch(() => {});
    return sendJSON({ success: true });
  }

  // GET /api/delay-launch/status
  if (req.method === "GET" && pathname === "/api/delay-launch/status") {
    return sendJSON({
      success: true,
      config: loadDelayLaunchConfig(),
      queue: getDelayLaunchQueueSnapshot()
    });
  }

  // POST /api/delay-launch/config
  if (req.method === "POST" && pathname === "/api/delay-launch/config") {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (Buffer.byteLength(body, "utf8") > 16384) req.destroy();
    });
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const saved = saveDelayLaunchConfig(payload);
        await syncDelayLaunchFlagToOpenClients(saved.enabled).catch(() => {});
        return sendJSON({
          success: true,
          config: saved,
          queue: getDelayLaunchQueueSnapshot()
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/delay-launch/action (cancel | launch_next_now | trigger_now)
  if (req.method === "POST" && pathname === "/api/delay-launch/action") {
    let body = "";
    req.on("data", chunk => {
      body += chunk;
      if (Buffer.byteLength(body, "utf8") > 32768) req.destroy();
    });
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const action = String(payload.action || "").trim();
        if (action === "cancel") {
          const queue = cancelDelayLaunchQueue("ผู้ใช้งานสั่งยกเลิกคิวทยอยเปิดจอ");
          return sendJSON({ success: true, config: loadDelayLaunchConfig(), queue });
        }
        if (action === "launch_next_now") {
          const queue = await launchNextInDelayQueueNow();
          return sendJSON({ success: true, config: loadDelayLaunchConfig(), queue });
        }
        if (action === "trigger_now") {
          const allProfiles = loadProfiles() || [];
          const enrichedForQueue = allProfiles
            .filter(p => p && p.id && !p.isBanned && !p.isJailed && !p.isIpDeviceBlocked)
            .filter(p => payload.includeAllProfiles ? true : browserMode.isOpen(p.id))
            .map(p => ({
              ...p,
              deviceId: typeof browserMode.ensureProfileDeviceId === "function" ? browserMode.ensureProfileDeviceId(p.id) : p.deviceId,
              deviceGroupIndex: typeof browserMode.ensureProfileDeviceGroupIndex === "function" ? browserMode.ensureProfileDeviceGroupIndex(p.id) : p.deviceGroupIndex,
              ipIsolation: getProfileIpIsolationInfo(p.id),
              _shouldResumeBot: true
            }));
          const targets = enrichedForQueue.length > 0
            ? enrichedForQueue
            : allProfiles
                .filter(p => p && p.id && !p.isBanned && !p.isJailed && !p.isIpDeviceBlocked)
                .map(p => ({
                  ...p,
                  deviceId: typeof browserMode.ensureProfileDeviceId === "function" ? browserMode.ensureProfileDeviceId(p.id) : p.deviceId,
                  deviceGroupIndex: typeof browserMode.ensureProfileDeviceGroupIndex === "function" ? browserMode.ensureProfileDeviceGroupIndex(p.id) : p.deviceGroupIndex,
                  ipIsolation: getProfileIpIsolationInfo(p.id),
                  _shouldResumeBot: true
                }));
          const queue = await startDelayLaunchQueueFromProfiles(targets, {
            reason: payload.reason || "สั่งปิดทุกจอและเริ่มคิวทยอยเปิดแบบสุ่มเวลา (Delay Launch)",
            triggerType: "manual_trigger"
          });
          return sendJSON({ success: true, config: loadDelayLaunchConfig(), queue });
        }
        return sendJSON({ success: false, error: "ไม่รู้จักคำสั่ง: " + action }, 400);
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // GET / POST /api/channel-check-mode
  if (pathname === "/api/channel-check-mode") {
    if (req.method === "GET") {
      return sendJSON({ success: true, mode: getEffectiveChannelCheckMode(), validModes: VALID_CHANNEL_CHECK_MODES });
    }
    if (req.method === "POST") {
      let body = "";
      req.on("data", chunk => body += chunk);
      req.on("end", async () => {
        try {
          const payload = JSON.parse(body || "{}");
          const saved = saveChannelCheckMode(payload.mode);
          const syncRes = await syncChannelCheckModeToAllClients(saved);
          setTimeout(() => { try { partyService.tick().catch(() => {}); } catch (_) {} }, 50);
          return sendJSON({
            success: true,
            mode: saved,
            syncedClients: syncRes.syncedCount,
            totalChecked: syncRes.totalChecked
          });
        } catch (e) {
          return sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }
  }

  // POST /api/profiles/:id/clear-jail
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/clear-jail$/)) {
    const id = pathname.split("/")[3];
    const cleared = clearProfileJailStatus(id, false);
    return sendJSON({ success: true, cleared });
  }

  // POST /api/profiles/:id/clear-ban
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/clear-ban$/)) {
    const id = pathname.split("/")[3];
    const cleared = clearProfileBanStatus(id, false);
    return sendJSON({ success: true, cleared });
  }

  // POST /api/jail/clear-all
  if (req.method === "POST" && pathname === "/api/jail/clear-all") {
    const fresh = loadProfiles();
    let clearedCount = 0;
    fresh.forEach(p => {
      if (p.isJailed || p.isBanned || p.isIpDeviceBlocked) {
        delete p.isJailed;
        delete p.jailedAt;
        delete p.jailedMap;
        delete p.jailAutoStopped;
        delete p.isBanned;
        delete p.bannedAt;
        delete p.banReason;
        delete p.banIpBlocked;
        delete p.bannedGroupLabel;
        delete p.isIpDeviceBlocked;
        delete p.ipDeviceBlockedAt;
        delete p.ipDeviceBlockedByPid;
        delete p.ipDeviceBlockedByName;
        delete p.ipDeviceBlockedByChar;
        delete p.ipDeviceBlockedGroup;
        delete p.ipDeviceBlockedReason;
        p.jailDismissedAt = Date.now();
        p.banDismissedAt = Date.now();
        clearedCount++;
      }
    });
    if (clearedCount > 0) saveProfiles(fresh);
    return sendJSON({ success: true, clearedCount });
  }

  // POST /api/profiles/:id/reset-zeny-rate
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/reset-zeny-rate$/)) {
    const id = pathname.split("/")[3];
    delete zenyRateTrackers[id];
    zenyRateStateDirty = true;
    saveZenyRateStateNow();
    return sendJSON({ success: true });
  }

  // POST /api/profiles/:id/reset-bandwidth
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/reset-bandwidth$/)) {
    const id = pathname.split("/")[3];
    resetBandwidthTracker(id);
    return sendJSON({ success: true });
  }

  // GET /api/device-groups
  if (req.method === "GET" && pathname === "/api/device-groups") {
    const groups = typeof browserMode.getDeviceGroupsSnapshot === "function"
      ? browserMode.getDeviceGroupsSnapshot()
      : [];
    const screensPerIp = screenProxy.loadSettings().maxScreensPerIp || 6;
    const customIpConfig = typeof browserMode.getCustomIpDeviceConfig === "function"
      ? browserMode.getCustomIpDeviceConfig()
      : { ipGroups: [] };
    const customGroupLeases = typeof screenProxy.getCustomGroupLeases === "function"
      ? screenProxy.getCustomGroupLeases()
      : [];
    const surchargeConfig = typeof screenProxy.getSurchargeConfig === "function"
      ? screenProxy.getSurchargeConfig()
      : null;
    return sendJSON({ success: true, maxScreensPerDevice: 2, screensPerIp, groups, customIpConfig, customGroupLeases, surchargeConfig, lastJailAutoCloseEvent });
  }

  // GET / POST /api/custom-ip-devices
  if (pathname === "/api/custom-ip-devices") {
    if (req.method === "GET") {
      try {
        const refresh = parsedUrl.searchParams.get("refresh") === "1";
        if (refresh && typeof screenProxy.reserveCustomIpGroupsNow === "function") {
          await screenProxy.reserveCustomIpGroupsNow().catch(() => {});
        }
        return sendJSON({
          success: true,
          customIpConfig: typeof browserMode.getCustomIpDeviceConfig === "function" ? browserMode.getCustomIpDeviceConfig() : { ipGroups: [] },
          customGroupLeases: typeof screenProxy.getCustomGroupLeases === "function" ? screenProxy.getCustomGroupLeases() : [],
          surchargeConfig: typeof screenProxy.getSurchargeConfig === "function" ? screenProxy.getSurchargeConfig() : null,
          deviceGroups: typeof browserMode.getDeviceGroupsSnapshot === "function" ? browserMode.getDeviceGroupsSnapshot() : [],
          screensPerIp: screenProxy.loadSettings().maxScreensPerIp || 6,
          screenProxySummary: screenProxy.publicSettings(),
          lastJailAutoCloseEvent
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 500);
      }
    }
    if (req.method === "POST") {
      let body = "";
      req.on("data", chunk => {
        body += chunk;
        if (Buffer.byteLength(body, "utf8") > 262144) req.destroy();
      });
      req.on("end", async () => {
        try {
          const payload = JSON.parse(body || "{}");
          const mutated = await browserMode.mutateCustomIpDevices(payload);
          const affected = Array.isArray(mutated.affectedProfileIds) ? mutated.affectedProfileIds : [];
          for (const pid of affected) {
            if (windowStates[pid]) {
              delete windowStates[pid].syncedDeviceId;
              delete windowStates[pid].syncedMachineId;
            }
          }
          const skipReserve = payload?.action === "set_jail_auto_close_mode";
          const resv = (!skipReserve && typeof screenProxy.reserveCustomIpGroupsNow === "function")
            ? await screenProxy.reserveCustomIpGroupsNow().catch(() => ({}))
            : {};
          if (screenProxy.isEnabled() && affected.length > 0) {
            await syncScreenProxyForOpenProfiles().catch(() => {});
            if (isBrowserMode() && typeof browserMode.applyProxyModeToOpenWindows === "function") {
              await browserMode.applyProxyModeToOpenWindows({ onlyProfileIds: affected }).catch(() => {});
            }
          }
          return sendJSON({
            success: true,
            ...mutated,
            customIpConfig: mutated.customIpConfig || browserMode.getCustomIpDeviceConfig(),
            customGroupLeases: resv.customGroupLeases || screenProxy.getCustomGroupLeases(),
            surchargeConfig: resv.surchargeConfig || screenProxy.getSurchargeConfig(),
            deviceGroups: typeof browserMode.getDeviceGroupsSnapshot === "function" ? browserMode.getDeviceGroupsSnapshot() : [],
            lastJailAutoCloseEvent
          });
        } catch (e) {
          return sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }
  }

  // ====================== UNBAN MODE API ======================
  // SSE /api/unban/events — Server-Sent Events for unban notifications
  if (pathname === "/api/unban/events" && req.method === "GET") {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    });
    res.write('data: {"type":"connected"}\n\n');
    unbanSSEClients.add(res);
    req.on('close', () => { unbanSSEClients.delete(res); });
    return;
  }

  // GET /api/unban/status
  if (pathname === "/api/unban/status" && req.method === "GET") {
    try {
      const status = typeof browserMode.getUnbanStatus === "function"
        ? browserMode.getUnbanStatus()
        : { activeSessions: [], configuredProfileIds: [], poolEntries: [], hasCredentials: false };
      const profiles = loadProfiles() || [];
      const profileMap = {};
      for (const p of profiles) {
        if (p && p.id) {
          profileMap[p.id] = {
            id: p.id,
            name: p.name || p.id,
            account: p.account || '',
            charName: p.lastCharName || '',
            isJailed: Boolean(p.isJailed),
            jailedMap: p.jailedMap || '',
            isBanned: Boolean(p.isBanned),
            banReason: p.banReason || '',
            debugPort: p.debugPort
          };
        }
      }
      return sendJSON({ success: true, ...status, profileMap });
    } catch (e) {
      return sendJSON({ success: false, error: e.message }, 500);
    }
  }

  // POST /api/unban/add
  if (pathname === "/api/unban/add" && req.method === "POST") {
    let body = "";
    req.on("data", chunk => { body += chunk; if (Buffer.byteLength(body, "utf8") > 65536) req.destroy(); });
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const ids = Array.isArray(payload.profileIds) ? payload.profileIds : (payload.profileId ? [payload.profileId] : []);
        const status = browserMode.addProfilesToUnbanPool(ids);
        return sendJSON({ success: true, message: `เพิ่ม ${ids.length} จอเข้าวงโหมดปลดแล้ว`, ...status });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/unban/remove
  if (pathname === "/api/unban/remove" && req.method === "POST") {
    let body = "";
    req.on("data", chunk => { body += chunk; if (Buffer.byteLength(body, "utf8") > 65536) req.destroy(); });
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const profileId = String(payload.profileId || "").trim();
        if (!profileId) return sendJSON({ success: false, error: "Missing profileId" }, 400);
        const status = await browserMode.removeProfileFromUnbanPool(profileId);
        return sendJSON({ success: true, message: "ถอดออกจากวงโหมดปลดแล้ว", ...status });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/unban/rotate-device
  if (pathname === "/api/unban/rotate-device" && req.method === "POST") {
    let body = "";
    req.on("data", chunk => { body += chunk; if (Buffer.byteLength(body, "utf8") > 65536) req.destroy(); });
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const profileId = String(payload.profileId || "").trim();
        if (!profileId) return sendJSON({ success: false, error: "Missing profileId" }, 400);
        const res = browserMode.rotateUnbanDevice(profileId);
        return sendJSON({ ...res, message: `สุ่มรุ่นมือถือและ IP Session ใหม่แล้ว (${res.deviceModel})` });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/unban/proxy-mode
  if (pathname === "/api/unban/proxy-mode" && req.method === "POST") {
    let body = "";
    req.on("data", chunk => { body += chunk; if (Buffer.byteLength(body, "utf8") > 65536) req.destroy(); });
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const useMobileProxy = Boolean(payload.useMobileProxy);
        const status = browserMode.setUnbanProxyMode(useMobileProxy);
        return sendJSON({
          success: true,
          message: useMobileProxy
            ? "เปิดโหมดใช้เน็ตซิม DataImpulse Mobile สำหรับโหมดปลดแล้ว"
            : "สลับโหมดปลดมาใช้เน็ตบ้าน / Wi-Fi ปกติ (ไม่เสีย GB DataImpulse) แล้ว",
          ...status
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/unban/start
  if (pathname === "/api/unban/start" && req.method === "POST") {
    let body = "";
    req.on("data", chunk => { body += chunk; if (Buffer.byteLength(body, "utf8") > 65536) req.destroy(); });
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const profileId = String(payload.profileId || "").trim();
        if (!profileId) return sendJSON({ success: false, error: "Missing profileId" }, 400);
        if (!isBrowserMode()) return sendJSON({ success: false, error: "โหมดปลดต้องใช้โหมดเบราว์เซอร์เท่านั้น" }, 400);
        const result = await browserMode.launchUnbanSession(profileId, {
          rotateDevice: Boolean(payload.rotateDevice),
          ...(payload.useMobileProxy !== undefined ? { useMobileProxy: Boolean(payload.useMobileProxy) } : {})
        });
        return sendJSON(result);
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/unban/stop
  if (pathname === "/api/unban/stop" && req.method === "POST") {
    let body = "";
    req.on("data", chunk => { body += chunk; if (Buffer.byteLength(body, "utf8") > 65536) req.destroy(); });
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const profileId = String(payload.profileId || "").trim();
        if (!profileId) return sendJSON({ success: false, error: "Missing profileId" }, 400);
        if (payload.markUnbanned) {
          try { clearProfileJailStatus(profileId, false); } catch (_) {}
        }
        const result = await browserMode.stopUnbanSession(profileId, payload.reason || "manual", Boolean(payload.removeFromPool));
        return sendJSON(result);
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/unban/stop-all
  if (pathname === "/api/unban/stop-all" && req.method === "POST") {
    try {
      await browserMode.stopAllUnbanSessions();
      return sendJSON({ success: true, message: "ปิดโหมดปลดทุกจอแล้ว" });
    } catch (e) {
      return sendJSON({ success: false, error: e.message }, 500);
    }
  }
  // ====================== END UNBAN MODE API ======================

  // POST /api/device-groups/rotate-stuck (Rotate Device ID ONLY for stuck/jailed/banned/colliding screens)
  if (req.method === "POST" && pathname === "/api/device-groups/rotate-stuck") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const explicitIds = Array.isArray(payload.profileIds)
          ? payload.profileIds.map(x => String(x || "").trim()).filter(Boolean)
          : [];
        const allProfiles = (loadProfiles() || []).filter(p => p && p.id);
        const targets = [];
        const seenTarget = new Set();

        const getCachedLive = (p) => {
          const cached = p.debugPort ? clientStateCacheByPort.get(p.debugPort) : null;
          return (cached && cached.state) || p.liveState || null;
        };

        if (explicitIds.length > 0) {
          for (const pid of explicitIds) {
            const p = allProfiles.find(x => x.id === pid);
            if (p && !seenTarget.has(p.id)) {
              seenTarget.add(p.id);
              targets.push({ profile: p, reason: "selected" });
            }
          }
        } else {
          // 1. Screens stuck on 2-screen device cap, jailed, or banned
          for (const p of allProfiles) {
            const live = getCachedLive(p);
            if (isProfileDeviceLimitStuck(live)) {
              seenTarget.add(p.id);
              targets.push({ profile: p, reason: "device_limit" });
            } else if (p.isJailed || (live && (live.charSelectInJail || isJailMapName(live.map)))) {
              seenTarget.add(p.id);
              targets.push({ profile: p, reason: "jailed" });
            } else if (p.isBanned || isAccountBannedState(live)) {
              seenTarget.add(p.id);
              targets.push({ profile: p, reason: "banned" });
            }
          }
          // 2. Also detect any deviceId currently shared by >2 profiles (collision) -> rotate ONLY the overflow non-in-game profile(s)!
          const byDev = new Map();
          for (const p of allProfiles) {
            const dev = typeof browserMode.ensureProfileDeviceId === "function" ? browserMode.ensureProfileDeviceId(p.id) : "";
            if (!dev) continue;
            const key = dev.toLowerCase();
            if (!byDev.has(key)) byDev.set(key, []);
            byDev.get(key).push(p);
          }
          for (const [, list] of byDev.entries()) {
            if (list.length <= 2) continue;
            const sorted = list.slice().sort((a, b) => {
              const la = getCachedLive(a);
              const lb = getCachedLive(b);
              const aIn = Boolean(la && la.screenPhase === "in_game");
              const bIn = Boolean(lb && lb.screenPhase === "in_game");
              if (aIn !== bIn) return aIn ? -1 : 1;
              return 0;
            });
            for (const extraP of sorted.slice(2)) {
              if (!seenTarget.has(extraP.id)) {
                seenTarget.add(extraP.id);
                targets.push({ profile: extraP, reason: "duplicate_device" });
              }
            }
          }
        }

        const rotatedProfiles = [];
        for (const t of targets) {
          const pid = t.profile.id;
          const resRot = typeof browserMode.rotateSingleProfileDeviceId === "function"
            ? await browserMode.rotateSingleProfileDeviceId(pid, { reloadIfStuck: true })
            : null;
          if (resRot) {
            if (windowStates[pid]) {
              delete windowStates[pid].syncedDeviceId;
              delete windowStates[pid].syncedMachineId;
            }
            rotatedProfiles.push({
              id: pid,
              name: t.profile.name || pid,
              reason: t.reason,
              deviceId: resRot.deviceId,
              machineId: resRot.machineId,
              deviceModel: resRot.deviceModel
            });
          }
        }

        const groups = typeof browserMode.getDeviceGroupsSnapshot === "function"
          ? browserMode.getDeviceGroupsSnapshot()
          : [];
        const customIpConfig = typeof browserMode.getCustomIpDeviceConfig === "function"
          ? browserMode.getCustomIpDeviceConfig()
          : null;
        return sendJSON({
          success: true,
          rotatedCount: rotatedProfiles.length,
          rotatedProfiles,
          deviceGroups: groups,
          customIpConfig
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/device-groups/rotate
  if (req.method === "POST" && pathname === "/api/device-groups/rotate") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const target = payload.groupIndex || payload.profileId || payload.deviceId;
        if (!target) return sendJSON({ success: false, error: "Missing groupIndex or profileId" }, 400);
        const grp = (payload.singleOnly && payload.profileId && typeof browserMode.rotateSingleProfileDeviceId === "function")
          ? await browserMode.rotateSingleProfileDeviceId(payload.profileId, { reloadIfStuck: Boolean(payload.reloadIfStuck) })
          : (typeof browserMode.rotateDeviceGroup === "function"
              ? await browserMode.rotateDeviceGroup(target)
              : null);
        if (!grp) return sendJSON({ success: false, error: "Device group not found" }, 404);
        for (const pid of (grp.profileIds || [])) {
          if (windowStates[pid]) {
            delete windowStates[pid].syncedDeviceId;
            delete windowStates[pid].syncedMachineId;
          }
        }
        const groups = typeof browserMode.getDeviceGroupsSnapshot === "function"
          ? browserMode.getDeviceGroupsSnapshot()
          : [];
        return sendJSON({ success: true, group: grp, deviceGroups: groups });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/profiles/:id/rotate-device-id (Always rotate ONLY this single profile without affecting other screens!)
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/rotate-device-id$/)) {
    const id = pathname.split("/")[3];
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        let payload = {};
        try { payload = JSON.parse(body || "{}"); } catch (_) {}
        const profiles = loadProfiles();
        const profile = profiles.find(p => p.id === id);
        if (!profile) return sendJSON({ success: false, error: "Profile not found" }, 404);
        const reloadIfStuck = payload.reloadIfStuck !== false;
        const grp = typeof browserMode.rotateSingleProfileDeviceId === "function"
          ? await browserMode.rotateSingleProfileDeviceId(id, { reloadIfStuck })
          : (typeof browserMode.rotateDeviceGroup === "function" ? await browserMode.rotateDeviceGroup(id) : null);
        const newDeviceId = grp ? grp.deviceId : (typeof browserMode.rotateProfileDeviceId === "function"
          ? await browserMode.rotateProfileDeviceId(id, { reloadIfStuck })
          : null);
        if (windowStates[id]) {
          delete windowStates[id].syncedDeviceId;
          delete windowStates[id].syncedMachineId;
        }
        const groups = typeof browserMode.getDeviceGroupsSnapshot === "function"
          ? browserMode.getDeviceGroupsSnapshot()
          : [];
        const customIpConfig = typeof browserMode.getCustomIpDeviceConfig === "function"
          ? browserMode.getCustomIpDeviceConfig()
          : null;
        return sendJSON({
          success: true,
          profileId: id,
          deviceId: newDeviceId,
          machineId: grp ? grp.machineId : null,
          group: grp,
          deviceGroups: groups,
          customIpConfig
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/profiles/rotate-all-device-ids
  if (req.method === "POST" && pathname === "/api/profiles/rotate-all-device-ids") {
    if (typeof browserMode.rotateAllDeviceIds === "function") {
      const resAll = await browserMode.rotateAllDeviceIds();
      for (const pid of Object.keys(resAll.deviceIds || {})) {
        if (windowStates[pid]) {
          delete windowStates[pid].syncedDeviceId;
          delete windowStates[pid].syncedMachineId;
        }
      }
      return sendJSON({
        success: true,
        count: Object.keys(resAll.deviceIds || {}).length,
        deviceIds: resAll.deviceIds || {},
        groups: resAll.groups || [],
        deviceGroups: typeof browserMode.getDeviceGroupsSnapshot === "function" ? browserMode.getDeviceGroupsSnapshot() : []
      });
    }
    const profiles = loadProfiles();
    const rotated = {};
    for (const p of profiles) {
      if (p && p.id && typeof browserMode.rotateProfileDeviceId === "function") {
        rotated[p.id] = await browserMode.rotateProfileDeviceId(p.id);
        if (windowStates[p.id]) {
          delete windowStates[p.id].syncedDeviceId;
          delete windowStates[p.id].syncedMachineId;
        }
      }
    }
    return sendJSON({ success: true, count: Object.keys(rotated).length, deviceIds: rotated });
  }

  // GET /api/portrait?src=/art/classes/hunter-face.webp — cached character portrait
  if (req.method === "GET" && pathname === "/api/portrait") {
    const artPath = portraitPathFromSrc(parsedUrl.searchParams.get("src") || "");
    const file = artPath ? await fetchPortrait(artPath) : null;
    if (!file) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("portrait not found");
    }
    res.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(file).toLowerCase()] || "image/webp",
      "Cache-Control": "public, max-age=86400"
    });
    return fs.createReadStream(file).pipe(res);
  }

  // GET /api/profiles/export-credentials-txt (Download all or jailed profiles' ID/Password + Server as a human-readable .txt file)
  if (req.method === "GET" && pathname === "/api/profiles/export-credentials-txt") {
    const allProfiles = (loadProfiles() || []).filter(p => p && p.id);
    const mode = String(parsedUrl.searchParams.get("mode") || "all").trim().toLowerCase();
    const rawIdsParam = String(parsedUrl.searchParams.get("ids") || "").trim();
    const explicitIdSet = new Set(rawIdsParam ? rawIdsParam.split(",").map(s => s.trim()).filter(Boolean) : []);

    const getLiveForExport = (p) => {
      const cached = p.debugPort ? clientStateCacheByPort.get(p.debugPort) : null;
      return (cached && cached.state) || p.liveState || null;
    };
    const resolveExportServer = (p, live) => {
      const { bsAuthCfg } = extractExportableBrowserStorage(p.id);
      return normalizeNightcampServerName(
        p.serverName || (bsAuthCfg && bsAuthCfg.serverName) || (live && live.serverName) || p.lastServerName || p.server || ""
      );
    };
    const isProfileJailedForExport = (p) => {
      if (!p) return false;
      if (explicitIdSet.has(String(p.id))) return true;
      if (p.isJailed) return true;
      if (isJailMapName(p.jailedMap)) return true;
      const live = getLiveForExport(p);
      if (live && (live.charSelectInJail || isJailMapName(live.map))) return true;
      return false;
    };

    const isJailedOnly = mode === "jailed";
    const profiles = isJailedOnly ? allProfiles.filter(isProfileJailedForExport) : allProfiles;
    const deviceName = getEffectiveDeviceNickname() || os.hostname() || "PC";
    const nowStr = new Date().toLocaleString("th-TH", { timeZone: "Asia/Bangkok" });
    const titleLabel = isJailedOnly
      ? `📋 รายการไอดีและรหัสผ่านบอท (เฉพาะตัวที่ติดคุก) PmheeNightcamp — เครื่อง: ${deviceName}`
      : `📋 รายการไอดีและรหัสผ่านบอท PmheeNightcamp — เครื่อง: ${deviceName}`;
    const countLabel = isJailedOnly
      ? `📅 ส่งออกเมื่อ: ${nowStr} (เฉพาะตัวที่ติดคุก ${profiles.length} / ทั้งหมด ${allProfiles.length} โปรไฟล์)`
      : `📅 ส่งออกเมื่อ: ${nowStr} (ทั้งหมด ${profiles.length} โปรไฟล์)`;
    const lines = [
      "==============================================================================================",
      titleLabel,
      countLabel,
      "==============================================================================================",
      "ลำดับ | ชื่อโปรไฟล์ | เซิร์ฟเวอร์ | ตัวละคร | อาชีพ | พอร์ต | ID (Username) | Password",
      "----------------------------------------------------------------------------------------------"
    ];
    profiles.forEach((p, idx) => {
      if (!p || !p.id) return;
      const live = getLiveForExport(p);
      const num = String(idx + 1).padStart(2, "0");
      const name = String(p.name || p.id).trim();
      const srv = resolveExportServer(p, live) || "Auto";
      const charName = String((live && live.charName) || p.lastCharName || p.charName || "-").trim();
      const cls = String((live && live.charClass) || p.lastCharClass || p.charClass || "-").trim();
      const port = p.debugPort || "-";
      const user = String(p.account || p.username || "").trim() || "(ยังไม่มี ID)";
      const pass = String(credentials.getPassword(p.id) || "").trim() || "(ยังไม่มีรหัส)";
      lines.push(`${num} | ${name} | ${srv} | ${charName} | ${cls} | ${port} | ${user} | ${pass}`);
    });
    lines.push("----------------------------------------------------------------------------------------------");
    lines.push("");
    lines.push("=== รูปแบบย่อ (ID:Password) สำหรับคัดลอกใช้งาน ===");
    profiles.forEach((p) => {
      if (!p || !p.id) return;
      const live = getLiveForExport(p);
      const user = String(p.account || p.username || "").trim();
      const pass = String(credentials.getPassword(p.id) || "").trim();
      const charName = String((live && live.charName) || p.lastCharName || p.charName || p.name || p.id).trim();
      const srv = resolveExportServer(p, live);
      if (user || pass) {
        lines.push(`${user}:${pass}   # ${p.name || p.id} (${charName})${srv ? ` [Server: ${srv}]` : ""}`);
      }
    });
    lines.push("");
    const safeDev = String(deviceName).replace(/[^a-zA-Z0-9ก-๙_-]/g, "_") || "PC";
    const dateTag = new Date().toISOString().slice(0, 10);
    const filename = isJailedOnly
      ? `PmheeNightcamp_ID_Pass_JAILED_${safeDev}_${dateTag}.txt`
      : `PmheeNightcamp_ID_Pass_${safeDev}_${dateTag}.txt`;
    res.writeHead(200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`
    });
    return res.end("\uFEFF" + lines.join("\r\n"));
  }

  // 2. POST /api/profiles (Create)
  if (req.method === "POST" && pathname === "/api/profiles") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        const data = JSON.parse(body);
        const profiles = loadProfiles();
        const nextPort = Math.max(48875, ...profiles.map(p => p.debugPort || 48876)) + 1;
        let newId = "profile_" + Date.now();
        while (profiles.some(p => p.id === newId)) newId = "profile_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
        const initPass = (data.loginPassword || "").trim();
        const initAcct = (data.account || "").trim();
        const initEmail = data.email !== undefined ? String(data.email || "").trim() : (initAcct.includes("@") && !/@users\.nightcamp\.invalid$/i.test(initAcct) ? initAcct : "");
        const newProfile = {
          id: newId,
          name: (data.name || "New Client").trim(),
          account: initAcct,
          email: initEmail,
          serverName: data.serverName !== undefined ? String(data.serverName || "").trim() : "",
          charName: data.charName !== undefined ? String(data.charName || "").trim() : "",
          autoLoginEnabled: data.autoLoginEnabled !== undefined ? Boolean(data.autoLoginEnabled) : true,
          autoResumeBot: data.autoResumeBot !== undefined ? Boolean(data.autoResumeBot) : false,
          autoRegister: !initPass,
          generatedAccount: false,
          charClass: data.charClass || "Traveler",
          targetMap: data.targetMap !== undefined ? data.targetMap : "",
          debugPort: data.debugPort || nextPort,
          autoStart: data.autoStart !== false,
          notes: data.notes || "",
          whitelist: data.whitelist || "Phracon, Rough Elunium, Enchant Rune, Composite Bow, Crossbow, Gakkung, Hunter Bow",
          cmarketAutoSellConfig: {
            enabled: false,
            rules: JSON.parse(JSON.stringify(DEFAULT_CMARKET_AUTOSELL_RULES))
          },
          createdAt: Date.now()
        };
        profiles.push(newProfile);
        saveProfiles(profiles);

        // Pre-create session folder
        const sessionFolder = path.join(SESSIONS_DIR, newProfile.id);
        if (!fs.existsSync(sessionFolder)) fs.mkdirSync(sessionFolder, { recursive: true });

        if (initPass) credentials.setPassword(newProfile.id, initPass);
        if (initAcct || initPass) {
          syncProfileAuthToBrowserStorage(newProfile.id, newProfile, initPass, { clearSession: true });
        }
        sendJSON({ success: true, profile: newProfile });
      } catch (err) {
        sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // 3. PUT /api/profiles/:id (Update)
  if (req.method === "PUT" && pathname.match(/^\/api\/profiles\/[^/]+$/)) {
    const id = pathname.split("/")[3];
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const data = JSON.parse(body);
        const profiles = loadProfiles();
        const idx = profiles.findIndex(p => p.id === id);
        if (idx === -1) return sendJSON({ success: false, error: "Profile not found" }, 404);
        const nextAccount = data.account !== undefined ? data.account.trim() : (profiles[idx].account || "");
        const nextEmail = data.email !== undefined
          ? String(data.email || "").trim()
          : (profiles[idx].email || "");
        const existingAccount = String(profiles[idx].account || "").trim();
        const existingPassword = credentials.getPassword(id) || "";
        // Archive the previous account + password in the local email registry before any identity change or password clear
        if (existingAccount && existingPassword && typeof smailproService?.recordAccountLocally === "function") {
          smailproService.recordAccountLocally({
            profileId: id,
            profileName: profiles[idx].name || id,
            username: existingAccount,
            password: existingPassword,
            email: String(profiles[idx].email || (existingAccount.includes("@") ? existingAccount : "")).trim() || existingAccount,
            provider: /@(outlook|hotmail|live)\.com$/i.test(existingAccount) ? "outlook" : "smailpro",
            charName: profiles[idx].lastCharName || profiles[idx].charName || "",
            serverName: profiles[idx].serverName || "",
            status: "registered"
          });
        }
        const passwordProvided = data.loginPassword !== undefined;
        const nextPassword = passwordProvided ? String(data.loginPassword || "").trim() : existingPassword;
        const passwordChanged = passwordProvided && nextPassword !== existingPassword;
        const accountChanged = data.account !== undefined && nextAccount !== (profiles[idx].account || "");
        const emailChanged = data.email !== undefined && nextEmail !== (profiles[idx].email || "");
        const userClearedPasswordToAutoReg = Boolean(
          passwordProvided &&
          !nextPassword &&
          existingPassword &&
          !accountChanged
        );
        const userClearedEmailForSmailProRebind = Boolean(
          !data.autoRegister &&
          !userClearedPasswordToAutoReg &&
          nextAccount &&
          (
            data.forceEmailChangeFromSmailPro === true ||
            (data.email !== undefined && nextEmail === "")
          )
        );
        const serverChanged = data.serverName !== undefined && String(data.serverName || "").trim() !== String(profiles[idx].serverName || "").trim();
        const charChanged = data.charName !== undefined && String(data.charName || "").trim() !== String(profiles[idx].charName || "").trim();
        const enabledChanged = data.autoLoginEnabled !== undefined && Boolean(data.autoLoginEnabled) !== (profiles[idx].autoLoginEnabled !== false);
        const resumeChanged = data.autoResumeBot !== undefined ? Boolean(data.autoResumeBot) !== Boolean(profiles[idx].autoResumeBot) : false;
        const wantsNewAutoRegister = data.autoRegister === true || userClearedPasswordToAutoReg || (
          data.autoRegister !== false &&
          !nextPassword &&
          data.account !== undefined && (
            nextAccount === "" ||
            (accountChanged && !existingPassword)
          )
        );
        const changesIdentity = accountChanged || passwordChanged || wantsNewAutoRegister;
        const wasJailedOrBanned = Boolean(profiles[idx].isJailed || profiles[idx].isBanned);
        if (changesIdentity) await scriptCoordinator.prepareCredentialChange(profiles[idx]);

        const nextAutoRegister = nextPassword
          ? false
          : (wantsNewAutoRegister ? true : !!profiles[idx].autoRegister);
        const hasExplicitManualCreds = Boolean(!wantsNewAutoRegister && nextAccount && nextPassword);
        const authFlagsChanged = Boolean(serverChanged || charChanged || enabledChanged || resumeChanged || emailChanged || userClearedEmailForSmailProRebind);

        profiles[idx] = {
          ...profiles[idx],
          name: data.name !== undefined ? data.name.trim() : profiles[idx].name,
          account: (wantsNewAutoRegister && !accountChanged) ? "" : nextAccount,
          email: ((wantsNewAutoRegister && !emailChanged) || userClearedPasswordToAutoReg || userClearedEmailForSmailProRebind) ? "" : nextEmail,
          ...(userClearedEmailForSmailProRebind
            ? {
                forceEmailChangeFromSmailPro: true,
                userOwnEmail: false,
                userOtpRequired: false,
                userOtpEmail: ""
              }
            : (emailChanged && nextEmail
                ? {
                    forceEmailChangeFromSmailPro: false,
                    userOtpRequired: false
                  }
                : {})),
          serverName: data.serverName !== undefined ? String(data.serverName || "").trim() : (profiles[idx].serverName || ""),
          charName: data.charName !== undefined ? String(data.charName || "").trim() : (profiles[idx].charName || ""),
          autoLoginEnabled: data.autoLoginEnabled !== undefined ? Boolean(data.autoLoginEnabled) : (profiles[idx].autoLoginEnabled !== false),
          autoResumeBot: data.autoResumeBot !== undefined ? Boolean(data.autoResumeBot) : Boolean(profiles[idx].autoResumeBot),
          autoRegister: nextAutoRegister,
          ...(wantsNewAutoRegister
            ? { generatedAccount: false, outlookCreated: false, registerError: "", loginSyncPending: false, proxyFallbackBrowser: undefined, proxyRegistrationState: undefined, ...(authFlagsChanged ? { lastAuthSyncPushAt: Date.now() } : {}) }
            : ((hasExplicitManualCreds && !userClearedEmailForSmailProRebind) || accountChanged || passwordChanged
                ? { generatedAccount: false, outlookCreated: false, registerError: "", loginSyncPending: true, lastAuthSyncPushAt: Date.now() }
                : (authFlagsChanged ? { lastAuthSyncPushAt: Date.now() } : {}))),
          charClass: data.charClass || profiles[idx].charClass,
          targetMap: data.targetMap !== undefined ? data.targetMap : profiles[idx].targetMap,
          debugPort: data.debugPort || profiles[idx].debugPort,
          autoStart: data.autoStart !== undefined ? data.autoStart : profiles[idx].autoStart,
          notes: data.notes !== undefined ? data.notes : profiles[idx].notes,
          whitelist: data.whitelist !== undefined ? data.whitelist : profiles[idx].whitelist
        };
        if (!wantsNewAutoRegister && (hasExplicitManualCreds || accountChanged || passwordChanged || authFlagsChanged)) {
          if (typeof authSync?.resetProfileRegistration === "function") {
            authSync.resetProfileRegistration(id);
          }
          syncProfileAuthToBrowserStorage(id, profiles[idx], nextPassword, {
            clearSession: Boolean(accountChanged || passwordChanged)
          });
        }
        if (authFlagsChanged && profiles[idx].debugPort) {
          const nextSrvStr = String(profiles[idx].serverName || "").trim();
          const nextCharStr = String(profiles[idx].charName || "").trim();
          const nextEmailStr = String(profiles[idx].email || "").trim();
          const nextEnVal = profiles[idx].autoLoginEnabled !== false;
          const nextResVal = Boolean(profiles[idx].autoResumeBot);
          evalProfilePort(profiles[idx].debugPort, `(() => {
            try {
              const cfg = window.__authConfig || JSON.parse(localStorage.getItem('pelican_auth_cfg') || '{}') || {};
              if (${Boolean(emailChanged || userClearedEmailForSmailProRebind)}) {
                cfg.email = ${JSON.stringify(nextEmailStr)};
                window.__ncForceEmailChangeFromSmailPro = ${Boolean(userClearedEmailForSmailProRebind)};
                window.__ncVerifyStatusFetched = false;
                window.__ncAccountViewFetched = false;
                window.__ncLastInWorldVerifySendAt = 0;
              }
              if (${Boolean(serverChanged)}) {
                cfg.serverName = ${JSON.stringify(nextSrvStr)};
                cfg.serverEditedAt = 0;
              }
              if (${Boolean(charChanged)}) {
                cfg.charName = ${JSON.stringify(nextCharStr)};
                cfg.charEditedAt = 0;
              }
              if (${Boolean(enabledChanged)}) {
                if (${nextEnVal}) {
                  window.__ncAllowEnableAutoLogin = true;
                  window.__ncUserDisabledAutoLogin = false;
                  window.__ncQueueCancelledOnDisable = false;
                } else {
                  window.__ncUserDisabledAutoLogin = true;
                  window.__ncQueueCancelledOnDisable = true;
                }
                try {
                  cfg.enabled = ${nextEnVal};
                  cfg.userDisabledAutoLogin = ${!nextEnVal};
                  cfg.userToggledAt = Date.now();
                  localStorage.setItem('pelican_autologin_user_lock', JSON.stringify({ enabled: ${nextEnVal}, ts: cfg.userToggledAt }));
                } finally {
                  window.__ncAllowEnableAutoLogin = false;
                }
              }
              if (${Boolean(resumeChanged)}) {
                cfg.autoResumeBot = ${nextResVal};
              }
              window.__authConfig = cfg;
              localStorage.setItem('pelican_auth_cfg', JSON.stringify(cfg));
              if (${Boolean(serverChanged)}) {
                const sel = document.getElementById('p-auth-server');
                if (sel) sel.value = ${JSON.stringify(nextSrvStr)};
              }
              if (${Boolean(charChanged)}) {
                const chEl = document.getElementById('p-auth-char');
                if (chEl) chEl.value = ${JSON.stringify(nextCharStr)};
              }
              if (${Boolean(enabledChanged)}) {
                const enEl = document.getElementById('p-auth-enabled');
                if (enEl) enEl.checked = ${nextEnVal};
              }
              if (${Boolean(resumeChanged)}) {
                const resEl = document.getElementById('p-auth-resume');
                if (resEl) resEl.checked = ${nextResVal};
              }
              if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
            } catch (_) {}
            return true;
          })()`, 3000).catch(() => {});
        }
        if (wantsNewAutoRegister) {
          delete profiles[idx].proxyFallbackBrowser;
          delete profiles[idx].proxyRegistrationState;
          delete profiles[idx].registeredAt;
          delete profiles[idx].loginSyncPending;
          credentials.setPassword(id, "");
          if (typeof authSync?.resetProfileRegistration === "function") {
            authSync.resetProfileRegistration(id);
          }
          try {
            const bsFile = path.join(SESSIONS_DIR, "_browser_storage", `${id}.json`);
            if (fs.existsSync(bsFile)) {
              const bsData = JSON.parse(fs.readFileSync(bsFile, "utf8")) || {};
              delete bsData["__ss:aetheria.session"];
              delete bsData["pelican_auth_cfg"];
              delete bsData[`pelican_${id}__auth_cfg`];
              for (const bsKey of Object.keys(bsData)) {
                if (bsKey.startsWith(`pelican_${id}__nc__nightcamp.online.acct:`)) {
                  delete bsData[bsKey];
                }
              }
              writeJsonAtomic(bsFile, bsData);
            }
          } catch (_) {}
          if (profiles[idx].debugPort) {
            evalProfilePort(profiles[idx].debugPort, `(() => {
              try {
                if (window.sessionStorage) window.sessionStorage.removeItem('aetheria.session');
                localStorage.removeItem('pelican_auth_cfg');
              } catch (_) {}
              if (window.NC && window.NC.Online && typeof window.NC.Online.logout === 'function') {
                try { window.NC.Online.logout().catch(() => {}); } catch (_) {}
              }
              if (window.__authConfig) {
                window.__authConfig.username = '';
                window.__authConfig.password = '';
                window.__authConfig.charName = '';
                window.__authConfig.register = false;
                window.__authConfig.registerDone = false;
                window.__authConfig.registerError = '';
                window.__authConfig.generatedUser = true;
                window.__authConfig.userEditedAt = 0;
                window.__authConfig.verifiedLoginAt = 0;
              }
              return { success: true };
            })()`, 2500).catch(() => {});
          }
        }
        if (changesIdentity) {
          delete profiles[idx].isBanned;
          delete profiles[idx].bannedAt;
          delete profiles[idx].banReason;
          delete profiles[idx].banDismissedAt;
          delete profiles[idx].banIpBlocked;
          delete profiles[idx].bannedGroupLabel;
          delete profiles[idx].isIpDeviceBlocked;
          delete profiles[idx].ipDeviceBlockedAt;
          delete profiles[idx].ipDeviceBlockedByPid;
          delete profiles[idx].ipDeviceBlockedByName;
          delete profiles[idx].ipDeviceBlockedByChar;
          delete profiles[idx].ipDeviceBlockedGroup;
          delete profiles[idx].ipDeviceBlockedReason;
          delete profiles[idx].isJailed;
          delete profiles[idx].jailedAt;
          delete profiles[idx].jailedMap;
          delete profiles[idx].jailAutoStopped;
          delete profiles[idx].jailDismissedAt;
          delete profiles[idx].jailIpBlocked;
          delete profiles[idx].lastCharName;
          delete profiles[idx].charFirstSeenAt;
          profiles[idx].identityChangedAt = Date.now();
          recentCharCreationByProfile.set(String(id), Date.now());
        }
        saveProfiles(profiles);
        if (!wantsNewAutoRegister && passwordProvided) {
          credentials.setPassword(id, nextPassword);
        }
        const effectiveSavedEmail = userClearedEmailForSmailProRebind
          ? ""
          : String(profiles[idx].email || (String(profiles[idx].account || "").includes("@") && !/@users\.nightcamp\.invalid$/i.test(profiles[idx].account) ? profiles[idx].account : "")).trim();
        if (
          !wantsNewAutoRegister &&
          !userClearedEmailForSmailProRebind &&
          effectiveSavedEmail &&
          typeof smailproService?.recordRegisteredAccount === "function" &&
          typeof smailproService?.isKnownManagedEmail === "function" &&
          smailproService.isKnownManagedEmail(effectiveSavedEmail)
        ) {
          smailproService.recordRegisteredAccount({
            profileId: id,
            profileName: profiles[idx].name || id,
            username: profiles[idx].account || effectiveSavedEmail,
            password: nextPassword,
            email: effectiveSavedEmail,
            provider: /@(outlook|hotmail|live)\.com$/i.test(effectiveSavedEmail) ? "outlook" : "smailpro",
            charName: profiles[idx].lastCharName || profiles[idx].charName || "",
            serverName: profiles[idx].serverName || ""
          }).catch(() => {});
        }
        if (changesIdentity && wasJailedOrBanned && typeof screenProxy !== 'undefined' && screenProxy && screenProxy.isEnabled()) {
          await screenProxy.releaseProfile(id).catch(() => {});
          const isOpenNow = await clientAlreadyOpen(profiles[idx]).catch(() => false);
          if (isOpenNow) {
            await screenProxy.acquireForProfile(id, { debugPort: profiles[idx].debugPort }).catch(() => {});
          }
        }
        if (profiles[idx].debugPort) {
          setImmediate(() => authSync.syncOne(profiles[idx]).catch(() => {}));
        }
        sendJSON({ success: true, profile: profiles[idx] });
      } catch (err) {
        sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // POST /api/profiles/:id/register-now (Force immediate registration without waiting in wave queue)
  if ((req.method === "POST" || req.method === "OPTIONS") && pathname.match(/^\/api\/profiles\/[^/]+\/register-now$/)) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "*");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }
    const id = decodeURIComponent(pathname.split("/")[3] || "");
    try {
      const out = await authSync.forceRegisterNow(id);
      return sendJSON(out, out && out.success ? 200 : 400);
    } catch (err) {
      return sendJSON({ success: false, error: err.message }, 500);
    }
  }

  // GET /api/profiles/:id/whitelist (Fetch live Whitelist, Force-Sell NPC & Central Market Auto-Sell list from game client or saved profile)
  if (req.method === "GET" && pathname.match(/^\/api\/profiles\/[^/]+\/whitelist$/)) {
    const id = pathname.split("/")[3];
    const profiles = loadProfiles();
    const profile = profiles.find(p => p.id === id);
    if (!profile) return sendJSON({ success: false, error: "Profile not found" }, 404);

    const profileWL = (profile.sellConfig && typeof profile.sellConfig.whitelist === "string")
      ? profile.sellConfig.whitelist
      : (typeof profile.whitelist === "string" ? profile.whitelist : "");
    const profileFS = (profile.sellConfig && typeof profile.sellConfig.forceSellList === "string")
      ? profile.sellConfig.forceSellList
      : (typeof profile.forceSellList === "string" ? profile.forceSellList : "");
    const profileCMRules = (Array.isArray(profile.cmarketAutoSellConfig?.rules) && (profile.cmarketAutoSellConfig.rules.length > 0 || profile.cmarketAutoSellConfig.__userClearedRules))
      ? profile.cmarketAutoSellConfig.rules
      : JSON.parse(JSON.stringify(DEFAULT_CMARKET_AUTOSELL_RULES));

    const replyPayload = (wl, fsList, cmRules, online) => sendJSON({
      success: true,
      profileId: id,
      profileName: profile.name,
      whitelist: wl,
      items: wl.split(",").map(s => s.trim()).filter(Boolean),
      forceSellList: fsList,
      forceSellItems: fsList.split(",").map(s => s.trim()).filter(Boolean),
      cmarketRules: Array.isArray(cmRules) ? cmRules : [],
      isOnline: online
    });

    if (profile.debugPort) {
      const evalCode = `(() => {
        const sc = window.__sellConfig || {};
        const cm = window.__cmarketAutoSellConfig || {};
        return {
          whitelist: sc.whitelist !== undefined ? sc.whitelist : null,
          forceSellList: sc.forceSellList !== undefined ? sc.forceSellList : null,
          cmarketRules: Array.isArray(cm.rules) ? cm.rules : null
        };
      })()`;
      const evalUrl = `http://127.0.0.1:${profile.debugPort}/api/eval?code=` + encodeURIComponent(evalCode);
      let responded = false;
      const reqTimer = setTimeout(() => {
        if (responded) return;
        responded = true;
        replyPayload(profileWL, profileFS, profileCMRules, false);
      }, 1200);

      http.get(evalUrl, (cRes) => {
        let d = "";
        cRes.setEncoding('utf8');
        cRes.on("data", c => d += c);
        cRes.on("end", () => {
          if (responded) return;
          responded = true;
          clearTimeout(reqTimer);
          try {
            const parsed = JSON.parse(d);
            const resObj = (parsed.result && typeof parsed.result === "object") ? parsed.result : null;
            const liveWL = resObj && resObj.whitelist !== null && resObj.whitelist !== undefined
              ? String(resObj.whitelist)
              : ((typeof parsed.result === "string") ? parsed.result : profileWL);
            const liveFS = resObj && resObj.forceSellList !== null && resObj.forceSellList !== undefined
              ? String(resObj.forceSellList)
              : profileFS;
            const liveCM = resObj && Array.isArray(resObj.cmarketRules)
              ? resObj.cmarketRules
              : profileCMRules;
            profile.whitelist = liveWL;
            profile.forceSellList = liveFS;
            if (!profile.sellConfig) profile.sellConfig = {};
            profile.sellConfig.whitelist = liveWL;
            profile.sellConfig.forceSellList = liveFS;
            profile.cmarketAutoSellConfig = Object.assign({}, profile.cmarketAutoSellConfig || {}, { rules: liveCM });
            saveProfiles(profiles);
            replyPayload(liveWL, liveFS, liveCM, true);
          } catch(e) {
            replyPayload(profileWL, profileFS, profileCMRules, false);
          }
        });
      }).on("error", () => {
        if (responded) return;
        responded = true;
        clearTimeout(reqTimer);
        replyPayload(profileWL, profileFS, profileCMRules, false);
      });
      return;
    }

    return replyPayload(profileWL, profileFS, profileCMRules, false);
  }

  // PUT /api/profiles/:id/whitelist (Update whitelist / forceSellList / cmarketRules & sync live to clients)
  if (req.method === "PUT" && pathname.match(/^\/api\/profiles\/[^/]+\/whitelist$/)) {
    const id = pathname.split("/")[3];
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body);
        const profiles = loadProfiles();
        const profile = profiles.find(p => p.id === id);
        if (!profile) return sendJSON({ success: false, error: "Profile not found" }, 404);

        const mode = String(payload.mode || "both");
        const updateWL = payload.whitelist !== undefined && (mode === "both" || mode === "all" || mode === "whitelist");
        const updateFS = payload.forceSellList !== undefined && (mode === "both" || mode === "all" || mode === "forceSell");
        const updateCM = Array.isArray(payload.cmarketRules) && (mode === "all" || mode === "cmarket");

        const newWhitelist = updateWL ? String(payload.whitelist || "") : (profile.whitelist || (profile.sellConfig && profile.sellConfig.whitelist) || "");
        const newForceSellList = updateFS ? String(payload.forceSellList || "") : ((profile.sellConfig && profile.sellConfig.forceSellList) || profile.forceSellList || "");
        const newCMRules = updateCM ? mergeCMarketRulesDedup([], payload.cmarketRules) : (Array.isArray(profile.cmarketAutoSellConfig?.rules) ? profile.cmarketAutoSellConfig.rules : []);
        const mergeCMTargets = payload.cmarketCopyMode !== "replace";

        const applyRecordToProfile = (p, mergeCM = false) => {
          if (!p.sellConfig) p.sellConfig = {};
          if (updateWL) {
            p.whitelist = newWhitelist;
            p.sellConfig.whitelist = newWhitelist;
          }
          if (updateFS) {
            p.forceSellList = newForceSellList;
            p.sellConfig.forceSellList = newForceSellList;
          }
          if (updateCM) {
            const existingRules = (Array.isArray(p.cmarketAutoSellConfig?.rules) && (p.cmarketAutoSellConfig.rules.length > 0 || p.cmarketAutoSellConfig.__userClearedRules))
              ? p.cmarketAutoSellConfig.rules
              : JSON.parse(JSON.stringify(DEFAULT_CMARKET_AUTOSELL_RULES));
            const nextRules = mergeCM
              ? mergeCMarketRulesDedup(existingRules, JSON.parse(JSON.stringify(newCMRules)))
              : JSON.parse(JSON.stringify(newCMRules));
            p.cmarketAutoSellConfig = Object.assign({}, p.cmarketAutoSellConfig || {}, {
              rules: nextRules,
              __userClearedRules: nextRules.length === 0
            });
          }
        };

        applyRecordToProfile(profile, false);

        const syncToLiveClient = async (p, syncWL, syncFS, syncCM, mergeCM = false) => {
          if (!p.debugPort) return;
          const sellPatch = {};
          if (syncWL) sellPatch.whitelist = newWhitelist;
          if (syncFS) sellPatch.forceSellList = newForceSellList;
          const code = `(() => {
            try {
              if (${Boolean(syncWL || syncFS)}) {
                const sp = ${JSON.stringify(sellPatch)};
                if (typeof window.__setSellConfig === 'function') {
                  window.__setSellConfig(sp);
                } else {
                  if (!window.__sellConfig) window.__sellConfig = {};
                  Object.assign(window.__sellConfig, sp);
                  try { localStorage.setItem('pelican_nc_sell_cfg', JSON.stringify(window.__sellConfig)); } catch (_) {}
                }
                const wlEl = document.getElementById('p-sell-whitelist');
                if (wlEl && sp.whitelist !== undefined) wlEl.value = sp.whitelist;
                const fsEl = document.getElementById('p-sell-forcesell') || document.getElementById('p-sell-force-list');
                if (fsEl && sp.forceSellList !== undefined) fsEl.value = sp.forceSellList;
              }
              if (${Boolean(syncCM)}) {
                const rules = ${JSON.stringify(newCMRules)};
                const shouldMerge = ${Boolean(mergeCM)};
                if (typeof window.__setCMarketAutoSellConfig === 'function') {
                  window.__setCMarketAutoSellConfig({ rules }, shouldMerge);
                } else {
                  if (!window.__cmarketAutoSellConfig) window.__cmarketAutoSellConfig = { enabled: false, rules: [] };
                  if (shouldMerge) {
                    const out = [];
                    const seenIds = new Set();
                    const seenNames = new Set();
                    const addIfNew = (r) => {
                      if (!r || typeof r !== 'object') return;
                      const idKey = String(r.itemId || '').trim().toLowerCase();
                      const nmKey = String(r.itemName || '').trim().toLowerCase();
                      if (!idKey && !nmKey) return;
                      if ((idKey && seenIds.has(idKey)) || (nmKey && seenNames.has(nmKey))) return;
                      if (idKey) seenIds.add(idKey);
                      if (nmKey) seenNames.add(nmKey);
                      out.push(r);
                    };
                    (window.__cmarketAutoSellConfig.rules || []).forEach(addIfNew);
                    rules.forEach(addIfNew);
                    window.__cmarketAutoSellConfig.rules = out;
                  } else {
                    window.__cmarketAutoSellConfig.rules = rules;
                  }
                  try { localStorage.setItem('pelican_nc_cmarket_autosell', JSON.stringify(window.__cmarketAutoSellConfig)); } catch (_) {}
                }
              }
              if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
            } catch (_) {}
            return { success: true };
          })()`;
          await evalProfilePort(p.debugPort, code, 5000).catch(() => {});
        };

        await syncToLiveClient(profile, updateWL, updateFS, updateCM, false);

        let copiedTargetsCount = 0;
        if (Array.isArray(payload.targets) && payload.targets.length > 0) {
          for (const targetId of payload.targets) {
            const targetProfile = profiles.find(p => p.id === targetId);
            if (targetProfile) {
              const isOther = targetProfile.id !== profile.id;
              applyRecordToProfile(targetProfile, isOther && mergeCMTargets);
              await syncToLiveClient(targetProfile, updateWL, updateFS, updateCM, isOther && mergeCMTargets);
              if (isOther) copiedTargetsCount++;
            }
          }
        }

        saveProfiles(profiles);
        const listLabel = mode === "cmarket"
          ? `List ตลาดกลาง (Auto-Sell · ${mergeCMTargets ? "เพิ่มเฉพาะที่ยังไม่มี ไม่ซ้ำ" : "เขียนทับทั้งหมด"})`
          : (updateFS && !updateWL ? "รายการบังคับขาย NPC" : (updateWL && !updateFS ? "Whitelist (ห้ามขาย)" : "Whitelist + บังคับขาย NPC + List ตลาดกลาง"));
        sendJSON({
          success: true,
          whitelist: newWhitelist,
          items: newWhitelist.split(",").map(s => s.trim()).filter(Boolean),
          forceSellList: newForceSellList,
          forceSellItems: newForceSellList.split(",").map(s => s.trim()).filter(Boolean),
          cmarketRules: newCMRules,
          copiedTargetsCount,
          message: copiedTargetsCount > 0
            ? `คัดลอก ${listLabel} ไปยัง ${copiedTargetsCount} จอเรียบร้อยแล้ว!`
            : `บันทึกและซิงค์ ${listLabel} สำหรับจอนี้เรียบร้อยแล้ว!`
        });
      } catch (err) {
        sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // POST /api/profiles/recover (Manual / explicit auto-recovery trigger — local evidence first, then central server backup)
  if (req.method === "POST" && pathname === "/api/profiles/recover") {
    await recoverAndEnrichProfilesFromBrowserAndLocal().catch(() => {});
    const recovered = recoverProfilesFromLocalEvidence();
    if (recovered && recovered.length > 0) {
      saveProfiles(recovered);
      await recoverAndEnrichProfilesFromBrowserAndLocal().catch(() => {});
      const enriched = loadProfiles() || recovered;
      return sendJSON({ success: true, source: "local", recoveredCount: enriched.length, profiles: enriched });
    }
    const cloud = await restoreProfilesFromCentral();
    if (cloud && cloud.success && cloud.restoredProfiles > 0) {
      await recoverAndEnrichProfilesFromBrowserAndLocal().catch(() => {});
      const fresh = loadProfiles();
      return sendJSON({ success: true, source: "cloud", recoveredCount: cloud.restoredProfiles, restoredCredentials: cloud.restoredCredentials, profiles: fresh });
    }
    return sendJSON({ success: false, recoveredCount: 0, error: "ไม่พบข้อมูลโปรไฟล์สำรองในโฟลเดอร์นี้หรือบนเซิร์ฟเวอร์" }, 404);
  }

  // GET /api/profiles/export-backup (Export all local profiles + credentials + Server + per-client Bot Configs as JSON)
  if (req.method === "GET" && pathname === "/api/profiles/export-backup") {
    if (browserMode && typeof browserMode.flushAllClientStorage === "function") {
      await browserMode.flushAllClientStorage(2500).catch(() => {});
    }
    const payload = buildLocalProfileBackupPayload({ includeBotStorage: true });
    const isDownload = parsedUrl.searchParams.get("download") === "1" || parsedUrl.searchParams.get("download") === "true";
    if (isDownload) {
      const deviceName = getEffectiveDeviceNickname() || os.hostname() || "PC";
      const safeDev = String(deviceName).replace(/[^a-zA-Z0-9ก-๙_-]/g, "_") || "PC";
      const dateTag = new Date().toISOString().slice(0, 10);
      const filename = `PmheeNightcamp_Backup_${safeDev}_${dateTag}.json`;
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`
      });
      return res.end(JSON.stringify(payload, null, 2));
    }
    return sendJSON({ success: true, backup: payload });
  }

  // POST /api/profiles/import-backup (Import backup JSON exported from Admin Console or Manager, or parsed .txt)
  if (req.method === "POST" && pathname === "/api/profiles/import-backup") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        const parsed = JSON.parse(body || "{}");
        const target = (parsed && parsed.backup && typeof parsed.backup === "object") ? parsed.backup : parsed;
        const result = applyProfileBackupPayload(target, {
          explicitUserImport: true,
          replaceExisting: Boolean(parsed && parsed.replaceExisting)
        });
        if (result.restoredProfiles === 0) {
          return sendJSON({ success: false, error: "ไม่พบรายการโปรไฟล์ในไฟล์สำรองที่เลือก" }, 400);
        }
        scheduleCentralProfileBackupSync(1000);
        return sendJSON({
          success: true,
          restoredProfiles: result.restoredProfiles,
          totalProfiles: result.totalProfiles,
          restoredCredentials: result.restoredCredentials,
          restoredServers: result.restoredServers,
          restoredConfigs: result.restoredConfigs,
          profiles: loadProfiles()
        });
      } catch (err) {
        return sendJSON({ success: false, error: "ไฟล์สำรองไม่ถูกต้อง: " + err.message }, 400);
      }
    });
    return;
  }

  // POST /api/profiles/sync-cloud-backup (Force immediate sync of profiles + ID/Pass to central server)
  if (req.method === "POST" && pathname === "/api/profiles/sync-cloud-backup") {
    const resSync = await syncProfileBackupToCentral();
    return sendJSON({ success: Boolean(resSync && resSync.success), result: resSync });
  }

  // POST /api/profiles/bulk-delete (Delete selected profiles or all profiles at once)
  if (req.method === "POST" && pathname === "/api/profiles/bulk-delete") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const parsed = JSON.parse(body || "{}");
        const profiles = loadProfiles();
        const deleteAll = parsed.deleteAll === true;
        const targetIds = deleteAll
          ? profiles.map(p => String(p.id))
          : (Array.isArray(parsed.ids) ? parsed.ids.map(String).filter(Boolean) : []);
        const targetSet = new Set(targetIds);
        if (targetSet.size === 0) {
          return sendJSON({ success: false, error: "กรุณาเลือกโปรไฟล์ที่ต้องการลบอย่างน้อย 1 โปรไฟล์" }, 400);
        }

        const toDelete = profiles.filter(p => targetSet.has(String(p.id)));
        const remaining = profiles.filter(p => !targetSet.has(String(p.id)));
        const deletedIds = toDelete.map(p => String(p.id));

        recordDeletedProfileIds(deletedIds);

        for (const id of deletedIds) {
          screenProxy.releaseProfile(id, "deleted").catch(() => {});
          try { credentials.setPassword(id, ""); } catch (_) {}
          try {
            const bsFile = path.join(SESSIONS_DIR, "_browser_storage", `${id}.json`);
            if (fs.existsSync(bsFile)) fs.unlinkSync(bsFile);
          } catch (_) {}
          if (browserMode.isOpen(id)) {
            await browserMode.stop(id).catch(() => {});
          }
          if (runningProcesses[id] && isProcessAlive(runningProcesses[id].pid)) {
            try { process.kill(runningProcesses[id].pid, "SIGTERM"); } catch (e) {}
            delete runningProcesses[id];
          }
          delete windowStates[id];
        }

        saveProfiles(remaining, { allowEmpty: true });
        try { browserMode.pruneDeletedProfilesFromCustomGroups?.(remaining.map(p => p.id)); } catch (_) {}
        screenProxy.reserveCustomIpGroupsNow?.().catch(() => {});
        try { writeJsonAtomic(PROFILES_BACKUP_FILE, remaining); } catch (_) {}
        scheduleCentralProfileBackupSync(1000);
        return sendJSON({
          success: true,
          deletedCount: deletedIds.length,
          remainingCount: remaining.length,
          deletedIds
        });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // 4. DELETE /api/profiles/:id
  if (req.method === "DELETE" && pathname.match(/^\/api\/profiles\/[^/]+$/)) {
    const id = pathname.split("/")[3];
    const profiles = loadProfiles();
    const idx = profiles.findIndex(p => p.id === id);
    if (idx === -1) return sendJSON({ success: false, error: "Profile not found" }, 404);

    screenProxy.releaseProfile(id, "deleted").catch(() => {});
    recordDeletedProfileId(id);
    try { credentials.setPassword(id, ""); } catch (_) {}
    try {
      const bsFile = path.join(SESSIONS_DIR, "_browser_storage", `${id}.json`);
      if (fs.existsSync(bsFile)) fs.unlinkSync(bsFile);
    } catch (_) {}
    if (browserMode.isOpen(id)) {
      await browserMode.stop(id).catch(() => {});
    }
    // Stop process if running
    if (runningProcesses[id] && isProcessAlive(runningProcesses[id].pid)) {
      try { process.kill(runningProcesses[id].pid, "SIGTERM"); } catch (e) {}
      delete runningProcesses[id];
    }
    delete windowStates[id];

    profiles.splice(idx, 1);
    saveProfiles(profiles, { allowEmpty: true });
    try { browserMode.pruneDeletedProfilesFromCustomGroups?.(profiles.map(p => p.id)); } catch (_) {}
    screenProxy.reserveCustomIpGroupsNow?.().catch(() => {});
    try { writeJsonAtomic(PROFILES_BACKUP_FILE, profiles); } catch (_) {}
    scheduleCentralProfileBackupSync(1000);
    return sendJSON({ success: true });
  }

  // EMAIL REGISTRATION & OTP SETTINGS (Built-in Outlook Browser vs SmailPro API + Central Deduplication)
  if (req.method === "GET" && pathname === "/api/email-reg/status") {
    return sendJSON({
      success: true,
      ...smailproService.getStatusSummary()
    });
  }
  if (req.method === "POST" && pathname === "/api/email-reg/settings") {
    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", () => {
      try {
        const parsed = JSON.parse(body || "{}");
        const prev = smailproService.loadSettings();
        const saved = smailproService.saveSettings(parsed);
        if (prev.mode !== saved.mode || prev.enabled !== saved.enabled) {
          authSync.resetAllPendingRegistrations?.();
          setImmediate(() => authSync.tick().catch(() => {}));
        }
        return sendJSON({
          success: true,
          ...smailproService.getStatusSummary()
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }
  if (req.method === "POST" && pathname === "/api/email-reg/test-smailpro") {
    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", async () => {
      try {
        const parsed = JSON.parse(body || "{}");
        const resTest = await smailproService.testApiKey(parsed);
        return sendJSON(resTest);
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }
  if (req.method === "POST" && pathname === "/api/email-reg/smailpro-web-open") {
    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", async () => {
      try {
        const parsed = JSON.parse(body || "{}");
        const resOpen = await smailproService.openWebLoginWindow(parsed);
        return sendJSON({
          ...resOpen,
          ...smailproService.getStatusSummary()
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }
  if (req.method === "POST" && pathname === "/api/email-reg/smailpro-web-check") {
    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", async () => {
      try {
        const parsed = JSON.parse(body || "{}");
        const resCheck = await smailproService.checkWebSession(parsed);
        return sendJSON({
          ...resCheck,
          ...smailproService.getStatusSummary()
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }
  if (req.method === "POST" && pathname === "/api/email-reg/smailpro-web-test") {
    let body = "";
    req.on("data", chunk => { body += chunk; });
    req.on("end", async () => {
      try {
        const parsed = JSON.parse(body || "{}");
        const resTest = await smailproService.testWebCreate(parsed);
        return sendJSON({
          ...resTest,
          ...smailproService.getStatusSummary()
        });
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }
  if (req.method === "GET" && pathname === "/api/email-reg/export-txt") {
    const txt = smailproService.exportAccountsText();
    res.writeHead(200, {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": 'attachment; filename="Nightcamp_Registered_Emails.txt"',
      "Cache-Control": "no-store"
    });
    res.end(txt);
    return;
  }

  // 5. POST /api/profiles/:id/launch
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/launch$/)) {
    const id = pathname.split("/")[3];
    const profilesForLaunch = loadAllRuntimeProfiles();
    const p0 = profilesForLaunch.find(p => p.id === id);
    if (!p0) return sendJSON({ success: false, error: "Profile not found" }, 404);
    // already open (also after a Manager restart, or as the other kind of window): bring it up, don't open a 2nd
    if (!browserMode.isOpen(id) && await clientAlreadyOpen(p0)) {
      http.get(`http://127.0.0.1:${p0.debugPort}/api/window?action=top`, r => r.resume()).on("error", () => {});
      return sendJSON({ success: true, message: "จอนี้เปิดอยู่แล้ว", alreadyOpen: true });
    }
    const alreadyRunning = !isBrowserMode() && runningProcesses[id] && isProcessAlive(runningProcesses[id].pid);
    const profile = (!alreadyRunning && !browserMode.isOpen(id)) ? await ensureUsableDebugPort(id) : loadAllRuntimeProfiles().find(p => p.id === id);

    if (isBrowserMode()) {
      browserMode.launch(profile)
        .then(r => {
          if (r && r.alreadyOpen) scriptCoordinator.cycle?.().catch(() => {});
          else setTimeout(() => scriptCoordinator.cycle?.().catch(() => {}), 2500);
          if (profile.autoRegister || profile.loginSyncPending) {
            setImmediate(() => authSync.syncOne(loadAllRuntimeProfiles().find(x => x.id === profile.id) || profile).catch(() => {}));
            setTimeout(() => authSync.syncOne(loadAllRuntimeProfiles().find(x => x.id === profile.id) || profile).catch(() => {}), 2500);
            setTimeout(() => authSync.syncOne(loadAllRuntimeProfiles().find(x => x.id === profile.id) || profile).catch(() => {}), 5500);
          }
          sendJSON(r);
        })
        .catch(e => sendJSON({ success: false, error: `เปิดในเบราว์เซอร์ไม่สำเร็จ: ${e.message}` }, 500));
      return;
    }

    if (runningProcesses[id] && isProcessAlive(runningProcesses[id].pid)) {
      return sendJSON({ success: true, message: "Client is already running", pid: runningProcesses[id].pid });
    }

    const sessionDir = path.join(SESSIONS_DIR, profile.id);
    if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

    const launchProblem = gameLaunchProblem();
    if (launchProblem) return sendJSON({ success: false, error: launchProblem }, 500);

    const protectedPilot=!!scriptCoordinator.profileScriptSource(profile.id);
    if(protectedPilot&&!installer.checkStatus().protectedScriptCapable)return sendJSON({success:false,code:'PROTECTED_LOADER_UPDATE_REQUIRED',error:'จอทดลอง Electron ต้องอัปเดตผ่านปุ่ม สคริปต์เกม ก่อน (loader 1.0.7) จากนั้นเปิดเฉพาะจอทดลองใหม่ จออื่นไม่ต้องปิด'},409);
    let proxyArgs = [];
    if (screenProxy.isEnabled()) {
      let tunnelInfo = null;
      try {
        tunnelInfo = await screenProxy.acquireForProfile(profile.id, { debugPort: profile.debugPort });
      } catch (e) {
        return sendJSON({ success: false, error: `ไม่สามารถจอง Proxy IP ได้ (${e.message}) — บล็อคการเปิดจอผ่านเน็ตบ้านอัตโนมัติ` }, 503);
      }
      if (!tunnelInfo || !tunnelInfo.proxyServerUrl || !tunnelInfo.lease || !tunnelInfo.lease.assigned) {
        return sendJSON({
          success: false,
          error: tunnelInfo?.error || 'ไม่สามารถจอง Proxy IP สำหรับจอนี้ได้ ระบบบล็อคการเปิดจอผ่านเน็ตบ้านอัตโนมัติ'
        }, 503);
      }
      proxyArgs = [
        `--proxy-server=${tunnelInfo.proxyServerUrl}`,
        "--proxy-bypass-list=127.0.0.1;localhost"
      ];
    }
    const args = [
      ...(protectedPilot?['--pmhee-protected-script']:[]),
      ...proxyArgs,
      `--user-data-dir=${sessionDir}`,
      `--profile-name=${encodeURIComponent(profile.name)}`,
      `--debug-port=${profile.debugPort || 48876}`,
      "--multi-instance"
    ];

    try {
      const child = spawn(getGameExe(), args, {
        cwd: path.dirname(getGameExe()),
        detached: true,
        stdio: "ignore",
        windowsHide: false
      });
      child.unref();

      runningProcesses[id] = {
        pid: child.pid,
        startTime: Date.now()
      };

      console.log(`[PmheeAether Manager] 🚀 Launched client "${profile.name}" (PID: ${child.pid}, Port: ${profile.debugPort})`);
      if (profile.autoRegister || profile.loginSyncPending) {
        setImmediate(() => authSync.syncOne(loadProfiles().find(x => x.id === profile.id) || profile).catch(() => {}));
        setTimeout(() => authSync.syncOne(loadProfiles().find(x => x.id === profile.id) || profile).catch(() => {}), 3500);
      }
      return sendJSON({ success: true, pid: child.pid, port: profile.debugPort, movedFromPort: profile.movedFromPort });
    } catch (err) {
      return sendJSON({ success: false, error: err.message }, 500);
    }
  }

  // 6. POST /api/profiles/:id/stop
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/stop$/)) {
    const id = pathname.split("/")[3];
    userManualStopAtByProfile.set(id, Date.now());
    delayLaunchProfileTracker.delete(id);
    await stopSingleProfile(id).catch(() => {});
    return sendJSON({ success: true });
  }

  // 7. POST /api/launch-all
  if (req.method === "POST" && pathname === "/api/launch-all") {
    let reqData = {};
    try {
      let rawBody = "";
      for await (const chunk of req) {
        rawBody += chunk;
        if (Buffer.byteLength(rawBody, "utf8") > 65536) {
          reqData = null;
          break;
        }
      }
      if (reqData === null) {
        return sendJSON({ success: false, error: "Request body too large" }, 413);
      }
      if (rawBody && rawBody.trim()) {
        reqData = JSON.parse(rawBody);
      }
    } catch (e) {
      return sendJSON({ success: false, error: "Invalid JSON body" }, 400);
    }
    const allProfiles = loadProfiles();
    const filterSet = (reqData && Array.isArray(reqData.profileIds))
      ? new Set(reqData.profileIds.map(String))
      : null;
    const targetProfiles = filterSet
      ? allProfiles.filter(p => filterSet.has(String(p.id)))
      : allProfiles;
    const openFlags = await Promise.all(targetProfiles.map(p => clientAlreadyOpen(p)));
    const skipped = targetProfiles.filter((p, i) => openFlags[i]).map(p => p.name);
    const toOpen = targetProfiles.filter((p, i) => !openFlags[i]);

    const interleaveProfilesByProxyIp = list => {
      if (!Array.isArray(list) || list.length <= 1 || !screenProxy.isEnabled()) return list;
      const groups = new Map();
      for (const p of list) {
        const snap = screenProxy.getProfileLeaseSnapshot(p.id);
        const key = (snap && snap.active && (snap.ip || snap.proxyHost))
          ? String(snap.ip || snap.proxyHost).toLowerCase()
          : `__unassigned_${p.id}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(p);
      }
      if (groups.size <= 1) return list;
      const buckets = Array.from(groups.values());
      const out = [];
      let round = 0;
      while (out.length < list.length) {
        let added = false;
        for (const b of buckets) {
          if (round < b.length) {
            out.push(b[round]);
            added = true;
          }
        }
        if (!added) break;
        round++;
      }
      return out;
    };

    if (isBrowserMode()) {
      (async () => {
        // Re-sync existing open browser targets ONCE before batch launch instead of 30x inside launchOnce
        await browserMode.rediscover?.().catch(() => {});
        const stillToOpen = [];
        for (const p of toOpen) {
          if (browserMode.isOpen(p.id)) skipped.push(p.name);
          else stillToOpen.push(p);
        }
        if (screenProxy.isEnabled() && stillToOpen.length > 0) {
          await screenProxy.acquireLeasesForProfiles(stillToOpen.map(p => p.id)).catch(() => {});
          // Pre-warm local daemon tunnels in parallel so each launch is immediate
          await mapWithConcurrency(stillToOpen, 8, async (p) => {
            try { await screenProxy.ensureProfileTunnel(p.id, p.debugPort); } catch (_) {}
          }).catch(() => {});
        }
        const orderedToOpen = interleaveProfilesByProxyIp(stillToOpen);
        const launched = [], failed = [];
        for (let i = 0; i < orderedToOpen.length; i++) {
          const p0 = orderedToOpen[i];
          if (!TEST_INSTANCE && i > 0) {
            await new Promise(r => setTimeout(r, 350 + Math.floor(Math.random() * 250)));
          }
          const p = (await ensureUsableDebugPort(p0.id)) || p0;
          try {
            const r = await browserMode.launch(p, { skipRediscover: true, fastNavigate: true });
            if (r && r.alreadyOpen) {
              scriptCoordinator.cycle?.().catch(() => {});
              if (!r.recovered) skipped.push(p.name);
              else launched.push({ id: p.id, name: p.name });
            } else {
              launched.push({ id: p.id, name: p.name });
            }
            if (p.autoRegister || p.loginSyncPending) {
              setImmediate(() => authSync.syncOne(loadProfiles().find(x => x.id === p.id) || p).catch(() => {}));
            }
          }
          catch (e) { failed.push(`${p.name}: ${e.message}`); }
        }
        if (launched.length > 0) {
          setTimeout(() => scriptCoordinator.cycle?.().catch(() => {}), 2500);
          setTimeout(() => authSync.tick().catch(() => {}), 3800);
          setTimeout(() => authSync.tick().catch(() => {}), 7500);
        }
        sendJSON({ success: failed.length === 0, launched, skipped, error: failed.length ? failed.join('\n') : undefined });
      })();
      return;
    }
    const launchProblem = gameLaunchProblem();
    if (launchProblem) return sendJSON({ success: false, error: launchProblem }, 500);
    if (screenProxy.isEnabled() && toOpen.length > 0) {
      await screenProxy.acquireLeasesForProfiles(toOpen.map(p => p.id)).catch(() => {});
    }
    const orderedToOpen = interleaveProfilesByProxyIp(toOpen);
    const electronNextSpawnByIp = new Map();
    const launched = [], failed = [];
    for (let i = 0; i < orderedToOpen.length; i++) {
      const p0 = orderedToOpen[i];
      if (!TEST_INSTANCE && i > 0) {
        await new Promise(r => setTimeout(r, 1300 + Math.floor(Math.random() * 600)));
      }
      const p = (await ensureUsableDebugPort(p0.id)) || p0;
      const sessionDir = path.join(SESSIONS_DIR, p.id);
      if (!fs.existsSync(sessionDir)) fs.mkdirSync(sessionDir, { recursive: true });

      const protectedPilot=!!scriptCoordinator.profileScriptSource(p.id);
      if(protectedPilot&&!installer.checkStatus().protectedScriptCapable){failed.push(p.name+': ต้องอัปเดต สคริปต์เกม เป็น loader 1.0.7 ก่อนเปิดจอทดลอง');continue;}
      let proxyArgs = [];
      let assignedIpKey = '';
      if (screenProxy.isEnabled()) {
        let tunnelInfo = null;
        try {
          tunnelInfo = await screenProxy.acquireForProfile(p.id, { debugPort: p.debugPort });
        } catch (e) {
          failed.push(`${p.name}: จอง Proxy IP ไม่สำเร็จ (${e.message})`);
          continue;
        }
        if (!tunnelInfo || !tunnelInfo.proxyServerUrl || !tunnelInfo.lease || !tunnelInfo.lease.assigned) {
          failed.push(`${p.name}: ${tunnelInfo?.error || 'ไม่มี Proxy IP ว่างในคิว (บล็อคการเปิดผ่านเน็ตบ้าน)'}`);
          continue;
        }
        assignedIpKey = String(tunnelInfo.lease.ip || tunnelInfo.lease.proxyHost || '').toLowerCase();
        proxyArgs = [
          `--proxy-server=${tunnelInfo.proxyServerUrl}`,
          "--proxy-bypass-list=127.0.0.1;localhost"
        ];
      }
      if (!TEST_INSTANCE && assignedIpKey) {
        const nowMs = Date.now();
        const readyAt = electronNextSpawnByIp.get(assignedIpKey) || 0;
        const waitMs = Math.max(0, readyAt - nowMs);
        electronNextSpawnByIp.set(assignedIpKey, Math.max(nowMs, readyAt) + 6800 + Math.floor(Math.random() * 2400));
        if (waitMs > 0) await new Promise(r => setTimeout(r, waitMs));
      }
      const args = [
        ...(protectedPilot?['--pmhee-protected-script']:[]),
        ...proxyArgs,
        `--user-data-dir=${sessionDir}`,
        `--profile-name=${encodeURIComponent(p.name)}`,
        `--debug-port=${p.debugPort || 48876}`,
        "--multi-instance"
      ];
      try {
        const child = spawn(getGameExe(), args, { cwd: path.dirname(getGameExe()), detached: true, stdio: "ignore", windowsHide: false });
        child.unref();
        runningProcesses[p.id] = { pid: child.pid, startTime: Date.now() };
        launched.push({ id: p.id, name: p.name, pid: child.pid });
        if (p.autoRegister || p.loginSyncPending) {
          setImmediate(() => authSync.syncOne(loadProfiles().find(x => x.id === p.id) || p).catch(() => {}));
        }
      } catch (e) {}
    }
    if (launched.length > 0) {
      setTimeout(() => authSync.tick().catch(() => {}), 4000);
      setTimeout(() => authSync.tick().catch(() => {}), 8000);
    }
    return sendJSON({ success:failed.length===0, launched, skipped, error:failed.length?failed.join('\n'):undefined });
  }

  // 8. POST /api/stop-all
  if (req.method === "POST" && pathname === "/api/stop-all") {
    lastUserStopAllAt = Date.now();
    delayLaunchProfileTracker.clear();
    if (delayLaunchQueueState.active) {
      cancelDelayLaunchQueue("ผู้ใช้งานกดปุ่มปิดทุกจอ");
    }
    await stopAllProfiles().catch(() => {});
    return sendJSON({ success: true });
  }

  // 9. POST /api/tile-windows (Arrange Windows side-by-side, grid, or shrink)
  if (req.method === "POST" && pathname === "/api/tile-windows") {
    const reqLayout = parsedUrl.searchParams.get("layout");
    const layout = ["side", "grid", "compact", "shrink", "custom"].includes(reqLayout) ? reqLayout : "grid"; // only known values reach the PowerShell script
    // "custom": a fixed cols x rows grid (e.g. 4x4) filled left to right, top to bottom; with more windows
    // than cells, window cells+1 goes back on cell 1 (stacked on top of window 1), and so on
    const gridCols = Math.max(1, Math.min(10, parseInt(parsedUrl.searchParams.get("cols")) || 3));
    const gridRows = Math.max(1, Math.min(10, parseInt(parsedUrl.searchParams.get("rows")) || 3));
    const browserOpen = loadProfiles().filter(p => browserMode.isOpen(p.id));
    if (browserOpen.length) {
      const scr = await runPowerShell("Add-Type -AssemblyName System.Windows.Forms; $a=[System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; Write-Output \"$($a.Width)x$($a.Height)\"");
      const m = String((scr && (scr.stdout || scr.output)) || '').match(/(\d+)x(\d+)/);
      const sw = m ? Number(m[1]) : 1920, sh = m ? Number(m[2]) : 1040;
      const n = browserOpen.length;
      const cols = layout === 'custom' ? gridCols : (layout === 'side' || n <= 2 ? n : (n <= 4 ? 2 : n <= 9 ? 3 : 4));
      const rows = layout === 'custom' ? gridRows : Math.ceil(n / cols);
      const w = Math.floor(sw / cols), h = Math.floor(sh / rows);
      browserOpen.forEach((p, i) => {
        const cell = i % (cols * rows);
        const x = (cell % cols) * w, y = Math.floor(cell / cols) * h;
        http.get(`http://127.0.0.1:${p.debugPort}/api/window?action=set-bounds&x=${x}&y=${y}&w=${w}&h=${h}`, () => {}).on('error', () => {});
      });
      return sendJSON({ success: true });
    }
    
    const pidOrder = loadProfiles().map(p => runningProcesses[p.id] && isProcessAlive(runningProcesses[p.id].pid) ? Number(runningProcesses[p.id].pid) : 0).filter(Boolean).join(",");
    const psScript = `
      Add-Type @"
        using System;
        using System.Runtime.InteropServices;
        public class WinPos {
          [DllImport("user32.dll")]
          public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);
          [DllImport("user32.dll")]
          public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
          [DllImport("user32.dll")]
          public static extern bool SetForegroundWindow(IntPtr hWnd);
        }
"@
      Add-Type -AssemblyName System.Windows.Forms
      # same order as the profile list (windows started by this Manager), the rest after them
      $order = @(${pidOrder})
      $procs = @(Get-Process -Name "Aetheria Online" -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Sort-Object @{ Expression = { $k = [array]::IndexOf($order, $_.Id); if ($k -lt 0) { 100000 } else { $k } } }, MainWindowTitle)
      $count = $procs.Count
      if ($count -gt 0) {
        $screen = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
        $sw = $screen.Width
        $sh = $screen.Height
        for ($i = 0; $i -lt $count; $i++) {
          $h = $procs[$i].MainWindowHandle
          [WinPos]::ShowWindow($h, 9)
          if ('${layout}' -eq 'custom') {
            $cols = ${gridCols}
            $rows = ${gridRows}
            $cell = $i % ($cols * $rows)
            $w = [int][Math]::Floor($sw / $cols)
            $h_h = [int][Math]::Floor($sh / $rows)
            [WinPos]::MoveWindow($h, ($cell % $cols) * $w, [Math]::Floor($cell / $cols) * $h_h, $w, $h_h, $true)
          } elseif ('${layout}' -eq 'side' -or $count -le 2) {
            $w = [int]($sw / $count)
            $x = $i * $w
            [WinPos]::MoveWindow($h, $x, 0, $w, $sh, $true)
          } else {
            # Fit every window on screen: 3-4 -> 2x2, 5-6 -> 3x2, 7-9 -> 3x3, 10+ -> 4 columns
            if ($count -le 4) { $cols = 2 } elseif ($count -le 9) { $cols = 3 } else { $cols = 4 }
            $rows = [Math]::Ceiling($count / $cols)
            $w = [int][Math]::Floor($sw / $cols)
            $h_h = [int][Math]::Floor($sh / $rows)
            $col = $i % $cols
            $row = [Math]::Floor($i / $cols)
            $x = $col * $w
            $y = $row * $h_h
            [WinPos]::MoveWindow($h, $x, $y, $w, $h_h, $true)
          }
        }
      }
    `;

    runPowerShell(psScript).then(r => sendJSON({ success: r.success }));
    return;
  }

  // POST /api/toggle-all-windows (Toggle Smart Zero-Render Mode across all game windows)
  if (req.method === "POST" && pathname === "/api/toggle-all-windows") {
    allWindowsHidden = !allWindowsHidden;
    const profiles = loadProfiles();
    await Promise.all(profiles.map(async p => {
      windowStates[p.id] = { isHidden: allWindowsHidden, zeroRender: allWindowsHidden, updatedAt: Date.now() };
      if (p.debugPort) {
        clientStateCacheByPort.delete(p.debugPort);
        if (!allWindowsHidden) {
          http.get(`http://127.0.0.1:${p.debugPort}/api/window?action=show`, () => {}).on('error', () => {});
        }
        await evalProfilePort(p.debugPort, `typeof window.setZeroRenderMode === 'function' ? window.setZeroRenderMode(${allWindowsHidden}) : (typeof window.setLowPowerMode === 'function' && window.setLowPowerMode(${allWindowsHidden}))`, 3000).catch(() => {});
        clientStateCacheByPort.delete(p.debugPort);
      }
    }));
    return sendJSON({ success: true, allWindowsHidden, zeroRender: allWindowsHidden });
  }

  // POST /api/weight-check?apply=0|1&target=7000 — max weight of every online client that runs a plan.
  // apply=1 asks those below the target to buy + use Weight Limit Scrolls (bot: window.requestWeightTopUp).
  if (req.method === "POST" && pathname === "/api/weight-check") {
    const apply = parsedUrl.searchParams.get("apply") === "1";
    const target = Math.max(1000, Math.min(20000, parseInt(parsedUrl.searchParams.get("target")) || 7000));
    const only = (parsedUrl.searchParams.get("ids") || "").split(",").filter(Boolean);
    const code = `(() => {
      if (!window.__planScriptEnabled || !window.__currentScriptPlan) return { skip: 'no-plan' };
      const limit = Number((window.__latestInventory || {}).weightLimit) || 0;
      if (!limit) return { error: 'ยังไม่มีข้อมูลกระเป๋า (ยังไม่เข้าเกม?)' };
      const ch = (typeof window.getLiveCharacterData === 'function' && window.getLiveCharacterData()) || {};
      // scrolls already used, from max weight = 2000 + 30 × STR (base + bonus) + 500 × used (the game allows 10)
      let used = null;
      if (ch.stats && typeof ch.stats.STR === 'number' && !(Number((ch.skills || {})['enlarge-weight']) > 0)) {
        const x = (limit - 2000 - 30 * ((Number(ch.stats.STR) || 0) + (Number(ch.bonusStats && ch.bonusStats.STR) || 0))) / 500;
        if (Math.abs(x - Math.round(x)) < 0.01 && Math.round(x) >= 0 && Math.round(x) <= 10) used = Math.round(x);
      }
      const need = Math.max(0, Math.min(10 - (used || 0), Math.ceil((${target} - limit) / 500)));
      const supported = typeof window.requestWeightTopUp === 'function';
      const scrolls = ((window.__latestInventory || {}).items || []).filter(it => it && Number(it.itemId) === 90309).reduce((a, it) => a + (it.qty || 1), 0);
      let requested = false;
      if (${apply} && need > 0 && supported) requested = window.requestWeightTopUp(${target});
      return { limit, need, used, scrolls, zeny: Number(ch.zeny) || 0, bot: !!window.__isBotRunning, supported, requested,
               pending: !!(typeof window.getWeightTopUpState === 'function' && window.getWeightTopUpState()) };
    })()`;
    const profiles = loadProfiles().filter(p => p.debugPort && (!only.length || only.includes(p.id)));
    const results = await Promise.all(profiles.map(async p => {
      const r = await evalProfilePort(p.debugPort, code, 5000);
      if (!r || !r.success) return { id: p.id, name: p.name, offline: true };
      return { id: p.id, name: p.name, ...(r.result || {}) };
    }));
    return sendJSON({ success: true, target, apply, results });
  }

  // POST /api/profiles/:id/focus-window — bring this game window to the front (wakes graphics if in Zero-Render)
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/focus-window$/)) {
    const id = pathname.split("/")[3];
    const profile = loadAllRuntimeProfiles().find(p => p.id === id);
    if (!profile) return sendJSON({ success: false, error: "Profile not found" }, 404);
    if (!profile.debugPort) return sendJSON({ success: false, error: "Client debug port not set" }, 400);
    const port = profile.debugPort;

    const proc = runningProcesses[id];
    windowStates[id] = { isHidden: false, zeroRender: false, updatedAt: Date.now() };
    clientStateCacheByPort.delete(port);
    if (proc && proc.pid) {
      runPowerShell(`Add-Type 'using System; using System.Runtime.InteropServices; public class PmShow { [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c); }'
        Get-Process -Id ${proc.pid} -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [PmShow]::ShowWindow($_.MainWindowHandle, 9) }`);
    }
    await evalProfilePort(port, `typeof window.setZeroRenderMode === 'function' ? window.setZeroRenderMode(false) : (typeof window.setLowPowerMode === 'function' && window.setLowPowerMode(false))`, 3000).catch(() => {});
    clientStateCacheByPort.delete(port);
    // Electron loader: restore + always-on-top for a moment + focus. Browser mode: restore + activate tab.
    await new Promise(resolve => {
      http.get(`http://127.0.0.1:${port}/api/window?action=top`, { timeout: 5000 }, r => { r.resume(); r.on("end", resolve); })
        .on("error", resolve).on("timeout", resolve);
    });

    // Windows does not let a background program raise another program's window, and a browser window has
    // no process of its own to look up: tag the page title, find that top-level window, then raise it.
    if (browserMode.isOpen(id)) {
      const token = `PMFOCUS${Date.now()}`;
      await evalProfilePort(port, `(() => { window.__pmTitleBeforeFocus = document.title; document.title = ${JSON.stringify(token)} + ' ' + document.title; return true; })()`, 3000);
      await new Promise(r => setTimeout(r, 350));
      const ps = await runPowerShell(`Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public class PmFocus {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool BringWindowToTop(IntPtr h);
  [DllImport("user32.dll")] static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  public static string Raise(string token) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      if (!IsWindowVisible(h)) return true;
      var sb = new StringBuilder(512); GetWindowText(h, sb, 512);
      if (sb.ToString().Contains(token)) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    if (found == IntPtr.Zero) return "notfound";
    if (IsIconic(found)) ShowWindow(found, 9);
    keybd_event(0x12, 0, 0, UIntPtr.Zero); keybd_event(0x12, 0, 2, UIntPtr.Zero); // Alt tap: allows SetForegroundWindow
    BringWindowToTop(found);
    return SetForegroundWindow(found) ? "ok" : "fail";
  }
}
"@
[PmFocus]::Raise('${token}')`);
      await evalProfilePort(port, `(() => { if (document.title.startsWith(${JSON.stringify(token)})) document.title = window.__pmTitleBeforeFocus; return true; })()`, 3000);
      return sendJSON({ success: true, raised: String(ps.stdout || "").trim() });
    }
    return sendJSON({ success: true });
  }

  // POST /api/profiles/:id/toggle-window (Toggle Smart Zero-Render Mode for single game window)
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/toggle-window$/)) {
    const id = pathname.split("/")[3];
    const profiles = loadAllRuntimeProfiles();
    const profile = profiles.find(p => p.id === id);
    if (!profile) return sendJSON({ success: false, error: "Profile not found" }, 404);

    if (!windowStates[id]) windowStates[id] = { isHidden: false, zeroRender: false };
    windowStates[id].isHidden = !windowStates[id].isHidden;
    windowStates[id].zeroRender = windowStates[id].isHidden;
    windowStates[id].updatedAt = Date.now();
    const isHidden = windowStates[id].isHidden;

    if (profile.debugPort) {
      clientStateCacheByPort.delete(profile.debugPort);
      if (!isHidden) {
        http.get(`http://127.0.0.1:${profile.debugPort}/api/window?action=show`, () => {}).on('error', () => {});
      }
      await evalProfilePort(profile.debugPort, `typeof window.setZeroRenderMode === 'function' ? window.setZeroRenderMode(${isHidden}) : (typeof window.setLowPowerMode === 'function' && window.setLowPowerMode(${isHidden}))`, 3000).catch(() => {});
      clientStateCacheByPort.delete(profile.debugPort);
    }

    return sendJSON({ success: true, isHidden, zeroRender: isHidden });
  }

  // POST /api/profiles/:id/reload-page (Reload game page on specific client)
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/reload-page$/)) {
    const id = pathname.split("/")[3];
    const profiles = loadAllRuntimeProfiles();
    const profile = profiles.find(p => p.id === id);
    if (!profile) return sendJSON({ success: false, error: "Profile not found" }, 404);
    if (!profile.debugPort) return sendJSON({ success: false, error: "Client debug port not set" }, 400);

    clientStateCacheByPort.delete(profile.debugPort);
    const evalRes = await evalProfilePort(profile.debugPort, `(() => {
      try { sessionStorage.setItem('__pm_last_auto_reload_at', String(Date.now())); } catch (_) {}
      setTimeout(() => { try { window.location.reload(); } catch (_) {} }, 50);
      return { success: true };
    })()`, 3000).catch(e => ({ error: e.message }));
    clientStateCacheByPort.delete(profile.debugPort);

    if (evalRes && evalRes.error) {
      return sendJSON({ success: false, error: evalRes.error }, 502);
    }
    return sendJSON({ success: true });
  }

  // POST /api/profiles/:id/toggle-bot (Start / Stop Bot loop on specific card)
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/toggle-bot$/)) {
    const id = pathname.split("/")[3];
    const profiles = loadAllRuntimeProfiles();
    const profile = profiles.find(p => p.id === id);
    if (!profile) return sendJSON({ success: false, error: "Profile not found" }, 404);
    if (!profile.debugPort) return sendJSON({ success: false, error: "Client debug port not set" }, 400);

    const action = parsedUrl.searchParams.get("action"); // 'start', 'stop', or toggle
    const reqMode = parsedUrl.searchParams.get("mode") === "gather" ? "gather" : "bot";
    const live = await queryClientState(profile.debugPort);
    // "ลูป 24 ชม." (autoLoop) is only a setting — START BOT is __isBotRunning
    const isRunning = Boolean(live && live.isBotRunning);
    const targetRunning = action === "start" ? true : (action === "stop" ? false : !isRunning);
    const plansData = loadPlans();
    const assignedPlanId = plansData && plansData.assignments ? plansData.assignments[id] : null;
    // Only apply/auto-enable a plan if this profile has an EXPLICIT assignment (NEVER fall back to plansData.profiles[0] and overwrite custom farm maps!)
    const assignedPlan = assignedPlanId ? ((plansData.profiles || []).find(x => x.id === assignedPlanId) || null) : null;
    const planShouldEnable = Boolean(
      assignedPlan &&
      plansData && plansData.pendingEnable && plansData.pendingEnable[id] &&
      (!plansData.userDisabled || !plansData.userDisabled[id])
    );

    const code = targetRunning ? `(() => {
      const wantMode = ${JSON.stringify(reqMode)};
      try {
        const assignedPlan = ${JSON.stringify(assignedPlan || null)};
        const shouldEnablePlan = ${JSON.stringify(planShouldEnable)};
        const userDis = localStorage.getItem('pelican_plan_user_disabled') === 'true';
        if (wantMode !== 'gather' && assignedPlan && typeof window.__applyScriptPlan === 'function') {
          const curP = window.__currentScriptPlan;
          const curId = curP ? curP.id : null;
          const curUpd = curP ? (curP.updatedAt || null) : null;
          const curTr = curP && (Array.isArray(curP.__rawTriggers) && curP.__rawTriggers.length > 0 ? curP.__rawTriggers : (Array.isArray(curP.triggers) ? curP.triggers : []));
          const curTc = Array.isArray(curTr) ? curTr.length : -1;
          const wantTc = Array.isArray(assignedPlan.triggers) ? assignedPlan.triggers.length : 0;
          if (curId !== assignedPlan.id || curUpd !== (assignedPlan.updatedAt || null) || curTc !== wantTc || (shouldEnablePlan && !userDis && !window.__planScriptEnabled)) {
            window.__applyScriptPlan(assignedPlan, (shouldEnablePlan && !userDis) ? true : undefined);
          }
        }
      } catch (_) {}
      if (window.__isBotRunning && (window.__botRunMode || 'bot') === wantMode) {
        if (typeof updateMasterBotUI === 'function') updateMasterBotUI();
        return { success: true, running: true, mode: wantMode, unchanged: true };
      }
      window.__autoLoopEnabled = true;
      window.__isBotRunning = true;
      try { localStorage.setItem('pelican_auto_loop', true); } catch(e){}
      if (wantMode === 'gather' && typeof window.startGatherBot === 'function') window.startGatherBot();
      else if (typeof window.startMasterBot === 'function') window.startMasterBot(wantMode);
      if (typeof window.startAutoLoop === 'function') window.startAutoLoop();
      if (typeof updateMasterBotUI === 'function') updateMasterBotUI();
      return { success: true, running: true, mode: wantMode };
    })()` : `(() => {
      window.__autoLoopEnabled = false;
      window.__isBotRunning = false;
      window.__stealthSavedBotRunning = false;
      try { localStorage.setItem('pelican_auto_loop', false); } catch(e){}
      if (typeof window.stopMasterBot === 'function') window.stopMasterBot();
      if (typeof window.__stopGemRushAndRestore === 'function') {
        try { window.__stopGemRushAndRestore({ cleanupTemp: true, resumeMain: false, manualStop: true }); } catch(_) {}
      }
      if (typeof window.stopAutoLoop === 'function') window.stopAutoLoop();
      if (typeof updateMasterBotUI === 'function') updateMasterBotUI();
      return { success: true, running: false };
    })()`;

    if (!targetRunning) {
      try {
        const afState = loadAutoFarmState();
        const afEntry = afState && Array.isArray(afState.entries)
          ? afState.entries.find(e => e && e.profileId === id)
          : null;
        if (afEntry) {
          afEntry.manualPaused = true;
          afEntry.statusText = "⏸ หยุดจากหน้าบอทปกติแล้ว (กำลังพากลับตัวหลัก)";
          afEntry.updatedAt = Date.now();
          seedGemRushBrowserStorage(profile, false, afState.config);
          saveAutoFarmState(afState);
        }
      } catch (_) {}
    }

    try {
      const r = await evalProfilePort(profile.debugPort, code, 6000);
      const ok = !!(r && r.success && r.result && r.result.success);
      if (ok) {
        try {
          const bsDir = path.join(SESSIONS_DIR, "_browser_storage");
          if (!fs.existsSync(bsDir)) fs.mkdirSync(bsDir, { recursive: true });
          const bsFile = path.join(bsDir, `${id}.json`);
          let bsData = {};
          if (fs.existsSync(bsFile)) {
            try { bsData = JSON.parse(fs.readFileSync(bsFile, "utf8")) || {}; } catch (_) { bsData = {}; }
          }
          const pfx = `pelican_${id}__`;
          bsData[`${pfx}bot_running`] = targetRunning ? "true" : "false";
          bsData[`${pfx}bot_run_mode`] = reqMode;
          bsData[`${pfx}bot_running_at`] = String(Date.now());
          writeJsonAtomic(bsFile, bsData);
        } catch (_) {}
        if (targetRunning && typeof stealthConsolidator !== 'undefined' && stealthConsolidator && typeof stealthConsolidator.notifyBotStarted === 'function') {
          try { stealthConsolidator.notifyBotStarted(id); } catch (_) {}
        }
        return sendJSON({ success: true, isBotRunning: targetRunning });
      }
      return sendJSON({ success: false, error: "เกมไม่ตอบรับคำสั่ง (บอทอาจยังโหลดไม่เสร็จ)" }, 502);
    } catch (err) {
      return sendJSON({ success: false, error: err.message }, 502);
    }
  }

  // GET /api/profiles/:id/client-data (Live Bot Configs & State for Floating Web HUD)
  if (req.method === "GET" && pathname.match(/^\/api\/profiles\/[^/]+\/client-data$/)) {
    const id = pathname.split("/")[3];
    const profiles = loadAllRuntimeProfiles();
    const profile = profiles.find(p => p.id === id);
    if (!profile || !profile.debugPort) return sendJSON({ success: false, error: "Profile offline" }, 400);

    const code = `(() => {
      const auth = window.__authConfig || {};
      const archer = window.__archerConfig || {};
      const buffPotions = window.__buffPotionConfig || {};
      const sell = window.__sellConfig || {};
      const autosell = window.__autoMarketSellConfig || {};
      const marketFilter = window.__marketFilterConfig || {};
      const travel = window.__travelConfig || {};
      const humanize = window.__humanizeConfig || {};
      const shop = window.__shopConfig || {};
      const state = typeof window.__getClientLiveState === 'function' ? window.__getClientLiveState() : null;
      const bagCount = (itemId) => (typeof window.getBagItemCount === 'function' ? window.getBagItemCount(itemId) : 0);
      const charData = (typeof window.getLiveCharacterData === 'function') ? window.getLiveCharacterData() : (window.__latestCharacterData || null);
      const liveAutoCfg = (charData && charData.auto && charData.auto.config) ? charData.auto.config : {};
      let savedInGameAuto = window.__inGameAutoCombatConfig;
      if (!savedInGameAuto || typeof savedInGameAuto !== 'object') {
        try { savedInGameAuto = JSON.parse(localStorage.getItem('pelican_ingame_auto_cfg') || '{}') || {}; } catch (e) { savedInGameAuto = {}; }
      }
      const defaultOrder = ['self', 'party', 'players', 'free', 'others'];
      const rawOrder = Array.isArray(savedInGameAuto.targetOrder) && savedInGameAuto.targetOrder.length
        ? savedInGameAuto.targetOrder
        : (Array.isArray(liveAutoCfg.targetOrder) && liveAutoCfg.targetOrder.length ? liveAutoCfg.targetOrder : defaultOrder);
      const inGameAutoConfig = {
        basicAttack: savedInGameAuto.basicAttack !== undefined ? !!savedInGameAuto.basicAttack : (liveAutoCfg.basicAttack !== false),
        targetOrder: rawOrder.slice(),
        buffParty: savedInGameAuto.buffParty !== undefined ? !!savedInGameAuto.buffParty : (liveAutoCfg.buffParty !== false),
        acceptParty: savedInGameAuto.acceptParty !== undefined ? !!savedInGameAuto.acceptParty : (liveAutoCfg.acceptParty === true),
        joinOthers: savedInGameAuto.joinOthers !== undefined ? !!savedInGameAuto.joinOthers : (liveAutoCfg.joinOthers === true),
        autoQuiver: savedInGameAuto.autoQuiver !== undefined ? !!savedInGameAuto.autoQuiver : (liveAutoCfg.autoQuiver === true),
        autoRevive: savedInGameAuto.autoRevive !== undefined ? !!savedInGameAuto.autoRevive : (liveAutoCfg.autoRevive === true),
        autoReviveMax: Math.max(1, Math.min(99, Number(savedInGameAuto.autoReviveMax ?? liveAutoCfg.autoReviveMax ?? 10) || 10)),
        pickupLoot: savedInGameAuto.pickupLoot !== undefined ? !!savedInGameAuto.pickupLoot : (liveAutoCfg.pickupLoot !== false),
        lootWhen: (savedInGameAuto.lootWhen === 'clear' || savedInGameAuto.lootWhen === 'first') ? savedInGameAuto.lootWhen : (liveAutoCfg.lootWhen === 'clear' ? 'clear' : 'first'),
        flyWing: savedInGameAuto.flyWing !== undefined ? !!savedInGameAuto.flyWing : (liveAutoCfg.flyWing === true)
      };
      return {
        state: state,
        botVersion: window.__pelicanBotVersion || null,
        targetFarmMap: window.__targetFarmMap || (document.getElementById('p-target-map-select')?.value) || (state ? state.targetMap : null),
        autoLoopEnabled: !!window.__autoLoopEnabled,
        isBotRunning: !!window.__isBotRunning,
        planScriptEnabled: !!window.__planScriptEnabled,
        currentPlanName: (window.__currentScriptPlan && window.__currentScriptPlan.name) || null,
        travelConfig: {
          minZenyForWarp: Number(travel.minZenyForWarp) || 0
        },
        inGameAutoConfig: inGameAutoConfig,
        unexpectedTownGuardEnabled: window.__unexpectedTownGuardEnabled !== false,
        unexpectedTownWaiting: !!window.__unexpectedTownWaiting,
        unexpectedTownCountdown: document.getElementById('p-unexpected-countdown')?.innerText || '--:--',
        humanizeConfig: {
          enabled: humanize.enabled !== false,
          chance: Number(humanize.chance ?? humanize.chancePercent ?? 70),
          chancePercent: Number(humanize.chancePercent ?? humanize.chance ?? 70),
          buyBlacksmith: (humanize.buyBlacksmith ?? humanize.visitBlacksmith) !== false,
          visitBlacksmith: (humanize.visitBlacksmith ?? humanize.buyBlacksmith) !== false,
          buySundries: (humanize.buySundries ?? humanize.visitSundries) !== false,
          visitSundries: (humanize.visitSundries ?? humanize.buySundries) !== false,
          randomWalk: humanize.randomWalk !== false,
          storeDeposit: (humanize.storeDeposit ?? humanize.openStorage) !== false,
          openStorage: (humanize.openStorage ?? humanize.storeDeposit) !== false
        },
        archerConfig: archer,
        bwingCount: bagCount(90311),
        buffPotionConfig: buffPotions,
        potionCounts: {
          90306: bagCount(90306),
          90307: bagCount(90307),
          90308: bagCount(90308)
        },
        sellConfig: sell,
        autoMarketSellConfig: autosell,
        marketFilterConfig: marketFilter,
        shopConfig: shop,
        ultraLowSpecEnabled: window.__ultraLowSpecEnabled !== false,
        autoConfigCharEnabled: window.__autoConfigCharEnabled !== false,
        autoMuteDisplayEnabled: window.__autoMuteDisplayEnabled !== false,
        authConfig: {
          enabled: !!auth.enabled,
          username: auth.username || (document.getElementById('p-auth-user')?.value) || '',
          charName: auth.charName || (document.getElementById('p-auth-char')?.value) || '',
          hasPassword: !!(auth.password || (document.getElementById('p-auth-pass')?.value)),   // never the password itself
          autoResumeBot: !!auth.autoResumeBot
        },
        serverWeight: window.__serverWeight || null,
        currentAmmo: (typeof window.__currentAmmo === 'number') ? window.__currentAmmo : (state ? state.ammo : 0),
        myMarketActiveCount: window.__myMarketActiveCount || 0
      };
    })()`;

    const savedPassword = credentials.getPassword(profile.id) || "";
    const savedAccount = profile.account || "";
    const evalUrl = `http://127.0.0.1:${profile.debugPort}/api/eval?code=` + encodeURIComponent(code);
    http.get(evalUrl, (cRes) => {
      let d = "";
      cRes.setEncoding('utf8');
      cRes.on("data", c => d += c);
      cRes.on("end", () => {
        try {
          const parsed = JSON.parse(d);
          const resultObj = (parsed && parsed.result && typeof parsed.result === "object") ? parsed.result : {};
          resultObj.authConfig = Object.assign({}, resultObj.authConfig || {}, {
            enabled: (resultObj.authConfig && resultObj.authConfig.enabled !== undefined)
              ? Boolean(resultObj.authConfig.enabled)
              : (profile.autoLoginEnabled !== false),
            serverName: profile.serverName || (resultObj.authConfig && resultObj.authConfig.serverName) || "",
            username: (resultObj.authConfig && resultObj.authConfig.username) || savedAccount || "",
            password: savedPassword || (resultObj.authConfig && resultObj.authConfig.password) || "",
            charName: (resultObj.authConfig && resultObj.authConfig.charName) || profile.charName || "",
            hasPassword: Boolean(savedPassword || (resultObj.authConfig && resultObj.authConfig.hasPassword)),
            autoResumeBot: (resultObj.authConfig && resultObj.authConfig.autoResumeBot !== undefined)
              ? Boolean(resultObj.authConfig.autoResumeBot)
              : Boolean(profile.autoResumeBot)
          });
          sendJSON({ success: true, data: resultObj });
        } catch(e) {
          sendJSON({ success: false, error: e.message }, 500);
        }
      });
    }).on('error', err => sendJSON({ success: false, error: err.message }, 502));
    return;
  }

  // GET /api/profiles/:id/character (Full character sheet, equipment slots, bag items, and stats)
  if (req.method === "GET" && pathname.match(/^\/api\/profiles\/[^/]+\/character$/)) {
    const id = pathname.split("/")[3];
    const profiles = loadProfiles();
    const profile = profiles.find(p => p.id === id);
    if (!profile || !profile.debugPort) return sendJSON({ success: false, error: "Profile offline" }, 400);

    const evalCode = `(typeof window.getCharacterFullDetail === 'function') ? window.getCharacterFullDetail() : { success: false, error: 'Character data not initialized' }`;
    const r = await evalProfilePort(profile.debugPort, evalCode, 5000);
    if (r && r.result && r.result.success) {
      return sendJSON({ success: true, profileId: id, profileName: profile.name, ...r.result });
    }
    return sendJSON({ success: false, error: r?.error || "Cannot retrieve character detail" }, 500);
  }

  // POST /api/profiles/:id/equip (Equip item from bag into specific slot or auto)
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/equip$/)) {
    const id = pathname.split("/")[3];
    const profiles = loadProfiles();
    const profile = profiles.find(p => p.id === id);
    if (!profile || !profile.debugPort) return sendJSON({ success: false, error: "Profile offline" }, 400);

    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const bagSlot = payload.bagSlot !== undefined ? payload.bagSlot : payload.slot;
        const targetSlot = payload.targetSlot || payload.to || null;
        if (bagSlot === undefined || bagSlot === null) {
          return sendJSON({ success: false, error: "Missing bagSlot" }, 400);
        }
        const evalCode = `(typeof window.executeEquipItem === 'function') ? window.executeEquipItem(${JSON.stringify(bagSlot)}, ${JSON.stringify(targetSlot)}) : { success: false, error: 'Equip function unavailable' }`;
        const r = await evalProfilePort(profile.debugPort, evalCode, 4000);
        sendJSON(r?.result || { success: true });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/profiles/:id/unequip (Unequip worn item from slot)
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/unequip$/)) {
    const id = pathname.split("/")[3];
    const profiles = loadProfiles();
    const profile = profiles.find(p => p.id === id);
    if (!profile || !profile.debugPort) return sendJSON({ success: false, error: "Profile offline" }, 400);

    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const slotKey = payload.slot || payload.slotKey;
        if (!slotKey) {
          return sendJSON({ success: false, error: "Missing slotKey" }, 400);
        }
        const evalCode = `(typeof window.executeUnequipItem === 'function') ? window.executeUnequipItem(${JSON.stringify(slotKey)}) : { success: false, error: 'Unequip function unavailable' }`;
        const r = await evalProfilePort(profile.debugPort, evalCode, 4000);
        sendJSON(r?.result || { success: true });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/profiles/:id/stat-up (Add status points to STR/AGI/VIT/INT/DEX/LUK)
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/stat-up$/)) {
    const id = pathname.split("/")[3];
    const profiles = loadProfiles();
    const profile = profiles.find(p => p.id === id);
    if (!profile || !profile.debugPort) return sendJSON({ success: false, error: "Profile offline" }, 400);

    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const statKey = payload.stat;
        const count = payload.count || payload.n || 1;
        if (!statKey) {
          return sendJSON({ success: false, error: "Missing stat" }, 400);
        }
        const evalCode = `(typeof window.executeAddStat === 'function') ? window.executeAddStat(${JSON.stringify(statKey)}, ${Number(count)}) : { success: false, error: 'Stat-up function unavailable' }`;
        const r = await evalProfilePort(profile.debugPort, evalCode, 4000);
        sendJSON(r?.result || { success: true });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/profiles/:id/client-action (Proxy config changes & actions from Web HUD / Central Menu)
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/client-action$/)) {
    const id = decodeURIComponent(pathname.split("/")[3]);
    const profiles = loadAllRuntimeProfiles();

    if (id !== "__central__") {
      const profile = profiles.find(p => p.id === id);
      if (!profile || !profile.debugPort) return sendJSON({ success: false, error: "Profile offline" }, 400);
    }

    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const codeToRun = buildClientActionEvalCode(payload);

        if (id === "__central__") {
          const targetSet = Array.isArray(payload.targetProfileIds) && payload.targetProfileIds.length > 0
            ? new Set(payload.targetProfileIds.map(String))
            : null;
          const targets = profiles.filter(p => p.debugPort && (!targetSet || targetSet.has(String(p.id))));
          if (targets.length === 0) {
            return sendJSON({ success: false, error: "ไม่มีจอเกมที่กำลังออนไลน์", updatedCount: 0, totalOnline: 0 }, 400);
          }
          if (payload.type === 'update-auth' && payload.config && typeof payload.config === 'object') {
            const cfg = payload.config;
            const nextServer = cfg.serverName !== undefined ? String(cfg.serverName || '').trim() : undefined;
            const nextEnabled = cfg.enabled !== undefined ? Boolean(cfg.enabled) : undefined;
            const nextResume = cfg.autoResumeBot !== undefined ? Boolean(cfg.autoResumeBot) : undefined;
            if (nextServer !== undefined || nextEnabled !== undefined || nextResume !== undefined) {
              const fresh = loadProfiles();
              const targetIdSet = new Set(targets.map(t => String(t.id)));
              let touched = false;
              const pushTs = Date.now();
              for (const t of fresh) {
                if (!targetIdSet.has(String(t.id))) continue;
                if (nextServer !== undefined) t.serverName = nextServer;
                if (nextEnabled !== undefined) t.autoLoginEnabled = nextEnabled;
                if (nextResume !== undefined) t.autoResumeBot = nextResume;
                t.lastAuthSyncPushAt = pushTs;
                syncProfileAuthToBrowserStorage(t.id, t, credentials.getPassword(t.id) || "", { clearSession: false });
                touched = true;
              }
              if (touched) saveProfiles(fresh);
            }
          }
          const results = await Promise.allSettled(targets.map(p =>
            enqueueProfileClientAction(p.id, () => evalProfilePort(p.debugPort, codeToRun, 15000))
          ));
          const okCount = results.filter(r =>
            r.status === "fulfilled" && r.value && !(r.value.success === false && !("result" in r.value))
          ).length;
          return sendJSON({
            success: okCount > 0,
            updatedCount: okCount,
            totalOnline: targets.length
          });
        }

        const profile = profiles.find(p => p.id === id);
        if (!profile || !profile.debugPort) return sendJSON({ success: false, error: "Profile offline" }, 400);

        if (payload.type === 'update-auth' && payload.config && typeof payload.config === 'object') {
          const cfg = payload.config;
          const nextUser = cfg.username !== undefined ? String(cfg.username || '').trim() : undefined;
          const nextPass = cfg.password !== undefined ? String(cfg.password || '') : undefined;
          const nextServer = cfg.serverName !== undefined ? String(cfg.serverName || '').trim() : undefined;
          const nextChar = cfg.charName !== undefined ? String(cfg.charName || '').trim() : undefined;
          const nextEnabled = cfg.enabled !== undefined ? Boolean(cfg.enabled) : undefined;
          const nextResume = cfg.autoResumeBot !== undefined ? Boolean(cfg.autoResumeBot) : undefined;
          if (nextPass !== undefined && (nextPass || cfg.clearPassword === true)) {
            credentials.setPassword(profile.id, nextPass);
          }
          if (nextUser !== undefined || nextPass !== undefined || nextServer !== undefined || nextChar !== undefined || nextEnabled !== undefined || nextResume !== undefined) {
            const fresh = loadProfiles();
            const target = fresh.find(f => f.id === profile.id);
            if (target) {
              if (nextUser !== undefined) target.account = nextUser;
              if (nextServer !== undefined) target.serverName = nextServer;
              if (nextChar !== undefined) target.charName = nextChar;
              if (nextEnabled !== undefined) target.autoLoginEnabled = nextEnabled;
              if (nextResume !== undefined) target.autoResumeBot = nextResume;
              if (nextUser || nextPass) {
                target.autoRegister = false;
                target.generatedAccount = false;
                target.registerError = '';
                target.loginSyncPending = false;
                target.lastAuthSyncPushAt = Date.now();
              } else if (nextServer !== undefined || nextChar !== undefined || nextEnabled !== undefined || nextResume !== undefined) {
                target.lastAuthSyncPushAt = Date.now();
              }
              if (nextChar && !target.lastCharName) target.lastCharName = nextChar;
              saveProfiles(fresh);
              if (nextServer !== undefined || nextChar !== undefined || nextEnabled !== undefined || nextResume !== undefined) {
                syncProfileAuthToBrowserStorage(profile.id, target, credentials.getPassword(profile.id) || "", { clearSession: false });
              }
            }
          }
        }

        // POST: configs (import-config, whitelists, rules) are far too long for a URL once Thai text is encoded
        if (payload.type === 'update-sell' && payload.config && typeof payload.config === 'object') {
          const fresh = loadProfiles();
          const target = fresh.find(f => f.id === profile.id);
          if (target) {
            if (!target.sellConfig || typeof target.sellConfig !== 'object') target.sellConfig = {};
            Object.assign(target.sellConfig, payload.config);
            if (payload.config.whitelist !== undefined) target.whitelist = String(payload.config.whitelist || '');
            if (payload.config.forceSellList !== undefined) target.forceSellList = String(payload.config.forceSellList || '');
            saveProfiles(fresh);
          }
        }
        if (payload.type === 'update-autosell' && payload.config && typeof payload.config === 'object') {
          try {
            const asStorePath = path.join(__dirname, 'data', 'autosell_configs.json');
            let allAs = {};
            if (fs.existsSync(asStorePath)) {
              try { allAs = JSON.parse(fs.readFileSync(asStorePath, 'utf8')) || {}; } catch (_) { allAs = {}; }
            }
            const prevAs = (allAs[profile.id] && typeof allAs[profile.id] === 'object') ? allAs[profile.id] : { enabled: false, priceStrategy: 'median', rules: [] };
            const patchAs = Object.assign({}, payload.config);
            if (Array.isArray(patchAs.rules) && patchAs.rules.length === 0 && Array.isArray(prevAs.rules) && prevAs.rules.length > 0 && !patchAs.__userClearedAt) {
              delete patchAs.rules;
            }
            const nextAs = Object.assign({}, prevAs, patchAs, { updatedAt: Date.now() });
            allAs[profile.id] = nextAs;
            fs.mkdirSync(path.dirname(asStorePath), { recursive: true });
            fs.writeFileSync(asStorePath, JSON.stringify(allAs, null, 2), 'utf8');
          } catch (_) {}
        }
        const r = await enqueueProfileClientAction(profile.id, () => evalProfilePort(profile.debugPort, codeToRun, 15000));
        if (r && r.success === false && !('result' in r)) return sendJSON({ success: false, error: r.error || 'สั่งงานจอเกมไม่สำเร็จ' }, 502);
        sendJSON({ success: true, result: r });
      } catch (err) {
        sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  
  // ==========================================
  // ZENY CONSOLIDATION & MARKET CLAIM API
  // ==========================================

  // POST /api/market/claim-all (Claim all items & zeny from market across all active sessions)
  if (req.method === "POST" && pathname === "/api/market/claim-all") {
    (async () => {
      const profiles = loadProfiles();
      const results = [];
      for (const p of profiles) {
        if (p.debugPort) {
          try {
            const evalCode = `(async () => {
              if (typeof window.claimAllMarket === 'function') {
                return await window.claimAllMarket();
              }
              if (window.NC && window.NC.Online && typeof window.NC.Online.rpc === 'function') {
                const before = Number(window.NC?.game?.player?.coins) || 0;
                await window.NC.Online.rpc('nc_mail_claim_all', {});
                await new Promise(r => setTimeout(r, 500));
                const after = Number(window.NC?.game?.player?.coins) || 0;
                return { success: true, coinsBefore: before, coinsAfter: after, deltaCoins: Math.max(0, after - before) };
              }
              return { success: false, error: 'Not in Nightcamp world' };
            })()`;
            const r = await evalProfilePort(p.debugPort, evalCode, 6000);
            results.push({ id: p.id, name: p.name, port: p.debugPort, result: r });
          } catch(e) {
            results.push({ id: p.id, name: p.name, port: p.debugPort, error: e.message });
          }
        }
      }
      return sendJSON({ success: true, results });
    })();
    return;
  }

  // GET / POST /api/consolidation/item-settings
  if (pathname === "/api/consolidation/item-settings") {
    if (req.method === "GET") {
      return sendJSON({ success: true, settings: loadConsolidationItemSettings() });
    }
    if (req.method === "POST") {
      let body = "";
      req.on("data", chunk => body += chunk);
      req.on("end", async () => {
        try {
          const payload = JSON.parse(body || "{}");
          const saved = saveConsolidationItemSettings(payload);
          const syncRes = await syncStashTradeConfigToAllClients(saved);
          return sendJSON({
            success: true,
            settings: saved,
            syncedClients: syncRes.syncedCount,
            totalChecked: syncRes.totalChecked
          });
        } catch (e) {
          return sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }
  }

  // POST /api/consolidation/start
  if (req.method === "POST" && pathname === "/api/consolidation/start") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const keepZeny = parseInt(payload.keepZeny) || 0;
        const sameIpOnly = Boolean(payload.sameIpOnly);
        const roundHundredK = Boolean(payload.roundHundredK);
        const lobbyWaitAfterTrade = payload.lobbyWaitAfterTrade !== false;
        const ipGroupsInput = Array.isArray(payload.ipGroups) ? payload.ipGroups : null;

        const zenyOnly = Boolean(payload.zenyOnly);

        // Persist item trade preferences if supplied (skipped for zeny-only fleet Stage 1 runs)
        let itemCfg = loadConsolidationItemSettings();
        if (!zenyOnly && (typeof payload.tradeOnConsolidate === "boolean" || Array.isArray(payload.items) || typeof payload.storeOnlyEnabled === "boolean")) {
          itemCfg = saveConsolidationItemSettings({
            storeOnlyEnabled: typeof payload.storeOnlyEnabled === "boolean" ? payload.storeOnlyEnabled : itemCfg.storeOnlyEnabled,
            tradeOnConsolidate: typeof payload.tradeOnConsolidate === "boolean" ? payload.tradeOnConsolidate : itemCfg.tradeOnConsolidate,
            items: payload.items !== undefined ? payload.items : itemCfg.items
          });
          syncStashTradeConfigToAllClients(itemCfg).catch(() => {});
        }

        const normalizeServerKeyAndLabel = (raw) => {
          const s = String(raw || '').trim();
          const low = s.toLowerCase();
          if (low.includes('moonlight') || /^s1\b/i.test(s)) return { key: 'moonlight', label: 'S1 · Moonlight' };
          if (low.includes('stardust') || /^s2\b/i.test(s)) return { key: 'stardust', label: 'S2 · Stardust' };
          if (low.includes('nightfall') || /^s3\b/i.test(s)) return { key: 'nightfall', label: 'S3 · Nightfall' };
          if (low.includes('sunflare') || /^s4\b/i.test(s)) return { key: 'sunflare', label: 'S4 · Sunflare' };
          if (!s) return { key: '', label: 'ไม่ระบุเซิร์ฟ' };
          return { key: low.replace(/[^a-z0-9_-]+/g, '_'), label: s };
        };
        const isSameServerCheck = (sndCheck, recCheck) => {
          if (!recCheck || !recCheck.serverKey) return true;
          if (!sndCheck || !sndCheck.serverKey) return false;
          return sndCheck.serverKey === recCheck.serverKey;
        };

        const profiles = loadProfiles();
        const checkProfileTradeEligible = async (pid) => {
          const p = profiles.find(x => x.id === pid);
          if (!p) return { ok: false, isAutoFarmRunning: false, hasPremium: false, lvOk: false, baseLv: 0, tradeLevel: 31, tradeLockMsg: '', name: pid, ip: 'LOCAL', serverKey: '', serverLabel: 'ไม่ระบุเซิร์ฟ' };
          const ip = getProfileIpGroupKey(pid);
          let st = null;
          if (p.debugPort) {
            st = await queryClientState(p.debugPort);
          }
          const rawSrv = ((st && !st.error && st.serverName) ? st.serverName : '') || p.serverName || p.lastServerName || '';
          const srvMeta = normalizeServerKeyAndLabel(rawSrv);
          if (isProfileActivelyRunningAutoFarm(pid, (st && !st.error) ? st : null)) {
            return {
              ok: false,
              isAutoFarmRunning: true,
              hasPremium: false,
              lvOk: false,
              baseLv: 0,
              tradeLevel: 31,
              tradeLockMsg: 'กำลังรันระบบฟาร์มเพชร (ข้ามอัตโนมัติ)',
              name: (st && !st.error && st.charName) || p.lastCharName || p.name,
              ip,
              serverKey: srvMeta.key,
              serverLabel: srvMeta.label
            };
          }
          if (st && !st.error) {
            const hasPremium = !!st.hasPremium;
            const rawTradeLevel = Math.max(1, Number(st.tradeLevel) || 31);
            const tradeLevel = rawTradeLevel === 45 ? 31 : rawTradeLevel;
            const baseLv = Math.max(0, Number(st.baseLv ?? p.lastBaseLv ?? 0) || 0);
            const tradeLockMsg = String(st.tradeLockMsg || '').trim();
            const lvOk = baseLv >= tradeLevel;
            return {
              ok: Boolean(lvOk && !tradeLockMsg),
              isAutoFarmRunning: false,
              hasPremium,
              lvOk,
              baseLv,
              tradeLevel,
              tradeLockMsg,
              name: st.charName || p.name,
              ip,
              serverKey: srvMeta.key,
              serverLabel: srvMeta.label
            };
          }
          const hasPremium = Number(p.lastPremiumUntil || 0) > Date.now();
          const tradeLevel = 31;
          const baseLv = Math.max(0, Number(p.lastBaseLv || 0) || 0);
          const lvOk = baseLv >= tradeLevel;
          return {
            ok: Boolean(lvOk),
            isAutoFarmRunning: false,
            hasPremium,
            lvOk,
            baseLv,
            tradeLevel,
            tradeLockMsg: '',
            name: p.lastCharName || p.name,
            ip,
            serverKey: srvMeta.key,
            serverLabel: srvMeta.label
          };
        };

        // Multi-group IP consolidation mode (runs non-overlapping IP groups concurrently in parallel)
        if (ipGroupsInput && ipGroupsInput.length > 0) {
          const validatedGroups = [];
          for (const g of ipGroupsInput) {
            if (!g || !g.receiverProfileId || !Array.isArray(g.senderProfileIds) || g.senderProfileIds.length === 0) continue;
            if (activeConsolidationProfiles.has(g.receiverProfileId)) continue;
            const recCheck = await checkProfileTradeEligible(g.receiverProfileId);
            if (!recCheck.ok) continue;
            if (Array.from(activeConsolidationTasks.values()).some(t => t.ip === recCheck.ip)) continue;
            const sChecks = await Promise.all(g.senderProfileIds.map(async sid => ({ sid, ...(await checkProfileTradeEligible(sid)) })));
            const validSenders = sChecks
              .filter(sc => sc.ok && sc.sid !== g.receiverProfileId && sc.ip === recCheck.ip && isSameServerCheck(sc, recCheck) && !activeConsolidationProfiles.has(sc.sid))
              .map(sc => sc.sid);
            if (validSenders.length > 0) {
              validatedGroups.push({
                ip: recCheck.ip,
                receiverProfileId: g.receiverProfileId,
                senderProfileIds: validSenders
              });
            }
          }
          if (validatedGroups.length === 0) {
            return sendJSON({
              success: false,
              error: activeConsolidationTasks.size > 0
                ? "วง IP ที่เลือกกำลังดำเนินการรวมเงินอยู่แล้วในขณะนี้"
                : "ไม่พบวง IP ที่มีทั้งตัวรับและผู้โอนอยู่เซิร์ฟเวอร์เดียวกันและเลเวลถึงเกณฑ์เทรด (Lv.31+)"
            }, activeConsolidationTasks.size > 0 ? 409 : 400);
          }
          runIpGroupsConsolidationWorkflow(validatedGroups, keepZeny, {
            enabled: zenyOnly ? false : Boolean(itemCfg.tradeOnConsolidate),
            items: zenyOnly ? [] : itemCfg.items,
            roundHundredK,
            lobbyWaitAfterTrade
          });
          return sendJSON({
            success: true,
            ipGroupsCount: validatedGroups.length,
            activeTasksCount: activeConsolidationTasks.size,
            message: `เริ่มต้นรวมเงินแบบ Multi-Task แยกตามวง IP (${validatedGroups.length} วง IP) พร้อมกันเรียบร้อยแล้ว`
          });
        }

        const receiverId = payload.receiverProfileId;
        const senderIds = Array.isArray(payload.senderProfileIds) ? payload.senderProfileIds : [];

        if (!receiverId) {
          return sendJSON({ success: false, error: "กรุณาระบุโปรไฟล์ตัวรับเงิน (receiverProfileId)" }, 400);
        }
        if (senderIds.length === 0) {
          return sendJSON({ success: false, error: "กรุณาเลือกจอที่จะโอนเงินอย่างน้อย 1 จอ" }, 400);
        }

        if (activeConsolidationProfiles.has(receiverId)) {
          return sendJSON({ success: false, error: "ตัวรับเงินนี้กำลังดำเนินการรวมเงินอยู่แล้วในขณะนี้" }, 409);
        }

        const [recCheck, senderChecks] = await Promise.all([
          checkProfileTradeEligible(receiverId),
          Promise.all(senderIds.map(async sid => ({ sid, ...(await checkProfileTradeEligible(sid)) })))
        ]);
        if (!recCheck.ok) {
          const recErr = recCheck.isAutoFarmRunning
            ? `ตัวรับเงิน (${recCheck.name}) กำลังรันระบบฟาร์มเพชรอยู่ — ระบบรวมเงินจะไม่กระทบจอที่กำลังฟาร์มเพชร (กดหยุดจอนั้นก่อนหากต้องการใช้รวมเงิน)`
            : (!recCheck.lvOk
              ? `ตัวรับเงิน (${recCheck.name}) เลเวล ${recCheck.baseLv} ต่ำกว่าเกณฑ์เทรด Lv.${recCheck.tradeLevel} (ต้องเลเวล Lv.${recCheck.tradeLevel}+ จึงจะเทรดได้)`
              : `ตัวรับเงิน (${recCheck.name}) ติดล็อกการเทรด: ${recCheck.tradeLockMsg}`);
          return sendJSON({ success: false, error: recErr }, 400);
        }

        if (sameIpOnly && Array.from(activeConsolidationTasks.values()).some(t => t.ip === recCheck.ip)) {
          return sendJSON({ success: false, error: `วง IP [${recCheck.ip}] กำลังดำเนินการรวมเงินอยู่แล้วในขณะนี้` }, 409);
        }

        let validSenders = senderChecks
          .filter(sc => sc.ok && isSameServerCheck(sc, recCheck) && !activeConsolidationProfiles.has(sc.sid))
          .map(sc => sc.sid);
        if (validSenders.length === 0) {
          const anyBusy = senderChecks.some(sc => activeConsolidationProfiles.has(sc.sid));
          const anyDiffServer = senderChecks.some(sc => !isSameServerCheck(sc, recCheck));
          const anyAutoFarm = senderChecks.some(sc => sc.isAutoFarmRunning);
          const anyUnderLv = senderChecks.some(sc => !sc.lvOk);
          const minReqLv = senderChecks.find(sc => sc.tradeLevel)?.tradeLevel || recCheck.tradeLevel || 31;
          return sendJSON({
            success: false,
            error: anyBusy
              ? "จอผู้โอนที่เลือกกำลังติดภารกิจรวมเงินอยู่ในขณะนี้"
              : (anyDiffServer
                ? `จอผู้โอนที่เลือกอยู่คนละเซิร์ฟเวอร์กับตัวรับเงิน (${recCheck.name} อยู่เซิร์ฟ ${recCheck.serverLabel} — เลือกโอนได้เฉพาะตัวละครที่อยู่เซิร์ฟเดียวกันเท่านั้น)`
                : (anyAutoFarm
                  ? "จอผู้โอนที่เลือกกำลังรันระบบฟาร์มเพชรอยู่ — ระบบรวมเงินข้ามให้อัตโนมัติเพื่อไม่ให้กระทบ"
                  : (anyUnderLv
                    ? `จอผู้โอนที่เลือกเลเวลต่ำกว่าเกณฑ์เทรด Lv.${minReqLv} (ต้องเลเวล Lv.${minReqLv}+ จึงจะเทรดโอนเงินได้)`
                    : `จอผู้โอนที่เลือกไม่เข้าเกณฑ์เทรด (ต้องเลเวล Lv.${minReqLv}+ เท่านั้น)`)))
          }, anyBusy ? 409 : 400);
        }

        if (sameIpOnly) {
          validSenders = senderChecks
            .filter(sc => sc.ok && sc.ip === recCheck.ip && isSameServerCheck(sc, recCheck) && !activeConsolidationProfiles.has(sc.sid))
            .map(sc => sc.sid);
          if (validSenders.length === 0) {
            return sendJSON({
              success: false,
              error: `ไม่มีจอผู้โอนที่ว่างอยู่ในเซิร์ฟ ${recCheck.serverLabel} และวง IP เดียวกับตัวรับ (${recCheck.ip}) ที่เลเวล Lv.${recCheck.tradeLevel || 31}+`
            }, 400);
          }
        }

        // Run in background (supports parallel non-overlapping tasks!)
        runConsolidationWorkflow(receiverId, validSenders, keepZeny, {
          enabled: Boolean(itemCfg.tradeOnConsolidate),
          items: itemCfg.items,
          sameIpOnly,
          roundHundredK,
          lobbyWaitAfterTrade
        });
        return sendJSON({
          success: true,
          sameIpOnly,
          ip: recCheck.ip,
          sendersCount: validSenders.length,
          activeTasksCount: activeConsolidationTasks.size,
          message: sameIpOnly
            ? `เริ่มต้นรวมเงินเฉพาะในวง IP [${recCheck.ip}] (${validSenders.length} จอ) เรียบร้อยแล้ว`
            : "เริ่มต้นกระบวนการรวมเงินเรียบร้อยแล้ว"
        });
      } catch(e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // GET /api/consolidation/status
  if (req.method === "GET" && pathname === "/api/consolidation/status") {
    return sendJSON({ success: true, ...consolidationState });
  }

  // POST /api/consolidation/stop
  if (req.method === "POST" && pathname === "/api/consolidation/stop") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      let payload = {};
      try { payload = JSON.parse(body || "{}"); } catch (_) {}
      const targetTaskId = payload && payload.taskId ? String(payload.taskId) : null;
      const targetIp = payload && payload.ip ? String(payload.ip) : null;

      if (targetTaskId || targetIp) {
        const stoppedIps = [];
        for (const t of activeConsolidationTasks.values()) {
          if ((targetTaskId && t.taskId === targetTaskId) || (targetIp && t.ip === targetIp)) {
            t.aborted = true;
            stoppedIps.push(t.ip);
          }
        }
        if (stoppedIps.length > 0) {
          addConsolidationLog(`⏹️ ผู้ใช้สั่งหยุดการรวมเงินเฉพาะวง IP [${stoppedIps.join(', ')}] (วงอื่นยังทำงานต่อตามปกติ)`, 'warning');
          syncConsolidationGlobalState();
          return sendJSON({ success: true, stoppedIps, message: `สั่งหยุดการรวมเงินของวง IP [${stoppedIps.join(', ')}] เรียบร้อยแล้ว` });
        }
      }

      consolidationAborted = true;
      for (const t of activeConsolidationTasks.values()) {
        t.aborted = true;
      }
      if (activeConsolidationTasks.size === 0) {
        consolidationState.running = false;
        consolidationState.status = 'stopped';
      }
      syncConsolidationGlobalState();
      addConsolidationLog('⏹️ ผู้ใช้สั่งหยุดกระบวนการรวมเงินทั้งหมด', 'warning');
      return sendJSON({ success: true, message: "ยกเลิกกระบวนการรวมเงินเรียบร้อย" });
    });
    return;
  }

  // ==========================================
  // 🌾 SECRET AUTO FARM LV.20 & AUTO-TRADE ORCHESTRATOR API
  // ==========================================
  if (pathname.startsWith("/api/autofarm/")) {
    // GET /api/autofarm/state — Season Pass 20-Gem Rush dashboard (pulls existing main profiles)
    if (req.method === "GET" && pathname === "/api/autofarm/state") {
      const afState = loadAutoFarmState();
      const mainProfiles = loadProfiles() || [];
      const mainMap = new Map(mainProfiles.map(p => [p.id, p]));
      let afDirty = false;

      // Drop entries referencing removed main profiles (never touches profiles.json!)
      const validEntries = afState.entries.filter(e => e && mainMap.has(e.profileId));
      if (validEntries.length !== afState.entries.length) {
        afState.entries = validEntries;
        afDirty = true;
      }

      const enriched = await mapWithConcurrency(
        afState.entries,
        10,
        async (entry) => {
          const p = mainMap.get(entry.profileId);
          const isBrowserOpen = Boolean(browserMode && typeof browserMode.isOpen === "function" && browserMode.isOpen(p.id));
          let liveState = null;
          if (p.debugPort && isBrowserOpen) {
            liveState = await queryClientState(p.debugPort).catch(() => null);
            if (!liveState || liveState.error) {
              const recentCached = clientStateCacheByPort.get(p.debugPort);
              if (recentCached && recentCached.state && (Date.now() - recentCached.ts < 180000)) {
                liveState = { ...JSON.parse(JSON.stringify(recentCached.state)), _cachedFallback: true };
              }
            }
          }

          const gr = liveState && liveState.gemRush ? liveState.gemRush : null;
          if (gr) {
            const wantSessionId = Number(entry.sessionId || afState.config.sessionId || 0);
            const grMatchesSession = !wantSessionId || Number(gr.sessionId || 0) === wantSessionId;
            if (grMatchesSession) {
              if (Number(gr.cycles) > (Number(entry.cycles) || 0)) {
                entry.cycles = Number(gr.cycles);
                afDirty = true;
              }
              if (Number(gr.gemsEarned) > (Number(entry.gemsEarned) || 0)) {
                entry.gemsEarned = Number(gr.gemsEarned);
                afDirty = true;
              }
              if (gr.lastCycleMs > 0) entry.lastCycleMs = Number(gr.lastCycleMs);
            }
            // Always preserve cumulative gold deposited across all shared vaults!
            if (Number(gr.totalCoinsDeposited) > (Number(entry.totalCoinsDeposited) || 0)) {
              entry.totalCoinsDeposited = Number(gr.totalCoinsDeposited);
              afDirty = true;
            }
            if (entry.ineligibleReason === "no_lv45") {
              entry.eligible = null;
              entry.ineligibleReason = "";
              afDirty = true;
            }
            if (gr.ineligibleReason && gr.ineligibleReason !== "no_lv45" && entry.ineligibleReason !== gr.ineligibleReason) {
              entry.eligible = false;
              entry.ineligibleReason = gr.ineligibleReason;
              afDirty = true;
            } else if (gr.eligible === true && entry.eligible !== true && (!gr.ineligibleReason || gr.ineligibleReason === "no_lv45")) {
              entry.eligible = true;
              entry.ineligibleReason = "";
              afDirty = true;
            }
            if (Number(gr.maxSlotLv) > 0 && entry.maxSlotLv !== Number(gr.maxSlotLv)) {
              entry.maxSlotLv = Number(gr.maxSlotLv);
              afDirty = true;
            }
            if (gr.emptySlotsCount !== undefined) entry.emptySlotsCount = Number(gr.emptySlotsCount) || 0;
            if (gr.totalSlotsCount !== undefined) entry.totalSlotsCount = Number(gr.totalSlotsCount) || 0;
            if (gr.returnCharName) entry.returnCharName = gr.returnCharName;
            if (mergeEntryTempMemory(entry, gr)) afDirty = true;
            if (gr.phase) entry.phase = gr.phase;
            if (gr.statusText) entry.statusText = gr.statusText;
            if (typeof gr.liveGems === "number") entry.lastGems = gr.liveGems;
            entry.updatedAt = Date.now();
          }

          return {
            id: p.id,
            profileId: p.id,
            name: p.name || p.id,
            account: p.account || "",
            serverName: p.serverName || "",
            charName: p.lastCharName || p.charName || "",
            lastCharName: p.lastCharName || p.charName || "",
            lastCharClass: p.lastCharClass || p.charClass || "",
            lastBaseLv: Number(liveState?.baseLv || p.lastBaseLv || 0) || null,
            lastZeny: liveState?.zeny != null ? Number(liveState.zeny) : (p.lastZeny ?? null),
            port: p.debugPort,
            debugPort: p.debugPort,
            isRunning: isBrowserOpen,
            liveState,
            windowState: windowStates[p.id] || { isHidden: false, zeroRender: false },
            addedAt: entry.addedAt || 0,
            eligible: entry.eligible ?? null,
            ineligibleReason: entry.ineligibleReason || "",
            maxSlotLv: Number(entry.maxSlotLv) || 0,
            emptySlotsCount: Number(entry.emptySlotsCount) || 0,
            totalSlotsCount: Number(entry.totalSlotsCount) || 0,
            cycles: Number(entry.cycles) || 0,
            gemsEarned: Number(entry.gemsEarned) || 0,
            totalCoinsDeposited: Number(entry.totalCoinsDeposited) || 0,
            lastCycleMs: Number(entry.lastCycleMs) || 0,
            lastGems: typeof liveState?.gems === "number" ? liveState.gems : (entry.lastGems ?? null),
            tempSlot: Number.isInteger(gr?.tempSlot) && gr.tempSlot >= 0 ? gr.tempSlot : (Number.isInteger(entry.tempSlot) ? entry.tempSlot : -1),
            dedicatedTempSlot: Number.isInteger(gr?.dedicatedTempSlot) && gr.dedicatedTempSlot >= 0 ? gr.dedicatedTempSlot : (Number.isInteger(entry.dedicatedTempSlot) ? entry.dedicatedTempSlot : -1),
            tempCharName: gr ? (gr.tempCharName || "") : (entry.tempCharName || ""),
            lastTempCharName: entry.lastTempCharName || (gr && (gr.tempCharName || gr.reuseTempName)) || "",
            returnCharName: entry.returnCharName || p.lastCharName || p.charName || "",
            phase: gr ? (gr.phase || "idle") : (entry.phase || "idle"),
            statusText: gr ? (gr.statusText || "") : (entry.statusText || ""),
            manualPaused: Boolean(entry.manualPaused),
            isActivelyRunning: Boolean(afState.config.running && !entry.manualPaused && !entry.ineligibleReason),
            gemRush: gr
          };
        }
      );

      const totCycles = afState.entries.reduce((s, e) => s + (Number(e.cycles) || 0), 0);
      const totGems = afState.entries.reduce((s, e) => s + (Number(e.gemsEarned) || 0), 0);
      const totCoins = afState.entries.reduce((s, e) => s + (Number(e.totalCoinsDeposited) || 0), 0);
      if (afState.config.totalCycles !== totCycles || afState.config.totalGemsEarned !== totGems || afState.config.totalCoinsDeposited !== totCoins) {
        afState.config.totalCycles = totCycles;
        afState.config.totalGemsEarned = totGems;
        afState.config.totalCoinsDeposited = totCoins;
        afDirty = true;
      }
      if (afDirty) saveAutoFarmState(afState);

      const pulledSet = new Set(afState.entries.map(e => e.profileId));
      const availableMainProfiles = mainProfiles.map(p => {
        const isOpen = Boolean(browserMode && typeof browserMode.isOpen === "function" && browserMode.isOpen(p.id));
        const cached = p.debugPort ? clientStateCacheByPort.get(p.debugPort)?.state : null;
        return {
          id: p.id,
          name: p.name || p.id,
          account: p.account || "",
          charName: cached?.charName || p.lastCharName || p.charName || "",
          baseLv: Number(cached?.baseLv || p.lastBaseLv || 0) || null,
          serverName: cached?.serverName || p.serverName || "",
          isRunning: isOpen,
          alreadyPulled: pulledSet.has(p.id)
        };
      });

      return sendJSON({
        success: true,
        config: afState.config,
        profiles: enriched,
        availableMainProfiles
      });
    }

    // POST /api/autofarm/config
    if (req.method === "POST" && pathname === "/api/autofarm/config") {
      let body = "";
      req.on("data", c => { body += c; if (Buffer.byteLength(body, "utf8") > 32768) req.destroy(); });
      req.on("end", () => {
        try {
          const data = JSON.parse(body || "{}");
          const afState = loadAutoFarmState();
          if (data.vaultRushEnabled !== undefined) afState.config.vaultRushEnabled = Boolean(data.vaultRushEnabled);
          if (data.takeGems20 !== undefined) afState.config.takeGems20 = Boolean(data.takeGems20);
          if (data.depositPassCoins !== undefined) afState.config.depositPassCoins = Boolean(data.depositPassCoins);
          if (afState.config.takeGems20 === false && afState.config.depositPassCoins === false) {
            afState.config.takeGems20 = true;
          }
          if (data.autoLaunchClosed !== undefined) afState.config.autoLaunchClosed = Boolean(data.autoLaunchClosed);
          if (data.organicModeEnabled !== undefined) afState.config.organicModeEnabled = Boolean(data.organicModeEnabled);
          if (data.minCycleMin !== undefined) {
            const v = Number(data.minCycleMin);
            if (Number.isFinite(v)) afState.config.minCycleMin = Math.max(2, Math.min(180, Math.round(v)));
          }
          if (data.maxCycleMin !== undefined) {
            const v = Number(data.maxCycleMin);
            if (Number.isFinite(v)) afState.config.maxCycleMin = Math.max(2, Math.min(240, Math.round(v)));
          }
          if ((Number(afState.config.maxCycleMin) || 18) < (Number(afState.config.minCycleMin) || 10)) {
            afState.config.maxCycleMin = Number(afState.config.minCycleMin) || 10;
          }
          if (data.alternateMainChar !== undefined) afState.config.alternateMainChar = Boolean(data.alternateMainChar);
          if (data.mainBreaksMin !== undefined) {
            const v = Number(data.mainBreaksMin);
            if (Number.isFinite(v)) afState.config.mainBreaksMin = Math.max(0, Math.min(4, Math.round(v)));
          }
          if (data.mainBreaksMax !== undefined) {
            const v = Number(data.mainBreaksMax);
            if (Number.isFinite(v)) afState.config.mainBreaksMax = Math.max(0, Math.min(4, Math.round(v)));
          }
          if ((Number(afState.config.mainBreaksMax) ?? 2) < (Number(afState.config.mainBreaksMin) ?? 1)) {
            afState.config.mainBreaksMax = Number(afState.config.mainBreaksMin) ?? 1;
          }
          if (data.staggerStartOnMain !== undefined) afState.config.staggerStartOnMain = Boolean(data.staggerStartOnMain);
          saveAutoFarmState(afState);

          // Push updated options to any currently-open pulled clients immediately (live mode switching!)
          const syncPatchJson = JSON.stringify(buildGemRushSyncFields(afState.config));
          const mainMap = new Map((loadProfiles() || []).map(p => [p.id, p]));
          for (const e of afState.entries) {
            const p = mainMap.get(e.profileId);
            if (p && p.debugPort && browserMode.isOpen(p.id)) {
              evalProfilePort(p.debugPort, `if (typeof window.__setGemRushConfig === 'function') window.__setGemRushConfig(${syncPatchJson});`, 2000).catch(() => {});
            }
          }
          return sendJSON({ success: true, config: afState.config });
        } catch (e) {
          return sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }

    // POST /api/autofarm/profiles/pull — Pull selected existing profiles from Main Profiles into Auto Farm
    if (req.method === "POST" && pathname === "/api/autofarm/profiles/pull") {
      let body = "";
      req.on("data", c => { body += c; if (Buffer.byteLength(body, "utf8") > 65536) req.destroy(); });
      req.on("end", () => {
        try {
          const data = JSON.parse(body || "{}");
          const ids = Array.isArray(data.profileIds) ? data.profileIds.map(String) : [];
          const afState = loadAutoFarmState();
          const mainProfiles = loadProfiles() || [];
          const mainMap = new Map(mainProfiles.map(p => [p.id, p]));
          const existingSet = new Set(afState.entries.map(e => e.profileId));
          let addedCount = 0;

          for (const pid of ids) {
            if (!mainMap.has(pid) || existingSet.has(pid)) continue;
            const mp = mainMap.get(pid);
            afState.entries.push({
              profileId: pid,
              addedAt: Date.now(),
              eligible: null,
              ineligibleReason: "",
              maxSlotLv: Number(mp.lastBaseLv) || 0,
              emptySlotsCount: 0,
              totalSlotsCount: 0,
              cycles: 0,
              gemsEarned: 0,
              totalCoinsDeposited: 0,
              lastCycleMs: 0,
              tempCharName: "",
              returnCharName: mp.lastCharName || mp.charName || "",
              phase: "idle",
              statusText: "รอเช็กช่องว่างตัวละครเมื่อเริ่มรัน",
              updatedAt: Date.now()
            });
            existingSet.add(pid);
            addedCount++;
          }
          saveAutoFarmState(afState);
          if (afState.config.running && addedCount > 0) {
            setImmediate(() => runAutoFarmOrchestratorTick().catch(() => {}));
          }
          return sendJSON({ success: true, addedCount, totalEntries: afState.entries.length, config: afState.config });
        } catch (e) {
          return sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }

    // POST /api/autofarm/toggle — Start / Stop Season Pass 20-Gem Rush across pulled profiles
    if (req.method === "POST" && pathname === "/api/autofarm/toggle") {
      let body = "";
      req.on("data", c => { body += c; if (Buffer.byteLength(body, "utf8") > 16384) req.destroy(); });
      req.on("end", async () => {
        try {
          const data = JSON.parse(body || "{}");
          const afState = loadAutoFarmState();
          const nextRunning = data.running !== undefined ? Boolean(data.running) : !afState.config.running;
          if (nextRunning && afState.entries.length === 0) {
            return sendJSON({ success: false, error: "กรุณากด '➕ ดึงโปรไฟล์จากหน้าหลัก' อย่างน้อย 1 จอก่อนเริ่มรันระบบ" }, 400);
          }

          afState.config.running = nextRunning;
          if (nextRunning) {
            const newSessionId = Date.now();
            afState.config.startedAt = newSessionId;
            afState.config.sessionId = newSessionId;
            afState.config.stopEnforceUntil = 0;
            // Reset session cycle & gem counters on fresh Start; KEEP cumulative totalCoinsDeposited across all shared vaults!
            afState.config.totalCycles = 0;
            afState.config.totalGemsEarned = 0;
            for (const entry of afState.entries) {
              if (!entry) continue;
              entry.manualPaused = false;
              entry.stopEnforceUntil = 0;
              entry.eligible = null;
              entry.ineligibleReason = "";
              entry.startedAt = newSessionId;
              entry.sessionId = newSessionId;
              entry.cycles = 0;
              entry.gemsEarned = 0;
              entry.lastCycleMs = 0;
            }
          } else {
            afState.config.stopEnforceUntil = Date.now() + 60000;
            for (const entry of afState.entries) {
              if (!entry) continue;
              entry.stopEnforceUntil = Date.now() + 60000;
            }
          }
          afState.config.lastStatusText = nextRunning
            ? "💎 กำลังตรวจสอบช่องตัวละครและเริ่มปั๊มเพชรจันทร์ (20 เพชร/รอบ)..."
            : "🛑 กำลังหยุด Gem Rush และพาทุกจอกลับไปทำงานตัวหลักตามปกติ...";
          saveAutoFarmState(afState);

          const mainMap = new Map((loadProfiles() || []).map(p => [p.id, p]));
          if (nextRunning) {
            const sid = Number(afState.config.sessionId || Date.now());
            await Promise.all(afState.entries.map(async (entry) => {
              const p = mainMap.get(entry.profileId);
              if (!p) return;
              const startPatchJson = JSON.stringify({
                enabled: true,
                resetCycles: true,
                resetIneligible: true,
                sessionId: sid,
                ...buildGemRushSyncFields(afState.config),
                ...buildGemRushEntryMemoryPatch(entry)
              });
              seedGemRushBrowserStorage(p, true, afState.config, entry);
              if (p.debugPort) {
                await evalProfilePort(p.debugPort, `if (typeof window.__setGemRushConfig === 'function') window.__setGemRushConfig(${startPatchJson});`, 2500).catch(() => {});
              }
            }));
            setImmediate(() => runAutoFarmOrchestratorTick().catch(() => {}));
          } else {
            // Stop cleanly on EVERY pulled client (even if browserMode.isOpen is stale or screen is mid-transition)
            await Promise.all(afState.entries.map(async (entry) => {
              const p = mainMap.get(entry.profileId);
              if (!p) return;
              entry.statusText = "🛑 กำลังหยุด Gem Rush และพากลับตัวหลัก...";
              entry.updatedAt = Date.now();
              seedGemRushBrowserStorage(p, false, afState.config);
              if (p.debugPort) {
                await evalProfilePort(p.debugPort, `(() => {
                  if (typeof window.__stopGemRushAndRestore === 'function') return window.__stopGemRushAndRestore({ cleanupTemp: true });
                  try {
                    const raw = localStorage.getItem('pelican_gem_rush_state_v1');
                    if (raw) {
                      const obj = JSON.parse(raw);
                      obj.enabled = false;
                      obj.phase = 'idle';
                      localStorage.setItem('pelican_gem_rush_state_v1', JSON.stringify(obj));
                    }
                    if (window.__gemRushState) { window.__gemRushState.enabled = false; window.__gemRushState.phase = 'idle'; }
                    const g = window.NC && window.NC.game;
                    if (g && window.NC.Auto && window.NC.Auto.on) {
                      if (typeof window.NC.Auto.stop === 'function') window.NC.Auto.stop(g);
                      else if (typeof window.NC.Auto.toggle === 'function') window.NC.Auto.toggle(g);
                    }
                    if (window.NC && window.NC.Travel && window.NC.Travel.on) window.NC.Travel.stop('หยุด Gem Rush');
                  } catch (_) {}
                  return true;
                })()`, 3500).catch(() => {});
              }
            }));
            saveAutoFarmState(afState);
          }
          return sendJSON({ success: true, running: afState.config.running, config: afState.config });
        } catch (e) {
          return sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }

    // POST /api/autofarm/profiles/:id/toggle — Start / Pause Gem Rush on a SINGLE pulled profile without affecting other screens!
    if (req.method === "POST" && pathname.match(/^\/api\/autofarm\/profiles\/[^/]+\/toggle$/)) {
      const id = decodeURIComponent(pathname.split("/")[4]);
      let body = "";
      req.on("data", c => { body += c; if (Buffer.byteLength(body, "utf8") > 16384) req.destroy(); });
      req.on("end", async () => {
        try {
          const data = JSON.parse(body || "{}");
          const afState = loadAutoFarmState();
          const entry = afState.entries.find(e => e && e.profileId === id);
          if (!entry) return sendJSON({ success: false, error: "ไม่พบโปรไฟล์นี้ในหน้า Auto Farm" }, 404);

          const isCurrentlyActive = Boolean(afState.config.running && !entry.manualPaused && !entry.ineligibleReason);
          const wantRunning = data.running !== undefined ? Boolean(data.running) : !isCurrentlyActive;
          const p = (loadProfiles() || []).find(x => x && x.id === id) || null;
          const nowTs = Date.now();

          if (!wantRunning) {
            entry.manualPaused = true;
            entry.stopEnforceUntil = nowTs + 60000;
            entry.statusText = "⏸ กำลังหยุดจอนี้และพากลับตัวหลัก...";
            entry.updatedAt = nowTs;
            const anyOtherActive = afState.entries.some(e => e && e.profileId !== id && !e.manualPaused && !e.ineligibleReason);
            if (!anyOtherActive && afState.config.running) {
              afState.config.running = false;
              afState.config.stopEnforceUntil = nowTs + 60000;
              afState.config.lastStatusText = "⏸ หยุดพักครบทุกจอแล้ว — กดเริ่มเฉพาะจอที่ต้องการได้ทันที";
            }
            saveAutoFarmState(afState);

            if (p) {
              seedGemRushBrowserStorage(p, false, afState.config);
              if (p.debugPort) {
                await evalProfilePort(p.debugPort, `(() => {
                  if (typeof window.__stopGemRushAndRestore === 'function') return window.__stopGemRushAndRestore({ cleanupTemp: true, manualStop: true });
                  try {
                    const raw = localStorage.getItem('pelican_gem_rush_state_v1');
                    if (raw) {
                      const obj = JSON.parse(raw);
                      obj.enabled = false;
                      obj.phase = 'idle';
                      obj.manualStoppedAt = Date.now();
                      localStorage.setItem('pelican_gem_rush_state_v1', JSON.stringify(obj));
                    }
                    if (window.__gemRushState) { window.__gemRushState.enabled = false; window.__gemRushState.phase = 'idle'; window.__gemRushState.manualStoppedAt = Date.now(); }
                    const g = window.NC && window.NC.game;
                    if (g && window.NC.Auto && window.NC.Auto.on) {
                      if (typeof window.NC.Auto.stop === 'function') window.NC.Auto.stop(g);
                      else if (typeof window.NC.Auto.toggle === 'function') window.NC.Auto.toggle(g);
                    }
                    if (window.NC && window.NC.Travel && window.NC.Travel.on) window.NC.Travel.stop('หยุด Gem Rush');
                  } catch (_) {}
                  return true;
                })()`, 3500).catch(() => {});
              }
            }
            return sendJSON({ success: true, running: false, globalRunning: afState.config.running, entry, config: afState.config });
          }

          // Start / Resume ONLY this profile!
          // If global Auto Farm was stopped, mark all OTHER entries as paused so starting 1 screen never starts the others!
          if (!afState.config.running) {
            for (const other of afState.entries) {
              if (!other || other.profileId === id) continue;
              other.manualPaused = true;
            }
            afState.config.running = true;
            afState.config.startedAt = nowTs;
            afState.config.stopEnforceUntil = 0;
            if (!afState.config.sessionId) afState.config.sessionId = nowTs;
          }
          entry.manualPaused = false;
          entry.stopEnforceUntil = 0;
          entry.eligible = null;
          entry.ineligibleReason = "";
          entry.startedAt = nowTs;
          entry.sessionId = nowTs;
          entry.cycles = 0;
          entry.gemsEarned = 0;
          entry.lastCycleMs = 0;
          entry.statusText = "💎 กำลังเริ่มรันจอนี้ (ตรวจสอบช่องว่างตัวละคร)...";
          entry.updatedAt = nowTs;

          afState.config.totalCycles = afState.entries.reduce((s, e) => s + (Number(e.cycles) || 0), 0);
          afState.config.totalGemsEarned = afState.entries.reduce((s, e) => s + (Number(e.gemsEarned) || 0), 0);
          saveAutoFarmState(afState);

          if (p) {
            const singleStartJson = JSON.stringify({
              enabled: true,
              resetCycles: true,
              resetIneligible: true,
              sessionId: nowTs,
              ...buildGemRushSyncFields(afState.config),
              ...buildGemRushEntryMemoryPatch(entry)
            });
            seedGemRushBrowserStorage(p, true, afState.config, entry);
            if (p.debugPort && browserMode.isOpen(p.id)) {
              await evalProfilePort(p.debugPort, `if (typeof window.__setGemRushConfig === 'function') window.__setGemRushConfig(${singleStartJson});`, 2500).catch(() => {});
            }
          }
          setImmediate(() => runAutoFarmOrchestratorTick().catch(() => {}));
          return sendJSON({ success: true, running: true, globalRunning: afState.config.running, entry, config: afState.config });
        } catch (e) {
          return sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }

    // POST /api/autofarm/profiles/:id/recheck — Clear ineligible stamp & re-check empty slot
    if (req.method === "POST" && pathname.match(/^\/api\/autofarm\/profiles\/[^/]+\/recheck$/)) {
      const id = decodeURIComponent(pathname.split("/")[4]);
      const afState = loadAutoFarmState();
      const entry = afState.entries.find(e => e.profileId === id);
      if (!entry) return sendJSON({ success: false, error: "ไม่พบโปรไฟล์นี้ในหน้า Auto Farm" }, 404);
      entry.eligible = null;
      entry.ineligibleReason = "";
      entry.statusText = "🔍 กำลังตรวจสอบช่องตัวละครใหม่...";
      entry.updatedAt = Date.now();
      saveAutoFarmState(afState);

      const p = (loadProfiles() || []).find(x => x.id === id);
      if (p && p.debugPort && browserMode.isOpen(p.id)) {
        if (afState.config.running && !entry.manualPaused) {
          const recheckJson = JSON.stringify({ enabled: true, resetIneligible: true, ...buildGemRushSyncFields(afState.config), ...buildGemRushEntryMemoryPatch(entry) });
          await evalProfilePort(p.debugPort, `if (typeof window.__setGemRushConfig === 'function') window.__setGemRushConfig(${recheckJson});`, 3000).catch(() => {});
        } else {
          const recheckMemJson = JSON.stringify({ resetIneligible: true, ...buildGemRushEntryMemoryPatch(entry) });
          const chk = await evalProfilePort(p.debugPort, `(() => {
            if (typeof window.__setGemRushConfig === 'function') window.__setGemRushConfig(${recheckMemJson});
            return typeof window.__checkGemRushEligibility === 'function';
          })()`, 2500).catch(() => null);
          void chk;
        }
      }
      return sendJSON({ success: true, entry });
    }

    // POST /api/autofarm/profiles/bulk-remove — Remove ineligible or all entries from Auto Farm (NEVER deletes main profiles!)
    if (req.method === "POST" && pathname === "/api/autofarm/profiles/bulk-remove") {
      let body = "";
      req.on("data", c => { body += c; if (Buffer.byteLength(body, "utf8") > 32768) req.destroy(); });
      req.on("end", async () => {
        try {
          const data = JSON.parse(body || "{}");
          const mode = String(data.mode || "ineligible"); // 'ineligible' | 'all' | 'selected'
          const selectedSet = new Set(Array.isArray(data.ids) ? data.ids.map(String) : []);
          const afState = loadAutoFarmState();
          const mainMap = new Map((loadProfiles() || []).map(p => [p.id, p]));
          const toRemove = afState.entries.filter(e => {
            if (mode === "ineligible") return Boolean(e.ineligibleReason);
            if (mode === "all") return true;
            if (mode === "selected") return selectedSet.has(e.profileId);
            return false;
          });
          for (const e of toRemove) {
            const p = mainMap.get(e.profileId);
            if (!p) continue;
            seedGemRushBrowserStorage(p, false, afState.config);
            if (p.debugPort && browserMode.isOpen(p.id)) {
              await evalProfilePort(p.debugPort, `if (typeof window.__stopGemRushAndRestore === 'function') window.__stopGemRushAndRestore({ cleanupTemp: true });`, 2500).catch(() => {});
            }
          }
          const rmSet = new Set(toRemove.map(e => e.profileId));
          afState.entries = afState.entries.filter(e => !rmSet.has(e.profileId));
          if (afState.entries.length === 0) afState.config.running = false;
          saveAutoFarmState(afState);
          return sendJSON({ success: true, removedCount: toRemove.length, config: afState.config });
        } catch (e) {
          return sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }

    // DELETE /api/autofarm/profiles/:id — Remove profile from Auto Farm tab ONLY (returns to normal main bot; NEVER deletes main profile!)
    if (req.method === "DELETE" && pathname.match(/^\/api\/autofarm\/profiles\/[^/]+$/)) {
      const id = decodeURIComponent(pathname.split("/")[4]);
      const afState = loadAutoFarmState();
      const idx = afState.entries.findIndex(e => e.profileId === id);
      if (idx === -1) return sendJSON({ success: false, error: "ไม่พบโปรไฟล์นี้ในหน้า Auto Farm" }, 404);
      const p = (loadProfiles() || []).find(x => x.id === id);
      if (p) {
        seedGemRushBrowserStorage(p, false, afState.config);
        if (p.debugPort && browserMode.isOpen(p.id)) {
          await evalProfilePort(p.debugPort, `if (typeof window.__stopGemRushAndRestore === 'function') window.__stopGemRushAndRestore({ cleanupTemp: true });`, 3000).catch(() => {});
        }
      }
      afState.entries.splice(idx, 1);
      if (afState.entries.length === 0) afState.config.running = false;
      saveAutoFarmState(afState);
      return sendJSON({ success: true, config: afState.config });
    }
  }

  // ==========================================
  // PLAN PROFILES & WORKFLOW BUILDER API
  // ==========================================

  // ==========================================
  // GAME INSTALLER & PATCHER API
  // ==========================================

  // GET /api/game-install/status
  if (req.method === "GET" && pathname === "/api/game-install/status") {
    const qPath = parsedUrl.searchParams.get("path");
    const status = installer.checkStatus(qPath);
    return sendJSON({ success: true, ...status });
  }

  // GET/POST /api/launch-mode ({ launchMode: 'electron' | 'browser', browserKind: 'chrome' | 'edge' })
  if (pathname === "/api/launch-mode") {
    if (req.method === "GET") {
      const raw = typeof installer.loadRawSettings === "function" ? (installer.loadRawSettings() || {}) : {};
      const st = installer.loadSettings() || {};
      const launchMode = st.launchMode || "browser";
      const browserKind = st.browserKind || "chrome";
      return sendJSON({
        success: true,
        launchMode,
        browserKind,
        browserKindConfigured: Boolean(raw.browserKind && ["chrome", "edge"].includes(raw.browserKind)),
        chrome: !!browserMode.findBrowser("chrome"),
        edge: !!browserMode.findBrowser("edge"),
        browserPath: browserMode.findBrowser(browserKind)
      });
    }
    if (req.method === "POST") {
      let body = "";
      req.on("data", c => body += c);
      req.on("end", () => {
        try {
          const data = JSON.parse(body || "{}");
          const st = installer.loadSettings() || {};
          if (["electron", "browser"].includes(data.launchMode)) st.launchMode = data.launchMode;
          if (["chrome", "edge"].includes(data.browserKind)) st.browserKind = data.browserKind;
          installer.saveSettings(st);
          sendJSON({
            success: true,
            launchMode: st.launchMode,
            browserKind: st.browserKind,
            browserKindConfigured: true,
            browserPath: browserMode.findBrowser(st.browserKind)
          });
        } catch (e) { sendJSON({ success: false, error: e.message }, 400); }
      });
      return;
    }
  }

  // GET/POST /api/device-nickname ({ nickname: '...' })
  if (pathname === "/api/device-nickname") {
    if (req.method === "GET") {
      const defaultNick = getDefaultDeviceNickname();
      const currentNick = getEffectiveDeviceNickname();
      const accessMeta = typeof humanCheckSolver.getAccessState === "function" ? humanCheckSolver.getAccessState() : {};
      return sendJSON({
        success: true,
        nickname: currentNick,
        defaultNickname: defaultNick,
        ...accessMeta
      });
    }
    if (req.method === "POST") {
      let body = "";
      req.on("data", c => body += c);
      req.on("end", () => {
        try {
          const data = JSON.parse(body || "{}");
          const st = installer.loadSettings() || {};
          const cleaned = typeof data.nickname === 'string' ? data.nickname.trim().slice(0, 32) : '';
          st.deviceNickname = cleaned;
          installer.saveSettings(st);
          const nextNick = st.deviceNickname || getDefaultDeviceNickname();
          if (discordService && typeof discordService.setDeviceNickname === 'function') {
            discordService.setDeviceNickname(nextNick);
          }
          if (!TEST_INSTANCE && typeof humanCheckSolver.syncAccessStatus === 'function' && humanCheckSolver.getAccessState?.().accountId) {
            humanCheckSolver.syncAccessStatus(nextNick).catch(() => {});
          }
          const accessMeta = typeof humanCheckSolver.getAccessState === "function" ? humanCheckSolver.getAccessState() : {};
          sendJSON({
            success: true,
            nickname: nextNick,
            defaultNickname: getDefaultDeviceNickname(),
            ...accessMeta
          });
        } catch (e) {
          sendJSON({ success: false, error: e.message }, 400);
        }
      });
      return;
    }
  }

  // POST /api/game-install/install
  if (req.method === "POST" && pathname === "/api/game-install/install") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        // Program Files installs need admin rights -> installScriptAsync asks once through UAC
        installer.installScriptAsync(payload.gamePath)
          .then(result => sendJSON(result, result.success ? 200 : 500))
          .catch(e => sendJSON({ success: false, error: e.message }, 500));
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/game-install/restore
  if (req.method === "POST" && pathname === "/api/game-install/restore") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        const result = installer.restoreOriginal(payload.gamePath);
        return sendJSON(result, result.success ? 200 : 500);
      } catch (e) {
        return sendJSON({ success: false, error: e.message }, 400);
      }
    });
    return;
  }

  // POST /api/game-install/browse
  if (req.method === "POST" && pathname === "/api/game-install/browse") {
    installer.browseFolder().then((result) => {
      return sendJSON(result);
    }).catch((err) => {
      return sendJSON({ success: false, error: err.message }, 500);
    });
    return;
  }

  // GET /api/game-install/manager-update
  if (req.method === "GET" && pathname === "/api/game-install/manager-update") {
    installer.checkManagerOnlineUpdate().then((result) => {
      return sendJSON(result);
    }).catch((err) => {
      return sendJSON({ success: false, error: err.message }, 500);
    });
    return;
  }

    // GET /api/plan-profiles (List all plan profiles & assignments)
  // GET /api/game-items — the game's equipment (its /wiki-data, the same data as the in-game wiki) with icon
  // URLs, for the plan's gear set editor. Cached 6 h in memory and on disk (works offline from the last copy).
  if (req.method === "GET" && pathname === "/api/game-items") {
    try {
      sendJSON({ success: true, ...(await getGameItems()) });
    } catch (e) {
      sendJSON({ success: false, error: e.message }, 502);
    }
    return;
  }

  if (req.method === "GET" && pathname === "/api/plan-profiles") {
    const plansData = loadPlans();
    return sendJSON({
      success: true,
      profiles: plansData.profiles || [],
      assignments: plansData.assignments || {}
    });
  }

  // POST /api/plan-profiles (Create new plan profile)
  if (req.method === "POST" && pathname === "/api/plan-profiles") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        const payload = JSON.parse(body);
        const plansData = loadPlans();
        const newPlan = {
          id: "plan_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
          name: (payload.name || "New Plan").trim(),
          description: payload.description || "",
          planType: payload.planType === "party_group" ? "party_group" : "solo",
          partySlots: Array.isArray(payload.partySlots) ? payload.partySlots.slice(0, 5).map(x => String(x || "").trim()) : undefined,
          hiddenInMainList: Boolean(payload.hiddenInMainList),
          parentGroupId: payload.parentGroupId ? String(payload.parentGroupId).trim() : undefined,
          class1Target: payload.class1Target || "priest",
          class2Target: payload.class2Target || "bishop",
          class3Target: payload.class3Target || "starsaint",
          autoQuestEnabled: payload.autoQuestEnabled !== false,
          autoJobChange: payload.autoJobChange !== false,
          autoStatSkillEnabled: payload.autoStatSkillEnabled !== false,
          autoUpgradeGems: payload.autoUpgradeGems !== false,
          eventPet: payload.eventPet !== false,
          class1JobLevel: planJobLevel(payload.class1JobLevel, 10),
          class2JobLevel: planJobLevel(payload.class2JobLevel, 50),
          skillBuild: payload.skillBuild || null,
          statBuild: payload.statBuild || null,
          gearPlan: payload.gearPlan || null,
          partyConfig: payload.partyConfig || null,
          triggers: Array.isArray(payload.triggers) ? payload.triggers : [],
          cloudPlanId: String(payload.cloudPlanId || "").trim(),
          cloudUploader: String(payload.cloudUploader || "").trim(),
          cloudName: String(payload.cloudName || "").trim(),
          cloudIsAuthor: Boolean(payload.cloudIsAuthor),
          cloudUpdatedAt: Number(payload.cloudUpdatedAt) || 0,
          cloudAutoSync: payload.cloudAutoSync !== false,
          createdAt: Date.now(),
          updatedAt: Date.now()
        };
        plansData.profiles.push(newPlan);
        savePlans(plansData);
        return sendJSON({ success: true, profile: newPlan });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // PUT /api/plan-profiles/:id (Update plan profile)
  if (req.method === "PUT" && pathname.match(/^\/api\/plan-profiles\/[^/]+$/)) {
    const id = pathname.split("/")[3];
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        const payload = JSON.parse(body);
        const plansData = loadPlans();
        const idx = plansData.profiles.findIndex(p => p.id === id);
        if (idx === -1) return sendJSON({ success: false, error: "Plan profile not found" }, 404);

        plansData.profiles[idx] = {
          ...plansData.profiles[idx],
          name: payload.name !== undefined ? payload.name.trim() : plansData.profiles[idx].name,
          description: payload.description !== undefined ? payload.description : plansData.profiles[idx].description,
          planType: payload.planType !== undefined ? (payload.planType === "party_group" ? "party_group" : "solo") : (plansData.profiles[idx].planType || "solo"),
          partySlots: Array.isArray(payload.partySlots) ? payload.partySlots.slice(0, 5).map(x => String(x || "").trim()) : plansData.profiles[idx].partySlots,
          hiddenInMainList: typeof payload.hiddenInMainList === "boolean" ? payload.hiddenInMainList : Boolean(plansData.profiles[idx].hiddenInMainList),
          parentGroupId: payload.parentGroupId !== undefined ? (payload.parentGroupId ? String(payload.parentGroupId).trim() : undefined) : plansData.profiles[idx].parentGroupId,
          class1Target: payload.class1Target !== undefined ? payload.class1Target : (plansData.profiles[idx].class1Target || "priest"),
          class2Target: payload.class2Target !== undefined ? payload.class2Target : (plansData.profiles[idx].class2Target || "bishop"),
          class3Target: payload.class3Target !== undefined ? payload.class3Target : (plansData.profiles[idx].class3Target || "starsaint"),
          autoQuestEnabled: typeof payload.autoQuestEnabled === 'boolean' ? payload.autoQuestEnabled : (plansData.profiles[idx].autoQuestEnabled !== false),
          autoJobChange: typeof payload.autoJobChange === 'boolean' ? payload.autoJobChange : (plansData.profiles[idx].autoJobChange !== false),
          autoStatSkillEnabled: typeof payload.autoStatSkillEnabled === 'boolean' ? payload.autoStatSkillEnabled : (plansData.profiles[idx].autoStatSkillEnabled !== false),
          autoUpgradeGems: typeof payload.autoUpgradeGems === 'boolean' ? payload.autoUpgradeGems : plansData.profiles[idx].autoUpgradeGems,
          eventPet: typeof payload.eventPet === 'boolean' ? payload.eventPet : plansData.profiles[idx].eventPet,
          class1JobLevel: planJobLevel(payload.class1JobLevel !== undefined ? payload.class1JobLevel : plansData.profiles[idx].class1JobLevel, 10),
          class2JobLevel: planJobLevel(payload.class2JobLevel !== undefined ? payload.class2JobLevel : plansData.profiles[idx].class2JobLevel, 50),
          skillBuild: payload.skillBuild !== undefined ? payload.skillBuild : plansData.profiles[idx].skillBuild,
          statBuild: payload.statBuild !== undefined ? payload.statBuild : plansData.profiles[idx].statBuild,
          gearPlan: payload.gearPlan !== undefined ? payload.gearPlan : plansData.profiles[idx].gearPlan,
          partyConfig: payload.partyConfig !== undefined ? payload.partyConfig : plansData.profiles[idx].partyConfig,
          triggers: Array.isArray(payload.triggers) ? payload.triggers : plansData.profiles[idx].triggers,
          cloudPlanId: payload.cloudPlanId !== undefined ? String(payload.cloudPlanId || "").trim() : (plansData.profiles[idx].cloudPlanId || ""),
          cloudUploader: payload.cloudUploader !== undefined ? String(payload.cloudUploader || "").trim() : (plansData.profiles[idx].cloudUploader || ""),
          cloudName: payload.cloudName !== undefined ? String(payload.cloudName || "").trim() : (plansData.profiles[idx].cloudName || ""),
          cloudIsAuthor: payload.cloudIsAuthor !== undefined ? Boolean(payload.cloudIsAuthor) : Boolean(plansData.profiles[idx].cloudIsAuthor),
          cloudUpdatedAt: payload.cloudUpdatedAt !== undefined ? (Number(payload.cloudUpdatedAt) || 0) : (Number(plansData.profiles[idx].cloudUpdatedAt) || 0),
          cloudAutoSync: payload.cloudAutoSync !== undefined ? Boolean(payload.cloudAutoSync) : (plansData.profiles[idx].cloudAutoSync !== false),
          updatedAt: Date.now()
        };

        savePlans(plansData);

        // Send the edited plan to clients using it (their Plan Script on/off switch is left as is)
        planSync.pushToAssigned(plansData.profiles[idx]).catch(() => {});

        return sendJSON({ success: true, profile: plansData.profiles[idx] });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // DELETE /api/plan-profiles/:id (Delete plan profile)
  if (req.method === "DELETE" && pathname.match(/^\/api\/plan-profiles\/[^/]+$/)) {
    const id = pathname.split("/")[3];
    const plansData = loadPlans();
    const idx = plansData.profiles.findIndex(p => p.id === id);
    if (idx === -1) return sendJSON({ success: false, error: "Plan profile not found" }, 404);

    const usedBy = planSync.assignedProfiles(id);
    plansData.profiles.splice(idx, 1);
    planSync.clearClients(usedBy).catch(() => {});
    // Remove assignments & record deletion so built-in plans are never re-created
    if (plansData.assignments) {
      Object.keys(plansData.assignments).forEach(cId => {
        if (plansData.assignments[cId] === id) {
          delete plansData.assignments[cId];
          if (plansData.pendingEnable) delete plansData.pendingEnable[cId];
          if (plansData.userDisabled) delete plansData.userDisabled[cId];
        }
      });
    }
    if (!Array.isArray(plansData.deletedBuiltinIds)) plansData.deletedBuiltinIds = [];
    if (!plansData.deletedBuiltinIds.includes(id)) plansData.deletedBuiltinIds.push(id);
    plansData.builtinsSeeded = true;

    savePlans(plansData);
    return sendJSON({ success: true });
  }

  // POST /api/plan-profiles/:id/assign (Assign plan to a client card & sync live)
  if (req.method === "POST" && pathname.match(/^\/api\/plan-profiles\/[^/]+\/assign$/)) {
    const id = pathname.split("/")[3];
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body);
        // One client (clientProfileId) or a picked list (clientProfileIds); unassignProfileIds = unticked clients
        const addIds = Array.isArray(payload.clientProfileIds) ? payload.clientProfileIds : (payload.clientProfileId ? [payload.clientProfileId] : []);
        const removeIds = Array.isArray(payload.unassignProfileIds) ? payload.unassignProfileIds : [];
        if (!addIds.length && !removeIds.length) return sendJSON({ success: false, error: "ยังไม่ได้เลือกจอเกม" }, 400);

        const plansData = loadPlans();
        const plan = plansData.profiles.find(p => p.id === id);
        if (!plan) return sendJSON({ success: false, error: "Plan profile not found" }, 404);
        if (!plansData.assignments) plansData.assignments = {};
        if (!plansData.pendingEnable) plansData.pendingEnable = {};
        if (!plansData.userDisabled) plansData.userDisabled = {};
        const profiles = loadProfiles();
        const label = cid => { const p = profiles.find(x => x.id === cid); return p ? (p.name || cid) : cid; };

        // Send to each client now and switch Plan Script on; offline ones get it when they come online
        const live = [], later = [];
        for (const cid of addIds) {
          plansData.assignments[cid] = id;
          delete plansData.userDisabled[cid];
          const synced = await planSync.push(profiles.find(p => p.id === cid), plan, true);
          if (synced) { delete plansData.pendingEnable[cid]; live.push(label(cid)); }
          else { plansData.pendingEnable[cid] = true; later.push(label(cid)); }
        }
        const removed = [];
        for (const cid of removeIds) {
          if (plansData.assignments[cid] !== id || addIds.includes(cid)) continue;
          delete plansData.assignments[cid];
          delete plansData.pendingEnable[cid];
          delete plansData.userDisabled[cid];
          removed.push(cid);
        }
        savePlans(plansData);
        if (removed.length) await planSync.clearClients(removed.map(cid => profiles.find(p => p.id === cid)).filter(Boolean));

        const lines = [];
        if (live.length) lines.push(`ส่งแผนและเปิด Plan Script แล้ว: ${live.join(', ')}`);
        if (later.length) lines.push(`จะเริ่มเมื่อเปิดจอ (ออฟไลน์อยู่): ${later.join(', ')}`);
        if (removed.length) lines.push(`ถอดแผนออกจาก: ${removed.map(label).join(', ')}`);
        return sendJSON({
          success: true,
          planId: id,
          clientProfileId: addIds[0],
          syncedLive: live.length > 0,
          message: `แผน "${plan.name}"\n` + lines.join('\n')
        });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // POST /api/plan-profiles/:id/assign-party-group (Assign a 5-slot Party Group Plan to 5 screens & create one-time initial auto-party)
  if (req.method === "POST" && pathname.match(/^\/api\/plan-profiles\/[^/]+\/assign-party-group$/)) {
    const id = pathname.split("/")[3];
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        const slotAssignments = Array.isArray(payload.slotAssignments) ? payload.slotAssignments : [];
        if (slotAssignments.length === 0) {
          return sendJSON({ success: false, error: "ยังไม่ได้เลือกจอเกมสำหรับปาร์ตี้" }, 400);
        }

        const plansData = loadPlans();
        const groupPlan = plansData.profiles.find(p => p.id === id);
        if (!groupPlan) return sendJSON({ success: false, error: "ไม่พบกลุ่มแผนปาร์ตี้นี้" }, 404);
        if (!plansData.assignments) plansData.assignments = {};
        if (!plansData.pendingEnable) plansData.pendingEnable = {};
        if (!plansData.userDisabled) plansData.userDisabled = {};

        const profiles = loadProfiles();
        const label = cid => { const p = profiles.find(x => x.id === cid); return p ? (p.name || cid) : cid; };
        const live = [], later = [], slotSummaryLines = [];

        const validSlots = slotAssignments
          .filter(s => s && s.clientProfileId)
          .slice(0, 5);
        if (validSlots.length === 0) {
          return sendJSON({ success: false, error: "ไม่พบโปรไฟล์จอเกมที่เลือก" }, 400);
        }

        const leaderSlot = validSlots.find(s => Number(s.slotIndex) === 0) || validSlots[0];
        const leaderProfileId = String(leaderSlot.clientProfileId);
        const memberProfileIds = validSlots
          .map(s => String(s.clientProfileId))
          .filter(cid => cid && cid !== leaderProfileId);

        for (let i = 0; i < validSlots.length; i++) {
          const item = validSlots[i];
          const cid = String(item.clientProfileId);
          const slotIdx = Number.isFinite(Number(item.slotIndex)) ? Number(item.slotIndex) : i;
          const fallbackSubId = Array.isArray(groupPlan.partySlots) ? groupPlan.partySlots[slotIdx] : "";
          const wantedSubId = String(item.subPlanId || fallbackSubId || "").trim();
          const subPlan = (wantedSubId && plansData.profiles.find(p => p.id === wantedSubId)) || groupPlan;

          plansData.assignments[cid] = subPlan.id;
          delete plansData.userDisabled[cid];

          const prof = profiles.find(p => p.id === cid);
          const synced = await planSync.push(prof, subPlan, true);
          if (synced) {
            delete plansData.pendingEnable[cid];
            live.push(label(cid));
          } else {
            plansData.pendingEnable[cid] = true;
            later.push(label(cid));
          }
          slotSummaryLines.push(`• ช่องที่ ${slotIdx + 1} (${slotIdx === 0 ? '👑 หัวตี้' : '🤝 ลูกตี้'}): ${label(cid)} ➔ ${subPlan.name}`);
        }

        savePlans(plansData);

        // One-time initial auto-party creation via partyService (never forces re-join if user later leaves or kicks a member!)
        let createdPartyId = null;
        if (payload.createAutoParty !== false && typeof partyService?.createOrReplacePlanGroupParty === "function") {
          const partyObj = partyService.createOrReplacePlanGroupParty({
            leaderId: leaderProfileId,
            memberIds: memberProfileIds,
            planGroupId: groupPlan.id
          });
          if (partyObj) createdPartyId = partyObj.id;
        }

        const lines = [
          ...slotSummaryLines,
          ""
        ];
        if (live.length) lines.push(`✅ ส่งแผนและเปิด Plan Script ทันทีแล้ว: ${live.join(", ")}`);
        if (later.length) lines.push(`⏳ จะเปิด Plan Script อัตโนมัติเมื่อเปิดจอ: ${later.join(", ")}`);
        if (createdPartyId) {
          lines.push(`👑 สร้างปาร์ตี้อัตโนมัติแล้ว (หัวตี้: ${label(leaderProfileId)} · ชวนเข้าตี้เฉพาะครั้งแรก หากภายหลังกดแยกตี้หรือเตะออก ระบบจะไม่บังคับดึงกลับและฟาร์มตาม Plan ปกติ)`);
        }

        return sendJSON({
          success: true,
          planId: id,
          partyId: createdPartyId,
          syncedLive: live.length > 0,
          message: `จัดกลุ่มแผนปาร์ตี้ "${groupPlan.name}" สำเร็จ!\n\n` + lines.join("\n")
        });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // POST /api/plan-profiles/import (Import plans from JSON)
  if (req.method === "POST" && pathname === "/api/plan-profiles/import") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        const payload = JSON.parse(body);
        const plansData = loadPlans();
        let importedList = [];
        if (Array.isArray(payload)) {
          importedList = payload;
        } else if (payload && Array.isArray(payload.profiles)) {
          importedList = payload.profiles;
        } else if (payload && payload.name) {
          importedList = [payload];
        }

        let addedCount = 0;
        importedList.forEach(p => {
          if (p && p.name) {
            plansData.profiles.push({
              id: "plan_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
              name: p.name.trim(),
              description: p.description || "",
              class1Target: p.class1Target || "archer",
              class2Target: p.class2Target || "hunter",
              autoJobChange: typeof p.autoJobChange === 'boolean' ? p.autoJobChange : undefined,
              autoUpgradeGems: p.autoUpgradeGems !== false,
              eventPet: p.eventPet !== false,
              class1JobLevel: planJobLevel(p.class1JobLevel, 10),
              class2JobLevel: planJobLevel(p.class2JobLevel, 50),
              skillBuild: p.skillBuild || null,
              statBuild: p.statBuild || null,
              gearPlan: p.gearPlan || null,
              partyConfig: p.partyConfig || null,
              triggers: Array.isArray(p.triggers) ? p.triggers : [],
              createdAt: Date.now(),
              updatedAt: Date.now()
            });
            addedCount++;
          }
        });

        savePlans(plansData);
        return sendJSON({
          success: true,
          addedCount,
          profiles: plansData.profiles,
          message: `นำเข้า Plan Profiles สำเร็จ ${addedCount} รายการ!`
        });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // 9. GET /api/plans/:id
  if (req.method === "GET" && pathname.match(/^\/api\/plans\/[^/]+$/)) {
    const id = pathname.split("/")[3];
    const plans = loadPlans();
    return sendJSON({ success: true, plan: plans[id] || null });
  }

  // 10. POST /api/plans/:id
  if (req.method === "POST" && pathname.match(/^\/api\/plans\/[^/]+$/)) {
    const id = pathname.split("/")[3];
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        const plan = JSON.parse(body);
        const plans = loadPlans();
        plans[id] = plan;
        savePlans(plans);
        return sendJSON({ success: true, plan });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // 11. POST /api/plans/:id/apply
  if (req.method === "POST" && pathname.match(/^\/api\/plans\/[^/]+\/apply$/)) {
    const id = pathname.split("/")[3];
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const plan = JSON.parse(body);
        const plans = loadPlans();
        plans[id] = plan;
        savePlans(plans);

        const profiles = loadProfiles();
        const profile = profiles.find(p => p.id === id);
        if (!profile || !profile.debugPort) {
          return sendJSON({ success: true, warning: "Profile saved, but client debugPort not found", plan });
        }

        const code = `
          if (typeof window.__applyScriptPlan === 'function') {
            window.__applyScriptPlan(${JSON.stringify(plan)});
          } else {
            window.__currentScriptPlan = ${JSON.stringify(plan)};
            console.log('[PmheeAether Plan] Plan loaded:', ${JSON.stringify(plan.name)});
          }
        `;
        
        try {
          await evalProfilePort(profile.debugPort, code, 5000);
        } catch (e) {}

        return sendJSON({ success: true, message: "Plan applied successfully", plan });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  
  // ==========================================
  // PRESETS & PROFILE SAVE LIST API (CENTRAL PRESET LIBRARY)
  // ==========================================

  // GET /api/presets (List all presets)
  if (req.method === "GET" && pathname === "/api/presets") {
    return sendJSON({ success: true, presets: loadPresets() });
  }

  // GET /api/presets/export (Export all presets as downloadable JSON)
  if (req.method === "GET" && pathname === "/api/presets/export") {
    const presets = loadPresets();
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="nightcamp_profiles_presets.json"'
    });
    return res.end(JSON.stringify(presets, null, 2));
  }

  // POST /api/presets (Create or update single preset)
  if (req.method === "POST" && pathname === "/api/presets") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        const data = JSON.parse(body);
        const presets = loadPresets();
        const id = data.id || ("preset_" + Date.now());
        const existingIdx = presets.findIndex(p => p.id === id);

        const safeCfg = sanitizePresetBotConfig(data.config || {});

        const presetItem = {
          id: id,
          name: (data.name || "โปรไฟล์ส่วนกลาง").trim(),
          description: data.description || "",
          updatedAt: Date.now(),
          createdAt: existingIdx >= 0 ? presets[existingIdx].createdAt : Date.now(),
          config: safeCfg
        };

        if (existingIdx >= 0) {
          presets[existingIdx] = presetItem;
        } else {
          presets.unshift(presetItem);
        }
        savePresets(presets);
        return sendJSON({ success: true, preset: presetItem });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // POST /api/presets/import (Import 1 or multiple profiles/presets)
  if (req.method === "POST" && pathname === "/api/presets/import") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", () => {
      try {
        let payload = JSON.parse(body);
        let itemsToImport = [];

        if (Array.isArray(payload)) {
          itemsToImport = payload;
        } else if (Array.isArray(payload.presets)) {
          itemsToImport = payload.presets;
        } else if (payload.config) {
          itemsToImport = [payload];
        } else if (payload.format === "nightcamp-bot-config-v1" || payload.sellConfig || payload.cmarketAutoSellConfig || payload.potionConfig || payload.archerConfig) {
          // Direct exported config object
          itemsToImport = [{
            name: payload.name || "โปรไฟล์นำเข้าส่วนกลาง",
            description: payload.description || "นำเข้าจากการตั้งค่าเดี่ยว",
            config: payload
          }];
        }

        if (itemsToImport.length === 0) {
          return sendJSON({ success: false, error: "ไม่พบข้อมูลโปรไฟล์ที่สามารถนำเข้าได้" }, 400);
        }

        const presets = loadPresets();
        let importedCount = 0;

        itemsToImport.forEach(item => {
          const cfg = item.config || item;
          const safeCfg = sanitizePresetBotConfig(cfg);

          const newPreset = {
            id: "preset_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
            name: (item.name || payload.name || "โปรไฟล์นำเข้าส่วนกลาง").trim(),
            description: item.description || "นำเข้าเมื่อ " + new Date().toLocaleString('th-TH'),
            createdAt: Date.now(),
            updatedAt: Date.now(),
            config: safeCfg
          };
          presets.unshift(newPreset);
          importedCount++;
        });

        savePresets(presets);
        return sendJSON({ success: true, count: importedCount, presets });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // DELETE /api/presets/:id (Delete preset)
  if (req.method === "DELETE" && pathname.match(/^\/api\/presets\/[^/]+$/)) {
    const id = pathname.split("/")[3];
    let presets = loadPresets();
    presets = presets.filter(p => p.id !== id);
    savePresets(presets);
    return sendJSON({ success: true });
  }

  // POST /api/presets/:id/apply (Copy to specified profiles — strictly preserving ID/Password/CharName/ServerName!)
  if (req.method === "POST" && pathname.match(/^\/api\/presets\/[^/]+\/apply$/)) {
    const id = pathname.split("/")[3];
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const data = JSON.parse(body);
        const targetIds = Array.isArray(data.targetProfileIds) ? data.targetProfileIds : [];
        const presets = loadPresets();
        const preset = presets.find(p => p.id === id);
        if (!preset) return sendJSON({ success: false, error: "Preset not found" }, 404);

        const profiles = loadProfiles();
        const appliedProfiles = [];
        const failedProfiles = [];
        const presetConfig = sanitizePresetBotConfig(preset.config || {});
        const mergeCMarketRules = data.cmarketCopyMode !== "replace";

        for (const pId of targetIds) {
          const profile = profiles.find(p => p.id === pId);
          if (!profile) continue;

          // Update offline-persisted whitelist/forceSell/cmarket records in Manager profile (NEVER touch targetMap or account/password/charName/serverName!)
          if (presetConfig.sellConfig && typeof presetConfig.sellConfig === "object") {
            profile.sellConfig = Object.assign({}, profile.sellConfig || {}, presetConfig.sellConfig);
            if (typeof presetConfig.sellConfig.whitelist === "string") profile.whitelist = presetConfig.sellConfig.whitelist;
            if (typeof presetConfig.sellConfig.forceSellList === "string") profile.forceSellList = presetConfig.sellConfig.forceSellList;
          }
          if (presetConfig.cmarketAutoSellConfig && typeof presetConfig.cmarketAutoSellConfig === "object") {
            const clonedCm = JSON.parse(JSON.stringify(presetConfig.cmarketAutoSellConfig));
            const existingRules = Array.isArray(profile.cmarketAutoSellConfig?.rules) ? profile.cmarketAutoSellConfig.rules : [];
            const incomingRules = Array.isArray(clonedCm.rules) ? clonedCm.rules : [];
            clonedCm.rules = mergeCMarketRules
              ? mergeCMarketRulesDedup(existingRules, incomingRules)
              : mergeCMarketRulesDedup([], incomingRules);
            profile.cmarketAutoSellConfig = clonedCm;
          }

          // Send importAllBotSettings to the running game (POST: the config is too long for a URL)
          if (profile.debugPort) {
            const codeToRun = `(() => {
              if (typeof window.importAllBotSettings === 'function') {
                const beforeFarmMap = window.__targetFarmMap || 'auto';
                const beforeGatherMap = String(window.__gatherConfig?.targetMap || '').trim();
                const beforeAuth = window.__authConfig ? {
                  username: window.__authConfig.username,
                  password: window.__authConfig.password,
                  charName: window.__authConfig.charName,
                  serverName: window.__authConfig.serverName,
                  generatedUser: window.__authConfig.generatedUser,
                  register: window.__authConfig.register,
                  registerDone: window.__authConfig.registerDone,
                  userEditedAt: window.__authConfig.userEditedAt,
                  serverEditedAt: window.__authConfig.serverEditedAt
                } : null;
                const res = window.importAllBotSettings(${JSON.stringify(presetConfig)}, { mergeCMarketRules: ${Boolean(mergeCMarketRules)}, includePlan: false, includeSmartAutoQuest: false });
                if (window.__targetFarmMap !== beforeFarmMap) {
                  window.__targetFarmMap = beforeFarmMap;
                  try { localStorage.setItem('pelican_target_farm_map', beforeFarmMap); } catch (e) {}
                }
                if (window.__gatherConfig && typeof window.__gatherConfig === 'object' && window.__gatherConfig.targetMap !== beforeGatherMap) {
                  window.__gatherConfig.targetMap = beforeGatherMap;
                }
                if (beforeAuth && window.__authConfig) {
                  for (const [k, v] of Object.entries(beforeAuth)) {
                    if (v !== undefined) window.__authConfig[k] = v;
                  }
                  try { localStorage.setItem('pelican_auth_cfg', JSON.stringify(window.__authConfig)); } catch (e) {}
                }
                try {
                  if (window.__sellConfig) localStorage.setItem('pelican_nc_sell_cfg', JSON.stringify(window.__sellConfig));
                  if (window.__cmarketAutoSellConfig) localStorage.setItem('pelican_nc_cmarket_autosell', JSON.stringify(window.__cmarketAutoSellConfig));
                  if (window.__potionConfig) localStorage.setItem('pelican_potion_cfg', JSON.stringify(window.__potionConfig));
                  if (window.__gatherConfig) localStorage.setItem('pelican_nc_gather_cfg', JSON.stringify(window.__gatherConfig));
                  if (window.__ncPerfConfig) localStorage.setItem('pelican_nc_perf_cfg', JSON.stringify(window.__ncPerfConfig));
                  if (typeof window.syncAllHudInputsFromConfig === 'function') window.syncAllHudInputsFromConfig();
                } catch (e) {}
                return Object.assign({}, res);
              } else {
                return { success: false, error: 'กรุณาอัปเดตสคริปต์บอทเป็นเวอร์ชันล่าสุดก่อน (importAllBotSettings not ready)' };
              }
            })()`;

            const r = await evalProfilePort(profile.debugPort, codeToRun, 8000);
            if (r && r.success && r.result && r.result.success) {
              appliedProfiles.push(profile.name || profile.id);
            }
            else failedProfiles.push(`${profile.name || profile.id} (${(r && r.result && r.result.error) || (r && r.error) || 'จอออฟไลน์'})`);
          } else {
            failedProfiles.push(`${profile.name || profile.id} (จอออฟไลน์)`);
          }
        }

        saveProfiles(profiles);
        return sendJSON({
          success: appliedProfiles.length > 0 || failedProfiles.length === 0,
          appliedCount: appliedProfiles.length,
          appliedProfiles: appliedProfiles,
          failedProfiles,
          message: `คัดลอกการตั้งค่า "${preset.name}" ไปยัง ${appliedProfiles.length} จอเรียบร้อยแล้ว (คงแมพฟาร์มประจำ และ ID/รหัส/ชื่อตัว/เซิร์ฟเดิมของทุกจอ)`
            + (failedProfiles.length ? `\n\n⚠️ ส่งไม่สำเร็จ ${failedProfiles.length} จอ (ต้องเปิดจอเกมไว้ก่อน):\n• ${failedProfiles.join('\n• ')}` : ''),
          error: appliedProfiles.length ? undefined : `ส่งการตั้งค่าไม่สำเร็จ — ต้องเปิดจอเกมไว้ก่อน:\n• ${failedProfiles.join('\n• ')}`
        });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // POST /api/profiles/:id/save-as-preset (Save current profile config as a preset — strictly excluding ID/Password/CharName/ServerName!)
  if (req.method === "POST" && pathname.match(/^\/api\/profiles\/[^/]+\/save-as-preset$/)) {
    const id = pathname.split("/")[3];
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const data = JSON.parse(body);
        const profiles = loadProfiles();
        const profile = profiles.find(p => p.id === id);
        if (!profile) return sendJSON({ success: false, error: "Profile not found" }, 404);

        if (!profile.debugPort) return sendJSON({ success: false, error: `จอ "${profile.name}" ออฟไลน์ — เปิดจอเกมนี้ก่อนแล้วค่อยบันทึก` }, 400);
        const r = await evalProfilePort(profile.debugPort, "typeof window.exportAllBotSettings === 'function' ? window.exportAllBotSettings() : null", 10000);
        const rawConfig = r && r.success && r.result && r.result.data;
        if (!rawConfig || typeof rawConfig !== 'object' || !rawConfig.sellConfig) {
          return sendJSON({ success: false, error: `อ่านการตั้งค่าจากจอ "${profile.name}" ไม่สำเร็จ (${(r && r.error) || 'บอทยังโหลดไม่เสร็จหรือยังเป็นเวอร์ชันเก่า'}) — อัปเดตสคริปต์บอทแล้วลองใหม่` }, 502);
        }
        const finalConfig = sanitizePresetBotConfig(rawConfig);

        const presets = loadPresets();
        const newPreset = {
          id: "preset_" + Date.now(),
          name: (data.name || (`เซฟจาก ${profile.name}`)).trim(),
          description: data.description || (`ดึงการตั้งค่าจากโปรไฟล์ "${profile.name}" เมื่อ ` + new Date().toLocaleString('th-TH')),
          createdAt: Date.now(),
          updatedAt: Date.now(),
          config: finalConfig
        };
        presets.unshift(newPreset);
        savePresets(presets);

        return sendJSON({ success: true, preset: newPreset });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 400);
      }
    });
    return;
  }

  // ==========================================

  // ==========================================
  // ADMIN MANAGER FLEET API
  // ==========================================

  // GET /api/admin/peer-status — queried by other Managers on the network
  if (req.method === "GET" && pathname === "/api/admin/peer-status") {
    const allProfiles = loadProfiles();
    const openProfiles = allProfiles.filter(p => browserMode.isOpen(p.id) || (runningProcesses[p.id] && isProcessAlive(runningProcesses[p.id].pid))).map(p => ({
      id: p.id,
      name: p.name,
      charName: p.liveState?.charName || p.lastCharName || p.name,
      baseLv: p.liveState?.baseLv || null,
      jobLv: p.liveState?.jobLv || null,
      currentMap: p.liveState?.currentMap || null,
      status: p.liveState?.status || 'Online',
      debugPort: p.debugPort
    }));
    return sendJSON({
      success: true,
      nickname: getEffectiveDeviceNickname(),
      hostname: os.hostname(),
      onlineCount: openProfiles.length,
      profiles: openProfiles,
      port: PORT,
      timestamp: Date.now()
    });
  }

  // POST /api/admin/remote-stop — executed when remote admin orders stop
  if (req.method === "POST" && pathname === "/api/admin/remote-stop") {
    let body = "";
    req.on("data", c => body += c);
    req.on("end", async () => {
      try {
        const payload = JSON.parse(body || "{}");
        if (payload.mode === "single" && payload.profileId) {
          await stopSingleProfile(payload.profileId);
          return sendJSON({ success: true, stopped: payload.profileId });
        }
        await stopAllProfiles();
        return sendJSON({ success: true, stopped: "all" });
      } catch (err) {
        return sendJSON({ success: false, error: err.message }, 500);
      }
    });
    return;
  }

  // Serve or proxy game icon art assets
  if (req.method === "GET" && pathname.startsWith("/art/icons/")) {
    const rel = pathname.slice("/art/icons/".length);
    const safeRel = path.normalize(rel).replace(/^(\.\.[\/\\])+/, "");
    const localPath = path.join(__dirname, "data", "icons", safeRel);
    if (fs.existsSync(localPath)) {
      const ext = path.extname(localPath).toLowerCase();
      res.writeHead(200, {
        "Content-Type": ext === ".webp" ? "image/webp" : (ext === ".png" ? "image/png" : "application/octet-stream"),
        "Cache-Control": "public, max-age=86400"
      });
      return fs.createReadStream(localPath).pipe(res);
    }
    const remoteUrl = "https://play.nightcamp.app/art/icons/" + safeRel.replace(/\\/g, "/");
    https.get(remoteUrl, (pRes) => {
      if (pRes.statusCode === 200) {
        fs.mkdirSync(path.dirname(localPath), { recursive: true });
        const fileStream = fs.createWriteStream(localPath);
        pRes.pipe(fileStream);
        res.writeHead(200, {
          "Content-Type": pRes.headers["content-type"] || "image/webp",
          "Cache-Control": "public, max-age=86400"
        });
        pRes.pipe(res);
      } else {
        res.writeHead(pRes.statusCode, { "Content-Type": "text/plain" });
        res.end("Icon Not Found");
      }
    }).on("error", () => {
      res.writeHead(502, { "Content-Type": "text/plain" });
      res.end("Bad Gateway");
    });
    return;
  }

  // STATIC FILE SERVING
  // ==========================================
  if (res.headersSent || res.writableEnded) return;
  let filePath = path.join(PUBLIC_DIR, pathname === "/" ? "index.html" : pathname);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) return sendJSON({ success: false }, 403);
  const ext = path.extname(filePath).toLowerCase();

  fs.stat(filePath, (err, stats) => {
    if (res.headersSent || res.writableEnded) return;
    if (err || !stats.isFile()) {
      filePath = path.join(PUBLIC_DIR, "index.html");
    }
    const finalExt = path.extname(filePath).toLowerCase();
    const contentType = mimeTypes[finalExt] || "application/octet-stream";

    fs.readFile(filePath, (readErr, content) => {
      if (res.headersSent || res.writableEnded) return;
      if (readErr) {
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("404 Not Found");
      } else {
        res.writeHead(200, {
          "Content-Type": contentType,
          "Cache-Control": "no-cache, no-store, must-revalidate",
          "Pragma": "no-cache",
          "Expires": "0"
        });
        res.end(content);
      }
    });
  });
});

const KNOWN_NC_SERVER_URLS = {
  moonlight: "https://d16451u9424p9b.cloudfront.net",
  stardust: "https://d1usbv5dlg0l6l.cloudfront.net",
  nightfall: "https://d3r3u4zj8ommjo.cloudfront.net",
  sunflare: "https://dnz5iv5aadxe3.cloudfront.net"
};

function resolveNightcampServerUrl(serverName) {
  const s = String(serverName || "Nightfall").trim().toLowerCase();
  for (const [k, url] of Object.entries(KNOWN_NC_SERVER_URLS)) {
    if (s.includes(k)) return url;
  }
  return KNOWN_NC_SERVER_URLS.nightfall;
}

function seedGemRushBrowserStorage(profile, enableRush, afConfig, entry = null) {
  if (!profile || !profile.id) return;
  try {
    const bsDir = path.join(SESSIONS_DIR, "_browser_storage");
    if (!fs.existsSync(bsDir)) fs.mkdirSync(bsDir, { recursive: true });
    const bsFile = path.join(bsDir, `${profile.id}.json`);
    let data = {};
    if (fs.existsSync(bsFile)) {
      try { data = JSON.parse(fs.readFileSync(bsFile, "utf8")) || {}; } catch (_) { data = {}; }
    }
    const pfx = `pelican_${profile.id}__`;
    const key = `${pfx}gem_rush_state_v1`;
    const createdKey = `${pfx}gem_rush_created_names_v1`;
    let prev = {};
    if (data[key]) {
      try { prev = JSON.parse(data[key]) || {}; } catch (_) { prev = {}; }
    }
    let prevCreated = [];
    if (data[createdKey]) {
      try { const arr = JSON.parse(data[createdKey]); if (Array.isArray(arr)) prevCreated = arr; } catch (_) {}
    }
    const mem = entry ? buildGemRushEntryMemoryPatch(entry) : {};
    const mergedNames = Array.from(new Set([
      ...prevCreated,
      ...(Array.isArray(prev.createdTempNames) ? prev.createdTempNames : []),
      ...(Array.isArray(mem.knownTempNames) ? mem.knownTempNames : [])
    ].map(x => String(x || "").trim()).filter(Boolean))).slice(-120);
    const nextObj = {
      ...prev,
      enabled: Boolean(enableRush),
      ...buildGemRushSyncFields(afConfig),
      phase: enableRush ? (prev.phase && prev.phase !== "idle" ? prev.phase : "checking") : "idle",
      createdTempNames: mergedNames,
      updatedAt: Date.now()
    };
    if (!(Number.isInteger(nextObj.dedicatedTempSlot) && nextObj.dedicatedTempSlot >= 0) && Number.isInteger(mem.knownDedicatedTempSlot) && mem.knownDedicatedTempSlot >= 0) {
      nextObj.dedicatedTempSlot = mem.knownDedicatedTempSlot;
    }
    if (!nextObj.tempCharName && mem.knownTempCharName) {
      nextObj.reuseTempName = nextObj.reuseTempName || mem.knownTempCharName;
    }
    if (enableRush) {
      nextObj.eligible = null;
      nextObj.ineligibleReason = "";
      const wantSid = Number(afConfig?.sessionId || 0);
      if (wantSid > 0 && Number(prev.sessionId || 0) !== wantSid) {
        nextObj.sessionId = wantSid;
        nextObj.cycles = 0;
        nextObj.gemsEarned = 0;
        nextObj.lastCycleMs = 0;
        // Preserve cumulative `prev.totalCoinsDeposited` across all shared vaults!
      }
    }
    data[key] = JSON.stringify(nextObj);
    if (mergedNames.length > 0) data[createdKey] = JSON.stringify(mergedNames);
    writeJsonAtomic(bsFile, data);
  } catch (_) {}
}

let autoFarmTickBusy = false;
async function runAutoFarmOrchestratorTick() {
  if (autoFarmTickBusy || TEST_INSTANCE) return;
  const afState = loadAutoFarmState();
  if (!afState || !afState.config) return;

  // When stopped, keep enforcing stop for up to 60s on any client that was reloading/connecting during Stop click!
  if (!afState.config.running) {
    const enforceUntil = Number(afState.config.stopEnforceUntil || 0);
    if (!enforceUntil || Date.now() > enforceUntil) return;
    autoFarmTickBusy = true;
    try {
      const mainMap = new Map((loadProfiles() || []).map(p => [p.id, p]));
      const entries = Array.isArray(afState.entries) ? afState.entries : [];
      let stillActiveAny = false;
      for (const entry of entries) {
        if (!entry || !entry.profileId) continue;
        const prof = mainMap.get(entry.profileId);
        if (!prof || !prof.debugPort) continue;
        const live = await queryClientState(prof.debugPort).catch(() => null);
        if (!live || live.error) continue;
        const gr = live.gemRush || null;
        if (gr && gr.enabled) {
          stillActiveAny = true;
          seedGemRushBrowserStorage(prof, false, afState.config);
          await evalProfilePort(prof.debugPort, `(() => {
            if (typeof window.__stopGemRushAndRestore === 'function') return window.__stopGemRushAndRestore({ cleanupTemp: true });
            return false;
          })()`, 2500).catch(() => {});
        } else if (gr && gr.statusText) {
          entry.statusText = gr.statusText;
          entry.phase = gr.phase || "idle";
          if (!gr.phase || gr.phase === "idle") entry.stopEnforceUntil = 0;
          entry.updatedAt = Date.now();
        }
      }
      if (!stillActiveAny) {
        afState.config.stopEnforceUntil = 0;
        for (const entry of entries) {
          if (entry && (!entry.phase || entry.phase === "idle")) entry.stopEnforceUntil = 0;
        }
      }
      saveAutoFarmState(afState);
    } catch (_) {
    } finally {
      autoFarmTickBusy = false;
    }
    return;
  }

  autoFarmTickBusy = true;
  try {
    const mainProfiles = loadProfiles() || [];
    const mainMap = new Map(mainProfiles.map(p => [p.id, p]));
    const entries = Array.isArray(afState.entries) ? afState.entries : [];
    if (entries.length === 0) {
      afState.config.running = false;
      afState.config.lastStatusText = "⚠️ ยังไม่ได้ดึงโปรไฟล์จากหน้าหลักเข้าหน้า Auto Farm";
      saveAutoFarmState(afState);
      return;
    }

    let stateChanged = false;
    let launchedThisTick = false;
    let activeCount = 0;
    let pausedCount = 0;
    let ineligibleCount = 0;
    let waitingCount = 0;
    const runStartedAt = Number(afState.config.startedAt || 0);

    for (const entry of entries) {
      if (!entry || !entry.profileId) continue;
      const prof = mainMap.get(entry.profileId);
      if (!prof) continue;

      // Respect manual stop/pause on this specific screen (from per-card Pause button or in-game STOP BOT button)
      if (entry.manualPaused) {
        pausedCount++;
        if (entry.stopEnforceUntil && Date.now() < Number(entry.stopEnforceUntil) && prof.debugPort && browserMode.isOpen(prof.id)) {
          const livePaused = await queryClientState(prof.debugPort).catch(() => null);
          const grPaused = livePaused && !livePaused.error ? livePaused.gemRush : null;
          if (grPaused && grPaused.enabled) {
            seedGemRushBrowserStorage(prof, false, afState.config);
            await evalProfilePort(prof.debugPort, `if (typeof window.__stopGemRushAndRestore === 'function') window.__stopGemRushAndRestore({ cleanupTemp: true, manualStop: true });`, 2500).catch(() => {});
          } else if (grPaused) {
            entry.phase = grPaused.phase || "idle";
            entry.statusText = grPaused.statusText || "⏸ หยุดพักจอนี้แล้ว (กลับตัวหลัก)";
            if (!grPaused.phase || grPaused.phase === "idle") entry.stopEnforceUntil = 0;
            entry.updatedAt = Date.now();
            stateChanged = true;
          }
        } else if (entry.stopEnforceUntil && Date.now() >= Number(entry.stopEnforceUntil)) {
          entry.stopEnforceUntil = 0;
          stateChanged = true;
        }
        continue;
      }

      // Auto-clear legacy `no_lv45` stamp (Lv.45 requirement removed in v2.3.50)
      if (entry.ineligibleReason === "no_lv45") {
        entry.ineligibleReason = "";
        entry.eligible = null;
        stateChanged = true;
      }

      // Already marked ineligible (full slots) -> leave alone so its normal main bot keeps running!
      if (entry.ineligibleReason) {
        ineligibleCount++;
        continue;
      }

      if (!browserMode.isOpen(prof.id)) {
        waitingCount++;
        if (afState.config.autoLaunchClosed !== false && !launchedThisTick) {
          launchedThisTick = true;
          seedGemRushBrowserStorage(prof, true, afState.config, entry);
          const readyProf = await ensureUsableDebugPort(prof.id);
          const targetProf = readyProf || prof;
          entry.statusText = "🚀 กำลังเปิดหน้าต่างเกมเพื่อเริ่มระบบ Auto Farm...";
          entry.updatedAt = Date.now();
          stateChanged = true;
          await browserMode.launch(targetProf).catch(() => {});
          setTimeout(() => scriptCoordinator.cycle?.().catch(() => {}), 2000);
        }
        continue;
      }

      if (!prof.debugPort) continue;
      const live = await queryClientState(prof.debugPort).catch(() => null);
      if (!live || live.error) continue;

      const gr = live.gemRush || null;
      // Honor user clicking STOP BOT directly inside the game window while Auto Farm is running!
      const effStartedAt = Math.max(runStartedAt, Number(entry.startedAt || 0));
      if (gr && !gr.enabled && Number(gr.manualStoppedAt || 0) > 0 && Number(gr.manualStoppedAt || 0) >= effStartedAt) {
        entry.manualPaused = true;
        entry.phase = gr.phase || "idle";
        entry.statusText = gr.statusText || "⏸ ผู้ใช้กดหยุดจากหน้าจอเกมแล้ว";
        entry.updatedAt = Date.now();
        seedGemRushBrowserStorage(prof, false, afState.config);
        pausedCount++;
        stateChanged = true;
        continue;
      }
      const wantSessionId = Number(entry.sessionId || afState.config.sessionId || 0);
      const grMatchesSession = !wantSessionId || Number(gr?.sessionId || 0) === wantSessionId;
      if (gr) {
        if (grMatchesSession) {
          if (Number(gr.cycles) > (Number(entry.cycles) || 0)) {
            entry.cycles = Number(gr.cycles);
            stateChanged = true;
          }
          if (Number(gr.gemsEarned) > (Number(entry.gemsEarned) || 0)) {
            entry.gemsEarned = Number(gr.gemsEarned);
            stateChanged = true;
          }
          if (gr.lastCycleMs > 0) entry.lastCycleMs = Number(gr.lastCycleMs);
        }
        // Always keep cumulative gold deposited across all shared vaults!
        if (Number(gr.totalCoinsDeposited) > (Number(entry.totalCoinsDeposited) || 0)) {
          entry.totalCoinsDeposited = Number(gr.totalCoinsDeposited);
          stateChanged = true;
        }
        if (gr.ineligibleReason && gr.ineligibleReason !== "no_lv45") {
          entry.eligible = false;
          entry.ineligibleReason = gr.ineligibleReason;
          entry.maxSlotLv = Number(gr.maxSlotLv) || 0;
          entry.emptySlotsCount = Number(gr.emptySlotsCount) || 0;
          entry.totalSlotsCount = Number(gr.totalSlotsCount) || 0;
          entry.phase = "idle";
          entry.statusText = gr.statusText || "⚠️ ช่องตัวละครเต็ม — กลับบอทปกติแล้ว";
          entry.updatedAt = Date.now();
          ineligibleCount++;
          stateChanged = true;
          continue;
        }
        if (gr.eligible === true && entry.eligible !== true) {
          entry.eligible = true;
          entry.maxSlotLv = Number(gr.maxSlotLv) || 0;
          stateChanged = true;
        }
        if (gr.phase) entry.phase = gr.phase;
        if (gr.statusText) entry.statusText = gr.statusText;
        if (mergeEntryTempMemory(entry, gr)) stateChanged = true;
        if (gr.returnCharName) entry.returnCharName = gr.returnCharName;
        if (typeof gr.liveGems === "number") entry.lastGems = gr.liveGems;
        entry.updatedAt = Date.now();
      }

      // Engage Gem Rush on this eligible open client if not yet enabled (or keep target & organic pacing flags in sync!)
      const wantSync = buildGemRushSyncFields(afState.config);
      const flagsDesynced = Boolean(
        gr && gr.enabled && (
          Boolean(gr.vaultRushEnabled !== false) !== wantSync.vaultRushEnabled ||
          Boolean(gr.takeGems20 !== false) !== wantSync.takeGems20 ||
          Boolean(gr.depositPassCoins !== false) !== wantSync.depositPassCoins ||
          Boolean(gr.organicModeEnabled !== false) !== wantSync.organicModeEnabled ||
          Number(gr.minCycleMin || 10) !== wantSync.minCycleMin ||
          Number(gr.maxCycleMin || 18) !== wantSync.maxCycleMin ||
          Boolean(gr.alternateMainChar !== false) !== wantSync.alternateMainChar ||
          Number(gr.mainBreaksMin ?? 1) !== wantSync.mainBreaksMin ||
          Number(gr.mainBreaksMax ?? 2) !== wantSync.mainBreaksMax ||
          Boolean(gr.staggerStartOnMain !== false) !== wantSync.staggerStartOnMain
        )
      );
      if (!gr || !gr.enabled || flagsDesynced || !grMatchesSession) {
        const engPatchJson = JSON.stringify({
          enabled: true,
          resetCycles: !grMatchesSession,
          sessionId: wantSessionId,
          ...wantSync,
          ...buildGemRushEntryMemoryPatch(entry)
        });
        const engRes = await evalProfilePort(prof.debugPort, `(() => {
          if (typeof window.__setGemRushConfig === 'function') {
            window.__setGemRushConfig(${engPatchJson});
            return { ok: true, ver: window.__nightcampBotVersion || '' };
          }
          return { ok: false, missingHelper: true, ver: window.__nightcampBotVersion || '' };
        })()`, 2500).catch(() => null);
        if (engRes && engRes.success && engRes.result && engRes.result.missingHelper) {
          entry.statusText = `⚠️ สคริปต์จอนี้ยังเป็นเวอร์ชันเก่า (v${engRes.result.ver || '?'}) — กดอัปเดตสคริปต์ก่อน`;
          entry.updatedAt = Date.now();
          stateChanged = true;
        }
      }
      activeCount++;
    }

    const totCycles = entries.reduce((s, e) => s + (Number(e.cycles) || 0), 0);
    const totGems = entries.reduce((s, e) => s + (Number(e.gemsEarned) || 0), 0);
    const totCoins = entries.reduce((s, e) => s + (Number(e.totalCoinsDeposited) || 0), 0);
    afState.config.totalCycles = totCycles;
    afState.config.totalGemsEarned = totGems;
    afState.config.totalCoinsDeposited = totCoins;

    const modeBadgeTxt = (afState.config.takeGems20 !== false && afState.config.depositPassCoins !== false)
      ? "💎 เพชร 20 + 💰 3,500g"
      : (afState.config.takeGems20 !== false ? "💎 เพชร 20 อย่างเดียว" : "💰 เงิน 3,500g อย่างเดียว (พาส Lv.1)");

    if (activeCount === 0 && waitingCount === 0 && pausedCount > 0) {
      afState.config.running = false;
      afState.config.lastStatusText = `⏸ หยุดพักครบทุกจอแล้ว (${pausedCount} จอ${ineligibleCount ? ` · ไม่ผ่าน ${ineligibleCount}` : ""}) — กดเริ่มเฉพาะจอที่ต้องการได้ทันที`;
      stateChanged = true;
    } else if (activeCount === 0 && waitingCount === 0 && ineligibleCount > 0) {
      afState.config.running = false;
      afState.config.lastStatusText = `🚫 ไม่มีโปรไฟล์ที่ผ่านเงื่อนไข (ไม่ผ่าน ${ineligibleCount} จอ · กลับไปทำงานบอทปกติแล้ว)`;
      stateChanged = true;
    } else {
      afState.config.lastStatusText = `${modeBadgeTxt} · กำลังรัช ${activeCount} จอ${pausedCount ? ` · พัก ${pausedCount}` : ""}${waitingCount ? ` · รอเปิด ${waitingCount}` : ""}${ineligibleCount ? ` · ไม่ผ่าน ${ineligibleCount}` : ""} | สะสม ${totGems.toLocaleString()} เพชร · ${totCoins.toLocaleString()}g (${totCycles} รอบ)`;
    }

    if (stateChanged) {
      saveAutoFarmState(afState);
    }
  } catch (err) {
    console.warn("[AutoFarm GemRush Orchestrator] tick error:", err.message);
  } finally {
    autoFarmTickBusy = false;
  }
}

let currentForcedScreenAnnouncement = null;
let lastForcedScreenDigest = "";
const forcedScreenAppliedPerPort = new Map();
let forcedScreenPollBusy = false;

function buildForcedScreenOverlayScript(forcedAnn) {
  const payloadJson = JSON.stringify(forcedAnn && forcedAnn.isActive ? {
    id: String(forcedAnn.id || ""),
    body: String(forcedAnn.body || ""),
    imageDataUrl: String(forcedAnn.imageDataUrl || ""),
    bgColor: String(forcedAnn.bgColor || "#3b4cca"),
    textColor: String(forcedAnn.textColor || "#000000"),
    fontSize: String(forcedAnn.fontSize || "54px"),
    updatedAt: Number(forcedAnn.updatedAt) || 0
  } : null);
  return `(() => {
    try {
      const ann = ${payloadJson};
      window.__pmForcedScreenAnn = ann;
      const applyOverlay = () => {
        const cur = window.__pmForcedScreenAnn;
        const existing = document.getElementById('pm-forced-fullscreen-announcement');
        if (!cur) {
          if (existing) existing.remove();
          if (window.__pmForcedScreenGuardTimer) {
            clearInterval(window.__pmForcedScreenGuardTimer);
            window.__pmForcedScreenGuardTimer = null;
          }
          return;
        }
        const root = document.body || document.documentElement;
        if (!root) return;
        let el = existing;
        const digest = [cur.id, cur.updatedAt, cur.bgColor, cur.textColor, cur.fontSize, cur.body, (cur.imageDataUrl || '').length, (cur.imageDataUrl || '').slice(0, 64)].join('|');
        if (!el) {
          el = document.createElement('div');
          el.id = 'pm-forced-fullscreen-announcement';
          const stopEvt = (ev) => {
            try { ev.stopPropagation(); ev.stopImmediatePropagation(); } catch (_) {}
          };
          [' pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel', 'touchstart', 'touchend', 'keydown', 'keyup'].forEach(t => {
            el.addEventListener(t.trim(), stopEvt, true);
          });
          root.appendChild(el);
        }
        if (el.getAttribute('data-digest') !== digest) {
          el.setAttribute('data-digest', digest);
          el.style.cssText = [
            'position:fixed',
            'inset:0',
            'top:0',
            'left:0',
            'width:100vw',
            'height:100vh',
            'z-index:2147483647',
            'overflow:hidden',
            'display:flex',
            'align-items:center',
            'justify-content:center',
            'pointer-events:all',
            'user-select:none',
            'box-sizing:border-box',
            'background:' + (cur.bgColor || '#3b4cca')
          ].join(';');
          let img = el.querySelector('#pm-forced-fullscreen-bg');
          if (cur.imageDataUrl) {
            if (!img) {
              img = document.createElement('img');
              img.id = 'pm-forced-fullscreen-bg';
              el.insertBefore(img, el.firstChild);
            }
            img.style.cssText = 'position:absolute;inset:0;top:0;left:0;width:100%;height:100%;object-fit:fill;z-index:1;pointer-events:none;user-select:none;display:block;';
            if (img.getAttribute('src') !== cur.imageDataUrl) {
              img.setAttribute('src', cur.imageDataUrl);
            }
          } else if (img) {
            img.remove();
          }
          let txt = el.querySelector('#pm-forced-fullscreen-text');
          const hasText = Boolean(cur.body && String(cur.body).trim());
          if (hasText) {
            if (!txt) {
              txt = document.createElement('div');
              txt.id = 'pm-forced-fullscreen-text';
              el.appendChild(txt);
            }
            txt.style.cssText = [
              'position:relative',
              'z-index:2',
              'max-width:92vw',
              'max-height:92vh',
              'padding:24px 36px',
              'text-align:center',
              'white-space:pre-wrap',
              'word-break:break-word',
              "font-family:'Kanit','Prompt','Noto Sans Thai',sans-serif",
              'font-weight:700',
              'line-height:1.35',
              'pointer-events:none',
              'color:' + (cur.textColor || '#000000'),
              'font-size:' + (cur.fontSize || '54px')
            ].join(';');
            txt.textContent = String(cur.body);
          } else if (txt) {
            txt.remove();
          }
        }
      };
      applyOverlay();
      if (ann && !window.__pmForcedScreenGuardTimer) {
        window.__pmForcedScreenGuardTimer = setInterval(applyOverlay, 1000);
      }
      return { ok: true, active: Boolean(ann) };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : String(err) };
    }
  })()`;
}

async function syncForcedScreenAnnouncementToGameClients(forcedAnn) {
  const activeAnn = (forcedAnn && forcedAnn.isActive) ? forcedAnn : null;
  currentForcedScreenAnnouncement = activeAnn;
  const digest = activeAnn
    ? [
        activeAnn.id,
        activeAnn.updatedAt,
        activeAnn.bgColor,
        activeAnn.textColor,
        activeAnn.fontSize,
        activeAnn.body,
        (activeAnn.imageDataUrl || "").length,
        (activeAnn.imageDataUrl || "").slice(0, 64)
      ].join("|")
    : "NONE";
  const digestChanged = digest !== lastForcedScreenDigest;
  lastForcedScreenDigest = digest;

  let profiles = [];
  try {
    profiles = loadProfiles().filter(p => p && p.debugPort && browserMode.isOpen(p.id));
  } catch (_) {}

  if (!activeAnn && !digestChanged && forcedScreenAppliedPerPort.size === 0) {
    return;
  }

  const script = buildForcedScreenOverlayScript(activeAnn);
  const openPorts = new Set();
  await Promise.all(profiles.map(async (p) => {
    const port = Number(p.debugPort);
    if (!port) return;
    openPorts.add(port);
    // When active, re-verify every tick so newly navigated/reloaded game windows always receive the overlay immediately.
    // When inactive, only push removal to ports that had an active overlay or when digest just changed to NONE.
    if (!activeAnn && !digestChanged && forcedScreenAppliedPerPort.get(port) === "NONE") {
      return;
    }
    try {
      const res = await evalProfilePort(port, script, 3500);
      if (res && res.success) {
        forcedScreenAppliedPerPort.set(port, digest);
      }
    } catch (_) {}
  }));

  for (const port of Array.from(forcedScreenAppliedPerPort.keys())) {
    if (!openPorts.has(port)) {
      forcedScreenAppliedPerPort.delete(port);
    }
  }
}

async function pollForcedScreenAnnouncementInBackground() {
  if (forcedScreenPollBusy) return;
  forcedScreenPollBusy = true;
  try {
    const accessSt = typeof humanCheckSolver.getAccessState === "function" ? humanCheckSolver.getAccessState() : {};
    if (accessSt.requiresLogin || !accessSt.isUserAccount || !accessSt.username) {
      await syncForcedScreenAnnouncementToGameClients(null);
      return;
    }
    const result = await humanCheckSolver.announcementRequest("/v1/aetheria/pmheenc/machine/announcements/poll", null);
    await syncForcedScreenAnnouncementToGameClients(result?.forcedScreenAnnouncement || null);
  } catch (_) {
    if (currentForcedScreenAnnouncement) {
      await syncForcedScreenAnnouncementToGameClients(currentForcedScreenAnnouncement).catch(() => {});
    }
  } finally {
    forcedScreenPollBusy = false;
  }
}

let __listenRetries = 0;
server.on("error", (err) => {
  if (err && err.code === "EADDRINUSE" && __listenRetries < 12) {
    __listenRetries++;
    setTimeout(() => {
      try { server.listen(PORT, "127.0.0.1"); } catch (_) {}
    }, 450);
    return;
  }
  console.error("[Manager] Server listen error:", err && err.message ? err.message : err);
  process.exit(1);
});

server.listen(PORT, "127.0.0.1", () => {
  partyService.start();
  premiumService.start();
  guildService.start();
  cardMarketService.start();
  marketSniperService.start();
  towerCarryService.start();
  scriptCoordinator.start();
  if (!TEST_INSTANCE || process.env.PMHEE_ENABLE_FLEET_WORKER === '1') remoteFleet.start();
  if(!TEST_INSTANCE)botAutoUpdater.start();
  if(!TEST_INSTANCE)managerUpdater.start();
  planSync.start();
  if(!TEST_INSTANCE)authSync.start();
  if (!TEST_INSTANCE) {
    setInterval(() => { runAutoFarmOrchestratorTick().catch(() => {}); }, 3500);
    setInterval(() => { pollForcedScreenAnnouncementInBackground().catch(() => {}); }, 4500);
    setTimeout(() => { pollForcedScreenAnnouncementInBackground().catch(() => {}); }, 2000);
  }
  if (!TEST_INSTANCE) {
    syncScreenProxyForOpenProfiles().catch(() => {});
  }
  browserMode.start();
  if (!TEST_INSTANCE) {
    setTimeout(() => {
      if (isBrowserMode() && typeof browserMode.syncAssetCacheToOpenWindows === "function") {
        browserMode.syncAssetCacheToOpenWindows().catch(() => {});
      }
      syncScreenProxyForOpenProfiles().catch(() => {});
    }, 3800);
    setInterval(() => {
      if (screenProxy.isEnabled()) {
        syncScreenProxyForOpenProfiles().catch(() => {});
      }
    }, 60000);
    setTimeout(() => {
      const ac = screenProxy && screenProxy.assetCache;
      if (!ac || !ac.isEnabled() || typeof ac.prewarmGameBootAssets !== "function") return;
      (async () => {
        const ver = typeof ac.checkLatestGameVersion === "function" ? await ac.checkLatestGameVersion().catch(() => null) : null;
        const st = ac.getStatus();
        if (st.prewarm && st.prewarm.running) return;
        const needPrewarm = (Number(st.filesCount) || 0) < 200 || (ver && ver.build && ver.build !== st.lastPrewarmBuild);
        if (needPrewarm) {
          ac.prewarmGameBootAssets({ concurrency: 6 }).catch(() => {});
        }
      })().catch(() => {});
    }, 15000);
    setInterval(() => {
      const ac = screenProxy && screenProxy.assetCache;
      if (!ac || !ac.isEnabled() || typeof ac.checkLatestGameVersion !== "function") return;
      (async () => {
        const ver = await ac.checkLatestGameVersion().catch(() => null);
        const st = ac.getStatus();
        if (st.prewarm && st.prewarm.running) return;
        if (ver && ver.build && ver.build !== st.lastPrewarmBuild && typeof ac.prewarmGameBootAssets === "function") {
          ac.prewarmGameBootAssets({ concurrency: 8 }).catch(() => {});
        }
      })().catch(() => {});
    }, 180000);
    setTimeout(() => syncStashTradeConfigToAllClients().catch(() => {}), 3500);
    setInterval(() => syncStashTradeConfigToAllClients().catch(() => {}), 25000);
    // Background Death-to-Trash & Auto Renew watcher (keeps running even when dashboard tab is closed)
    setInterval(() => {
      if (Date.now() - lastProfilesZenyPollAt < 5500) return;
      (async () => {
        const profiles = loadProfiles() || [];
        const openProfiles = profiles.filter(p => p && p.debugPort && browserMode && typeof browserMode.isOpen === "function" && browserMode.isOpen(p.id));
        if (!openProfiles.length) return;
        await mapWithConcurrency(openProfiles, 6, async (p) => {
          const st = await queryClientState(p.debugPort).catch(() => null);
          if (st && !st.error) {
            processProfileDeathAndRenew(p, st, true);
          }
        });
      })().catch(() => {});
    }, 5000);
  }
  console.log(`========================================================`);
  console.log(`🚀 [PmheeNightcamp Manager] Running on http://127.0.0.1:${PORT}`);
  console.log(`📁 Sessions directory: ${SESSIONS_DIR}`);
  console.log(`🎮 Game executable: ${getGameExe()}`);
  console.log(`========================================================`);
});
server.once('close', () => { try { remoteFleet.stop(); } catch (_) {} });
