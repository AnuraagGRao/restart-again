import { Particles } from "./Particles.ts";
import { PlayerState } from "./Physics.ts";
import {
  BannerState,
  CHAPTERS,
  ChapterDef,
  DeathEcho,
  GameSettings,
  GhostFrame,
  LevelRecord,
  QuipToast,
  RoomData,
  getChapterForRoom,
} from "./Types.ts";
import { TILE_SIZE } from "./levelHelper.ts";
import {
  getCheckpointSprite,
  getCrusherSprite,
  getCrumbleTileSprite,
  getCrystalSprite,
  getFakeFloorSprite,
  getFakePortalSprite,
  getInvisibleBlockSprite,
  getPlayerSprite,
  getPortalSprite,
  getSawSprite,
  getSolidTileSprite,
  getSpikeSprite,
  getSpringSprite,
  hexToRgba,
  type PlayerAnimFrame,
} from "./pixelSprites.ts";

function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = (safe % 60).toFixed(1).padStart(4, "0");
  return `${mins}:${secs}`;
}

function getChapterById(chapterId: number): ChapterDef {
  const idx = Math.max(0, Math.min(CHAPTERS.length - 1, Math.floor(chapterId) - 1));
  return CHAPTERS[idx];
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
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
    roomTime: number,
    settings: GameSettings,
    best: LevelRecord | undefined,
    banner: BannerState | null,
    quip: QuipToast | null,
    deathEchoes: DeathEcho[],
    ghostFrame?: GhostFrame | null,
    airFocusActive = false
  ): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const chapter = getChapterForRoom(room.id);

    // 1. Camera Follow (Clamped to Room Bounds)
    const targetCamX = player.x + player.w / 2 - w / 2;
    const targetCamY = player.y + player.h / 2 - h / 2;
    const maxCamX = Math.max(0, room.widthTiles * TILE_SIZE - w);
    const maxCamY = Math.max(0, room.heightTiles * TILE_SIZE - h);

    this.cameraX += (Math.max(0, Math.min(maxCamX, targetCamX)) - this.cameraX) * 0.18;
    this.cameraY += (Math.max(0, Math.min(maxCamY, targetCamY)) - this.cameraY) * 0.18;

    let shakeX = 0;
    let shakeY = 0;
    if (settings.screenShake && screenShake > 0) {
      shakeX = (Math.random() - 0.5) * screenShake;
      shakeY = (Math.random() - 0.5) * screenShake;
    }

    ctx.imageSmoothingEnabled = false;

    // 2. Chapter Gradient Backdrop (Screen Space)
    this.drawChapterBackdrop(ctx, w, h, chapter, elapsedTime, this.cameraX, this.cameraY);

    ctx.save();
    ctx.translate(-Math.round(this.cameraX + shakeX), -Math.round(this.cameraY + shakeY));

    // 3. Behind-tile structural guides (Saw patrol tracks & Crusher rails)
    this.drawTracksAndRails(ctx, room, chapter);

    // 4. Pop-Up Spikes (clipped & emerging from wall/floor slot)
    this.drawPopSpikes(ctx, room, chapter, elapsedTime);

    // 5. Toggle / Rhythm Spikes
    this.drawToggleSpikes(ctx, room, chapter, elapsedTime);

    // 6. Static Tiles & Spikes
    for (let r = 0; r < room.heightTiles; r++) {
      const row = room.tiles[r];
      if (!row) continue;
      for (let c = 0; c < room.widthTiles; c++) {
        const tile = row[c];
        if (tile === "empty") continue;
        const tx = c * TILE_SIZE;
        const ty = r * TILE_SIZE;

        if (tile === "solid") {
          ctx.drawImage(getSolidTileSprite(r * 13 + c * 7, chapter), tx, ty);
        } else if (tile === "spike_up") {
          ctx.drawImage(getSpikeSprite("up", chapter), tx, ty);
        } else if (tile === "spike_down") {
          ctx.drawImage(getSpikeSprite("down", chapter), tx, ty);
        } else if (tile === "spike_left") {
          ctx.drawImage(getSpikeSprite("left", chapter), tx, ty);
        } else if (tile === "spike_right") {
          ctx.drawImage(getSpikeSprite("right", chapter), tx, ty);
        }
      }
    }

    // 7. Fake Floors (almost identical to solid with subtle crack tell!)
    for (const f of room.fakeFloors ?? []) {
      const sprite = getFakeFloorSprite(Math.floor(f.x) * 7 + Math.floor(f.y) * 13, chapter);
      if (!f.revealed) {
        ctx.drawImage(sprite, Math.round(f.x), Math.round(f.y));
      } else {
        const alpha = f.alpha ?? 0;
        if (alpha > 0.02) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          ctx.drawImage(sprite, Math.round(f.x), Math.round(f.y + (1 - alpha) * 4));
          ctx.restore();
        }
      }
    }

    // 8. Hidden Trap Blocks (invisible until bumped from below!)
    const hiddenSprite = getInvisibleBlockSprite(chapter.accent);
    for (const b of room.invisibleBlocks ?? []) {
      if (!b.revealed) continue;
      const by = Math.round(b.y + (b.bumpY ?? 0));
      ctx.drawImage(hiddenSprite, Math.round(b.x), by);
      // Crisp tiny reveal ring highlight
      if (Math.abs(b.bumpY ?? 0) > 0.3) {
        ctx.fillStyle = hexToRgba(chapter.accent, 0.25);
        ctx.fillRect(Math.round(b.x) - 1, by - 1, b.w + 2, b.h + 2);
        ctx.drawImage(hiddenSprite, Math.round(b.x), by);
      }
    }

    // 9. Crumble Tiles (idle / shaking / broken ghost outline)
    const crumbleIdle = getCrumbleTileSprite(false, chapter);
    const crumbleShake = getCrumbleTileSprite(true, chapter);
    for (const ct of room.crumbleTiles ?? []) {
      if (ct.state === "broken") {
        // Dashed ghost outline + respawn progress bar
        const progress = Math.max(0, Math.min(1, ct.timer / Math.max(0.01, ct.respawnDelay)));
        ctx.save();
        ctx.strokeStyle = hexToRgba(chapter.accent, 0.22 + progress * 0.22);
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.strokeRect(
          Math.round(ct.x) + 0.5,
          Math.round(ct.y) + 0.5,
          ct.w - 1,
          ct.h - 1
        );
        ctx.setLineDash([]);
        ctx.fillStyle = hexToRgba(chapter.accent, 0.3);
        ctx.fillRect(
          Math.round(ct.x) + 2,
          Math.round(ct.y + ct.h / 2) - 1,
          Math.round((ct.w - 4) * progress),
          2
        );
        ctx.restore();
      } else if (ct.state === "shaking") {
        const jitterX = Math.round(Math.sin(elapsedTime * 75 + ct.x * 0.5) * 1.6);
        ctx.drawImage(crumbleShake, Math.round(ct.x) + jitterX, Math.round(ct.y));
      } else {
        ctx.drawImage(crumbleIdle, Math.round(ct.x), Math.round(ct.y));
      }
    }

    // 10. Spring Pads
    for (const sp of room.springs ?? []) {
      const extended = (sp.animTimer ?? 0) > 0;
      const sprite = getSpringSprite(sp.dir, extended, chapter.accent);
      let drawX = Math.round(sp.x);
      let drawY = Math.round(sp.y);
      if (sp.dir === "up") {
        drawY = Math.round(sp.y + sp.h - sprite.height);
      } else if (sp.dir === "left") {
        drawX = Math.round(sp.x + sp.w - sprite.width);
      }
      if (extended) {
        ctx.fillStyle = hexToRgba(chapter.accent, 0.16);
        ctx.beginPath();
        ctx.arc(sp.x + sp.w / 2, sp.y + sp.h / 2, 10, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.drawImage(sprite, drawX, drawY);
    }

    // 11. Checkpoints (layered neon aura when active)
    for (const cp of room.checkpoints) {
      if (cp.active) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 5);
        ctx.fillStyle = hexToRgba(chapter.accent, 0.12 + pulse * 0.08);
        ctx.beginPath();
        ctx.arc(cp.x + 8, cp.y + 6, 8 + pulse * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.drawImage(getCheckpointSprite(cp.active, chapter.accent), cp.x, cp.y);
    }

    // 12. Dash Crystals (layered golden rings, no shadowBlur!)
    const crystal = getCrystalSprite("#ffb800");
    for (const crys of room.crystals) {
      const cx = crys.x + crys.w / 2;
      const cy = crys.y + crys.h / 2;
      if (!crys.active) {
        ctx.strokeStyle = "rgba(255, 184, 0, 0.25)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 4);
        ctx.lineTo(cx + 4, cy);
        ctx.lineTo(cx, cy + 4);
        ctx.lineTo(cx - 4, cy);
        ctx.closePath();
        ctx.stroke();
        continue;
      }
      const bob = Math.sin(elapsedTime * 5 + crys.x * 0.08) * 1.5;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 6 + crys.x * 0.05);
      // Outer soft glow
      ctx.fillStyle = `rgba(255, 184, 0, ${0.09 + pulse * 0.05})`;
      ctx.beginPath();
      ctx.arc(cx, cy + bob, 9.5, 0, Math.PI * 2);
      ctx.fill();
      // Inner core glow
      ctx.fillStyle = "rgba(255, 224, 102, 0.18)";
      ctx.beginPath();
      ctx.arc(cx, cy + bob, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(
        crystal,
        Math.round(cx - crystal.width / 2),
        Math.round(cy - crystal.height / 2 + bob)
      );
    }

    // 13. Portals (real chapter-themed / subtly glitching fake!)
    const portalFrame = Math.floor(elapsedTime * 8) % 4;
    const realPortalSprite = getPortalSprite(portalFrame, chapter);
    // Fake portal looks almost identical, flickering briefly on a subtle cadence
    const glitchWindow = Math.floor(elapsedTime * 2.4) % 5 === 4;
    const fakeFrame = glitchWindow ? (Math.floor(elapsedTime * 18) % 2 === 0 ? 3 : 1) : portalFrame;
    const fakePortalSprite = getFakePortalSprite(fakeFrame, chapter);

    for (const p of room.portals) {
      if (p.triggered && p.lethalOnTouch) continue;
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      const pcx = px + p.w / 2;
      const pcy = py + p.h / 2;
      const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 4.5 + px * 0.02);

      // Layered aura (no shadowBlur)
      const auraColor = p.fake && glitchWindow && !p.triggered ? "#d946ef" : chapter.accent;
      ctx.fillStyle = hexToRgba(auraColor, 0.08 + pulse * 0.04);
      drawRoundedRectPath(ctx, px - 5, py - 4, p.w + 10, p.h + 8, 8);
      ctx.fill();
      ctx.fillStyle = hexToRgba(auraColor, 0.16);
      drawRoundedRectPath(ctx, px - 2, py - 1, p.w + 4, p.h + 2, 6);
      ctx.fill();

      if (p.fake && !p.triggered) {
        const tickX = glitchWindow && Math.floor(elapsedTime * 24) % 2 === 0 ? 1 : 0;
        ctx.drawImage(fakePortalSprite, px + tickX, py);
      } else {
        ctx.drawImage(realPortalSprite, px, py);
      }

      // Subtle rising spark dots inside portal
      ctx.fillStyle = hexToRgba("#ffffff", 0.6);
      const moteY = pcy + 10 - ((elapsedTime * 24 + px) % 22);
      ctx.fillRect(Math.round(pcx + Math.sin(elapsedTime * 5 + px) * 3), Math.round(moteY), 1, 2);
    }

    // 14. Crushers
    for (const cr of room.crushers ?? []) {
      const warning = cr.state === "telegraph";
      const slamShake = warning ? Math.round(Math.sin(elapsedTime * 68) * 1.2) : 0;
      const cx = Math.round(cr.x) + slamShake;
      const cy = Math.round(cr.y);

      if (warning) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 24);
        // Subtle danger zone projection down to endY
        ctx.fillStyle = `rgba(255, 70, 85, ${0.06 + pulse * 0.08})`;
        ctx.fillRect(cx + 1, cy + cr.h, cr.w - 2, Math.max(0, cr.endY - cr.y));
        // Pulsing crimson outer edge
        ctx.strokeStyle = `rgba(255, 70, 85, ${0.45 + pulse * 0.5})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(cx - 0.5, cy - 0.5, cr.w + 1, cr.h + 1);
      }

      const sprite = getCrusherSprite(cr.w, cr.h, warning, chapter);
      ctx.drawImage(sprite, cx, cy);
    }

    // 15. Moving Saws
    for (const s of room.saws ?? []) {
      const r = s.r || 8;
      const angle = s.angle ?? elapsedTime * 11;
      const sawSprite = getSawSprite(chapter.accent, r);

      // Soft rim ring (no shadowBlur)
      ctx.fillStyle = hexToRgba(chapter.accent, 0.14);
      ctx.beginPath();
      ctx.arc(s.x, s.y, r + 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(Math.round(s.x), Math.round(s.y));
      ctx.rotate(angle);
      ctx.drawImage(
        sawSprite,
        -Math.floor(sawSprite.width / 2),
        -Math.floor(sawSprite.height / 2)
      );
      ctx.restore();
    }

    // 16. Death Echoes (faint crimson × markers teaching traps visually)
    if (settings.showDeathEchoes && deathEchoes.length > 0) {
      for (const echo of deathEchoes) {
        const alpha = Math.max(0.2, 0.58 - echo.age * 0.03);
        const ex = Math.round(echo.x);
        const ey = Math.round(echo.y);
        ctx.strokeStyle = `rgba(9, 4, 8, ${alpha * 0.7})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ex - 3, ey - 3);
        ctx.lineTo(ex + 3, ey + 3);
        ctx.moveTo(ex + 3, ey - 3);
        ctx.lineTo(ex - 3, ey + 3);
        ctx.stroke();

        ctx.strokeStyle = `rgba(255, 70, 85, ${alpha})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(ex - 3, ey - 3);
        ctx.lineTo(ex + 3, ey + 3);
        ctx.moveTo(ex + 3, ey - 3);
        ctx.lineTo(ex - 3, ey + 3);
        ctx.stroke();
      }
    }

    // 17. Ghost Trails
    for (const g of Particles.ghostTrails) {
      ctx.save();
      ctx.globalAlpha = g.alpha * 0.45;
      ctx.fillStyle = g.color === "#00f0ff" ? chapter.accent : g.color;
      ctx.fillRect(Math.round(g.x), Math.round(g.y), g.w, g.h);
      ctx.restore();
    }

    // 17.5 Speedrun Best-Run Ghost Replay (translucent gold silhouette!)
    if (settings.showGhostReplay && ghostFrame) {
      const [, gx, gy, gFacing, gDashing] = ghostFrame;
      const gSprite = getPlayerSprite(gDashing ? "dash" : "run1", true, "#ffb800");
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.translate(Math.round(gx + player.w / 2), Math.round(gy + player.h));
      ctx.scale(gFacing < 0 ? -1 : 1, 1);
      ctx.drawImage(gSprite, -Math.floor(gSprite.width / 2), -gSprite.height);
      ctx.restore();
    }

    // 18. Pixel-Art Player Character (layered aura, zero shadowBlur)
    if (!player.isDead) {
      let frame: PlayerAnimFrame = "idle";
      if (player.isDashing) {
        frame = "dash";
      } else if (!player.isGrounded) {
        frame = "air";
      } else if (Math.abs(player.vx) > 5) {
        frame = Math.floor(elapsedTime * 14) % 2 === 0 ? "run1" : "run2";
      }

      const sprite = getPlayerSprite(frame, player.hasDash, chapter.accent);
      const cx = Math.round(player.x + player.w / 2);

      // Active Parry stance ring
      if (player.parryTimer > 0) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, Math.round(player.y + player.h / 2), 11, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Successful Parry golden shockwave ring
      if (player.parryFlashTimer > 0) {
        const pRatio = 1 - player.parryFlashTimer / 0.28;
        ctx.strokeStyle = `rgba(255, 214, 70, ${(1 - pRatio).toFixed(2)})`;
        ctx.lineWidth = Math.max(0.8, 2.5 - pRatio * 1.6);
        ctx.beginPath();
        ctx.arc(cx, Math.round(player.y + player.h / 2), 10 + pRatio * 18, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (player.hasDash) {
        ctx.fillStyle = hexToRgba(chapter.accent, frame === "dash" ? 0.22 : 0.11);
        ctx.beginPath();
        ctx.arc(cx, Math.round(player.y + player.h / 2), frame === "dash" ? 11 : 8.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (frame === "dash") {
        const cy = Math.round(player.y + player.h / 2);
        const dirX = player.dashDir.x !== 0 ? player.dashDir.x : player.facing;
        ctx.translate(cx, cy);
        ctx.scale(dirX < 0 ? -1 : 1, 1);
        ctx.drawImage(sprite, -Math.floor(sprite.width / 2), -Math.floor(sprite.height / 2));
      } else {
        const bottom = Math.round(player.y + player.h);
        const bob = frame === "run1" ? -1 : 0;
        ctx.translate(cx, bottom + bob);
        ctx.scale(player.facing < 0 ? -1 : 1, 1);
        ctx.drawImage(sprite, -Math.floor(sprite.width / 2), -sprite.height);
      }
      ctx.restore();
    }

    // 19. Particles
    for (const p of Particles.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      ctx.restore();
    }

    ctx.restore();

    // 20. Optional subtle CRT Scanlines (screen-space, ultra light)
    if (settings.crtScanlines) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.08)";
      for (let y = 0; y < h; y += 3) {
        ctx.fillRect(0, y, w, 1);
      }
    }

    // 20.5 Easy Mode Air-Focus border glow when slowed mid-air
    if (airFocusActive) {
      ctx.strokeStyle = "rgba(0, 240, 255, 0.55)";
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, w - 3, h - 3);
      ctx.font = "bold 8px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(0, 240, 255, 0.9)";
      ctx.fillText("AIR FOCUS 0.58×", w / 2, h - 8);
    }

    // 21. Minimal Razor-Sharp Top HUD Bar (22px height)
    this.drawHud(ctx, w, room, chapter, player, roomTime, settings, best);

    // 22. Centered Room / Chapter Transition Banner
    if (banner && banner.ttl > 0) {
      this.drawBanner(ctx, w, h, banner, chapter);
    }

    // 23. Cheeky Bottom Sarcastic Quip Toast
    if (quip && quip.ttl > 0) {
      this.drawQuipToast(ctx, w, h, quip, chapter);
    }
  }

  /** Animated dark-neon backdrop for Main Menu & Level Select screens. */
  public renderMenuBackdrop(time: number, chapterId: number): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const chapter = getChapterById(chapterId);

    ctx.imageSmoothingEnabled = false;

    const driftX = time * 12;
    const driftY = Math.sin(time * 0.25) * 8;
    this.drawChapterBackdrop(ctx, w, h, chapter, time, driftX, driftY);

    // Subtle moving horizontal scan beam
    const beamY = ((time * 28) % (h + 40)) - 20;
    const beamGrad = ctx.createLinearGradient(0, beamY - 12, 0, beamY + 12);
    beamGrad.addColorStop(0, "rgba(0,0,0,0)");
    beamGrad.addColorStop(0.5, hexToRgba(chapter.accent, 0.07));
    beamGrad.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = beamGrad;
    ctx.fillRect(0, beamY - 12, w, 24);

    // Silhouetted pixel-art floor ledges for atmospheric depth
    ctx.save();
    ctx.globalAlpha = 0.34;
    for (let c = 0; c < Math.ceil(w / TILE_SIZE); c++) {
      const tile = getSolidTileSprite(c * 7, chapter);
      ctx.drawImage(tile, c * TILE_SIZE, h - TILE_SIZE);
      if (c < 7 || c > 22) {
        ctx.drawImage(tile, c * TILE_SIZE, h - TILE_SIZE * 2);
      }
    }
    // Floating mid platforms
    for (let c = 4; c <= 8; c++) {
      ctx.drawImage(getSolidTileSprite(c * 11, chapter), c * TILE_SIZE, h - TILE_SIZE * 6);
    }
    for (let c = 21; c <= 25; c++) {
      ctx.drawImage(getSolidTileSprite(c * 13, chapter), c * TILE_SIZE, h - TILE_SIZE * 7);
    }
    ctx.restore();

    // Distant rotating sawblade pair
    const sawSprite = getSawSprite(chapter.accent, 8);
    const saws = [
      { x: w * 0.2 + Math.sin(time * 0.7) * 28, y: h * 0.62 },
      { x: w * 0.78 + Math.cos(time * 0.6) * 24, y: h * 0.42 },
    ];
    ctx.save();
    ctx.globalAlpha = 0.28;
    for (let i = 0; i < saws.length; i++) {
      ctx.save();
      ctx.translate(Math.round(saws[i].x), Math.round(saws[i].y));
      ctx.rotate(time * (i === 0 ? 4 : -3.5));
      ctx.drawImage(sawSprite, -sawSprite.width / 2, -sawSprite.height / 2);
      ctx.restore();
    }
    ctx.restore();

    // Bobbing ambient crystal & portal silhouette
    ctx.save();
    ctx.globalAlpha = 0.42;
    const crys = getCrystalSprite("#ffb800");
    const cy = h - TILE_SIZE * 8 + Math.sin(time * 3) * 3;
    ctx.fillStyle = "rgba(255, 184, 0, 0.14)";
    ctx.beginPath();
    ctx.arc(104, cy + 5, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.drawImage(crys, 100, Math.round(cy));

    const portal = getPortalSprite(Math.floor(time * 6) % 4, chapter);
    const px = Math.round(23 * TILE_SIZE);
    const py = h - TILE_SIZE * 9;
    ctx.fillStyle = hexToRgba(chapter.accent, 0.14);
    drawRoundedRectPath(ctx, px - 4, py - 3, 24, 38, 8);
    ctx.fill();
    ctx.drawImage(portal, px, py);
    ctx.restore();

    // Soft edge vignette so UI overlay stays ultra readable
    const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.18, w / 2, h / 2, w * 0.72);
    vig.addColorStop(0, "rgba(0, 0, 0, 0.08)");
    vig.addColorStop(1, "rgba(3, 5, 10, 0.62)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  private drawChapterBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    chapter: ChapterDef,
    time: number,
    camX: number,
    camY: number
  ): void {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, chapter.bgTop);
    grad.addColorStop(1, chapter.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle deep parallax grid
    ctx.strokeStyle = chapter.gridColor;
    ctx.lineWidth = 1;
    const gridStep = 32;
    const ox = -((camX * 0.3) % gridStep);
    const oy = -((camY * 0.3) % gridStep);

    ctx.beginPath();
    for (let x = ox; x < w; x += gridStep) {
      const rx = Math.round(x) + 0.5;
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx, h);
    }
    for (let y = oy; y < h; y += gridStep) {
      const ry = Math.round(y) + 0.5;
      ctx.moveTo(0, ry);
      ctx.lineTo(w, ry);
    }
    ctx.stroke();

    // Ambient chapter-tinted floating motes (deterministic, zero allocation)
    for (let i = 0; i < 14; i++) {
      const seed = i * 73.17;
      const mx = ((seed * 19.3 - camX * 0.12 + time * (4 + (i % 3) * 2)) % w + w) % w;
      const my = ((seed * 11.7 - camY * 0.1 - time * (6 + (i % 4) * 3)) % h + h) % h;
      const a = 0.08 + 0.06 * Math.sin(time * 2 + i);
      ctx.fillStyle = hexToRgba(i % 4 === 0 ? "#ffffff" : chapter.accent, a);
      const sz = i % 5 === 0 ? 2 : 1;
      ctx.fillRect(Math.round(mx), Math.round(my), sz, sz);
    }
  }

  private drawTracksAndRails(
    ctx: CanvasRenderingContext2D,
    room: RoomData,
    chapter: ChapterDef
  ): void {
    // Saw patrol dotted tracks
    for (const s of room.saws ?? []) {
      ctx.save();
      ctx.strokeStyle = hexToRgba(chapter.accent, 0.25);
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // End-cap bolts
      ctx.fillStyle = hexToRgba(chapter.accent, 0.45);
      ctx.fillRect(Math.round(s.x1) - 1, Math.round(s.y1) - 1, 3, 3);
      ctx.fillRect(Math.round(s.x2) - 1, Math.round(s.y2) - 1, 3, 3);
      ctx.restore();
    }

    // Crusher vertical steel guide rails
    for (const cr of room.crushers ?? []) {
      const railTop = Math.round(cr.startY);
      const railBottom = Math.round(cr.endY + cr.h - 2);
      const leftRail = Math.round(cr.x + cr.w * 0.25);
      const rightRail = Math.round(cr.x + cr.w * 0.75);
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.fillRect(leftRail - 1, railTop, 3, Math.max(0, railBottom - railTop));
      ctx.fillRect(rightRail - 1, railTop, 3, Math.max(0, railBottom - railTop));
      ctx.fillStyle = hexToRgba(chapter.accent, 0.22);
      ctx.fillRect(leftRail, railTop, 1, Math.max(0, railBottom - railTop));
      ctx.fillRect(rightRail, railTop, 1, Math.max(0, railBottom - railTop));
    }
  }

  private drawPopSpikes(
    ctx: CanvasRenderingContext2D,
    room: RoomData,
    chapter: ChapterDef,
    elapsedTime: number
  ): void {
    for (const s of room.popSpikes ?? []) {
      const p = Math.max(0, Math.min(1, s.progress));
      const sx = Math.round(s.x);
      const sy = Math.round(s.y);

      if (p <= 0.02) {
        // Faint slot seam glint so sharp players can spot the trap!
        const glint = 0.2 + 0.14 * Math.sin(elapsedTime * 3.5 + sx * 0.1);
        ctx.fillStyle = hexToRgba(chapter.spikeColor, glint);
        if (s.dir === "up") {
          ctx.fillRect(sx + 2, sy + s.h - 1, s.w - 4, 1);
        } else if (s.dir === "down") {
          ctx.fillRect(sx + 2, sy, s.w - 4, 1);
        } else if (s.dir === "left") {
          ctx.fillRect(sx + s.w - 1, sy + 2, 1, s.h - 4);
        } else {
          ctx.fillRect(sx, sy + 2, 1, s.h - 4);
        }
        continue;
      }

      const sprite = getSpikeSprite(s.dir, chapter);
      let ox = 0;
      let oy = 0;
      if (s.dir === "up") oy = (1 - p) * s.h;
      else if (s.dir === "down") oy = -(1 - p) * s.h;
      else if (s.dir === "left") ox = (1 - p) * s.w;
      else ox = -(1 - p) * s.w;

      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, sy, s.w, s.h);
      ctx.clip();
      ctx.drawImage(sprite, Math.round(sx + ox), Math.round(sy + oy));
      ctx.restore();
    }
  }

  private drawToggleSpikes(
    ctx: CanvasRenderingContext2D,
    room: RoomData,
    chapter: ChapterDef,
    elapsedTime: number
  ): void {
    for (const ts of room.toggleSpikes ?? []) {
      const tx = Math.round(ts.x);
      const ty = Math.round(ts.y);

      if (ts.active) {
        // Subtle base bar highlighting active rhythm state
        ctx.fillStyle = hexToRgba(chapter.spikeColor, 0.35);
        if (ts.dir === "up") ctx.fillRect(tx + 1, ty + ts.h - 3, ts.w - 2, 3);
        else if (ts.dir === "down") ctx.fillRect(tx + 1, ty, ts.w - 2, 3);
        else if (ts.dir === "left") ctx.fillRect(tx + ts.w - 3, ty + 1, 3, ts.h - 2);
        else ctx.fillRect(tx, ty + 1, 3, ts.h - 2);

        ctx.drawImage(getSpikeSprite(ts.dir, chapter), tx, ty);
      } else {
        const tg = Math.max(0, Math.min(1, ts.telegraph ?? 0));
        const flash = tg > 0.05 ? 0.5 + 0.5 * Math.sin(elapsedTime * 30) : 0;
        const baseAlpha = 0.28 + tg * (0.45 + flash * 0.25);

        // Recessed mounting plate
        ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
        ctx.strokeStyle = hexToRgba(chapter.spikeColor, baseAlpha);
        ctx.lineWidth = 1;

        if (ts.dir === "up") {
          ctx.fillRect(tx + 1, ty + ts.h - 3, ts.w - 2, 3);
          if (tg > 0) {
            ctx.fillStyle = hexToRgba(chapter.spikeColor, tg * 0.48);
            ctx.fillRect(tx + 2, ty + ts.h - Math.round(3 + tg * 7), ts.w - 4, Math.round(tg * 7));
          }
          ctx.strokeRect(tx + 1.5, ty + ts.h - 2.5, ts.w - 3, 2);
        } else if (ts.dir === "down") {
          ctx.fillRect(tx + 1, ty, ts.w - 2, 3);
          if (tg > 0) {
            ctx.fillStyle = hexToRgba(chapter.spikeColor, tg * 0.48);
            ctx.fillRect(tx + 2, ty + 3, ts.w - 4, Math.round(tg * 7));
          }
          ctx.strokeRect(tx + 1.5, ty + 0.5, ts.w - 3, 2);
        } else if (ts.dir === "left") {
          ctx.fillRect(tx + ts.w - 3, ty + 1, 3, ts.h - 2);
          if (tg > 0) {
            ctx.fillStyle = hexToRgba(chapter.spikeColor, tg * 0.48);
            ctx.fillRect(tx + ts.w - Math.round(3 + tg * 7), ty + 2, Math.round(tg * 7), ts.h - 4);
          }
          ctx.strokeRect(tx + ts.w - 2.5, ty + 1.5, 2, ts.h - 3);
        } else {
          ctx.fillRect(tx, ty + 1, 3, ts.h - 2);
          if (tg > 0) {
            ctx.fillStyle = hexToRgba(chapter.spikeColor, tg * 0.48);
            ctx.fillRect(tx + 3, ty + 2, Math.round(tg * 7), ts.h - 4);
          }
          ctx.strokeRect(tx + 0.5, ty + 1.5, 2, ts.h - 3);
        }
      }
    }
  }

  private drawHud(
    ctx: CanvasRenderingContext2D,
    w: number,
    room: RoomData,
    chapter: ChapterDef,
    player: PlayerState,
    roomTime: number,
    settings: GameSettings,
    best: LevelRecord | undefined
  ): void {
    const hudH = 22;
    ctx.fillStyle = "rgba(6, 9, 15, 0.86)";
    ctx.fillRect(0, 0, w, hudH);
    ctx.fillStyle = hexToRgba(chapter.accent, 0.4);
    ctx.fillRect(0, hudH - 1, w, 1);

    // Dynamic right-aligned metrics so nothing ever overlaps at 480px
    let rightX = w - 8;
    ctx.textBaseline = "middle";
    const midY = Math.floor(hudH / 2);

    if (settings.showTimer) {
      ctx.font = "bold 9px monospace";
      const timeText = `TIME: ${formatTime(roomTime)}`;
      const tw = ctx.measureText(timeText).width;
      ctx.textAlign = "right";
      ctx.fillStyle = "#ffb800";
      ctx.fillText(timeText, rightX, midY);
      rightX -= tw + 10;
    }

    ctx.font = "bold 9px monospace";
    const deathText = `DEATHS: ${player.deaths}`;
    const dw = ctx.measureText(deathText).width;
    ctx.textAlign = "right";
    ctx.fillStyle = "#ff4655";
    ctx.fillText(deathText, rightX, midY);
    rightX -= dw + 10;

    // Tiny PRACTICE or PAR badge
    if (settings.practiceSlowMo) {
      const label = "PRACTICE 0.72×";
      ctx.font = "bold 7px monospace";
      const bw = Math.ceil(ctx.measureText(label).width) + 8;
      const bx = Math.round(rightX - bw);
      ctx.fillStyle = "rgba(255, 184, 0, 0.16)";
      ctx.fillRect(bx, 5, bw, 12);
      ctx.strokeStyle = "rgba(255, 184, 0, 0.65)";
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, 5.5, bw - 1, 11);
      ctx.textAlign = "center";
      ctx.fillStyle = "#fde047";
      ctx.fillText(label, bx + bw / 2, midY);
      rightX -= bw + 8;
    } else if (room.parTime > 0) {
      const metPar = best?.bestTime !== null && best?.bestTime !== undefined && best.bestTime <= room.parTime;
      const label = metPar ? "PAR ★" : "PAR";
      ctx.font = "bold 7px monospace";
      const bw = Math.ceil(ctx.measureText(label).width) + 8;
      const bx = Math.round(rightX - bw);
      ctx.fillStyle = metPar ? "rgba(255, 184, 0, 0.18)" : "rgba(148, 163, 184, 0.12)";
      ctx.fillRect(bx, 5, bw, 12);
      ctx.strokeStyle = metPar ? "rgba(255, 184, 0, 0.65)" : "rgba(148, 163, 184, 0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, 5.5, bw - 1, 11);
      ctx.textAlign = "center";
      ctx.fillStyle = metPar ? "#fde047" : "#94a3b8";
      ctx.fillText(label, bx + bw / 2, midY);
      rightX -= bw + 8;
    }

    // Left: CH{ch}-{idx} · {room.name} (clamped gracefully to remaining space)
    ctx.font = "bold 9px monospace";
    ctx.textAlign = "left";
    ctx.fillStyle = chapter.accent;
    const prefix = `CH${chapter.id}-${room.indexInChapter} · `;
    let title = prefix + room.name;
    const maxTitleW = Math.max(80, rightX - 10);
    if (ctx.measureText(title).width > maxTitleW) {
      while (title.length > prefix.length + 2 && ctx.measureText(title + "…").width > maxTitleW) {
        title = title.slice(0, -1);
      }
      title += "…";
    }
    ctx.fillText(title, 8, midY);
    ctx.textBaseline = "alphabetic";
  }

  private drawBanner(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    banner: BannerState,
    chapter: ChapterDef
  ): void {
    const accent = banner.accent ?? chapter.accent;
    const maxTtl = banner.maxTtl ?? 1.8;
    const fadeOut = Math.min(1, banner.ttl * 3);
    const fadeIn = Math.min(1, (maxTtl - banner.ttl) * 8 + 0.2);
    const alpha = Math.max(0, Math.min(fadeOut, fadeIn));

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = "center";

    const panelW = Math.min(w - 56, 310);
    const panelH = banner.subtitle ? 50 : 32;
    const px = Math.round(w / 2 - panelW / 2);
    const py = Math.round(h * 0.27);

    // Translucent dark-neon panel
    ctx.fillStyle = "rgba(6, 9, 16, 0.90)";
    ctx.fillRect(px, py, panelW, panelH);

    // Top & bottom neon hairlines
    ctx.fillStyle = hexToRgba(accent, 0.85);
    ctx.fillRect(px, py, panelW, 1);
    ctx.fillRect(px, py + panelH - 1, panelW, 1);

    // Subtle side corner ticks
    ctx.fillStyle = accent;
    ctx.fillRect(px, py, 2, 7);
    ctx.fillRect(px + panelW - 2, py, 2, 7);
    ctx.fillRect(px, py + panelH - 7, 2, 7);
    ctx.fillRect(px + panelW - 2, py + panelH - 7, 2, 7);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 13px monospace";
    ctx.fillText(banner.title, w / 2, py + 21);

    if (banner.subtitle) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "8.5px monospace";
      ctx.fillText(banner.subtitle, w / 2, py + 38);
    }

    ctx.restore();
  }

  private drawQuipToast(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    quip: QuipToast,
    chapter: ChapterDef
  ): void {
    const maxTtl = Math.max(0.1, quip.maxTtl);
    const elapsed = maxTtl - quip.ttl;
    const fadeIn = Math.min(1, elapsed * 7);
    const fadeOut = Math.min(1, quip.ttl * 3);
    const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
    const slideOffset = Math.round((1 - fadeIn) * 6);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "bold 8.5px monospace";

    let text = quip.text;
    const maxTextW = w - 58;
    if (ctx.measureText(text).width > maxTextW) {
      while (text.length > 4 && ctx.measureText(text + "…").width > maxTextW) {
        text = text.slice(0, -1);
      }
      text += "…";
    }

    const tw = ctx.measureText(text).width;
    const pillW = Math.min(w - 28, Math.ceil(tw) + 26);
    const pillH = 20;
    const px = Math.round(w / 2 - pillW / 2);
    const py = h - 30 + slideOffset;

    drawRoundedRectPath(ctx, px, py, pillW, pillH, 10);
    ctx.fillStyle = "rgba(8, 11, 20, 0.90)";
    ctx.fill();
    ctx.strokeStyle = hexToRgba(chapter.accent, 0.55);
    ctx.lineWidth = 1;
    ctx.stroke();

    // Small glowing dot indicator
    ctx.fillStyle = "#ff4655";
    ctx.beginPath();
    ctx.arc(px + 10, py + pillH / 2, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#f1f5f9";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(text, px + 17, py + pillH / 2 + 0.5);
    ctx.textBaseline = "alphabetic";
    ctx.restore();
  }
}
