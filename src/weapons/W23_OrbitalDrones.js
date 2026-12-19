/**
 * W23 OrbitalDrones — King Bible / Shield Satellite style
 *
 * Orbs orbit the player and deal contact damage to enemies they pass through.
 * No projectiles — pure spinning protection ring.
 *
 * Levels:
 *   L1: 2 orbs, orbitRadius 130, speed 2.0 rad/s, 15 dmg on contact (0.3s tick)
 *   L2: 3 orbs, orbitRadius 150, speed 2.5 rad/s, 22 dmg
 *   L3: 4 orbs, orbitRadius 170, speed 3.0 rad/s, 30 dmg
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { flashEnemy } from '../utils/CombatUtils.js';

export class W23_OrbitalDrones extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._orbs       = [];
    this._orbitAngle = 0;
    this._hitTimers  = new Map(); // enemy -> last hit timestamp
    this._trailGfx   = null; // L4 damage trail graphics
    this._trailPoints = []; // recent orb positions for trail
    this._orbTimers = new Map();
  }

  getBaseInterval() {
    return 99999; // update() drives behavior
  }

  onCreate() {
    this._buildOrbs();
  }

  onLevelChanged(level) {
    this._buildOrbs();
  }

  _buildOrbs() {
    this._destroyOrbs();
    const count = this.getEffectiveMechanics().count;
    const hasSheet = this.scene.textures.exists('w23_orbital_drone');
    for (let i = 0; i < count; i++) {
      if (hasSheet) {
        const spr = this.scene.add.sprite(0, 0, 'w23_orbital_drone', 0)
          .setDepth(20).setScale(0.25).setBlendMode(Phaser.BlendModes.ADD);
        // Animate: cycle 36 frames, stagger start per orb
        let mf = Math.floor((i / count) * 36);
        const animationTimer = this._trackTimer(this.scene.time.addEvent({
          delay: 55, loop: true,
          callback: () => {
            if (!spr.active) { animationTimer.remove(false); return; }
            mf = (mf + 1) % 36;
            spr.setFrame(mf);
          },
        }));
        this._orbTimers.set(spr, animationTimer);
        this._orbs.push(this._trackObject(spr));
      } else {
        const gfx = this.scene.add.graphics().setDepth(20);
        this._drawOrbFallback(gfx);
        this._orbs.push(this._trackObject(gfx));
      }
    }
  }

  _drawOrbFallback(gfx) {
    gfx.fillStyle(0xffaa22, 0.75);
    gfx.fillCircle(0, 0, 8);
    gfx.fillStyle(0xffdd66, 0.9);
    gfx.fillCircle(0, 0, 4);
  }

  update(time, delta) {
    if (!this.active) return;

    const player = this.scene.player;
    if (!player?.active) {
      this._hideOrbs();
      return;
    }

    const dt         = delta / 1000;
    // Fire Rate stat increases orbit speed (same multiplier as weapon cooldown reduction)
    const cdMult     = this.manager.getCooldownMultiplier();
    const mechanics = this.getEffectiveMechanics();
    const baseOrbitSpeed = mechanics.orbitSpeed;
    // Inverse: lower cooldown multiplier = faster orbits (e.g., 0.79 → 1.27x speed)
    const orbitSpeed = cdMult > 0 ? baseOrbitSpeed / cdMult : baseOrbitSpeed;
    const radius = mechanics.radius;
    const orbCount   = this._orbs.length;
    const baseDmg = mechanics.dmg;
    const dmg        = Math.round(baseDmg * this.getDamageMultiplier());

    this._orbitAngle += orbitSpeed * dt;

    // Position orbs and check contact damage
    for (let i = 0; i < orbCount; i++) {
      const orb = this._orbs[i];
      if (!orb?.scene) continue;

      const angle = this._orbitAngle + (i / orbCount) * Math.PI * 2;
      const ox = player.x + Math.cos(angle) * radius;
      const oy = player.y + Math.sin(angle) * radius;

      orb.setPosition(ox, oy);
      orb.setVisible(true);

      // Contact damage check against all active enemies
      this._checkContactDamage(ox, oy, dmg, time);

      // L4: spawn trail sprites behind each orb
      if (this.level >= 4 && this.scene.textures.exists('vfx_energy_trail')) {
        // Throttle: only spawn trail every 80ms per orb
        const trailKey = `_trailTime_${i}`;
        const lastTrail = this[trailKey] || 0;
        if (time - lastTrail >= 80) {
          this[trailKey] = time;
          const trail = this._trackObject(this.scene.add.sprite(ox, oy, 'vfx_energy_trail', 0)
            .setScale(0.12).setDepth(19).setAlpha(0.6).setBlendMode(Phaser.BlendModes.ADD));
          let tf = 0;
          const tt = this._trackTimer(this.scene.time.addEvent({
            delay: 45, loop: true,
            callback: () => {
              tf++;
              if (tf >= 9 || !trail.active) { tt.remove(); if (trail.scene) trail.destroy(); return; }
              trail.setFrame(tf);
              trail.setAlpha(0.6 * (1 - tf / 9));
              trail.setScale(0.12 * (1 - tf * 0.06));
            },
          }));
        }
      }
    }

    // Purge stale hit timers
    if (this._hitTimers.size > 50) {
      for (const [e, t] of this._hitTimers) {
        if (!e.active || time - t > 2000) this._hitTimers.delete(e);
      }
    }
  }

  _checkContactDamage(ox, oy, dmg, time) {
    const mechanics = this.getEffectiveMechanics();
    const hitRadius = mechanics.hitRadius;
    const damageTickMs = mechanics.intervalMs;
    const enemies = this.scene.enemies.getChildren();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;

      const dx = e.x - ox;
      const dy = e.y - oy;
      if (dx * dx + dy * dy > hitRadius * hitRadius) continue;

      // Rate-limit damage per enemy
      const lastHit = this._hitTimers.get(e) || 0;
      if (time - lastHit < damageTickMs) continue;
      this._hitTimers.set(e, time);

      // Deal damage
      const shield = e.getData('shield') || 0;
      if (shield > 0) {
        const attackId = this.beginAttack();
        this.resolveDamage(e, {
          weaponId: this.id, source: 'contact-shield', attackId,
          finalDamage: dmg, shieldDamage: 1, allowLifeSteal: false,
        });
        flashEnemy(this.scene, e, 0x44ffff, 80);
        continue;
      }

      const attackId = this.beginAttack();
      const result = this.resolveDamage(e, {
        weaponId: this.id, source: 'contact', attackId,
        hitId: `${attackId}:contact`, baseDamage: dmg, critEligible: true,
        ignoreShield: true,
      });
      flashEnemy(this.scene, e, 0xffaa00, 60);

      if (result.killed) {
        if (this.scene.floatingText) {
          const isElite = e.getData('isElite');
          this.scene.floatingText.spawn(e.x, e.y, result.appliedDamage, isElite ? 'elite' : 'kill');
        }
      } else if (this.scene.floatingText) {
        this.scene.floatingText.spawnHit(e.x, e.y - 20, result.appliedDamage);
      }
    }

    // Boss contact check — AAX boss
    const aaxBoss = this.scene.boss?.aaxBoss;
    if (aaxBoss?.sprite?.active) {
      const bdx = aaxBoss.sprite.x - ox;
      const bdy = aaxBoss.sprite.y - oy;
      if (bdx * bdx + bdy * bdy <= hitRadius * hitRadius * 4) {
        const lastBossHit = this._hitTimers.get(aaxBoss) || 0;
        if (time - lastBossHit >= damageTickMs) {
          this._hitTimers.set(aaxBoss, time);
          const attackId = this.beginAttack();
          this.resolveDamage(aaxBoss.sprite, {
            weaponId: this.id, source: 'contact', attackId,
            hitId: `${attackId}:aax`, baseDamage: dmg, critEligible: true,
          });
        }
      }
    }
    // Boss contact check — Area boss (boss_01/02/03)
    const areaBoss = this.scene.boss?._activeAreaBoss;
    if (areaBoss?.sprite?.active && !areaBoss._isDead && areaBoss.sprite.body?.enable) {
      const hitsBoss = typeof areaBoss.isWithinHurtRadius === 'function'
        ? areaBoss.isWithinHurtRadius(ox, oy, hitRadius * 2)
        : ((areaBoss.sprite.x - ox) ** 2 + (areaBoss.sprite.y - oy) ** 2 <= hitRadius * hitRadius * 4);
      if (hitsBoss) {
        const lastBossHit = this._hitTimers.get(areaBoss) || 0;
        if (time - lastBossHit >= damageTickMs) {
          this._hitTimers.set(areaBoss, time);
          const attackId = this.beginAttack();
          this.resolveDamage(areaBoss.sprite, {
            weaponId: this.id, source: 'contact', attackId,
            hitId: `${attackId}:area-boss`, baseDamage: dmg, critEligible: true,
          });
        }
      }
    }
  }

  _hideOrbs() {
    for (const orb of this._orbs) {
      if (orb?.scene) orb.setVisible(false);
    }
  }

  _destroyOrbs() {
    for (const orb of this._orbs) {
      this._orbTimers.get(orb)?.remove?.(false);
      this._orbTimers.delete(orb);
      if (orb?.scene) orb.destroy();
    }
    this._orbs = [];
    this._hitTimers.clear();
  }

  onDestroy() {
    this._destroyOrbs();
    this._disposeOwnedResources();
  }
}
