// manager/nc_item_sniper_api.js — Access-Only Custom Item & Rune Market Sniper
// Matches specific Runes (gold/plain tier & roll %), Equipment (grade, refine, options, base rolls,
// taint, score, luck, durability), and Materials/Cards/Consumables/Pets/Looks in Central Market,
// then buys automatically using the best eligible screen (standing near Uncle Coco first, else
// warping/walking one eligible screen to Uncle Coco and resuming farming afterwards).

'use strict';

const fs = require('fs');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, 'data', 'nc_item_sniper_config.json');
const STATE_FILE = path.join(__dirname, 'data', 'nc_item_sniper_state.json');
const CATALOG_FILE = path.join(__dirname, 'public', 'nightcamp_gear_catalog.json');

const RUNE_GOLD_MIN_Q = 0.05;
const RUNE_ROLL_RANGE = { lo: -0.25, hi: 0.10, luckLo: 0.05 };

// Roll metadata from game client (js/bl_runes.js & js/online/runepouch.js).
// Season-2 proc/pierce runes default to `{ bonus: 'k', bonusMode: 'mul' }` unless listed here.
const RUNE_DEFS_META = {
  split: { n: 'รูนแยก', on: 'proj', roll: { bad: 'k', badMode: 'down' }, badBase: [0.7, 0.7, 0.8], unit: 'pct', label: 'ดาเมจ' },
  pierce: { n: 'รูนทะลุ', on: 'proj', roll: { bad: 'k', badMode: 'down' }, badBase: [0.85, 0.92, 1], unit: 'pct', label: 'ดาเมจ' },
  bounce: { n: 'รูนสะท้อน', on: 'proj', roll: { bonus: 'k', bonusMode: 'mul' }, base: [60, 60, 80], unit: '%', label: 'แรงเด้ง' },
  echo: { n: 'รูนก้อง', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' }, base: [30, 40, 55], unit: '%', label: 'ร่ายซ้ำ' },
  wide: { n: 'รูนขยาย', on: 'area', roll: { bonus: 's', bonusMode: 'up', bad: 'k', badMode: 'down' }, base: [30, 45, 60], unit: '+%', label: 'พื้นที่' },
  focus: { n: 'รูนหดแน่น', on: 'area', roll: { bonus: 'k', bonusMode: 'up', bad: 's', badMode: 'down' }, base: [25, 35, 50], unit: '+%', label: 'ดาเมจ' },
  linger: { n: 'รูนค้าง', on: 'area', roll: { bonus: 'k', bonusMode: 'mul' }, base: [15, 20, 25], unit: '%', label: 'วงค้างตีทุกวิ' },
  pull: { n: 'รูนดูด', on: 'area', roll: null, unit: '', label: 'ไม่มีค่าสุ่ม' },
  corpse: { n: 'รูนระเบิดศพ', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' }, base: [50, 75, 100], unit: '%', label: 'ระเบิดศพ ATK' },
  haste: { n: 'รูนเร็ว', on: 'any', roll: { bonus: 'c', bonusMode: 'down', bad: 'dk', badMode: 'down' }, base: [-15, -22, -30], unit: '%', label: 'ลดคูลดาวน์และดีเลย์' },
  heavy: { n: 'รูนหนัก', on: 'attack', roll: { bonus: 'k', bonusMode: 'up', bad: 'c', badMode: 'up' }, base: [20, 30, 40], unit: '+%', label: 'ดาเมจ' },
  blood: { n: 'รูนเลือด', on: 'any', roll: { bonus: 'k', bonusMode: 'up', bad: 'hp', badMode: 'mul' }, base: [15, 20, 25], unit: '+%', label: 'ดาเมจ' },
  execute: { n: 'รูนประหาร', on: 'attack', roll: { bonus: 'k', bonusMode: 'up' }, base: [30, 45, 60], unit: '+%', label: 'ดาเมจเป้าเลือดต่ำ' },
  corrode: { n: 'รูนกัดกร่อน', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' }, base: [5, 7.5, 10], unit: '%', label: 'พิษของดาเมจ' },
  burn: { n: 'รูนเผา', on: 'attack', roll: { bonus: 'd', bonusMode: 'mul' }, base: [3, 4, 5], unit: ' วิ', label: 'ติดไฟ' },
  curse: { n: 'รูนสาป', on: 'attack', roll: { bonus: 'k', bonusMode: 'up' }, base: [8, 12, 16], unit: '+%', label: 'เป้ารับดาเมจ' },
  skyfall: { n: 'รูนตกฟ้า', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' }, base: [40, 60, 50], unit: '%', label: 'ดาวตก' },
  rush: { n: 'รูนพุ่ง', on: 'melee', roll: { bonus: 'k', bonusMode: 'up' }, base: [0, 0, 15], unit: '+%', label: 'ดาเมจ' },
  ambush: { n: 'รูนซุ่ม', on: 'melee', roll: { bonus: 'k', bonusMode: 'up' }, base: [40, 60, 80], unit: '+%', label: 'ตีแรก' },
  stagger: { n: 'รูนกระแทก', on: 'melee', roll: { bonus: 'd', bonusMode: 'mul' }, base: [0.4, 0.6, 0.8], unit: ' วิ', label: 'มึน' },
  pal: { n: 'รูนคู่หู', on: 'pet', roll: { bonus: 'k', bonusMode: 'up' }, base: [30, 50, 70], unit: '+%', label: 'สัตว์อยู่นานขึ้น' },
  share: { n: 'รูนแบ่งปัน', on: 'buff', roll: { bonus: 'k', bonusMode: 'mul' }, base: [50, 65, 80], unit: '%', label: 'ผลบัฟ' },
  shell: { n: 'รูนเปลือก', on: 'buff', roll: { bonus: 'k', bonusMode: 'mul' }, base: [8, 12, 16], unit: '%', label: 'โล่ HP สูงสุด' },
  moonrite: { n: 'รูนจันทร์', on: 'any', roll: { bonus: 'k', bonusMode: 'up', bad: 'dk', badMode: 'down' }, base: [20, 30, 40], unit: '+%', label: 'กลางคืนดาเมจ' },
  boil: { n: 'รูนเลือดเดือด', on: 'attack', roll: { bonus: 'k', bonusMode: 'up', bad: 'dk', badMode: 'down' }, base: [25, 35, 45], unit: '+%', label: 'ดาเมจตอนเลือดน้อยสุด' },
  lastgasp: { n: 'รูนเฮือกสุดท้าย', on: 'any', roll: { bonus: 'c', bonusMode: 'down' }, base: [-20, -30, -40], unit: '%', label: 'คูลดาวน์และดีเลย์' },
  bloodsip: { n: 'รูนดื่มเลือดยามเจ็บ', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' }, base: [0.3, 0.45, 0.6], unit: '%', label: 'ดูดเลือด' },
  bloodward: { n: 'รูนเกราะเลือด', on: 'any', roll: { bonus: 'k', bonusMode: 'mul' }, base: [5, 8, 12], unit: '%', label: 'โล่ HP สูงสุด' },
  bloodseal: { n: 'รูนผนึกโลหิต', on: 'any', roll: { bonus: 'k', bonusMode: 'up' }, base: [10, 15, 20], unit: '+%', label: 'ดาเมจสกิล' },
  farshot: { n: 'รูนเล็งไกล', on: 'proj', roll: { bonus: 'k', bonusMode: 'up', bad: 'dk', badMode: 'down' }, base: [26, 36, 47], unit: '+%', label: 'ไกลสุดดาเมจ' },
  focusfire: { n: 'รูนรวมยิง', on: 'proj', roll: { bonus: 'k', bonusMode: 'mul', bad: 'dk', badMode: 'down' }, base: [10, 16, 21], unit: '%', label: 'ตัวเดิมซ้ำขั้นละ' },
  cluster: { n: 'รูนแตกปลาย', on: 'proj', roll: { bonus: 'k', bonusMode: 'mul' }, base: [32, 39, 46], unit: '%', label: 'สะเก็ดละ' },
  boomerang: { n: 'รูนวกกลับ', on: 'proj', roll: { bonus: 'k', bonusMode: 'mul' }, base: [45, 58, 72], unit: '%', label: 'ทางกลับ' },
  rapidbounce: { n: 'รูนชิ่งรัว', on: 'proj', roll: { bonus: 'k', bonusMode: 'mul' }, base: [22, 26, 30], unit: '%', label: 'ชิ่งเริ่ม' },
  tempo: { n: 'รูนเร่งจังหวะ', on: 'basic', roll: { bonus: 'k', bonusMode: 'mul', bad: 'dk', badMode: 'down' }, base: [5, 6.5, 8], unit: '%', label: 'เร็วขึ้นขั้นละ' },
  rend: { n: 'รูนบาดลึก', on: 'basic', roll: { bonus: 'k', bonusMode: 'mul' }, base: [4, 5, 6.5], unit: '%', label: 'แผลชั้นละ' },
  splash: { n: 'รูนกระเซ็น', on: 'basic', roll: { bonus: 'k', bonusMode: 'mul', bad: 'dk', badMode: 'down' }, base: [32, 42, 52], unit: '%', label: 'กระเซ็น' },
  charge: { n: 'รูนสะสมพลัง', on: 'basic', roll: { bonus: 'k', bonusMode: 'mul' }, base: [10, 14, 18], unit: '%', label: 'พลังชั้นละ' },
  skillrhythm: { n: 'รูนจังหวะสกิล', on: 'basic', roll: { bonus: 'c', bonusMode: 'mul' }, base: [0.1, 0.15, 0.2], unit: ' วิ', label: 'ลดคูล' },
  leech: { n: 'รูนดูดชีพ', on: 'basic', roll: { bonus: 'k', bonusMode: 'mul' }, base: [0.39, 0.6, 0.78], unit: '%', label: 'ดูดเลือด' },
  thornstab: { n: 'รูนหนามปัก', on: 'attack', roll: null, unit: '', label: 'ไม่มีค่าสุ่ม' },
  deepcut: { n: 'รูนกรีดลึก', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' }, base: [4, 6, 8], unit: '%', label: 'แรงขึ้นต่อชั้นแผล' },
  woundburst: { n: 'รูนแผลระเบิด', on: 'area', roll: { bonus: 'k', bonusMode: 'mul' }, base: [100, 150, 200], unit: '%', label: 'แผลแตก ATK' },
  bloodspread: { n: 'รูนเลือดลาม', on: 'area', roll: null, unit: '', label: 'ไม่มีค่าสุ่ม' },
  woundsip: { n: 'รูนดูดแผล', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' }, base: [0.3, 0.5, 0.7], unit: '%', label: 'ฟื้น HP ต่อชั้นแผล' },
  thornmantle: { n: 'รูนหนามคลุม', on: 'buff', roll: { bonus: 'k', bonusMode: 'mul' }, base: [5, 8, 10], unit: '%', label: 'สะท้อน' },
  apierce: { n: 'รูนเจาะเกราะ', on: 'attack', roll: { bonus: 'v', bonusMode: 'mul' }, unit: '%', label: 'เจาะเกราะ' },
  wpierce: { n: 'รูนเจาะเวท', on: 'attack', roll: { bonus: 'v', bonusMode: 'mul' }, unit: '%', label: 'เจาะเวท' },
  arc: { n: 'รูนสายฟ้า', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' } },
  wildfire: { n: 'รูนไฟป่า', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' } },
  frostbite: { n: 'รูนน้ำแข็งกัด', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' } },
  trap: { n: 'รูนกับดัก', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' } },
  venom: { n: 'รูนพิษร้าย', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' } },
  shade: { n: 'รูนเงาสังหาร', on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' } }
};

const GEAR_GRADES = [
  { g: 0, key: 'g0', name: 'ด้าน', color: '#ece6d8' },
  { g: 1, key: 'g1', name: 'เงา', color: '#7fe07a' },
  { g: 2, key: 'g2', name: 'วาว', color: '#6fb6ff' },
  { g: 3, key: 'g3', name: 'แวววาว', color: '#c792ff' },
  { g: 4, key: 'g4', name: 'เจิดจ้า', color: '#ffc94d' },
  { g: 5, key: 'g5', name: 'ราตรี', color: '#ff4f86' }
];

const GEAR_SLOTS = [
  { id: 'weapon', name: 'อาวุธ' },
  { id: 'shield', name: 'โล่' },
  { id: 'hat', name: 'หมวก' },
  { id: 'top', name: 'เสื้อ' },
  { id: 'pants', name: 'กางเกง/รองเท้า' },
  { id: 'robe', name: 'ชุดคลุม' },
  { id: 'cape', name: 'ผ้าคลุม' },
  { id: 'glasses', name: 'แว่น' },
  { id: 'acc', name: 'เครื่องประดับ' }
];

const SUB_STATS = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];
const SUB_ATK_ELS = [
  { id: 'water', name: 'น้ำ' },
  { id: 'earth', name: 'ดิน' },
  { id: 'fire', name: 'ไฟ' },
  { id: 'wind', name: 'ลม' },
  { id: 'poison', name: 'พิษ' },
  { id: 'holy', name: 'ศักดิ์สิทธิ์' },
  { id: 'shadow', name: 'ความมืด' },
  { id: 'ghost', name: 'วิญญาณ' },
  { id: 'undead', name: 'ผีดิบ' }
];
const SUB_RES_ELS = SUB_ATK_ELS.filter(e => e.id !== 'holy');
const SUB_STATUSES = [
  { id: 'stun', name: 'มึน (Stun)' },
  { id: 'freeze', name: 'แช่แข็ง (Freeze)' },
  { id: 'sleep', name: 'หลับ (Sleep)' },
  { id: 'poison', name: 'พิษ (Poison)' },
  { id: 'bleed', name: 'เลือดไหล (Bleed)' },
  { id: 'burn', name: 'ไฟไหม้ (Burn)' },
  { id: 'silence', name: 'ใบ้ (Silence)' },
  { id: 'blind', name: 'ตาบอด (Blind)' },
  { id: 'slow', name: 'ช้า (Slow)' }
];
const SUB_RACES = [
  { id: 'plant', name: 'พืช' },
  { id: 'brute', name: 'สัตว์' },
  { id: 'insect', name: 'แมลง' },
  { id: 'undead', name: 'อมตะ' },
  { id: 'spirit', name: 'วิญญาณ' },
  { id: 'formless', name: 'ไร้รูป' },
  { id: 'dragon', name: 'มังกร' }
];
const SUB_INFLICT = [
  { id: 'burn', name: 'เผา' },
  { id: 'chill', name: 'เย็นเฉียบ' },
  { id: 'shock', name: 'ช็อต' },
  { id: 'crack', name: 'ร้าว' },
  { id: 'curse', name: 'คำสาป' },
  { id: 'poison', name: 'พิษ' },
  { id: 'bleed', name: 'เลือดไหล' }
];
const SUB_SPELLS = [
  { id: 'windline', name: 'ใบมีดลม' },
  { id: 'lightning', name: 'ฟ้าผ่า' },
  { id: 'spores', name: 'สปอร์พิษ' },
  { id: 'bats', name: 'ฝูงค้างคาว' },
  { id: 'icespikes', name: 'หนามน้ำแข็ง' },
  { id: 'firepillar', name: 'เสาเพลิง' },
  { id: 'fireballs', name: 'ลูกไฟ' },
  { id: 'crescent', name: 'คลื่นเสี้ยวจันทร์' }
];

const GEAR_OPT_META = {
  atk: { th: 'ATK +%', max: 7, unit: '%', g: 'atk' },
  matk: { th: 'MATK +%', max: 7, unit: '%', g: 'atk' },
  crit: { th: 'คริติคอล +%', max: 8, unit: '%', g: 'atk' },
  critDmg: { th: 'ดาเมจคริติคอล +%', max: 15, unit: '%', g: 'atk' },
  aspd: { th: 'ความเร็วโจมตี +%', max: 8, unit: '%', g: 'atk' },
  pen: { th: 'เจาะเกราะ %', max: 12, unit: '%', g: 'atk' },
  mpen: { th: 'เจาะเวท %', max: 12, unit: '%', g: 'atk' },
  boss: { th: 'แรงกับบอส +%', max: 12, unit: '%', g: 'atk' },
  lowDmg: { th: 'HP ต่ำกว่าครึ่ง ดาเมจ +%', max: 12, unit: '%', g: 'atk' },
  hit: { th: 'HIT +', max: 12, unit: '', g: 'atk' },
  stat: { th: 'สเตตัส + (STR/AGI/...)', max: 5, unit: '', g: 'atk', subs: SUB_STATS.map(s => ({ id: s, name: s.toUpperCase() })) },
  elDmg: { th: 'ตีธาตุแรงขึ้น +%', max: 10, unit: '%', g: 'atk', subs: SUB_ATK_ELS },
  race: { th: 'แรงกับเผ่า +%', max: 15, unit: '%', g: 'atk', subs: SUB_RACES },
  el: { th: 'แรงกับมอนธาตุ +%', max: 15, unit: '%', g: 'atk', subs: SUB_RES_ELS },
  inflict: { th: 'ตีติดสถานะ %', max: 5, unit: '%', g: 'atk', subs: SUB_INFLICT },
  leech: { th: 'ตีดูดเลือด %', max: 3, unit: '%', g: 'atk' },
  spKill: { th: 'ฆ่าได้ SP +', max: 7, unit: '', g: 'atk' },
  spLeech: { th: 'ตีดูด SP %', max: 2, unit: '%', g: 'atk' },
  cast: { th: 'ร่ายไว +%', max: 8, unit: '%', g: 'skill' },
  acd: { th: 'ลดดีเลย์หลังร่าย -%', max: 8, unit: '%', g: 'skill' },
  cdr: { th: 'ลดคูลดาวน์ -%', max: 6, unit: '%', g: 'skill' },
  spCost: { th: 'ประหยัด SP -%', max: 8, unit: '%', g: 'skill' },
  skill: { th: 'เพิ่มแรงสกิลเฉพาะ +%', max: 15, unit: '%', g: 'skill' },
  hpPct: { th: 'HP สูงสุด +%', max: 5, unit: '%', g: 'def' },
  spPct: { th: 'SP สูงสุด +%', max: 5, unit: '%', g: 'def' },
  hpReg: { th: 'ฟื้น HP +%', max: 10, unit: '%', g: 'def' },
  spReg: { th: 'ฟื้น SP +%', max: 10, unit: '%', g: 'def' },
  heal: { th: 'รับฮีลเพิ่ม +%', max: 10, unit: '%', g: 'def' },
  flee: { th: 'FLEE +', max: 12, unit: '', g: 'def' },
  pdodge: { th: 'หลบสมบูรณ์ +', max: 3, unit: '', g: 'def' },
  spd: { th: 'วิ่งเร็วขึ้น +%', max: 3, unit: '%', g: 'def' },
  lowGuard: { th: 'HP ต่ำกว่าครึ่ง ลดดาเมจ -%', max: 8, unit: '%', g: 'def' },
  resEl: { th: 'ต้านธาตุ %', max: 12, unit: '%', g: 'def', subs: SUB_RES_ELS },
  resSt: { th: 'ต้านสถานะ %', max: 15, unit: '%', g: 'def', subs: SUB_STATUSES },
  resRace: { th: 'ต้านเผ่า -%', max: 10, unit: '%', g: 'def', subs: SUB_RACES },
  resBoss: { th: 'ต้านบอส -%', max: 8, unit: '%', g: 'def' },
  resMelee: { th: 'ต้านประชิด -%', max: 8, unit: '%', g: 'def' },
  resRange: { th: 'ต้านระยะไกล -%', max: 8, unit: '%', g: 'def' },
  threatUp: { th: 'ความแค้นจากการตี +%', max: 15, unit: '%', g: 'def' },
  threatDown: { th: 'ความแค้นลดลง -%', max: 15, unit: '%', g: 'def' },
  immune: { th: '◆ ไม่ติดสถานะ', max: 100, unit: '%', g: 'special', subs: SUB_STATUSES },
  proc: { th: '◆ ตีร่ายเวท %', max: 4, unit: '%', g: 'special', subs: SUB_SPELLS }
};

const TAINT_META = {
  thirst: { name: 'กระหาย', desc: 'ATK/MATK +12% · เสีย HP นอกต่อสู้' },
  moonblind: { name: 'ตาบอดจันทร์', desc: 'คริ +20% กลางคืน · HIT -30 กลางวัน' },
  nightshade: { name: 'เงาราตรี', desc: 'ดาเมจ +15% กลางคืน · -20% กลางวัน' },
  glass: { name: 'แก้วเปราะ', desc: 'ดาเมจ +18% · รับดาเมจ +25%' },
  fireheart: { name: 'หัวใจไฟ', desc: 'ดาเมจธาตุไฟ +20% · รับดาเมจ +15%' },
  coldblood: { name: 'เลือดเย็น', desc: 'คูลดาวน์ -10% · SP ฟื้นช้าลง 50%' },
  lastbreath: { name: 'ลมหายใจสุดท้าย', desc: 'HP ยิ่งต่ำยิ่งแรง · ฟื้น HP ครึ่งเดียว' },
  biggame: { name: 'นักล่าตัวใหญ่', desc: 'แรงบอส/ตัวใหญ่ +15%' },
  hollowbone: { name: 'กระดูกกลวง', desc: 'ASPD +10% · รับดาเมจ +20%' },
  deeproot: { name: 'รากลึก', desc: 'ยืนนิ่ง 2 วิ ดาเมจ +20%' },
  frenzy: { name: 'คลั่งไล่ล่า', desc: 'ฆ่าสะสม ATK +4% สูงสุด 5 ชั้น' },
  skillweave: { name: 'ตาข่ายเงา', desc: 'ดาเมจสกิล +12% · ATK -15%' },
  wisp: { name: 'ดวงไฟหลอน', desc: 'ตี 15% ดวงไฟตีเพิ่ม 40%' },
  sacrifice: { name: 'สังเวย', desc: 'SP ไม่พอใช้ HP แทนได้' },
  thirdeye: { name: 'เงาสะท้อน', desc: 'หลบสมบูรณ์ +6 · HP -15%' },
  bark: { name: 'เปลือกรากไม้', desc: 'รับดาเมจ -10% · ASPD -15%' },
  onemind: { name: 'ใจเดียว', desc: 'ตีปกติ +15% · สกิล -15%' },
  shadowfoot: { name: 'เงาตามตัว', desc: 'FLEE +12 · รับดาเมจ +15% กลางวัน' },
  lionheart: { name: 'ใจสิงห์', desc: 'ความแค้น +10% · ดาเมจ -10%' },
  thickhide: { name: 'หนังหนา', desc: 'ฟื้น HP 1%/4 วิ ตอนบอสหมายหัว' },
  fadeshade: { name: 'เงาจาง', desc: 'ความแค้น -15% · คริ -10' }
};

const BASE_STAT_LABELS = {
  dmg: 'พลังโจมตี (Max ATK อาวุธ)',
  str: 'STR',
  agi: 'AGI',
  vit: 'VIT',
  int: 'INT',
  dex: 'DEX',
  luk: 'LUK',
  hp: 'HP',
  sp: 'SP',
  def: 'DEF',
  mdef: 'MDEF',
  hit: 'HIT',
  flee: 'FLEE',
  crit: 'CRIT (%)',
  skill: 'ดาเมจสกิล (%)',
  atk: 'ATK (%)',
  cdr: 'ลดคูลดาวน์ (%)'
};

const PCT_BASE_STATS = new Set(['crit', 'skill', 'atk', 'cdr']);

function getRuneRollDef(kind) {
  const k = String(kind || '').trim();
  if (Object.prototype.hasOwnProperty.call(RUNE_DEFS_META, k)) {
    return RUNE_DEFS_META[k];
  }
  return { n: k, on: 'attack', roll: { bonus: 'k', bonusMode: 'mul' }, unit: '%', label: 'โบนัสหลัก' };
}

function computeRuneRollInfo(kind, tier, qb = 0, qd = 0) {
  const def = getRuneRollDef(kind);
  const ro = def && def.roll;
  if (!ro || (!ro.bonus && !ro.bad)) {
    return {
      kind,
      tier: Math.max(1, Math.min(3, Number(tier) || 1)),
      hasRoll: false,
      grade: '',
      gradeName: 'ไม่มีค่าสุ่ม',
      mainRollQ: null,
      mainRollPct: null,
      drawbackRollPct: null,
      actualBonusValue: null,
      unit: def?.unit || ''
    };
  }
  const qMain = ro.bonus ? Number(qb || 0) : Number(qd || 0);
  const qBad = ro.bad ? Number(qd || 0) : null;
  const grade = qMain >= RUNE_GOLD_MIN_Q - 1e-9 ? 'gold' : qMain >= 0 ? 'plain' : 'grey';
  const gradeName = grade === 'gold' ? 'ทอง' : grade === 'plain' ? 'ปกติ' : 'ต่ำ';
  const tierIdx = Math.max(0, Math.min(2, (Number(tier) || 1) - 1));
  let actualBonusValue = null;
  if (Array.isArray(def.base) && def.base[tierIdx] !== undefined) {
    const raw = def.base[tierIdx];
    const scaled = raw * (1 + qMain);
    actualBonusValue = Math.round(scaled * 100) / 100;
  }
  return {
    kind,
    tier: tierIdx + 1,
    hasRoll: true,
    grade,
    gradeName,
    mainRollQ: qMain,
    mainRollPct: Math.round(qMain * 10000) / 100,
    drawbackRollPct: qBad === null ? null : Math.round(qBad * 10000) / 100,
    actualBonusValue,
    unit: def?.unit || ''
  };
}

function parseRuneItemId(itemId) {
  const m = /^bl_rune_([a-z0-9_]+)_([123])$/i.exec(String(itemId || '').trim());
  if (!m) return null;
  return { kind: m[1].toLowerCase(), tier: Number(m[2]) };
}

function sanitizeOptionRules(rawList) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  for (const r of rawList) {
    if (!r || typeof r !== 'object') continue;
    const k = String(r.k || '').trim();
    if (!k) continue;
    const sub = String(r.sub || '').trim();
    const minVal = (r.minVal === '' || r.minVal === null || r.minVal === undefined)
      ? null
      : Number(r.minVal);
    const minTier = (r.minTier === '' || r.minTier === null || r.minTier === undefined)
      ? -1
      : Math.max(-1, Math.min(3, parseInt(r.minTier, 10) || 0));
    out.push({
      k,
      sub,
      minVal: Number.isFinite(minVal) ? minVal : null,
      minTier
    });
    if (out.length >= 6) break;
  }
  return out;
}

function sanitizeBaseStatRules(rawList) {
  if (!Array.isArray(rawList)) return [];
  const out = [];
  for (const r of rawList) {
    if (!r || typeof r !== 'object') continue;
    const stat = String(r.stat || '').trim().toLowerCase();
    if (!stat || !Object.prototype.hasOwnProperty.call(BASE_STAT_LABELS, stat)) continue;
    const minVal = Number(r.minVal);
    if (!Number.isFinite(minVal) || minVal <= 0) continue;
    out.push({ stat, minVal });
    if (out.length >= 6) break;
  }
  return out;
}

function sanitizeRule(raw) {
  const r = (raw && typeof raw === 'object') ? raw : {};
  const category = ['rune', 'item', 'mat', 'pot', 'pet', 'look'].includes(r.category) ? r.category : 'rune';
  const tiers = Array.isArray(r.runeTiers)
    ? Array.from(new Set(r.runeTiers.map(Number).filter(t => t === 1 || t === 2 || t === 3))).sort((a, b) => a - b)
    : [];
  const parseOptNum = (v, min, max) => {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    return Math.max(min, Math.min(max, n));
  };
  const runeKind = String(r.runeKind || '').trim().toLowerCase();
  const parsedFromId = parseRuneItemId(r.itemId);
  const effRuneKind = category === 'rune' ? (runeKind || parsedFromId?.kind || '') : '';
  const effRuneTiers = category === 'rune'
    ? (tiers.length ? tiers : (parsedFromId ? [parsedFromId.tier] : [1, 2, 3]))
    : [];
  const targetQty = Math.max(0, Math.min(99999, parseInt(r.targetQty, 10) || 0));
  const boughtQty = Math.max(0, Math.min(999999, parseInt(r.boughtQty, 10) || 0));
  const maxPrice = Math.max(1, Math.min(2000000000, parseInt(r.maxPrice, 10) || 1000000));
  const mode = ['inherit', 'auto_buy', 'dry_run'].includes(r.mode) ? r.mode : 'inherit';
  const id = String(r.id || '').trim() || `snp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  let defaultName = String(r.name || '').trim();
  if (!defaultName) {
    if (category === 'rune' && effRuneKind) {
      const def = getRuneRollDef(effRuneKind);
      defaultName = `${def.n || effRuneKind} (${effRuneTiers.map(t => ['', 'I', 'II', 'III'][t]).join('/')})`;
    } else {
      defaultName = String(r.itemQuery || r.itemId || 'เงื่อนไขใหม่').trim();
    }
  }

  return {
    id,
    enabled: r.enabled !== false,
    name: defaultName.slice(0, 80),
    category,
    itemId: String(r.itemId || '').trim().slice(0, 80),
    itemQuery: String(r.itemQuery || '').trim().slice(0, 80),
    server: String(r.server || '').trim().slice(0, 40),
    mode,
    maxPrice,
    targetQty,
    boughtQty,
    // Rune criteria
    runeKind: effRuneKind,
    runeTiers: effRuneTiers,
    runeGrade: ['gold', 'plain', 'grey'].includes(r.runeGrade) ? r.runeGrade : '',
    minRollPct: parseOptNum(r.minRollPct, -25, 10),
    maxRollPct: parseOptNum(r.maxRollPct, -25, 10),
    minDrawbackRollPct: parseOptNum(r.minDrawbackRollPct, -25, 10),
    // Equipment criteria
    slot: GEAR_SLOTS.some(s => s.id === r.slot) ? r.slot : '',
    minGrade: (r.minGrade === '' || r.minGrade === null || r.minGrade === undefined) ? -1 : Math.max(-1, Math.min(5, parseInt(r.minGrade, 10) || 0)),
    minRefine: Math.max(0, Math.min(10, parseInt(r.minRefine, 10) || 0)),
    minScore: Math.max(0, Math.min(10000, parseInt(r.minScore, 10) || 0)),
    luck: ['ท็อป', 'กลาง', 'บ๊วย'].includes(r.luck) ? r.luck : '',
    taint: String(r.taint || '').trim().slice(0, 40),
    minDurability: Math.max(0, Math.min(100, parseInt(r.minDurability, 10) || 0)),
    optMatchMode: r.optMatchMode === 'min_count' ? 'min_count' : 'all',
    optMinCount: Math.max(1, Math.min(6, parseInt(r.optMinCount, 10) || 1)),
    optionRules: sanitizeOptionRules(r.optionRules),
    baseStatRules: sanitizeBaseStatRules(r.baseStatRules),
    createdAt: Number(r.createdAt) || Date.now(),
    updatedAt: Date.now(),
    lastMatchAt: Number(r.lastMatchAt) || 0,
    lastScanAt: Number(r.lastScanAt) || 0,
    lastFoundCount: Number(r.lastFoundCount) || 0
  };
}

const DEFAULT_CONFIG = {
  enabled: false,
  mode: 'dry_run', // 'dry_run' | 'auto_buy'
  scanIntervalSec: 5,
  minReserveCoins: 0,
  maxSpendPerListing: 50000000,
  maxPagesPerRule: 3,
  buyerProfileIds: [],
  soundAlert: true,
  rules: []
};

function sanitizeConfig(raw) {
  const c = (raw && typeof raw === 'object') ? raw : {};
  const scanIntervalSec = Math.max(3, Math.min(60, parseInt(c.scanIntervalSec, 10) || DEFAULT_CONFIG.scanIntervalSec));
  const minReserveCoins = Math.max(0, Math.min(2000000000, parseInt(c.minReserveCoins, 10) || 0));
  const maxSpendPerListing = Math.max(1000, Math.min(2000000000, parseInt(c.maxSpendPerListing, 10) || DEFAULT_CONFIG.maxSpendPerListing));
  const maxPagesPerRule = Math.max(1, Math.min(6, parseInt(c.maxPagesPerRule, 10) || DEFAULT_CONFIG.maxPagesPerRule));
  return {
    enabled: Boolean(c.enabled),
    mode: c.mode === 'auto_buy' ? 'auto_buy' : 'dry_run',
    scanIntervalSec,
    minReserveCoins,
    maxSpendPerListing,
    maxPagesPerRule,
    buyerProfileIds: Array.isArray(c.buyerProfileIds) ? Array.from(new Set(c.buyerProfileIds.map(String).filter(Boolean))) : [],
    soundAlert: c.soundAlert !== false,
    rules: Array.isArray(c.rules) ? c.rules.slice(0, 60).map(sanitizeRule) : []
  };
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const text = JSON.stringify(data, null, 2);
  const tmpFile = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, text, 'utf8');
  try {
    fs.renameSync(tmpFile, filePath);
  } catch (_) {
    fs.writeFileSync(filePath, text, 'utf8');
    try { fs.unlinkSync(tmpFile); } catch (_) {}
  }
}

function loadConfig(configFile = CONFIG_FILE) {
  try {
    if (fs.existsSync(configFile)) {
      return sanitizeConfig(JSON.parse(fs.readFileSync(configFile, 'utf8')));
    }
  } catch (_) {}
  return sanitizeConfig(DEFAULT_CONFIG);
}

function saveConfig(cfg, configFile = CONFIG_FILE) {
  const clean = sanitizeConfig(cfg);
  try { writeJsonAtomic(configFile, clean); } catch (_) {}
  return clean;
}

function createEmptyState() {
  return {
    recentMatches: [],
    history: [],
    stats: {
      totalScans: 0,
      totalMatchesFound: 0,
      totalBoughtCount: 0,
      totalSpentCoins: 0,
      lastScanAt: 0,
      lastScanRuleName: '',
      lastScanScannerName: '',
      lastScanError: ''
    }
  };
}

function loadPersistedState(stateFile = STATE_FILE) {
  try {
    if (fs.existsSync(stateFile)) {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      const base = createEmptyState();
      return {
        recentMatches: Array.isArray(parsed.recentMatches) ? parsed.recentMatches.slice(0, 80) : [],
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 150) : [],
        stats: Object.assign({}, base.stats, parsed.stats || {})
      };
    }
  } catch (_) {}
  return createEmptyState();
}

function savePersistedState(state, stateFile = STATE_FILE) {
  try {
    writeJsonAtomic(stateFile, {
      recentMatches: (state.recentMatches || []).slice(0, 80),
      history: (state.history || []).slice(0, 150),
      stats: state.stats || {}
    });
  } catch (_) {}
}

function normalizeServerKey(raw, normalizeFn = null) {
  if (typeof normalizeFn === 'function') {
    const out = String(normalizeFn(raw) || '').trim();
    if (out) return out.toLowerCase();
  }
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  if (s === '1' || s === 's1' || /aurora|แสงเหนือ/i.test(s)) return 'aurora';
  if (s === '2' || s === 's2' || /horizon|ขอบฟ้า/i.test(s)) return 'horizon';
  if (s === '3' || s === 's3' || /nightfall|ค่ำคืน/i.test(s)) return 'nightfall';
  return s;
}

function matchSingleOptionRow(row, optRule) {
  if (!row || !optRule) return false;
  if (String(row.k || '').trim() !== String(optRule.k || '').trim()) return false;
  if (optRule.sub && String(row.sub || '').trim() !== String(optRule.sub).trim()) return false;
  const rowTier = Number(row.tier ?? 0);
  if (Number(optRule.minTier) >= 0 && rowTier < Number(optRule.minTier)) return false;
  if (optRule.minVal !== null && optRule.minVal !== undefined) {
    const v = Number(row.val !== undefined ? row.val : row.v);
    if (!Number.isFinite(v) || v < Number(optRule.minVal) - 1e-6) return false;
  }
  return true;
}

function matchOptionRules(rows, optRules, matchMode = 'all', minCount = 1) {
  if (!Array.isArray(optRules) || optRules.length === 0) {
    return { matched: true, matchedLabels: [] };
  }
  const safeRows = Array.isArray(rows) ? rows : [];
  if (safeRows.length === 0) return { matched: false, matchedLabels: [] };

  // Greedy distinct-row matching (handles duplicate stat requirements like 2x ATK >= 6)
  const usedIndices = new Set();
  const matchedLabels = [];
  for (const orule of optRules) {
    const idx = safeRows.findIndex((row, i) => !usedIndices.has(i) && matchSingleOptionRow(row, orule));
    if (idx >= 0) {
      usedIndices.add(idx);
      const r = safeRows[idx];
      matchedLabels.push(r.text || `${orule.k}${r.sub ? ':' + r.sub : ''} ${r.v ?? ''}`);
    }
  }

  const required = matchMode === 'min_count'
    ? Math.max(1, Math.min(optRules.length, Number(minCount) || 1))
    : optRules.length;
  return {
    matched: matchedLabels.length >= required,
    matchedLabels
  };
}

function matchBaseStatRules(listing, baseStatRules) {
  if (!Array.isArray(baseStatRules) || baseStatRules.length === 0) return true;
  const cp = (listing && listing.copy) || {};
  const st = cp.rolledStats || {};
  const dm = Array.isArray(cp.rolledDmg) ? cp.rolledDmg : null;
  for (const rule of baseStatRules) {
    const stat = String(rule.stat || '').toLowerCase();
    const minVal = Number(rule.minVal) || 0;
    if (stat === 'dmg') {
      const topDmg = dm && dm.length >= 2 ? Number(dm[1]) : Number(st.dmg || 0);
      if (!(topDmg >= minVal - 1e-6)) return false;
      continue;
    }
    let val = Number(st[stat] || 0);
    if (PCT_BASE_STATS.has(stat) && val > 0 && val <= 1.5 && minVal >= 1) {
      val = Math.round(val * 100);
    }
    if (!(val >= minVal - 1e-6)) return false;
  }
  return true;
}

/**
 * Pure matcher evaluating a single enriched Central Market listing against a snipe rule.
 */
function evaluateListingAgainstRule(listing, rule, globalMaxSpend = 2000000000, normalizeFn = null) {
  if (!listing || !rule) return { matched: false, reason: 'invalid' };
  if (rule.enabled === false) return { matched: false, reason: 'rule_disabled' };
  if (listing.mine) return { matched: false, reason: 'own_listing' };
  if (listing.buyOk === false) return { matched: false, reason: listing.buyWhy || 'not_buyable' };
  const price = Number(listing.price) || 0;
  if (!(price > 0)) return { matched: false, reason: 'invalid_price' };

  const spendCap = Math.min(Number(rule.maxPrice) || 0, Number(globalMaxSpend) || 2000000000);
  if (price > spendCap) return { matched: false, reason: 'price_too_high' };

  if (rule.server && listing.server) {
    if (normalizeServerKey(rule.server, normalizeFn) !== normalizeServerKey(listing.server, normalizeFn)) {
      return { matched: false, reason: 'wrong_server' };
    }
  }

  const lk = String(listing.k || '');
  const lItemId = String(listing.itemId || '');
  const lName = String(listing.name || '').toLowerCase();

  if (rule.category === 'rune') {
    if (lk !== 'rune') return { matched: false, reason: 'wrong_category' };
    const parsedId = parseRuneItemId(lItemId);
    const lRune = listing.rune || {};
    const kind = String(lRune.kind || parsedId?.kind || '').toLowerCase();
    const tier = Number(lRune.tier || parsedId?.tier || 1);
    if (rule.runeKind && kind !== rule.runeKind.toLowerCase()) {
      return { matched: false, reason: 'rune_kind_mismatch' };
    }
    if (Array.isArray(rule.runeTiers) && rule.runeTiers.length > 0 && !rule.runeTiers.includes(tier)) {
      return { matched: false, reason: 'rune_tier_mismatch' };
    }
    if (!rule.runeKind && rule.itemQuery) {
      const q = rule.itemQuery.toLowerCase();
      if (!lName.includes(q) && !lItemId.toLowerCase().includes(q) && !kind.includes(q)) {
        return { matched: false, reason: 'query_mismatch' };
      }
    }

    const rollInfo = (lRune.mainRollPct !== undefined && lRune.grade !== undefined)
      ? lRune
      : computeRuneRollInfo(kind, tier, lRune.qb, lRune.qd);

    if (rule.runeGrade && rollInfo.grade !== rule.runeGrade) {
      return { matched: false, reason: 'rune_grade_mismatch' };
    }
    if (rule.minRollPct !== null && rule.minRollPct !== undefined) {
      if (rollInfo.mainRollPct === null || rollInfo.mainRollPct < Number(rule.minRollPct) - 1e-6) {
        return { matched: false, reason: 'rune_roll_below_min' };
      }
    }
    if (rule.maxRollPct !== null && rule.maxRollPct !== undefined) {
      if (rollInfo.mainRollPct === null || rollInfo.mainRollPct > Number(rule.maxRollPct) + 1e-6) {
        return { matched: false, reason: 'rune_roll_above_max' };
      }
    }
    if (rule.minDrawbackRollPct !== null && rule.minDrawbackRollPct !== undefined) {
      if (rollInfo.drawbackRollPct !== null && rollInfo.drawbackRollPct < Number(rule.minDrawbackRollPct) - 1e-6) {
        return { matched: false, reason: 'rune_drawback_below_min' };
      }
    }
    return {
      matched: true,
      summary: `${listing.name || kind} · ${rollInfo.gradeName || ''} ${rollInfo.mainRollPct !== null ? (rollInfo.mainRollPct >= 0 ? '+' : '') + rollInfo.mainRollPct + '%' : ''}`.trim()
    };
  }

  if (rule.category === 'item') {
    if (lk !== 'item') return { matched: false, reason: 'wrong_category' };
    if (listing.isPet || listing.isLook) return { matched: false, reason: 'pet_or_look' };
    if (rule.itemId && lItemId !== rule.itemId) return { matched: false, reason: 'item_id_mismatch' };
    if (!rule.itemId && rule.slot && String(listing.slot || '') !== rule.slot) {
      return { matched: false, reason: 'slot_mismatch' };
    }
    if (!rule.itemId && rule.itemQuery) {
      const q = rule.itemQuery.toLowerCase();
      if (!lName.includes(q) && !lItemId.toLowerCase().includes(q)) {
        return { matched: false, reason: 'query_mismatch' };
      }
    }
    const cp = listing.copy || {};
    const grade = Number(cp.g ?? -1);
    const ref = Number(cp.ref ?? 0);
    const score = Number(listing.sc ?? cp.sc ?? 0);
    if (rule.minGrade >= 0 && grade < Number(rule.minGrade)) {
      return { matched: false, reason: 'grade_below_min' };
    }
    if (rule.minRefine > 0 && ref < Number(rule.minRefine)) {
      return { matched: false, reason: 'refine_below_min' };
    }
    if (rule.minScore > 0 && score < Number(rule.minScore)) {
      return { matched: false, reason: 'score_below_min' };
    }
    if (rule.luck && String(cp.luckWord || '') !== rule.luck) {
      return { matched: false, reason: 'luck_mismatch' };
    }
    if (rule.taint === 'none' && cp.taint) {
      return { matched: false, reason: 'has_taint' };
    } else if (rule.taint === 'any' && !cp.taint) {
      return { matched: false, reason: 'no_taint' };
    } else if (rule.taint && rule.taint !== 'none' && rule.taint !== 'any' && String(cp.taint || '') !== rule.taint) {
      return { matched: false, reason: 'taint_mismatch' };
    }
    if (rule.minDurability > 0 && cp.durLeft !== null && cp.durLeft !== undefined && Number(cp.durLeft) < Number(rule.minDurability)) {
      return { matched: false, reason: 'durability_low' };
    }
    const optRes = matchOptionRules(cp.rows || [], rule.optionRules, rule.optMatchMode, rule.optMinCount);
    if (!optRes.matched) {
      return { matched: false, reason: 'options_mismatch' };
    }
    if (!matchBaseStatRules(listing, rule.baseStatRules)) {
      return { matched: false, reason: 'base_stats_mismatch' };
    }
    const gName = GEAR_GRADES[grade]?.name || '';
    const bits = [ref > 0 ? `+${ref}` : '', gName, optRes.matchedLabels.slice(0, 2).join(', ')].filter(Boolean);
    return { matched: true, summary: `${listing.name || lItemId}${bits.length ? ' · ' + bits.join(' · ') : ''}` };
  }

  // Material / Consumable / Pet / Fashion
  if (rule.category === 'pet') {
    if (!(listing.isPet || /^pc_/i.test(lItemId) || (lk === 'item' && listing.slot === '' && /^pet_/i.test(lItemId)))) {
      return { matched: false, reason: 'wrong_category' };
    }
  } else if (rule.category === 'look') {
    if (!(listing.isLook || /^fc_/i.test(lItemId) || /^sc_/i.test(lItemId))) {
      return { matched: false, reason: 'wrong_category' };
    }
  } else if (lk !== rule.category) {
    return { matched: false, reason: 'wrong_category' };
  }

  if (rule.itemId) {
    if (lItemId !== rule.itemId) return { matched: false, reason: 'item_id_mismatch' };
  } else if (rule.itemQuery) {
    const q = rule.itemQuery.toLowerCase();
    if (!lName.includes(q) && !lItemId.toLowerCase().includes(q)) {
      return { matched: false, reason: 'query_mismatch' };
    }
  }
  return { matched: true, summary: `${listing.name || lItemId} ×${Number(listing.n) || 1}` };
}

/**
 * Selects the best buyer screen among inspected candidates:
 * Priority:
 *   1) Already standing near Uncle Coco (`nearCoco === true`), richest freeCoins first
 *   2) Already in Camp (`mapId === 'camp'`), closest to Coco then richest
 *   3) Outside Camp (will warp to Camp, buy, and resume farm), richest freeCoins first
 */
function selectBestBuyerCandidate(candidates, neededCoins, minReserveCoins = 0) {
  const minCoins = (Number(neededCoins) || 0) + Math.max(0, Number(minReserveCoins) || 0);
  const eligible = (Array.isArray(candidates) ? candidates : []).filter(c => {
    if (!c || !c.ok || c.dead || c.marketBlocked || c.bagFull) return false;
    return Number(c.freeCoins || 0) >= minCoins;
  });
  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    const tierA = a.nearCoco ? 0 : (a.mapId === 'camp' ? 1 : 2);
    const tierB = b.nearCoco ? 0 : (b.mapId === 'camp' ? 1 : 2);
    if (tierA !== tierB) return tierA - tierB;
    if (tierA === 1) {
      const da = Number.isFinite(Number(a.distCoco)) ? Number(a.distCoco) : 99999;
      const db = Number.isFinite(Number(b.distCoco)) ? Number(b.distCoco) : 99999;
      if (Math.abs(da - db) > 80) return da - db;
    }
    return Number(b.freeCoins || 0) - Number(a.freeCoins || 0);
  });
  return eligible[0];
}

function loadCatalogData(catalogFile = CATALOG_FILE) {
  try {
    if (!fs.existsSync(catalogFile)) return { items: [], runes: [], cards: [], mats: [] };
    const raw = JSON.parse(fs.readFileSync(catalogFile, 'utf8'));
    const items = Object.values(raw.items || {}).map(it => ({
      id: String(it.id || ''),
      name: String(it.name || it.id || ''),
      slot: String(it.slot || ''),
      lv: Number(it.lv || 0),
      rar: String(it.rar || 'common'),
      wt: String(it.wt || ''),
      el: String(it.el || ''),
      stats: it.stats || {},
      atk: Number(it.atk || 0)
    })).filter(x => x.id);

    const runes = Object.values(raw.runes || {}).map(r => {
      const def = getRuneRollDef(r.k);
      return {
        k: String(r.k || ''),
        name: String(r.name || def.n || r.k || ''),
        on: String(r.on || def.on || ''),
        t: Array.isArray(r.t) ? r.t : [],
        hasRoll: Boolean(def.roll && (def.roll.bonus || def.roll.bad)),
        rollLabel: def.label || 'โบนัสหลัก',
        base: Array.isArray(def.base) ? def.base : null,
        unit: def.unit || '%'
      };
    }).filter(x => x.k);

    const cards = Object.values(raw.cards || {}).map(c => ({
      id: String(c.id || ''),
      name: String(c.name || c.id || ''),
      boss: Boolean(c.boss),
      lv: Number(c.lv || 0),
      el: String(c.el || '')
    })).filter(x => x.id);

    return { items, runes, cards };
  } catch (_) {
    return { items: [], runes: [], cards: [] };
  }
}

function createNcItemSniperService(deps = {}) {
  const {
    loadProfiles = () => [],
    evalProfilePort = async () => ({ success: false, error: 'eval_unavailable' }),
    isProfileWindowOpen = () => false,
    isProfileBusy = () => false,
    hasAccess = () => false,
    normalizeServerName = null,
    getLiveState = null,
    configFile = CONFIG_FILE,
    stateFile = STATE_FILE,
    catalogFile = CATALOG_FILE,
    // Optional dependency overrides for unit tests
    queryMarketListingsFn = null,
    inspectBuyersFn = null,
    executeBuyFn = null
  } = deps;

  let config = loadConfig(configFile);
  let state = loadPersistedState(stateFile);
  let catalogCache = null;

  let loopTimer = null;
  let scanRunning = false;
  let rateLimitUntil = 0;
  let serverRoundRobinIdx = 0;

  const inFlightListingIds = new Set();
  const recentAttemptCooldown = new Map(); // listingId -> ts
  const busyBuyerProfileIds = new Set();

  function getCatalog() {
    if (!catalogCache) {
      const cat = loadCatalogData(catalogFile);
      catalogCache = {
        ...cat,
        grades: GEAR_GRADES,
        slots: GEAR_SLOTS,
        options: Object.entries(GEAR_OPT_META).map(([k, v]) => ({ k, ...v })),
        taints: Object.entries(TAINT_META).map(([k, v]) => ({ k, ...v })),
        baseStats: Object.entries(BASE_STAT_LABELS).map(([stat, label]) => ({ stat, label })),
        runeRollRange: RUNE_ROLL_RANGE,
        runeGoldMinPct: 5
      };
    }
    return catalogCache;
  }

  function getOnlineProfiles() {
    const profiles = loadProfiles() || [];
    const out = [];
    for (const p of profiles) {
      if (!p || !p.id || !p.debugPort) continue;
      if (!isProfileWindowOpen(p.id)) continue;
      if (isProfileBusy(p.id)) continue;
      const live = typeof getLiveState === 'function' ? getLiveState(p) : null;
      const serverRaw = live?.server || p.server || '';
      out.push({
        profile: p,
        id: String(p.id),
        name: String(live?.charName || p.charName || p.name || p.id),
        debugPort: Number(p.debugPort),
        serverRaw,
        serverKey: normalizeServerKey(serverRaw, normalizeServerName),
        coins: Number(live?.coins ?? live?.gold ?? p.coins ?? 0),
        mapId: String(live?.mapId || ''),
        isBotRunning: Boolean(live?.isBotRunning)
      });
    }
    return out;
  }

  async function queryMarketForRule(scannerProfile, rule, sortMode, page) {
    if (typeof queryMarketListingsFn === 'function') {
      return await queryMarketListingsFn(scannerProfile, rule, sortMode, page);
    }
    const maxP = Math.min(Number(rule.maxPrice) || 2000000000, Number(config.maxSpendPerListing) || 2000000000);
    const find = {
      sort: sortMode === 'new' ? 'new' : 'price',
      page: Math.max(0, Number(page) || 0),
      p1: maxP
    };
    if (rule.category === 'rune') {
      find.k = 'rune';
      if (rule.runeKind && Array.isArray(rule.runeTiers) && rule.runeTiers.length > 0) {
        find.ids = rule.runeTiers.map(t => `bl_rune_${rule.runeKind}_${t}`);
      } else if (rule.itemId) {
        find.ids = [rule.itemId];
      }
    } else if (rule.category === 'item') {
      find.k = 'item';
      if (rule.itemId) find.ids = [rule.itemId];
      else if (rule.slot) find.slot = rule.slot;
      if (rule.minGrade === 5) find.g = 5;
      if (rule.minRefine > 0) find.ref = rule.minRefine;
      if (Array.isArray(rule.optionRules) && rule.optionRules.length === 1 && rule.optionRules[0].k) {
        find.opt = rule.optionRules[0].k;
      }
      if (rule.taint) find.taint = rule.taint;
    } else if (rule.category === 'pet') {
      find.mg = 'pet';
      if (rule.itemId) find.ids = [rule.itemId];
    } else if (rule.category === 'look') {
      find.mg = 'look';
      if (rule.itemId) find.ids = [rule.itemId];
    } else {
      find.k = rule.category;
      if (rule.itemId) find.ids = [rule.itemId];
    }

    const needNameResolveIds = !find.ids && rule.itemQuery;
    const script = `(async () => {
      try {
        const NC = window.NC;
        const W = NC?.OnlineWorld;
        if (!NC || !W || !W.ready || !Array.isArray(W.eventHooks)) {
          return { ok: false, error: 'offline' };
        }
        const findObj = ${JSON.stringify(find)};
        if (${needNameResolveIds ? 'true' : 'false'}) {
          const q = ${JSON.stringify(String(rule.itemQuery || '').trim().toLowerCase())};
          const out = new Set();
          const hit = (n, id) => String(n || '').toLowerCase().includes(q) || String(id || '').toLowerCase().includes(q);
          for (const [id, m] of Object.entries(NC.MATERIALS || {})) if (m && hit(m.name, id)) out.add(id);
          for (const [id, it] of Object.entries(NC.ITEMS || {})) if (it && hit(it.name, id)) out.add(id);
          for (const pt of (NC.POT?.LIST || [])) if (pt && hit(pt.name, pt.id)) out.add(pt.id);
          for (const [id, d] of Object.entries(NC.PETS || {})) if (d && hit(d.name, id)) out.add(id);
          const ids = [];
          let sz = 0;
          for (const id of out) { sz += id.length + 3; if (sz > 2800) break; ids.push(id); }
          if (ids.length > 0) findObj.ids = ids;
        }

        const cmd = { action: 'cmarket', kind: 'find', find: findObj };
        const res = await new Promise((resolve) => {
          let done = false;
          let targetSeq = null;
          const finish = (val) => {
            if (done) return;
            done = true;
            const idx = W.eventHooks.indexOf(hook);
            if (idx >= 0) W.eventHooks.splice(idx, 1);
            clearTimeout(timer);
            resolve(val);
          };
          const hook = (ev) => {
            if (!ev) return;
            if (ev.type === 'error' && W.refusalOf && W.refusalOf(cmd, ev)) {
              finish({ ok: false, error: String(ev.message || 'error'), refused: true });
              return;
            }
            if (ev.type === 'cmarket' && ev.kind === 'find') {
              if (targetSeq && ev.seq && ev.seq !== targetSeq) return;
              const l = ev.listings || {};
              finish({ ok: true, total: Number(l.total || 0), list: Array.isArray(l.list) ? l.list : [] });
            }
          };
          const timer = setTimeout(() => finish({ ok: false, error: 'timeout' }), 5500);
          W.eventHooks.push(hook);
          W.send(cmd);
          try { if (typeof W.commandSeq === 'function') targetSeq = W.commandSeq(cmd); } catch (_) {}
        });
        if (!res.ok) return res;

        const CM = NC.CMarket || {};
        const GR = (NC.Grade && NC.Grade.GRADES) || [];
        const TR = (NC.BL && NC.BL.TRAITS) || {};
        const BL = NC.BL || {};
        const RP = NC.RunePouch || {};
        const IR = NC.ItemRoll || null;
        const durCfg = (NC.OnlineS2?.view?.economy?.durability) || (NC.DUR?.rule) || null;
        const durMax = (durCfg && durCfg.max > 0) ? durCfg.max : 0;

        const items = (res.list || []).map((l) => {
          if (!l || !l.id) return null;
          const k = String(l.k || 'mat');
          const id = String(l.itemId || '');
          const it = (NC.ITEMS && NC.ITEMS[id]) || null;
          const mat = (NC.MATERIALS && NC.MATERIALS[id]) || null;
          const pet = (NC.PETS && NC.PETS[id]) || null;
          const pot = (NC.POT && NC.POT.DEF && NC.POT.DEF[id]) || null;
          const br = typeof CM.buyRule === 'function' ? CM.buyRule(l) : { ok: !l.mine, maxN: l.n || 1, why: '' };

          let name = id;
          if (pet && pet.name) name = pet.name;
          else if (mat && mat.name) name = mat.name;
          else if (pot && pot.name) name = pot.name;
          else if (it && it.name) name = it.name;

          let runeObj = null;
          if (k === 'rune' || l.rune) {
            const r = l.rune || {};
            const mId = /^bl_rune_([a-z0-9_]+)_([123])$/i.exec(id);
            const rKind = String(r.kind || (mId ? mId[1] : '') || '').toLowerCase();
            const rTier = Number(r.tier || (mId ? mId[2] : 1) || 1);
            const qb = Number(r.qb || 0);
            const qd = Number(r.qd || 0);
            const gKey = (typeof BL.rollGrade === 'function')
              ? BL.rollGrade(rKind, qb, qd)
              : (qb >= 0.04999 ? 'gold' : qb >= 0 ? 'plain' : 'grey');
            const words = (RP && typeof RP.rollWords === 'function') ? RP.rollWords(rKind, rTier, qb, qd) : '';
            runeObj = { kind: rKind, tier: rTier, qb, qd, grade: gKey, words };
          }

          let copyObj = null;
          if (l.copy && typeof l.copy === 'object') {
            const cp = l.copy;
            const gIdx = (NC.Grade && typeof NC.Grade.of === 'function') ? NC.Grade.of(cp) : (typeof cp.g === 'number' ? cp.g : -1);
            const gName = (gIdx >= 0 && GR[gIdx]) ? GR[gIdx].name : '';
            const rows = Array.isArray(cp.rows) ? cp.rows.map((rw) => ({
              k: String(rw.k || ''),
              sub: String(rw.sub || ''),
              v: Number(rw.v || 0),
              val: (typeof NC.optRowValue === 'function') ? Number(NC.optRowValue(rw)) : Number(rw.v || 0),
              tier: Number(rw.tier || 0),
              text: (typeof NC.rowText === 'function') ? NC.rowText(rw) : ''
            })) : [];
            const durLeft = (durMax && it && !/^acc/.test(it.slot || ''))
              ? Math.max(0, Math.round(((durMax - (cp.wr || 0)) / durMax) * 100))
              : null;
            const rolledStats = (it && IR && typeof IR.stats === 'function') ? IR.stats(it, cp) : (it?.stats || null);
            const rolledDmg = (it && IR && typeof IR.dmg === 'function') ? IR.dmg(it, cp) : (it?.dmg || null);
            const luckWord = (it && IR && typeof IR.luckWord === 'function') ? IR.luckWord(it, cp) : '';
            const taintKey = String(cp.taint || '');
            copyObj = {
              g: gIdx,
              gradeName: gName,
              ref: Number(cp.ref || 0),
              sh: Boolean(cp.sh),
              taint: taintKey,
              taintName: taintKey && TR[taintKey] ? TR[taintKey].name : taintKey,
              durLeft,
              rows,
              rolledStats,
              rolledDmg,
              luckWord,
              rollText: (it && IR && typeof IR.text === 'function') ? IR.text(it, cp) : ''
            };
          }

          const isPet = Boolean(pet || /^pc_/i.test(id) || (l.copy && l.copy.pt));
          const isLook = Boolean((it && it.rarity === 'fashion') || /^fc_|^sc_/i.test(id) || (l.copy && l.copy.lc && !l.copy.pt));

          return {
            id: String(l.id),
            k,
            itemId: id,
            name,
            slot: String(it?.slot || ''),
            lv: Number(it?.lvReq || 0),
            price: Number(l.price || 0),
            n: Number(l.n || 1),
            sc: Number(l.sc || 0),
            seller: String(l.seller || ''),
            mine: Boolean(l.mine),
            expires: Number(l.expires || 0),
            buyOk: Boolean(br && br.ok),
            maxBuyN: Number(br?.maxN ?? l.n ?? 1),
            buyWhy: String(br?.why || ''),
            isPet,
            isLook,
            rune: runeObj,
            copy: copyObj
          };
        }).filter(Boolean);

        return { ok: true, total: res.total, list: items };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`;

    const evalRes = await evalProfilePort(scannerProfile.debugPort, script, 8500);
    if (!evalRes || !evalRes.success || !evalRes.result) {
      return { ok: false, error: evalRes?.error || 'eval_failed' };
    }
    return evalRes.result;
  }

  async function inspectBuyerProfile(profInfo) {
    const res = await evalProfilePort(profInfo.debugPort, `(() => {
      try {
        const NC = window.NC;
        const g = NC?.game;
        const p = g?.player;
        const W = NC?.OnlineWorld;
        if (!NC || !g || !p || !W || !W.ready) return { ok: false, error: 'offline' };
        const Sh = NC.Shop || {};
        const coco = Sh.npc || { x: 1604, y: 2562 };
        const talk = Number(Sh.talk) || 95;
        const distCoco = Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y);
        const nearCoco = Boolean(g.mapId === 'camp' && (p.dead | 0) <= 0 && distCoco <= (talk + 25));
        const freeCoins = (typeof NC.Bound?.free === 'function') ? (NC.Bound.free(p, 'gold') | 0) : (p.coins | 0);
        const boundCoins = (typeof NC.Bound?.part === 'function') ? (NC.Bound.part(p, 'gold') | 0) : 0;
        const marketBlocked = Boolean(NC.FreeTrade?.blocked && NC.FreeTrade.blocked('market')) || Boolean(NC.FreeTrade?.marketLock && NC.FreeTrade.marketLock());
        return {
          ok: true,
          profileId: ${JSON.stringify(profInfo.id)},
          name: String(p.name || ${JSON.stringify(profInfo.name)}),
          mapId: String(g.mapId || ''),
          nearCoco,
          distCoco: Math.round(distCoco),
          freeCoins,
          boundCoins,
          dead: (p.dead | 0) > 0 || Boolean(W?.snap?.self?.dead > 0),
          marketBlocked,
          bagFull: false,
          isBotRunning: Boolean(window.__isBotRunning)
        };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 4500);
    return (res && res.success && res.result) ? res.result : { ok: false, profileId: profInfo.id, error: 'probe_failed' };
  }

  async function findBestBuyer(serverKey, neededCoins) {
    const online = getOnlineProfiles().filter(p => {
      if (busyBuyerProfileIds.has(p.id)) return false;
      if (config.buyerProfileIds.length > 0 && !config.buyerProfileIds.includes(p.id)) return false;
      if (serverKey && p.serverKey && p.serverKey !== serverKey) return false;
      return true;
    });
    if (online.length === 0) return null;

    let inspected;
    if (typeof inspectBuyersFn === 'function') {
      inspected = await inspectBuyersFn(online, serverKey, neededCoins);
    } else {
      inspected = await Promise.all(online.map(p => inspectBuyerProfile(p)));
    }
    const chosen = selectBestBuyerCandidate(inspected, neededCoins, config.minReserveCoins);
    if (!chosen) return null;
    const refProf = online.find(o => o.id === chosen.profileId) || online[0];
    return { ...chosen, debugPort: refProf.debugPort };
  }

  async function executeBuyOnProfile(buyer, listing, count = 1) {
    if (typeof executeBuyFn === 'function') {
      return await executeBuyFn(buyer, listing, count);
    }
    const needWalk = !buyer.nearCoco;
    if (needWalk) {
      const walkRes = await evalProfilePort(buyer.debugPort, `(async () => {
        try {
          const NC = window.NC;
          const game = NC?.game;
          const p = game?.player;
          const W = NC?.OnlineWorld;
          if (!NC || !game || !p || !W || !W.ready) return { ok: false, error: 'offline' };

          if (window.__ncSniperSavedBotRunning === undefined) {
            window.__ncSniperSavedBotRunning = Boolean(window.__isBotRunning);
          }
          window.__ncSniperMarketBusy = true;
          try {
            if (NC.QuestAuto?.on) NC.QuestAuto.stop?.('ตลาดกลาง');
            if (NC.Auto?.on) {
              if (typeof NC.Auto.stop === 'function') NC.Auto.stop(game, 'ตลาดกลาง');
              else NC.Auto.toggle?.(game);
            }
            if (NC.Travel?.on) NC.Travel.stop?.('');
          } catch (_) {}
          if (window.__isBotRunning) {
            try { window.stopMasterBot?.(); } catch (_) {}
          }

          try {
            if (NC.FreeTrade?.ack && !NC.FreeTrade.acked?.()) {
              const k = NC.FreeTrade.ACK_KEY || 'nightcamp.ftack.v1';
              const raw = JSON.parse(localStorage.getItem(k) || '{}');
              raw[String(p.id || p.name || '-')] = Date.now();
              localStorage.setItem(k, JSON.stringify(raw));
            }
          } catch (_) {}

          const coco = NC.Shop?.npc || { x: 1604, y: 2562 };
          const talkR = Math.min(115, Math.max(60, Number(NC.Shop?.talk) || 95));
          const angle = (Math.random() * Math.PI * 1.4) - Math.PI * 0.7;
          const dist = 30 + Math.random() * 35;
          const tx = Math.round(coco.x + Math.cos(angle) * dist);
          const ty = Math.round(coco.y + Math.sin(angle) * dist);

          if (game.mapId !== 'camp') {
            const dl = Date.now() + 25000;
            let warpSentAt = 0;
            let warpAttempts = 0;
            while (game.mapId !== 'camp' && Date.now() < dl) {
              if (p.dead > 0 || Boolean(W?.snap?.self?.dead > 0)) {
                try { W.send({ action: 'revive' }); } catch (_) {}
                await new Promise(r => setTimeout(r, 1400));
                continue;
              }
              if (warpAttempts < 3 && Date.now() - warpSentAt > 2000 && typeof NC.Econ?.warp === 'function') {
                warpSentAt = Date.now();
                warpAttempts++;
                try { NC.Econ.warp(game, 'camp', { auto: true }); } catch (_) {}
              } else if (warpAttempts >= 3 && (!NC.Travel?.on || NC.Travel?.target?.map !== 'camp')) {
                try { NC.Travel?.go?.(game, { map: 'camp', x: tx, y: ty, r: 40, name: 'ลุงโกโก้' }); } catch (_) {}
              }
              await new Promise(r => setTimeout(r, 350));
            }
            try { NC.Travel?.stop?.(''); } catch (_) {}
          }

          if (game.mapId !== 'camp') return { ok: false, error: 'วาร์ปกลับค่ายไม่สำเร็จ' };

          const curDist = Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y);
          if (curDist > talkR) {
            const walkDl = Date.now() + 14000;
            try { NC.Travel?.go?.(game, { map: 'camp', x: tx, y: ty, r: 35, name: 'ลุงโกโก้' }); } catch (_) {}
            while (Date.now() < walkDl) {
              await new Promise(r => setTimeout(r, 220));
              if (Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y) <= Math.max(55, talkR - 10)) break;
            }
            try { NC.Travel?.stop?.(''); NC.Travel?.cancel?.(game); } catch (_) {}
          }

          const finalDist = Math.hypot((p.x || 0) - coco.x, (p.y || 0) - coco.y);
          if (finalDist > talkR + 35) return { ok: false, error: 'เดินเข้าใกล้ลุงโกโก้ไม่สำเร็จ' };
          return { ok: true };
        } catch (e) {
          return { ok: false, error: String(e?.message || e) };
        }
      })()`, 32000);

      if (!walkRes || !walkRes.success || !walkRes.result?.ok) {
        await restoreBuyerControl(buyer);
        return { ok: false, error: walkRes?.result?.error || walkRes?.error || 'walk_failed' };
      }
    }

    const buyRes = await evalProfilePort(buyer.debugPort, `(async () => {
      try {
        const NC = window.NC;
        const p = NC?.game?.player;
        const W = NC?.OnlineWorld;
        if (!NC || !p || !W || !W.ready || !Array.isArray(W.eventHooks)) return { ok: false, error: 'offline' };
        const beforeGold = (typeof NC.Bound?.free === 'function') ? (NC.Bound.free(p, 'gold') | 0) : (p.coins | 0);
        const cmd = { action: 'cmarket', kind: 'buy', listingId: ${JSON.stringify(listing.id)}, count: ${Math.max(1, Math.floor(count))} };

        const evRes = await new Promise((resolve) => {
          let done = false;
          let targetSeq = null;
          const finish = (val) => {
            if (done) return;
            done = true;
            const idx = W.eventHooks.indexOf(hook);
            if (idx >= 0) W.eventHooks.splice(idx, 1);
            clearTimeout(timer);
            resolve(val);
          };
          const hook = (ev) => {
            if (!ev) return;
            if (ev.type === 'error' && W.refusalOf && W.refusalOf(cmd, ev)) {
              const m = String(ev.message || 'error');
              finish({ ok: false, error: m, soldOut: /ขายหมดหรือปิดไปแล้ว/.test(m) });
              return;
            }
            if (ev.type === 'cmarket' && ev.kind === 'buy') {
              if (targetSeq && ev.seq && ev.seq !== targetSeq) return;
              finish({ ok: true });
            }
          };
          const timer = setTimeout(() => finish({ ok: false, timeout: true, error: 'buy_timeout' }), 5000);
          W.eventHooks.push(hook);
          W.send(cmd);
          try { if (typeof W.commandSeq === 'function') targetSeq = W.commandSeq(cmd); } catch (_) {}
        });

        const afterGold = (typeof NC.Bound?.free === 'function') ? (NC.Bound.free(p, 'gold') | 0) : (p.coins | 0);
        if (!evRes.ok && evRes.timeout && afterGold < beforeGold) {
          return { ok: true, spent: beforeGold - afterGold, afterGold };
        }
        return { ...evRes, afterGold };
      } catch (e) {
        return { ok: false, error: String(e?.message || e) };
      }
    })()`, 8500);

    if (needWalk) {
      await restoreBuyerControl(buyer);
    }

    if (!buyRes || !buyRes.success || !buyRes.result) {
      return { ok: false, error: buyRes?.error || 'eval_buy_failed' };
    }
    return buyRes.result;
  }

  async function restoreBuyerControl(buyer) {
    if (typeof executeBuyFn === 'function') return;
    await evalProfilePort(buyer.debugPort, `(() => {
      try {
        window.__ncSniperMarketBusy = false;
        const shouldResume = Boolean(window.__ncSniperSavedBotRunning);
        window.__ncSniperSavedBotRunning = undefined;
        if (shouldResume && !window.__isBotRunning && typeof window.startMasterBot === 'function') {
          window.startMasterBot('resume');
        }
        return { ok: true };
      } catch (_) { return { ok: false }; }
    })()`, 4500).catch(() => {});
  }

  function recordMatchEntry(rule, listing, evalResult, serverKey, status, note = '') {
    const entry = {
      id: `${listing.id}_${Date.now().toString(36)}`,
      listingId: listing.id,
      ruleId: rule.id,
      ruleName: rule.name,
      category: rule.category,
      itemId: listing.itemId,
      itemName: listing.name || listing.itemId,
      price: listing.price,
      n: listing.n || 1,
      seller: listing.seller || '',
      server: serverKey || '',
      summary: evalResult.summary || '',
      rune: listing.rune || null,
      copy: listing.copy ? {
        g: listing.copy.g,
        gradeName: listing.copy.gradeName,
        ref: listing.copy.ref,
        taintName: listing.copy.taintName,
        luckWord: listing.copy.luckWord,
        rows: (listing.copy.rows || []).map(r => r.text || r.k)
      } : null,
      sc: listing.sc || 0,
      status, // 'detected' | 'bought' | 'skipped_no_funds' | 'sold_out' | 'buy_error'
      note,
      foundAt: Date.now()
    };

    const existingIdx = state.recentMatches.findIndex(m => m.listingId === listing.id && m.ruleId === rule.id);
    if (existingIdx >= 0) {
      state.recentMatches[existingIdx] = entry;
    } else {
      state.recentMatches.unshift(entry);
      state.stats.totalMatchesFound = (Number(state.stats.totalMatchesFound) || 0) + 1;
    }
    state.recentMatches = state.recentMatches.slice(0, 80);
    return entry;
  }

  async function processMatchedListing(rule, listing, evalResult, serverKey, forceBuy = false) {
    const effectiveMode = forceBuy ? 'auto_buy' : (rule.mode === 'inherit' ? config.mode : rule.mode);
    if (effectiveMode !== 'auto_buy') {
      recordMatchEntry(rule, listing, evalResult, serverKey, 'detected', 'โหมดทดสอบ/แจ้งเตือนอย่างเดียว');
      return { action: 'detected' };
    }

    if (inFlightListingIds.has(listing.id)) return { action: 'busy' };
    const lastTry = recentAttemptCooldown.get(listing.id) || 0;
    if (!forceBuy && Date.now() - lastTry < 25000) return { action: 'cooldown' };

    const remainNeed = rule.targetQty > 0 ? Math.max(1, rule.targetQty - rule.boughtQty) : (listing.n || 1);
    const singleUnit = listing.k === 'item' || listing.k === 'rune';
    const buyCount = singleUnit ? 1 : Math.max(1, Math.min(listing.n || 1, listing.maxBuyN || 1, remainNeed));
    const totalCost = buyCount * listing.price;

    if (totalCost > config.maxSpendPerListing) {
      recordMatchEntry(rule, listing, evalResult, serverKey, 'skipped_no_funds', `เกินงบสูงสุดต่อรายการ (${totalCost.toLocaleString()} z)`);
      return { action: 'skipped_budget' };
    }

    const buyer = await findBestBuyer(serverKey, totalCost);
    if (!buyer) {
      recordMatchEntry(rule, listing, evalResult, serverKey, 'skipped_no_funds', `ไม่มีจอออนไลน์ในเซิร์ฟที่เงินพอ ${totalCost.toLocaleString()} z`);
      recentAttemptCooldown.set(listing.id, Date.now());
      return { action: 'no_buyer' };
    }

    inFlightListingIds.add(listing.id);
    busyBuyerProfileIds.add(buyer.profileId);
    recentAttemptCooldown.set(listing.id, Date.now());

    try {
      const buyOut = await executeBuyOnProfile(buyer, listing, buyCount);
      if (buyOut && buyOut.ok) {
        rule.boughtQty = (Number(rule.boughtQty) || 0) + buyCount;
        rule.lastMatchAt = Date.now();
        if (rule.targetQty > 0 && rule.boughtQty >= rule.targetQty) {
          rule.enabled = false;
        }
        state.stats.totalBoughtCount = (Number(state.stats.totalBoughtCount) || 0) + buyCount;
        state.stats.totalSpentCoins = (Number(state.stats.totalSpentCoins) || 0) + totalCost;

        const modeNote = buyer.nearCoco
          ? `ซื้อโดย ${buyer.name} (ยืนร้านลุงโกโก้อยู่แล้ว)`
          : `ดึง ${buyer.name} ไปซื้อที่ลุงโกโก้แล้วกลับฟาร์มต่อ`;
        recordMatchEntry(rule, listing, evalResult, serverKey, 'bought', modeNote);

        state.history.unshift({
          id: `${listing.id}_${Date.now().toString(36)}`,
          listingId: listing.id,
          ruleId: rule.id,
          ruleName: rule.name,
          category: rule.category,
          itemId: listing.itemId,
          itemName: listing.name || listing.itemId,
          count: buyCount,
          unitPrice: listing.price,
          totalCoins: totalCost,
          seller: listing.seller || '',
          buyerProfileId: buyer.profileId,
          buyerName: buyer.name,
          wasAtCoco: Boolean(buyer.nearCoco),
          server: serverKey || '',
          summary: evalResult.summary || '',
          boughtAt: Date.now()
        });
        state.history = state.history.slice(0, 150);
        saveConfig(config, configFile);
        savePersistedState(state, stateFile);
        return { action: 'bought', buyerName: buyer.name, totalCoins: totalCost };
      }

      if (buyOut?.soldOut) {
        recordMatchEntry(rule, listing, evalResult, serverKey, 'sold_out', 'มีคนซื้อตัดหน้าหรือถูกถอนไปแล้ว');
      } else {
        recordMatchEntry(rule, listing, evalResult, serverKey, 'buy_error', buyOut?.error || 'ซื้อไม่สำเร็จ');
      }
      savePersistedState(state, stateFile);
      return { action: 'failed', error: buyOut?.error || 'buy_failed' };
    } finally {
      inFlightListingIds.delete(listing.id);
      busyBuyerProfileIds.delete(buyer.profileId);
    }
  }

  async function scanSingleRule(rule, scannerProfile, scanSort = 'new') {
    const pagesToScan = scanSort === 'new' ? 1 : Math.max(1, Math.min(6, config.maxPagesPerRule));
    let matchedInRule = [];
    for (let page = 0; page < pagesToScan; page++) {
      const qRes = await queryMarketForRule(scannerProfile, rule, scanSort, page);
      if (!qRes || !qRes.ok) {
        if (/ถี่เกินไป/.test(String(qRes?.error || ''))) {
          rateLimitUntil = Date.now() + 8000;
        }
        return { ok: false, error: qRes?.error || 'scan_failed', matches: matchedInRule };
      }
      const rows = Array.isArray(qRes.list) ? qRes.list : [];
      for (const l of rows) {
        const ev = evaluateListingAgainstRule(l, rule, config.maxSpendPerListing, normalizeServerName);
        if (ev.matched) {
          matchedInRule.push({ listing: l, evalResult: ev });
        }
      }
      if (rows.length < 20 || ((page + 1) * 20 >= Number(qRes.total || 0))) break;
      if (page + 1 < pagesToScan) {
        await new Promise(r => setTimeout(r, 380));
      }
    }

    // Cheapest match first when executing buys
    matchedInRule.sort((a, b) => (Number(a.listing.price) || 0) - (Number(b.listing.price) || 0));
    rule.lastScanAt = Date.now();
    rule.lastFoundCount = matchedInRule.length;

    let boughtCount = 0;
    for (const m of matchedInRule) {
      if (rule.targetQty > 0 && rule.boughtQty >= rule.targetQty) break;
      const buyAttempt = await processMatchedListing(rule, m.listing, m.evalResult, scannerProfile.serverKey, false);
      if (buyAttempt.action === 'bought') boughtCount++;
    }
    return { ok: true, matches: matchedInRule, boughtCount };
  }

  async function runScanCycle(specificRuleId = '') {
    if (scanRunning) return { ok: false, error: 'scan_already_running' };
    if (!hasAccess()) return { ok: false, error: 'no_access' };
    if (Date.now() < rateLimitUntil) return { ok: false, error: 'rate_limit_cooldown' };

    const activeRules = config.rules.filter(r => r.enabled && (!specificRuleId || r.id === specificRuleId));
    if (activeRules.length === 0) return { ok: true, scanned: 0, matches: 0 };

    const online = getOnlineProfiles();
    if (online.length === 0) {
      state.stats.lastScanError = 'ไม่มีจอเกมออนไลน์สำหรับสแกนตลาด';
      return { ok: false, error: 'no_online_screens' };
    }

    scanRunning = true;
    let scannedRules = 0;
    let totalMatches = 0;
    try {
      // Group online screens by serverKey so each rule scans every covered server (or its pinned server)
      const byServer = new Map();
      for (const o of online) {
        const k = o.serverKey || 'default';
        if (!byServer.has(k)) byServer.set(k, []);
        byServer.get(k).push(o);
      }

      const scanSort = (Number(state.stats.totalScans || 0) % 2 === 0) ? 'new' : 'price';
      for (const rule of activeRules) {
        const targetServer = rule.server ? normalizeServerKey(rule.server, normalizeServerName) : '';
        const serverKeys = targetServer ? (byServer.has(targetServer) ? [targetServer] : []) : Array.from(byServer.keys());
        for (const sKey of serverKeys) {
          const pool = byServer.get(sKey) || [];
          if (!pool.length) continue;
          const scanner = pool[serverRoundRobinIdx % pool.length];
          serverRoundRobinIdx++;
          state.stats.lastScanAt = Date.now();
          state.stats.lastScanRuleName = rule.name;
          state.stats.lastScanScannerName = scanner.name;

          const res = await scanSingleRule(rule, scanner, scanSort);
          scannedRules++;
          if (res.ok) {
            state.stats.lastScanError = '';
            totalMatches += res.matches.length;
          } else {
            state.stats.lastScanError = String(res.error || '');
          }
          if (Date.now() < rateLimitUntil) break;
          await new Promise(r => setTimeout(r, 320));
        }
        if (Date.now() < rateLimitUntil) break;
      }

      state.stats.totalScans = (Number(state.stats.totalScans) || 0) + 1;
      savePersistedState(state, stateFile);
      saveConfig(config, configFile);
      return { ok: true, scanned: scannedRules, matches: totalMatches };
    } finally {
      scanRunning = false;
    }
  }

  function scheduleNextTick() {
    if (loopTimer) clearTimeout(loopTimer);
    const delayMs = Math.max(3, Number(config.scanIntervalSec) || 5) * 1000;
    loopTimer = setTimeout(async () => {
      try {
        if (config.enabled && hasAccess() && config.rules.some(r => r.enabled)) {
          await runScanCycle();
        }
      } catch (_) {}
      scheduleNextTick();
    }, delayMs);
    if (typeof loopTimer.unref === 'function') loopTimer.unref();
  }

  function start() {
    if (loopTimer) return;
    scheduleNextTick();
  }

  function stop() {
    if (loopTimer) {
      clearTimeout(loopTimer);
      loopTimer = null;
    }
  }

  function getStatus() {
    return {
      config,
      recentMatches: state.recentMatches,
      history: state.history,
      stats: state.stats,
      scanRunning,
      rateLimitCooldownMs: Math.max(0, rateLimitUntil - Date.now()),
      onlineScreens: getOnlineProfiles().map(o => ({
        id: o.id,
        name: o.name,
        server: o.serverKey || o.serverRaw || '',
        coins: o.coins,
        mapId: o.mapId,
        isBotRunning: o.isBotRunning
      }))
    };
  }

  function readJsonBody(req) {
    return new Promise((resolve, reject) => {
      let body = '';
      req.on('data', chunk => {
        body += chunk;
        if (Buffer.byteLength(body, 'utf8') > 262144) req.destroy();
      });
      req.on('end', () => {
        try {
          resolve(body ? JSON.parse(body) : {});
        } catch (e) {
          reject(e);
        }
      });
      req.on('error', reject);
    });
  }

  async function handleRoute(req, res, pathname, sendJSON) {
    if (!pathname.startsWith('/api/nc-item-sniper/')) return false;

    if (!hasAccess()) {
      sendJSON({ success: false, error: 'ACCESS_DENIED', message: 'ไม่มีสิทธิ์เข้าถึงหน้า Snipe ไอเทม' }, 403);
      return true;
    }

    if (req.method === 'GET' && pathname === '/api/nc-item-sniper/state') {
      sendJSON({ success: true, ...getStatus() });
      return true;
    }

    if (req.method === 'GET' && pathname === '/api/nc-item-sniper/catalog') {
      sendJSON({ success: true, catalog: getCatalog() });
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/nc-item-sniper/config') {
      try {
        const body = await readJsonBody(req);
        const merged = Object.assign({}, config, body || {});
        if (!Array.isArray(body?.rules)) merged.rules = config.rules;
        config = saveConfig(merged, configFile);
        sendJSON({ success: true, config });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/nc-item-sniper/rules') {
      try {
        const body = await readJsonBody(req);
        const clean = sanitizeRule(body);
        const idx = config.rules.findIndex(r => r.id === clean.id);
        if (idx >= 0) {
          clean.createdAt = config.rules[idx].createdAt || clean.createdAt;
          clean.boughtQty = body.boughtQty !== undefined ? clean.boughtQty : (config.rules[idx].boughtQty || 0);
          config.rules[idx] = clean;
        } else {
          config.rules.unshift(clean);
        }
        config = saveConfig(config, configFile);
        sendJSON({ success: true, rule: clean, rules: config.rules });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
      return true;
    }

    const toggleMatch = pathname.match(/^\/api\/nc-item-sniper\/rules\/([^/]+)\/toggle$/);
    if (req.method === 'POST' && toggleMatch) {
      const ruleId = decodeURIComponent(toggleMatch[1]);
      const rule = config.rules.find(r => r.id === ruleId);
      if (!rule) {
        sendJSON({ success: false, error: 'rule_not_found' }, 404);
        return true;
      }
      try {
        const body = await readJsonBody(req);
        rule.enabled = body.enabled !== undefined ? Boolean(body.enabled) : !rule.enabled;
        rule.updatedAt = Date.now();
        config = saveConfig(config, configFile);
        sendJSON({ success: true, rule, rules: config.rules });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
      return true;
    }

    const delMatch = pathname.match(/^\/api\/nc-item-sniper\/rules\/([^/]+)$/);
    if (req.method === 'DELETE' && delMatch) {
      const ruleId = decodeURIComponent(delMatch[1]);
      config.rules = config.rules.filter(r => r.id !== ruleId);
      config = saveConfig(config, configFile);
      sendJSON({ success: true, rules: config.rules });
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/nc-item-sniper/scan-now') {
      try {
        const body = await readJsonBody(req);
        const out = await runScanCycle(String(body?.ruleId || '').trim());
        sendJSON({ success: Boolean(out.ok), result: out, ...getStatus() });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/nc-item-sniper/manual-buy') {
      try {
        const body = await readJsonBody(req);
        const listingId = String(body?.listingId || '').trim();
        const ruleId = String(body?.ruleId || '').trim();
        const m = state.recentMatches.find(x => x.listingId === listingId && (!ruleId || x.ruleId === ruleId));
        if (!m) {
          sendJSON({ success: false, error: 'match_not_found' }, 404);
          return true;
        }
        const rule = config.rules.find(r => r.id === m.ruleId) || sanitizeRule({ id: m.ruleId, category: m.category, maxPrice: m.price });
        const fakeListing = {
          id: m.listingId,
          k: m.category === 'item' ? 'item' : (m.category === 'rune' ? 'rune' : 'mat'),
          itemId: m.itemId,
          name: m.itemName,
          price: m.price,
          n: m.n || 1,
          maxBuyN: m.n || 1,
          seller: m.seller,
          buyOk: true
        };
        const out = await processMatchedListing(rule, fakeListing, { matched: true, summary: m.summary }, m.server, true);
        sendJSON({ success: out.action === 'bought', result: out, ...getStatus() });
      } catch (e) {
        sendJSON({ success: false, error: e.message }, 400);
      }
      return true;
    }

    if (req.method === 'POST' && pathname === '/api/nc-item-sniper/clear-history') {
      state.history = [];
      state.recentMatches = [];
      savePersistedState(state, stateFile);
      sendJSON({ success: true, ...getStatus() });
      return true;
    }

    sendJSON({ success: false, error: 'not_found' }, 404);
    return true;
  }

  return {
    start,
    stop,
    getStatus,
    getCatalog,
    runScanCycle,
    handleRoute
  };
}

module.exports = {
  createNcItemSniperService,
  evaluateListingAgainstRule,
  computeRuneRollInfo,
  selectBestBuyerCandidate,
  matchOptionRules,
  matchBaseStatRules,
  parseRuneItemId,
  sanitizeRule,
  sanitizeConfig,
  loadCatalogData,
  RUNE_DEFS_META,
  GEAR_OPT_META,
  GEAR_GRADES,
  GEAR_SLOTS,
  TAINT_META,
  BASE_STAT_LABELS
};
