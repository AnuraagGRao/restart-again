import type { CharacterDef, SaveData } from "./Types.ts";

export const DEFAULT_CHARACTER_ID = "runner";

/**
 * 12 purely cosmetic pixel-art characters (zero stat changes — fair par times!).
 * 1 Starter + 5 Chapter Clears + 3 Original Easter-Egg Nods + 3 Extra Stylish Female Runners
 * (Ch2 clear itself unlocks Neon Witch so there are 4 stylish female runners in the 4×3 grid).
 */
export const CHARACTERS: CharacterDef[] = [
  {
    id: "runner",
    name: "Runner",
    tagline: "Standard issue. Built to respawn.",
    category: "starter",
    accent: "#00f0ff",
    secondary: "#1e293b",
    hairColor: "#00f0ff",
    skinColor: "#f8fafc",
    trailColor: "#00f0ff",
    unlockLabel: "Starter",
    unlockHint: "Unlocked by default",
  },
  {
    id: "cyan_blade",
    name: "Cyan Blade",
    tagline: "Scarf in the wind. Edge in the frame.",
    category: "chapter",
    accent: "#22d3ee",
    secondary: "#0f172a",
    hairColor: "#67e8f9",
    skinColor: "#fde6d8",
    trailColor: "#22d3ee",
    unlockLabel: "Beat Ch1",
    unlockHint: "Clear Room 10 (Boot Sector)",
  },
  {
    id: "neon_witch",
    name: "Neon Witch",
    tagline: "Pointed hat, bob cut, pure glitch magic.",
    category: "chapter",
    accent: "#c084fc",
    secondary: "#3b0764",
    hairColor: "#e879f9",
    skinColor: "#fde4e1",
    trailColor: "#d946ef",
    unlockLabel: "Beat Ch2",
    unlockHint: "Clear Room 20 (Mirage Protocol)",
  },
  {
    id: "foundry_mech",
    name: "Foundry Mech",
    tagline: "Amber furnace plating. Heavy aura.",
    category: "chapter",
    accent: "#ffb800",
    secondary: "#451a03",
    hairColor: "#fbbf24",
    skinColor: "#fef08a",
    trailColor: "#ff9e00",
    unlockLabel: "Beat Ch3",
    unlockHint: "Clear Room 30 (Grinder Foundry)",
  },
  {
    id: "pulse_ronin",
    name: "Pulse Ronin",
    tagline: "Wide bamboo visor. Rides the BPM.",
    category: "chapter",
    accent: "#10b981",
    secondary: "#064e3b",
    hairColor: "#34d399",
    skinColor: "#fde2cf",
    trailColor: "#10b981",
    unlockLabel: "Beat Ch4",
    unlockHint: "Clear Room 40 (Pulse Spire)",
  },
  {
    id: "crimson_sovereign",
    name: "Crimson Sovereign",
    tagline: "Horned crown for whoever breaks the core.",
    category: "chapter",
    accent: "#ff4655",
    secondary: "#4c0519",
    hairColor: "#fb7185",
    skinColor: "#ffe4e6",
    trailColor: "#ff4655",
    unlockLabel: "Beat Ch5",
    unlockHint: "Clear Room 50 (Kernel Panic)",
  },
  {
    id: "straw_wanderer",
    name: "Straw Wanderer",
    tagline: "Big hat energy. Refuses to sink.",
    category: "nod",
    accent: "#facc15",
    secondary: "#dc2626",
    hairColor: "#1e1b18",
    skinColor: "#f7cfa8",
    trailColor: "#facc15",
    unlockLabel: "10 Rooms",
    unlockHint: "Clear 10 rooms total",
  },
  {
    id: "loop_runner",
    name: "Loop Runner",
    tagline: "Died 25 times. Still smiling, bro.",
    category: "nod",
    accent: "#8b5cf6",
    secondary: "#1e1b4b",
    hairColor: "#1f2937",
    skinColor: "#f6d5c1",
    trailColor: "#a78bfa",
    unlockLabel: "25 Deaths",
    unlockHint: "Rack up 25 total deaths",
  },
  {
    id: "ego_striker",
    name: "Ego Striker",
    tagline: "Reads every trap a frame early.",
    category: "nod",
    accent: "#38bdf8",
    secondary: "#0c4a6e",
    hairColor: "#0f172a",
    skinColor: "#f8d8c4",
    trailColor: "#38bdf8",
    unlockLabel: "5 Parries",
    unlockHint: "Land 5 trap parries",
  },
  {
    id: "valkyrie",
    name: "Valkyrie",
    tagline: "Crimson cape, gold crest, razor poise.",
    category: "style",
    accent: "#f43f5e",
    secondary: "#fbbf24",
    hairColor: "#fef08a",
    skinColor: "#fde6dc",
    trailColor: "#fb7185",
    unlockLabel: "15 Stars",
    unlockHint: "Collect 15 total stars",
  },
  {
    id: "kunoichi",
    name: "Kunoichi",
    tagline: "Emerald twin-tails. Blink and miss her.",
    category: "style",
    accent: "#34d399",
    secondary: "#0f172a",
    hairColor: "#111827",
    skinColor: "#fce2d4",
    trailColor: "#2dd4bf",
    unlockLabel: "10 Parries / 2 Flawless",
    unlockHint: "Land 10 parries or clear 2 rooms with 0 deaths",
  },
  {
    id: "star_idol",
    name: "Star Idol",
    tagline: "Pink visor, dual ribbons, full spotlight.",
    category: "style",
    accent: "#f472b6",
    secondary: "#22d3ee",
    hairColor: "#f9a8d4",
    skinColor: "#ffe4e6",
    trailColor: "#f472b6",
    unlockLabel: "50 Stars",
    unlockHint: "Collect 50 total stars",
  },
];

export interface CharacterStats {
  clearedRooms: number;
  totalStars: number;
  zeroDeathRooms: number;
  totalDeaths: number;
  totalParries: number;
  clearedRoomIds: Set<number>;
}

export function computeCharacterStats(save: SaveData): CharacterStats {
  let clearedRooms = 0;
  let totalStars = 0;
  let zeroDeathRooms = 0;
  const clearedRoomIds = new Set<number>();

  for (const [k, rec] of Object.entries(save.records)) {
    const id = Number(k);
    if (!rec?.cleared) continue;
    clearedRooms += 1;
    clearedRoomIds.add(id);
    totalStars += Math.max(0, Math.min(3, rec.stars));
    if (rec.bestDeaths === 0) zeroDeathRooms += 1;
  }

  return {
    clearedRooms,
    totalStars,
    zeroDeathRooms,
    totalDeaths: save.totalDeaths ?? 0,
    totalParries: save.totalParries ?? 0,
    clearedRoomIds,
  };
}

export function isCharacterUnlocked(
  charId: string,
  save: SaveData,
  stats?: CharacterStats
): boolean {
  if (save.settings?.unlockAllLevels) return true;
  if (charId === DEFAULT_CHARACTER_ID) return true;
  const s = stats ?? computeCharacterStats(save);

  switch (charId) {
    case "cyan_blade":
      return s.clearedRoomIds.has(10);
    case "neon_witch":
      return s.clearedRoomIds.has(20);
    case "foundry_mech":
      return s.clearedRoomIds.has(30);
    case "pulse_ronin":
      return s.clearedRoomIds.has(40);
    case "crimson_sovereign":
      return s.clearedRoomIds.has(50);
    case "straw_wanderer":
      return s.clearedRooms >= 10;
    case "loop_runner":
      return s.totalDeaths >= 25;
    case "ego_striker":
      return s.totalParries >= 5;
    case "valkyrie":
      return s.totalStars >= 15;
    case "kunoichi":
      return s.totalParries >= 10 || s.zeroDeathRooms >= 2;
    case "star_idol":
      return s.totalStars >= 50;
    default:
      return false;
  }
}

export function getCharacterProgressText(
  charId: string,
  save: SaveData,
  stats?: CharacterStats
): string {
  const s = stats ?? computeCharacterStats(save);
  if (isCharacterUnlocked(charId, save, s)) return "UNLOCKED";
  switch (charId) {
    case "cyan_blade":
      return `Ch1 ${Math.min(10, s.clearedRooms)}/10`;
    case "neon_witch":
      return "Clear Room 20";
    case "foundry_mech":
      return "Clear Room 30";
    case "pulse_ronin":
      return "Clear Room 40";
    case "crimson_sovereign":
      return "Clear Room 50";
    case "straw_wanderer":
      return `${Math.min(10, s.clearedRooms)}/10 Rooms`;
    case "loop_runner":
      return `${Math.min(25, s.totalDeaths)}/25 Deaths`;
    case "ego_striker":
      return `${Math.min(5, s.totalParries)}/5 Parries`;
    case "valkyrie":
      return `${Math.min(15, s.totalStars)}/15 Stars`;
    case "kunoichi":
      return `${Math.min(10, s.totalParries)}/10 Parries · ${Math.min(2, s.zeroDeathRooms)}/2 0-Death`;
    case "star_idol":
      return `${Math.min(50, s.totalStars)}/50 Stars`;
    default:
      return "Locked";
  }
}

export function getCharacterById(charId: string | undefined): CharacterDef {
  return CHARACTERS.find((c) => c.id === charId) ?? CHARACTERS[0];
}

export function getUnlockedIds(save: SaveData): Set<string> {
  const stats = computeCharacterStats(save);
  const set = new Set<string>();
  for (const c of CHARACTERS) {
    if (isCharacterUnlocked(c.id, save, stats)) set.add(c.id);
  }
  return set;
}
