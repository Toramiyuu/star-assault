/**
 * GravityStitch.js - C05 Control weapon
 *
 * Links 2 enemies in a mutual orbit around their midpoint.
 * Killing one slingshots the survivor through the crowd.
 * The DIRECTION of travel depends on timing (perpendicular to stitch line).
 *
 * Level 1: 1 stitched pair, 50 dmg slingshot passthrough
 * Level 2: 2 simultaneous pairs, 80 dmg slingshot, pulsing breadcrumb thread
 * Level 3: GRAVITY CASCADE — slingshot kills trigger further slingshots;
 *           shots that travel 400px+ curve back toward player center
 *
 * Synergy with K02 (SympatheticDetonator): stitched enemies detonation
 * chain radius +50% (check stitchPartner data in SympatheticDetonator).
 */
import { ControlWeaponBase } from './ControlWeaponBase.js';
import { killEnemy } from '../utils/CombatUtils.js';

const STITCH_COLOR = 0xFF00FF; // magenta
const ORBIT_SPEED = 80;        // px/s angular
const ORBIT_RADIUS = 60;       // px from midpoint
const FIRE_INTERVAL = 6000;    // ms between new stitch attempts
const SLINGSHOT_SPEED = 600;   // px/s
const SLINGSHOT_DURATION = 2000; // ms the slingshot lasts

export class GravityStitch extends ControlWeaponBase {
  constructor(scene) {
    super(scene);
    // Each pair: { a, b, midX, midY, angleA, angleB, graphics, stitchTime }
    this.stitchedPairs = [];
    // Slingshot projectiles: { enemy, vx, vy, startX, startY, elapsed, distTraveled, trailGraphics }
    this.slingshotEnemies = [];
    this._fireTimer = null;
    this._stitchGraphics = null;
  }

  onActivate() {
    this._stitchGraphics = this.scene.add.graphics().setDepth(16);
    this._startFireTimer();

    // Listen for enemyKilled events to trigger slingshot
    this.scene.events.on('enemyKilled', this._onEnemyKilled, this);
  }

  onDeactivate() {
    this._clearAll();
    this.scene.events.off('enemyKilled', this._onEnemyKilled, this);
    if (this._fireTimer) { this._fireTimer.remove(false); this._fireTimer = null; }
    if (this._stitchGraphics) { this._stitchGraphics.destroy(); this._stitchGraphics = null; }
  }

  onLevelUp(n) {
    // Re-arm timer with same interval (behavior change = pair count)
    if (this._fireTimer) { this._fireTimer.remove(false); }
    this._startFireTimer();
  }

  _startFireTimer() {
    this._fireTimer = this.scene.time.addEvent({
      delay: FIRE_INTERVAL,
      callback: this._tryStitch,
      callbackScope: this,
      loop: true,
    });
  }

  _maxPairs() {
    return this.level >= 2 ? 2 : 1;
  }

  _tryStitch() {
    if (!this.active) return;
    const enemies = this.scene.enemies ? this.scene.enemies.getChildren().filter(e => e.active) : [];
    // Filter out already-stitched enemies
    const stitchedSet = new Set();
    for (const pair of this.stitchedPairs) {
      if (pair.a?.active) stitchedSet.add(pair.a);
      if (pair.b?.active) stitchedSet.add(pair.b);
    }
    const candidates = enemies.filter(e => !stitchedSet.has(e) && !e.getData('stitchPartner'));
    if (candidates.length < 2) return;

    // Prune pairs over max
    while (this.stitchedPairs.length >= this._maxPairs()) {
      const oldest = this.stitchedPairs.shift();
      this._releasePair(oldest);
    }

    // Pick 2 closest enemies to each other
    let bestDist = Infinity;
    let bestA = null, bestB = null;
    for (let i = 0; i < candidates.length; i++) {
      for (let j = i + 1; j < candidates.length; j++) {
        const dx = candidates[j].x - candidates[i].x;
        const dy = candidates[j].y - candidates[i].y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < bestDist) {
          bestDist = d;
          bestA = candidates[i];
          bestB = candidates[j];
        }
      }
    }
    if (!bestA || !bestB) return;

    const midX = (bestA.x + bestB.x) / 2;
    const midY = (bestA.y + bestB.y) / 2;

    // Tag enemies
    bestA.setData('stitchPartner', bestB);
    bestB.setData('stitchPartner', bestA);
    bestA.setData('stitched', true);
    bestB.setData('stitched', true);

    const pair = {
      a: bestA,
      b: bestB,
      midX,
      midY,
      // Initial angles from midpoint
      angleA: Math.atan2(bestA.y - midY, bestA.x - midX),
      angleB: Math.atan2(bestB.y - midY, bestB.x - midX),
      stitchTime: this.scene.time.now,
    };
    this.stitchedPairs.push(pair);
  }

  _releasePair(pair) {
    if (pair.a?.active) {
      pair.a.setData('stitchPartner', null);
      pair.a.setData('stitched', false);
    }
    if (pair.b?.active) {
      pair.b.setData('stitchPartner', null);
      pair.b.setData('stitched', false);
    }
  }

  _onEnemyKilled(enemy) {
    if (!enemy) return;

    // Check if this enemy was stitched
    const partner = enemy.getData('stitchPartner');
    if (!partner || !partner.active) return;

    // Find and remove the pair
    const pairIdx = this.stitchedPairs.findIndex(p =>
      (p.a === enemy || p.b === enemy)
    );
    if (pairIdx >= 0) {
      const pair = this.stitchedPairs[pairIdx];
      this.stitchedPairs.splice(pairIdx, 1);

      // Determine stitch line direction for perpendicular slingshot
      const dx = pair.b.x - pair.a.x;
      const dy = pair.b.y - pair.a.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;

      // Perpendicular direction (choose based on current scene time for timing)
      const t = this.scene.time.now;
      const sign = (Math.floor(t / 500) % 2 === 0) ? 1 : -1;
      const perpX = (-dy / len) * sign;
      const perpY = (dx / len) * sign;

      // Release the survivor
      partner.setData('stitchPartner', null);
      partner.setData('stitched', false);

      const slingshotDmg = this.level >= 2 ? 80 : 50;
      this._launchSlingshot(partner, perpX, perpY, slingshotDmg, false);
    }
  }

  _launchSlingshot(enemy, vx, vy, damage, isCascade) {
    if (!enemy?.active) return;

    // Set slingshot velocity
    enemy.setVelocity(vx * SLINGSHOT_SPEED, vy * SLINGSHOT_SPEED);
    enemy.setData('slingshotActive', true);
    enemy.setData('slingshotDamage', damage);
    enemy.setData('slingshotHitEnemies', []); // track which enemies were hit to avoid double-hit

    const trailGraphics = this.scene.add.graphics().setDepth(17);

    this.slingshotEnemies.push({
      enemy,
      vx: vx * SLINGSHOT_SPEED,
      vy: vy * SLINGSHOT_SPEED,
      startX: enemy.x,
      startY: enemy.y,
      elapsed: 0,
      distTraveled: 0,
      damage,
      isCascade,
      trailGraphics,
    });
  }

  onUpdate(delta) {
    const dt = delta / 1000;
    const time = this.scene.time.now;

    // Update stitched pairs — maintain orbit
    const removePairs = [];
    for (const pair of this.stitchedPairs) {
      if (!pair.a?.active || !pair.b?.active) {
        removePairs.push(pair);
        continue;
      }

      // Rotate angles
      const angSpeed = ORBIT_SPEED / ORBIT_RADIUS; // rad/s
      pair.angleA += angSpeed * dt;
      pair.angleB += angSpeed * dt;

      // Midpoint slowly drifts toward screen center for better play
      pair.midX = (pair.a.x + pair.b.x) / 2;
      pair.midY = (pair.a.y + pair.b.y) / 2;

      // Override velocities to orbit midpoint
      const targetAX = pair.midX + Math.cos(pair.angleA) * ORBIT_RADIUS;
      const targetAY = pair.midY + Math.sin(pair.angleA) * ORBIT_RADIUS;
      const targetBX = pair.midX + Math.cos(pair.angleB) * ORBIT_RADIUS;
      const targetBY = pair.midY + Math.sin(pair.angleB) * ORBIT_RADIUS;

      const pullStrength = 400;
      if (pair.a.body) {
        const dvax = (targetAX - pair.a.x) * pullStrength;
        const dvay = (targetAY - pair.a.y) * pullStrength;
        pair.a.setVelocity(dvax * dt * 3, dvay * dt * 3);
      }
      if (pair.b.body) {
        const dvbx = (targetBX - pair.b.x) * pullStrength;
        const dvby = (targetBY - pair.b.y) * pullStrength;
        pair.b.setVelocity(dvbx * dt * 3, dvby * dt * 3);
      }
    }
    for (const p of removePairs) {
      const idx = this.stitchedPairs.indexOf(p);
      if (idx >= 0) this.stitchedPairs.splice(idx, 1);
    }

    // Update slingshot projectiles
    const removeSlingshotIdx = [];
    for (let i = 0; i < this.slingshotEnemies.length; i++) {
      const s = this.slingshotEnemies[i];
      if (!s.enemy?.active) {
        if (s.trailGraphics) s.trailGraphics.destroy();
        removeSlingshotIdx.push(i);
        continue;
      }

      s.elapsed += delta;
      if (s.elapsed >= SLINGSHOT_DURATION) {
        // Slingshot ends — return enemy to normal behavior
        s.enemy.setData('slingshotActive', false);
        s.enemy.setData('slingshotDamage', 0);
        if (s.trailGraphics) s.trailGraphics.destroy();
        removeSlingshotIdx.push(i);
        continue;
      }

      // Track distance for L3 curve
      const prevX = s.enemy.x;
      const prevY = s.enemy.y;

      // L3: curve shots that have traveled 400px+ back toward player center
      if (this.level >= 3) {
        s.distTraveled = Math.sqrt(
          Math.pow(s.enemy.x - s.startX, 2) + Math.pow(s.enemy.y - s.startY, 2)
        );
        if (s.distTraveled >= 400) {
          const player = this.scene.player;
          if (player?.active) {
            const toPx = player.x - s.enemy.x;
            const toPy = player.y - s.enemy.y;
            const toPLen = Math.sqrt(toPx * toPx + toPy * toPy) || 1;
            // Gradually bend velocity toward player
            const bendStrength = 60 * dt;
            const curVx = s.enemy.body?.velocity.x || s.vx;
            const curVy = s.enemy.body?.velocity.y || s.vy;
            const newVx = curVx + (toPx / toPLen) * bendStrength * SLINGSHOT_SPEED;
            const newVy = curVy + (toPy / toPLen) * bendStrength * SLINGSHOT_SPEED;
            // Maintain speed
            const vLen = Math.sqrt(newVx * newVx + newVy * newVy) || 1;
            s.enemy.setVelocity(
              (newVx / vLen) * SLINGSHOT_SPEED,
              (newVy / vLen) * SLINGSHOT_SPEED
            );
          }
        }
      }

      // Draw magenta arc trail
      if (s.trailGraphics) {
        s.trailGraphics.clear();
        s.trailGraphics.lineStyle(3, STITCH_COLOR, 0.7);
        s.trailGraphics.beginPath();
        s.trailGraphics.moveTo(prevX, prevY);
        s.trailGraphics.lineTo(s.enemy.x, s.enemy.y);
        s.trailGraphics.strokePath();
      }

      // Check collisions with other enemies (passthrough damage)
      const hitList = s.enemy.getData('slingshotHitEnemies') || [];
      const allEnemies = this.scene.enemies ? this.scene.enemies.getChildren() : [];
      const cascadeTargets = [];
      for (const other of allEnemies) {
        if (!other.active || other === s.enemy) continue;
        if (hitList.includes(other)) continue;
        const dx = other.x - s.enemy.x;
        const dy = other.y - s.enemy.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 40) {
          hitList.push(other);
          s.enemy.setData('slingshotHitEnemies', hitList);

          // Deal damage
          let hp = other.getData('hp') - s.damage;
          other.setData('hp', hp);
          if (hp <= 0) {
            cascadeTargets.push(other);
            killEnemy(this.scene, other);
          }
        }
      }

      // L3: GRAVITY CASCADE — if a slingshot kills 2+ enemies, those killed also slingshot
      if (this.level >= 3 && !s.isCascade && cascadeTargets.length >= 2) {
        for (const target of cascadeTargets) {
          // Use random perpendicular from slingshot velocity
          const svx = s.vx / SLINGSHOT_SPEED;
          const svy = s.vy / SLINGSHOT_SPEED;
          const sign = Math.random() > 0.5 ? 1 : -1;
          const cpx = -svy * sign;
          const cpy = svx * sign;
          this._launchSlingshot(target, cpx, cpy, s.damage, true);
        }
      }
    }

    // Remove finished slingshotting in reverse order
    for (let i = removeSlingshotIdx.length - 1; i >= 0; i--) {
      this.slingshotEnemies.splice(removeSlingshotIdx[i], 1);
    }

    // Draw stitch threads
    if (this._stitchGraphics) {
      this._stitchGraphics.clear();
      for (const pair of this.stitchedPairs) {
        if (!pair.a?.active || !pair.b?.active) continue;

        const ax = pair.a.x;
        const ay = pair.a.y;
        const bx = pair.b.x;
        const by = pair.b.y;

        // Draw dashed magenta stitch thread
        const segments = 8;
        const dx = (bx - ax) / segments;
        const dy = (by - ay) / segments;

        // L2/L3: pulsing breadcrumb effect
        const pulse = this.level >= 2 ?
          0.5 + 0.5 * Math.sin(time * 0.008) : 1.0;

        for (let seg = 0; seg < segments; seg++) {
          if (seg % 2 === 0) {
            const sx = ax + dx * seg;
            const sy = ay + dy * seg;
            const ex = ax + dx * (seg + 1);
            const ey = ay + dy * (seg + 1);
            this._stitchGraphics.lineStyle(2, STITCH_COLOR, 0.8 * pulse);
            this._stitchGraphics.beginPath();
            this._stitchGraphics.moveTo(sx, sy);
            this._stitchGraphics.lineTo(ex, ey);
            this._stitchGraphics.strokePath();
          }
        }
      }
    }
  }

  _clearAll() {
    for (const pair of this.stitchedPairs) {
      this._releasePair(pair);
    }
    this.stitchedPairs = [];
    for (const s of this.slingshotEnemies) {
      if (s.trailGraphics) s.trailGraphics.destroy();
      if (s.enemy?.active) {
        s.enemy.setData('slingshotActive', false);
      }
    }
    this.slingshotEnemies = [];
    if (this._stitchGraphics) this._stitchGraphics.clear();
  }
}
