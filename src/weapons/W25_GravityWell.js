/**
 * W25 GravityWell — Survivor.io Void Power / Black Hole style
 *
 * Places a gravity well at a random screen position.
 * The well pulls nearby enemies toward it for 3 seconds, then detonates.
 *
 * Levels:
 *   L1: 8000ms interval, 40 dmg, 300px pull range, 200px burst range
 *   L2: 7000ms interval, 55 dmg, 320px pull range, 210px burst range
 *   L3: 6000ms interval, 70 dmg, 340px pull range, 220px burst range
 *   L4: 5000ms interval, 90 dmg, 360px pull range, 230px burst range
 *   L5: 4000ms interval, 120 dmg, 380px pull range, 250px burst range
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy } from '../utils/CombatUtils.js';
import { GAME } from '../config/constants.js';

const INTERVALS   = [8000, 7000, 6000, 5000, 4000];
const DAMAGES     = [40, 55, 70, 90, 120];
const PULL_RANGES = [300, 320, 340, 360, 380];
const BURST_RADII = [200, 210, 220, 230, 250];

const WELL_DURATION  = 3000; // ms active before detonation
const PULL_INTERVAL  = 300;  // ms between pull ticks
const WELL_RADIUS_VIS = 60;  // visual radius

// Minimum distance from player to place the well
const MIN_DIST_FROM_PLAYER = 200;

export class W25_GravityWell extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._wellGfx   = null;
    this._pulseTimer = null;
  }

  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 8000;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    // Pick a position at least 200px from player, within screen
    let wx, wy;
    let attempts = 0;
    do {
      wx = 80 + Math.random() * (GAME.WIDTH  - 160);
      wy = 80 + Math.random() * (GAME.HEIGHT - 160);
      attempts++;
    } while (
      Math.hypot(wx - player.x, wy - player.y) < MIN_DIST_FROM_PLAYER &&
      attempts < 10
    );

    this._spawnWell(wx, wy);
  }

  _spawnWell(wx, wy) {
    const dmg       = DAMAGES[this.level - 1] ?? 40;
    const pullRange = PULL_RANGES[this.level - 1] ?? 300;
    const burstR    = BURST_RADII[this.level - 1] ?? 200;

    // Visual: pulsing dark purple circle
    const gfx = this.scene.add.graphics().setDepth(18);
    this._wellGfx = gfx;
    let pulseT = 0;

    const drawWell = () => {
      if (!gfx?.scene) return;
      gfx.clear();
      const pulse = 0.7 + Math.sin(pulseT * 5) * 0.3;
      gfx.fillStyle(0x220033, pulse);
      gfx.fillCircle(wx, wy, WELL_RADIUS_VIS);
      gfx.fillStyle(0x8800ff, 0.4 * pulse);
      gfx.fillCircle(wx, wy, WELL_RADIUS_VIS * 0.6);
      gfx.fillStyle(0xffffff, 0.2);
      gfx.fillCircle(wx, wy, 8);
    };

    // Pull tick — drag enemies toward well center
    let elapsed = 0;
    const pullTimer = this.scene.time.addEvent({
      delay: PULL_INTERVAL,
      repeat: Math.floor(WELL_DURATION / PULL_INTERVAL) - 1,
      callback: () => {
        if (!this.scene) return;
        pulseT += PULL_INTERVAL / 1000;
        drawWell();

        elapsed += PULL_INTERVAL;
        const enemies = this.getEnemiesInRadius(wx, wy, pullRange);
        for (const e of enemies) {
          if (!e.active || !e.body) continue;
          const dx   = wx - e.x;
          const dy   = wy - e.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 1) continue;
          const pullStrength = 180;
          e.setVelocity(
            (e.body.velocity.x || 0) + (dx / dist) * pullStrength,
            (e.body.velocity.y || 0) + (dy / dist) * pullStrength,
          );
        }

        if (elapsed >= WELL_DURATION) {
          this._detonate(wx, wy, burstR, dmg);
          if (gfx?.scene) gfx.destroy();
          this._wellGfx = null;
        }
      },
    });
    this._pulseTimer = pullTimer;

    drawWell();
  }

  _detonate(cx, cy, radius, dmg) {
    // Explosion visual
    const boom = this.scene.add.graphics().setDepth(20);
    boom.fillStyle(0x8800ff, 0.9);
    boom.fillCircle(cx, cy, radius * 0.4);
    boom.fillStyle(0xff44ff, 0.6);
    boom.fillCircle(cx, cy, radius * 0.2);
    this.scene.tweens.add({
      targets: boom,
      scaleX: 3,
      scaleY: 3,
      alpha: 0,
      duration: 500,
      ease: 'Quad.easeOut',
      onComplete: () => { if (boom?.scene) boom.destroy(); },
    });

    // Damage enemies in burst radius
    const enemies = this.getEnemiesInRadius(cx, cy, radius);
    for (const e of enemies) {
      let hp = (e.getData('hp') || 0) - dmg;
      e.setData('hp', hp);
      e.setTint(0x8800ff);
      this.scene.time.delayedCall(120, () => { if (e.active) e.clearTint(); });
      if (hp <= 0 && e.active) {
        this.scene.time.delayedCall(0, () => { if (e.active) killEnemy(this.scene, e); });
      }
    }
  }

  onDestroy() {
    if (this._wellGfx?.scene) this._wellGfx.destroy();
    this._wellGfx = null;
    if (this._pulseTimer) this._pulseTimer.remove();
    this._pulseTimer = null;
  }
}
