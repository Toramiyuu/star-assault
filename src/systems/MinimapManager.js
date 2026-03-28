import { GAME, WORLD, MINIMAP } from '../config/constants.js';
import { TotemState } from './TotemManager.js';

// Totem dot colors matching TotemManager's visual scheme
const TOTEM_MAP_COLORS = {
  [TotemState.READY]: 0x00ffcc,
  [TotemState.ACTIVATING]: 0xffaa00,
  [TotemState.GRANTING]: 0xffffff,
  [TotemState.DORMANT]: 0x444444,
};

/**
 * Renders a minimap HUD overlay in the bottom-right corner showing:
 * - Player position (green dot)
 * - Totem positions with state-based colors
 * - Boss position (pulsing red dot when active)
 * - World boundary (border rectangle)
 *
 * Uses a single Graphics object cleared and redrawn every frame,
 * pinned to viewport via setScrollFactor(0).
 */
export class MinimapManager {
  constructor(scene) {
    this.scene = scene;

    // Computed anchor position (top-left of minimap rect)
    this._mapX = GAME.WIDTH - MINIMAP.WIDTH - MINIMAP.MARGIN;
    this._mapY = GAME.HEIGHT - MINIMAP.HEIGHT - MINIMAP.MARGIN;

    // Single Graphics object -- cleared and redrawn every frame
    this.gfx = scene.add.graphics();
    this.gfx.setDepth(MINIMAP.DEPTH);
    this.gfx.setScrollFactor(0); // CRITICAL -- pins minimap to viewport
  }

  update(time, _delta) {
    this.gfx.clear();
    this._drawBackground();
    this._drawWorldBounds();
    this._drawTotems();
    this._drawBoss(time);
    this._drawPlayer(); // drawn last so it renders on top of overlapping dots
  }

  // -- Private drawing methods ------------------------------------------------

  /** Semi-transparent dark rectangle as minimap background. */
  _drawBackground() {
    this.gfx.fillStyle(MINIMAP.BG_COLOR, MINIMAP.BG_ALPHA);
    this.gfx.fillRect(this._mapX, this._mapY, MINIMAP.WIDTH, MINIMAP.HEIGHT);
  }

  /** Thin border representing world edges. */
  _drawWorldBounds() {
    this.gfx.lineStyle(1, MINIMAP.BORDER_COLOR, MINIMAP.BORDER_ALPHA);
    this.gfx.strokeRect(this._mapX, this._mapY, MINIMAP.WIDTH, MINIMAP.HEIGHT);
  }

  /** Green dot at player's mapped position. */
  _drawPlayer() {
    const player = this.scene.player;
    if (!player?.active) return;
    const pos = this._worldToMinimap(player.x, player.y);
    this.gfx.fillStyle(MINIMAP.PLAYER_COLOR, 1);
    this.gfx.fillCircle(pos.x, pos.y, MINIMAP.PLAYER_RADIUS);
  }

  /** Colored dots for each totem -- color reflects current state. */
  _drawTotems() {
    const totems = this.scene.totemManager?.totems;
    if (!totems) return;
    for (let i = 0; i < totems.length; i++) {
      const t = totems[i];
      const color = TOTEM_MAP_COLORS[t.state] ?? 0x444444;
      const pos = this._worldToMinimap(t.x, t.y);
      this.gfx.fillStyle(color, 0.9);
      this.gfx.fillCircle(pos.x, pos.y, MINIMAP.TOTEM_RADIUS);
    }
  }

  /** Pulsing red dot for the boss when active. */
  _drawBoss(time) {
    const boss = this.scene.boss;
    if (!boss?.active) return;

    // Handle both direct sprite and AreaBoss patterns
    const sprite = boss.sprite ?? boss._activeAreaBoss?.sprite;
    if (!sprite?.active) return;

    const pos = this._worldToMinimap(sprite.x, sprite.y);

    // Pulsing effect: modulate alpha and radius with sine wave
    const pulse = 0.5 + 0.5 * Math.sin(time * MINIMAP.BOSS_PULSE_SPEED);
    this.gfx.fillStyle(MINIMAP.BOSS_COLOR, 0.6 + 0.4 * pulse);
    this.gfx.fillCircle(pos.x, pos.y, MINIMAP.BOSS_RADIUS + pulse);
  }

  // -- Coordinate transform ---------------------------------------------------

  /** Convert world coordinates to minimap screen coordinates. */
  _worldToMinimap(worldX, worldY) {
    return {
      x: this._mapX + (worldX / WORLD.WIDTH) * MINIMAP.WIDTH,
      y: this._mapY + (worldY / WORLD.HEIGHT) * MINIMAP.HEIGHT,
    };
  }

  // -- Cleanup ----------------------------------------------------------------

  destroy() {
    if (this.gfx) {
      this.gfx.destroy();
      this.gfx = null;
    }
  }
}
