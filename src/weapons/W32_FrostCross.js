/**
 * W32 FrostCross — Persistent Frost Aura (Garlic-style passive CC)
 *
 * Permanent icy zone around the player. Enemies inside are slowed
 * and take tick damage. Gets bigger and stronger with levels.
 *
 * Levels:
 *   L1: 160px radius, 6 dmg/0.5s, 30% slow
 *   L2: 200px radius, 10 dmg/0.5s, 50% slow
 *   L3: 240px radius, 15 dmg/0.5s, freeze on 3 stacks
 *   L4: 300px radius, 22 dmg/0.5s, instant freeze + shatter chain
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

export class W32_FrostCross extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._auraSprite = null;
    this._lastTick = 0;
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
        const bdx = areaBoss.sprite.x - player.x;
        const bdy = areaBoss.sprite.y - player.y;
        if (bdx * bdx + bdy * bdy <= radiusSq) {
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

  onDestroy() {
    if (this._auraSprite?.scene) this._auraSprite.destroy();
    if (this._animTimer) this._animTimer.remove();
  }
}
