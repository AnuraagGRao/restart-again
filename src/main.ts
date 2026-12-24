import { Sound } from "./engine/Audio.ts";
import { Input } from "./engine/Input.ts";
import { cloneRoom, ROOMS } from "./engine/Level.ts";
import { Music } from "./engine/Music.ts";
import { Particles } from "./engine/Particles.ts";
import { PhysicsEngine, PlayerState } from "./engine/Physics.ts";
import { GameRenderer } from "./engine/Renderer.ts";
import {
  loadSave,
  persistSave,
  recordLevelClear,
  resetProgress,
} from "./engine/Storage.ts";
import {
  BannerState,
  CHAPTERS,
  DeathEcho,
  GameMode,
  GameSettings,
  getChapterForRoom,
  QuipToast,
  RoomData,
} from "./engine/Types.ts";
import { CHAPTER_CLEAR_QUIPS, SARCASTIC_QUIPS } from "./engine/quips.ts";
import { OverlayManager } from "./ui/Overlays.ts";

const TARGET_W = 480;
const TARGET_H = 270;
const MAX_ECHOES_PER_ROOM = 28;

function initGame(): void {
  const container = document.getElementById("game-container") as HTMLElement;
  const canvas = document.getElementById("game-canvas") as HTMLCanvasElement;
  const renderer = new GameRenderer(canvas);
  const physics = new PhysicsEngine();
  const save = loadSave();

  let mode: GameMode = "menu";
  let settingsReturnMode: GameMode = "menu";
  let currentRoomId = Math.max(1, Math.min(ROOMS.length, save.unlockedUpTo || 1));
  let currentRoom: RoomData = cloneRoom(ROOMS[currentRoomId - 1]);
  let currentChapter = getChapterForRoom(currentRoomId);
  let banner: BannerState | null = null;
  let quip: QuipToast | null = null;
  let lastQuipIdx = -1;
  let deathEchoes: DeathEcho[] = [];
  let roomTime = 0;
  let chapterTime = 0;
  let chapterDeaths = 0;
  let globalTime = 0;
  let totalTimeSaveAccum = 0;
  let lastTime = performance.now();

  // Gamepad edge tracking
  let prevGpJump = false;
  let prevGpDash = false;
  let prevGpRestart = false;
  let prevGpPause = false;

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
    deaths: save.totalDeaths,
    roomDeaths: 0,
    loopCount: 1,
  };

  function applySettings(s: GameSettings): void {
    Sound.setMusicVolume(s.musicVolume);
    Sound.setSfxVolume(s.sfxVolume);
    Sound.setMuted(s.muted);
    physics.shakeEnabled = s.screenShake;
    container.classList.toggle("crt-off", !s.crtScanlines);
  }

  function pickQuip(cause?: string): string {
    if (cause === "fake_portal") return "That exit was a paid actor.";
    if (cause === "crusher") return "Flat as a pancake, bro.";
    if (cause === "saw") return "Mind the spinning lawnmower.";
    if (cause === "pop_spike") return "Surprise! Floor had teeth.";
    if (cause === "toggle_spike") return "Missed the beat by a frame.";
    if (cause === "void") return "Bold move jumping into nothing.";
    let idx = Math.floor(Math.random() * SARCASTIC_QUIPS.length);
    if (idx === lastQuipIdx) idx = (idx + 1) % SARCASTIC_QUIPS.length;
    lastQuipIdx = idx;
    return SARCASTIC_QUIPS[idx];
  }

  function showBanner(title: string, subtitle: string, ttl = 1.6, accent?: string): void {
    banner = { title, subtitle, ttl, maxTtl: ttl, accent: accent ?? currentChapter.accent };
  }

  function showQuip(text: string, ttl = 2.0): void {
    if (!save.settings.sarcasticQuips) return;
    quip = { text, ttl, maxTtl: ttl };
  }

  function loadRoom(roomId: number, announce = true, resetChapterStats = false): void {
    const clampedId = Math.max(1, Math.min(ROOMS.length, roomId));
    const prevChapterId = currentChapter.id;
    currentRoomId = clampedId;
    currentRoom = cloneRoom(ROOMS[clampedId - 1]);
    currentChapter = getChapterForRoom(clampedId);

    if (resetChapterStats || currentChapter.id !== prevChapterId) {
      chapterTime = 0;
      chapterDeaths = 0;
    }

    roomTime = 0;
    deathEchoes = [];
    quip = null;
    Particles.particles = [];
    Particles.ghostTrails = [];

    player.checkpointSpawn = { ...currentRoom.spawn };
    player.roomDeaths = 0;
    player.isDead = false;
    player.x = currentRoom.spawn.x;
    player.y = currentRoom.spawn.y;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.hasDash = true;
    player.isDashing = false;
    player.isGrounded = false;
    player.coyoteTimer = 0;
    player.wallJumpLockTimer = 0;
    player.freezeTimer = 0;
    Input.clearAll();

    Music.setChapter(currentChapter.id);
    Music.setTension(0);
    Music.setPaused(false);
    document.documentElement.style.setProperty("--accent", currentChapter.accent);

    if (announce) {
      showBanner(
        `CH${currentChapter.id}-${currentRoom.indexInChapter} · ${currentRoom.name}`,
        currentRoom.quip ?? `Par ${currentRoom.parTime}s`,
        1.8,
        currentChapter.accent
      );
    }
  }

  function startPlaying(roomId: number, resetChapterStats = false): void {
    Sound.unlock();
    mode = "playing";
    overlays.hide();
    loadRoom(roomId, true, resetChapterStats);
    Music.start(currentChapter.id);
    resize();
  }

  function enterMenu(): void {
    mode = "menu";
    Input.clearAll();
    Music.setPaused(false);
    Music.start(0);
    overlays.showMenu(save, ROOMS.length);
  }

  function enterPause(): void {
    if (mode !== "playing") return;
    mode = "paused";
    Input.clearAll();
    Music.setPaused(true);
    overlays.showPause(currentRoom, player.roomDeaths, roomTime, save.settings);
  }

  function resumePlaying(): void {
    if (mode !== "paused" && mode !== "settings") return;
    mode = "playing";
    Input.clearAll();
    overlays.hide();
    Music.setPaused(false);
  }

  function openSettings(from: GameMode): void {
    settingsReturnMode = from;
    mode = "settings";
    overlays.showSettings(save.settings, from, () => {
      if (settingsReturnMode === "paused") {
        mode = "paused";
        overlays.showPause(currentRoom, player.roomDeaths, roomTime, save.settings);
      } else {
        enterMenu();
      }
    });
  }

  function handleRoomClear(): void {
    Sound.playPortalClear();
    const clearedId = currentRoom.id;
    const clearedChapter = currentChapter;
    const clearTime = roomTime;
    const clearDeaths = player.roomDeaths;

    recordLevelClear(save, clearedId, clearTime, clearDeaths, currentRoom.parTime);
    chapterTime += clearTime;
    chapterDeaths += clearDeaths;

    // Campaign Victory (cleared Room 50)!
    if (clearedId >= ROOMS.length) {
      mode = "victory";
      Sound.playVictory();
      Music.setPaused(true);
      overlays.showVictory(save);
      return;
    }

    // Chapter Clear (cleared Room 10, 20, 30, 40)!
    if (clearedId % 10 === 0) {
      const nextChapter = CHAPTERS[clearedChapter.id] ?? null;
      mode = "chapter_clear";
      Sound.playChapterClear();
      Music.setPaused(true);
      overlays.showChapterClear(
        clearedChapter,
        nextChapter,
        chapterDeaths,
        chapterTime,
        CHAPTER_CLEAR_QUIPS[clearedChapter.id] ?? "Chapter cleared!"
      );
      return;
    }

    // Advance straight into next room!
    loadRoom(clearedId + 1, true, false);
  }

  const overlays = new OverlayManager({
    onPlayContinue: () => {
      Sound.unlock();
      const target = Math.max(1, Math.min(ROOMS.length, save.unlockedUpTo || 1));
      startPlaying(target, false);
    },
    onStartNew: () => {
      Sound.unlock();
      startPlaying(1, true);
    },
    onOpenLevelSelect: () => {
      Sound.unlock();
      mode = "level_select";
      overlays.showLevelSelect(save, ROOMS);
    },
    onOpenSettings: () => {
      Sound.unlock();
      openSettings(mode === "paused" ? "paused" : "menu");
    },
    onSelectLevel: (roomId) => {
      Sound.unlock();
      startPlaying(roomId, true);
    },
    onResume: () => resumePlaying(),
    onRestartRoom: () => {
      Sound.unlock();
      mode = "playing";
      overlays.hide();
      loadRoom(currentRoom.id, false, false);
    },
    onSkipLevel: () => {
      Sound.unlock();
      const nextId = Math.min(ROOMS.length, currentRoom.id + 1);
      save.unlockedUpTo = Math.max(save.unlockedUpTo, nextId);
      persistSave(save);
      mode = "playing";
      overlays.hide();
      loadRoom(nextId, true, nextId % 10 === 1);
    },
    onBackToMenu: () => {
      Sound.unlock();
      enterMenu();
    },
    onNextChapter: () => {
      Sound.unlock();
      const nextId = Math.min(ROOMS.length, currentRoom.id + 1);
      startPlaying(nextId, true);
    },
    onSettingChange: (key, value) => {
      Sound.unlock();
      save.settings[key] = value;
      applySettings(save.settings);
      persistSave(save);
      if (mode === "level_select") {
        overlays.showLevelSelect(save, ROOMS);
      } else if (mode === "paused") {
        overlays.showPause(currentRoom, player.roomDeaths, roomTime, save.settings);
      } else if (mode === "settings") {
        overlays.showSettings(save.settings, settingsReturnMode, () => {
          if (settingsReturnMode === "paused") {
            mode = "paused";
            overlays.showPause(currentRoom, player.roomDeaths, roomTime, save.settings);
          } else {
            enterMenu();
          }
        });
      }
    },
    onResetProgress: () => {
      resetProgress(save);
      player.deaths = 0;
      currentRoomId = 1;
      enterMenu();
    },
    onMenuClickSound: () => {
      Sound.unlock();
      Sound.playMenuClick();
    },
  });

  // Unlock audio on first user gesture anywhere on page
  const unlockOnce = () => {
    Sound.unlock();
    if (mode === "menu") Music.start(0);
    window.removeEventListener("pointerdown", unlockOnce);
    window.removeEventListener("keydown", unlockOnce);
  };
  window.addEventListener("pointerdown", unlockOnce, { passive: true });
  window.addEventListener("keydown", unlockOnce, { passive: true });

  // Bind pause touch button cleanly
  const touchPause = document.getElementById("touch-pause");
  touchPause?.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    Sound.unlock();
    Sound.playMenuClick();
    if (mode === "playing") enterPause();
    else if (mode === "paused") resumePlaying();
  });

  // Global keyboard shortcuts (Escape/P pause, M mute)
  window.addEventListener("keydown", (e) => {
    if (e.repeat) return;
    if (e.code === "KeyM") {
      save.settings.muted = !save.settings.muted;
      applySettings(save.settings);
      persistSave(save);
      showQuip(save.settings.muted ? "Audio muted." : "Audio live.", 1.1);
      return;
    }
    if ((e.code === "Escape" || e.code === "KeyP") && mode === "playing") {
      e.preventDefault();
      enterPause();
    }
  });

  function pollGamepad(): void {
    const pads = navigator.getGamepads?.();
    if (!pads) return;
    const gp = pads.find((p) => p && p.connected);
    if (!gp) return;
    const ax = gp.axes[0] ?? 0;
    const ay = gp.axes[1] ?? 0;
    const left = ax < -0.35 || Boolean(gp.buttons[14]?.pressed);
    const right = ax > 0.35 || Boolean(gp.buttons[15]?.pressed);
    const up = ay < -0.35 || Boolean(gp.buttons[12]?.pressed);
    const down = ay > 0.35 || Boolean(gp.buttons[13]?.pressed);
    const jump = Boolean(gp.buttons[0]?.pressed);
    const dash = Boolean(gp.buttons[2]?.pressed || gp.buttons[7]?.pressed || gp.buttons[5]?.pressed);
    const restart = Boolean(gp.buttons[3]?.pressed);
    const pause = Boolean(gp.buttons[9]?.pressed);

    Input.setVirtualKey("ArrowLeft", left);
    Input.setVirtualKey("ArrowRight", right);
    Input.setVirtualKey("ArrowUp", up);
    Input.setVirtualKey("ArrowDown", down);
    if (jump !== prevGpJump) Input.setVirtualKey("Space", jump);
    if (dash !== prevGpDash) Input.setVirtualKey("KeyX", dash);
    if (restart && !prevGpRestart) Input.setVirtualKey("KeyR", true);
    if (!restart && prevGpRestart) Input.setVirtualKey("KeyR", false);
    if (pause && !prevGpPause) {
      if (mode === "playing") enterPause();
      else if (mode === "paused") resumePlaying();
    }
    prevGpJump = jump;
    prevGpDash = dash;
    prevGpRestart = restart;
    prevGpPause = pause;
  }

  function resize(): void {
    const touchControls = document.getElementById("touch-controls");
    const touchVisible = touchControls
      ? getComputedStyle(touchControls).display !== "none"
      : false;
    const isLandscapePhone = window.innerHeight <= 520 && window.innerWidth > window.innerHeight;
    const reservedH = isLandscapePhone ? 12 : touchVisible ? 204 : 84;
    const reservedW = isLandscapePhone ? 16 : 24;
    const scale = Math.max(
      0.4,
      Math.min(
        (window.innerWidth - reservedW) / TARGET_W,
        (window.innerHeight - reservedH) / TARGET_H
      )
    );
    canvas.style.width = `${Math.floor(TARGET_W * scale)}px`;
    canvas.style.height = `${Math.floor(TARGET_H * scale)}px`;
  }

  window.addEventListener("resize", resize);
  applySettings(save.settings);
  resize();
  enterMenu();

  function loop(now: number): void {
    const rawDt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    globalTime += rawDt;

    pollGamepad();

    if (mode === "playing") {
      const timeScale = save.settings.practiceSlowMo ? 0.72 : 1.0;
      const dt = rawDt * timeScale;
      roomTime += dt;
      save.totalTime += rawDt;
      totalTimeSaveAccum += rawDt;
      if (totalTimeSaveAccum >= 10) {
        totalTimeSaveAccum = 0;
        persistSave(save);
      }

      if (banner) {
        banner.ttl -= rawDt;
        if (banner.ttl <= 0) banner = null;
      }
      if (quip) {
        quip.ttl -= rawDt;
        if (quip.ttl <= 0) quip = null;
      }

      Input.update(dt);

      physics.update(player, currentRoom, dt, roomTime, {
        onDeath: (x, y, cause) => {
          save.totalDeaths += 1;
          deathEchoes.push({ x, y, age: 0 });
          if (deathEchoes.length > MAX_ECHOES_PER_ROOM) deathEchoes.shift();
          Music.setTension(player.roomDeaths);
          if (cause !== "restart") {
            showQuip(pickQuip(cause), 1.9);
          }
        },
        onCheckpoint: () => {
          showQuip("Checkpoint locked.", 1.2);
        },
        onFakePortal: (fled) => {
          showQuip(
            fled ? "Psych! Catch me if you can." : "That exit was a paid actor.",
            1.8
          );
        },
      });

      Particles.update(dt);

      // Update death echo ages
      for (const e of deathEchoes) e.age += rawDt;

      // Check REAL exit portal collision
      if (!player.isDead) {
        const pRect = { x: player.x, y: player.y, w: player.w, h: player.h };
        for (const portal of currentRoom.portals) {
          if (portal.fake) continue;
          if (
            pRect.x < portal.x + portal.w &&
            pRect.x + pRect.w > portal.x &&
            pRect.y < portal.y + portal.h &&
            pRect.y + pRect.h > portal.y
          ) {
            handleRoomClear();
            break;
          }
        }
      }

      renderer.render(
        player,
        currentRoom,
        physics.screenShake,
        globalTime,
        roomTime,
        save.settings,
        save.records[currentRoom.id],
        banner,
        quip,
        deathEchoes
      );
    } else if (mode === "menu" || mode === "level_select" || mode === "settings" || mode === "victory") {
      renderer.renderMenuBackdrop(globalTime, currentChapter.id);
    } else {
      // paused or chapter_clear: keep last game frame crisp behind modal
      renderer.render(
        player,
        currentRoom,
        0,
        globalTime,
        roomTime,
        save.settings,
        save.records[currentRoom.id],
        null,
        null,
        deathEchoes
      );
    }

    Input.endFrame();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

window.addEventListener("DOMContentLoaded", initGame);
