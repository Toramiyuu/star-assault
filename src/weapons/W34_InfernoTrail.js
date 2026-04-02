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

const DAMAGES        = [10, 18, 28, 40];
const FIRE_DURATIONS = [3000, 4000, 5000, 6000];
const FIRE_RADII     = [60, 70, 90, 110]; // L4: Wildfire — massive fire zones
const TICK_MS        = 300;

export class W34_InfernoTrail extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._onKill = this._onKill.bind(this);
    this._activeZones = 0; // track active fire zones to cap spread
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
    // Cap active zones to prevent runaway at L4
    if (this._activeZones >= (this.level >= 4 ? 12 : 8)) return;
    this._activeZones++;
    this.scene.audio?.playWeaponInfernoTrail?.();

    const dmg      = Math.round((DAMAGES[this.level - 1] ?? 6) * this.getDamageMultiplier());
    const duration = FIRE_DURATIONS[this.level - 1] ?? 3000;
    const radius   = FIRE_RADII[this.level - 1] ?? 60;

    // Fire zone visual — Ludo animated sprite or fallback circle + CraftPix flames
    const useLudo = this.scene.textures.exists('w34_inferno');
    let circle;
    if (useLudo) {
      // Ludo spritesheet flame — scales to match fire zone radius
      const flameScale = (radius / 128) * 0.9; // 256px frame, so 128px half = 1.0 scale at radius=128
      circle = this.scene.add.sprite(x, y, 'w34_inferno', 0)
        .setScale(flameScale).setDepth(10).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7);
      let ff = 0;
      const flameTimer = this.scene.time.addEvent({
        delay: 60, loop: true,
        callback: () => {
          if (!circle.active) { flameTimer.remove(); return; }
          ff = (ff + 1) % 16;
          circle.setFrame(ff);
          circle.setAngle(Math.random() * 20 - 10); // subtle jitter
        },
      });
      this.scene.time.delayedCall(duration, () => { flameTimer.remove(); });

      // Oscillate alpha for flame flicker
      this.scene.tweens.add({
        targets: circle,
        alpha: { from: 0.7, to: 0.35 },
        yoyo: true,
        duration: 250,
        repeat: Math.floor(duration / 350),
      });
    } else {
      circle = this.scene.add.circle(x, y, radius, 0xff4400, 0.3).setDepth(10);

      // CraftPix rocket-flame at zone center — alternate between 2 frames for flicker
      if (this.scene.textures.exists('cp_prop_rocket_eff_1')) {
        const flame = this.scene.add.image(x, y, 'cp_prop_rocket_eff_1')
          .setScale(0.30).setDepth(11).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.45);
        let flameFrame = 1;
        const flameTimer2 = this.scene.time.addEvent({
          delay: 120, loop: true,
          callback: () => {
            if (!flame.active) { flameTimer2.remove(); return; }
            flameFrame = flameFrame === 1 ? 2 : 1;
            flame.setTexture(`cp_prop_rocket_eff_${flameFrame}`);
            flame.setScale(0.38 + Math.random() * 0.06);
            flame.setAngle(Math.random() * 360);
          },
        });
        this.scene.time.delayedCall(duration, () => {
          flameTimer2.remove();
          if (flame?.scene) flame.destroy();
        });
      }
      if (this.scene.textures.exists('cp_prop_rocket_eff_2')) {
        const flame2 = this.scene.add.image(x + 12, y - 12, 'cp_prop_rocket_eff_2')
          .setScale(0.25).setDepth(11).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.3);
        let flame2Frame = 2;
        const flame2Timer = this.scene.time.addEvent({
          delay: 150, loop: true,
          callback: () => {
            if (!flame2.active) { flame2Timer.remove(); return; }
            flame2Frame = flame2Frame === 1 ? 2 : 1;
            flame2.setTexture(`cp_prop_rocket_eff_${flame2Frame}`);
            flame2.setScale(0.32 + Math.random() * 0.06);
            flame2.setAngle(Math.random() * 360);
          },
        });
        this.scene.time.delayedCall(duration, () => {
          flame2Timer.remove();
          if (flame2?.scene) flame2.destroy();
        });
      }

      // Oscillate alpha to simulate flames
      this.scene.tweens.add({
        targets: circle,
        alpha: { from: 0.3, to: 0.12 },
        yoyo: true,
        duration: 300,
        repeat: Math.floor(duration / 400),
      });
    }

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
      this._activeZones = Math.max(0, this._activeZones - 1);
    });
  }
}
