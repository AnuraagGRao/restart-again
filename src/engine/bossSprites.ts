/**
 * Handcrafted pixel-art boss sprites for Re:Start A:Gain?.
 *
 * All 10 mini/main bosses are painted pixel-by-pixel into an offscreen buffer,
 * outlined with a crisp 1px ink edge and cached per boss + state + animation
 * phase. Pure storybook charm: zero shadowBlur, zero external assets.
 */

type PixBuf = Array<Array<string | null>>;

// ---------------------------------------------------------------------------
// Pixel buffer toolkit
// ---------------------------------------------------------------------------

function makeBuf(w: number, h: number): PixBuf {
  return Array.from({ length: h }, () => Array<string | null>(w).fill(null));
}

function px(b: PixBuf, x: number, y: number, c: string | null): void {
  if (!c) return;
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (yi < 0 || yi >= b.length || xi < 0 || xi >= b[0].length) return;
  b[yi][xi] = c;
}

function rect(b: PixBuf, x: number, y: number, w: number, h: number, c: string): void {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) px(b, xx, yy, c);
}

function hline(b: PixBuf, x: number, y: number, len: number, c: string): void {
  for (let i = 0; i < len; i++) px(b, x + i, y, c);
}

function vline(b: PixBuf, x: number, y: number, len: number, c: string): void {
  for (let i = 0; i < len; i++) px(b, x, y + i, c);
}

/** Bresenham line, used for horns, tusks, lava cracks and ribbons. */
function line(b: PixBuf, x0: number, y0: number, x1: number, y1: number, c: string): void {
  let x = x0;
  let y = y0;
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    px(b, x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
}

function ellipse(b: PixBuf, cx: number, cy: number, rx: number, ry: number, c: string): void {
  if (rx <= 0 || ry <= 0) return;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1.05) px(b, x, y, c);
    }
  }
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

function hexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, "0");
}

/** Blend two hex colors by t in [0,1]. */
function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const k = Math.max(0, Math.min(1, t));
  return `#${hexByte(ar + (br - ar) * k)}${hexByte(ag + (bg - ag) * k)}${hexByte(
    ab + (bb - ab) * k
  )}`;
}

/** Crisp 1px dark outline around the silhouette (and interior gaps). */
function outlineBuf(b: PixBuf, color: string): PixBuf {
  const h = b.length;
  const w = b[0].length;
  const out: PixBuf = b.map((row) => row.slice());
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (b[y][x]) continue;
      const near =
        (x > 0 && b[y][x - 1]) ||
        (x < w - 1 && b[y][x + 1]) ||
        (y > 0 && b[y - 1][x]) ||
        (y < h - 1 && b[y + 1][x]);
      if (near) out[y][x] = color;
    }
  }
  return out;
}

/** Mix the outermost body pixels toward a warning color (telegraph rim). */
function rimBuf(b: PixBuf, rim: string, strength: number): void {
  const h = b.length;
  const w = b[0].length;
  const src = b.map((row) => row.slice());
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = src[y][x];
      if (!c) continue;
      const edge =
        x === 0 ||
        !src[y][x - 1] ||
        x === w - 1 ||
        !src[y][x + 1] ||
        y === 0 ||
        !src[y - 1][x] ||
        y === h - 1 ||
        !src[y + 1][x];
      if (edge) b[y][x] = mix(c, rim, strength);
    }
  }
}

/** Wash the whole sprite toward white for hit flashes. */
function tintBuf(b: PixBuf, t: number): void {
  for (let y = 0; y < b.length; y++) {
    for (let x = 0; x < b[0].length; x++) {
      const c = b[y][x];
      if (c) b[y][x] = mix(c, "#ffffff", t);
    }
  }
}

function bufToCanvas(b: PixBuf): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = b[0].length;
  c.height = b.length;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < b.length; y++) {
    for (let x = 0; x < b[0].length; x++) {
      const color = b[y][x];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

// ---------------------------------------------------------------------------
// Shared palette
// ---------------------------------------------------------------------------

const OUTLINE = "#070a12";
const WHITE = "#f8fafc";
const INK = "#141018";
const EYE_DARK = "#2a1708";
const GOLD = "#fbbf24";
const GOLD_LIGHT = "#fde68a";
const GOLD_DARK = "#a16207";
const BLUSH = "#f28ba0";

// Ch1 toad king
const TOAD = {
  green: "#3f9b46",
  light: "#74d06b",
  dark: "#1f5c2c",
  deep: "#0f3618",
  belly: "#9a7a3a",
  bellyLight: "#c9a14a",
  bellyDark: "#5c451d",
  amber: "#ffb020",
  amberBright: "#ffd166",
  mouth: "#123018",
  tongue: "#e86a8a",
};

// Ch2 mirror mask phantom
const MASK = {
  porcelain: "#e6dcf5",
  light: "#faf5ff",
  shade: "#b6a3d6",
  violet: "#8b5cf6",
  violetDark: "#4c1d95",
  glow: "#f0abfc",
  ribbon: "#f5d0fe",
};

// Ch3 obsidian lava boar
const BOAR = {
  rock: "#2b2130",
  light: "#4a3a52",
  dark: "#140d18",
  lava: "#ff6b1a",
  lavaBright: "#ffd166",
  lavaHot: "#fff3c4",
  tusk: "#f5f0dc",
  tuskShade: "#cfc4a0",
};

// Ch4 sky-belfry bell dancer
const BELL = {
  emerald: "#10b981",
  emeraldLight: "#6ee7b7",
  emeraldDark: "#065f46",
  sky: "#e8f7ff",
  skyShade: "#bae6fd",
  rose: "#f0abfc",
  clapper: "#fef08a",
};

// Ch5 royal trickster king
const JEST = {
  crimson: "#dc2643",
  crimsonDark: "#7f1d1d",
  crimsonLight: "#fda4af",
  mask: "#f8f1e3",
  maskShade: "#d6c9b4",
  violet: "#7c3aed",
  trim: "#fbbf24",
  skin: "#f5d0b5",
};

// ---------------------------------------------------------------------------
// Detail helpers
// ---------------------------------------------------------------------------

interface Flags {
  telegraph: boolean;
  dizzy: boolean;
}

/** Classic dizzy X eye. */
function dizzyEye(b: PixBuf, x: number, y: number, r: number): void {
  for (let i = -r; i <= r; i++) {
    px(b, x + i, y + i, WHITE);
    px(b, x + i, y - i, WHITE);
  }
  px(b, x, y, "#ffb020");
}

function toadCrown(b: PixBuf, cx: number, baseY: number, big: boolean): void {
  const half = big ? 7 : 5;
  const x = cx - half;
  const w = half * 2;
  rect(b, x, baseY, w, 2, GOLD_DARK);
  rect(b, x, baseY - 1, w, 1, GOLD);
  // jagged points (center tallest)
  rect(b, x, baseY - 2, 2, 2, GOLD);
  rect(b, cx - 1, baseY - 2, 2, 2, GOLD_LIGHT);
  rect(b, x + w - 2, baseY - 2, 2, 2, GOLD);
  // curled tips
  px(b, x - 1, baseY - 1, GOLD);
  px(b, x + w, baseY - 1, GOLD);
  // jewels
  px(b, cx, baseY, "#ff4655");
  px(b, x + 2, baseY, "#60a5fa");
  px(b, x + w - 3, baseY, "#60a5fa");
  px(b, cx - 1, baseY - 2, GOLD_LIGHT);
}

function toadEye(b: PixBuf, x: number, y: number, big: boolean, flags: Flags): void {
  const r = big ? 4 : 3;
  ellipse(b, x, y, r, r, TOAD.deep);
  ellipse(b, x, y, r - 1, r - 1, TOAD.green);
  ellipse(b, x, y - 1, r - 2, r - 2, TOAD.light);
  if (flags.dizzy) {
    dizzyEye(b, x, y, r - 2);
    return;
  }
  const glow = flags.telegraph;
  ellipse(b, x, y + 1, glow ? 3 : 2, 2, glow ? TOAD.amberBright : TOAD.amber);
  rect(b, x, y, 1, 2, EYE_DARK);
  px(b, x - 1, y, WHITE);
  if (glow) {
    px(b, x - 2, y + 1, "#fff3c4");
    px(b, x + 2, y + 1, "#fff3c4");
    px(b, x, y - 1, "#fff3c4");
  }
}

function maskEye(b: PixBuf, x: number, y: number, flags: Flags): void {
  if (flags.dizzy) {
    dizzyEye(b, x + 2, y, 1);
    return;
  }
  const glow = flags.telegraph ? "#fdf4ff" : MASK.glow;
  // dark almond socket makes the slit pop off the porcelain
  hline(b, x, y, 5, MASK.violetDark);
  hline(b, x + 1, y - 1, 3, MASK.violetDark);
  px(b, x, y + 1, MASK.violet);
  px(b, x + 4, y + 1, MASK.violet);
  // glowing slit
  hline(b, x + 1, y, 3, glow);
  px(b, x + 2, y - 1, glow);
  px(b, x + 1, y, "#f5d0fe");
  px(b, x + 2, y, WHITE);
  if (flags.telegraph) {
    px(b, x - 1, y, glow);
    px(b, x + 5, y, glow);
    px(b, x + 2, y - 2, glow);
  }
}

function boarEye(b: PixBuf, x: number, y: number, flags: Flags): void {
  if (flags.dizzy) {
    dizzyEye(b, x, y, 1);
    return;
  }
  const hot = flags.telegraph;
  rect(b, x - 1, y, 3, 2, hot ? BOAR.lavaBright : BOAR.lava);
  px(b, x, y, BOAR.lavaHot);
  px(b, x - 1, y - 1, BOAR.dark);
  px(b, x + 1, y - 1, BOAR.dark);
  if (hot) {
    px(b, x - 2, y + 1, BOAR.lava);
    px(b, x + 2, y + 1, BOAR.lava);
  }
}

function bellEye(b: PixBuf, x: number, y: number, flags: Flags): void {
  if (flags.dizzy) {
    dizzyEye(b, x, y, 1);
    return;
  }
  const glow = flags.telegraph ? "#f0fdfa" : "#67e8f9";
  px(b, x, y, WHITE);
  px(b, x - 1, y, glow);
  px(b, x + 1, y, glow);
  px(b, x, y + 1, "#0e7490");
  if (flags.telegraph) {
    px(b, x, y - 1, glow);
    px(b, x - 2, y, glow);
    px(b, x + 2, y, glow);
  }
}

/** Wavy 2px ribbon tail. dir = -1 flows left, 1 flows right. */
function ribbon(
  b: PixBuf,
  x0: number,
  y0: number,
  len: number,
  dir: number,
  color: string,
  dark: string
): void {
  for (let i = 0; i < len; i++) {
    const x = x0 + dir * Math.round(i * 0.45);
    const y = y0 + i + Math.round(Math.sin(i * 0.7) * 1.6);
    px(b, x, y, color);
    px(b, x, y + 1, dark);
    if (i > 2 && i % 4 === 0) px(b, x + dir, y, mix(color, "#ffffff", 0.4));
  }
}

/** Tiny gold-framed mirror shard. */
function shard(b: PixBuf, x: number, y: number, glow: string): void {
  px(b, x, y - 1, GOLD_LIGHT);
  rect(b, x - 1, y, 3, 1, glow);
  px(b, x, y + 1, GOLD_LIGHT);
  px(b, x, y, WHITE);
}

// ---------------------------------------------------------------------------
// Ch1 - Armored Frog King
// ---------------------------------------------------------------------------

function drawToad(b: PixBuf, big: boolean, phase: number, flags: Flags): void {
  const dy = phase === 1 ? -1 : 0;
  const wide = phase === 1 ? 1 : 0;

  if (big) {
    // webbed feet
    rect(b, 4, 26, 10, 5, TOAD.deep);
    rect(b, 5, 26, 8, 4, TOAD.dark);
    rect(b, 23, 26, 10, 5, TOAD.deep);
    rect(b, 24, 26, 8, 4, TOAD.dark);
    for (const tx of [5, 8, 11]) {
      px(b, tx, 30, TOAD.green);
      px(b, tx, 31, TOAD.light);
    }
    for (const tx of [24, 27, 30]) {
      px(b, tx, 30, TOAD.green);
      px(b, tx, 31, TOAD.light);
    }
    // plump body + head
    ellipse(b, 18, 20 + dy, 13 + wide, 9, TOAD.deep);
    ellipse(b, 18, 19 + dy, 12 + wide, 8, TOAD.green);
    ellipse(b, 15, 17 + dy, 8, 5, TOAD.light);
    ellipse(b, 18, 11 + dy, 12, 8, TOAD.deep);
    ellipse(b, 18, 10 + dy, 11, 7, TOAD.green);
    ellipse(b, 15, 7 + dy, 7, 4, TOAD.light);
    // stubby arms
    rect(b, 3, 15 + dy, 3, 5, TOAD.deep);
    rect(b, 4, 15 + dy, 2, 4, TOAD.green);
    px(b, 3, 20 + dy, TOAD.light);
    px(b, 2, 19 + dy, TOAD.light);
    rect(b, 30, 15 + dy, 3, 5, TOAD.deep);
    rect(b, 30, 15 + dy, 2, 4, TOAD.green);
    px(b, 32, 20 + dy, TOAD.light);
    px(b, 33, 19 + dy, TOAD.light);
    // bronze / mossy belly plate
    ellipse(b, 18, 25 + dy, 8, 5, TOAD.bellyDark);
    ellipse(b, 18, 24 + dy, 7, 4, TOAD.belly);
    hline(b, 13, 22 + dy, 10, TOAD.bellyLight);
    hline(b, 12, 24 + dy, 12, TOAD.bellyDark);
    hline(b, 13, 26 + dy, 10, TOAD.bellyLight);
    px(b, 14, 23 + dy, "#6f8f3a");
    px(b, 21, 25 + dy, "#6f8f3a");
    px(b, 12, 21 + dy, GOLD);
    px(b, 24, 21 + dy, GOLD);
    px(b, 13, 27 + dy, GOLD_LIGHT);
    px(b, 23, 27 + dy, GOLD_LIGHT);
    // glowing amber eyes
    toadEye(b, 10, 9 + dy, true, flags);
    toadEye(b, 26, 9 + dy, true, flags);
    // plump cheeks + wide toothy grin
    rect(b, 7, 13 + dy, 2, 1, BLUSH);
    rect(b, 27, 13 + dy, 2, 1, BLUSH);
    hline(b, 12, 15 + dy, 13, TOAD.mouth);
    px(b, 11, 14 + dy, TOAD.mouth);
    px(b, 24, 14 + dy, TOAD.mouth);
    rect(b, 14, 16 + dy, 9, 2, TOAD.mouth);
    rect(b, 15, 17 + dy, 7, 1, TOAD.tongue);
    px(b, 14, 16 + dy, WHITE);
    px(b, 22, 16 + dy, WHITE);
    px(b, 15, 16 + dy, WHITE);
    px(b, 21, 16 + dy, WHITE);
    hline(b, 13, 18 + dy, 11, TOAD.light);
    // crown
    toadCrown(b, 18, 3 + dy, true);
  } else {
    // webbed feet
    rect(b, 2, 18, 7, 4, TOAD.deep);
    rect(b, 3, 18, 5, 3, TOAD.dark);
    rect(b, 15, 18, 7, 4, TOAD.deep);
    rect(b, 16, 18, 5, 3, TOAD.dark);
    for (const tx of [3, 5, 7]) px(b, tx, 21, TOAD.light);
    for (const tx of [16, 18, 20]) px(b, tx, 21, TOAD.light);
    // body + head
    ellipse(b, 12, 14 + dy, 9 + wide, 7, TOAD.deep);
    ellipse(b, 12, 13 + dy, 8 + wide, 6, TOAD.green);
    ellipse(b, 10, 12 + dy, 5, 3, TOAD.light);
    ellipse(b, 12, 8 + dy, 8, 5, TOAD.deep);
    ellipse(b, 12, 7 + dy, 7, 4, TOAD.green);
    ellipse(b, 10, 5 + dy, 4, 2, TOAD.light);
    // little arms
    rect(b, 0, 10 + dy, 2, 4, TOAD.deep);
    px(b, 0, 14 + dy, TOAD.light);
    rect(b, 22, 10 + dy, 2, 4, TOAD.deep);
    px(b, 23, 14 + dy, TOAD.light);
    // belly plate
    ellipse(b, 12, 16 + dy, 5, 4, TOAD.bellyDark);
    ellipse(b, 12, 15 + dy, 4, 3, TOAD.belly);
    hline(b, 9, 14 + dy, 6, TOAD.bellyLight);
    hline(b, 9, 16 + dy, 6, TOAD.bellyDark);
    px(b, 8, 12 + dy, GOLD);
    px(b, 16, 12 + dy, GOLD);
    // eyes
    toadEye(b, 7, 6 + dy, false, flags);
    toadEye(b, 17, 6 + dy, false, flags);
    // cheeks + grin
    px(b, 5, 9 + dy, BLUSH);
    px(b, 19, 9 + dy, BLUSH);
    hline(b, 8, 10 + dy, 9, TOAD.mouth);
    px(b, 7, 9 + dy, TOAD.mouth);
    px(b, 16, 9 + dy, TOAD.mouth);
    rect(b, 10, 11 + dy, 5, 1, TOAD.mouth);
    px(b, 11, 11 + dy, WHITE);
    px(b, 13, 11 + dy, WHITE);
    hline(b, 9, 12 + dy, 7, TOAD.light);
    // crown
    toadCrown(b, 12, 2 + dy, false);
  }
}

// ---------------------------------------------------------------------------
// Ch2 - Porcelain Mirror Mask Phantom
// ---------------------------------------------------------------------------

function drawMask(b: PixBuf, big: boolean, phase: number, flags: Flags): void {
  const dy = phase === 1 ? -1 : 0;

  if (big) {
    // ghostly tail
    for (let i = 0; i < 7; i++) {
      const hw = Math.max(1, 6 - i);
      hline(b, 18 - hw, 25 + i, hw * 2, mix(MASK.violet, "#1e0a3c", 0.35 + i * 0.09));
    }
    // orbiting ribbons behind the mask
    ribbon(b, 7, 11 + dy, 14, -1, "#a78bfa", "#5b21b6");
    ribbon(b, 29, 9 + dy, 14, 1, MASK.ribbon, "#86198f");
    // floating mirror shards
    shard(b, 3, 8 + dy, MASK.glow);
    shard(b, 33, 16 + dy, MASK.glow);
    // gold filigree frame + porcelain face
    ellipse(b, 18, 14 + dy, 11, 12, GOLD_DARK);
    ellipse(b, 18, 13 + dy, 10, 11, GOLD);
    ellipse(b, 17, 13 + dy, 9, 10, MASK.shade);
    ellipse(b, 17, 12 + dy, 8, 9, MASK.porcelain);
    ellipse(b, 15, 10 + dy, 4, 4, MASK.light);
    ellipse(b, 18, 22 + dy, 5, 3, MASK.porcelain);
    px(b, 15, 24 + dy, MASK.shade);
    // violet cheek diamonds + dangling gold tears
    px(b, 11, 17 + dy, MASK.violet);
    px(b, 12, 17 + dy, MASK.violetDark);
    px(b, 25, 17 + dy, MASK.violet);
    px(b, 24, 17 + dy, MASK.violetDark);
    px(b, 9, 18 + dy, GOLD_LIGHT);
    px(b, 9, 19 + dy, GOLD);
    px(b, 27, 18 + dy, GOLD_LIGHT);
    px(b, 27, 19 + dy, GOLD);
    // forehead gem
    rect(b, 17, 7 + dy, 2, 1, MASK.violet);
    px(b, 18, 6 + dy, MASK.glow);
    px(b, 17, 8 + dy, GOLD_LIGHT);
    px(b, 18, 8 + dy, GOLD_LIGHT);
    // glowing slit eyes
    maskEye(b, 11, 12 + dy, flags);
    maskEye(b, 21, 12 + dy, flags);
    // nose ridge + dainty mischievous mouth
    px(b, 18, 15 + dy, MASK.shade);
    px(b, 17, 16 + dy, MASK.shade);
    hline(b, 16, 19 + dy, 5, MASK.violetDark);
    px(b, 15, 18 + dy, GOLD_DARK);
    px(b, 21, 18 + dy, GOLD_DARK);
    px(b, 18, 20 + dy, GOLD_LIGHT);
    // crack in the porcelain
    line(b, 23, 15 + dy, 25, 18 + dy, MASK.shade);
    px(b, 25, 19 + dy, MASK.shade);
    // gold filigree horns
    for (const s of [-1, 1] as const) {
      const bx = 18 + s * 8;
      line(b, bx, 6 + dy, 18 + s * 12, 2 + dy, GOLD_DARK);
      line(b, bx, 5 + dy, 18 + s * 12, 1 + dy, GOLD);
      line(b, bx - s, 7 + dy, 18 + s * 11, 4 + dy, GOLD_DARK);
      px(b, 18 + s * 13, 0 + dy, GOLD_LIGHT);
      px(b, 18 + s * 13, 2 + dy, GOLD_LIGHT);
      px(b, 18 + s * 11, 3 + dy, GOLD);
    }
    // one ribbon looping in front
    ribbon(b, 26, 18 + dy, 8, 1, "#f5d0fe", "#a21caf");
  } else {
    // wispy tail
    for (let i = 0; i < 4; i++) {
      const hw = Math.max(1, 3 - i);
      hline(b, 12 - hw, 17 + i, hw * 2, mix(MASK.violet, "#1e0a3c", 0.4 + i * 0.12));
    }
    ribbon(b, 5, 8 + dy, 7, -1, MASK.violet, MASK.violetDark);
    shard(b, 1, 6 + dy, MASK.glow);
    // frame + face
    ellipse(b, 12, 10 + dy, 8, 8, GOLD_DARK);
    ellipse(b, 12, 9 + dy, 7, 7, GOLD);
    ellipse(b, 12, 9 + dy, 6, 6, MASK.shade);
    ellipse(b, 11, 8 + dy, 5, 5, MASK.porcelain);
    ellipse(b, 10, 7 + dy, 2, 2, MASK.light);
    // eyes
    maskEye(b, 6, 8 + dy, flags);
    maskEye(b, 14, 8 + dy, flags);
    // mouth
    hline(b, 11, 13 + dy, 3, GOLD_DARK);
    px(b, 12, 14 + dy, GOLD_LIGHT);
    // horns
    for (const s of [-1, 1] as const) {
      line(b, 12 + s * 5, 4 + dy, 12 + s * 8, 1 + dy, GOLD_DARK);
      line(b, 12 + s * 5, 3 + dy, 12 + s * 8, 0 + dy, GOLD);
      px(b, 12 + s * 9, 0 + dy, GOLD_LIGHT);
    }
    // front ribbon
    ribbon(b, 18, 13 + dy, 5, 1, "#f5d0fe", "#a21caf");
  }
}

// ---------------------------------------------------------------------------
// Ch3 - Obsidian Lava Boar
// ---------------------------------------------------------------------------

function drawBoar(b: PixBuf, big: boolean, phase: number, flags: Flags): void {
  const dy = phase === 1 ? -1 : 0;
  const flick = phase === 1 ? 1 : 0;

  if (big) {
    // stout legs
    rect(b, 5, 25, 6, 7, BOAR.dark);
    rect(b, 25, 25, 6, 7, BOAR.dark);
    rect(b, 6, 25, 4, 5, mix(BOAR.rock, BOAR.light, 0.3));
    rect(b, 26, 25, 4, 5, mix(BOAR.rock, BOAR.light, 0.3));
    px(b, 6, 31, BOAR.lava);
    px(b, 9, 31, BOAR.lava);
    px(b, 26, 31, BOAR.lava);
    px(b, 29, 31, BOAR.lava);
    // hulking obsidian body
    ellipse(b, 18, 18 + dy, 13, 10, BOAR.dark);
    ellipse(b, 18, 17 + dy, 12, 9, BOAR.rock);
    ellipse(b, 14, 14 + dy, 7, 5, BOAR.light);
    // molten cracks across the hide
    line(b, 8, 21 + dy, 12, 18 + dy, BOAR.lava);
    line(b, 12, 18 + dy, 13, 14 + dy, BOAR.lavaBright);
    line(b, 13, 14 + dy, 17, 12 + dy, BOAR.lava);
    line(b, 22, 25 + dy, 26, 22 + dy, BOAR.lava);
    line(b, 26, 22 + dy, 25, 18 + dy, BOAR.lavaBright);
    line(b, 25, 18 + dy, 29, 15 + dy, BOAR.lava);
    px(b, 12, 18 + dy, BOAR.lavaHot);
    px(b, 25, 18 + dy, BOAR.lavaHot);
    px(b, 10, 20 + dy, BOAR.lavaHot);
    // proud head
    ellipse(b, 18, 23 + dy, 9, 7, BOAR.dark);
    ellipse(b, 18, 22 + dy, 8, 6, mix(BOAR.rock, BOAR.light, 0.6));
    // snout
    ellipse(b, 18, 27 + dy, 6, 3.5, BOAR.dark);
    ellipse(b, 18, 26 + dy, 5, 2.5, "#8a5a72");
    ellipse(b, 18, 25 + dy, 3.5, 1.2, "#a9748c");
    px(b, 16, 27 + dy, BOAR.lava);
    px(b, 20, 27 + dy, BOAR.lava);
    px(b, 16, 26 + dy, "#3b1a2a");
    px(b, 20, 26 + dy, "#3b1a2a");
    // cheeky gold nose ring
    px(b, 17, 29 + dy, GOLD);
    px(b, 19, 29 + dy, GOLD);
    px(b, 18, 30 + dy, GOLD_LIGHT);
    // ears
    px(b, 10, 15 + dy, BOAR.dark);
    px(b, 9, 14 + dy, BOAR.light);
    px(b, 26, 15 + dy, BOAR.dark);
    px(b, 27, 14 + dy, BOAR.light);
    // curved ivory / gold tusks
    for (const s of [-1, 1] as const) {
      line(b, 18 + s * 4, 27 + dy, 18 + s * 10, 21 + dy, BOAR.tuskShade);
      line(b, 18 + s * 5, 27 + dy, 18 + s * 9, 20 + dy, BOAR.tusk);
      line(b, 18 + s * 9, 20 + dy, 18 + s * 7, 18 + dy, GOLD);
      px(b, 18 + s * 7, 17 + dy, GOLD_LIGHT);
      px(b, 18 + s * 8, 21 + dy, WHITE);
    }
    // bristled fiery mane
    for (let i = 0; i < 7; i++) {
      const fx = 7 + i * 3;
      const fh = 3 + ((i * 5 + flick * 2) % 3);
      for (let k = 0; k < fh; k++) {
        const hw = Math.max(0, Math.floor((fh - k - 1) / 2));
        hline(
          b,
          fx - hw,
          10 + dy - k,
          hw * 2 + 1,
          k < 1 ? BOAR.lavaBright : k < fh - 1 ? BOAR.lava : "#c2410c"
        );
      }
      px(b, fx, 10 + dy - fh, BOAR.lavaHot);
    }
    // angry glowing eyes + brows
    boarEye(b, 12, 20 + dy, flags);
    boarEye(b, 24, 20 + dy, flags);
    rect(b, 10, 18 + dy, 4, 1, BOAR.dark);
    rect(b, 22, 18 + dy, 4, 1, BOAR.dark);
    px(b, 10, 19 + dy, BOAR.dark);
    px(b, 25, 19 + dy, BOAR.dark);
  } else {
    // legs
    rect(b, 3, 16, 4, 6, BOAR.dark);
    rect(b, 17, 16, 4, 6, BOAR.dark);
    px(b, 4, 21, BOAR.lava);
    px(b, 6, 21, BOAR.lava);
    px(b, 18, 21, BOAR.lava);
    px(b, 20, 21, BOAR.lava);
    // body
    ellipse(b, 12, 11 + dy, 9, 7, BOAR.dark);
    ellipse(b, 12, 10 + dy, 8, 6, BOAR.rock);
    ellipse(b, 10, 8 + dy, 5, 3, BOAR.light);
    // cracks
    line(b, 5, 12 + dy, 8, 10 + dy, BOAR.lava);
    line(b, 15, 7 + dy, 18, 10 + dy, BOAR.lavaBright);
    px(b, 8, 10 + dy, BOAR.lavaHot);
    // head
    ellipse(b, 12, 15 + dy, 6, 5, BOAR.dark);
    ellipse(b, 12, 14 + dy, 5, 4, mix(BOAR.rock, BOAR.light, 0.6));
    // snout
    ellipse(b, 12, 17 + dy, 3, 2, BOAR.dark);
    px(b, 11, 17 + dy, BOAR.lava);
    px(b, 13, 17 + dy, BOAR.lava);
    // tusks
    line(b, 9, 18 + dy, 5, 13 + dy, BOAR.tusk);
    line(b, 10, 18 + dy, 6, 14 + dy, BOAR.tuskShade);
    px(b, 4, 12 + dy, GOLD_LIGHT);
    line(b, 15, 18 + dy, 19, 13 + dy, BOAR.tusk);
    line(b, 14, 18 + dy, 18, 14 + dy, BOAR.tuskShade);
    px(b, 20, 12 + dy, GOLD_LIGHT);
    // mane
    for (let i = 0; i < 5; i++) {
      const fx = 5 + i * 3;
      const fh = 3 + ((i + flick) % 2);
      vline(b, fx, 6 + dy - fh, fh, BOAR.lava);
      px(b, fx, 6 + dy - fh, BOAR.lavaBright);
    }
    // eyes
    boarEye(b, 8, 13 + dy, flags);
    boarEye(b, 16, 13 + dy, flags);
  }
}

// ---------------------------------------------------------------------------
// Ch4 - Sky-Belfry Bell Dancer
// ---------------------------------------------------------------------------

function drawBell(b: PixBuf, big: boolean, phase: number, flags: Flags): void {
  const dy = phase === 1 ? -1 : 0;
  const sway = phase === 1 ? 1 : 0;

  if (big) {
    // golden bell crown atop the head
    ellipse(b, 18, 2 + dy, 3, 3, GOLD_DARK);
    ellipse(b, 18, 2 + dy, 2, 2, GOLD);
    px(b, 17, 1 + dy, GOLD_LIGHT);
    px(b, 18, 5 + dy, GOLD_LIGHT);
    // head
    ellipse(b, 18, 9 + dy, 7, 6, "#8fbfd6");
    ellipse(b, 18, 8 + dy, 6, 5, BELL.sky);
    ellipse(b, 16, 6 + dy, 3, 2, "#ffffff");
    // eyes + face
    bellEye(b, 15, 9 + dy, flags);
    bellEye(b, 21, 9 + dy, flags);
    px(b, 17, 12 + dy, "#7c5a8a");
    px(b, 18, 12 + dy, "#7c5a8a");
    px(b, 19, 12 + dy, "#7c5a8a");
    px(b, 13, 11 + dy, "#f9a8d4");
    px(b, 23, 11 + dy, "#f9a8d4");
    // dancer torso
    rect(b, 16, 13 + dy, 4, 4, BELL.emeraldDark);
    rect(b, 17, 13 + dy, 2, 3, BELL.emeraldLight);
    // ribbon sleeves / arms
    line(b, 16, 14 + dy, 11, 12 + dy, BELL.sky);
    line(b, 19, 14 + dy, 24, 12 + dy, BELL.sky);
    ribbon(b, 10, 12 + dy, 8, -1, BELL.rose, "#a21caf");
    ribbon(b, 26, 12 + dy, 8, 1, "#5eead4", "#0f766e");
    // ornate emerald-gold chime skirt
    for (let y = 15; y <= 26; y++) {
      const t = (y - 15) / 11;
      const hw = Math.round(4 + t * 10);
      const band =
        y === 16 || y === 21 || y === 25
          ? GOLD_DARK
          : y === 17 || y === 22 || y === 26
            ? GOLD
            : BELL.emerald;
      hline(b, 18 - hw, y, hw * 2 + 1, band);
      px(b, 18 - hw, y, BELL.emeraldDark);
      px(b, 18 + hw, y, BELL.emeraldDark);
    }
    // emerald panel seams
    for (const vx of [11, 18, 25]) vline(b, vx, 18, 6, BELL.emeraldDark);
    px(b, 14, 19, BELL.emeraldLight);
    px(b, 22, 20, BELL.emeraldLight);
    px(b, 18, 23, BELL.emeraldLight);
    // hanging chimes
    for (const cx of [6, 10, 14, 22, 26, 30]) {
      vline(b, cx, 27, 2, GOLD_DARK);
      px(b, cx, 29, GOLD_LIGHT);
    }
    // glowing clapper
    ellipse(b, 18 + sway, 28 + dy, 2, 2, GOLD_DARK);
    ellipse(b, 18 + sway, 28 + dy, 1, 1, BELL.clapper);
    px(b, 18 + sway, 30 + dy, "#fff7cc");
    px(b, 16 + sway, 28 + dy, "#fef3c7");
    px(b, 20 + sway, 28 + dy, "#fef3c7");
    px(b, 18 + sway, 26 + dy, "#fef3c7");
  } else {
    // bell crown
    ellipse(b, 12, 2 + dy, 2, 2, GOLD_DARK);
    px(b, 11, 1 + dy, GOLD_LIGHT);
    // head
    ellipse(b, 12, 6 + dy, 5, 4, "#8fbfd6");
    ellipse(b, 12, 5 + dy, 4, 3, BELL.sky);
    bellEye(b, 10, 6 + dy, flags);
    bellEye(b, 14, 6 + dy, flags);
    px(b, 12, 8 + dy, "#7c5a8a");
    px(b, 9, 7 + dy, "#f9a8d4");
    px(b, 15, 7 + dy, "#f9a8d4");
    // ribbons
    ribbon(b, 7, 8 + dy, 6, -1, "#5eead4", "#0f766e");
    ribbon(b, 17, 8 + dy, 6, 1, BELL.rose, "#a21caf");
    // torso
    rect(b, 11, 9 + dy, 3, 3, BELL.emeraldDark);
    px(b, 12, 9 + dy, BELL.emeraldLight);
    // chime skirt
    for (let y = 11; y <= 18; y++) {
      const t = (y - 11) / 7;
      const hw = Math.round(2 + t * 6);
      const band =
        y === 12 || y === 15 || y === 18
          ? GOLD_DARK
          : y === 13 || y === 16
            ? GOLD
            : BELL.emerald;
      hline(b, 12 - hw, y, hw * 2 + 1, band);
      px(b, 12 - hw, y, BELL.emeraldDark);
      px(b, 12 + hw, y, BELL.emeraldDark);
    }
    // chimes + clapper
    px(b, 6, 19 + dy, GOLD);
    px(b, 12, 19 + dy, GOLD);
    px(b, 18, 19 + dy, GOLD);
    ellipse(b, 12 + sway, 20 + dy, 1, 1, GOLD_LIGHT);
  }
}

// ---------------------------------------------------------------------------
// Ch5 - Royal Trickster Jester King
// ---------------------------------------------------------------------------

function drawJester(b: PixBuf, big: boolean, phase: number, flags: Flags): void {
  const dy = phase === 1 ? -1 : 0;
  const tilt = phase === 1 ? 1 : 0;

  if (big) {
    // tattered royal cape
    for (let y = 13; y <= 28; y++) {
      const t = (y - 13) / 15;
      const hw = Math.round(5 + t * 12);
      const shade = y % 5 < 2 ? JEST.crimson : JEST.crimsonDark;
      hline(b, 18 - hw, y, hw * 2 + 1, shade);
      px(b, 18 - hw, y, JEST.trim);
      px(b, 18 + hw, y, JEST.trim);
    }
    for (let i = 0; i < 6; i++) {
      const tx = 5 + i * 5;
      const th = 2 + (i % 3);
      for (let k = 0; k < th; k++) {
        hline(
          b,
          tx - (th - k),
          29 + k,
          (th - k) * 2 + 1,
          k === th - 1 ? JEST.crimsonDark : JEST.crimson
        );
      }
    }
    // legs + curled jester shoes
    rect(b, 13, 27, 3, 4, JEST.crimsonDark);
    rect(b, 20, 27, 3, 4, JEST.crimsonDark);
    rect(b, 9, 29, 5, 2, JEST.crimsonDark);
    rect(b, 22, 29, 5, 2, JEST.crimsonDark);
    px(b, 8, 30, GOLD);
    px(b, 7, 29, GOLD_LIGHT);
    px(b, 27, 30, GOLD);
    px(b, 28, 29, GOLD_LIGHT);
    // royal tunic
    rect(b, 14, 20, 8, 8, JEST.crimson);
    rect(b, 15, 20, 3, 5, JEST.crimsonLight);
    rect(b, 14, 24, 8, 2, GOLD_DARK);
    px(b, 18, 24, GOLD_LIGHT);
    px(b, 17, 25, GOLD);
    // arms + gloves
    rect(b, 11, 19, 3, 5, JEST.crimsonDark);
    rect(b, 22, 19, 3, 5, JEST.crimsonDark);
    px(b, 10, 23, WHITE);
    px(b, 25, 23, WHITE);
    // loop scepter in the right hand
    vline(b, 27, 13, 11, GOLD_DARK);
    vline(b, 26, 13, 11, GOLD);
    for (let a = 0; a < 10; a++) {
      const ang = (a / 10) * Math.PI * 2;
      px(b, 26 + Math.round(Math.cos(ang) * 2), 11 + Math.round(Math.sin(ang) * 2), GOLD_LIGHT);
    }
    px(b, 26, 11, "#f0abfc");
    // ruff collar
    for (let i = 0; i < 6; i++) {
      const rx = 11 + i * 2;
      const c = i % 2 === 0 ? JEST.crimson : GOLD;
      px(b, rx, 18, c);
      px(b, rx + 1, 18, c);
      px(b, rx, 19, mix(c, OUTLINE, 0.4));
    }
    // head
    ellipse(b, 18, 12 + dy, 8, 6, mix(JEST.skin, OUTLINE, 0.55));
    ellipse(b, 18, 12 + dy, 7, 5, JEST.skin);
    // mask
    ellipse(b, 18, 12 + dy, 7, 5, OUTLINE);
    ellipse(b, 18, 11 + dy, 6, 4, JEST.mask);
    ellipse(b, 16, 10 + dy, 3, 2, "#fffaf0");
    // eye holes
    rect(b, 13, 10 + dy, 3, 2, INK);
    rect(b, 21, 10 + dy, 3, 2, INK);
    if (flags.dizzy) {
      px(b, 13, 10 + dy, WHITE);
      px(b, 14, 11 + dy, WHITE);
      px(b, 15, 10 + dy, WHITE);
      px(b, 21, 10 + dy, WHITE);
      px(b, 22, 11 + dy, WHITE);
      px(b, 23, 10 + dy, WHITE);
    } else {
      const eyeGlow = flags.telegraph ? "#fdf4ff" : "#f0abfc";
      px(b, 14, 10 + dy, eyeGlow);
      px(b, 22, 10 + dy, eyeGlow);
      if (flags.telegraph) {
        px(b, 13, 9 + dy, "#f0abfc");
        px(b, 14, 9 + dy, eyeGlow);
        px(b, 22, 9 + dy, eyeGlow);
        px(b, 23, 9 + dy, "#f0abfc");
      }
    }
    // mischievous grin
    px(b, 12, 13 + dy, INK);
    px(b, 12, 14 + dy, INK);
    hline(b, 13, 15 + dy, 10, INK);
    px(b, 23, 14 + dy, INK);
    px(b, 24, 12 + dy, INK);
    px(b, 24, 13 + dy, INK);
    px(b, 14, 15 + dy, WHITE);
    px(b, 17, 15 + dy, WHITE);
    px(b, 20, 15 + dy, WHITE);
    px(b, 16, 16 + dy, "#ef4444");
    px(b, 18, 16 + dy, "#ef4444");
    // jagged crimson / gold crown
    const cb = 6 + dy;
    rect(b, 10, cb, 18, 2, JEST.crimsonDark);
    rect(b, 10, cb, 18, 1, GOLD_DARK);
    const heights = [3, 4, 5, 4, 3];
    for (let i = 0; i < 5; i++) {
      const tx = 10 + i * 4;
      const th = heights[i];
      const c = i % 2 === 0 ? JEST.crimson : GOLD;
      rect(b, tx, cb - th, 2, th, c);
      px(b, tx, cb - th, GOLD_LIGHT);
      px(b, tx + 1, cb - 1, mix(c, OUTLINE, 0.35));
    }
    px(b, 12, cb, "#60a5fa");
    px(b, 18, cb, "#ff4655");
    px(b, 24, cb, "#60a5fa");
  } else {
    // tattered cape
    for (let y = 9; y < 19; y++) {
      const hw = Math.round(4 + (y - 9) * 0.6);
      hline(b, 12 - hw, y, hw * 2 + 1, y % 3 === 0 ? JEST.crimsonDark : JEST.crimson);
      px(b, 12 - hw, y, JEST.trim);
      px(b, 12 + hw, y, JEST.trim);
    }
    px(b, 4, 19, JEST.crimsonDark);
    px(b, 8, 20, JEST.crimsonDark);
    px(b, 16, 20, JEST.crimsonDark);
    px(b, 20, 19, JEST.crimsonDark);
    // body
    rect(b, 9, 13, 7, 6, JEST.crimson);
    rect(b, 9, 16, 7, 1, GOLD_DARK);
    // arms
    rect(b, 6, 13, 3, 2, JEST.crimsonDark);
    rect(b, 16, 13, 3, 2, JEST.crimsonDark);
    px(b, 6, 15, WHITE);
    px(b, 18, 15, WHITE);
    // marotte staff
    vline(b, 20, 10, 8, GOLD);
    px(b, 20, 9, JEST.crimson);
    px(b, 19, 9, WHITE);
    px(b, 21, 9, WHITE);
    // head
    ellipse(b, 12, 8 + dy, 6, 5, mix(JEST.skin, OUTLINE, 0.55));
    ellipse(b, 12, 8 + dy, 5, 4, JEST.skin);
    // mask
    ellipse(b, 12, 8 + dy, 6, 4, OUTLINE);
    ellipse(b, 12, 8 + dy, 5, 3, JEST.mask);
    rect(b, 8, 7 + dy, 2, 2, INK);
    rect(b, 14, 7 + dy, 2, 2, INK);
    if (flags.dizzy) {
      px(b, 8, 7 + dy, WHITE);
      px(b, 9, 8 + dy, WHITE);
      px(b, 14, 7 + dy, WHITE);
      px(b, 15, 8 + dy, WHITE);
    } else {
      px(b, 8, 7 + dy, flags.telegraph ? "#fdf4ff" : "#f0abfc");
      px(b, 14, 7 + dy, flags.telegraph ? "#fdf4ff" : "#f0abfc");
    }
    // grin
    hline(b, 9, 10 + dy, 7, INK);
    px(b, 8, 9 + dy, INK);
    px(b, 16, 9 + dy, INK);
    px(b, 11, 11 + dy, WHITE);
    px(b, 14, 11 + dy, WHITE);
    // crown
    const cb = 4 + dy;
    rect(b, 7, cb, 11, 2, JEST.crimsonDark);
    rect(b, 7, cb, 11, 1, GOLD_DARK);
    for (let i = 0; i < 4; i++) {
      const tx = 7 + i * 3;
      const th = i === 1 || i === 2 ? 3 : 2;
      const c = i % 2 === 0 ? JEST.crimson : GOLD;
      rect(b, tx, cb - th, 2, th, c);
      px(b, tx, cb - th, GOLD_LIGHT);
    }
    px(b, 12, cb, "#ff4655");
    // shoe
    px(b, 10, 19 + tilt, GOLD);
    px(b, 17, 19 + tilt, GOLD);
  }
}

// ---------------------------------------------------------------------------
// Registry + public API
// ---------------------------------------------------------------------------

type BossArt = (b: PixBuf, big: boolean, phase: number, flags: Flags) => void;

const BOSS_ART: Record<string, BossArt> = {
  mini_toad: drawToad,
  boss_toad: drawToad,
  mini_mask: drawMask,
  boss_mask: drawMask,
  mini_boar: drawBoar,
  boss_boar: drawBoar,
  mini_bell: drawBell,
  boss_bell: drawBell,
  mini_jester: drawJester,
  boss_king: drawJester,
  // Expansion bosses reuse the 5 handcrafted boss rigs with new palettes/telegraph accents
  mini_glint: drawJester,
  boss_loom: drawBell,
  mini_razor: drawBoar,
  boss_shaft: drawBell,
  mini_mote: drawMask,
  boss_isle: drawMask,
  mini_ronin: drawJester,
  boss_ceiling: drawBoar,
  mini_herald: drawJester,
  boss_again: drawJester,
};

const BOSS_ACCENTS: Record<string, string> = {
  mini_toad: "#4ade80",
  boss_toad: "#86efac",
  mini_mask: "#c084fc",
  boss_mask: "#f0abfc",
  mini_boar: "#f97316",
  boss_boar: "#fb923c",
  mini_bell: "#34d399",
  boss_bell: "#5eead4",
  mini_jester: "#f43f5e",
  boss_king: "#ff4655",
  mini_glint: "#38bdf8",
  boss_loom: "#fde047",
  mini_razor: "#fb7185",
  boss_shaft: "#a78bfa",
  mini_mote: "#6366f1",
  boss_isle: "#2dd4bf",
  mini_ronin: "#f97316",
  boss_ceiling: "#facc15",
  mini_herald: "#f43f5e",
  boss_again: "#ffb800",
};

const bossCache = new Map<string, HTMLCanvasElement>();

function normalizeState(state: string): "idle" | "telegraph" | "hurt" | "stunned" | "defeated" {
  if (state === "telegraph") return "telegraph";
  if (state === "hurt") return "hurt";
  if (state === "stunned") return "stunned";
  if (state === "defeated") return "defeated";
  return "idle";
}

/**
 * Cached pixel-art sprite for any of the 10 bosses.
 *
 * Mini bosses render at 24x22, main bosses at 36x32 (matching their hitboxes).
 * `state` drives the telegraph rim / glowing eyes and dizzy hurt faces, while
 * `animPhase` (0 or 1) gives a subtle bounce & squash so they feel alive.
 */
export function getBossSprite(
  bossId: string,
  state: string,
  animPhase: number
): HTMLCanvasElement {
  const phase = animPhase % 2 === 0 ? 0 : 1;
  const st = normalizeState(state);
  const key = `${bossId}_${st}_${phase}`;
  const cached = bossCache.get(key);
  if (cached) return cached;

  const big = !bossId.startsWith("mini_");
  const w = big ? 36 : 24;
  const h = big ? 32 : 22;
  const flags: Flags = {
    telegraph: st === "telegraph",
    dizzy: st === "hurt" || st === "stunned" || st === "defeated",
  };

  const buf = makeBuf(w, h);
  const art = BOSS_ART[bossId] ?? drawToad;
  art(buf, big, phase, flags);

  if (st === "hurt") tintBuf(buf, 0.38);
  else if (st === "defeated") tintBuf(buf, 0.5);
  else if (st === "stunned") tintBuf(buf, 0.14);

  if (flags.telegraph) rimBuf(buf, BOSS_ACCENTS[bossId] ?? "#fde047", 0.7);

  const sprite = bufToCanvas(outlineBuf(buf, OUTLINE));
  bossCache.set(key, sprite);
  return sprite;
}
