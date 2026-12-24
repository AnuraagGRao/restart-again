import { GameSettings, LevelRecord, SaveData } from "./Types.ts";

const SAVE_KEY = "restart_again_save_v2";
const MAX_ROOM_ID = 50;

export const DEFAULT_SETTINGS: GameSettings = {
  musicVolume: 0.45,
  sfxVolume: 0.7,
  muted: false,
  crtScanlines: true,
  screenShake: true,
  showTimer: true,
  showDeathEchoes: true,
  sarcasticQuips: true,
  unlockAllLevels: false,
  practiceSlowMo: false,
};

function createDefaultSave(): SaveData {
  return {
    unlockedUpTo: 1,
    totalDeaths: 0,
    totalTime: 0,
    records: {},
    settings: { ...DEFAULT_SETTINGS },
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
    sarcasticQuips: typeof s.sarcasticQuips === "boolean" ? s.sarcasticQuips : DEFAULT_SETTINGS.sarcasticQuips,
    unlockAllLevels: typeof s.unlockAllLevels === "boolean" ? s.unlockAllLevels : DEFAULT_SETTINGS.unlockAllLevels,
    practiceSlowMo: typeof s.practiceSlowMo === "boolean" ? s.practiceSlowMo : DEFAULT_SETTINGS.practiceSlowMo,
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

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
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
      records: sanitizeRecords(data.records),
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
    records: {},
    settings: { ...save.settings },
  };
  persistSave(next);
  return next;
}
