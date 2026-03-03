/**
 * TurncoatBeam.js - K04 Kill Weapon
 *
 * Fires a conversion beam at the highest-HP enemy, turning it into a guided
 * missile that moves away from the player and damages all enemies it collides
 * with (pierces through allies).
 *
 * Level 1: 8s cycle; 1.5s wind-up telegraph; missile speed 300px/s;
 *           25 dmg per collision; 3s missile lifetime.
 * Level 2: 6s cycle; 40 dmg per collision.
 * Level 3: TURNCOAT SWARM — 2 simultaneous missiles every 6s;
 *           2 missiles within 150px of each other = 300px AoE 80 dmg explosion.
 */
import { KillWeaponBase } from './KillWeaponBase.js';
import { GAME } from '../config/constants.js';
import { killEnemy } from '../utils/CombatUtils.js';

const CYCLE_L1 = 8000;   // ms
const CYCLE_L2 = 6000;
const WINDUP_DURATION = 1500;   // ms telegraph time
const MISSILE_SPEED = 300;      // px/s
const MISSILE_LIFETIME = 3000;  // ms
const COLLISION_DMG_L1 = 25;
const COLLISION_DMG_L2 = 40;
const SWARM_PROXIMITY = 150;    // px — two missiles this close = AoE
const SWARM_AOE_RADIUS = 300;
const SWARM_AOE_DMG = 80;
const TINT_BLUE = 0x4488FF;

export class TurncoatBeam extends KillWeaponBase {
  constructor(scene) {
    super(scene);
    this._cycleTimer = null;
    this._missiles = [];   // active missile objects: { sprite, vx, vy, elapsed, converted }
    this._telegraphGfx = null;
    this._windupTimer = null;
  }

  onActivate() {
    this._startCycleTimer();
  }

  onDeactivate() {
    if (this._cycleTimer) { this._cycleTimer.remove(false); this._cycleTimer = null; }
    if (this._windupTimer) { this._windupTimer.remove(false); this._windupTimer = null; }
    if (this._telegraphGfx?.scene) this._telegraphGfx.destroy();
    this._destroyAllMissiles();
  }

  onLevelUp(n) {
    // Restart timer to pick up new cycle length
    this._startCycleTimer();
  }

  onUpdate(delta) {
    this._updateMissiles(delta);
    if (this.level >= 3) this._checkSwarmCollision();
  }

  // ---- Private: Cycle timer ----

  _startCycleTimer() {
    if (this._cycleTimer) this._cycleTimer.remove(false);
    const delay = this.level >= 2 ? CYCLE_L2 : CYCLE_L1;
    this._cycleTimer = this.scene.time.addEvent({
      delay,
      callback: this._beginConversion,
      callbackScope: this,
      loop: true,
    });
  }

  // ---- Private: Conversion sequence ----

  _beginConversion() {
    const count = this.level >= 3 ? 2 : 1;
    const targets = this._findHighestHPEnemies(count);
    if (targets.length === 0) return;

    for (const target of targets) {
      this._windupAndConvert(target);
    }
  }

  _findHighestHPEnemies(count) {
    const enemies = this.scene.enemies?.getChildren?.() || [];
    const active = enemies.filter(e => e.active && !e.getData('isTurncoat'));

    // Sort by HP descending
    active.sort((a, b) => (b.getData('hp') || 0) - (a.getData('hp') || 0));
    return active.slice(0, count);
  }

  _windupAndConvert(target) {
    if (!target?.active) return;
    const player = this.scene.player;
    if (!player?.active) return;

    // Mark target so we don't double-convert
    target.setData('isTurncoat', true);
    target.setTint(TINT_BLUE);

    // "TARGETING..." label that tracks the target during wind-up
    const targetingTxt = this.scene.add.text(target.x, target.y - 44, 'TARGETING...', {
      fontFamily: 'Arial', fontSize: '15px', fontStyle: 'bold',
      color: '#4488FF', stroke: '#000000', strokeThickness: 2,
    }).setOrigin(0.5).setDepth(25);
    const trackTimer = this.scene.time.addEvent({
      delay: 32, loop: true,
      callback: () => {
        if (!targetingTxt.scene || !target.active) {
          trackTimer.remove(false);
          if (targetingTxt.scene) targetingTxt.destroy();
          return;
        }
        targetingTxt.setPosition(target.x, target.y - 44);
      },
    });
    this.scene.tweens.add({
      targets: targetingTxt, alpha: 0, delay: WINDUP_DURATION - 200, duration: 200,
      onComplete: () => { trackTimer.remove(false); if (targetingTxt.scene) targetingTxt.destroy(); },
    });

    // Telegraph: draw dashed line from player to target, fading in
    const telegraphGfx = this.scene.add.graphics();
    telegraphGfx.setDepth(14);

    let telegraphAlpha = 0;
    const telegraphTimer = this.scene.time.addEvent({
      delay: 50,
      loop: true,
      callback: () => {
        if (!telegraphGfx.scene || !target.active) {
          telegraphTimer.remove(false);
          if (telegraphGfx.scene) telegraphGfx.destroy();
          return;
        }
        telegraphAlpha = Math.min(0.8, telegraphAlpha + 0.05);
        this._drawTelegraph(telegraphGfx, player.x, player.y, target.x, target.y, telegraphAlpha);
      },
    });

    // After wind-up, convert to missile
    this.scene.time.delayedCall(WINDUP_DURATION, () => {
      telegraphTimer.remove(false);
      if (telegraphGfx.scene) telegraphGfx.destroy();

      if (!target.active) return;

      // Remove isTurncoat marker and convert to missile
      target.setData('isTurncoat', false);
      this._convertToMissile(target);
    });
  }

  _drawTelegraph(gfx, x1, y1, x2, y2, alpha) {
    gfx.clear();
    gfx.lineStyle(2, TINT_BLUE, alpha);

    // Dashed line via short segments
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return;

    const nx = dx / dist;
    const ny = dy / dist;
    const dashLen = 12;
    const gapLen = 8;
    let pos = 0;
    let drawing = true;

    gfx.beginPath();
    while (pos < dist) {
      const segLen = Math.min(drawing ? dashLen : gapLen, dist - pos);
      const sx = x1 + nx * pos;
      const sy = y1 + ny * pos;
      const ex = x1 + nx * (pos + segLen);
      const ey = y1 + ny * (pos + segLen);

      if (drawing) {
        gfx.moveTo(sx, sy);
        gfx.lineTo(ex, ey);
      }

      pos += segLen;
      drawing = !drawing;
    }
    gfx.strokePath();
  }

  // ---- Private: Missile ----

  _convertToMissile(enemy) {
    if (!enemy?.active) return;
    const player = this.scene.player;
    if (!player?.active) return;

    // Set missile velocity: AWAY from player
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const vx = (dx / dist) * MISSILE_SPEED;
    const vy = (dy / dist) * MISSILE_SPEED;

    // "TURNED!" flash text
    const convertTxt = this.scene.add.text(enemy.x, enemy.y - 44, 'TURNED!', {
      fontFamily: 'Arial', fontSize: '22px', fontStyle: 'bold',
      color: '#88BBFF', stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(25);
    this.scene.tweens.add({
      targets: convertTxt, y: enemy.y - 120, alpha: 0, duration: 900,
      onComplete: () => { if (convertTxt.scene) convertTxt.destroy(); },
    });

    // Blue tint + set velocity directly on physics body
    enemy.setTint(TINT_BLUE);
    if (enemy.body) {
      enemy.body.setVelocity(vx, vy);
    }

    const missile = {
      sprite: enemy,
      vx, vy,
      elapsed: 0,
      converted: true,
    };
    this._missiles.push(missile);
  }

  // ---- Private: Missile update (pierce through enemies) ----

  _updateMissiles(delta) {
    const toRemove = [];
    const dt = delta / 1000;
    const dmg = this.level >= 2 ? COLLISION_DMG_L2 : COLLISION_DMG_L1;

    for (const missile of this._missiles) {
      if (!missile.sprite?.active) { toRemove.push(missile); continue; }

      missile.elapsed += delta;

      // Auto-destruct after lifetime
      if (missile.elapsed >= MISSILE_LIFETIME) {
        killEnemy(this.scene, missile.sprite);
        toRemove.push(missile);
        continue;
      }

      // Keep pushing in missile direction (override physics each frame)
      if (missile.sprite.body) {
        missile.sprite.body.setVelocity(missile.vx, missile.vy);
      }

      // Check collision with other enemies (pierce = deal damage, don't stop)
      const enemies = this.scene.enemies?.getChildren?.() || [];
      for (const e of enemies) {
        if (!e.active || e === missile.sprite) continue;
        const dx = e.x - missile.sprite.x;
        const dy = e.y - missile.sprite.y;
        if (Math.sqrt(dx * dx + dy * dy) > 40) continue;

        // Missile collision cooldown: 300ms per enemy to prevent spam
        const lastHit = missile.sprite.getData(`missileCooldown_${e.name || e.id || this._missiles.indexOf(missile)}`) || 0;
        const now = this.scene.time.now;
        if (now - lastHit < 300) continue;
        missile.sprite.setData(`missileCooldown_${e.name || e.id || this._missiles.indexOf(missile)}`, now);

        // Deal pierce damage
        const hp = (e.getData('hp') || 0) - dmg;
        e.setData('hp', hp);

        if (this.scene.showFloatingText) {
          this.scene.showFloatingText(e.x, e.y - 20, `${dmg}`, '#4488FF');
        }

        if (hp <= 0) {
          killEnemy(this.scene, e);
        }
      }

      // Out of bounds — remove
      if (missile.sprite.x < -100 || missile.sprite.x > GAME.WIDTH + 100 ||
          missile.sprite.y < -100 || missile.sprite.y > GAME.HEIGHT + 100) {
        killEnemy(this.scene, missile.sprite);
        toRemove.push(missile);
      }
    }

    for (const m of toRemove) {
      const idx = this._missiles.indexOf(m);
      if (idx !== -1) this._missiles.splice(idx, 1);
    }
  }

  // ---- Private: L3 Swarm collision check ----

  _checkSwarmCollision() {
    if (this._missiles.length < 2) return;

    for (let i = 0; i < this._missiles.length; i++) {
      for (let j = i + 1; j < this._missiles.length; j++) {
        const a = this._missiles[i];
        const b = this._missiles[j];
        if (!a.sprite?.active || !b.sprite?.active) continue;

        const dx = a.sprite.x - b.sprite.x;
        const dy = a.sprite.y - b.sprite.y;
        if (Math.sqrt(dx * dx + dy * dy) < SWARM_PROXIMITY) {
          const cx = (a.sprite.x + b.sprite.x) / 2;
          const cy = (a.sprite.y + b.sprite.y) / 2;
          this._triggerSwarmExplosion(cx, cy);

          // Remove both missiles
          killEnemy(this.scene, a.sprite);
          killEnemy(this.scene, b.sprite);
          this._missiles.splice(j, 1);
          this._missiles.splice(i, 1);
          return;
        }
      }
    }
  }

  _triggerSwarmExplosion(cx, cy) {
    // Visual shockwave
    const ring = this.scene.add.graphics();
    ring.setDepth(25);

    this.scene.tweens.add({
      targets: ring,
      duration: 700,
      onUpdate: (tween) => {
        if (!ring.scene) return;
        const p = tween.progress;
        const r = SWARM_AOE_RADIUS * p;
        ring.clear();
        ring.lineStyle(6, TINT_BLUE, 1.0 - p);
        ring.strokeCircle(cx, cy, r);
      },
      onComplete: () => { if (ring.scene) ring.destroy(); },
    });

    this.scene.cameras.main.shake(250, 0.012);

    const txt = this.scene.add.text(cx, cy - 40, 'SWARM COLLISION!', {
      fontFamily: 'Arial',
      fontSize: '26px',
      color: '#4488FF',
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(30);

    this.scene.tweens.add({
      targets: txt,
      y: cy - 120,
      alpha: 0,
      duration: 1000,
      onComplete: () => { if (txt.scene) txt.destroy(); },
    });

    // AoE damage
    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (const e of enemies) {
      if (!e.active) continue;
      const dx = e.x - cx;
      const dy = e.y - cy;
      if (Math.sqrt(dx * dx + dy * dy) > SWARM_AOE_RADIUS) continue;

      const hp = (e.getData('hp') || 0) - SWARM_AOE_DMG;
      e.setData('hp', hp);
      if (hp <= 0) {
        killEnemy(this.scene, e);
      }
    }
  }

  // ---- Private: cleanup ----

  _destroyAllMissiles() {
    // Don't kill enemies here — just detach missile tracking
    for (const m of this._missiles) {
      if (m.sprite?.active) {
        m.sprite.setData('isTurncoat', false);
        m.sprite.clearTint();
      }
    }
    this._missiles = [];
  }
}
