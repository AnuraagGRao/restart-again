export type HapticPreset = "dash" | "parry" | "spring" | "crusher" | "death" | "clear";

interface RumbleSpec {
  duration: number;
  strong: number;
  weak: number;
  vibrate: number | number[];
}

const PRESETS: Record<HapticPreset, RumbleSpec> = {
  dash: { duration: 45, strong: 0.12, weak: 0.25, vibrate: 12 },
  parry: { duration: 95, strong: 0.65, weak: 0.9, vibrate: [18, 22, 32] },
  spring: { duration: 75, strong: 0.25, weak: 0.45, vibrate: 20 },
  crusher: { duration: 110, strong: 0.6, weak: 0.35, vibrate: 28 },
  death: { duration: 160, strong: 0.85, weak: 0.65, vibrate: [35, 25, 45] },
  clear: { duration: 120, strong: 0.35, weak: 0.7, vibrate: [18, 30, 26] },
};

export function triggerHaptic(preset: HapticPreset, enabled = true): void {
  if (!enabled) return;
  const spec = PRESETS[preset];
  if (!spec) return;

  try {
    const pads = navigator.getGamepads?.();
    if (pads) {
      for (const gp of pads) {
        if (!gp || !gp.connected) continue;
        const actuator = (gp as Gamepad & {
          vibrationActuator?: {
            playEffect?: (
              type: string,
              params: { startDelay: number; duration: number; strongMagnitude: number; weakMagnitude: number }
            ) => Promise<unknown>;
          };
        }).vibrationActuator;
        if (actuator?.playEffect) {
          void actuator.playEffect("dual-rumble", {
            startDelay: 0,
            duration: spec.duration,
            strongMagnitude: spec.strong,
            weakMagnitude: spec.weak,
          }).catch(() => {});
        }
      }
    }
  } catch {
    // Ignore unsupported gamepad haptics
  }

  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(spec.vibrate);
    }
  } catch {
    // Ignore unsupported vibration
  }
}
