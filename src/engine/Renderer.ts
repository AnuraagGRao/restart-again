import { Particles } from "./Particles.ts";
import { PlayerState } from "./Physics.ts";
import { BannerState, RoomData, RunBest } from "./Types.ts";
import { TILE_SIZE } from "./Level.ts";
import {
  getCheckpointSprite,
  getCrystalSprite,
  getPlayerSprite,
  getPortalSprite,
  getSolidTileSprite,
  getSpikeSprite,
  type PlayerAnimFrame,
} from "./pixelSprites.ts";

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = (seconds % 60).toFixed(1).padStart(4, "0");
  return `${mins}:${secs}`;
}

export class GameRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  public cameraX = 0;
  public cameraY = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
  }

  public render(
    player: PlayerState,
    room: RoomData,
    screenShake: number,
    elapsedTime: number,
    best: RunBest,
    banner: BannerState | null
  ): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // 1. Camera Follow (Clamped to Room Bounds)
    const targetCamX = player.x + player.w / 2 - w / 2;
    const targetCamY = player.y + player.h / 2 - h / 2;
    const maxCamX = Math.max(0, room.widthTiles * TILE_SIZE - w);
    const maxCamY = Math.max(0, room.heightTiles * TILE_SIZE - h);

    this.cameraX += (Math.max(0, Math.min(maxCamX, targetCamX)) - this.cameraX) * 0.15;
    this.cameraY += (Math.max(0, Math.min(maxCamY, targetCamY)) - this.cameraY) * 0.15;

    // Apply Screen Shake
    let shakeX = 0;
    let shakeY = 0;
    if (screenShake > 0) {
      shakeX = (Math.random() - 0.5) * screenShake;
      shakeY = (Math.random() - 0.5) * screenShake;
    }

    ctx.imageSmoothingEnabled = false;
    ctx.save();
    ctx.translate(-Math.round(this.cameraX + shakeX), -Math.round(this.cameraY + shakeY));

    // Clear Background with deep dark cyber grid
    ctx.fillStyle = "#07090e";
    ctx.fillRect(this.cameraX, this.cameraY, w, h);

    // Draw Parallax Grid Lines
    ctx.strokeStyle = "rgba(0, 240, 255, 0.04)";
    ctx.lineWidth = 1;
    const gridStep = 32;
    const startX = Math.floor(this.cameraX / gridStep) * gridStep;
    const startY = Math.floor(this.cameraY / gridStep) * gridStep;
    for (let x = startX; x < this.cameraX + w + gridStep; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, this.cameraY);
      ctx.lineTo(x, this.cameraY + h);
      ctx.stroke();
    }
    for (let y = startY; y < this.cameraY + h + gridStep; y += gridStep) {
      ctx.beginPath();
      ctx.moveTo(this.cameraX, y);
      ctx.lineTo(this.cameraX + w, y);
      ctx.stroke();
    }

    // 2. Draw Pixel-Art Tiles & Hazards
    for (let r = 0; r < room.heightTiles; r++) {
      for (let c = 0; c < room.widthTiles; c++) {
        const tile = room.tiles[r][c];
        if (tile === "empty") continue;
        const tx = c * TILE_SIZE;
        const ty = r * TILE_SIZE;

        if (tile === "solid") {
          ctx.drawImage(getSolidTileSprite(r * 13 + c * 7), tx, ty);
        } else if (tile === "spike_up") {
          ctx.drawImage(getSpikeSprite("up"), tx, ty);
        } else if (tile === "spike_down") {
          ctx.drawImage(getSpikeSprite("down"), tx, ty);
        } else if (tile === "spike_left") {
          ctx.drawImage(getSpikeSprite("left"), tx, ty);
        } else if (tile === "spike_right") {
          ctx.drawImage(getSpikeSprite("right"), tx, ty);
        }
      }
    }

    // 3. Draw Checkpoints
    for (const cp of room.checkpoints) {
      ctx.drawImage(getCheckpointSprite(cp.active), cp.x, cp.y);
    }

    // 4. Draw Dash Crystals
    const crystal = getCrystalSprite();
    for (const crys of room.crystals) {
      if (!crys.active) continue;
      const bob = Math.sin(elapsedTime * 5 + crys.x * 0.08) * 1.5;
      const cx = crys.x + crys.w / 2;
      const cy = crys.y + crys.h / 2;
      ctx.save();
      ctx.shadowColor = "#ffb800";
      ctx.shadowBlur = 8;
      ctx.drawImage(crystal, Math.round(cx - crystal.width / 2), Math.round(cy - crystal.height / 2 + bob));
      ctx.restore();
    }

    // 5. Draw Portals (two-frame energy gate)
    const portalFrame = Math.floor(elapsedTime * 6) % 2;
    const portalSprite = getPortalSprite(portalFrame);
    for (const p of room.portals) {
      ctx.save();
      ctx.shadowColor = "#00f0ff";
      ctx.shadowBlur = 12;
      ctx.drawImage(portalSprite, p.x, p.y);
      ctx.restore();
    }

    // 6. Draw Ghost Trails
    for (const g of Particles.ghostTrails) {
      ctx.save();
      ctx.globalAlpha = g.alpha * 0.5;
      ctx.fillStyle = g.color;
      ctx.fillRect(Math.round(g.x), Math.round(g.y), g.w, g.h);
      ctx.restore();
    }

    // 7. Draw Pixel-Art Player Character
    if (!player.isDead) {
      let frame: PlayerAnimFrame = "idle";
      if (player.isDashing) {
        frame = "dash";
      } else if (!player.isGrounded) {
        frame = "air";
      } else if (Math.abs(player.vx) > 5) {
        frame = Math.floor(elapsedTime * 14) % 2 === 0 ? "run1" : "run2";
      }

      const sprite = getPlayerSprite(frame, player.hasDash);
      const cx = Math.round(player.x + player.w / 2);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (frame === "dash") {
        const cy = Math.round(player.y + player.h / 2);
        const dirX = player.dashDir.x !== 0 ? player.dashDir.x : player.facing;
        ctx.translate(cx, cy);
        ctx.scale(dirX < 0 ? -1 : 1, 1);
        ctx.shadowColor = "#00f0ff";
        ctx.shadowBlur = 10;
        ctx.drawImage(sprite, -Math.floor(sprite.width / 2), -Math.floor(sprite.height / 2));
      } else {
        const bottom = Math.round(player.y + player.h);
        const bob = frame === "run1" ? -1 : 0;
        ctx.translate(cx, bottom + bob);
        ctx.scale(player.facing < 0 ? -1 : 1, 1);
        if (player.hasDash) {
          ctx.shadowColor = "rgba(0, 240, 255, 0.65)";
          ctx.shadowBlur = 6;
        }
        ctx.drawImage(sprite, -Math.floor(sprite.width / 2), -sprite.height);
      }
      ctx.restore();
    }

    // 8. Draw Particles
    for (const p of Particles.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      ctx.restore();
    }

    ctx.restore();

    // 9. Draw Screen HUD (Fixed on screen)
    ctx.fillStyle = "rgba(10, 14, 23, 0.82)";
    ctx.fillRect(0, 0, w, 26);

    ctx.font = "10px monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = "#00f0ff";
    ctx.fillText(`ROOM: ${room.name}`, 12, 17);

    ctx.fillStyle = "#ff4655";
    ctx.fillText(`DEATHS: ${player.deaths}`, 176, 17);

    ctx.fillStyle = "#f1f5f9";
    ctx.fillText(`LOOP: ${player.loopCount}`, 262, 17);

    ctx.fillStyle = "#ffb800";
    ctx.fillText(`TIME: ${formatTime(elapsedTime)}`, w - 88, 17);

    // Subtle personal best line
    if (best.time !== null || best.loop > 1) {
      const bestTime = best.time !== null ? formatTime(best.time) : "--:--";
      const bestDeaths = best.deaths !== null ? `${best.deaths} deaths` : "-- deaths";
      ctx.font = "8px monospace";
      ctx.fillStyle = "rgba(148, 163, 184, 0.75)";
      ctx.fillText(`BEST ${bestTime} · ${bestDeaths} · LOOP ${best.loop}`, 12, h - 8);
    }

    // 10. Transition / Loop Banner
    if (banner && banner.ttl > 0) {
      const alpha = Math.min(1, banner.ttl * 2.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = "center";

      const panelW = Math.min(w - 60, 300);
      const panelH = banner.subtitle ? 52 : 34;
      const px = Math.round(w / 2 - panelW / 2);
      const py = Math.round(h * 0.26);

      ctx.fillStyle = "rgba(7, 9, 14, 0.88)";
      ctx.fillRect(px, py, panelW, panelH);
      ctx.strokeStyle = "#00f0ff";
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, panelW - 1, panelH - 1);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 14px monospace";
      ctx.fillText(banner.title, w / 2, py + 22);

      if (banner.subtitle) {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "9px monospace";
        ctx.fillText(banner.subtitle, w / 2, py + 40);
      }
      ctx.restore();
    }
  }
}
