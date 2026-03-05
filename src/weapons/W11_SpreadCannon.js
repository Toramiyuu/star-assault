/**
 * W11 SpreadCannon — Survivor.io Shotgun
 *
 * Fires a fan of bullets in the scene.facingAngle direction.
 * The defining directional weapon — rewards moving toward enemies.
 *
 * Levels:
 *   L1: 5 bullets, 1200ms interval, 40° spread
 *   L2: 5 bullets, 1050ms interval, 40° spread
 *   L3: 7 bullets, 900ms interval, 43° spread
 *   L4: 7 bullets, 720ms interval, 43° spread
 *   L5: 9 bullets, 540ms interval, 46° spread
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

export class W11_SpreadCannon extends WeaponSubsystem {
  getBaseInterval() {
    return [1200, 1050, 900, 720, 540][this.level - 1] ?? 1200;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const angle    = this.scene.facingAngle ?? -Math.PI / 2;
    const count    = [5, 5, 7, 7, 9][this.level - 1] ?? 5;
    const spreadRad = [0.7, 0.7, 0.75, 0.75, 0.8][this.level - 1] ?? 0.7;
    const speed    = 700;

    for (let i = 0; i < count; i++) {
      const spreadAngle = angle + (i / (count - 1) - 0.5) * spreadRad;
      const vx = Math.cos(spreadAngle) * speed;
      const vy = Math.sin(spreadAngle) * speed;
      this.spawnBullet(player.x, player.y, vx, vy, { textureKey: 'weapon_icon_W11', noRotation: true, scale: 0.12 });
    }
  }
}
