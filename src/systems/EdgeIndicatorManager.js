/**
 * EdgeIndicatorManager — Screen-edge directional arrows for off-screen enemies (UIPOL-04).
 *
 * Draws red triangular arrows at viewport edges pointing toward the nearest off-screen
 * enemies (up to 8). Boss enemies get a larger gold indicator for instant recognition.
 * Uses a single Graphics object redrawn each frame for minimal overhead.
 */
export class EdgeIndicatorManager {
  constructor(scene) {
    this.scene = scene;

    /** @type {number} Maximum simultaneous indicator arrows */
    this._maxIndicators = 8;

    /** @type {number} Show enemies within 1.5x camera viewport (0.5 extra on each side) */
    this._indicatorRange = 0.5;

    /** Margin in pixels from screen edges for arrow placement */
    this._margin = 30;

    // Single Graphics object pinned to camera — cleared and redrawn each frame
    this._gfx = scene.add.graphics().setScrollFactor(0).setDepth(99);
  }

  /**
   * Called every frame from GameScene.update().
   * Clears previous arrows and redraws indicators for off-screen enemies.
   */
  update() {
    this._gfx.clear();

    const scene = this.scene;
    // Skip during game over, upgrade selection, or cutscene
    if (scene.isGameOver || scene.upgradePaused || scene.cutscenePlaying) return;

    const cam = scene.cameras.main;
    const view = cam.worldView;
    const viewCX = view.x + view.width / 2;   // world-space center
    const viewCY = view.y + view.height / 2;
    const padX = view.width * this._indicatorRange;
    const padY = view.height * this._indicatorRange;

    // Gather active enemies from WaveManager
    const enemies = scene.waveManager?.enemies?.getChildren()?.filter(e => e.active) || [];

    // Identify boss sprite (if any) for distinct indicator treatment
    const bossSprite = this._getBossSprite(scene);

    // Build candidates: off-screen enemies within indicator range
    const candidates = [];
    const allTargets = bossSprite ? [...enemies, bossSprite] : enemies;

    for (const e of allTargets) {
      if (!e.active) continue;
      const ex = e.x;
      const ey = e.y;

      // Skip if on-screen (within camera worldView)
      if (ex >= view.x && ex <= view.x + view.width &&
          ey >= view.y && ey <= view.y + view.height) {
        continue;
      }

      // Skip if too far (outside expanded range rect)
      if (ex < view.x - padX || ex > view.x + view.width + padX ||
          ey < view.y - padY || ey > view.y + view.height + padY) {
        continue;
      }

      const dx = ex - viewCX;
      const dy = ey - viewCY;
      const dist = dx * dx + dy * dy; // squared distance for sorting
      candidates.push({ sprite: e, dist, isBoss: e === bossSprite });
    }

    // Sort by distance (closest first), take up to maxIndicators
    candidates.sort((a, b) => a.dist - b.dist);
    const toShow = candidates.slice(0, this._maxIndicators);

    // Screen-space dimensions for ray clamping
    const screenW = view.width;
    const screenH = view.height;
    const cx = screenW / 2;
    const cy = screenH / 2;
    const MARGIN = this._margin;

    for (const { sprite: enemy, isBoss } of toShow) {
      // Enemy position in screen space
      const ex = enemy.x - view.x;
      const ey = enemy.y - view.y;
      const angle = Math.atan2(ey - cy, ex - cx);

      // Cast ray from screen center toward enemy, find intersection with screen edges
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let t = Infinity;

      if (dx !== 0) {
        const tRight = (screenW - MARGIN - cx) / dx;
        const tLeft = (MARGIN - cx) / dx;
        if (tRight > 0) t = Math.min(t, tRight);
        if (tLeft > 0) t = Math.min(t, tLeft);
      }
      if (dy !== 0) {
        const tBottom = (screenH - MARGIN - cy) / dy;
        const tTop = (MARGIN - cy) / dy;
        if (tBottom > 0) t = Math.min(t, tBottom);
        if (tTop > 0) t = Math.min(t, tTop);
      }

      // Intersection point on screen edge
      const ix = cx + dx * t;
      const iy = cy + dy * t;

      // Arrow sizing and color — boss is larger and gold
      const size = isBoss ? 18 : 10;
      const color = isBoss ? 0xffaa00 : 0xff4444;
      const alpha = isBoss ? 0.9 : 0.6;

      // Draw filled triangle pointing toward the enemy
      this._gfx.fillStyle(color, alpha);
      const tipX = ix + Math.cos(angle) * size;
      const tipY = iy + Math.sin(angle) * size;
      const baseAngle1 = angle + Math.PI * 0.75;
      const baseAngle2 = angle - Math.PI * 0.75;
      const b1x = ix + Math.cos(baseAngle1) * size * 0.6;
      const b1y = iy + Math.sin(baseAngle1) * size * 0.6;
      const b2x = ix + Math.cos(baseAngle2) * size * 0.6;
      const b2y = iy + Math.sin(baseAngle2) * size * 0.6;
      this._gfx.fillTriangle(tipX, tipY, b1x, b1y, b2x, b2y);
    }
  }

  /**
   * Locate the active boss sprite, if any.
   * Checks BossManager's various boss types: area bosses, AAX boss, legacy boss.
   * @returns {Phaser.GameObjects.Sprite|null}
   */
  _getBossSprite(scene) {
    const bm = scene.boss;
    if (!bm?.active) return null;

    // Area bosses (boss_01, boss_02, boss_03)
    const areaBoss = bm._activeAreaBoss;
    if (areaBoss && !areaBoss._isDead && areaBoss.sprite?.active) {
      return areaBoss.sprite;
    }
    // AAX boss
    if (bm.aaxBoss?.sprite?.active) {
      return bm.aaxBoss.sprite;
    }
    // Legacy boss sprite
    if (bm.sprite?.active) {
      return bm.sprite;
    }
    return null;
  }

  /** Clean up Graphics object on scene shutdown */
  destroy() {
    this._gfx?.destroy();
    this._gfx = null;
  }
}
