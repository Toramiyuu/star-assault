/**
 * VoidShroud.js — PA09 passive CC ability.
 *
 * Retribution aura: when the player takes HP damage, deals retribution damage
 * to all enemies within retributionRadius.
 * Called via PassiveCCManager.notifyPlayerDamaged() → onPlayerDamaged().
 * Visual: persistent crimson border ring + burst rings on retaliation.
 */

import { PassiveCCBase } from './PassiveCCBase.js';
import { PASSIVE_CC_ABILITIES } from '../config/passiveCCAbilities.js';

const CONFIGS = PASSIVE_CC_ABILITIES.find(a => a.id === 'PA09').levels;

export class VoidShroud extends PassiveCCBase {
  constructor(scene, manager) {
    super(scene, manager);
    this._cfg = null;
    this._retributionRings = []; // { startTime, x, y, maxRadius }
  }

  onLevelChanged(level) {
    this._cfg = CONFIGS[level - 1];
  }

  // Called by PassiveCCManager.notifyPlayerDamaged() when player takes HP damage (not shield)
  onPlayerDamaged() {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;
    // Deal retribution damage to all enemies in range
    this.manager.damageEnemiesInRadius(
      player.x, player.y,
      this._cfg.retributionRadius,
      this._cfg.retributionDamage,
      { weaponId: this.id || 'PA09', source: 'void-shroud-retribution' },
    );
    // Visual burst ring
    this._retributionRings.push({
      startTime: this.scene.time.now,
      x: player.x,
      y: player.y,
      maxRadius: this._cfg.retributionRadius,
    });
  }

  update(time, delta) {
    // Expire old burst rings (500ms animation)
    this._retributionRings = this._retributionRings.filter(r => time - r.startTime < 500);
  }

  drawEffects(graphics, time) {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;

    // Persistent aura ring — dark crimson border
    const alpha = 0.10 + 0.06 * Math.sin(time * 0.002);
    graphics.lineStyle(2, 0xff2200, alpha * 2);
    graphics.strokeCircle(player.x, player.y, this._cfg.retributionRadius);
    graphics.fillStyle(0xff2200, alpha * 0.15);
    graphics.fillCircle(player.x, player.y, this._cfg.retributionRadius);

    // Retribution burst rings on player damage
    for (const ring of this._retributionRings) {
      const elapsed = time - ring.startTime;
      const progress = elapsed / 500;
      const radius = ring.maxRadius * progress;
      const a = (1 - progress) * 0.8;
      graphics.lineStyle(4, 0xff4400, a);
      graphics.strokeCircle(ring.x, ring.y, radius);
    }
  }
}
