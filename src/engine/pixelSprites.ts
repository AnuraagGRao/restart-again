/**
 * Pre-rendered crisp pixel-art sprites for Re:Start A:Gain?.
 * Offscreen canvases with imageSmoothingEnabled = false.
 */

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

/** 12x16 pixel-art runner with dynamic dash-ready palette. */
export function getPlayerSprite(frame: PlayerAnimFrame, dashReady: boolean): HTMLCanvasElement {
  const key = `player_${frame}_${dashReady ? "charged" : "spent"}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const palette = {
    o: "#090d16",
    C: dashReady ? "#00f0ff" : "#94a3b8",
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

/** 8x10 golden dash crystal. */
export function getCrystalSprite(): HTMLCanvasElement {
  const key = "crystal";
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
      o: "#3b1d05",
      Y: "#ffb800",
      W: "#fff7cc",
    },
    1
  );
  spriteCache.set(key, sprite);
  return sprite;
}

/** 16x24 checkpoint beacon (inactive slate / active cyan). */
export function getCheckpointSprite(active: boolean): HTMLCanvasElement {
  const key = `checkpoint_${active ? "on" : "off"}`;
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
      o: "#090d16",
      A: active ? "#00f0ff" : "#475569",
      W: active ? "#ecfeff" : "#94a3b8",
    },
    2
  );
  spriteCache.set(key, sprite);
  return sprite;
}

/** 16x32 two-frame animated portal gate. */
export function getPortalSprite(frame: number): HTMLCanvasElement {
  const f = frame % 2;
  const key = `portal_${f}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const gridA = [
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
  ];
  const gridB = [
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
  ];
  const sprite = makePixelCanvas(
    f === 0 ? gridA : gridB,
    {
      o: "#083344",
      C: "#0e7490",
      W: "#a5f3fc",
    },
    2
  );
  spriteCache.set(key, sprite);
  return sprite;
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

/** 16x16 pixel-art spike crystal, derived from one up-facing grid. */
export function getSpikeSprite(direction: "up" | "down" | "left" | "right"): HTMLCanvasElement {
  const key = `spike_${direction}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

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
      o: "#2a070b",
      R: "#ff4655",
      W: "#fecdd3",
    },
    2
  );
  if (direction === "up") {
    spriteCache.set(key, up);
    return up;
  }
  const angle = direction === "down" ? 180 : direction === "left" ? 90 : -90;
  const rotated = rotateCanvas(up, angle);
  spriteCache.set(key, rotated);
  return rotated;
}

/** 16x16 pre-rendered solid tile with a subtle bevel and deterministic detail variety. */
export function getSolidTileSprite(variant: number): HTMLCanvasElement {
  const v = ((variant % 3) + 3) % 3;
  const key = `tile_${v}`;
  const existing = spriteCache.get(key);
  if (existing) return existing;

  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;

  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = "#243348";
  ctx.fillRect(0, 0, 16, 2);
  ctx.fillRect(0, 0, 2, 16);
  ctx.fillStyle = "#050810";
  ctx.fillRect(0, 14, 16, 2);
  ctx.fillRect(14, 0, 2, 16);

  ctx.fillStyle = "#162033";
  ctx.fillRect(2, 2, 12, 12);
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(3, 3, 10, 10);

  ctx.fillStyle = "#334155";
  ctx.fillRect(3, 3, 1, 1);
  ctx.fillRect(12, 3, 1, 1);
  ctx.fillRect(3, 12, 1, 1);
  ctx.fillRect(12, 12, 1, 1);

  if (v === 1) {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(4, 5, 3, 1);
    ctx.fillRect(9, 10, 3, 1);
  } else if (v === 2) {
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(5, 10, 2, 2);
    ctx.fillRect(10, 4, 2, 2);
    ctx.fillStyle = "#0e7490";
    ctx.fillRect(6, 5, 2, 1);
  }

  spriteCache.set(key, c);
  return c;
}
