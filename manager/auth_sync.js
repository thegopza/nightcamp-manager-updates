// manager/auth_sync.js — keep each game client's Auto-login in line with its Manager profile.
//
// - profile with ID + password: the client's Auto-login gets them (and is switched on) whenever its saved
//   ID/password differ from the profile's.
// - profile created without a password (profile.autoRegister): the Manager generates the missing ID and
//   password in candidate memory (WITHOUT saving unverified credentials to the profile beforehand).
//   Registration is performed either via Proxy or in-game sign-up form.
//   Only when registration SUCCEEDS are the ID and password committed to the profile / credentials,
//   and the client logs in normally.
// Passwords never leave the Manager except to the profile's own game client.

const crypto = require('crypto');
const http = require('http');
const { genCharName } = require('./char_name_pool');
const { normalizeServerName, buildDetectLiveServerSnippet, buildSwitchServerAndLogoutJs } = require('./server_switch_helper');

const SYNC_MS = 10 * 1000;
const rInt = (min, max) => crypto.randomInt(min, max + 1);
const pickOne = arr => arr[crypto.randomInt(0, arr.length)];
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const randLetters = n => Array.from({ length: n }, () => LETTERS[rInt(0, 25)]).join('');

const USER_NICKS = [
  'bank', 'boom', 'beam', 'boss', 'ball', 'benz', 'best', 'boat', 'book', 'boy', 'bas', 'bell', 'beer', 'big', 'bright',
  'champ', 'chok', 'chom', 'cream', 'cake', 'cop', 'captain', 'dew', 'dome', 'dream', 'don', 'dear', 'din', 'duke',
  'earth', 'ek', 'earn', 'eye', 'first', 'fluke', 'fiat', 'film', 'frame', 'folk', 'ford', 'forth', 'fah', 'fern', 'fon', 'fame', 'frank',
  'golf', 'gun', 'game', 'guy', 'got', 'gap', 'green', 'gift', 'grace', 'gus', 'hong', 'ice', 'ink', 'indie',
  'jay', 'jame', 'jeng', 'jeab', 'joker', 'job', 'jun', 'june', 'jib', 'jack', 'jane',
  'kao', 'korn', 'ken', 'krit', 'kim', 'kwan', 'kong', 'kan', 'kla', 'keng', 'keam', 'knight',
  'leo', 'luke', 'lek', 'lee', 'lotus', 'mark', 'max', 'mix', 'mike', 'mind', 'mild', 'mook', 'mew', 'mint', 'may', 'mean', 'mos', 'mick', 'mon', 'mork',
  'non', 'nut', 'nine', 'new', 'nick', 'note', 'art', 'arm', 'aom', 'aof', 'aun', 'ake', 'auto', 'atom', 'amp',
  'nam', 'nan', 'net', 'noey', 'ning', 'nook', 'neung', 'nai', 'ohm', 'off', 'oat', 'oak', 'oil', 'ong',
  'peat', 'pete', 'pond', 'phu', 'poom', 'pun', 'peam', 'palm', 'petch', 'plug', 'pop', 'pang', 'ploy', 'praew', 'plai', 'pleng', 'pear', 'por', 'ple', 'ping',
  'rew', 'ryu', 'rome', 'run', 'safe', 'save', 'sing', 'sky', 'sun', 'stamp', 'star', 'sea', 'win', 'wave', 'way', 'white', 'woody',
  'tar', 'tee', 'ton', 'top', 'toey', 'tle', 'ter', 'time', 'title', 'team', 'ten', 'tor', 'tum', 'tan', 'tawan', 'toy', 'tack',
  'view', 'vee', 'van', 'yok', 'zen', 'zee', 'zack', 'babe', 'bambam', 'baifern', 'bew', 'biew', 'bom', 'bon', 'bow', 'bum',
  'cartoon', 'cat', 'chacha', 'chef', 'chin', 'chompoo', 'cindy', 'cola', 'cookie', 'da', 'dao', 'day', 'dee', 'didi', 'dodo',
  'em', 'ern', 'eve', 'fai', 'fang', 'fay', 'feaw', 'fee', 'fong', 'fuku', 'gale', 'gam', 'geng', 'gie', 'gig', 'gin', 'ging', 'goo', 'goy', 'guitar', 'gump',
  'hana', 'heng', 'hiw', 'hom', 'hoon', 'hope', 'hug', 'im', 'in', 'ing', 'int', 'ja', 'jam', 'jan', 'jar', 'jedi', 'jen', 'jet', 'jew', 'ji', 'jin', 'jing', 'jo', 'joe', 'joy', 'ju', 'juju', 'jumbo', 'jung',
  'kae', 'kai', 'kam', 'kamo', 'kanom', 'kant', 'kapook', 'kate', 'kati', 'katie', 'kay', 'kea', 'khem', 'khun', 'ki', 'kik', 'king', 'kip', 'kit', 'kiwi', 'kluay', 'ko', 'kob', 'koi', 'kok', 'kom', 'kon', 'koo', 'koon', 'kop', 'kor', 'kot', 'kritz', 'kuk', 'kung', 'kwanjai',
  'la', 'lak', 'lala', 'lam', 'lan', 'latte', 'lawan', 'lemon', 'leng', 'lew', 'li', 'lin', 'ling', 'lion', 'lisa', 'lit', 'lita', 'liu', 'lo', 'lok', 'lom', 'long', 'look', 'love', 'lucky', 'lui', 'luk', 'lum', 'ly',
  'ma', 'mac', 'madee', 'mae', 'mai', 'mak', 'mala', 'mali', 'mama', 'man', 'mana', 'manow', 'maprang', 'mar', 'miew', 'miki', 'milk', 'mimi', 'min', 'ming', 'mini', 'mink', 'minnie', 'mirin', 'mo', 'momo', 'mona', 'money', 'moo', 'moon', 'mootoo', 'morkot', 'muay', 'mumu', 'music', 'mut', 'my'
];
const USER_STEMS = [
  'shadow', 'dark', 'night', 'storm', 'frost', 'flame', 'blaze', 'wolf', 'fox', 'raven', 'dragon', 'tiger', 'lion', 'viper', 'hawk', 'bear', 'neko', 'kitsune',
  'luna', 'nova', 'astro', 'pixel', 'cyber', 'neon', 'ghost', 'phantom', 'reaper', 'slayer', 'hunter', 'ranger', 'archer', 'sniper', 'rogue', 'mage', 'wizard', 'monk', 'paladin', 'bard',
  'kira', 'zoro', 'luffy', 'ace', 'sabo', 'sanji', 'law', 'shanks', 'naruto', 'sasuke', 'itachi', 'kakashi', 'gojo', 'toji', 'tanjiro', 'zenitsu', 'rengoku', 'goku', 'vegeta', 'asta', 'levi', 'eren', 'killua', 'rimuru', 'kirito', 'asuna', 'sinon', 'rem', 'anya', 'frieren', 'stark', 'jinwoo', 'beru',
  'kazu', 'haru', 'sora', 'riku', 'yuki', 'akira', 'kenji', 'hiro', 'ren', 'shin', 'rei', 'kai', 'zero', 'zephyr', 'ares', 'apollo', 'hades', 'zeus', 'loki', 'thor', 'odin', 'fenrir',
  'matcha', 'mocha', 'boba', 'ramen', 'sushi', 'muffin', 'waffle', 'pudding', 'honey', 'peach', 'mango', 'berry', 'melon', 'cocoa', 'vanilla', 'caramel', 'espresso', 'tofu', 'mochi', 'dango', 'takoyaki', 'tempura', 'wasabi', 'yuzu',
  'panda', 'koala', 'otter', 'bunny', 'shiba', 'corgi', 'husky', 'penguin', 'dolphin', 'falcon', 'eagle', 'phoenix', 'lynx', 'jaguar', 'cobra', 'mamba', 'gecko', 'hamster', 'capybara', 'alpaca', 'ferret', 'owl', 'crow', 'swan',
  'comet', 'galaxy', 'nebula', 'meteor', 'aurora', 'breeze', 'cloud', 'thunder', 'blizzard', 'tsunami', 'vortex', 'zenith', 'apex', 'matrix', 'cipher', 'vector', 'prism', 'pulse', 'echo', 'mirage', 'horizon', 'eclipse', 'solstice', 'cosmos', 'orbit', 'quasar',
  'cobalt', 'crimson', 'amber', 'jade', 'onyx', 'ruby', 'sapphire', 'emerald', 'quartz', 'topaz', 'opal', 'pearl', 'velvet', 'scarlet', 'indigo', 'violet', 'azure', 'coral', 'ivory', 'obsidian',
  'katana', 'shuriken', 'kunai', 'aegis', 'excalibur', 'muramasa', 'ronin', 'shogun', 'samurai', 'shinobi', 'viking', 'spartan', 'templar', 'crusader', 'berserker', 'valkyrie', 'drifter', 'nomad', 'outlaw', 'bandit', 'pirate', 'corsair', 'mariner', 'voyager'
];
const USER_PREFIXES = [
  'lil', 'mini', 'mr', 'ms', 'dr', 'iam', 'im', 'its', 'the', 'real', 'itz', 'lazy', 'sleepy', 'lucky', 'happy', 'lonely', 'silent', 'crazy', 'wild', 'sweet', 'cold', 'blue', 'red', 'black', 'white', 'gold', 'silver', 'baby', 'super', 'pro', 'mad', 'chill', 'cozy', 'tiny', 'epic', 'hyper', 'ultra', 'neo', 'el', 'sir', 'lord', 'king', 'queen', 'boss', 'young', 'old', 'dear', 'only', 'just', 'not'
];
const USER_TAGS = [
  'za', 'zaza', 'kung', 'krub', 'kub', 'ja', 'jaja', 'jung', 'th', 'bkk', 'cnx', 'vip', 'gg', 'ch', 'tv', 'xz', 'zx', 'zz', 'v2', 'jr', 'dk', 'pk', 'x', 'z', 'live', 'play', 'game', 'ro', 'mm', 'yt', 'fc', 'club', 'hub', 'zone', 'boy', 'girl', 'man', 'cat', 'dog', 'xp', 'ox', 'xo', 'ez', 'wp', 'op', 'mvp', 'pro', 'noob', 'afk', 'bot'
];

// Procedural Thai romanized first/last name syllables (thousands of natural Thai name combinations)
const THAI_SYL1 = [
  'cha', 'na', 'tha', 'pha', 'su', 'ki', 'pi', 'ji', 'wa', 'pa', 'ka', 'sa', 'ma', 'ra', 'ba', 'da', 'la', 'ta', 'wi', 'si',
  'non', 'nut', 'nat', 'pat', 'pon', 'pak', 'phat', 'phum', 'phin', 'kitt', 'krit', 'kris', 'chon', 'chan', 'chak', 'chat',
  'than', 'thit', 'thep', 'thir', 'thana', 'wara', 'wori', 'watch', 'siri', 'supha', 'suri', 'sitt', 'sura', 'nara', 'nari', 'naph',
  'api', 'ati', 'anu', 'akha', 'ari', 'ekka', 'itti', 'udom', 'ubon', 'oran', 'amorn', 'anan', 'arun', 'asaw', 'atsa',
  'buri', 'boon', 'ban', 'chay', 'inn', 'inth', 'jakk', 'jitt', 'kany', 'kasi', 'khem', 'khun', 'kong', 'korn', 'lert', 'mont',
  'nopp', 'นิร', 'panu', 'parin', 'pongs', 'prap', 'pras', 'punn', 'rach', 'ratt', 'rungs', 'sakd', 'sant', 'sarun', 'somb', 'somp', 'song', 'sukh', 'sutth', 'tana', 'teer', 'thip', 'ull', 'veer', 'visu', 'wanch', 'watt', 'weera', 'witt', 'yutt'
].filter(s => /^[a-z]+$/.test(s));
const THAI_SYL2 = [
  'korn', 'pong', 'pol', 'pat', 'pon', 'wat', 'wut', 'wit', 'wan', 'wee', 'win', 'chai', 'chat', 'chon', 'chot', 'chok', 'chan', 'chay',
  'sak', 'sin', 'sit', 'suk', 'sun', 'san', 'sap', 'det', 'dej', 'dan', 'don', 'dao', 'duean', 'fah', 'fon',
  'kiet', 'kul', 'kan', 'kamon', 'kanda', 'karn', 'kwan', 'lak', 'lert', 'luk', 'mas', 'min', 'mon', 'mont', 'mit',
  'nan', 'nat', 'non', 'nop', 'nuch', 'nภา', 'porn', 'petch', 'phum', 'phat', 'pop', 'pob', 'poj', 'pan', 'punya',
  'rat', 'rak', 'rin', 'rong', 'rot', 'ruj', 'rung', 'rit', 'seri', 'sri', 'suwan', 'tawee', 'thep', 'thong', 'thip', 'thorn', 'tiwa', 'torn', 'tuch', 'wej', 'worn', 'yศ', 'yut', 'yos'
].filter(s => /^[a-z]+$/.test(s));

// Procedural pronounceable fantasy/English/Japanese syllables
const SYL_ONSET = ['b', 'c', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'w', 'y', 'z', 'ch', 'sh', 'th', 'kr', 'tr', 'dr', 'st', 'fl', 'pl', 'bl', 'cl', 'gl', 'pr', 'br'];
const SYL_VOWEL = ['a', 'e', 'i', 'o', 'u', 'ai', 'ei', 'ou', 'ia', 'io', 'ea', 'oo', 'ee'];
const SYL_CODA = ['n', 'm', 'r', 'l', 's', 'x', 'z', 'k', 't', 'p', 'v', 'sh', 'ch', 'th', 'nd', 'nt', 'rk', 'rt', 'st', 'ld', 'ng', 'nk'];

function genProceduralThaiName() {
  return pickOne(THAI_SYL1) + pickOne(THAI_SYL2);
}

function genPronounceableWord() {
  const sylCount = rInt(2, 3);
  let out = '';
  for (let i = 0; i < sylCount; i++) {
    out += pickOne(SYL_ONSET) + pickOne(SYL_VOWEL.slice(0, 5));
    if (i === sylCount - 1 && rInt(0, 10) < 6) out += pickOne(SYL_CODA);
  }
  return out;
}

function applyLeet(s) {
  const map = { a: '4', e: '3', i: '1', o: '0', s: '5', t: '7' };
  let replaced = false;
  return s.split('').map(ch => {
    if (!replaced && map[ch] && rInt(0, 10) < 4) {
      replaced = true;
      return map[ch];
    }
    return ch;
  }).join('');
}

function genHumanNum(style) {
  const mode = style !== undefined ? style : rInt(0, 7);
  if (mode === 0) return String(rInt(2532, 2554)); // พ.ศ. เกิด (4 หลัก)
  if (mode === 1) return String(rInt(1989, 2011)); // ค.ศ. เกิด (4 หลัก)
  if (mode === 2) return String(rInt(1, 31)).padStart(2, '0') + String(rInt(1, 12)).padStart(2, '0'); // วันเดือนเกิด DDMM
  if (mode === 3) return String(rInt(10, 99)); // เลข 2 หลัก
  if (mode === 4) return String(rInt(100, 999)); // เลข 3 หลัก
  if (mode === 5) return String(rInt(1000, 9999)); // เลข 4 หลัก
  if (mode === 6) return String(rInt(1, 9)); // เลข 1 หลัก
  return pickOne(['007', '01', '02', '04', '07', '08', '09', '11', '12', '13', '14', '19', '21', '23', '24', '25', '28', '35', '39', '42', '45', '55', '555', '69', '77', '777', '88', '888', '99', '999', '123', '168', '404', '1412', '2499']);
}

const usedUserIds = new Set();

function genUserId(existingSet) {
  const sep = () => (rInt(0, 10) < 4 ? '_' : '');
  const patterns = [
    // Group A: Pure Letters (ไม่มีตัวเลขเลย — ดูเหมือนคนตั้งชื่อล้วนหรือชื่อ+นามสกุลย่อ)
    () => pickOne(USER_NICKS) + '_' + pickOne(USER_STEMS),
    () => pickOne(USER_STEMS) + '_' + pickOne(USER_NICKS),
    () => genProceduralThaiName() + (rInt(0, 1) ? '_' + randLetters(rInt(1, 2)) : randLetters(1)),
    () => genPronounceableWord() + (rInt(0, 1) ? '_' + pickOne(USER_TAGS) : pickOne(USER_NICKS)),
    () => pickOne(USER_PREFIXES) + '_' + genProceduralThaiName(),
    // Group B: ตัวเลขอยู่ตรงกลาง (Letters + Digits + Letters)
    () => pickOne(USER_NICKS) + genHumanNum(rInt(3, 6)) + pickOne(USER_TAGS),
    () => pickOne(USER_STEMS) + String(rInt(1, 99)) + pickOne(USER_NICKS),
    () => pickOne(USER_PREFIXES) + String(rInt(1, 99)) + sep() + pickOne(USER_STEMS),
    () => genProceduralThaiName().slice(0, 8) + String(rInt(10, 99)) + randLetters(rInt(1, 2)),
    // Group C: ชื่อจริงคนไทยภาษาอังกฤษ (Procedural Thai Full Name + ปีเกิด/วันเกิด/ตัวย่อนามสกุล)
    () => genProceduralThaiName() + genHumanNum(rInt(0, 4)),
    () => genProceduralThaiName() + '_' + genHumanNum(rInt(0, 3)),
    () => randLetters(2) + '_' + genProceduralThaiName() + (rInt(0, 1) ? String(rInt(10, 99)) : ''),
    // Group D: คำอ่านออกเสียงที่สร้างใหม่ (Procedural Pronounceable Word + ตัวเลข/Tag)
    () => genPronounceableWord() + genHumanNum(rInt(0, 5)),
    () => genPronounceableWord() + sep() + pickOne(USER_TAGS) + String(rInt(1, 99)),
    () => pickOne(USER_NICKS) + sep() + genPronounceableWord(),
    // Group E: ตัวย่อ + ชื่อเล่น/คำศัพท์ (Initials + Name)
    () => randLetters(2) + '_' + pickOne(USER_NICKS) + genHumanNum(rInt(0, 4)),
    () => pickOne(USER_NICKS) + '_' + randLetters(2) + genHumanNum(rInt(0, 4)),
    () => randLetters(2) + '_' + pickOne(USER_STEMS) + String(rInt(10, 999)),
    // Group F: ชื่อเล่น/คำศัพท์ + เบิ้ลตัวอักษร / Leet-speak
    () => {
      const n = pickOne(USER_NICKS);
      return n + n[n.length - 1].repeat(rInt(1, 3)) + (rInt(0, 10) < 7 ? genHumanNum(rInt(0, 4)) : '_' + pickOne(USER_TAGS));
    },
    () => applyLeet(pickOne(USER_STEMS) + sep() + pickOne(USER_NICKS)) + (rInt(0, 1) ? String(rInt(1, 99)) : ''),
    // Group G: ชื่อเล่น/คำศัพท์เกมเมอร์ + Tag / ปีเกิด / วันเกิด
    () => pickOne(USER_NICKS) + pickOne(USER_TAGS) + genHumanNum(rInt(0, 5)),
    () => pickOne(USER_NICKS) + sep() + pickOne(USER_STEMS) + genHumanNum(rInt(3, 6)),
    () => pickOne(USER_STEMS) + sep() + pickOne(USER_NICKS) + genHumanNum(rInt(3, 6)),
    () => pickOne(USER_PREFIXES) + sep() + pickOne(USER_NICKS) + genHumanNum(rInt(0, 5)),
    () => pickOne(USER_STEMS) + pickOne(USER_TAGS) + genHumanNum(rInt(0, 5))
  ];
  for (let i = 0; i < 80; i++) {
    let raw = pickOne(patterns)().toLowerCase().replace(/[^a-z0-9_]/g, '').replace(/_+/g, '_').replace(/^_|_$/g, '');
    if (raw.length > 14) raw = raw.slice(0, 14).replace(/_$/g, '');
    if (
      raw.length >= 7 &&
      raw.length <= 14 &&
      /^[a-z][a-z0-9_]{6,13}$/.test(raw) &&
      !/^pm[a-z0-9]{8}$/.test(raw) &&
      !usedUserIds.has(raw + '@outlook.com') &&
      !(existingSet && existingSet.has(raw + '@outlook.com'))
    ) {
      const email = raw + '@outlook.com';
      usedUserIds.add(email);
      return email;
    }
  }
  const fallback = (genProceduralThaiName().slice(0, 8) + String(rInt(1000, 99999))).slice(0, 14) + '@outlook.com';
  usedUserIds.add(fallback);
  return fallback;
}

function genPersonProfile() {
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : '';
  const firstName = cap(genProceduralThaiName().slice(0, 10)) || 'Kittipong';
  const lastName = cap((pickOne(THAI_SYL1) + pickOne(THAI_SYL2) + pickOne(THAI_SYL2)).slice(0, 12)) || 'Suwanrat';
  return {
    firstName,
    lastName,
    birthDay: rInt(13, 21),
    birthMonth: rInt(4, 8),
    birthYear: rInt(1994, 2002)
  };
}

// Character name generator moved to ./char_name_pool.js (massive authentic English RPG + Anime + Thai Cool/Funny/Cute/Real Nicknames pool with ~95%+ zero trailing numbers!)

function genPassword() {
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  const digits = len => Array.from({ length: len }, () => rInt(0, 9)).join('');
  const syms = ['!', '@', '#', '$'];
  const pickSym = () => pickOne(syms);
  // Use procedural Thai/pronounceable syllables + digits + symbol so Microsoft never flags English dictionary words ("Lucky", "Pear", etc.)
  const patterns = [
    () => cap(genProceduralThaiName().slice(0, 6)) + pickSym() + digits(3) + randLetters(2),
    () => cap(genPronounceableWord().slice(0, 6)) + digits(2) + pickSym() + cap(randLetters(2)) + digits(1),
    () => cap(pickOne(THAI_SYL1)) + pickOne(THAI_SYL2).slice(0, 3) + pickSym() + genHumanNum(rInt(0, 1)),
    () => cap(randLetters(3)) + digits(2) + pickSym() + pickOne(THAI_SYL2).slice(0, 4) + digits(2)
  ];
  for (let i = 0; i < 40; i++) {
    let pw = pickOne(patterns)();
    if (pw.length > 14) pw = pw.slice(0, 14);
    if (
      pw.length >= 10 &&
      pw.length <= 14 &&
      /[A-Z]/.test(pw) &&
      /[a-z]/.test(pw) &&
      /\d/.test(pw) &&
      /[!@#$]/.test(pw)
    ) {
      return pw;
    }
  }
  return 'Krx9!mQv' + digits(3) + 'z';
}

const READ_JS = `(() => {
  const c = window.__authConfig;
  if (!c || typeof window.executeAutoLogin !== 'function') return null;
  ${buildDetectLiveServerSnippet()}
  const liveServerName = detectLiveServerName();
  let rn = null;
  try {
    const rawRn = localStorage.getItem('pelican_char_renew_state_v1');
    const parsedRn = rawRn ? JSON.parse(rawRn) : null;
    const winRn = (window.__charRenewState && typeof window.__charRenewState === 'object') ? window.__charRenewState : null;
    if (parsedRn && winRn) {
      rn = (Number(winRn.updatedAt) || 0) >= (Number(parsedRn.updatedAt) || 0) ? winRn : parsedRn;
    } else {
      rn = winRn || parsedRn || null;
    }
  } catch (_) {
    rn = (window.__charRenewState && typeof window.__charRenewState === 'object') ? window.__charRenewState : null;
  }
  const charRenewPhase = String(rn?.phase || '').trim();
  const charRenewActive = Boolean(
    rn && (
      rn.active ||
      charRenewPhase === 'entering_new_char' ||
      charRenewPhase === 'post_renew_withdraw' ||
      (charRenewPhase === 'error' && rn.errorCode === 'slots_full_undeletable')
    )
  );
  const charRenewNewChar = String(rn?.newCharName || '').trim();
  const charRenewOldChar = String(rn?.oldCharName || '').trim();
  let charLock = null;
  try {
    const rawLock = localStorage.getItem('pelican_autologin_char_lock');
    if (rawLock) charLock = JSON.parse(rawLock);
  } catch (_) {}
  const charLockName = String(charLock?.charName || '').trim();
  const charLockAt = Number(charLock?.updatedAt || charLock?.ts || 0) || 0;
  const charLockCleared = Boolean(charLock && charLock.cleared && charLockAt >= (Number(c.charEditedAt) || 0));
  const isBusyForServerSwitch = Boolean(
    window.__isConsolidating ||
    window.__isPartyGearTrading ||
    window.__stealthMarketBusy ||
    window.__charRenewState?.active ||
    charRenewActive ||
    window.__gemRushState?.enabled ||
    window.__ncAccountBannedReason ||
    document.querySelector('#sq .win[data-sq="humancheck"]:not([hidden]), .hc-root:not([hidden])')
  );
  const domUser = (document.getElementById('p-auth-user')?.value || '').trim();
  const domPass = document.getElementById('p-auth-pass')?.value || '';
  const domChar = (document.getElementById('p-auth-char')?.value || '').trim();
  const domSrv = (document.getElementById('p-auth-server')?.value || '').trim();
  if (domUser && !c.username) {
    c.username = domUser;
    c.userEditedAt = c.userEditedAt || Date.now();
    c.generatedUser = false;
    c.register = false;
    try { localStorage.setItem('pelican_auth_cfg', JSON.stringify(c)); } catch (_) {}
  }
  if (domPass && !c.password) {
    c.password = domPass;
    c.userEditedAt = c.userEditedAt || Date.now();
    c.generatedUser = false;
    c.register = false;
    try { localStorage.setItem('pelican_auth_cfg', JSON.stringify(c)); } catch (_) {}
  }
  const cfgCharCleared = Number(c.charClearedAt) > 0 && Number(c.charClearedAt) >= (Number(c.charEditedAt) || 0);
  if (domChar && !c.charName && Number(c.charEditedAt) > 0 && !charRenewActive && !cfgCharCleared && !charLockCleared) {
    c.charName = domChar;
    try { localStorage.setItem('pelican_auth_cfg', JSON.stringify(c)); } catch (_) {}
  }
  if (domSrv && !c.serverName) {
    c.serverName = domSrv;
    try { localStorage.setItem('pelican_auth_cfg', JSON.stringify(c)); } catch (_) {}
  }
  const isSignedInEmail = Boolean(window.NC?.Online?.account?.kind && window.NC.Online.account.kind !== 'device');
  const inWorld = Boolean(isSignedInEmail && window.NC?.OnlineLobby?.entered === true);
  const filledSlotCount = (isSignedInEmail && Array.isArray(window.NC?.OnlineLobby?.slots?.slots))
    ? window.NC.OnlineLobby.slots.slots.filter(s => s && !s.empty).length
    : 0;
  const hasFilledSlot = Boolean(filledSlotCount > 0);
  const inGame = Boolean(inWorld || hasFilledSlot);
  const isPlaceholderChar = v => {
    const s = String(v || '').trim();
    if (!s) return true;
    const low = s.toLowerCase();
    if (low === 'traveler' || low === 'guest' || low === 'player' || low === 'unnamed' || low === 'loading' || s === 'ผู้มาเยือน' || s === 'กำลังโหลด' || s === 'ไม่ทราบ') return true;
    return /^[\\s.\\u2026\\-—–_•·?]+$/.test(s);
  };
  let charName = '';
  try {
    if (inWorld) {
      const pName = String(window.NC?.game?.player?.name || '').trim();
      const ncName = (document.querySelector('#sq .hud [data-f="name"], #cname')?.textContent || '').trim();
      const rawName = !isPlaceholderChar(pName) ? pName : (!isPlaceholderChar(ncName) ? ncName : '');
      charName = rawName;
    } else if (hasFilledSlot) {
      const slotsArr = window.NC.OnlineLobby.slots.slots;
      const activeIdx = Number(window.NC?.OnlineLobby?.slots?.active);
      const activeSlot = (Number.isInteger(activeIdx) && slotsArr[activeIdx] && !slotsArr[activeIdx].empty && !isPlaceholderChar(slotsArr[activeIdx].name))
        ? slotsArr[activeIdx]
        : null;
      const firstFilled = activeSlot || slotsArr.find(s => s && !s.empty && !isPlaceholderChar(s.name));
      if (firstFilled) charName = String(firstFilled.name).trim();
    }
  } catch (_) {}
  const activeEl = document.activeElement;
  const isEditingAuth = Boolean(
    activeEl && (
      activeEl.id === 'p-auth-user' ||
      activeEl.id === 'p-auth-pass' ||
      activeEl.id === 'p-auth-char' ||
      activeEl.id === 'p-auth-server'
    )
  );
  let inWorldVerifyAwaiting = false;
  let lobbyModalVerifyAwaiting = false;
  let inWorldVerifyOpen = false;
  let inWorldVerifyChangeLeft = Number(window.__ncVerifyStatusCache?.email?.changeLeft ?? 0);
  let changeEmailRejected = '';
  const emailVerifyEnabledInGame = Boolean(c.emailVerifySystemEnabled || window.__ncForceEmailChangeFromSmailPro);
  const serverAccountEmail = String(window.__ncAccountViewCache?.email || '').trim().toLowerCase();
  try {
    if (isSignedInEmail && window.NC?.Online?.rpc) {
      if (!window.__ncVerifyStatusFetched && !window.__ncVerifyStatusFetching) {
        window.__ncVerifyStatusFetching = true;
        window.NC.Online.rpc('nc_verify', { action: 'status' }).then(res => {
          window.__ncVerifyStatusCache = res || null;
          window.__ncVerifyStatusFetched = true;
          window.__ncVerifyStatusFetching = false;
        }).catch(() => {
          window.__ncVerifyStatusFetched = true;
          window.__ncVerifyStatusFetching = false;
        });
      }
      if (!window.__ncAccountViewFetched && !window.__ncAccountViewFetching) {
        window.__ncAccountViewFetching = true;
        window.NC.Online.rpc('nc_account', { action: 'view' }).then(res => {
          window.__ncAccountViewCache = res || null;
          window.__ncAccountViewFetched = true;
          window.__ncAccountViewFetching = false;
        }).catch(() => {
          window.__ncAccountViewFetched = true;
          window.__ncAccountViewFetching = false;
        });
      }
    }
    const vfCachedEmail = window.__ncVerifyStatusCache?.email || null;
    if (
      inWorld &&
      emailVerifyEnabledInGame &&
      !window.NC?.OnlineVerify?.state?.() &&
      vfCachedEmail &&
      !vfCachedEmail.confirmed &&
      (vfCachedEmail.dueAt > 0 || window.__ncForceEmailChangeFromSmailPro || (c.email && String(c.email).includes('@'))) &&
      (Date.now() - (window.__ncLastAutoOpenVerifyAt || 0) > 15000)
    ) {
      window.__ncLastAutoOpenVerifyAt = Date.now();
      window.__ncAutoOpenedVerifyModal = true;
      try { window.NC?.OnlineVerify?.open?.(); } catch (_) {}
    }

    const vf = window.NC?.OnlineVerify?.state?.();
    const vfSt = vf?.st || null;
    const sqVerifyEl = document.querySelector('#sq [data-sq="verify"]');
    if (vf && vfSt) {
      inWorldVerifyOpen = !vfSt.done;
      inWorldVerifyChangeLeft = Number(vfSt.changeLeft ?? vfCachedEmail?.changeLeft ?? 0);
      if (vfSt.done) {
        const doneMail = String(vfSt.email || (window.__ncForceEmailChangeFromSmailPro ? c.email : '') || serverAccountEmail || c.email || '').trim().toLowerCase();
        if (doneMail && doneMail.includes('@')) {
          try { window.NC?.Online?.noteEmail?.(doneMail); } catch (_) {}
          window.__ncAccountViewCache = Object.assign({}, window.__ncAccountViewCache || {}, { email: doneMail });
          if (window.__ncVerifyStatusCache && window.__ncVerifyStatusCache.email) {
            window.__ncVerifyStatusCache.email.confirmed = true;
          }
          if (c.username !== doneMail || c.email !== doneMail) {
            c.username = doneMail;
            c.email = doneMail;
            try { localStorage.setItem('pelican_auth_cfg', JSON.stringify(c)); } catch (_) {}
            const uInp = document.getElementById('p-auth-user');
            if (uInp) uInp.value = doneMail;
          }
        }
        window.__ncForceEmailChangeFromSmailPro = false;
        if (emailVerifyEnabledInGame || window.__ncAutoOpenedVerifyModal) {
          window.__ncAutoOpenedVerifyModal = false;
          try { window.NC?.OnlineVerify?.close?.(); } catch (_) {}
        }
      } else if (!emailVerifyEnabledInGame && inWorld) {
        inWorldVerifyOpen = false;
      } else if (emailVerifyEnabledInGame) {
        if (vfSt.bad && (vfSt.kind === 'wrong_code' || /รหัสไม่ถูกต้อง/i.test(vfSt.note || '')) && window.__lastSubmittedNightcampOtpCode) {
          window.__ncLastRejectedOtpCode = window.__lastSubmittedNightcampOtpCode;
        }
        if (vfSt.bad && vfSt.mode === 'change' && (vfSt.kind === 'not_allowed' || vfSt.kind === 'taken' || vfSt.kind === 'capped')) {
          changeEmailRejected = String(vfSt.kind);
        }
        const nowMs = Date.now();
        const explicitEmail = String(c.email || '').trim().toLowerCase();
        const wantVerifyEmail = window.__ncForceEmailChangeFromSmailPro
          ? explicitEmail
          : String(explicitEmail || (String(c.username || '').includes('@') ? c.username : '') || '').trim().toLowerCase();
        const maskedWant = (wantVerifyEmail && typeof window.NC?.OnlineVerify?.mask === 'function')
          ? window.NC.OnlineVerify.mask(wantVerifyEmail)
          : '';
        const alreadySentToWantEmail = Boolean(
          vfSt.mode === 'change' &&
          vfSt.sent &&
          String(vfSt.email || '').trim().toLowerCase() === wantVerifyEmail
        );
        const isDifferentFromCurrentEmail = Boolean(
          wantVerifyEmail &&
          wantVerifyEmail.includes('@') &&
          (
            (serverAccountEmail && wantVerifyEmail !== serverAccountEmail) ||
            (maskedWant && vfSt.masked && maskedWant.toLowerCase() !== String(vfSt.masked).toLowerCase()) ||
            (c.username && String(c.username).includes('@') && wantVerifyEmail !== String(c.username).trim().toLowerCase())
          )
        );
        const shouldChangeToProfileEmail = Boolean(
          !alreadySentToWantEmail &&
          !changeEmailRejected &&
          wantVerifyEmail &&
          wantVerifyEmail.includes('@') &&
          vfSt.changeLeft > 0 &&
          (
            vfSt.mustChange ||
            isDifferentFromCurrentEmail ||
            vfSt.mode === 'change'
          )
        );
        if (!vfSt.busy && wantVerifyEmail && (nowMs - (window.__ncLastInWorldVerifySendAt || 0) > 6500)) {
          if (shouldChangeToProfileEmail && typeof vf.changeSend === 'function') {
            window.__ncLastInWorldVerifySendAt = nowMs;
            try { vf.changeSend(wantVerifyEmail); } catch (_) {}
          } else if (!vfSt.sent && !alreadySentToWantEmail && !window.__ncForceEmailChangeFromSmailPro) {
            if (vfSt.page === 'round' && typeof vf.roundEmail === 'function') {
              window.__ncLastInWorldVerifySendAt = nowMs;
              try { vf.roundEmail(); } catch (_) {}
            } else if (vfSt.ready && !vfSt.mustChange && typeof vf.send === 'function') {
              window.__ncLastInWorldVerifySendAt = nowMs;
              try { vf.send(); } catch (_) {}
            }
          }
        }
        if ((vfSt.sent || shouldChangeToProfileEmail || alreadySentToWantEmail) && !vfSt.done) {
          inWorldVerifyAwaiting = true;
        }
      }
    } else if (sqVerifyEl && emailVerifyEnabledInGame) {
      inWorldVerifyOpen = true;
      const sendBtn = sqVerifyEl.querySelector('button[data-act="send"], button[data-act="remail"]');
      if (sendBtn && !sendBtn.disabled && !window.__ncForceEmailChangeFromSmailPro && (Date.now() - (window.__ncLastInWorldVerifySendAt || 0) > 6500)) {
        window.__ncLastInWorldVerifySendAt = Date.now();
        try { sendBtn.click(); } catch (_) {}
      }
      if (sqVerifyEl.querySelector('input.vf-in[data-f="code"]')) {
        inWorldVerifyAwaiting = true;
      }
    }
    const csVerifyModal = document.querySelector('.cs-modal.cs-verify:not([hidden])');
    if (csVerifyModal) {
      const codeInput = csVerifyModal.querySelector('.cs-v-code:not([hidden])');
      const errTxt = (csVerifyModal.querySelector('.cs-v-err')?.textContent || '').trim();
      if (errTxt && /รหัสไม่ถูกต้อง/i.test(errTxt) && window.__lastSubmittedNightcampOtpCode) {
        window.__ncLastRejectedOtpCode = window.__lastSubmittedNightcampOtpCode;
      }
      const explicitLobbyEmail = String(c.email || '').trim().toLowerCase();
      const lobbyChangeLeft = Number(vfCachedEmail?.changeLeft ?? 1);
      const isLobbyDiffEmail = Boolean(
        explicitLobbyEmail &&
        explicitLobbyEmail.includes('@') &&
        (
          (serverAccountEmail && explicitLobbyEmail !== serverAccountEmail) ||
          (c.username && String(c.username).includes('@') && explicitLobbyEmail !== String(c.username).trim().toLowerCase())
        )
      );
      if (
        emailVerifyEnabledInGame &&
        isLobbyDiffEmail &&
        lobbyChangeLeft > 0 &&
        window.NC?.Online?.rpc &&
        window.__ncLobbyChangeEmailTarget !== explicitLobbyEmail &&
        (Date.now() - (window.__ncLastLobbyChangeSendAt || 0) > 6500)
      ) {
        window.__ncLastLobbyChangeSendAt = Date.now();
        window.__ncLobbyChangeEmailTarget = explicitLobbyEmail;
        window.NC.Online.rpc('nc_verify', { action: 'change_send', email: explicitLobbyEmail }).then(() => {
          window.__ncLobbyChangeEmailSent = true;
          const addrEl = csVerifyModal.querySelector('.cs-v-addr');
          if (addrEl) addrEl.textContent = 'ส่งรหัส 6 หลักไปที่ ' + explicitLobbyEmail + ' แล้ว (เปลี่ยนอีเมล SmailPro)';
        }).catch(() => {
          window.__ncLobbyChangeEmailTarget = '';
        });
      }
      if (codeInput || window.__ncLobbyChangeEmailSent) {
        lobbyModalVerifyAwaiting = true;
      }
    }
  } catch (_) {}
  const awaitingEmailOtp = Boolean(
    window.NC?.OnlineLobby?.codeSent === true ||
    inWorldVerifyAwaiting ||
    lobbyModalVerifyAwaiting
  );
  const signupStep2CodeSent = Boolean(window.NC?.OnlineLobby?.formMode === 'signup' && window.NC?.OnlineLobby?.codeSent === true);
  const signupFormEmail = String(
    document.querySelector('body > .cs-root .cs-form .cs-user')?.value ||
    document.querySelector('#sq [data-p="door"] input[data-i="user"]')?.value ||
    ''
  ).trim().toLowerCase();
  const signupMailErr = String(
    document.querySelector('body > .cs-root .cs-form .cs-mail-err')?.textContent ||
    document.querySelector('#sq [data-p="door"] [data-f="mailerr"]')?.textContent ||
    ''
  ).trim();
  const liveOnlineAccount = isSignedInEmail
    ? String(serverAccountEmail || window.NC?.Online?.account?.name || window.NC?.Online?.account?.email || '').trim()
    : '';
  const vfStateNow = window.NC?.OnlineVerify?.state?.()?.st || null;
  let verifyDomSentEmail = '';
  try {
    const vfTextSrc = String(
      (document.querySelector('#sq [data-sq="verify"]')?.textContent || '') + ' ' +
      (document.querySelector('.cs-modal.cs-verify:not([hidden])')?.textContent || '')
    );
    const mDom = vfTextSrc.match(/(?:ส่งรหัส\s*6\s*หลักไปที่|sent\s*(?:a\s*)?6-digit\s*code\s*to)\s*([^\s<>]+@[^\s<>]+)/i);
    if (mDom && mDom[1]) verifyDomSentEmail = String(mDom[1]).trim().replace(/[.,;!?)]+$/, '');
  } catch (_) {}
  const verifySentEmail = String(
    (vfStateNow && vfStateNow.mode === 'change' && vfStateNow.email && !String(vfStateNow.email).includes('*') && !String(vfStateNow.email).includes('•'))
      ? vfStateNow.email
      : ((verifyDomSentEmail && !verifyDomSentEmail.includes('*') && !verifyDomSentEmail.includes('•')) ? verifyDomSentEmail : '')
  ).trim().toLowerCase();
  const verifyMaskedEmail = String(
    verifySentEmail ||
    verifyDomSentEmail ||
    (vfStateNow && (vfStateNow.email || vfStateNow.masked)) ||
    window.__ncVerifyStatusCache?.email?.masked ||
    ''
  ).trim();
  const verifyConfirmed = Boolean(
    (vfStateNow && (vfStateNow.confirmed || vfStateNow.done)) ||
    window.__ncVerifyStatusCache?.email?.confirmed
  );
  const verifyStatusReady = Boolean(
    (vfStateNow && vfStateNow.ready) ||
    window.__ncVerifyStatusCache?.email
  );
  if (verifyConfirmed && serverAccountEmail && serverAccountEmail.includes('@')) {
    if (c.username !== serverAccountEmail) {
      c.username = serverAccountEmail;
      c.email = serverAccountEmail;
      try { localStorage.setItem('pelican_auth_cfg', JSON.stringify(c)); } catch (_) {}
      try { window.NC?.Online?.noteEmail?.(serverAccountEmail); } catch (_) {}
      const uInp = document.getElementById('p-auth-user');
      if (uInp) uInp.value = serverAccountEmail;
    }
  }
  return {
    username: String(c.username || liveOnlineAccount || '').trim(),
    liveAccountEmail: liveOnlineAccount,
    serverAccountEmail,
    verifySentEmail,
    verifyMaskedEmail,
    verifyConfirmed,
    verifyStatusReady,
    inWorldVerifyOpen,
    inWorldVerifyChangeLeft,
    changeEmailRejected,
    forceEmailChangePending: Boolean(window.__ncForceEmailChangeFromSmailPro),
    emailVerifySystemEnabled: Boolean(c.emailVerifySystemEnabled),
    email: String(c.email || '').trim(),
    password: String(c.password || ''),
    serverName: String(c.serverName || '').trim(),
    liveServerName,
    isBusyForServerSwitch,
    charNameCfg: String(c.charName || '').trim(),
    autoResumeBot: !!c.autoResumeBot,
    enabled: !!c.enabled,
    register: !!c.register,
    registerDone: !!c.registerDone,
    registerError: c.registerError || '',
    inviteCode: String(c.inviteCode || '').trim(),
    usedInviteCode: String(c.usedInviteCode || '').trim(),
    takenEmail: String(c.takenEmail || '').trim(),
    generatedUser: !!c.generatedUser,
    outlookReady: !!c.outlookReady,
    awaitingEmailOtp,
    signupStep2CodeSent,
    signupFormEmail,
    signupMailErr,
    inWorldVerifyAwaiting,
    lobbyModalVerifyAwaiting,
    lastRejectedOtpCode: String(window.__ncLastRejectedOtpCode || ''),
    userEditedAt: Number(c.userEditedAt) || 0,
    serverEditedAt: Number(c.serverEditedAt) || 0,
    charEditedAt: Number(c.charEditedAt) || 0,
    charClearedAt: Number(c.charClearedAt) || 0,
    charRenewActive,
    charRenewPhase,
    charRenewNewChar,
    charRenewOldChar,
    charLockName,
    charLockAt,
    verifiedLoginAt: Number(c.verifiedLoginAt) || 0,
    userToggledAt: Number(c.userToggledAt) || 0,
    inGame,
    inWorld,
    filledSlotCount,
    charName,
    autoClearedStaleCharName: String(window.__ncAutoClearedStaleCharName || ''),
    isEditingAuth,
    registerQueueWaiting: Boolean(window.__pmRegisterQueueState && window.__pmRegisterQueueState.waiting),
    registerQueueDismissed: Boolean(window.__pmRegisterQueueDismissedUntil && Date.now() < window.__pmRegisterQueueDismissedUntil),
    registerQueueForceNow: Boolean(window.__pmForceRegisterNow || (window.__pmForceRegisterNowUntil && Date.now() < window.__pmForceRegisterNowUntil))
  };
})()`;

const QUEUE_OVERLAY_HELPER_JS = `
  if (window.__pmRegisterQueueOverlayVer !== 4 || typeof window.__setPmRegisterQueueOverlay !== 'function') {
    window.__pmRegisterQueueOverlayVer = 4;
    window.__setPmRegisterQueueOverlay = function(q) {
      const fmtRemain = (targetMs) => {
        const sec = Math.max(0, Math.ceil(((Number(targetMs) || 0) - Date.now()) / 1000));
        if (sec <= 0) return 'กำลังเริ่ม...';
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
      };
      const isSignedInNow = Boolean(window.NC?.Online?.account?.kind && window.NC.Online.account.kind !== 'device');
      const forceActiveNow = Boolean(window.__pmForceRegisterNow || (window.__pmForceRegisterNowUntil && Date.now() < window.__pmForceRegisterNowUntil));
      if (!q || !q.waiting || isSignedInNow || forceActiveNow || (window.__pmRegisterQueueDismissedUntil && Date.now() < window.__pmRegisterQueueDismissedUntil)) {
        window.__pmRegisterQueueState = null;
        if (window.__pmRegisterQueueTimer) {
          clearInterval(window.__pmRegisterQueueTimer);
          window.__pmRegisterQueueTimer = null;
        }
        const old = document.getElementById('pm-register-queue-overlay');
        if (old) old.remove();
        return;
      }
      window.__pmRegisterQueueState = q;
      if (window.__authConfig && window.__authConfig.register) {
        window.__authConfig.register = false;
      }
      let root = document.getElementById('pm-register-queue-overlay');
      if (!root) {
        root = document.createElement('div');
        root.id = 'pm-register-queue-overlay';
        root.style.cssText = 'position:fixed;inset:0;z-index:2147483600;background:rgba(6,10,22,0.82);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:10px;box-sizing:border-box;font-family:"IBM Plex Sans Thai","Plus Jakarta Sans",sans-serif;color:#f8fafc;user-select:none;';
        root.innerHTML = [
          '<div style="width:100%;max-width:360px;background:linear-gradient(155deg,rgba(15,23,42,0.97) 0%,rgba(30,20,45,0.97) 100%);border:1.5px solid rgba(245,158,11,0.6);border-radius:14px;padding:14px 16px;box-shadow:0 20px 50px rgba(0,0,0,0.8),0 0 28px rgba(245,158,11,0.18);text-align:center;">',
          '  <div data-rq="badge" style="display:inline-flex;align-items:center;gap:6px;background:rgba(245,158,11,0.16);border:1px solid rgba(251,191,36,0.5);color:#fde68a;border-radius:999px;padding:4px 12px;font-size:13px;font-weight:800;letter-spacing:0.2px;margin-bottom:8px;">⏳ กำลังรอคิวสมัคร</div>',
          '  <div data-rq="title" style="font-size:15px;font-weight:800;color:#fff;margin-bottom:4px;">กำลังรอคิวสมัครไอดีอัตโนมัติ</div>',
          '  <div data-rq="sub" style="font-size:11.5px;line-height:1.45;color:#cbd5e1;margin-bottom:10px;">ระบบทยอยสมัครทีละ 1–3 จอ แล้วสุ่มหน่วงเวลา 1–30 นาที เพื่อลดความเสี่ยงโดนแบนยกชุด</div>',
          '  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">',
          '    <div style="background:rgba(2,6,23,0.72);border:1px solid rgba(148,163,184,0.22);border-radius:10px;padding:8px 6px;">',
          '      <div style="font-size:10px;color:#94a3b8;margin-bottom:2px;" data-rq="pos-lbl">ลำดับคิวรอ</div>',
          '      <div data-rq="pos" style="font-size:17px;font-weight:800;color:#38bdf8;font-family:monospace;">#1</div>',
          '    </div>',
          '    <div style="background:rgba(2,6,23,0.72);border:1px solid rgba(245,158,11,0.32);border-radius:10px;padding:8px 6px;">',
          '      <div style="font-size:10px;color:#94a3b8;margin-bottom:2px;" data-rq="timer-lbl">ชุดถัดไปในอีก</div>',
          '      <div data-rq="timer" style="font-size:17px;font-weight:800;color:#fbbf24;font-family:monospace;">--:--</div>',
          '    </div>',
          '  </div>',
          '  <div style="display:flex;flex-direction:column;gap:7px;">',
          '    <button type="button" data-rq="force-now" style="width:100%;background:linear-gradient(135deg,#10b981,#059669);border:1px solid rgba(52,211,153,0.68);color:#ffffff;border-radius:9px;padding:8px 12px;font-size:13px;font-weight:800;cursor:pointer;box-shadow:0 6px 18px rgba(16,185,129,0.35);">⚡ สมัครเลย (ไม่ต้องรอคิว)</button>',
          '    <button type="button" data-rq="dismiss" style="width:100%;background:rgba(30,41,59,0.8);border:1px solid rgba(148,163,184,0.32);color:#cbd5e1;border-radius:8px;padding:5px 10px;font-size:11px;cursor:pointer;">✏️ กรอกไอดีเอง (ซ่อน 5 นาที)</button>',
          '  </div>',
          '</div>'
        ].join('');
        (document.body || document.documentElement).appendChild(root);
        const forceBtn = root.querySelector('[data-rq="force-now"]');
        if (forceBtn) {
          forceBtn.onclick = () => {
            window.__pmForceRegisterNow = true;
            window.__pmForceRegisterNowUntil = Date.now() + 20000;
            window.__pmRegisterQueueDismissedUntil = 0;
            window.__ncLastFailedAuthKey = '';
            window.__pmOutlookFlowStatusMsg = '⚡ กำลังลัดคิวสมัครไอดีให้จอนี้ทันที...';
            try {
              const stEl = document.getElementById('p-auth-status');
              if (stEl) {
                stEl.textContent = '⚡ กำลังลัดคิวสมัครไอดีให้จอนี้ทันที...';
                stEl.style.color = '#34d399';
              }
            } catch (_) {}
            window.__setPmRegisterQueueOverlay(null);
            const pid = window.__pmProfileId || (window.sessionStorage && window.sessionStorage.getItem('__pmProfileId')) || '';
            if (pid) {
              const fireReq = () => {
                try {
                  fetch('http://127.0.0.1:3891/api/profiles/' + encodeURIComponent(pid) + '/register-now', { method: 'POST', mode: 'no-cors' }).catch(() => {});
                } catch (_) {}
              };
              fireReq();
              setTimeout(fireReq, 1500);
            }
          };
        }
        const disBtn = root.querySelector('[data-rq="dismiss"]');
        if (disBtn) {
          disBtn.onclick = () => {
            window.__pmRegisterQueueDismissedUntil = Date.now() + 5 * 60 * 1000;
            window.__setPmRegisterQueueOverlay(null);
          };
        }
      }
      const updateUi = () => {
        const st = window.__pmRegisterQueueState;
        const signedInTick = Boolean(window.NC?.Online?.account?.kind && window.NC.Online.account.kind !== 'device');
        if (!st || !st.waiting || signedInTick) {
          if (signedInTick) window.__setPmRegisterQueueOverlay(null);
          return;
        }
        const badge = root.querySelector('[data-rq="badge"]');
        const title = root.querySelector('[data-rq="title"]');
        const sub = root.querySelector('[data-rq="sub"]');
        const posLbl = root.querySelector('[data-rq="pos-lbl"]');
        const posEl = root.querySelector('[data-rq="pos"]');
        const timerLbl = root.querySelector('[data-rq="timer-lbl"]');
        const timerEl = root.querySelector('[data-rq="timer"]');
        const minB = Number(st.minBatchSize) || 1;
        const maxB = Number(st.maxBatchSize) || 3;
        const minM = Number(st.minCooldownMin) || 1;
        const maxM = Number(st.maxCooldownMin) || 30;
        const batchRangeTxt = minB === maxB ? (minB + ' จอ') : (minB + '–' + maxB + ' จอ');
        const coolRangeTxt = minM === maxM ? (minM + ' นาที') : (minM + '–' + maxM + ' นาที');
        if (st.startingSoon) {
          if (badge) badge.textContent = '⚡ ถึงคิวสมัครรอบนี้แล้ว';
          if (title) title.textContent = 'กำลังเตรียมสมัครไอดีให้จอนี้...';
          if (sub) sub.textContent = 'เว้นจังหวะห่างกันเล็กน้อยภายในกลุ่ม ' + batchRangeTxt + ' เพื่อความเป็นธรรมชาติ';
          if (posLbl) posLbl.textContent = 'ลำดับในรอบนี้';
          if (posEl) posEl.textContent = (st.waveSlot || 1) + ' / ' + (st.waveTargetSize || 1);
          if (timerLbl) timerLbl.textContent = 'เริ่มสมัครในอีก';
          if (timerEl) timerEl.textContent = fmtRemain(st.readyAt || Date.now());
        } else {
          if (badge) badge.textContent = '⏳ กำลังรอคิวสมัคร';
          if (title) title.textContent = 'กำลังรอคิวสมัครไอดีอัตโนมัติ';
          if (sub) sub.textContent = 'ระบบทยอยสมัครทีละ ' + batchRangeTxt + ' แล้วสุ่มหน่วงเวลา ' + coolRangeTxt + ' เพื่อลดความเสี่ยงโดนแบนยกชุด';
          if (posLbl) posLbl.textContent = 'ลำดับคิวรอ';
          if (posEl) posEl.textContent = '#' + (st.position || 1) + (st.totalWaiting ? ' / ' + st.totalWaiting : '');
          if (timerLbl) timerLbl.textContent = 'ชุดถัดไปในอีก';
          if (timerEl) timerEl.textContent = fmtRemain(st.nextWaveAt || Date.now());
        }
      };
      updateUi();
      if (!window.__pmRegisterQueueTimer) {
        window.__pmRegisterQueueTimer = setInterval(updateUi, 1000);
      }
    };
  }
`;

const pushQueueOverlayJs = q => `(() => {
  ${QUEUE_OVERLAY_HELPER_JS}
  window.__setPmRegisterQueueOverlay(${JSON.stringify(q)});
  return { success: true };
})()`;

const normalizeAccountId = u => {
  const s = String(u || '').trim().toLowerCase();
  if (!s) return '';
  return s.includes('@') ? s : (s + '@gmail.com');
};

const isPlaceholderCharName = name => {
  const s = String(name || '').trim();
  if (!s) return true;
  const low = s.toLowerCase();
  if (
    low === 'traveler' || low === 'guest' || low === 'player' ||
    low === 'unnamed' || low === 'loading' ||
    s === 'ผู้มาเยือน' || s === 'กำลังโหลด' || s === 'ไม่ทราบ'
  ) return true;
  return /^[\s.\u2026\-—–_•·?]+$/.test(s);
};

const isSameAccountId = (a, b) => {
  const sa = String(a || '').trim().toLowerCase();
  const sb = String(b || '').trim().toLowerCase();
  if (!sa || !sb) return sa === sb;
  if (sa === sb) return true;
  if (normalizeAccountId(sa) === normalizeAccountId(sb)) return true;
  const baseA = sa.replace(/@(gmail\.com|users\.nightcamp\.invalid)$/, '');
  const baseB = sb.replace(/@(gmail\.com|users\.nightcamp\.invalid)$/, '');
  return Boolean(
    baseA && baseA === baseB &&
    (!sa.includes('@') || !sb.includes('@') || sa.endsWith('@users.nightcamp.invalid') || sb.endsWith('@users.nightcamp.invalid'))
  );
};

const pushJs = cfg => `(() => {
  ${QUEUE_OVERLAY_HELPER_JS}
  window.__setPmRegisterQueueOverlay(null);
  const c = window.__authConfig || (window.__authConfig = {});
  const patch = ${JSON.stringify(cfg)};
  const domUser = (document.getElementById('p-auth-user')?.value || '').trim();
  const domPass = document.getElementById('p-auth-pass')?.value || '';
  if (domUser && !c.username) c.username = domUser;
  if (domPass && !c.password) c.password = domPass;
  const activeEl = document.activeElement;
  const isEditingAuth = Boolean(
    activeEl && (
      activeEl.id === 'p-auth-user' ||
      activeEl.id === 'p-auth-pass' ||
      activeEl.id === 'p-auth-char'
    )
  );
  const normBase = u => String(u || '').trim().toLowerCase().replace(/@(gmail\\.com|users\\.nightcamp\\.invalid)$/, '');
  const sameUser = (a, b) => {
    const sa = String(a || '').trim().toLowerCase();
    const sb = String(b || '').trim().toLowerCase();
    if (!sa || !sb) return sa === sb;
    if (sa === sb) return true;
    const na = sa.includes('@') ? sa : (sa + '@gmail.com');
    const nb = sb.includes('@') ? sb : (sb + '@gmail.com');
    if (na === nb) return true;
    return (!sa.includes('@') || !sb.includes('@') || sa.endsWith('@users.nightcamp.invalid') || sb.endsWith('@users.nightcamp.invalid')) && normBase(sa) === normBase(sb);
  };
  if (patch.username && c.username && sameUser(patch.username, c.username) && !String(patch.username).includes('@') && String(c.username).includes('@')) {
    patch.username = c.username;
  }
  const isSignedInForPush = Boolean(window.NC?.Online?.account?.kind && window.NC.Online.account.kind !== 'device');
  const onlineSt = String(window.NC?.Online?.status || '');
  const isActivelyInGameOrQueue = Boolean(
    isSignedInForPush && (
      window.NC?.OnlineLobby?.entered === true ||
      ['online', 'reconnecting', 'connecting', 'syncing', 'checking', 'transferring', 'channel'].includes(onlineSt)
    )
  );
  let pendingLogoutPromise = null;
  const isDiffUser = Boolean(patch.username && c.username && !sameUser(patch.username, c.username));
  if (patch.forceResetAuth || (isDiffUser && !isActivelyInGameOrQueue)) {
    const forceLogout = Boolean(patch.forceResetAuth);
    delete patch.forceResetAuth;
    c.userEditedAt = 0;
    c.verifiedLoginAt = 0;
    c.verifiedLoginOrigin = '';
    c.registerError = '';
    c.registerDone = false;
    window.__ncSignupGuestSessionToken = '';
    try { if (window.sessionStorage) window.sessionStorage.removeItem('aetheria.session'); } catch (_) {}
    if ((forceLogout || !isActivelyInGameOrQueue) && window.NC && window.NC.Online && window.NC.Online.account && window.NC.Online.account.kind !== 'device' && typeof window.NC.Online.logout === 'function') {
      try { pendingLogoutPromise = Promise.resolve(window.NC.Online.logout()).catch(() => {}); } catch (_) {}
    }
  } else {
    delete patch.forceResetAuth;
  }
  const hasManualUserCreds = Boolean(
    c.username && c.password && !c.generatedUser && !c.register &&
    (Number(c.userEditedAt) > 0 || Number(c.verifiedLoginAt) > 0)
  );
  if ((patch.register || patch.generatedUser) && (hasManualUserCreds || isEditingAuth)) {
    return {
      success: false,
      abortedByUserCreds: true,
      username: String(c.username || '').trim(),
      password: String(c.password || '')
    };
  }
  if (patch.preserveUserToggle && (c.userToggledAt || c.enabled === false || c.userDisabledAutoLogin)) {
    delete patch.enabled;
  }
  delete patch.preserveUserToggle;
  if (patch.enabled === true) {
    window.__ncAllowEnableAutoLogin = true;
    window.__ncUserDisabledAutoLogin = false;
  } else if (patch.enabled === false) {
    window.__ncUserDisabledAutoLogin = true;
  }
  let charLockPayload = null;
  try {
    if (patch.clearAutoClearedStaleCharName) {
      delete patch.clearAutoClearedStaleCharName;
      window.__ncAutoClearedStaleCharName = '';
    }
    if (typeof patch.suggestedCharName === 'string') {
      c.suggestedCharName = patch.suggestedCharName.trim();
      delete patch.suggestedCharName;
    }
    if (typeof patch.email === 'string') {
      c.email = patch.email.trim().toLowerCase();
      delete patch.email;
    }
    if (typeof patch.inviteCode === 'string') {
      const nextInv = patch.inviteCode.trim().toUpperCase();
      const invChanged = String(c.inviteCode || '').trim().toUpperCase() !== nextInv;
      c.inviteCode = nextInv;
      delete patch.inviteCode;
      if (invChanged) {
        window.__ncLastFailedAuthKey = '';
        if (c.registerError && String(c.registerError).startsWith('INVITE_CODE_INVALID:')) {
          c.registerError = '';
        }
      }
      if (window.NC?.OnlineLobby?.formMode === 'signup' && !window.NC?.OnlineLobby?.codeSent) {
        const sqInv = document.querySelector('#sq [data-p="door"] input[data-i="invite"]');
        const csInv = document.querySelector('body > .cs-root .cs-form .cs-invite');
        if (nextInv) {
          if (csInv && csInv.readOnly && csInv.value.trim().toUpperCase() !== nextInv) {
            csInv.readOnly = false;
            csInv.classList.remove('cs-locked');
            try { localStorage.removeItem('nc_invite_link'); } catch (_) {}
          }
          if (sqInv && sqInv.readOnly && sqInv.value.trim().toUpperCase() !== nextInv) {
            sqInv.readOnly = false;
            sqInv.classList.remove('locked');
          }
          if (sqInv && sqInv.value !== nextInv) {
            sqInv.value = nextInv;
            sqInv.dispatchEvent(new Event('input', { bubbles: true }));
          }
          if (csInv && csInv.value !== nextInv) {
            csInv.value = nextInv;
            csInv.dispatchEvent(new Event('input', { bubbles: true }));
          }
        } else {
          if (sqInv && sqInv.value) {
            sqInv.value = '';
            sqInv.dispatchEvent(new Event('input', { bubbles: true }));
          }
          if (csInv && csInv.value) {
            csInv.value = '';
            csInv.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
      }
    }
    if (typeof patch.forceEmailChangeFromSmailPro === 'boolean') {
      window.__ncForceEmailChangeFromSmailPro = patch.forceEmailChangeFromSmailPro;
      if (patch.forceEmailChangeFromSmailPro) {
        window.__ncVerifyStatusFetched = false;
        window.__ncAccountViewFetched = false;
        window.__ncLastInWorldVerifySendAt = 0;
      }
      delete patch.forceEmailChangeFromSmailPro;
    }
    if (patch.emailVerifySystemEnabled === false && !window.__ncForceEmailChangeFromSmailPro) {
      if (window.__ncAutoOpenedVerifyModal) {
        window.__ncAutoOpenedVerifyModal = false;
        try { window.NC?.OnlineVerify?.close?.(); } catch (_) {}
      }
    }
    if (patch.triggerEmailChangeNow) {
      delete patch.triggerEmailChangeNow;
      window.__ncLastInWorldVerifySendAt = 0;
      window.__ncLobbyChangeEmailTarget = '';
      if (c.email && c.email.includes('@')) {
        setTimeout(() => {
          try {
            if (window.NC?.OnlineLobby?.entered && !window.NC?.OnlineVerify?.state?.()) {
              window.__ncAutoOpenedVerifyModal = true;
              window.NC?.OnlineVerify?.open?.();
            }
            setTimeout(() => {
              try {
                const vf = window.NC?.OnlineVerify?.state?.();
                if (vf && vf.st && !vf.st.done && !vf.st.confirmed && (vf.st.changeLeft > 0 || !vf.st.ready) && typeof vf.changeSend === 'function') {
                  window.__ncLastInWorldVerifySendAt = Date.now();
                  vf.changeSend(c.email);
                }
              } catch (_) {}
            }, 350);
          } catch (_) {}
        }, 50);
      }
    }
    if (typeof patch.outlookStatusMsg === 'string') {
      window.__pmOutlookFlowStatusMsg = patch.outlookStatusMsg;
      delete patch.outlookStatusMsg;
    }
    const wantResetStep2 = Boolean(patch.resetSignupStep2);
    delete patch.resetSignupStep2;
    const pushedUserLower = String(patch.username || c.username || '').trim().toLowerCase();
    const curFormEmailLower = String(
      document.querySelector('body > .cs-root .cs-form .cs-user')?.value ||
      document.querySelector('#sq [data-p="door"] input[data-i="user"]')?.value ||
      ''
    ).trim().toLowerCase();
    const isStep2MismatchNow = Boolean(
      window.NC?.OnlineLobby?.formMode === 'signup' &&
      window.NC?.OnlineLobby?.codeSent === true &&
      (wantResetStep2 || (pushedUserLower && curFormEmailLower && curFormEmailLower !== pushedUserLower))
    );
    if (isStep2MismatchNow) {
      window.__pendingNightcampOtpCode = '';
      window.__lastSubmittedNightcampOtpCode = '';
      window.__ncLastRejectedOtpCode = '';
      window.__ncLastFailedAuthKey = '';
      try {
        const f1 = document.querySelector('body > .cs-root .cs-form .cs-err');
        const m1 = document.querySelector('body > .cs-root .cs-form .cs-mail-err');
        const f2 = document.querySelector('#sq [data-p="door"] [data-f="err"]');
        const m2 = document.querySelector('#sq [data-p="door"] [data-f="mailerr"]');
        if (f1) f1.textContent = '';
        if (m1) m1.textContent = '';
        if (f2) f2.textContent = '';
        if (m2) m2.textContent = '';
        if (typeof window.NC?.OnlineLobby?.form === 'function') {
          window.NC.OnlineLobby.form('signup');
        }
      } catch (_) {}
    }
    if (typeof patch.otpCode === 'string' && patch.otpCode) {
      const otpToSubmit = String(patch.otpCode).trim();
      delete patch.otpCode;
      window.__pendingNightcampOtpCode = otpToSubmit;
      const setNativeInputVal = (el, val) => {
        if (!el) return;
        try { el.focus(); } catch (_) {}
        const proto = window.HTMLInputElement?.prototype;
        const setter = proto && Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) setter.call(el, val);
        else el.value = val;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      };
      const onEmailVerifiedSuccess = (confirmedMail) => {
        const cleanMail = String(confirmedMail || c.email || '').trim().toLowerCase();
        if (cleanMail && cleanMail.includes('@')) {
          try { window.NC?.Online?.noteEmail?.(cleanMail); } catch (_) {}
          c.username = cleanMail;
          c.email = cleanMail;
          window.__ncAccountViewCache = Object.assign({}, window.__ncAccountViewCache || {}, { email: cleanMail });
          if (window.__ncVerifyStatusCache && window.__ncVerifyStatusCache.email) {
            window.__ncVerifyStatusCache.email.confirmed = true;
            window.__ncVerifyStatusCache.email.masked = typeof window.NC?.OnlineVerify?.mask === 'function'
              ? window.NC.OnlineVerify.mask(cleanMail)
              : cleanMail;
          }
          try { localStorage.setItem('pelican_auth_cfg', JSON.stringify(c)); } catch (_) {}
          const uInp = document.getElementById('p-auth-user');
          if (uInp) uInp.value = cleanMail;
        }
        window.__ncForceEmailChangeFromSmailPro = false;
        window.__ncAccountViewFetched = false;
        window.__ncVerifyStatusFetched = false;
      };
      const canSubmitOtpNow = (
        otpToSubmit !== window.__ncLastRejectedOtpCode &&
        (otpToSubmit !== window.__lastSubmittedNightcampOtpCode || (Date.now() - (window.__lastSubmittedNightcampOtpAt || 0) > 7500))
      );
      // Path 1: In-Game World Email Verification Window (#sq [data-sq="verify"] / window.NC.OnlineVerify)
      try {
        const sqVerifyEl = document.querySelector('#sq [data-sq="verify"]');
        const vfCodeInp = sqVerifyEl?.querySelector('input.vf-in[data-f="code"]');
        const vf = window.NC?.OnlineVerify?.state?.();
        const vfBusy = Boolean(vf && vf.st && vf.st.busy);
        if (!vfBusy && (vfCodeInp || (vf && vf.st && vf.st.sent && !vf.st.done)) && canSubmitOtpNow) {
          if (vfCodeInp) setNativeInputVal(vfCodeInp, otpToSubmit);
          window.__lastSubmittedNightcampOtpCode = otpToSubmit;
          window.__lastSubmittedNightcampOtpAt = Date.now();
          if (vf && typeof vf.check === 'function') {
            Promise.resolve(vf.check(otpToSubmit)).then(() => {
              setTimeout(() => {
                try {
                  const stAfter = window.NC?.OnlineVerify?.state?.()?.st;
                  if (stAfter?.done || stAfter?.confirmed) {
                    onEmailVerifiedSuccess(stAfter.email || c.email);
                    window.NC?.OnlineVerify?.close?.();
                  }
                } catch (_) {}
              }, 700);
            }).catch(() => {});
          } else {
            const confirmBtn = sqVerifyEl?.querySelector('button[data-act="confirm"]');
            if (confirmBtn && !confirmBtn.disabled) confirmBtn.click();
          }
        }
      } catch (_) {}
      // Path 2: Sign-In Overdue Email Verification Modal (.cs-modal.cs-verify:not([hidden]))
      try {
        const csVerifyModal = document.querySelector('.cs-modal.cs-verify:not([hidden])');
        const csVerifyCodeInp = csVerifyModal?.querySelector('.cs-v-code:not([hidden])');
        const csVerifyOkBtn = csVerifyModal?.querySelector('.cs-v-ok');
        if (window.__ncLobbyChangeEmailSent && window.__ncLobbyChangeEmailTarget && window.NC?.Online?.rpc && canSubmitOtpNow) {
          window.__lastSubmittedNightcampOtpCode = otpToSubmit;
          window.__lastSubmittedNightcampOtpAt = Date.now();
          if (csVerifyCodeInp) setNativeInputVal(csVerifyCodeInp, otpToSubmit);
          const targetMail = window.__ncLobbyChangeEmailTarget;
          window.NC.Online.rpc('nc_verify', { action: 'change_check', email: targetMail, code: otpToSubmit }).then(out => {
            if (out && out.ok) {
              window.__ncLobbyChangeEmailSent = false;
              onEmailVerifiedSuccess(targetMail);
              if (csVerifyModal) csVerifyModal.hidden = true;
              const activeSlot = Number(window.NC?.OnlineLobby?.slots?.active);
              if (typeof window.NC?.OnlineLobby?.act === 'function') {
                window.NC.OnlineLobby.act(Number.isInteger(activeSlot) && activeSlot >= 0 ? activeSlot : 0);
              }
            }
          }).catch(() => {});
        } else if (csVerifyCodeInp && canSubmitOtpNow) {
          setNativeInputVal(csVerifyCodeInp, otpToSubmit);
          window.__lastSubmittedNightcampOtpCode = otpToSubmit;
          window.__lastSubmittedNightcampOtpAt = Date.now();
          if (csVerifyOkBtn && !csVerifyOkBtn.disabled) csVerifyOkBtn.click();
        }
      } catch (_) {}
      // Path 3: Sign-Up Door OTP Form (window.__submitNightcampEmailOtp / window.executeAutoLogin)
      if (typeof window.__submitNightcampEmailOtp === 'function') {
        setTimeout(() => { try { window.__submitNightcampEmailOtp(otpToSubmit); } catch (_) {} }, 50);
      }
    }
    if (typeof patch.emailVerifySystemEnabled === 'boolean') {
      window.__ncEmailVerifySystemEnabled = patch.emailVerifySystemEnabled;
    }
    if (typeof patch.registerPausedByManager === 'boolean') {
      window.__pmRegisterPausedByManager = patch.registerPausedByManager;
      delete patch.registerPausedByManager;
    }
    const shouldPushCharName = Boolean(patch.shouldPushCharName);
    delete patch.shouldPushCharName;
    const prevCharNameBeforePush = String(c.charName || '').trim();
    if (shouldPushCharName && Object.prototype.hasOwnProperty.call(patch, 'charName')) {
      const nextCharName = String(patch.charName || '').trim();
      const pushCharTs = Math.max(Number(patch.charEditedAt) || 0, Date.now());
      patch.charName = nextCharName;
      patch.charEditedAt = pushCharTs;
      patch.charClearedAt = nextCharName ? 0 : pushCharTs;
      charLockPayload = {
        charName: nextCharName,
        oldCharName: prevCharNameBeforePush,
        cleared: !nextCharName,
        updatedAt: pushCharTs
      };
    } else {
      // NEVER overwrite c.charName or zero c.charEditedAt when pushing unrelated fields (serverName, enabled, autoResumeBot)!
      delete patch.charName;
      delete patch.charEditedAt;
      delete patch.charClearedAt;
    }
    Object.assign(c, patch);
    if (patch.enabled === false) c.userDisabledAutoLogin = true;
    else if (patch.enabled === true) c.userDisabledAutoLogin = false;
  } finally {
    window.__ncAllowEnableAutoLogin = false;
  }
  c.lastManagerPushAt = Date.now();
  try {
    localStorage.setItem('pelican_auth_cfg', JSON.stringify(c));
    if (charLockPayload) {
      localStorage.setItem('pelican_autologin_char_lock', JSON.stringify(charLockPayload));
    }
    if (typeof patch.enabled === 'boolean') {
      localStorage.setItem('pelican_autologin_user_lock', JSON.stringify({ enabled: patch.enabled, ts: c.lastManagerPushAt }));
    }
  } catch (e) {}
  const set = (id, v) => { const el = document.getElementById(id); if (el && document.activeElement !== el) { if (el.type === 'checkbox') el.checked = !!v; else el.value = v; } };
  if (c.enabled !== undefined) set('p-auth-enabled', c.enabled);
  set('p-auth-user', c.username || '');
  set('p-auth-pass', c.password || '');
  if (c.serverName !== undefined) set('p-auth-server', c.serverName || '');
  if (charLockPayload) set('p-auth-char', c.charName || '');
  if (c.autoResumeBot !== undefined) set('p-auth-resume', !!c.autoResumeBot);
  if (window.__pmOutlookFlowStatusMsg) {
    try {
      const stEl = document.getElementById('p-auth-status');
      if (stEl) {
        stEl.textContent = String(window.__pmOutlookFlowStatusMsg);
        stEl.style.color = /^⚠️|❌/.test(String(window.__pmOutlookFlowStatusMsg)) ? '#fbbf24' : '#38bdf8';
      }
    } catch (_) {}
  }
  window.__ncLastFailedAuthKey = '';
  let isRenewActiveInTab = false;
  try {
    const rnRaw = localStorage.getItem('pelican_char_renew_state_v1');
    const parsedRn = rnRaw ? JSON.parse(rnRaw) : null;
    const winRn = (window.__charRenewState && typeof window.__charRenewState === 'object') ? window.__charRenewState : null;
    const rnSt = (parsedRn && winRn)
      ? ((Number(winRn.updatedAt) || 0) >= (Number(parsedRn.updatedAt) || 0) ? winRn : parsedRn)
      : (winRn || parsedRn || null);
    if (rnSt && (rnSt.active || rnSt.phase === 'entering_new_char' || rnSt.phase === 'post_renew_withdraw' || (rnSt.phase === 'error' && rnSt.errorCode === 'slots_full_undeletable'))) {
      isRenewActiveInTab = true;
    }
  } catch (_) {}
  if (!isActivelyInGameOrQueue && !isRenewActiveInTab && !window.__pmRegisterPausedByManager && c.enabled && c.username && c.password && typeof window.executeAutoLogin === 'function') {
    const forceKick = Boolean(patch.register);
    setTimeout(() => {
      Promise.resolve(pendingLogoutPromise).catch(() => {}).finally(() => {
        try { window.executeAutoLogin(forceKick).catch(() => {}); } catch (_) {}
      });
    }, 180);
  }
  return { success: true };
})()`;

function createAuthSync({
  loadProfiles,
  saveProfiles,
  evalProfilePort,
  credentials,
  proxyRegister,
  smailproService,
  inviteCodeService = null,
  isScreenProxyEnabled,
  isSignupProxyEnabled = null,
  ensureScreenProxyForRegister,
  releaseSignupProxyForProfile = null,
  isProfileOpen = null,
  onRenewCharCommitted = null,
  requireOnlineWindowForQueue = false,
  waveOptions = {}
}) {
  // passwords live in data/credentials.json (git-ignored), not in profiles.json
  const pw = p => credentials.getPassword(p.id);
  const pendingCreds = new Map(); // profileId -> { username, password, generatedUser }
  const lastIpLimitRotateAt = new Map(); // profileId -> timestamp throttling daily IP limit rotations
  const hasAnySignupProxy = () => Boolean(
    (typeof isSignupProxyEnabled === 'function' && isSignupProxyEnabled()) ||
    (typeof isScreenProxyEnabled === 'function' && isScreenProxyEnabled())
  );
  const releaseSignupProxySafe = profileId => {
    if (profileId && typeof releaseSignupProxyForProfile === 'function') {
      Promise.resolve(releaseSignupProxyForProfile(profileId)).catch(() => {});
    }
  };

  // Staggered Auto-Register Wave Queue (toggleable ON/OFF! Default OFF = register continuously with no wave delay)
  const nowFn = typeof waveOptions.now === 'function' ? waveOptions.now : () => Date.now();
  const randIntFn = typeof waveOptions.randInt === 'function' ? waveOptions.randInt : rInt;
  const waveCfg = {
    enabled: Boolean(waveOptions.enabled === true),
    serialOneByOne: Boolean(waveOptions.serialOneByOne === true),
    serialSlotTimeoutMs: Math.max(15000, Number(waveOptions.serialSlotTimeoutMs ?? 120 * 1000)),
    minBatchSize: Math.max(1, Number(waveOptions.minBatchSize ?? 1)),
    maxBatchSize: Math.max(1, Number(waveOptions.maxBatchSize ?? 3)),
    minCooldownMs: Math.max(0, Number(waveOptions.minCooldownMs ?? 1 * 60 * 1000)),
    maxCooldownMs: Math.max(0, Number(waveOptions.maxCooldownMs ?? 30 * 60 * 1000)),
    admissionWindowMs: Math.max(0, Number(waveOptions.admissionWindowMs ?? 90 * 1000)),
    intraWaveStaggerMinMs: Math.max(0, Number(waveOptions.intraWaveStaggerMinMs ?? waveOptions.minStaggerMs ?? 3000)),
    intraWaveStaggerMaxMs: Math.max(0, Number(waveOptions.intraWaveStaggerMaxMs ?? waveOptions.maxStaggerMs ?? 10000)),
    slotMaxActiveMs: Math.max(1000, Number(waveOptions.slotMaxActiveMs ?? 4 * 60 * 1000))
  };
  if (waveCfg.maxBatchSize < waveCfg.minBatchSize) waveCfg.maxBatchSize = waveCfg.minBatchSize;
  if (waveCfg.maxCooldownMs < waveCfg.minCooldownMs) waveCfg.maxCooldownMs = waveCfg.minCooldownMs;
  if (waveCfg.intraWaveStaggerMaxMs < waveCfg.intraWaveStaggerMinMs) waveCfg.intraWaveStaggerMaxMs = waveCfg.intraWaveStaggerMinMs;
  const scheduleTimers = waveOptions.disableTimers !== true;

  const hasConfirmedProfileChar = p => Boolean(p && p.account && p.lastCharName && !isPlaceholderCharName(p.lastCharName));

  const lastClientOnlineAt = new Map(); // profileId -> timestamp
  const lastPushedQueueDigest = new Map(); // profileId -> digest string
  const scheduledReadyTimers = new Map(); // profileId -> Timeout
  const forceBypassQueueIds = new Set(); // profileIds forced via "สมัครเลย" button
  const forceRetryCounts = new Map(); // profileId -> retry count when client eval briefly busy
  const smailproRetryNotBefore = new Map(); // profileId -> timestamp preventing 40-screen retry storms
  const cloudHistoryCheckedByProfile = new Map(); // profileId -> { key, checkedAt }
  const lastChangeEmailAllocAt = new Map(); // profileId -> timestamp
  let activeSmailProCreateProfileId = null;
  let activeSmailProCreateStartedAt = 0;
  const waitingSmailProCreateIds = new Set();

  // One-by-one full-lifecycle registration queue (allocate email -> Step 1 -> Step 2 OTP -> Done)
  let activeSerialRegisterId = null;
  let activeSerialRegisterStartedAt = 0;
  const serialRegisterQueue = [];
  const lastSerialWaitMsgByProfile = new Map();

  function isProfileEligibleForSerialRegister(p, now) {
    if (!p || !p.id || !p.autoRegister || hasConfirmedProfileChar(p) || p.autoLoginEnabled === false) return false;
    if (typeof isProfileOpen === 'function' && !isProfileOpen(p)) return false;
    if (requireOnlineWindowForQueue) {
      const seenAt = lastClientOnlineAt.get(p.id) || 0;
      if (seenAt > 0 && (now - seenAt > 35000)) return false;
    }
    return true;
  }

  function reconcileSerialRegister(allProfiles) {
    const now = nowFn();
    const byId = new Map((allProfiles || []).filter(Boolean).map(p => [p.id, p]));
    if (activeSerialRegisterId) {
      const activeProf = byId.get(activeSerialRegisterId);
      const stillEligible = isProfileEligibleForSerialRegister(activeProf, now);
      const timedOut = (now - activeSerialRegisterStartedAt) >= waveCfg.serialSlotTimeoutMs;
      if (!stillEligible || timedOut) {
        const prevId = activeSerialRegisterId;
        activeSerialRegisterId = null;
        activeSerialRegisterStartedAt = 0;
        if (timedOut && stillEligible && !serialRegisterQueue.includes(prevId)) {
          serialRegisterQueue.push(prevId);
        }
      }
    }
    for (let i = serialRegisterQueue.length - 1; i >= 0; i--) {
      const pid = serialRegisterQueue[i];
      if (!isProfileEligibleForSerialRegister(byId.get(pid), now) || pid === activeSerialRegisterId) {
        serialRegisterQueue.splice(i, 1);
        lastSerialWaitMsgByProfile.delete(pid);
      }
    }
  }

  function releaseSerialRegister(profileId, { kickNext = true } = {}) {
    if (!profileId) return;
    lastSerialWaitMsgByProfile.delete(profileId);
    const qIdx = serialRegisterQueue.indexOf(profileId);
    if (qIdx !== -1) serialRegisterQueue.splice(qIdx, 1);
    const wasActive = activeSerialRegisterId === profileId;
    if (wasActive) {
      activeSerialRegisterId = null;
      activeSerialRegisterStartedAt = 0;
    }
    if (kickNext && waveCfg.serialOneByOne && wasActive && serialRegisterQueue.length > 0) {
      const allP = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
      reconcileSerialRegister(allP);
      if (!activeSerialRegisterId && serialRegisterQueue.length > 0) {
        scheduleReadyWakeup(serialRegisterQueue[0], nowFn() + 500);
      }
    }
  }

  function requestSerialRegisterAccess(profile, allProfiles) {
    if (!waveCfg.serialOneByOne) return { allowed: true };
    const now = nowFn();
    reconcileSerialRegister(allProfiles);
    const pid = profile.id;
    if (forceBypassQueueIds.has(pid)) {
      const qIdx = serialRegisterQueue.indexOf(pid);
      if (qIdx !== -1) serialRegisterQueue.splice(qIdx, 1);
      lastSerialWaitMsgByProfile.delete(pid);
      if (!activeSerialRegisterId) {
        activeSerialRegisterId = pid;
        activeSerialRegisterStartedAt = now;
      }
      return { allowed: true };
    }
    if (activeSerialRegisterId === pid) {
      return { allowed: true };
    }
    if (!activeSerialRegisterId && (serialRegisterQueue.length === 0 || serialRegisterQueue[0] === pid)) {
      activeSerialRegisterId = pid;
      activeSerialRegisterStartedAt = now;
      const qIdx = serialRegisterQueue.indexOf(pid);
      if (qIdx !== -1) serialRegisterQueue.splice(qIdx, 1);
      lastSerialWaitMsgByProfile.delete(pid);
      console.log(`[AuthSync] 🎯 เริ่มคิวสมัครทีละจอ: ${profile.name || pid}${serialRegisterQueue.length > 0 ? ` (ยังมีรอคิวอีก ${serialRegisterQueue.length} จอ)` : ''}`);
      return { allowed: true };
    }
    if (!serialRegisterQueue.includes(pid)) {
      serialRegisterQueue.push(pid);
    }
    const position = serialRegisterQueue.indexOf(pid) + 1;
    const totalWaiting = serialRegisterQueue.length;
    const activeProf = (allProfiles || []).find(x => x && x.id === activeSerialRegisterId);
    const activeProfileName = String(activeProf?.name || activeSerialRegisterId || 'จออื่น').trim();
    return {
      allowed: false,
      position,
      totalWaiting,
      activeProfileId: activeSerialRegisterId,
      activeProfileName
    };
  }

  function isOtherProfileCreatingSmailPro(profileId) {
    const now = nowFn();
    if (activeSmailProCreateProfileId && (now - activeSmailProCreateStartedAt > 45000)) {
      activeSmailProCreateProfileId = null;
      activeSmailProCreateStartedAt = 0;
    }
    const cd = (smailproService && typeof smailproService.getCreateCooldownState === 'function')
      ? smailproService.getCreateCooldownState()
      : null;
    return Boolean(
      (activeSmailProCreateProfileId && activeSmailProCreateProfileId !== profileId) ||
      (cd && cd.busy && activeSmailProCreateProfileId !== profileId)
    );
  }

  function kickNextWaitingSmailProCreate() {
    if (waitingSmailProCreateIds.size === 0) return;
    const now = nowFn();
    const allProfs = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
    const byId = new Map(allProfs.filter(Boolean).map(p => [p.id, p]));
    let nextPid = null;
    for (const candidatePid of Array.from(waitingSmailProCreateIds)) {
      const p = byId.get(candidatePid);
      if (!p || hasConfirmedProfileChar(p) || (typeof isProfileOpen === 'function' && !isProfileOpen(p))) {
        waitingSmailProCreateIds.delete(candidatePid);
        continue;
      }
      nextPid = candidatePid;
      break;
    }
    if (!nextPid) return;
    waitingSmailProCreateIds.delete(nextPid);
    const cd = (smailproService && typeof smailproService.getCreateCooldownState === 'function')
      ? smailproService.getCreateCooldownState()
      : null;
    const delay = Math.max(350, Number(cd?.remainMs || 0) || Number(cd?.nextSlotWaitMs || 0) || 350);
    scheduleReadyWakeup(nextPid, now + delay);
  }

  function getSmailProWaitState(profileId) {
    const now = nowFn();
    const retryAt = smailproRetryNotBefore.get(profileId) || 0;
    const cd = (smailproService && typeof smailproService.getCreateCooldownState === 'function')
      ? smailproService.getCreateCooldownState()
      : null;
    const blockedByServerCd = Boolean(cd && cd.coolingDown && cd.remainMs > 0);
    const blockedByProfileBackoff = retryAt > now;
    if (!blockedByServerCd && !blockedByProfileBackoff) return { blocked: false, waitMs: 0, msg: '' };
    const waitMs = Math.max(blockedByProfileBackoff ? (retryAt - now) : 0, blockedByServerCd ? cd.remainMs : 0);
    const remainSec = Math.max(1, Math.ceil(waitMs / 1000));
    const msg = cd?.isServerLimit
      ? `⏳ SmailPro จำกัดความถี่ชั่วคราว — พักรออัตโนมัติอีก ${remainSec} วินาที แล้วระบบจะทยอยสมัครต่อให้เอง...`
      : `⏳ รอคิวดึงเมล SmailPro อีก ${remainSec} วินาที (ทยอยดึงทีละจอเพื่อกันติดคูลดาวน์)`;
    return { blocked: true, waitMs, remainSec, msg };
  }

  function recordSmailProRetryBackoff(profileId, err) {
    const now = nowFn();
    const isTransientCdp = Boolean(
      err?.transientCdpTimeout ||
      /CDP timeout|รีเฟรชแท็บ|timeout/i.test(String(err?.message || ''))
    );
    const baseWaitMs = (err?.rateLimited && Number(err.retryAfterMs) > 0)
      ? Math.max(4000, Math.min(95000, Number(err.retryAfterMs)))
      : (isTransientCdp ? 4500 : 6500);
    const jitterMs = err?.rateLimited
      ? rInt(1500, 15000)
      : (isTransientCdp ? rInt(600, 2000) : rInt(800, 3000));
    const nextTryAt = now + baseWaitMs + jitterMs;
    smailproRetryNotBefore.set(profileId, nextTryAt);
    scheduleReadyWakeup(profileId, nextTryAt);
    return nextTryAt;
  }

  const waveState = {
    waveId: 0,
    targetSize: 0,
    startedAt: 0,
    rolledCooldownMs: 0,
    nextWaveAt: 0,
    sealed: true,
    admitted: new Map(), // profileId -> { slotIndex, admittedAt, readyAt, completedAt, timedOut }
    queueOrder: []       // FIFO profileIds waiting for upcoming waves
  };

  function isSlotStillBlocking(slot, now) {
    if (!slot || slot.completedAt || slot.timedOut) return false;
    if (now - slot.admittedAt >= waveCfg.slotMaxActiveMs) {
      slot.timedOut = true;
      return false;
    }
    return true;
  }

  function reconcileWaveState(allProfiles) {
    const now = nowFn();
    const byId = new Map((allProfiles || []).filter(Boolean).map(p => [p.id, p]));
    let anyNewlyCompleted = false;
    for (const [pid, slot] of waveState.admitted.entries()) {
      if (slot.completedAt || slot.timedOut) continue;
      const p = byId.get(pid);
      const confirmedChar = hasConfirmedProfileChar(p);
      const creatingCharGrace = Boolean(p && !confirmedChar && p.registeredAt && (now - p.registeredAt < 60000));
      const finished = !p || confirmedChar || (!p.autoRegister && !p.loginSyncPending && !creatingCharGrace);
      const clientGone = requireOnlineWindowForQueue && ((now - (lastClientOnlineAt.get(pid) || 0)) > 45000);
      if (finished) {
        slot.completedAt = now;
        anyNewlyCompleted = true;
        lastPushedQueueDigest.delete(pid);
      } else if (clientGone || (now - slot.admittedAt >= waveCfg.slotMaxActiveMs)) {
        slot.timedOut = true;
        lastPushedQueueDigest.delete(pid);
      }
    }
    if (anyNewlyCompleted && waveState.admitted.size > 0) {
      const stillActive = Array.from(waveState.admitted.values()).some(s => isSlotStillBlocking(s, now));
      // Avoid stacking a second full 30-min cooldown after a wave completes; only add brief grace if cooldown already elapsed.
      if (!stillActive && waveState.nextWaveAt <= now) {
        waveState.nextWaveAt = now + Math.min(waveState.rolledCooldownMs, 30000);
      }
    }
    waveState.queueOrder = waveState.queueOrder.filter(pid => {
      if (waveState.admitted.has(pid)) return false;
      const p = byId.get(pid);
      if (!p || !p.autoRegister || hasConfirmedProfileChar(p)) return false;
      if (requireOnlineWindowForQueue) {
        const seenAt = lastClientOnlineAt.get(pid) || 0;
        if (!seenAt || (now - seenAt > 45000)) return false;
      }
      return true;
    });
  }

  function admitIntoCurrentWave(pid, now) {
    const slotIndex = waveState.admitted.size;
    const stagger = slotIndex === 0
      ? 0
      : (waveCfg.intraWaveStaggerMaxMs > 0 ? slotIndex * randIntFn(waveCfg.intraWaveStaggerMinMs, waveCfg.intraWaveStaggerMaxMs) : 0);
    const readyAt = now + stagger;
    const slot = { slotIndex, admittedAt: now, readyAt, completedAt: 0, timedOut: false };
    waveState.admitted.set(pid, slot);
    const qIdx = waveState.queueOrder.indexOf(pid);
    if (qIdx !== -1) waveState.queueOrder.splice(qIdx, 1);
    if (waveState.admitted.size >= waveState.targetSize) {
      waveState.sealed = true;
    }
    return slot;
  }

  function requestRegisterWaveAccess(profile, allProfiles) {
    const now = nowFn();
    const pid = profile.id;

    // -1. Wave Delay Queue is OFF -> allow continuous immediate registration with zero wave delay!
    if (!waveCfg.enabled) {
      const qIdxOff = waveState.queueOrder.indexOf(pid);
      if (qIdxOff !== -1) waveState.queueOrder.splice(qIdxOff, 1);
      lastPushedQueueDigest.delete(pid);
      return { allowed: true, waveId: 0, waveDisabled: true };
    }

    reconcileWaveState(allProfiles);

    // 0. Forced bypass via "⚡ สมัครเลย (ไม่ต้องรอคิว)"
    if (forceBypassQueueIds.has(pid)) {
      const qIdx = waveState.queueOrder.indexOf(pid);
      if (qIdx !== -1) waveState.queueOrder.splice(qIdx, 1);
      if (!waveState.admitted.has(pid)) {
        waveState.admitted.set(pid, {
          slotIndex: waveState.admitted.size,
          admittedAt: now,
          readyAt: 0,
          completedAt: 0,
          timedOut: false,
          forced: true
        });
      } else {
        waveState.admitted.get(pid).readyAt = 0;
      }
      return { allowed: true, waveId: waveState.waveId || 1, forced: true };
    }

    // 1. Already admitted in current wave
    if (waveState.admitted.has(pid)) {
      const slot = waveState.admitted.get(pid);
      if (now < slot.readyAt) {
        return {
          allowed: false,
          startingSoon: true,
          readyAt: slot.readyAt,
          waveSlot: slot.slotIndex + 1,
          waveTargetSize: waveState.targetSize,
          nextWaveAt: waveState.nextWaveAt
        };
      }
      return { allowed: true, waveId: waveState.waveId };
    }

    // 2. Join currently open unsealed wave if within admission window and front of queue
    if (waveState.waveId > 0 && !waveState.sealed) {
      if (waveState.admitted.size < waveState.targetSize && (now - waveState.startedAt) <= waveCfg.admissionWindowMs) {
        if (waveState.queueOrder.length === 0 || waveState.queueOrder[0] === pid) {
          const slot = admitIntoCurrentWave(pid, now);
          return {
            allowed: now >= slot.readyAt,
            startingSoon: now < slot.readyAt,
            readyAt: slot.readyAt,
            waveSlot: slot.slotIndex + 1,
            waveTargetSize: waveState.targetSize,
            nextWaveAt: waveState.nextWaveAt
          };
        }
      } else {
        waveState.sealed = true;
      }
    }

    // 3. Start a new wave if cooldown has elapsed and previous non-forced wave slots are no longer blocking
    const anyBlocking = Array.from(waveState.admitted.values()).some(s => !s.forced && isSlotStillBlocking(s, now));
    if (!anyBlocking && now >= waveState.nextWaveAt) {
      if (!waveState.queueOrder.includes(pid)) {
        waveState.queueOrder.push(pid);
      }
      const targetSize = randIntFn(waveCfg.minBatchSize, waveCfg.maxBatchSize);
      const rolledCooldownMs = randIntFn(waveCfg.minCooldownMs, waveCfg.maxCooldownMs);
      waveState.waveId += 1;
      waveState.targetSize = targetSize;
      waveState.startedAt = now;
      waveState.rolledCooldownMs = rolledCooldownMs;
      waveState.nextWaveAt = now + rolledCooldownMs;
      waveState.admitted.clear();
      waveState.sealed = false;

      const toAdmit = waveState.queueOrder.slice(0, targetSize);
      for (const nextPid of toAdmit) {
        admitIntoCurrentWave(nextPid, now);
      }
      const coolSec = Math.round(rolledCooldownMs / 1000);
      const coolDesc = coolSec >= 60 ? `${Math.floor(coolSec / 60)} นาที ${coolSec % 60} วิ` : `${coolSec} วิ`;
      console.log(`[AuthSync] 🌊 เริ่มรอบคิวสมัครชุดที่ #${waveState.waveId}: อนุญาต ${waveState.admitted.size}/${targetSize} จอ (สุ่มพักรอรอบถัดไป ${coolDesc})`);

      if (waveState.admitted.has(pid)) {
        const slot = waveState.admitted.get(pid);
        return {
          allowed: now >= slot.readyAt,
          startingSoon: now < slot.readyAt,
          readyAt: slot.readyAt,
          waveSlot: slot.slotIndex + 1,
          waveTargetSize: waveState.targetSize,
          nextWaveAt: waveState.nextWaveAt
        };
      }
    }

    // 4. Enqueue for future wave
    if (!waveState.queueOrder.includes(pid)) {
      waveState.queueOrder.push(pid);
    }
    const position = waveState.queueOrder.indexOf(pid) + 1;
    const allEligibleWaiting = (allProfiles || []).filter(x => {
      if (!x || !x.autoRegister || hasConfirmedProfileChar(x) || waveState.admitted.has(x.id)) return false;
      if (requireOnlineWindowForQueue) {
        const seen = lastClientOnlineAt.get(x.id) || 0;
        return x.id === pid || (seen > 0 && (now - seen <= 45000));
      }
      return true;
    }).length;
    const totalWaiting = Math.max(waveState.queueOrder.length, allEligibleWaiting);

    return {
      allowed: false,
      startingSoon: false,
      position,
      totalWaiting,
      waveTargetSize: waveState.targetSize,
      nextWaveAt: waveState.nextWaveAt
    };
  }

  function getWaveSettings() {
    return {
      enabled: Boolean(waveCfg.enabled),
      serialOneByOne: Boolean(waveCfg.serialOneByOne),
      minBatchSize: waveCfg.minBatchSize,
      maxBatchSize: waveCfg.maxBatchSize,
      minCooldownMin: Math.max(0, Math.round(waveCfg.minCooldownMs / 60000)),
      maxCooldownMin: Math.max(0, Math.round(waveCfg.maxCooldownMs / 60000)),
      intraWaveStaggerMinSec: Math.max(0, Math.round(waveCfg.intraWaveStaggerMinMs / 1000)),
      intraWaveStaggerMaxSec: Math.max(0, Math.round(waveCfg.intraWaveStaggerMaxMs / 1000))
    };
  }

  async function setWaveSettings(patch = {}) {
    const prevEnabled = waveCfg.enabled;
    if (patch.enabled !== undefined) waveCfg.enabled = Boolean(patch.enabled);
    if (patch.serialOneByOne !== undefined) waveCfg.serialOneByOne = Boolean(patch.serialOneByOne);
    if (patch.minBatchSize !== undefined) {
      waveCfg.minBatchSize = Math.max(1, Math.min(20, Math.round(Number(patch.minBatchSize) || 1)));
    }
    if (patch.maxBatchSize !== undefined) {
      waveCfg.maxBatchSize = Math.max(waveCfg.minBatchSize, Math.min(30, Math.round(Number(patch.maxBatchSize) || 3)));
    }
    if (waveCfg.maxBatchSize < waveCfg.minBatchSize) waveCfg.maxBatchSize = waveCfg.minBatchSize;
    if (patch.minCooldownMin !== undefined) {
      waveCfg.minCooldownMs = Math.max(0, Math.min(180, Math.round(Number(patch.minCooldownMin) || 0))) * 60 * 1000;
    } else if (patch.minCooldownMs !== undefined) {
      waveCfg.minCooldownMs = Math.max(0, Number(patch.minCooldownMs) || 0);
    }
    if (patch.maxCooldownMin !== undefined) {
      waveCfg.maxCooldownMs = Math.max(waveCfg.minCooldownMs, Math.min(180, Math.round(Number(patch.maxCooldownMin) || 0)) * 60 * 1000);
    } else if (patch.maxCooldownMs !== undefined) {
      waveCfg.maxCooldownMs = Math.max(waveCfg.minCooldownMs, Number(patch.maxCooldownMs) || 0);
    }
    if (waveCfg.maxCooldownMs < waveCfg.minCooldownMs) waveCfg.maxCooldownMs = waveCfg.minCooldownMs;

    // When switched OFF, immediately release all waiting screens and hide queue overlays!
    if (!waveCfg.enabled) {
      const releaseIds = new Set([...waveState.queueOrder, ...waveState.admitted.keys(), ...lastPushedQueueDigest.keys()]);
      waveState.queueOrder = [];
      waveState.admitted.clear();
      waveState.nextWaveAt = 0;
      waveState.sealed = true;
      lastPushedQueueDigest.clear();
      for (const entry of scheduledReadyTimers.values()) clearTimeout(entry?.timer || entry);
      scheduledReadyTimers.clear();
      if (prevEnabled || releaseIds.size > 0) {
        try {
          const allP = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
          const openRelease = allP.filter(p => p && p.debugPort && (releaseIds.has(p.id) || p.autoRegister) && (typeof isProfileOpen !== 'function' || isProfileOpen(p)));
          await Promise.allSettled(openRelease.map(p => evalProfilePort(p.debugPort, pushQueueOverlayJs(null), 1800).catch(() => {})));
        } catch (_) {}
        setImmediate(() => tick().catch(() => {}));
      }
      console.log('[AuthSync] ⚡ ปิดระบบคิวหน่วงเวลาสมัครแล้ว — ระบบจะไล่สมัครต่อเนื่องทันทีโดยไม่รอ Delay');
    } else if (!prevEnabled && waveCfg.enabled) {
      console.log(`[AuthSync] ⏳ เปิดระบบคิวหน่วงเวลาสมัคร (${waveCfg.minBatchSize}–${waveCfg.maxBatchSize} จอ / พักสุ่ม ${Math.round(waveCfg.minCooldownMs / 60000)}–${Math.round(waveCfg.maxCooldownMs / 60000)} นาที)`);
    }
    return getWaveSettings();
  }

  function scheduleReadyWakeup(profileId, readyAt) {
    if (!scheduleTimers) return;
    const targetFireAt = Math.max(nowFn() + 100, (Number(readyAt) || nowFn()) + 120);
    const existing = scheduledReadyTimers.get(profileId);
    if (existing) {
      if (targetFireAt >= (Number(existing.fireAt) || 0) - 400) return;
      clearTimeout(existing.timer || existing);
      scheduledReadyTimers.delete(profileId);
    }
    const delay = Math.max(100, targetFireAt - nowFn());
    const t = setTimeout(() => {
      scheduledReadyTimers.delete(profileId);
      try {
        const fresh = (loadProfiles() || []).find(x => x && x.id === profileId);
        if (fresh) syncOne(fresh).catch(() => {});
      } catch (_) {}
    }, delay);
    if (typeof t.unref === 'function') t.unref();
    scheduledReadyTimers.set(profileId, { timer: t, fireAt: targetFireAt });
  }

  function getRegisterQueueSnapshot() {
    const now = nowFn();
    return {
      enabled: Boolean(waveCfg.enabled),
      serialOneByOne: Boolean(waveCfg.serialOneByOne),
      activeSerialProfileId: activeSerialRegisterId,
      serialWaitingIds: serialRegisterQueue.slice(),
      settings: getWaveSettings(),
      waveId: waveState.waveId,
      targetSize: waveState.targetSize,
      startedAt: waveState.startedAt,
      nextWaveAt: waveState.nextWaveAt,
      remainMs: waveCfg.enabled ? Math.max(0, waveState.nextWaveAt - now) : 0,
      sealed: waveState.sealed,
      admittedIds: Array.from(waveState.admitted.keys()),
      queueOrder: waveState.queueOrder.slice(),
      waitingCount: waveCfg.enabled ? waveState.queueOrder.length : 0
    };
  }

  function updateProfile(id, patch) {
    const profiles = loadProfiles();
    const p = profiles.find(x => x.id === id);
    if (!p) return null;
    Object.assign(p, patch);
    saveProfiles(profiles);
    return p;
  }

  function existingAccounts() {
    const set = new Set();
    try {
      for (const p of loadProfiles() || []) {
        if (p && p.account) set.add(String(p.account).trim().toLowerCase());
      }
      for (const v of pendingCreds.values()) {
        if (v && v.username) set.add(String(v.username).trim().toLowerCase());
      }
    } catch (_) {}
    return set;
  }

  function callClientOutlookFlow(debugPort, payload, timeoutMs = 20000) {
    if (!debugPort) return Promise.resolve({ unavailable: true });
    return new Promise(resolve => {
      const data = JSON.stringify(payload || {});
      const req = http.request({
        hostname: '127.0.0.1',
        port: Number(debugPort),
        path: '/api/outlook-flow',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data)
        },
        timeout: timeoutMs
      }, res => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', ch => { raw += ch; });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw || '{}');
            if (parsed && Array.isArray(parsed.endpoints) && !parsed.status) {
              resolve({ unavailable: true });
            } else {
              resolve(parsed);
            }
          } catch (_) {
            resolve({ unavailable: true });
          }
        });
      });
      req.on('timeout', () => { try { req.destroy(); } catch (_) {} resolve({ timeout: true }); });
      req.on('error', () => resolve({ unavailable: true }));
      req.write(data);
      req.end();
    });
  }

  function getCandidateCreds(profile) {
    let c = pendingCreds.get(profile.id);
    const rawAccount = String(profile.account || '').trim();
    const emailSysEnabled = Boolean(smailproService && typeof smailproService.loadSettings === 'function' && smailproService.loadSettings()?.enabled);
    const isSmailProMode = Boolean(emailSysEnabled && smailproService && smailproService.getMode() === 'smailpro');
    const allProfs = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
    const accountUsedByOtherProfile = Boolean(
      rawAccount &&
      allProfs.some(o => o && o.id !== profile.id && isSameAccountId(o.account, rawAccount))
    );
    const knownExistingPassword = (rawAccount && smailproService && typeof smailproService.findKnownPasswordForEmail === 'function')
      ? String(smailproService.findKnownPasswordForEmail(rawAccount) || '').trim()
      : '';
    // CRITICAL: When auto-registering a new account (`profile.autoRegister`), NEVER reuse an email that is already owned by another profile
    // or already has a different registered password in the registry!
    const currentPw = pw(profile);
    const isStaleOrTakenAccountForAutoReg = Boolean(
      profile.autoRegister &&
      rawAccount &&
      (
        accountUsedByOtherProfile ||
        (knownExistingPassword && (!currentPw || currentPw !== knownExistingPassword) && (profile.generatedAccount || Number(profile.identityChangedAt) > 0))
      )
    );
    const hasAccount = Boolean(rawAccount && !isStaleOrTakenAccountForAutoReg);
    if (!c || (hasAccount && c.username !== rawAccount) || (isStaleOrTakenAccountForAutoReg && c.username === rawAccount) || (!hasAccount && !emailSysEnabled && /@outlook\.com$/i.test(c.username) && !c.isSmailPro)) {
      let uname = hasAccount ? rawAccount : genUserId(existingAccounts());
      if (!hasAccount && !emailSysEnabled) {
        uname = String(uname || '').replace(/@outlook\.com$/i, '@gmail.com');
      }
      if (uname && !uname.includes('@')) uname = uname + ((hasAccount || !emailSysEnabled) ? '@gmail.com' : '@outlook.com');
      const person = genPersonProfile();
      const resolvedPw = hasAccount
        ? (currentPw || knownExistingPassword || genPassword())
        : genPassword();
      c = {
        username: uname,
        password: resolvedPw,
        charName: (profile.charName && profile.charName.trim()) || genCharName(),
        generatedUser: !hasAccount || !!profile.generatedAccount,
        isSmailPro: Boolean(hasAccount && isSmailProMode && profile.outlookCreated),
        outlookReady: Boolean(!emailSysEnabled || (hasAccount && profile.outlookCreated) || (hasAccount && !profile.autoRegister)),
        ...person
      };
      pendingCreds.set(profile.id, c);
    }
    return c;
  }

  function rotateCandidateUser(profile) {
    const c = getCandidateCreds(profile);
    const emailSysEnabled = Boolean(smailproService && typeof smailproService.loadSettings === 'function' && smailproService.loadSettings()?.enabled);
    let nextU = genUserId(existingAccounts());
    if (!emailSysEnabled) {
      nextU = String(nextU || '').replace(/@outlook\.com$/i, '@gmail.com');
    }
    c.username = nextU;
    c.password = genPassword();
    c.generatedUser = true;
    c.isSmailPro = false;
    c.outlookReady = !emailSysEnabled;
    pendingCreds.set(profile.id, c);
    return c;
  }

  function commitSuccessfulRegistration(profile, username, password, { usedInviteCode = '' } = {}) {
    const cred = pendingCreds.get(profile.id);
    const emailSysEnabled = Boolean(smailproService && typeof smailproService.loadSettings === 'function' && smailproService.loadSettings()?.enabled);
    const isSmailModeNow = Boolean(emailSysEnabled && smailproService && smailproService.getMode() === 'smailpro');
    const isSmailAccount = Boolean(cred?.isSmailPro || (isSmailModeNow && smailproService?.isKnownManagedEmail?.(username)));
    const isRealBuiltinOutlook = Boolean(emailSysEnabled && !isSmailAccount && /@(outlook|hotmail|live)\.com$/i.test(username || ''));
    const resolvedEmail = String(profile.email || (String(username || '').includes('@') ? username : '')).trim();
    const finalInviteCode = String(usedInviteCode || cred?.inviteCode || '').trim().toUpperCase();
    credentials.setPassword(profile.id, password);
    const updated = updateProfile(profile.id, {
      account: username,
      ...(resolvedEmail ? { email: resolvedEmail } : {}),
      ...(finalInviteCode ? { inviteCodeUsed: finalInviteCode } : {}),
      autoRegister: false,
      generatedAccount: true,
      outlookCreated: Boolean(isSmailAccount || isRealBuiltinOutlook),
      ...(isSmailAccount ? { emailVerifySource: 'smailpro', smailproManaged: true } : {}),
      registeredAt: Date.now(),
      proxyRegistrationState: 'done',
      registerError: '',
      loginSyncPending: true,
      lastAuthSyncPushAt: Date.now()
    });
    if (finalInviteCode && inviteCodeService && typeof inviteCodeService.recordUsage === 'function') {
      try {
        inviteCodeService.recordUsage(finalInviteCode, {
          profileId: profile.id,
          profileName: profile.name || profile.id,
          username
        });
      } catch (_) {}
    } else if (inviteCodeService && typeof inviteCodeService.releaseAssignment === 'function') {
      inviteCodeService.releaseAssignment(profile.id);
    }
    if (smailproService && typeof smailproService.recordRegisteredAccount === 'function') {
      const provTag = isSmailAccount
        ? `smailpro_${cred?.smailproFamily || 'auto'}`
        : (isRealBuiltinOutlook ? 'builtin_outlook' : 'auto_no_verify');
      smailproService.recordRegisteredAccount({
        profileId: profile.id,
        profileName: profile.name || profile.id,
        username,
        password,
        email: resolvedEmail || username,
        provider: provTag,
        charName: profile.lastCharName || profile.charName || cred?.charName || '',
        serverName: profile.serverName || ''
      }).catch(() => {});
    }
    pendingCreds.delete(profile.id);
    forceBypassQueueIds.delete(profile.id);
    releaseSerialRegister(profile.id);
    releaseSignupProxySafe(profile.id);
    return updated || profile;
  }

  async function syncProxyRegistration(profile, { clientOnline = true } = {}) {
    const cred = getCandidateCreds(profile);
    try {
      const result = await proxyRegister.registerAccountWithProxy({
        profileId: profile.id,
        username: cred.username,
        password: cred.password
      });
      if (result?.success === true) {
        commitSuccessfulRegistration(profile, cred.username, cred.password);
        if (clientOnline && profile.debugPort) {
          const delivered = await evalProfilePort(profile.debugPort, pushJs({
            enabled: true, autoResumeBot: Boolean(profile.autoResumeBot), username: cred.username, password: cred.password,
            register: false, registerDone: true, autoCreateChar: true, generatedUser: !!cred.generatedUser
          }), 3000);
          if (delivered?.success && delivered.result?.abortedByUserCreds && delivered.result.username && delivered.result.password) {
            credentials.setPassword(profile.id, delivered.result.password);
            updateProfile(profile.id, {
              account: delivered.result.username,
              autoRegister: false,
              generatedAccount: false,
              registerError: '',
              loginSyncPending: false,
              lastAuthSyncPushAt: Date.now()
            });
            pendingCreds.delete(profile.id);
            return;
          }
          if (!delivered?.success || delivered.result?.success !== true) {
            updateProfile(profile.id, { registerError: 'สมัครสำเร็จแล้ว แต่ยังส่งค่าล็อกอินเข้าจอไม่ได้ รอซิงค์อีกครั้ง' });
          } else {
            updateProfile(profile.id, { loginSyncPending: false, lastAuthSyncPushAt: Date.now() });
          }
        }
        console.log(`[AuthSync] ✅ ${profile.name}: สมัครบัญชีผ่าน Proxy สำเร็จ ("${cred.username}")${clientOnline ? ' -> ส่งคำสั่งล็อกอินเข้าเกม' : ' -> รอส่งค่าล็อกอินเมื่อเปิดจอ'}`);
      } else if (result?.code === 'USERNAME_TAKEN') {
        const nextUser = rotateCandidateUser(profile).username;
        if (profile.generatedAccount) {
          updateProfile(profile.id, { account: nextUser, generatedAccount: true, proxyRegistrationState: 'known-rejected', registerError: '' });
        } else if (!profile.account) {
          updateProfile(profile.id, { proxyRegistrationState: 'known-rejected', registerError: '' });
        } else {
          updateProfile(profile.id, { proxyRegistrationState: 'known-rejected', registerError: 'ชื่อผู้ใช้นี้ถูกใช้แล้ว' });
        }
      } else if (result?.code === 'IP_RATE_LIMITED') {
        updateProfile(profile.id, {
          proxyRegistrationState: 'retry-pending',
          registerError: result.error || 'IP นี้สมัครครบโควต้าแล้ว กำลังสลับ IP ใหม่ในรอบถัดไป'
        });
      } else if (result?.pending) {
        updateProfile(profile.id, { proxyRegistrationState: 'review-required', registerError: result.error || 'รายการสมัครยังรอตรวจสอบ' });
      } else {
        updateProfile(profile.id, {
          proxyRegistrationState: 'known-rejected',
          proxyFallbackBrowser: true,
          registerError: 'Proxy ไม่อนุมัติ (' + (result?.error || 'ไม่ทราบสาเหตุ') + ') — เปลี่ยนไปสมัครผ่านหน้าเกมแทน'
        });
        console.warn(`[AuthSync] ⚠️ ${profile.name}: Proxy ไม่อนุมัติการสมัคร -> สมัครผ่านหน้าเกมแทน`);
      }
    } catch (err) {
      if (err?.message === 'PROXY_DISABLED' || (typeof proxyRegister?.isEnabled === 'function' && !proxyRegister.isEnabled())) {
        updateProfile(profile.id, {
          proxyFallbackBrowser: true,
          registerError: 'ระบบ Proxy ปิดอยู่ — เปลี่ยนไปสมัครผ่านหน้าเกมแทน'
        });
        console.warn(`[AuthSync] ⚠️ ${profile.name}: Proxy ปิดอยู่ -> เปลี่ยนไปสมัครผ่านหน้าเกมแทน`);
      } else {
        updateProfile(profile.id, { proxyRegistrationState: 'retry-pending', registerError: 'ยังยืนยันผล Proxy ไม่ได้ เก็บรายการเดิมไว้ก่อนลองใหม่' });
      }
    }
  }

  const syncInFlight = new Set();
  const pendingImmediateResync = new Set();
  const lastServerMismatchSwitchAt = new Map();

  async function syncOne(profile) {
    if (!profile || !profile.id) return;
    if (syncInFlight.has(profile.id)) {
      return;
    }
    syncInFlight.add(profile.id);
    try {
      await syncOneInner(profile);
    } finally {
      syncInFlight.delete(profile.id);
      if (pendingImmediateResync.has(profile.id)) {
        pendingImmediateResync.delete(profile.id);
        setImmediate(() => {
          try {
            const fresh = (typeof loadProfiles === 'function' ? loadProfiles() : []).find(x => x && x.id === profile.id);
            if (fresh) syncOne(fresh).catch(() => {});
          } catch (_) {}
        });
      }
    }
  }

  async function syncOneInner(profile) {
    const latestEntry = (typeof loadProfiles === 'function' ? loadProfiles() : []).find(x => x && x.id === profile.id);
    if (latestEntry) profile = latestEntry;
    if (!profile.debugPort && !profile.autoRegister) return;
    if (!profile.debugPort && !profile.autoRegister && !(profile.account && pw(profile))) return;

    const proxyAvailable = false;

    const r = profile.debugPort ? await evalProfilePort(profile.debugPort, READ_JS, 4500) : null;
    // Re-read fresh profile snapshot immediately after async eval so a 5-40s tick across 30 screens NEVER uses stale charName!
    const freshAfterRead = (typeof loadProfiles === 'function' ? loadProfiles() : []).find(x => x && x.id === profile.id);
    if (freshAfterRead) profile = freshAfterRead;
    const cur = r && r.success ? r.result : null;
    if (!cur) {
      // If user explicitly clicked "⚡ สมัครเลย" while client eval was momentarily busy/loading, retry quickly!
      if (forceBypassQueueIds.has(profile.id) && profile.debugPort) {
        const tries = (forceRetryCounts.get(profile.id) || 0) + 1;
        if (tries <= 6) {
          forceRetryCounts.set(profile.id, tries);
          scheduleReadyWakeup(profile.id, nowFn() + 2500);
        } else {
          forceRetryCounts.delete(profile.id);
        }
      }
      // Allow Proxy registration recovery if a request was already in flight,
      // or offline Proxy registration (gated by wave queue) when requireOnlineWindowForQueue is false.
      const hasConfirmedChar = Boolean(profile.lastCharName && !isPlaceholderCharName(profile.lastCharName) && profile.account);
      if (profile.autoRegister && !hasConfirmedChar && !(profile.account && pw(profile))) {
        if (proxyRegister?.hasPending?.(profile.id)) {
          await syncProxyRegistration(profile, { clientOnline: false });
        } else if (!requireOnlineWindowForQueue && proxyAvailable) {
          const allProfilesOffline = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
          const access = requestRegisterWaveAccess(profile, allProfilesOffline);
          if (access.allowed) {
            await syncProxyRegistration(profile, { clientOnline: false });
          } else if (access.startingSoon && access.readyAt) {
            scheduleReadyWakeup(profile.id, access.readyAt);
          }
        }
      }
      return;
    }
    forceRetryCounts.delete(profile.id);
    lastClientOnlineAt.set(profile.id, nowFn());

    // If user is actively typing in the in-game Auth HUD or login form right now, wait for next sync tick
    if (cur.isEditingAuth && (!cur.username || !cur.password)) {
      return;
    }

    // If user explicitly changed Server inside the in-game Bot HUD, adopt it into profile.serverName even while in-world
    if (Number(cur.serverEditedAt) > (Number(profile.lastAuthSyncPushAt) || 0) && String(cur.serverName || '').trim() !== String(profile.serverName || '').trim()) {
      const nextSrv = String(cur.serverName || '').trim();
      const tsNow = Date.now();
      updateProfile(profile.id, { serverName: nextSrv, lastAuthSyncPushAt: tsNow });
      profile.serverName = nextSrv;
      profile.lastAuthSyncPushAt = tsNow;
    }

    // Auto-logout & switch if the live connected server differs from the profile's configured target server
    // Run BEFORE auto-register & email-verify blocks so wrong-server clients never get stuck in OTP/signup on another server!
    const wantServer = normalizeServerName(profile.serverName || '');
    const liveServer = normalizeServerName(cur.liveServerName || '');
    if (
      wantServer &&
      liveServer &&
      wantServer !== liveServer &&
      profile.autoLoginEnabled !== false &&
      cur.enabled !== false &&
      !cur.isEditingAuth &&
      !cur.isBusyForServerSwitch &&
      !profile.isBanned &&
      (nowFn() - (lastServerMismatchSwitchAt.get(profile.id) || 0) >= 25000)
    ) {
      lastServerMismatchSwitchAt.set(profile.id, nowFn());
      const sw = profile.debugPort
        ? await evalProfilePort(profile.debugPort, buildSwitchServerAndLogoutJs(wantServer, { forceSwitch: false }), 8500).catch(() => null)
        : null;
      if (sw && sw.result && sw.result.switched) {
        console.log(`[AuthSync] 🌐 ${profile.name}: Live server "${liveServer}" != profile "${wantServer}" -> left world / logged out / switching to ${wantServer}`);
        updateProfile(profile.id, { lastAuthSyncPushAt: nowFn() });
        scheduleReadyWakeup(profile.id, nowFn() + 1800);
        return;
      }
    }

    // Handle in-game overlay "⚡ สมัครเลย" click cleanly (even if profile.autoRegister had been flipped off earlier)
    if (cur.registerQueueForceNow) {
      forceBypassQueueIds.add(profile.id);
      lastPushedQueueDigest.delete(profile.id);
      const nowForce = nowFn();
      const qIdxF = waveState.queueOrder.indexOf(profile.id);
      if (qIdxF !== -1) waveState.queueOrder.splice(qIdxF, 1);
      waveState.admitted.set(profile.id, {
        slotIndex: waveState.admitted.size,
        admittedAt: nowForce,
        readyAt: 0,
        completedAt: 0,
        timedOut: false,
        forced: true
      });
      await evalProfilePort(profile.debugPort, `(() => { window.__pmForceRegisterNow = false; window.__pmForceRegisterNowUntil = 0; window.__pmRegisterQueueDismissedUntil = 0; return { ok: true }; })()`, 1500).catch(() => {});
      if (!hasConfirmedProfileChar(profile) && !cur.inGame && (!profile.autoRegister || profile.registerError || profile.autoLoginEnabled === false)) {
        updateProfile(profile.id, { autoRegister: true, autoLoginEnabled: true, registerError: '', lastAuthSyncPushAt: 0 });
        profile.autoRegister = true;
        profile.autoLoginEnabled = true;
        profile.registerError = '';
        profile.lastAuthSyncPushAt = 0;
      }
    }

    // 1. If the user manually entered ID/Password in the in-game Bot HUD, logged in manually on the game screen,
    // or the in-game Bot HUD already has credentials while Manager is empty or in autoRegister/generatedAccount mode,
    // adopt the user's credentials into the Manager profile instead of leaving Manager blank or overwriting with a bot account!
    const allProfiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
    const ownedByOtherProfile = Boolean(
      cur.username &&
      !isSameAccountId(profile.account, cur.username) &&
      allProfiles.some(o => o && o.id !== profile.id && isSameAccountId(o.account, cur.username))
    );
    const manualUserEditedAt = Number(cur.userEditedAt) || 0;
    const lastManagerPushAt = Number(profile.lastAuthSyncPushAt) || 0;
    const identityChangedAt = Number(profile.identityChangedAt) || 0;
    const staleClientCredsAfterReset = Boolean(profile.autoRegister && identityChangedAt > 0 && manualUserEditedAt <= identityChangedAt);
    const isClientActuallySignedIn = Boolean(cur.inGame || cur.liveAccountEmail || Number(cur.verifiedLoginAt) > 0);
    const isUnverifiedGenClient = Boolean(cur.generatedUser && !isClientActuallySignedIn);
    const hasClientCreds = Boolean(cur.username && cur.password && !cur.register && !cur.registerError && !isUnverifiedGenClient);
    const managerMissingCreds = !profile.account || !pw(profile);
    const managerHasExplicitUserCreds = Boolean(profile.account && pw(profile) && !profile.autoRegister && !profile.generatedAccount);
    const isSameGeneratedAccount = Boolean(profile.generatedAccount && profile.account && isSameAccountId(cur.username, profile.account));
    const isCompletedBotSignup = Boolean(profile.autoRegister && cur.registerDone && cur.generatedUser && isClientActuallySignedIn);
    const shouldAdoptFromClient = !staleClientCredsAfterReset && hasClientCreds && !isCompletedBotSignup && !isSameGeneratedAccount && !ownedByOtherProfile && !(managerHasExplicitUserCreds && cur.generatedUser) && (
      (!cur.generatedUser && manualUserEditedAt > 0 && manualUserEditedAt > lastManagerPushAt) ||
      managerMissingCreds ||
      (!cur.generatedUser && (profile.autoRegister || profile.generatedAccount))
    );

    if (shouldAdoptFromClient) {
      if (cur.registerQueueWaiting) {
        await evalProfilePort(profile.debugPort, pushQueueOverlayJs(null), 2000);
        lastPushedQueueDigest.delete(profile.id);
      }
      const shouldAdoptServer = Boolean(
        cur.serverName &&
        (!profile.serverName || (Number(cur.serverEditedAt) > lastManagerPushAt))
      );
      const adoptClientCharTs = Math.max(Number(cur.charEditedAt) || 0, Number(cur.charLockAt) || 0);
      const adoptMgrCharTs = Math.max(Number(profile.charEditedAt) || 0, Number(profile.charClearedAt) || 0);
      const adoptEffectiveClientChar = (Number(cur.charLockAt) > Number(cur.charEditedAt || 0))
        ? String(cur.charLockName || '').trim()
        : String(cur.charNameCfg || '').trim();
      const userEditedCharNewer = Boolean(!cur.charRenewActive && !profile.renewInProgress && adoptClientCharTs > 0 && adoptClientCharTs > adoptMgrCharTs);
      const shouldAdoptChar = Boolean(userEditedCharNewer && adoptEffectiveClientChar !== (profile.charName || ''));
      const clientToggledNewer = Boolean(Number(cur.userToggledAt) > lastManagerPushAt);
      const toggleChanged = Boolean(
        clientToggledNewer && (
          Boolean(cur.enabled) !== (profile.autoLoginEnabled !== false) ||
          Boolean(cur.autoResumeBot) !== Boolean(profile.autoResumeBot)
        )
      );
      if (!isSameAccountId(cur.username, profile.account) || cur.username !== profile.account || cur.password !== pw(profile) || (shouldAdoptServer && cur.serverName !== (profile.serverName || '')) || shouldAdoptChar || toggleChanged || profile.autoRegister || (profile.generatedAccount && !cur.generatedUser)) {
        credentials.setPassword(profile.id, cur.password);
        const nextCharVal = (!adoptEffectiveClientChar || !isPlaceholderCharName(adoptEffectiveClientChar)) ? adoptEffectiveClientChar : '';
        const adoptCharNow = Math.max(adoptClientCharTs, Date.now());
        updateProfile(profile.id, {
          account: cur.username,
          ...(shouldAdoptServer ? { serverName: cur.serverName } : {}),
          ...(shouldAdoptChar ? { charName: nextCharVal, charEditedAt: adoptCharNow, charClearedAt: nextCharVal ? 0 : adoptCharNow, charNameManuallySet: Boolean(nextCharVal) } : {}),
          ...(clientToggledNewer ? { autoLoginEnabled: Boolean(cur.enabled), autoResumeBot: Boolean(cur.autoResumeBot) } : {}),
          autoRegister: false,
          generatedAccount: !!cur.generatedUser,
          registerError: '',
          loginSyncPending: false,
          lastAuthSyncPushAt: Date.now(),
          ...(cur.inWorld && cur.charName && !isPlaceholderCharName(cur.charName) && (!profile.lastCharName || isPlaceholderCharName(profile.lastCharName)) ? { lastCharName: cur.charName } : {})
        });
        pendingCreds.delete(profile.id);
        releaseSerialRegister(profile.id);
        releaseSignupProxySafe(profile.id);
        console.log(`[AuthSync] 🔄 ${profile.name}: ซิงค์ไอดี/รหัสจากเมนูบอทในเกม ("${cur.username}") เข้าโปรไฟล์ Manager อัตโนมัติ`);
      } else if (manualUserEditedAt > lastManagerPushAt || clientToggledNewer) {
        updateProfile(profile.id, {
          ...(clientToggledNewer ? { autoLoginEnabled: Boolean(cur.enabled), autoResumeBot: Boolean(cur.autoResumeBot) } : {}),
          lastAuthSyncPushAt: Date.now()
        });
      }
      releaseSerialRegister(profile.id);
      releaseSignupProxySafe(profile.id);
      return;
    }

    // Auto-recover blank unregistered profiles stuck at the login/register door with autoRegister=false
    // (e.g., previously flipped off by a transient error or stranded with empty credentials & no queue overlay)
    const isBlankStuckAtDoor = Boolean(
      !profile.autoRegister &&
      profile.autoLoginEnabled !== false &&
      !profile.account &&
      !pw(profile) &&
      !hasConfirmedProfileChar(profile) &&
      !cur.inGame &&
      !cur.liveAccountEmail &&
      !cur.isEditingAuth &&
      (cur.enabled !== false || !cur.userToggledAt) &&
      (
        (!cur.username && !cur.password) ||
        (cur.generatedUser && !cur.registerDone && !cur.verifiedLoginAt && (!cur.outlookReady || !cur.register))
      )
    );
    if (isBlankStuckAtDoor) {
      updateProfile(profile.id, { autoRegister: true, registerError: '' });
      profile.autoRegister = true;
      profile.registerError = '';
      console.log(`[AuthSync] 🔧 ${profile.name}: ตรวจพบหน้าจอสมัครสมาชิกค้างแบบไม่มีไอดี/ไม่มีคิว -> เปิดระบบสมัครอัตโนมัติให้อัตโนมัติ`);
    }

    if (profile.autoRegister) {
      // NEVER auto-register over a profile that already has an explicit account + password in Manager!
      if (profile.account && String(profile.account).trim() && pw(profile) && !profile.generatedAccount) {
        if (cur.registerQueueWaiting) {
          await evalProfilePort(profile.debugPort, pushQueueOverlayJs(null), 2000);
          lastPushedQueueDigest.delete(profile.id);
        }
        updateProfile(profile.id, { autoRegister: false, registerError: '' });
        profile.autoRegister = false;
        pendingCreds.delete(profile.id);
        releaseSerialRegister(profile.id);
        releaseSignupProxySafe(profile.id);
      } else if (!staleClientCredsAfterReset && profile.account && String(profile.account).trim() && !pw(profile) && cur.password && (!cur.username || isSameAccountId(cur.username, profile.account))) {
        // Old profile had `profile.account` in Manager and its real password inside the game client (`cur.password`):
        // Adopt `cur.password` instead of generating a random password that would overwrite the user's real password!
        if (cur.registerQueueWaiting) {
          await evalProfilePort(profile.debugPort, pushQueueOverlayJs(null), 2000);
          lastPushedQueueDigest.delete(profile.id);
        }
        credentials.setPassword(profile.id, cur.password);
        updateProfile(profile.id, {
          autoRegister: false,
          generatedAccount: false,
          registerError: '',
          loginSyncPending: false,
          lastAuthSyncPushAt: Date.now()
        });
        profile.autoRegister = false;
        pendingCreds.delete(profile.id);
        releaseSerialRegister(profile.id);
        releaseSignupProxySafe(profile.id);
        console.log(`[AuthSync] 🛡️ ${profile.name}: กู้คืนรหัสผ่านเดิมของไอดี "${profile.account}" จากหน้าเกม -> ปิดโหมดสมัครใหม่เพื่อไม่ให้สุ่มรหัสทับ`);
        return;
      }
    }

    if (profile.autoRegister) {
      // NEVER auto-register over a profile that already has a character or manual credentials in HUD (unless profile was explicitly reset to auto-register)!
      if (!staleClientCredsAfterReset && cur.username && cur.password && !cur.register && !cur.registerError && !cur.generatedUser && !isSameGeneratedAccount && !ownedByOtherProfile) {
        if (cur.registerQueueWaiting) {
          await evalProfilePort(profile.debugPort, pushQueueOverlayJs(null), 2000);
          lastPushedQueueDigest.delete(profile.id);
        }
        credentials.setPassword(profile.id, cur.password);
        updateProfile(profile.id, {
          account: cur.username,
          autoRegister: false,
          generatedAccount: false,
          registerError: '',
          loginSyncPending: false,
          lastAuthSyncPushAt: Date.now(),
          ...(cur.charName && !isPlaceholderCharName(cur.charName) && (!profile.lastCharName || isPlaceholderCharName(profile.lastCharName)) ? { lastCharName: cur.charName } : {})
        });
        pendingCreds.delete(profile.id);
        releaseSerialRegister(profile.id);
        releaseSignupProxySafe(profile.id);
        console.log(`[AuthSync] 🔄 ${profile.name}: พบไอดี/รหัสเดิมในหน้าเกม ("${cur.username}") -> บันทึกเข้าโปรไฟล์โดยไม่สร้างไอดีบอททับ`);
        return;
      }
      const hasValidSavedChar = Boolean(profile.lastCharName && !isPlaceholderCharName(profile.lastCharName));
      const hasValidLiveChar = Boolean(cur.charName && !isPlaceholderCharName(cur.charName));
      const hasManagerAccount = Boolean(profile.account && String(profile.account).trim());
      if (
        (hasValidSavedChar && hasManagerAccount) ||
        (!staleClientCredsAfterReset && (cur.inGame || hasValidLiveChar) && !cur.registerDone)
      ) {
        if (cur.registerQueueWaiting) {
          await evalProfilePort(profile.debugPort, pushQueueOverlayJs(null), 2000);
          lastPushedQueueDigest.delete(profile.id);
        }
        updateProfile(profile.id, {
          autoRegister: false,
          ...(hasValidLiveChar && !hasValidSavedChar ? { lastCharName: cur.charName } : {})
        });
        pendingCreds.delete(profile.id);
        releaseSerialRegister(profile.id);
        releaseSignupProxySafe(profile.id);
        console.log(`[AuthSync] 🛡️ ${profile.name}: พบตัวละครในเกมแล้ว ("${(hasValidSavedChar && profile.lastCharName) || (hasValidLiveChar && cur.charName) || 'in-game'}") -> ปิด Auto-Register เพื่อไม่ให้เปลี่ยนรหัสทับ`);
        return;
      }
      if (profile.lastCharName && (!hasValidSavedChar || (!hasManagerAccount && !pw(profile) && !cur.inGame && !hasValidLiveChar))) {
        updateProfile(profile.id, { lastCharName: '' });
        profile.lastCharName = '';
      }
      if (proxyRegister?.hasPending?.(profile.id)) {
        await syncProxyRegistration(profile, { clientOnline: true });
        return;
      }
      const invMatch = String(cur.registerError || '').match(/^INVITE_CODE_INVALID:([^:]+):(.*)$/i);
      if (invMatch && inviteCodeService) {
        const badCode = String(invMatch[1] || '').trim().toUpperCase();
        const reason = String(invMatch[2] || 'โค้ดนี้ใช้ไม่ได้').trim();
        inviteCodeService.markCodeRejected(profile.id, badCode, reason);
        const nextCode = inviteCodeService.assignCodeForProfile(profile.id, { forceRotate: true });
        const cred = getCandidateCreds(profile);
        if (nextCode && nextCode !== badCode) {
          cred.inviteCode = nextCode;
          pendingCreds.set(profile.id, cred);
          if (profile.registerError) updateProfile(profile.id, { registerError: '' });
          await evalProfilePort(profile.debugPort, `(() => {
            const c = window.__authConfig || {};
            c.registerError = '';
            const f1 = document.querySelector('body > .cs-root .cs-form .cs-err');
            if (f1) f1.textContent = '';
            const f2 = document.querySelector('#sq [data-p="door"] [data-f="err"]');
            if (f2) f2.textContent = '';
          })()`, 2000).catch(() => {});
          await evalProfilePort(profile.debugPort, pushJs({
            inviteCode: nextCode,
            register: true,
            registerError: ''
          }), 2500).catch(() => {});
          console.log(`[AuthSync] ♻️🤝 ${profile.name}: โค้ดเชิญ "${badCode}" ใช้ไม่ได้ (${reason}) -> สลับไปใช้โค้ด "${nextCode}" อัตโนมัติ`);
          scheduleReadyWakeup(profile.id, nowFn() + 1800);
          return;
        }
        const invErrMsg = `⚠️ โค้ดเชิญเพื่อน "${badCode}" ใช้ไม่ได้ (${reason}) — กรุณาแก้ไขในปุ่ม 🤝 โค้ดเชิญเพื่อน`;
        if (profile.registerError !== invErrMsg) {
          updateProfile(profile.id, { registerError: invErrMsg });
        }
        return;
      }
      const ipLimitMatch = String(cur.registerError || '').match(/^IP_SIGNUP_DAILY_LIMIT:(.*)$/i);
      if (ipLimitMatch) {
        const rawLimitReason = String(ipLimitMatch[1] || '').trim() || 'ครบโควต้าการสมัครต่อวัน';
        if (hasAnySignupProxy() && typeof ensureScreenProxyForRegister === 'function') {
          const prevRotateAt = lastIpLimitRotateAt.get(profile.id) || 0;
          if (nowFn() - prevRotateAt < 12000) {
            return;
          }
          lastIpLimitRotateAt.set(profile.id, nowFn());
          const rotRes = await ensureScreenProxyForRegister(profile, { forceRotate: true });
          if (rotRes && rotRes.ok) {
            if (profile.registerError) {
              updateProfile(profile.id, { registerError: '' });
              profile.registerError = '';
            }
            await evalProfilePort(profile.debugPort, `(() => {
              const c = window.__authConfig || {};
              c.registerError = '';
              window.__ncLastFailedAuthKey = '';
              const f1 = document.querySelector('body > .cs-root .cs-form .cs-err');
              const m1 = document.querySelector('body > .cs-root .cs-form .cs-mail-err');
              const f2 = document.querySelector('#sq [data-p="door"] [data-f="err"]');
              const m2 = document.querySelector('#sq [data-p="door"] [data-f="mailerr"]');
              if (f1) f1.textContent = '';
              if (m1) m1.textContent = '';
              if (f2) f2.textContent = '';
              if (m2) m2.textContent = '';
            })()`, 2000).catch(() => {});
            await evalProfilePort(profile.debugPort, pushJs({
              register: true,
              registerError: '',
              outlookStatusMsg: `♻️🌐 IP เดิมติดลิมิตสมัครต่อวัน -> สลับ Proxy IP ใหม่ (${rotRes.ip || 'IP ใหม่'}) และกำลังสมัครต่ออัตโนมัติ...`
            }), 2500).catch(() => {});
            console.log(`[AuthSync] ♻️🌐 ${profile.name}: IP ติดลิมิตสมัครต่อวัน (${rawLimitReason}) -> สลับ Proxy IP ใหม่ (${rotRes.ip || 'rotated'}) และลองสมัครต่ออัตโนมัติ`);
            scheduleReadyWakeup(profile.id, nowFn() + 2200);
            return;
          }
          const rotFailMsg = `🚫 IP ติดลิมิตสมัครต่อวัน และสลับ Proxy IP ไม่สำเร็จ: ${rotRes?.error || rawLimitReason}`;
          if (profile.registerError !== rotFailMsg) {
            updateProfile(profile.id, { registerError: rotFailMsg });
          }
          return;
        }
        const directLimitMsg = `🚫 IP เน็ตบ้านติดลิมิตการสมัครต่อวันของเกม (${rawLimitReason}) — กรุณาเปิด 🌐 Proxy สมัคร หรือ 🛡️ แยก IP เพื่อสลับ IP แล้วสมัครต่อ`;
        if (profile.registerError !== directLimitMsg) {
          updateProfile(profile.id, { registerError: directLimitMsg });
        }
        return;
      }
      const isEmailTakenOnServer = Boolean(
        cur.takenEmail ||
        /^(?:EMAIL_TAKEN|EMAIL_DOMAIN_REJECTED):/i.test(String(cur.registerError || '')) ||
        (cur.signupMailErr && /ถูกใช้|ซ้ำ|มีบัญชี|เข้าสู่ระบบด้วยอีเมลนี้|อีเมลนี้ใช้สมัครไม่ได้|รับเฉพาะอีเมล|already|taken|exists/i.test(String(cur.signupMailErr)))
      );
      const isDomainRejectedOnServer = Boolean(
        /^EMAIL_DOMAIN_REJECTED:/i.test(String(cur.registerError || '')) ||
        (cur.signupMailErr && /อีเมลนี้ใช้สมัครไม่ได้|รับเฉพาะอีเมล/i.test(String(cur.signupMailErr)))
      );
      if (isEmailTakenOnServer) {
        const takenAddr = String(
          cur.takenEmail ||
          String(cur.registerError || '').replace(/^(?:EMAIL_TAKEN|EMAIL_DOMAIN_REJECTED):/i, '') ||
          cur.signupFormEmail ||
          cur.username ||
          profile.account ||
          ''
        ).trim().toLowerCase();
        if (takenAddr && smailproService && typeof smailproService.recordAccountLocally === 'function') {
          smailproService.recordAccountLocally({
            email: takenAddr,
            username: takenAddr,
            password: '',
            status: isDomainRejectedOnServer ? 'domain_rejected' : 'taken_on_server'
          });
        }
        const rotated = rotateCandidateUser(profile);
        updateProfile(profile.id, {
          account: '',
          email: '',
          outlookCreated: false,
          registerError: ''
        });
        profile.account = '';
        profile.email = '';
        profile.outlookCreated = false;
        profile.registerError = '';
        await evalProfilePort(profile.debugPort, `(() => {
          const f1 = document.querySelector('body > .cs-root .cs-form .cs-err');
          const m1 = document.querySelector('body > .cs-root .cs-form .cs-mail-err');
          const f2 = document.querySelector('#sq [data-p="door"] [data-f="err"]');
          const m2 = document.querySelector('#sq [data-p="door"] [data-f="mailerr"]');
          if (f1) f1.textContent = '';
          if (m1) m1.textContent = '';
          if (f2) f2.textContent = '';
          if (m2) m2.textContent = '';
        })()`, 1800).catch(() => {});
        await evalProfilePort(profile.debugPort, pushJs({
          takenEmail: '',
          registerError: '',
          resetSignupStep2: true,
          outlookReady: rotated.outlookReady
        }), 2500).catch(() => {});
        console.log(`[AuthSync] ♻️ ${profile.name}: อีเมล "${takenAddr}" ${isDomainRejectedOnServer ? 'ไม่อยู่ในโดเมนที่เกมรองรับ' : 'มีบัญชีในเซิร์ฟเวอร์แล้ว'} -> บันทึกกันซ้ำและเปลี่ยนไปใช้อีเมลใหม่ทันที`);
      } else if (cur.registerDone && cur.username && isClientActuallySignedIn) {
        if (cur.registerQueueWaiting) {
          await evalProfilePort(profile.debugPort, pushQueueOverlayJs(null), 2000);
          lastPushedQueueDigest.delete(profile.id);
        }
        const cred = getCandidateCreds(profile);
        commitSuccessfulRegistration(profile, cur.username, cur.password || cred.password, {
          usedInviteCode: cur.usedInviteCode || cur.inviteCode || cred.inviteCode || ''
        });
        await callClientOutlookFlow(profile.debugPort, { action: 'close-tab' }, 3000).catch(() => {});
        console.log(`[AuthSync] ✅ ${profile.name}: สมัครบัญชีผ่านหน้าเกม "${cur.username}" สำเร็จ`);
        return;
      }
      const emailSettingsPre = smailproService && typeof smailproService.loadSettings === 'function'
        ? smailproService.loadSettings()
        : { enabled: false };
      const isEmailSysPre = Boolean(emailSettingsPre && emailSettingsPre.enabled);
      const isSmailProPre = Boolean(isEmailSysPre && smailproService && smailproService.getMode() === 'smailpro');
      const isManagedSmailAddr = (addr) => Boolean(
        addr &&
        smailproService &&
        typeof smailproService.isKnownManagedEmail === 'function' &&
        smailproService.isKnownManagedEmail(String(addr).trim().toLowerCase())
      );
      const isStuckUnmanagedGenEmail = Boolean(
        isSmailProPre &&
        cur.generatedUser &&
        !cur.registerDone &&
        !cur.verifiedLoginAt &&
        cur.username &&
        !isManagedSmailAddr(cur.username)
      );
      const isSignupStep2WrongEmail = Boolean(
        cur.signupStep2CodeSent &&
        cur.signupFormEmail &&
        (
          (isSmailProPre && !isManagedSmailAddr(cur.signupFormEmail)) ||
          (isEmailSysPre && !isSmailProPre && !/@outlook\.com$/i.test(cur.signupFormEmail)) ||
          (cur.username && cur.signupFormEmail !== String(cur.username || '').trim().toLowerCase())
        )
      );
      if (isEmailSysPre && !isEmailTakenOnServer && !isSignupStep2WrongEmail && !isStuckUnmanagedGenEmail && cur.awaitingEmailOtp && (cur.username || cur.signupFormEmail)) {
        if (waveCfg.serialOneByOne && !activeSerialRegisterId) {
          activeSerialRegisterId = profile.id;
          activeSerialRegisterStartedAt = nowFn();
          const qIdxS2 = serialRegisterQueue.indexOf(profile.id);
          if (qIdxS2 !== -1) serialRegisterQueue.splice(qIdxS2, 1);
          lastSerialWaitMsgByProfile.delete(profile.id);
        }
        const cred = getCandidateCreds(profile);
        const signupOtpEmail = (cur.signupStep2CodeSent && cur.signupFormEmail)
          ? cur.signupFormEmail
          : (cur.username || cred.username);
        const isManagedBySmailPro = Boolean(
          smailproService &&
          (
            smailproService.getMode() === 'smailpro' ||
            cred.isSmailPro ||
            isManagedSmailAddr(signupOtpEmail) ||
            !/@(outlook|hotmail|live)\.com$/i.test(signupOtpEmail || '')
          )
        );
        if (isManagedBySmailPro) {
          const otpRes = await smailproService.pollOtp({
            profileId: profile.id,
            email: signupOtpEmail,
            rejectedCode: cur.lastRejectedOtpCode || ''
          });
          if (otpRes) {
            if (otpRes.status === 'otp_found' && otpRes.otpCode) {
              await evalProfilePort(profile.debugPort, pushJs({
                otpCode: otpRes.otpCode,
                outlookStatusMsg: otpRes.message || `✅ พบรหัส OTP 6 หลัก (${otpRes.otpCode}) จาก SmailPro`
              }), 3000);
              console.log(`[AuthSync] 📨 ${profile.name}: ดึงรหัส OTP 6 หลัก (${otpRes.otpCode}) จาก SmailPro "${signupOtpEmail}" -> ส่งเข้าเกมอัตโนมัติ`);
            } else if (otpRes.message) {
              await evalProfilePort(profile.debugPort, pushJs({ outlookStatusMsg: otpRes.message }), 2500).catch(() => {});
            }
            scheduleReadyWakeup(profile.id, nowFn() + 2800);
            return;
          }
        } else if (/@(outlook|hotmail|live)\.com$/i.test(signupOtpEmail || '') && cred.outlookReady) {
          const otpRes = await callClientOutlookFlow(profile.debugPort, {
            action: 'poll-otp',
            username: signupOtpEmail,
            password: cur.password || cred.password,
            rejectedCode: cur.lastRejectedOtpCode || ''
          });
          if (otpRes && !otpRes.unavailable) {
            if (otpRes.status === 'otp_found' && otpRes.otpCode) {
              await evalProfilePort(profile.debugPort, pushJs({
                otpCode: otpRes.otpCode,
                outlookStatusMsg: otpRes.message || `✅ พบรหัส OTP 6 หลัก (${otpRes.otpCode})`
              }), 3000);
              console.log(`[AuthSync] 📨 ${profile.name}: ดึงรหัส OTP 6 หลัก (${otpRes.otpCode}) จากเมล Outlook "${signupOtpEmail}" -> ส่งเข้าเกมอัตโนมัติ`);
            } else if (otpRes.message) {
              await evalProfilePort(profile.debugPort, pushJs({ outlookStatusMsg: otpRes.message }), 2500).catch(() => {});
            }
            scheduleReadyWakeup(profile.id, nowFn() + 2800);
            return;
          }
        }
      }
      // CRITICAL FIX: Only early-return as "already submitting signup" if client ACTUALLY has both username & password,
      // is NOT stuck on an unmanaged generated email or Step-2 mismatch when SmailPro / Email Verify is ON,
      // and was NOT just forced to re-push via "⚡ สมัครเลย"!
      const isStuckClientGenOutlook = Boolean(
        cur.generatedUser &&
        !cur.registerDone &&
        !cur.verifiedLoginAt &&
        /@outlook\.com$/i.test(cur.username || '') &&
        !cur.outlookReady &&
        (!isEmailSysPre || isSmailProPre)
      );
      const isForcedNeedsRepush = Boolean(
        forceBypassQueueIds.has(profile.id) &&
        !cur.awaitingEmailOtp &&
        !cur.inGame &&
        (nowFn() - (Number(profile.lastAuthSyncPushAt) || 0) > 12000)
      );
      const isStalledSubmittingSignup = Boolean(
        cur.register &&
        cur.username &&
        cur.password &&
        cur.outlookReady &&
        !cur.awaitingEmailOtp &&
        !cur.inGame &&
        !cur.registerDone &&
        (nowFn() - (Number(profile.lastAuthSyncPushAt) || 0) > 45000)
      );
      if (
        !isEmailTakenOnServer &&
        !proxyAvailable &&
        !isStuckUnmanagedGenEmail &&
        !isSignupStep2WrongEmail &&
        !isStuckClientGenOutlook &&
        !isForcedNeedsRepush &&
        !isStalledSubmittingSignup &&
        cur.register &&
        cur.username &&
        cur.password &&
        (cur.outlookReady || !/@outlook\.com$/i.test(cur.username || ''))
      ) {
        if (waveCfg.serialOneByOne && !activeSerialRegisterId) {
          activeSerialRegisterId = profile.id;
          activeSerialRegisterStartedAt = nowFn();
          const qIdxEarly = serialRegisterQueue.indexOf(profile.id);
          if (qIdxEarly !== -1) serialRegisterQueue.splice(qIdxEarly, 1);
          lastSerialWaitMsgByProfile.delete(profile.id);
        }
        const cred = getCandidateCreds(profile);
        if (cur.username !== cred.username) cred.username = cur.username;
        if (cur.awaitingEmailOtp) {
          scheduleReadyWakeup(profile.id, nowFn() + 3000);
        }
        return;
      }
      const isTransientRegErr = /คูลดาวน์|rate\s*limit|slow\s*down|timeout|timed\s*out|เชื่อมต่อ|network|captcha|502|503|504|429|proxy|ลองใหม่|failed\s*to\s*fetch|เซิร์ฟเวอร์|ชั่วคราว|ผิดพลาด|ไม่สำเร็จ/i.test(String(cur.registerError || ''));
      if (!isEmailTakenOnServer && !proxyAvailable && cur.registerError && !isTransientRegErr) {
        const keepAutoReg = !profile.account && !pw(profile) && !hasConfirmedProfileChar(profile);
        if (keepAutoReg || !cur.username || !cur.password || forceBypassQueueIds.has(profile.id)) {
          // Stale or transient error on a blank/generated profile: clear client registerError instead of deadlocking forever!
          if (cur.username && cur.generatedUser) {
            rotateCandidateUser(profile);
          }
          await evalProfilePort(profile.debugPort, pushJs({ registerError: '' }), 2000).catch(() => {});
          if (profile.registerError) {
            updateProfile(profile.id, { registerError: '' });
            profile.registerError = '';
          }
        } else {
          if (cur.registerQueueWaiting) {
            await evalProfilePort(profile.debugPort, pushQueueOverlayJs(null), 2000);
            lastPushedQueueDigest.delete(profile.id);
          }
          updateProfile(profile.id, { autoRegister: false, registerError: cur.registerError });
          releaseSerialRegister(profile.id);
          return;
        }
      }
      if (cur.registerQueueForceNow) {
        forceBypassQueueIds.add(profile.id);
      }
      if (cur.registerQueueDismissed && !forceBypassQueueIds.has(profile.id)) {
        return;
      }

      // Gate both Proxy and Direct Browser Auto-Register through the staggered Wave Queue (when enabled; default OFF = continuous!)
      const access = requestRegisterWaveAccess(profile, allProfiles);
      if (!access.allowed) {
        const overlayPayload = {
          waiting: true,
          startingSoon: Boolean(access.startingSoon),
          position: access.position || 1,
          totalWaiting: access.totalWaiting || 1,
          waveSlot: access.waveSlot || 1,
          waveTargetSize: access.waveTargetSize || 1,
          readyAt: access.readyAt || 0,
          nextWaveAt: access.nextWaveAt || 0,
          minBatchSize: waveCfg.minBatchSize,
          maxBatchSize: waveCfg.maxBatchSize,
          minCooldownMin: Math.max(1, Math.round(waveCfg.minCooldownMs / 60000)),
          maxCooldownMin: Math.max(1, Math.round(waveCfg.maxCooldownMs / 60000))
        };
        const digest = JSON.stringify(overlayPayload);
        if (!cur.registerQueueWaiting || lastPushedQueueDigest.get(profile.id) !== digest) {
          const ovRes = await evalProfilePort(profile.debugPort, pushQueueOverlayJs(overlayPayload), 2500);
          if (ovRes?.success) {
            lastPushedQueueDigest.set(profile.id, digest);
          }
        }
        if (access.startingSoon && access.readyAt) {
          scheduleReadyWakeup(profile.id, access.readyAt);
        }
        return;
      }
      lastPushedQueueDigest.delete(profile.id);
      if (cur.registerQueueWaiting) {
        await evalProfilePort(profile.debugPort, pushQueueOverlayJs(null), 1800).catch(() => {});
      }

      // Full-lifecycle One-by-One Serial Registration Gate:
      // Ensure ONLY ONE screen at a time allocates SmailPro email, submits Step 1, and finishes Step 2 OTP
      // before the next unregistered screen begins!
      const serialAccess = requestSerialRegisterAccess(profile, allProfiles);
      if (!serialAccess.allowed) {
        const waitMsg = `⏳ รอคิวสมัครทีละจอ (คิว #${serialAccess.position}/${serialAccess.totalWaiting} · กำลังสมัคร: ${serialAccess.activeProfileName})...`;
        if (lastSerialWaitMsgByProfile.get(profile.id) !== waitMsg) {
          lastSerialWaitMsgByProfile.set(profile.id, waitMsg);
          await evalProfilePort(profile.debugPort, pushJs({
            enabled: true,
            emailVerifySystemEnabled: isEmailSysPre,
            register: false,
            registerDone: false,
            registerPausedByManager: true,
            outlookStatusMsg: waitMsg
          }), 2500).catch(() => {});
        }
        scheduleReadyWakeup(profile.id, nowFn() + 4000);
        return;
      }

      // If Proxy is enabled and not in browser fallback, use proxy registration (even if cur.register was previously set)
      if (proxyAvailable) {
        await syncProxyRegistration(profile, { clientOnline: true });
        return;
      }

      // If per-screen proxy (แยก IP) OR standalone signup proxy (Proxy สมัคร) is enabled,
      // guarantee this screen has an active proxy lease AND runs inside an isolated proxy BrowserContext
      // BEFORE sending the register command (Fail-Closed).
      let screenProxyRegisterIp = '';
      if (hasAnySignupProxy() && typeof ensureScreenProxyForRegister === 'function') {
        const pxReady = await ensureScreenProxyForRegister(profile);
        if (!pxReady || !pxReady.ok) {
          const prefix = pxReady?.signupOnly ? '🌐 รอจับคู่ Proxy สมัครก่อนสมัครไอดี: ' : '🛡️ รอจับคู่ Proxy แยกจอก่อนสมัครไอดี: ';
          const errMsg = prefix + (pxReady?.error || 'ไม่มี Proxy ว่าง');
          if (profile.registerError !== errMsg) {
            updateProfile(profile.id, { registerError: errMsg });
          }
          await evalProfilePort(profile.debugPort, pushJs({
            outlookStatusMsg: errMsg
          }), 2000).catch(() => {});
          scheduleReadyWakeup(profile.id, nowFn() + 5000);
          console.warn(`[AuthSync] 🛡️ ${profile.name}: บล็อคการสมัครผ่านเน็ตบ้าน (${pxReady?.error || 'proxy not ready'})`);
          return;
        }
        if (pxReady.migrated) {
          const modeLabel = pxReady.signupOnly ? 'Proxy สมัครชั่วคราว' : 'Proxy แยกจอ';
          console.log(`[AuthSync] 🛡️🔄 ${profile.name}: ย้ายหน้าต่างเข้าช่องทาง ${modeLabel} (${pxReady.ip || 'assigned'}) เรียบร้อย — รอรอบถัดไปเพื่อส่งคำสั่งสมัคร`);
          scheduleReadyWakeup(profile.id, nowFn() + 2500);
          return;
        }
        if (pxReady.proxied && pxReady.ip) {
          screenProxyRegisterIp = String(pxReady.ip);
        }
      }

      let cred = getCandidateCreds(profile);
      const assignedInviteCode = inviteCodeService && typeof inviteCodeService.assignCodeForProfile === 'function'
        ? inviteCodeService.assignCodeForProfile(profile.id, { preferredCode: cred.inviteCode || '' })
        : '';
      cred.inviteCode = assignedInviteCode;
      const emailSettingsNow = smailproService && typeof smailproService.loadSettings === 'function'
        ? smailproService.loadSettings()
        : { enabled: false };
      const isEmailSysEnabled = Boolean(emailSettingsNow && emailSettingsNow.enabled);
      const isSmailProMode = Boolean(isEmailSysEnabled && smailproService && smailproService.getMode() === 'smailpro');
      if (!isEmailSysEnabled) {
        if (cred.generatedUser && /@outlook\.com$/i.test(cred.username || '') && !profile.account) {
          cred.username = String(cred.username).replace(/@outlook\.com$/i, '@gmail.com');
        }
        cred.outlookReady = true;
      } else if (isSmailProMode && (!cred.isSmailPro || !cred.outlookReady)) {
        const spWait = getSmailProWaitState(profile.id);
        if (spWait.blocked) {
          if (profile.registerError !== spWait.msg) {
            updateProfile(profile.id, { registerError: spWait.msg });
            profile.registerError = spWait.msg;
          }
          await evalProfilePort(profile.debugPort, pushJs({
            enabled: true,
            emailVerifySystemEnabled: true,
            register: false,
            registerDone: false,
            registerPausedByManager: true,
            outlookReady: false,
            outlookStatusMsg: spWait.msg
          }), 2500).catch(() => {});
          scheduleReadyWakeup(profile.id, nowFn() + Math.min(95000, spWait.waitMs) + rInt(1200, 12000));
          return;
        }
        if (isOtherProfileCreatingSmailPro(profile.id)) {
          waitingSmailProCreateIds.add(profile.id);
          const qMsg = '⏳ รอคิวสร้างเมล SmailPro (กำลังสร้างให้จออื่นอยู่ — จะสมัครต่อให้อัตโนมัติ)...';
          if (!/คูลดาวน์|จำกัดความถี่/.test(String(profile.registerError || '')) && profile.registerError !== qMsg) {
            updateProfile(profile.id, { registerError: qMsg });
            profile.registerError = qMsg;
          }
          await evalProfilePort(profile.debugPort, pushJs({
            enabled: true,
            emailVerifySystemEnabled: true,
            register: false,
            registerDone: false,
            registerPausedByManager: true,
            outlookReady: false,
            outlookStatusMsg: qMsg
          }), 2000).catch(() => {});
          scheduleReadyWakeup(profile.id, nowFn() + rInt(5000, 9000));
          return;
        }
        waitingSmailProCreateIds.delete(profile.id);
        activeSmailProCreateProfileId = profile.id;
        activeSmailProCreateStartedAt = nowFn();
        try {
          await callClientOutlookFlow(profile.debugPort, { action: 'close-tab' }, 2000).catch(() => {});
          const alloc = await smailproService.allocateUniqueSmailProEmail({
            profileId: profile.id,
            profileName: profile.name || profile.id,
            password: cred.password,
            charName: profile.charName || cred.charName || '',
            serverName: profile.serverName || '',
            existingSet: existingAccounts()
          });
          if (alloc && alloc.email) {
            smailproRetryNotBefore.delete(profile.id);
            cred.username = alloc.email;
            cred.isSmailPro = true;
            cred.smailproFamily = alloc.providerFamily || 'auto';
            cred.outlookReady = true;
            pendingCreds.set(profile.id, cred);
            credentials.setPassword(profile.id, cred.password);
            updateProfile(profile.id, {
              account: cred.username,
              email: cred.username,
              generatedAccount: true,
              outlookCreated: true,
              registerError: '',
              lastAuthSyncPushAt: Date.now()
            });
          }
        } catch (err) {
          const errMsg = /^[⚠️⏳🔄🛡️]/.test(String(err.message || '').trim()) ? String(err.message) : `⚠️ SmailPro: ${err.message}`;
          if (profile.registerError !== errMsg) {
            updateProfile(profile.id, { registerError: errMsg });
            profile.registerError = errMsg;
          }
          // CRITICAL: NEVER push `register: true` without username/password!
          // Pushing `register: true` with empty creds causes bot.js to locally invent a bogus @outlook.com
          // address with `outlookReady: false`, permanently freezing the Register modal!
          await evalProfilePort(profile.debugPort, pushJs({
            enabled: true,
            emailVerifySystemEnabled: true,
            register: false,
            registerDone: false,
            registerPausedByManager: true,
            outlookReady: false,
            outlookStatusMsg: errMsg
          }), 3500).catch(() => {});
          recordSmailProRetryBackoff(profile.id, err);
          return;
        } finally {
          if (activeSmailProCreateProfileId === profile.id) {
            activeSmailProCreateProfileId = null;
            activeSmailProCreateStartedAt = 0;
          }
          kickNextWaitingSmailProCreate();
        }
      } else if (isEmailSysEnabled && !isSmailProMode && /@outlook\.com$/i.test(cred.username) && !cred.outlookReady && !cur.outlookReady) {
        let olRes = await callClientOutlookFlow(profile.debugPort, {
          action: 'ensure-signup',
          username: cred.username,
          password: cred.password,
          firstName: cred.firstName,
          lastName: cred.lastName,
          birthDay: cred.birthDay,
          birthMonth: cred.birthMonth,
          birthYear: cred.birthYear
        });
        if (olRes && !olRes.unavailable && !olRes.timeout) {
          if (olRes.status === 'email_taken') {
            cred = rotateCandidateUser(profile);
            console.log(`[AuthSync] ♻️ ${profile.name}: อีเมล Outlook ซ้ำ -> สุ่มอีเมลใหม่เป็น "${cred.username}"`);
            olRes = await callClientOutlookFlow(profile.debugPort, {
              action: 'ensure-signup',
              username: cred.username,
              password: cred.password,
              firstName: cred.firstName,
              lastName: cred.lastName,
              birthDay: cred.birthDay,
              birthMonth: cred.birthMonth,
              birthYear: cred.birthYear
            });
          }
          if (olRes?.status === 'ready') {
            cred.outlookReady = true;
            credentials.setPassword(profile.id, cred.password);
            updateProfile(profile.id, {
              account: cred.username,
              email: cred.username,
              generatedAccount: true,
              outlookCreated: true,
              registerError: '',
              lastAuthSyncPushAt: Date.now()
            });
            console.log(`[AuthSync] 📧✅ ${profile.name}: สมัครเมล Outlook "${cred.username}" ใน Client สำเร็จแล้ว -> กำลังสมัคร/ล็อกอินเข้าเกม...`);
          } else {
            await evalProfilePort(profile.debugPort, pushJs({
              enabled: true,
              emailVerifySystemEnabled: true,
              autoResumeBot: Boolean(profile.autoResumeBot),
              username: cred.username,
              password: cred.password,
              inviteCode: assignedInviteCode,
              serverName: profile.serverName || '',
              ...(profile.charName ? { shouldPushCharName: true, charName: profile.charName } : {}),
              suggestedCharName: profile.charName ? '' : (cred.charName || ''),
              register: true,
              registerDone: false,
              outlookReady: false,
              outlookStatusMsg: olRes?.message || `📧 กำลังสมัครเมล ${cred.username} ในแท็บ Outlook...`,
              autoCreateChar: true,
              generatedUser: !!cred.generatedUser
            }), 3500).catch(() => {});
            scheduleReadyWakeup(profile.id, nowFn() + 2200);
            return;
          }
        } else {
          await evalProfilePort(profile.debugPort, pushJs({
            enabled: true,
            emailVerifySystemEnabled: true,
            register: false,
            registerDone: false,
            registerPausedByManager: true,
            outlookReady: false,
            outlookStatusMsg: '⏳ กำลังเปิดแท็บสมัครเมล Outlook ในเบราว์เซอร์ (รอการตอบสนอง)...'
          }), 2500).catch(() => {});
          scheduleReadyWakeup(profile.id, nowFn() + 2500);
          return;
        }
      }

      const pushRes = await evalProfilePort(profile.debugPort, pushJs({
        enabled: true, autoResumeBot: Boolean(profile.autoResumeBot), emailVerifySystemEnabled: isEmailSysEnabled,
        username: cred.username, email: cred.username, password: cred.password, inviteCode: assignedInviteCode,
        serverName: profile.serverName || '', ...(profile.charName ? { shouldPushCharName: true, charName: profile.charName } : {}), suggestedCharName: profile.charName ? '' : (cred.charName || ''),
        register: true, registerDone: false, registerPausedByManager: false, outlookReady: true, outlookStatusMsg: '', autoCreateChar: true, generatedUser: !!cred.generatedUser,
        ...(cur.signupStep2CodeSent ? { resetSignupStep2: true } : {}),
        ...(identityChangedAt > 0 ? { forceResetAuth: true } : {})
      }), 4500);
      if (pushRes?.success && pushRes.result?.abortedByUserCreds && pushRes.result.username && pushRes.result.password) {
        credentials.setPassword(profile.id, pushRes.result.password);
        updateProfile(profile.id, {
          account: pushRes.result.username,
          autoRegister: false,
          generatedAccount: false,
          registerError: '',
          loginSyncPending: false,
          lastAuthSyncPushAt: Date.now()
        });
        pendingCreds.delete(profile.id);
        console.log(`[AuthSync] 🛡️ ${profile.name}: ยกเลิกการสร้างไอดีใหม่ เพราะพบไอดีผู้ใช้ "${pushRes.result.username}" ในเมนูบอท`);
        return;
      }
      if (pushRes?.success && pushRes.result?.success === true) {
        updateProfile(profile.id, {
          ...(profile.registerError && profile.registerError.startsWith('🛡️') ? { registerError: '' } : {}),
          lastAuthSyncPushAt: Date.now()
        });
        console.log(`[AuthSync] ${screenProxyRegisterIp ? '🛡️📝' : '📝'} ${profile.name}: ส่งคำสั่งสมัครบัญชี "${cred.username}"${assignedInviteCode ? ` (โค้ดชวน: ${assignedInviteCode})` : ''} ไปที่จอ${screenProxyRegisterIp ? ` (ผ่าน Proxy แยกจอ ${screenProxyRegisterIp})` : ''}`);
      }
      return;
    }

    if (cur.registerQueueWaiting) {
      await evalProfilePort(profile.debugPort, pushQueueOverlayJs(null), 2000);
      lastPushedQueueDigest.delete(profile.id);
    }

    // If profile.account was stored without @gmail.com (or with different casing) while the client has normalized it, silently adopt the normalized email
    if (profile.account && cur.username && isSameAccountId(cur.username, profile.account) && profile.account !== cur.username && cur.username.includes('@')) {
      updateProfile(profile.id, { account: cur.username });
      profile.account = cur.username;
    }

    const emailSettings = smailproService && typeof smailproService.loadSettings === 'function'
      ? smailproService.loadSettings()
      : { enabled: false };
    const isEmailVerificationEnabled = Boolean(emailSettings && emailSettings.enabled);
    const wantsVerifyAutomation = Boolean(
      isEmailVerificationEnabled ||
      profile.forceEmailChangeFromSmailPro ||
      profile.pendingAccountSyncEmail
    );
    const isSmailProVerifyMode = Boolean(smailproService && smailproService.getMode() === 'smailpro');
    const hasConfiguredSmailProSession = Boolean(
      !isSmailProVerifyMode ||
      emailSettings.smailproWebLoggedIn ||
      emailSettings.smailproWebCookie ||
      emailSettings.smailproApiKey
    );
    const activelyNeedsSmailProSessionNow = Boolean(
      wantsVerifyAutomation &&
      isSmailProVerifyMode &&
      !cur.verifyConfirmed &&
      (
        profile.forceEmailChangeFromSmailPro ||
        profile.pendingAccountSyncEmail ||
        cur.awaitingEmailOtp ||
        cur.inWorldVerifyOpen ||
        cur.lobbyVerifyModalOpen
      )
    );
    let smailproSessionLive = {
      ok: hasConfiguredSmailProSession,
      isLoggedIn: hasConfiguredSmailProSession,
      sessionExpired: !hasConfiguredSmailProSession,
      error: hasConfiguredSmailProSession ? '' : '⚠️ บัญชี SmailPro หลุด / เซสชันหมดอายุ! กรุณากดปุ่ม "⚙️ ตั้งค่าสมัครเมล" บน Manager เพื่อ Login SmailPro ใหม่'
    };
    if (activelyNeedsSmailProSessionNow && typeof smailproService.verifySmailProWebSessionLive === 'function') {
      smailproSessionLive = await smailproService.verifySmailProWebSessionLive({ force: false, allowTabRefresh: true }).catch(() => ({
        ok: hasConfiguredSmailProSession,
        isLoggedIn: hasConfiguredSmailProSession,
        sessionExpired: !hasConfiguredSmailProSession,
        error: '⚠️ บัญชี SmailPro หลุด / เซสชันหมดอายุ! กรุณากดปุ่ม "⚙️ ตั้งค่าสมัครเมล" บน Manager เพื่อ Login SmailPro ใหม่'
      }));
    }
    const shouldRunVerifyAutomation = Boolean(
      wantsVerifyAutomation &&
      (!isSmailProVerifyMode || smailproSessionLive.ok)
    );
    if (!shouldRunVerifyAutomation) {
      if (!profile.__outlookTabClosedOnDisable) {
        profile.__outlookTabClosedOnDisable = true;
        await callClientOutlookFlow(profile.debugPort, { action: 'close-tab' }, 1500).catch(() => {});
      }
    } else {
      profile.__outlookTabClosedOnDisable = false;
    }
    if (!cur.charRenewActive && !profile.renewInProgress) {
      if (cur.emailVerifySystemEnabled !== shouldRunVerifyAutomation) {
        await evalProfilePort(profile.debugPort, pushJs({
          emailVerifySystemEnabled: shouldRunVerifyAutomation,
          ...(wantsVerifyAutomation && !smailproSessionLive.ok && smailproSessionLive.error ? { outlookStatusMsg: smailproSessionLive.error, triggerEmailChangeNow: false } : {})
        }), 2000).catch(() => {});
      } else if (wantsVerifyAutomation && !smailproSessionLive.ok && smailproSessionLive.error) {
        await evalProfilePort(profile.debugPort, pushJs({
          emailVerifySystemEnabled: false,
          triggerEmailChangeNow: false,
          outlookStatusMsg: smailproSessionLive.error
        }), 2000).catch(() => {});
      }
    }

    const serverEmailNow = String(cur.serverAccountEmail || '').trim().toLowerCase();
    const maskedEmailNow = String(cur.verifyMaskedEmail || '').trim();

    if (cur.verifyStatusReady && typeof cur.inWorldVerifyChangeLeft === 'number' && profile.emailChangeLeft !== cur.inWorldVerifyChangeLeft) {
      updateProfile(profile.id, { emailChangeLeft: cur.inWorldVerifyChangeLeft });
      profile.emailChangeLeft = cur.inWorldVerifyChangeLeft;
    }

    // 1. Sync Verified Server Email (`cur.serverAccountEmail`) into both `ไอดีเกม (ID)` (`profile.account`) and `📧 อีเมลยืนยัน` (`profile.email`)
    // Once `change_check` / `email_check` confirms an email in Nightcamp, the account's actual login ID on the server becomes that confirmed email.
    if (cur.verifyConfirmed) {
      const confirmedMail = String(
        serverEmailNow ||
        (profile.pendingAccountSyncEmail && String(profile.pendingAccountSyncEmail).includes('@') ? profile.pendingAccountSyncEmail : '') ||
        ''
      ).trim().toLowerCase();
      if (typeof smailproService?.markProfileEmailVerified === 'function') {
        smailproService.markProfileEmailVerified(profile.id, confirmedMail);
      }
      const wasForcingConfirmedChange = Boolean(profile.forceEmailChangeFromSmailPro);
      const blockedConfirmedMsg = wasForcingConfirmedChange
        ? `⚠️ บัญชีนี้ยืนยันอีเมลไปแล้ว (${confirmedMail || maskedEmailNow || profile.account || '-'}) — เกม Nightcamp ไม่อนุญาตให้เปลี่ยนเมลหลังยืนยัน`
        : '';
      if (confirmedMail && confirmedMail.includes('@')) {
        const accountNeedsSync = String(profile.account || '').trim().toLowerCase() !== confirmedMail;
        const emailNeedsSync = !profile.forceEmailChangeFromSmailPro && String(profile.email || '').trim().toLowerCase() !== confirmedMail;
        if (accountNeedsSync || emailNeedsSync || profile.pendingAccountSyncEmail || wasForcingConfirmedChange) {
          updateProfile(profile.id, {
            account: confirmedMail,
            email: confirmedMail,
            pendingAccountSyncEmail: '',
            forceEmailChangeFromSmailPro: false,
            previousEmailBeforeRebind: '',
            ...(blockedConfirmedMsg ? { emailChangeBlockedReason: blockedConfirmedMsg } : {})
          });
          profile.account = confirmedMail;
          profile.email = confirmedMail;
          profile.pendingAccountSyncEmail = '';
          profile.forceEmailChangeFromSmailPro = false;
          profile.previousEmailBeforeRebind = '';
          if (blockedConfirmedMsg) profile.emailChangeBlockedReason = blockedConfirmedMsg;
          await evalProfilePort(profile.debugPort, pushJs({
            username: confirmedMail,
            email: confirmedMail,
            forceEmailChangeFromSmailPro: false,
            ...(blockedConfirmedMsg ? { outlookStatusMsg: blockedConfirmedMsg } : {})
          }), 2000).catch(() => {});
          if (smailproService && typeof smailproService.isKnownManagedEmail === 'function' && smailproService.isKnownManagedEmail(confirmedMail)) {
            if (typeof smailproService.recordRegisteredAccount === 'function') {
              smailproService.recordRegisteredAccount({
                profileId: profile.id,
                profileName: profile.name || profile.id,
                username: confirmedMail,
                password: pw(profile) || cur.password || '',
                email: confirmedMail,
                charName: cur.charName || profile.charName || '',
                serverName: cur.serverName || profile.serverName || ''
              });
            }
          }
          console.log(`[AuthSync] 🔄📧 ${profile.name}: ซิงก์ไอดีเกม (ID) และอีเมลยืนยันเป็น "${confirmedMail}" ตามข้อมูลบัญชีที่ยืนยันในเซิร์ฟเวอร์`);
        }
      } else if (wasForcingConfirmedChange) {
        updateProfile(profile.id, {
          forceEmailChangeFromSmailPro: false,
          previousEmailBeforeRebind: '',
          emailChangeBlockedReason: blockedConfirmedMsg
        });
        profile.forceEmailChangeFromSmailPro = false;
        profile.previousEmailBeforeRebind = '';
        profile.emailChangeBlockedReason = blockedConfirmedMsg;
        await evalProfilePort(profile.debugPort, pushJs({
          forceEmailChangeFromSmailPro: false,
          outlookStatusMsg: blockedConfirmedMsg
        }), 2000).catch(() => {});
      }
    }

    // 2. Determine whether the account can still change its verification email (1-time change before/after OTP)
    // vs. already verified / no changes left, and check SmailPro Cloud History / Registry.
    // When our Email Verification automation is OFF (and no manual SmailPro email change is pending),
    // NEVER touch the user's in-game OnlineVerify dialog, allocate emails, or mutate verification flags.
    if (wantsVerifyAutomation) {
      let profileEmailNow = String(profile.email || '').trim().toLowerCase();
      const canStillChangeEmail = Boolean(
        !cur.verifyConfirmed &&
        (cur.inWorldVerifyChangeLeft > 0 || cur.lobbyVerifyModalOpen)
      );
      const checkManagedFn = (addr) => Boolean(
        addr &&
        addr.includes('@') &&
        smailproService &&
        typeof smailproService.isKnownManagedEmail === 'function' &&
        smailproService.isKnownManagedEmail(addr)
      );
      let isProfileEmailManaged = checkManagedFn(profileEmailNow);
      let isServerEmailManaged = checkManagedFn(serverEmailNow);

      // Before treating an unverified email (e.g. from another PC or evicted to History Cloud) as unmanaged,
      // sync SmailPro Cloud History and self-heal its binding so we restore & poll OTP for the bound address.
      // CRITICAL: Skip Cloud History restore when user explicitly requested `forceEmailChangeFromSmailPro`!
      if (
        !profile.forceEmailChangeFromSmailPro &&
        isSmailProVerifyMode &&
        smailproSessionLive.ok &&
        !cur.verifyConfirmed &&
        smailproService &&
        typeof smailproService.findEmailByMaskOrHistory === 'function'
      ) {
        const preLookupTarget = String(
          serverEmailNow ||
          profileEmailNow ||
          maskedEmailNow ||
          (String(profile.account || '').includes('@') ? profile.account : '') ||
          ''
        ).trim();
        if (preLookupTarget && ((!isProfileEmailManaged && !isServerEmailManaged) || profile.userOwnEmail)) {
          const prevPreCheck = cloudHistoryCheckedByProfile.get(profile.id);
          const shouldForceCloudSync = Boolean(
            profile.userOwnEmail ||
            !prevPreCheck ||
            prevPreCheck.key !== preLookupTarget.toLowerCase() ||
            (Date.now() - prevPreCheck.checkedAt > 90 * 1000)
          );
          if (shouldForceCloudSync) {
            cloudHistoryCheckedByProfile.set(profile.id, { key: preLookupTarget.toLowerCase(), checkedAt: Date.now() });
          }
          const cloudMatch = await smailproService.findEmailByMaskOrHistory(
            preLookupTarget,
            profile.id,
            { forceSync: shouldForceCloudSync, requireManaged: true }
          ).catch(() => '');
          if (cloudMatch && cloudMatch.includes('@')) {
            const needsHeal = (
              Boolean(profile.userOwnEmail) ||
              Boolean(profile.userOtpRequired) ||
              String(profile.email || '').trim().toLowerCase() !== cloudMatch ||
              profile.emailVerifySource !== 'smailpro'
            );
            if (needsHeal) {
              updateProfile(profile.id, {
                email: cloudMatch,
                emailVerifySource: 'smailpro',
                userOwnEmail: false,
                userOtpRequired: false,
                userOtpEmail: '',
                forceEmailChangeFromSmailPro: false
              });
              profile.email = cloudMatch;
              profile.emailVerifySource = 'smailpro';
              profile.userOwnEmail = false;
              profile.userOtpRequired = false;
              profile.userOtpEmail = '';
              profile.forceEmailChangeFromSmailPro = false;
              await evalProfilePort(profile.debugPort, pushJs({
                email: cloudMatch,
                forceEmailChangeFromSmailPro: false
              }), 2000).catch(() => {});
              console.log(`[AuthSync] ☁️🔄 ${profile.name}: พบอีเมล "${cloudMatch}" ใน SmailPro Cloud History -> ผูกคืนโปรไฟล์เพื่อ Restore รับ OTP อัตโนมัติ`);
            }
            profileEmailNow = String(profile.email || cloudMatch || '').trim().toLowerCase();
            isProfileEmailManaged = checkManagedFn(profileEmailNow);
            isServerEmailManaged = checkManagedFn(serverEmailNow);
          }
        }
      }

      if (!cur.verifyStatusReady && !cur.inWorldVerifyOpen && !cur.lobbyVerifyModalOpen && (profile.forceEmailChangeFromSmailPro || !profileEmailNow)) {
      scheduleReadyWakeup(profile.id, nowFn() + 900);
    } else if (canStillChangeEmail && smailproService) {
      // Unverified account that STILL has its 1-time email change (`changeLeft > 0`):
      // If user deleted `profile.email` and clicked Save (`profile.forceEmailChangeFromSmailPro` or `!profileEmailNow`),
      // OR if `isEmailVerificationEnabled` is ON and the current email is an old unmanaged email (e.g. `@gmail.com`)
      // OR a `+` alias email while Real non-plus mode is active,
      // OR if the game rejected the candidate email (`cur.changeEmailRejected`),
      // allocate a fresh email from SmailPro, call `vf.changeSend(newEmail)` in-game, verify OTP, and sync ID!
      const disallowPlusEmail = Boolean(
        isSmailProVerifyMode &&
        smailproService &&
        typeof smailproService.isPlusAliasEmail === 'function' &&
        String(emailSettings?.smailproAddressType || 'real').trim().toLowerCase() !== 'alias'
      );
      const profileEmailHasPlusAlias = Boolean(
        disallowPlusEmail &&
        profileEmailNow &&
        smailproService.isPlusAliasEmail(profileEmailNow)
      );
      const currentEmailHasPlusAlias = Boolean(
        disallowPlusEmail &&
        (
          profileEmailHasPlusAlias ||
          (serverEmailNow && smailproService.isPlusAliasEmail(serverEmailNow)) ||
          (!profileEmailNow && !serverEmailNow && profile.account && smailproService.isPlusAliasEmail(profile.account))
        )
      );
      const alreadyHasPendingReplacement = Boolean(
        profileEmailNow &&
        isProfileEmailManaged &&
        !profileEmailHasPlusAlias &&
        (!serverEmailNow || profileEmailNow !== serverEmailNow) &&
        !cur.changeEmailRejected &&
        !profile.forceEmailChangeFromSmailPro
      );
      const needsNewSmailProAllocation = Boolean(
        profile.forceEmailChangeFromSmailPro ||
        cur.changeEmailRejected === 'taken' ||
        (isEmailVerificationEnabled && currentEmailHasPlusAlias && (cur.inWorldVerifyOpen || cur.lobbyVerifyModalOpen || cur.verifyStatusReady)) ||
        ((!profileEmailNow || (isEmailVerificationEnabled && !isProfileEmailManaged)) && !isServerEmailManaged && (cur.inWorldVerifyOpen || cur.lobbyVerifyModalOpen))
      );
      if (alreadyHasPendingReplacement) {
        if (isSmailProVerifyMode && !smailproSessionLive.ok) {
          await evalProfilePort(profile.debugPort, pushJs({
            emailVerifySystemEnabled: false,
            triggerEmailChangeNow: false,
            outlookStatusMsg: smailproSessionLive.error
          }), 2000).catch(() => {});
        } else if (String(cur.email || '').trim().toLowerCase() !== profileEmailNow || cur.forceEmailChangePending) {
          await evalProfilePort(profile.debugPort, pushJs({
            email: profileEmailNow,
            emailVerifySystemEnabled: true,
            forceEmailChangeFromSmailPro: false,
            triggerEmailChangeNow: true
          }), 2000).catch(() => {});
        }
      } else if (needsNewSmailProAllocation && (Date.now() - (lastChangeEmailAllocAt.get(profile.id) || 0) > 7000)) {
        lastChangeEmailAllocAt.set(profile.id, Date.now());
        if (smailproService.getMode() === 'smailpro' || profile.forceEmailChangeFromSmailPro) {
          if (!smailproSessionLive.ok) {
            await evalProfilePort(profile.debugPort, pushJs({
              emailVerifySystemEnabled: false,
              triggerEmailChangeNow: false,
              outlookStatusMsg: smailproSessionLive.error || '⚠️ บัญชี SmailPro หลุด! กรุณากด Login SmailPro ใหม่บน Manager ก่อนเปลี่ยนอีเมล/ยืนยัน OTP'
            }), 2500).catch(() => {});
          } else {
            const spWaitChg = getSmailProWaitState(profile.id);
            if (spWaitChg.blocked) {
              await evalProfilePort(profile.debugPort, pushJs({ outlookStatusMsg: spWaitChg.msg }), 2000).catch(() => {});
              scheduleReadyWakeup(profile.id, nowFn() + Math.min(95000, spWaitChg.waitMs) + rInt(1200, 12000));
              return;
            }
            if (isOtherProfileCreatingSmailPro(profile.id)) {
              waitingSmailProCreateIds.add(profile.id);
              await evalProfilePort(profile.debugPort, pushJs({
                outlookStatusMsg: '⏳ รอคิวสร้างเมล SmailPro (กำลังสร้างให้จออื่นอยู่ — จะเปลี่ยนเมลต่อให้อัตโนมัติ)...'
              }), 2000).catch(() => {});
              scheduleReadyWakeup(profile.id, nowFn() + rInt(5000, 9000));
              return;
            }
            waitingSmailProCreateIds.delete(profile.id);
            activeSmailProCreateProfileId = profile.id;
            activeSmailProCreateStartedAt = nowFn();
            try {
              const alloc = await smailproService.allocateUniqueSmailProEmail({
                profileId: profile.id,
                profileName: profile.name || profile.id,
                password: pw(profile) || cur.password || '',
                charName: cur.charName || profile.charName || '',
                serverName: cur.serverName || profile.serverName || '',
                existingSet: existingAccounts(),
                excludeEmails: [
                  profile.email,
                  profile.account,
                  profile.previousEmailBeforeRebind,
                  serverEmailNow
                ].filter(Boolean)
              });
              if (alloc && alloc.email) {
                smailproRetryNotBefore.delete(profile.id);
                updateProfile(profile.id, {
                  email: alloc.email,
                  forceEmailChangeFromSmailPro: false,
                  previousEmailBeforeRebind: '',
                  emailChangeBlockedReason: '',
                  userOwnEmail: false,
                  userOtpRequired: false,
                  userOtpEmail: '',
                  pendingAccountSyncEmail: alloc.email
                });
                profile.email = alloc.email;
                profile.forceEmailChangeFromSmailPro = false;
                profile.previousEmailBeforeRebind = '';
                profile.emailChangeBlockedReason = '';
                profile.userOwnEmail = false;
                profile.userOtpRequired = false;
                profile.userOtpEmail = '';
                profile.pendingAccountSyncEmail = alloc.email;
                await evalProfilePort(profile.debugPort, pushJs({
                  email: alloc.email,
                  emailVerifySystemEnabled: true,
                  forceEmailChangeFromSmailPro: false,
                  triggerEmailChangeNow: true,
                  outlookStatusMsg: `🔄 ดึงเมลใหม่จาก SmailPro (${alloc.email}) -> กำลังเปลี่ยนอีเมล & รอรับ OTP 6 หลักเพื่อซิงก์ ID...`
                }), 2500).catch(() => {});
                console.log(`[AuthSync] 📧🔄 ${profile.name}: ดึงเมลใหม่จาก SmailPro "${alloc.email}" ไปกดเปลี่ยนอีเมล (ใช้สิทธิ์เปลี่ยนเมล 1 ครั้ง) & ยืนยัน OTP เพื่อซิงก์ ID อัตโนมัติ`);
                scheduleReadyWakeup(profile.id, nowFn() + 2500);
              }
            } catch (allocErr) {
              const errMsg = /^[⚠️⏳🔄🛡️]/.test(String(allocErr?.message || '').trim()) ? String(allocErr.message) : `⚠️ SmailPro: ${allocErr?.message || allocErr}`;
              await evalProfilePort(profile.debugPort, pushJs({
                emailVerifySystemEnabled: false,
                triggerEmailChangeNow: false,
                outlookStatusMsg: errMsg
              }), 2500).catch(() => {});
              if ((allocErr?.rateLimited && allocErr?.retryAfterMs) || allocErr?.transientCdpTimeout) {
                recordSmailProRetryBackoff(profile.id, allocErr);
              }
            } finally {
              if (activeSmailProCreateProfileId === profile.id) {
                activeSmailProCreateProfileId = null;
                activeSmailProCreateStartedAt = 0;
              }
              kickNextWaitingSmailProCreate();
            }
          }
        } else {
          // Mode 1: Built-in Outlook
          const cred = getCandidateCreds(profile);
          const outlookMail = /@outlook\.com$/i.test(profileEmailNow)
            ? profileEmailNow
            : (/@outlook\.com$/i.test(cred.username) ? cred.username : (genUserId(existingAccounts()).replace(/@gmail\.com$/i, '@outlook.com')));
          const person = genPersonProfile();
          const olRes = await callClientOutlookFlow(profile.debugPort, {
            action: 'ensure-signup',
            username: outlookMail,
            password: pw(profile) || cred.password || genPassword(),
            firstName: cred.firstName || person.firstName,
            lastName: cred.lastName || person.lastName,
            birthDay: cred.birthDay || person.birthDay,
            birthMonth: cred.birthMonth || person.birthMonth,
            birthYear: cred.birthYear || person.birthYear
          });
          if (olRes?.status === 'ready') {
            if (typeof smailproService.recordAccountLocally === 'function') {
              smailproService.recordAccountLocally({
                profileId: profile.id,
                profileName: profile.name || profile.id,
                username: profile.account || outlookMail,
                password: pw(profile) || '',
                email: outlookMail,
                provider: 'builtin_outlook',
                charName: cur.charName || profile.charName || '',
                serverName: cur.serverName || profile.serverName || ''
              });
            }
            updateProfile(profile.id, {
              email: outlookMail,
              outlookCreated: true,
              userOwnEmail: false,
              userOtpRequired: false,
              pendingAccountSyncEmail: outlookMail
            });
            profile.email = outlookMail;
            profile.userOwnEmail = false;
            profile.userOtpRequired = false;
            profile.pendingAccountSyncEmail = outlookMail;
            await evalProfilePort(profile.debugPort, pushJs({
              email: outlookMail,
              emailVerifySystemEnabled: true,
              triggerEmailChangeNow: true
            }), 2500).catch(() => {});
            console.log(`[AuthSync] 📧🔄 ${profile.name}: ตัวละครยังไม่ได้ยืนยันอีเมล -> สร้างเมล Outlook จริง "${outlookMail}" ไปกดเปลี่ยนอีเมล & ยืนยัน OTP ในเกมอัตโนมัติ`);
            scheduleReadyWakeup(profile.id, nowFn() + 2500);
          }
        }
      } else if (!profileEmailNow && isServerEmailManaged && !profile.forceEmailChangeFromSmailPro) {
        updateProfile(profile.id, { email: serverEmailNow, userOwnEmail: false, forceEmailChangeFromSmailPro: false });
        profile.email = serverEmailNow;
        profile.userOwnEmail = false;
        profile.forceEmailChangeFromSmailPro = false;
        await evalProfilePort(profile.debugPort, pushJs({ email: serverEmailNow, forceEmailChangeFromSmailPro: false }), 2000).catch(() => {});
      }
    } else if (cur.verifyStatusReady && (cur.verifyConfirmed || cur.inWorldVerifyChangeLeft <= 0)) {
      // Account is ALREADY verified (`cur.verifyConfirmed === true`) OR cannot change email (`changeLeft <= 0`):
      // Search SmailPro Cloud History / Registry to see if this email belongs to our SmailPro system or the user's own personal email.
      const wasForcingChange = Boolean(profile.forceEmailChangeFromSmailPro);
      const lookupTarget = String(serverEmailNow || maskedEmailNow || profileEmailNow || profile.account || '').trim();
      const buildChangeBlockedMsg = (resolvedMail) => {
        if (!wasForcingChange) return '';
        const disp = resolvedMail || lookupTarget || '-';
        return cur.verifyConfirmed
          ? `⚠️ บัญชีนี้ยืนยันอีเมลไปแล้ว (${disp}) — เกม Nightcamp ไม่อนุญาตให้เปลี่ยนเมลหลังยืนยัน`
          : `⚠️ บัญชีนี้ใช้สิทธิ์เปลี่ยนอีเมลครบ 1 ครั้งแล้ว (${disp}) — เกมไม่อนุญาตให้เปลี่ยนเมลเพิ่ม (ระบบจะรอรับ OTP จากเมลเดิมให้)`;
      };
      let matchedSmailProMail = '';
      if (isServerEmailManaged) {
        matchedSmailProMail = serverEmailNow;
      } else if (isProfileEmailManaged && (!serverEmailNow || profileEmailNow === serverEmailNow)) {
        matchedSmailProMail = profileEmailNow;
      } else if (lookupTarget && smailproService && typeof smailproService.findEmailByMaskOrHistory === 'function') {
        const prevCheck = cloudHistoryCheckedByProfile.get(profile.id);
        const shouldForceSync = Boolean(
          profile.forceEmailChangeFromSmailPro ||
          !profileEmailNow ||
          !prevCheck ||
          prevCheck.key !== lookupTarget.toLowerCase() ||
          (Date.now() - prevCheck.checkedAt > 10 * 60 * 1000)
        );
        if (shouldForceSync) {
          cloudHistoryCheckedByProfile.set(profile.id, { key: lookupTarget.toLowerCase(), checkedAt: Date.now() });
        }
        matchedSmailProMail = await smailproService.findEmailByMaskOrHistory(
          lookupTarget,
          profile.id,
          { forceSync: shouldForceSync, requireManaged: true }
        ).catch(() => '');
      }

      if (matchedSmailProMail && matchedSmailProMail.includes('@')) {
        // Found in SmailPro Cloud History / Registry -> Normal SmailPro-managed account!
        const blockedMsg = buildChangeBlockedMsg(matchedSmailProMail);
        const nextAcc = (cur.verifyConfirmed && serverEmailNow && serverEmailNow.includes('@'))
          ? serverEmailNow
          : (cur.verifyConfirmed ? matchedSmailProMail : (profile.account || matchedSmailProMail));
        const needsProfileSave = (
          String(profile.email || '').trim().toLowerCase() !== matchedSmailProMail ||
          String(profile.account || '').trim().toLowerCase() !== String(nextAcc || '').trim().toLowerCase() ||
          Boolean(profile.userOwnEmail) !== false ||
          Boolean(profile.emailVerified) !== Boolean(cur.verifyConfirmed) ||
          profile.emailVerifySource !== 'smailpro' ||
          Boolean(profile.userOtpRequired) !== false ||
          Boolean(profile.forceEmailChangeFromSmailPro) !== false ||
          Boolean(blockedMsg && profile.emailChangeBlockedReason !== blockedMsg)
        );
        if (needsProfileSave) {
          updateProfile(profile.id, {
            account: nextAcc,
            email: matchedSmailProMail,
            emailVerified: Boolean(cur.verifyConfirmed),
            emailVerifySource: 'smailpro',
            userOwnEmail: false,
            userOtpRequired: false,
            userOtpEmail: '',
            forceEmailChangeFromSmailPro: false,
            previousEmailBeforeRebind: '',
            ...(blockedMsg ? { emailChangeBlockedReason: blockedMsg } : {})
          });
          profile.account = nextAcc;
          profile.email = matchedSmailProMail;
          profile.emailVerified = Boolean(cur.verifyConfirmed);
          profile.emailVerifySource = 'smailpro';
          profile.userOwnEmail = false;
          profile.userOtpRequired = false;
          profile.userOtpEmail = '';
          profile.forceEmailChangeFromSmailPro = false;
          profile.previousEmailBeforeRebind = '';
          if (blockedMsg) profile.emailChangeBlockedReason = blockedMsg;
          await evalProfilePort(profile.debugPort, pushJs({
            ...(cur.verifyConfirmed ? { username: nextAcc } : {}),
            email: matchedSmailProMail,
            forceEmailChangeFromSmailPro: false,
            ...(blockedMsg ? { outlookStatusMsg: blockedMsg } : {})
          }), 2000).catch(() => {});
          console.log(`[AuthSync] ☁️✅ ${profile.name}: ${blockedMsg || `พบอีเมล "${matchedSmailProMail}" ใน SmailPro Cloud History -> ซิงก์ข้อมูล ID & ดูแล OTP อัตโนมัติตามปกติ`}`);
        }
      } else if (isSmailProVerifyMode && !smailproSessionLive.ok) {
        // SmailPro Web Session is currently disconnected/logged out!
        // NEVER mark the account as `userOwnEmail: true` just because `/app/history` couldn't be synced while logged out!
        if (cur.awaitingEmailOtp || wasForcingChange) {
          await evalProfilePort(profile.debugPort, pushJs({
            outlookStatusMsg: smailproSessionLive.error || '⚠️ บัญชี SmailPro หลุด / เซสชันหมดอายุ — กรุณา Login SmailPro ใหม่บน Manager เพื่อรับรหัส OTP'
          }), 2000).catch(() => {});
        }
      } else {
        // NOT found in SmailPro Cloud History / Registry AND cannot change email (`verifyConfirmed` or `changeLeft <= 0`)
        // -> Mark as User's Own Personal Email (`userOwnEmail: true`) and alert user whenever stuck on OTP!
        const ownFullEmail = String(serverEmailNow || profileEmailNow || (String(profile.account || '').includes('@') ? profile.account : '') || '').trim().toLowerCase();
        const ownDisplayEmail = ownFullEmail || maskedEmailNow || String(profile.account || '').trim();
        const blockedMsg = buildChangeBlockedMsg(ownDisplayEmail);
        const stuckOnOtpNow = Boolean(cur.awaitingEmailOtp);
        const needsOwnMarkSave = (
          Boolean(profile.userOwnEmail) !== true ||
          Boolean(profile.emailVerified) !== Boolean(cur.verifyConfirmed) ||
          profile.emailVerifySource !== 'user_own' ||
          Boolean(profile.userOtpRequired) !== stuckOnOtpNow ||
          (ownFullEmail && String(profile.email || '').trim().toLowerCase() !== ownFullEmail) ||
          Boolean(profile.forceEmailChangeFromSmailPro) !== false ||
          Boolean(blockedMsg && profile.emailChangeBlockedReason !== blockedMsg)
        );
        if (needsOwnMarkSave) {
          updateProfile(profile.id, {
            ...(ownFullEmail ? { email: ownFullEmail } : {}),
            ...(cur.verifyConfirmed && serverEmailNow ? { account: serverEmailNow } : {}),
            emailVerified: Boolean(cur.verifyConfirmed),
            emailVerifySource: 'user_own',
            userOwnEmail: true,
            userOtpRequired: stuckOnOtpNow,
            userOtpEmail: stuckOnOtpNow ? ownDisplayEmail : '',
            forceEmailChangeFromSmailPro: false,
            previousEmailBeforeRebind: '',
            ...(blockedMsg ? { emailChangeBlockedReason: blockedMsg } : {})
          });
          if (ownFullEmail) profile.email = ownFullEmail;
          if (cur.verifyConfirmed && serverEmailNow) profile.account = serverEmailNow;
          profile.emailVerified = Boolean(cur.verifyConfirmed);
          profile.emailVerifySource = 'user_own';
          profile.userOwnEmail = true;
          profile.userOtpRequired = stuckOnOtpNow;
          profile.userOtpEmail = stuckOnOtpNow ? ownDisplayEmail : '';
          profile.forceEmailChangeFromSmailPro = false;
          profile.previousEmailBeforeRebind = '';
          if (blockedMsg) profile.emailChangeBlockedReason = blockedMsg;
          console.log(`[AuthSync] 👤📧 ${profile.name}: ${blockedMsg || `อีเมล "${ownDisplayEmail}" ยืนยันแล้ว/เปลี่ยนไม่ได้ และไม่พบใน SmailPro Cloud History -> มาร์คเป็นเมลส่วนตัวของผู้ใช้${stuckOnOtpNow ? ' (แจ้งเตือนให้ผู้ใช้ยืนยัน OTP เอง)' : ''}`}`);
        }
        if (stuckOnOtpNow) {
          await evalProfilePort(profile.debugPort, pushJs({
            ...(ownFullEmail ? { email: ownFullEmail } : {}),
            forceEmailChangeFromSmailPro: false,
            outlookStatusMsg: blockedMsg || `👤 เมลส่วนตัวของผู้ใช้ (${ownDisplayEmail}) ไม่พบใน SmailPro — กรุณากรอกรหัส OTP 6 หลักจากอีเมลของคุณ`
          }), 2000).catch(() => {});
        } else if (wasForcingChange && (ownFullEmail || blockedMsg)) {
          await evalProfilePort(profile.debugPort, pushJs({
            ...(ownFullEmail ? { email: ownFullEmail } : {}),
            forceEmailChangeFromSmailPro: false,
            ...(blockedMsg ? { outlookStatusMsg: blockedMsg } : {})
          }), 2000).catch(() => {});
        }
      }
    }
    }

    // Handle 6-digit Email OTP verification across ALL 3 places:
    // 1) In-Game World `ยืนยันอีเมล` window (#sq [data-sq="verify"] / NC.OnlineVerify)
    // 2) Sign-In Overdue Email Verification modal (.cs-modal.cs-verify)
    // 3) Sign-Up Email OTP step (NC.OnlineLobby.codeSent)
    let activeEmailForOtp = String(cur.verifySentEmail || profile.email || cur.email || cur.username || profile.account || '').trim().toLowerCase();
    // CRITICAL FIX: Verify that `activeEmailForOtp` actually matches the email shown in Nightcamp's `ยืนยันอีเมล`
    // dialog (`ส่งรหัส 6 หลักไปที่ ra***@hotmail.com แล้ว`)! If profile.email was stale/mismatched, resolve the
    // exact inbox from SmailPro Cloud History / Registry so we NEVER poll the wrong inbox while OTP sits unread!
    if (shouldRunVerifyAutomation && !profile.userOwnEmail && cur.awaitingEmailOtp && cur.verifyMaskedEmail && smailproService && typeof smailproService.findEmailByMaskOrHistory === 'function') {
      const normMask = String(cur.verifyMaskedEmail || '').trim().toLowerCase().replace(/\*\*\*/g, '•••');
      const curMasked = (activeEmailForOtp.includes('@') && typeof smailproService.maskNightcampEmail === 'function')
        ? smailproService.maskNightcampEmail(activeEmailForOtp)
        : '';
      const isMaskMismatch = Boolean(
        !activeEmailForOtp.includes('@') ||
        (normMask.includes('@') && (normMask.includes('•') || normMask.includes('*')) && curMasked && curMasked !== normMask) ||
        (normMask.includes('@') && !normMask.includes('•') && !normMask.includes('*') && activeEmailForOtp !== normMask)
      );
      if (isMaskMismatch) {
        const matched = await smailproService.findEmailByMaskOrHistory(cur.verifyMaskedEmail, profile.id).catch(() => '');
        if (matched && matched.includes('@')) {
          activeEmailForOtp = matched;
          if (String(profile.email || '').trim().toLowerCase() !== matched) {
            updateProfile(profile.id, { email: matched });
            profile.email = matched;
          }
          console.log(`[AuthSync] 🎯 ${profile.name}: จับคู่หน้าต่างยืนยัน (${cur.verifyMaskedEmail}) -> กล่องเมลจริง "${matched}"`);
        }
      }
    }
    if (shouldRunVerifyAutomation && !profile.userOwnEmail && cur.awaitingEmailOtp && activeEmailForOtp.includes('@')) {
      const isManagedBySmailPro = Boolean(
        smailproService &&
        (
          smailproService.getMode() === 'smailpro' ||
          profile.pendingAccountSyncEmail ||
          profile.emailVerifySource === 'smailpro' ||
          profile.smailproManaged ||
          (typeof smailproService.isKnownManagedEmail === 'function' && smailproService.isKnownManagedEmail(activeEmailForOtp)) ||
          !/@(outlook|hotmail|live)\.com$/i.test(activeEmailForOtp)
        )
      );
      if (isManagedBySmailPro) {
        const otpRes = await smailproService.pollOtp({
          profileId: profile.id,
          email: activeEmailForOtp,
          rejectedCode: cur.lastRejectedOtpCode || ''
        });
        if (otpRes) {
          if (otpRes.status === 'otp_found' && otpRes.otpCode) {
            await evalProfilePort(profile.debugPort, pushJs({
              otpCode: otpRes.otpCode,
              outlookStatusMsg: otpRes.message || `✅ พบรหัส OTP 6 หลัก (${otpRes.otpCode}) จาก SmailPro`
            }), 3000);
            console.log(`[AuthSync] 📨 ${profile.name}: ดึงรหัส OTP 6 หลัก (${otpRes.otpCode}) จาก SmailPro "${activeEmailForOtp}" -> ยืนยันอีเมลในเกมอัตโนมัติ`);
          } else if (otpRes.message) {
            await evalProfilePort(profile.debugPort, pushJs({
              outlookStatusMsg: otpRes.message
            }), 2500).catch(() => {});
          }
          scheduleReadyWakeup(profile.id, nowFn() + 2800);
        }
      } else if (/@(outlook|hotmail|live)\.com$/i.test(activeEmailForOtp) && profile.outlookCreated && isEmailVerificationEnabled) {
        const otpRes = await callClientOutlookFlow(profile.debugPort, {
          action: 'poll-otp',
          username: activeEmailForOtp,
          password: cur.password || pw(profile),
          rejectedCode: cur.lastRejectedOtpCode || ''
        });
        if (otpRes && !otpRes.unavailable) {
          if (otpRes.status === 'otp_found' && otpRes.otpCode) {
            await evalProfilePort(profile.debugPort, pushJs({
              otpCode: otpRes.otpCode,
              outlookStatusMsg: otpRes.message || `✅ พบรหัส OTP 6 หลัก (${otpRes.otpCode})`
            }), 3000);
            console.log(`[AuthSync] 📨 ${profile.name}: ดึงรหัส OTP 6 หลัก (${otpRes.otpCode}) จากเมล Outlook "${activeEmailForOtp}" -> ยืนยันอีเมลในเกมอัตโนมัติ`);
          }
          scheduleReadyWakeup(profile.id, nowFn() + 2800);
        }
      }
      if (cur.register && !cur.registerDone && !cur.registerError) {
        return;
      }
    }

    if (profile.account && isSameAccountId(cur.username, profile.account) && cur.register && !cur.registerDone && !cur.registerError) {
      return;
    }

    // Re-read fresh profile right before charName PULL/PUSH decisions (after any async OTP/Outlook awaits above).
    const freshSnapNow = (typeof loadProfiles === 'function' ? loadProfiles() : []).find(x => x && x.id === profile.id);
    const freshProfile = freshSnapNow || profile;
    if (freshSnapNow) profile = freshSnapNow;

    // Renew-Active Freeze Guard:
    // While Renew is active (or halted on slots_full_undeletable), NEVER pull cur.charNameCfg ("OldHero") back into
    // profiles.json, NEVER push freshProfile.charName down to Character Select, and NEVER invoke executeAutoLogin()!
    if (cur.charRenewActive || freshProfile.renewInProgress) {
      const renewNewChar = String(cur.charRenewNewChar || '').trim();
      const renewOldChar = String(cur.charRenewOldChar || '').trim();
      const curProfileChar = String(freshProfile.charName || '').trim();
      if (
        renewNewChar &&
        !isPlaceholderCharName(renewNewChar) &&
        (!renewOldChar || renewNewChar.toLowerCase() !== renewOldChar.toLowerCase()) &&
        renewNewChar !== curProfileChar
      ) {
        const nowCommit = Date.now();
        updateProfile(freshProfile.id, {
          charName: renewNewChar,
          lastCharName: renewNewChar,
          charEditedAt: nowCommit,
          charClearedAt: 0,
          lastAuthSyncPushAt: nowCommit,
          charNameManuallySet: false
        });
        freshProfile.charName = renewNewChar;
        freshProfile.lastCharName = renewNewChar;
        freshProfile.charEditedAt = nowCommit;
        freshProfile.charClearedAt = 0;
        freshProfile.lastAuthSyncPushAt = nowCommit;
        freshProfile.charNameManuallySet = false;
        if (typeof onRenewCharCommitted === 'function') {
          try {
            await Promise.resolve(onRenewCharCommitted(freshProfile.id, renewNewChar, renewOldChar)).catch(() => {});
          } catch (_) {}
        }
      }
      return;
    }

    // If the user explicitly edited the target character name inside the in-game Bot HUD, adopt it into freshProfile.charName!
    // NEVER overwrite freshProfile.charName with the currently logged-in character or Slot #1 (multi-char accounts must keep user's chosen charName!).
    // Compare charEditedAt / charLockAt against freshProfile.charEditedAt / charClearedAt (NOT only lastAuthSyncPushAt,
    // which gets bumped by unrelated Central Menu / toggle / server updates!).
    const clientCharTs = Math.max(Number(cur.charEditedAt) || 0, Number(cur.charLockAt) || 0);
    const mgrCharTs = Math.max(Number(freshProfile.charEditedAt) || 0, Number(freshProfile.charClearedAt) || 0);
    const effectiveClientCharName = (Number(cur.charLockAt) > Number(cur.charEditedAt || 0))
      ? String(cur.charLockName || '').trim()
      : String(cur.charNameCfg || '').trim();
    const clientCharEditedNewer = clientCharTs > 0 && clientCharTs > mgrCharTs;
    if (freshProfile.account && isSameAccountId(cur.username, freshProfile.account)) {
      if (clientCharEditedNewer && effectiveClientCharName !== (freshProfile.charName || '')) {
        const cleanCfgChar = (!effectiveClientCharName || !isPlaceholderCharName(effectiveClientCharName)) ? effectiveClientCharName : '';
        const adoptTs = Math.max(clientCharTs, Date.now());
        updateProfile(freshProfile.id, {
          charName: cleanCfgChar,
          charEditedAt: adoptTs,
          charClearedAt: cleanCfgChar ? 0 : adoptTs,
          charNameManuallySet: Boolean(cleanCfgChar),
          lastAuthSyncPushAt: adoptTs
        });
        freshProfile.charName = cleanCfgChar;
        freshProfile.charEditedAt = adoptTs;
        freshProfile.charClearedAt = cleanCfgChar ? 0 : adoptTs;
        freshProfile.charNameManuallySet = Boolean(cleanCfgChar);
        freshProfile.lastAuthSyncPushAt = adoptTs;
      } else if (freshProfile.charName && !clientCharEditedNewer) {
        const oldStaleChar = String(freshProfile.charName).trim();
        const shouldHealSingleChar = Boolean(
          (cur.autoClearedStaleCharName && cur.autoClearedStaleCharName.toLowerCase() === oldStaleChar.toLowerCase()) ||
          (cur.filledSlotCount === 1 && cur.charName && !isPlaceholderCharName(cur.charName) && cur.charName.toLowerCase() !== oldStaleChar.toLowerCase() && freshProfile.charNameManuallySet !== true)
        );
        if (shouldHealSingleChar) {
          const tsClear = Date.now();
          updateProfile(freshProfile.id, {
            charName: '',
            charEditedAt: tsClear,
            charClearedAt: tsClear,
            charNameManuallySet: false,
            lastAuthSyncPushAt: tsClear
          });
          freshProfile.charName = '';
          freshProfile.charEditedAt = tsClear;
          freshProfile.charClearedAt = tsClear;
          freshProfile.charNameManuallySet = false;
          freshProfile.lastAuthSyncPushAt = tsClear;
          await evalProfilePort(freshProfile.debugPort, pushJs({
            shouldPushCharName: true,
            charName: '',
            charEditedAt: tsClear,
            clearAutoClearedStaleCharName: true
          }), 2000).catch(() => {});
          console.log(`[AuthSync] 🔧 ${freshProfile.name}: ล้างชื่อตัวละครค้าง "${oldStaleChar}" (บัญชีมีตัวละครเดียว "${cur.charName || freshProfile.lastCharName || ''}") -> เข้าตัวละครอัตโนมัติ`);
        }
      }
      if (cur.inWorld && cur.charName && !isPlaceholderCharName(cur.charName) && freshProfile.lastCharName !== cur.charName) {
        updateProfile(freshProfile.id, { lastCharName: cur.charName });
        freshProfile.lastCharName = cur.charName;
      }
    }

    // If user toggled Auto-Login / Auto-Resume checkbox inside the in-game Bot HUD, adopt their toggle into the Manager profile
    const toggleTs = Number(cur.userToggledAt) || 0;
    const isClientToggleNewer = toggleTs > (Number(freshProfile.lastAuthSyncPushAt) || 0);
    if (isClientToggleNewer && (cur.enabled !== (freshProfile.autoLoginEnabled !== false) || Boolean(cur.autoResumeBot) !== Boolean(freshProfile.autoResumeBot))) {
      updateProfile(freshProfile.id, {
        autoLoginEnabled: Boolean(cur.enabled),
        autoResumeBot: Boolean(cur.autoResumeBot),
        lastAuthSyncPushAt: toggleTs
      });
      freshProfile.autoLoginEnabled = Boolean(cur.enabled);
      freshProfile.autoResumeBot = Boolean(cur.autoResumeBot);
      freshProfile.lastAuthSyncPushAt = toggleTs;
    }

    // CRITICAL: If the client is already actively inside the game world (`cur.inWorld === true`) and Manager does NOT have an explicit user-triggered `loginSyncPending`,
    // NEVER push credential overwrites that could disrupt or log out an active in-game session!
    // (When on the Character Select screen, `!cur.inWorld` lets Manager push a newly chosen target `charName` without logging out.)
    const isActuallyInWorld = cur.inWorld !== undefined ? Boolean(cur.inWorld) : Boolean(cur.inGame);
    if (isActuallyInWorld && !freshProfile.loginSyncPending && isSameAccountId(cur.username, freshProfile.account)) {
      releaseSignupProxySafe(freshProfile.id);
      return;
    }

    const shouldPushCharName = Boolean(
      !clientCharEditedNewer &&
      freshProfile.charName !== undefined &&
      Boolean(freshProfile.charName) &&
      cur.charNameCfg !== freshProfile.charName
    );

    // Only push Manager credentials to the client when Manager actually has both account and password
    if (freshProfile.account && pw(freshProfile) && (
      freshProfile.loginSyncPending ||
      !isSameAccountId(cur.username, freshProfile.account) ||
      cur.password !== pw(freshProfile) ||
      (freshProfile.serverName !== undefined && cur.serverName !== (freshProfile.serverName || '')) ||
      shouldPushCharName ||
      (!cur.userToggledAt && cur.enabled !== false && freshProfile.autoLoginEnabled !== undefined && cur.enabled !== (freshProfile.autoLoginEnabled !== false)) ||
      (freshProfile.autoResumeBot !== undefined && cur.autoResumeBot !== Boolean(freshProfile.autoResumeBot))
    )) {
      // If per-screen proxy is enabled and we are pushing new credentials (which may auto-switch to signup if account is new),
      // ensure the screen is running in its isolated proxy BrowserContext first so signup/login never leaks Home IP.
      if (freshProfile.loginSyncPending && typeof isScreenProxyEnabled === 'function' && isScreenProxyEnabled() && typeof ensureScreenProxyForRegister === 'function') {
        const pxReady = await ensureScreenProxyForRegister(freshProfile);
        if (!pxReady || !pxReady.ok || pxReady.migrated) {
          return;
        }
      }
      const pushCharTs = shouldPushCharName ? Math.max(Number(freshProfile.charEditedAt) || 0, Date.now()) : 0;
      const delivered = await evalProfilePort(freshProfile.debugPort, pushJs({
        enabled: freshProfile.autoLoginEnabled !== false,
        preserveUserToggle: !freshProfile.loginSyncPending,
        username: freshProfile.account,
        email: freshProfile.email || (String(freshProfile.account || '').includes('@') ? freshProfile.account : ''),
        password: pw(freshProfile),
        serverName: freshProfile.serverName || '',
        ...(shouldPushCharName ? { shouldPushCharName: true, charName: freshProfile.charName, charEditedAt: pushCharTs } : {}),
        autoResumeBot: Boolean(freshProfile.autoResumeBot),
        register: false,
        registerDone: true,
        registerPausedByManager: false,
        generatedUser: !!freshProfile.generatedAccount,
        ...(freshProfile.loginSyncPending ? { autoCreateChar: true } : {})
      }), 3000);
      if (delivered?.success && delivered.result?.success === true) {
        updateProfile(freshProfile.id, {
          loginSyncPending: false,
          registerError: '',
          lastAuthSyncPushAt: Date.now(),
          ...(shouldPushCharName ? { charEditedAt: pushCharTs, charClearedAt: 0 } : {})
        });
      }
    }
  }

  function resetProxyFallback() {
    const profiles = loadProfiles();
    let changed = false;
    for (const p of profiles) {
      if (p.autoRegister && (p.proxyFallbackBrowser || p.proxyRegistrationState === 'known-rejected' || p.proxyRegistrationState === 'review-required' || p.proxyRegistrationState === 'retry-pending')) {
        delete p.proxyFallbackBrowser;
        delete p.proxyRegistrationState;
        if (p.registerError && (p.registerError.includes('Proxy') || p.registerError.includes('เปลี่ยนไปสมัครผ่านหน้าเกมแทน') || p.registerError.includes('รายการสมัครยังรอตรวจสอบ'))) {
          p.registerError = '';
        }
        changed = true;
      }
    }
    if (changed) saveProfiles(profiles);
  }

  let running = false;
  let tickStartedAt = 0;
  async function tick() {
    if (running && (Date.now() - tickStartedAt < 90000)) return;
    running = true;
    tickStartedAt = Date.now();
    try {
      const all = (loadProfiles() || []).filter(Boolean);
      const profiles = all
        .filter(p => {
          if (typeof isProfileOpen === 'function') {
            if (isProfileOpen(p)) return true;
            if (proxyRegister?.hasPending?.(p.id)) return true;
            return false;
          }
          return true;
        })
        .sort((a, b) => {
          const score = (x) => {
            if (!x) return 9;
            if (x.id === activeSerialRegisterId || forceBypassQueueIds.has(x.id)) return 0;
            if (x.pendingAccountSyncEmail || x.forceEmailChangeFromSmailPro) return 1;
            if (x.autoRegister || x.loginSyncPending) return 2;
            if (!x.emailVerified && x.account) return 3;
            return 4;
          };
          return score(a) - score(b);
        });
      // Run with bounded concurrency (4) so 1 slow Outlook/SmailPro/busy screen never stalls all other screens!
      const CONCURRENCY = 4;
      let cursor = 0;
      const worker = async () => {
        while (cursor < profiles.length) {
          const idx = cursor++;
          const p = profiles[idx];
          if (!p) continue;
          try { await syncOne(p); } catch (e) {}
        }
      };
      const workerCount = Math.min(CONCURRENCY, profiles.length);
      if (workerCount > 0) {
        await Promise.all(Array.from({ length: workerCount }, () => worker()));
      }
    } finally {
      running = false;
    }
  }

  function resetProfileRegistration(profileId) {
    if (!profileId) return;
    pendingCreds.delete(profileId);
    releaseSerialRegister(profileId, { kickNext: true });
    if (inviteCodeService && typeof inviteCodeService.releaseAssignment === 'function') {
      inviteCodeService.releaseAssignment(profileId);
    }
    lastPushedQueueDigest.delete(profileId);
    forceBypassQueueIds.delete(profileId);
    forceRetryCounts.delete(profileId);
    smailproRetryNotBefore.delete(profileId);
    waitingSmailProCreateIds.delete(profileId);
    if (activeSmailProCreateProfileId === profileId) {
      activeSmailProCreateProfileId = null;
      activeSmailProCreateStartedAt = 0;
    }
    waveState.admitted.delete(profileId);
    const qIdx = waveState.queueOrder.indexOf(profileId);
    if (qIdx !== -1) waveState.queueOrder.splice(qIdx, 1);
    const entry = scheduledReadyTimers.get(profileId);
    if (entry) {
      clearTimeout(entry.timer || entry);
      scheduledReadyTimers.delete(profileId);
    }
  }

  async function forceRegisterNow(profileId) {
    const pid = String(profileId || '').trim();
    if (!pid) return { success: false, error: 'Missing profileId' };
    forceBypassQueueIds.add(pid);
    forceRetryCounts.delete(pid);
    smailproRetryNotBefore.delete(pid);
    lastPushedQueueDigest.delete(pid);
    const now = nowFn();
    const qIdx = waveState.queueOrder.indexOf(pid);
    if (qIdx !== -1) waveState.queueOrder.splice(qIdx, 1);
    waveState.admitted.set(pid, {
      slotIndex: waveState.admitted.size,
      admittedAt: now,
      readyAt: 0,
      completedAt: 0,
      timedOut: false,
      forced: true
    });
    const entry = scheduledReadyTimers.get(pid);
    if (entry) {
      clearTimeout(entry.timer || entry);
      scheduledReadyTimers.delete(pid);
    }
    const profiles = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
    const profile = profiles.find(p => p && p.id === pid);
    if (!profile) return { success: false, error: 'Profile not found' };

    // CRITICAL FIX: Always clear stale `registerError`, re-enable `autoLoginEnabled`, and re-enable `autoRegister`
    // if this profile does NOT yet have a confirmed character!
    const hasConfirmedChar = hasConfirmedProfileChar(profile);
    const existingPending = pendingCreds.get(pid);
    if (!hasConfirmedChar && (!profile.account || profile.registerError || (existingPending && !existingPending.outlookReady))) {
      pendingCreds.delete(pid);
    }
    if (!hasConfirmedChar && (!profile.autoRegister || profile.registerError || profile.autoLoginEnabled === false)) {
      updateProfile(pid, { autoRegister: true, autoLoginEnabled: true, registerError: '', lastAuthSyncPushAt: 0 });
      profile.autoRegister = true;
      profile.autoLoginEnabled = true;
      profile.registerError = '';
      profile.lastAuthSyncPushAt = 0;
    } else if (profile.registerError || profile.autoLoginEnabled === false) {
      updateProfile(pid, { registerError: '', autoLoginEnabled: true });
      profile.registerError = '';
      profile.autoLoginEnabled = true;
    }

    if (profile.debugPort) {
      await evalProfilePort(profile.debugPort, `(() => {
        // CRITICAL: Clear __pmForceRegisterNow / __pmForceRegisterNowUntil because Manager has ALREADY accepted
        // the force-register command. Leaving it true caused queryClientState() to re-trigger forceRegisterNow()
        // in an infinite loop every 2 seconds, repeatedly wiping c.register = false!
        window.__pmForceRegisterNow = false;
        window.__pmForceRegisterNowUntil = 0;
        window.__pmRegisterQueueDismissedUntil = 0;
        window.__pmRegisterPausedByManager = false;
        window.__ncLastFailedAuthKey = '';
        window.__pmOutlookFlowStatusMsg = '⚡ กำลังลัดคิวส่งข้อมูลสมัครไอดีจาก Manager...';
        try {
          const stEl = document.getElementById('p-auth-status');
          if (stEl) {
            stEl.textContent = '⚡ กำลังลัดคิวส่งข้อมูลสมัครไอดีจาก Manager...';
            stEl.style.color = '#34d399';
          }
        } catch (_) {}
        try {
          const c = JSON.parse(localStorage.getItem('pelican_auth_cfg') || '{}');
          if (c && typeof c === 'object') {
            let changed = false;
            if (c.enabled === false || c.userDisabledAutoLogin) {
              c.enabled = true;
              c.userDisabledAutoLogin = false;
              changed = true;
            }
            if (c.registerError) { c.registerError = ''; changed = true; }
            if (c.register && (!c.username || !c.password)) { c.register = false; changed = true; }
            if (c.generatedUser && !c.registerDone && !c.verifiedLoginAt && (!c.outlookReady || !c.username || !c.password)) {
              c.username = '';
              c.password = '';
              c.register = false;
              c.outlookReady = false;
              changed = true;
            }
            if (changed) {
              localStorage.setItem('pelican_auth_cfg', JSON.stringify(c));
              if (window.__authConfig && typeof window.__authConfig === 'object') {
                Object.assign(window.__authConfig, c);
              }
            }
          }
        } catch (_) {}
        if (typeof window.__setPmRegisterQueueOverlay === 'function') {
          window.__setPmRegisterQueueOverlay(null);
        } else {
          const old = document.getElementById('pm-register-queue-overlay');
          if (old) old.remove();
        }
        return { success: true };
      })()`, 2500).catch(() => {});

      // Guarantee immediate execution even if `syncOne(pid)` is currently in-flight from tick()!
      if (syncInFlight.has(pid)) {
        pendingImmediateResync.add(pid);
      } else {
        setImmediate(() => {
          const fresh = (typeof loadProfiles === 'function' ? loadProfiles() : []).find(x => x && x.id === pid) || profile;
          syncOne(fresh).catch(() => {});
        });
      }
      scheduleReadyWakeup(pid, now + 900);
    }
    console.log(`[AuthSync] ⚡ ลัดคิวสมัครไอดีทันที (ไม่ต้องรอคิว): ${profile.name || pid}`);
    return {
      success: true,
      profileId: pid,
      profileName: profile.name || pid,
      message: `⚡ สั่งบอทลัดคิวสมัครไอดีให้ ${profile.name || pid} ทันทีแล้ว!`
    };
  }

  async function forceRegisterAllWaiting() {
    const all = (typeof loadProfiles === 'function' ? loadProfiles() : []) || [];
    const targets = all.filter(p => {
      if (!p || !p.id || hasConfirmedProfileChar(p)) return false;
      const openNow = typeof isProfileOpen === 'function' ? isProfileOpen(p) : Boolean(p.debugPort);
      if (!openNow) return false;
      return Boolean(p.autoRegister || waveState.queueOrder.includes(p.id) || (!p.account && !pw(p)));
    });
    const results = await Promise.allSettled(targets.map(p => forceRegisterNow(p.id)));
    const count = results.filter(r => r.status === 'fulfilled' && r.value?.success).length;
    return { success: true, count, total: targets.length };
  }

  function start() {
    if (proxyRegister?.isEnabled?.()) {
      try { resetProxyFallback(); } catch (_) {}
    }
    setTimeout(() => { tick(); setInterval(tick, SYNC_MS); }, 8000);
  }

  function resetAllPendingRegistrations() {
    pendingCreds.clear();
    if (inviteCodeService && typeof inviteCodeService.releaseAllAssignments === 'function') {
      inviteCodeService.releaseAllAssignments();
    }
    forceBypassQueueIds.clear();
    forceRetryCounts.clear();
    smailproRetryNotBefore.clear();
    waitingSmailProCreateIds.clear();
    activeSmailProCreateProfileId = null;
    activeSmailProCreateStartedAt = 0;
  }

  return {
    start,
    tick,
    syncOne,
    forceRegisterNow,
    forceRegisterAllWaiting,
    resetProxyFallback,
    resetProfileRegistration,
    resetAllPendingRegistrations,
    getRegisterQueueSnapshot,
    getWaveSettings,
    setWaveSettings
  };
}

module.exports = { createAuthSync, genUserId, genPassword, genCharName, isPlaceholderCharName };
