/**
 * W26 SoulRing — Vampire Survivors King Bible style
 *
 * A ring of orbiting energy blasts rotates clockwise around the player.
 * Every 500ms the orbs deal damage to nearby enemies.
 * Uses the same angle+trig orbit pattern as OrbitalCannon.js.
 *
 * Levels:
 *   L1: 4 orbs, radius 100px, 12 dmg per tick (500ms)
 *   L2: 4 orbs, radius 110px, 16 dmg per tick
 *   L3: 6 orbs, radius 120px, 21 dmg per tick
 *   L4: 6 orbs, radius 130px, 27 dmg per tick
 *   L5: 8 orbs, radius 150px, 35 dmg per tick
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy } from '../utils/CombatUtils.js';

const ORB_COUNTS    = [4, 4, 6, 6, 8];
const ORB_RADII     = [100, 110, 120, 130, 150];
const ORB_DAMAGES   = [12, 16, 21, 27, 35];
const RING_SPEED    = 1.2; // rad/s clockwise
const DAMAGE_RADIUS = 30;  // damage hitbox per orb
const DAMAGE_TICK   = 500; // ms between damage applications

export class W26_SoulRing extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._ringAngle    = 0;
    this._lastDamageTick = 0;
  }

  getBaseInterval() {
    return 99999; // update() drives behavior
  }

  update(time, delta) {
    if (!this.active) return;

    const player = this.scene.player;
    if (!player?.active) return;

    const dt = delta / 1000;
    // Clockwise rotation: subtract angle
    this._ringAngle -= RING_SPEED * dt;

    const count  = ORB_COUNTS[this.level - 1] ?? 4;
    const radius = ORB_RADII[this.level - 1] ?? 100;
    const dmg    = ORB_DAMAGES[this.level - 1] ?? 12;

    // Draw orbs using aoeGraphics (cleared each frame by WeaponManager.update)
    const g = this.manager.aoeGraphics;
    for (let i = 0; i < count; i++) {
      const angle = this._ringAngle + (i / count) * Math.PI * 2;
      const ox = player.x + Math.cos(angle) * radius;
      const oy = player.y + Math.sin(angle) * radius;

      // Gold glow halo
      g.fillStyle(0xffcc00, 0.25);
      g.fillCircle(ox, oy, 14);
      // Main orb
      g.fillStyle(0xffcc00, 0.85);
      g.fillCircle(ox, oy, 10);
      // Bright center
      g.fillStyle(0xffffff, 0.6);
      g.fillCircle(ox, oy, 4);
    }

    // Damage tick — every 500ms check all orb positions
    if (time - this._lastDamageTick >= DAMAGE_TICK) {
      this._lastDamageTick = time;
      for (let i = 0; i < count; i++) {
        const angle = this._ringAngle + (i / count) * Math.PI * 2;
        const ox = player.x + Math.cos(angle) * radius;
        const oy = player.y + Math.sin(angle) * radius;
        this._damageAtOrb(ox, oy, dmg);
      }
    }
  }

  _damageAtOrb(ox, oy, dmg) {
    const enemies = this.getEnemiesInRadius(ox, oy, DAMAGE_RADIUS);
    for (const e of enemies) {
      let hp = (e.getData('hp') || 0) - dmg;
      e.setData('hp', hp);
      e.setTint(0xffcc00);
      this.scene.time.delayedCall(80, () => { if (e.active) e.clearTint(); });
      if (hp <= 0 && e.active) {
        this.scene.time.delayedCall(0, () => { if (e.active) killEnemy(this.scene, e); });
      }
    }
  }

  onDestroy() {
    // No persistent graphics objects — aoeGraphics is owned by WeaponManager
  }
}
