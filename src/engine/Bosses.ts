import type { BossDef, DashCrystal, RoomData, TileType } from "./Types.ts";
import { TILE_SIZE } from "./levelHelper.ts";
import { BOSS_DEFS_GROUP1 } from "./bossDefs/group1.ts";
import { BOSS_DEFS_GROUP2 } from "./bossDefs/group2.ts";
import { BOSS_DEFS_GROUP3 } from "./bossDefs/group3.ts";
import { BOSS_DEFS_GROUP4 } from "./bossDefs/group4.ts";
import { BOSS_DEFS_GROUP5 } from "./bossDefs/group5.ts";

/**
 * 20 unique Boss & Mini-Boss definitions: a miniboss after every 5-room chapter
 * (5, 15, ... 95) and a main chapter boss every 10th room (10, 20, ... 100).
 * Every arena is kind:"boss" + allowGhosts:false.
 */
export const BOSSES: BossDef[] = [
  // Ch1-10 legacy campaign (50 rooms, 10 chapters of 5 rooms)
  // Ch1 — Moss Courtyard / Giant Armored Toad
  {
    id: "mini_toad",
    chapter: 1,
    afterRoom: 5,
    isMini: true,
    name: "Bouncy Tad",
    subtitle: "Small frog. Big attitude.",
    maxHp: 3,
    pipId: "pip_sprout",
    pipName: "Sprout Pip",
    pipColor: "#4ade80",
    accent: "#4ade80",
    bgTop: "#0a1711",
    bgBottom: "#132a1d",
    style: "stomp_parry",
    defeatQuip: "Sprout Pip hopped right onto your shoulder!",
  },
  {
    id: "boss_toad",
    chapter: 2,
    afterRoom: 10,
    isMini: false,
    name: "The Iron Toad",
    subtitle: "Parry the glowing orbs or stomp his crown!",
    maxHp: 5,
    pipId: "pip_frog",
    pipName: "Frog Pip",
    pipColor: "#22c55e",
    accent: "#86efac",
    bgTop: "#091812",
    bgBottom: "#143124",
    style: "stomp_parry",
    defeatQuip: "Crown popped! Frog Pip is free!",
  },

  // Ch2 — Glass Sanctum / Floating Mirror Mask
  {
    id: "mini_mask",
    chapter: 3,
    afterRoom: 15,
    isMini: true,
    name: "Shardling",
    subtitle: "Parry its gold orb right back!",
    maxHp: 3,
    pipId: "pip_wisp",
    pipName: "Wisp Pip",
    pipColor: "#d8b4fe",
    accent: "#c084fc",
    bgTop: "#140b24",
    bgBottom: "#241142",
    style: "reflect",
    defeatQuip: "Wisp Pip twirled free!",
  },
  {
    id: "boss_mask",
    chapter: 4,
    afterRoom: 20,
    isMini: false,
    name: "Hollow Mask",
    subtitle: "Deflect golden runes to shatter its guard!",
    maxHp: 5,
    pipId: "pip_owl",
    pipName: "Owl Pip",
    pipColor: "#e879f9",
    accent: "#f0abfc",
    bgTop: "#160829",
    bgBottom: "#2e104d",
    style: "reflect",
    defeatQuip: "Mirror shattered! Owl Pip joined your squad!",
  },

  // Ch3 — Molten Forge / Charging Lava Boar
  {
    id: "mini_boar",
    chapter: 5,
    afterRoom: 25,
    isMini: true,
    name: "Ember Piglet",
    subtitle: "Jump the charge & bonk its back!",
    maxHp: 3,
    pipId: "pip_ember",
    pipName: "Ember Pip",
    pipColor: "#fb923c",
    accent: "#f97316",
    bgTop: "#1c0e06",
    bgBottom: "#381808",
    style: "charge_parry",
    defeatQuip: "Ember Pip crackled happily!",
  },
  {
    id: "boss_boar",
    chapter: 6,
    afterRoom: 30,
    isMini: false,
    name: "Cinder Boar",
    subtitle: "Parry the golden tusk or stomp when stunned!",
    maxHp: 5,
    pipId: "pip_pug",
    pipName: "Pug Pip",
    pipColor: "#fbbf24",
    accent: "#fb923c",
    bgTop: "#1e0c05",
    bgBottom: "#42160a",
    style: "charge_parry",
    defeatQuip: "Out cold! Pug Pip wags its fiery tail!",
  },

  // Ch4 — Sky Belfry / Wind & Bell Maestro
  {
    id: "mini_bell",
    chapter: 7,
    afterRoom: 35,
    isMini: true,
    name: "Chime Sprite",
    subtitle: "Parry the golden bell notes!",
    maxHp: 3,
    pipId: "pip_note",
    pipName: "Note Pip",
    pipColor: "#2dd4bf",
    accent: "#34d399",
    bgTop: "#081c22",
    bgBottom: "#10323a",
    style: "rhythm_parry",
    defeatQuip: "Note Pip rings a happy chime!",
  },
  {
    id: "boss_bell",
    chapter: 8,
    afterRoom: 40,
    isMini: false,
    name: "Gale Dancer",
    subtitle: "Deflect golden bells & stomp between chimes!",
    maxHp: 5,
    pipId: "pip_cloud",
    pipName: "Cloud Pip",
    pipColor: "#67e8f9",
    accent: "#5eead4",
    bgTop: "#071a24",
    bgBottom: "#0f3644",
    style: "rhythm_parry",
    defeatQuip: "Silence in the belfry! Cloud Pip floats beside you!",
  },

  // Ch5 — Shattered Throne / Final Trickster King
  {
    id: "mini_jester",
    chapter: 9,
    afterRoom: 45,
    isMini: true,
    name: "Pawn Jester",
    subtitle: "Bounces fast. Parry or bonk!",
    maxHp: 4,
    pipId: "pip_heart",
    pipName: "Heart Pip",
    pipColor: "#fb7185",
    accent: "#f43f5e",
    bgTop: "#1f0812",
    bgBottom: "#3d0f20",
    style: "finale",
    defeatQuip: "Heart Pip salutes you!",
  },
  {
    id: "boss_king",
    chapter: 10,
    afterRoom: 50,
    isMini: false,
    name: "King of Loops",
    subtitle: "Every trick at once. Free the final mate!",
    maxHp: 6,
    pipId: "pip_crown",
    pipName: "Crown Pip",
    pipColor: "#fde047",
    accent: "#ff4655",
    bgTop: "#1a060e",
    bgBottom: "#3b0a18",
    style: "finale",
    defeatQuip: "All 10 mates reunited! Absolute legend.",
  },
  ...BOSS_DEFS_GROUP1,
  ...BOSS_DEFS_GROUP2,
  ...BOSS_DEFS_GROUP3,
  ...BOSS_DEFS_GROUP4,
  ...BOSS_DEFS_GROUP5,
];

export function getBossAfterRoom(roomId: number): BossDef | null {
  return BOSSES.find((b) => b.afterRoom === roomId) ?? null;
}

export function getBossById(id: string): BossDef | null {
  return BOSSES.find((b) => b.id === id) ?? null;
}

export interface BossProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  /** True if player can PARRY this projectile straight back at the boss! */
  parryable: boolean;
  /** True once deflected by player — now damages boss! */
  reflected: boolean;
  /** "orb" | "wave" | "note" | "rock" */
  kind: "orb" | "wave" | "note" | "rock";
  life: number;
}

export interface BossState {
  def: BossDef;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2;
  /** "intro" | "idle" | "telegraph" | "attack" | "stunned" | "hurt" | "defeated" */
  state: "intro" | "idle" | "telegraph" | "attack" | "stunned" | "hurt" | "defeated";
  stateTimer: number;
  attackPattern: number;
  invulnTimer: number;
  flashTimer: number;
  projectiles: BossProjectile[];
  cageBroken: boolean;
  cageX: number;
  cageY: number;
  pipRescueTimer: number;
  completeReady: boolean;
  animTime: number;
}

export interface PipFollower {
  pipId: string;
  x: number;
  y: number;
  vy: number;
  facing: number;
  bobSeed: number;
}

export const PIP_COLORS: Record<string, { body: string; accent: string; name: string }> = {
  pip_sprout: { body: "#4ade80", accent: "#bbf7d0", name: "Sprout" },
  pip_frog: { body: "#22c55e", accent: "#fde047", name: "Frog" },
  pip_wisp: { body: "#d8b4fe", accent: "#ffffff", name: "Wisp" },
  pip_owl: { body: "#e879f9", accent: "#fef08a", name: "Owl" },
  pip_ember: { body: "#fb923c", accent: "#fef08a", name: "Ember" },
  pip_pug: { body: "#fbbf24", accent: "#78350f", name: "Pug" },
  pip_note: { body: "#2dd4bf", accent: "#f0fdfa", name: "Note" },
  pip_cloud: { body: "#e0f2fe", accent: "#38bdf8", name: "Cloud" },
  pip_heart: { body: "#fb7185", accent: "#ffe4e6", name: "Heart" },
  pip_crown: { body: "#fde047", accent: "#ff4655", name: "Crown" },
  // Expansion mates (Chapters 11-20)
  pip_spark: { body: "#fde047", accent: "#fef9c3", name: "Spark" },
  pip_glitch: { body: "#22d3ee", accent: "#cffafe", name: "Glitch" },
  pip_razor: { body: "#fb7185", accent: "#ffe4e6", name: "Razor" },
  pip_twin: { body: "#a78bfa", accent: "#ede9fe", name: "Twin" },
  pip_void: { body: "#818cf8", accent: "#e0e7ff", name: "Void" },
  pip_isle: { body: "#2dd4bf", accent: "#ccfbf1", name: "Isle" },
  pip_kaizo: { body: "#f97316", accent: "#ffedd5", name: "Kaizo" },
  pip_ceiling: { body: "#facc15", accent: "#fef9c3", name: "Ceiling" },
  pip_gauntlet: { body: "#f43f5e", accent: "#ffe4e6", name: "Gauntlet" },
  pip_again: { body: "#ffb800", accent: "#fff7cc", name: "Again" },
};

/** Build a clean 30×17 (480×270) arena RoomData matching the boss style. */
export function buildBossArenaRoom(boss: BossDef): RoomData {
  const widthTiles = 30;
  const heightTiles = 17;
  const tiles: TileType[][] = Array.from({ length: heightTiles }, () =>
    Array.from({ length: widthTiles }, () => "empty" as TileType)
  );

  // Outer walls & floor
  for (let c = 0; c < widthTiles; c++) {
    tiles[0][c] = "solid";
    tiles[heightTiles - 1][c] = "solid";
    tiles[heightTiles - 2][c] = "solid";
  }
  for (let r = 0; r < heightTiles; r++) {
    tiles[r][0] = "solid";
    tiles[r][widthTiles - 1] = "solid";
  }

  // Distinct platform layouts per boss style (all reachable with single jump/dash/wall-kick!)
  const crystals: DashCrystal[] = [];
  if (boss.style === "reflect" || boss.style === "rhythm_parry") {
    for (let c = 4; c <= 8; c++) tiles[11][c] = "solid";
    for (let c = 21; c <= 25; c++) tiles[11][c] = "solid";
    for (let c = 12; c <= 17; c++) tiles[9][c] = "solid";
  } else if (boss.style === "charge_parry") {
    for (let c = 5; c <= 8; c++) tiles[11][c] = "solid";
    for (let c = 21; c <= 24; c++) tiles[11][c] = "solid";
  } else if (boss.style === "finale") {
    for (let c = 4; c <= 7; c++) tiles[12][c] = "solid";
    for (let c = 22; c <= 25; c++) tiles[12][c] = "solid";
    for (let c = 11; c <= 18; c++) tiles[9][c] = "solid";
  } else if (boss.style === "weave") {
    // Short-hop threading lanes: alternating low ledges + center stepping platform
    for (let c = 5; c <= 9; c++) tiles[12][c] = "solid";
    for (let c = 20; c <= 24; c++) tiles[12][c] = "solid";
    for (let c = 12; c <= 17; c++) tiles[10][c] = "solid";
    for (let c = 4; c <= 7; c++) tiles[6][c] = "solid";
    for (let c = 22; c <= 25; c++) tiles[6][c] = "solid";
  } else if (boss.style === "wall_shaft") {
    // Twin-wall shaft: inner walls left/right with three kick gaps
    for (let r = 2; r <= 12; r++) {
      if (r === 5 || r === 9) continue;
      tiles[r][4] = "solid";
      tiles[r][25] = "solid";
    }
    for (let c = 6; c <= 9; c++) tiles[12][c] = "solid";
    for (let c = 20; c <= 23; c++) tiles[12][c] = "solid";
  } else if (boss.style === "crystal_dash") {
    // Floating island arena + timed crystal chains
    for (let c = 4; c <= 8; c++) tiles[12][c] = "solid";
    for (let c = 21; c <= 25; c++) tiles[12][c] = "solid";
    for (let c = 12; c <= 17; c++) tiles[10][c] = "solid";
    for (const c of [10, 19]) {
      for (const r of [8, 9]) {
        const x = c * TILE_SIZE + 2;
        const y = r * TILE_SIZE + 2;
        crystals.push({ x, y, w: 12, h: 12, active: true, respawnTimer: 0 });
      }
    }
  } else if (boss.style === "ceiling_wave") {
    // Low-ceiling spike wave arena: long low ceiling + side escape ledges
    for (let c = 1; c <= 28; c++) tiles[4][c] = "solid";
    for (let c = 3; c <= 7; c++) tiles[12][c] = "solid";
    for (let c = 22; c <= 26; c++) tiles[12][c] = "solid";
    for (let c = 13; c <= 16; c++) tiles[11][c] = "solid";
  } else if (boss.style === "medley") {
    // Three-beat medley: platforms for weave -> wall shaft -> crystal bridge
    for (let c = 4; c <= 7; c++) tiles[12][c] = "solid";
    for (let c = 22; c <= 25; c++) tiles[12][c] = "solid";
    for (let c = 11; c <= 18; c++) tiles[10][c] = "solid";
    for (const c of [9, 20]) {
      crystals.push({
        x: c * TILE_SIZE + 2,
        y: 9 * TILE_SIZE + 2,
        w: 12,
        h: 12,
        active: true,
        respawnTimer: 0,
      });
    }
  } else {
    // Toad Courtyard - two cozy side ledges + center stepping room
    for (let c = 4; c <= 7; c++) tiles[11][c] = "solid";
    for (let c = 22; c <= 25; c++) tiles[11][c] = "solid";
  }

  return {
    id: boss.afterRoom,
    chapter: boss.chapter,
    indexInChapter: 5,
    kind: "boss",
    allowGhosts: false,
    name: boss.name,
    quip: boss.subtitle,
    parTime: boss.isMini ? 25 : 45,
    widthTiles,
    heightTiles,
    tiles,
    spawn: { x: 4 * TILE_SIZE, y: 13 * TILE_SIZE },
    crystals,
    checkpoints: [],
    portals: [],
    popSpikes: [],
    fakeFloors: [],
    invisibleBlocks: [],
    crumbleTiles: [],
    saws: [],
    crushers: [],
    springs: [],
    toggleSpikes: [],
  };
}

export function createBossState(def: BossDef): BossState {
  const w = def.isMini ? 24 : 36;
  const h = def.isMini ? 22 : 32;
  const floorY = 15 * TILE_SIZE;
  const floats =
    def.style === "reflect" ||
    def.style === "rhythm_parry" ||
    def.style === "wall_shaft" ||
    def.style === "crystal_dash" ||
    def.style === "medley";
  return {
    def,
    x: 21 * TILE_SIZE,
    y: floats ? 9 * TILE_SIZE - h : floorY - h,
    w,
    h,
    vx: 0,
    vy: 0,
    facing: -1,
    hp: def.maxHp,
    maxHp: def.maxHp,
    phase: 1,
    state: "intro",
    stateTimer: 1.0,
    attackPattern: 0,
    invulnTimer: 0,
    flashTimer: 0,
    projectiles: [],
    cageBroken: false,
    cageX: 25.5 * TILE_SIZE,
    cageY: 13 * TILE_SIZE - 4,
    pipRescueTimer: 0,
    completeReady: false,
    animTime: 0,
  };
}

export interface BossUpdateEvents {
  onBossHit?: (hpLeft: number) => void;
  onBossDefeated?: () => void;
  onBossPhaseChange?: (phase: 1 | 2) => void;
  onPipRescued?: () => void;
  onPlayerHurt?: () => void;
  onProjectileParried?: (x: number, y: number) => void;
  onBossRoar?: () => void;
}

/**
 * Pure-ish update step for bosses & projectiles.
 * Supports:
 * - Mario-style stomp on top of boss (always deals 1 dmg when boss isn't invulnerable!)
 * - Nine Sols parry of golden parryable projectiles (reflects at high speed -> deals 1 dmg & stuns!)
 * - Nine Sols parry of boss melee/charge contact (stuns boss briefly & bounces player up!)
 */
export function updateBoss(
  boss: BossState,
  player: {
    x: number;
    y: number;
    w: number;
    h: number;
    vx: number;
    vy: number;
    isDead: boolean;
    hasDash: boolean;
    isDashing: boolean;
    parryTimer: number;
    parryIframes: number;
    parryFlashTimer: number;
    parryCooldown: number;
    parryChain: number;
    parryChainTimer: number;
    freezeTimer: number;
  },
  dt: number,
  events: BossUpdateEvents
): void {
  boss.animTime += dt;
  if (boss.flashTimer > 0) boss.flashTimer = Math.max(0, boss.flashTimer - dt);
  if (boss.invulnTimer > 0) boss.invulnTimer = Math.max(0, boss.invulnTimer - dt);

  const floorY = 15 * TILE_SIZE;
  const minX = TILE_SIZE + 4;
  const maxX = 29 * TILE_SIZE - boss.w - 4;
  const floats =
    boss.def.style === "reflect" ||
    boss.def.style === "rhythm_parry" ||
    boss.def.style === "wall_shaft" ||
    boss.def.style === "crystal_dash" ||
    boss.def.style === "medley";
  const speedScale = boss.phase === 2 ? 1.32 : 1.0;

  // Defeat celebration sequence -> break cage -> rescue cute Pip!
  if (boss.state === "defeated") {
    boss.projectiles = [];
    boss.pipRescueTimer += dt;
    if (!boss.cageBroken && boss.pipRescueTimer >= 0.45) {
      boss.cageBroken = true;
      events.onPipRescued?.();
    }
    if (boss.pipRescueTimer >= 2.0) {
      boss.completeReady = true;
    }
    return;
  }

  // Update projectiles
  for (let i = boss.projectiles.length - 1; i >= 0; i--) {
    const p = boss.projectiles[i];
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === "rock") {
      p.vy += 420 * dt;
    } else if (p.kind === "wave") {
      p.y = floorY - p.r;
    }

    // Reflected projectile hits boss!
    if (p.reflected) {
      if (
        p.x + p.r > boss.x &&
        p.x - p.r < boss.x + boss.w &&
        p.y + p.r > boss.y &&
        p.y - p.r < boss.y + boss.h
      ) {
        boss.projectiles.splice(i, 1);
        damageBoss(boss, player, 1, events, true);
        continue;
      }
    } else if (!player.isDead) {
      // Check hit against player
      const nx = Math.max(player.x, Math.min(p.x, player.x + player.w));
      const ny = Math.max(player.y, Math.min(p.y, player.y + player.h));
      const dx = p.x - nx;
      const dy = p.y - ny;
      if (dx * dx + dy * dy <= p.r * p.r) {
        if (player.parryTimer > 0 && p.parryable) {
          // DEFLECT straight back at the boss!
          const bx = boss.x + boss.w / 2;
          const by = boss.y + boss.h / 2;
          const ang = Math.atan2(by - p.y, bx - p.x);
          const spd = 285;
          p.vx = Math.cos(ang) * spd;
          p.vy = Math.sin(ang) * spd;
          p.reflected = true;
          p.color = "#fde047";
          player.parryTimer = 0;
          player.parryIframes = 0.25;
          player.parryFlashTimer = 0.28;
          player.parryCooldown = 0.12;
          player.hasDash = true;
          player.vy = -210;
          player.freezeTimer = 0.06;
          player.parryChain = Math.min(9, (player.parryChainTimer > 0 ? player.parryChain : 0) + 1);
          player.parryChainTimer = 2.6;
          events.onProjectileParried?.(p.x, p.y);
          continue;
        } else if (player.parryTimer > 0 || player.parryIframes > 0) {
          // Non-parryable shockwave parried into safe hop!
          player.parryTimer = 0;
          player.parryIframes = 0.22;
          player.parryFlashTimer = 0.24;
          player.hasDash = true;
          player.vy = -235;
          player.parryChain = Math.min(9, (player.parryChainTimer > 0 ? player.parryChain : 0) + 1);
          player.parryChainTimer = 2.6;
          events.onProjectileParried?.(p.x, p.y);
          boss.projectiles.splice(i, 1);
          continue;
        } else {
          boss.projectiles.splice(i, 1);
          events.onPlayerHurt?.();
          continue;
        }
      }
    }

    if (p.life > 5.5 || p.x < -30 || p.x > 510 || p.y > 290 || p.y < -30) {
      boss.projectiles.splice(i, 1);
    }
  }

  // Boss AI State Machine
  const pCx = player.x + player.w / 2;
  const bCx = boss.x + boss.w / 2;
  boss.facing = pCx < bCx ? -1 : 1;
  boss.stateTimer -= dt;

  if (boss.state === "intro") {
    if (boss.stateTimer <= 0) {
      boss.state = "idle";
      boss.stateTimer = 0.65;
    }
  } else if (boss.state === "hurt" || boss.state === "stunned") {
    boss.vx *= 0.85;
    if (!floats) {
      boss.vy += 820 * dt;
      boss.y += boss.vy * dt;
      if (boss.y >= floorY - boss.h) {
        boss.y = floorY - boss.h;
        boss.vy = 0;
      }
    }
    if (boss.stateTimer <= 0) {
      boss.state = "idle";
      boss.stateTimer = boss.def.isMini ? 0.8 : 0.6;
    }
  } else if (boss.state === "idle") {
    if (floats) {
      const targetY = 6.2 * TILE_SIZE + Math.sin(boss.animTime * 2.2) * 18;
      const targetX = pCx < 240 ? 22 * TILE_SIZE : 6 * TILE_SIZE;
      boss.x += (targetX - boss.x) * Math.min(1, dt * 1.4 * speedScale);
      boss.y += (targetY - boss.y) * Math.min(1, dt * 2.0);
    } else {
      boss.vx = 0;
      boss.vy += 820 * dt;
      boss.y += boss.vy * dt;
      if (boss.y >= floorY - boss.h) {
        boss.y = floorY - boss.h;
        boss.vy = 0;
      }
    }

    if (boss.stateTimer <= 0) {
      boss.state = "telegraph";
      boss.stateTimer = boss.phase === 2 ? 0.48 : 0.62;
      boss.attackPattern = (boss.attackPattern + 1) % 3;
      if (boss.attackPattern === 0) events.onBossRoar?.();
    }
  } else if (boss.state === "telegraph") {
    if (boss.stateTimer <= 0) {
      boss.state = "attack";
      launchBossAttack(boss, player, speedScale);
    }
  } else if (boss.state === "attack") {
    if (!floats) {
      boss.x += boss.vx * dt;
      boss.vy += 760 * dt;
      boss.y += boss.vy * dt;
      if (boss.y >= floorY - boss.h) {
        const landedHard = boss.vy > 180;
        boss.y = floorY - boss.h;
        boss.vy = 0;
        if (landedHard && (boss.def.style === "stomp_parry" || boss.def.style === "finale")) {
          // Spawn floor shockwaves on slam!
          spawnWavePair(boss, speedScale);
          boss.vx = 0;
        }
      }
    } else {
      boss.x += boss.vx * dt;
      boss.y = 6.2 * TILE_SIZE + Math.sin(boss.animTime * 3.5) * 16;
    }

    if (boss.x < minX) {
      boss.x = minX;
      boss.vx = Math.abs(boss.vx) * 0.6;
    } else if (boss.x > maxX) {
      boss.x = maxX;
      boss.vx = -Math.abs(boss.vx) * 0.6;
    }

    if (boss.stateTimer <= 0) {
      boss.vx = 0;
      boss.state = boss.def.style === "charge_parry" && boss.attackPattern === 0 ? "stunned" : "idle";
      boss.stateTimer = boss.state === "stunned" ? 1.1 : boss.phase === 2 ? 0.55 : 0.85;
    }
  }

  // Player vs Boss body collision (Stomp OR Parry OR Hurt)
  if (!player.isDead) {
    const overlap =
      player.x < boss.x + boss.w - 2 &&
      player.x + player.w > boss.x + 2 &&
      player.y < boss.y + boss.h - 2 &&
      player.y + player.h > boss.y + 2;

    if (overlap) {
      const playerBottom = player.y + player.h;
      const isStomp = player.vy > 10 && playerBottom <= boss.y + boss.h * 0.55;
      if (isStomp && boss.invulnTimer <= 0) {
        player.vy = -275;
        player.hasDash = true;
        player.isDashing = false;
        player.parryIframes = 0.25;
        damageBoss(boss, player, 1, events, false);
      } else if (player.parryTimer > 0) {
        // Parry contact -> bounce & stun boss!
        player.parryTimer = 0;
        player.parryIframes = 0.28;
        player.parryFlashTimer = 0.28;
        player.hasDash = true;
        player.vy = -255;
        player.freezeTimer = 0.07;
        player.parryChain = Math.min(9, (player.parryChainTimer > 0 ? player.parryChain : 0) + 1);
        player.parryChainTimer = 2.6;
        boss.state = "stunned";
        boss.stateTimer = 1.4;
        boss.vx = -boss.facing * 60;
        boss.flashTimer = 0.2;
        events.onProjectileParried?.(player.x + player.w / 2, player.y + player.h / 2);
      } else if (player.parryIframes <= 0 && boss.state !== "stunned") {
        events.onPlayerHurt?.();
      }
    }
  }
}

function spawnWavePair(boss: BossState, speedScale: number): void {
  const floorY = 15 * TILE_SIZE;
  const spd = (boss.def.isMini ? 125 : 155) * speedScale;
  const cx = boss.x + boss.w / 2;
  boss.projectiles.push(
    { x: cx - 8, y: floorY - 6, vx: -spd, vy: 0, r: 6, color: boss.def.accent, parryable: false, reflected: false, kind: "wave", life: 0 },
    { x: cx + 8, y: floorY - 6, vx: spd, vy: 0, r: 6, color: boss.def.accent, parryable: false, reflected: false, kind: "wave", life: 0 }
  );
}

function launchBossAttack(
  boss: BossState,
  player: { x: number; y: number; w: number; h: number },
  speedScale: number
): void {
  const bCx = boss.x + boss.w / 2;
  const bCy = boss.y + boss.h / 2;
  const pCx = player.x + player.w / 2;
  const pCy = player.y + player.h / 2;
  const ang = Math.atan2(pCy - bCy, pCx - bCx);
  const style = boss.def.style;
  const usePattern = style === "finale" ? boss.attackPattern : boss.attackPattern;

  if (style === "stomp_parry" || (style === "finale" && usePattern === 0)) {
    if (boss.attackPattern % 2 === 0) {
      // High hop toward player + shockwave on landing!
      boss.vy = -310;
      boss.vx = Math.sign(pCx - bCx || -1) * (boss.def.isMini ? 95 : 120) * speedScale;
      boss.stateTimer = 1.25;
    } else {
      // Spit parryable golden/green orb + non-parry side orb in Phase 2
      const spd = 135 * speedScale;
      boss.projectiles.push({
        x: bCx, y: bCy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        r: 7, color: "#fde047", parryable: true, reflected: false, kind: "orb", life: 0,
      });
      boss.stateTimer = 0.9;
    }
  } else if (style === "reflect" || (style === "finale" && usePattern === 1)) {
    const count = boss.phase === 2 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const spread = (i - (count - 1) / 2) * 0.28;
      const spd = 135 * speedScale;
      const isGold = i === Math.floor(count / 2);
      boss.projectiles.push({
        x: bCx, y: bCy,
        vx: Math.cos(ang + spread) * spd,
        vy: Math.sin(ang + spread) * spd,
        r: isGold ? 7 : 5,
        color: isGold ? "#fde047" : "#c084fc",
        parryable: isGold,
        reflected: false,
        kind: "orb",
        life: 0,
      });
    }
    boss.stateTimer = 1.1;
  } else if (style === "charge_parry" || (style === "finale" && usePattern === 2)) {
    // Fast ground charge! (Followed by stun window so player can bonk!)
    boss.vx = Math.sign(pCx - bCx || -1) * (boss.def.isMini ? 165 : 210) * speedScale;
    boss.stateTimer = 1.05;
    if (boss.phase === 2) {
      // Drop ceiling forge rocks!
      for (let i = 0; i < 2; i++) {
        boss.projectiles.push({
          x: 60 + Math.random() * 360,
          y: 26,
          vx: 0,
          vy: 15,
          r: 6,
          color: "#fb923c",
          parryable: false,
          reflected: false,
          kind: "rock",
          life: 0,
        });
      }
    }
  } else if (style === "weave") {
    spawnWeaveAttack(boss, speedScale);
    boss.stateTimer = boss.phase === 2 ? 0.8 : 1.0;
  } else if (style === "wall_shaft") {
    spawnWallShaftAttack(boss, speedScale);
    boss.stateTimer = boss.phase === 2 ? 0.86 : 1.02;
  } else if (style === "crystal_dash") {
    spawnCrystalDashAttack(boss, speedScale);
    boss.stateTimer = boss.phase === 2 ? 0.88 : 1.05;
  } else if (style === "ceiling_wave") {
    spawnCeilingWaveAttack(boss, speedScale);
    boss.stateTimer = boss.phase === 2 ? 0.84 : 1.02;
  } else if (style === "medley") {
    const beat = boss.attackPattern % 3;
    if (beat === 0) spawnWeaveAttack(boss, speedScale);
    else if (beat === 1) spawnWallShaftAttack(boss, speedScale);
    else spawnCrystalDashAttack(boss, speedScale);
    // Phase 2 compresses the medley cadence
    boss.stateTimer = boss.phase === 2 ? 0.72 : 0.98;
  } else {
    // Rhythm / Bell Maestro - musical ring volley (golden notes parry back!)
    const notes = boss.phase === 2 ? 3 : 2;
    for (let i = 0; i < notes; i++) {
      const spread = (i - (notes - 1) / 2) * 0.34;
      const spd = 140 * speedScale;
      boss.projectiles.push({
        x: bCx, y: bCy,
        vx: Math.cos(ang + spread) * spd,
        vy: Math.sin(ang + spread) * spd,
        r: 7,
        color: i === 0 ? "#fde047" : "#5eead4",
        parryable: i === 0 || boss.phase === 2,
        reflected: false,
        kind: "note",
        life: 0,
      });
    }
    boss.stateTimer = 1.05;
  }
}

function pushOrb(
  boss: BossState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  r: number,
  color: string,
  parryable: boolean,
  kind: BossProjectile["kind"] = "orb"
): void {
  boss.projectiles.push({ x, y, vx, vy, r, color, parryable, reflected: false, kind, life: 0 });
}

/** Main Boss 60: alternating floor/ceiling spike bands + parryable lane tap (Phase 2 adds a mid-air crystal orb). */
function spawnWeaveAttack(boss: BossState, speedScale: number): void {
  const floorY = 15 * TILE_SIZE;
  const fromCeiling = boss.attackPattern % 2 === 0;
  const lanes = boss.phase === 2 ? [5, 8, 11] : [5, 10];
  const spd = (boss.phase === 2 ? 115 : 92) * speedScale;
  for (let i = 0; i < lanes.length; i++) {
    const y = lanes[i] * TILE_SIZE;
    const golden = i === 0;
    pushOrb(
      boss,
      fromCeiling ? 40 + i * 20 : 440 - i * 20,
      y,
      fromCeiling ? spd : -spd,
      0,
      golden ? 7 : 6,
      golden ? "#fde047" : "#38bdf8",
      golden,
      "orb"
    );
  }
  // Phase 2: one mid-air crystal tap orb to re-arm dash in the safe lane
  if (boss.phase === 2) {
    pushOrb(boss, 240, floorY - 52, 0, 108, 6, "#22d3ee", true, "orb");
  }
}

/** Main Boss 70: twin-wall sweeping spike strips (Phase 2 staggered double-wall swaps). */
function spawnWallShaftAttack(boss: BossState, speedScale: number): void {
  const spd = (boss.phase === 2 ? 150 : 118) * speedScale;
  const rows = boss.phase === 2 ? [7, 10] : [8];
  for (let i = 0; i < rows.length; i++) {
    const y = rows[i] * TILE_SIZE;
    const swap = (boss.attackPattern + i) % 2 === 0;
    pushOrb(boss, swap ? 36 : 444, y, swap ? spd : -spd, 0, 6, "#a78bfa", i === 0, "orb");
    if (boss.phase === 2) {
      const delayY = y + 16;
      pushOrb(boss, swap ? 444 : 36, delayY, swap ? -spd * 0.82 : spd * 0.82, 0, 5, "#fb7185", true, "orb");
    }
  }
}

/** Main Boss 80: floating island pulse/color orb volley + diagonal dash gates in Phase 2. */
function spawnCrystalDashAttack(boss: BossState, speedScale: number): void {
  const bCx = boss.x + boss.w / 2;
  const bCy = boss.y + boss.h / 2;
  const spd = (boss.phase === 2 ? 138 : 112) * speedScale;
  const colors = ["#2dd4bf", "#fde047", "#6366f1"];
  const count = boss.phase === 2 ? 4 : 3;
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + boss.animTime * 0.3;
    const golden = i === 1;
    pushOrb(
      boss,
      bCx,
      bCy,
      Math.cos(ang) * spd,
      Math.sin(ang) * spd,
      golden ? 7 : 5,
      golden ? "#fde047" : colors[i % colors.length],
      golden,
      "orb"
    );
  }
  if (boss.phase === 2) {
    // Diagonal dash-through spike gates from upper corners
    for (const sx of [52, 428]) {
      const dirX = sx < 240 ? 1 : -1;
      pushOrb(boss, sx, 56, dirX * 126 * speedScale, 112 * speedScale, 5, "#2dd4bf", true, "orb");
    }
  }
}

/** Main Boss 90: low-ceiling spike waves with top-edge telegraph (Phase 2 wall-to-dash reversals). */
function spawnCeilingWaveAttack(boss: BossState, speedScale: number): void {
  const floorY = 15 * TILE_SIZE;
  const count = boss.phase === 2 ? 4 : 3;
  for (let i = 0; i < count; i++) {
    const x = 70 + i * (340 / Math.max(1, count - 1));
    const golden = i === Math.floor(count / 2);
    pushOrb(
      boss,
      x,
      4 * TILE_SIZE + 6,
      0,
      (boss.phase === 2 ? 150 : 122) * speedScale,
      golden ? 7 : 6,
      golden ? "#fde047" : "#facc15",
      golden,
      "orb"
    );
  }
  if (boss.phase === 2) {
    // Back-to-back wall-to-dash reversals: side wave + center ground hop wave
    pushOrb(boss, 20, floorY - 72, 142 * speedScale, 0, 6, "#fb7185", false, "orb");
    pushOrb(boss, 460, floorY - 72, -142 * speedScale, 0, 6, "#fb7185", false, "orb");
  }
}

function damageBoss(
  boss: BossState,
  player: { freezeTimer: number },
  amount: number,
  events: BossUpdateEvents,
  wasReflect: boolean
): void {
  if (boss.invulnTimer > 0 || boss.state === "defeated") return;
  boss.hp = Math.max(0, boss.hp - amount);
  boss.flashTimer = 0.25;
  boss.invulnTimer = 0.55;
  player.freezeTimer = wasReflect ? 0.09 : 0.06;

  if (boss.hp <= 0) {
    boss.state = "defeated";
    boss.pipRescueTimer = 0;
    events.onBossDefeated?.();
    return;
  }

  if (boss.phase === 1 && boss.hp <= Math.ceil(boss.maxHp / 2)) {
    boss.phase = 2;
    events.onBossPhaseChange?.(2);
    events.onBossRoar?.();
  }
  boss.state = "hurt";
  boss.stateTimer = wasReflect ? 0.75 : 0.45;
  boss.vx = -boss.facing * 50;
  events.onBossHit?.(boss.hp);
}

/** Update cute bouncing rescued Pip followers trailing behind the player! */
export function updatePipFollowers(
  followers: PipFollower[],
  rescuedIds: string[],
  playerX: number,
  playerY: number,
  playerFacing: number,
  dt: number,
  time: number
): void {
  // Ensure list matches rescuedIds (up to 10 cute buddies!)
  while (followers.length < rescuedIds.length) {
    const idx = followers.length;
    followers.push({
      pipId: rescuedIds[idx],
      x: playerX - playerFacing * (12 + idx * 11),
      y: playerY + 4,
      vy: 0,
      facing: playerFacing,
      bobSeed: idx * 1.15,
    });
  }
  if (followers.length > rescuedIds.length) {
    followers.length = rescuedIds.length;
  }

  for (let i = 0; i < followers.length; i++) {
    const f = followers[i];
    const leaderX = i === 0 ? playerX : followers[i - 1].x;
    const leaderY = i === 0 ? playerY + 3 : followers[i - 1].y;
    const gap = i === 0 ? 15 : 11;
    const targetX = leaderX - playerFacing * gap;
    const dx = targetX - f.x;
    f.x += dx * Math.min(1, dt * 8.5);
    f.y += (leaderY - f.y + Math.sin(time * 7 + f.bobSeed) * 1.4) * Math.min(1, dt * 7.5);
    if (Math.abs(dx) > 0.4) f.facing = dx > 0 ? 1 : -1;
  }
}
