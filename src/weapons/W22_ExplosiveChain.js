/**
 * W22 ExplosiveChain — DMD Combust style
 *
 * Killed enemies explode in a chain reaction, dealing AoE damage to nearby foes.
 * Cascaded kills also trigger new explosions — deadly in dense enemy clusters.
 *
 * Subscribes to the 'enemyKilled' scene event rather than firing on a timer.
 *
 * Levels:
 *   L1: 15 chain dmg, 120px radius
 *   L2: 20 chain dmg, 130px radius
 *   L3: 26 chain dmg, 140px radius
 *   L4: 33 chain dmg, 155px radius
 *   L5: 42 chain dmg, 170px radius
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy } from '../utils/CombatUtils.js';

const CHAIN_DMGS   = [15, 20, 26, 33, 42];
const RADII        = [120, 130, 140, 155, 170];

export class W22_ExplosiveChain extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._onKill = null;
  }

  getBaseInterval() {
    return 99999; // never auto-fires — relies on kill events
  }

  onCreate() {
    this._onKill = (x, y) => this._explode(x, y);
    this.scene.events.on('enemyKilled', this._onKill, this);
  }

  _explode(x, y) {
    const dmg    = CHAIN_DMGS[this.level - 1] ?? 15;
    const radius = RADII[this.level - 1] ?? 120;

    // Visual: orange flash circle
    const flash = this.scene.add.circle(x, y, radius * 0.6, 0xff6600, 0.5).setDepth(17);
    const ring  = this.scene.add.circle(x, y, radius * 0.15, 0xff9900, 0.8).setDepth(18);
    this.scene.tweens.add({
      targets: [flash, ring],
      scaleX: 2.2,
      scaleY: 2.2,
      alpha: 0,
      duration: 400,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (flash && flash.scene) flash.destroy();
        if (ring  && ring.scene)  ring.destroy();
      },
    });

    // Damage nearby enemies
    const enemies = this.getEnemiesInRadius(x, y, radius);
    for (const e of enemies) {
      let hp = (e.getData('hp') || 0) - dmg;
      e.setData('hp', hp);
      e.setTint(0xff6600);
      this.scene.time.delayedCall(100, () => { if (e.active) e.clearTint(); });
      if (hp <= 0 && e.active) {
        // Capture position before kill — chain reaction via event
        const ex = e.x;
        const ey = e.y;
        this.scene.time.delayedCall(0, () => { if (e.active) killEnemy(this.scene, e); });
      }
    }
  }

  onDestroy() {
    if (this._onKill) {
      this.scene.events.off('enemyKilled', this._onKill, this);
      this._onKill = null;
    }
  }
}
