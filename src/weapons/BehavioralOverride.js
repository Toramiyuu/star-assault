/**
 * BehavioralOverride.js - C07 Control weapon
 *
 * Promotes the strongest (highest-HP) enemy to an override ally.
 * Ally turns blue (0x0055FF tint), scales 1.5x, fires at other enemies.
 * When ally kills an enemy, that killed enemy ALSO becomes an ally (chain recruit).
 * All active override allies simultaneously self-destruct at timer end
 * with a 150px explosion (200px at L3). "RALLY BROKEN" floating text.
 *
 * Level 1: Override 1 enemy; 15s duration; 150px self-destruct AoE
 * Level 2: Override 2 simultaneously; chain recruit +50% range; 20s duration
 * Level 3: COMMAND CHAIN — max 3 overridden; 150px rally aura slows enemies
 *           -20% speed; simultaneous 200px explosion on all 3 self-destruct
 *
 * Synergy with K01 (Debt Collector): overrideAlly enemies accumulate
 * debt 3× faster; debt auto-collected on ally death.
 */
import { ControlWeaponBase } from './ControlWeaponBase.js';
import { killEnemy } from '../utils/CombatUtils.js';

const OVERRIDE_COLOR = 0x0055FF;
const OVERRIDE_SCALE = 1.5;
const FIRE_RATE = 1500;       // ms between ally shots at enemy
const OVERRIDE_INTERVAL = 10000; // ms between new override attempts
const ALLY_BULLET_SPEED = 300;
const AURA_RADIUS = 150;      // L3 rally aura
const AURA_SLOW = 0.8;        // 20% speed reduction

export class BehavioralOverride extends ControlWeaponBase {
  constructor(scene) {
    super(scene);
    // Array of { enemy, fireTimer, overrideStart, duration, auraGraphics }
    this._allies = [];
    this._overrideTimer = null;
    this._aoeGraphics = null;
  }

  onActivate() {
    this._aoeGraphics = this.scene.add.graphics().setDepth(16);
    this._startTimer();
    // Listen for ally kills to chain-recruit
    this.scene.events.on('overrideAllyKilled', this._onAllyKilled, this);
  }

  onDeactivate() {
    this._disbandAll(false);
    this.scene.events.off('overrideAllyKilled', this._onAllyKilled, this);
    if (this._overrideTimer) { this._overrideTimer.remove(false); this._overrideTimer = null; }
    if (this._aoeGraphics) { this._aoeGraphics.destroy(); this._aoeGraphics = null; }
  }

  onLevelUp(n) {
    if (this._overrideTimer) { this._overrideTimer.remove(false); }
    this._startTimer();
  }

  _startTimer() {
    this._overrideTimer = this.scene.time.addEvent({
      delay: OVERRIDE_INTERVAL,
      callback: this._tryOverride,
      callbackScope: this,
      loop: true,
    });
  }

  _maxAllies() {
    if (this.level >= 3) return 3;
    if (this.level >= 2) return 2;
    return 1;
  }

  _overrideDuration() {
    return this.level >= 2 ? 20000 : 15000;
  }

  _tryOverride() {
    if (!this.active) return;
    // Prune dead allies
    this._pruneDeadAllies();

    if (this._allies.length >= this._maxAllies()) return;

    // Find highest-HP non-ally enemy
    const allySet = new Set(this._allies.map(a => a.enemy));
    const enemies = this.scene.enemies ? this.scene.enemies.getChildren().filter(e => {
      return e.active && !allySet.has(e) && !e.getData('overrideAlly');
    }) : [];

    if (enemies.length === 0) return;

    let strongest = null;
    let maxHP = -1;
    for (const e of enemies) {
      const hp = e.getData('hp') || 0;
      if (hp > maxHP) {
        maxHP = hp;
        strongest = e;
      }
    }

    if (!strongest) return;
    this._recruitAlly(strongest);
  }

  _recruitAlly(enemy) {
    if (!enemy?.active) return;
    if (this._allies.length >= this._maxAllies()) return;

    // Tag as override ally
    enemy.setData('overrideAlly', true);
    enemy.setData('originalTint', enemy.tintTopLeft || null);
    enemy.setTint(OVERRIDE_COLOR);
    enemy.setScale(enemy.scaleX * OVERRIDE_SCALE, enemy.scaleY * OVERRIDE_SCALE);

    // Override to fire at other enemies instead of player
    const duration = this._overrideDuration();
    const auraGfx = this.level >= 3 ? this.scene.add.graphics().setDepth(15) : null;

    const fireTimer = this.scene.time.addEvent({
      delay: FIRE_RATE,
      callback: () => {
        if (!enemy.active) return;
        this._allyFire(enemy);
      },
      loop: true,
    });

    const allyEntry = { enemy, fireTimer, overrideStart: this.scene.time.now, duration, auraGfx };
    this._allies.push(allyEntry);

    // Schedule self-destruct
    this.scene.time.delayedCall(duration, () => {
      // Check if this ally is still in list
      const idx = this._allies.indexOf(allyEntry);
      if (idx >= 0) {
        // Check if this is the last remaining and we should do simultaneous
        const simultaneousEnd = this._allies.every(a => {
          const remaining = (a.overrideStart + a.duration) - this.scene.time.now;
          return Math.abs(remaining) < 500;
        });
        if (simultaneousEnd || this._allies.length <= 1) {
          this._disbandAll(true);
        } else {
          this._disbandAlly(allyEntry, true);
        }
      }
    });
  }

  _allyFire(ally) {
    if (!ally?.active) return;

    // Find nearest enemy (non-ally)
    const allySet = new Set(this._allies.map(a => a.enemy));
    const enemies = this.scene.enemies ? this.scene.enemies.getChildren().filter(e =>
      e.active && !allySet.has(e) && e !== ally
    ) : [];

    if (enemies.length === 0) return;

    // Nearest to ally
    let nearest = null;
    let minDist = Infinity;
    for (const e of enemies) {
      const d = Math.hypot(e.x - ally.x, e.y - ally.y);
      if (d < minDist) {
        minDist = d;
        nearest = e;
      }
    }
    if (!nearest) return;

    const dx = nearest.x - ally.x;
    const dy = nearest.y - ally.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;

    // Fire a blue bullet via scene graphics (no weapon pool dependency)
    const gfx = this.scene.add.graphics().setDepth(17);
    gfx.fillStyle(OVERRIDE_COLOR, 0.9);
    gfx.fillCircle(ally.x, ally.y, 5);

    const vx = (dx / len) * ALLY_BULLET_SPEED;
    const vy = (dy / len) * ALLY_BULLET_SPEED;

    // Animate bullet movement
    this.scene.tweens.add({
      targets: { x: ally.x, y: ally.y },
      x: nearest.x,
      y: nearest.y,
      duration: Math.min((len / ALLY_BULLET_SPEED) * 1000, 2000),
      ease: 'Linear',
      onUpdate: (tween, target) => {
        if (!gfx.scene) return;
        gfx.clear();
        gfx.fillStyle(OVERRIDE_COLOR, 0.85);
        gfx.fillCircle(target.x, target.y, 5);
      },
      onComplete: () => {
        if (gfx.scene) gfx.destroy();
        // Check if target still alive and deal damage
        if (nearest?.active) {
          const allyDmg = 15; // flat ally damage
          let hp = nearest.getData('hp') - allyDmg;
          nearest.setData('hp', hp);
          if (hp <= 0) {
            // Chain recruit if possible
            const chainAlly = nearest;
            const wasKilled = chainAlly;
            killEnemy(this.scene, nearest);
            // Emit event so we can chain recruit (happens AFTER killEnemy)
            this.scene.events.emit('overrideAllyKilled', wasKilled, ally);
          }
        }
      },
    });
  }

  _onAllyKilled(killedEnemy, byAlly) {
    if (!this.active) return;
    if (this._allies.length >= this._maxAllies()) return;

    // Chain recruit: find a nearby enemy to override
    const chainRange = this.level >= 2 ? 225 : 150;
    const allySet = new Set(this._allies.map(a => a.enemy));
    const candidates = this.scene.enemies ? this.scene.enemies.getChildren().filter(e => {
      if (!e.active || allySet.has(e) || e.getData('overrideAlly')) return false;
      const dist = Math.hypot(e.x - killedEnemy.x, e.y - killedEnemy.y);
      return dist <= chainRange;
    }) : [];

    if (candidates.length > 0) {
      // Pick the strongest candidate
      candidates.sort((a, b) => (b.getData('hp') || 0) - (a.getData('hp') || 0));
      this._recruitAlly(candidates[0]);
    }
  }

  _disbandAll(withExplosion) {
    const allies = [...this._allies];
    this._allies = [];

    for (const allyEntry of allies) {
      if (allyEntry.fireTimer) { allyEntry.fireTimer.remove(false); }
      if (allyEntry.auraGfx) allyEntry.auraGfx.destroy();

      if (allyEntry.enemy?.active) {
        if (withExplosion) {
          this._explodeAlly(allyEntry.enemy);
        } else {
          this._restoreEnemy(allyEntry.enemy);
        }
      }
    }

    if (withExplosion && allies.length > 0) {
      // Show "RALLY BROKEN" floating text at center of allies
      const cx = allies.reduce((s, a) => s + (a.enemy.x || 0), 0) / allies.length;
      const cy = allies.reduce((s, a) => s + (a.enemy.y || 0), 0) / allies.length;
      if (this.scene.floatingText?.show) {
        this.scene.floatingText.show(cx, cy, 'RALLY BROKEN', { color: '#0055FF', size: 28, duration: 1500 });
      } else if (this.scene.floatingTextManager?.showText) {
        this.scene.floatingTextManager.showText(cx, cy, 'RALLY BROKEN', 0x0055FF, 28, 1500);
      }
    }
  }

  _disbandAlly(allyEntry, withExplosion) {
    const idx = this._allies.indexOf(allyEntry);
    if (idx >= 0) this._allies.splice(idx, 1);
    if (allyEntry.fireTimer) { allyEntry.fireTimer.remove(false); }
    if (allyEntry.auraGfx) allyEntry.auraGfx.destroy();
    if (allyEntry.enemy?.active) {
      if (withExplosion) {
        this._explodeAlly(allyEntry.enemy);
      } else {
        this._restoreEnemy(allyEntry.enemy);
      }
    }
  }

  _explodeAlly(enemy) {
    if (!enemy?.active) return;
    const aoeRadius = this.level >= 3 ? 200 : 150;
    const x = enemy.x;
    const y = enemy.y;

    // Kill the ally itself
    killEnemy(this.scene, enemy);

    // Deal AoE to nearby enemies
    const allEnemies = this.scene.enemies ? this.scene.enemies.getChildren() : [];
    for (const e of allEnemies) {
      if (!e.active || e.getData('overrideAlly')) continue;
      const dist = Math.hypot(e.x - x, e.y - y);
      if (dist <= aoeRadius) {
        let hp = e.getData('hp') - 60;
        e.setData('hp', hp);
        if (hp <= 0) killEnemy(this.scene, e);
      }
    }

    // Visual: expanding ring
    const ring = this.scene.add.graphics().setDepth(18);
    ring.lineStyle(3, OVERRIDE_COLOR, 0.8);
    ring.strokeCircle(x, y, 10);
    this.scene.tweens.add({
      targets: { r: 10, alpha: 0.8 },
      r: aoeRadius,
      alpha: 0,
      duration: 400,
      ease: 'Quad.easeOut',
      onUpdate: (tween, target) => {
        if (!ring.scene) return;
        ring.clear();
        ring.lineStyle(3, OVERRIDE_COLOR, target.alpha);
        ring.strokeCircle(x, y, target.r);
      },
      onComplete: () => { if (ring.scene) ring.destroy(); },
    });
  }

  _restoreEnemy(enemy) {
    if (!enemy?.active) return;
    enemy.setData('overrideAlly', false);
    enemy.clearTint();
    enemy.setScale(enemy.scaleX / OVERRIDE_SCALE, enemy.scaleY / OVERRIDE_SCALE);
  }

  _pruneDeadAllies() {
    this._allies = this._allies.filter(a => {
      if (!a.enemy?.active) {
        if (a.fireTimer) a.fireTimer.remove(false);
        if (a.auraGfx) a.auraGfx.destroy();
        return false;
      }
      return true;
    });
  }

  onUpdate(delta) {
    this._pruneDeadAllies();

    if (this._aoeGraphics) {
      this._aoeGraphics.clear();
    }

    // L3: Rally aura — slow enemies within 150px of each ally
    if (this.level >= 3) {
      const allEnemies = this.scene.enemies ? this.scene.enemies.getChildren() : [];
      const allySet = new Set(this._allies.map(a => a.enemy));

      for (const allyEntry of this._allies) {
        if (!allyEntry.enemy?.active) continue;
        const ax = allyEntry.enemy.x;
        const ay = allyEntry.enemy.y;

        // Draw aura ring
        if (this._aoeGraphics) {
          this._aoeGraphics.lineStyle(1, OVERRIDE_COLOR, 0.25);
          this._aoeGraphics.strokeCircle(ax, ay, AURA_RADIUS);
        }

        // Slow enemies within aura
        for (const e of allEnemies) {
          if (!e.active || allySet.has(e)) continue;
          const dist = Math.hypot(e.x - ax, e.y - ay);
          if (dist <= AURA_RADIUS) {
            // Apply slow via velocity damping (gentle per-frame)
            if (e.body) {
              e.body.velocity.x *= AURA_SLOW;
              e.body.velocity.y *= AURA_SLOW;
            }
          }
        }
      }
    }
  }
}
