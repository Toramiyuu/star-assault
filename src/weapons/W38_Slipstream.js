/**
 * W38 Slipstream — Survivor.io VS Thousand Edge
 *
 * Fires bullets in the player's movement direction while moving.
 * When the player is stationary, no bullets are fired.
 * Driven entirely by update() — getBaseInterval() returns 99999.
 *
 * Levels:
 *   L1: fire every 120ms while moving
 *   L2: fire every 100ms while moving
 *   L3: fire every  85ms while moving
 *   L4: fire every  70ms while moving
 *   L5: fire every  55ms while moving
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const FIRE_INTERVALS = [120, 100, 85, 70, 55];
const MOVE_THRESHOLD = 20;

export class W38_Slipstream extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._accumTime = 0;
  }

  getBaseInterval() {
    return 99999; // driven by update()
  }

  // Override full update so we bypass the parent fire() timer entirely
  update(time, delta) {
    if (!this.active) return;

    const player = this.scene.player;
    if (!player?.active) return;

    const speed = player.body?.speed ?? 0;
    if (speed <= MOVE_THRESHOLD) {
      // Not moving — don't fire, don't accumulate
      this._accumTime = 0;
      return;
    }

    this._accumTime += delta;
    const fireInterval = FIRE_INTERVALS[this.level - 1] ?? 120;

    if (this._accumTime >= fireInterval) {
      this._accumTime -= fireInterval;
      this._fireSlipstream();
    }
  }

  _fireSlipstream() {
    const player = this.scene.player;
    if (!player?.active) return;

    const angle = this.scene.facingAngle ?? -Math.PI / 2;
    const speed = 700;
    const vx    = Math.cos(angle) * speed;
    const vy    = Math.sin(angle) * speed;
    const dmg   = (this.scene.playerDamage || 10) * 0.7; // lighter per-bullet damage

    this.spawnBullet(player.x, player.y, vx, vy, {
      damage: dmg,
      textureKey: 'weapon_icon_W38',
      noRotation: true,
      scale: 0.10,
    });
  }
}
