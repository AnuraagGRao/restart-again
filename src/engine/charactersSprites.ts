/**
 * Handcrafted pixel-art sprite generators for the 12 locker characters.
 *
 * Standing frames (idle / run1 / run2 / air) are 16x18 with the feet flush on
 * the bottom row so the Renderer's bottom anchoring lines up with hitboxes.
 * Dash frames are 18x14 horizontal streaks that keep each character's hat,
 * hair, scarf or cape silhouette readable. Every canvas is cached and drawn
 * with hard pixels: zero shadowBlur, zero external assets.
 */
import type { PlayerAnimFrame } from './pixelSprites.ts';
export type { PlayerAnimFrame };

import { getCharacterById } from './Characters.ts';
import type { CharacterDef } from './Types.ts';

const OUTLINE = '#070a12';
const SLATE = '#64748b';
const WHITE = '#f8fafc';
const INK = '#1e293b';

// ---------------------------------------------------------------------------
// Tiny pixel buffer toolkit
// ---------------------------------------------------------------------------

type PixBuf = Array<Array<string | null>>;

function makeBuf(w: number, h: number): PixBuf {
  return Array.from({ length: h }, () => Array<string | null>(w).fill(null));
}

function px(b: PixBuf, x: number, y: number, c: string): void {
  if (y < 0 || y >= b.length || x < 0 || x >= b[0].length) return;
  b[y][x] = c;
}

function rect(b: PixBuf, x: number, y: number, w: number, h: number, c: string): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) px(b, xx, yy, c);
  }
}

function vline(b: PixBuf, x: number, y: number, len: number, c: string): void {
  for (let i = 0; i < len; i++) px(b, x, y + i, c);
}

/** Bresenham line, used for blades, horns and flowing fabric. */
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

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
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
    .padStart(2, '0');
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

/**
 * Add a crisp 1px dark outline around the silhouette (and around interior
 * gaps). Keeps every sprite readable on all five dark-neon biomes.
 */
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
  const c = document.createElement('canvas');
  c.width = b[0].length;
  c.height = b.length;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < b.length; y++) {
    const row = b[y];
    for (let x = 0; x < row.length; x++) {
      const color = row[x];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

interface Pal {
  skin: string;
  skinShade: string;
  skinLight: string;
  hair: string;
  hairDark: string;
  hairLight: string;
  accent: string;
  accentLight: string;
  accentDark: string;
  cloth: string;
  clothLight: string;
  clothDark: string;
  second: string;
  secondLight: string;
  secondDark: string;
  metal: string;
  metalLight: string;
  metalDark: string;
  boot: string;
  bootLight: string;
  white: string;
  ink: string;
}

function buildPalette(def: CharacterDef, dashReady: boolean): Pal {
  // Spent dash: cool the primary accent down toward slate. Hair, skin and
  // silhouette colors stay untouched so the character is still unmistakable.
  const accent = dashReady ? def.accent : mix(def.accent, SLATE, 0.6);
  const cloth = mix(def.secondary, '#0b1020', 0.16);
  return {
    skin: def.skinColor,
    skinShade: mix(def.skinColor, '#3f2a24', 0.4),
    skinLight: mix(def.skinColor, '#ffffff', 0.45),
    hair: def.hairColor,
    hairDark: mix(def.hairColor, OUTLINE, 0.55),
    hairLight: mix(def.hairColor, '#ffffff', 0.42),
    accent,
    accentLight: mix(accent, '#ffffff', 0.5),
    accentDark: mix(accent, OUTLINE, 0.5),
    cloth,
    clothLight: mix(cloth, '#ffffff', 0.22),
    clothDark: mix(cloth, OUTLINE, 0.45),
    second: def.secondary,
    secondLight: mix(def.secondary, '#ffffff', 0.38),
    secondDark: mix(def.secondary, OUTLINE, 0.5),
    metal: mix(accent, '#cbd5e1', 0.58),
    metalLight: mix(accent, '#ffffff', 0.78),
    metalDark: mix(accent, '#0b1020', 0.62),
    boot: mix(cloth, OUTLINE, 0.55),
    bootLight: mix(cloth, '#94a3b8', 0.35),
    white: WHITE,
    ink: INK,
  };
}

// ---------------------------------------------------------------------------
// Shared body pieces
// ---------------------------------------------------------------------------

type PoseKind = Exclude<PlayerAnimFrame, 'dash'>;

const LEG_PATTERNS: Record<PoseKind, string[]> = {
  idle: [
    '......pp..pp....',
    '......pp..pp....',
    '......bb..bb....',
    '......bb..bb....',
    '.....bbb..bbb...',
  ],
  run1: [
    '......pppp......',
    '.....pp..pp.....',
    '....pp....pp....',
    '...bb......bb...',
    '..bbb......bbb..',
  ],
  run2: [
    '......pppp......',
    '......pppp......',
    '.....pp..pp.....',
    '.....bb..bb.....',
    '....bbb..bbb....',
  ],
  air: [
    '......pppp......',
    '.....pp..pp.....',
    '.....pp...bb....',
    '....bb....bb....',
    '...bbb....bbb...',
  ],
};

function drawLegs(
  b: PixBuf,
  pal: Pal,
  pose: PoseKind,
  pants = pal.clothDark,
  boot = pal.boot
): void {
  const pattern = LEG_PATTERNS[pose];
  for (let y = 0; y < pattern.length; y++) {
    const row = pattern[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === 'p') px(b, x, 13 + y, pants);
      else if (ch === 'b') px(b, x, 13 + y, boot);
    }
  }
}

interface TorsoOpts {
  top?: string;
  trim?: string;
  belt?: string;
  wide?: boolean;
  collar?: string;
}

function drawTorso(b: PixBuf, pal: Pal, opts: TorsoOpts = {}): void {
  const top = opts.top ?? pal.cloth;
  const trim = opts.trim ?? pal.accent;
  const belt = opts.belt ?? pal.clothDark;
  const x = opts.wide ? 4 : 5;
  const w = opts.wide ? 8 : 6;

  rect(b, x + 1, 7, w - 2, 1, top);
  rect(b, x, 8, w, 3, top);
  rect(b, x + 1, 11, w - 2, 2, top);
  rect(b, x + 1, 12, w - 2, 1, belt);

  px(b, 7, 7, opts.collar ?? trim);
  px(b, 8, 7, opts.collar ?? trim);
  vline(b, 7, 8, 4, trim);
  px(b, 8, 10, trim);
}

function drawArms(
  b: PixBuf,
  pal: Pal,
  pose: PoseKind,
  sleeve = pal.cloth,
  hand = pal.skin
): void {
  switch (pose) {
    case 'idle':
      vline(b, 4, 8, 3, sleeve);
      px(b, 4, 11, hand);
      vline(b, 11, 8, 3, sleeve);
      px(b, 11, 11, hand);
      break;
    case 'run1':
      // front arm punches right, back arm trails left
      px(b, 11, 8, sleeve);
      px(b, 12, 8, sleeve);
      px(b, 12, 9, sleeve);
      px(b, 13, 9, hand);
      px(b, 4, 8, sleeve);
      px(b, 3, 9, sleeve);
      px(b, 3, 10, sleeve);
      px(b, 2, 10, hand);
      break;
    case 'run2':
      px(b, 11, 8, sleeve);
      px(b, 11, 9, sleeve);
      px(b, 10, 10, sleeve);
      px(b, 10, 11, hand);
      px(b, 4, 8, sleeve);
      px(b, 4, 9, sleeve);
      px(b, 5, 10, sleeve);
      px(b, 5, 11, hand);
      break;
    case 'air':
      px(b, 4, 8, sleeve);
      px(b, 3, 7, sleeve);
      px(b, 2, 6, hand);
      px(b, 11, 8, sleeve);
      px(b, 12, 7, sleeve);
      px(b, 13, 6, hand);
      break;
  }
}

interface FaceOpts {
  visor?: string;
  blush?: boolean;
  mouth?: boolean;
  skin?: string;
}

function drawHead(b: PixBuf, pal: Pal, opts: FaceOpts = {}): void {
  const skin = opts.skin ?? pal.skin;
  rect(b, 6, 2, 4, 1, skin);
  rect(b, 5, 3, 6, 3, skin);
  rect(b, 6, 6, 4, 1, skin);
  px(b, 10, 5, pal.skinShade);
  px(b, 6, 6, pal.skinShade);
  px(b, 9, 6, pal.skinShade);

  if (opts.visor) {
    rect(b, 5, 4, 6, 1, opts.visor);
    px(b, 6, 4, pal.white);
    px(b, 9, 4, mix(opts.visor, '#ffffff', 0.5));
  } else {
    px(b, 6, 4, pal.ink);
    px(b, 9, 4, pal.ink);
    if (opts.blush) {
      px(b, 5, 5, pal.accentLight);
      px(b, 10, 5, pal.accentLight);
    }
  }
  if (opts.mouth) px(b, 8, 5, pal.skinShade);
}

type HairStyle = 'short' | 'bob' | 'messy' | 'spiky' | 'pony' | 'twin' | 'long';

function drawHair(b: PixBuf, pal: Pal, style: HairStyle): void {
  const h = pal.hair;
  const d = pal.hairDark;
  const l = pal.hairLight;

  // shared cap
  rect(b, 5, 1, 6, 1, h);
  rect(b, 4, 2, 2, 2, h);
  rect(b, 10, 2, 2, 2, h);
  px(b, 4, 3, d);
  px(b, 11, 3, d);
  px(b, 6, 2, l);

  switch (style) {
    case 'short':
      px(b, 4, 4, h);
      px(b, 11, 4, h);
      px(b, 6, 0, h);
      px(b, 9, 0, d);
      break;
    case 'bob':
      rect(b, 4, 4, 1, 2, h);
      rect(b, 11, 4, 1, 2, h);
      rect(b, 4, 5, 2, 1, h);
      rect(b, 10, 5, 2, 1, h);
      px(b, 5, 6, d);
      px(b, 10, 6, d);
      px(b, 6, 1, l);
      break;
    case 'messy':
      px(b, 5, 0, h);
      px(b, 8, 0, h);
      px(b, 10, 0, d);
      px(b, 3, 2, h);
      px(b, 12, 2, h);
      px(b, 4, 4, h);
      px(b, 11, 4, d);
      px(b, 9, 1, l);
      break;
    case 'spiky':
      px(b, 5, 0, h);
      px(b, 7, 0, l);
      px(b, 9, 0, h);
      px(b, 11, 0, d);
      px(b, 3, 1, h);
      px(b, 12, 1, h);
      px(b, 3, 3, h);
      px(b, 12, 3, d);
      break;
    case 'pony':
      px(b, 4, 4, h);
      rect(b, 12, 2, 1, 4, h);
      px(b, 13, 4, l);
      px(b, 13, 6, d);
      break;
    case 'twin':
      rect(b, 3, 3, 1, 4, h);
      rect(b, 12, 3, 1, 4, h);
      px(b, 2, 5, h);
      px(b, 13, 5, h);
      px(b, 3, 6, d);
      px(b, 12, 6, d);
      px(b, 4, 4, l);
      break;
    case 'long':
      rect(b, 4, 4, 1, 5, h);
      rect(b, 11, 4, 1, 5, h);
      px(b, 4, 9, d);
      px(b, 11, 9, d);
      px(b, 5, 3, l);
      break;
  }
}

/** Wavy scarf / sash trailing behind the runner. */
function drawTrailingRibbon(
  b: PixBuf,
  color: string,
  dark: string,
  startX: number,
  startY: number,
  length: number,
  wobble = 3
): void {
  for (let i = 0; i < length; i++) {
    const x = startX - i;
    const y = startY + Math.floor(i / wobble);
    px(b, x, y, i % 2 === 0 ? color : dark);
    px(b, x, y + 1, dark);
  }
}

// ---------------------------------------------------------------------------
// Standing art: one handcrafted silhouette per character
// ---------------------------------------------------------------------------

type StandFn = (b: PixBuf, pal: Pal, pose: PoseKind) => void;

function artRunner(b: PixBuf, pal: Pal, pose: PoseKind): void {
  rect(b, 4, 8, 1, 2, pal.accentDark);
  drawLegs(b, pal, pose, pal.clothDark, pal.boot);
  drawTorso(b, pal, { top: pal.cloth, trim: pal.accent });
  drawArms(b, pal, pose, pal.cloth, pal.skin);
  // shoulder plating + chest core
  rect(b, 5, 8, 2, 1, pal.accentDark);
  rect(b, 9, 8, 2, 1, pal.accentDark);
  rect(b, 7, 8, 2, 2, pal.clothLight);
  drawHead(b, pal, { visor: pal.accentLight });
  drawHair(b, pal, 'short');
  px(b, 7, 0, pal.accent);
  px(b, 8, 0, pal.accentLight);
  px(b, 5, 8, pal.accent);
  px(b, 10, 8, pal.accent);
  px(b, 8, 9, pal.accentLight);
  px(b, 8, 10, pal.accent);
}

function artCyanBlade(b: PixBuf, pal: Pal, pose: PoseKind): void {
  drawTrailingRibbon(b, pal.accent, pal.accentDark, 5, 7, 8, 3);
  // blade slung across the back
  line(b, 10, 12, 14, 3, '#334155');
  line(b, 11, 12, 15, 3, pal.accentLight);
  px(b, 10, 12, '#0f172a');
  px(b, 9, 12, '#0f172a');

  drawLegs(b, pal, pose, pal.clothDark, pal.boot);
  drawTorso(b, pal, { top: pal.cloth, trim: pal.accent });
  drawArms(b, pal, pose, pal.clothDark, pal.skin);
  drawHead(b, pal, { visor: pal.accentLight });
  drawHair(b, pal, 'short');
  // scarf wrap + knot
  rect(b, 5, 6, 6, 1, pal.accent);
  px(b, 7, 7, pal.accentLight);
  px(b, 8, 7, pal.accentDark);
}

function artNeonWitch(b: PixBuf, pal: Pal, pose: PoseKind): void {
  drawLegs(b, pal, pose, mix(pal.second, '#000000', 0.25), pal.accentDark);
  drawTorso(b, pal, { top: pal.cloth, trim: pal.accent, belt: pal.secondDark });
  drawArms(b, pal, pose, pal.cloth, pal.skin);
  // flared tunic skirt
  rect(b, 5, 12, 6, 1, pal.clothLight);
  rect(b, 4, 13, 8, 1, pal.cloth);
  rect(b, 4, 14, 8, 1, pal.accentDark);

  drawHead(b, pal, { blush: true, mouth: true });
  drawHair(b, pal, 'bob');
  // wide pointed hat
  rect(b, 2, 2, 12, 1, pal.accentDark);
  rect(b, 3, 1, 10, 1, pal.accent);
  rect(b, 6, 0, 4, 1, pal.accentLight);
  px(b, 5, 1, pal.secondLight);
  px(b, 6, 2, pal.secondLight);
  px(b, 7, 7, pal.secondLight);
  px(b, 8, 7, pal.secondLight);
}

function artFoundryMech(b: PixBuf, pal: Pal, pose: PoseKind): void {
  rect(b, 2, 7, 2, 3, pal.metalDark);
  px(b, 1, 8, pal.accent);
  drawLegs(b, pal, pose, pal.metalDark, pal.boot);
  drawTorso(b, pal, { top: pal.metal, trim: pal.accent, belt: pal.metalDark, wide: true });
  rect(b, 2, 7, 2, 2, pal.metalLight);
  rect(b, 12, 7, 2, 2, pal.metalLight);
  // furnace core
  rect(b, 7, 9, 2, 2, pal.accentDark);
  px(b, 7, 9, pal.accentLight);
  px(b, 8, 10, pal.accent);
  drawArms(b, pal, pose, pal.metalDark, pal.metalLight);
  // armored helm
  rect(b, 4, 1, 8, 1, pal.metalDark);
  rect(b, 4, 2, 8, 3, pal.metal);
  rect(b, 5, 4, 6, 1, pal.accentLight);
  px(b, 6, 4, pal.white);
  rect(b, 6, 5, 4, 1, pal.skinShade);
  px(b, 3, 1, pal.metalDark);
  px(b, 12, 1, pal.metalDark);
}

function artPulseRonin(b: PixBuf, pal: Pal, pose: PoseKind): void {
  drawTrailingRibbon(b, pal.accent, pal.accentDark, 5, 8, 8, 3);
  drawLegs(b, pal, pose, pal.clothDark, pal.boot);
  drawTorso(b, pal, { top: pal.cloth, trim: pal.accent });
  // long coat tails
  px(b, 4, 13, pal.cloth);
  px(b, 11, 13, pal.cloth);
  px(b, 3, 14, pal.cloth);
  px(b, 12, 14, pal.cloth);
  drawArms(b, pal, pose, pal.clothDark, pal.skin);
  drawHead(b, pal, { mouth: true });
  drawHair(b, pal, 'short');
  // wide conical ronin hat
  rect(b, 2, 2, 12, 1, pal.accentDark);
  rect(b, 4, 1, 8, 1, pal.accent);
  rect(b, 6, 0, 4, 1, pal.accentLight);
  px(b, 5, 2, pal.accentLight);
  px(b, 10, 2, pal.accentLight);
  px(b, 7, 8, pal.accentLight);
}

function artCrimsonSovereign(b: PixBuf, pal: Pal, pose: PoseKind): void {
  // royal cape behind the body
  for (let y = 7; y < 15; y++) {
    const w = 3 + Math.floor((y - 7) / 2);
    rect(b, 7 - w, y, w * 2, 1, y % 2 === 0 ? pal.second : pal.secondDark);
  }
  drawLegs(b, pal, pose, pal.clothDark, pal.boot);
  drawTorso(b, pal, { top: pal.cloth, trim: pal.secondLight, belt: pal.secondDark });
  drawArms(b, pal, pose, pal.clothDark, pal.skin);
  drawHead(b, pal, { mouth: true });
  drawHair(b, pal, 'short');
  // horned dark-gold crown
  rect(b, 5, 1, 6, 1, pal.secondLight);
  px(b, 4, 0, pal.secondLight);
  px(b, 4, 1, pal.second);
  px(b, 6, 0, pal.secondLight);
  px(b, 9, 0, pal.secondLight);
  px(b, 11, 0, pal.secondLight);
  px(b, 11, 1, pal.second);
  px(b, 5, 2, pal.second);
  px(b, 10, 2, pal.second);
  px(b, 8, 9, pal.secondLight);
  px(b, 7, 9, pal.second);
  px(b, 9, 9, pal.second);
}

function artStrawWanderer(b: PixBuf, pal: Pal, pose: PoseKind): void {
  drawLegs(b, pal, pose, pal.clothDark, mix(pal.secondDark, '#000000', 0.2));
  // open red vest over a bare chest
  rect(b, 5, 8, 1, 4, pal.second);
  rect(b, 10, 8, 1, 4, pal.second);
  rect(b, 7, 8, 2, 4, pal.skin);
  rect(b, 5, 12, 6, 1, pal.clothDark);
  drawArms(b, pal, pose, pal.second, pal.skin);
  drawHead(b, pal, { mouth: true });
  drawHair(b, pal, 'messy');
  // woven straw hat with red band
  rect(b, 1, 2, 14, 1, mix(pal.secondLight, '#b45309', 0.55));
  rect(b, 3, 1, 10, 1, '#eab308');
  rect(b, 6, 0, 4, 1, '#facc15');
  rect(b, 3, 2, 10, 1, pal.second);
  px(b, 4, 1, '#ca8a04');
  px(b, 9, 1, '#ca8a04');
}

function artLoopRunner(b: PixBuf, pal: Pal, pose: PoseKind): void {
  // violet loop scarf
  rect(b, 1, 8, 4, 1, pal.accent);
  rect(b, 1, 8, 1, 4, pal.accent);
  rect(b, 4, 8, 1, 4, pal.accentDark);
  rect(b, 1, 11, 4, 1, pal.accentDark);
  px(b, 0, 10, pal.accent);
  px(b, 0, 11, pal.accentDark);

  drawLegs(b, pal, pose, pal.clothDark, pal.boot);
  drawTorso(b, pal, { top: pal.cloth, trim: pal.white, belt: pal.clothDark });
  // track jacket stripes
  rect(b, 5, 8, 1, 4, pal.white);
  rect(b, 10, 8, 1, 4, pal.white);
  drawArms(b, pal, pose, pal.cloth, pal.skin);
  drawHead(b, pal, { mouth: true });
  drawHair(b, pal, 'messy');
  rect(b, 5, 6, 6, 1, pal.accent);
  px(b, 7, 7, pal.accentDark);
}

function artEgoStriker(b: PixBuf, pal: Pal, pose: PoseKind): void {
  px(b, 3, 7, pal.accent);
  px(b, 2, 8, pal.accentDark);
  px(b, 1, 9, pal.accent);
  drawLegs(b, pal, pose, pal.clothDark, pal.boot);
  drawTorso(b, pal, { top: pal.accentDark, trim: pal.white, belt: pal.clothDark });
  drawArms(b, pal, pose, pal.accentDark, pal.skin);
  drawHead(b, pal, {});
  drawHair(b, pal, 'spiky');
  rect(b, 5, 3, 6, 1, pal.accent);
  px(b, 8, 9, pal.accentLight);
  px(b, 8, 10, pal.accent);
  px(b, 7, 10, pal.white);
}

function artValkyrie(b: PixBuf, pal: Pal, pose: PoseKind): void {
  // crimson cape
  for (let y = 7; y < 15; y++) {
    const w = 2 + Math.floor((y - 7) / 2);
    rect(b, 7 - w, y, w, 1, y % 2 === 0 ? pal.accent : pal.accentDark);
  }
  // golden ponytail streaming behind
  px(b, 3, 2, pal.hair);
  px(b, 2, 3, pal.hairLight);
  px(b, 1, 4, pal.hair);
  px(b, 0, 5, pal.hairLight);

  const armor = mix(pal.second, '#cbd5e1', 0.35);
  const armorLight = mix(pal.second, '#ffffff', 0.55);
  const armorDark = mix(pal.second, OUTLINE, 0.45);
  drawLegs(b, pal, pose, armorDark, armorLight);
  drawTorso(b, pal, { top: armor, trim: pal.accent, belt: pal.accentDark });
  drawArms(b, pal, pose, armor, pal.skin);
  drawHead(b, pal, { mouth: true });
  drawHair(b, pal, 'short');
  // winged gold crest
  rect(b, 5, 1, 6, 1, pal.metalDark);
  px(b, 4, 0, pal.secondLight);
  px(b, 5, 0, pal.second);
  px(b, 10, 0, pal.second);
  px(b, 11, 0, pal.secondLight);
  px(b, 3, 1, pal.secondLight);
  px(b, 12, 1, pal.secondLight);
}

function artKunoichi(b: PixBuf, pal: Pal, pose: PoseKind): void {
  drawTrailingRibbon(b, pal.accent, pal.accentDark, 5, 8, 8, 3);
  drawLegs(b, pal, pose, pal.clothDark, pal.boot);
  drawTorso(b, pal, { top: pal.cloth, trim: pal.accent, belt: pal.accentDark });
  drawArms(b, pal, pose, pal.clothDark, pal.skin);
  drawHead(b, pal, {});
  drawHair(b, pal, 'twin');
  // lower-face mask
  rect(b, 6, 5, 4, 1, pal.clothDark);
  rect(b, 5, 6, 6, 1, pal.accent);
  px(b, 7, 7, pal.accentLight);
}

function artStarIdol(b: PixBuf, pal: Pal, pose: PoseKind): void {
  // twin stage ribbons
  for (let i = 0; i < 5; i++) {
    px(b, 3 - i, 6 + i, i % 2 === 0 ? pal.accent : pal.secondLight);
    px(b, 12 + i, 6 + i, i % 2 === 0 ? pal.accent : pal.secondLight);
  }
  drawLegs(b, pal, pose, pal.skin, pal.accentDark);
  drawTorso(b, pal, { top: pal.accentDark, trim: pal.secondLight, belt: pal.clothDark });
  rect(b, 5, 12, 6, 1, pal.accent);
  rect(b, 4, 13, 8, 1, pal.accentDark);
  drawArms(b, pal, pose, pal.accentDark, pal.skin);
  drawHead(b, pal, { visor: pal.secondLight, blush: true });
  drawHair(b, pal, 'twin');
  // cyan headset band
  rect(b, 5, 3, 6, 1, pal.second);
  px(b, 4, 4, pal.secondLight);
  px(b, 11, 4, pal.secondLight);
  px(b, 2, 4, pal.secondLight);
  px(b, 13, 9, pal.accentLight);
}

const STAND_ART: Record<string, StandFn> = {
  runner: artRunner,
  cyan_blade: artCyanBlade,
  neon_witch: artNeonWitch,
  foundry_mech: artFoundryMech,
  pulse_ronin: artPulseRonin,
  crimson_sovereign: artCrimsonSovereign,
  straw_wanderer: artStrawWanderer,
  loop_runner: artLoopRunner,
  ego_striker: artEgoStriker,
  valkyrie: artValkyrie,
  kunoichi: artKunoichi,
  star_idol: artStarIdol,
};

// ---------------------------------------------------------------------------
// Dash art: 18x14 horizontal streaks
// ---------------------------------------------------------------------------

interface DashOpts {
  top?: string;
  leg?: string;
  boot?: string;
  sleeve?: string;
  visor?: string;
  head?: string;
}

function drawDashFigure(b: PixBuf, pal: Pal, opts: DashOpts = {}): void {
  const head = opts.head ?? pal.skin;
  const top = opts.top ?? pal.cloth;
  const leg = opts.leg ?? pal.clothDark;
  const boot = opts.boot ?? pal.boot;
  const sleeve = opts.sleeve ?? top;

  // head, facing right
  rect(b, 13, 3, 3, 1, head);
  rect(b, 12, 4, 5, 4, head);
  px(b, 12, 7, pal.skinShade);

  if (opts.visor) {
    rect(b, 12, 5, 5, 1, opts.visor);
    px(b, 13, 5, pal.white);
  } else {
    px(b, 13, 5, pal.ink);
    px(b, 15, 5, pal.ink);
  }

  // torso with a bit of mass
  rect(b, 6, 6, 6, 1, top);
  rect(b, 6, 7, 6, 2, top);
  rect(b, 7, 9, 5, 1, top);
  px(b, 6, 6, pal.accentDark);
  px(b, 9, 7, pal.accent);
  px(b, 8, 8, pal.accent);

  // forward arm
  rect(b, 12, 7, 2, 1, sleeve);
  px(b, 14, 7, pal.skin);
  px(b, 14, 8, pal.skin);

  // trailing back arm
  rect(b, 4, 7, 2, 1, sleeve);
  px(b, 3, 8, pal.skin);

  // trailing legs (two-pixel thick for a stronger streak)
  rect(b, 5, 8, 3, 2, leg);
  rect(b, 3, 9, 3, 2, leg);
  rect(b, 1, 10, 3, 2, boot);
  rect(b, 6, 9, 3, 1, leg);
  rect(b, 4, 10, 3, 1, boot);
  px(b, 2, 11, boot);

  // speed specks
  px(b, 0, 8, pal.accentDark);
  px(b, 0, 12, pal.accentDark);
}

type DashFn = (b: PixBuf, pal: Pal) => void;

function dashRunner(b: PixBuf, pal: Pal): void {
  drawDashFigure(b, pal, { visor: pal.accentLight });
  px(b, 14, 2, pal.accent);
  px(b, 16, 2, pal.accentDark);
  px(b, 0, 7, pal.accent);
  px(b, 1, 8, pal.accent);
}

function dashCyanBlade(b: PixBuf, pal: Pal): void {
  drawTrailingRibbon(b, pal.accent, pal.accentDark, 9, 4, 10, 3);
  line(b, 8, 11, 15, 3, '#334155');
  line(b, 9, 11, 16, 3, pal.accentLight);
  drawDashFigure(b, pal, { visor: pal.accentLight });
}

function dashNeonWitch(b: PixBuf, pal: Pal): void {
  // hat cone trailing to the left
  rect(b, 9, 4, 5, 1, pal.accentDark);
  px(b, 8, 3, pal.accent);
  px(b, 7, 2, pal.accentLight);
  px(b, 6, 1, pal.accentLight);
  px(b, 8, 2, pal.secondLight);
  // bob hair behind
  rect(b, 10, 3, 3, 2, pal.hair);
  drawDashFigure(b, pal, { top: pal.cloth, leg: mix(pal.second, '#000000', 0.25), boot: pal.accentDark });
  // brim over the head
  rect(b, 11, 3, 5, 1, pal.accent);
}

function dashFoundryMech(b: PixBuf, pal: Pal): void {
  rect(b, 5, 5, 3, 2, pal.metalDark);
  drawDashFigure(b, pal, {
    head: pal.metal,
    top: pal.metal,
    leg: pal.metalDark,
    boot: pal.metalDark,
    sleeve: pal.metalDark,
  });
  // helm + furnace visor
  rect(b, 13, 2, 4, 1, pal.metalDark);
  rect(b, 12, 5, 5, 1, pal.accentLight);
  px(b, 13, 5, pal.white);
  px(b, 8, 8, pal.accentLight);
  px(b, 9, 8, pal.accent);
  rect(b, 5, 5, 2, 1, pal.metalLight);
}

function dashPulseRonin(b: PixBuf, pal: Pal): void {
  // flat ronin hat streaming back
  rect(b, 1, 4, 11, 1, pal.accentDark);
  px(b, 0, 3, pal.accent);
  px(b, 2, 3, pal.accentLight);
  drawTrailingRibbon(b, pal.accent, pal.accentDark, 8, 6, 8, 3);
  drawDashFigure(b, pal, { top: pal.cloth });
  // coat tail
  px(b, 4, 11, pal.clothDark);
  px(b, 3, 12, pal.clothDark);
}

function dashCrimsonSovereign(b: PixBuf, pal: Pal): void {
  // billowing royal cape
  for (let y = 4; y < 11; y++) {
    const w = 8 - Math.abs(7 - y);
    rect(b, 0, y, Math.max(2, w), 1, y % 2 === 0 ? pal.second : pal.secondDark);
  }
  drawDashFigure(b, pal, { top: pal.clothDark });
  // crown
  rect(b, 13, 3, 3, 1, pal.secondDark);
  px(b, 13, 2, pal.secondLight);
  px(b, 15, 2, pal.secondLight);
}

function dashStrawWanderer(b: PixBuf, pal: Pal): void {
  // straw hat trailing
  rect(b, 0, 3, 11, 1, '#eab308');
  rect(b, 0, 4, 11, 1, pal.second);
  px(b, 3, 2, '#facc15');
  px(b, 7, 2, '#ca8a04');
  drawDashFigure(b, pal, { top: pal.second, leg: pal.clothDark });
  px(b, 12, 3, pal.hair);
}

function dashLoopRunner(b: PixBuf, pal: Pal): void {
  // violet loop scarf
  rect(b, 1, 6, 5, 1, pal.accent);
  rect(b, 1, 6, 1, 4, pal.accent);
  rect(b, 5, 6, 1, 4, pal.accentDark);
  rect(b, 1, 9, 5, 1, pal.accentDark);
  drawDashFigure(b, pal, { top: pal.cloth });
  // messy hair
  px(b, 12, 2, pal.hair);
  px(b, 14, 2, pal.hairDark);
  px(b, 16, 2, pal.hair);
  // jacket stripe
  rect(b, 7, 7, 1, 2, pal.white);
}

function dashEgoStriker(b: PixBuf, pal: Pal): void {
  px(b, 0, 7, pal.accentLight);
  px(b, 1, 8, pal.accent);
  px(b, 0, 10, pal.accent);
  drawDashFigure(b, pal, { top: pal.accentDark });
  // spiky hair + headband
  px(b, 12, 2, pal.hair);
  px(b, 14, 2, pal.hair);
  px(b, 16, 2, pal.hairDark);
  rect(b, 12, 4, 5, 1, pal.accent);
}

function dashValkyrie(b: PixBuf, pal: Pal): void {
  // crimson cape
  for (let y = 4; y < 11; y++) {
    rect(b, 0, y, 6, 1, y % 2 === 0 ? pal.accent : pal.accentDark);
  }
  // golden ponytail
  for (let i = 0; i < 6; i++) px(b, 8 - i, 5 + (i % 2), i % 2 === 0 ? pal.hair : pal.hairLight);
  drawDashFigure(b, pal, {
    top: pal.metal,
    leg: pal.metalDark,
    boot: pal.metalDark,
    sleeve: pal.metal,
  });
  px(b, 13, 2, pal.secondLight);
  px(b, 15, 2, pal.second);
}

function dashKunoichi(b: PixBuf, pal: Pal): void {
  // twin tails
  for (let i = 0; i < 5; i++) {
    px(b, 9 - i, 3 + (i % 2), pal.hair);
    px(b, 9 - i, 8 + (i % 2), pal.hairDark);
  }
  drawTrailingRibbon(b, pal.accent, pal.accentDark, 8, 6, 9, 3);
  drawDashFigure(b, pal, { top: pal.cloth });
}

function dashStarIdol(b: PixBuf, pal: Pal): void {
  // twin ribbons
  for (let i = 0; i < 7; i++) {
    px(b, 9 - i, 4 + (i % 2), i % 2 === 0 ? pal.accent : pal.secondLight);
    px(b, 9 - i, 8 + (i % 2), i % 2 === 0 ? pal.second : pal.accentLight);
  }
  drawDashFigure(b, pal, {
    top: pal.accentDark,
    leg: pal.skin,
    boot: pal.accentDark,
    visor: pal.secondLight,
  });
  px(b, 2, 2, pal.secondLight);
  px(b, 5, 11, pal.accentLight);
}

const DASH_ART: Record<string, DashFn> = {
  runner: dashRunner,
  cyan_blade: dashCyanBlade,
  neon_witch: dashNeonWitch,
  foundry_mech: dashFoundryMech,
  pulse_ronin: dashPulseRonin,
  crimson_sovereign: dashCrimsonSovereign,
  straw_wanderer: dashStrawWanderer,
  loop_runner: dashLoopRunner,
  ego_striker: dashEgoStriker,
  valkyrie: dashValkyrie,
  kunoichi: dashKunoichi,
  star_idol: dashStarIdol,
};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

const spriteCache = new Map<string, HTMLCanvasElement>();

/**
 * Pixel-art sprite for a locker character.
 *
 * Standing frames are 16x18 (feet on the bottom row); the dash frame is an
 * 18x14 horizontal streak. When the dash is spent the accent cools toward
 * slate while hair, skin and silhouette stay recognizable.
 */
export function getCharacterSprite(
  charId: string,
  frame: PlayerAnimFrame,
  dashReady: boolean
): HTMLCanvasElement {
  const def = getCharacterById(charId);
  const key = `${def.id}_${frame}_${dashReady ? 'ready' : 'spent'}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const pal = buildPalette(def, dashReady);
  let buf: PixBuf;

  if (frame === 'dash') {
    buf = makeBuf(18, 14);
    (DASH_ART[def.id] ?? dashRunner)(buf, pal);
  } else {
    buf = makeBuf(16, 18);
    (STAND_ART[def.id] ?? artRunner)(buf, pal, frame);
  }

  const sprite = bufToCanvas(outlineBuf(buf, OUTLINE));
  spriteCache.set(key, sprite);
  return sprite;
}
