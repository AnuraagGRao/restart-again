import { ROOMS } from "../src/engine/Level.ts";
import { ROOM_COLS, ROOM_ROWS, TILE_SIZE } from "../src/engine/levelHelper.ts";

let errors = 0;
function fail(roomId: number, name: string, msg: string) {
  console.error(`❌ Room ${roomId} (${name}): ${msg}`);
  errors++;
}

if (ROOMS.length !== 50) {
  console.error(`❌ Expected 50 rooms, got ${ROOMS.length}`);
  errors++;
}

const ids = new Set<number>();
for (let i = 0; i < ROOMS.length; i++) {
  const r = ROOMS[i];
  const expectedId = i + 1;
  if (r.id !== expectedId) fail(r.id, r.name, `expected id ${expectedId}`);
  if (ids.has(r.id)) fail(r.id, r.name, `duplicate id`);
  ids.add(r.id);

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

  // Spawn inside playable bounds & not inside solid/spike
  const sc = Math.floor((r.spawn.x + 5) / TILE_SIZE);
  const sr = Math.floor((r.spawn.y + 7) / TILE_SIZE);
  const spawnTile = r.tiles[sr]?.[sc];
  if (!spawnTile || spawnTile === "solid" || spawnTile.startsWith("spike")) {
    fail(r.id, r.name, `spawn (${sc},${sr}) is inside '${spawnTile}'`);
  }

  // Must have at least 1 real portal (non-fake OR fake with fleeTo)
  const realPortals = r.portals.filter((p) => !p.fake || Boolean(p.fleeTo));
  if (realPortals.length === 0) {
    fail(r.id, r.name, `no reachable real exit portal`);
  }
  for (const p of realPortals) {
    if (p.targetRoom < 1 || p.targetRoom > 51) {
      fail(r.id, r.name, `portal targetRoom ${p.targetRoom} out of range`);
    }
  }

  // Check spawn not overlapping saw or crusher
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

if (errors > 0) {
  console.error(`\nFailed with ${errors} error(s).`);
  process.exit(1);
}
console.log(`✅ All ${ROOMS.length} rooms passed structural & spawn validation!`);
