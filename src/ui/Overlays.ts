import {
  CHAPTERS,
  ChapterDef,
  GameMode,
  GameSettings,
  RoomData,
  SaveData,
  getChapterForRoom,
} from "../engine/Types.ts";
import {
  CHARACTERS,
  computeCharacterStats,
  getCharacterById,
  getCharacterProgressText,
  isCharacterUnlocked,
} from "../engine/Characters.ts";
import { getCharacterSprite, type PlayerAnimFrame } from "../engine/charactersSprites.ts";
import {
  DEFAULT_MOBILE_LAYOUT,
  MOBILE_LAYOUT_LIMITS,
  sanitizeMobileLayout,
} from "../engine/Storage.ts";

export interface OverlayCallbacks {
  onPlayContinue: () => void;
  onStartNew: () => void;
  onOpenLevelSelect: () => void;
  onOpenSettings: () => void;
  onSelectLevel: (roomId: number) => void;
  onResume: () => void;
  onRestartRoom: () => void;
  onSkipLevel: () => void;
  onBackToMenu: () => void;
  onNextChapter: () => void;
  onSettingChange: <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => void;
  onResetProgress: () => void;
  onInstallApp: () => void;
  onMenuClickSound: () => void;
  onOpenLocker: () => void;
  onSelectCharacter: (charId: string) => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Turn a #rrggbb accent into an rgba() string with the requested alpha. */
function hexToRgba(hex: string, alpha: number): string {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!match) return hex;
  const r = parseInt(match[1], 16);
  const g = parseInt(match[2], 16);
  const b = parseInt(match[3], 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function categoryLabel(category: string): string {
  switch (category) {
    case "starter":
      return "STARTER";
    case "chapter":
      return "CHAPTER";
    case "nod":
      return "NOD";
    case "style":
      return "STYLE";
    default:
      return category.toUpperCase();
  }
}

function formatTime(seconds: number): string {
  const clamped = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(clamped / 60);
  const secs = (clamped % 60).toFixed(1).padStart(4, "0");
  return `${mins}:${secs}`;
}

function countTotals(save: SaveData, roomsCount: number): {
  cleared: number;
  stars: number;
  maxStars: number;
} {
  let cleared = 0;
  let stars = 0;
  for (let id = 1; id <= roomsCount; id++) {
    const rec = save.records[id];
    if (rec?.cleared) {
      cleared += 1;
      stars += Math.max(0, Math.min(3, rec.stars));
    }
  }
  return { cleared, stars, maxStars: roomsCount * 3 };
}

function renderStars(count: number, total = 3): string {
  let out = "";
  for (let i = 1; i <= total; i++) {
    out += `<span class="ui-star ${i <= count ? "filled" : ""}" aria-hidden="true">★</span>`;
  }
  return out;
}

export class OverlayManager {
  private readonly callbacks: OverlayCallbacks;
  private readonly root: HTMLElement | null;
  private readonly container: HTMLElement | null;
  private readonly canvas: HTMLCanvasElement | null;

  private isVisible = false;
  private currentScreen: "hidden" | "menu" | "level_select" | "pause" | "settings" | "chapter_clear" | "victory" | "locker" = "hidden";
  private escapeAction: (() => void) | null = null;
  private activeChapter = 1;
  private resetArmed = false;
  private resetTimer: number | null = null;

  private lockerRafId: number | null = null;
  private lockerPreviewId = CHARACTERS[0].id;
  private lockerEquippedId = CHARACTERS[0].id;
  private lockerSave: SaveData | null = null;

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.isVisible || e.key !== "Escape") return;
    if (this.escapeAction) {
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onMenuClickSound();
      this.escapeAction();
    }
  };

  constructor(callbacks: OverlayCallbacks, rootEl?: HTMLElement | null) {
    this.callbacks = callbacks;
    this.root = rootEl ?? document.getElementById("ui-overlay");
    this.container = document.getElementById("game-container");
    this.canvas = document.getElementById("game-canvas") as HTMLCanvasElement | null;

    if (this.canvas && !this.canvas.hasAttribute("tabindex")) {
      this.canvas.setAttribute("tabindex", "-1");
    }

    window.addEventListener("keydown", this.onKeyDown, { capture: true });
  }

  public setAccent(color: string, dim?: string): void {
    const target = this.root ?? this.container;
    if (target) {
      target.style.setProperty("--accent", color);
      if (dim) target.style.setProperty("--accent-dim", dim);
    }
    if (this.container) {
      this.container.style.setProperty("--accent", color);
      if (dim) this.container.style.setProperty("--accent-dim", dim);
    }
  }

  private clearResetArm(): void {
    this.resetArmed = false;
    if (this.resetTimer !== null) {
      window.clearTimeout(this.resetTimer);
      this.resetTimer = null;
    }
  }

  private open(
    screen: "menu" | "level_select" | "pause" | "settings" | "chapter_clear" | "victory" | "locker",
    html: string,
    escapeAction: (() => void) | null
  ): void {
    if (!this.root) return;
    this.stopLockerAnim();
    this.isVisible = true;
    this.currentScreen = screen;
    this.escapeAction = escapeAction;
    this.root.innerHTML = html;
    this.root.classList.remove("hidden");
    this.container?.classList.add("overlay-open");
    document.body.classList.add("overlay-open");
  }

  private click(fn: () => void): void {
    this.callbacks.onMenuClickSound();
    fn();
  }

  public showMenu(save: SaveData, roomsCount: number, showInstallBtn = true): void {
    this.clearResetArm();
    const totalRooms = Math.max(1, roomsCount);
    const continueRoomId = Math.max(1, Math.min(totalRooms, save.unlockedUpTo));
    const continueChapter = getChapterForRoom(continueRoomId);
    const totals = countTotals(save, totalRooms);
    const hasProgress = totals.cleared > 0 || save.unlockedUpTo > 1 || save.totalDeaths > 0;
    const charStats = computeCharacterStats(save);
    const unlockedChars = CHARACTERS.filter((c) => isCharacterUnlocked(c.id, save, charStats)).length;
    const equippedChar = getCharacterById(save.selectedCharacterId);

    this.setAccent(continueChapter.accent, continueChapter.accentDim);

    const html = `
      <div class="ui-panel ui-menu-panel" role="dialog" aria-label="Main menu">
        <div class="ui-kicker">${totalRooms} PRECISION TRAP ROOMS · ${CHAPTERS.length} CHAPTERS · <span style="color: var(--white);">${save.rescuedPips.length}/20 MATES</span></div>
        <h1 class="ui-title">RE:START <span class="ui-title-accent">A:GAIN?</span></h1>

        <div class="ui-menu-actions">
          <button type="button" class="ui-btn ui-btn-primary ui-btn-wide" data-action="play">
            <span class="ui-btn-label">${hasProgress ? "CONTINUE" : "PLAY"}</span>
            <span class="ui-btn-badge">CH${continueChapter.id} · Lv ${continueRoomId}</span>
          </button>

          <div class="ui-btn-row ui-btn-row-3">
            <button type="button" class="ui-btn ui-btn-secondary" data-action="levels">
              <span class="ui-btn-label">LEVEL SELECT</span>
              <span class="ui-btn-sub">${totals.cleared}/${totalRooms} · ★ ${totals.stars}</span>
            </button>
            <button type="button" class="ui-btn ui-btn-secondary" data-action="characters">
              <span class="ui-btn-label">CHARACTERS</span>
              <span class="ui-btn-sub">${escapeHtml(equippedChar.name)} · ${unlockedChars}/${CHARACTERS.length}</span>
            </button>
            <button type="button" class="ui-btn ui-btn-secondary" data-action="settings">
              <span class="ui-btn-label">SETTINGS</span>
              <span class="ui-btn-sub">${save.settings.easyMode ? "Easy Focus ON" : save.settings.muted ? "Muted" : `${Math.round(save.settings.sfxVolume * 100)}% SFX`}</span>
            </button>
          </div>
          <div class="ui-btn-row">
            ${
              showInstallBtn
                ? `<button type="button" class="ui-btn ui-btn-ghost ui-btn-compact" data-action="install">↓ GET APP (PHONE / DOCK)</button>`
                : ""
            }
            ${
              hasProgress
                ? `<button type="button" class="ui-btn ui-btn-ghost ui-btn-compact" data-action="new">Start New Run (Lv 1)</button>`
                : ""
            }
          </div>
        </div>

        <div class="ui-legend" aria-label="Controls">
          <span><kbd>A/D</kbd> Move</span>
          <span><kbd>SPACE</kbd> Jump</span>
          <span><kbd>SHIFT/X</kbd> Dash</span>
          <span><kbd>C</kbd> Parry</span>
          <span><kbd>R</kbd> Restart</span>
          <span><kbd>ESC</kbd> Pause</span>
          <span><kbd>M</kbd> Mute</span>
        </div>
      </div>
    `;

    this.open("menu", html, null);

    this.root?.querySelector('[data-action="play"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onPlayContinue());
    });
    this.root?.querySelector('[data-action="levels"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onOpenLevelSelect());
    });
    this.root?.querySelector('[data-action="characters"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onOpenLocker());
    });
    this.root?.querySelector('[data-action="settings"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onOpenSettings());
    });
    this.root?.querySelector('[data-action="install"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onInstallApp());
    });
    this.root?.querySelector('[data-action="new"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onStartNew());
    });
  }

  public showInstallGuide(
    modeLabel: "ios" | "mac-safari" | "android" | "desktop",
    onBack: () => void
  ): void {
    const stepsHtml =
      modeLabel === "ios"
        ? `
          <div class="ui-stat" style="text-align:left; gap:6px; font-size:11px; line-height:1.45;">
            <div><strong style="color:var(--accent)">1.</strong> Tap the <strong>Share</strong> button (square with arrow ↑) in Safari.</div>
            <div><strong style="color:var(--accent)">2.</strong> Scroll down and tap <strong>Add to Home Screen</strong>.</div>
            <div><strong style="color:var(--accent)">3.</strong> Tap <strong>Add</strong> — launches fullscreen like a native app!</div>
          </div>`
        : modeLabel === "mac-safari"
          ? `
          <div class="ui-stat" style="text-align:left; gap:6px; font-size:11px; line-height:1.45;">
            <div><strong style="color:var(--accent)">1.</strong> In Safari's top menu bar, click <strong>File</strong>.</div>
            <div><strong style="color:var(--accent)">2.</strong> Click <strong>Add to Dock…</strong></div>
            <div><strong style="color:var(--accent)">3.</strong> Launch <strong>Re:Start?</strong> anytime as its own dark-mode window!</div>
          </div>`
          : `
          <div class="ui-stat" style="text-align:left; gap:6px; font-size:11px; line-height:1.45;">
            <div><strong style="color:var(--accent)">1.</strong> Open your browser menu (<strong>⋮</strong> in Chrome / Edge).</div>
            <div><strong style="color:var(--accent)">2.</strong> Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</div>
            <div><strong style="color:var(--accent)">3.</strong> Plays fullscreen &amp; caches offline for instant load!</div>
          </div>`;

    const html = `
      <div class="ui-panel ui-pause-panel" role="dialog" aria-label="Install app">
        <div class="ui-kicker">INSTALL AS APP</div>
        <h2 class="ui-heading">PLAY <span class="ui-title-accent">FULLSCREEN</span></h2>
        ${stepsHtml}
        <button type="button" class="ui-btn ui-btn-primary ui-btn-wide" data-action="back">GOT IT</button>
      </div>
    `;
    this.open("settings", html, onBack);
    this.root?.querySelector('[data-action="back"]')?.addEventListener("click", () => {
      this.click(onBack);
    });
  }

  public showLevelSelect(save: SaveData, rooms: RoomData[]): void {
    this.clearResetArm();
    const defaultChapter = getChapterForRoom(Math.max(1, Math.min(rooms.length || 100, save.unlockedUpTo))).id;
    if (this.currentScreen !== "level_select" || this.activeChapter < 1 || this.activeChapter > CHAPTERS.length) {
      this.activeChapter = defaultChapter;
    }

    this.renderLevelSelect(save, rooms);
  }

  private renderLevelSelect(save: SaveData, rooms: RoomData[]): void {
    const ch = CHAPTERS.find((c) => c.id === this.activeChapter) ?? CHAPTERS[0];
    this.setAccent(ch.accent, ch.accentDim);

    const chapterRooms = rooms
      .filter((r) => r.chapter === ch.id)
      .sort((a, b) => a.id - b.id);

    let chCleared = 0;
    let chStars = 0;
    for (const r of chapterRooms) {
      const rec = save.records[r.id];
      if (rec?.cleared) {
        chCleared += 1;
        chStars += Math.max(0, Math.min(3, rec.stars));
      }
    }

    const tabsHtml = CHAPTERS.map((tab) => {
      const active = tab.id === ch.id ? "active" : "";
      return `
        <button
          type="button"
          class="ui-ch-tab ${active}"
          data-chapter="${tab.id}"
          style="--tab-accent: ${tab.accent}; --tab-dim: ${tab.accentDim};"
          aria-pressed="${tab.id === ch.id}"
        >
          <span class="ui-ch-num">CH ${tab.id}</span>
          <span class="ui-ch-tag">${escapeHtml(tab.mechanicTag)}</span>
        </button>
      `;
    }).join("");

    const cardsHtml = chapterRooms.map((room) => {
      const unlocked = room.id <= save.unlockedUpTo || save.settings.unlockAllLevels;
      const rec = save.records[room.id];
      const cleared = Boolean(rec?.cleared);
      const stars = rec?.stars ?? 0;
      const timeText = rec?.bestTime != null ? formatTime(rec.bestTime) : "--:--";
      const deathText = rec?.bestDeaths != null ? `${rec.bestDeaths}d` : "--";

      return `
        <button
          type="button"
          class="ui-lvl-card ${cleared ? "cleared" : ""} ${unlocked ? "" : "locked"}"
          data-room-id="${room.id}"
          ${unlocked ? "" : "disabled"}
          aria-label="Level ${room.id}: ${escapeHtml(room.name)}${unlocked ? "" : " (Locked)"}"
        >
          <div class="ui-lvl-top">
            <span class="ui-lvl-num">${String(room.id).padStart(2, "0")}</span>
            ${
              unlocked
                ? `<span class="ui-lvl-stars">${renderStars(stars)}</span>`
                : `<span class="ui-lvl-lock" aria-hidden="true">LOCK</span>`
            }
          </div>
          <div class="ui-lvl-name">${escapeHtml(room.name)}</div>
          <div class="ui-lvl-meta">
            <span>${unlocked ? timeText : "Locked"}</span>
            <span>${unlocked ? deathText : `Par ${formatTime(room.parTime)}`}</span>
          </div>
        </button>
      `;
    }).join("");

    const html = `
      <div class="ui-panel ui-select-panel" role="dialog" aria-label="Level select">
        <div class="ui-header-row">
          <div>
            <div class="ui-kicker">LEVEL SELECT</div>
            <h2 class="ui-heading">${escapeHtml(ch.name)} <span class="ui-heading-dim">· ${chCleared}/${chapterRooms.length} · ★ ${chStars}/${chapterRooms.length * 3}</span></h2>
          </div>
          <button type="button" class="ui-btn ui-btn-ghost ui-btn-compact" data-action="back">BACK</button>
        </div>

        <div class="ui-ch-tabs" role="tablist" aria-label="Chapters">
          ${tabsHtml}
        </div>

        <div class="ui-lvl-grid">
          ${cardsHtml}
        </div>

        <div class="ui-footer-row">
          <span class="ui-footer-hint">★ Clear · ★★ ≤3 Deaths · ★★★ ≤ Par</span>
        </div>
      </div>
    `;

    this.open("level_select", html, () => this.callbacks.onBackToMenu());

    this.root?.querySelector('[data-action="back"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onBackToMenu());
    });

    this.root?.querySelectorAll<HTMLButtonElement>("[data-chapter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = Number(btn.dataset.chapter);
        if (id >= 1 && id <= CHAPTERS.length && id !== this.activeChapter) {
          this.activeChapter = id;
          this.callbacks.onMenuClickSound();
          this.renderLevelSelect(save, rooms);
        }
      });
    });

    this.root?.querySelectorAll<HTMLButtonElement>("[data-room-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        const roomId = Number(btn.dataset.roomId);
        if (Number.isInteger(roomId) && roomId >= 1) {
          this.click(() => this.callbacks.onSelectLevel(roomId));
        }
      });
    });
  }

  public showPause(
    room: RoomData,
    deaths: number,
    roomTime: number,
    settings: GameSettings,
    inBoss = false
  ): void {
    this.clearResetArm();
    let localSettings: GameSettings = { ...settings };
    const ch = getChapterForRoom(room.id);
    this.setAccent(ch.accent, ch.accentDim);

    const render = (): void => {
      const html = `
        <div class="ui-panel ui-pause-panel" role="dialog" aria-label="Pause menu">
          <div class="ui-kicker">${inBoss ? `BOSS PAUSED · ${escapeHtml(room.name)}` : `PAUSED · CH${ch.id} · Lv ${room.id}`}</div>
          <h2 class="ui-heading">${escapeHtml(room.name)}</h2>

          <div class="ui-stat-strip">
            <div class="ui-stat"><span>TIME</span><strong>${formatTime(roomTime)}</strong></div>
            <div class="ui-stat"><span>DEATHS</span><strong>${deaths}</strong></div>
            <div class="ui-stat"><span>PAR</span><strong>${formatTime(room.parTime)}</strong></div>
          </div>

          <div class="ui-pause-grid">
            <button type="button" class="ui-btn ui-btn-primary" data-action="resume">RESUME</button>
            <button type="button" class="ui-btn ui-btn-secondary" data-action="restart">RESTART [R]</button>
            <button type="button" class="ui-btn ui-btn-warn" data-action="skip">${inBoss ? "SKIP BOSS" : "SKIP LEVEL"}</button>
            <button type="button" class="ui-btn ui-btn-secondary" data-action="levels">LEVEL SELECT</button>
            <button type="button" class="ui-btn ui-btn-secondary ui-btn-wide" data-action="characters">CHARACTERS</button>
            <button type="button" class="ui-btn ui-btn-secondary" data-action="settings">SETTINGS</button>
            <button type="button" class="ui-btn ui-btn-ghost" data-action="menu">MAIN MENU</button>
          </div>

          <div class="ui-quick-toggles">
            <button
              type="button"
              class="ui-toggle-pill ${localSettings.easyMode ? "on" : ""}"
              data-action="toggle-easy"
              aria-pressed="${localSettings.easyMode}"
            >
              <span class="ui-switch" aria-hidden="true"><span class="ui-switch-thumb"></span></span>
              <span>Easy Air Focus (0.58×)</span>
            </button>
            <button
              type="button"
              class="ui-toggle-pill ${localSettings.muted ? "on" : ""}"
              data-action="toggle-mute"
              aria-pressed="${localSettings.muted}"
            >
              <span class="ui-switch" aria-hidden="true"><span class="ui-switch-thumb"></span></span>
              <span>Mute</span>
            </button>
            <button
              type="button"
              class="ui-toggle-pill ${localSettings.practiceSlowMo ? "on" : ""}"
              data-action="toggle-slowmo"
              aria-pressed="${localSettings.practiceSlowMo}"
            >
              <span class="ui-switch" aria-hidden="true"><span class="ui-switch-thumb"></span></span>
              <span>Slow-Mo (0.72×)</span>
            </button>
            <button
              type="button"
              class="ui-toggle-pill ${localSettings.gColorCycle ? "on" : ""}"
              data-action="toggle-colorcycle"
              aria-pressed="${localSettings.gColorCycle}"
            >
              <span class="ui-switch" aria-hidden="true"><span class="ui-switch-thumb"></span></span>
              <span>Color-Cycle BG</span>
            </button>
          </div>
        </div>
      `;

      this.open("pause", html, () => this.callbacks.onResume());

      this.root?.querySelector('[data-action="resume"]')?.addEventListener("click", () => {
        this.click(() => this.callbacks.onResume());
      });
      this.root?.querySelector('[data-action="restart"]')?.addEventListener("click", () => {
        this.click(() => this.callbacks.onRestartRoom());
      });
      this.root?.querySelector('[data-action="skip"]')?.addEventListener("click", () => {
        this.click(() => this.callbacks.onSkipLevel());
      });
      this.root?.querySelector('[data-action="levels"]')?.addEventListener("click", () => {
        this.click(() => this.callbacks.onOpenLevelSelect());
      });
      this.root?.querySelector('[data-action="characters"]')?.addEventListener("click", () => {
        this.click(() => this.callbacks.onOpenLocker());
      });
      this.root?.querySelector('[data-action="settings"]')?.addEventListener("click", () => {
        this.click(() => this.callbacks.onOpenSettings());
      });
      this.root?.querySelector('[data-action="menu"]')?.addEventListener("click", () => {
        this.click(() => this.callbacks.onBackToMenu());
      });
      this.root?.querySelector('[data-action="toggle-easy"]')?.addEventListener("click", () => {
        const next = !localSettings.easyMode;
        localSettings = { ...localSettings, easyMode: next };
        this.callbacks.onMenuClickSound();
        this.callbacks.onSettingChange("easyMode", next);
        render();
      });
      this.root?.querySelector('[data-action="toggle-mute"]')?.addEventListener("click", () => {
        const next = !localSettings.muted;
        localSettings = { ...localSettings, muted: next };
        this.callbacks.onSettingChange("muted", next);
        if (!next) this.callbacks.onMenuClickSound();
        render();
      });
      this.root?.querySelector('[data-action="toggle-slowmo"]')?.addEventListener("click", () => {
        const next = !localSettings.practiceSlowMo;
        localSettings = { ...localSettings, practiceSlowMo: next };
        this.callbacks.onMenuClickSound();
        this.callbacks.onSettingChange("practiceSlowMo", next);
        render();
      });
      this.root?.querySelector('[data-action="toggle-colorcycle"]')?.addEventListener("click", () => {
        const next = !localSettings.gColorCycle;
        localSettings = { ...localSettings, gColorCycle: next };
        this.callbacks.onMenuClickSound();
        this.callbacks.onSettingChange("gColorCycle", next);
        render();
      });
    };

    render();
  }

  public showSettings(
    settings: GameSettings,
    fromMode: GameMode,
    onBack: () => void
  ): void {
    this.clearResetArm();
    let local: GameSettings = { ...settings };
    const fromLabel = fromMode === "paused" ? "PAUSE MENU" : "MAIN MENU";

    const toggleDefs: Array<{
      key: keyof Pick<
        GameSettings,
        | "easyMode"
        | "muted"
        | "crtScanlines"
        | "screenShake"
        | "showTimer"
        | "showDeathEchoes"
        | "showGhostReplay"
        | "sarcasticQuips"
        | "practiceSlowMo"
        | "gColorCycle"
      >;
      label: string;
    }> = [
      { key: "easyMode", label: "Easy Mode (Air Focus 0.58×)" },
      { key: "muted", label: "Mute Audio" },
      { key: "crtScanlines", label: "CRT Scanlines" },
      { key: "screenShake", label: "Screen Shake" },
      { key: "showTimer", label: "Speedrun Timer" },
      { key: "showDeathEchoes", label: "Death Echoes" },
      { key: "showGhostReplay", label: "Best-Run Ghost" },
      { key: "sarcasticQuips", label: "Sarcastic Quips" },
      { key: "practiceSlowMo", label: "Constant Slow-Mo (0.72×)" },
      { key: "gColorCycle", label: "Color-Cycling Background" },
    ];

    let localMobile = sanitizeMobileLayout(local.mobileLayout);

    const togglesHtml = toggleDefs
      .map(
        (t) => `
          <button
            type="button"
            class="ui-setting-toggle ${local[t.key] ? "on" : ""}"
            data-toggle-key="${t.key}"
            aria-pressed="${local[t.key]}"
          >
            <span>${escapeHtml(t.label)}</span>
            <span class="ui-switch" aria-hidden="true"><span class="ui-switch-thumb"></span></span>
          </button>
        `
      )
      .join("");

    const html = `
      <div class="ui-panel ui-settings-panel" role="dialog" aria-label="Settings">
        <div class="ui-header-row">
          <div>
            <div class="ui-kicker">${fromLabel}</div>
            <h2 class="ui-heading">SETTINGS</h2>
          </div>
          <button type="button" class="ui-btn ui-btn-ghost ui-btn-compact" data-action="back">BACK</button>
        </div>

        <div class="ui-sliders">
          <label class="ui-slider-row">
            <div class="ui-slider-meta">
              <span>Music Volume</span>
              <span data-vol-label="musicVolume">${Math.round(local.musicVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value="${Math.round(local.musicVolume * 100)}"
              data-slider-key="musicVolume"
            />
          </label>

          <label class="ui-slider-row">
            <div class="ui-slider-meta">
              <span>SFX Volume</span>
              <span data-vol-label="sfxVolume">${Math.round(local.sfxVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              step="1"
              value="${Math.round(local.sfxVolume * 100)}"
              data-slider-key="sfxVolume"
            />
          </label>
        </div>

        <div class="ui-mobile-section" aria-label="Mobile control layout">
          <div class="ui-mobile-title">
            <span>MOBILE TOUCH LAYOUT</span>
            <button type="button" class="ui-btn ui-btn-ghost ui-btn-compact" data-action="reset-layout">RESET</button>
          </div>
          <div class="ui-sliders">
            <label class="ui-slider-row">
              <div class="ui-slider-meta">
                <span>Button Size</span>
                <span data-mobile-label="scale">${Math.round(localMobile.scale * 100)}%</span>
              </div>
              <input
                type="range"
                min="${MOBILE_LAYOUT_LIMITS.scaleMin}"
                max="${MOBILE_LAYOUT_LIMITS.scaleMax}"
                step="0.05"
                value="${localMobile.scale}"
                data-mobile-slider="scale"
              />
            </label>
            <label class="ui-slider-row">
              <div class="ui-slider-meta">
                <span>Button Opacity</span>
                <span data-mobile-label="opacity">${Math.round(localMobile.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min="${MOBILE_LAYOUT_LIMITS.opacityMin}"
                max="${MOBILE_LAYOUT_LIMITS.opacityMax}"
                step="0.05"
                value="${localMobile.opacity}"
                data-mobile-slider="opacity"
              />
            </label>
          </div>
          <button
            type="button"
            class="ui-setting-toggle ${localMobile.leftHanded ? "on" : ""}"
            data-mobile-toggle="leftHanded"
            aria-pressed="${localMobile.leftHanded}"
          >
            <span>Left-Handed Layout (Swap Sides)</span>
            <span class="ui-switch" aria-hidden="true"><span class="ui-switch-thumb"></span></span>
          </button>
          <div class="ui-footer-hint">Live preview on touch controls · saved automatically</div>
        </div>

        <div class="ui-toggle-grid">
          ${togglesHtml}
        </div>

        <div class="ui-footer-row">
          <button type="button" class="ui-btn ui-btn-danger ui-btn-compact" data-action="reset">
            RESET SAVE
          </button>
          <span class="ui-footer-hint">Settings auto-save instantly</span>
        </div>
      </div>
    `;

    this.open("settings", html, onBack);

    this.root?.querySelector('[data-action="back"]')?.addEventListener("click", () => {
      this.clearResetArm();
      this.click(onBack);
    });

    this.root?.querySelectorAll<HTMLInputElement>("[data-slider-key]").forEach((input) => {
      input.addEventListener("input", () => {
        const key = input.dataset.sliderKey as "musicVolume" | "sfxVolume";
        const val = Math.max(0, Math.min(1, Number(input.value) / 100));
        local = { ...local, [key]: val };
        const label = this.root?.querySelector(`[data-vol-label="${key}"]`);
        if (label) label.textContent = `${Math.round(val * 100)}%`;
        this.callbacks.onSettingChange(key, val);
      });
    });

    this.root?.querySelectorAll<HTMLButtonElement>("[data-toggle-key]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.toggleKey as (typeof toggleDefs)[number]["key"];
        const next = !local[key];
        local = { ...local, [key]: next };
        btn.classList.toggle("on", next);
        btn.setAttribute("aria-pressed", String(next));
        this.callbacks.onSettingChange(key, next);
        if (key !== "muted" || !next) this.callbacks.onMenuClickSound();
      });
    });

    const commitMobileLayout = (next: typeof localMobile): void => {
      localMobile = next;
      local = { ...local, mobileLayout: { ...next } as GameSettings["mobileLayout"] };
      this.callbacks.onSettingChange("mobileLayout", { ...next });
    };

    this.root?.querySelectorAll<HTMLInputElement>("[data-mobile-slider]").forEach((input) => {
      input.addEventListener("input", () => {
        const key = input.dataset.mobileSlider as "scale" | "opacity";
        const raw = Number(input.value);
        const val = Number.isFinite(raw) ? raw : DEFAULT_MOBILE_LAYOUT[key];
        const next = sanitizeMobileLayout({ ...localMobile, [key]: val });
        commitMobileLayout(next);
        const label = this.root?.querySelector(`[data-mobile-label="${key}"]`);
        if (label) {
          label.textContent =
            key === "scale"
              ? `${Math.round(next.scale * 100)}%`
              : `${Math.round(next.opacity * 100)}%`;
        }
      });
    });

    this.root
      ?.querySelector<HTMLButtonElement>("[data-mobile-toggle]")
      ?.addEventListener("click", (e) => {
        const btn = e.currentTarget as HTMLButtonElement;
        const key = btn.dataset.mobileToggle as "leftHanded";
        const next = sanitizeMobileLayout({ ...localMobile, [key]: !localMobile[key] });
        commitMobileLayout(next);
        btn.classList.toggle("on", next[key]);
        btn.setAttribute("aria-pressed", String(next[key]));
        this.callbacks.onMenuClickSound();
      });

    this.root?.querySelector('[data-action="reset-layout"]')?.addEventListener("click", () => {
      const next = sanitizeMobileLayout(DEFAULT_MOBILE_LAYOUT);
      commitMobileLayout(next);
      this.callbacks.onMenuClickSound();
      const scaleInput = this.root?.querySelector<HTMLInputElement>('[data-mobile-slider="scale"]');
      const opacityInput = this.root?.querySelector<HTMLInputElement>('[data-mobile-slider="opacity"]');
      if (scaleInput) scaleInput.value = String(next.scale);
      if (opacityInput) opacityInput.value = String(next.opacity);
      const scaleLabel = this.root?.querySelector('[data-mobile-label="scale"]');
      const opacityLabel = this.root?.querySelector('[data-mobile-label="opacity"]');
      if (scaleLabel) scaleLabel.textContent = `${Math.round(next.scale * 100)}%`;
      if (opacityLabel) opacityLabel.textContent = `${Math.round(next.opacity * 100)}%`;
      const leftBtn = this.root?.querySelector<HTMLButtonElement>("[data-mobile-toggle]");
      if (leftBtn) {
        leftBtn.classList.toggle("on", next.leftHanded);
        leftBtn.setAttribute("aria-pressed", String(next.leftHanded));
      }
    });

    const resetBtn = this.root?.querySelector<HTMLButtonElement>('[data-action="reset"]');
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        if (!this.resetArmed) {
          this.resetArmed = true;
          resetBtn.textContent = "CONFIRM RESET?";
          resetBtn.classList.add("armed");
          this.callbacks.onMenuClickSound();
          this.resetTimer = window.setTimeout(() => {
            this.resetArmed = false;
            resetBtn.textContent = "RESET SAVE";
            resetBtn.classList.remove("armed");
            this.resetTimer = null;
          }, 4000);
          return;
        }

        this.clearResetArm();
        this.callbacks.onMenuClickSound();
        this.callbacks.onResetProgress();
        resetBtn.textContent = "SAVE RESET";
        resetBtn.classList.remove("armed");
        resetBtn.disabled = true;
        window.setTimeout(() => {
          if (resetBtn.isConnected) {
            resetBtn.textContent = "RESET SAVE";
            resetBtn.disabled = false;
          }
        }, 1500);
      });
    }
  }

  public showChapterClear(
    chapter: ChapterDef,
    nextChapter: ChapterDef | null,
    chapterDeaths: number,
    chapterTime: number,
    quip: string
  ): void {
    this.clearResetArm();
    this.setAccent(chapter.accent, chapter.accentDim);

    const html = `
      <div class="ui-panel ui-clear-panel" role="dialog" aria-label="Chapter complete">
        <div class="ui-kicker">CHAPTER ${chapter.id} CLEAR</div>
        <h2 class="ui-title ui-title-sm">${escapeHtml(chapter.name)}</h2>
        <p class="ui-quip">“${escapeHtml(quip)}”</p>

        <div class="ui-stat-strip">
          <div class="ui-stat"><span>CHAPTER TIME</span><strong>${formatTime(chapterTime)}</strong></div>
          <div class="ui-stat"><span>DEATHS</span><strong>${chapterDeaths}</strong></div>
          <div class="ui-stat"><span>NEXT</span><strong>${nextChapter ? `CH ${nextChapter.id}` : "FINALE"}</strong></div>
        </div>

        <div class="ui-clear-actions">
          ${
            nextChapter
              ? `<button type="button" class="ui-btn ui-btn-primary ui-btn-wide" data-action="next" style="--btn-accent: ${nextChapter.accent};">
                   <span class="ui-btn-label">NEXT CHAPTER</span>
                   <span class="ui-btn-badge">${escapeHtml(nextChapter.name)}</span>
                 </button>`
              : ""
          }
          <div class="ui-btn-row">
            <button type="button" class="ui-btn ui-btn-secondary" data-action="levels">LEVEL SELECT</button>
            <button type="button" class="ui-btn ui-btn-ghost" data-action="menu">MAIN MENU</button>
          </div>
        </div>
      </div>
    `;

    this.open("chapter_clear", html, () => this.callbacks.onBackToMenu());

    this.root?.querySelector('[data-action="next"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onNextChapter());
    });
    this.root?.querySelector('[data-action="levels"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onOpenLevelSelect());
    });
    this.root?.querySelector('[data-action="menu"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onBackToMenu());
    });
  }

  public showVictory(save: SaveData): void {
    this.clearResetArm();
    this.setAccent("#ffb800", "rgba(255, 184, 0, 0.2)");
    const totals = countTotals(save, 100);

    const html = `
      <div class="ui-panel ui-victory-panel" role="dialog" aria-label="Campaign victory">
        <div class="ui-kicker">${totals.cleared}/100 ROOMS · A:GAIN LOOP COMPLETE</div>
        <h2 class="ui-title">VICTORY</h2>
        <p class="ui-quip">The A:Gain Engine defeated. Loop back to Chapter 1, legend.</p>

        <div class="ui-stat-strip ui-stat-strip-gold">
          <div class="ui-stat"><span>TOTAL TIME</span><strong>${formatTime(save.totalTime)}</strong></div>
          <div class="ui-stat"><span>TOTAL DEATHS</span><strong>${save.totalDeaths}</strong></div>
          <div class="ui-stat"><span>STARS</span><strong>★ ${totals.stars}/300</strong></div>
          <div class="ui-stat" style="grid-column: 1 / -1;"><span>MATES</span><strong>${save.rescuedPips.length}/20</strong></div>
        </div>

        <div class="ui-clear-actions">
          <div class="ui-btn-row">
            <button type="button" class="ui-btn ui-btn-primary" data-action="levels">LEVEL SELECT</button>
            <button type="button" class="ui-btn ui-btn-secondary" data-action="replay">A:GAIN — LOOP TO CH.1</button>
          </div>
          <button type="button" class="ui-btn ui-btn-ghost ui-btn-compact" data-action="menu">MAIN MENU</button>
        </div>
      </div>
    `;

    this.open("victory", html, () => this.callbacks.onBackToMenu());

    this.root?.querySelector('[data-action="levels"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onOpenLevelSelect());
    });
    this.root?.querySelector('[data-action="replay"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onStartNew());
    });
    this.root?.querySelector('[data-action="menu"]')?.addEventListener("click", () => {
      this.click(() => this.callbacks.onBackToMenu());
    });
  }

  private stopLockerAnim(): void {
    if (this.lockerRafId !== null) {
      window.cancelAnimationFrame(this.lockerRafId);
      this.lockerRafId = null;
    }
  }

  private drawLockerHero(canvas: HTMLCanvasElement, charId: string, frame: PlayerAnimFrame): void {
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const char = getCharacterById(charId);
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;

    // Soft radial aura tinted with the character accent.
    const aura = ctx.createRadialGradient(w / 2, h * 0.6, 2, w / 2, h * 0.6, w * 0.5);
    aura.addColorStop(0, hexToRgba(char.accent, 0.38));
    aura.addColorStop(0.55, hexToRgba(char.accent, 0.12));
    aura.addColorStop(1, hexToRgba(char.accent, 0));
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, w, h);

    // Ground shadow so the sprite feels planted.
    ctx.fillStyle = hexToRgba(char.accent, 0.22);
    ctx.beginPath();
    ctx.ellipse(w / 2, h - 8, w * 0.24, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const sprite = getCharacterSprite(charId, frame, true);
    const scale = 4;
    const dw = sprite.width * scale;
    const dh = sprite.height * scale;
    const dx = Math.round((w - dw) / 2);
    const dy = frame === "dash" ? Math.round((h - dh) / 2) : h - dh - 10;
    ctx.drawImage(sprite, dx, dy, dw, dh);
  }

  private startLockerAnim(canvas: HTMLCanvasElement, charId: string): void {
    this.stopLockerAnim();
    const frames: PlayerAnimFrame[] = ["idle", "run1", "run2", "air", "dash"];
    let index = 0;
    this.drawLockerHero(canvas, charId, frames[index]);
    let last = performance.now();

    const tick = (now: number): void => {
      if (!canvas.isConnected) {
        this.lockerRafId = null;
        return;
      }
      if (now - last >= 350) {
        last = now;
        index = (index + 1) % frames.length;
        this.drawLockerHero(canvas, charId, frames[index]);
      }
      this.lockerRafId = window.requestAnimationFrame(tick);
    };

    this.lockerRafId = window.requestAnimationFrame(tick);
  }

  private paintLockerThumbs(): void {
    this.root?.querySelectorAll<HTMLCanvasElement>("[data-char-thumb]").forEach((canvas) => {
      const charId = canvas.dataset.charThumb;
      if (!charId) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const sprite = getCharacterSprite(charId, "idle", true);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      const scale = Math.max(
        1,
        Math.floor(Math.min(canvas.width / sprite.width, canvas.height / sprite.height))
      );
      const dw = sprite.width * scale;
      const dh = sprite.height * scale;
      ctx.drawImage(sprite, Math.round((canvas.width - dw) / 2), canvas.height - dh, dw, dh);
    });
  }

  private refreshLockerCards(): void {
    const save = this.lockerSave;
    if (!save) return;
    const stats = computeCharacterStats(save);
    this.root?.querySelectorAll<HTMLButtonElement>("[data-char-id]").forEach((card) => {
      const id = card.dataset.charId;
      if (!id) return;
      const unlocked = isCharacterUnlocked(id, save, stats);
      const equipped = id === this.lockerEquippedId;
      const selected = id === this.lockerPreviewId;
      card.classList.toggle("selected", selected);
      card.classList.toggle("equipped", equipped);
      card.classList.toggle("locked", !unlocked);
      card.setAttribute("aria-pressed", String(selected));
      const badge = card.querySelector(".ui-char-badge");
      if (badge) {
        badge.textContent = equipped
          ? "EQUIPPED"
          : unlocked
            ? "READY"
            : getCharacterProgressText(id, save, stats);
      }
    });
  }

  private updateLockerHero(): void {
    const save = this.lockerSave;
    if (!save) return;
    const stats = computeCharacterStats(save);
    const char = getCharacterById(this.lockerPreviewId);
    const unlocked = isCharacterUnlocked(char.id, save, stats);
    const equipped = this.lockerEquippedId === char.id;
    const progress = getCharacterProgressText(char.id, save, stats);

    const panel = this.root?.querySelector<HTMLElement>(".ui-locker-panel");
    if (panel) {
      panel.style.setProperty("--char-accent", char.accent);
      panel.style.setProperty("--char-accent-dim", hexToRgba(char.accent, 0.18));
      panel.style.setProperty("--char-secondary", char.secondary);
    }

    const setText = (selector: string, text: string): void => {
      const el = this.root?.querySelector(selector);
      if (el) el.textContent = text;
    };
    setText(".ui-locker-name", char.name);
    setText(".ui-locker-tagline", char.tagline);
    setText(".ui-char-cat", categoryLabel(char.category));
    setText(".ui-locker-progress", progress);
    this.root?.querySelector(".ui-locker-progress")?.classList.toggle("unlocked", unlocked);

    const swatch = this.root?.querySelector<HTMLElement>(".ui-locker-swatch");
    if (swatch) {
      swatch.style.setProperty("--swatch", char.trailColor);
      swatch.title = `Trail color: ${char.trailColor}`;
    }

    const action = this.root?.querySelector<HTMLButtonElement>('[data-action="equip"]');
    if (action) {
      if (equipped) {
        action.textContent = "EQUIPPED";
        action.disabled = true;
        action.className = "ui-btn ui-btn-secondary ui-btn-wide ui-locker-action";
      } else if (unlocked) {
        action.textContent = "EQUIP";
        action.disabled = false;
        action.className = "ui-btn ui-btn-primary ui-btn-wide ui-locker-action";
      } else {
        action.textContent = `LOCKED · ${char.unlockHint}`;
        action.disabled = true;
        action.className = "ui-btn ui-btn-ghost ui-btn-wide ui-locker-action";
      }
    }

    this.refreshLockerCards();

    const canvas = this.root?.querySelector<HTMLCanvasElement>(".ui-locker-canvas");
    if (canvas) this.startLockerAnim(canvas, char.id);
  }

  public showCharacterLocker(save: SaveData, onBack: () => void): void {
    this.clearResetArm();
    this.lockerSave = save;
    this.lockerEquippedId = getCharacterById(save.selectedCharacterId).id;
    this.lockerPreviewId = this.lockerEquippedId;

    const stats = computeCharacterStats(save);
    const unlockedCount = CHARACTERS.filter((c) => isCharacterUnlocked(c.id, save, stats)).length;
    const preview = getCharacterById(this.lockerPreviewId);
    const previewUnlocked = isCharacterUnlocked(preview.id, save, stats);
    const previewProgress = getCharacterProgressText(preview.id, save, stats);
    this.setAccent(preview.accent, hexToRgba(preview.accent, 0.18));

    const cardsHtml = CHARACTERS.map((c) => {
      const unlocked = isCharacterUnlocked(c.id, save, stats);
      const equipped = c.id === this.lockerEquippedId;
      const selected = c.id === this.lockerPreviewId;
      const badge = equipped
        ? "EQUIPPED"
        : unlocked
          ? "READY"
          : getCharacterProgressText(c.id, save, stats);
      return `
        <button
          type="button"
          class="ui-char-card ${selected ? "selected" : ""} ${equipped ? "equipped" : ""} ${unlocked ? "" : "locked"}"
          data-char-id="${c.id}"
          style="--char-accent: ${c.accent}; --char-accent-dim: ${hexToRgba(c.accent, 0.18)};"
          aria-pressed="${selected}"
          aria-label="${escapeHtml(c.name)}${unlocked ? "" : " (Locked)"}"
        >
          <canvas class="ui-char-thumb" width="48" height="48" data-char-thumb="${c.id}" aria-hidden="true"></canvas>
          <span class="ui-char-name">${escapeHtml(c.name)}</span>
          <span class="ui-char-badge">${escapeHtml(badge)}</span>
        </button>
      `;
    }).join("");

    const actionClass = previewUnlocked
      ? this.lockerEquippedId === preview.id
        ? "ui-btn-secondary"
        : "ui-btn-primary"
      : "ui-btn-ghost";
    const actionLabel =
      this.lockerEquippedId === preview.id
        ? "EQUIPPED"
        : previewUnlocked
          ? "EQUIP"
          : `LOCKED · ${preview.unlockHint}`;

    const html = `
      <div class="ui-panel ui-locker-panel" role="dialog" aria-label="Character locker"
           style="--char-accent: ${preview.accent}; --char-accent-dim: ${hexToRgba(preview.accent, 0.18)}; --char-secondary: ${preview.secondary};">
        <div class="ui-header-row">
          <div>
            <div class="ui-kicker">CHARACTER LOCKER <span class="ui-heading-dim">· MATES ${save.rescuedPips.length}/20</span></div>
            <h2 class="ui-heading">SKINS <span class="ui-heading-dim">· ${unlockedCount}/${CHARACTERS.length} UNLOCKED</span></h2>
          </div>
          <button type="button" class="ui-btn ui-btn-ghost ui-btn-compact" data-action="back">BACK</button>
        </div>

        <div class="ui-locker-hero">
          <div class="ui-locker-preview-box">
            <canvas class="ui-locker-canvas" width="96" height="96" aria-hidden="true"></canvas>
          </div>
          <div class="ui-locker-info">
            <div class="ui-locker-meta">
              <span class="ui-char-cat">${categoryLabel(preview.category)}</span>
              <span class="ui-locker-swatch" style="--swatch: ${preview.trailColor};" title="Trail color: ${preview.trailColor}" aria-hidden="true"></span>
              <span class="ui-locker-progress ${previewUnlocked ? "unlocked" : ""}">${escapeHtml(previewProgress)}</span>
            </div>
            <h3 class="ui-locker-name">${escapeHtml(preview.name)}</h3>
            <p class="ui-locker-tagline">${escapeHtml(preview.tagline)}</p>
            <button type="button" class="ui-btn ${actionClass} ui-btn-wide ui-locker-action" data-action="equip" ${previewUnlocked && this.lockerEquippedId !== preview.id ? "" : "disabled"}>${escapeHtml(actionLabel)}</button>
          </div>
        </div>

        <div class="ui-locker-grid" role="group" aria-label="Characters">
          ${cardsHtml}
        </div>
      </div>
    `;

    this.open("locker", html, onBack);

    this.root?.querySelector('[data-action="back"]')?.addEventListener("click", () => {
      this.click(onBack);
    });

    this.root?.querySelector('[data-action="equip"]')?.addEventListener("click", () => {
      const currentSave = this.lockerSave;
      if (!currentSave) return;
      const currentStats = computeCharacterStats(currentSave);
      if (this.lockerPreviewId === this.lockerEquippedId) return;
      if (!isCharacterUnlocked(this.lockerPreviewId, currentSave, currentStats)) return;
      this.callbacks.onMenuClickSound();
      this.lockerEquippedId = this.lockerPreviewId;
      this.callbacks.onSelectCharacter(this.lockerPreviewId);
      this.updateLockerHero();
    });

    this.root?.querySelectorAll<HTMLButtonElement>("[data-char-id]").forEach((card) => {
      card.addEventListener("click", () => {
        const id = card.dataset.charId;
        if (!id) return;
        this.callbacks.onMenuClickSound();
        if (id === this.lockerPreviewId) return;
        this.lockerPreviewId = id;
        this.updateLockerHero();
      });
    });

    this.paintLockerThumbs();
    const canvas = this.root?.querySelector<HTMLCanvasElement>(".ui-locker-canvas");
    if (canvas) this.startLockerAnim(canvas, preview.id);
  }

  public hide(): void {
    this.clearResetArm();
    this.stopLockerAnim();
    this.isVisible = false;
    this.currentScreen = "hidden";
    this.escapeAction = null;
    if (this.root) {
      this.root.classList.add("hidden");
      this.root.innerHTML = "";
    }
    this.container?.classList.remove("overlay-open");
    document.body.classList.remove("overlay-open");
    this.canvas?.focus({ preventScroll: true });
  }

  public destroy(): void {
    this.clearResetArm();
    this.stopLockerAnim();
    window.removeEventListener("keydown", this.onKeyDown, { capture: true });
  }
}
