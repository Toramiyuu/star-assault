/**
 * ArcSentinels.js — PA08 passive CC ability.
 *
 * Periodically fires homing electrical sparks at the nearest enemies.
 * Sparks: manual position-interpolated graphics circles (no physics bodies).
 * Each spark travels from player to target in ~400ms via linear interpolation.
 * Deals damage on arrival at target position.
 */

import { PassiveCCBase } from './PassiveCCBase.js';
import { PASSIVE_CC_ABILITIES } from '../config/passiveCCAbilities.js';
import { killEnemy } from '../utils/CombatUtils.js';

const CONFIGS = PASSIVE_CC_ABILITIES.find(a => a.id === 'PA08').levels;
const SPARK_TRAVEL_TIME = 400; // ms to reach target

export class ArcSentinels extends PassiveCCBase {
  constructor(scene, manager) {
    super(scene, manager);
    this._cfg = null;
    this._lastFire = 0;
    this._sparks = []; // { x, y, startX, startY, targetX, targetY, targetEnemy, startTime, damage, hit }
  }

  onLevelChanged(level) {
    this._cfg = CONFIGS[level - 1];
  }

  update(time, delta) {
    if (!this._cfg) return;
    const player = this.scene.player;
    if (!player?.active) return;

    // Fire new sparks at interval
    if (time - this._lastFire >= this._cfg.interval) {
      this._lastFire = time;
      this._fireSparks(time, player);
    }

    // Update active spark positions
    for (const spark of this._sparks) {
      if (spark.hit) continue;
      const elapsed = time - spark.startTime;
      const progress = Math.min(elapsed / SPARK_TRAVEL_TIME, 1.0);

      // Interpolate toward target (or last known position if target died)
      const targetX = spark.targetEnemy?.active ? spark.targetEnemy.x : spark.targetX;
      const targetY = spark.targetEnemy?.active ? spark.targetEnemy.y : spark.targetY;
      spark.x = spark.startX + (targetX - spark.startX) * progress;
      spark.y = spark.startY + (targetY - spark.startY) * progress;
      spark.targetX = targetX;
      spark.targetY = targetY;

      // Check arrival
      if (progress >= 1.0) {
        spark.hit = true;
        if (spark.targetEnemy?.active) {
          const hp = spark.targetEnemy.getData('hp') ?? 0;
          const newHp = hp - spark.damage;
          if (newHp <= 0) {
            killEnemy(this.scene, spark.targetEnemy);
          } else {
            spark.targetEnemy.setData('hp', newHp);
            // Yellow flash for electrical hit
            spark.targetEnemy.setTint(0xffff44);
            this.scene.time.delayedCall(80, () => {
              if (spark.targetEnemy?.active) spark.targetEnemy.clearTint();
            });
          }
        }
      }
    }

    // Remove spent sparks
    this._sparks = this._sparks.filter(
      s => !s.hit || (time - s.startTime < SPARK_TRAVEL_TIME + 100)
    );
  }

  _fireSparks(time, player) {
    const count = this._cfg.sparkCount;
    const damage = this._cfg.damage;
    // Find nearest N enemies
    const enemies = [...(this.scene.enemies?.getChildren?.() || [])]
      .filter(e => e.active)
      .sort((a, b) => {
        const da = Math.hypot(a.x - player.x, a.y - player.y);
        const db = Math.hypot(b.x - player.x, b.y - player.y);
        return da - db;
      })
      .slice(0, count);

    for (const target of enemies) {
      this._sparks.push({
        x: player.x,
        y: player.y,
        startX: player.x,
        startY: player.y,
        targetX: target.x,
        targetY: target.y,
        targetEnemy: target,
        startTime: time,
        damage,
        hit: false,
      });
    }
  }

  drawEffects(graphics, time) {
    for (const spark of this._sparks) {
      if (spark.hit) continue;
      const elapsed = time - spark.startTime;
      const alpha = 0.6 + 0.4 * Math.sin(time * 0.02);
      // Yellow-white electrical spark core
      graphics.fillStyle(0xffff00, alpha);
      graphics.fillCircle(spark.x, spark.y, 6);
      graphics.fillStyle(0xffffff, alpha * 0.8);
      graphics.fillCircle(spark.x, spark.y, 3);
      // Trail line back toward launch origin
      const progress = elapsed / SPARK_TRAVEL_TIME;
      const trailDist = 20;
      const dx = spark.startX - spark.targetX;
      const dy = spark.startY - spark.targetY;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      graphics.lineStyle(1, 0xffff00, alpha * 0.3);
      graphics.lineBetween(
        spark.x, spark.y,
        spark.x + (dx / dist) * trailDist,
        spark.y + (dy / dist) * trailDist
      );
    }
  }
}
