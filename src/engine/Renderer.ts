import { getCharacterById } from "./Characters.ts";
import { getCharacterSprite } from "./charactersSprites.ts";
import type { BossState, PipFollower } from "./Bosses.ts";
import { getBossSprite } from "./bossSprites.ts";
import { getCageSprite, getPipSprite } from "./pipSprites.ts";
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
  roomAllowsGhosts,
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

/** Cheap deterministic 0..1 hash for stable, allocation-free backdrop math. */
function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(100, s)) / 100;
  const lig = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toByte = (v: number): string =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function hsla(h: number, s: number, l: number, a: number): string {
  const hue = ((h % 360) + 360) % 360;
  return `hsla(${hue.toFixed(1)}, ${s}%, ${l}%, ${a})`;
}

/**
 * Smooth, non-flashing hue phase for the Geometry-Dash-inspired cycling backdrop.
 * Linear drift layered with slow opposing sinusoids keeps transitions hypnotic.
 */
function getCycleHue(time: number): number {
  const drift = time * 24;
  const swell = Math.sin(time * 0.31) * 34;
  const shimmer = Math.sin(time * 0.13 + 1.7) * 18;
  return (((drift + swell + shimmer) % 360) + 360) % 360;
}

// Gentle per-chapter hue offsets so all 5 biomes tint harmoniously with the cycle.
const CHAPTER_HUE_OFFSETS = [0, 16, -14, 32, -26];

// Cache the chapter backdrop gradient so the per-frame backdrop stays allocation-light.
let backdropGradKey = "";
let backdropGradCtx: CanvasRenderingContext2D | null = null;
let backdropGrad: CanvasGradient | null = null;

function getBackdropGradient(
  ctx: CanvasRenderingContext2D,
  h: number,
  chapter: ChapterDef
): CanvasGradient {
  const key = `${chapter.id}_${h}_${chapter.bgTop}_${chapter.bgBottom}`;
  if (backdropGrad && backdropGradKey === key && backdropGradCtx === ctx) {
    return backdropGrad;
  }
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, chapter.bgTop);
  grad.addColorStop(1, chapter.bgBottom);
  backdropGrad = grad;
  backdropGradKey = key;
  backdropGradCtx = ctx;
  return grad;
}

// Best-run ghost sprites are cached with a translucent gold tint baked in.
const goldGhostCache = new Map<string, HTMLCanvasElement>();

function getGoldGhostSprite(source: HTMLCanvasElement, key: string): HTMLCanvasElement {
  const cached = goldGhostCache.get(key);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = source.width;
  c.height = source.height;
  const g = c.getContext("2d")!;
  g.imageSmoothingEnabled = false;
  g.drawImage(source, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = "rgba(255, 184, 0, 0.72)";
  g.fillRect(0, 0, c.width, c.height);
  goldGhostCache.set(key, c);
  return c;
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
    airFocusActive = false,
    selectedCharacterId = "runner",
    activeBoss: BossState | null = null,
    pipFollowers: PipFollower[] = []
  ): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const chapter = getChapterForRoom(room.id);
    const char = getCharacterById(selectedCharacterId);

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

    // 2. Chapter Gradient Backdrop (or Boss Arena non-cyber atmosphere!)
    if (activeBoss) {
      const bGrad = ctx.createLinearGradient(0, 0, 0, h);
      bGrad.addColorStop(0, activeBoss.def.bgTop);
      bGrad.addColorStop(1, activeBoss.def.bgBottom);
      ctx.fillStyle = bGrad;
      ctx.fillRect(0, 0, w, h);
      // Warm atmospheric arch silhouettes behind boss arena
      ctx.fillStyle = hexToRgba(activeBoss.def.accent, 0.06);
      for (let i = 0; i < 4; i++) {
        const ax = 48 + i * 112;
        ctx.fillRect(ax, 38, 42, h - 50);
        ctx.beginPath();
        ctx.arc(ax + 21, 38, 21, Math.PI, 0);
        ctx.fill();
      }
      // Subtle floating dust motes
      for (let i = 0; i < 12; i++) {
        const mx = ((i * 53 + elapsedTime * (8 + (i % 3) * 4)) % w);
        const my = ((i * 31 - elapsedTime * (6 + (i % 4) * 3)) % h + h) % h;
        ctx.fillStyle = hexToRgba(activeBoss.def.accent, 0.14);
        ctx.fillRect(Math.round(mx), Math.round(my), 2, 2);
      }
    } else {
      this.drawChapterBackdrop(
        ctx,
        w,
        h,
        chapter,
        elapsedTime,
        this.cameraX,
        this.cameraY,
        settings.gColorCycle !== false
      );
    }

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

    // 17. Ghost Trails (signature character trail color!)
    for (const g of Particles.ghostTrails) {
      ctx.save();
      ctx.globalAlpha = g.alpha * 0.45;
      ctx.fillStyle =
        g.color === "#00f0ff" || g.color === char.trailColor ? char.trailColor : g.color;
      ctx.fillRect(Math.round(g.x), Math.round(g.y), g.w, g.h);
      ctx.restore();
    }

    // 17.5 Speedrun Best-Run Ghost Replay (selected character, translucent gold silhouette!)
    if (settings.showGhostReplay && ghostFrame && roomAllowsGhosts(room) && !activeBoss) {
      const [, gx, gy, gFacing, gDashing] = ghostFrame;
      const gFrame: PlayerAnimFrame = gDashing ? "dash" : "run1";
      const gSprite = getGoldGhostSprite(
        getCharacterSprite(char.id, gFrame, true),
        `${char.id}_${gFrame}`
      );
      ctx.save();
      ctx.globalAlpha = 0.32;
      ctx.translate(Math.round(gx + player.w / 2), Math.round(gy + player.h));
      ctx.scale(gFacing < 0 ? -1 : 1, 1);
      ctx.drawImage(gSprite, -Math.floor(gSprite.width / 2), -gSprite.height);
      ctx.restore();
    }

    // 17.8 Cute Rescued Pip Companion Parade trailing behind the player!
    if (pipFollowers.length > 0) {
      const pipFrame = Math.floor(elapsedTime * 5) % 2;
      for (const f of pipFollowers) {
        const ps = getPipSprite(f.pipId, pipFrame);
        ctx.save();
        ctx.translate(Math.round(f.x + 5), Math.round(f.y + 10));
        ctx.scale(f.facing < 0 ? -1 : 1, 1);
        ctx.drawImage(ps, -Math.floor(ps.width / 2), -ps.height);
        ctx.restore();
      }
    }

    // 17.9 Active Boss, Trapped Pip Cage & Projectiles!
    if (activeBoss) {
      // Pattern telegraph previews for expansion bosses (constant per-pattern timing)
      if (activeBoss.state === "telegraph") {
        const style = activeBoss.def.style;
        const flash = Math.floor(elapsedTime * 1000 / 120) % 2 === 0;
        if (style === "weave" || style === "medley") {
          const laneY = (activeBoss.attackPattern % 2 === 0 ? 10 : 5) * TILE_SIZE;
          ctx.fillStyle = flash ? hexToRgba(activeBoss.def.accent, 0.2) : hexToRgba(activeBoss.def.accent, 0.06);
          ctx.fillRect(TILE_SIZE, laneY - 3, w - TILE_SIZE * 2, 22);
          ctx.strokeStyle = hexToRgba(activeBoss.def.accent, flash ? 0.65 : 0.22);
          ctx.lineWidth = 1;
          ctx.strokeRect(TILE_SIZE + 0.5, laneY - 2.5, w - TILE_SIZE * 2 - 1, 21);
        }
        if (style === "wall_shaft" || style === "medley") {
          ctx.fillStyle = hexToRgba(activeBoss.def.accent, flash ? 0.3 : 0.08);
          ctx.fillRect(4 * TILE_SIZE, 7 * TILE_SIZE, 2, 7 * TILE_SIZE);
          ctx.fillRect(26 * TILE_SIZE - 2, 7 * TILE_SIZE, 2, 7 * TILE_SIZE);
          ctx.strokeStyle = hexToRgba("#fb7185", flash ? 0.55 : 0.16);
          ctx.strokeRect(6 * TILE_SIZE + 0.5, 8 * TILE_SIZE + 0.5, 18 * TILE_SIZE - 1, 2);
        }
        if (style === "crystal_dash" || style === "medley") {
          const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 20);
          ctx.strokeStyle = hexToRgba(flash ? "#2dd4bf" : activeBoss.def.accent, 0.35 + pulse * 0.35);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(Math.round(activeBoss.x + activeBoss.w / 2), Math.round(activeBoss.y + activeBoss.h / 2), 26 + pulse * 8, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (style === "ceiling_wave" || style === "medley") {
          const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 24);
          ctx.fillStyle = hexToRgba("#facc15", flash ? 0.32 : 0.1 + pulse * 0.08);
          ctx.fillRect(0, 0, w, 5);
          ctx.fillStyle = hexToRgba("#fb7185", flash ? 0.75 : 0.25);
          const fillW = Math.round(w * (0.25 + 0.25 * pulse));
          ctx.fillRect(Math.round((w - fillW) / 2), 0, fillW, 3);
        }
      }
      // Trapped Pip in cage at the right edge of the arena
      const cageSprite = getCageSprite(activeBoss.cageBroken);
      const cxCage = Math.round(activeBoss.cageX);
      const cyCage = Math.round(activeBoss.cageY);
      ctx.drawImage(cageSprite, cxCage, cyCage);
      if (!activeBoss.cageBroken) {
        const pSprite = getPipSprite(activeBoss.def.pipId, Math.floor(elapsedTime * 4) % 2);
        const hop = Math.round(Math.sin(elapsedTime * 6) * 1.2);
        ctx.drawImage(pSprite, cxCage + Math.floor((cageSprite.width - pSprite.width) / 2), cyCage + 8 + hop);
      } else if (activeBoss.pipRescueTimer < 1.9) {
        const pSprite = getPipSprite(activeBoss.def.pipId, Math.floor(elapsedTime * 10) % 2);
        const hop = Math.abs(Math.sin(elapsedTime * 12)) * 12;
        ctx.drawImage(pSprite, cxCage + 4, Math.round(cyCage + 6 - hop));
      }

      // Boss sprite
      if (activeBoss.state !== "defeated" || activeBoss.pipRescueTimer < 0.48) {
        const animPhase = Math.floor(elapsedTime * 6) % 2;
        const bSprite = getBossSprite(activeBoss.def.id, activeBoss.state, animPhase);
        const bcx = Math.round(activeBoss.x + activeBoss.w / 2);
        const bBottom = Math.round(activeBoss.y + activeBoss.h);
        const isFlashing = activeBoss.flashTimer > 0 && Math.floor(elapsedTime * 30) % 2 === 0;

        if (activeBoss.state === "telegraph") {
          ctx.fillStyle = "rgba(255, 70, 85, 0.22)";
          ctx.beginPath();
          ctx.arc(bcx, Math.round(activeBoss.y + activeBoss.h / 2), Math.max(activeBoss.w, activeBoss.h) * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.save();
        if (isFlashing) ctx.globalAlpha = 0.55;
        ctx.translate(bcx, bBottom);
        ctx.scale(activeBoss.facing > 0 ? -1 : 1, 1);
        ctx.drawImage(bSprite, -Math.floor(bSprite.width / 2), -bSprite.height);
        ctx.restore();
      }

      // Boss projectiles (golden pulsing ring = PARRYABLE back into the boss!)
      for (const proj of activeBoss.projectiles) {
        const px = Math.round(proj.x);
        const py = Math.round(proj.y);
        if (proj.parryable && !proj.reflected) {
          ctx.strokeStyle = "rgba(253, 224, 71, 0.9)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(px, py, proj.r + 2.5 + Math.sin(elapsedTime * 18) * 1.2, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = proj.reflected ? "#ffffff" : proj.color;
        ctx.beginPath();
        ctx.arc(px, py, proj.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = proj.reflected ? "#fde047" : "rgba(255, 255, 255, 0.55)";
        ctx.beginPath();
        ctx.arc(px - 1.5, py - 1.5, Math.max(1.5, proj.r * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 18. Pixel-Art Player Character (selected skin, layered aura, zero shadowBlur)
    if (!player.isDead) {
      let frame: PlayerAnimFrame = "idle";
      if (player.isDashing) {
        frame = "dash";
      } else if (!player.isGrounded) {
        frame = "air";
      } else if (Math.abs(player.vx) > 5) {
        frame = Math.floor(elapsedTime * 14) % 2 === 0 ? "run1" : "run2";
      }

      const sprite = getCharacterSprite(char.id, frame, player.hasDash);
      const cx = Math.round(player.x + player.w / 2);
      const cy = Math.round(player.y + player.h / 2);
      const chainActive = player.parryChain >= 2 && player.parryChainTimer > 0;
      const chainPulse = 0.5 + 0.5 * Math.sin(elapsedTime * (7 + player.parryChain));

      // Active Parry stance ring
      if (player.parryTimer > 0) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 11, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Successful Parry golden shockwave ring
      if (player.parryFlashTimer > 0) {
        const pRatio = 1 - player.parryFlashTimer / 0.28;
        ctx.strokeStyle = `rgba(255, 214, 70, ${(1 - pRatio).toFixed(2)})`;
        ctx.lineWidth = Math.max(0.8, 2.5 - pRatio * 1.6);
        ctx.beginPath();
        ctx.arc(cx, cy, 10 + pRatio * 18, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Parry Chain halo (pulsing golden/white link arcs, radius grows gently with chain)
      if (chainActive) {
        const chain = player.parryChain;
        const spin = elapsedTime * (1.1 + chain * 0.18);
        const radius = 12 + Math.min(7, chain) + chainPulse * 2;
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = `rgba(255, 214, 70, ${(0.3 + chainPulse * 0.28).toFixed(2)})`;
        for (let i = 0; i < chain; i++) {
          const a0 = spin + (i / chain) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, a0, a0 + (Math.PI * 2 / chain) * 0.62);
          ctx.stroke();
        }
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.16 + chainPulse * 0.2).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, radius - 2.5, -spin * 0.8, -spin * 0.8 + Math.PI * 1.25);
        ctx.stroke();
        ctx.strokeStyle = `rgba(0, 240, 255, ${(0.12 + chainPulse * 0.16).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 2, spin * 1.15, spin * 1.15 + Math.PI * 0.8);
        ctx.stroke();
      }

      if (player.hasDash) {
        ctx.fillStyle = hexToRgba(char.trailColor, frame === "dash" ? 0.22 : 0.11);
        ctx.beginPath();
        ctx.arc(cx, cy, frame === "dash" ? 11 : 8.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      if (frame === "dash") {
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

      // Parry Chain counter badge (crisp floating pill right above the head)
      if (chainActive) {
        const chain = player.parryChain;
        const label = `PARRY x${chain}!`;
        ctx.font = "bold 7px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const tw = Math.ceil(ctx.measureText(label).width);
        const pillW = tw + 10;
        const pillH = 11;
        const bx = Math.round(cx - pillW / 2);
        const by = Math.round(player.y - 15);
        drawRoundedRectPath(ctx, bx, by, pillW, pillH, 3);
        ctx.fillStyle = "rgba(6, 9, 15, 0.92)";
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 214, 70, ${(0.55 + chainPulse * 0.35).toFixed(2)})`;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = `rgba(0, 240, 255, ${(0.22 + chainPulse * 0.25).toFixed(2)})`;
        ctx.fillRect(bx + 2, by + pillH - 2, pillW - 4, 1);
        ctx.fillStyle = "#fff7d6";
        ctx.fillText(label, cx, by + Math.floor(pillH / 2) + 1);
        ctx.textBaseline = "alphabetic";
      }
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

    // 21.5 Retro Boss HP Bar (bottom-top floating bar when fighting a boss/mini-boss)
    if (activeBoss && activeBoss.state !== "defeated") {
      const barW = 200;
      const barH = 8;
      const bx = Math.round(w / 2 - barW / 2);
      const by = 28;
      ctx.fillStyle = "rgba(6, 9, 15, 0.88)";
      ctx.fillRect(bx - 3, by - 3, barW + 6, barH + 16);
      ctx.strokeStyle = hexToRgba(activeBoss.def.accent, 0.75);
      ctx.lineWidth = 1;
      ctx.strokeRect(bx - 2.5, by - 2.5, barW + 5, barH + 15);
      ctx.font = "bold 7px monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = activeBoss.def.accent;
      ctx.fillText(
        `${activeBoss.def.isMini ? "MINI-BOSS · " : ""}${activeBoss.def.name.toUpperCase()}`,
        w / 2,
        by + 4
      );
      const hpBarY = by + 7;
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(bx, hpBarY, barW, 5);
      const ratio = Math.max(0, activeBoss.hp / Math.max(1, activeBoss.maxHp));
      ctx.fillStyle = activeBoss.phase === 2 ? "#ff4655" : activeBoss.def.accent;
      ctx.fillRect(bx, hpBarY, Math.round(barW * ratio), 5);
      // Segment notches for exact HP ticks
      ctx.fillStyle = "rgba(6, 9, 15, 0.85)";
      for (let i = 1; i < activeBoss.maxHp; i++) {
        ctx.fillRect(Math.round(bx + (barW * i) / activeBoss.maxHp), hpBarY, 1, 5);
      }
    }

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
  public renderMenuBackdrop(time: number, chapterId: number, colorCycle = true): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const chapter = getChapterById(chapterId);

    ctx.imageSmoothingEnabled = false;

    const driftX = time * 12;
    const driftY = Math.sin(time * 0.25) * 8;
    this.drawChapterBackdrop(ctx, w, h, chapter, time, driftX, driftY, colorCycle);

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
    camY: number,
    colorCycle = true
  ): void {
    let biomeChapter = chapter;

    if (colorCycle) {
      // Geometry-Dash-inspired color cycling: rich, saturated hues over a deep
      // controlled-luminance sky so bright tiles/player/spikes stay high-contrast.
      const hue = getCycleHue(time);
      const chapterIdx = Math.max(0, Math.min(CHAPTER_HUE_OFFSETS.length - 1, (chapter.id - 1) % CHAPTER_HUE_OFFSETS.length));
      const accentHue = hue + CHAPTER_HUE_OFFSETS[chapterIdx];
      const accent = hslToHex(accentHue, 88, 58);
      biomeChapter = {
        ...chapter,
        accent,
        accentDim: hexToRgba(accent, 0.18),
        gridColor: hexToRgba(accent, 0.055),
      };

      // Deep saturated sky gradient (lightness kept low: 6% → 13%)
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, hslToHex(hue, 70, 6));
      sky.addColorStop(0.52, hslToHex(hue + 16, 76, 9.5));
      sky.addColorStop(1, hslToHex(hue + 38, 82, 13.5));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Horizon glow band hugging the biome skyline
      const horizonY = Math.round(h * 0.64 - camY * 0.02);
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.9);
      const glow = ctx.createLinearGradient(0, horizonY - 46, 0, horizonY + 30);
      glow.addColorStop(0, hsla(hue + 22, 95, 60, 0));
      glow.addColorStop(0.52, hsla(hue + 22, 95, 60, 0.09 + pulse * 0.03));
      glow.addColorStop(1, hsla(hue + 44, 95, 55, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, horizonY - 46, w, 76);

      // Soft radial aura on the horizon (subtle horizon bloom)
      const auraX = w * 0.5 - camX * 0.04;
      const aura = ctx.createRadialGradient(auraX, horizonY, 6, auraX, horizonY, w * 0.55);
      aura.addColorStop(0, hsla(hue + 18, 100, 62, 0.11 + pulse * 0.025));
      aura.addColorStop(1, hsla(hue + 18, 100, 62, 0));
      ctx.fillStyle = aura;
      ctx.fillRect(0, 0, w, h);

      // Subtle parallax tint wash (complementary hue, anchored to camera drift)
      const tintX = w * 0.5 - camX * 0.08;
      const tintY = h * 0.42 - camY * 0.06;
      const tint = ctx.createRadialGradient(tintX, tintY, 10, tintX, tintY, w * 0.75);
      tint.addColorStop(0, hsla(hue + 150, 85, 58, 0.075));
      tint.addColorStop(1, hsla(hue + 150, 85, 58, 0));
      ctx.fillStyle = tint;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.fillStyle = getBackdropGradient(ctx, h, chapter);
      ctx.fillRect(0, 0, w, h);
    }

    // Rich atmospheric biome silhouettes (low-contrast, deterministic, zero shadowBlur)
    switch (((biomeChapter.id - 1) % 5) + 1) {
      case 1:
        this.drawBootSectorBiome(ctx, w, h, biomeChapter, time, camX, camY);
        break;
      case 2:
        this.drawMirageBiome(ctx, w, h, biomeChapter, time, camX, camY);
        break;
      case 3:
        this.drawFoundryBiome(ctx, w, h, biomeChapter, time, camX, camY);
        break;
      case 4:
        this.drawPulseBiome(ctx, w, h, biomeChapter, time, camX, camY);
        break;
      default:
        this.drawKernelBiome(ctx, w, h, biomeChapter, time, camX, camY);
        break;
    }

    if (colorCycle) {
      // Crisp horizon energy line that breathes with the cycle
      const hue = getCycleHue(time);
      const horizonY = Math.round(h * 0.64 - camY * 0.02);
      const pulse = 0.5 + 0.5 * Math.sin(time * 0.9);
      ctx.fillStyle = hsla(hue + 24, 95, 62, 0.13 + pulse * 0.04);
      ctx.fillRect(0, horizonY, w, 1);
    }

    // Subtle deep parallax grid
    ctx.strokeStyle = biomeChapter.gridColor;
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
      ctx.fillStyle = hexToRgba(i % 4 === 0 ? "#ffffff" : biomeChapter.accent, a);
      const sz = i % 5 === 0 ? 2 : 1;
      ctx.fillRect(Math.round(mx), Math.round(my), sz, sz);
    }
  }

  // ── Biome backdrops ─────────────────────────────────────────────────────────
  // Pure screen-space silhouettes: deterministic math, no shadowBlur, no
  // arrays/objects in hot loops, pixel-aligned rects & crisp 1px strokes.

  /** Ch1 Boot Sector: server-rack skyscrapers, LED rows, scanline horizon, data rain. */
  private drawBootSectorBiome(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    chapter: ChapterDef,
    time: number,
    camX: number,
    camY: number
  ): void {
    const horizonY = Math.round(h * 0.64 - camY * 0.02);

    // Layered server-rack skyscraper silhouettes (3 parallax depths)
    for (let layer = 0; layer < 3; layer++) {
      const spacing = 52 + layer * 16;
      const speed = 0.1 + layer * 0.09;
      const offset = (((-camX * speed) % spacing) + spacing) % spacing;
      const baseY = horizonY + layer * 6;
      const towerW = 20 + layer * 7;
      const bodyColor = `rgba(7, 16, 28, ${0.42 + layer * 0.14})`;
      const edgeColor = hexToRgba(chapter.accent, 0.07 + layer * 0.035);
      const ledCyan = hexToRgba(chapter.accent, 0.16 + layer * 0.04);
      const ledAmber = hexToRgba("#ffb800", 0.14 + layer * 0.04);
      const cols = Math.ceil(w / spacing) + 2;

      for (let i = -1; i < cols; i++) {
        const seed = i * 3.7 + layer * 41.3;
        const x = Math.round(offset + i * spacing);
        const towerH = Math.round(h * (0.1 + hash01(seed) * 0.24) * (1 - layer * 0.18));
        const top = baseY - towerH;

        ctx.fillStyle = bodyColor;
        ctx.fillRect(x, top, towerW, baseY - top);

        // Roof + left edge catch-light
        ctx.fillStyle = edgeColor;
        ctx.fillRect(x, top, towerW, 1);
        ctx.fillRect(x, top, 1, baseY - top);

        // Batched blinking LED rows (cyan base, amber accents)
        ctx.beginPath();
        for (let ry = top + 5; ry < baseY - 3; ry += 9) {
          for (let rx = x + 4; rx <= x + towerW - 3; rx += 7) {
            if (Math.sin(time * (2.2 + ((rx + ry) & 3)) + rx * 0.35 + ry * 0.7 + seed) > 0.1) {
              ctx.rect(rx, ry, 1, 1);
            }
          }
        }
        ctx.fillStyle = ledCyan;
        ctx.fill();

        ctx.beginPath();
        for (let ry = top + 5; ry < baseY - 3; ry += 9) {
          for (let rx = x + 4; rx <= x + towerW - 3; rx += 7) {
            if ((rx + ry) % 3 === 0 && Math.sin(time * 1.6 + rx + ry * 0.5 + seed) > 0) {
              ctx.rect(rx, ry, 1, 1);
            }
          }
        }
        ctx.fillStyle = ledAmber;
        ctx.fill();

        // Occasional antenna with beacon tip on the front layer
        if (layer === 2 && hash01(seed + 1.7) > 0.55) {
          const ax = x + Math.floor(towerW / 2);
          ctx.fillStyle = edgeColor;
          ctx.fillRect(ax, top - 6, 1, 6);
          if (Math.sin(time * 3 + seed) > 0) {
            ctx.fillStyle = ledAmber;
            ctx.fillRect(ax, top - 7, 1, 1);
          }
        }
      }
    }

    // Crisp horizon scanline bar with a slow sweeping highlight
    ctx.fillStyle = hexToRgba(chapter.accent, 0.13);
    ctx.fillRect(0, horizonY, w, 1);
    ctx.fillStyle = hexToRgba(chapter.accent, 0.07);
    ctx.fillRect(0, horizonY + 3, w, 1);
    const scanX = Math.round(((time * 30) % (w + 90)) - 45);
    ctx.fillStyle = hexToRgba("#ffffff", 0.16);
    ctx.fillRect(scanX, horizonY, 52, 1);

    // Subtle rising cyan data rain streaks
    const rainA = hexToRgba(chapter.accent, 0.07);
    const rainB = hexToRgba(chapter.accent, 0.12);
    for (let i = 0; i < 16; i++) {
      const sx = Math.round((((hash01(i * 5.9) * w - camX * 0.16) % w) + w) % w);
      const speed = 18 + hash01(i * 2.3) * 34;
      const span = h + 32;
      const sy = Math.round(span - ((hash01(i * 8.1) * span + time * speed) % span)) - 16;
      const len = 3 + Math.floor(hash01(i * 4.4) * 7);
      ctx.fillStyle = i % 3 === 0 ? rainB : rainA;
      ctx.fillRect(sx, sy, 1, len);
    }
  }

  /** Ch2 Mirage Protocol: fractured mirror monoliths, glitch diamonds, warped gothic arches. */
  private drawMirageBiome(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    chapter: ChapterDef,
    time: number,
    camX: number,
    camY: number
  ): void {
    const accent = chapter.accent;

    // Tall warped Gothic/cyber arches receding into fog (far → near)
    ctx.lineWidth = 1;
    for (let i = 5; i >= 0; i--) {
      const depth = i / 5;
      const archCenter = w * 0.5 - camX * (0.03 + depth * 0.05);
      const archW = Math.round(38 + depth * 150);
      const archH = Math.round(h * (0.32 + depth * 0.5));
      const baseY = Math.round(h * 0.88 - camY * (0.02 + depth * 0.03));
      const x = Math.round(archCenter - archW / 2);
      const topY = baseY - archH;
      const sway = Math.sin(time * 0.5 + i * 1.3) * (1.5 + depth * 3);
      const apexX = Math.round(x + archW / 2 + sway);
      const shoulderY = topY + Math.round(archW * 0.55);

      ctx.strokeStyle = hexToRgba(accent, 0.1 + (1 - depth) * 0.09);
      ctx.beginPath();
      ctx.moveTo(x, baseY);
      ctx.lineTo(x, shoulderY);
      ctx.quadraticCurveTo(x, topY + Math.round(archW * 0.1), apexX, topY);
      ctx.quadraticCurveTo(
        x + archW,
        topY + Math.round(archW * 0.1),
        x + archW,
        shoulderY
      );
      ctx.lineTo(x + archW, baseY);
      ctx.stroke();

      // Inner rib arch
      const inset = Math.max(3, Math.round(archW * 0.12));
      ctx.strokeStyle = hexToRgba(accent, 0.06 + (1 - depth) * 0.05);
      ctx.beginPath();
      ctx.moveTo(x + inset, baseY);
      ctx.lineTo(x + inset, topY + Math.round(archW * 0.6));
      ctx.quadraticCurveTo(
        x + inset,
        topY + Math.round(archW * 0.22),
        apexX,
        topY + inset
      );
      ctx.quadraticCurveTo(
        x + archW - inset,
        topY + Math.round(archW * 0.22),
        x + archW - inset,
        topY + Math.round(archW * 0.6)
      );
      ctx.lineTo(x + archW - inset, baseY);
      ctx.stroke();

      // Cross brace
      if (i % 2 === 0) {
        ctx.fillStyle = hexToRgba(accent, 0.05 + (1 - depth) * 0.04);
        ctx.fillRect(x + inset, topY + Math.round(archH * 0.45), archW - inset * 2, 1);
      }
    }

    // Receding fog bands
    ctx.fillStyle = hexToRgba(accent, 0.035);
    ctx.fillRect(0, Math.round(h * 0.56), w, Math.round(h * 0.05));
    ctx.fillStyle = hexToRgba(accent, 0.025);
    ctx.fillRect(0, Math.round(h * 0.66), w, Math.round(h * 0.04));

    // Fractured violet mirror monoliths at staggered parallax depths
    for (let i = 0; i < 7; i++) {
      const depth = hash01(i * 5.1);
      const speed = 0.05 + depth * 0.13;
      const span = w + 140;
      const mx = Math.round((((hash01(i * 2.3) * span - camX * speed) % span) + span) % span - 70);
      const my = Math.round(
        h * (0.18 + hash01(i * 4.7) * 0.42) + Math.sin(time * 0.5 + i * 1.9) * 6 - camY * 0.05
      );
      const mw = Math.round(9 + depth * 20);
      const mh = Math.round(30 + depth * 64);
      const lean = Math.round(Math.sin(time * 0.4 + i * 1.7) * (1.5 + depth * 4));

      ctx.fillStyle = hexToRgba(accent, 0.05 + depth * 0.07);
      ctx.beginPath();
      ctx.moveTo(mx + lean, my);
      ctx.lineTo(mx + mw + lean, my - 4);
      ctx.lineTo(mx + mw, my + mh);
      ctx.lineTo(mx, my + mh + 3);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = hexToRgba("#e9d5ff", 0.07 + depth * 0.07);
      ctx.stroke();

      // Mirror fracture line
      ctx.strokeStyle = hexToRgba(accent, 0.1 + depth * 0.06);
      ctx.beginPath();
      ctx.moveTo(mx + Math.round(mw * 0.3), my + 5);
      ctx.lineTo(mx + Math.round(mw * 0.65), my + Math.round(mh * 0.4));
      ctx.lineTo(mx + Math.round(mw * 0.35), my + Math.round(mh * 0.72));
      ctx.stroke();

      // Sheen highlight
      ctx.fillStyle = hexToRgba("#ffffff", 0.05 + depth * 0.04);
      ctx.fillRect(mx + Math.max(1, Math.round(mw * 0.18)), my + 4, 1, Math.max(2, mh - 10));
    }

    // Hollow drifting glitch diamonds (chromatic split on the glitch beat)
    for (let i = 0; i < 8; i++) {
      const span = w + 60;
      const dx = Math.round(
        (((hash01(i * 9.7) * span - camX * (0.12 + (i % 3) * 0.05) + time * (5 + i)) % span) + span) %
          span -
          30
      );
      const dy = Math.round(
        h * 0.12 + hash01(i * 3.3) * h * 0.5 + Math.sin(time * 1.1 + i * 2.1) * 9 - camY * 0.04
      );
      const dr = 3 + (i % 3) * 3;
      const glitch = Math.sin(time * 4.3 + i * 2.7) > 0.86;
      const ox = glitch ? 2 : 0;

      ctx.strokeStyle = hexToRgba("#22d3ee", glitch ? 0.16 : 0.05);
      ctx.beginPath();
      ctx.moveTo(dx - dr - ox, dy);
      ctx.lineTo(dx - ox, dy - dr);
      ctx.lineTo(dx + dr - ox, dy);
      ctx.lineTo(dx - ox, dy + dr);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = hexToRgba("#f472b6", glitch ? 0.16 : 0.05);
      ctx.beginPath();
      ctx.moveTo(dx - dr + ox, dy);
      ctx.lineTo(dx + ox, dy - dr);
      ctx.lineTo(dx + dr + ox, dy);
      ctx.lineTo(dx + ox, dy + dr);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = hexToRgba(accent, 0.13);
      ctx.beginPath();
      ctx.moveTo(dx - dr, dy);
      ctx.lineTo(dx, dy - dr);
      ctx.lineTo(dx + dr, dy);
      ctx.lineTo(dx, dy + dr);
      ctx.closePath();
      ctx.stroke();
    }
  }

  /** Ch3 Grinder Foundry: rotating gears, smokestacks, molten vents, rising embers. */
  private drawFoundryBiome(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    chapter: ChapterDef,
    time: number,
    camX: number,
    camY: number
  ): void {
    const horizonY = Math.round(h * 0.72 - camY * 0.02);

    // Large rotating industrial gear silhouettes (clean simple-path teeth)
    for (let gi = 0; gi < 3; gi++) {
      const gx = Math.round(w * (0.18 + gi * 0.32) - camX * (0.03 + gi * 0.02));
      const gy = Math.round(horizonY - h * (0.08 + gi * 0.05));
      const gr = Math.round(h * (0.15 + gi * 0.05));
      const teeth = 10 + gi * 2;
      const rot = time * (gi % 2 === 0 ? 0.16 : -0.12) + gi * 0.8;
      const rInner = Math.round(gr * 0.82);
      const rHub = Math.round(gr * 0.34);
      const step = (Math.PI * 2) / teeth;

      ctx.beginPath();
      for (let t = 0; t < teeth; t++) {
        const a = rot + t * step;
        const a2 = a + step * 0.55;
        const a3 = a + step;
        if (t === 0) {
          ctx.moveTo(gx + Math.cos(a) * rInner, gy + Math.sin(a) * rInner);
        }
        ctx.lineTo(gx + Math.cos(a) * gr, gy + Math.sin(a) * gr);
        ctx.lineTo(gx + Math.cos(a2) * gr, gy + Math.sin(a2) * gr);
        ctx.lineTo(gx + Math.cos(a2) * rInner, gy + Math.sin(a2) * rInner);
        ctx.lineTo(gx + Math.cos(a3) * rInner, gy + Math.sin(a3) * rInner);
      }
      ctx.closePath();
      ctx.moveTo(gx + rHub, gy);
      ctx.arc(gx, gy, rHub, 0, Math.PI * 2, true);
      ctx.fillStyle = "rgba(26, 16, 4, 0.55)";
      ctx.fill("evenodd");
      ctx.strokeStyle = hexToRgba(chapter.accent, 0.09 + gi * 0.02);
      ctx.lineWidth = 1;
      ctx.stroke();

      // Spokes
      ctx.strokeStyle = hexToRgba(chapter.accent, 0.06);
      ctx.beginPath();
      for (let s = 0; s < 4; s++) {
        const sa = rot + (s * Math.PI) / 2;
        ctx.moveTo(gx + Math.cos(sa) * rHub, gy + Math.sin(sa) * rHub);
        ctx.lineTo(gx + Math.cos(sa) * rInner, gy + Math.sin(sa) * rInner);
      }
      ctx.stroke();
    }

    // Vertical smokestack pipes
    for (let i = 0; i < 5; i++) {
      const span = w + 80;
      const px = Math.round(
        (((hash01(i * 6.1) * span - camX * (0.08 + (i % 2) * 0.05)) % span) + span) % span - 40
      );
      const pw = 8 + (i % 3) * 4;
      const ph = Math.round(h * (0.18 + hash01(i * 3.7) * 0.22));
      const py = horizonY - ph;
      ctx.fillStyle = "rgba(18, 11, 5, 0.7)";
      ctx.fillRect(px, py, pw, ph + 8);
      ctx.fillStyle = hexToRgba(chapter.accent, 0.08);
      ctx.fillRect(px, py, 1, ph + 8);
      ctx.fillRect(px + pw - 1, py, 1, ph + 8);
      ctx.fillStyle = hexToRgba(chapter.accent, 0.06);
      for (let by = py + 6; by < horizonY; by += 12) {
        ctx.fillRect(px, by, pw, 1);
      }
      ctx.fillStyle = hexToRgba(chapter.accent, 0.12);
      ctx.fillRect(px - 1, py - 2, pw + 2, 2);
    }

    // Molten furnace vents pulsing along the bottom horizon
    const ventY = Math.round(h * 0.9);
    ctx.fillStyle = "rgba(20, 10, 4, 0.8)";
    ctx.fillRect(0, ventY, w, h - ventY);
    for (let i = 0; i < 8; i++) {
      const vx = Math.round((((i * w) / 8 + w / 16 - camX * 0.06) % w + w) % w);
      const pulse = 0.5 + 0.5 * Math.sin(time * 3.2 + i * 1.7);
      const vw = 22 + (i % 3) * 8;
      const half = Math.round(vw / 2);
      ctx.fillStyle = `rgba(255, 120, 20, ${(0.05 + pulse * 0.05).toFixed(2)})`;
      ctx.fillRect(vx - half - 8, ventY - 14, vw + 16, 14);
      ctx.fillStyle = `rgba(255, 160, 40, ${(0.09 + pulse * 0.08).toFixed(2)})`;
      ctx.fillRect(vx - half - 3, ventY - 8, vw + 6, 8);
      ctx.fillStyle = `rgba(255, 210, 90, ${(0.14 + pulse * 0.12).toFixed(2)})`;
      ctx.fillRect(vx - half, ventY - 3, vw, 3);
      ctx.fillStyle = "rgba(12, 6, 2, 0.85)";
      for (let b = 0; b < vw; b += 4) {
        ctx.fillRect(vx - half + b, ventY - 3, 1, 3);
      }
    }

    // Drifting upward orange ember sparks (batched paths)
    const emberSpan = h + 24;
    for (let pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass === 0 ? "rgba(255, 130, 30, 0.14)" : "rgba(255, 200, 90, 0.18)";
      ctx.beginPath();
      for (let i = 0; i < 26; i++) {
        if (pass === 1 && i % 3 !== 0) continue;
        const speed = 10 + hash01(i * 7.7) * 30;
        const ex = Math.round(
          (((hash01(i * 3.1) * w - camX * 0.1) % w) + w) % w + Math.sin(time * 0.8 + i) * 6
        );
        const ey = Math.round(ventY - ((time * speed + hash01(i * 2.9) * emberSpan) % emberSpan));
        const size = i % 5 === 0 ? 2 : 1;
        ctx.rect(ex, ey, size, size);
      }
      ctx.fill();
    }
  }

  /** Ch4 Pulse Spire: BPM equalizer spires, elliptical laser rings, glass tower fins. */
  private drawPulseBiome(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    chapter: ChapterDef,
    time: number,
    camX: number,
    camY: number
  ): void {
    const beat = time * (chapter.bpm / 60);
    const kick = Math.pow(1 - (beat % 1), 2);

    // Expanding / rising elliptical laser rings
    const ringCx = Math.round(w * 0.5 - camX * 0.05);
    const ringCy = Math.round(h * 0.6 - camY * 0.04);
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const p = (beat * 0.32 + i / 5) % 1;
      const rx = 26 + p * 210;
      const cy = Math.round(ringCy - p * 30);
      ctx.strokeStyle = hexToRgba(chapter.accent, 0.14 * (1 - p));
      ctx.beginPath();
      ctx.ellipse(ringCx, cy, rx, rx * 0.3, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Sleek dark glass tower fins
    for (let i = 0; i < 5; i++) {
      const span = w + 100;
      const fx = Math.round(
        (((i * (w / 5) + w * 0.04 - camX * 0.07) % span) + span) % span - 50
      );
      const fh = Math.round(h * (0.3 + hash01(i * 5.3) * 0.34));
      const fw = 12 + i * 4;
      const fy = h - fh;
      ctx.fillStyle = "rgba(4, 22, 19, 0.7)";
      ctx.beginPath();
      ctx.moveTo(fx, h);
      ctx.lineTo(fx + Math.round(fw * 0.4), fy);
      ctx.lineTo(fx + fw, fy + 10);
      ctx.lineTo(fx + fw, h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = hexToRgba(chapter.accent, 0.1);
      ctx.stroke();
      ctx.fillStyle = hexToRgba("#a7f3d0", 0.06);
      ctx.fillRect(fx + Math.round(fw * 0.4), fy + 2, 1, fh - 4);
    }

    // Giant emerald equalizer spires pulsing to the chapter BPM
    const bars = 16;
    const bw = w / bars;
    const scroll = (camX * 0.1) % bw;
    for (let i = 0; i <= bars; i++) {
      const phase = beat * Math.PI * 2 + i * 0.85;
      const lvl = 0.5 + 0.32 * Math.sin(phase) + 0.18 * Math.sin(phase * 0.5 + i * 1.3);
      const bh = Math.round(h * (0.08 + Math.max(0, lvl) * 0.3) + kick * (i % 4 === 0 ? 8 : 3));
      const x = Math.round(i * bw - scroll);
      const barW = Math.max(3, Math.round(bw * 0.55));
      const top = h - bh;
      ctx.fillStyle = "rgba(3, 24, 20, 0.72)";
      ctx.fillRect(x, top, barW, bh);
      ctx.fillStyle = hexToRgba(chapter.accent, 0.14 + kick * 0.08);
      ctx.fillRect(x, top, barW, 2);
      ctx.fillStyle = hexToRgba(chapter.accent, 0.07);
      for (let sy = top + 6; sy < h; sy += 10) {
        ctx.fillRect(x + 1, sy, barW - 2, 1);
      }
    }
  }

  /** Ch5 Kernel Panic: sky fault lines, sweeping beacons, obsidian pillars, error shards. */
  private drawKernelBiome(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    chapter: ChapterDef,
    time: number,
    camX: number,
    camY: number
  ): void {
    // Shattered crimson sky fault lines
    ctx.lineWidth = 1;
    for (let f = 0; f < 5; f++) {
      const startX = Math.round((((hash01(f * 4.3) * w - camX * 0.03) % w) + w) % w);
      const startY = Math.round(h * (0.06 + hash01(f * 2.7) * 0.35));
      ctx.strokeStyle = hexToRgba(chapter.accent, 0.1 + (f % 2) * 0.05);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      let px = startX;
      let py = startY;
      for (let s = 1; s <= 7; s++) {
        px += Math.round(10 + hash01(f * 9.1 + s) * 22);
        py += Math.round((hash01(f * 3.3 + s * 1.7) - 0.42) * 18);
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Two slow sweeping diagonal warning beacon cones (top & bottom corners)
    const beamLen = Math.max(w, h) * 1.25;
    for (let b = 0; b < 2; b++) {
      const originX = b === 0 ? 0 : w;
      const originY = b === 0 ? 0 : h;
      const sweep = Math.sin(time * 0.32 + b * Math.PI);
      const angle = (b === 0 ? Math.PI * 0.25 : Math.PI * 1.25) + sweep * 0.22;
      for (let k = 3; k >= 1; k--) {
        const spread = 0.035 * k;
        ctx.fillStyle = hexToRgba(chapter.accent, 0.012 + 0.018 / k);
        ctx.beginPath();
        ctx.moveTo(originX, originY);
        ctx.lineTo(
          originX + Math.cos(angle - spread) * beamLen,
          originY + Math.sin(angle - spread) * beamLen
        );
        ctx.lineTo(
          originX + Math.cos(angle + spread) * beamLen,
          originY + Math.sin(angle + spread) * beamLen
        );
        ctx.closePath();
        ctx.fill();
      }
    }

    // Jagged abyssal obsidian pillars
    const pillarBase = Math.round(h * 0.9 + camY * 0.02);
    for (let i = 0; i < 8; i++) {
      const span = w + 80;
      const x = Math.round(
        (((i * (w / 7) - camX * (0.05 + (i % 3) * 0.03)) % span) + span) % span - 40
      );
      const pw = 18 + (i % 3) * 10;
      const ph = Math.round(h * (0.14 + hash01(i * 6.4) * 0.3));
      const apexJag = Math.round((hash01(i * 2.2) - 0.5) * 14);
      ctx.fillStyle = "rgba(10, 4, 7, 0.8)";
      ctx.beginPath();
      ctx.moveTo(x, pillarBase);
      ctx.lineTo(x + Math.round(pw * 0.2), pillarBase - Math.round(ph * 0.55));
      ctx.lineTo(x + Math.round(pw * 0.45) + apexJag, pillarBase - ph);
      ctx.lineTo(x + Math.round(pw * 0.7), pillarBase - Math.round(ph * 0.4));
      ctx.lineTo(x + pw, pillarBase);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = hexToRgba(chapter.accent, 0.1);
      ctx.stroke();
    }

    // Drifting crimson/gold geometric error shards
    for (let i = 0; i < 9; i++) {
      const span = w + 40;
      const dir = i % 2 === 0 ? 1 : -1;
      const x = Math.round(
        (((hash01(i * 7.3) * span + time * (3 + (i % 4)) * dir - camX * 0.12) % span) + span) %
          span -
          20
      );
      const y = Math.round(
        (((hash01(i * 3.9) * h - time * (2 + (i % 3)) - camY * 0.08) % h) + h) % h
      );
      const s = 2 + (i % 3) * 2;
      const rot = time * 0.5 * dir + i;
      const c = Math.cos(rot);
      const sn = Math.sin(rot);
      ctx.fillStyle =
        i % 3 === 0 ? hexToRgba("#ffb800", 0.1) : hexToRgba(chapter.accent, 0.11);
      ctx.beginPath();
      ctx.moveTo(x + c * s, y + sn * s);
      ctx.lineTo(x + Math.cos(rot + 2.2) * s, y + Math.sin(rot + 2.2) * s);
      ctx.lineTo(x + Math.cos(rot + 4.1) * s, y + Math.sin(rot + 4.1) * s);
      ctx.closePath();
      ctx.fill();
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
