import type { BossDef } from "../Types.ts";

/**
 * Boss definitions for chapters 11–12:
 * - mini_glint: Chapter 11 miniboss after room 55 (Glint Sprite / Spark Pip)
 * - boss_loom: Chapter 12 main boss after room 60 (Loom of Lanes / Glitch Pip)
 */
export const BOSS_DEFS_GROUP1: BossDef[] = [
  {
    id: "mini_glint",
    chapter: 11,
    afterRoom: 55,
    isMini: true,
    name: "Glint Sprite",
    subtitle: "Quick taps. Bright teeth.",
    maxHp: 3,
    pipId: "pip_spark",
    pipName: "Spark Pip",
    pipColor: "#fde047",
    accent: "#38bdf8",
    bgTop: "#04101c",
    bgBottom: "#082036",
    style: "stomp_parry",
    defeatQuip: "Spark Pip zips onto your shoulder!",
  },
  {
    id: "boss_loom",
    chapter: 12,
    afterRoom: 60,
    isMini: false,
    name: "Loom of Lanes",
    subtitle: "Watch the 120ms safe lane, then thread it.",
    maxHp: 5,
    pipId: "pip_glitch",
    pipName: "Glitch Pip",
    pipColor: "#22d3ee",
    accent: "#fde047",
    bgTop: "#141003",
    bgBottom: "#2a2006",
    style: "weave",
    defeatQuip: "Lane preview mastered. Glitch Pip joins the loop!",
  },
];
