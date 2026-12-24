export interface Vector2D {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type TileType =
  | "empty"
  | "solid"
  | "spike_up"
  | "spike_down"
  | "spike_left"
  | "spike_right"
  | "dash_crystal"
  | "checkpoint"
  | "portal";

export type SpikeDir = "up" | "down" | "left" | "right";

export interface DashCrystal {
  x: number;
  y: number;
  w: number;
  h: number;
  active: boolean;
  respawnTimer: number;
}

export interface Checkpoint {
  x: number;
  y: number;
  active: boolean;
}

export interface Portal {
  x: number;
  y: number;
  w: number;
  h: number;
  targetRoom: number; // 1-indexed room id (101 completes the 100-room loop back to Chapter 1)
  targetSpawn?: Vector2D;
  /** True if this is a fake portal that explodes/teleports when touched */
  fake?: boolean;
  /** If fake, whether it already sprang its trap */
  triggered?: boolean;
  /** Optional teleport offset if fake portal runs away instead of killing */
  fleeTo?: Vector2D;
  /** If true, portal only hurts when fake=true and triggered=false */
  lethalOnTouch?: boolean;
}

/** Floor/wall spikes hidden until the player enters the trigger rect */
export interface PopSpike {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: SpikeDir;
  trigger: Rect;
  /** 0 = hidden, 1 = fully extended */
  progress: number;
  triggered: boolean;
  /** Delay before firing once triggered (seconds) */
  delay?: number;
  delayTimer?: number;
  /** Optional retract after staying up (seconds); undefined = stays up until respawn */
  stayUp?: number;
  upTimer?: number;
}

/** Looks identical to a solid tile (with a tiny subtle crack tell) until stepped on */
export interface FakeFloor {
  x: number;
  y: number;
  w: number;
  h: number;
  /** False until player collides / passes through */
  revealed: boolean;
  /** Optional: kill on fall or just drop straight through */
  alpha?: number;
}

/** Invisible until the player bumps it from below (hidden trap block!) */
export interface InvisibleBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  revealed: boolean;
  /** Visual bounce offset when freshly hit */
  bumpY?: number;
}

/** Solid tile that shakes and breaks shortly after standing/touching */
export interface CrumbleTile {
  x: number;
  y: number;
  w: number;
  h: number;
  state: "idle" | "shaking" | "broken";
  timer: number;
  breakDelay: number; // seconds before falling (default 0.36)
  respawnDelay: number; // seconds before returning (default 2.6)
}

/** Sawblade patrolling between (x1,y1) and (x2,y2) */
export interface MovingSaw {
  x: number;
  y: number;
  r: number; // radius in px (default 7 or 8)
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  speed: number; // px/s along path
  phase: number; // starting 0..1 offset
  angle?: number;
  t?: number;
}

/** Ceiling/wall crusher block that slams when player walks under its trigger */
export interface Crusher {
  x: number;
  y: number;
  w: number;
  h: number;
  startY: number;
  endY: number;
  trigger: Rect;
  state: "idle" | "telegraph" | "slam" | "wait" | "rise";
  timer: number;
  slamSpeed?: number; // px/s (default 340)
  riseSpeed?: number; // px/s (default 65)
}

/** High-launch bounce spring (resets air dash too!) */
export interface SpringPad {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: "up" | "left" | "right";
  force?: number; // default -390 up, 300 horizontal
  animTimer?: number;
}

/** Rhythmic alternating spike/laser gate */
export interface ToggleSpike {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: SpikeDir;
  /** Total cycle length in seconds (default 2.4s) */
  period: number;
  /** Fraction of period active (default 0.5) */
  duty?: number;
  /** Phase offset 0..1 */
  offset: number;
  active?: boolean;
  /** 0..1 warning glow right before activating */
  telegraph?: number;
}

export type RoomKind = "platforming" | "boss" | "transition";

export interface RoomData {
  id: number; // 1..100
  chapter: number; // 1..20 (5 rooms per chapter)
  indexInChapter: number; // 1..5
  /** Encounter type: boss arenas never record/hydrate/update/render path-replay ghosts. */
  kind: RoomKind;
  /** Explicit ghost gate; false on every miniboss / main boss arena. */
  allowGhosts: boolean;
  name: string;
  quip?: string; // optional cheeky subtitle shown on room entry / first death
  parTime: number; // gold star target in seconds
  widthTiles: number;
  heightTiles: number;
  tiles: TileType[][];
  spawn: Vector2D;
  crystals: DashCrystal[];
  checkpoints: Checkpoint[];
  portals: Portal[];
  popSpikes: PopSpike[];
  fakeFloors: FakeFloor[];
  invisibleBlocks: InvisibleBlock[];
  crumbleTiles: CrumbleTile[];
  saws: MovingSaw[];
  crushers: Crusher[];
  springs: SpringPad[];
  toggleSpikes: ToggleSpike[];
}

/** Single source of truth for whether path-replay (best-run) ghosts belong in a room. */
export function roomAllowsGhosts(room: Pick<RoomData, "kind" | "allowGhosts">): boolean {
  return room.kind !== "boss" && room.allowGhosts;
}

export interface ChapterDef {
  id: number;
  name: string;
  subtitle: string;
  accent: string;
  accentDim: string;
  bgTop: string;
  bgBottom: string;
  tileBase: string;
  tileHighlight: string;
  tileBorder: string;
  gridColor: string;
  spikeColor: string;
  bpm: number;
  startRoom: number; // 1-indexed
  endRoom: number;   // 1-indexed
  mechanicTag: string;
}

export const CHAPTERS: ChapterDef[] = [
  {
    id: 1,
    name: "Boot Sector",
    subtitle: "Learn the rules. Then regret trusting them.",
    accent: "#00f0ff",
    accentDim: "rgba(0, 240, 255, 0.18)",
    bgTop: "#060b14",
    bgBottom: "#091423",
    tileBase: "#16243a",
    tileHighlight: "#2b4b75",
    tileBorder: "#0d1624",
    gridColor: "rgba(0, 240, 255, 0.05)",
    spikeColor: "#ff4655",
    bpm: 122,
    startRoom: 1,
    endRoom: 5,
    mechanicTag: "Zero-Inertia Basics",
  },
  {
    id: 2,
    name: "Boot Sector: Overclock",
    subtitle: "The tutorial stops holding your hand.",
    accent: "#22d3ee",
    accentDim: "rgba(34, 211, 238, 0.18)",
    bgTop: "#06101c",
    bgBottom: "#0d2233",
    tileBase: "#173149",
    tileHighlight: "#2f5f86",
    tileBorder: "#0d1b29",
    gridColor: "rgba(34, 211, 238, 0.055)",
    spikeColor: "#ff5c77",
    bpm: 124,
    startRoom: 6,
    endRoom: 10,
    mechanicTag: "Dash Crystals & Wall-Kicks",
  },
  {
    id: 3,
    name: "Mirage Protocol",
    subtitle: "Nothing solid is solid. Nothing safe is real.",
    accent: "#a855f7",
    accentDim: "rgba(168, 85, 247, 0.18)",
    bgTop: "#0b0616",
    bgBottom: "#170c2b",
    tileBase: "#24173c",
    tileHighlight: "#492c7a",
    tileBorder: "#140b24",
    gridColor: "rgba(168, 85, 247, 0.055)",
    spikeColor: "#f43f5e",
    bpm: 128,
    startRoom: 11,
    endRoom: 15,
    mechanicTag: "Fake Floors",
  },
  {
    id: 4,
    name: "Mirage Protocol: Glass",
    subtitle: "Even the walls are lying to you now.",
    accent: "#c084fc",
    accentDim: "rgba(192, 132, 252, 0.18)",
    bgTop: "#100822",
    bgBottom: "#21113d",
    tileBase: "#2b1c4a",
    tileHighlight: "#56348f",
    tileBorder: "#180e2e",
    gridColor: "rgba(192, 132, 252, 0.055)",
    spikeColor: "#fb7185",
    bpm: 130,
    startRoom: 16,
    endRoom: 20,
    mechanicTag: "Hidden Blocks & Troll Portals",
  },
  {
    id: 5,
    name: "Grinder Foundry",
    subtitle: "Keep moving before the room eats you.",
    accent: "#ffb800",
    accentDim: "rgba(255, 184, 0, 0.18)",
    bgTop: "#110c06",
    bgBottom: "#211509",
    tileBase: "#322214",
    tileHighlight: "#60401f",
    tileBorder: "#1c1209",
    gridColor: "rgba(255, 184, 0, 0.05)",
    spikeColor: "#fb7185",
    bpm: 134,
    startRoom: 21,
    endRoom: 25,
    mechanicTag: "Saws & Crushers",
  },
  {
    id: 6,
    name: "Grinder Foundry: Molten",
    subtitle: "The floor is a suggestion. Usually a bad one.",
    accent: "#f59e0b",
    accentDim: "rgba(245, 158, 11, 0.18)",
    bgTop: "#160d05",
    bgBottom: "#2a1808",
    tileBase: "#3b2715",
    tileHighlight: "#70491f",
    tileBorder: "#21140a",
    gridColor: "rgba(245, 158, 11, 0.055)",
    spikeColor: "#f43f5e",
    bpm: 136,
    startRoom: 26,
    endRoom: 30,
    mechanicTag: "Crumble Tiles & Rush",
  },
  {
    id: 7,
    name: "Pulse Spire",
    subtitle: "Find the beat or become confetti.",
    accent: "#10b981",
    accentDim: "rgba(16, 185, 129, 0.18)",
    bgTop: "#04110e",
    bgBottom: "#08201b",
    tileBase: "#122b25",
    tileHighlight: "#1f574a",
    tileBorder: "#0a1916",
    gridColor: "rgba(16, 185, 129, 0.055)",
    spikeColor: "#ff5c77",
    bpm: 140,
    startRoom: 31,
    endRoom: 35,
    mechanicTag: "Springs & Toggle Gates",
  },
  {
    id: 8,
    name: "Pulse Spire: Apex",
    subtitle: "Higher. Faster. Angrier rhythm.",
    accent: "#34d399",
    accentDim: "rgba(52, 211, 153, 0.18)",
    bgTop: "#04140f",
    bgBottom: "#0b2b22",
    tileBase: "#14342c",
    tileHighlight: "#256a5a",
    tileBorder: "#0b1e19",
    gridColor: "rgba(52, 211, 153, 0.055)",
    spikeColor: "#fb7185",
    bpm: 143,
    startRoom: 36,
    endRoom: 40,
    mechanicTag: "Spring Chains & Rhythm",
  },
  {
    id: 9,
    name: "Kernel Panic",
    subtitle: "Every trap at once. Good luck, bro.",
    accent: "#ff4655",
    accentDim: "rgba(255, 70, 85, 0.2)",
    bgTop: "#120508",
    bgBottom: "#260910",
    tileBase: "#34131c",
    tileHighlight: "#692334",
    tileBorder: "#1e090f",
    gridColor: "rgba(255, 70, 85, 0.06)",
    spikeColor: "#ffb800",
    bpm: 150,
    startRoom: 41,
    endRoom: 45,
    mechanicTag: "Full Trap Mix",
  },
  {
    id: 10,
    name: "Kernel Panic: Override",
    subtitle: "The finale before the expansion.",
    accent: "#f43f5e",
    accentDim: "rgba(244, 63, 94, 0.2)",
    bgTop: "#16060a",
    bgBottom: "#2e0b14",
    tileBase: "#3a1420",
    tileHighlight: "#76263a",
    tileBorder: "#210a11",
    gridColor: "rgba(244, 63, 94, 0.06)",
    spikeColor: "#fde047",
    bpm: 154,
    startRoom: 46,
    endRoom: 50,
    mechanicTag: "Escape gauntlet",
  },
  {
    id: 11,
    name: "Neon Drift",
    subtitle: "Precision at speed. No brakes, no excuses.",
    accent: "#38bdf8",
    accentDim: "rgba(56, 189, 248, 0.18)",
    bgTop: "#04101c",
    bgBottom: "#082036",
    tileBase: "#122c44",
    tileHighlight: "#22557f",
    tileBorder: "#0a1a2b",
    gridColor: "rgba(56, 189, 248, 0.055)",
    spikeColor: "#ff5c77",
    bpm: 156,
    startRoom: 51,
    endRoom: 55,
    mechanicTag: "Escalating precision",
  },
  {
    id: 12,
    name: "Short-Hop Circuit",
    subtitle: "Thread the needle with 120ms of light.",
    accent: "#fde047",
    accentDim: "rgba(253, 224, 71, 0.18)",
    bgTop: "#141003",
    bgBottom: "#2a2006",
    tileBase: "#3a3010",
    tileHighlight: "#746020",
    tileBorder: "#201a08",
    gridColor: "rgba(253, 224, 71, 0.055)",
    spikeColor: "#fb7185",
    bpm: 158,
    startRoom: 56,
    endRoom: 60,
    mechanicTag: "Short-hop threading",
  },
  {
    id: 13,
    name: "Razor Alley",
    subtitle: "Walls are a tool. Also, they have teeth.",
    accent: "#fb7185",
    accentDim: "rgba(251, 113, 133, 0.18)",
    bgTop: "#180810",
    bgBottom: "#30101d",
    tileBase: "#401825",
    tileHighlight: "#7c2f46",
    tileBorder: "#250d16",
    gridColor: "rgba(251, 113, 133, 0.055)",
    spikeColor: "#fde047",
    bpm: 160,
    startRoom: 61,
    endRoom: 65,
    mechanicTag: "Wall-tech alleys",
  },
  {
    id: 14,
    name: "Twin-Wall Shaft",
    subtitle: "Kick, slide, repeat. Mind the sweep.",
    accent: "#a78bfa",
    accentDim: "rgba(167, 139, 250, 0.18)",
    bgTop: "#0d081c",
    bgBottom: "#1c1236",
    tileBase: "#2c2050",
    tileHighlight: "#54409a",
    tileBorder: "#170f2a",
    gridColor: "rgba(167, 139, 250, 0.055)",
    spikeColor: "#f43f5e",
    bpm: 162,
    startRoom: 66,
    endRoom: 70,
    mechanicTag: "Twin-wall shaft",
  },
  {
    id: 15,
    name: "Voidline Cascade",
    subtitle: "Dash. Crystal. Dash. Do not look down.",
    accent: "#6366f1",
    accentDim: "rgba(99, 102, 241, 0.18)",
    bgTop: "#07081e",
    bgBottom: "#101438",
    tileBase: "#1d2250",
    tileHighlight: "#3a4590",
    tileBorder: "#11142e",
    gridColor: "rgba(99, 102, 241, 0.055)",
    spikeColor: "#38bdf8",
    bpm: 164,
    startRoom: 71,
    endRoom: 75,
    mechanicTag: "8-way dash over void",
  },
  {
    id: 16,
    name: "Island Chain",
    subtitle: "Floating footholds and timed crystal chains.",
    accent: "#2dd4bf",
    accentDim: "rgba(45, 212, 191, 0.18)",
    bgTop: "#041616",
    bgBottom: "#0a2c2c",
    tileBase: "#123b3b",
    tileHighlight: "#256e6e",
    tileBorder: "#0a2121",
    gridColor: "rgba(45, 212, 191, 0.055)",
    spikeColor: "#fde047",
    bpm: 166,
    startRoom: 76,
    endRoom: 80,
    mechanicTag: "Crystal islands",
  },
  {
    id: 17,
    name: "Kaizo Engine",
    subtitle: "Wall-kick, crystal reset, fast-fall. All three.",
    accent: "#f97316",
    accentDim: "rgba(249, 115, 22, 0.18)",
    bgTop: "#160a03",
    bgBottom: "#2e1506",
    tileBase: "#3f2110",
    tileHighlight: "#7d4320",
    tileBorder: "#241108",
    gridColor: "rgba(249, 115, 22, 0.055)",
    spikeColor: "#f43f5e",
    bpm: 168,
    startRoom: 81,
    endRoom: 85,
    mechanicTag: "Hybrid Kaizo flow",
  },
  {
    id: 18,
    name: "Ceiling Breaker",
    subtitle: "Low ceilings. Sharp teeth. Quick feet.",
    accent: "#facc15",
    accentDim: "rgba(250, 204, 21, 0.18)",
    bgTop: "#151003",
    bgBottom: "#2c2005",
    tileBase: "#3c3110",
    tileHighlight: "#79621f",
    tileBorder: "#221b08",
    gridColor: "rgba(250, 204, 21, 0.055)",
    spikeColor: "#fb7185",
    bpm: 170,
    startRoom: 86,
    endRoom: 90,
    mechanicTag: "Low-ceiling spike waves",
  },
  {
    id: 19,
    name: "Gauntlet Zero",
    subtitle: "Everything you learned, thrown back at once.",
    accent: "#f43f5e",
    accentDim: "rgba(244, 63, 94, 0.2)",
    bgTop: "#17060c",
    bgBottom: "#300b1b",
    tileBase: "#421426",
    tileHighlight: "#802747",
    tileBorder: "#250a14",
    gridColor: "rgba(244, 63, 94, 0.06)",
    spikeColor: "#fde047",
    bpm: 172,
    startRoom: 91,
    endRoom: 95,
    mechanicTag: "Endgame gauntlet",
  },
  {
    id: 20,
    name: "A:GAIN Loop",
    subtitle: "Beat the engine. Start again, legend.",
    accent: "#ffb800",
    accentDim: "rgba(255, 184, 0, 0.2)",
    bgTop: "#161003",
    bgBottom: "#2e2005",
    tileBase: "#403012",
    tileHighlight: "#7d6022",
    tileBorder: "#241b08",
    gridColor: "rgba(255, 184, 0, 0.06)",
    spikeColor: "#ff4655",
    bpm: 176,
    startRoom: 96,
    endRoom: 100,
    mechanicTag: "3-beat medley finale",
  },
];

export function getChapterForRoom(roomId: number): ChapterDef {
  const safeId = Math.max(1, Math.min(CHAPTERS.length * 5, Math.floor(roomId)));
  const idx = Math.max(0, Math.min(CHAPTERS.length - 1, Math.floor((safeId - 1) / 5)));
  return CHAPTERS[idx];
}

export interface RunBest {
  time: number | null;
  deaths: number | null;
  loop: number;
}

export interface LevelRecord {
  cleared: boolean;
  bestTime: number | null;
  bestDeaths: number | null;
  /** 1 = cleared, 2 = low deaths (<= 3), 3 = cleared <= parTime */
  stars: number;
}

export type GhostFrame = [t: number, x: number, y: number, facing: number, dashing: 0 | 1];

export interface MobileLayoutSettings {
  /** Touch-control scale multiplier (0.7..1.4) */
  scale: number;
  /** Touch-control opacity (0.35..1) */
  opacity: number;
  /** Swap D-pad and action cluster sides for left-handed play */
  leftHanded: boolean;
}

export interface GameSettings {
  musicVolume: number;   // 0..1
  sfxVolume: number;     // 0..1
  muted: boolean;
  crtScanlines: boolean;
  screenShake: boolean;
  showTimer: boolean;
  showDeathEchoes: boolean;
  showGhostReplay: boolean;
  sarcasticQuips: boolean;
  unlockAllLevels: boolean;
  easyMode: boolean;     // 0.58x air-focus bullet time while jumping/airborne
  practiceSlowMo: boolean; // 0.72x constant assist toggle
  gColorCycle: boolean;    // Geometry-Dash-inspired hue-cycling backdrop
  mobileLayout: MobileLayoutSettings;
}

export type CharacterCategory = "starter" | "chapter" | "nod" | "style";

export interface CharacterDef {
  id: string;
  name: string;
  tagline: string;
  category: CharacterCategory;
  accent: string;
  secondary: string;
  hairColor: string;
  skinColor: string;
  trailColor: string;
  unlockLabel: string;
  /** Short hint shown in locker progress pill */
  unlockHint: string;
}

export interface BossDef {
  id: string;
  chapter: number; // 1..20
  afterRoom: number; // 5, 10, 15, ... 100
  isMini: boolean;
  name: string;
  subtitle: string;
  maxHp: number;
  pipId: string;
  pipName: string;
  pipColor: string;
  accent: string;
  bgTop: string;
  bgBottom: string;
  /** "stomp_parry" | "reflect" | "charge_parry" | "rhythm_parry" | "finale"
   *  | "weave" | "wall_shaft" | "crystal_dash" | "ceiling_wave" | "medley" */
  style:
    | "stomp_parry"
    | "reflect"
    | "charge_parry"
    | "rhythm_parry"
    | "finale"
    | "weave"
    | "wall_shaft"
    | "crystal_dash"
    | "ceiling_wave"
    | "medley";
  defeatQuip: string;
}

export interface SaveData {
  unlockedUpTo: number; // highest unlocked room id (1..100)
  totalDeaths: number;
  totalTime: number;
  totalParries: number;
  selectedCharacterId: string;
  defeatedBosses: string[];
  rescuedPips: string[];
  records: Record<number, LevelRecord>;
  ghosts: Record<number, GhostFrame[]>;
  settings: GameSettings;
}

export interface DeathEcho {
  x: number;
  y: number;
  age: number;
}

export interface BannerState {
  title: string;
  subtitle: string;
  ttl: number;
  maxTtl?: number;
  accent?: string;
}

export interface QuipToast {
  text: string;
  ttl: number;
  maxTtl: number;
}

export type GameMode =
  | "menu"
  | "level_select"
  | "playing"
  | "paused"
  | "settings"
  | "chapter_clear"
  | "victory";
