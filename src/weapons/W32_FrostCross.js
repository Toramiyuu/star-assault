/**
 * W32 FrostCross — Persistent Frost Aura + Ranged Frost Bolt
 *
 * Permanent icy zone around the player (garlic-style CC) PLUS a periodic
 * homing frost bolt that fires at the nearest target — so the weapon
 * remains viable against out-of-range bosses (e.g., FiGGY orbits at 600-800px
 * which is well outside the aura's 160-300px radius).
 *
 * Levels:
 *   L1: 160px aura, 5 dmg/0.5s, 30% slow, bolt every 1500ms (8 dmg)
 *   L2: 200px aura, 8 dmg/0.5s, 50% slow, bolt every 1200ms (14 dmg)
 *   L3: 240px aura, 14 dmg/0.5s, freeze on 3 stacks, bolt every 1000ms (22 dmg)
 *   L4: 300px aura, 22 dmg/0.5s, instant freeze + shatter, bolt every 800ms (32 dmg)
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { flashEnemy, killEnemy } from '../utils/CombatUtils.js';

const RADII         = [160, 200, 240, 300];
const DAMAGES       = [5, 8, 14, 22];
const SLOWS         = [0.30, 0.50, 0.50, 0.80];
const SLOW_DUR      = [1500, 2000, 2000, 2500];
const TICK_MS       = 500;
const FREEZE_STACKS = 3;
const FREEZE_DUR    = 2000;

// Ranged frost bolt — ensures boss viability when the boss stays outside the aura.
const BOLT_INTERVAL_MS = [1500, 1200, 1000, 800];
const BOLT_DAMAGE      = [8, 14, 22, 32];
const BOLT_SPEED       = 520;

export class W32_FrostCross extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._auraSprite = null;
    this._lastTick = 0;
    this._lastBolt = 0;
  }

  getBaseInterval() {
    return 99999; // update() drives behavior
  }

  onCreate() {
    this._buildAura();
  }

  onLevelChanged() {
    this._buildAura();
  }

  _buildAura() {
    if (this._auraSprite?.scene) this._auraSprite.destroy();

    const radius = RADII[this.level - 1] ?? 160;
    const hasSheet = this.scene.textures.exists('w32_frost_cross');

    if (hasSheet) {
      const scale = (radius * 2) / 256;
      this._auraSprite = this.scene.add.sprite(0, 0, 'w32_frost_cross', 0)
        .setDepth(3).setScale(scale).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35);
      let mf = 0;
      this._animTimer = this.scene.time.addEvent({
        delay: 55, loop: true,
        callback: () => {
          if (!this._auraSprite?.active) return;
          mf = (mf + 1) % 36;
          this._auraSprite.setFrame(mf);
        },
      });
    } else {
      // Fallback: Graphics ring
      this._auraSprite = this.scene.add.graphics().setDepth(3);
    }
  }

  update(time, delta) {
    if (!this.active) return;
    const player = this.scene.player;
    if (!player?.active) {
      if (this._auraSprite?.scene) this._auraSprite.setVisible(false);
      return;
    }

    // ── Ranged Frost Bolt — fires periodically at nearest target ────────────
    // Ensures boss viability; orbiting bosses stay outside aura radius.
    const boltInterval = BOLT_INTERVAL_MS[this.level - 1] ?? 1500;
    if (time - this._lastBolt >= boltInterval) {
      this._lastBolt = time;
      this._fireFrostBolt(player);
    }

    const radius = RADII[this.level - 1] ?? 160;

    // Follow player
    if (this._auraSprite?.scene) {
      this._auraSprite.setVisible(true);
      if (this._auraSprite.type === 'Graphics') {
        this._auraSprite.clear();
        this._auraSprite.lineStyle(2, 0x88ddff, 0.25);
        this._auraSprite.strokeCircle(player.x, player.y, radius);
        this._auraSprite.lineStyle(1, 0xccffff, 0.12);
        this._auraSprite.strokeCircle(player.x, player.y, radius * 0.7);
      } else {
        this._auraSprite.setPosition(player.x, player.y);
      }
    }

    // Tick damage
    if (time - this._lastTick < TICK_MS) return;
    this._lastTick = time;

    const dmg   = Math.round((DAMAGES[this.level - 1] ?? 6) * this.getDamageMultiplier());
    const slow  = SLOWS[this.level - 1] ?? 0.30;
    const dur   = SLOW_DUR[this.level - 1] ?? 1500;
    const canFreeze     = this.level >= 3;
    const instantFreeze = this.level >= 4;
    const radiusSq = radius * radius;

    const enemies = this.scene.enemies.getChildren();
    let hitAny = false;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      if (dx * dx + dy * dy > radiusSq) continue;

      hitAny = true;

      // Shield absorb
      const shield = e.getData('shield') || 0;
      if (shield > 0) {
        e.setData('shield', shield - 1);
        flashEnemy(this.scene, e, 0x44ffff, 80);
        continue;
      }

      let hp = e.getData('hp') - dmg;
      e.setData('hp', hp);
      flashEnemy(this.scene, e, 0x88ddff, 60);

      if (hp <= 0) {
        if (this.scene.floatingText) {
          const isElite = e.getData('isElite');
          this.scene.floatingText.spawn(e.x, e.y, dmg, isElite ? 'elite' : 'kill');
        }
        if (instantFreeze && e.getData('_frozen')) {
          const shatterEnemies = this.scene.enemies.getChildren();
          for (const se of shatterEnemies) {
            if (!se.active || se === e || se.getData('_frozen')) continue;
            const sdx = se.x - e.x;
            const sdy = se.y - e.y;
            if (sdx * sdx + sdy * sdy <= 100 * 100) this._freezeEnemy(se);
          }
        }
        killEnemy(this.scene, e);
        continue;
      } else if (this.scene.floatingText) {
        this.scene.floatingText.spawnHit(e.x, e.y - 20, dmg);
      }

      if (instantFreeze && !e.getData('_frozen')) {
        this._freezeEnemy(e);
        continue;
      }
      if (canFreeze && !instantFreeze && !e.getData('_frozen')) {
        const stacks = (e.getData('_frostStacks') || 0) + 1;
        e.setData('_frostStacks', stacks);
        if (stacks >= FREEZE_STACKS) {
          this._freezeEnemy(e);
          e.setData('_frostStacks', 0);
          continue;
        }
      }

      if (!e.getData('_frozen')) this._slowEnemy(e, slow, dur);
    }

    // Play SFX occasionally when hitting enemies
    if (hitAny) this.scene.audio?.playWeaponFrostCross?.();

    // Boss damage — route through takeDamage to respect HP floors
    const bossManager = this.scene.boss;
    if (bossManager) {
      // AAX Boss
      const aax = bossManager.aaxBoss;
      if (aax?.sprite?.active) {
        const bdx = aax.sprite.x - player.x;
        const bdy = aax.sprite.y - player.y;
        if (bdx * bdx + bdy * bdy <= radiusSq) {
          aax.takeDamage?.(dmg) ?? (aax.hp -= dmg);
          if (aax.hp <= 0) aax.defeat();
        }
      }
      // Area Boss (boss_01/02/03) — only damage if body is enabled (not during entry)
      const areaBoss = bossManager._activeAreaBoss;
      if (areaBoss?.sprite?.active && !areaBoss._isDead && areaBoss.sprite.body?.enable) {
        const hitsBoss = typeof areaBoss.isWithinHurtRadius === 'function'
          ? areaBoss.isWithinHurtRadius(player.x, player.y, radius)
          : (((areaBoss.sprite.x - player.x) ** 2 + (areaBoss.sprite.y - player.y) ** 2) <= radiusSq);
        if (hitsBoss) {
          areaBoss.takeDamage(dmg);
        }
      }
    }
  }

  _slowEnemy(e, amount, dur) {
    const prevSlow = e.getData('slowFactor') ?? 1.0;
    const newSlow = Math.max(prevSlow * (1 - amount), 0.2);
    e.setData('slowFactor', newSlow);
    e.setTint(0x88ddff);
    e.setData('ccTint', 0x88ddff);

    const oldTimer = e.getData('_slowTimer');
    if (oldTimer) oldTimer.remove(false);

    const timer = this.scene.time.delayedCall(dur, () => {
      if (e?.active) {
        e.setData('slowFactor', 1.0);
        e.setData('ccTint', null);
        if (!e.getData('_frozen')) {
          if (e.getData('isElite')) e.setTint(0xffd700);
          else {
            const bt = e.getData('baseTint');
            bt ? e.setTint(bt) : e.clearTint();
          }
        }
      }
    });
    e.setData('_slowTimer', timer);
  }

  _freezeEnemy(e) {
    e.setData('_frozen', true);
    e.setTint(0x88ddff);
    e.setData('ccTint', 0x88ddff);
    
    // Shatter Damage: ensure starter viability (10 dmg at L1)
    const shatterDmg = 10 + (this.level * 5);
    let hp = (e.getData('hp') || 0) - shatterDmg;
    e.setData('hp', hp);
    if (this.scene.floatingText) {
      this.scene.floatingText.spawnHit(e.x, e.y - 20, shatterDmg);
    }

    if (hp <= 0) {
      if (this.scene.floatingText) {
        const isElite = e.getData('isElite');
        this.scene.floatingText.spawn(e.x, e.y, shatterDmg, isElite ? 'elite' : 'kill');
      }
      killEnemy(this.scene, e);
      return;
    }

    if (e.body) {
      e.setData('_frozenVx', e.body.velocity.x);
      e.setData('_frozenVy', e.body.velocity.y);
      e.body.setVelocity(0, 0);
    }
    this.scene.showFloatingText(e.x, e.y - 40, 'FROZEN', '#88ddff');

    this.scene.time.delayedCall(FREEZE_DUR, () => {
      if (e?.active) {
        e.setData('_frozen', false);
        e.setData('ccTint', null);
        if (e.getData('isElite')) e.setTint(0xffd700);
        else {
          const bt = e.getData('baseTint');
          bt ? e.setTint(bt) : e.clearTint();
        }
      }
    });
  }

  // Fire a single frost bolt at the nearest enemy or active boss.
  // Spawns through the scene's playerBullets group so existing boss collision
  // wiring (BossManager._wireBossCollision) routes damage automatically.
  _fireFrostBolt(player) {
    const scene = this.scene;
    const target = this._pickBoltTarget(player);
    if (!target) return;

    const tx = target.x;
    const ty = target.y;
    const angle = Math.atan2(ty - player.y, tx - player.x);

    // Use the scene's playerBullets group so boss-hit wiring picks it up.
    const group = scene.playerBullets;
    if (!group?.get) return;
    const hasFrostTex = scene.textures.exists('frost_bolt');
    const bullet = hasFrostTex
      ? group.get(player.x, player.y, 'frost_bolt')
      : group.get(player.x, player.y, 'bullet'); // fallback
    if (!bullet) return;
    bullet.setActive(true).setVisible(true);
    bullet.setTint(0x88ddff);
    bullet.setScale(0.6);
    if (bullet.body) {
      bullet.body.enable = true;
      bullet.body.setVelocity(Math.cos(angle) * BOLT_SPEED, Math.sin(angle) * BOLT_SPEED);
    }
    const dmg = Math.round((BOLT_DAMAGE[this.level - 1] ?? 8) * this.getDamageMultiplier());
    bullet.setData('damage', dmg);
    bullet.setData('pierce', 0); // boss rule consumes anyway; horde single-target by design
    bullet.setData('pierceCount', 0);
    bullet.setData('_hitBoss', false);
    bullet.setData('_frostBolt', true); // tag for collision to apply slow/freeze
    bullet.setRotation(angle);

    // Lifetime — self-destroy after 2s if no hit
    scene.time.delayedCall(2000, () => {
      if (bullet?.active) {
        bullet.setActive(false).setVisible(false);
        if (bullet.body) bullet.body.enable = false;
      }
    });

    scene.audio?.playWeaponFrostCross?.();
  }

  // Prefer active boss (FiGGY/AreaBoss/VoidWalker/AAX) so boss fights remain
  // the priority; fall back to nearest enemy.
  _pickBoltTarget(player) {
    const scene = this.scene;
    const bossManager = scene.boss;
    // Prefer AAX or modern AreaBoss if alive
    if (bossManager?.aaxBoss?.sprite?.active && bossManager.aaxBoss.hp > 0) {
      return bossManager.aaxBoss.sprite;
    }
    const areaBoss = bossManager?._activeAreaBoss;
    if (areaBoss?.sprite?.active && !areaBoss._isDead) {
      return areaBoss.sprite;
    }
    // Nearest enemy otherwise
    const enemies = scene.enemies?.getChildren?.() || [];
    let best = null;
    let bestDistSq = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const d = dx * dx + dy * dy;
      if (d < bestDistSq) { bestDistSq = d; best = e; }
    }
    return best;
  }

  onDestroy() {
    if (this._auraSprite?.scene) this._auraSprite.destroy();
    if (this._animTimer) this._animTimer.remove();
  }
}
