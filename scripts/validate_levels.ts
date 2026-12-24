import { readFileSync } from "node:fs";
import { ROOMS } from "../src/engine/Level.ts";
import {
  CHAPTERS,
  getChapterForRoom,
  roomAllowsGhosts,
} from "../src/engine/Types.ts";
import { BOSSES, buildBossArenaRoom, getBossAfterRoom } from "../src/engine/Bosses.ts";
import { ROOM_COLS, ROOM_ROWS, TILE_SIZE } from "../src/engine/levelHelper.ts";

// Read the frozen physics constants from source without instantiating browser Input/Audio singletons.
const physicsSrc = readFileSync("src/engine/Physics.ts", "utf8");
function physicsConst(name: string): number {
  const match = physicsSrc.match(new RegExp(`${name}\\s*=\\s*(-?[0-9.]+)`));
  if (!match) throw new Error(`Missing PhysicsEngine.${name}`);
  return Number(match[1]);
}
const RUN_SPEED = physicsConst("RUN_SPEED");
const GRAVITY = physicsConst("GRAVITY");
const APEX_THRESHOLD = physicsConst("APEX_THRESHOLD");
const APEX_GRAVITY_MULT = physicsConst("APEX_GRAVITY_MULT");
const FAST_FALL_GRAVITY = physicsConst("FAST_FALL_GRAVITY");
const JUMP_FORCE = physicsConst("JUMP_FORCE");
const WALL_SLIDE_SPEED = physicsConst("WALL_SLIDE_SPEED");
const WALL_JUMP_FORCE_X = physicsConst("WALL_JUMP_FORCE_X");
const WALL_JUMP_FORCE_Y = physicsConst("WALL_JUMP_FORCE_Y");
const DASH_SPEED = physicsConst("DASH_SPEED");
const DASH_DURATION = physicsConst("DASH_DURATION");
const COYOTE_TIME = physicsConst("COYOTE_TIME");
const RESPAWN_DELAY = physicsConst("RESPAWN_DELAY");

// Freeze-check core physics constants (no silent drift)
const FROZEN_PHYSICS: Record<string, number> = {
  RUN_SPEED: 140,
  GRAVITY: 850,
  FAST_FALL_GRAVITY: 1650,
  JUMP_FORCE: -275,
  WALL_SLIDE_SPEED: 55,
  WALL_JUMP_FORCE_X: 175,
  WALL_JUMP_FORCE_Y: -250,
  DASH_SPEED: 320,
  DASH_DURATION: 0.14,
  COYOTE_TIME: 0.1,
  RESPAWN_DELAY: 0.11,
};
const actualPhysics: Record<string, number> = {
  RUN_SPEED, GRAVITY, FAST_FALL_GRAVITY, JUMP_FORCE, WALL_SLIDE_SPEED,
  WALL_JUMP_FORCE_X, WALL_JUMP_FORCE_Y, DASH_SPEED, DASH_DURATION, COYOTE_TIME, RESPAWN_DELAY,
};
for (const [k, expected] of Object.entries(FROZEN_PHYSICS)) {
  if (Math.abs(actualPhysics[k] - expected) > 1e-9) {
    console.error(`[FAIL] PhysicsEngine.${k} changed: expected ${expected}, got ${actualPhysics[k]}`);
    errors++;
  }
}

let errors = 0;
function fail(roomId: number | string, name: string, msg: string) {
  console.error(`[FAIL] Room/Boss ${roomId} (${name}): ${msg}`);
  errors++;
}

const EXPECTED_ROOMS = 100;
const EXPECTED_CHAPTERS = 20;

// --- Reachability budget derived from the frozen physics constants ---
const jumpPeakPx =
  (JUMP_FORCE * JUMP_FORCE - Math.pow(APEX_THRESHOLD, 2)) / (2 * GRAVITY) +
  Math.pow(APEX_THRESHOLD, 2) / (2 * GRAVITY * APEX_GRAVITY_MULT);
const jumpPeakTiles = jumpPeakPx / TILE_SIZE;
const flatJumpReachTiles = ((RUN_SPEED * (2 * Math.abs(JUMP_FORCE) / GRAVITY)) / TILE_SIZE);
const dashTiles = (DASH_SPEED * DASH_DURATION) / TILE_SIZE;
console.log(
  `Reachability budget: jump peak ~${jumpPeakTiles.toFixed(2)} tiles, flat jump ~${flatJumpReachTiles.toFixed(1)} tiles, ` +
    `dash ~${dashTiles.toFixed(2)} tiles (${DASH_DURATION * 1000}ms), wall-kick ~${(WALL_JUMP_FORCE_Y * -1)}px/s up / ${WALL_JUMP_FORCE_X}px/s out, ` +
    `coyote ${COYOTE_TIME * 1000}ms, fast-fall g ${FAST_FALL_GRAVITY}, wall-slide ${WALL_SLIDE_SPEED}px/s, respawn ${RESPAWN_DELAY * 1000}ms`
);

if (ROOMS.length !== EXPECTED_ROOMS) {
  fail("ROOMS", "campaign", `Expected ${EXPECTED_ROOMS} rooms, got ${ROOMS.length}`);
}
if (CHAPTERS.length !== EXPECTED_CHAPTERS) {
  fail("CHAPTERS", "campaign", `Expected ${EXPECTED_CHAPTERS} chapters, got ${CHAPTERS.length}`);
}
for (let i = 0; i < CHAPTERS.length; i++) {
  const ch = CHAPTERS[i];
  const expectedId = i + 1;
  const expectedStart = i * 5 + 1;
  const expectedEnd = expectedStart + 4;
  if (ch.id !== expectedId) fail(ch.id, ch.name, `chapter id should be ${expectedId}`);
  if (ch.startRoom !== expectedStart || ch.endRoom !== expectedEnd) {
    fail(ch.id, ch.name, `expected rooms ${expectedStart}-${expectedEnd}, got ${ch.startRoom}-${ch.endRoom}`);
  }
}

const ids = new Set<number>();
const roomNames = new Set<string>();
for (let i = 0; i < ROOMS.length; i++) {
  const r = ROOMS[i];
  const expectedId = i + 1;
  if (r.id !== expectedId) fail(r.id, r.name, `expected id ${expectedId}`);
  if (ids.has(r.id)) fail(r.id, r.name, `duplicate id`);
  ids.add(r.id);
  if (!r.name || roomNames.has(r.name)) fail(r.id, r.name, `missing or duplicate room name`);
  roomNames.add(r.name);
  if (!r.quip && r.id >= 51) fail(r.id, r.name, `missing quip`);
  if (!Number.isFinite(r.parTime) || r.parTime < 8 || r.parTime > 60) {
    fail(r.id, r.name, `parTime ${r.parTime} outside fair 8-60s range`);
  }

  if (r.kind !== "platforming") fail(r.id, r.name, `campaign room must be kind platforming, got ${r.kind}`);
  if (!r.allowGhosts) fail(r.id, r.name, `platforming room must allow ghosts`);
  if (r.chapter !== Math.ceil(r.id / 5)) fail(r.id, r.name, `chapter ${r.chapter} should be ${Math.ceil(r.id / 5)}`);
  if (r.indexInChapter !== ((r.id - 1) % 5) + 1) fail(r.id, r.name, `indexInChapter ${r.indexInChapter} wrong`);
  if (getChapterForRoom(r.id).id !== r.chapter) fail(r.id, r.name, `getChapterForRoom mismatch`);

  if (r.heightTiles !== ROOM_ROWS || r.tiles.length !== ROOM_ROWS) {
    fail(r.id, r.name, `expected ${ROOM_ROWS} rows, got ${r.heightTiles}/${r.tiles.length}`);
  }
  if (r.widthTiles !== ROOM_COLS) {
    fail(r.id, r.name, `expected ${ROOM_COLS} cols, got ${r.widthTiles}`);
  }
  for (let row = 0; row < r.tiles.length; row++) {
    if (r.tiles[row].length !== ROOM_COLS) {
      fail(r.id, r.name, `row ${row} has ${r.tiles[row].length} cols`);
    }
  }

  // Outer border must be solid
  for (let c = 0; c < ROOM_COLS; c++) {
    if (r.tiles[0]?.[c] !== "solid" || r.tiles[ROOM_ROWS - 1]?.[c] !== "solid") {
      fail(r.id, r.name, `outer top/bottom border not fully solid at col ${c}`);
    }
  }
  for (let row = 0; row < ROOM_ROWS; row++) {
    if (r.tiles[row]?.[0] !== "solid" || r.tiles[row]?.[ROOM_COLS - 1] !== "solid") {
      fail(r.id, r.name, `outer left/right border not fully solid at row ${row}`);
    }
  }

  // Spawn inside playable bounds & not inside solid/spike/fake/crumble
  const sc = Math.floor((r.spawn.x + 5) / TILE_SIZE);
  const sr = Math.floor((r.spawn.y + 7) / TILE_SIZE);
  const spawnTile = r.tiles[sr]?.[sc];
  if (!spawnTile || spawnTile === "solid" || spawnTile.startsWith("spike")) {
    fail(r.id, r.name, `spawn (${sc},${sr}) is inside '${spawnTile}'`);
  }
  if (spawnTile === "dash_crystal" || spawnTile === "checkpoint" || spawnTile === "portal") {
    fail(r.id, r.name, `spawn (${sc},${sr}) overlaps special tile '${spawnTile}'`);
  }
  for (const f of r.fakeFloors) {
    if (
      r.spawn.x < f.x + f.w &&
      r.spawn.x + 10 > f.x &&
      r.spawn.y < f.y + f.h &&
      r.spawn.y + 14 > f.y
    ) {
      fail(r.id, r.name, `spawn overlaps fake floor`);
    }
  }
  for (const b of r.crumbleTiles) {
    if (
      r.spawn.x < b.x + b.w &&
      r.spawn.x + 10 > b.x &&
      r.spawn.y < b.y + b.h &&
      r.spawn.y + 14 > b.y
    ) {
      fail(r.id, r.name, `spawn overlaps crumbling tile`);
    }
  }

  // Must have at least 1 real portal (non-fake OR fake with fleeTo)
  const realPortals = r.portals.filter((p) => !p.fake || Boolean(p.fleeTo));
  if (realPortals.length === 0) {
    fail(r.id, r.name, `no reachable real exit portal`);
  }
  for (const p of r.portals) {
    if (p.targetRoom < 1 || p.targetRoom > EXPECTED_ROOMS + 1) {
      fail(r.id, r.name, `portal targetRoom ${p.targetRoom} out of range 1..${EXPECTED_ROOMS + 1}`);
    }
    const pc = Math.floor((p.x + p.w / 2) / TILE_SIZE);
    const pr = Math.floor((p.y + p.h - 2) / TILE_SIZE);
    const ptile = r.tiles[pr]?.[pc];
    if (ptile === "solid" || ptile?.startsWith("spike")) {
      fail(r.id, r.name, `portal overlaps hazardous tile '${ptile}' at (${pc},${pr})`);
    }
  }
  // Expansion rooms + room 50/100 must link sequentially (50 -> 51 ... 100 -> 101 loop/finale)
  if (r.id >= 50) {
    const expectedTarget = r.id + 1;
    if (!realPortals.some((p) => p.targetRoom === expectedTarget)) {
      fail(r.id, r.name, `expected real portal targetRoom ${expectedTarget}`);
    }
  }

  // Check spawn not overlapping traps / immediate lethal telegraphs
  for (const s of r.popSpikes) {
    if (s.delay !== undefined && (s.delay < 0.03 || s.delay > 0.2)) {
      fail(r.id, r.name, `popSpike delay ${s.delay}s outside readable 30-200ms telegraph band`);
    }
  }
  for (const ts of r.toggleSpikes) {
    if (ts.period < 1.2 || ts.period > 4.0) {
      fail(r.id, r.name, `toggleSpike period ${ts.period}s outside 1.2-4.0s fair band`);
    }
  }
  for (const s of r.saws) {
    const d = Math.hypot(s.x1 - (r.spawn.x + 5), s.y1 - (r.spawn.y + 7));
    if (d < s.r + 12) {
      fail(r.id, r.name, `saw (${s.x1},${s.y1}) starts dangerously close to spawn (${d.toFixed(1)}px)`);
    }
  }
  for (const c of r.crushers) {
    const overlaps =
      r.spawn.x < c.x + c.w &&
      r.spawn.x + 10 > c.x &&
      r.spawn.y < c.y + c.h &&
      r.spawn.y + 14 > c.y;
    if (overlaps) fail(r.id, r.name, `crusher starts overlapping spawn`);
  }
}

for (const ch of CHAPTERS) {
  const chapterRooms = ROOMS.filter((r) => r.chapter === ch.id);
  if (chapterRooms.length !== 5) {
    fail(ch.id, ch.name, `expected 5 rooms, got ${chapterRooms.length}`);
  }
}

// Boss contract validation
const expectedBossRooms = Array.from({ length: 20 }, (_, i) => (i + 1) * 5);
const expectedMainStyles: Record<number, string> = {
  60: "weave",
  70: "wall_shaft",
  80: "crystal_dash",
  90: "ceiling_wave",
  100: "medley",
};
const bossIds = new Set<string>();
const pipIds = new Set<string>();
for (const afterRoom of expectedBossRooms) {
  const boss = getBossAfterRoom(afterRoom);
  if (!boss) {
    fail(afterRoom, "boss", `missing boss after room ${afterRoom}`);
    continue;
  }
  if (bossIds.has(boss.id)) fail(boss.id, boss.name, `duplicate boss id`);
  bossIds.add(boss.id);
  if (pipIds.has(boss.pipId)) fail(boss.id, boss.name, `duplicate pipId ${boss.pipId}`);
  pipIds.add(boss.pipId);
  const expectMini = afterRoom % 10 === 5;
  if (boss.isMini !== expectMini) {
    fail(boss.id, boss.name, `isMini should be ${expectMini} for afterRoom ${afterRoom}`);
  }
  if (boss.chapter !== Math.ceil(afterRoom / 5)) {
    fail(boss.id, boss.name, `chapter ${boss.chapter} should be ${Math.ceil(afterRoom / 5)}`);
  }
  if (expectedMainStyles[afterRoom] && boss.style !== expectedMainStyles[afterRoom]) {
    fail(boss.id, boss.name, `main boss style should be '${expectedMainStyles[afterRoom]}', got '${boss.style}'`);
  }
  const arena = buildBossArenaRoom(boss);
  if (arena.kind !== "boss") fail(boss.id, boss.name, `boss arena kind must be 'boss'`);
  if (arena.allowGhosts !== false) fail(boss.id, boss.name, `boss arena allowGhosts must be false`);
  if (roomAllowsGhosts(arena)) fail(boss.id, boss.name, `roomAllowsGhosts must be false for boss arena`);
  if (arena.widthTiles !== ROOM_COLS || arena.heightTiles !== ROOM_ROWS) {
    fail(boss.id, boss.name, `boss arena grid must be ${ROOM_COLS}x${ROOM_ROWS}`);
  }
  const sc = Math.floor((arena.spawn.x + 5) / TILE_SIZE);
  const sr = Math.floor((arena.spawn.y + 7) / TILE_SIZE);
  const spawnTile = arena.tiles[sr]?.[sc];
  if (!spawnTile || spawnTile === "solid" || spawnTile.startsWith("spike")) {
    fail(boss.id, boss.name, `boss arena spawn (${sc},${sr}) inside '${spawnTile}'`);
  }
}
if (BOSSES.length !== expectedBossRooms.length) {
  fail("BOSSES", "bosses", `Expected ${expectedBossRooms.length} bosses, got ${BOSSES.length}`);
}

if (errors > 0) {
  console.error(`\nFailed with ${errors} error(s).`);
  process.exit(1);
}
console.log(`All ${ROOMS.length} rooms, ${CHAPTERS.length} chapters and ${BOSSES.length} bosses passed validation!`);
