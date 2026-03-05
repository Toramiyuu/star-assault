/**
 * W34 InfernoTrail — Survivor.io DMD Combust
 *
 * Places a fire zone at enemy kill positions.
 * Hooks into the 'enemyKilled' scene event (emitted by CombatUtils.killEnemy).
 * Fire zones persist 3-5 seconds, dealing DoT every 300ms.
 *
 * Note: The scene emits 'enemyKilled' with the enemy object as the first arg.
 * This handler extracts x/y from the enemy at call time (positions captured
 * before CombatUtils destroys it).
 *
 * Levels:
 *   L1: 20 DPS (6 dmg/tick), 3s life
 *   L2: 36 DPS (11 dmg/tick), 4s life
 *   L3: 60 DPS (18 dmg/tick), 5s life + spread (larger radius)
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const DAMAGES        = [6, 11, 18];
const FIRE_DURATIONS = [3000, 4000, 5000];
const FIRE_RADII     = [60, 70, 90]; // L3 gets spread (larger radius)
const TICK_MS        = 300;

export class W34_InfernoTrail extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._onKill = this._onKill.bind(this);
  }

  getBaseInterval() {
    return 99999; // driven by event, not timer
  }

  fire() {
    // No periodic fire — event driven
  }

  onCreate() {
    this.scene.events.on('enemyKilled', this._onKill, this);
  }

  onDestroy() {
    this.scene.events.off('enemyKilled', this._onKill, this);
  }

  /**
   * Called when an enemy is killed.
   * The 'enemyKilled' event passes the enemy object (from CombatUtils.killEnemy).
   * We use enemy.x / enemy.y — captured before destroy() is called.
   *
   * @param {Phaser.GameObjects.Sprite} enemy
   */
  _onKill(enemy) {
    // CombatUtils sets active=false before emitting, but x/y are preserved
    const x = enemy?.x ?? 0;
    const y = enemy?.y ?? 0;
    if (!x && !y) return;

    const dmg      = DAMAGES[this.level - 1] ?? 6;
    const duration = FIRE_DURATIONS[this.level - 1] ?? 3000;
    const radius   = FIRE_RADII[this.level - 1] ?? 60;

    // Fire zone visual
    const circle = this.scene.add.circle(x, y, radius, 0xff4400, 0.5).setDepth(10);

    // Oscillate alpha to simulate flames
    this.scene.tweens.add({
      targets: circle,
      alpha: { from: 0.5, to: 0.25 },
      yoyo: true,
      duration: 200,
      repeat: Math.floor(duration / 400),
    });

    // Periodic damage ticks
    let elapsed = 0;
    const ticker = this.scene.time.addEvent({
      delay: TICK_MS,
      callback: () => {
        elapsed += TICK_MS;
        if (elapsed >= duration) {
          ticker.remove();
          return;
        }
        if (!circle.active) {
          ticker.remove();
          return;
        }
        this.manager.damageEnemiesInRadius(x, y, radius, dmg);
      },
      loop: true,
    });

    // Destroy after duration
    this.scene.time.delayedCall(duration, () => {
      ticker.remove();
      if (circle.active) circle.destroy();
    });
  }
}
