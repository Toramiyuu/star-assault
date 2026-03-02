/**
 * SlowField.js — PA03 passive CC ability.
 *
 * An invisible drag field around the player slows all enemies within range.
 * Uses slowFactor data key on enemies — WaveManager reads it before setVelocity.
 * Also applies slowFactor to boss sprites (areaBoss.sprite, aaxBoss.sprite).
 * No boss immunity: all passive effects apply to bosses per locked user decision.
 * onDestroy() resets all enemy slowFactors to prevent permanent slow bug.
 */

import { PassiveCCBase } from './PassiveCCBase.js';
import { PASSIVE_CC_ABILITIES } from '../config/passiveCCAbilities.js';

const CONFIGS = PASSIVE_CC_ABILITIES.find(a => a.id === 'PA03').levels;

export class SlowField extends PassiveCCBase {
  constructor(scene, manager) {
    super(scene, manager);
    this._cfg = null;
  }

  onLevelChanged(level) {
    this._cfg = CONFIGS[level - 1];
  }

  update(time, delta) {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;
    const radius = this._cfg.slowRadius;
    const factor = this._cfg.slowFactor;

    // Regular enemies
    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (const e of enemies) {
      if (!e.active) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const inRange = Math.sqrt(dx * dx + dy * dy) < radius;
      if (inRange) {
        e.setData('slowFactor', factor);
        // Apply CC visual tint — only if not already applied and not in a hit flash
        if (!e.getData('ccTint')) {
          e.setData('ccTint', 0x4499ff);
          if (!e.getData('_flashTimer')) {
            e.setTintFill(0x4499ff);
          }
        }
      } else {
        e.setData('slowFactor', 1.0);
        // Remove CC tint when leaving slow range
        if (e.getData('ccTint') === 0x4499ff) {
          e.setData('ccTint', null);
          if (!e.getData('_flashTimer')) {
            if (e.getData('isElite')) {
              e.setTint(0xffd700);
            } else {
              e.clearTint();
            }
          }
        }
      }
    }

    // Bosses — user decision: all passive effects apply to bosses, no boss immunity.
    // Boss movement methods (Boss.js _updateSweep, AAXBoss.js _updateMovement) read slowFactor.
    const areaBossSprite = this.scene.boss?.areaBoss?.sprite;
    if (areaBossSprite?.active) {
      const dx = areaBossSprite.x - player.x;
      const dy = areaBossSprite.y - player.y;
      const inRange = Math.sqrt(dx * dx + dy * dy) < radius;
      areaBossSprite.setData('slowFactor', inRange ? factor : 1.0);
    }
    const aaxBossSprite = this.scene.boss?.aaxBoss?.sprite;
    if (aaxBossSprite?.active) {
      const dx = aaxBossSprite.x - player.x;
      const dy = aaxBossSprite.y - player.y;
      const inRange = Math.sqrt(dx * dx + dy * dy) < radius;
      aaxBossSprite.setData('slowFactor', inRange ? factor : 1.0);
    }
  }

  drawEffects(graphics, time) {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;
    const alpha = 0.12 + 0.06 * Math.sin(time * 0.002);
    // Subtle blue-grey filled circle indicating slow zone
    graphics.fillStyle(0x8899cc, alpha);
    graphics.fillCircle(player.x, player.y, this._cfg.slowRadius);
    // Border ring
    graphics.lineStyle(1, 0x8899cc, alpha * 2);
    graphics.strokeCircle(player.x, player.y, this._cfg.slowRadius);
  }

  onDestroy() {
    // Critical: reset all enemy slowFactors to prevent permanent slow bug
    this.manager.resetAllSlowFactors?.();
    // Clear CC tint from all enemies
    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (const e of enemies) {
      if (e.active && e.getData('ccTint') === 0x4499ff) {
        e.setData('ccTint', null);
        if (!e.getData('_flashTimer')) {
          if (e.getData('isElite')) {
            e.setTint(0xffd700);
          } else {
            e.clearTint();
          }
        }
      }
    }
    // Also reset boss sprites
    const areaBossSprite = this.scene.boss?.areaBoss?.sprite;
    if (areaBossSprite?.active) {
      areaBossSprite.setData('slowFactor', 1.0);
      areaBossSprite.setData('ccTint', null);
    }
    const aaxBossSprite = this.scene.boss?.aaxBoss?.sprite;
    if (aaxBossSprite?.active) {
      aaxBossSprite.setData('slowFactor', 1.0);
      aaxBossSprite.setData('ccTint', null);
    }
  }
}
