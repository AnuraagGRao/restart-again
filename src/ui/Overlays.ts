import {
  CHAPTERS,
  ChapterDef,
  GameMode,
  GameSettings,
  RoomData,
  SaveData,
  getChapterForRoom,
} from "../engine/Types.ts";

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
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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
  private currentScreen: "hidden" | "menu" | "level_select" | "pause" | "settings" | "chapter_clear" | "victory" = "hidden";
  private escapeAction: (() => void) | null = null;
  private activeChapter = 1;
  private resetArmed = false;
  private resetTimer: number | null = null;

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
    screen: "menu" | "level_select" | "pause" | "settings" | "chapter_clear" | "victory",
    html: string,
    escapeAction: (() => void) | null
  ): void {
    if (!this.root) return;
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

    this.setAccent(continueChapter.accent, continueChapter.accentDim);

    const html = `
      <div class="ui-panel ui-menu-panel" role="dialog" aria-label="Main menu">
        <div class="ui-kicker">50 PRECISION TRAP ROOMS · 5 CHAPTERS</div>
        <h1 class="ui-title">RE:START <span class="ui-title-accent">A:GAIN?</span></h1>

        <div class="ui-menu-actions">
          <button type="button" class="ui-btn ui-btn-primary ui-btn-wide" data-action="play">
            <span class="ui-btn-label">${hasProgress ? "CONTINUE" : "PLAY"}</span>
            <span class="ui-btn-badge">CH${continueChapter.id} · Lv ${continueRoomId}</span>
          </button>

          <div class="ui-btn-row">
            <button type="button" class="ui-btn ui-btn-secondary" data-action="levels">
              <span class="ui-btn-label">LEVEL SELECT</span>
              <span class="ui-btn-sub">${totals.cleared}/${totalRooms} · ★ ${totals.stars}</span>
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
    const defaultChapter = getChapterForRoom(Math.max(1, Math.min(rooms.length || 50, save.unlockedUpTo))).id;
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
          <button
            type="button"
            class="ui-toggle-pill ${save.settings.unlockAllLevels ? "on" : ""}"
            data-action="toggle-unlock"
            aria-pressed="${save.settings.unlockAllLevels}"
          >
            <span class="ui-switch" aria-hidden="true"><span class="ui-switch-thumb"></span></span>
            <span>Unlock All</span>
          </button>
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

    this.root?.querySelector('[data-action="toggle-unlock"]')?.addEventListener("click", () => {
      const next = !save.settings.unlockAllLevels;
      const nextSave: SaveData = {
        ...save,
        settings: { ...save.settings, unlockAllLevels: next },
      };
      this.callbacks.onMenuClickSound();
      this.callbacks.onSettingChange("unlockAllLevels", next);
      this.renderLevelSelect(nextSave, rooms);
    });
  }

  public showPause(
    room: RoomData,
    deaths: number,
    roomTime: number,
    settings: GameSettings
  ): void {
    this.clearResetArm();
    let localSettings: GameSettings = { ...settings };
    const ch = getChapterForRoom(room.id);
    this.setAccent(ch.accent, ch.accentDim);

    const render = (): void => {
      const html = `
        <div class="ui-panel ui-pause-panel" role="dialog" aria-label="Pause menu">
          <div class="ui-kicker">PAUSED · CH${ch.id} · Lv ${room.id}</div>
          <h2 class="ui-heading">${escapeHtml(room.name)}</h2>

          <div class="ui-stat-strip">
            <div class="ui-stat"><span>TIME</span><strong>${formatTime(roomTime)}</strong></div>
            <div class="ui-stat"><span>DEATHS</span><strong>${deaths}</strong></div>
            <div class="ui-stat"><span>PAR</span><strong>${formatTime(room.parTime)}</strong></div>
          </div>

          <div class="ui-pause-grid">
            <button type="button" class="ui-btn ui-btn-primary" data-action="resume">RESUME</button>
            <button type="button" class="ui-btn ui-btn-secondary" data-action="restart">RESTART [R]</button>
            <button type="button" class="ui-btn ui-btn-warn" data-action="skip">SKIP LEVEL</button>
            <button type="button" class="ui-btn ui-btn-secondary" data-action="levels">LEVEL SELECT</button>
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
        | "unlockAllLevels"
        | "practiceSlowMo"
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
      { key: "unlockAllLevels", label: "Unlock All Levels" },
      { key: "practiceSlowMo", label: "Constant Slow-Mo (0.72×)" },
    ];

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
    const totals = countTotals(save, 50);

    const html = `
      <div class="ui-panel ui-victory-panel" role="dialog" aria-label="Campaign victory">
        <div class="ui-kicker">${totals.cleared}/50 ROOMS · CAMPAIGN CLEARED</div>
        <h2 class="ui-title">VICTORY</h2>
        <p class="ui-quip">Kernel Panic defeated. Actual legend status.</p>

        <div class="ui-stat-strip ui-stat-strip-gold">
          <div class="ui-stat"><span>TOTAL TIME</span><strong>${formatTime(save.totalTime)}</strong></div>
          <div class="ui-stat"><span>TOTAL DEATHS</span><strong>${save.totalDeaths}</strong></div>
          <div class="ui-stat"><span>STARS</span><strong>★ ${totals.stars}/150</strong></div>
        </div>

        <div class="ui-clear-actions">
          <div class="ui-btn-row">
            <button type="button" class="ui-btn ui-btn-primary" data-action="levels">LEVEL SELECT</button>
            <button type="button" class="ui-btn ui-btn-secondary" data-action="replay">PLAY AGAIN</button>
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

  public hide(): void {
    this.clearResetArm();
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
    window.removeEventListener("keydown", this.onKeyDown, { capture: true });
  }
}
