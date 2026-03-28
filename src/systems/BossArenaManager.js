import { BOSS_ARENA } from '../config/constants.js';

// ────────────────────────────────────────────────────────────────────────────
// BossArenaManager — Phase 29 ARENA-01 through ARENA-05
//
// Survivor.io-style containment ring that traps the player during boss fights.
// Creates a visible energy wall with mine dots around the perimeter, pushes the
// player back inside on contact, and applies damage on boundary touch.
//
// Lifecycle: activate() on boss spawn → update() each frame → dissolve() on boss death.
// Graphics are in WORLD SPACE (no setScrollFactor) — the ring moves with the camera
// like all game objects.
// ────────────────────────────────────────────────────────────────────────────

export class BossArenaManager {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.centerX = 0;
    this.centerY = 0;
    this.radius = 0;           // current animated radius (tweens from 0 to target)
    this.targetRadius = 0;
    this.gfx = null;           // Graphics object for ring
    this._lastDamageTime = 0;  // damage cooldown tracker
    this._dissolving = false;
  }

  /**
   * Activate the containment arena centered on (centerX, centerY).
   * The ring expands from radius 0 to BOSS_ARENA.RADIUS over FORM_DURATION ms.
   */
  activate(centerX, centerY) {
    this.centerX = centerX;
    this.centerY = centerY;
    this.targetRadius = BOSS_ARENA.RADIUS;
    this.radius = 0;
    this.active = true;
    this._dissolving = false;
    this._lastDamageTime = 0;

    // World-space Graphics — do NOT use setScrollFactor(0)
    this.gfx = this.scene.add.graphics();
    this.gfx.setDepth(BOSS_ARENA.DEPTH);

    // Tween radius from 0 to target (ring expands into existence)
    this.scene.tweens.add({
      targets: this,
      radius: this.targetRadius,
      duration: BOSS_ARENA.FORM_DURATION,
      ease: 'Back.easeOut',
    });
  }

  /**
   * Per-frame update: redraw visuals and check player boundary collision.
   * Called from GameScene.update() between boss update and HUD update.
   */
  update(time, _delta) {
    if (!this.active || !this.gfx) return;

    this.gfx.clear();
    this._drawRing(time);
    this._drawMines(time);
    this._checkPlayerBoundary(time);
  }

  // ── Visual drawing ──────────────────────────────────────────────────────

  /** Draw dual-layer energy wall: outer glow + inner ring, both pulsing. */
  _drawRing(time) {
    const pulse = 0.5 + 0.5 * Math.sin(time * BOSS_ARENA.WALL_PULSE_SPEED);

    // Outer glow ring (wider, more transparent)
    this.gfx.lineStyle(
      BOSS_ARENA.WALL_GLOW_THICKNESS,
      BOSS_ARENA.WALL_GLOW_COLOR,
      BOSS_ARENA.WALL_GLOW_ALPHA * (0.7 + 0.3 * pulse),
    );
    this.gfx.strokeCircle(this.centerX, this.centerY, this.radius);

    // Inner energy wall ring (thinner, more opaque)
    this.gfx.lineStyle(
      BOSS_ARENA.WALL_THICKNESS,
      BOSS_ARENA.WALL_COLOR,
      BOSS_ARENA.WALL_ALPHA * (0.8 + 0.2 * pulse),
    );
    this.gfx.strokeCircle(this.centerX, this.centerY, this.radius);
  }

  /** Draw small pulsing mine dots evenly spaced around the ring perimeter. */
  _drawMines(time) {
    const count = BOSS_ARENA.MINE_COUNT;
    const mineR = BOSS_ARENA.MINE_RADIUS;

    for (let i = 0; i < count; i++) {
      // Slow rotation so mines orbit the perimeter visually
      const angle = (i / count) * Math.PI * 2 + time * 0.0005;
      const mx = this.centerX + Math.cos(angle) * this.radius;
      const my = this.centerY + Math.sin(angle) * this.radius;
      // Per-mine pulse offset for visual variety
      const minePulse = 0.6 + 0.4 * Math.sin(time * 0.004 + i);
      this.gfx.fillStyle(BOSS_ARENA.MINE_COLOR, minePulse);
      this.gfx.fillCircle(mx, my, mineR);
    }
  }

  // ── Boundary collision ──────────────────────────────────────────────────

  /**
   * Check if the player is at or beyond the arena boundary.
   * If so, push them back inside and apply damage with cooldown.
   */
  _checkPlayerBoundary(time) {
    if (this._dissolving) return;
    const player = this.scene.player;
    if (!player?.active) return;

    const dx = player.x - this.centerX;
    const dy = player.y - this.centerY;
    const dist = Math.sqrt(dx * dx + dy * dy);

    // Player is outside or touching the boundary (20px margin for soft containment)
    if (dist >= this.radius - 20) {
      // Push player back inside
      const angle = Math.atan2(dy, dx);
      const pushDist = this.radius - 25;
      player.x = this.centerX + Math.cos(angle) * pushDist;
      player.y = this.centerY + Math.sin(angle) * pushDist;

      // Apply damage with cooldown (ARENA-03: 15 DPS with 500ms ticks)
      if (time - this._lastDamageTime >= BOSS_ARENA.DAMAGE_COOLDOWN) {
        this._lastDamageTime = time;
        const dmgPerTick = Math.ceil(
          BOSS_ARENA.DAMAGE_PER_SECOND * (BOSS_ARENA.DAMAGE_COOLDOWN / 1000),
        );
        this.scene.damagePlayer(dmgPerTick, 'arena_boundary');
      }
    }
  }

  // ── Lifecycle ───────────────────────────────────────────────────────────

  /**
   * Dissolve the arena ring (shrink to 0 over DISSOLVE_DURATION ms).
   * Called on boss death — arena collapses while camera is still zoomed out
   * for a dramatic visual.
   */
  dissolve() {
    if (!this.active) return;
    this._dissolving = true;

    this.scene.tweens.add({
      targets: this,
      radius: 0,
      duration: BOSS_ARENA.DISSOLVE_DURATION,
      ease: 'Sine.easeIn',
      onComplete: () => {
        this.active = false;
        if (this.gfx) {
          this.gfx.destroy();
          this.gfx = null;
        }
      },
    });
  }

  /** Hard cleanup — called on scene shutdown. */
  destroy() {
    this.active = false;
    if (this.gfx) {
      this.gfx.destroy();
      this.gfx = null;
    }
  }
}
