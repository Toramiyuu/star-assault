/**
 * ProximityAura.js — PA01 starter passive CC ability.
 *
 * Always-on contact damage ring (Garlic archetype from Vampire Survivors).
 * Deals continuous DPS to all enemies within auraRadius.
 * Visual: pulsing green ring drawn on PassiveCCManager's shared graphics.
 */

import { PassiveCCBase } from './PassiveCCBase.js';
import { PASSIVE_CC_ABILITIES } from '../config/passiveCCAbilities.js';
import { killEnemy } from '../utils/CombatUtils.js';

const CONFIGS = PASSIVE_CC_ABILITIES.find(a => a.id === 'PA01').levels;

export class ProximityAura extends PassiveCCBase {
  constructor(scene, manager) {
    super(scene, manager);
    this._damageAccumulator = {}; // enemyIndex -> accumulated float damage
    this._cfg = null;
  }

  onLevelChanged(level) {
    this._cfg = CONFIGS[level - 1];
  }

  update(time, delta) {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;
    const radius = this._cfg.auraRadius;
    const dps = this._cfg.dps;
    const dt = delta / 1000;

    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (let idx = 0; idx < enemies.length; idx++) {
      const e = enemies[idx];
      if (!e.active) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      if (Math.sqrt(dx * dx + dy * dy) > radius) {
        // Out of range — reset accumulator
        this._damageAccumulator[idx] = 0;
        continue;
      }
      // Accumulate damage
      this._damageAccumulator[idx] = (this._damageAccumulator[idx] || 0) + dps * dt;
      if (this._damageAccumulator[idx] >= 1) {
        const dmg = Math.floor(this._damageAccumulator[idx]);
        this._damageAccumulator[idx] -= dmg;
        const currentHp = e.getData('hp') ?? 0;
        const newHp = currentHp - dmg;
        if (newHp <= 0) {
          killEnemy(this.scene, e);
        } else {
          e.setData('hp', newHp);
          this._flashEnemy(e);
        }
      }
    }
  }

  _flashEnemy(enemy) {
    if (!enemy.active) return;
    // Timer-gate pattern: cancel pending restore before each new flash
    const existing = enemy.getData('_ccFlashTimer');
    if (existing) existing.remove();
    enemy.setTint(0xffffff);
    const t = this.scene.time.delayedCall(80, () => {
      if (enemy.active) enemy.clearTint();
      enemy.setData('_ccFlashTimer', null);
    });
    enemy.setData('_ccFlashTimer', t);
  }

  drawEffects(graphics, time) {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;
    const alpha = 0.25 + 0.15 * Math.sin(time * 0.003);
    // Outer ring
    graphics.lineStyle(2, 0x00ff88, alpha);
    graphics.strokeCircle(player.x, player.y, this._cfg.auraRadius);
    // Very faint filled inner glow
    graphics.fillStyle(0x00ff88, alpha * 0.08);
    graphics.fillCircle(player.x, player.y, this._cfg.auraRadius);
  }
}
