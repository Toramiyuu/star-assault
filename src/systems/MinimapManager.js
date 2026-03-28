import { GAME, WORLD, MINIMAP } from '../config/constants.js';
import { TotemState } from './TotemManager.js';

// Totem dot colors matching TotemManager's visual scheme
const TOTEM_MAP_COLORS = {
  [TotemState.READY]: 0x00ffcc,
  [TotemState.ACTIVATING]: 0xffaa00,
  [TotemState.GRANTING]: 0xffffff,
  [TotemState.DORMANT]: 0x444444,
};

// Fog grid dimensions — computed once from WORLD and FOG_CELL_SIZE
const FOG_COLS = Math.ceil(WORLD.WIDTH / MINIMAP.FOG_CELL_SIZE);
const FOG_ROWS = Math.ceil(WORLD.HEIGHT / MINIMAP.FOG_CELL_SIZE);

/**
 * Renders a minimap HUD overlay in the bottom-right corner showing:
 * - Fog of war (unexplored cells dark, explored cells visible) — MAP-10
 * - Totem positions with state-based colors
 * - Boss position (pulsing red dot when active)
 * - Player position (green dot)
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

    // Fog of war grid — Uint8Array for O(1) lookups, 0 = unexplored, 1 = explored
    this._fogCols = FOG_COLS;
    this._fogRows = FOG_ROWS;
    this._exploredGrid = new Uint8Array(FOG_COLS * FOG_ROWS);

    // Pre-compute minimap cell dimensions for fog rendering
    this._fogCellW = MINIMAP.WIDTH / FOG_COLS;
    this._fogCellH = MINIMAP.HEIGHT / FOG_ROWS;
  }

  update(time, _delta) {
    this._revealAroundPlayer();
    this.gfx.clear();
    this._drawBackground();
    this._drawWorldBounds();
    this._drawFog();
    this._drawTotems();
    this._drawBoss(time);
    this._drawPlayer(); // drawn last so it renders on top of overlapping dots
  }

  // -- Fog of war -------------------------------------------------------------

  /**
   * Mark grid cells around the player's position as explored.
   * Called every frame so the map reveals progressively as the player moves.
   */
  _revealAroundPlayer() {
    const player = this.scene.player;
    if (!player?.active) return;

    const cellSize = MINIMAP.FOG_CELL_SIZE;
    const col = Math.floor(player.x / cellSize);
    const row = Math.floor(player.y / cellSize);
    const cellRadius = Math.ceil(MINIMAP.DISCOVERY_RANGE / cellSize);

    const minCol = Math.max(0, col - cellRadius);
    const maxCol = Math.min(this._fogCols - 1, col + cellRadius);
    const minRow = Math.max(0, row - cellRadius);
    const maxRow = Math.min(this._fogRows - 1, row + cellRadius);

    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        this._exploredGrid[r * this._fogCols + c] = 1;
      }
    }
  }

  // -- Private drawing methods ------------------------------------------------

  /** Semi-transparent dark rectangle as minimap background. */
  _drawBackground() {
    this.gfx.fillStyle(MINIMAP.BG_COLOR, MINIMAP.BG_ALPHA);
    this.gfx.fillRect(this._mapX, this._mapY, MINIMAP.WIDTH, MINIMAP.HEIGHT);
  }

  /**
   * Draw fog overlay on unexplored cells.
   * Explored cells show the normal background; unexplored cells get a dark overlay.
   */
  _drawFog() {
    this.gfx.fillStyle(MINIMAP.FOG_COLOR, MINIMAP.FOG_ALPHA);
    const cw = this._fogCellW;
    const ch = this._fogCellH;

    for (let r = 0; r < this._fogRows; r++) {
      for (let c = 0; c < this._fogCols; c++) {
        if (this._exploredGrid[r * this._fogCols + c] === 0) {
          this.gfx.fillRect(
            this._mapX + c * cw,
            this._mapY + r * ch,
            cw, ch,
          );
        }
      }
    }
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

  /** Pulsing red dot for the boss when active — always visible (critical threat). */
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
