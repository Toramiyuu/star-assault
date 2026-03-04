/**
 * W14 PlasmaWhip — VS Whip / Alternating left-right melee arc
 *
 * Fires alternating arc sweeps left and right relative to scene.facingAngle.
 * Drawn as a graphic arc; damages all enemies in a semicircle on that side.
 *
 * Levels:
 *   L1: 900ms, radius 150, 22 dmg
 *   L2: 800ms, radius 165, 28 dmg
 *   L3: 700ms, radius 180, 35 dmg
 *   L4: 580ms, radius 200, 44 dmg
 *   L5: 450ms, radius 225, 55 dmg
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy, flashEnemy } from '../utils/CombatUtils.js';

const INTERVALS = [900, 800, 700, 580, 450];
const RADII     = [150, 165, 180, 200, 225];
const DAMAGES   = [22, 28, 35, 44, 55];

export class W14_PlasmaWhip extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._whipSide = 1; // toggles between +1 (right) and -1 (left)
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 900;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const base   = this.scene.facingAngle ?? -Math.PI / 2;
    const side   = this._whipSide;
    this._whipSide = -this._whipSide;

    const radius = RADII[this.level - 1] ?? 150;
    const dmg    = DAMAGES[this.level - 1] ?? 22;

    // Arc sweep: from base + side*0.1 to base + side*1.4 (about 75° arc)
    const startAngle = base + side * 0.1;
    const endAngle   = base + side * 1.4;

    // Draw arc
    const g = this.scene.add.graphics().setDepth(14);
    g.lineStyle(6, 0xcc88ff, 0.9);
    g.beginPath();
    const steps = 16;
    const range = endAngle - startAngle;
    for (let i = 0; i <= steps; i++) {
      const a  = startAngle + (i / steps) * range;
      const px = player.x + Math.cos(a) * radius;
      const py = player.y + Math.sin(a) * radius;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.strokePath();
    // Outer glow
    g.lineStyle(14, 0xcc88ff, 0.3);
    g.beginPath();
    for (let i = 0; i <= steps; i++) {
      const a  = startAngle + (i / steps) * range;
      const px = player.x + Math.cos(a) * radius;
      const py = player.y + Math.sin(a) * radius;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.strokePath();

    // Fade out after 200ms
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: 200,
      ease: 'Quad.easeOut',
      onComplete: () => g.destroy(),
    });

    // Damage all enemies in the arc (full radius — close enough to a semicircle)
    const enemies = this.manager.getEnemiesInRadius(player.x, player.y, radius);
    for (const e of enemies) {
      if (!e.active) continue;

      // Angular filter: check if enemy is on this side's arc
      const ex    = e.x - player.x;
      const ey    = e.y - player.y;
      const eAngle = Math.atan2(ey, ex);
      // Normalize difference to [-PI, PI]
      let diff = eAngle - base;
      while (diff > Math.PI)  diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      // Enemy must be within side's arc (side*0.0 to side*1.5)
      if (side > 0 && (diff < 0 || diff > 1.5)) continue;
      if (side < 0 && (diff > 0 || diff < -1.5)) continue;

      flashEnemy(this.scene, e, 0xcc88ff, 60);
      let hp = (e.getData('hp') || 0) - dmg;
      e.setData('hp', hp);
      if (hp <= 0) {
        killEnemy(this.scene, e);
      }
    }
  }
}
