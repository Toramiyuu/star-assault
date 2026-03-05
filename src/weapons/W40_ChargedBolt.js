/**
 * W40 ChargedBolt — Survivor.io 20MTD Crossbow
 *
 * Auto-charges for a set duration then fires a massive pierce shot
 * in the player's facing direction. The charge timer resets after each shot.
 *
 * Charge times: [2000, 1750, 1500, 1200, 900]ms
 * Damage:       [80, 100, 130, 170, 220] * (playerDamage/10)
 * Pierce:       99 (effectively infinite)
 *
 * Visual: white charging glow on player grows as chargeTimer approaches chargeTime.
 * Driven entirely by update() — getBaseInterval() returns 99999.
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const CHARGE_TIMES = [2000, 1750, 1500, 1200, 900];
const DAMAGES      = [80, 100, 130, 170, 220];

export class W40_ChargedBolt extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._chargeTimer = 0;
    this._firing      = false;
  }

  getBaseInterval() {
    return 99999; // driven by update()
  }

  // Override full update to bypass parent fire() timer
  update(time, delta) {
    if (!this.active) return;

    const player = this.scene.player;
    if (!player?.active) return;

    this._chargeTimer += delta;
    const chargeTime = CHARGE_TIMES[this.level - 1] ?? 2000;
    const ratio      = Math.min(1.0, this._chargeTimer / chargeTime);

    // Draw charging glow via aoeGraphics (cleared each frame by WeaponManager)
    if (this.manager.aoeGraphics && ratio > 0.05) {
      const aoe = this.manager.aoeGraphics;
      const glowRadius = ratio * 40;
      aoe.fillStyle(0xffffff, 0.10 + ratio * 0.25);
      aoe.fillCircle(player.x, player.y, glowRadius);
      // Bright inner core
      if (ratio > 0.7) {
        aoe.fillStyle(0xffffff, 0.6 * (ratio - 0.7) / 0.3);
        aoe.fillCircle(player.x, player.y, glowRadius * 0.4);
      }
    }

    // Fire when fully charged
    if (this._chargeTimer >= chargeTime && !this._firing) {
      this._firing      = true;
      this._chargeTimer = 0;

      const angle = this.scene.facingAngle ?? -Math.PI / 2;
      const dmg   = (DAMAGES[this.level - 1] ?? 80) * ((this.scene.playerDamage || 10) / 10);
      const vx    = Math.cos(angle) * 1000;
      const vy    = Math.sin(angle) * 1000;

      this.spawnBullet(player.x, player.y, vx, vy, {
        damage: dmg,
        pierce: 99,
        textureKey: 'weapon_icon_W40',
        noRotation: true,
        scale: 0.20,
      });

      // Muzzle flash — big white burst
      const flash = this.scene.add.circle(player.x, player.y, 30, 0xffffff, 0.9).setDepth(30);
      this.scene.tweens.add({
        targets: flash,
        scaleX: 3,
        scaleY: 3,
        alpha: 0,
        duration: 150,
        ease: 'Quad.easeOut',
        onComplete: () => flash.destroy(),
      });

      this._firing = false;
    }
  }

  drawEffects(graphics, time) {
    // aoeGraphics drawing handled in update() to access player position each frame
  }
}
