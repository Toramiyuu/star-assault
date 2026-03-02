/**
 * RepelBurst.js — PA04 passive CC ability.
 *
 * Periodically releases a shockwave that pushes all nearby enemies outward.
 * Uses EventHorizon position-offset pattern (inverted direction = outward push).
 * Visual: expanding orange ring animation.
 */

import { PassiveCCBase } from './PassiveCCBase.js';
import { PASSIVE_CC_ABILITIES } from '../config/passiveCCAbilities.js';

const CONFIGS = PASSIVE_CC_ABILITIES.find(a => a.id === 'PA04').levels;

export class RepelBurst extends PassiveCCBase {
  constructor(scene, manager) {
    super(scene, manager);
    this._cfg = null;
    this._lastPulse = 0;
    this._activeRings = []; // { startTime, maxRadius, x, y }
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
      this._firePulse(time, player.x, player.y);
    }

    // Expire old rings (600ms animation duration)
    this._activeRings = this._activeRings.filter(r => time - r.startTime < 600);
  }

  _firePulse(time, px, py) {
    const cfg = this._cfg;
    const enemies = this.manager.getEnemiesInRadius(px, py, cfg.repelRadius);
    for (const e of enemies) {
      const dx = e.x - px;
      const dy = e.y - py;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;
      // Direct position offset outward (inverted EventHorizon pull)
      e.x += nx * cfg.repelForce;
      e.y += ny * cfg.repelForce;
      // Clamp to screen bounds
      const w = this.scene.sys.game.config.width;
      const h = this.scene.sys.game.config.height;
      e.x = Math.max(30, Math.min(w - 30, e.x));
      e.y = Math.max(30, Math.min(h - 30, e.y));
    }
    this._activeRings.push({ startTime: time, maxRadius: cfg.repelRadius, x: px, y: py });
  }

  drawEffects(graphics, time) {
    for (const ring of this._activeRings) {
      const elapsed = time - ring.startTime;
      const progress = elapsed / 600;
      const radius = ring.maxRadius * progress;
      const alpha = (1 - progress) * 0.7;
      // Main ring — orange
      graphics.lineStyle(3, 0xffaa44, alpha);
      graphics.strokeCircle(ring.x, ring.y, radius);
      // Double ring effect
      if (radius > 20) {
        graphics.lineStyle(1, 0xffcc88, alpha * 0.5);
        graphics.strokeCircle(ring.x, ring.y, radius - 12);
      }
    }
  }
}
