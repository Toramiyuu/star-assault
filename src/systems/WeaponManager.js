import { GAME } from '../config/constants.js';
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

// Phase 11: Kill weapon classes (K01-K08)
import { DebtCollector } from '../weapons/DebtCollector.js';
import { SympatheticDetonator } from '../weapons/SympatheticDetonator.js';
import { Appetite } from '../weapons/Appetite.js';
import { TurncoatBeam } from '../weapons/TurncoatBeam.js';

const KILL_WEAPON_REGISTRY = new Map([
  ['K01', DebtCollector],
  ['K02', SympatheticDetonator],
  ['K03', Appetite],
  ['K04', TurncoatBeam],
  // K05-K08 registered in Plan 03
]);

const WEAPON_CLASSES = {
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

    // Phase 11: Active Kill weapon instances (KillWeaponBase subclasses)
    this.activeKillWeapons = new Map(); // id -> KillWeaponBase instance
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

    // Always start with main gun
    this.addWeapon('MAIN', 1);
  }

  addWeapon(id, level) {
    if (this.weapons.has(id)) {
      const weapon = this.weapons.get(id);
      weapon.setLevel(level);
      return;
    }

    const WeaponClass = WEAPON_CLASSES[id];
    if (!WeaponClass) return;

    const weapon = new WeaponClass(this.scene, this, id);
    weapon.setLevel(level);
    weapon.onCreate();
    this.weapons.set(id, weapon);

    // Handle main gun overrides — only PhotonDevastator fully replaces main gun
    if (id === 'R02') {
      this.mainGunOverride = id;
    }
    if (id === 'B01') {
      // Spread Cannon modifies main gun behavior
      const mainGun = this.weapons.get('MAIN');
      if (mainGun) mainGun.spreadCannonActive = true;
    }
  }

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
    for (const [id, weapon] of this.weapons) {
      weapon.update(time, delta);
      weapon.drawEffects(this.aoeGraphics, time);
    }

    // Phase 11: Update active Kill weapons each frame
    for (const [id, killWeapon] of this.activeKillWeapons) {
      killWeapon.update(delta);
    }
  }

  /**
   * Phase 11: Activate or level up a Kill weapon by ID.
   * Called by UpgradeManager._applyKillWeapon() when a Kill card is selected.
   *
   * @param {string} id - Kill weapon ID (K01-K08)
   * @param {number} level - new level (1-3)
   * @param {Phaser.Scene} scene - current game scene
   */
  activateKill(id, level, scene) {
    const KillClass = KILL_WEAPON_REGISTRY.get(id);
    if (!KillClass) {
      console.warn(`[WeaponManager] No Kill weapon registered for id: ${id}`);
      return;
    }

    if (this.activeKillWeapons.has(id)) {
      // Already active — level up
      this.activeKillWeapons.get(id).setLevel(level);
    } else {
      // First activation
      const instance = new KillClass(scene || this.scene);
      instance.activate(scene || this.scene);
      instance.setLevel(level);
      this.activeKillWeapons.set(id, instance);
    }
  }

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

  spawnBullet(x, y, vx, vy, opts = {}) {
    const pool = opts.useMainPool ? this.scene.playerBullets : this.weaponBullets;
    const b = pool.get(x, y);
    if (!b) return null;

    b.setActive(true).setVisible(true);
    b.setScale(opts.scale || 0.08);
    b.body.enable = true;
    b.setVelocity(vx, vy);
    // +π/2 offset: bullet sprites are drawn pointing UP (not right), so compensate
    b.setRotation(Math.atan2(vy, vx) + Math.PI / 2);
    spawnMuzzleFlash(this.scene, x, y, vx, vy);
    b.body.setSize(b.width * 0.4, b.height * 0.6);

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

  destroy() {
    for (const [id, weapon] of this.weapons) {
      weapon.onDestroy();
    }
    this.weapons.clear();

    // Phase 11: Deactivate all Kill weapons
    for (const [id, killWeapon] of this.activeKillWeapons) {
      killWeapon.deactivate();
    }
    this.activeKillWeapons.clear();

    if (this.weaponBullets) this.weaponBullets.destroy(true);
    if (this.aoeGraphics) this.aoeGraphics.destroy();
  }
}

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
