import { Input } from "./Input.ts";
import { Sound } from "./Audio.ts";
import { Particles } from "./Particles.ts";
import { Rect, RoomData, Vector2D } from "./Types.ts";
import { TILE_SIZE } from "./levelHelper.ts";

export interface PlayerState {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: number; // -1 or 1

  // Ground & Coyote
  isGrounded: boolean;
  coyoteTimer: number;

  // Wall Mechanics
  isOnWall: boolean;
  wallDir: number; // -1 (left wall) or 1 (right wall)
  wallJumpLockTimer: number;

  // Air Dash Mechanics
  hasDash: boolean;
  isDashing: boolean;
  dashTimer: number;
  dashDir: Vector2D;

  // Trap Parry / Deflect (Nine Sols feel!)
  parryTimer: number;
  parryCooldown: number;
  parryIframes: number;
  parryFlashTimer: number;
  parryChain: number;
  parryChainTimer: number;

  // Hit-Stop / Freeze-frame
  freezeTimer: number;

  // Death / Respawn flow state
  isDead: boolean;
  respawnTimer: number;
  checkpointSpawn: Vector2D;

  // Stats
  deaths: number;
  roomDeaths: number;
  loopCount: number;
}

export interface TrapCallbacks {
  onDeath?: (x: number, y: number, cause: string) => void;
  onRespawn?: () => void;
  onCheckpoint?: (x: number, y: number) => void;
  onFakePortal?: (flee: boolean) => void;
  onParry?: (x: number, y: number, cause: string, chain: number) => void;
  onSpring?: () => void;
  onCrusherSlam?: () => void;
  onDash?: () => void;
}

export class PhysicsEngine {
  // Nine Sols / Satori-inspired Kinetic Constants (keeps exact jump peak for all 100 levels!)
  public static readonly RUN_SPEED = 140.0;
  public static readonly GRAVITY = 850.0;
  public static readonly APEX_THRESHOLD = 42.0;
  public static readonly APEX_GRAVITY_MULT = 0.5;
  public static readonly FAST_FALL_GRAVITY = 1650.0;
  public static readonly JUMP_FORCE = -275.0;
  public static readonly JUMP_CUT_MULT = 0.5;
  public static readonly WALL_SLIDE_SPEED = 55.0;
  public static readonly WALL_JUMP_FORCE_X = 175.0;
  public static readonly WALL_JUMP_FORCE_Y = -250.0;
  public static readonly DASH_SPEED = 320.0;
  public static readonly DASH_DURATION = 0.14;
  public static readonly PARRY_WINDOW = 0.18;
  public static readonly PARRY_COOLDOWN = 0.42;
  public static readonly PARRY_BOUNCE_Y = -265.0;
  public static readonly COYOTE_TIME = 0.10; // 100ms
  public static readonly RESPAWN_DELAY = 0.11; // 110ms instant flow state!

  public screenShake = 0;
  public shakeEnabled = true;
  public trailColor = "#00f0ff";

  private addShake(amount: number): void {
    if (!this.shakeEnabled) return;
    this.screenShake = Math.max(this.screenShake, amount);
  }

  public update(
    player: PlayerState,
    room: RoomData,
    dt: number,
    roomTime: number,
    cbs?: TrapCallbacks
  ): void {
    // Decay screen shake even while dead
    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - dt * 28);
    }

    // Always animate dynamic world elements smoothly
    this.updateSaws(room, dt);
    this.updateToggleSpikes(room, roomTime);
    this.updateSprings(room, dt);
    this.updateInvisibleBounce(room, dt);
    this.updateFakeFloors(room, dt);

    // 1. Freeze-Frame / Hit-Stop
    if (player.freezeTimer > 0) {
      player.freezeTimer = Math.max(0, player.freezeTimer - dt);
      return;
    }

    // 2. Respawn Timer if Dead
    if (player.isDead) {
      player.respawnTimer -= dt;
      if (player.respawnTimer <= 0) {
        this.respawn(player, room, cbs);
      }
      return;
    }

    // Manual instant restart key ('R')
    if (Input.restartJustPressed) {
      this.killPlayer(player, room, "restart", cbs);
      return;
    }

    // Update player timers
    if (player.coyoteTimer > 0) player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    if (player.wallJumpLockTimer > 0) player.wallJumpLockTimer = Math.max(0, player.wallJumpLockTimer - dt);
    if (player.parryTimer > 0) player.parryTimer = Math.max(0, player.parryTimer - dt);
    if (player.parryCooldown > 0) player.parryCooldown = Math.max(0, player.parryCooldown - dt);
    if (player.parryIframes > 0) player.parryIframes = Math.max(0, player.parryIframes - dt);
    if (player.parryFlashTimer > 0) player.parryFlashTimer = Math.max(0, player.parryFlashTimer - dt);
    if (player.parryChainTimer > 0) {
      player.parryChainTimer = Math.max(0, player.parryChainTimer - dt);
      if (player.parryChainTimer === 0) player.parryChain = 0;
    }

    // Trigger Trap Parry / Deflect stance
    if (Input.parryJustPressed && player.parryCooldown <= 0) {
      player.parryTimer = PhysicsEngine.PARRY_WINDOW;
      player.parryCooldown = PhysicsEngine.PARRY_COOLDOWN;
      Input.consumeParryBuffer();
    }

    // Update dash crystals
    for (const c of room.crystals) {
      if (!c.active) {
        c.respawnTimer -= dt;
        if (c.respawnTimer <= 0) {
          c.active = true;
          Particles.emitCrystalBurst(c.x + 6, c.y + 6);
        }
      }
    }

    // Update crumble tiles & crushers & pop spikes
    this.updateCrumbleTiles(room, dt);
    this.updateCrushers(room, player, dt, cbs);
    this.updatePopSpikes(room, player, dt);

    // 3. Process Air Dash
    if (player.isDashing) {
      player.dashTimer -= dt;
      player.vx = player.dashDir.x * PhysicsEngine.DASH_SPEED;
      player.vy = player.dashDir.y * PhysicsEngine.DASH_SPEED;
      Particles.emitGhost(player.x, player.y, player.w, player.h, this.trailColor, player.facing);

      if (player.dashTimer <= 0) {
        player.isDashing = false;
        player.vx *= 0.4;
        player.vy *= 0.4;
      }
    } else {
      if (Input.dashJustPressed && player.hasDash) {
        this.triggerDash(player, cbs);
      } else {
        // Horizontal zero-inertia movement
        if (player.wallJumpLockTimer <= 0) {
          const move = Input.moveX;
          player.vx = move * PhysicsEngine.RUN_SPEED;
          if (move !== 0) player.facing = move;
        }

        // Jump
        if (Input.jumpJustPressed) {
          if (player.isGrounded || player.coyoteTimer > 0) {
            player.vy = PhysicsEngine.JUMP_FORCE;
            player.isGrounded = false;
            player.coyoteTimer = 0;
            Input.consumeJumpBuffer();
            Sound.playJump();
            Particles.emitDust(player.x + player.w / 2, player.y + player.h);
          } else if (player.isOnWall) {
            player.vx = -player.wallDir * PhysicsEngine.WALL_JUMP_FORCE_X;
            player.vy = PhysicsEngine.WALL_JUMP_FORCE_Y;
            player.facing = -player.wallDir;
            player.wallJumpLockTimer = 0.12;
            player.isOnWall = false;
            Input.consumeJumpBuffer();
            Sound.playWallKick();
            Particles.emitWallSparks(
              player.x + (player.wallDir > 0 ? player.w : 0),
              player.y + 4,
              player.wallDir
            );
          }
        }

        // Nine Sols / Satori air feel: apex hang-time + crisp jump-cut + fast-fall
        if (player.vy < -90 && !Input.jumpHeld) {
          player.vy *= Math.pow(PhysicsEngine.JUMP_CUT_MULT, dt * 14);
        }
        let currentGravity = PhysicsEngine.GRAVITY;
        if (!player.isGrounded && Math.abs(player.vy) < PhysicsEngine.APEX_THRESHOLD) {
          currentGravity = PhysicsEngine.GRAVITY * PhysicsEngine.APEX_GRAVITY_MULT;
        } else if (player.vy < 0 && !Input.jumpHeld) {
          currentGravity = PhysicsEngine.FAST_FALL_GRAVITY;
        } else if (player.vy > 0 && Input.moveY > 0) {
          currentGravity = PhysicsEngine.FAST_FALL_GRAVITY;
        }

        // Wall slide friction
        if (player.isOnWall && player.vy > PhysicsEngine.WALL_SLIDE_SPEED) {
          player.vy = PhysicsEngine.WALL_SLIDE_SPEED;
          Particles.emitWallSparks(
            player.x + (player.wallDir > 0 ? player.w : 0),
            player.y + 8,
            player.wallDir
          );
        } else {
          player.vy += currentGravity * dt;
        }
      }
    }

    if (player.vy > 380) player.vy = 380;

    // 4. Integrate Movement & Collisions (tiles + dynamic solids)
    this.moveX(player, room, player.vx * dt);
    this.moveY(player, room, player.vy * dt);

    // 5. Hazards, Traps, Crystals, Checkpoints
    this.checkCollisionsAndHazards(player, room, cbs);
  }

  private triggerDash(player: PlayerState, cbs?: TrapCallbacks): void {
    player.hasDash = false;
    player.isDashing = true;
    player.dashTimer = PhysicsEngine.DASH_DURATION;
    player.freezeTimer = 0.04;
    this.addShake(5.0);

    const swipeDir = Input.consumeSwipeDashDir();
    let dirX = swipeDir ? swipeDir.x : Input.moveX;
    let dirY = swipeDir ? swipeDir.y : Input.moveY;
    if (dirX === 0 && dirY === 0) {
      dirX = player.facing;
      dirY = 0;
    }

    const len = Math.hypot(dirX, dirY);
    player.dashDir = { x: dirX / len, y: dirY / len };
    if (Math.abs(player.dashDir.x) > 0.1) player.facing = player.dashDir.x > 0 ? 1 : -1;
    Sound.playDash();
    cbs?.onDash?.();
  }

  private getSolidRects(room: RoomData, includeHiddenInvisible = false): Rect[] {
    const solids: Rect[] = [];
    for (const b of room.crumbleTiles) {
      if (b.state !== "broken") solids.push({ x: b.x, y: b.y, w: b.w, h: b.h });
    }
    for (const b of room.invisibleBlocks) {
      if (b.revealed || includeHiddenInvisible) {
        solids.push({ x: b.x, y: b.y, w: b.w, h: b.h });
      }
    }
    for (const c of room.crushers) {
      solids.push({ x: c.x, y: c.y, w: c.w, h: c.h });
    }
    return solids;
  }

  private moveX(player: PlayerState, room: RoomData, amount: number): void {
    player.x += amount;
    player.isOnWall = false;
    player.wallDir = 0;

    // 1. Tilemap solids
    const bounds = this.getTileBounds(player, room);
    for (let r = bounds.minY; r <= bounds.maxY; r++) {
      for (let c = bounds.minX; c <= bounds.maxX; c++) {
        if (room.tiles[r]?.[c] === "solid") {
          if (amount > 0) {
            player.x = c * TILE_SIZE - player.w;
            player.isOnWall = true;
            player.wallDir = 1;
          } else if (amount < 0) {
            player.x = (c + 1) * TILE_SIZE;
            player.isOnWall = true;
            player.wallDir = -1;
          }
          player.vx = 0;
          return;
        }
      }
    }

    // 2. Dynamic solid rects (crumble, revealed invisible blocks, crushers)
    const pRect: Rect = { x: player.x, y: player.y, w: player.w, h: player.h };
    const solids = this.getSolidRects(room, false);
    for (const s of solids) {
      if (this.rectsIntersect(pRect, s)) {
        if (amount > 0) {
          player.x = s.x - player.w;
          player.isOnWall = true;
          player.wallDir = 1;
        } else if (amount < 0) {
          player.x = s.x + s.w;
          player.isOnWall = true;
          player.wallDir = -1;
        }
        player.vx = 0;
        return;
      }
    }
  }

  private moveY(player: PlayerState, room: RoomData, amount: number): void {
    const wasGrounded = player.isGrounded;
    const prevY = player.y;
    player.y += amount;
    player.isGrounded = false;

    // Hidden trap block bonk check when rising from below!
    if (amount < 0) {
      const pRect: Rect = { x: player.x, y: player.y, w: player.w, h: player.h };
      for (const b of room.invisibleBlocks) {
        if (!b.revealed && this.rectsIntersect(pRect, b) && prevY >= b.y + b.h - 4) {
          b.revealed = true;
          b.bumpY = -4;
          player.y = b.y + b.h;
          player.vy = 18;
          player.isDashing = false;
          this.addShake(4.0);
          Sound.playBlockBonk();
          Particles.emitCrystalBurst(b.x + b.w / 2, b.y + b.h);
          return;
        }
      }
    }

    // 1. Tilemap solids
    const bounds = this.getTileBounds(player, room);
    for (let r = bounds.minY; r <= bounds.maxY; r++) {
      for (let c = bounds.minX; c <= bounds.maxX; c++) {
        if (room.tiles[r]?.[c] === "solid") {
          if (amount > 0) {
            player.y = r * TILE_SIZE - player.h;
            player.vy = 0;
            player.isGrounded = true;
            player.hasDash = true;
            player.parryChain = 0;
            player.parryChainTimer = 0;
            if (!wasGrounded) {
              Particles.emitDust(player.x + player.w / 2, player.y + player.h);
            }
          } else if (amount < 0) {
            player.y = (r + 1) * TILE_SIZE;
            player.vy = 0;
          }
          return;
        }
      }
    }

    // 2. Dynamic solid rects (crumble, revealed invisible blocks, crushers)
    const pRect: Rect = { x: player.x, y: player.y, w: player.w, h: player.h };
    const solids = this.getSolidRects(room, false);
    for (const s of solids) {
      if (this.rectsIntersect(pRect, s)) {
        if (amount > 0) {
          player.y = s.y - player.h;
          player.vy = 0;
          player.isGrounded = true;
          player.hasDash = true;
          player.parryChain = 0;
          player.parryChainTimer = 0;
          if (!wasGrounded) {
            Particles.emitDust(player.x + player.w / 2, player.y + player.h);
          }
          // Trigger crumble tile if player landed on it!
          for (const cb of room.crumbleTiles) {
            if (cb.state === "idle" && cb.x === s.x && cb.y === s.y) {
              cb.state = "shaking";
              cb.timer = cb.breakDelay;
              Sound.playCrumble();
            }
          }
        } else if (amount < 0) {
          player.y = s.y + s.h;
          player.vy = 0;
        }
        return;
      }
    }

    if (wasGrounded && !player.isGrounded && player.vy >= 0) {
      player.coyoteTimer = PhysicsEngine.COYOTE_TIME;
    }
  }

  private updateSaws(room: RoomData, dt: number): void {
    for (const s of room.saws) {
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.5 && s.speed > 0) {
        const cycle = (s.t ?? s.phase) + (s.speed / (dist * 2)) * dt;
        s.t = cycle;
        const frac = cycle % 1;
        const u = frac < 0.5 ? frac * 2 : 2 - frac * 2;
        s.x = s.x1 + dx * u;
        s.y = s.y1 + dy * u;
      }
      s.angle = (s.angle ?? 0) + dt * 9.5;
    }
  }

  private updateToggleSpikes(room: RoomData, roomTime: number): void {
    for (const ts of room.toggleSpikes) {
      const period = Math.max(0.6, ts.period || 2.4);
      const duty = ts.duty ?? 0.5;
      const frac = ((roomTime / period) + ts.offset) % 1;
      const norm = frac < 0 ? frac + 1 : frac;
      ts.active = norm < duty;
      if (!ts.active) {
        const timeUntilActive = (1 - norm) * period;
        ts.telegraph = timeUntilActive < 0.42 ? 1 - timeUntilActive / 0.42 : 0;
      } else {
        ts.telegraph = 1;
      }
    }
  }

  private updateSprings(room: RoomData, dt: number): void {
    for (const sp of room.springs) {
      if ((sp.animTimer ?? 0) > 0) {
        sp.animTimer = Math.max(0, (sp.animTimer ?? 0) - dt);
      }
    }
  }

  private updateInvisibleBounce(room: RoomData, dt: number): void {
    for (const b of room.invisibleBlocks) {
      if (b.bumpY && Math.abs(b.bumpY) > 0.05) {
        b.bumpY *= Math.exp(-16 * dt);
      } else {
        b.bumpY = 0;
      }
    }
  }

  private updateFakeFloors(room: RoomData, dt: number): void {
    for (const f of room.fakeFloors) {
      if (f.revealed) {
        f.alpha = Math.max(0, (f.alpha ?? 1) - dt * 3.8);
      } else {
        f.alpha = 1;
      }
    }
  }

  private updateCrumbleTiles(room: RoomData, dt: number): void {
    for (const b of room.crumbleTiles) {
      if (b.state === "shaking") {
        b.timer -= dt;
        if (b.timer <= 0) {
          b.state = "broken";
          b.timer = b.respawnDelay;
          Particles.emitDust(b.x + b.w / 2, b.y + b.h / 2);
        }
      } else if (b.state === "broken") {
        b.timer -= dt;
        if (b.timer <= 0) {
          b.state = "idle";
          b.timer = 0;
        }
      }
    }
  }

  private tryParryHit(
    player: PlayerState,
    cause: string,
    cbs?: TrapCallbacks
  ): boolean {
    if (player.parryIframes > 0) return true;
    if (player.parryTimer <= 0) return false;

    player.parryChain = Math.min(9, (player.parryChainTimer > 0 ? player.parryChain : 0) + 1);
    player.parryChainTimer = 2.6;
    const chainBonus = Math.min(3, player.parryChain - 1);

    player.parryTimer = 0;
    player.parryCooldown = 0.12;
    player.parryIframes = 0.24;
    player.parryFlashTimer = 0.28;
    player.freezeTimer = 0.08 + chainBonus * 0.01;
    player.isDashing = false;
    player.hasDash = true;
    player.isGrounded = false;
    player.vy = PhysicsEngine.PARRY_BOUNCE_Y - chainBonus * 18;
    if (chainBonus > 0 && Input.moveX !== 0) {
      player.vx = Input.moveX * (PhysicsEngine.RUN_SPEED + chainBonus * 14);
      player.facing = Input.moveX;
    }
    this.addShake(8.0 + chainBonus * 1.6);
    Sound.playParry(player.parryChain);
    Particles.emitCrystalBurst(player.x + player.w / 2, player.y + player.h / 2);
    cbs?.onParry?.(player.x + player.w / 2, player.y + player.h / 2, cause, player.parryChain);
    return true;
  }

  private updateCrushers(
    room: RoomData,
    player: PlayerState,
    dt: number,
    cbs?: TrapCallbacks
  ): void {
    const pRect: Rect = { x: player.x, y: player.y, w: player.w, h: player.h };
    for (const c of room.crushers) {
      if (c.state === "idle") {
        if (this.rectsIntersect(pRect, c.trigger)) {
          c.state = "telegraph";
          c.timer = 0.18;
        }
      } else if (c.state === "telegraph") {
        c.timer -= dt;
        if (c.timer <= 0) {
          c.state = "slam";
        }
      } else if (c.state === "slam") {
        const speed = c.slamSpeed ?? 340;
        c.y += speed * dt;
        if (c.y >= c.endY) {
          c.y = c.endY;
          c.state = "wait";
          c.timer = 0.55;
          this.addShake(7.0);
          Sound.playCrusherSlam();
          Particles.emitDust(c.x + c.w / 2, c.y + c.h);
          cbs?.onCrusherSlam?.();
        }
      } else if (c.state === "wait") {
        c.timer -= dt;
        if (c.timer <= 0) c.state = "rise";
      } else if (c.state === "rise") {
        const speed = c.riseSpeed ?? 65;
        c.y -= speed * dt;
        if (c.y <= c.startY) {
          c.y = c.startY;
          c.state = "idle";
        }
      }
    }
  }

  private updatePopSpikes(room: RoomData, player: PlayerState, dt: number): void {
    const pRect: Rect = { x: player.x, y: player.y, w: player.w, h: player.h };
    for (const s of room.popSpikes) {
      if (!s.triggered && this.rectsIntersect(pRect, s.trigger)) {
        s.triggered = true;
        s.delayTimer = s.delay ?? 0.04;
      }
      if (s.triggered) {
        if ((s.delayTimer ?? 0) > 0) {
          s.delayTimer = (s.delayTimer ?? 0) - dt;
          if ((s.delayTimer ?? 0) <= 0) {
            Sound.playTrapSnap();
          }
        } else if (s.progress < 1) {
          s.progress = Math.min(1, s.progress + dt * 10);
          if (s.progress >= 1) s.upTimer = s.stayUp;
        } else if (s.stayUp !== undefined && s.upTimer !== undefined) {
          s.upTimer -= dt;
          if (s.upTimer <= 0) {
            s.progress = 0;
            s.triggered = false;
          }
        }
      }
    }
  }

  private checkCollisionsAndHazards(
    player: PlayerState,
    room: RoomData,
    cbs?: TrapCallbacks
  ): void {
    const playerRect: Rect = { x: player.x, y: player.y, w: player.w, h: player.h };

    // A. Static tile spikes (generous inner hitbox)
    const bounds = this.getTileBounds(player, room);
    for (let r = bounds.minY; r <= bounds.maxY; r++) {
      for (let c = bounds.minX; c <= bounds.maxX; c++) {
        const tile = room.tiles[r]?.[c];
        if (tile && tile.startsWith("spike")) {
          const spikeRect: Rect = {
            x: c * TILE_SIZE + 3,
            y: r * TILE_SIZE + 3,
            w: TILE_SIZE - 6,
            h: TILE_SIZE - 6,
          };
          if (this.rectsIntersect(playerRect, spikeRect)) {
            if (!this.tryParryHit(player, "spike", cbs)) {
              this.killPlayer(player, room, "spike", cbs);
            }
            return;
          }
        }
      }
    }

    // B. Fake Floors (reveal + crack sound on touch, let player drop!)
    for (const f of room.fakeFloors) {
      if (!f.revealed && this.rectsIntersect(playerRect, f)) {
        f.revealed = true;
        Sound.playFakeFloor();
        Particles.emitDust(f.x + f.w / 2, f.y + f.h / 2);
      }
    }

    // C. Pop-Up Spikes (lethal once >45% extended)
    for (const s of room.popSpikes) {
      if (s.progress > 0.45) {
        const spikeRect: Rect = { x: s.x + 3, y: s.y + 3, w: s.w - 6, h: s.h - 6 };
        if (this.rectsIntersect(playerRect, spikeRect)) {
          if (!this.tryParryHit(player, "pop_spike", cbs)) {
            this.killPlayer(player, room, "pop_spike", cbs);
          }
          return;
        }
      }
    }

    // D. Toggle Spikes
    for (const ts of room.toggleSpikes) {
      if (ts.active) {
        const spikeRect: Rect = { x: ts.x + 3, y: ts.y + 3, w: ts.w - 6, h: ts.h - 6 };
        if (this.rectsIntersect(playerRect, spikeRect)) {
          if (!this.tryParryHit(player, "toggle_spike", cbs)) {
            this.killPlayer(player, room, "toggle_spike", cbs);
          }
          return;
        }
      }
    }

    // E. Moving Saws (circle vs rect with forgiving 2px margin)
    for (const s of room.saws) {
      const hitR = Math.max(4, s.r - 2);
      const nearestX = Math.max(player.x, Math.min(s.x, player.x + player.w));
      const nearestY = Math.max(player.y, Math.min(s.y, player.y + player.h));
      const dx = s.x - nearestX;
      const dy = s.y - nearestY;
      if (dx * dx + dy * dy <= hitR * hitR) {
        if (!this.tryParryHit(player, "saw", cbs)) {
          this.killPlayer(player, room, "saw", cbs);
        }
        return;
      }
    }

    // F. Crushers (lethal if slamming into player or deeply overlapping)
    for (const c of room.crushers) {
      const inner: Rect = { x: c.x + 1, y: c.y + 1, w: c.w - 2, h: c.h - 2 };
      if (this.rectsIntersect(playerRect, inner)) {
        if (!this.tryParryHit(player, "crusher", cbs)) {
          this.killPlayer(player, room, "crusher", cbs);
        }
        return;
      }
    }

    // G. Bounce Springs
    for (const sp of room.springs) {
      if (this.rectsIntersect(playerRect, sp)) {
        sp.animTimer = 0.22;
        player.isDashing = false;
        player.isGrounded = false;
        player.hasDash = true;
        player.coyoteTimer = 0;
        if (sp.dir === "up") {
          player.vy = -(sp.force ?? 390);
          player.y = sp.y - player.h - 1;
        } else if (sp.dir === "right") {
          player.vx = sp.force ?? 310;
          player.vy = -125;
          player.wallJumpLockTimer = 0.14;
          player.x = sp.x + sp.w + 1;
        } else {
          player.vx = -(sp.force ?? 310);
          player.vy = -125;
          player.wallJumpLockTimer = 0.14;
          player.x = sp.x - player.w - 1;
        }
        this.addShake(3.0);
        Sound.playSpring();
        Particles.emitCrystalBurst(sp.x + sp.w / 2, sp.y + sp.h / 2);
        cbs?.onSpring?.();
      }
    }

    // H. Dash Crystals
    for (const crystal of room.crystals) {
      if (crystal.active && this.rectsIntersect(playerRect, crystal)) {
        crystal.active = false;
        crystal.respawnTimer = 2.5;
        player.hasDash = true;
        Sound.playCrystalPickup();
        Particles.emitCrystalBurst(crystal.x + crystal.w / 2, crystal.y + crystal.h / 2);
      }
    }

    // I. Checkpoints
    for (const cp of room.checkpoints) {
      const cpRect: Rect = { x: cp.x, y: cp.y, w: 16, h: 24 };
      if (this.rectsIntersect(playerRect, cpRect) && !cp.active) {
        cp.active = true;
        player.checkpointSpawn = { x: cp.x + 2, y: cp.y + 8 };
        Sound.playCheckpoint();
        Particles.emitCrystalBurst(cp.x + 8, cp.y + 12);
        cbs?.onCheckpoint?.(cp.x, cp.y);
      }
    }

    // J. Fake Portals (troll!)
    for (const p of room.portals) {
      if (!p.fake || p.triggered) continue;
      if (this.rectsIntersect(playerRect, p)) {
        p.triggered = true;
        if (p.fleeTo) {
          p.x = p.fleeTo.x;
          p.y = p.fleeTo.y;
          p.fake = false;
          p.triggered = false;
          p.lethalOnTouch = false;
          Sound.playTrollLaugh();
          Particles.emitCrystalBurst(p.x + p.w / 2, p.y + p.h / 2);
          cbs?.onFakePortal?.(true);
        } else {
          Sound.playTrollLaugh();
          cbs?.onFakePortal?.(false);
          this.killPlayer(player, room, "fake_portal", cbs);
          return;
        }
      }
    }

    // K. Out of Bounds / Void
    if (player.y > room.heightTiles * TILE_SIZE + 28) {
      this.killPlayer(player, room, "void", cbs);
    }
  }

  public killPlayer(
    player: PlayerState,
    _room: RoomData,
    cause = "hazard",
    cbs?: TrapCallbacks
  ): void {
    if (player.isDead) return;
    player.isDead = true;
    player.respawnTimer = PhysicsEngine.RESPAWN_DELAY;
    player.deaths += 1;
    player.roomDeaths += 1;
    this.addShake(10.0);
    Sound.playDeath();
    Particles.emitDeathShatter(player.x + player.w / 2, player.y + player.h / 2);
    cbs?.onDeath?.(player.x + player.w / 2, player.y + player.h / 2, cause);
  }

  public respawn(player: PlayerState, room: RoomData, cbs?: TrapCallbacks): void {
    player.isDead = false;
    player.x = player.checkpointSpawn.x;
    player.y = player.checkpointSpawn.y;
    player.vx = 0;
    player.vy = 0;
    player.isDashing = false;
    player.hasDash = true;
    player.isGrounded = false;
    player.coyoteTimer = 0;
    player.wallJumpLockTimer = 0;
    player.parryTimer = 0;
    player.parryCooldown = 0;
    player.parryIframes = 0;
    player.parryFlashTimer = 0;
    player.parryChain = 0;
    player.parryChainTimer = 0;
    Sound.playRespawn();
    cbs?.onRespawn?.();
    Particles.emitDust(player.x + player.w / 2, player.y + player.h);

    // Reset transient room traps so deaths never cause soft-locks
    for (const c of room.crystals) {
      c.active = true;
      c.respawnTimer = 0;
    }
    for (const s of room.popSpikes) {
      s.progress = 0;
      s.triggered = false;
      s.delayTimer = 0;
      s.upTimer = 0;
    }
    for (const b of room.crumbleTiles) {
      b.state = "idle";
      b.timer = 0;
    }
    for (const c of room.crushers) {
      c.y = c.startY;
      c.state = "idle";
      c.timer = 0;
    }
  }

  private getTileBounds(player: PlayerState, room: RoomData) {
    return {
      minX: Math.max(0, Math.floor(player.x / TILE_SIZE)),
      maxX: Math.min(room.widthTiles - 1, Math.floor((player.x + player.w - 1) / TILE_SIZE)),
      minY: Math.max(0, Math.floor(player.y / TILE_SIZE)),
      maxY: Math.min(room.heightTiles - 1, Math.floor((player.y + player.h - 1) / TILE_SIZE)),
    };
  }

  private rectsIntersect(a: Rect, b: Rect): boolean {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }
}
