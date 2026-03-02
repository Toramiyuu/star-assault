/**
 * GravityWell.js — PA06 passive CC ability.
 *
 * Periodic gravity well: every pulseInterval ms, pull all enemies in pullRadius
 * toward the player while dealing damage ticks.
 * Pull uses EventHorizon position-offset pattern (not setVelocity).
 * Visual: purple vortex zone + converging shrinking rings.
 */

import { PassiveCCBase } from './PassiveCCBase.js';
import { PASSIVE_CC_ABILITIES } from '../config/passiveCCAbilities.js';
import { killEnemy } from '../utils/CombatUtils.js';

const CONFIGS = PASSIVE_CC_ABILITIES.find(a => a.id === 'PA06').levels;
const PULL_DURATION = 1500; // ms of active pull per activation
const TICK_RATE = 200;      // damage tick every 200ms during active pull

export class GravityWell extends PassiveCCBase {
  constructor(scene, manager) {
    super(scene, manager);
    this._cfg = null;
    this._lastPulse = 0;
    this._activePull = null; // { startTime, x, y, lastTick }
    this._visualRings = [];  // shrinking incoming rings
  }

  onLevelChanged(level) {
    this._cfg = CONFIGS[level - 1];
  }

  update(time, delta) {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;

    // Trigger new pull
    if (!this._activePull && time - this._lastPulse >= this._cfg.pulseInterval) {
      this._lastPulse = time;
      this._activePull = { startTime: time, x: player.x, y: player.y, lastTick: time - 1 };
      this._visualRings.push({ startTime: time, maxRadius: this._cfg.pullRadius });
    }

    // Active pull phase
    if (this._activePull) {
      const elapsed = time - this._activePull.startTime;
      if (elapsed >= PULL_DURATION) {
        this._activePull = null;
      } else {
        const dt = delta / 1000;
        const strength = this._cfg.pullStrength;
        const enemies = this.manager.getEnemiesInRadius(
          this._activePull.x, this._activePull.y, this._cfg.pullRadius
        );

        // Pull toward pull center (EventHorizon position-offset pattern)
        for (const e of enemies) {
          if (!e.active) continue;
          const dx = this._activePull.x - e.x;
          const dy = this._activePull.y - e.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 5) continue;
          const nx = dx / dist;
          const ny = dy / dist;
          e.x += nx * strength * dt;
          e.y += ny * strength * dt;
        }

        // Damage tick every TICK_RATE ms
        if (time - this._activePull.lastTick >= TICK_RATE) {
          this._activePull.lastTick = time;
          const dmgPerTick = this._cfg.dps * (TICK_RATE / 1000);
          for (const e of enemies) {
            if (!e.active) continue;
            const hp = e.getData('hp') ?? 0;
            const newHp = hp - dmgPerTick;
            if (newHp <= 0) {
              killEnemy(this.scene, e);
            } else {
              e.setData('hp', Math.max(0, newHp));
            }
          }
        }
      }
    }

    // Expire visual rings (800ms animation)
    this._visualRings = this._visualRings.filter(r => time - r.startTime < 800);
  }

  drawEffects(graphics, time) {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;

    // Active pull zone — purple vortex
    if (this._activePull) {
      const elapsed = time - this._activePull.startTime;
      const progress = elapsed / PULL_DURATION;
      const alpha = (0.3 - progress * 0.2) + 0.05 * Math.sin(time * 0.01);
      graphics.fillStyle(0x8800ff, alpha);
      graphics.fillCircle(this._activePull.x, this._activePull.y, this._cfg.pullRadius);
      graphics.lineStyle(2, 0xaa44ff, alpha * 2);
      graphics.strokeCircle(this._activePull.x, this._activePull.y, this._cfg.pullRadius);
    }

    // Converging shrinking rings (opposite of repel)
    for (const ring of this._visualRings) {
      const elapsed = time - ring.startTime;
      const progress = elapsed / 800;
      const radius = ring.maxRadius * (1 - progress); // shrinking inward
      const alpha = progress * 0.6;
      graphics.lineStyle(2, 0xaa44ff, alpha);
      graphics.strokeCircle(player.x, player.y, radius);
    }
  }
}
