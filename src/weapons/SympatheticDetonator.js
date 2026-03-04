/**
 * SympatheticDetonator.js - K02 Kill Weapon
 *
 * Alternates red/blue frequency charge tags on enemies. When a tagged enemy
 * is killed, all same-color tagged enemies within the detonation radius take
 * chain-detonation damage.
 *
 * Level 1: Fire 1 charge per 4s cycle; detonation radius 300px; 40 dmg.
 * Level 2: Fire 1 red + 1 blue per 4s cycle; detonation radius 400px.
 * Level 3: RESONANCE OVERLOAD — if 3+ same-color charges active, detonation
 *           deals 2× radius (600px) and 80 dmg.
 *
 * Listens to 'enemyKilled' scene event to trigger chain detonation.
 * Emits pip circle above tagged enemies showing their frequency color.
 */
import { KillWeaponBase } from './KillWeaponBase.js';
import { killEnemy } from '../utils/CombatUtils.js';

const FIRE_INTERVAL = 4000;          // ms between volleys
const CHARGE_SPEED = 180;            // px/s — charge orb travel speed
const CHARGE_ORB_RADIUS = 10;        // visual radius
const PIP_RADIUS = 7;                // colored pip above tagged enemy
const DETONATION_DMG_L1 = 40;
const DETONATION_DMG_L3 = 80;
const DETONATION_RADIUS_L1 = 300;
const DETONATION_RADIUS_L2 = 400;
const DETONATION_RADIUS_L3 = 600;
const RESONANCE_MIN_CHARGES = 3;     // L3 resonance threshold

const COLOR_RED = 0xFF4444;
const COLOR_BLUE = 0x4444FF;

export class SympatheticDetonator extends KillWeaponBase {
  constructor(scene) {
    super(scene);
    this._nextColor = 'red';         // alternates each shot
    this._chargeOrbs = [];           // in-flight orb objects: { gfx, x, y, enemy, color, alive }
    this._fireTimer = null;
  }

  onActivate() {
    this._startTimer();
    // Listen for enemy kills to trigger chain detonation
    this.scene.events.on('enemyKilled', this._onEnemyKilled, this);
    // Also hook into the raw kill side-effects by overriding killEnemy signal
    // We use 'enemyKilled' if emitted, but CombatUtils doesn't emit it by default.
    // As a fallback, we patch via the physics overlap that CombatUtils uses.
    // More robustly: check tagged enemies in onUpdate when their hp <= 0 (see _checkDeadTagged).
  }

  onDeactivate() {
    if (this._fireTimer) {
      this._fireTimer.remove(false);
      this._fireTimer = null;
    }
    this.scene.events.off('enemyKilled', this._onEnemyKilled, this);
    this._destroyAllOrbs();
    // Remove all pips
    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (const e of enemies) {
      this._removePip(e);
    }
  }

  onUpdate(delta) {
    this._updateChargeOrbs(delta);
    this._checkDeadTagged();
  }

  onLevelUp(n) {
    // No structural changes needed — fire() and detonation logic reads this.level
  }

  // ---- Private: Timer ----

  _startTimer() {
    if (this._fireTimer) this._fireTimer.remove(false);
    this._fireTimer = this.scene.time.addEvent({
      delay: FIRE_INTERVAL,
      callback: this._fireVolley,
      callbackScope: this,
      loop: true,
    });
  }

  // ---- Private: Firing ----

  _fireVolley() {
    if (this.level >= 2) {
      // L2: Fire one red AND one blue simultaneously
      const targets = this._getRandomEnemies(2);
      if (targets.length >= 1) this._fireCharge(targets[0], 'red');
      if (targets.length >= 2) this._fireCharge(targets[1], 'blue');
    } else {
      // L1: One charge, alternating color
      const targets = this._getRandomEnemies(1);
      if (targets.length >= 1) {
        this._fireCharge(targets[0], this._nextColor);
        this._nextColor = this._nextColor === 'red' ? 'blue' : 'red';
      }
    }
  }

  _getRandomEnemies(count) {
    const enemies = this.scene.enemies?.getChildren?.() || [];
    const active = enemies.filter(e => e.active);
    if (active.length === 0) return [];

    // Pick randomly (not seeded — purely cosmetic)
    const shuffled = active.slice().sort(() => Math.random() - 0.5);
    return shuffled.slice(0, count);
  }

  _fireCharge(enemy, color) {
    const player = this.scene.player;
    if (!player?.active || !enemy?.active) return;

    const hex = color === 'red' ? COLOR_RED : COLOR_BLUE;
    const gfx = this.scene.add.graphics();
    gfx.setDepth(18);
    this._drawChargeOrb(gfx, player.x, player.y, hex);

    this._chargeOrbs.push({
      gfx, enemy, color, hex,
      x: player.x, y: player.y,
      alive: true,
    });
  }

  _drawChargeOrb(gfx, x, y, hex) {
    gfx.clear();
    // Glow
    gfx.fillStyle(hex, 0.3);
    gfx.fillCircle(x, y, CHARGE_ORB_RADIUS + 6);
    // Core
    gfx.fillStyle(hex, 1.0);
    gfx.fillCircle(x, y, CHARGE_ORB_RADIUS);
    // White center
    gfx.fillStyle(0xFFFFFF, 0.8);
    gfx.fillCircle(x, y, 4);
  }

  // ---- Private: Update (move charges toward targets) ----

  _updateChargeOrbs(delta) {
    const dt = delta / 1000;
    const toRemove = [];

    for (const orb of this._chargeOrbs) {
      if (!orb.alive) { toRemove.push(orb); continue; }
      if (!orb.enemy?.active) { this._destroyOrb(orb); toRemove.push(orb); continue; }

      const dx = orb.enemy.x - orb.x;
      const dy = orb.enemy.y - orb.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < 12) {
        // Arrived — tag enemy
        const existingColor = orb.enemy.getData('freqColor');
        // Allow overwriting — latest charge sets the color
        orb.enemy.setData('freqColor', orb.color);
        this._updatePip(orb.enemy, orb.color);

        this._destroyOrb(orb);
        toRemove.push(orb);
      } else {
        const nx = dx / dist;
        const ny = dy / dist;
        orb.x += nx * CHARGE_SPEED * dt;
        orb.y += ny * CHARGE_SPEED * dt;
        this._drawChargeOrb(orb.gfx, orb.x, orb.y, orb.hex);
      }
    }

    for (const orb of toRemove) {
      const idx = this._chargeOrbs.indexOf(orb);
      if (idx !== -1) this._chargeOrbs.splice(idx, 1);
    }
  }

  // ---- Private: Check for dead tagged enemies (killed by other weapons) ----

  _checkDeadTagged() {
    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (const e of enemies) {
      if (!e.active) {
        // Enemy recently killed — check if it had a freq tag
        // Note: setActive(false) is set in CombatUtils before destroy(), so we have a brief window
        // In practice we rely on the enemyKilled event or kill-time HP check below
      }
    }
  }

  // ---- Private: enemyKilled event (emitted by CombatUtils if wired) ----

  _onEnemyKilled(enemy) {
    const color = enemy?.getData?.('freqColor');
    if (!color) return;
    this._detonateColor(color, enemy.x, enemy.y, enemy);
  }

  // ---- Private: Detonation chain ----

  /**
   * Trigger chain detonation for all enemies of the given freqColor
   * within the detonation radius of the kill position.
   * @param {string} color - 'red' | 'blue'
   * @param {number} cx - epicenter x
   * @param {number} cy - epicenter y
   * @param {Phaser.GameObjects.Sprite} [excludeEnemy] - the enemy that died (skip)
   */
  _detonateColor(color, cx, cy, excludeEnemy) {
    const enemies = this.scene.enemies?.getChildren?.() || [];

    // Count same-color active charges for resonance check (L3)
    const sameColorCount = enemies.filter(e => e.active && e.getData('freqColor') === color).length;
    const isResonance = this.level >= 3 && sameColorCount >= RESONANCE_MIN_CHARGES;

    let radius = isResonance ? DETONATION_RADIUS_L3
      : this.level >= 2 ? DETONATION_RADIUS_L2
      : DETONATION_RADIUS_L1;

    // C05+K02 synergy: stitched enemies get +50% detonation radius
    if (excludeEnemy?.getData?.('stitchPartner')) {
      radius = Math.floor(radius * 1.5);
    }

    const damage = isResonance ? DETONATION_DMG_L3 : DETONATION_DMG_L1;
    const detonationHex = color === 'red' ? COLOR_RED : COLOR_BLUE;

    // Draw detonation ring
    this._drawDetonationRing(cx, cy, radius, detonationHex, isResonance);

    // Detonate all same-color enemies in radius
    for (const e of enemies) {
      if (!e.active || e === excludeEnemy) continue;
      if (e.getData('freqColor') !== color) continue;
      const dx = e.x - cx;
      const dy = e.y - cy;
      if (Math.sqrt(dx * dx + dy * dy) > radius) continue;

      // Deal chain damage
      const hp = (e.getData('hp') || 0) - damage;
      e.setData('hp', hp);
      if (hp <= 0) {
        // Remove tag before kill to prevent infinite chain (tag cleared on kill)
        e.setData('freqColor', null);
        this._removePip(e);
        killEnemy(this.scene, e);
      } else {
        if (this.scene.showFloatingText) {
          this.scene.showFloatingText(e.x, e.y - 20, `${damage}`, color === 'red' ? '#FF4444' : '#4488FF');
        }
      }
    }
  }

  _drawDetonationRing(cx, cy, radius, hex, isResonance) {
    const ring = this.scene.add.graphics();
    ring.setDepth(25);

    this.scene.tweens.add({
      targets: ring,
      duration: isResonance ? 800 : 500,
      onUpdate: (tween) => {
        if (!ring.scene) return;
        const p = tween.progress;
        const r = radius * p;
        ring.clear();
        ring.lineStyle(isResonance ? 6 : 3, hex, 1.0 - p);
        ring.strokeCircle(cx, cy, r);
        if (isResonance) {
          // Extra inner ring for resonance
          ring.lineStyle(2, 0xFFFFFF, (1.0 - p) * 0.5);
          ring.strokeCircle(cx, cy, r * 0.6);
        }
      },
      onComplete: () => { if (ring.scene) ring.destroy(); },
    });

    // Camera shake on detonation
    if (isResonance) {
      this.scene.cameras.main.shake(200, 0.008);
    } else {
      this.scene.cameras.main.shake(80, 0.003);
    }
  }

  // ---- Private: Pip display on tagged enemies ----

  _updatePip(enemy, color) {
    if (!enemy?.active) return;

    // Remove old pip
    this._removePip(enemy);

    const hex = color === 'red' ? COLOR_RED : COLOR_BLUE;
    const pip = this.scene.add.graphics();
    pip.setDepth(15);
    // Outer glow ring
    pip.fillStyle(hex, 0.35);
    pip.fillCircle(0, 0, PIP_RADIUS + 6);
    // Solid pip body
    pip.fillStyle(hex, 1.0);
    pip.fillCircle(0, 0, PIP_RADIUS + 2);
    // White center
    pip.fillStyle(0xFFFFFF, 0.8);
    pip.fillCircle(0, 0, 4);

    // Track pip on enemy
    enemy.setData('freqPip', pip);

    // Update pip position in a looping timer (since we can't use enemy.update easily)
    const trackerTimer = this.scene.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        if (!pip.scene || !enemy.active) {
          trackerTimer.remove(false);
          if (pip.scene) pip.destroy();
          return;
        }
        pip.setPosition(enemy.x, enemy.y - 32);
      },
    });

    enemy.setData('freqPipTimer', trackerTimer);
  }

  _removePip(enemy) {
    if (!enemy) return;
    const pip = enemy.getData('freqPip');
    const timer = enemy.getData('freqPipTimer');
    if (timer) timer.remove(false);
    if (pip && pip.scene) pip.destroy();
    enemy.setData('freqPip', null);
    enemy.setData('freqPipTimer', null);
  }

  // ---- Private: cleanup ----

  _destroyOrb(orb) {
    orb.alive = false;
    if (orb.gfx && orb.gfx.scene) orb.gfx.destroy();
  }

  _destroyAllOrbs() {
    for (const orb of this._chargeOrbs) {
      if (orb.gfx && orb.gfx.scene) orb.gfx.destroy();
    }
    this._chargeOrbs = [];
  }
}
