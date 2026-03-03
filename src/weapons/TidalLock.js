/**
 * TidalLock.js - C01 Control Weapon
 *
 * Tethers the strongest enemy (highest current HP) at ~250px from the player.
 * Player movement swings the tethered enemy as a wrecking ball: the faster
 * the player moves, the wider the arc swing. Tethered enemy damages other
 * enemies on contact.
 *
 * Level 1: Tether 1 enemy; contact damage = speed × hp × 0.1 (capped at 80)
 * Level 2: Tether 2 enemies; 2× angular momentum swing
 * Level 3: SUPERMASSIVE — 2 tethered enemies; mutual collision = both explode
 *          200px AoE, 80 dmg each
 *
 * Synergy with K01 (Debt Collector):
 *   Enemies with tidalLocked=true accumulate debt 2× faster.
 *   (DebtCollector checks this flag in its fire logic.)
 *
 * Tether visual: cyan Graphics line between player and tethered enemy,
 * redrawn each frame during onUpdate().
 */

import { ControlWeaponBase } from './ControlWeaponBase.js';
import { killEnemy } from '../utils/CombatUtils.js';

const TETHER_DIST = 250;          // target orbit radius (px)
const TETHER_SPRING = 0.05;       // spring correction factor per frame
const ORBIT_SPEED_BASE = 1.2;     // radians/s base orbit speed
const ORBIT_SPEED_L2 = 2.4;       // L2 doubled angular momentum
const CONTACT_RANGE = 40;         // px — wrecking ball collision range
const CONTACT_DMG_CAP = 80;       // max contact damage per hit
const CONTACT_COOLDOWN = 500;     // ms between hits per pair
const RE_ACQUIRE_DELAY = 2000;    // ms to wait before re-tethering after loss
const SUPERMASSIVE_RADIUS = 200;  // L3 mutual explosion AoE radius
const SUPERMASSIVE_DMG = 80;      // L3 explosion damage per enemy in AoE

export class TidalLock extends ControlWeaponBase {
  constructor(scene) {
    super(scene);
    this._tethered = [];          // array of { enemy, angle, angularVel }
    this._ropeGraphics = null;
    this._reAcquireTimer = 0;
    this._reAcquireDelay = 0;
    this._hitCooldowns = new Map(); // "enemyA_enemyB" -> lastHitTime
    this._orbitSpeed = ORBIT_SPEED_BASE;
  }

  onActivate() {
    this._ropeGraphics = this.scene.add.graphics().setDepth(20);
    this._acquireTethers();
  }

  onDeactivate() {
    this._releaseTethers();
    if (this._ropeGraphics) {
      this._ropeGraphics.destroy();
      this._ropeGraphics = null;
    }
  }

  onLevelUp(n) {
    this._orbitSpeed = n >= 2 ? ORBIT_SPEED_L2 : ORBIT_SPEED_BASE;
    this._acquireTethers();
  }

  onUpdate(delta) {
    const dt = delta / 1000;
    const player = this.scene.player;
    if (!player?.active) return;

    // Clear rope graphics
    if (this._ropeGraphics) this._ropeGraphics.clear();

    // Handle re-acquire delay
    if (this._reAcquireDelay > 0) {
      this._reAcquireDelay -= delta;
      if (this._reAcquireDelay <= 0) {
        this._acquireTethers();
      }
    }

    // Remove dead tethered enemies
    this._tethered = this._tethered.filter(t => t.enemy?.active);
    if (this._tethered.length === 0 && this._reAcquireDelay <= 0) {
      this._reAcquireDelay = RE_ACQUIRE_DELAY;
    }

    // Update each tethered enemy
    for (const t of this._tethered) {
      const e = t.enemy;
      if (!e?.active) continue;

      // Angular velocity influenced by player velocity
      const pvx = player.body?.velocity?.x ?? 0;
      const pvy = player.body?.velocity?.y ?? 0;
      const playerSpeed = Math.sqrt(pvx * pvx + pvy * pvy);
      const swingBoost = this.level >= 2 ? 2.0 : 1.0;
      const angVel = (this._orbitSpeed + playerSpeed * 0.002) * swingBoost;

      t.angle += angVel * dt;

      // Target position at orbit distance
      const tx = player.x + Math.cos(t.angle) * TETHER_DIST;
      const ty = player.y + Math.sin(t.angle) * TETHER_DIST;

      // Spring-correct enemy toward orbit position
      e.x += (tx - e.x) * TETHER_SPRING * swingBoost;
      e.y += (ty - e.y) * TETHER_SPRING * swingBoost;

      // Override enemy physics body velocity to 0 (the enemy is now puppet-controlled)
      if (e.body) {
        e.body.setVelocity(0, 0);
      }

      // Draw cyan rope
      if (this._ropeGraphics) {
        this._ropeGraphics.lineStyle(2, 0x00ffff, 0.7);
        this._ropeGraphics.beginPath();
        this._ropeGraphics.moveTo(player.x, player.y);
        this._ropeGraphics.lineTo(e.x, e.y);
        this._ropeGraphics.strokePath();

        // Glow dot at tethered enemy
        this._ropeGraphics.fillStyle(0x00ffff, 0.5);
        this._ropeGraphics.fillCircle(e.x, e.y, 10);
      }
    }

    // Wrecking ball collision: tethered vs non-tethered enemies
    this._checkWreckingBallCollisions();

    // L3: check mutual tethered collisions
    if (this.level >= 3 && this._tethered.length >= 2) {
      this._checkMutualCollision();
    }
  }

  // ---- Private helpers ----

  _acquireTethers() {
    const maxTethers = this.level >= 2 ? 2 : 1;

    // Release current excess tethers
    while (this._tethered.length > maxTethers) {
      const t = this._tethered.pop();
      if (t.enemy?.active) {
        t.enemy.setData('tidalLocked', false);
      }
    }

    // Find enemies sorted by HP descending
    const player = this.scene.player;
    if (!player?.active) return;

    const enemies = this.scene.enemies?.getChildren() ?? [];
    const free = enemies
      .filter(e => e.active && !e.getData('tidalLocked'))
      .sort((a, b) => (b.getData('hp') ?? 0) - (a.getData('hp') ?? 0));

    for (const candidate of free) {
      if (this._tethered.length >= maxTethers) break;
      const dx = candidate.x - player.x;
      const dy = candidate.y - player.y;
      const angle = Math.atan2(dy, dx);
      this._tethered.push({ enemy: candidate, angle });
      candidate.setData('tidalLocked', true);
    }
  }

  _releaseTethers() {
    for (const t of this._tethered) {
      if (t.enemy?.active) {
        t.enemy.setData('tidalLocked', false);
      }
    }
    this._tethered = [];
  }

  _checkWreckingBallCollisions() {
    if (!this._tethered.length) return;
    const now = this.scene.time.now;
    const enemies = this.scene.enemies?.getChildren() ?? [];

    for (const t of this._tethered) {
      const te = t.enemy;
      if (!te?.active) continue;

      for (const other of enemies) {
        if (!other.active || other === te) continue;
        if (other.getData('tidalLocked')) continue;

        const dx = other.x - te.x;
        const dy = other.y - te.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > CONTACT_RANGE) continue;

        // Cooldown check
        const pairKey = `${te.getData ? te.getData('id') : te.x}_${other.x}`;
        const lastHit = this._hitCooldowns.get(pairKey) ?? 0;
        if (now - lastHit < CONTACT_COOLDOWN) continue;
        this._hitCooldowns.set(pairKey, now);

        // Damage = tethered enemy speed × hp × 0.1, capped at 80
        const teSpeed = te.body ? Math.sqrt(te.body.velocity.x ** 2 + te.body.velocity.y ** 2) : 60;
        const teHP = te.getData('hp') ?? 10;
        const dmg = Math.min(teSpeed * teHP * 0.1, CONTACT_DMG_CAP);

        let hp = (other.getData('hp') ?? 0) - dmg;
        other.setData('hp', hp);
        if (hp <= 0) {
          killEnemy(this.scene, other);
        } else {
          // Flash hit
          if (other.active) other.setTintFill(0x00ffff);
          this.scene.time.delayedCall(80, () => {
            if (other.active) other.clearTint();
          });
        }
      }
    }
  }

  _checkMutualCollision() {
    const [t1, t2] = this._tethered;
    if (!t1?.enemy?.active || !t2?.enemy?.active) return;

    const dx = t2.enemy.x - t1.enemy.x;
    const dy = t2.enemy.y - t1.enemy.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist < CONTACT_RANGE) {
      // SUPERMASSIVE mutual explosion
      const cx = (t1.enemy.x + t2.enemy.x) / 2;
      const cy = (t1.enemy.y + t2.enemy.y) / 2;

      this._superMassiveExplosion(cx, cy);

      // Kill both tethered enemies
      killEnemy(this.scene, t1.enemy);
      if (t2.enemy.active) killEnemy(this.scene, t2.enemy);
      this._tethered = [];
      this._reAcquireDelay = RE_ACQUIRE_DELAY;
    }
  }

  _superMassiveExplosion(cx, cy) {
    // Visual ring
    const g = this.scene.add.graphics().setDepth(30);
    g.lineStyle(4, 0x00ffff, 1.0);
    g.strokeCircle(cx, cy, 10);
    this.scene.tweens.add({
      targets: g, scaleX: SUPERMASSIVE_RADIUS / 10, scaleY: SUPERMASSIVE_RADIUS / 10,
      alpha: 0, duration: 500, ease: 'Quad.easeOut',
      onComplete: () => g.destroy(),
    });

    // Camera shake
    this.scene.cameras.main.shake(200, 0.008);

    // Damage enemies in radius
    const enemies = this.scene.enemies?.getChildren() ?? [];
    for (const e of enemies) {
      if (!e.active) continue;
      const dx = e.x - cx;
      const dy = e.y - cy;
      if (Math.sqrt(dx * dx + dy * dy) < SUPERMASSIVE_RADIUS) {
        const hp = (e.getData('hp') ?? 0) - SUPERMASSIVE_DMG;
        e.setData('hp', hp);
        if (hp <= 0) {
          killEnemy(this.scene, e);
        }
      }
    }
  }
}
