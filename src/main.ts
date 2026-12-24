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
  BossDef,
  CHAPTERS,
  DeathEcho,
  GameMode,
  GameSettings,
  GhostFrame,
  getChapterForRoom,
  QuipToast,
  RoomData,
  roomAllowsGhosts,
} from "./engine/Types.ts";
import { CHARACTERS, getUnlockedIds } from "./engine/Characters.ts";
import {
  BossState,
  buildBossArenaRoom,
  createBossState,
  getBossAfterRoom,
  PipFollower,
  updateBoss,
  updatePipFollowers,
} from "./engine/Bosses.ts";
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
  let ghostFrame: GhostFrame | null = null;
  let roomTime = 0;
  let chapterTime = 0;
  let chapterDeaths = 0;
  let globalTime = 0;
  let totalTimeSaveAccum = 0;
  let lastTime = performance.now();
  let activeBoss: BossState | null = null;
  let pendingPostBossRoomId: number | null = null;
  let pipFollowers: PipFollower[] = [];

  // Dev-only unlock-all override via URL (?dev=1)
  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("dev") === "1") {
    save.settings.unlockAllLevels = true;
  }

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
    parryChain: 0,
    parryChainTimer: 0,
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
    const equipped = CHARACTERS.find((c) => c.id === save.selectedCharacterId) ?? CHARACTERS[0];
    physics.trailColor = equipped.trailColor;
    container.classList.toggle("crt-off", !s.crtScanlines);
    applyMobileLayout(s.mobileLayout);
  }

  function applyMobileLayout(layout: GameSettings["mobileLayout"]): void {
    const rootStyle = document.documentElement.style;
    const safeScale = Number.isFinite(layout?.scale) ? Math.max(0.7, Math.min(1.4, layout.scale)) : 1;
    const safeOpacity = Number.isFinite(layout?.opacity)
      ? Math.max(0.35, Math.min(1, layout.opacity))
      : 0.9;
    rootStyle.setProperty("--touch-scale", safeScale.toFixed(2));
    rootStyle.setProperty("--touch-opacity", safeOpacity.toFixed(2));
    document.body.classList.toggle("touch-left-handed", Boolean(layout?.leftHanded));
  }

  let prevUnlockedChars = getUnlockedIds(save);
  function checkCharacterUnlocks(): void {
    const nowUnlocked = getUnlockedIds(save);
    for (const c of CHARACTERS) {
      if (nowUnlocked.has(c.id) && !prevUnlockedChars.has(c.id)) {
        showBanner("UNLOCKED!", `${c.name} — check Characters`, 2.3, c.accent);
        Sound.playCheckpoint();
        break;
      }
    }
    prevUnlockedChars = nowUnlocked;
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

  /** Flush path-replay recording/hydration buffers and dash afterimage trail pool. */
  function resetGhostRuntime(clearTrails = true): void {
    ghostRecording = [];
    ghostSampleTimer = 0;
    ghostFrame = null;
    if (clearTrails) Particles.clearGhostTrails();
  }

  function startBossArena(boss: BossDef): void {
    activeBoss = createBossState(boss);
    pendingPostBossRoomId = boss.afterRoom;
    currentRoom = buildBossArenaRoom(boss);
    currentChapter = getChapterForRoom(boss.afterRoom);
    roomTime = 0;
    deathEchoes = [];
    resetGhostRuntime();
    Particles.particles = [];
    player.checkpointSpawn = { ...currentRoom.spawn };
    player.x = currentRoom.spawn.x;
    player.y = currentRoom.spawn.y;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.hasDash = true;
    player.isDashing = false;
    player.isDead = false;
    player.parryTimer = 0;
    player.parryCooldown = 0;
    player.parryIframes = 0;
    player.parryFlashTimer = 0;
    player.parryChain = 0;
    player.parryChainTimer = 0;
    Input.clearAll();
    Music.setChapter(boss.chapter);
    Music.setTension(boss.isMini ? 4 : 8);
    Music.setPaused(false);
    document.documentElement.style.setProperty("--accent", boss.accent);
    showBanner(
      `${boss.isMini ? "MINI-BOSS" : "BOSS"} · ${boss.name.toUpperCase()}`,
      boss.subtitle,
      2.3,
      boss.accent
    );
  }

  function finishBossArena(skipped = false): void {
    const finished = activeBoss;
    const clearedId = pendingPostBossRoomId ?? currentRoom.id;
    const clearedChapter = getChapterForRoom(clearedId);
    activeBoss = null;
    pendingPostBossRoomId = null;

    if (finished && !skipped) {
      if (!save.defeatedBosses.includes(finished.def.id)) {
        save.defeatedBosses.push(finished.def.id);
      }
      if (!save.rescuedPips.includes(finished.def.pipId)) {
        save.rescuedPips.push(finished.def.pipId);
      }
      persistSave(save);
      checkCharacterUnlocks();
    }

    if (clearedId >= ROOMS.length) {
      mode = "victory";
      Sound.playVictory();
      Music.setPaused(true);
      player.loopCount += 1;
      overlays.showVictory(save);
      return;
    }

    if (clearedId % 10 === 0) {
      const nextChapter = CHAPTERS.find((c) => c.id === clearedChapter.id + 1) ?? null;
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

    loadRoom(clearedId + 1, true, false);
  }

  function loadRoom(roomId: number, announce = true, resetChapterStats = false): void {
    activeBoss = null;
    pendingPostBossRoomId = null;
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
    resetGhostRuntime();
    quip = null;
    Particles.particles = [];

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
    player.parryChain = 0;
    player.parryChainTimer = 0;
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
    overlays.showPause(currentRoom, player.roomDeaths, roomTime, save.settings, Boolean(activeBoss));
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

    // Record progress & unlock next room immediately
    recordLevelClear(save, clearedId, clearTime, clearDeaths, currentRoom.parTime);    if (
      roomAllowsGhosts(currentRoom) &&
      ghostRecording.length > 0 &&
      (prevBestTime === null || clearTime <= prevBestTime)
    ) {
      saveBestGhost(save, clearedId, ghostRecording);
    }
    chapterTime += clearTime;
    chapterDeaths += clearDeaths;
    checkCharacterUnlocks();

    // Teleport into Mini-Boss after every chapter (5, 15, ... 95) or Main Boss every 10th room (10, 20, ... 100)!
    const boss = getBossAfterRoom(clearedId);
    if (boss) {
      startBossArena(boss);
      return;
    }

    // Campaign Victory (cleared Room 100 finale boss, handled in finishBossArena / portal loop)
    if (clearedId >= ROOMS.length) {
      mode = "victory";
      Sound.playVictory();
      Music.setPaused(true);
      player.loopCount += 1;
      overlays.showVictory(save);
      return;
    }

    // Chapter Clear fallback (rooms 10, 20, ... 100; boss arena usually intercepts these first)
    if (clearedId % 10 === 0) {
      const nextChapter = CHAPTERS.find((c) => c.id === clearedChapter.id + 1) ?? null;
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
    onOpenLocker: () => {
      Sound.unlock();
      const prevMode = mode;
      mode = "settings";
      overlays.showCharacterLocker(save, () => {
        if (prevMode === "paused") {
          mode = "paused";
          overlays.showPause(currentRoom, player.roomDeaths, roomTime, save.settings, Boolean(activeBoss));
        } else {
          enterMenu();
        }
      });
    },
    onSelectCharacter: (charId) => {
      save.selectedCharacterId = charId;
      applySettings(save.settings);
      persistSave(save);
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
      if (activeBoss) startBossArena(activeBoss.def);
      else loadRoom(currentRoom.id, false, false);
    },
    onSkipLevel: () => {
      Sound.unlock();
      if (activeBoss) {
        mode = "playing";
        overlays.hide();
        finishBossArena(true);
        return;
      }
      const nextId = Math.min(ROOMS.length, currentRoom.id + 1);
      save.unlockedUpTo = Math.max(save.unlockedUpTo, nextId);
      persistSave(save);
      mode = "playing";
      overlays.hide();
      loadRoom(nextId, true, nextId % 5 === 1);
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
        // Sliders & mobile layout controls live-update themselves; skip re-rendering
        // the dialog so continuous dragging never loses pointer capture.
        if (key === "musicVolume" || key === "sfxVolume" || key === "mobileLayout") return;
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
  // Flush ghosts/trails on tab switch so stale silhouettes never leak across rooms/portals.
  document.addEventListener("visibilitychange", () => {
    resetGhostRuntime();
    lastTime = performance.now();
  });
  window.addEventListener("pagehide", () => resetGhostRuntime());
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
          resetGhostRuntime();
          Music.setTension(player.roomDeaths);
          triggerHaptic("death", true);
          if (cause !== "restart") {
            showQuip(pickQuip(cause), 1.9);
          }
        },
        onRespawn: () => {
          resetGhostRuntime();
        },
        onParry: (_x, _y, _cause, chain) => {
          save.totalParries = (save.totalParries ?? 0) + 1;
          triggerHaptic("parry", true);
          showQuip(chain >= 2 ? `PARRY x${chain}!` : "PARRY! Dash reset.", 1.05);
          checkCharacterUnlocks();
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

      // Boss arena simulation (Easy Air Focus automatically slows projectiles via dt!)
      if (activeBoss) {
        updateBoss(activeBoss, player, dt, {
          onBossHit: () => {
            physics.screenShake = Math.max(physics.screenShake, 8.0);
            Sound.playBossHit();
            triggerHaptic("parry", true);
          },
          onBossRoar: () => {
            physics.screenShake = Math.max(physics.screenShake, 6.0);
            Sound.playBossRoar();
          },
          onBossPhaseChange: () => {
            resetGhostRuntime();
          },
          onProjectileParried: (px, py) => {
            save.totalParries = (save.totalParries ?? 0) + 1;
            physics.screenShake = Math.max(physics.screenShake, 7.0);
            Sound.playParry(player.parryChain);
            Particles.emitCrystalBurst(px, py);
            triggerHaptic("parry", true);
            showQuip(player.parryChain >= 2 ? `DEFLECT x${player.parryChain}!` : "DEFLECT!", 0.9);
            checkCharacterUnlocks();
          },
          onPlayerHurt: () => {
            physics.killPlayer(player, currentRoom, "boss", {
              onDeath: () => {
                save.totalDeaths += 1;
                resetGhostRuntime();
                triggerHaptic("death", true);
                if (activeBoss) startBossArena(activeBoss.def);
              },
            });
          },
          onBossDefeated: () => {
            resetGhostRuntime();
            physics.screenShake = Math.max(physics.screenShake, 12.0);
            Sound.playBossHit();
            Sound.playChapterClear();
            if (activeBoss) {
              Particles.emitDeathShatter(activeBoss.x + activeBoss.w / 2, activeBoss.y + activeBoss.h / 2);
              showBanner("BOSS DEFEATED!", activeBoss.def.defeatQuip, 2.2, activeBoss.def.accent);
            }
          },
          onPipRescued: () => {
            Sound.playPipRescue();
            if (activeBoss) {
              Particles.emitCrystalBurst(activeBoss.cageX + 9, activeBoss.cageY + 10);
              showQuip(`${activeBoss.def.pipName} rescued!`, 1.8);
            }
          },
        });
        if (activeBoss?.completeReady) {
          finishBossArena(false);
        }
      }

      // Cute bouncing rescued Pip parade following behind the player!
      updatePipFollowers(
        pipFollowers,
        save.rescuedPips,
        player.x,
        player.y,
        player.facing,
        rawDt,
        globalTime
      );

      // Record Speedrun Ghost samples (~20Hz) — never in boss rooms.
      ghostFrame = null;
      if (roomAllowsGhosts(currentRoom) && !activeBoss && !player.isDead) {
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
      } else if (!roomAllowsGhosts(currentRoom) || activeBoss) {
        ghostRecording = [];
        ghostSampleTimer = 0;
      }

      // Hydrate best-run ghost frame matching current roomTime — never in boss rooms.
      if (roomAllowsGhosts(currentRoom) && !activeBoss && save.settings.showGhostReplay) {
        const savedGhost = save.ghosts[currentRoom.id];
        if (savedGhost && savedGhost.length > 0) {
          for (let i = 0; i < savedGhost.length; i++) {
            if (savedGhost[i][0] <= roomTime) ghostFrame = savedGhost[i];
            else break;
          }
        }
      }

      Particles.update(dt);

      // Update death echo ages
      for (const e of deathEchoes) e.age += rawDt;

      // Check REAL exit portal collision (skip during boss fights)
      if (!player.isDead && !activeBoss) {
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
        airFocusActive,
        save.selectedCharacterId,
        activeBoss,
        pipFollowers
      );
    } else if (mode === "menu" || mode === "level_select" || mode === "settings" || mode === "victory") {
      renderer.renderMenuBackdrop(globalTime, currentChapter.id, save.settings.gColorCycle);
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
        deathEchoes,
        null,
        false,
        save.selectedCharacterId,
        activeBoss,
        pipFollowers
      );
    }

    Input.endFrame();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

window.addEventListener("DOMContentLoaded", initGame);
