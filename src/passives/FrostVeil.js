/**
 * FrostVeil.js — PA07 passive CC ability.
 *
 * A crystalline ice field slows enemies within range (like SlowField but with cyan visuals).
 * At L3, periodically triggers a brief freeze (slowFactor=0) for all in-range enemies.
 * Like SlowField, applies slowFactor to boss sprites as well — no boss immunity.
 * onDestroy() resets all slowFactors to prevent permanent slow bug.
 */

import { PassiveCCBase } from './PassiveCCBase.js';
import { PASSIVE_CC_ABILITIES } from '../config/passiveCCAbilities.js';

const CONFIGS = PASSIVE_CC_ABILITIES.find(a => a.id === 'PA07').levels;

export class FrostVeil extends PassiveCCBase {
  constructor(scene, manager) {
    super(scene, manager);
    this._cfg = null;
    this._lastFreeze = 0;
    this._freezeActive = false;
    this._freezeEndTime = 0;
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
    const enemies = this.scene.enemies?.getChildren?.() || [];

    // Handle freeze state (L3 only — freezeInterval field present)
    if (this._cfg.freezeInterval) {
      if (this._freezeActive && time >= this._freezeEndTime) {
        this._freezeActive = false;
      }
      if (!this._freezeActive && time - this._lastFreeze >= this._cfg.freezeInterval) {
        this._lastFreeze = time;
        this._freezeActive = true;
        this._freezeEndTime = time + this._cfg.freezeDuration;
        // Flash all in-range enemies cyan-white for freeze indicator
        for (const e of enemies) {
          if (!e.active) continue;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          if (Math.sqrt(dx * dx + dy * dy) > radius) continue;
          e.setTint(0xaaddff);
          this.scene.time.delayedCall(this._cfg.freezeDuration, () => {
            if (e.active) e.clearTint();
          });
        }
      }
    }

    // Apply slow/freeze factor to regular enemies
    for (const e of enemies) {
      if (!e.active) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const inRange = Math.sqrt(dx * dx + dy * dy) < radius;
      if (inRange) {
        const effectiveFactor = this._freezeActive ? 0 : factor;
        e.setData('slowFactor', effectiveFactor);
      } else {
        e.setData('slowFactor', 1.0);
      }
    }

    // Apply slow/freeze factor to bosses — no boss immunity per locked user decision.
    // Boss movement hooks in Boss.js and AAXBoss.js (Plan 03 Task 3) read sprite.getData('slowFactor').
    const areaBossSprite = this.scene.boss?.areaBoss?.sprite;
    if (areaBossSprite?.active) {
      const dx = areaBossSprite.x - player.x;
      const dy = areaBossSprite.y - player.y;
      const inRange = Math.sqrt(dx * dx + dy * dy) < radius;
      areaBossSprite.setData('slowFactor', inRange ? (this._freezeActive ? 0 : factor) : 1.0);
    }
    const aaxBossSprite = this.scene.boss?.aaxBoss?.sprite;
    if (aaxBossSprite?.active) {
      const dx = aaxBossSprite.x - player.x;
      const dy = aaxBossSprite.y - player.y;
      const inRange = Math.sqrt(dx * dx + dy * dy) < radius;
      aaxBossSprite.setData('slowFactor', inRange ? (this._freezeActive ? 0 : factor) : 1.0);
    }
  }

  drawEffects(graphics, time) {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;

    if (this._freezeActive) {
      // Freeze flash — bright cyan fill + thick border
      graphics.fillStyle(0xaaddff, 0.25);
      graphics.fillCircle(player.x, player.y, this._cfg.slowRadius);
      graphics.lineStyle(3, 0x88ccff, 0.8);
      graphics.strokeCircle(player.x, player.y, this._cfg.slowRadius);
    } else {
      const alpha = 0.10 + 0.06 * Math.sin(time * 0.002);
      // Cyan-blue frost zone — distinct from SlowField's blue-grey
      graphics.fillStyle(0x44aaff, alpha);
      graphics.fillCircle(player.x, player.y, this._cfg.slowRadius);
      graphics.lineStyle(1, 0x88ccff, alpha * 2.5);
      graphics.strokeCircle(player.x, player.y, this._cfg.slowRadius);
    }
  }

  onDestroy() {
    // Reset all enemy slowFactors to prevent permanent slow bug
    this.manager.resetAllSlowFactors?.();
    // Also reset boss sprites
    const areaBossSprite = this.scene.boss?.areaBoss?.sprite;
    if (areaBossSprite?.active) areaBossSprite.setData('slowFactor', 1.0);
    const aaxBossSprite = this.scene.boss?.aaxBoss?.sprite;
    if (aaxBossSprite?.active) aaxBossSprite.setData('slowFactor', 1.0);
  }
}
