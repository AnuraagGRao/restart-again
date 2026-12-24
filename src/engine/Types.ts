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
  targetRoom: number; // 1-indexed room id (51 or 0 triggers campaign finale)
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

export interface RoomData {
  id: number; // 1..50
  chapter: number; // 1..5
  indexInChapter: number; // 1..10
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
    endRoom: 10,
    mechanicTag: "Pop-Up Spikes",
  },
  {
    id: 2,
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
    endRoom: 20,
    mechanicTag: "Fake Floors & Hidden Blocks",
  },
  {
    id: 3,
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
    endRoom: 30,
    mechanicTag: "Saws, Crumble & Crushers",
  },
  {
    id: 4,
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
    endRoom: 40,
    mechanicTag: "Springs & Rhythm Gates",
  },
  {
    id: 5,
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
    endRoom: 50,
    mechanicTag: "Full Trap Finale",
  },
];

export function getChapterForRoom(roomId: number): ChapterDef {
  const idx = Math.max(0, Math.min(CHAPTERS.length - 1, Math.floor((roomId - 1) / 10)));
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
  chapter: number; // 1..5
  afterRoom: number; // 5, 10, 15, 20, 25, 30, 35, 40, 45, 50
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
  /** "stomp_parry" | "reflect" | "charge_parry" | "rhythm_parry" | "finale" */
  style: "stomp_parry" | "reflect" | "charge_parry" | "rhythm_parry" | "finale";
  defeatQuip: string;
}

export interface SaveData {
  unlockedUpTo: number; // highest unlocked room id (1..50)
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
