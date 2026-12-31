// Production-ready configuration, 5-track roster, 4 unique characters + 6 vehicles (incl. 2 Special), Cup Championship & persistent save store

export type TrackId = "pantai" | "hutan" | "kawah" | "salju" | "ngarai";
export type DifficultyId = "easy" | "normal" | "hard";
export type CharacterId = "turbo" | "karang" | "kiko" | "luna";
export type VehicleId = "turbo" | "besi" | "hantu" | "gesit" | "naga" | "roket";
export type GameModeId = "arcade" | "cup";
export type QualityId = "high" | "medium" | "low";
export type TouchSteerMode = "buttons" | "joystick";
export type ItemType = "boost" | "boost3" | "missile" | "tnt" | "oil" | "shield" | "storm";

export function isMobileTouchDevice(): boolean {
  if (typeof window === "undefined") return false;
  const coarse = !!window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  const anyCoarse = !!window.matchMedia && window.matchMedia("(any-pointer: coarse)").matches;
  const touchPts = typeof navigator !== "undefined" && (navigator.maxTouchPoints || 0) > 0;
  const smallViewport = Math.min(window.innerWidth || 9999, window.innerHeight || 9999) <= 900;
  return coarse || (anyCoarse && smallViewport) || (touchPts && smallViewport);
}

export const ALL_ITEMS: ItemType[] = ["boost", "boost3", "missile", "tnt", "oil", "shield", "storm"];

export interface TrackSpanDef {
  tStart: number;
  tEnd: number;
  style: string;
  waterY?: number;
}

export interface TrackDef {
  id: TrackId;
  name: string;
  icon: string;
  subtitle: string;
  width: number;
  samples: number;
  pts: [number, number, number][]; // [x, z, y]
  ramps: [number, number, number][]; // [sampleIdx, height, halfWidthSamples]
  pads: number[]; // normalized t in [0..1]
  ice: number[]; // normalized t in [0..1] slippery ice zones
  boxes: number[]; // normalized t in [0..1]
  bridges?: TrackSpanDef[];
  tunnels?: TrackSpanDef[];
  waters?: TrackSpanDef[];
  dustColor: number;
  skyZenith: number;
  skyMid: number;
  skyHorizon: number;
  sunGlow: number;
  sunColor: number;
  sunIntensity: number;
  sunDir: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  fogColor: number;
  fogDensity: number;
  reliefAmp: number;
  surfaceType: "asphalt" | "dirt" | "volcanic" | "snow" | "canyon";
}

export const TRACK_LIST: TrackDef[] = [
  {
    id: "pantai",
    name: "Pantai Bekicot",
    icon: "🏖️",
    subtitle: "Teluk Tropis · Mercusuar · Gapura Kapal",
    width: 22,
    samples: 220,
    pts: [
      [0, -90, 0], [70, -80, 1.5], [110, -40, 3.0], [105, 20, 4.0],
      [60, 55, 2.5], [10, 45, 1.0], [-40, 60, 2.0], [-90, 40, 3.0],
      [-110, -20, 1.5], [-70, -70, 0.5],
    ],
    ramps: [[52, 1.7, 7], [116, 2.5, 8]],
    pads: [0.22, 0.62],
    ice: [],
    boxes: [0.08, 0.20, 0.33, 0.46, 0.58, 0.71, 0.84, 0.94],
    dustColor: 0xe6d199,
    skyZenith: 0x145cb3,
    skyMid: 0x46aee8,
    skyHorizon: 0xdff0fb,
    sunGlow: 0xffebc2,
    sunColor: 0xfff0cc,
    sunIntensity: 2.45,
    sunDir: [95, 78, 52],
    hemiSky: 0xbce6ff,
    hemiGround: 0x8a7450,
    fogColor: 0x9bd6f2,
    fogDensity: 0.00085,
    reliefAmp: 1.25,
    surfaceType: "asphalt",
  },
  {
    id: "hutan",
    name: "Rimba Jamur",
    icon: "🍄",
    subtitle: "Hutan Hujan · Jamur Raksasa · Kunang-Kunang",
    width: 20,
    samples: 220,
    pts: [
      [0, -95, 0.5], [68, -85, 2.0], [112, -35, 6.0], [108, 30, 9.0],
      [72, 82, 6.5], [18, 108, 4.0], [-45, 112, 6.0], [-98, 80, 8.0],
      [-82, 28, 4.5], [-25, 35, 2.5], [25, 15, 1.5], [-20, -28, 1.0],
      [-88, -25, 2.0], [-105, -68, 1.2], [-55, -92, 0.5],
    ],
    ramps: [[46, 1.8, 7], [148, 2.7, 8]],
    pads: [0.18, 0.50, 0.80],
    ice: [],
    boxes: [0.06, 0.16, 0.28, 0.40, 0.54, 0.66, 0.78, 0.90],
    dustColor: 0xc2a378,
    skyZenith: 0x1d6870,
    skyMid: 0x4ea894,
    skyHorizon: 0xd9f2c8,
    sunGlow: 0xffeeb0,
    sunColor: 0xffeab3,
    sunIntensity: 2.25,
    sunDir: [85, 92, -48],
    hemiSky: 0xdff7d8,
    hemiGround: 0x4f3d28,
    fogColor: 0x8bc9ad,
    fogDensity: 0.00105,
    reliefAmp: 2.2,
    surfaceType: "dirt",
  },
  {
    id: "kawah",
    name: "Kawah Panas",
    icon: "🌋",
    subtitle: "Kaldera Vulkanik · Danau Magma · Gapura Obsidian",
    width: 18,
    samples: 220,
    pts: [
      [0, -90, 0], [56, -84, 2.0], [96, -45, 5.5], [78, 0, 8.5],
      [100, 40, 6.5], [56, 68, 2.5], [12, 45, 0.5], [-34, 68, 3.5],
      [-78, 45, 6.0], [-68, 0, 2.5], [-100, -34, 1.0], [-50, -62, 0],
    ],
    ramps: [[58, 1.8, 7], [138, 2.5, 7]],
    pads: [0.18, 0.55],
    ice: [],
    boxes: [0.06, 0.18, 0.30, 0.42, 0.54, 0.66, 0.78, 0.90],
    dustColor: 0x726a6c,
    skyZenith: 0x130a24,
    skyMid: 0x3b1c3e,
    skyHorizon: 0xff7a34,
    sunGlow: 0xff9b45,
    sunColor: 0xffb88c,
    sunIntensity: 2.15,
    sunDir: [92, 68, -60],
    hemiSky: 0xffc69e,
    hemiGround: 0x3a1820,
    fogColor: 0x452238,
    fogDensity: 0.00125,
    reliefAmp: 1.15,
    surfaceType: "volcanic",
  },
  {
    id: "salju",
    name: "Puncak Salju",
    icon: "❄️",
    subtitle: "Puncak Alpen · Zona Es Licin · Hujan Salju",
    width: 19,
    samples: 220,
    pts: [
      [0, -90, 0], [56, -84, 3.0], [96, -45, 7.0], [78, 0, 11.0],
      [100, 40, 14.0], [56, 68, 10.0], [12, 45, 6.0], [-34, 68, 4.0],
      [-78, 45, 2.0], [-68, 0, 0], [-100, -34, 1.0], [-50, -62, 0],
    ],
    ramps: [[64, 1.9, 7], [108, 2.7, 8]],
    pads: [0.15, 0.70],
    ice: [0.42, 0.52],
    boxes: [0.06, 0.18, 0.30, 0.42, 0.54, 0.66, 0.78, 0.90],
    dustColor: 0xf4f9ff,
    skyZenith: 0x2b6cb0,
    skyMid: 0x76b8e8,
    skyHorizon: 0xebf6ff,
    sunGlow: 0xfff8e6,
    sunColor: 0xf2f8ff,
    sunIntensity: 2.40,
    sunDir: [95, 88, 65],
    hemiSky: 0xeaf6ff,
    hemiGround: 0x526b85,
    fogColor: 0xd0e8f8,
    fogDensity: 0.00095,
    reliefAmp: 1.55,
    surfaceType: "snow",
  },
  {
    id: "ngarai",
    name: "Ngarai Tirta",
    icon: "🌉",
    subtitle: "Trek Panjang · 2 Terowongan · 2 Jembatan · Arung Air",
    width: 21,
    samples: 420,
    pts: [
      [-20, -192, 8.0],
      [60, -192, 8.4],
      [138, -176, 10.2],
      [194, -124, 11.8],
      [216, -48, 11.2],
      [176, 16, 13.0],
      [222, 80, 14.8],
      [190, 150, 13.2],
      [122, 188, 11.4],
      [46, 196, 12.2],
      [-28, 174, 10.4],
      [-70, 118, 4.8],
      [-36, 58, 0.64],
      [-68, -4, 0.62],
      [-132, 18, 0.64],
      [-188, 66, 3.6],
      [-226, 8, -9.8],
      [-218, -66, -9.2],
      [-184, -124, 3.8],
      [-196, -176, 12.8],
      [-136, -202, 14.6],
      [-80, -196, 11.2],
    ],
    ramps: [
      [142, 2.3, 8],
      [288, 1.8, 7],
      [364, 2.1, 7],
    ],
    pads: [0.152, 0.450, 0.630, 0.774, 0.968],
    ice: [],
    boxes: [0.04, 0.12, 0.23, 0.31, 0.42, 0.52, 0.61, 0.70, 0.78, 0.86, 0.92, 0.97],
    bridges: [
      { tStart: 0.105, tEnd: 0.200, style: "suspension", waterY: 0.76 },
      { tStart: 0.885, tEnd: 0.960, style: "stone", waterY: 0.76 },
    ],
    tunnels: [
      { tStart: 0.395, tEnd: 0.505, style: "cavern" },
      { tStart: 0.724, tEnd: 0.843, style: "aqua", waterY: 0.74 },
    ],
    waters: [
      { tStart: 0.580, tEnd: 0.676, style: "shallow", waterY: 0.74 },
    ],
    dustColor: 0xd4a97a,
    skyZenith: 0x134e8e,
    skyMid: 0x3b9bd4,
    skyHorizon: 0xfae2c3,
    sunGlow: 0xffd79a,
    sunColor: 0xffe9c2,
    sunIntensity: 2.45,
    sunDir: [110, 86, 45],
    hemiSky: 0xcbe8ff,
    hemiGround: 0x7a5738,
    fogColor: 0xb4d7e6,
    fogDensity: 0.00055,
    reliefAmp: 3.2,
    surfaceType: "canyon",
  },
];

export const PANTAI_TRACK_DEF = TRACK_LIST[0];

export function getTrackById(id: string): TrackDef {
  return TRACK_LIST.find((t) => t.id === id) || TRACK_LIST[0];
}

export const CUP_POINTS = [9, 6, 3, 1];

export interface CharacterStat {
  topMul: number;
  accelMul: number;
  turnMul: number;
  chargeMul: number;
  wallMul: number;
  spinMul: number;
}

export type CharacterMood =
  | "select"
  | "startBoost"
  | "boost"
  | "trick"
  | "taunt"
  | "hit"
  | "win"
  | "lose";

export type CharacterAnimStyle = "pro" | "pirate" | "shinobi" | "astro";

export interface CharacterPersonality {
  epithet: string;
  styleLabel: string;
  introQuote: string;
  flairColor: number;
  flairColor2: number;
  animStyle: CharacterAnimStyle;
  barks: Record<CharacterMood, string[]>;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  icon: string;
  tagline: string;
  shortTrait: string;
  modelFile: string;
  accentHex: number;
  defaultVehicleId: VehicleId;
  mass: number;
  stat: CharacterStat;
  bars: { SPD: number; ACC: number; DRF: number };
  personality: CharacterPersonality;
}

export interface VehicleDef {
  id: VehicleId;
  name: string;
  icon: string;
  tagline: string;
  shortTrait: string;
  modelFile: string;
  chassisHex: number;
  noseHex: number;
  flameHex: number;
  boostHex: number;
  scale: number;
  mass: number;
  translucentGhost?: boolean;
  special?: boolean;
  specialBadge?: string;
  stat: CharacterStat;
  bars: { SPD: number; ACC: number; DRF: number };
}

export interface CombinedKartSpec {
  stat: CharacterStat;
  mass: number;
  scale: number;
  bars: { SPD: number; ACC: number; DRF: number };
}

export const BEKICOT_CHARACTERS: CharacterDef[] = [
  {
    id: "turbo",
    name: "Turbo",
    icon: "🏁",
    tagline: "Pembalap #7 · Seimbang untuk semua trek",
    shortTrait: "Seimbang",
    modelFile: "models/char_turbo.glb",
    accentHex: 0xef4444,
    defaultVehicleId: "turbo",
    mass: 1.0,
    stat: { topMul: 1.0, accelMul: 1.0, turnMul: 1.0, chargeMul: 1.0, wallMul: 1.0, spinMul: 1.0 },
    bars: { SPD: 3, ACC: 3, DRF: 3 },
    personality: {
      epithet: "Si Juara Pantang Mundur",
      styleLabel: "Energik · Pro Racer",
      introQuote: "Ayo gaspol! Nomor 7 nggak pernah kasih kendor!",
      flairColor: 0xef4444,
      flairColor2: 0xfbbf24,
      animStyle: "pro",
      barks: {
        select: ["Siap tancap gas!", "Nomor 7 siap juara!", "Yuk, kita balapan!"],
        startBoost: ["START SEMPURNA! GASPOL!", "Melesat duluan, teman-teman!"],
        boost: ["WOOHOO! KENCENG BANGET!", "TURBO MAKSIMAL!", "YEAAAH! TERUS MELAJU!"],
        trick: ["LIHAT GAYAKU DI UDARA!", "GAYA JUARA 360°!", "MANTAP! GAYA PRO!"],
        taunt: ["Permisi, mau lewat dulu!", "Posisi satu milikku!", "Nggak bisa ngejar, kan?!"],
        hit: ["Aduh! Tenang, kejar lagi!", "Hei! Jangan main curang dong!", "Waduh, hampir aja!"],
        win: ["JUARA SATU! Nomor 7 memang tak terkalahkan!", "WOOHOO! Podium teratas lagi!"],
        lose: ["Hufft... lain kali aku pasti menang!", "Tunggu pembalasanku di ronde berikutnya!"],
      },
    },
  },
  {
    id: "karang",
    name: "Kapten Karang",
    icon: "🏴‍☠️",
    tagline: "Bajak Laut · Top speed tinggi & tahan tabrakan",
    shortTrait: "Berat & Kuat",
    modelFile: "models/char_karang.glb",
    accentHex: 0xf59e0b,
    defaultVehicleId: "besi",
    mass: 1.14,
    stat: { topMul: 1.03, accelMul: 0.94, turnMul: 0.95, chargeMul: 0.96, wallMul: 0.74, spinMul: 0.80 },
    bars: { SPD: 5, ACC: 2, DRF: 2 },
    personality: {
      epithet: "Raja Ombak Pulau Bekicot",
      styleLabel: "Gagah · Bajak Laut",
      introQuote: "Hoho! Minggir bocah, kapal Kapten mau lewat!",
      flairColor: 0xfacc15,
      flairColor2: 0xf97316,
      animStyle: "pirate",
      barks: {
        select: ["HOHO! Angkat sauh!", "Siap taklukkan trek!", "Ayo berlayar, kru!"],
        startBoost: ["HOHO! ANGIN BURITAN!", "MAJU PENUH! MERIAM SIAP!"],
        boost: ["ARRR! KENCANG BAGAI BADAI!", "HOHOHO! MINGGIR SEMUA!", "OMBAK BESAR DATANG!"],
        trick: ["ARRR! KAPTEN TERBANG!", "HOHO! AKROBAT BAJAK LAUT!", "LIHAT MERIAM TERBANG INI!"],
        taunt: ["Hahaha! Makan tuh debu!", "Minggir bocah, Kapten lewat!", "Ketinggalan jauh, nak!"],
        hit: ["ARGH! Siapa yang berani?!", "Grrr! Cangkang emas Kapten!", "Awas kau nanti, bocah!"],
        win: ["BWAHAHAHA! Harta dan piala milik Kapten Karang!", "Tak ada yang bisa menumbangkan Raja Ombak!"],
        lose: ["GRRR! Ini pasti gara-gara angin buruk!", "Awas saja! Kapten tak pernah menyerah!"],
      },
    },
  },
  {
    id: "kiko",
    name: "Kiko",
    icon: "🥷",
    tagline: "Shinobi Rimba · Tikungan tajam & drift tercepat",
    shortTrait: "Master Drift",
    modelFile: "models/char_kiko.glb",
    accentHex: 0x10b981,
    defaultVehicleId: "hantu",
    mass: 0.92,
    stat: { topMul: 0.97, accelMul: 1.04, turnMul: 1.09, chargeMul: 1.14, wallMul: 1.10, spinMul: 1.06 },
    bars: { SPD: 2, ACC: 4, DRF: 5 },
    personality: {
      epithet: "Bayangan Rimba Jamur",
      styleLabel: "Tenang · Shinobi",
      introQuote: "Cepat seperti angin, senyap di setiap tikungan.",
      flairColor: 0x10b981,
      flairColor2: 0x86efac,
      animStyle: "shinobi",
      barks: {
        select: ["Hmph. Tugas diterima.", "Fokus setajam katana.", "Seperti angin rimba."],
        startBoost: ["Jurus kilat... mulai!", "Langkah pertama menentukan."],
        boost: ["Secepat kilat!", "Hiyah! Angin menyertai!", "Bayangan tak terkejar."],
        trick: ["Teknik bayangan udara!", "Lompatan shinobi!", "Sempurna. Tanpa cela."],
        taunt: ["Terlalu lambat.", "Bayanganku pun tak kau kejar.", "Celahmu terlalu terbuka."],
        hit: ["Cih... lengah sesaat!", "Hm. Tidak akan terulang.", "Bukan masalah besar."],
        win: ["Misi selesai dengan sempurna. Hormatku.", "Kecepatan tanpa disiplin hanyalah angin kosong."],
        lose: ["Kekalahan ini jadi latihan berharga.", "Hmph... aku harus mempertajam jurusku lagi."],
      },
    },
  },
  {
    id: "luna",
    name: "Luna",
    icon: "🚀",
    tagline: "Astro Racer · Akselerasi kosmik paling galak",
    shortTrait: "Aksel Cepat",
    modelFile: "models/char_luna.glb",
    accentHex: 0x38bdf8,
    defaultVehicleId: "gesit",
    mass: 0.96,
    stat: { topMul: 0.99, accelMul: 1.09, turnMul: 1.02, chargeMul: 1.04, wallMul: 0.94, spinMul: 0.96 },
    bars: { SPD: 3, ACC: 5, DRF: 4 },
    personality: {
      epithet: "Penjelajah Bintang Ceria",
      styleLabel: "Ceria · Astro Racer",
      introQuote: "Wihii! Siap meluncur melampaui kecepatan cahaya~!",
      flairColor: 0x38bdf8,
      flairColor2: 0xe879f9,
      animStyle: "astro",
      barks: {
        select: ["Wihii~ ayo berangkat!", "Roket siap meluncur! ✨", "Yey! Main bareng bintang!"],
        startBoost: ["3-2-1... MELUNCUR~!", "WOOOSH! Kecepatan cahaya!"],
        boost: ["WIHII~! BINTANG JATUH!", "HYPERDRIVE AKTIF~ ✨", "KENCENG BANGET, YEY!"],
        trick: ["YEEEY! ZERO GRAVITY~!", "Muter-muter di angkasa! ✨", "Wihii, lihat bintangnya!"],
        taunt: ["Dadah~ lewat dulu ya! ✨", "Hehe, kena deh~!", "Sampai jumpa di garis finis~"],
        hit: ["Waaa! Bintangnya muter~!", "Aduhduh, pusing nih~!", "Eh?! Kok nabrak sih~!"],
        win: ["YEEEY! Menang sampai ke galaksi! ✨🚀", "Wihii~ Luna bintang paling terang hari ini!"],
        lose: ["Huwaa~ roketnya kehabisan bintang...", "Nggak apa-apa, nanti meluncur lebih kencang lagi~!"],
      },
    },
  },
];

export function pickCharacterBark(char: CharacterDef, mood: CharacterMood): string {
  const list = char.personality.barks[mood];
  if (!list || list.length === 0) return char.personality.introQuote;
  return list[Math.floor(Math.random() * list.length)];
}

export const BEKICOT_VEHICLES: VehicleDef[] = [
  {
    id: "turbo",
    name: "Aero Formula",
    icon: "🏎️",
    tagline: "Chassis aerodinamis seimbang di semua lintasan",
    shortTrait: "Seimbang",
    modelFile: "models/kart_turbo.glb",
    chassisHex: 0xc81e1e,
    noseHex: 0xf59e0b,
    flameHex: 0x38bdf8,
    boostHex: 0x38bdf8,
    scale: 1.0,
    mass: 1.0,
    stat: { topMul: 1.0, accelMul: 1.0, turnMul: 1.0, chargeMul: 1.0, wallMul: 1.0, spinMul: 1.0 },
    bars: { SPD: 3, ACC: 3, DRF: 3 },
  },
  {
    id: "besi",
    name: "Tank Besi",
    icon: "🛡️",
    tagline: "Bumper baja berat · Tahan dinding & benturan",
    shortTrait: "Tahan Banting",
    modelFile: "models/kart_besi.glb",
    chassisHex: 0x3b4454,
    noseHex: 0xf97316,
    flameHex: 0xff9f1c,
    boostHex: 0xffb04a,
    scale: 1.06,
    mass: 1.16,
    stat: { topMul: 1.01, accelMul: 0.90, turnMul: 0.94, chargeMul: 0.94, wallMul: 0.56, spinMul: 0.70 },
    bars: { SPD: 4, ACC: 2, DRF: 2 },
  },
  {
    id: "hantu",
    name: "Phantom GT",
    icon: "👻",
    tagline: "Sayap ringan · Charge drift & sudut belok super",
    shortTrait: "Drift Pro",
    modelFile: "models/kart_hantu.glb",
    chassisHex: 0x4c1d95,
    noseHex: 0xc084fc,
    flameHex: 0xc26bff,
    boostHex: 0xc26bff,
    scale: 0.98,
    mass: 0.94,
    translucentGhost: true,
    stat: { topMul: 0.97, accelMul: 1.04, turnMul: 1.09, chargeMul: 1.16, wallMul: 1.16, spinMul: 1.12 },
    bars: { SPD: 2, ACC: 4, DRF: 5 },
  },
  {
    id: "gesit",
    name: "Baja Gesit",
    icon: "⚡",
    tagline: "Dune Buggy ber-rollcage · Tarikan start paling galak",
    shortTrait: "Aksel Galak",
    modelFile: "models/kart_gesit.glb",
    chassisHex: 0x1d4ed8,
    noseHex: 0xfb923c,
    flameHex: 0xfacc15,
    boostHex: 0xfde047,
    scale: 1.03,
    mass: 1.06,
    stat: { topMul: 0.99, accelMul: 1.08, turnMul: 0.98, chargeMul: 1.02, wallMul: 0.80, spinMul: 0.86 },
    bars: { SPD: 3, ACC: 5, DRF: 3 },
  },
  {
    id: "naga",
    name: "Naga Emas V8",
    icon: "🐉",
    tagline: "Hyper-kart V8 Supercharger obsidian & emas 24K · Top speed brutal",
    shortTrait: "★ Hyper V8",
    modelFile: "models/kart_naga.glb",
    chassisHex: 0x181b22,
    noseHex: 0xf5b82e,
    flameHex: 0xff9e00,
    boostHex: 0xfbbf24,
    scale: 1.04,
    mass: 1.08,
    special: true,
    specialBadge: "★ SPECIAL · V8 SUPERCHARGED",
    stat: { topMul: 1.06, accelMul: 1.03, turnMul: 1.00, chargeMul: 1.06, wallMul: 0.84, spinMul: 0.88 },
    bars: { SPD: 5, ACC: 4, DRF: 3 },
  },
  {
    id: "roket",
    name: "Nova Jet X",
    icon: "🛸",
    tagline: "Hyper-kart Twin Turbojet aerospace · Akselerasi kilat & drift tajam",
    shortTrait: "★ Twin Jet",
    modelFile: "models/kart_roket.glb",
    chassisHex: 0xdbe6f4,
    noseHex: 0x1d4ed8,
    flameHex: 0x00e5ff,
    boostHex: 0x22d3ee,
    scale: 1.02,
    mass: 0.94,
    special: true,
    specialBadge: "★ SPECIAL · TWIN TURBOJET",
    stat: { topMul: 1.02, accelMul: 1.08, turnMul: 1.08, chargeMul: 1.14, wallMul: 0.94, spinMul: 0.92 },
    bars: { SPD: 4, ACC: 5, DRF: 5 },
  },
];

export function getCharacterById(id: string): CharacterDef {
  return BEKICOT_CHARACTERS.find((c) => c.id === id) || BEKICOT_CHARACTERS[0];
}

export function getVehicleById(id: string): VehicleDef {
  return BEKICOT_VEHICLES.find((v) => v.id === id) || BEKICOT_VEHICLES[0];
}

export function combineKartStats(char: CharacterDef, vehicle: VehicleDef): CombinedKartSpec {
  const blendBar = (a: number, b: number) => Math.max(1, Math.min(5, (a + b) * 0.5));
  return {
    stat: {
      topMul: char.stat.topMul * vehicle.stat.topMul,
      accelMul: char.stat.accelMul * vehicle.stat.accelMul,
      turnMul: char.stat.turnMul * vehicle.stat.turnMul,
      chargeMul: char.stat.chargeMul * vehicle.stat.chargeMul,
      wallMul: char.stat.wallMul * vehicle.stat.wallMul,
      spinMul: char.stat.spinMul * vehicle.stat.spinMul,
    },
    mass: (char.mass + vehicle.mass) * 0.5,
    scale: vehicle.scale,
    bars: {
      SPD: blendBar(char.bars.SPD, vehicle.bars.SPD),
      ACC: blendBar(char.bars.ACC, vehicle.bars.ACC),
      DRF: blendBar(char.bars.DRF, vehicle.bars.DRF),
    },
  };
}

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  aiTop: number;
  aiAccel: number;
  rubber: number;
  missileChance: number;
  errMul: number;
  aggrMul: number;
  boostMul: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  easy: { id: "easy", name: "Santai", aiTop: 33.0, aiAccel: 27, rubber: 3.0, missileChance: 0.35, errMul: 0.70, aggrMul: 1.0, boostMul: 0.35 },
  normal: { id: "normal", name: "Seru", aiTop: 36.0, aiAccel: 31, rubber: 4.0, missileChance: 0.55, errMul: 0.20, aggrMul: 1.35, boostMul: 0.45 },
  hard: { id: "hard", name: "Ngamuk", aiTop: 38.0, aiAccel: 35, rubber: 5.5, missileChance: 0.75, errMul: 0.0, aggrMul: 1.75, boostMul: 0.55 },
};

export interface AIProfile {
  aggr: number;
  def: number;
  itemWait: number;
  err: number;
  driftTarget: number;
}

export const AI_PROFILES: Record<string, AIProfile> = {
  turbo: { aggr: 0.85, def: 0.75, itemWait: 0.75, err: 0.020, driftTarget: 1.60 },
  karang: { aggr: 1.08, def: 0.58, itemWait: 0.80, err: 0.028, driftTarget: 1.55 },
  kiko: { aggr: 0.72, def: 1.00, itemWait: 0.65, err: 0.012, driftTarget: 2.38 },
  luna: { aggr: 0.96, def: 0.65, itemWait: 0.68, err: 0.024, driftTarget: 1.58 },
};

export interface PhysicsTuning {
  topSpeed: number;
  accel: number;
  brake: number;
  grip: number;
  turn: number;
  driftMinSpeed: number;
  driftTurnMul: number;
  gripDrift: number;
  chargeT1: number;
  chargeT2: number;
  chargeT3: number;
  boostT1: number;
  boostT2: number;
  boostT3: number;
  boostPower: number;
  itemSpinTime: number;
  smoke: number;
  effects: number;
}

export const DEFAULT_PHYSICS_TUNING: PhysicsTuning = {
  topSpeed: 36,
  accel: 30,
  brake: 42,
  grip: 8.5,
  turn: 2.5,
  driftMinSpeed: 14,
  driftTurnMul: 1.75,
  gripDrift: 2.2,
  chargeT1: 0.7,
  chargeT2: 1.5,
  chargeT3: 2.4,
  boostT1: 0.7,
  boostT2: 1.2,
  boostT3: 1.9,
  boostPower: 14,
  itemSpinTime: 1.25,
  smoke: 1.0,
  effects: 1.0,
};

export const ITEM_META: Record<ItemType, { icon: string; name: string; color: string; hint?: string }> = {
  boost: { icon: "⚡", name: "Boost Turbo", color: "#38bdf8" },
  boost3: { icon: "🔥", name: "Turbo ×3", color: "#f97316" },
  missile: { icon: "🚀", name: "Misil Pencari", color: "#ef4444" },
  tnt: { icon: "🧨", name: "Bom TNT", color: "#dc2626", hint: "E Lempar · S+E Taruh" },
  oil: { icon: "🛢️", name: "Genangan Minyak", color: "#a855f7" },
  shield: { icon: "🛡️", name: "Perisai Energi", color: "#22d3ee" },
  storm: { icon: "⛈️", name: "Badai Petir", color: "#eab308" },
};

export interface SaveData {
  charId: CharacterId;
  vehicleId: VehicleId;
  trackId: TrackId;
  mode: GameModeId;
  diff: DifficultyId;
  quality: QualityId;
  touchSteerMode: TouchSteerMode;
  autoGas: boolean;
  bestRace: Record<string, number>; // key: `${trackId}_${diff}`
  bestLap: Record<string, number>; // key: trackId
  cupTrophies: Record<DifficultyId, boolean>;
  musicVol: number;
  sfxVol: number;
  muted: boolean;
}

const SAVE_KEY = "crash_bekicot_rogue_prod_v2";
const VALID_CHAR_IDS: CharacterId[] = ["turbo", "karang", "kiko", "luna"];
const VALID_VEHICLE_IDS: VehicleId[] = ["turbo", "besi", "hantu", "gesit", "naga", "roket"];
const LEGACY_CHAR_MAP: Record<string, CharacterId> = {
  turbo: "turbo",
  besi: "karang",
  hantu: "kiko",
  gesit: "luna",
};

function defaultSave(): SaveData {
  const mobile = isMobileTouchDevice();
  return {
    charId: "turbo",
    vehicleId: "turbo",
    trackId: "pantai",
    mode: "arcade",
    diff: "normal",
    quality: mobile ? "medium" : "high",
    touchSteerMode: "buttons",
    autoGas: true,
    bestRace: {},
    bestLap: {},
    cupTrophies: { easy: false, normal: false, hard: false },
    musicVol: 0.65,
    sfxVol: 0.80,
    muted: false,
  };
}

export const BekicotSave = {
  load(): SaveData {
    const def = defaultSave();
    try {
      if (typeof window === "undefined" || !window.localStorage) return def;
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return def;
      const p = JSON.parse(raw);
      const rawChar = typeof p.charId === "string" ? p.charId : "";
      const rawVeh = typeof p.vehicleId === "string" ? p.vehicleId : "";
      const charId: CharacterId = VALID_CHAR_IDS.includes(rawChar as CharacterId)
        ? (rawChar as CharacterId)
        : (LEGACY_CHAR_MAP[rawChar] || def.charId);
      const vehicleId: VehicleId = VALID_VEHICLE_IDS.includes(rawVeh as VehicleId)
        ? (rawVeh as VehicleId)
        : (VALID_VEHICLE_IDS.includes(rawChar as VehicleId) ? (rawChar as VehicleId) : def.vehicleId);
      return {
        charId,
        vehicleId,
        trackId: (TRACK_LIST.some((t) => t.id === p.trackId) ? p.trackId : def.trackId) as TrackId,
        mode: (p.mode === "cup" ? "cup" : "arcade") as GameModeId,
        diff: (["easy", "normal", "hard"].includes(p.diff) ? p.diff : def.diff) as DifficultyId,
        quality: (["high", "medium", "low"].includes(p.quality) ? p.quality : def.quality) as QualityId,
        touchSteerMode: (p.touchSteerMode === "joystick" ? "joystick" : "buttons") as TouchSteerMode,
        autoGas: typeof p.autoGas === "boolean" ? p.autoGas : def.autoGas,
        bestRace: typeof p.bestRace === "object" && p.bestRace ? p.bestRace : {},
        bestLap: typeof p.bestLap === "object" && p.bestLap ? p.bestLap : {},
        cupTrophies: {
          easy: !!p.cupTrophies?.easy,
          normal: !!p.cupTrophies?.normal,
          hard: !!p.cupTrophies?.hard,
        },
        musicVol: typeof p.musicVol === "number" ? Math.max(0, Math.min(1, p.musicVol)) : def.musicVol,
        sfxVol: typeof p.sfxVol === "number" ? Math.max(0, Math.min(1, p.sfxVol)) : def.sfxVol,
        muted: !!p.muted,
      };
    } catch {
      return def;
    }
  },
  save(data: SaveData) {
    try {
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      }
    } catch {
      // ignore storage quota
    }
  },
};

export function formatRaceTime(sec: number): string {
  const safe = Math.max(0, sec);
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${m}:${String(s).padStart(2, "0")}.${tenths}`;
}
