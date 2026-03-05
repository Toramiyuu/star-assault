/**
 * W19 BeamLancer — DRG Breach Cutter / Dual parallel piercing projectiles
 *
 * Fires 2 bullets simultaneously aimed at the nearest enemy but offset
 * ±30px perpendicular to the aim direction. A visual line is drawn between
 * the two bullet positions each frame via drawEffects().
 *
 * The damage zone between the bullets is visual only — actual damage is
 * delivered by the two piercing bullets themselves.
 *
 * Levels:
 *   L1: 2800ms
 *   L2: 2400ms
 *   L3: 2000ms
 *   L4: 1600ms
 *   L5: 1200ms, 3 parallel bullets (tighter formation)
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS    = [2800, 2400, 2000, 1600, 1200];
const BULLET_SPEED = 700;
const PERP_OFFSET  = 30; // px perpendicular offset between the 2 bullets

export class W19_BeamLancer extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._lancer1 = null;
    this._lancer2 = null;
    this._lancer3 = null; // L5 only
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 2800;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const target = this.getClosestEnemy();
    let angle;

    if (target) {
      angle = Math.atan2(target.y - player.y, target.x - player.x);
    } else {
      angle = this.scene.facingAngle ?? -Math.PI / 2;
    }

    const cos  = Math.cos(angle);
    const sin  = Math.sin(angle);
    // Perpendicular vector
    const perpX = -sin;
    const perpY = cos;

    const vx = cos * BULLET_SPEED;
    const vy = sin * BULLET_SPEED;

    // Bullet A — offset +perp
    this._lancer1 = this.spawnBullet(
      player.x + perpX * PERP_OFFSET,
      player.y + perpY * PERP_OFFSET,
      vx, vy,
      { textureKey: 'weapon_icon_W19', noRotation: true, scale: 0.12, pierce: 99 }
    );

    // Bullet B — offset -perp
    this._lancer2 = this.spawnBullet(
      player.x - perpX * PERP_OFFSET,
      player.y - perpY * PERP_OFFSET,
      vx, vy,
      { textureKey: 'weapon_icon_W19', noRotation: true, scale: 0.12, pierce: 99 }
    );

    // L5: 3rd center bullet
    if (this.level >= 5) {
      this._lancer3 = this.spawnBullet(
        player.x, player.y,
        vx, vy,
        { textureKey: 'weapon_icon_W19', noRotation: true, scale: 0.12, pierce: 99 }
      );
    }
  }

  /**
   * Draw the line connecting the two lancer bullets each frame.
   * Called by WeaponManager.update() after weapon.update().
   */
  drawEffects(graphics) {
    const b1 = this._lancer1;
    const b2 = this._lancer2;

    if (b1?.active && b2?.active) {
      graphics.lineStyle(3, 0xff00aa, 0.8);
      graphics.lineBetween(b1.x, b1.y, b2.x, b2.y);
      // Glow layer
      graphics.lineStyle(10, 0xff00aa, 0.2);
      graphics.lineBetween(b1.x, b1.y, b2.x, b2.y);
    }

    // L5: draw lines from both outer to center
    const b3 = this._lancer3;
    if (b1?.active && b3?.active) {
      graphics.lineStyle(2, 0xff44cc, 0.5);
      graphics.lineBetween(b1.x, b1.y, b3.x, b3.y);
    }
    if (b2?.active && b3?.active) {
      graphics.lineStyle(2, 0xff44cc, 0.5);
      graphics.lineBetween(b2.x, b2.y, b3.x, b3.y);
    }
  }
}
