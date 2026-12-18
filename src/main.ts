import { Input } from "./engine/Input.ts";
import { ROOMS } from "./engine/Level.ts";
import { Particles } from "./engine/Particles.ts";
import { PhysicsEngine, PlayerState } from "./engine/Physics.ts";
import { GameRenderer } from "./engine/Renderer.ts";
import { BannerState, RunBest } from "./engine/Types.ts";

const BEST_KEY = "restart_best_v1";

function loadBest(): RunBest {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return { time: null, deaths: null, loop: 1 };
    const parsed = JSON.parse(raw) as Partial<RunBest>;
    return {
      time: typeof parsed.time === "number" ? parsed.time : null,
      deaths: typeof parsed.deaths === "number" ? parsed.deaths : null,
      loop: typeof parsed.loop === "number" && parsed.loop >= 1 ? parsed.loop : 1,
    };
  } catch {
    return { time: null, deaths: null, loop: 1 };
  }
}

function saveBest(best: RunBest): void {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage can be unavailable in private mode; records simply stay in memory.
  }
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = (seconds % 60).toFixed(1).padStart(4, "0");
  return `${mins}:${secs}`;
}

function initGame(): void {
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
  const renderer = new GameRenderer(canvas);
  const physics = new PhysicsEngine();
  const best = loadBest();

  let currentRoomIndex = 0;
  let currentRoom = ROOMS[currentRoomIndex];
  let banner: BannerState | null = null;

  const player: PlayerState = {
    x: currentRoom.spawn.x,
    y: currentRoom.spawn.y,
    w: 10,
    h: 14,
    vx: 0,
    vy: 0,
    facing: 1,

    isGrounded: false,
    coyoteTimer: 0,

    isOnWall: false,
    wallDir: 0,
    wallJumpLockTimer: 0,

    hasDash: true,
    isDashing: false,
    dashTimer: 0,
    dashDir: { x: 0, y: 0 },

    freezeTimer: 0,

    isDead: false,
    respawnTimer: 0,
    checkpointSpawn: { ...currentRoom.spawn },

    deaths: 0,
    loopCount: 1,
  };

  let lastTime = performance.now();
  let totalTime = 0;

  // Responsive Canvas Sizing (Maintain 480x270 aspect ratio)
  function resize(): void {
    const targetW = 480;
    const targetH = 270;
    const touchControls = document.getElementById("touch-controls");
    const touchVisible = touchControls ? getComputedStyle(touchControls).display !== "none" : false;
    const reservedH = touchVisible ? 224 : 90;
    const scale = Math.max(
      0.4,
      Math.min((window.innerWidth - 32) / targetW, (window.innerHeight - reservedH) / targetH)
    );
    canvas.style.width = `${Math.floor(targetW * scale)}px`;
    canvas.style.height = `${Math.floor(targetH * scale)}px`;
  }

  window.addEventListener("resize", resize);
  resize();

  // Main Loop
  function loop(currentTime: number): void {
    const rawDt = (currentTime - lastTime) / 1000;
    lastTime = currentTime;

    // Clamp dt to prevent tunneling after tab-out
    const dt = Math.min(rawDt, 0.05);
    totalTime += dt;

    if (banner) {
      banner.ttl -= dt;
      if (banner.ttl <= 0) banner = null;
    }

    // 1. Update Input
    Input.update(dt);

    // 2. Update Physics & World
    physics.update(player, currentRoom, dt);
    Particles.update(dt);

    // 3. Check Portal Transitions
    const pRect = { x: player.x, y: player.y, w: player.w, h: player.h };
    for (const portal of currentRoom.portals) {
      if (
        pRect.x < portal.x + portal.w &&
        pRect.x + pRect.w > portal.x &&
        pRect.y < portal.y + portal.h &&
        pRect.y + pRect.h > portal.y
      ) {
        // Transition to target room
        const nextIdx = portal.targetRoom - 1;
        if (nextIdx >= 0 && nextIdx < ROOMS.length) {
          const completedLoop =
            nextIdx === 0 && currentRoomIndex === ROOMS.length - 1;

          if (completedLoop) {
            player.loopCount += 1;
          }

          currentRoomIndex = nextIdx;
          currentRoom = ROOMS[currentRoomIndex];
          player.checkpointSpawn = { ...portal.targetSpawn };
          physics.respawn(player, currentRoom);

          if (completedLoop) {
            const improvedTime = best.time === null || totalTime < best.time;
            const improvedDeaths = best.deaths === null || player.deaths < best.deaths;

            if (improvedTime) best.time = totalTime;
            if (improvedDeaths) best.deaths = player.deaths;
            best.loop = Math.max(best.loop, player.loopCount);
            saveBest(best);

            const recordText = improvedTime || improvedDeaths ? "New best run" : "Best run";
            banner = {
              title: `Loop ${player.loopCount} · A:Gain`,
              subtitle: `${recordText}: ${formatTime(best.time ?? totalTime)} · ${best.deaths ?? player.deaths} deaths`,
              ttl: 2.6,
            };
          } else {
            banner = {
              title: currentRoom.name,
              subtitle: `Room ${currentRoom.id} of ${ROOMS.length}`,
              ttl: 1.4,
            };
          }
          break;
        }
      }
    }

    // 4. Render
    renderer.render(player, currentRoom, physics.screenShake, totalTime, best, banner);

    // 5. Clean up frame inputs
    Input.endFrame();

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

window.addEventListener("DOMContentLoaded", initGame);
