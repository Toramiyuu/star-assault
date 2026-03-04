/**
 * W27 DroneSwarm — DRG Shredder Swarm style
 *
 * Spawns a burst of short-lived attack drones that scatter from the player.
 * Each drone damages the nearest enemy every 800ms during its 8s lifetime.
 *
 * Levels:
 *   L1: 8000ms interval, 3 drones, 10 dmg
 *   L2: 7200ms interval, 3 drones, 13 dmg
 *   L3: 6400ms interval, 4 drones, 17 dmg
 *   L4: 5500ms interval, 4 drones, 22 dmg
 *   L5: 4500ms interval, 5 drones, 28 dmg
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy } from '../utils/CombatUtils.js';

const INTERVALS   = [8000, 7200, 6400, 5500, 4500];
const DRONE_COUNTS = [3, 3, 4, 4, 5];
const DAMAGES      = [10, 13, 17, 22, 28];

const DRONE_SPEED    = 150;  // px/s
const DRONE_LIFETIME = 8000; // ms
const DRONE_TICK     = 800;  // ms between attacks
const DRONE_RANGE    = 80;   // px attack range

export class W27_DroneSwarm extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 8000;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const count = DRONE_COUNTS[this.level - 1] ?? 3;
    const dmg   = DAMAGES[this.level - 1] ?? 10;

    for (let i = 0; i < count; i++) {
      this._spawnDrone(player.x, player.y, dmg);
    }
  }

  _spawnDrone(startX, startY, dmg) {
    const drone = this.scene.add.circle(startX, startY, 8, 0x00aaff).setDepth(19);
    // Inner highlight
    const core = this.scene.add.circle(startX, startY, 3, 0x88eeff, 0.9).setDepth(20);

    // Random direction scatter
    const angle = Math.random() * Math.PI * 2;
    const vx    = Math.cos(angle) * DRONE_SPEED;
    const vy    = Math.sin(angle) * DRONE_SPEED;

    let alive = true;
    let elapsed = 0;

    // Movement — drones use Phaser tweens to drift outward
    // then slow down after 1.5s (momentum-fade tween)
    this.scene.tweens.add({
      targets: [drone, core],
      x: startX + vx * (DRONE_LIFETIME / 1000) * 0.3,
      y: startY + vy * (DRONE_LIFETIME / 1000) * 0.3,
      duration: DRONE_LIFETIME * 0.4,
      ease: 'Quad.easeOut',
    });

    // Attack tick
    const attackTimer = this.scene.time.addEvent({
      delay: DRONE_TICK,
      repeat: Math.floor(DRONE_LIFETIME / DRONE_TICK) - 1,
      callback: () => {
        if (!alive || !drone.scene) return;
        elapsed += DRONE_TICK;

        // Update core position
        if (core?.scene) core.setPosition(drone.x, drone.y);

        // Damage nearest enemy within range
        const enemies = this.getEnemiesInRadius(drone.x, drone.y, DRONE_RANGE);
        if (enemies.length > 0) {
          const target = enemies[0];
          let hp = (target.getData('hp') || 0) - dmg;
          target.setData('hp', hp);
          target.setTint(0x00aaff);
          this.scene.time.delayedCall(80, () => { if (target.active) target.clearTint(); });
          if (hp <= 0 && target.active) {
            this.scene.time.delayedCall(0, () => { if (target.active) killEnemy(this.scene, target); });
          }

          // Small attack flash
          const flash = this.scene.add.circle(drone.x, drone.y, 12, 0xff8800, 0.6).setDepth(21);
          this.scene.tweens.add({
            targets: flash,
            alpha: 0,
            duration: 150,
            onComplete: () => { if (flash?.scene) flash.destroy(); },
          });
        }

        if (elapsed >= DRONE_LIFETIME) {
          alive = false;
          attackTimer.remove();
          if (drone?.scene) drone.destroy();
          if (core?.scene)  core.destroy();
        }
      },
    });

    // Lifetime expiry cleanup
    this.scene.time.delayedCall(DRONE_LIFETIME, () => {
      alive = false;
      attackTimer.remove();
      if (drone?.scene) {
        this.scene.tweens.add({
          targets: [drone, core],
          alpha: 0,
          duration: 200,
          onComplete: () => {
            if (drone?.scene) drone.destroy();
            if (core?.scene)  core.destroy();
          },
        });
      }
    });
  }

  onDestroy() {
    // Individual drones clean themselves up via timers
    // No persistent refs to manage here
  }
}
