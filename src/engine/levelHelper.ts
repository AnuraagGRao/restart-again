import type {
  Checkpoint,
  Crusher,
  CrumbleTile,
  DashCrystal,
  FakeFloor,
  InvisibleBlock,
  MovingSaw,
  PopSpike,
  Portal,
  RoomData,
  RoomKind,
  SpringPad,
  TileType,
  ToggleSpike,
} from "./Types.ts";

export const TILE_SIZE = 16;
export const ROOM_COLS = 30;
export const ROOM_ROWS = 17;

/**
 * ASCII legend for buildRoom():
 *   '#' solid wall/floor
 *   '.' or ' ' empty air
 *   '^' spike_up    'v' spike_down   '<' spike_left   '>' spike_right
 *   'S' player spawn
 *   'P' real exit portal (leads to id + 1, placed on floor so height=32 sits 1 tile above too)
 *   'C' dash crystal (floats centered in tile)
 *   'K' checkpoint (24px tall anchored to tile bottom)
 *   'F' fake solid floor (looks like '#', player falls through!)
 *   'I' hidden trap block (pops solid when hit from below!)
 *   'B' crumbling tile (shakes then breaks after 0.36s)
 *   'U' spring pad (launches up!)
 */
export interface RoomExtras {
  id: number;
  /** Encounter kind; platforming rooms allow path-replay ghosts, boss arenas never do. */
  kind?: RoomKind;
  /** Explicit path-replay ghost opt-out (boss arenas set false). */
  allowGhosts?: boolean;
  name: string;
  quip?: string;
  parTime?: number;
  /** Default 30x17 ASCII rows */
  rows: string[];
  popSpikes?: PopSpike[];
  fakeFloors?: FakeFloor[];
  invisibleBlocks?: InvisibleBlock[];
  crumbleTiles?: CrumbleTile[];
  saws?: MovingSaw[];
  crushers?: Crusher[];
  springs?: SpringPad[];
  toggleSpikes?: ToggleSpike[];
  extraPortals?: Portal[];
  targetRoom?: number;
  /** Set true if the ASCII 'P' portal should be a fake troll portal (pair with extraPortals!) */
  asciiPortalIsFake?: boolean;
  asciiPortalFleeTo?: { x: number; y: number };
}

export function px(tile: number): number {
  return tile * TILE_SIZE;
}

export function popSpike(
  col: number,
  row: number,
  dir: PopSpike["dir"],
  triggerCol: number,
  triggerRow: number,
  triggerW: number,
  triggerH: number,
  delay = 0.04,
  stayUp?: number
): PopSpike {
  return {
    x: col * TILE_SIZE,
    y: row * TILE_SIZE,
    w: TILE_SIZE,
    h: TILE_SIZE,
    dir,
    trigger: {
      x: triggerCol * TILE_SIZE,
      y: triggerRow * TILE_SIZE,
      w: triggerW * TILE_SIZE,
      h: triggerH * TILE_SIZE,
    },
    progress: 0,
    triggered: false,
    delay,
    delayTimer: 0,
    stayUp,
    upTimer: 0,
  };
}

export function saw(
  c1: number,
  r1: number,
  c2: number,
  r2: number,
  speed = 65,
  phase = 0,
  radius = 8
): MovingSaw {
  const x1 = c1 * TILE_SIZE + TILE_SIZE / 2;
  const y1 = r1 * TILE_SIZE + TILE_SIZE / 2;
  const x2 = c2 * TILE_SIZE + TILE_SIZE / 2;
  const y2 = r2 * TILE_SIZE + TILE_SIZE / 2;
  return { x: x1, y: y1, r: radius, x1, y1, x2, y2, speed, phase, angle: 0, t: phase };
}

export function crusher(
  col: number,
  startRow: number,
  endRow: number,
  widthTiles: number,
  heightTiles: number,
  triggerCol: number,
  triggerRow: number,
  triggerW: number,
  triggerH: number,
  slamSpeed = 340,
  riseSpeed = 65
): Crusher {
  return {
    x: col * TILE_SIZE,
    y: startRow * TILE_SIZE,
    w: widthTiles * TILE_SIZE,
    h: heightTiles * TILE_SIZE,
    startY: startRow * TILE_SIZE,
    endY: endRow * TILE_SIZE,
    trigger: {
      x: triggerCol * TILE_SIZE,
      y: triggerRow * TILE_SIZE,
      w: triggerW * TILE_SIZE,
      h: triggerH * TILE_SIZE,
    },
    state: "idle",
    timer: 0,
    slamSpeed,
    riseSpeed,
  };
}

export function toggleSpike(
  col: number,
  row: number,
  dir: ToggleSpike["dir"],
  period = 2.4,
  offset = 0,
  duty = 0.5
): ToggleSpike {
  return {
    x: col * TILE_SIZE,
    y: row * TILE_SIZE,
    w: TILE_SIZE,
    h: TILE_SIZE,
    dir,
    period,
    duty,
    offset,
    active: false,
    telegraph: 0,
  };
}

export function springPad(
  col: number,
  row: number,
  dir: SpringPad["dir"] = "up",
  force?: number
): SpringPad {
  return {
    x: col * TILE_SIZE,
    y: row * TILE_SIZE + (dir === "up" ? 8 : 0),
    w: dir === "up" ? TILE_SIZE : 8,
    h: dir === "up" ? 8 : TILE_SIZE,
    dir,
    force,
    animTimer: 0,
  };
}

export function buildRoom(spec: RoomExtras): RoomData {
  const heightTiles = spec.rows.length || ROOM_ROWS;
  const widthTiles = Math.max(ROOM_COLS, ...spec.rows.map((r) => r.length));
  const tiles: TileType[][] = [];
  const crystals: DashCrystal[] = [];
  const checkpoints: Checkpoint[] = [];
  const portals: Portal[] = [...(spec.extraPortals ?? [])];
  const fakeFloors: FakeFloor[] = [...(spec.fakeFloors ?? [])];
  const invisibleBlocks: InvisibleBlock[] = [...(spec.invisibleBlocks ?? [])];
  const crumbleTiles: CrumbleTile[] = [...(spec.crumbleTiles ?? [])];
  const springs: SpringPad[] = [...(spec.springs ?? [])];

  let spawn = { x: 2 * TILE_SIZE, y: 14 * TILE_SIZE };

  for (let r = 0; r < heightTiles; r++) {
    const rowStr = spec.rows[r] ?? "";
    const row: TileType[] = [];
    for (let c = 0; c < widthTiles; c++) {
      const ch = rowStr[c] ?? "#";
      let t: TileType = "empty";
      switch (ch) {
        case "#":
          t = "solid";
          break;
        case "^":
          t = "spike_up";
          break;
        case "v":
          t = "spike_down";
          break;
        case "<":
          t = "spike_left";
          break;
        case ">":
          t = "spike_right";
          break;
        case "S":
          spawn = { x: c * TILE_SIZE + 3, y: r * TILE_SIZE + 2 };
          break;
        case "P":
          portals.push({
            x: c * TILE_SIZE,
            y: (r - 1) * TILE_SIZE,
            w: TILE_SIZE,
            h: TILE_SIZE * 2,
            targetRoom: spec.targetRoom ?? spec.id + 1,
            fake: spec.asciiPortalIsFake ?? false,
            triggered: false,
            fleeTo: spec.asciiPortalFleeTo,
            lethalOnTouch: spec.asciiPortalIsFake && !spec.asciiPortalFleeTo,
          });
          break;
        case "C":
          crystals.push({
            x: c * TILE_SIZE + 2,
            y: r * TILE_SIZE + 2,
            w: 12,
            h: 12,
            active: true,
            respawnTimer: 0,
          });
          break;
        case "K":
          checkpoints.push({
            x: c * TILE_SIZE,
            y: r * TILE_SIZE - 8,
            active: false,
          });
          break;
        case "F":
          fakeFloors.push({
            x: c * TILE_SIZE,
            y: r * TILE_SIZE,
            w: TILE_SIZE,
            h: TILE_SIZE,
            revealed: false,
            alpha: 1,
          });
          break;
        case "I":
          invisibleBlocks.push({
            x: c * TILE_SIZE,
            y: r * TILE_SIZE,
            w: TILE_SIZE,
            h: TILE_SIZE,
            revealed: false,
            bumpY: 0,
          });
          break;
        case "B":
          crumbleTiles.push({
            x: c * TILE_SIZE,
            y: r * TILE_SIZE,
            w: TILE_SIZE,
            h: TILE_SIZE,
            state: "idle",
            timer: 0,
            breakDelay: 0.36,
            respawnDelay: 2.6,
          });
          break;
        case "U":
          springs.push(springPad(c, r, "up"));
          break;
        default:
          t = "empty";
      }
      row.push(t);
    }
    tiles.push(row);
  }

  const chapter = Math.floor((spec.id - 1) / 5) + 1;
  const indexInChapter = ((spec.id - 1) % 5) + 1;
  const kind = spec.kind ?? "platforming";

  return {
    id: spec.id,
    chapter,
    indexInChapter,
    kind,
    allowGhosts: spec.allowGhosts ?? kind !== "boss",
    name: spec.name,
    quip: spec.quip,
    parTime: spec.parTime ?? 12 + chapter * 3,
    widthTiles,
    heightTiles,
    tiles,
    spawn,
    crystals,
    checkpoints,
    portals,
    popSpikes: spec.popSpikes ?? [],
    fakeFloors,
    invisibleBlocks,
    crumbleTiles,
    saws: spec.saws ?? [],
    crushers: spec.crushers ?? [],
    springs,
    toggleSpikes: spec.toggleSpikes ?? [],
  };
}

/** Deep-clone room runtime state so every restart/load resets traps cleanly. */
export function cloneRoom(room: RoomData): RoomData {
  return {
    ...room,
    tiles: room.tiles.map((row) => [...row]),
    spawn: { ...room.spawn },
    crystals: room.crystals.map((c) => ({ ...c })),
    checkpoints: room.checkpoints.map((cp) => ({ ...cp })),
    portals: room.portals.map((p) => ({
      ...p,
      targetSpawn: p.targetSpawn ? { ...p.targetSpawn } : undefined,
      fleeTo: p.fleeTo ? { ...p.fleeTo } : undefined,
    })),
    popSpikes: room.popSpikes.map((s) => ({
      ...s,
      trigger: { ...s.trigger },
    })),
    fakeFloors: room.fakeFloors.map((f) => ({ ...f })),
    invisibleBlocks: room.invisibleBlocks.map((b) => ({ ...b })),
    crumbleTiles: room.crumbleTiles.map((b) => ({ ...b })),
    saws: room.saws.map((s) => ({ ...s })),
    crushers: room.crushers.map((c) => ({
      ...c,
      trigger: { ...c.trigger },
    })),
    springs: room.springs.map((sp) => ({ ...sp })),
    toggleSpikes: room.toggleSpikes.map((ts) => ({ ...ts })),
  };
}
