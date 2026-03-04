/**
 * W33 PhaseTrap — Survivor.io HoT Arcane Rift
 *
 * Deploys a rift zone at the player's current position.
 * Active for 6 seconds; deals AoE damage every 400ms.
 * Max number of simultaneous rifts scales with level.
 *
 * Levels:
 *   L1: 5000ms interval, max 2 rifts, radius  90, dmg 10
 *   L2: 4500ms interval, max 2 rifts, radius 100, dmg 13
 *   L3: 4000ms interval, max 3 rifts, radius 110, dmg 17
 *   L4: 3200ms interval, max 3 rifts, radius 125, dmg 22
 *   L5: 2500ms interval, max 4 rifts, radius 140, dmg 28
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS  = [5000, 4500, 4000, 3200, 2500];
const MAX_RIFTS  = [2, 2, 3, 3, 4];
const RADII      = [90, 100, 110, 125, 140];
const DAMAGES    = [10, 13, 17, 22, 28];
const RIFT_DURATION = 6000;
const TICK_MS       = 400;

export class W33_PhaseTrap extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._rifts = []; // { circle, x, y }
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 5000;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const lvIdx    = this.level - 1;
    const maxRifts = MAX_RIFTS[lvIdx] ?? 2;
    const radius   = RADII[lvIdx] ?? 90;
    const dmg      = DAMAGES[lvIdx] ?? 10;

    // Remove expired rifts from tracking
    this._rifts = this._rifts.filter(r => r.circle?.active !== false);

    // Enforce max rift cap — remove oldest first
    if (this._rifts.length >= maxRifts) {
      const oldest = this._rifts.shift();
      oldest.circle?.destroy();
    }

    const x = player.x;
    const y = player.y;

    // Rift visual
    const circle = this.scene.add.circle(x, y, radius, 0x9900ff, 0.35).setDepth(10);

    const riftObj = { circle, x, y };
    this._rifts.push(riftObj);

    // Periodic damage ticks
    let elapsed = 0;
    const ticker = this.scene.time.addEvent({
      delay: TICK_MS,
      callback: () => {
        elapsed += TICK_MS;
        if (elapsed >= RIFT_DURATION) {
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

    // Fade-out and destroy after duration
    this.scene.tweens.add({
      targets: circle,
      alpha: 0,
      delay: RIFT_DURATION - 800,
      duration: 800,
      ease: 'Quad.easeIn',
      onComplete: () => {
        ticker.remove();
        circle.destroy();
        this._rifts = this._rifts.filter(r => r.circle !== circle);
      },
    });
  }

  onDestroy() {
    for (const r of this._rifts) {
      r.circle?.destroy();
    }
    this._rifts = [];
  }
}
