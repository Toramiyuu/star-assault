/**
 * W39 VoidCoil — Survivor.io HoT Hailstorm
 *
 * Accumulates power charge while the player moves.
 * When the player stops (speed < 30), detonates a radial AoE
 * scaled by the accumulated charge (0.0 to 1.0).
 *
 * Charge mechanic:
 *   - chargeRate per second: [0.30, 0.35, 0.40, 0.45, 0.50][level-1]
 *   - Full charge (1.0) requires ~2-3s of continuous movement
 *   - Detonate radius: 150 + charge * 250 (150-400px)
 *   - Detonate damage: (20 + charge * 80) * levelMultiplier
 *   - Minimum charge to detonate: 0.2
 *
 * Visual: growing teal aura drawn via aoeGraphics each frame.
 * Driven entirely by update() — getBaseInterval() returns 99999.
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const CHARGE_RATES   = [0.30, 0.35, 0.40, 0.45, 0.50]; // per second
const LEVEL_MULTS    = [1.0, 1.2, 1.4, 1.7, 2.0];
const MOVING_THRESHOLD = 30;
const MIN_CHARGE_DETONATE = 0.2;

export class W39_VoidCoil extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._charge     = 0;
    this._detonating = false;
  }

  getBaseInterval() {
    return 99999; // driven by update()
  }

  // Override full update to bypass parent fire() timer
  update(time, delta) {
    if (!this.active) return;

    const player = this.scene.player;
    if (!player?.active) return;

    const speed = player.body?.speed ?? 0;
    const lvIdx = this.level - 1;

    if (speed > MOVING_THRESHOLD) {
      // Accumulate charge while moving (delta is in ms, convert to seconds)
      const chargeRate = CHARGE_RATES[lvIdx] ?? 0.30;
      this._charge = Math.min(1.0, this._charge + (delta / 1000) * chargeRate);
      this._detonating = false;

      // Draw growing aura via aoeGraphics (cleared each frame by WeaponManager)
      if (this.manager.aoeGraphics && this._charge > 0.05) {
        const aura = this.manager.aoeGraphics;
        const auraRadius = 20 + this._charge * 60;
        aura.fillStyle(0x00aaff, 0.15 * this._charge);
        aura.fillCircle(player.x, player.y, auraRadius);
        // Inner bright ring
        aura.lineStyle(2, 0x88eeff, 0.5 * this._charge);
        aura.strokeCircle(player.x, player.y, auraRadius);
      }
    } else {
      // Stationary — detonate if enough charge built
      if (this._charge >= MIN_CHARGE_DETONATE && !this._detonating) {
        this._detonating = true;
        this._detonate(player.x, player.y, lvIdx);
      }
    }
  }

  _detonate(x, y, lvIdx) {
    const radius = 150 + this._charge * 250;
    const dmg    = (20 + this._charge * 80) * (LEVEL_MULTS[lvIdx] ?? 1.0);

    // Apply damage
    this.manager.damageEnemiesInRadius(x, y, radius, dmg);

    // Detonation visual — expanding ring
    const ring = this.scene.add.circle(x, y, 20, 0x00aaff, 0.5).setDepth(20);
    this.scene.tweens.add({
      targets: ring,
      scaleX: radius / 20,
      scaleY: radius / 20,
      alpha: 0,
      duration: 400,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });

    // Camera shake proportional to charge
    this.scene.cameras.main.shake(100 + this._charge * 100, 0.003 + this._charge * 0.005);

    // Reset
    this._charge     = 0;
    this._detonating = false;
  }

  drawEffects(graphics, time) {
    // aoeGraphics drawing is handled in update() since we need player position each frame
  }
}
