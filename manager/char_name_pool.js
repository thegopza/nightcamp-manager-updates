// manager/char_name_pool.js — Massive Authentic MMORPG Character Name Generator (English RPG, Anime, Thai Cool, Thai Funny, Thai Cute/Food, Real Nicknames)
// Designed so ~92%+ of generated names are pure, human-like handles with ZERO robotic trailing numbers (e.g. DarkLord, ShadowReign, คมดาบราตรี, หมูกรอบชีส, KuroKaze, พี่บาสสายฟาร์ม)
'use strict';

const crypto = require('crypto');

const rInt = (min, max) => crypto.randomInt(min, max + 1);
const pickOne = arr => arr[crypto.randomInt(0, arr.length)];

const CHAR_NAME_POOL = {
  // 1. Iconic English Dark Fantasy / MMORPG / Competitive Handles (zero numbers)
  epicEnglish: [
    'DarkLord', 'ShadowKing', 'Nightmare', 'BloodMoon', 'DeathKnight', 'SoulReaper', 'DragonBorn', 'FrostBite',
    'HellFire', 'BlackRose', 'IronWill', 'StormBorn', 'VoidWalker', 'PhantomX', 'CrimsonEdge', 'ShadowReign',
    'DarkEmperor', 'KingSlayer', 'DoomBringer', 'NightRaven', 'ZeroBlood', 'BlackFrost', 'SoulBreaker', 'AbyssWalker',
    'DeathGaze', 'GrimReaper', 'FallenAngel', 'DarkPaladin', 'GhostRider', 'ShadowBane', 'BloodFang', 'VenomStrike',
    'IronFist', 'ThunderGod', 'FlameHeart', 'FrostQueen', 'SilverWolf', 'GoldenLion', 'Valkyrie', 'Excalibur',
    'Ragnarok', 'Nemesis', 'Obsidian', 'Vortex', 'Eclipse', 'Nocturne', 'Requiem', 'Leviathan', 'Fenrir', 'Azrael',
    'Lucifer', 'Hades', 'Ares', 'Odin', 'Loki', 'Chronos', 'Orion', 'Sirius', 'Aether', 'Zephyr',
    'Malakor', 'Draven', 'Kaelen', 'Valenor', 'Morgrim', 'Dreadthorn', 'AshenThrone', 'UmbraStalker', 'ShadowVane',
    'VoidGaze', 'PhantomRogue', 'ShadeWraith', 'DuskHaze', 'CryptShade', 'NecroBlaze', 'BloodRune', 'SoulEater',
    'NexusBlade', 'StormForge', 'ApexVoid', 'RuinStorm', 'FatalRune', 'DarkPulse', 'GoreStrike', 'VoidCrusader',
    'OmenShield', 'RunePlate', 'ApexPaladin', 'NoxViper', 'GloomStalker', 'EbonShroud', 'VenomWhisper', 'DeathMark',
    'ShadeStride', 'NightPiercer', 'WraithStep', 'FatalEclipse', 'NetherWeaver', 'ManaSurge', 'VoidMancer', 'HexFire',
    'ChaosGlyph', 'EmberRune', 'EclipseMage', 'GaleSniper', 'ThornWood', 'SilentArrow', 'PhantomShot', 'ViperScope',
    'SkyDrift', 'HeartPiercer', 'TrueFlight', 'ShadowBow', 'StarFury', 'EbonCrest', 'DoomStrike', 'DawnBreaker',
    'DuskBlade', 'HellHound', 'BloodKnight', 'IronWolf', 'CyberGhost', 'NeonViper', 'SilentBlade', 'CrimsonKing',
    'FrostLord', 'ShadowFang', 'DarkKnight', 'ChaosLord', 'DemonKing', 'DragonLord', 'StormKing', 'FlameLord',
    'IceQueen', 'MoonKnight', 'SunKing', 'StarLord', 'WarLord', 'OverLord', 'BlackKnight', 'WhiteWolf',
    'RedDragon', 'BlueFlame', 'GoldCrown', 'DarkSoul', 'LostSoul', 'ColdHeart', 'WildWolf', 'LoneWolf',
    'MadKing', 'GhostBlade', 'SpiritWolf', 'ArcaneMage', 'HolyKnight', 'SwiftArrow', 'QuickShot', 'FlashStrike',
    'DeadEye', 'IronClaw', 'SteelFang', 'BlazeFury', 'FrostFury', 'DarkMatter', 'SuperNova', 'StarDust',
    'MoonLight', 'NightFall', 'DayBreak', 'SunRise', 'SunSet', 'WindWalker', 'FireStorm', 'IceStorm',
    'DarkStorm', 'BloodStorm', 'ShadowWalker', 'PhantomEdge', 'DeathBlaze', 'VoidWhisper', 'StormBreaker', 'CrownBreaker',
    'ThroneHunter', 'ShadowReaper', 'NightSlayer', 'ChaosSlayer', 'GrimSoul', 'IronFang', 'BloodHunter', 'NightWalker',
    'MysticKing', 'LordInferno', 'SilentViper', 'BlackThorn', 'CinderFall', 'DarkStar', 'DawnBringer', 'DuskFall',
    'RavenWood', 'SilverWind', 'StarFall', 'StarLight', 'WindRunner', 'WinterFell', 'ShadowBlade', 'BloodReaper',
    'FrostMage', 'FlameKnight', 'DarkHunter', 'VoidKnight', 'StormArcher', 'NightHunter', 'SoulKnight', 'GhostHunter'
  ],

  // 2. Classic RPG / Mythic / Game Character Single-Word Handles (unique aesthetic, zero numbers)
  fantasySingle: [
    'Aetheris', 'Aethelgard', 'Alarion', 'Aldebaran', 'Alistair', 'Amaranth', 'Andromeda', 'Arcturus', 'Aurelius',
    'Balthazar', 'Beowulf', 'Caelum', 'Caladbolg', 'Calypso', 'Cassian', 'Celestia', 'Celestine', 'Corvus', 'Cygnus',
    'Daedalus', 'Durandal', 'Eclipsia', 'Eldritch', 'Elowen', 'Elysium', 'Emberlyn', 'Endymion', 'Erebus', 'Evangeline',
    'Faelan', 'Galahad', 'Galatea', 'Gideon', 'Glacier', 'Grimshaw', 'Gwyneth', 'Halcyon', 'Hawthorne', 'Heimdall',
    'Helios', 'Hyperion', 'Ignis', 'Illidan', 'Ilyana', 'Infernis', 'Isolde', 'Kallisto', 'Kestrel', 'Korvath',
    'Lancelot', 'Liora', 'Lorcan', 'Lucian', 'Luminary', 'Lunaris', 'Lycoris', 'Lysander', 'Maverick', 'Meliodas',
    'Meridian', 'Mirage', 'Morpheus', 'Morrigan', 'Nebula', 'Nereus', 'Noctis', 'Nyxaria', 'Oberon', 'Odyssey',
    'Ophidian', 'Oracle', 'Orpheus', 'Pandora', 'Paragon', 'Pendragon', 'Persephone', 'Phantasm', 'Polaris', 'Prometheus',
    'Quicksilver', 'Regulus', 'Rhiannon', 'Rosalind', 'Rowan', 'Seraphim', 'Seraphina', 'Serenity', 'Solstice', 'Sovereign',
    'Stellaria', 'Sylvanas', 'Tempest', 'Thalia', 'Thanatos', 'Thorne', 'Tristan', 'Valen', 'Valeria', 'Vanguard',
    'Vespera', 'Valkor', 'Vortigern', 'Wanderer', 'Wisteria', 'Wrathion', 'Xander', 'Xenovia', 'Yggdrasil', 'Zephyrus',
    'Zephiron', 'Zorander', 'Caspian', 'Riven', 'Sylas', 'Kayn', 'Yone', 'Yasuo', 'Akali', 'Ahri', 'Vayne',
    'Jinx', 'Caitlyn', 'Ezreal', 'Senna', 'Darius', 'Garen', 'Aatrox', 'Viego', 'Katarina', 'Talon', 'Pyke',
    'Thresh', 'Jhin', 'Kaisa', 'Xayah', 'Rakan', 'Lillia', 'Kindred', 'Rengar', 'Fiora', 'Irelia', 'Camille',
    'Aurora', 'Briar', 'Naafiri', 'Nilah', 'Zeri', 'Viktor', 'Jayce', 'Ekko', 'Arthas', 'Jaina', 'Thrall',
    'Tyrande', 'Anduin', 'Varian', 'Maiev', 'Uther', 'Medivh', 'Khadgar', 'Ysera', 'Onyxia', 'Ragnaros',
    'Sephiroth', 'Noctis', 'Dante', 'Vergil', 'Alucard', 'Griffith', 'Auron', 'Tidus', 'Zidane', 'Squall', 'Balthier',
    'Kaelis', 'Vaelor', 'Drakkon', 'Xelion', 'Theron', 'Dorian', 'Kiran', 'Vexis', 'Solara', 'Nyxen', 'Cromoz', 'Valkyr'
  ],

  // 3. Popular Anime / Japanese / Korean RPG Names (zero numbers)
  animeNames: [
    'Kirito', 'Asuna', 'Itachi', 'Kakashi', 'Sasuke', 'Madara', 'Minato', 'Obito', 'Shisui', 'Naruto',
    'Zoro', 'Shanks', 'Luffy', 'Sabo', 'Sanji', 'Gojo', 'Sukuna', 'Toji', 'Megumi', 'Yuji',
    'Tanjiro', 'Zenitsu', 'Rengoku', 'Giyu', 'Tengen', 'Shinobu', 'Akaza', 'Inosuke', 'Nezuko', 'Muichiro',
    'Levi', 'Mikasa', 'Eren', 'Killua', 'Hisoka', 'Kurapika', 'Jinwoo', 'Igris', 'Beru', 'Rimuru',
    'Diablo', 'Ainz', 'Albedo', 'Kenshin', 'Ichigo', 'Byakuya', 'Kenpachi', 'Ulquiorra', 'Grimmjow', 'Aizen',
    'Rukia', 'Renji', 'Asta', 'Yami', 'Kaneki', 'Kurogane', 'Masamune', 'Muramasa', 'Musashi', 'Nobunaga',
    'Yukimura', 'Hanzo', 'Genji', 'Raiden', 'YaeMiko', 'Kazuha', 'Zhongli', 'Childe', 'Diluc', 'Ayaka',
    'Keqing', 'Ganyu', 'HuTao', 'Furina', 'Arlecchino', 'Kafka', 'Acheron', 'Jingliu', 'Saitama', 'Genos',
    'Frieren', 'Stark', 'Himmel', 'Akatsuki', 'Amaterasu', 'Susanoo', 'Tsukuyomi', 'Izanagi', 'Kamui', 'Raikiri',
    'Chidori', 'Bankai', 'Zangetsu', 'KuroNeko', 'ShiroNeko', 'YukiHime', 'KazeMaru', 'HoshiZora', 'Akane', 'Haruka',
    'Kaito', 'Hayate', 'Fubuki', 'Tatsumaki', 'Sakura', 'Hinata', 'Mizuki', 'Kaede', 'Kagura', 'Kaguya',
    'Hotaru', 'Hibiki', 'Setsuna', 'Shion', 'Yozora', 'Aozora', 'Ryuusei', 'Hakuryu', 'Suisei', 'Tsubasa',
    'Kazuma', 'Subaru', 'Rudeus', 'Makima', 'Denji', 'Chihiro', 'Chisato', 'Gintoki', 'Hanabi', 'Haruki',
    'Hikari', 'Hikaru', 'Himari', 'Hiroto', 'Hyuga', 'Inazuma', 'Izumi', 'Kagami', 'Kanade', 'Kaori',
    'Kasumi', 'Katana', 'Kazuki', 'Kohaku', 'Kokoro', 'Kotori', 'Kurama', 'Kurisu', 'Kuroha', 'Kuroko',
    'Kyoko', 'Makoto', 'Mikoto', 'Misaki', 'Mitsuki', 'Miyabi', 'Miyuki', 'Momiji', 'Nagisa', 'Nanami',
    'Naraku', 'Natsuki', 'Nozomi', 'Rinne', 'Ryomen', 'Ryujin', 'Ryuko', 'Sabito', 'Satoru', 'Satsuki',
    'Shikamaru', 'Shirayuki', 'Shizuku', 'Shoto', 'Souma', 'Suzaku', 'Tachibana', 'Takumi', 'Tamamo', 'Tatsumi',
    'Tsubaki', 'Tsukasa', 'Tsukimi', 'Uchiha', 'Usagi', 'Yamato', 'Yashiro', 'Yuichi', 'Yukari', 'Yukino', 'Yuzuki'
  ],

  // 4. RPG Compound Building Blocks (90 x 90 = 8,100 authentic zero-number DarkLord-style names!)
  rpgPrefix: [
    'Dark', 'Shadow', 'Blood', 'Night', 'Frost', 'Flame', 'Storm', 'Void', 'Chaos', 'Demon',
    'Dragon', 'Ghost', 'Phantom', 'Crimson', 'Silver', 'Golden', 'Iron', 'Steel', 'Black', 'White',
    'Abyss', 'Grim', 'Dread', 'Silent', 'Swift', 'Wild', 'Lone', 'Fallen', 'Lost', 'Holy',
    'Arcane', 'Mystic', 'Lunar', 'Solar', 'Astral', 'Cyber', 'Neon', 'Venom', 'Nether', 'Ashen',
    'Ebon', 'Runic', 'Cursed', 'Fierce', 'Savage', 'Fatal', 'Lethal', 'Cold', 'Frozen', 'Blaze',
    'Thunder', 'Razor', 'Dusk', 'Dawn', 'Ember', 'Gloom', 'Shade', 'Blight', 'Doom', 'Ruin',
    'Wrath', 'Divine', 'Royal', 'Grand', 'Prime', 'Apex', 'Omega', 'Alpha', 'Zero', 'Nova',
    'Star', 'Moon', 'Sun', 'Sky', 'Wind', 'Ice', 'Fire', 'Death', 'Soul', 'Spirit',
    'Hell', 'Evil', 'Mad', 'Red', 'Blue', 'Jade', 'Ruby', 'Onyx', 'Amber', 'Velvet'
  ],
  rpgNoun: [
    'Lord', 'King', 'Queen', 'Prince', 'Knight', 'Paladin', 'Slayer', 'Reaper', 'Hunter', 'Walker',
    'Stalker', 'Rogue', 'Blade', 'Edge', 'Sword', 'Fang', 'Claw', 'Wing', 'Heart', 'Soul',
    'Spirit', 'Wraith', 'Demon', 'Dragon', 'Wolf', 'Raven', 'Crow', 'Viper', 'Tiger', 'Lion',
    'Hawk', 'Falcon', 'Phoenix', 'Drake', 'Griffin', 'Titan', 'Mage', 'Wizard', 'Witch', 'Warlock',
    'Priest', 'Monk', 'Ranger', 'Archer', 'Sniper', 'Ninja', 'Samurai', 'Ronin', 'Shogun', 'Viking',
    'Spartan', 'Templar', 'Warden', 'Keeper', 'Breaker', 'Bringer', 'Weaver', 'Caster', 'Seeker', 'Strider',
    'Rider', 'Master', 'Boss', 'Legend', 'Hero', 'Fury', 'Rage', 'Strike', 'Shot', 'Arrow',
    'Flame', 'Frost', 'Storm', 'Thunder', 'Moon', 'Star', 'Crown', 'Throne', 'Shield', 'Rune',
    'Curse', 'Pulse', 'Whisper', 'Echo', 'Vortex', 'Bane', 'Mark', 'Guard', 'Watch', 'Crest'
  ],

  // 5. Japanese Compound Building Blocks
  jpPrefix: ['Kuro', 'Shiro', 'Aka', 'Ao', 'Yami', 'Hoshi', 'Tsuki', 'Kaze', 'Yuki', 'Hana', 'Ryu', 'Kage', 'Sora', 'Mizu', 'Kami', 'Oni', 'Neko', 'Inu', 'Tora', 'Saku'],
  jpSuffix: ['Kaze', 'Gami', 'Maru', 'Hime', 'Sama', 'Kun', 'Chan', 'Blade', 'Fang', 'Wolf', 'Fox', 'Soul', 'Moon', 'Star', 'Edge', 'Mist', 'Snow', 'Rain', 'Sky', 'Neko'],

  // 6. Authentic Thai Cool / Dark / Epic MMORPG Names (zero numbers)
  thaiCoolFull: [
    'อัศวินทมิฬ', 'ราชันย์เงา', 'ราชันย์มังกร', 'เจ้าชายเงา', 'จ้าวแห่งเงา', 'เงารัตติกาล', 'คมดาบไร้เงา', 'คมดาบมังกร',
    'ดาบคู่ไร้พ่าย', 'ยมทูตไร้เงา', 'มัจจุราชเงา', 'ผู้พิทักษ์เงา', 'นักล่ารัตติกาล', 'นักล่าอสูร', 'นักล่ามังกร', 'นักล่าเงา',
    'จอมมารทมิฬ', 'จอมเวทพเนจร', 'จอมทัพเดียวดาย', 'จอมโจรเงา', 'อัศวินราตรี', 'อัศวินหมอกดำ', 'พยัคฆ์เมฆา', 'พยัคฆ์ขาว',
    'พยัคฆ์ทมิฬ', 'มังกรฟ้า', 'มังกรเพลิง', 'มังกรน้ำแข็ง', 'มังกรหลับใหล', 'วิหคอัสนี', 'วิหคเพลิง', 'เพลิงกัลป์',
    'เพลิงพิโรธ', 'สายฟ้าทมิฬ', 'สายฟ้าฟาด', 'อัสนีทมิฬ', 'อัสนีบาต', 'จันทราสีเลือด', 'จันทรคราส', 'สุริยันจันทรา',
    'เงาจันทร์', 'ศรจันทรา', 'เนตรเหยี่ยว', 'หมาป่าเดียวดาย', 'หมาป่าสีเงิน', 'หมาป่าทมิฬ', 'จิ้งจอกเก้าหาง', 'จิ้งจอกเงิน',
    'เสือสมิง', 'กิเลนเพลิง', 'เทพสงคราม', 'เทพกระบี่', 'เทพธนู', 'เทพสายฟ้า', 'กระบี่ไร้ใจ', 'กระบี่เมฆา',
    'หมอกรัตติกาล', 'พายุคลั่ง', 'พายุหิมะ', 'คมเขี้ยวหิมะ', 'เปลวไฟสีคราม', 'ผู้คุมวิญญาณ', 'ผู้เฝ้ามองดาว', 'เงาไร้ลักษณ์',
    'นักรบพเนจร', 'นักดาบพเนจร', 'พรานล่าเงา', 'สายลมรัตติกาล', 'ดาราพเนจร', 'เมฆาพเนจร', 'ห้วงดารา', 'ประกายดาวตก',
    'ขุนพลไร้พ่าย', 'เจ้าพายุ', 'ราชาปีศาจ', 'ราชินีน้ำแข็ง', 'ธิดาจันทรา', 'บุตรแห่งสายลม', 'มือสังหารเงา', 'ดาบมารทมิฬ',
    'เกราะเหล็กดำ', 'คมมีดสายลม', 'นักบุญสายเทา', 'พญายม', 'เทพมรณะ', 'ราชสีห์ทองคำ', 'เหยี่ยวรัตติกาล', 'คมดาบเงา',
    'จ้าวพยัคฆ์', 'ราชันย์ราตรี', 'พายุจันทรา', 'อัศวินรัตติกาล', 'นักล่าจันทรา', 'คมดาบโลหิต', 'เงาทมิฬ', 'เหมันต์สีดำ',
    'ราชันย์เพลิง', 'เจ้าชายราตรี', 'อัศวินสีเงิน', 'นักรบมังกร', 'ดาบศักดิ์สิทธิ์', 'หอกสายฟ้า', 'ธนูจันทรา', 'จอมเวททมิฬ'
  ],
  thaiCoolA: [
    'ราชันย์', 'อัศวิน', 'จอมมาร', 'จอมเวท', 'จอมโจร', 'จอมทัพ', 'นักล่า', 'นักรบ', 'นักดาบ', 'นักธนู',
    'พราน', 'ขุนพล', 'เทพ', 'เจ้าชาย', 'เจ้าหญิง', 'ราชา', 'ราชินี', 'คมดาบ', 'กระบี่', 'ศร',
    'หอก', 'เงา', 'เพลิง', 'พายุ', 'สายฟ้า', 'อัสนี', 'มังกร', 'พยัคฆ์', 'หมาป่า', 'จิ้งจอก',
    'วิหค', 'เหยี่ยว', 'อินทรี', 'ราชสีห์', 'ยมทูต', 'มัจจุราช', 'ผู้พิทักษ์', 'มือสังหาร', 'เนตร', 'หมอก'
  ],
  thaiCoolB: [
    'ทมิฬ', 'เงา', 'ราตรี', 'รัตติกาล', 'มังกร', 'เพลิง', 'น้ำแข็ง', 'หิมะ', 'สายฟ้า', 'อัสนี',
    'เมฆา', 'วายุ', 'จันทรา', 'ดารา', 'สุริยัน', 'สีเลือด', 'สีเงิน', 'สีทอง', 'สีคราม', 'เดียวดาย',
    'พเนจร', 'ไร้เงา', 'ไร้พ่าย', 'ไร้ใจ', 'คลั่ง', 'พิโรธ', 'ต้องสาป', 'สวรรค์', 'อสูร', 'ปีศาจ',
    'วิญญาณ', 'หมอกดำ', 'ปลายฟ้า', 'โลหิต', 'มรณะ', 'นิรันดร์', 'ตะวัน', 'สายลม', 'เหมันต์', 'อัคคี'
  ],

  // 7. Authentic Thai Funny / RO Culture / Street Gamer Names (zero numbers)
  thaiFunnyFull: [
    'ฮีลไม่ทัน', 'เหยียบใบกุด', 'ตีบวกแตกอีก', 'ตีบวกทีไรเจ๊ง', 'หิวชาบู', 'นอนรอชุบ', 'ยืมเงินหน่อย', 'ลืมพกปั๊ม',
    'ยาหมดอดตี', 'มานาหมดกดนั่ง', 'ไม่ใช่โปรแต่กาก', 'วิ่งดิรอไร', 'ตัวตึงดึงดาว', 'ตัวตึงมาแบก', 'ยืนงงในดงมอน', 'นอนรอเดอะแบก',
    'พรีสสายทุบ', 'เมจสายเคาะ', 'ฮันสายหลับ', 'ไนท์สายยืนงง', 'โจรสายวิ่งหนี', 'พรีสหล่อบอกด้วย', 'อาชีพแบกขยะ', 'พ่อค้าของแพง',
    'พ่อค้าพเนจร', 'ขอใบชุบทีพี่', 'ขอการ์ดใบเดียว', 'เกลือเรียกพี่', 'ดวงดีกี่โมง', 'ฟาร์มยันหว่าง', 'ตีมอนจนหลับ', 'แอบบอทที่ทำงาน',
    'หัวหน้าไม่รู้', 'สายชิลไม่รีบ', 'ของมันต้องมี', 'เดินหลงในป่า', 'ง่วงตอนตีสอง', 'ตื่นมาฟาร์ม', 'เสี่ยสั่งลุย', 'เด็กวัดสายเวท',
    'กำนันสายแทงค์', 'ขอทางหน่อยคับ', 'รักสงบจบที่ค่าย', 'ฟาร์มเงียบๆ', 'หลับในไฟแดง', 'พระเอกลิเก', 'เกือบตึงแล้ว', 'วัยรุ่นสร้างตัว',
    'ยัยตัวร้าย', 'มือพี่เย็นจัง', 'หิวหมูกระทะ', 'อยากกินส้มตำ', 'ขอตังซื้อยา', 'อย่าแย่งมอนผม', 'สายฟรีมีอยู่จริง', 'แอบเมียมาเล่น',
    'พี่ครับขอตี้', 'ว่างงานมาฟาร์ม', 'หล่อแต่จน', 'รวยแต่เกลือ', 'ตีมอนเอาสังคม', 'เดินเล่นในแมพ', 'สายชิลตีมอน', 'ขี้เกียจเดิน',
    'ง่วงนอนมาก', 'หิวข้าวแล้ว', 'ปวดหลังมาก', 'วัยรุ่นปวดหลัง', 'ลุงข้างบ้าน', 'ป้าข้างห้อง', 'เด็กติดเกม', 'โสดจีบได้',
    'คนหล่อขอผ่าน', 'คนสวยใจดี', 'คนธรรมดา', 'ตีมอนไปวันๆ', 'ชีวิตติดฟาร์ม', 'นักฟาร์มสายชิล', 'คนเดิมเพิ่มเติม', 'เกือบหล่อแล้ว',
    'สายฟาร์มมืด', 'ไม่เน้นตีเน้นคุย', 'ง่วงแต่ยังไหว', 'ขอเงินซื้อของ', 'รอแจกของฟรี', 'เดินช้าแต่ถึง'
  ],

  // 8. Cute / Food / Pet Names (Thai + English, zero numbers)
  thaiCuteFood: [
    'หมูกรอบ', 'หมูสามชั้น', 'กะเพราหมูกรอบ', 'ไข่เจียวหมูสับ', 'ไข่ดาวไม่สุก', 'ชาไทยหวานน้อย', 'ชาไทยไม่หวาน', 'ชานมไข่มุก',
    'โกโก้ปั่น', 'นมสดคาราเมล', 'มัทฉะลาเต้', 'ขนมปังปิ้ง', 'ยำแซลมอน', 'แซลมอนดอง', 'ยำไก่กรอบ', 'ทาโกะยากิ',
    'ซาลาเปาไส้ครีม', 'ลูกชิ้นปิ้ง', 'เฉาก๊วยนมสด', 'เต้าหู้นมสด', 'น้ำผึ้งมะนาว', 'ทุเรียนหมอนทอง', 'ปังเย็นนมสด', 'โรตีใส่ไข่',
    'ต้มยำกุ้ง', 'ผัดไทยกุ้งสด', 'ไก่ทอดหาดใหญ่', 'ต้าวแมวส้ม', 'แมวอ้วนกลม', 'แมวเหมียวพุงป่อง', 'แมวน้อยคอยรัก', 'น้องตังเม',
    'โมจินุ่มนิ่ม', 'พุดดิ้งนมสด', 'บราวนี่อุ่น', 'พีชโซดา', 'คุกกี้เนยสด', 'แพนเค้กน้ำผึ้ง', 'ต้าวหมีขี้เซา', 'กระต่ายจันทร์',
    'ปุยเมฆนุ่ม', 'ปุยนุ่นสีขาว', 'ไอติมวนิลา', 'โดนัทเคลือบ', 'ก้อนหิมะนุ่ม', 'ลูกอมรสพีช', 'ต้าวหมูกรอบ', 'ฉลามตกใจ',
    'หมีพูห์กินจุ', 'เป็ดน้อยสีเหลือง', 'ชิบะอ้วน', 'คอร์กี้ขาสั้น', 'แพนด้าง่วง', 'เพนกวินน้อย', 'จิ้งจอกส้ม', 'กระรอกน้อย',
    'หมูอ้วนงอแง', 'ลูกอมรสโซดา', 'ชาเขียวนมสด', 'ข้าวปั้นแซลมอน', 'ข้าวเหนียวหมูปิ้ง', 'ปาท่องโก๋', 'ขนมครกใบเตย', 'บัวลอยไข่หวาน'
  ],
  englishCute: [
    'MochiMochi', 'TofuChan', 'LatteArt', 'BrownSugar', 'MilkTea', 'BobaMilk', 'MatchaLatte', 'HoneyToast',
    'LittleBear', 'SleepyCat', 'FluffyFox', 'SoftMochi', 'SweetPeach', 'MintChoco', 'SugarPlum', 'CottonCloud',
    'ChocoPuff', 'BabyPanda', 'TinyBunny', 'CaramelPuff', 'VanillaSky', 'BerryCream', 'ButterToast', 'PuddingPop',
    'WaffleCat', 'CookieBear', 'Marshmallow', 'Croissant', 'Macaron', 'Tiramisu', 'Cappuccino', 'Espresso',
    'Cinnamon', 'Blueberry', 'Strawberry', 'PeachyKeen', 'CozyKitten', 'NekoMimi', 'ShibaInu', 'SnowyMochi',
    'MochiPuff', 'HoneyBun', 'PixelMint', 'BabyPeach', 'LittleToast', 'MintyKitten', 'MatchaNeko', 'SakuraMochi'
  ],

  // 9. Authentic Thai Real-Player Nicknames & Gamer Tags (zero numbers)
  thaiRealNick: [
    'น้องมิ้นท์', 'น้องพลอย', 'น้องมายด์', 'น้องฟ้า', 'น้องแพรว', 'น้องเบลล์', 'น้องน้ำ', 'น้องนิ้ง', 'น้องครีม', 'น้องบีม',
    'น้องมุก', 'น้องปาล์ม', 'น้องเนย', 'น้องเกรซ', 'น้องโบว์', 'น้องพิม', 'น้องฝน', 'น้องเพลง', 'น้องเฟิร์น', 'น้องกิ๊ฟ',
    'พี่บาส', 'พี่แบงค์', 'พี่บอล', 'พี่บูม', 'พี่เบนซ์', 'พี่ต้น', 'พี่เต้', 'พี่กอล์ฟ', 'พี่กัน', 'พี่นนท์',
    'พี่นัท', 'พี่โอ๊ต', 'พี่โอม', 'พี่ท็อป', 'พี่ฟลุ๊ค', 'พี่มาร์ค', 'พี่ปอนด์', 'พี่วิน', 'พี่เฟิร์ส', 'พี่เจ',
    'เฮียแบงค์', 'เฮียบาส', 'เฮียต้น', 'เฮียกอล์ฟ', 'เฮียปอนด์', 'เฮียท็อป', 'เจ๊พลอย', 'เจ๊มิ้นท์', 'เจ๊เบลล์', 'เจ๊ฝน',
    'คุณชายบีม', 'คุณหนูพลอย', 'คุณชายมาร์ค', 'คุณหนูมิ้นท์', 'นายบาส', 'นายต้น', 'นายนนท์', 'นายนัท', 'นายกอล์ฟ'
  ],
  thaiNickRoot: [
    'บาส', 'แบงค์', 'บอล', 'บูม', 'เบนซ์', 'ต้น', 'เต้', 'กอล์ฟ', 'กัน', 'นนท์', 'นัท', 'โอ๊ต', 'โอม', 'ท็อป',
    'ฟลุ๊ค', 'มาร์ค', 'ปอนด์', 'วิน', 'เฟิร์ส', 'เจ', 'บีม', 'อาร์ม', 'ไนท์', 'มอส', 'ต้า', 'คิว', 'พีท', 'เปา',
    'มิ้นท์', 'พลอย', 'มายด์', 'ฟ้า', 'แพรว', 'เบลล์', 'น้ำ', 'นิ้ง', 'ครีม', 'มุก', 'ปาล์ม', 'เนย', 'เกรซ', 'โบว์', 'พิม', 'ฝน', 'เฟิร์น'
  ],
  thaiNickTail: ['สายฟาร์ม', 'สายชิล', 'สายลุย', 'สายเวท', 'สายบู๊', 'คุง', 'จัง', 'ซ่า', 'คนเดิม', 'พเนจร', 'ตัวตึง', 'ขี้เซา', 'โซโล่', 'น้อย', 'เทพ'],
  engNick: [
    'Bank', 'Boom', 'Beam', 'Win', 'First', 'Nut', 'Gun', 'Pond', 'Dome', 'Earth', 'Mix', 'Mind', 'Ice', 'Mild',
    'Nam', 'Fon', 'Cream', 'View', 'Ton', 'Pete', 'Fluke', 'Mark', 'Top', 'Off', 'Ohm', 'Arm', 'Bas', 'Jay',
    'Kao', 'Mew', 'Nine', 'Pang', 'Ploy', 'Praew', 'Toey', 'June', 'Fah', 'Ning', 'Kwan', 'Mook', 'Bow', 'Gift',
    'Oat', 'New', 'Pim', 'Pao', 'Tae', 'Aum', 'Max', 'Keng', 'Korn', 'Palm', 'Pat', 'Petch', 'Poom', 'Sun',
    'Tan', 'Wave', 'Film', 'Frame', 'Ink', 'May', 'Min', 'Nan', 'Oak', 'Safe', 'Time', 'Tor', 'Art', 'Ball',
    'Bell', 'Benz', 'Best', 'Boat', 'Book', 'Bright', 'Champ', 'Dear', 'Dew', 'Dream', 'Fame', 'Fern', 'Folk',
    'Golf', 'Grace', 'Great', 'Guy', 'Jame', 'Jane', 'Jeff', 'Joe', 'Joy', 'Ken', 'Kong', 'Meen', 'Milk', 'Mint',
    'Moss', 'Nice', 'Nick', 'Night', 'Noey', 'Note', 'Oil', 'Aon', 'Pae', 'Pam', 'Peak', 'Pear', 'Perth', 'Ping',
    'Prim', 'Punch', 'Saint', 'Sea', 'Smile', 'Snow', 'Stamp', 'Tay', 'Team', 'Ten', 'Title', 'Tong', 'Toy', 'Zee'
  ],
  engNickPrefix: ['Real', 'Its', 'Iam', 'Just', 'Nong', 'Pee', 'Hia', 'Jae', 'Lord', 'King', 'Mr', 'Lil', 'lnw', 'The'],
  engNickTag: ['Za', 'Kung', 'Kub', 'Chan', 'Kun', 'Sama', 'TH', 'BKK', 'GG', 'Solo', 'Chill', 'Pro', 'VIP', 'Gaming', 'Play', 'X', 'Z']
};

const usedGlobalCharNames = new Set();

function genCharName(existingSet, minLen = 4, maxLen = 14) {
  const P = CHAR_NAME_POOL;
  // Weighted authentic patterns: ~94% ZERO numbers, rich balance of DarkLord-style English RPG, Anime, Thai Cool, Thai Funny, Cute/Food & Real Thai handles!
  const weightedGenerators = [
    // Iconic English RPG / DarkLord style (heavy weight!)
    () => pickOne(P.epicEnglish),
    () => pickOne(P.epicEnglish),
    () => pickOne(P.epicEnglish),
    () => {
      const a = pickOne(P.rpgPrefix);
      const b = pickOne(P.rpgNoun);
      return a.toLowerCase() === b.toLowerCase() ? '' : (a + b);
    },
    () => {
      const a = pickOne(P.rpgPrefix);
      const b = pickOne(P.rpgNoun);
      return a.toLowerCase() === b.toLowerCase() ? '' : (a + b);
    },
    () => {
      const a = pickOne(P.rpgPrefix);
      const b = pickOne(P.rpgNoun);
      return a.toLowerCase() === b.toLowerCase() ? '' : (a + b);
    },
    // Classic Fantasy / Mythic / LoL / WoW / FF Single-Word Handles
    () => pickOne(P.fantasySingle),
    () => pickOne(P.fantasySingle),
    // Anime / Japanese RPG Names & Compounds
    () => pickOne(P.animeNames),
    () => pickOne(P.animeNames),
    () => pickOne(P.jpPrefix) + pickOne(P.jpSuffix),
    // Thai Cool / Dark / Epic MMORPG Names
    () => pickOne(P.thaiCoolFull),
    () => pickOne(P.thaiCoolFull),
    () => {
      const a = pickOne(P.thaiCoolA);
      const b = pickOne(P.thaiCoolB);
      return a === b ? '' : (a + b);
    },
    () => {
      const a = pickOne(P.thaiCoolA);
      const b = pickOne(P.thaiCoolB);
      return a === b ? '' : (a + b);
    },
    // Thai Funny / RO / Nightcamp Culture Names
    () => pickOne(P.thaiFunnyFull),
    () => pickOne(P.thaiFunnyFull),
    // Cute / Food / Pet Names (Thai & English)
    () => pickOne(P.thaiCuteFood),
    () => pickOne(P.englishCute),
    // Real Thai Nicknames & Stylish Gamer Tags (zero random digits!)
    () => pickOne(P.thaiRealNick),
    () => pickOne(P.thaiNickRoot) + pickOne(P.thaiNickTail),
    () => pickOne(P.engNickPrefix) + pickOne(P.engNick),
    () => pickOne(P.engNick) + pickOne(P.engNickTag),
    // Rare tasteful stylistic flair (~4%): e.g. xDarkLord, iNoctis, ShadowKingX, KiritoSama (still NO ugly random digits!)
    () => pickOne(['x', 'i', 'z']) + pickOne(P.fantasySingle),
    () => pickOne(P.animeNames) + pickOne(['Kun', 'Chan', 'Sama', 'X', 'Z', 'TH'])
  ];

  for (let i = 0; i < 140; i++) {
    let name = String(pickOne(weightedGenerators)() || '').trim();
    const codeUnitLen = name.length;
    const spreadLen = [...name].length;
    const low = name.toLowerCase();
    if (
      spreadLen >= minLen &&
      spreadLen <= maxLen &&
      codeUnitLen <= Math.min(15, maxLen + 2) &&
      /^[\u0E00-\u0E7FA-Za-z0-9]+$/.test(name) &&
      low !== 'traveler' &&
      !usedGlobalCharNames.has(low) &&
      !(existingSet && existingSet.has(low))
    ) {
      usedGlobalCharNames.add(low);
      return name;
    }
  }
  // Last-resort clean compound fallback (still zero ugly digits!)
  const fallback = (pickOne(P.rpgPrefix) + pickOne(P.rpgNoun)).slice(0, maxLen);
  usedGlobalCharNames.add(fallback.toLowerCase());
  return fallback;
}

module.exports = { CHAR_NAME_POOL, genCharName };
