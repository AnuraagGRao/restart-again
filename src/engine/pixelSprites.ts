/**
 * Pre-rendered crisp pixel-art sprites for Re:Start A:Gain?.
 * Offscreen canvases with imageSmoothingEnabled = false, tinted & cached per chapter.
 */
import type { ChapterDef, SpikeDir } from "./Types.ts";

function makePixelCanvas(
  grid: string[],
  palette: Record<string, string>,
  scale = 1
): HTMLCanvasElement {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const c = document.createElement("canvas");
  c.width = w * scale;
  c.height = h * scale;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const color = palette[row[x]];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    }
  }
  return c;
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16),
      parseInt(clean[1] + clean[1], 16),
      parseInt(clean[2] + clean[2], 16),
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16),
    ];
  }
  return [148, 163, 184];
}

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, "0");
}

/** Blend hex color `a` toward `b` by factor `t` in [0, 1]. */
export function mixHex(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const k = Math.max(0, Math.min(1, t));
  return `#${toHexByte(ar + (br - ar) * k)}${toHexByte(ag + (bg - ag) * k)}${toHexByte(
    ab + (bb - ab) * k
  )}`;
}

/** Convert hex color to rgba(...) string. */
export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const DEFAULT_THEME = {
  id: 0,
  accent: "#00f0ff",
  tileBase: "#16243a",
  tileHighlight: "#2b4b75",
  tileBorder: "#0d1624",
  spikeColor: "#ff4655",
};

function themeKey(chapter?: ChapterDef): string {
  return chapter ? `ch${chapter.id}` : "def";
}

function resolveTheme(chapter?: ChapterDef) {
  return chapter ?? DEFAULT_THEME;
}

function rotateCanvas(source: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = source.width;
  c.height = source.height;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return c;
}

const spriteCache = new Map<string, HTMLCanvasElement>();

export type PlayerAnimFrame = "idle" | "run1" | "run2" | "air" | "dash";

const PLAYER_TOP = [
  "....oooo....",
  "...oCCCCo...",
  "..oCWWWWCo..",
  "..oCGGGGCo..",
  "..oCCCCCCo..",
  "...oCCCCo...",
  "..ooCCCCoo..",
  ".oCCCCCCCCo.",
  ".oCWCCCCWCo.",
  ".oCCCCCCCCo.",
  "..oCCCCCCo..",
];

const PLAYER_LEGS: Record<Exclude<PlayerAnimFrame, "dash">, string[]> = {
  idle: [
    "..oCCooCCo..",
    "..oDD..DDo..",
    "..oDD..DDo..",
    ".oBBB..BBBo.",
    ".oooo..oooo.",
  ],
  run1: [
    "..oCCooCCo..",
    ".oDD....DDo.",
    ".oDD....DDo.",
    "oBBo....oBBo",
    "oooo....oooo",
  ],
  run2: [
    "..oCCooCCo..",
    "..oDD..DDo..",
    "..oDD..DDo..",
    "..oBB..BBo..",
    "..ooo..ooo..",
  ],
  air: [
    "..oCCCCCCo..",
    "..oDDooDDo..",
    "..oDDooDDo..",
    "..oBBooBBo..",
    "...oo..oo...",
  ],
};

const PLAYER_DASH_GRID = [
  "................",
  "....oooooo......",
  "...oCCCCCCoo....",
  "..oCWWWWCCCCo...",
  ".oCCCCGGGGGGo...",
  "oCCCCCCCCCCCCCo.",
  "oCCCCCCCCCCCCCCo",
  ".oCCCCCCCCCCCCo.",
  "..ooCCCCCCCCoo..",
  "....oCCCCCCo....",
  "...oDDooDDo.....",
  "...ooo..ooo.....",
];

/** 12x16 pixel-art runner with dynamic dash-ready & optional accent tint. */
export function getPlayerSprite(
  frame: PlayerAnimFrame,
  dashReady: boolean,
  accentColor = "#00f0ff"
): HTMLCanvasElement {
  const key = `player_${frame}_${dashReady ? accentColor : "spent"}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const palette = {
    o: "#070a12",
    C: dashReady ? accentColor : "#94a3b8",
    W: "#f8fafc",
    G: dashReady ? "#ffb800" : "#ff4655",
    D: "#334155",
    B: "#1e293b",
  };

  const grid = frame === "dash" ? PLAYER_DASH_GRID : [...PLAYER_TOP, ...PLAYER_LEGS[frame]];
  const sprite = makePixelCanvas(grid, palette, 1);
  spriteCache.set(key, sprite);
  return sprite;
}

/** 8x10 golden dash crystal (optional tint override). */
export function getCrystalSprite(accentColor = "#ffb800"): HTMLCanvasElement {
  const key = `crystal_${accentColor}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const grid = [
    "........",
    "...oo...",
    "..oYYo..",
    ".oYWYYo.",
    "oYWYYYYo",
    "oYYYYYYo",
    ".oYYYYo.",
    "..oYYo..",
    "...oo...",
    "........",
  ];
  const sprite = makePixelCanvas(
    grid,
    {
      o: mixHex(accentColor, "#180a02", 0.78),
      Y: accentColor,
      W: mixHex(accentColor, "#ffffff", 0.8),
    },
    1
  );
  spriteCache.set(key, sprite);
  return sprite;
}

/** 16x24 checkpoint beacon (inactive slate / active neon accent). */
export function getCheckpointSprite(
  active: boolean,
  accentColor = "#00f0ff"
): HTMLCanvasElement {
  const key = `checkpoint_${active ? accentColor : "off"}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const grid = [
    "........",
    "..oooo..",
    ".oAAAAo.",
    ".oAWWAo.",
    ".oAAAAo.",
    "..oooo..",
    "...oo...",
    "...oo...",
    "...oo...",
    "...oo...",
    "...oo...",
    "..oooo..",
  ];
  const sprite = makePixelCanvas(
    grid,
    {
      o: "#070a12",
      A: active ? accentColor : "#475569",
      W: active ? mixHex(accentColor, "#ffffff", 0.82) : "#94a3b8",
    },
    2
  );
  spriteCache.set(key, sprite);
  return sprite;
}

const PORTAL_FRAMES = [
  [
    "..oooo..",
    ".oCCCCo.",
    "oCWCCCCo",
    "oCWCCCCo",
    "oCWWCCCo",
    "oCWWCCCo",
    "oCWWCCCo",
    "oCWWCCCo",
    "oCWWCCCo",
    "oCWWCCCo",
    "oCWCCCCo",
    "oCWCCCCo",
    "oCWCCCCo",
    "oCWCCCCo",
    ".oCCCCo.",
    "..oooo..",
  ],
  [
    "..oooo..",
    ".oCCCCo.",
    "oCCWCCCo",
    "oCCWCCCo",
    "oCCWWCCo",
    "oCCWWCCo",
    "oCCWWCCo",
    "oCCWWCCo",
    "oCCWWCCo",
    "oCCWWCCo",
    "oCCWCCCo",
    "oCCWCCCo",
    "oCCWCCCo",
    "oCCWCCCo",
    ".oCCCCo.",
    "..oooo..",
  ],
  [
    "..oooo..",
    ".oCCCCo.",
    "oCCCCWCo",
    "oCCCCWCo",
    "oCCCWWCo",
    "oCCCWWCo",
    "oCCCWWCo",
    "oCCCWWCo",
    "oCCCWWCo",
    "oCCCWWCo",
    "oCCCCWCo",
    "oCCCCWCo",
    "oCCCCWCo",
    "oCCCCWCo",
    ".oCCCCo.",
    "..oooo..",
  ],
  [
    "..oooo..",
    ".oCCCCo.",
    "oCCWCCCo",
    "oCWWCCCo",
    "oCWWCCCo",
    "oCCWWCCo",
    "oCCWWCCo",
    "oCCWWCCo",
    "oCWWCCCo",
    "oCWWCCCo",
    "oCCWWCCo",
    "oCCWCCCo",
    "oCCWCCCo",
    "oCCWCCCo",
    ".oCCCCo.",
    "..oooo..",
  ],
];

/** 16x32 animated portal gate themed to the active chapter. */
export function getPortalSprite(frame: number, chapter?: ChapterDef): HTMLCanvasElement {
  const f = ((frame % 4) + 4) % 4;
  const key = `portal_${themeKey(chapter)}_${f}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const theme = resolveTheme(chapter);
  const sprite = makePixelCanvas(
    PORTAL_FRAMES[f],
    {
      o: mixHex(theme.accent, "#05070e", 0.8),
      C: mixHex(theme.accent, "#0b1220", 0.48),
      W: mixHex(theme.accent, "#ffffff", 0.65),
    },
    2
  );
  spriteCache.set(key, sprite);
  return sprite;
}

/**
 * 16x32 subtly suspicious fake portal gate.
 * Almost identical to the real portal so it tricks players, with subtle crimson/violet
 * glitch specks and micro-shearing on alternating frames.
 */
export function getFakePortalSprite(frame: number, chapter?: ChapterDef): HTMLCanvasElement {
  const f = ((frame % 4) + 4) % 4;
  const key = `fake_portal_${themeKey(chapter)}_${f}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const theme = resolveTheme(chapter);
  const base = makePixelCanvas(
    PORTAL_FRAMES[f],
    {
      o: mixHex(theme.accent, "#16060d", 0.78),
      C: mixHex(theme.accent, "#240a20", 0.5),
      W: mixHex(theme.accent, "#f9e8f4", 0.62),
    },
    2
  );

  const c = document.createElement("canvas");
  c.width = base.width;
  c.height = base.height;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0);

  // Subtle crimson/violet glitch artifacts — tiny tell for observant players
  if (f === 1) {
    ctx.fillStyle = "#ff4655";
    ctx.fillRect(6, 10, 4, 2);
    ctx.fillStyle = "#d946ef";
    ctx.fillRect(8, 22, 2, 2);
  } else if (f === 3) {
    // 1-2px horizontal micro-shear slice on peak glitch frame
    ctx.clearRect(0, 12, 16, 4);
    ctx.drawImage(base, 0, 12, 16, 4, 1, 12, 16, 4);
    ctx.fillStyle = "rgba(255, 70, 85, 0.75)";
    ctx.fillRect(2, 12, 4, 2);
    ctx.fillStyle = "rgba(192, 38, 211, 0.75)";
    ctx.fillRect(10, 14, 4, 2);
  } else {
    ctx.fillStyle = "rgba(217, 70, 239, 0.45)";
    ctx.fillRect(6, 16, 2, 2);
  }

  spriteCache.set(key, c);
  return c;
}

/**
 * 16x16 pixel-art spike crystal derived from one up-facing grid.
 * Note: Canvas 2D positive rotation is clockwise, so right = +90deg, left = -90deg.
 */
export function getSpikeSprite(direction: SpikeDir, chapter?: ChapterDef): HTMLCanvasElement {
  const key = `spike_${themeKey(chapter)}_${direction}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const theme = resolveTheme(chapter);
  const up = makePixelCanvas(
    [
      "........",
      "........",
      "...oo...",
      "..oWWo..",
      "..oRRo..",
      ".oRRRRo.",
      "oRRRRRRo",
      "oooooooo",
    ],
    {
      o: mixHex(theme.spikeColor, "#0c0407", 0.78),
      R: theme.spikeColor,
      W: mixHex(theme.spikeColor, "#ffffff", 0.72),
    },
    2
  );
  if (direction === "up") {
    spriteCache.set(key, up);
    return up;
  }
  const angle = direction === "down" ? 180 : direction === "right" ? 90 : -90;
  const rotated = rotateCanvas(up, angle);
  spriteCache.set(key, rotated);
  return rotated;
}

/** 16x16 pre-rendered solid tile with chapter-themed bevel and deterministic detail variety. */
export function getSolidTileSprite(variant: number, chapter?: ChapterDef): HTMLCanvasElement {
  const v = ((variant % 4) + 4) % 4;
  const key = `tile_${themeKey(chapter)}_${v}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const theme = resolveTheme(chapter);
  const outer = mixHex(theme.tileBorder, "#02040a", 0.45);
  const core = mixHex(theme.tileBase, "#05070e", 0.25);
  const inner = mixHex(theme.tileBase, "#000000", 0.14);
  const detail = mixHex(theme.tileHighlight, theme.tileBase, 0.55);
  const rivet = mixHex(theme.tileHighlight, "#cbd5e1", 0.25);
  const led = mixHex(theme.accent, theme.tileBase, 0.42);

  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  // Base fill + bevel edges
  ctx.fillStyle = theme.tileBorder;
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = theme.tileHighlight;
  ctx.fillRect(0, 0, 16, 2);
  ctx.fillRect(0, 0, 2, 16);
  ctx.fillStyle = outer;
  ctx.fillRect(0, 14, 16, 2);
  ctx.fillRect(14, 0, 2, 16);

  // Inner plate
  ctx.fillStyle = theme.tileBase;
  ctx.fillRect(2, 2, 12, 12);
  ctx.fillStyle = inner;
  ctx.fillRect(3, 3, 10, 10);

  // Corner rivets
  ctx.fillStyle = rivet;
  ctx.fillRect(3, 3, 1, 1);
  ctx.fillRect(12, 3, 1, 1);
  ctx.fillRect(3, 12, 1, 1);
  ctx.fillRect(12, 12, 1, 1);

  if (v === 1) {
    ctx.fillStyle = detail;
    ctx.fillRect(4, 5, 4, 1);
    ctx.fillRect(8, 10, 4, 1);
    ctx.fillStyle = core;
    ctx.fillRect(5, 8, 6, 1);
  } else if (v === 2) {
    ctx.fillStyle = detail;
    ctx.fillRect(5, 10, 2, 2);
    ctx.fillRect(9, 4, 2, 2);
    ctx.fillStyle = led;
    ctx.fillRect(6, 5, 2, 1);
  } else if (v === 3) {
    ctx.fillStyle = detail;
    ctx.fillRect(7, 4, 2, 8);
    ctx.fillStyle = core;
    ctx.fillRect(4, 7, 8, 1);
    ctx.fillStyle = led;
    ctx.fillRect(10, 10, 1, 1);
  }

  spriteCache.set(key, c);
  return c;
}

/**
 * 16x16 fake solid floor tile.
 * Almost identical to solid tile to fool players, with a tiny 1-2px hairline crack tell!
 */
export function getFakeFloorSprite(seed: number, chapter: ChapterDef): HTMLCanvasElement {
  const v = ((seed % 3) + 3) % 3;
  const key = `fakefloor_${themeKey(chapter)}_${v}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const base = getSolidTileSprite(v, chapter);
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0);

  // Subtle 1px hairline fracture tell for eagle-eyed players
  ctx.fillStyle = mixHex(chapter.tileBorder, "#000000", 0.65);
  if (v === 0) {
    ctx.fillRect(9, 0, 1, 1);
    ctx.fillRect(8, 1, 1, 1);
    ctx.fillRect(11, 14, 1, 2);
  } else if (v === 1) {
    ctx.fillRect(5, 1, 1, 1);
    ctx.fillRect(6, 2, 1, 1);
    ctx.fillRect(4, 13, 1, 2);
  } else {
    ctx.fillRect(11, 0, 1, 1);
    ctx.fillRect(10, 1, 1, 1);
    ctx.fillRect(10, 14, 1, 1);
  }
  // Faint desaturated highlight pixel on top bevel
  ctx.fillStyle = mixHex(chapter.tileHighlight, chapter.tileBase, 0.45);
  ctx.fillRect(v === 1 ? 6 : 8, 0, 1, 1);

  spriteCache.set(key, c);
  return c;
}

/** 16x16 cracked fractured crumbling platform tile. */
export function getCrumbleTileSprite(shaking: boolean, chapter: ChapterDef): HTMLCanvasElement {
  const key = `crumble_${themeKey(chapter)}_${shaking ? "shake" : "idle"}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  const body = mixHex(chapter.tileBase, "#473526", 0.35);
  const top = mixHex(chapter.tileHighlight, "#a17d57", 0.25);
  const edge = mixHex(chapter.tileBorder, "#090605", 0.55);
  const fissure = "#05060a";
  const warnGlow = shaking ? mixHex(chapter.spikeColor, "#ffb800", 0.45) : "#271d18";

  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = top;
  ctx.fillRect(1, 0, 14, 2);
  ctx.fillStyle = body;
  ctx.fillRect(1, 2, 14, 12);

  // Chunked fracture seams
  ctx.fillStyle = fissure;
  // Upper-center crack
  ctx.fillRect(7, 0, 1, 4);
  ctx.fillRect(8, 3, 1, 3);
  ctx.fillRect(6, 5, 2, 1);
  // Diagonal split
  ctx.fillRect(4, 6, 2, 1);
  ctx.fillRect(3, 7, 2, 2);
  ctx.fillRect(9, 6, 3, 1);
  ctx.fillRect(11, 7, 2, 2);
  ctx.fillRect(7, 9, 1, 5);
  ctx.fillRect(6, 12, 2, 2);

  // Subtle corner notches showing fragility
  ctx.clearRect(0, 14, 2, 2);
  ctx.clearRect(14, 14, 2, 2);

  // Hot internal cracks when shaking
  if (shaking) {
    ctx.fillStyle = warnGlow;
    ctx.fillRect(7, 2, 1, 2);
    ctx.fillRect(8, 5, 1, 1);
    ctx.fillRect(5, 6, 1, 1);
    ctx.fillRect(10, 6, 1, 1);
    ctx.fillRect(7, 10, 1, 2);
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(7, 6, 1, 1);
  } else {
    ctx.fillStyle = warnGlow;
    ctx.fillRect(7, 10, 1, 1);
  }

  spriteCache.set(key, c);
  return c;
}

/** 16x16 classic Kaizo exclamation/hazard steel block with glowing rivets. */
export function getInvisibleBlockSprite(accent: string): HTMLCanvasElement {
  const key = `kaizo_block_${accent}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const outline = "#070a12";
  const steel = "#1f2937";
  const light = "#475569";
  const dark = "#0f172a";

  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = outline;
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = light;
  ctx.fillRect(1, 1, 14, 14);
  ctx.fillStyle = dark;
  ctx.fillRect(2, 2, 13, 13);
  ctx.fillStyle = steel;
  ctx.fillRect(2, 2, 12, 12);

  // Glowing corner rivets
  ctx.fillStyle = accent;
  ctx.fillRect(2, 2, 1, 1);
  ctx.fillRect(13, 2, 1, 1);
  ctx.fillRect(2, 13, 1, 1);
  ctx.fillRect(13, 13, 1, 1);

  // Crisp inner hazard accent frame
  ctx.fillStyle = mixHex(accent, "#0f172a", 0.55);
  ctx.fillRect(4, 3, 8, 1);
  ctx.fillRect(4, 12, 8, 1);

  // Crisp centered '!' exclamation mark
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(7, 4, 2, 5);
  ctx.fillRect(7, 10, 2, 2);
  ctx.fillStyle = accent;
  ctx.fillRect(7, 4, 2, 1);
  ctx.fillRect(7, 10, 2, 1);

  spriteCache.set(key, c);
  return c;
}

/** Mechanical bounce spring coil + neon pad cap (16x16, rotated per dir). */
export function getSpringSprite(
  dir: "up" | "left" | "right",
  extended: boolean,
  accent: string
): HTMLCanvasElement {
  const key = `spring_${dir}_${extended ? "ext" : "comp"}_${accent}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  const metal = "#64748b";
  const metalHi = "#cbd5e1";
  const dark = "#090d16";
  const padBright = mixHex(accent, "#ffffff", 0.55);

  // Base plate anchored at bottom (y=13..15)
  ctx.fillStyle = dark;
  ctx.fillRect(1, 13, 14, 3);
  ctx.fillStyle = "#334155";
  ctx.fillRect(2, 14, 12, 1);
  ctx.fillStyle = metal;
  ctx.fillRect(3, 13, 10, 1);

  if (extended) {
    // Tall zig-zag metallic coil
    ctx.fillStyle = dark;
    ctx.fillRect(4, 5, 8, 8);
    ctx.fillStyle = metal;
    ctx.fillRect(5, 11, 6, 1);
    ctx.fillRect(4, 9, 8, 1);
    ctx.fillRect(5, 7, 6, 1);
    ctx.fillStyle = metalHi;
    ctx.fillRect(5, 6, 2, 1);
    ctx.fillRect(9, 8, 2, 1);
    ctx.fillRect(5, 10, 2, 1);

    // Launched pad cap at top (y=1..5)
    ctx.fillStyle = dark;
    ctx.fillRect(0, 1, 16, 5);
    ctx.fillStyle = accent;
    ctx.fillRect(1, 2, 14, 3);
    ctx.fillStyle = padBright;
    ctx.fillRect(2, 2, 12, 1);
  } else {
    // Compressed tight coil
    ctx.fillStyle = dark;
    ctx.fillRect(4, 11, 8, 2);
    ctx.fillStyle = metal;
    ctx.fillRect(5, 12, 6, 1);
    ctx.fillStyle = metalHi;
    ctx.fillRect(6, 11, 4, 1);

    // Resting pad cap sitting near bottom (y=8..11)
    ctx.fillStyle = dark;
    ctx.fillRect(0, 8, 16, 4);
    ctx.fillStyle = accent;
    ctx.fillRect(1, 9, 14, 2);
    ctx.fillStyle = padBright;
    ctx.fillRect(2, 9, 12, 1);
  }

  // Up orientation has pad at top; rotate +90deg for right, -90deg for left
  const result =
    dir === "up" ? c : rotateCanvas(c, dir === "right" ? 90 : -90);
  spriteCache.set(key, result);
  return result;
}

/** Serrated circular metallic saw blade with glowing center hub. */
export function getSawSprite(accentColor: string, r = 8): HTMLCanvasElement {
  const rad = Math.max(4, Math.round(r));
  const key = `saw_${accentColor}_${rad}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const size = (rad + 2) * 2;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  const cx = size / 2;
  const cy = size / 2;
  const teeth = Math.max(8, Math.min(14, Math.round(rad * 1.15)));

  // Outer serrated teeth silhouette (dark outline)
  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const aTip = a0 + (0.28 / teeth) * Math.PI * 2;
    const aMid = a0 + (0.72 / teeth) * Math.PI * 2;
    const rInner = Math.max(2, rad - 2);
    const rOuter = rad + 1.5;

    if (i === 0) {
      ctx.moveTo(cx + Math.cos(a0) * rInner, cy + Math.sin(a0) * rInner);
    } else {
      ctx.lineTo(cx + Math.cos(a0) * rInner, cy + Math.sin(a0) * rInner);
    }
    ctx.lineTo(cx + Math.cos(aTip) * rOuter, cy + Math.sin(aTip) * rOuter);
    ctx.lineTo(cx + Math.cos(aMid) * (rInner + 0.5), cy + Math.sin(aMid) * (rInner + 0.5));
  }
  ctx.closePath();
  ctx.fillStyle = "#64748b";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = "#090d16";
  ctx.stroke();

  // Metallic tooth edge sheen
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2, rad - 1.5), 0, Math.PI * 2);
  ctx.fillStyle = "#475569";
  ctx.fill();

  // Specular inner steel bevel ring
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2, rad - 3), -Math.PI * 0.85, Math.PI * 0.15);
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Dark inner cutout ring
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2, Math.floor(rad * 0.48)), 0, Math.PI * 2);
  ctx.fillStyle = "#0f172a";
  ctx.fill();

  // Glowing center hub
  const hubR = Math.max(1.5, Math.floor(rad * 0.28));
  ctx.beginPath();
  ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
  ctx.fillStyle = accentColor;
  ctx.fill();

  // Crisp bright center pixel
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(Math.floor(cx) - 1, Math.floor(cy) - 1, 2, 2);

  spriteCache.set(key, c);
  return c;
}

/** Heavy industrial crusher block with diagonal hazard stripes & bottom spikes. */
export function getCrusherSprite(
  w: number,
  h: number,
  warning: boolean,
  chapter: ChapterDef
): HTMLCanvasElement {
  const iw = Math.max(16, Math.round(w));
  const ih = Math.max(16, Math.round(h));
  const key = `crusher_${themeKey(chapter)}_${iw}x${ih}_${warning ? "warn" : "idle"}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const c = document.createElement("canvas");
  c.width = iw;
  c.height = ih;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  const spikeH = Math.min(5, Math.floor(ih * 0.22));
  const bodyH = ih - spikeH;
  const stripeH = Math.min(6, Math.max(4, Math.floor(bodyH * 0.25)));
  const stripeY = bodyH - stripeH - 1;

  // Heavy steel body
  ctx.fillStyle = "#07090e";
  ctx.fillRect(0, 0, iw, bodyH);
  ctx.fillStyle = mixHex(chapter.tileBase, "#334155", 0.55);
  ctx.fillRect(1, 1, iw - 2, bodyH - 2);
  ctx.fillStyle = mixHex(chapter.tileHighlight, "#64748b", 0.35);
  ctx.fillRect(1, 1, iw - 2, 2);
  ctx.fillRect(1, 1, 2, bodyH - 2);

  // Inner recessed armor panel
  if (stripeY > 6) {
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(4, 4, iw - 8, stripeY - 5);
    ctx.fillStyle = mixHex(chapter.tileBase, "#1e293b", 0.5);
    ctx.fillRect(5, 5, iw - 10, stripeY - 7);
    // Corner bolts
    ctx.fillStyle = warning ? "#ff4655" : "#94a3b8";
    ctx.fillRect(6, 6, 1, 1);
    ctx.fillRect(iw - 7, 6, 1, 1);
    if (stripeY - 7 >= 5) {
      ctx.fillRect(6, stripeY - 4, 1, 1);
      ctx.fillRect(iw - 7, stripeY - 4, 1, 1);
    }
  }

  // Diagonal hazard stripe band
  const stripeColor = warning ? "#ff4655" : "#ffb800";
  ctx.save();
  ctx.beginPath();
  ctx.rect(1, stripeY, iw - 2, stripeH);
  ctx.clip();
  ctx.fillStyle = "#111827";
  ctx.fillRect(1, stripeY, iw - 2, stripeH);
  ctx.fillStyle = stripeColor;
  for (let x = -stripeH; x < iw + stripeH; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, stripeY + stripeH);
    ctx.lineTo(x + 4, stripeY + stripeH);
    ctx.lineTo(x + 4 + stripeH, stripeY);
    ctx.lineTo(x + stripeH, stripeY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Bottom jagged spikes
  const toothW = 8;
  const toothCount = Math.max(2, Math.floor(iw / toothW));
  const actualW = iw / toothCount;
  for (let i = 0; i < toothCount; i++) {
    const tx = i * actualW;
    ctx.beginPath();
    ctx.moveTo(tx, bodyH);
    ctx.lineTo(tx + actualW, bodyH);
    ctx.lineTo(tx + actualW / 2, ih);
    ctx.closePath();
    ctx.fillStyle = warning ? "#ff4655" : "#cbd5e1";
    ctx.fill();
    ctx.strokeStyle = "#090d16";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle glint on left tooth slope
    ctx.fillStyle = warning ? "#fecdd3" : "#f8fafc";
    ctx.fillRect(Math.round(tx + actualW * 0.35), bodyH, 1, Math.max(1, spikeH - 2));
  }

  spriteCache.set(key, c);
  return c;
}
