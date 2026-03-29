/**
 * FusedWeapon — Phase 39 blended weapon from fusing two max-level parents.
 *
 * Extends WeaponSubsystem with:
 * - Pattern-based fire() that depends on fusion algorithm result
 * - 4 levels (L1 at creation + 3 upgradeable) with scaling damage/interval/count
 * - Dual-colour glow on bullets (alternating parent colours)
 * - Special effects (splash/pierce/homing/freeze/burn) applied based on fusion result
 *
 * Uses existing bullet sprites with programmatic dual-colour tint —
 * no new sprite assets required (per phase-c-prompt.md).
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { DebugLogger } from '../systems/DebugLogger.js';

export class FusedWeapon extends WeaponSubsystem {
  constructor(scene, manager, id, fusionStats) {
    super(scene, manager, id);
    this.fusionStats = fusionStats;
    this.fusionName = fusionStats.name;
    this.parentIdA = fusionStats.parentIdA;
    this.parentIdB = fusionStats.parentIdB;
    this.maxLevel = 4; // L1 at creation + 3 more

    // Base stats from fusion algorithm
    const baseDmg = fusionStats.damagePerHit;
    const baseInterval = fusionStats.fireRate;
    const baseCount = fusionStats.projectileCount;

    // Per-level scaling arrays (4 entries for levels 1-4)
    this._damages = [
      baseDmg,
      Math.round(baseDmg * 1.2),
      Math.round(baseDmg * 1.5),
      Math.round(baseDmg * 2.0),
    ];
    this._intervals = [
      baseInterval,
      Math.round(baseInterval * 0.85),
      Math.round(baseInterval * 0.7),
      Math.round(baseInterval * 0.55),
    ];
    this._counts = [
      Math.min(baseCount, 20),
      Math.min(baseCount + 1, 20),
      Math.min(baseCount + 2, 20),
      Math.min(baseCount + 4, 20),
    ];

    // Fusion-specific properties
    this.specialEffect = fusionStats.specialEffect;
    this.glowColorA = fusionStats.glowColorA;
    this.glowColorB = fusionStats.glowColorB;
    this.pattern = fusionStats.pattern;
    this.primaryWeaponId = fusionStats.primaryWeaponId;

    // Dual-trail tracking — active fused bullets with dual-colour trail emitters
    this._activeBullets = [];

    // PERF warning for high projectile count
    if (fusionStats.projectileCount > 15) {
      DebugLogger.instance?.log('PERF',
        `[WeaponFusion] High projectile count (${fusionStats.projectileCount}) — monitor FPS`);
    }
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? this._intervals[0];
  }

  // ── Update loop: sync dual trails before fire ───────────────────────────────

  update(time, delta) {
    this._updateDualTrails();
    super.update(time, delta);
  }

  /**
   * Sync dual-trail emitter positions with active bullets.
   * Cleans up trails when bullets deactivate.
   */
  _updateDualTrails() {
    for (let i = this._activeBullets.length - 1; i >= 0; i--) {
      const entry = this._activeBullets[i];
      const b = entry.bullet;

      if (!b?.active) {
        // Bullet deactivated — stop and clean up both trail emitters
        this._cleanupDualTrail(entry);
        this._activeBullets.splice(i, 1);
        continue;
      }

      // Sync trail positions with small left/right offset
      const vx = b.body?.velocity?.x ?? 0;
      const vy = b.body?.velocity?.y ?? 0;
      const speed = Math.sqrt(vx * vx + vy * vy) || 1;
      // Perpendicular offset direction (5px left/right of bullet path)
      const perpX = (-vy / speed) * 5;
      const perpY = (vx / speed) * 5;

      if (entry.trailA?.scene) {
        entry.trailA.setPosition(b.x + perpX, b.y + perpY);
      }
      if (entry.trailB?.scene) {
        entry.trailB.setPosition(b.x - perpX, b.y - perpY);
      }
    }
  }

  /**
   * Stop emitting and schedule destruction for both trail emitters on a bullet.
   */
  _cleanupDualTrail(entry) {
    const scene = this.scene;
    const pm = scene.particles;
    [entry.trailA, entry.trailB].forEach(trail => {
      if (!trail?.scene) return;
      trail.stop();
      scene.time.delayedCall(200, () => {
        if (trail.scene) {
          trail.destroy();
          pm?._untrack(trail);
        }
      });
    });
  }

  /**
   * Pattern-based firing — blended behavior from fusion algorithm.
   * Each pattern spreads bullets differently based on parent weapon categories.
   */
  fire(time) {
    // Emergency cap: if 40+ active fused bullets, skip spawning to prevent FPS drops
    if (this._activeBullets.length >= 40) return;
    const player = this.scene.player;
    if (!player?.active) return;

    const lvIdx = Math.max(0, this.level - 1);
    const damage = this._damages[lvIdx] ?? this._damages[0];
    const count = this._counts[lvIdx] ?? this._counts[0];
    const speed = 350; // Standard fused projectile speed

    switch (this.pattern) {
      case 'omnidirectional':
        this._fireOmnidirectional(player, damage, count, speed, time);
        break;
      case 'spiral':
        this._fireSpiral(player, damage, count, speed, time);
        break;
      case 'facing-direction':
        this._fireFacingCone(player, damage, count, speed);
        break;
      case 'auto-targeting':
        this._fireAutoTarget(player, damage, count, speed);
        break;
      case 'bounce':
        this._fireBounce(player, damage, count, speed);
        break;
      case 'chain':
        this._fireChain(player, damage, count, speed);
        break;
      default:
        // Default fallback: omnidirectional ring
        this._fireOmnidirectional(player, damage, count, speed, time);
        break;
    }
  }

  // ── Fire patterns ──────────────────────────────────────────────────────────

  /**
   * 360-degree ring (same as PulseRing pattern).
   */
  _fireOmnidirectional(player, damage, count, speed, time) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      this._spawnFusedBullet(player.x, player.y, vx, vy, damage, i);
    }
  }

  /**
   * Omnidirectional with time-based rotation offset (spinning effect).
   */
  _fireSpiral(player, damage, count, speed, time) {
    const rotationOffset = time * 0.002; // Spinning over time
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + rotationOffset;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      this._spawnFusedBullet(player.x, player.y, vx, vy, damage, i);
    }
  }

  /**
   * Forward cone (spread angle = 60 degrees, evenly spaced).
   */
  _fireFacingCone(player, damage, count, speed) {
    const facingAngle = this.scene.facingAngle ?? -Math.PI / 2;
    const spreadAngle = Math.PI / 3; // 60 degrees
    const startAngle = facingAngle - spreadAngle / 2;
    const step = count > 1 ? spreadAngle / (count - 1) : 0;

    for (let i = 0; i < count; i++) {
      const angle = count > 1 ? startAngle + step * i : facingAngle;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      this._spawnFusedBullet(player.x, player.y, vx, vy, damage, i);
    }
  }

  /**
   * Fire homing bullets at nearest enemies.
   */
  _fireAutoTarget(player, damage, count, speed) {
    for (let i = 0; i < count; i++) {
      const target = this.getClosestEnemy();
      if (target) {
        const dx = target.x - player.x;
        const dy = target.y - player.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        // Slight angle offset for multiple bullets
        const offsetAngle = (i - (count - 1) / 2) * 0.15;
        const baseAngle = Math.atan2(dy, dx);
        const angle = baseAngle + offsetAngle;
        const vx = Math.cos(angle) * speed;
        const vy = Math.sin(angle) * speed;
        const b = this._spawnFusedBullet(player.x, player.y, vx, vy, damage, i);
        if (b) b.setData('homing', true);
      } else {
        // No target — fire in facing direction with spread
        const facingAngle = this.scene.facingAngle ?? -Math.PI / 2;
        const offset = (i - (count - 1) / 2) * 0.2;
        const vx = Math.cos(facingAngle + offset) * speed;
        const vy = Math.sin(facingAngle + offset) * speed;
        this._spawnFusedBullet(player.x, player.y, vx, vy, damage, i);
      }
    }
  }

  /**
   * Fire bullets in random directions with bounce data flag.
   */
  _fireBounce(player, damage, count, speed) {
    for (let i = 0; i < count; i++) {
      const angle = (this.scene.random?.() ?? Math.random()) * Math.PI * 2;
      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      const b = this._spawnFusedBullet(player.x, player.y, vx, vy, damage, i);
      if (b) b.setData('bounce', true);
    }
  }

  /**
   * Fire 1 bullet with chain count = count (damage chains between enemies).
   */
  _fireChain(player, damage, count, speed) {
    const target = this.getClosestEnemy();
    let vx, vy;
    if (target) {
      const dx = target.x - player.x;
      const dy = target.y - player.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      vx = (dx / len) * speed;
      vy = (dy / len) * speed;
    } else {
      const facingAngle = this.scene.facingAngle ?? -Math.PI / 2;
      vx = Math.cos(facingAngle) * speed;
      vy = Math.sin(facingAngle) * speed;
    }
    const b = this._spawnFusedBullet(player.x, player.y, vx, vy, damage, 0);
    if (b) b.setData('chainCount', count);
  }

  // ── Bullet spawning with dual-colour and special effects ───────────────────

  /**
   * Spawn a fused bullet with alternating dual-colour preFX glow,
   * dual-colour trail emitters (both parent colours), and special effect tags.
   */
  _spawnFusedBullet(x, y, vx, vy, damage, bulletIndex) {
    // Alternate preFX glow between parent colours (even=A, odd=B)
    const glowColor = this.getDualGlowColor(bulletIndex);

    // noTrail=true — we manage dual trails ourselves instead of the default single trail
    const bullet = this.spawnBullet(x, y, vx, vy, {
      damage,
      glowColor,
      scale: 0.1,
      pierce: this.specialEffect === 'pierce' ? 3 : 0,
      noTrail: true,
    });

    if (!bullet) return null;

    // Apply special effect data tags
    switch (this.specialEffect) {
      case 'splash':
        bullet.setData('splash', true);
        bullet.setData('splashRadius', 60);
        bullet.setData('splashDamage', Math.round(damage * 0.5));
        break;
      case 'pierce':
        // Already handled via pierce option above
        break;
      case 'homing':
        bullet.setData('homing', true);
        break;
      case 'freeze':
        bullet.setData('freezeOnHit', true);
        break;
      case 'burn':
        bullet.setData('burnOnHit', true);
        break;
      case 'bounce':
        bullet.setData('bounce', true);
        break;
      case 'chain':
        // Chain is handled at pattern level, not per-bullet
        break;
    }

    // Create dual-colour trail emitters (both parent weapon colours)
    this._attachDualTrail(bullet, bulletIndex);

    return bullet;
  }

  /**
   * Attach two trail emitters to a fused bullet — one per parent weapon colour.
   * Trail A (glowColorA) offsets slightly left; Trail B (glowColorB) offsets right.
   * Reduces frequency when 10+ active bullets to prevent particle budget overrun.
   */
  _attachDualTrail(bullet, bulletIndex) {
    const pm = this.scene.particles;
    if (!pm) return;

    // Adaptive frequency: reduce when many active fused bullets
    const freq = this._activeBullets.length >= 10 ? 60 : 40;

    const trailA = pm.continuous(bullet.x, bullet.y, {
      texture: 'particle_circle',
      tint: this.glowColorA,
      frequency: freq,
      maxParticles: 6,
      lifespan: 120,
      speed: { min: 3, max: 8 },
      scale: { start: 0.04, end: 0 },
      alpha: { start: 0.5, end: 0 },
    });

    const trailB = pm.continuous(bullet.x, bullet.y, {
      texture: 'particle_circle',
      tint: this.glowColorB,
      frequency: freq,
      maxParticles: 6,
      lifespan: 120,
      speed: { min: 3, max: 8 },
      scale: { start: 0.04, end: 0 },
      alpha: { start: 0.5, end: 0 },
    });

    if (trailA) trailA.setDepth(13);
    if (trailB) trailB.setDepth(13);

    // Track for sync + cleanup
    this._activeBullets.push({ bullet, trailA, trailB });
  }

  // ── Dual-colour glow helper ────────────────────────────────────────────────

  /**
   * Returns glowColorA for even indices, glowColorB for odd — creates
   * alternating dual-colour trail visible in weapon fire ring.
   */
  getDualGlowColor(index) {
    return (index % 2 === 0) ? this.glowColorA : this.glowColorB;
  }

  // ── Level change callback ──────────────────────────────────────────────────

  onLevelChanged(level) {
    DebugLogger.instance?.log('FUSION',
      `[FusedWeapon] ${this.fusionName} leveled to L${level} ` +
      `(dmg=${this._damages[level - 1]}, interval=${this._intervals[level - 1]}, ` +
      `count=${this._counts[level - 1]})`);
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  onDestroy() {
    // Clean up all dual trail emitters
    for (const entry of this._activeBullets) {
      this._cleanupDualTrail(entry);
    }
    this._activeBullets.length = 0;
  }
}
