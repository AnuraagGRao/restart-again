import { DEFAULT_CHARACTER_ID, getCharacterById } from "./Characters.ts";
import {
  GameSettings,
  GhostFrame,
  LevelRecord,
  MobileLayoutSettings,
  SaveData,
} from "./Types.ts";

const SAVE_KEY = "restart_again_save_v2";
const MAX_ROOM_ID = 100;
const MAX_GHOST_FRAMES = 500;
const LEGACY_SAVE_KEYS = ["restart_best_v1", "restart_again_save_v1"];

export const DEFAULT_MOBILE_LAYOUT: MobileLayoutSettings = {
  scale: 1,
  opacity: 0.9,
  leftHanded: false,
};

export const MOBILE_LAYOUT_LIMITS = {
  scaleMin: 0.7,
  scaleMax: 1.4,
  opacityMin: 0.35,
  opacityMax: 1,
} as const;

export const DEFAULT_SETTINGS: GameSettings = {
  musicVolume: 0.45,
  sfxVolume: 0.7,
  muted: false,
  crtScanlines: true,
  screenShake: true,
  showTimer: true,
  showDeathEchoes: true,
  showGhostReplay: true,
  sarcasticQuips: true,
  unlockAllLevels: false,
  easyMode: false,
  practiceSlowMo: false,
  gColorCycle: true,
  mobileLayout: { ...DEFAULT_MOBILE_LAYOUT },
};

function createDefaultSave(): SaveData {
  return {
    unlockedUpTo: 1,
    totalDeaths: 0,
    totalTime: 0,
    totalParries: 0,
    selectedCharacterId: DEFAULT_CHARACTER_ID,
    defeatedBosses: [],
    rescuedPips: [],
    records: {},
    ghosts: {},
    settings: { ...DEFAULT_SETTINGS, mobileLayout: { ...DEFAULT_MOBILE_LAYOUT } },
  };
}

function clampUnit(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

function toNonNegativeNumber(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return fallback;
  }
  return value;
}

function clampRange(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function sanitizeMobileLayout(raw: unknown): MobileLayoutSettings {
  const m = (raw && typeof raw === "object" ? raw : {}) as Partial<
    Record<keyof MobileLayoutSettings, unknown>
  >;
  return {
    scale: clampRange(
      m.scale,
      MOBILE_LAYOUT_LIMITS.scaleMin,
      MOBILE_LAYOUT_LIMITS.scaleMax,
      DEFAULT_MOBILE_LAYOUT.scale
    ),
    opacity: clampRange(
      m.opacity,
      MOBILE_LAYOUT_LIMITS.opacityMin,
      MOBILE_LAYOUT_LIMITS.opacityMax,
      DEFAULT_MOBILE_LAYOUT.opacity
    ),
    leftHanded:
      typeof m.leftHanded === "boolean" ? m.leftHanded : DEFAULT_MOBILE_LAYOUT.leftHanded,
  };
}

function sanitizeSettings(raw: unknown): GameSettings {
  const s = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof GameSettings, unknown>>;
  return {
    musicVolume: clampUnit(s.musicVolume, DEFAULT_SETTINGS.musicVolume),
    sfxVolume: clampUnit(s.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    muted: typeof s.muted === "boolean" ? s.muted : DEFAULT_SETTINGS.muted,
    crtScanlines: typeof s.crtScanlines === "boolean" ? s.crtScanlines : DEFAULT_SETTINGS.crtScanlines,
    screenShake: typeof s.screenShake === "boolean" ? s.screenShake : DEFAULT_SETTINGS.screenShake,
    showTimer: typeof s.showTimer === "boolean" ? s.showTimer : DEFAULT_SETTINGS.showTimer,
    showDeathEchoes: typeof s.showDeathEchoes === "boolean" ? s.showDeathEchoes : DEFAULT_SETTINGS.showDeathEchoes,
    showGhostReplay: typeof s.showGhostReplay === "boolean" ? s.showGhostReplay : DEFAULT_SETTINGS.showGhostReplay,
    sarcasticQuips: typeof s.sarcasticQuips === "boolean" ? s.sarcasticQuips : DEFAULT_SETTINGS.sarcasticQuips,
    unlockAllLevels: typeof s.unlockAllLevels === "boolean" ? s.unlockAllLevels : DEFAULT_SETTINGS.unlockAllLevels,
    easyMode: typeof s.easyMode === "boolean" ? s.easyMode : DEFAULT_SETTINGS.easyMode,
    practiceSlowMo: typeof s.practiceSlowMo === "boolean" ? s.practiceSlowMo : DEFAULT_SETTINGS.practiceSlowMo,
    gColorCycle: typeof s.gColorCycle === "boolean" ? s.gColorCycle : DEFAULT_SETTINGS.gColorCycle,
    mobileLayout: sanitizeMobileLayout(s.mobileLayout),
  };
}

function sanitizeRecords(raw: unknown): Record<number, LevelRecord> {
  const records: Record<number, LevelRecord> = {};
  if (!raw || typeof raw !== "object") return records;

  for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
    const id = Number(key);
    if (!Number.isInteger(id) || id < 1 || id > MAX_ROOM_ID) continue;
    if (!entry || typeof entry !== "object") continue;

    const r = entry as Partial<Record<keyof LevelRecord, unknown>>;
    const cleared = Boolean(r.cleared);
    const bestTime =
      typeof r.bestTime === "number" && Number.isFinite(r.bestTime) && r.bestTime >= 0
        ? r.bestTime
        : null;
    const bestDeaths =
      typeof r.bestDeaths === "number" && Number.isFinite(r.bestDeaths) && r.bestDeaths >= 0
        ? Math.floor(r.bestDeaths)
        : null;
    const stars =
      typeof r.stars === "number" && Number.isFinite(r.stars)
        ? Math.max(0, Math.min(3, Math.floor(r.stars)))
        : cleared
          ? 1
          : 0;

    records[id] = { cleared, bestTime, bestDeaths, stars };
  }

  return records;
}

function sanitizeGhosts(raw: unknown): Record<number, GhostFrame[]> {
  const out: Record<number, GhostFrame[]> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const id = Number(k);
    if (!Number.isInteger(id) || id < 1 || id > MAX_ROOM_ID || !Array.isArray(v)) continue;
    const frames: GhostFrame[] = [];
    for (const f of v.slice(0, MAX_GHOST_FRAMES)) {
      if (
        Array.isArray(f) &&
        f.length === 5 &&
        typeof f[0] === "number" &&
        typeof f[1] === "number" &&
        typeof f[2] === "number"
      ) {
        frames.push([f[0], f[1], f[2], f[3] < 0 ? -1 : 1, f[4] ? 1 : 0]);
      }
    }
    if (frames.length > 0) out[id] = frames;
  }
  return out;
}

export function saveBestGhost(save: SaveData, roomId: number, frames: GhostFrame[]): void {
  if (frames.length === 0) return;
  save.ghosts[roomId] = frames.slice(0, MAX_GHOST_FRAMES);
  persistSave(save);
}

export function loadSave(): SaveData {
  try {
    let raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      for (const legacyKey of LEGACY_SAVE_KEYS) {
        const legacy = localStorage.getItem(legacyKey);
        if (legacy) {
          raw = legacy;
          localStorage.setItem(SAVE_KEY, legacy);
          break;
        }
      }
    }
    if (!raw) return createDefaultSave();

    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return createDefaultSave();

    const data = parsed as Partial<Record<keyof SaveData, unknown>>;
    const unlockedRaw = data.unlockedUpTo;
    const unlockedUpTo =
      typeof unlockedRaw === "number" && Number.isFinite(unlockedRaw)
        ? Math.max(1, Math.min(MAX_ROOM_ID, Math.floor(unlockedRaw)))
        : 1;

    return {
      unlockedUpTo,
      totalDeaths: Math.floor(toNonNegativeNumber(data.totalDeaths, 0)),
      totalTime: toNonNegativeNumber(data.totalTime, 0),
      totalParries: Math.floor(toNonNegativeNumber(data.totalParries, 0)),
      selectedCharacterId:
        typeof data.selectedCharacterId === "string"
          ? getCharacterById(data.selectedCharacterId).id
          : DEFAULT_CHARACTER_ID,
      defeatedBosses: Array.isArray(data.defeatedBosses)
        ? data.defeatedBosses.filter((x): x is string => typeof x === "string")
        : [],
      rescuedPips: Array.isArray(data.rescuedPips)
        ? data.rescuedPips.filter((x): x is string => typeof x === "string")
        : [],
      records: sanitizeRecords(data.records),
      ghosts: sanitizeGhosts(data.ghosts),
      settings: sanitizeSettings(data.settings),
    };
  } catch {
    return createDefaultSave();
  }
}

export function persistSave(save: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota or private-mode failures so gameplay continues cleanly.
  }
}

export function recordLevelClear(
  save: SaveData,
  roomId: number,
  clearTime: number,
  deathsInRoom: number,
  parTime: number
): LevelRecord {
  const safeId = Math.max(1, Math.min(MAX_ROOM_ID, Math.floor(roomId)));
  const safeTime = Number.isFinite(clearTime) && clearTime >= 0 ? clearTime : 0;
  const safeDeaths = Number.isFinite(deathsInRoom) && deathsInRoom >= 0 ? Math.floor(deathsInRoom) : 0;

  let earnedStars = 1;
  if (safeDeaths <= 3) earnedStars = 2;
  if (safeTime <= parTime) earnedStars = 3;

  const existing = save.records[safeId];
  const record: LevelRecord = {
    cleared: true,
    bestTime:
      existing && existing.bestTime !== null
        ? Math.min(existing.bestTime, safeTime)
        : safeTime,
    bestDeaths:
      existing && existing.bestDeaths !== null
        ? Math.min(existing.bestDeaths, safeDeaths)
        : safeDeaths,
    stars: existing ? Math.max(existing.stars, earnedStars) : earnedStars,
  };

  save.records[safeId] = record;
  if (safeId >= save.unlockedUpTo) {
    save.unlockedUpTo = Math.min(MAX_ROOM_ID, safeId + 1);
  }

  persistSave(save);
  return record;
}

export function resetProgress(save: SaveData): SaveData {
  const next: SaveData = {
    unlockedUpTo: 1,
    totalDeaths: 0,
    totalTime: 0,
    totalParries: 0,
    selectedCharacterId: DEFAULT_CHARACTER_ID,
    defeatedBosses: [],
    rescuedPips: [],
    records: {},
    ghosts: {},
    settings: {
      ...save.settings,
      mobileLayout: { ...save.settings.mobileLayout },
    },
  };
  persistSave(next);
  return next;
}
