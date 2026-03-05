/**
 * Phase 13: WeaponManager — Survivor.io-style auto-fire weapon system.
 *
 * Architecture:
 *   - WEAPON_REGISTRY: Map of W01-W40 -> WeaponSubsystem subclass (stubs initially)
 *   - this.weapons: Map of active weapon id -> WeaponSubsystem instance
 *   - addWeapon(id, level): instantiate from WEAPON_REGISTRY, store in this.weapons
 *   - removeWeapon(id): call onDestroy(), delete from this.weapons
 *   - update(time, delta): iterate this.weapons, call weapon.update() on each
 *
 * Plans 13-04 through 13-07 will replace stubs with real weapon classes via import.
 *
 * Backward compat stubs:
 *   activateKill(), activateControl(), triggerActive() kept as no-ops so existing
 *   GameScene.js / SandboxScene.js call sites don't throw during Phase 13 migration.
 */

import { GAME } from '../config/constants.js';
import { WeaponSubsystem } from '../weapons/WeaponSubsystem.js';
import { W01_PulseRing } from '../weapons/W01_PulseRing.js';
import { W02_PlasmaAura } from '../weapons/W02_PlasmaAura.js';
import { W03_IonStrike } from '../weapons/W03_IonStrike.js';
import { W04_ExtinctionPulse } from '../weapons/W04_ExtinctionPulse.js';
import { W05_Repulsor } from '../weapons/W05_Repulsor.js';
import { W06_TrackerBolts } from '../weapons/W06_TrackerBolts.js';
import { W07_SmartRifle } from '../weapons/W07_SmartRifle.js';
import { W08_SeekerWand } from '../weapons/W08_SeekerWand.js';
import { W09_PhantomNeedles } from '../weapons/W09_PhantomNeedles.js';
import { W10_Railgun } from '../weapons/W10_Railgun.js';

// ─── W11-W20 weapon imports (Plan 13-05) ─────────────────────────────────────
import { W11_SpreadCannon } from '../weapons/W11_SpreadCannon.js';
import { W12_LaserCross } from '../weapons/W12_LaserCross.js';
import { W13_ForwardBeam } from '../weapons/W13_ForwardBeam.js';
import { W14_PlasmaWhip } from '../weapons/W14_PlasmaWhip.js';
import { W15_PlasmaTorch } from '../weapons/W15_PlasmaTorch.js';
import { W16_PlasmaOrb } from '../weapons/W16_PlasmaOrb.js';
import { W17_SeekingDisk } from '../weapons/W17_SeekingDisk.js';
import { W18_RicochetRound } from '../weapons/W18_RicochetRound.js';
import { W19_BeamLancer } from '../weapons/W19_BeamLancer.js';
import { W20_ArcDischarge } from '../weapons/W20_ArcDischarge.js';

// ─── W21-W30 weapon imports (Plan 13-06) ─────────────────────────────────────
import { W21_ShockNet } from '../weapons/W21_ShockNet.js';
import { W22_ExplosiveChain } from '../weapons/W22_ExplosiveChain.js';
import { W23_OrbitalDrones } from '../weapons/W23_OrbitalDrones.js';
import { W24_ShieldSatellites } from '../weapons/W24_ShieldSatellites.js';
import { W25_GravityWell } from '../weapons/W25_GravityWell.js';
import { W26_SoulRing } from '../weapons/W26_SoulRing.js';
import { W27_DroneSwarm } from '../weapons/W27_DroneSwarm.js';
import { W28_NovaBomb } from '../weapons/W28_NovaBomb.js';
import { W29_SpaceMine } from '../weapons/W29_SpaceMine.js';
import { W30_RainStrike } from '../weapons/W30_RainStrike.js';

// ─── W31-W40 weapon imports (Plan 13-07) ─────────────────────────────────────
import { W31_CryoBolt } from '../weapons/W31_CryoBolt.js';
import { W32_FrostCross } from '../weapons/W32_FrostCross.js';
import { W33_PhaseTrap } from '../weapons/W33_PhaseTrap.js';
import { W34_InfernoTrail } from '../weapons/W34_InfernoTrail.js';
import { W35_Chakram } from '../weapons/W35_Chakram.js';
import { W36_EMPBurst } from '../weapons/W36_EMPBurst.js';
import { W37_PoisonMist } from '../weapons/W37_PoisonMist.js';
import { W38_Slipstream } from '../weapons/W38_Slipstream.js';
import { W39_VoidCoil } from '../weapons/W39_VoidCoil.js';
import { W40_ChargedBolt } from '../weapons/W40_ChargedBolt.js';

// ─── Stub class — kept for reference; no longer used in WEAPON_REGISTRY ──────

class WeaponStub extends WeaponSubsystem {
  getBaseInterval() {
    return 99999;
  }

  fire() {
    // no-op — all 40 W-series slots now use real classes
  }
}

// ─── 40-weapon registry ───────────────────────────────────────────────────────

export const WEAPON_REGISTRY = new Map([
  ['W01', W01_PulseRing],      // Pulse Ring
  ['W02', W02_PlasmaAura],     // Plasma Aura
  ['W03', W03_IonStrike],      // Ion Strike
  ['W04', W04_ExtinctionPulse], // Extinction Pulse
  ['W05', W05_Repulsor],       // Repulsor
  ['W06', W06_TrackerBolts],   // Tracker Bolts
  ['W07', W07_SmartRifle],     // Smart Rifle
  ['W08', W08_SeekerWand],     // Seeker Wand
  ['W09', W09_PhantomNeedles], // Phantom Needles
  ['W10', W10_Railgun],        // Railgun
  ['W11', W11_SpreadCannon],  // Spread Cannon — 5-bullet fan in facing direction
  ['W12', W12_LaserCross],    // Laser Cross — 4-directional piercing beams
  ['W13', W13_ForwardBeam],   // Forward Beam — sustained beam in facing direction
  ['W14', W14_PlasmaWhip],    // Plasma Whip — alternating L/R melee arc
  ['W15', W15_PlasmaTorch],   // Plasma Torch — rapid-fire cone
  ['W16', W16_PlasmaOrb],     // Plasma Orb — bouncing ball (wall reflection)
  ['W17', W17_SeekingDisk],   // Seeking Disk — auto-return projectile
  ['W18', W18_RicochetRound], // Ricochet Round — infinite-pierce bouncing bullet
  ['W19', W19_BeamLancer],    // Beam Lancer — dual parallel piercing projectiles
  ['W20', W20_ArcDischarge],  // Arc Discharge — chain lightning
  ['W21', W21_ShockNet],        // Shock Net — 2-node arc electricity fence
  ['W22', W22_ExplosiveChain],  // Explosive Chain — kill-triggered chain explosions
  ['W23', W23_OrbitalDrones],   // Orbital Drones — 2 drones orbit + fire
  ['W24', W24_ShieldSatellites], // Shield Satellites — 3 panels intercept bullets
  ['W25', W25_GravityWell],     // Gravity Well — black hole pull + detonate
  ['W26', W26_SoulRing],        // Soul Ring — clockwise orbiting damage ring
  ['W27', W27_DroneSwarm],      // Drone Swarm — burst of 3-5 attack drones
  ['W28', W28_NovaBomb],        // Nova Bomb — thrown lingering fire zone
  ['W29', W29_SpaceMine],       // Space Mine — proximity detonation mines
  ['W30', W30_RainStrike],      // Rain Strike — falling shells from top of screen
  ['W31', W31_CryoBolt],      // Cryo Bolt
  ['W32', W32_FrostCross],    // Frost Cross
  ['W33', W33_PhaseTrap],     // Phase Trap
  ['W34', W34_InfernoTrail],  // Inferno Trail
  ['W35', W35_Chakram],       // Chakram
  ['W36', W36_EMPBurst],      // EMP Burst
  ['W37', W37_PoisonMist],    // Poison Mist
  ['W38', W38_Slipstream],    // Slipstream
  ['W39', W39_VoidCoil],      // Void Coil
  ['W40', W40_ChargedBolt],   // Charged Bolt
]);

// Legacy weapon classes still in use (MainGun + original weapons)
// These will be migrated / removed in subsequent Phase 13 plans as each weapon
// gets a proper W-series implementation.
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

    // Phase 13: no default weapon — GameScene adds the player's chosen starter weapon
  }

  /**
   * Add or level up a weapon.
   *
   * Handles both new W01-W40 weapons (WEAPON_REGISTRY) and legacy weapons
   * (LEGACY_WEAPON_CLASSES). If the weapon is already active, calls setLevel()
   * to upgrade it. Otherwise instantiates, calls onCreate(), and stores it.
   *
   * @param {string} id - Weapon ID (e.g. 'W01', 'MAIN', 'B01')
   * @param {number} level - Level to set (1-5 for W-series, 1-3 for legacy)
   */
  addWeapon(id, level) {
    if (this.weapons.has(id)) {
      this.weapons.get(id).setLevel(level);
      return;
    }

    // Prefer W-series registry, fall back to legacy classes
    const WeaponClass = WEAPON_REGISTRY.get(id) || LEGACY_WEAPON_CLASSES[id];
    if (!WeaponClass) {
      console.warn(`[WeaponManager] No weapon registered for id: ${id}`);
      return;
    }

    const weapon = new WeaponClass(this.scene, this, id);
    weapon.setLevel(level);
    weapon.onCreate();
    this.weapons.set(id, weapon);

    // Legacy main-gun override handling
    if (id === 'R02') {
      this.mainGunOverride = id;
    }
    if (id === 'B01') {
      const mainGun = this.weapons.get('MAIN');
      if (mainGun) mainGun.spreadCannonActive = true;
    }
  }

  /**
   * Remove a weapon by ID.
   * Calls onDestroy() then deletes from this.weapons.
   *
   * @param {string} id - Weapon ID
   */
  removeWeapon(id) {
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
  // GameScene.js and SandboxScene.js call these during Phase 13 migration.
  // They are no-ops — Kill/Control weapons are removed from the game.

  /**
   * @deprecated Phase 11 API — no-op in Phase 13.
   */
  activateKill(id, level, scene) {
    console.warn(`[WeaponManager] activateKill(${id}) called — K-weapons removed in Phase 13. Use addWeapon(W-id, level) instead.`);
  }

  /**
   * @deprecated Phase 11 API — no-op in Phase 13.
   */
  activateControl(id, level, scene) {
    console.warn(`[WeaponManager] activateControl(${id}) called — C-weapons removed in Phase 13. Use addWeapon(W-id, level) instead.`);
  }

  /**
   * @deprecated Phase 11 API — no-op in Phase 13 (no ACT button).
   * @returns {false} always
   */
  triggerActive() {
    return false;
  }

  // ─── Utility helpers used by WeaponSubsystem subclasses ──────────────────

  getCooldownMultiplier() {
    const cd = this.scene.playerCooldown || 0;
    return Math.max(0.1, 1 - cd);
  }

  calculateDamage() {
    return this.scene.playerDamage || 10;
  }

  rollCrit() {
    if (this.scene.upgradeManager) {
      return this.scene.upgradeManager.rollCrit();
    }
    return this.scene.random() < (this.scene.playerCrit || 0.05);
  }

  getFinalDamage(isCrit) {
    const base = this.calculateDamage();
    if (this.scene.upgradeManager) {
      return this.scene.upgradeManager.calculateDamage(base, isCrit);
    }
    return isCrit ? base * 2 : base;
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

    b.setActive(true).setVisible(true);
    // Use weapon-specific Nano Banana sprite if provided, else default bullet
    if (opts.textureKey) {
      b.setTexture(opts.textureKey);
      b.setBlendMode(Phaser.BlendModes.ADD); // effect sprites have black BG — ADD makes black transparent
    } else {
      b.setTexture('player_bullet_1');
      b.setBlendMode(Phaser.BlendModes.NORMAL);
    }
    b.setScale(opts.scale || 0.08);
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

    const isCrit = opts.isCrit !== undefined ? opts.isCrit : this.rollCrit();
    const damage = opts.damage || this.getFinalDamage(isCrit);
    const pierce = opts.pierce !== undefined ? opts.pierce : (this.scene.playerPierce || 0);

    b.setData('damage', damage);
    b.setData('isCrit', isCrit);
    b.setData('pierce', pierce);
    b.setData('pierceCount', 0);

    b.update = function () {
      if (this.y < -50 || this.y > GAME.HEIGHT + 50 || this.x < -50 || this.x > GAME.WIDTH + 50) {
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
    // Also check boss
    const boss = this.scene.boss;
    if (boss?.active && boss.aaxBoss?.sprite?.active) {
      const bx = boss.aaxBoss.sprite.x - cx;
      const by = boss.aaxBoss.sprite.y - cy;
      if (Math.sqrt(bx * bx + by * by) < radius) {
        result.push(boss.aaxBoss.sprite);
      }
    }
    return result;
  }

  /**
   * Damage all enemies in radius, killing any that reach 0 HP.
   */
  damageEnemiesInRadius(cx, cy, radius, damage) {
    const enemies = this.getEnemiesInRadius(cx, cy, radius);
    for (const e of enemies) {
      // Check if it's a boss sprite
      if (this.scene.boss?.aaxBoss?.sprite === e) {
        this.scene.boss.aaxBoss.hp -= damage;
        if (this.scene.boss.aaxBoss.hp <= 0) {
          this.scene.boss.aaxBoss.defeat();
        }
        continue;
      }
      let hp = e.getData('hp') - damage;
      e.setData('hp', hp);
      if (hp <= 0) {
        const exh = e.getData?.('exhaustSprite');
        if (exh) exh.destroy();
        this.scene.explosions.play(e.x, e.y, 'enemy_explosion', 9, 0.12);
        this.scene.audio.playEnemyExplosion();
        const enemyType = e.getData('enemyType') || 'grunt';
        if (this.scene.xpManager) {
          this.scene.xpManager.spawnOrb(e.x, e.y, this.scene.xpManager.getXPForEnemy(enemyType));
        }
        e.destroy();
        this.scene.waveManager.onEnemyRemoved();
      }
    }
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
    if (boss?.active && boss.aaxBoss?.sprite?.active) {
      const d = Math.abs(boss.aaxBoss.sprite.x - player.x) + Math.abs(boss.aaxBoss.sprite.y - player.y);
      if (d < minDist) closest = boss.aaxBoss.sprite;
    }
    return closest;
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

  const g = scene.add.graphics().setDepth(30);
  // Bright white core with yellow glow
  g.fillStyle(0xffff88, 0.7);
  g.fillCircle(fx, fy, 10);
  g.fillStyle(0xffffff, 1.0);
  g.fillCircle(fx, fy, 5);

  scene.tweens.add({
    targets: g, alpha: 0, duration: 80, ease: 'Quad.easeOut',
    onComplete: () => g.destroy(),
  });
}
