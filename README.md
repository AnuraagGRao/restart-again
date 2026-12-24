# Re:Start A:Gain?

A 100-room 2D precision trap platformer with 20 dark-neon chapters, 20 bosses, airborne Easy Focus mode, trap parrying, 8-way dash, speedrun ghosts, and procedural Web Audio synthwave BGM.

Live at: **[restart.anuraaggrao.com](https://restart.anuraaggrao.com)**

---

## Mechanics & Features

- **Movement**
  - Zero-inertia horizontal movement (`140 px/s`).
  - Variable jump height with coyote time (`100ms`) and jump input buffering (`120ms`).
  - Wall sliding and wall kicks with a 120ms directional lock.
  - **8-way air dash (`320 px/s`)**: 40ms freeze-frame hit-stop, direction-locked velocity, and camera shake.
  - **Instant respawn**: sub-120ms death-to-checkpoint loop.
- **Pixel-art visuals**
  - Native 480x270 canvas with crisp nearest-neighbor pixel sprites for the runner, tiles, spikes, dash crystals, checkpoints, and portals.
  - Dynamic dash ghost trails, landing dust, spark particles, and camera shake.
- **Touch controls**
  - On-screen D-pad, jump, dash, and restart buttons on phones and small screens.
- **Saved records**
  - Best loop time, lowest death count, and highest loop are stored locally after each completed loop.
- **Procedural audio**
  - Web Audio API synthesis for jumps, wall kicks, dash bursts, crystals, death, and respawn.

---

## Controls

| Action | Keyboard / Touch |
|---|---|
| Move | `A` / `D`, arrow keys, or on-screen D-pad |
| Jump / Wall kick | `Space`, `Z`, `W`, `Up`, or Jump button |
| 8-way air dash | `Shift`, `X`, `J`, `K`, or Dash button |
| Quick restart | `R` or Restart button |

---

## Development

```bash
npm install
npm run dev
npm run build
```

Run with the single-click Windows launcher:

```powershell
./run_game.bat
```
