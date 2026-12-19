/**
 * ShockRing.js — PA05 passive CC ability.
 *
 * Periodically unleashes an expanding energy ring that damages all enemies it passes through.
 * Damage applied once per ring at 80% expansion — avoids double-hit on expansion + contact.
 * Visual inspired by PlasmaBurst.js expanding ring pattern.
 */

import { PassiveCCBase } from './PassiveCCBase.js';
import { PASSIVE_CC_ABILITIES } from '../config/passiveCCAbilities.js';

const CONFIGS = PASSIVE_CC_ABILITIES.find(a => a.id === 'PA05').levels;
const RING_DURATION = 500; // ms for ring to fully expand

export class ShockRing extends PassiveCCBase {
  constructor(scene, manager) {
    super(scene, manager);
    this._cfg = null;
    this._lastPulse = 0;
    this._activeRings = []; // { startTime, maxRadius, x, y, damageDone }
  }

  onLevelChanged(level) {
    this._cfg = CONFIGS[level - 1];
  }

  update(time, delta) {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;

    if (time - this._lastPulse >= this._cfg.pulseInterval) {
      this._lastPulse = time;
      this._activeRings.push({
        startTime: time,
        maxRadius: this._cfg.pulseRadius,
        x: player.x,
        y: player.y,
        damageDone: false,
      });
    }

    // Apply damage at 80% expansion (once per ring)
    for (const ring of this._activeRings) {
      const elapsed = time - ring.startTime;
      const progress = elapsed / RING_DURATION;
      if (!ring.damageDone && progress >= 0.8) {
        ring.damageDone = true;
        this.manager.damageEnemiesInRadius(ring.x, ring.y, ring.maxRadius, this._cfg.damage, {
          weaponId: this.id || 'SHOCK_RING', source: 'passive-ring',
        });
      }
    }

    // Expire completed rings
    this._activeRings = this._activeRings.filter(r => time - r.startTime < RING_DURATION);
  }

  drawEffects(graphics, time) {
    // PlasmaBurst-inspired expanding ring visual
    for (const ring of this._activeRings) {
      const elapsed = time - ring.startTime;
      const progress = elapsed / RING_DURATION;
      const radius = ring.maxRadius * progress;
      const alpha = 1 - progress;
      // Outer ring — cyan-white shock
      graphics.lineStyle(4, 0x00ffff, alpha * 0.8);
      graphics.strokeCircle(ring.x, ring.y, radius);
      // Inner glow
      graphics.lineStyle(2, 0xffffff, alpha * 0.4);
      graphics.strokeCircle(ring.x, ring.y, radius * 0.8);
    }
  }
}
