/**
 * Appetite.js - K03 Kill Weapon
 *
 * Spawns a slow-moving orb that wanders the play field. Enemy bullets that
 * enter the absorption radius are destroyed and grow the orb. The orb deals
 * contact damage to enemies scaling with current radius.
 *
 * Level 1: Orb radius 20px, wander speed 60px/s, absorption radius 30px,
 *           contact damage 10 × (radius/20), 500ms cooldown per enemy.
 * Level 2: Orb speed 40px/s (easier to position), absorption radius 50px,
 *           10+ absorptions = emit 3 mini-orbs that orbit 3s.
 * Level 3: CRITICAL MASS — 15+ absorptions = radius triples for 5s,
 *           spawns 3 persistent mini-orbs, shockwave ring.
 *
 * Uses Phaser Graphics (no physics for orb itself).
 * Enemy bullets are checked via distance scan each frame (no physics overlap).
 */
import { KillWeaponBase } from './KillWeaponBase.js';
import { GAME } from '../config/constants.js';
import { killEnemy } from '../utils/CombatUtils.js';

const BASE_RADIUS = 20;
const MAX_RADIUS = 60;
const WANDER_SPEED_L1 = 60;
const WANDER_SPEED_L2 = 40;
const ABSORPTION_RADIUS_L1 = 30;
const ABSORPTION_RADIUS_L2 = 50;
const CONTACT_DAMAGE_BASE = 10;
const CONTACT_COOLDOWN = 500;       // ms between hits on same enemy
const CRITICAL_MASS_ABSORPTIONS = 15;
const CRITICAL_MASS_DURATION = 5000;  // ms
const MINI_ORB_DURATION = 3000;
const MINI_ORB_RADIUS = 10;
const MINI_ORB_COUNT = 3;
const L2_MINI_ORB_THRESHOLD = 10;

export class Appetite extends KillWeaponBase {
  constructor(scene) {
    super(scene);
    // Main orb state
    this._orb = null;           // { gfx, x, y, radius, vx, vy, absorbCount }
    this._miniOrbs = [];        // { gfx, x, y, angle, speed, life }
    this._enemyCooldowns = new Map(); // enemy -> lastHitTime
    this._criticalMassActive = false;
    this._criticalMassTimer = null;
    this._pulseT = 0;           // for pulsing alpha animation
  }

  onActivate() {
    this._spawnOrb();
  }

  onDeactivate() {
    this._destroyOrb();
    this._destroyMiniOrbs();
    if (this._criticalMassTimer) {
      this._criticalMassTimer.remove(false);
      this._criticalMassTimer = null;
    }
  }

  onLevelUp(n) {
    // Re-spawn orb to pick up new speed/absorption radius immediately
    if (this._orb) {
      const x = this._orb.x;
      const y = this._orb.y;
      const count = this._orb.absorbCount;
      this._destroyOrb();
      this._spawnOrb(x, y, count);
    }
  }

  onUpdate(delta) {
    const dt = delta / 1000;
    this._pulseT += dt * 2;

    this._updateOrb(dt);
    this._updateMiniOrbs(dt, delta);
    this._checkBulletAbsorption();
    this._checkEnemyContact(delta);
  }

  // ---- Private: Orb spawn / destroy ----

  _spawnOrb(startX, startY, absorbCount = 0) {
    const x = startX ?? GAME.WIDTH / 2 + (Math.random() - 0.5) * 300;
    const y = startY ?? GAME.HEIGHT / 2 + (Math.random() - 0.5) * 300;

    // Random wander direction
    const angle = Math.random() * Math.PI * 2;
    const speed = this.level >= 2 ? WANDER_SPEED_L2 : WANDER_SPEED_L1;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed;

    const gfx = this.scene.add.graphics();
    gfx.setDepth(17);

    const radius = Math.min(BASE_RADIUS + absorbCount * 2, MAX_RADIUS);

    this._orb = { gfx, x, y, radius, vx, vy, absorbCount };
    this._drawOrb();
  }

  _destroyOrb() {
    if (this._orb?.gfx?.scene) this._orb.gfx.destroy();
    this._orb = null;
  }

  _drawOrb() {
    if (!this._orb) return;
    const { gfx, x, y, radius } = this._orb;
    if (!gfx.scene) return;

    const alpha = 0.6 + 0.4 * ((Math.sin(this._pulseT) + 1) / 2);
    const isCritical = this._criticalMassActive;
    const drawRadius = isCritical ? radius * 3 : radius;

    gfx.clear();

    // Outer glow — deep purple (NEVER green, to avoid XP orb confusion)
    gfx.fillStyle(isCritical ? 0x00FF44 : 0x440088, alpha * 0.4);
    gfx.fillCircle(x, y, drawRadius + 10);

    // Main orb body
    gfx.fillStyle(isCritical ? 0x00FF88 : 0x8800CC, alpha);
    gfx.fillCircle(x, y, drawRadius);

    // Dark void center — black-hole aesthetic
    gfx.fillStyle(0x110011, 0.85);
    gfx.fillCircle(x, y, drawRadius * 0.38);

    // Bright inner ring
    gfx.fillStyle(isCritical ? 0xAAFFCC : 0xDD44FF, 1.0);
    gfx.fillCircle(x, y, drawRadius * 0.15);
  }

  // ---- Private: Orb movement ----

  _updateOrb(dt) {
    if (!this._orb) return;
    const orb = this._orb;

    // Move
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;

    // Bounce off screen edges
    if (orb.x < 60 || orb.x > GAME.WIDTH - 60) orb.vx = -orb.vx;
    if (orb.y < 100 || orb.y > GAME.HEIGHT - 100) orb.vy = -orb.vy;

    // Clamp position
    orb.x = Math.max(60, Math.min(GAME.WIDTH - 60, orb.x));
    orb.y = Math.max(100, Math.min(GAME.HEIGHT - 100, orb.y));

    // Occasional direction nudge (wandering behavior)
    if (Math.random() < 0.005) {  // ~0.5% chance per frame at 60fps
      const nudgeAngle = Math.atan2(orb.vy, orb.vx) + (Math.random() - 0.5) * 1.2;
      const speed = this.level >= 2 ? WANDER_SPEED_L2 : WANDER_SPEED_L1;
      orb.vx = Math.cos(nudgeAngle) * speed;
      orb.vy = Math.sin(nudgeAngle) * speed;
    }

    this._drawOrb();
  }

  // ---- Private: Bullet absorption ----

  _checkBulletAbsorption() {
    if (!this._orb) return;

    const orb = this._orb;
    const absorbRadius = this.level >= 2 ? ABSORPTION_RADIUS_L2 : ABSORPTION_RADIUS_L1;
    const effectiveAbsorbRadius = this._criticalMassActive ? absorbRadius * 1.5 : absorbRadius;

    // Check enemy bullets (enemyBullets group on the scene)
    const bulletGroups = [];
    if (this.scene.enemyBullets) bulletGroups.push(this.scene.enemyBullets);

    for (const group of bulletGroups) {
      const bullets = group.getChildren?.() || [];
      for (const b of bullets) {
        if (!b.active) continue;
        const dx = b.x - orb.x;
        const dy = b.y - orb.y;
        if (Math.sqrt(dx * dx + dy * dy) < effectiveAbsorbRadius) {
          // Absorb bullet
          b.setActive(false).setVisible(false);
          if (b.body) b.body.enable = false;

          // Grow orb (capped at MAX_RADIUS)
          orb.absorbCount++;
          orb.radius = Math.min(BASE_RADIUS + orb.absorbCount * 2, MAX_RADIUS);

          // Absorption particle effect
          this._showAbsorptionFx(b.x, b.y);

          // L2: 10+ absorptions = spawn mini-orbs
          if (this.level >= 2 && orb.absorbCount === L2_MINI_ORB_THRESHOLD) {
            this._spawnMiniOrbs(orb.x, orb.y, false);
          }

          // L3: CRITICAL MASS
          if (this.level >= 3 && orb.absorbCount >= CRITICAL_MASS_ABSORPTIONS && !this._criticalMassActive) {
            this._triggerCriticalMass();
          }
        }
      }
    }
  }

  _showAbsorptionFx(x, y) {
    const gfx = this.scene.add.graphics();
    gfx.fillStyle(0xAA44FF, 0.8);
    gfx.fillCircle(x, y, 5);
    this.scene.tweens.add({
      targets: gfx,
      alpha: 0,
      duration: 300,
      onComplete: () => { if (gfx.scene) gfx.destroy(); },
    });
  }

  // ---- Private: Enemy contact damage ----

  _checkEnemyContact(delta) {
    if (!this._orb) return;
    const orb = this._orb;
    const effectiveRadius = this._criticalMassActive ? orb.radius * 3 : orb.radius;
    const now = this.scene.time.now;

    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (const e of enemies) {
      if (!e.active) continue;

      const dx = e.x - orb.x;
      const dy = e.y - orb.y;
      if (Math.sqrt(dx * dx + dy * dy) > effectiveRadius) continue;

      // Check cooldown per enemy
      const lastHit = this._enemyCooldowns.get(e) || 0;
      if (now - lastHit < CONTACT_COOLDOWN) continue;

      this._enemyCooldowns.set(e, now);

      // Damage = 10 × (currentRadius / 20)
      const dmg = Math.round(CONTACT_DAMAGE_BASE * (orb.radius / BASE_RADIUS));
      const hp = (e.getData('hp') || 0) - dmg;
      e.setData('hp', hp);

      if (this.scene.showFloatingText) {
        this.scene.showFloatingText(e.x, e.y - 20, `${dmg}`, '#44FF88');
      }

      if (hp <= 0) {
        killEnemy(this.scene, e);
      }
    }

    // Clean up dead enemy entries from cooldown map
    for (const [e] of this._enemyCooldowns) {
      if (!e.active) this._enemyCooldowns.delete(e);
    }
  }

  // ---- Private: Mini-orbs ----

  _spawnMiniOrbs(cx, cy, persistent) {
    for (let i = 0; i < MINI_ORB_COUNT; i++) {
      const angle = (i / MINI_ORB_COUNT) * Math.PI * 2;
      const gfx = this.scene.add.graphics();
      gfx.setDepth(16);

      const orb = {
        gfx, x: cx, y: cy,
        angle,
        speed: 120,    // orbit speed in rad/s
        life: persistent ? Infinity : MINI_ORB_DURATION,
        elapsed: 0,
        orbitRadius: 60,
      };
      this._miniOrbs.push(orb);
      this._drawMiniOrb(orb);
    }
  }

  _drawMiniOrb(orb) {
    if (!orb.gfx.scene) return;
    const alpha = 0.6 + 0.4 * ((Math.sin(this._pulseT * 1.5) + 1) / 2);
    orb.gfx.clear();
    orb.gfx.fillStyle(0xAA44FF, alpha * 0.4);
    orb.gfx.fillCircle(orb.x, orb.y, MINI_ORB_RADIUS + 4);
    orb.gfx.fillStyle(0x7700BB, alpha);
    orb.gfx.fillCircle(orb.x, orb.y, MINI_ORB_RADIUS);
  }

  _updateMiniOrbs(dt, delta) {
    if (!this._orb || this._miniOrbs.length === 0) return;

    const toRemove = [];
    const cx = this._orb.x;
    const cy = this._orb.y;

    for (const mini of this._miniOrbs) {
      if (!mini.gfx.scene) { toRemove.push(mini); continue; }

      mini.elapsed += delta;
      if (mini.life !== Infinity && mini.elapsed >= mini.life) {
        mini.gfx.destroy();
        toRemove.push(mini);
        continue;
      }

      // Orbit around main orb position
      mini.angle += mini.speed * dt;
      mini.x = cx + Math.cos(mini.angle) * mini.orbitRadius;
      mini.y = cy + Math.sin(mini.angle) * mini.orbitRadius;

      // Clamp to screen
      mini.x = Math.max(20, Math.min(GAME.WIDTH - 20, mini.x));
      mini.y = Math.max(50, Math.min(GAME.HEIGHT - 50, mini.y));

      this._drawMiniOrb(mini);

      // Mini-orbs also deal contact damage to enemies
      this._checkMiniOrbContact(mini);
    }

    for (const m of toRemove) {
      const idx = this._miniOrbs.indexOf(m);
      if (idx !== -1) this._miniOrbs.splice(idx, 1);
    }
  }

  _checkMiniOrbContact(mini) {
    const now = this.scene.time.now;
    const enemies = this.scene.enemies?.getChildren?.() || [];
    for (const e of enemies) {
      if (!e.active) continue;
      const dx = e.x - mini.x;
      const dy = e.y - mini.y;
      if (Math.sqrt(dx * dx + dy * dy) > MINI_ORB_RADIUS + 15) continue;

      const lastHit = this._enemyCooldowns.get(e) || 0;
      if (now - lastHit < CONTACT_COOLDOWN) continue;

      this._enemyCooldowns.set(e, now);
      const dmg = 5;
      const hp = (e.getData('hp') || 0) - dmg;
      e.setData('hp', hp);
      if (hp <= 0) killEnemy(this.scene, e);
    }
  }

  // ---- Private: Critical Mass (L3) ----

  _triggerCriticalMass() {
    this._criticalMassActive = true;

    // Screen shake + bright flash
    this.scene.cameras.main.shake(300, 0.012);

    // Shockwave ring
    const orb = this._orb;
    const ring = this.scene.add.graphics();
    ring.setDepth(25);
    this.scene.tweens.add({
      targets: ring,
      duration: 800,
      onUpdate: (tween) => {
        if (!ring.scene) return;
        const p = tween.progress;
        const r = 300 * p;
        ring.clear();
        ring.lineStyle(5, 0x00FF88, 1.0 - p);
        ring.strokeCircle(orb.x, orb.y, r);
      },
      onComplete: () => { if (ring.scene) ring.destroy(); },
    });

    // CRITICAL MASS text
    const txt = this.scene.add.text(orb.x, orb.y - 60, 'CRITICAL MASS!', {
      fontFamily: 'Arial',
      fontSize: '32px',
      color: '#00FF88',
      stroke: '#000000',
      strokeThickness: 3,
    }).setOrigin(0.5).setDepth(30);

    this.scene.tweens.add({
      targets: txt,
      y: orb.y - 150,
      alpha: 0,
      duration: 1200,
      onComplete: () => { if (txt.scene) txt.destroy(); },
    });

    // Spawn 3 persistent mini-orbs
    this._spawnMiniOrbs(orb.x, orb.y, true);

    // Auto-revert after 5s
    this._criticalMassTimer = this.scene.time.delayedCall(CRITICAL_MASS_DURATION, () => {
      this._criticalMassActive = false;
      this._criticalMassTimer = null;
    });
  }

  // ---- Private: cleanup ----

  _destroyMiniOrbs() {
    for (const m of this._miniOrbs) {
      if (m.gfx?.scene) m.gfx.destroy();
    }
    this._miniOrbs = [];
  }
}
