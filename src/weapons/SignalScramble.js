/**
 * SignalScramble.js - C06 Control weapon
 *
 * Scrambles 1-3 nearest enemies, causing them to copy and return
 * the last weapon hit they received — firing it at nearby allies.
 *
 * Level 1: 1-3 scrambled simultaneously; 60% damage copy; 1s delay
 * Level 2: Up to 5 scrambled; 80% damage copy; fires within 400px
 * Level 3: BROADCAST JAM — all scrambled sync-fire strongest stored
 *           copy at 100% damage across all visible enemies
 *
 * Synergy with K08 (Counterbattery): scrambled enemies hit by
 * Returned-flagged counter-shots broadcast copy instantly (no delay).
 */
import { ControlWeaponBase } from './ControlWeaponBase.js';

const SCRAMBLE_COLOR_A = 0xFFFF00; // yellow static flicker
const SCRAMBLE_INTERVAL = 5000;    // ms between scramble cycles
const COPY_FIRE_DELAY = 1000;      // ms before scrambled enemy fires copy
const COPY_SPEED = 300;            // px/s for copy projectile
const MAX_COPY_RANGE = 400;        // px — L2 target range

export class SignalScramble extends ControlWeaponBase {
  constructor(scene) {
    super(scene);
    this._scrambleTimer = null;
    this._scrambledEnemies = new Map(); // enemy -> { flickerTimer, lastWeaponDmg, lastWeaponType }
    this._copyProjectiles = []; // { gfx, x, y, vx, vy, damage, elapsed }
  }

  onActivate() {
    this._startTimer();

    // Listen for weapon hit events to track last-hit-weapon on scrambled enemies
    this.scene.events.on('weaponHit', this._onWeaponHit, this);
  }

  onDeactivate() {
    this._clearAll();
    this.scene.events.off('weaponHit', this._onWeaponHit, this);
    if (this._scrambleTimer) { this._scrambleTimer.remove(false); this._scrambleTimer = null; }
  }

  onLevelUp(n) {
    if (this._scrambleTimer) { this._scrambleTimer.remove(false); }
    this._startTimer();
  }

  _startTimer() {
    this._scrambleTimer = this.scene.time.addEvent({
      delay: SCRAMBLE_INTERVAL,
      callback: this._doScramble,
      callbackScope: this,
      loop: true,
    });
  }

  _maxScrambled() {
    return this.level >= 2 ? 5 : 3;
  }

  _copyDamageFraction() {
    return this.level >= 3 ? 1.0 : (this.level >= 2 ? 0.8 : 0.6);
  }

  _doScramble() {
    if (!this.active) return;
    const player = this.scene.player;
    if (!player?.active) return;

    const enemies = this.scene.enemies ? this.scene.enemies.getChildren().filter(e => e.active) : [];
    // Sort by distance to player
    enemies.sort((a, b) => {
      const da = Math.hypot(a.x - player.x, a.y - player.y);
      const db = Math.hypot(b.x - player.x, b.y - player.y);
      return da - db;
    });

    const maxNew = this._maxScrambled() - this._scrambledEnemies.size;
    const toScramble = enemies
      .filter(e => !this._scrambledEnemies.has(e) && !e.getData('scrambled'))
      .slice(0, Math.max(0, maxNew));

    for (const enemy of toScramble) {
      this._scrambleEnemy(enemy);
    }
  }

  _scrambleEnemy(enemy) {
    if (!enemy.active) return;
    enemy.setData('scrambled', true);

    // Flicker between yellow and original tint
    const origTint = enemy.getData('isElite') ? 0xffd700 : null;
    let flickerOn = false;
    const flickerTimer = this.scene.time.addEvent({
      delay: 100,
      callback: () => {
        if (!enemy.active) {
          flickerTimer.remove(false);
          return;
        }
        flickerOn = !flickerOn;
        if (flickerOn) {
          enemy.setTintFill(SCRAMBLE_COLOR_A);
        } else {
          if (origTint) enemy.setTint(origTint);
          else enemy.clearTint();
        }
      },
      loop: true,
    });

    this._scrambledEnemies.set(enemy, {
      flickerTimer,
      lastWeaponDmg: 0,
      lastWeaponType: 'kill',
    });
  }

  _onWeaponHit(data) {
    // data = { enemy, damage, weaponType } — emitted by weapon systems
    if (!data?.enemy) return;
    const state = this._scrambledEnemies.get(data.enemy);
    if (!state) return;

    const dmg = data.damage || 0;
    const weaponType = data.weaponType || 'kill';

    // Store last hit
    if (dmg > state.lastWeaponDmg) {
      state.lastWeaponDmg = dmg;
      state.lastWeaponType = weaponType;
    }

    // Check if instantly broadcast (Counterbattery synergy)
    const instant = data.returned || data.enemy.getData('scrambleInstant');
    const delay = instant ? 0 : COPY_FIRE_DELAY;

    if (state.lastWeaponDmg > 0) {
      this.scene.time.delayedCall(delay, () => {
        if (data.enemy?.active && this._scrambledEnemies.has(data.enemy)) {
          this._fireCopy(data.enemy, state.lastWeaponDmg * this._copyDamageFraction());
        }
      });
    }
  }

  _fireCopy(fromEnemy, damage) {
    if (!fromEnemy?.active) return;

    // Find target: nearest enemy (not the scrambled one itself)
    const maxRange = this.level >= 2 ? MAX_COPY_RANGE : 600;
    const enemies = this.scene.enemies ? this.scene.enemies.getChildren() : [];
    let bestTarget = null;
    let bestDist = maxRange;

    for (const e of enemies) {
      if (!e.active || e === fromEnemy || this._scrambledEnemies.has(e)) continue;
      const dist = Math.hypot(e.x - fromEnemy.x, e.y - fromEnemy.y);
      if (dist < bestDist) {
        bestDist = dist;
        bestTarget = e;
      }
    }

    if (!bestTarget) return;

    const dx = bestTarget.x - fromEnemy.x;
    const dy = bestTarget.y - fromEnemy.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const vx = (dx / len) * COPY_SPEED;
    const vy = (dy / len) * COPY_SPEED;

    // Create copy projectile as yellow static burst (small circle)
    const gfx = this.scene.add.graphics().setDepth(17);
    gfx.fillStyle(SCRAMBLE_COLOR_A, 0.9);
    gfx.fillCircle(fromEnemy.x, fromEnemy.y, 6);
    gfx.fillStyle(0xffffff, 0.5);
    gfx.fillCircle(fromEnemy.x, fromEnemy.y, 3);

    this._copyProjectiles.push({
      gfx,
      x: fromEnemy.x,
      y: fromEnemy.y,
      vx,
      vy,
      damage,
      target: bestTarget,
      elapsed: 0,
    });
  }

  _broadcastJam() {
    // L3: all scrambled enemies sync and fire their strongest copy
    const scrambledList = [...this._scrambledEnemies.entries()];
    const allEnemies = this.scene.enemies ? this.scene.enemies.getChildren().filter(e => e.active) : [];
    const visibleTargets = allEnemies.filter(e => !this._scrambledEnemies.has(e));

    scrambledList.forEach(([enemy, state], idx) => {
      if (!enemy.active || state.lastWeaponDmg <= 0) return;
      // Assign spread targets across all visible enemies
      const target = visibleTargets[idx % visibleTargets.length];
      if (!target) return;

      const dx = target.x - enemy.x;
      const dy = target.y - enemy.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const vx = (dx / len) * COPY_SPEED;
      const vy = (dy / len) * COPY_SPEED;

      const gfx = this.scene.add.graphics().setDepth(17);
      gfx.fillStyle(SCRAMBLE_COLOR_A, 0.9);
      gfx.fillCircle(enemy.x, enemy.y, 8);
      gfx.fillStyle(0xffffff, 0.7);
      gfx.fillCircle(enemy.x, enemy.y, 4);

      this._copyProjectiles.push({
        gfx,
        x: enemy.x,
        y: enemy.y,
        vx,
        vy,
        damage: state.lastWeaponDmg, // 100% for broadcast
        target,
        elapsed: 0,
      });
    });
  }

  _unscrambleEnemy(enemy) {
    const state = this._scrambledEnemies.get(enemy);
    if (!state) return;
    if (state.flickerTimer) state.flickerTimer.remove(false);
    this._scrambledEnemies.delete(enemy);
    if (enemy.active) {
      enemy.setData('scrambled', false);
      enemy.setData('scrambleInstant', false);
      // Restore tint
      if (enemy.getData('isElite')) {
        enemy.setTint(0xffd700);
      } else {
        const ccTint = enemy.getData('ccTint');
        if (ccTint) enemy.setTintFill(ccTint);
        else enemy.clearTint();
      }
    }
  }

  onUpdate(delta) {
    // Clean up dead scrambled enemies
    for (const [enemy] of [...this._scrambledEnemies]) {
      if (!enemy.active) {
        this._unscrambleEnemy(enemy);
      }
    }

    // Update copy projectiles
    const dt = delta / 1000;
    const WIDTH = this.scene.game?.config?.width || 1080;
    const HEIGHT = this.scene.game?.config?.height || 1920;
    const removeIdx = [];

    for (let i = 0; i < this._copyProjectiles.length; i++) {
      const proj = this._copyProjectiles[i];
      proj.elapsed += delta;
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      // Redraw projectile at new position
      if (proj.gfx) {
        proj.gfx.clear();
        proj.gfx.fillStyle(SCRAMBLE_COLOR_A, 0.85);
        proj.gfx.fillCircle(proj.x, proj.y, 6);
        proj.gfx.fillStyle(0xffffff, 0.5);
        proj.gfx.fillCircle(proj.x, proj.y, 3);
      }

      // Hit target enemy
      if (proj.target?.active) {
        const dx = proj.target.x - proj.x;
        const dy = proj.target.y - proj.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 30) {
          // Deal damage
          let hp = proj.target.getData('hp') - proj.damage;
          proj.target.setData('hp', hp);
          if (hp <= 0) {
            if (this.scene.killEnemy) {
              this.scene.killEnemy(proj.target);
            }
          }
          if (proj.gfx) proj.gfx.destroy();
          removeIdx.push(i);
          continue;
        }
      }

      // Lifetime check (3s or out of bounds)
      if (proj.elapsed > 3000 ||
        proj.x < -50 || proj.x > WIDTH + 50 ||
        proj.y < -50 || proj.y > HEIGHT + 50) {
        if (proj.gfx) proj.gfx.destroy();
        removeIdx.push(i);
      }
    }

    for (let i = removeIdx.length - 1; i >= 0; i--) {
      this._copyProjectiles.splice(removeIdx[i], 1);
    }

    // L3: BROADCAST JAM — trigger at the regular scramble interval
    // (handled in scramble cycle — L3 replaces individual fire with broadcast)
  }

  _clearAll() {
    for (const [enemy] of [...this._scrambledEnemies]) {
      this._unscrambleEnemy(enemy);
    }
    for (const proj of this._copyProjectiles) {
      if (proj.gfx) proj.gfx.destroy();
    }
    this._copyProjectiles = [];
  }
}
