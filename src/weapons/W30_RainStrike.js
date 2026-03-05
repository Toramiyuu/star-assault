/**
 * W30 RainStrike — Vampire Survivors Santa Water / Artillery style
 *
 * Shells fall from the top of the screen into the enemy cluster zone.
 * Each shell has a bright visual trail, then explodes on landing.
 *
 * Levels:
 *   L1: 2500ms interval, 1 shell, 30 dmg,  80px AoE
 *   L2: 2200ms interval, 1 shell, 40 dmg,  90px AoE
 *   L3: 1900ms interval, 2 shells, 52 dmg, 100px AoE
 *   L4: 1500ms interval, 2 shells, 67 dmg, 115px AoE
 *   L5: 1100ms interval, 3 shells, 85 dmg, 135px AoE
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy } from '../utils/CombatUtils.js';
import { GAME } from '../config/constants.js';

const INTERVALS    = [2500, 2200, 1900, 1500, 1100];
const SHELL_COUNTS = [1, 1, 2, 2, 3];
const DAMAGES      = [30, 40, 52, 67, 85];
const AOE_RADII    = [80, 90, 100, 115, 135];

// Shell speed and travel time — shells land ~900px below spawn (inside enemy zone)
const SHELL_SPEED      = 700;  // px/s downward
const SHELL_TRAVEL_PX  = 920;  // px before impact (lands in mid-screen enemy zone)
const SHELL_TRAVEL_MS  = Math.round((SHELL_TRAVEL_PX / SHELL_SPEED) * 1000); // ~1314ms

export class W30_RainStrike extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 2500;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const count = SHELL_COUNTS[this.level - 1] ?? 1;
    const dmg   = DAMAGES[this.level - 1] ?? 30;
    const aoeR  = AOE_RADII[this.level - 1] ?? 80;

    for (let i = 0; i < count; i++) {
      // Spread shells across the screen width, biased toward player X
      const tx = Phaser.Math.Clamp(
        player.x + (Math.random() - 0.5) * GAME.WIDTH * 0.6,
        60,
        GAME.WIDTH - 60,
      );
      this._spawnShell(tx, dmg, aoeR);
    }
  }

  _spawnShell(targetX, dmg, aoeR) {
    // Use tinted default bullet so the shell is clearly visible while falling
    const bullet = this.spawnBullet(targetX, -60, 0, SHELL_SPEED, {
      tint: 0x66bbff,
      noRotation: true,
      scale: 0.18,
      damage: dmg,
      pierce: 2,
    });

    if (!bullet) return;

    // Use delayedCall — reliable regardless of pool update-loop mechanics
    this.scene.time.delayedCall(SHELL_TRAVEL_MS, () => {
      if (!bullet.active) return;
      const cx = bullet.x;
      const cy = bullet.y;
      bullet.setActive(false).setVisible(false);
      if (bullet.body) bullet.body.enable = false;
      this._spawnImpact(cx, cy, dmg, aoeR);
    });
  }

  _spawnImpact(cx, cy, dmg, aoeR) {
    // Impact explosion visual
    const boom = this.scene.add.circle(cx, cy, aoeR * 0.4, 0x0088ff, 0.8).setDepth(19);
    const ring  = this.scene.add.circle(cx, cy, aoeR * 0.2, 0xffffff, 0.6).setDepth(20);
    this.scene.tweens.add({
      targets: [boom, ring],
      scaleX: 2.8,
      scaleY: 2.8,
      alpha: 0,
      duration: 400,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (boom?.scene) boom.destroy();
        if (ring?.scene) ring.destroy();
      },
    });

    // AoE damage
    const enemies = this.getEnemiesInRadius(cx, cy, aoeR);
    for (const e of enemies) {
      let hp = (e.getData('hp') || 0) - dmg;
      e.setData('hp', hp);
      e.setTint(0x0088ff);
      this.scene.time.delayedCall(100, () => { if (e.active) e.clearTint(); });
      if (hp <= 0 && e.active) {
        this.scene.time.delayedCall(0, () => { if (e.active) killEnemy(this.scene, e); });
      }
    }
  }

  onDestroy() {
    // Shells clean themselves up via bounds check in spawnBullet update
  }
}
