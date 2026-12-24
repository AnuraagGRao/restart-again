/**
 * Handcrafted 10x10 pixel-art companion Pips + the rescue cage for
 * Re:Start A:Gain?.
 *
 * Every Pip is painted pixel-by-pixel from PIP_COLORS, outlined with a crisp
 * ink edge, and animated between two frames (ear / wing / flame / hop wobble).
 * The cage is an 18x22 hanging iron-and-glass bell that shatters into broken
 * bars, glass shards and a cracked base. All canvases are cached, and there is
 * zero shadowBlur: pure chunky pixel charm.
 */
import { PIP_COLORS } from "./Bosses.ts";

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

function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a);
  const [br, bg, bb] = parseHex(b);
  const k = Math.max(0, Math.min(1, t));
  return `#${hexByte(ar + (br - ar) * k)}${hexByte(ag + (bg - ag) * k)}${hexByte(
    ab + (bb - ab) * k
  )}`;
}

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
// Palettes
// ---------------------------------------------------------------------------

const OUTLINE = "#070a12";
const WHITE = "#f8fafc";
const INK = "#1a1020";
const BLUSH = "#f472b6";
const GOLD = "#fbbf24";
const GOLD_LIGHT = "#fde68a";
const GOLD_DARK = "#a16207";

interface PipPal {
  body: string;
  light: string;
  dark: string;
  accent: string;
  accentLight: string;
  accentDark: string;
}

function paletteFor(pipId: string): PipPal {
  const def = PIP_COLORS[pipId] ?? { body: "#4ade80", accent: "#bbf7d0" };
  return {
    body: def.body,
    light: mix(def.body, "#ffffff", 0.55),
    dark: mix(def.body, OUTLINE, 0.55),
    accent: def.accent,
    accentLight: mix(def.accent, "#ffffff", 0.5),
    accentDark: mix(def.accent, OUTLINE, 0.5),
  };
}

// ---------------------------------------------------------------------------
// The 10 Pips
// ---------------------------------------------------------------------------

type PipArt = (b: PixBuf, frame: number, p: PipPal) => void;

/** Green leaf bud with a tiny smile. Frame 1 wiggles the leaves. */
function drawSprout(b: PixBuf, frame: number, p: PipPal): void {
  const wob = frame === 1 ? 1 : 0;
  vline(b, 5, 2 + wob, 3, p.dark);
  // left leaf
  rect(b, 1, 3 - wob, 3, 2, p.body);
  px(b, 2, 2 - wob, p.light);
  px(b, 1, 3 - wob, p.light);
  px(b, 3, 4 - wob, p.dark);
  // right leaf
  rect(b, 6, 2 + wob, 3, 2, p.body);
  px(b, 7, 1 + wob, p.light);
  px(b, 8, 2 + wob, p.light);
  px(b, 6, 4 + wob, p.dark);
  // bud body
  ellipse(b, 5, 6, 3, 3, p.dark);
  ellipse(b, 5, 6, 2.6, 2.6, p.body);
  ellipse(b, 4, 5, 1.6, 1.2, p.light);
  // face
  px(b, 3, 6, INK);
  px(b, 6, 6, INK);
  px(b, 3, 5, WHITE);
  px(b, 6, 5, WHITE);
  px(b, 4, 8, p.dark);
  px(b, 5, 8, p.dark);
  px(b, 2, 7, BLUSH);
  px(b, 7, 7, BLUSH);
}

/** Tiny crowned frog. Frame 1 squashes wide and kicks its feet out. */
function drawFrog(b: PixBuf, frame: number, p: PipPal): void {
  const sq = frame === 1 ? 1 : 0;
  // gold crown
  const cy = 1;
  rect(b, 3, cy, 4, 1, GOLD);
  px(b, 3, cy - 1, GOLD_LIGHT);
  px(b, 5, cy - 1, GOLD_LIGHT);
  px(b, 7, cy - 1, GOLD_LIGHT);
  px(b, 5, cy, "#ff4655");
  // round body
  ellipse(b, 5, 6, 3 + sq, 2.5, p.dark);
  ellipse(b, 5, 6, 2.6 + sq, 2.1, p.body);
  ellipse(b, 4, 5, 1.5, 1, p.light);
  // eye bumps
  ellipse(b, 3, 3, 1.2, 1.2, p.dark);
  ellipse(b, 6, 3, 1.2, 1.2, p.dark);
  px(b, 3, 3, WHITE);
  px(b, 6, 3, WHITE);
  px(b, 3, 4, INK);
  px(b, 6, 4, INK);
  // grin
  hline(b, 4, 7, 3, p.dark);
  px(b, 3, 6, p.dark);
  px(b, 6, 6, p.dark);
  // feet
  rect(b, 2 - sq, 8, 2, 1, p.dark);
  rect(b, 6 + sq, 8, 2, 1, p.dark);
  px(b, 2, 6, BLUSH);
  px(b, 7, 6, BLUSH);
}

/** Lavender star wisp. Frame 1 stretches its sparkle arms. */
function drawWisp(b: PixBuf, frame: number, p: PipPal): void {
  const tw = frame === 1 ? 1 : 0;
  // trailing wisps
  px(b, 3, 8, p.dark);
  px(b, 5, 8, p.dark);
  px(b, 7, 8, p.dark);
  px(b, 2, 9, p.body);
  px(b, 6, 9, p.body);
  // star arms
  vline(b, 5, 2 - tw, 6 + tw, p.body);
  hline(b, 1 - tw, 4, 8 + tw * 2, p.body);
  px(b, 5, 1 - tw, p.light);
  px(b, 5, 7, p.dark);
  // diagonal sparkles
  px(b, 3, 2, p.light);
  px(b, 7, 2, p.light);
  px(b, 3, 6, p.light);
  px(b, 7, 6, p.light);
  // glowing core with a cute face
  ellipse(b, 5, 4, 2.4, 2.2, p.light);
  px(b, 5, 3, WHITE);
  px(b, 4, 3, p.accentLight);
  px(b, 6, 3, p.accentLight);
  px(b, 4, 4, INK);
  px(b, 6, 4, INK);
  px(b, 5, 5, INK);
  px(b, 3, 5, BLUSH);
  px(b, 7, 5, BLUSH);
}

/** Round masked lantern owl. Frame 1 flaps its wings up. */
function drawOwl(b: PixBuf, frame: number, p: PipPal): void {
  const flap = frame === 1 ? -1 : 0;
  const mask = mix(p.body, "#ffffff", 0.8);
  // ear tufts
  px(b, 2, 2 + flap, p.dark);
  px(b, 2, 3, p.body);
  px(b, 7, 2 + flap, p.dark);
  px(b, 7, 3, p.body);
  // body
  ellipse(b, 5, 6, 3.4, 3.4, p.dark);
  ellipse(b, 5, 6, 3, 3, p.body);
  ellipse(b, 4, 5, 1.5, 1.5, p.light);
  // wings
  rect(b, 1, 5 + flap, 1, 3, p.dark);
  rect(b, 8, 5 + flap, 1, 3, p.dark);
  // masked eye band
  rect(b, 2, 4, 6, 2, mask);
  px(b, 2, 4, WHITE);
  // eyes
  px(b, 3, 4, WHITE);
  px(b, 6, 4, WHITE);
  px(b, 3, 5, INK);
  px(b, 6, 5, INK);
  // beak
  px(b, 4, 6, GOLD);
  px(b, 5, 6, GOLD);
  px(b, 4, 7, GOLD_DARK);
  // lantern belly
  rect(b, 4, 8, 3, 1, "#fef08a");
  px(b, 5, 8, "#fff7cc");
  // feet
  px(b, 3, 9, GOLD_DARK);
  px(b, 6, 9, GOLD_DARK);
}

/** Cheerful little flame buddy. Frame 1 flickers its tip sideways. */
function drawEmber(b: PixBuf, frame: number, p: PipPal): void {
  const flick = frame === 1 ? 1 : 0;
  // wavy flame silhouette
  px(b, 5 + flick, 1, p.accentLight);
  px(b, 5 + flick, 2, p.body);
  hline(b, 4, 3, 3, p.dark);
  px(b, 4, 3, p.body);
  hline(b, 4, 4, 4, p.dark);
  hline(b, 4, 4, 3, p.body);
  hline(b, 3, 5, 5, p.dark);
  hline(b, 3, 5, 4, p.body);
  hline(b, 2, 6, 6, p.dark);
  hline(b, 2, 6, 5, p.body);
  hline(b, 2, 7, 6, p.dark);
  hline(b, 2, 7, 5, p.body);
  hline(b, 3, 8, 5, p.dark);
  hline(b, 3, 8, 4, p.body);
  // side flicks
  px(b, 1, 6 - flick, p.body);
  px(b, 8, 5 + flick, p.body);
  // warm glowing face patch
  ellipse(b, 5, 6, 2.4, 1.6, p.accentLight);
  px(b, 5, 7, p.accent);
  // face
  px(b, 3, 6, INK);
  px(b, 6, 6, INK);
  px(b, 3, 5, WHITE);
  px(b, 6, 5, WHITE);
  px(b, 4, 7, INK);
  px(b, 5, 7, INK);
  px(b, 1, 7, BLUSH);
  px(b, 8, 7, BLUSH);
}

/** Chubby golden ember pup with dark floppy ears. Frame 1 perks the ears. */
function drawPug(b: PixBuf, frame: number, p: PipPal): void {
  const ear = frame === 1 ? -1 : 0;
  // ember tail
  px(b, 8, 6, p.dark);
  px(b, 9, 5, "#fb923c");
  px(b, 9, 6, "#fdba74");
  // body
  ellipse(b, 5, 7, 3, 2.2, p.dark);
  ellipse(b, 5, 7, 2.6, 1.8, p.body);
  // feet
  px(b, 3, 9, p.dark);
  px(b, 6, 9, p.dark);
  // floppy ears
  rect(b, 1, 3 + ear, 2, 3, p.dark);
  rect(b, 7, 3 + ear, 2, 3, p.dark);
  px(b, 1, 4 + ear, p.body);
  px(b, 7, 4 + ear, p.body);
  // head
  ellipse(b, 5, 5, 3, 2.5, p.dark);
  ellipse(b, 5, 5, 2.6, 2.1, p.body);
  ellipse(b, 5, 5, 1.8, 1.2, p.light);
  // eyes
  px(b, 3, 4, INK);
  px(b, 6, 4, INK);
  px(b, 3, 3, WHITE);
  px(b, 6, 3, WHITE);
  // muzzle, nose, tongue
  ellipse(b, 5, 6.5, 1.6, 1.1, p.light);
  px(b, 5, 6, INK);
  px(b, 5, 7, "#fb7185");
  px(b, 2, 6, BLUSH);
  px(b, 7, 6, BLUSH);
}

/** Emerald chime note with rosy cheeks. Frame 1 bobs and waves its flag. */
function drawNote(b: PixBuf, frame: number, p: PipPal): void {
  const bob = frame === 1 ? -1 : 0;
  // stem
  vline(b, 6, 2 + bob, 5, p.dark);
  px(b, 6, 2 + bob, p.light);
  // flag
  rect(b, 7, 2 + bob, 2, 2, p.body);
  px(b, 8, 2 + bob, p.light);
  px(b, 8, 4 + bob, p.dark);
  px(b, 7, 4 + bob, p.body);
  // note head
  ellipse(b, 4, 6 + bob, 2.6, 1.8, p.dark);
  ellipse(b, 4, 6 + bob, 2.2, 1.4, p.body);
  ellipse(b, 3, 5 + bob, 1, 0.8, p.light);
  // face
  px(b, 3, 6 + bob, INK);
  px(b, 5, 6 + bob, INK);
  px(b, 3, 5 + bob, WHITE);
  px(b, 5, 5 + bob, WHITE);
  px(b, 4, 7 + bob, p.dark);
  px(b, 2, 7 + bob, BLUSH);
  px(b, 6, 7 + bob, BLUSH);
}

/** Fluffy sky-white cloud fox. Frame 1 puffs up and flicks its ears. */
function drawCloud(b: PixBuf, frame: number, p: PipPal): void {
  const puff = frame === 1 ? 1 : 0;
  // fox ears
  px(b, 2, 2 - puff, p.dark);
  px(b, 3, 2 - puff, p.dark);
  px(b, 6, 2 - puff, p.dark);
  px(b, 7, 2 - puff, p.dark);
  px(b, 2, 3 - puff, p.body);
  px(b, 3, 3 - puff, p.accent);
  px(b, 6, 3 - puff, p.accent);
  px(b, 7, 3 - puff, p.body);
  // cloud puffs
  ellipse(b, 3, 6, 2, 2, p.dark);
  ellipse(b, 5, 4 + puff, 2.5, 2, p.dark);
  ellipse(b, 7, 6, 2, 2, p.dark);
  ellipse(b, 5, 7, 2.5, 1.5, p.dark);
  ellipse(b, 3, 6, 1.6, 1.6, p.body);
  ellipse(b, 5, 4 + puff, 2.1, 1.6, p.body);
  ellipse(b, 7, 6, 1.6, 1.6, p.body);
  ellipse(b, 5, 7, 2, 1.2, p.body);
  // face
  px(b, 3, 6, INK);
  px(b, 6, 6, INK);
  px(b, 3, 5, WHITE);
  px(b, 6, 5, WHITE);
  px(b, 5, 7, p.accent);
  // tail puff
  px(b, 9, 7, p.dark);
  px(b, 9, 6, p.body);
}

/** Tiny rosy jester heart. Frame 1 swings its bell-tipped flaps. */
function drawHeart(b: PixBuf, frame: number, p: PipPal): void {
  const flap = frame === 1 ? 1 : 0;
  // jester hat flaps
  px(b, 1, 2, p.dark);
  px(b, 2, 1, p.dark);
  px(b, 1, 1, GOLD_LIGHT);
  px(b, 7, 1 - flap, p.dark);
  px(b, 8, 2 - flap, p.dark);
  px(b, 8, 1 - flap, GOLD_LIGHT);
  // heart body
  ellipse(b, 3.5, 5, 2, 2, p.dark);
  ellipse(b, 6.5, 5, 2, 2, p.dark);
  ellipse(b, 5, 6, 3, 2, p.dark);
  ellipse(b, 3.5, 5, 1.6, 1.6, p.body);
  ellipse(b, 6.5, 5, 1.6, 1.6, p.body);
  ellipse(b, 5, 6, 2.6, 1.7, p.body);
  // point
  px(b, 4, 8, p.body);
  px(b, 5, 8, p.dark);
  px(b, 4, 7, p.body);
  px(b, 5, 7, p.body);
  // face
  px(b, 3, 5, INK);
  px(b, 6, 5, INK);
  px(b, 3, 4, WHITE);
  px(b, 6, 4, WHITE);
  px(b, 4, 6, p.dark);
  px(b, 5, 6, p.dark);
  px(b, 2, 6, "#fecdd3");
  px(b, 7, 6, "#fecdd3");
}

/** Golden smiling star-king buddy. Frame 1 pulses wider. */
function drawCrown(b: PixBuf, frame: number, p: PipPal): void {
  const pulse = frame === 1 ? 1 : 0;
  // little crown hat
  rect(b, 3, 2, 5, 1, GOLD_DARK);
  px(b, 3, 1, GOLD);
  px(b, 5, 0, GOLD_LIGHT);
  px(b, 7, 1, GOLD);
  px(b, 5, 2, p.accent);
  // star silhouette
  px(b, 5, 3, p.dark);
  hline(b, 4, 4, 3, p.dark);
  hline(b, 3, 5, 5, p.dark);
  hline(b, 1 - pulse, 6, 9 + pulse * 2, p.dark);
  hline(b, 3, 7, 5, p.dark);
  hline(b, 3, 8, 5, p.dark);
  // star fill
  px(b, 5, 4, p.body);
  hline(b, 4, 5, 3, p.body);
  hline(b, 2 - pulse, 6, 7 + pulse * 2, p.body);
  hline(b, 4, 7, 3, p.body);
  hline(b, 4, 8, 3, p.body);
  px(b, 5, 5, p.light);
  px(b, 2 - pulse, 6, p.light);
  // face
  px(b, 4, 6, INK);
  px(b, 6, 6, INK);
  px(b, 4, 5, WHITE);
  px(b, 6, 5, WHITE);
  px(b, 5, 7, p.dark);
  px(b, 4, 7, p.dark);
  px(b, 6, 7, p.dark);
  // rosy cheeks
  px(b, 3, 7, BLUSH);
  px(b, 7, 7, BLUSH);
}

// ---------------------------------------------------------------------------
// Rescue cage (18x22)
// ---------------------------------------------------------------------------

function drawCage(b: PixBuf, broken: boolean): void {
  const IRON = "#64748b";
  const IRON_LIGHT = "#cbd5e1";
  const IRON_DARK = "#1e293b";
  const GLASS = "#a5d8e8";
  const GLASS_LIGHT = "#e8f7ff";
  const GLASS_DARK = "#5b9db5";

  if (!broken) {
    // hanging ring + chain
    px(b, 8, 1, GOLD);
    px(b, 9, 1, GOLD_LIGHT);
    px(b, 10, 1, GOLD);
    px(b, 8, 2, GOLD);
    px(b, 10, 2, GOLD_DARK);
    px(b, 8, 3, GOLD_DARK);
    px(b, 9, 3, GOLD);
    px(b, 10, 3, GOLD_DARK);
    vline(b, 9, 3, 2, GOLD_DARK);
    // cap
    ellipse(b, 9, 6, 5, 2, IRON_DARK);
    rect(b, 4, 6, 11, 2, IRON);
    hline(b, 5, 6, 9, IRON_LIGHT);
    px(b, 9, 8, GOLD);
    // glass body
    rect(b, 3, 8, 13, 9, GLASS);
    vline(b, 3, 8, 9, GLASS_DARK);
    vline(b, 15, 8, 9, GLASS_DARK);
    hline(b, 3, 16, 13, GLASS_DARK);
    // glass shine
    px(b, 6, 9, GLASS_LIGHT);
    px(b, 6, 10, GLASS_LIGHT);
    px(b, 5, 11, GLASS_LIGHT);
    px(b, 12, 12, GLASS_LIGHT);
    px(b, 12, 13, GLASS_LIGHT);
    // iron bars
    for (const bx of [5, 9, 13]) {
      vline(b, bx, 8, 9, IRON_DARK);
      px(b, bx, 8, IRON_LIGHT);
    }
    // base
    rect(b, 2, 17, 15, 3, IRON_DARK);
    rect(b, 3, 17, 13, 2, IRON);
    hline(b, 3, 17, 13, IRON_LIGHT);
    px(b, 2, 20, IRON_DARK);
    px(b, 16, 20, IRON_DARK);
    hline(b, 4, 19, 11, GOLD_DARK);
    px(b, 9, 19, GOLD);
    // soft sparkle
    px(b, 14, 10, WHITE);
    px(b, 4, 14, GLASS_LIGHT);
  } else {
    // bent ring + snapped chain
    px(b, 10, 1, GOLD);
    px(b, 11, 1, GOLD_DARK);
    px(b, 12, 2, GOLD);
    px(b, 10, 2, GOLD_DARK);
    px(b, 10, 3, GOLD_DARK);
    px(b, 9, 4, GOLD_DARK);
    // jagged cap remnant
    rect(b, 3, 5, 6, 2, IRON_DARK);
    rect(b, 4, 5, 4, 1, IRON);
    px(b, 8, 4, IRON_LIGHT);
    px(b, 8, 6, IRON_DARK);
    px(b, 6, 7, IRON_DARK);
    // burst bars, bent outward
    vline(b, 4, 7, 6, IRON_DARK);
    px(b, 3, 13, IRON_LIGHT);
    px(b, 2, 14, IRON_LIGHT);
    px(b, 1, 15, IRON_LIGHT);
    vline(b, 13, 8, 6, IRON_DARK);
    px(b, 14, 14, IRON_LIGHT);
    px(b, 15, 15, IRON_LIGHT);
    px(b, 16, 16, IRON_LIGHT);
    // snapped stubs
    vline(b, 8, 7, 2, IRON_DARK);
    px(b, 8, 9, IRON_LIGHT);
    px(b, 9, 10, IRON_LIGHT);
    vline(b, 15, 7, 2, IRON_DARK);
    px(b, 15, 9, IRON_LIGHT);
    // glass still clinging to the cap
    px(b, 6, 7, GLASS);
    px(b, 10, 8, GLASS_LIGHT);
    px(b, 11, 9, GLASS);
    // big falling shards
    line(b, 5, 15, 7, 17, GLASS_LIGHT);
    px(b, 5, 17, GLASS_DARK);
    line(b, 10, 14, 9, 16, GLASS_LIGHT);
    px(b, 10, 16, GLASS_DARK);
    px(b, 14, 17, GLASS);
    px(b, 13, 18, GLASS_DARK);
    px(b, 6, 18, GLASS_LIGHT);
    // split, cracked base
    rect(b, 1, 17, 6, 3, IRON_DARK);
    rect(b, 2, 17, 5, 2, IRON);
    rect(b, 11, 18, 6, 3, IRON_DARK);
    rect(b, 11, 18, 5, 2, IRON);
    hline(b, 12, 18, 4, IRON_LIGHT);
    px(b, 7, 17, IRON_DARK);
    px(b, 8, 18, IRON_DARK);
    px(b, 9, 17, IRON_DARK);
    px(b, 10, 18, IRON_DARK);
    line(b, 3, 17, 4, 20, "#0f172a");
    line(b, 13, 18, 12, 21, "#0f172a");
    // gold trim scraps
    px(b, 2, 20, GOLD);
    px(b, 4, 20, GOLD_DARK);
    px(b, 15, 20, GOLD);
    px(b, 13, 20, GOLD_DARK);
    // glints
    px(b, 2, 8, GLASS_LIGHT);
    px(b, 16, 12, GLASS_LIGHT);
    px(b, 9, 13, GLASS_LIGHT);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const PIP_ART: Record<string, PipArt> = {
  pip_sprout: drawSprout,
  pip_frog: drawFrog,
  pip_wisp: drawWisp,
  pip_owl: drawOwl,
  pip_ember: drawEmber,
  pip_pug: drawPug,
  pip_note: drawNote,
  pip_cloud: drawCloud,
  pip_heart: drawHeart,
  pip_crown: drawCrown,
  pip_spark: drawWisp,
  pip_glitch: drawWisp,
  pip_razor: drawOwl,
  pip_twin: drawOwl,
  pip_void: drawWisp,
  pip_isle: drawCloud,
  pip_kaizo: drawEmber,
  pip_ceiling: drawNote,
  pip_gauntlet: drawHeart,
  pip_again: drawCrown,
};

const pipCache = new Map<string, HTMLCanvasElement>();
const cageCache = new Map<string, HTMLCanvasElement>();

/** Cached 10x10 companion sprite. `frame` 0/1 animates ears, wings, flames or hops. */
export function getPipSprite(pipId: string, frame: number): HTMLCanvasElement {
  const f = ((Math.floor(frame) % 2) + 2) % 2;
  const key = `${pipId}_${f}`;
  const cached = pipCache.get(key);
  if (cached) return cached;

  const buf = makeBuf(10, 10);
  const art = PIP_ART[pipId] ?? drawSprout;
  art(buf, f, paletteFor(pipId));
  const sprite = bufToCanvas(outlineBuf(buf, OUTLINE));
  pipCache.set(key, sprite);
  return sprite;
}

/** Cached 18x22 hanging cage: intact glass bell, or unmistakably shattered. */
export function getCageSprite(broken: boolean): HTMLCanvasElement {
  const key = broken ? "cage_broken" : "cage_full";
  const cached = cageCache.get(key);
  if (cached) return cached;

  const buf = makeBuf(18, 22);
  drawCage(buf, broken);
  const sprite = bufToCanvas(outlineBuf(buf, OUTLINE));
  cageCache.set(key, sprite);
  return sprite;
}
