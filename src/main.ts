import { Sound } from "./engine/Audio.ts";
import { Input } from "./engine/Input.ts";
import { cloneRoom, ROOMS } from "./engine/Level.ts";
import { Music } from "./engine/Music.ts";
import { Particles } from "./engine/Particles.ts";
import { PhysicsEngine, PlayerState } from "./engine/Physics.ts";
import { GameRenderer } from "./engine/Renderer.ts";
import { triggerHaptic } from "./engine/Haptics.ts";
import {
  loadSave,
  persistSave,
  recordLevelClear,
  resetProgress,
  saveBestGhost,
} from "./engine/Storage.ts";
import {
  BannerState,
  CHAPTERS,
  DeathEcho,
  GameMode,
  GameSettings,
  GhostFrame,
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
  let ghostRecording: GhostFrame[] = [];
  let ghostSampleTimer = 0;
  let roomTime = 0;
  let chapterTime = 0;
  let chapterDeaths = 0;
  let globalTime = 0;
  let totalTimeSaveAccum = 0;
  let lastTime = performance.now();

  // Gamepad edge tracking
  let prevGpLeft = false;
  let prevGpRight = false;
  let prevGpUp = false;
  let prevGpDown = false;
  let prevGpJump = false;
  let prevGpDash = false;
  let prevGpParry = false;
  let prevGpRestart = false;
  let prevGpPause = false;
  let prevGpBack = false;
  let gpNavCooldown = 0;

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
    parryTimer: 0,
    parryCooldown: 0,
    parryIframes: 0,
    parryFlashTimer: 0,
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
    ghostRecording = [];
    ghostSampleTimer = 0;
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
    player.parryTimer = 0;
    player.parryCooldown = 0;
    player.parryIframes = 0;
    player.parryFlashTimer = 0;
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

  // PWA install prompt tracking (Chrome / Edge / Android)
  let deferredInstallPrompt: (Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
  }) | null = null;
  const isStandalone = () =>
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    window.matchMedia?.("(display-mode: fullscreen)")?.matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredInstallPrompt = e as typeof deferredInstallPrompt;
    if (mode === "menu") overlays.showMenu(save, ROOMS.length, !isStandalone());
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    if (mode === "menu") overlays.showMenu(save, ROOMS.length, false);
  });

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  function enterMenu(): void {
    mode = "menu";
    Input.clearAll();
    Music.setPaused(false);
    Music.start(0);
    overlays.showMenu(save, ROOMS.length, !isStandalone());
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
    triggerHaptic("clear", true);
    const clearedId = currentRoom.id;
    const clearedChapter = currentChapter;
    const clearTime = roomTime;
    const clearDeaths = player.roomDeaths;
    const prevBestTime = save.records[clearedId]?.bestTime ?? null;

    recordLevelClear(save, clearedId, clearTime, clearDeaths, currentRoom.parTime);
    if (ghostRecording.length > 0 && (prevBestTime === null || clearTime <= prevBestTime)) {
      saveBestGhost(save, clearedId, ghostRecording);
    }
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
    onInstallApp: () => {
      Sound.unlock();
      if (deferredInstallPrompt) {
        void deferredInstallPrompt.prompt().then(() => {
          deferredInstallPrompt = null;
        }).catch(() => {});
        return;
      }
      const ua = navigator.userAgent;
      const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const isMacSafari = /^((?!chrome|android|crios|fxios).)*safari/i.test(ua) && !isIOS;
      const isAndroid = /Android/i.test(ua);
      overlays.showInstallGuide(
        isIOS ? "ios" : isMacSafari ? "mac-safari" : isAndroid ? "android" : "desktop",
        () => enterMenu()
      );
    },
    onMenuClickSound: () => {
      Sound.unlock();
      Sound.playMenuClick();
    },
  });

  // Unlock audio on first user gesture (includes touchend/click for strict iOS Safari AudioContext rules)
  const unlockAudio = () => {
    Sound.unlock();
    if (mode === "menu") Music.start(0);
    const ctx = Sound.getContext();
    if (ctx && ctx.state === "running") {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("touchend", unlockAudio);
      window.removeEventListener("click", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
    }
  };
  window.addEventListener("pointerdown", unlockAudio, { passive: true });
  window.addEventListener("touchend", unlockAudio, { passive: true });
  window.addEventListener("click", unlockAudio, { passive: true });
  window.addEventListener("keydown", unlockAudio, { passive: true });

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

  function moveMenuFocus(delta: number): void {
    const overlay = document.getElementById("ui-overlay");
    if (!overlay || overlay.classList.contains("hidden")) return;
    const focusables = Array.from(
      overlay.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled)")
    ).filter((el) => el.offsetParent !== null);
    if (focusables.length === 0) return;
    const currentIdx = focusables.indexOf(document.activeElement as HTMLElement);
    const nextIdx =
      currentIdx === -1
        ? 0
        : (currentIdx + delta + focusables.length) % focusables.length;
    focusables[nextIdx].focus();
    Sound.unlock();
    Sound.playMenuClick();
  }

  function pollGamepad(dt: number): void {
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
    const jump = Boolean(gp.buttons[0]?.pressed); // A / Cross
    const back = Boolean(gp.buttons[1]?.pressed); // B / Circle
    const dash = Boolean(gp.buttons[2]?.pressed || gp.buttons[7]?.pressed || gp.buttons[5]?.pressed); // X / Square / RB / RT
    const parry = Boolean(gp.buttons[4]?.pressed || gp.buttons[6]?.pressed); // LB / L1 / LT / L2
    const restart = Boolean(gp.buttons[3]?.pressed); // Y / Triangle
    const pause = Boolean(gp.buttons[9]?.pressed); // Start / Options

    if (left || right || up || down || jump || back || dash || parry || restart || pause) {
      Sound.unlock();
      if (mode === "menu") Music.start(0);
    }

    if (gpNavCooldown > 0) gpNavCooldown = Math.max(0, gpNavCooldown - dt);

    if (mode !== "playing") {
      // Menu navigation: D-pad/stick moves focus, A/Cross clicks, B/Circle backs out, Start resumes.
      if ((down && (!prevGpDown || gpNavCooldown === 0)) || (right && (!prevGpRight || gpNavCooldown === 0))) {
        moveMenuFocus(1);
        gpNavCooldown = 0.22;
      } else if ((up && (!prevGpUp || gpNavCooldown === 0)) || (left && (!prevGpLeft || gpNavCooldown === 0))) {
        moveMenuFocus(-1);
        gpNavCooldown = 0.22;
      }
      if (jump && !prevGpJump) {
        const active = document.activeElement as HTMLElement | null;
        if (active && active.closest("#ui-overlay")) {
          active.click();
        } else {
          moveMenuFocus(1);
          (document.activeElement as HTMLElement | null)?.click?.();
        }
      }
      if (back && !prevGpBack) {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape" }));
      }
      if (pause && !prevGpPause && mode === "paused") {
        resumePlaying();
      }
    } else {
      // Gameplay: only emit on edges so an idle plugged-in controller NEVER clobbers keyboard Arrow keys!
      if (left !== prevGpLeft) Input.setVirtualKey("ArrowLeft", left);
      if (right !== prevGpRight) Input.setVirtualKey("ArrowRight", right);
      if (up !== prevGpUp) Input.setVirtualKey("ArrowUp", up);
      if (down !== prevGpDown) Input.setVirtualKey("ArrowDown", down);
      if (jump !== prevGpJump) Input.setVirtualKey("Space", jump);
      if (dash !== prevGpDash) Input.setVirtualKey("KeyX", dash);
      if (parry !== prevGpParry) Input.setVirtualKey("KeyC", parry);
      if (restart !== prevGpRestart) Input.setVirtualKey("KeyR", restart);
      if (pause && !prevGpPause) enterPause();
    }

    prevGpLeft = left;
    prevGpRight = right;
    prevGpUp = up;
    prevGpDown = down;
    prevGpJump = jump;
    prevGpDash = dash;
    prevGpParry = parry;
    prevGpRestart = restart;
    prevGpPause = pause;
    prevGpBack = back;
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

    pollGamepad(rawDt);

    if (mode === "playing") {
      const airFocusActive = Boolean(save.settings.easyMode && !player.isGrounded && !player.isDead);
      const timeScale = save.settings.practiceSlowMo
        ? 0.72
        : airFocusActive
          ? 0.58
          : 1.0;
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
          ghostRecording = [];
          ghostSampleTimer = 0;
          Music.setTension(player.roomDeaths);
          triggerHaptic("death", true);
          if (cause !== "restart") {
            showQuip(pickQuip(cause), 1.9);
          }
        },
        onParry: () => {
          triggerHaptic("parry", true);
          showQuip("PARRY! Dash reset.", 1.0);
        },
        onSpring: () => {
          triggerHaptic("spring", true);
        },
        onCrusherSlam: () => {
          triggerHaptic("crusher", true);
        },
        onDash: () => {
          triggerHaptic("dash", true);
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

      // Record Speedrun Ghost samples (~20Hz)
      if (!player.isDead) {
        ghostSampleTimer += dt;
        if (ghostSampleTimer >= 0.05 && ghostRecording.length < 500) {
          ghostSampleTimer = 0;
          ghostRecording.push([
            Number(roomTime.toFixed(2)),
            Math.round(player.x),
            Math.round(player.y),
            player.facing < 0 ? -1 : 1,
            player.isDashing ? 1 : 0,
          ]);
        }
      }

      // Find best ghost frame matching current roomTime
      let ghostFrame: GhostFrame | null = null;
      const savedGhost = save.ghosts[currentRoom.id];
      if (save.settings.showGhostReplay && savedGhost && savedGhost.length > 0) {
        for (let i = 0; i < savedGhost.length; i++) {
          if (savedGhost[i][0] <= roomTime) ghostFrame = savedGhost[i];
          else break;
        }
      }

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
        deathEchoes,
        ghostFrame,
        airFocusActive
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
