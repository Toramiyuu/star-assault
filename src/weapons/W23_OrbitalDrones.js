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
import { killEnemy } from '../utils/CombatUtils.js';

const ORB_COUNTS     = [2, 3, 4, 5];
const ORBIT_RADII    = [130, 150, 170, 190];
const ORBIT_SPEEDS   = [2.0, 2.5, 3.0, 3.5]; // rad/s
const CONTACT_DMGS   = [15, 22, 30, 40];
const HIT_RADIUS     = 32; // distance from orb center to register a hit
const DAMAGE_TICK_MS = 300; // min time between hits on the same enemy

export class W23_OrbitalDrones extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._orbs       = [];
    this._orbitAngle = 0;
    this._hitTimers  = new Map(); // enemy -> last hit timestamp
    this._trailGfx   = null; // L4 damage trail graphics
    this._trailPoints = []; // recent orb positions for trail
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
    const count = ORB_COUNTS[this.level - 1] ?? 2;
    const hasSheet = this.scene.textures.exists('w23_orbital_drone');
    for (let i = 0; i < count; i++) {
      if (hasSheet) {
        const spr = this.scene.add.sprite(0, 0, 'w23_orbital_drone', 0)
          .setDepth(20).setScale(0.25).setBlendMode(Phaser.BlendModes.ADD);
        // Animate: cycle 36 frames, stagger start per orb
        let mf = Math.floor((i / count) * 36);
        this.scene.time.addEvent({
          delay: 55, loop: true,
          callback: () => {
            if (!spr.active) return;
            mf = (mf + 1) % 36;
            spr.setFrame(mf);
          },
        });
        this._orbs.push(spr);
      } else {
        const gfx = this.scene.add.graphics().setDepth(20);
        this._drawOrbFallback(gfx);
        this._orbs.push(gfx);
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
    const orbitSpeed = ORBIT_SPEEDS[this.level - 1] ?? 2.0;
    const radius     = ORBIT_RADII[this.level - 1] ?? 90;
    const orbCount   = this._orbs.length;
    const dmg        = CONTACT_DMGS[this.level - 1] ?? 15;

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
          const trail = this.scene.add.sprite(ox, oy, 'vfx_energy_trail', 0)
            .setScale(0.12).setDepth(19).setAlpha(0.6).setBlendMode(Phaser.BlendModes.ADD);
          let tf = 0;
          const tt = this.scene.time.addEvent({
            delay: 45, loop: true,
            callback: () => {
              tf++;
              if (tf >= 9 || !trail.active) { tt.remove(); if (trail.scene) trail.destroy(); return; }
              trail.setFrame(tf);
              trail.setAlpha(0.6 * (1 - tf / 9));
              trail.setScale(0.12 * (1 - tf * 0.06));
            },
          });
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
    const enemies = this.scene.enemies.getChildren();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;

      const dx = e.x - ox;
      const dy = e.y - oy;
      if (dx * dx + dy * dy > HIT_RADIUS * HIT_RADIUS) continue;

      // Rate-limit damage per enemy
      const lastHit = this._hitTimers.get(e) || 0;
      if (time - lastHit < DAMAGE_TICK_MS) continue;
      this._hitTimers.set(e, time);

      // Deal damage
      const shield = e.getData('shield') || 0;
      if (shield > 0) {
        e.setData('shield', shield - 1);
        flashEnemy(this.scene, e, 0x44ffff, 80);
        continue;
      }

      let hp = e.getData('hp') - dmg;
      e.setData('hp', hp);
      flashEnemy(this.scene, e, 0xffaa00, 60);

      if (hp <= 0) {
        killEnemy(this.scene, e);
      }
    }

    // Boss contact check
    const boss = this.scene.boss?.aaxBoss;
    if (boss?.sprite?.active) {
      const bdx = boss.sprite.x - ox;
      const bdy = boss.sprite.y - oy;
      if (bdx * bdx + bdy * bdy <= HIT_RADIUS * HIT_RADIUS * 4) {
        const lastBossHit = this._hitTimers.get(boss) || 0;
        if (time - lastBossHit >= DAMAGE_TICK_MS) {
          this._hitTimers.set(boss, time);
          boss.hp -= dmg;
          if (boss.hp <= 0) boss.defeat();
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
      if (orb?.scene) orb.destroy();
    }
    this._orbs = [];
    this._hitTimers.clear();
  }

  onDestroy() {
    this._destroyOrbs();
  }
}
