/**
 * WeaponManager — 10-weapon Survivor.io-style auto-fire system.
 *
 * Architecture:
 *   - WEAPON_REGISTRY: Map of W01/W06/W10/W14/W18/W20/W23/W28/W32/W34 -> WeaponSubsystem subclass
 *   - this.weapons: Map of active weapon id -> WeaponSubsystem instance
 *   - addWeapon(id, level): instantiate from WEAPON_REGISTRY, store in this.weapons
 *   - removeWeapon(id): call onDestroy(), delete from this.weapons
 *   - update(time, delta): iterate this.weapons, call weapon.update() on each
 */

// GAME import removed — bullet cleanup now uses camera.worldView (Phase 18-02)
import { WEAPON_CONFIGS } from '../config/weapons.js';
import { getWeaponDefinition, normalizeWeaponId, validateWeaponCatalogue } from '../config/weaponCatalogue.js';
import { resetPooledWeaponBullet } from '../utils/WeaponBulletPool.js';
import { getRunStream } from './RunRngService.js';
import { createCombatId, createTargetHitId, registerPlayerAttack, resolvePlayerDamage } from './CombatResolver.js';
import { WeaponSubsystem } from '../weapons/WeaponSubsystem.js';
import { W01_PulseRing } from '../weapons/W01_PulseRing.js';
import { W06_TrackerBolts } from '../weapons/W06_TrackerBolts.js';
import { W10_Railgun } from '../weapons/W10_Railgun.js';
import { W14_PlasmaWhip } from '../weapons/W14_PlasmaWhip.js';
import { W18_RicochetRound } from '../weapons/W18_RicochetRound.js';
import { W20_ArcDischarge } from '../weapons/W20_ArcDischarge.js';
import { W23_OrbitalDrones } from '../weapons/W23_OrbitalDrones.js';
import { W28_NovaBomb } from '../weapons/W28_NovaBomb.js';
import { W32_FrostCross } from '../weapons/W32_FrostCross.js';
import { W34_InfernoTrail } from '../weapons/W34_InfernoTrail.js';

// ─── 10-weapon registry ───────────────────────────────────────────────────────

export const WEAPON_REGISTRY = new Map([
  ['W01', W01_PulseRing],      // Pulse Ring
  ['W06', W06_TrackerBolts],   // Tracker Bolts
  ['W10', W10_Railgun],        // Railgun
  ['W14', W14_PlasmaWhip],     // Plasma Whip
  ['W18', W18_RicochetRound],  // Ricochet Round
  ['W20', W20_ArcDischarge],   // Arc Discharge
  ['W23', W23_OrbitalDrones],  // Orbital Drones
  ['W28', W28_NovaBomb],       // Nova Bomb
  ['W32', W32_FrostCross],     // Frost Cross
  ['W34', W34_InfernoTrail],   // Inferno Trail
]);

export const WEAPON_CATALOGUE_VALIDATION = validateWeaponCatalogue({ runtimeIds: WEAPON_REGISTRY.keys() });
if (!WEAPON_CATALOGUE_VALIDATION.valid) {
  const message = `[WeaponCatalogue] ${WEAPON_CATALOGUE_VALIDATION.errors.join('; ')}`;
  throw new Error(message);
}
for (const warning of WEAPON_CATALOGUE_VALIDATION.warnings) console.warn(`[WeaponCatalogue] ${warning}`);

// Legacy weapon classes still in use (MainGun + original weapons)
import { MainGun } from '../weapons/MainGun.js';
import { SpreadCannon } from '../weapons/SpreadCannon.js';
import { RearGuard } from '../weapons/RearGuard.js';
import { PlasmaBurst } from '../weapons/PlasmaBurst.js';
import { SeekerDrone } from '../weapons/SeekerDrone.js';
import { TwinLaser } from '../weapons/TwinLaser.js';
import { OrbitalCannon } from '../weapons/OrbitalCannon.js';
import { BlackHole } from '../weapons/BlackHole.js';
import { WarpStrike } from '../weapons/WarpStrike.js';
import { EventHorizon } from '../weapons/EventHorizon.js';
import { PhotonDevastator } from '../weapons/PhotonDevastator.js';
import { BulletStorm } from '../weapons/BulletStorm.js';
import { NebulaRounds } from '../weapons/NebulaRounds.js';

const LEGACY_WEAPON_CLASSES = {
  MAIN: MainGun,
  B01: SpreadCannon,
  B02: RearGuard,
  B03: PlasmaBurst,
  B04: SeekerDrone,
  B07: NebulaRounds,
  P01: TwinLaser,
  P02: OrbitalCannon,
  P03: BlackHole,
  P08: WarpStrike,
  R01: EventHorizon,
  R02: PhotonDevastator,
  R04: BulletStorm,
};

export function resolveRuntimeWeaponId(value) {
  if (typeof value !== 'string') return value;
  const exactId = value.trim().toUpperCase();
  if (WEAPON_REGISTRY.has(exactId) || LEGACY_WEAPON_CLASSES[exactId]) return exactId;
  return normalizeWeaponId(exactId);
}

export class WeaponManager {
  constructor(scene) {
    this.scene = scene;
    this.weapons = new Map();
    this.mainGunOverride = null; // 'P01' or 'R02' when active
    this.bulletStormActive = false;
    this.weaponBullets = null;
    this.aoeGraphics = null;

    // Phase 13: no Kill/Control weapon state — stubs kept for backward compat
    // These empty Maps prevent null-checks in GameScene.js from throwing
    this.activeKillWeapons = new Map();
    this.activeControlWeapons = new Map();
  }

  init() {
    // Shared bullet pool for weapon subsystems
    this.weaponBullets = this.scene.physics.add.group({
      defaultKey: 'player_bullet_1',
      maxSize: 80,
      runChildUpdate: true,
    });

    // Shared graphics for AoE/laser effects
    this.aoeGraphics = this.scene.add.graphics().setDepth(15);
  }

  /**
   * Add or level up a weapon.
   *
   * Handles both W-series weapons (WEAPON_REGISTRY) and legacy weapons
   * (LEGACY_WEAPON_CLASSES). If the weapon is already active, calls setLevel()
   * to upgrade it. Otherwise instantiates, calls onCreate(), and stores it.
   *
   * @param {string} id - Weapon ID (e.g. 'W01', 'MAIN', 'B01')
   * @param {number} level - Level to set (1-3 for W-series, 1-3 for legacy)
   */
  addWeapon(id, level) {
    id = resolveRuntimeWeaponId(id);
    const definition = getWeaponDefinition(id);
    if (definition) level = Math.max(1, Math.min(Number(level) || 1, definition.maxLevel));
    if (this.weapons.has(id)) {
      const existing = this.weapons.get(id);
      const previousLevel = existing.level;
      try {
        existing.setLevel(level);
        return existing;
      } catch (error) {
        try { existing.setLevel(previousLevel); } catch { existing.level = previousLevel; }
        console.error(`[WeaponManager] Failed to level ${id}:`, error);
        return null;
      }
    }

    // Dynamic cap: weapon slots determined by ship evolution level
    const maxSlots = this.scene.shipEvolution?.getWeaponSlots() ?? 4;
    const wCount = [...this.weapons.keys()].filter(k => k.startsWith('W')).length;
    if (id.startsWith('W') && wCount >= maxSlots) {
      console.warn(`[WeaponManager] Max ${maxSlots} weapons reached (ship lv${this.scene.shipEvolution?.currentLevel || '?'}), cannot add ${id}`);
      return null;
    }

    // Prefer W-series registry, fall back to legacy classes
    const WeaponClass = WEAPON_REGISTRY.get(id) || LEGACY_WEAPON_CLASSES[id];
    if (!WeaponClass) {
      console.warn(`[WeaponManager] No weapon registered for id: ${id}`);
      return null;
    }

    let weapon;
    try {
      weapon = new WeaponClass(this.scene, this, id);
      weapon.setLevel(level);
      weapon.onCreate();
    } catch (error) {
      weapon?.onDestroy?.();
      console.error(`[WeaponManager] Failed to create ${id}:`, error);
      return null;
    }
    this.weapons.set(id, weapon);

    // Legacy main-gun override handling
    if (id === 'R02') {
      this.mainGunOverride = id;
    }
    if (id === 'B01') {
      const mainGun = this.weapons.get('MAIN');
      if (mainGun) mainGun.spreadCannonActive = true;
    }
    return weapon;
  }

  /**
   * Remove a weapon by ID.
   * Calls onDestroy() then deletes from this.weapons.
   *
   * @param {string} id - Weapon ID
   */
  removeWeapon(id) {
    id = resolveRuntimeWeaponId(id);
    const weapon = this.weapons.get(id);
    if (weapon) {
      weapon.onDestroy();
      this.weapons.delete(id);
    }
    if (this.mainGunOverride === id) {
      this.mainGunOverride = null;
    }
  }

  update(time, delta) {
    this.aoeGraphics.clear();
    for (const [, weapon] of this.weapons) {
      weapon.update(time, delta);
      weapon.drawEffects(this.aoeGraphics, time);
    }
  }

  // ─── Backward-compat stubs (Phase 11 K/C/A API) ──────────────────────────

  /**
   * @deprecated Phase 11 API — no-op.
   */
  activateKill(id, level, scene) {
    console.warn(`[WeaponManager] activateKill(${id}) called — K-weapons removed. Use addWeapon(W-id, level) instead.`);
  }

  /**
   * @deprecated Phase 11 API — no-op.
   */
  activateControl(id, level, scene) {
    console.warn(`[WeaponManager] activateControl(${id}) called — C-weapons removed. Use addWeapon(W-id, level) instead.`);
  }

  /**
   * @deprecated Phase 11 API — no-op.
   * @returns {false} always
   */
  triggerActive() {
    return false;
  }

  // ─── Utility helpers used by WeaponSubsystem subclasses ──────────────────

  getCooldownMultiplier() {
    const cd = this.scene.playerCooldown || 0;
    let mult = Math.max(0.1, 1 - cd);
    if (this.scene._amplifierActive) {
      mult *= 1 / Math.max(1, this.scene._amplifierFireRateMultiplier || 1.2);
    }
    if (this.scene._dropFireRateBoostActive) {
      mult *= 1 / Math.max(1, this.scene._dropFireRateMultiplier || 1.3);
    }
    return mult;
  }

  beginAttack(weaponId = 'unknown', attackId = null) {
    return registerPlayerAttack(this.scene, weaponId, attackId);
  }

  resolveDamage(target, context = {}) {
    return resolvePlayerDamage(this.scene, target, context);
  }

  calculateDamage() {
    return this.scene.playerDamage || 10;
  }

  rollCrit() {
    if (this.scene.upgradeManager) {
      return this.scene.upgradeManager.rollCrit();
    }
    return getRunStream(this.scene, 'combat/crit')() < (this.scene.playerCrit || 0.05);
  }

  getFinalDamage(isCrit) {
    const base = this.calculateDamage();
    let dmg;
    if (this.scene.upgradeManager) {
      dmg = this.scene.upgradeManager.calculateDamage(base, isCrit);
    } else {
      const mult = this.scene.playerCritMult || 1.5;
      dmg = isCrit ? Math.round(base * mult) : base;
    }
    return dmg;
  }

  /**
   * Spawn a bullet from the shared weaponBullets pool.
   * Sets velocity, rotation, damage, crit, and pierce data on the bullet.
   *
   * @param {number} x
   * @param {number} y
   * @param {number} vx
   * @param {number} vy
   * @param {object} opts - scale, tint, damage, isCrit, pierce, useMainPool
   * @returns {Phaser.GameObjects.Sprite|null}
   */
  spawnBullet(x, y, vx, vy, opts = {}) {
    const pool = opts.useMainPool ? this.scene.playerBullets : this.weaponBullets;
    const b = pool.get(x, y);
    if (!b) return null;

    resetPooledWeaponBullet(this.scene, b);
    // Use weapon-specific Nano Banana sprite if provided, else default bullet
    if (opts.textureKey) {
      b.setTexture(opts.textureKey, opts.frame ?? undefined);
      b.setBlendMode(opts.blendMode ?? Phaser.BlendModes.ADD);
    } else {
      b.setTexture('player_bullet_1');
      b.setBlendMode(Phaser.BlendModes.NORMAL);
    }
    b.setScale(opts.scale || 0.08);
    b.setDepth(14); // above boss sprites (depth 12)
    b.body.enable = true;
    b.setVelocity(vx, vy);
    // Skip rotation for weapon sprites (effect images look fine at any angle)
    if (!opts.noRotation) b.setRotation(Math.atan2(vy, vx) + Math.PI / 2);
    else b.setRotation(0);
    // Spinning projectiles (chakram, disk, orb)
    b.body.setAngularVelocity(opts.angularVelocity || 0);
    spawnMuzzleFlash(this.scene, x, y, vx, vy);
    b.body.setSize(b.displayWidth * 0.4, b.displayHeight * 0.6);

    if (opts.tint) b.setTint(opts.tint);
    else b.clearTint();

    // Weapon-distinct bullet glow (VFX-03) — auto-resolve from weapon config if not explicit
    // preFX is WebGL-only; guard prevents crash on Canvas renderer fallback
    if (b.preFX) {
      const glowColor = opts.glowColor
        || (opts.weaponId && WEAPON_CONFIGS[opts.weaponId]?.glowColor)
        || null;
      if (glowColor) {
        // POLISH-01: Check if weapon was recently upgraded — 2x glow + 1.2x scale for 2s
        const weapon = opts.weaponId ? this.weapons.get(opts.weaponId) : null;
        const isEnhanced = weapon?._enhancedUntil && weapon._enhancedUntil > this.scene.time.now;
        const glowStrength = isEnhanced ? 8 : 3;

        // Clear any previous glow from recycled bullet to prevent shader stacking
        b.preFX.clear();
        b.preFX.addGlow(glowColor, glowStrength, 0, false, 0.1, 12);

        // Enhanced shots are visibly larger — 1.2x scale boost
        if (isEnhanced) {
          b.setScale((opts.scale || 0.08) * 1.2);
        }
      }
    }

    const isCrit = opts.isCrit !== undefined ? opts.isCrit : this.rollCrit();
    let damage;
    if (opts.damage) {
      // Scale weapon-specific damage by playerDamage stat (base 10)
      const dmgMult = (this.scene.playerDamage || 10) / 10;
      damage = Math.round(opts.damage * dmgMult);
      if (isCrit) damage = Math.round(damage * (this.scene.playerCritMult || 1.5));
    } else {
      damage = this.getFinalDamage(isCrit);
    }
    const pierce = opts.pierce !== undefined ? opts.pierce : (this.scene.playerPierce || 0);

    b.setData('damage', damage);
    b.setData('isCrit', isCrit);
    b.setData('pierce', pierce);
    b.setData('pierceCount', 0);
    b.setData('_hitBoss', false);
    if (opts.hitElement) b.setData('hitElement', opts.hitElement);
    if (opts.weaponId) b.setData('weaponId', opts.weaponId);
    const shotId = opts.shotId || createCombatId(this.scene, opts.weaponId || 'projectile');
    b.setData('shotId', shotId);
    if (opts.trackAttempt !== false) registerPlayerAttack(this.scene, opts.weaponId || 'unknown', shotId);

    // PART-05: Weapon-specific bullet trail — color-matched, maxParticles capped
    if (this.scene.particles && !opts.noTrail) {
      const trailColor = opts.glowColor
        || (opts.weaponId && WEAPON_CONFIGS[opts.weaponId]?.glowColor)
        || 0xffffff;

      // Clean up any previous trail from recycled bullet
      const prevTrail = b.getData('_trailEmitter');
      if (prevTrail?.scene) {
        prevTrail.destroy();
        this.scene.particles._untrack(prevTrail);
      }

      const trail = this.scene.particles.continuous(b.x, b.y, {
        texture: 'particle_circle',
        lifespan: { min: 100, max: 150 },
        speed: { min: 5, max: 15 },
        scale: { start: (opts.scale || 0.08) * 0.3, end: 0 },
        alpha: { start: 0.6, end: 0 },
        tint: trailColor,
        frequency: 35,
        quantity: 1,
        maxParticles: 8, // Performance cap — prevents explosion with many active bullets
      });

      if (trail) {
        trail.setDepth(13); // Just below bullet depth (14)
        b.setData('_trailEmitter', trail);
      }
    }

    // Camera-relative cleanup — bullets recycled when 200px beyond visible viewport
    const _scene = this.scene;
    b.update = function () {
      const wv = _scene.cameras.main.worldView;
      const pad = 200;
      if (this.x < wv.x - pad || this.x > wv.x + wv.width + pad ||
          this.y < wv.y - pad || this.y > wv.y + wv.height + pad) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };

    return b;
  }

  /**
   * Get all active enemies within a radius of (cx, cy), including boss sprite.
   */
  getEnemiesInRadius(cx, cy, radius) {
    const result = [];
    this.scene.enemies.getChildren().forEach((e) => {
      if (!e.active) return;
      const dx = e.x - cx;
      const dy = e.y - cy;
      if (Math.sqrt(dx * dx + dy * dy) < radius) {
        result.push(e);
      }
    });
    // Also check boss sprites
    const boss = this.scene.boss;
    if (boss?.active && boss.aaxBoss?.sprite?.active) {
      const bx = boss.aaxBoss.sprite.x - cx;
      const by = boss.aaxBoss.sprite.y - cy;
      if (Math.sqrt(bx * bx + by * by) < radius) {
        result.push(boss.aaxBoss.sprite);
      }
    }
    // Area bosses (boss_01, boss_02, boss_03)
    const areaBoss = boss?._activeAreaBoss;
    if (areaBoss && !areaBoss._isDead && areaBoss.sprite?.active) {
      const inRange = typeof areaBoss.isWithinHurtRadius === 'function'
        ? areaBoss.isWithinHurtRadius(cx, cy, radius)
        : Math.sqrt((areaBoss.sprite.x - cx) ** 2 + (areaBoss.sprite.y - cy) ** 2) < radius;
      if (inRange) {
        result.push(areaBoss.sprite);
      }
    }
    return result;
  }

  /**
   * Damage all enemies in radius, killing any that reach 0 HP.
   */
  damageEnemiesInRadius(cx, cy, radius, damage, context = {}) {
    const enemies = this.getEnemiesInRadius(cx, cy, radius);
    const weaponId = context.weaponId || context.source;
    if (!weaponId) throw new Error('damageEnemiesInRadius requires context.weaponId or context.source');
    const attackId = this.beginAttack(weaponId, context.attackId || null);
    return enemies.map((enemy) => resolvePlayerDamage(this.scene, enemy, {
      ...context, weaponId, attackId, finalDamage: damage,
      hitId: createTargetHitId(context.tickId || attackId, enemy),
    }));
  }

  /**
   * Get the closest active enemy to the player (includes boss).
   */
  getClosestEnemy() {
    const player = this.scene.player;
    if (!player?.active) return null;
    let closest = null;
    let minDist = Infinity;
    this.scene.enemies.getChildren().forEach((e) => {
      if (!e.active) return;
      const d = Math.abs(e.x - player.x) + Math.abs(e.y - player.y);
      if (d < minDist) { minDist = d; closest = e; }
    });
    const boss = this.scene.boss;
    if (boss?.aaxBoss?.sprite?.active) {
      const d = Math.abs(boss.aaxBoss.sprite.x - player.x) + Math.abs(boss.aaxBoss.sprite.y - player.y);
      if (d < minDist) { minDist = d; closest = boss.aaxBoss.sprite; }
    }
    // Area bosses (boss_01, boss_02, boss_03)
    const areaBoss = boss?._activeAreaBoss;
    if (areaBoss && !areaBoss._isDead && areaBoss.sprite?.active) {
      const d = Math.abs(areaBoss.sprite.x - player.x) + Math.abs(areaBoss.sprite.y - player.y);
      if (d < minDist) { minDist = d; closest = areaBoss.sprite; }
    }
    return closest;
  }

  // ─── PART-05: Bullet trail position sync + deactivation cleanup ──────────

  /**
   * Called every frame from GameScene.update() — sync trail emitter positions
   * to active bullets, and clean up trails when bullets deactivate.
   */
  updateBulletTrails() {
    this._syncTrails(this.weaponBullets);
    this._syncTrails(this.scene.playerBullets);
  }

  /** Sync trail positions for all bullets in a group, clean up inactive trails. */
  _syncTrails(pool) {
    if (!pool) return;
    const bullets = pool.getChildren();
    for (let i = 0; i < bullets.length; i++) {
      const b = bullets[i];
      const trail = b.getData('_trailEmitter');
      if (!trail?.scene) continue;

      if (b.active) {
        trail.setPosition(b.x, b.y);
      } else {
        // Bullet deactivated — stop emitting, let remaining particles fade out
        trail.stop();
        this.scene.time.delayedCall(200, () => {
          if (trail.scene) {
            trail.destroy();
            this.scene.particles?._untrack(trail);
          }
        });
        b.setData('_trailEmitter', null);
      }
    }
  }

  destroy() {
    for (const [, weapon] of this.weapons) {
      weapon.onDestroy();
    }
    this.weapons.clear();
    this.activeKillWeapons.clear();
    this.activeControlWeapons.clear();
    if (this.weaponBullets) this.weaponBullets.destroy(true);
    if (this.aoeGraphics) this.aoeGraphics.destroy();
  }
}

// ─── Module-level helper — muzzle flash (no texture asset required) ───────────

function spawnMuzzleFlash(scene, x, y, vx = 0, vy = -1) {
  const len = Math.sqrt(vx * vx + vy * vy);
  if (len < 1) return;

  // Position flash at barrel tip — 20px along velocity direction
  const nx = vx / len;
  const ny = vy / len;
  const fx = x + nx * 20;
  const fy = y + ny * 20;

  // Ludo spritesheet flash — 9 frames, plays once then destroys
  if (scene.textures.exists('vfx_muzzle_flash')) {
    const flash = scene.add.sprite(fx, fy, 'vfx_muzzle_flash', 0)
      .setScale(0.22).setDepth(30).setBlendMode(Phaser.BlendModes.ADD);
    flash.setRotation(Math.atan2(vy, vx) + Math.PI / 2);
    let ff = 0;
    const ft = scene.time.addEvent({
      delay: 10, loop: true,
      callback: () => {
        ff++;
        if (ff >= 9 || !flash.active) { ft.remove(); if (flash.scene) flash.destroy(); return; }
        flash.setFrame(ff);
      },
    });
    return;
  }

  // Fallback: Graphics-drawn flash
  const g = scene.add.graphics().setDepth(30);
  g.fillStyle(0xffff88, 0.7);
  g.fillCircle(fx, fy, 10);
  g.fillStyle(0xffffff, 1.0);
  g.fillCircle(fx, fy, 5);

  scene.tweens.add({
    targets: g, alpha: 0, duration: 80, ease: 'Quad.easeOut',
    onComplete: () => g.destroy(),
  });
}
