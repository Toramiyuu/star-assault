/**
 * Undertow.js - C04 Control Weapon (Active Button)
 *
 * Active weapon: pressing the action button places an orange anchor at the
 * player's current position. Once placed, an energy river of animated particles
 * flows from anchor toward player. Enemies within ±30px of the river line are
 * dragged toward the player at 80px/s.
 *
 * Level 1: River width ±30px; drag speed 80px/s; anchor lasts 15s
 * Level 2: River width ±50px; drag speed 120px/s; anchor has no range limit
 * Level 3: MAELSTROM — when player crosses their own river line, trigger 250px
 *          whirlpool at the crossing point: all enemies within 250px freeze 3s
 *
 * Max 1 anchor at a time. Placing new anchor removes old.
 *
 * River particles: 4-6 small orange circles animated from anchor toward player,
 * looping continuously.
 * Anchor visual: orange filled circle 12px + downward triangle 8px below.
 */

import { ControlWeaponBase } from './ControlWeaponBase.js';

const ANCHOR_DURATION = 15000;     // ms (L1 default; L2+ effectively unlimited via long timer)
const RIVER_WIDTH_L1 = 30;         // ±px perpendicular to river line
const RIVER_WIDTH_L2 = 50;
const DRAG_SPEED_L1 = 80;          // px/s toward player
const DRAG_SPEED_L2 = 120;
const PARTICLE_COUNT = 5;
const PARTICLE_SPEED = 60;         // px/s along anchor→player
const PARTICLE_RADIUS = 5;
const MAELSTROM_RADIUS = 250;      // px
const MAELSTROM_FREEZE_DURATION = 3000; // ms

export class Undertow extends ControlWeaponBase {
  constructor(scene) {
    super(scene);

    this._anchorX = 0;
    this._anchorY = 0;
    this._anchorActive = false;
    this._anchorExpireTime = 0;

    // Graphics
    this._anchorGraphics = null;
    this._riverGraphics = null;

    // Animated river particles (manual array)
    this._particles = [];
    this._particleTimer = 0;

    // L3 Maelstrom crossing detection
    this._lastPlayerSide = null;  // 1 or -1 (which side of river line player is on)
    this._maelstromCooldown = 0;  // ms
    this._whirlpoolGraphics = null;
  }

  onActivate() {
    this._anchorGraphics = this.scene.add.graphics().setDepth(20);
    this._riverGraphics = this.scene.add.graphics().setDepth(18);
  }

  onDeactivate() {
    this._clearAnchor();
    if (this._anchorGraphics) {
      this._anchorGraphics.destroy();
      this._anchorGraphics = null;
    }
    if (this._riverGraphics) {
      this._riverGraphics.destroy();
      this._riverGraphics = null;
    }
  }

  /**
   * Called when the player presses the active button.
   * Places (or replaces) the anchor at player position.
   */
  triggerActive() {
    const player = this.scene.player;
    if (!player?.active) return;

    this._clearAnchor();

    this._anchorX = player.x;
    this._anchorY = player.y;
    this._anchorActive = true;
    this._anchorExpireTime = this.scene.time.now + (this.level >= 2 ? 999999 : ANCHOR_DURATION);
    this._lastPlayerSide = null;
    this._particles = [];

    // Initialize particles distributed along the river
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this._particles.push({
        progress: i / PARTICLE_COUNT, // 0 = anchor, 1 = player
        alpha: 0.7 + (i % 2) * 0.2,
      });
    }
  }

  onUpdate(delta) {
    if (!this._anchorActive) return;

    const now = this.scene.time.now;
    const player = this.scene.player;
    if (!player?.active) return;

    // Anchor expiry
    if (now >= this._anchorExpireTime) {
      this._clearAnchor();
      return;
    }

    // Maelstrom cooldown
    if (this._maelstromCooldown > 0) {
      this._maelstromCooldown -= delta;
    }

    const dt = delta / 1000;
    const px = player.x;
    const py = player.y;
    const ax = this._anchorX;
    const ay = this._anchorY;

    // River direction vector (anchor -> player, normalized)
    const rdx = px - ax;
    const rdy = py - ay;
    const riverLen = Math.sqrt(rdx * rdx + rdy * rdy);
    if (riverLen < 5) return; // player standing on anchor

    const rnx = rdx / riverLen; // normalized river direction
    const rny = rdy / riverLen;

    // Update river particles
    const dt_particle = (PARTICLE_SPEED * dt) / riverLen; // progress per frame
    for (const p of this._particles) {
      p.progress += dt_particle;
      if (p.progress >= 1.0) p.progress -= 1.0;
    }

    // Draw anchor + river
    this._drawAnchorAndRiver(ax, ay, px, py, rnx, rny, riverLen);

    // Drag enemies in river
    const riverWidth = this.level >= 2 ? RIVER_WIDTH_L2 : RIVER_WIDTH_L1;
    const dragSpeed = this.level >= 2 ? DRAG_SPEED_L2 : DRAG_SPEED_L1;
    this._dragEnemiesInRiver(ax, ay, px, py, rnx, rny, riverLen, riverWidth, dragSpeed, dt);

    // Unfreeze enemies whose freeze has expired
    this._updateFrozenEnemies(delta);

    // L3 Maelstrom: detect player crossing river line
    if (this.level >= 3 && this._maelstromCooldown <= 0) {
      // Perpendicular to river = (-rny, rnx). Player side = dot with perp
      const toPlayerX = px - ax;
      const toPlayerY = py - ay;
      // Project player position onto perpendicular to river
      // (sign indicates which side of the river line the player is on)
      const side = Math.sign((toPlayerX * -rny) + (toPlayerY * rnx));
      if (this._lastPlayerSide !== null && side !== 0 && side !== this._lastPlayerSide) {
        // Player crossed the river line
        this._triggerMaelstrom(px, py);
      }
      if (side !== 0) this._lastPlayerSide = side;
    }
  }

  // ---- Private helpers ----

  _drawAnchorAndRiver(ax, ay, px, py, rnx, rny, riverLen) {
    if (!this._anchorGraphics) return;

    // Draw anchor: orange filled circle + downward triangle
    this._anchorGraphics.clear();
    this._anchorGraphics.fillStyle(0xFF8800, 1.0);
    this._anchorGraphics.fillCircle(ax, ay, 12);
    // Triangle below circle (pointing down)
    this._anchorGraphics.fillTriangle(
      ax - 8, ay + 12,
      ax + 8, ay + 12,
      ax, ay + 24,
    );

    // River graphics: draw particles + guide line
    if (!this._riverGraphics) return;
    this._riverGraphics.clear();

    // Faint guide line
    this._riverGraphics.lineStyle(1, 0xFF8800, 0.2);
    this._riverGraphics.beginPath();
    this._riverGraphics.moveTo(ax, ay);
    this._riverGraphics.lineTo(px, py);
    this._riverGraphics.strokePath();

    // Animated particles
    for (const p of this._particles) {
      const ex = ax + rnx * riverLen * p.progress;
      const ey = ay + rny * riverLen * p.progress;
      this._riverGraphics.fillStyle(0xFF8800, p.alpha);
      this._riverGraphics.fillCircle(ex, ey, PARTICLE_RADIUS);
    }
  }

  _dragEnemiesInRiver(ax, ay, px, py, rnx, rny, riverLen, riverWidth, dragSpeed, dt) {
    const enemies = this.scene.enemies?.getChildren() ?? [];
    for (const e of enemies) {
      if (!e.active) continue;
      if (e.getData('frozen')) continue;

      // Check if enemy is within ±riverWidth of the river line segment
      if (!this._isOnRiver(e.x, e.y, ax, ay, rnx, rny, riverLen, riverWidth)) continue;

      // Drag enemy along river direction toward player (from anchor to player)
      // Remove perpendicular velocity, add river-direction component
      if (e.body) {
        const vx = e.body.velocity.x;
        const vy = e.body.velocity.y;

        // Perpendicular component
        const perpDot = vx * (-rny) + vy * rnx;
        const perpX = perpDot * (-rny);
        const perpY = perpDot * rnx;

        // New velocity: strip perpendicular, add drag toward player
        const newVx = (vx - perpX) + rnx * dragSpeed;
        const newVy = (vy - perpY) + rny * dragSpeed;
        e.body.setVelocity(newVx, newVy);
      }
    }
  }

  _isOnRiver(ex, ey, ax, ay, rnx, rny, riverLen, riverWidth) {
    // Vector from anchor to enemy
    const dx = ex - ax;
    const dy = ey - ay;

    // Projection along river direction (0..riverLen)
    const along = dx * rnx + dy * rny;
    if (along < 0 || along > riverLen) return false;

    // Perpendicular distance from river line
    const perp = Math.abs(dx * (-rny) + dy * rnx);
    return perp <= riverWidth;
  }

  _updateFrozenEnemies(delta) {
    const enemies = this.scene.enemies?.getChildren() ?? [];
    for (const e of enemies) {
      if (!e.active) continue;
      const frozenUntil = e.getData('frozenUntil') ?? 0;
      if (frozenUntil > 0 && this.scene.time.now >= frozenUntil) {
        e.setData('frozen', false);
        e.setData('frozenUntil', 0);
        // Restore enemy movement
        const speed = e.getData('speed') ?? 60;
        e.body?.setVelocity(0, speed);
      }
    }
  }

  _triggerMaelstrom(cx, cy) {
    this._maelstromCooldown = 6000; // 6s between maelstroms

    // Freeze all enemies within 250px
    const now = this.scene.time.now;
    const enemies = this.scene.enemies?.getChildren() ?? [];
    for (const e of enemies) {
      if (!e.active) continue;
      const dx = e.x - cx;
      const dy = e.y - cy;
      if (Math.sqrt(dx * dx + dy * dy) < MAELSTROM_RADIUS) {
        e.setData('frozen', true);
        e.setData('frozenUntil', now + MAELSTROM_FREEZE_DURATION);
        e.body?.setVelocity(0, 0);
        // Tint frozen enemies blue
        if (!e.getData('isElite')) {
          e.setTint(0x88ccff);
        }
      }
    }

    // Whirlpool visual: expanding ring graphic
    const wg = this.scene.add.graphics().setDepth(25);
    wg.lineStyle(4, 0xFF8800, 1.0);
    wg.strokeCircle(cx, cy, 10);

    this.scene.tweens.add({
      targets: wg,
      scaleX: MAELSTROM_RADIUS / 10,
      scaleY: MAELSTROM_RADIUS / 10,
      alpha: 0,
      duration: 600,
      ease: 'Quad.easeOut',
      onComplete: () => wg.destroy(),
    });

    // Camera shake
    this.scene.cameras.main.shake(150, 0.006);
  }

  _clearAnchor() {
    this._anchorActive = false;
    this._particles = [];
    if (this._anchorGraphics) this._anchorGraphics.clear();
    if (this._riverGraphics) this._riverGraphics.clear();
  }
}
