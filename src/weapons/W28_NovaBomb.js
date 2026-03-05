/**
 * W28 NovaBomb — Survivor.io Molotov / Fire Zone style
 *
 * Throws a bomb to a random position 200-400px from the player.
 * On landing: spawns a lingering fire zone that deals damage every 300ms.
 *
 * Levels:
 *   L1: 5000ms interval, 100px radius, 12 dmg/tick
 *   L2: 3800ms interval, 130px radius, 21 dmg/tick
 *   L3: 2500ms interval, 165px radius, 35 dmg/tick
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy } from '../utils/CombatUtils.js';

const INTERVALS  = [5000, 3800, 2500];
const RADII      = [100, 130, 165];
const TICK_DMGS  = [12, 21, 35];

const THROW_DURATION = 600;  // ms projectile travels to target
const FIRE_DURATION  = 3000; // ms fire zone persists
const FIRE_TICK      = 300;  // ms between damage ticks

export class W28_NovaBomb extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 5000;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const radius = RADII[this.level - 1] ?? 100;
    const dmg    = TICK_DMGS[this.level - 1] ?? 12;

    // Target: random point 200-400px from player
    const angle  = Math.random() * Math.PI * 2;
    const dist   = 200 + Math.random() * 200;
    const tx = player.x + Math.cos(angle) * dist;
    const ty = player.y + Math.sin(angle) * dist;

    // Throw projectile visual — drawn circle (avoids PNG background issues)
    const bomb = this.scene.add.circle(player.x, player.y, 10, 0xff4400).setDepth(22);
    const bombGlow = this.scene.add.circle(player.x, player.y, 16, 0xff8800, 0.4).setDepth(21);

    this.scene.tweens.add({
      targets: [bomb, bombGlow],
      x: tx, y: ty,
      duration: THROW_DURATION,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (bomb?.scene) bomb.destroy();
        if (bombGlow?.scene) bombGlow.destroy();
        this._spawnFireZone(tx, ty, radius, dmg);
      },
    });
  }

  _spawnFireZone(cx, cy, radius, dmg) {
    // Animated explosion burst on landing
    if (this.scene.textures.exists('cp_bomb1_expl_0')) {
      const expl = this.scene.add.image(cx, cy, 'cp_bomb1_expl_0')
        .setScale(0.45).setDepth(24).setBlendMode(Phaser.BlendModes.ADD);
      let ef = 0;
      this.scene.time.addEvent({
        delay: 40, repeat: 8,
        callback: () => {
          ef++;
          if (!expl?.scene) return;
          if (ef > 8) { expl.destroy(); return; }
          expl.setTexture(`cp_bomb1_expl_${ef}`);
        },
      });
    }

    // Fire zone visual — pulsing red/orange circle
    const zone = this.scene.add.circle(cx, cy, radius, 0xff2200, 0.35).setDepth(14);
    const ring  = this.scene.add.circle(cx, cy, radius, 0xff6600, 0).setDepth(15);
    ring.setStrokeStyle(3, 0xff6600, 0.8);

    let elapsed = 0;
    const tickTimer = this.scene.time.addEvent({
      delay: FIRE_TICK,
      repeat: Math.floor(FIRE_DURATION / FIRE_TICK) - 1,
      callback: () => {
        if (!this.scene) return;
        elapsed += FIRE_TICK;

        // Pulse visual alpha
        const pulse = 0.25 + Math.sin(elapsed / 200) * 0.1;
        if (zone?.scene) zone.setAlpha(pulse);

        // Damage enemies in zone
        const enemies = this.getEnemiesInRadius(cx, cy, radius);
        for (const e of enemies) {
          let hp = (e.getData('hp') || 0) - dmg;
          e.setData('hp', hp);
          e.setTint(0xff4400);
          this.scene.time.delayedCall(100, () => { if (e.active) e.clearTint(); });
          if (hp <= 0 && e.active) {
            this.scene.time.delayedCall(0, () => { if (e.active) killEnemy(this.scene, e); });
          }
        }

        if (elapsed >= FIRE_DURATION) {
          if (zone?.scene) this.scene.tweens.add({
            targets: zone,
            alpha: 0,
            duration: 300,
            onComplete: () => {
              if (zone?.scene) zone.destroy();
              if (ring?.scene) ring.destroy();
            },
          });
          tickTimer.remove();
        }
      },
    });
  }

  onDestroy() {
    // Individual fire zones clean themselves up via timers
  }
}
