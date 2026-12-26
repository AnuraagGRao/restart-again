/**
 * Precision Input Handler (Kei OS)
 * Unified Keyboard & Gamepad polling with timestamped input buffering.
 */

export class InputManager {
  private keysDown: Set<string> = new Set();
  private keysJustPressed: Set<string> = new Set();
  private keysJustReleased: Set<string> = new Set();

  public jumpBufferTimer = 0; // Seconds remaining for buffered jump
  public parryBufferTimer = 0; // Seconds remaining for buffered parry
  public swipeDashDir: { x: number; y: number } | null = null;
  private swipeOrigin: { id: number; x: number; y: number; fired: boolean } | null = null;

  constructor() {
    window.addEventListener("keydown", (e) => {
      // Prevent browser scrolling with Space / Arrow keys
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        e.preventDefault();
      }
      this.setVirtualKey(e.code, true);
    });

    window.addEventListener("keyup", (e) => {
      this.setVirtualKey(e.code, false);
    });

    // Never leave a virtual touch key stuck if the app loses focus mid-press.
    const releaseAllTouchButtons = (): void => {
      document
        .querySelectorAll<HTMLElement>("[data-virtual-key].pressed")
        .forEach((btn) => btn.classList.remove("pressed"));
      const joy = document.getElementById("touch-joystick");
      const knob = document.getElementById("touch-joystick-knob");
      joy?.classList.remove("active");
      if (knob) knob.style.transform = "translate3d(0px, 0px, 0px)";
      this.clearAll();
    };
    window.addEventListener("blur", releaseAllTouchButtons);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) releaseAllTouchButtons();
    });

    this.bindTouchControls();
    this.bindVirtualJoystick();
    this.bindSwipeToDash();
  }

  /** Virtual floating thumbstick replacing the 4-button D-pad on mobile. */
  private bindVirtualJoystick(): void {
    const pad = document.getElementById("touch-joystick");
    const knob = document.getElementById("touch-joystick-knob");
    if (!pad || !knob) return;

    let activePointerId: number | null = null;
    const setDirs = (left: boolean, right: boolean, up: boolean, down: boolean) => {
      this.setVirtualKey("ArrowLeft", left);
      this.setVirtualKey("ArrowRight", right);
      this.setVirtualKey("ArrowUp", up);
      this.setVirtualKey("ArrowDown", down);
    };

    const updateFromPoint = (clientX: number, clientY: number) => {
      const rect = pad.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxRadius = Math.max(24, rect.width * 0.34);
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        const s = maxRadius / dist;
        dx *= s;
        dy *= s;
      }
      knob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
      const nx = dx / maxRadius;
      const ny = dy / maxRadius;
      // Tight X deadzone for snappy horizontal control; wider Y deadzone avoids accidental Up/Down
      setDirs(nx < -0.22, nx > 0.22, ny < -0.52, ny > 0.52);
    };

    const endStick = (e: PointerEvent) => {
      if (activePointerId !== e.pointerId) return;
      activePointerId = null;
      pad.classList.remove("active");
      knob.style.transform = "translate3d(0px, 0px, 0px)";
      setDirs(false, false, false, false);
    };

    pad.addEventListener("pointerdown", (e) => {
      if (document.body.classList.contains("overlay-open")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      activePointerId = e.pointerId;
      try {
        pad.setPointerCapture?.(e.pointerId);
      } catch {
        // Ignore iOS Safari InvalidStateError on multi-touch capture
      }
      pad.classList.add("active");
      updateFromPoint(e.clientX, e.clientY);
    });

    pad.addEventListener("pointermove", (e) => {
      if (activePointerId !== e.pointerId) return;
      e.preventDefault();
      updateFromPoint(e.clientX, e.clientY);
    });

    pad.addEventListener("pointerup", endStick);
    pad.addEventListener("pointercancel", endStick);
    pad.addEventListener("lostpointercapture", endStick);
    pad.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  /** 8-way directional swipe-to-dash on the right side of the game canvas (mobile). */
  private bindSwipeToDash(): void {
    const container = document.getElementById("game-container");
    if (!container) return;

    const snap8 = (dx: number, dy: number): { x: number; y: number } => {
      const ang = Math.atan2(dy, dx);
      const octant = Math.round(ang / (Math.PI / 4));
      const a = octant * (Math.PI / 4);
      const sx = Math.abs(Math.cos(a)) < 0.2 ? 0 : Math.sign(Math.cos(a));
      const sy = Math.abs(Math.sin(a)) < 0.2 ? 0 : Math.sign(Math.sin(a));
      const len = Math.hypot(sx, sy) || 1;
      return { x: sx / len, y: sy / len };
    };

    container.addEventListener("pointerdown", (e) => {
      if (document.body.classList.contains("overlay-open")) return;
      if (e.pointerType !== "touch" && e.pointerType !== "pen") return;
      if (e.clientX < window.innerWidth * 0.42) return;
      this.swipeOrigin = { id: e.pointerId, x: e.clientX, y: e.clientY, fired: false };
    });

    container.addEventListener("pointermove", (e) => {
      const s = this.swipeOrigin;
      if (!s || s.id !== e.pointerId || s.fired) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.hypot(dx, dy) >= 22) {
        s.fired = true;
        this.swipeDashDir = snap8(dx, dy);
      }
    });

    const endSwipe = (e: PointerEvent) => {
      if (this.swipeOrigin?.id === e.pointerId) {
        this.swipeOrigin = null;
      }
    };
    container.addEventListener("pointerup", endSwipe);
    container.addEventListener("pointercancel", endSwipe);
  }

  /** Unified key state for physical keyboard and on-screen touch buttons. */
  public setVirtualKey(code: string, isDown: boolean): void {
    if (isDown) {
      if (!this.keysDown.has(code)) {
        this.keysJustPressed.add(code);
        if (code === "Space" || code === "KeyZ") {
          this.jumpBufferTimer = 0.12; // 120ms buffer window
        }
        if (code === "KeyC" || code === "KeyJ") {
          this.parryBufferTimer = 0.1; // 100ms parry buffer
        }
      }
      this.keysDown.add(code);
    } else if (this.keysDown.has(code)) {
      this.keysDown.delete(code);
      this.keysJustReleased.add(code);
    }
  }

  private bindTouchControls(): void {
    const buttons = document.querySelectorAll<HTMLElement>("[data-virtual-key]");
    buttons.forEach((btn) => {
      const code = btn.dataset.virtualKey;
      if (!code) return;

      // Track which pointers are currently holding this button so releasing one
      // finger can never cancel another finger still held on the same control.
      const activePointers = new Set<number>();

      const press = (e: PointerEvent) => {
        if (document.body.classList.contains("overlay-open")) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        e.preventDefault();
        activePointers.add(e.pointerId);
        try {
          btn.setPointerCapture?.(e.pointerId);
        } catch {
          // iOS Safari can throw InvalidStateError on multi-touch pointer capture.
        }
        btn.classList.add("pressed");
        this.setVirtualKey(code, true);
      };
      const release = (e: PointerEvent) => {
        if (activePointers.size > 0 && !activePointers.has(e.pointerId)) return;
        activePointers.delete(e.pointerId);
        if (e.cancelable) e.preventDefault();
        if (activePointers.size === 0) {
          btn.classList.remove("pressed");
          this.setVirtualKey(code, false);
        }
      };
      const releaseAll = () => {
        activePointers.clear();
        btn.classList.remove("pressed");
        this.setVirtualKey(code, false);
      };

      btn.addEventListener("pointerdown", press);
      btn.addEventListener("pointerup", release);
      btn.addEventListener("pointercancel", release);
      btn.addEventListener("lostpointercapture", release);
      // Legacy touch fallback only when Pointer Events are unavailable.
      if (typeof window.PointerEvent === "undefined") {
        btn.addEventListener(
          "touchstart",
          (e) => {
            if (e.cancelable) e.preventDefault();
            activePointers.add(-1);
            btn.classList.add("pressed");
            this.setVirtualKey(code, true);
          },
          { passive: false }
        );
        btn.addEventListener("touchend", releaseAll, { passive: true });
        btn.addEventListener("touchcancel", releaseAll, { passive: true });
      }
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
    });
  }

  public update(dt: number): void {
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }
    if (this.parryBufferTimer > 0) {
      this.parryBufferTimer = Math.max(0, this.parryBufferTimer - dt);
    }
  }

  public endFrame(): void {
    this.keysJustPressed.clear();
    this.keysJustReleased.clear();
  }

  public get moveX(): number {
    let x = 0;
    if (this.keysDown.has("ArrowLeft") || this.keysDown.has("KeyA")) x -= 1;
    if (this.keysDown.has("ArrowRight") || this.keysDown.has("KeyD")) x += 1;
    return x;
  }

  public get moveY(): number {
    let y = 0;
    if (this.keysDown.has("ArrowUp") || this.keysDown.has("KeyW")) y -= 1;
    if (this.keysDown.has("ArrowDown") || this.keysDown.has("KeyS")) y += 1;
    return y;
  }

  public get jumpHeld(): boolean {
    return this.keysDown.has("Space") || this.keysDown.has("KeyZ");
  }

  public get jumpJustPressed(): boolean {
    return (
      this.keysJustPressed.has("Space") || 
      this.keysJustPressed.has("KeyZ") || 
      this.jumpBufferTimer > 0
    );
  }

  public consumeJumpBuffer(): void {
    this.jumpBufferTimer = 0;
    this.keysJustPressed.delete("Space");
    this.keysJustPressed.delete("KeyZ");
  }

  public get dashJustPressed(): boolean {
    return (
      Boolean(this.swipeDashDir) ||
      this.keysJustPressed.has("ShiftLeft") ||
      this.keysJustPressed.has("ShiftRight") ||
      this.keysJustPressed.has("KeyX") ||
      this.keysJustPressed.has("KeyK")
    );
  }

  public consumeSwipeDashDir(): { x: number; y: number } | null {
    const dir = this.swipeDashDir;
    this.swipeDashDir = null;
    return dir;
  }

  public get parryJustPressed(): boolean {
    return (
      this.keysJustPressed.has("KeyC") ||
      this.keysJustPressed.has("KeyJ") ||
      this.parryBufferTimer > 0
    );
  }

  public consumeParryBuffer(): void {
    this.parryBufferTimer = 0;
    this.keysJustPressed.delete("KeyC");
    this.keysJustPressed.delete("KeyJ");
  }

  public get restartJustPressed(): boolean {
    return this.keysJustPressed.has("KeyR");
  }

  public get pauseJustPressed(): boolean {
    return this.keysJustPressed.has("Escape") || this.keysJustPressed.has("KeyP");
  }

  public get muteJustPressed(): boolean {
    return this.keysJustPressed.has("KeyM");
  }

  public clearAll(): void {
    this.keysDown.clear();
    this.keysJustPressed.clear();
    this.keysJustReleased.clear();
    this.jumpBufferTimer = 0;
    this.parryBufferTimer = 0;
    this.swipeDashDir = null;
    this.swipeOrigin = null;
  }
}

export const Input = new InputManager();

