import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { MainGun } from '../../src/weapons/MainGun.js';
import { SpreadCannon } from '../../src/weapons/SpreadCannon.js';
import { TwinLaser } from '../../src/weapons/TwinLaser.js';
import { PhotonDevastator } from '../../src/weapons/PhotonDevastator.js';
import { ProximityAura } from '../../src/passives/ProximityAura.js';
import { CrystalOrbiters } from '../../src/passives/CrystalOrbiters.js';
import { GravityWell } from '../../src/passives/GravityWell.js';
import { ArcSentinels } from '../../src/passives/ArcSentinels.js';
import { CompanionManager } from '../../src/systems/CompanionManager.js';
import { DroneManager } from '../../src/systems/DroneManager.js';
import { BeaconManager } from '../../src/systems/BeaconManager.js';
import { ShieldSurfManager } from '../../src/systems/ShieldSurfManager.js';
import { BossManager } from '../../src/systems/BossManager.js';
import { PowerUpManager } from '../../src/systems/PowerUpManager.js';
import { FiggyKunBoss } from '../../src/entities/FiggyKunBoss.js';
import { AAXBoss } from '../../src/entities/AAXBoss.js';
import { W23_OrbitalDrones } from '../../src/weapons/W23_OrbitalDrones.js';
import { W32_FrostCross } from '../../src/weapons/W32_FrostCross.js';
import { registerPlayerAttack, resolvePlayerDamage } from '../../src/systems/CombatResolver.js';
import { ScoreManager } from '../../src/systems/ScoreManager.js';
import { WeaponManager } from '../../src/systems/WeaponManager.js';
import { onBulletHitEnemy } from '../../src/scenes/GameSceneCollisions.js';
import { SCORING } from '../../src/config/constants.js';

globalThis.Phaser = { Math: { Between: (min) => min }, BlendModes: { ADD: 1, NORMAL: 0 } };

function target(x = 0, y = -100, hp = 500, extra = {}) {
  const data = new Map(Object.entries({ hp, shield: 0, enemyType: 'grunt', faction: 'ufo', ...extra }));
  return { active: true, visible: true, x, y, data,
    body: { enable: true, velocity: { x: 0, y: 0 }, setVelocity() {} },
    getData: (k) => data.get(k), setData(k, v) { data.set(k, v); return this; },
    setTint() { return this; }, setTintFill() { return this; }, clearTint() { return this; },
    setActive(v) { this.active = v; return this; }, setVisible(v) { this.visible = v; return this; },
    destroy() { this.active = false; },
  };
}

function sceneWith(enemies = []) {
  const events = new EventEmitter();
  const scene = {
    events, scoreManager: new ScoreManager(), score: 0, player: { active: true, x: 0, y: 0 },
    playerDamage: 10, playerCrit: 0, playerCritMult: 1.5, playerLifeSteal: 0,
    playerMaxHP: 100, hp: 100, playerCooldown: 0, aimAngle: -Math.PI / 2,
    random: () => 0.9, enemies: { getChildren: () => enemies }, textures: { exists: () => false },
    time: { now: 1000, delayedCall: (_d, cb) => ({ remove() {}, callback: cb }) },
    audio: new Proxy({}, { get: () => () => {} }), explosions: { play() {} },
    cameraFX: { shake() {}, recordKill() {}, _recentKillTimestamps: [] },
    showFloatingText() {}, floatingText: { spawn() {}, spawnHit() {} },
    waveManager: { currentWave: 1, onEnemyRemoved() {} }, powerups: { getScoreMultiplier: () => 1 },
    statLogger: { logAttack() {}, logHealing() {}, logKill() {}, logCredits() {} },
    add: {
      image: () => ({ setScale() { return this; }, setDepth() { return this; }, setAlpha() { return this; }, destroy() {} }),
      graphics: () => ({ active: true, scene: {}, setDepth() { return this; }, clear() { return this; }, lineStyle() { return this; }, strokeCircle() { return this; }, fillStyle() { return this; }, fillCircle() { return this; }, setPosition() { return this; }, setVisible() { return this; }, destroy() { this.active = false; this.scene = null; } }),
      circle: () => ({ active: true, scene: {}, setDepth() { return this; }, setBlendMode() { return this; }, destroy() { this.active = false; this.scene = null; } }),
    },
    tweens: { add: ({ onComplete }) => { onComplete?.(); return {}; } }, particles: null,
  };
  scene.weaponManager = {
    beginAttack: (id, attackId) => registerPlayerAttack(scene, id, attackId),
    resolveDamage: (enemy, context) => resolvePlayerDamage(scene, enemy, context),
  };
  return scene;
}

function weaponManager(scene, enemies = []) {
  return {
    weapons: new Map(), mainGunOverride: null, bulletStormActive: false,
    getCooldownMultiplier: () => Math.max(0.1, 1 - (scene.playerCooldown || 0)),
    beginAttack: (id, attackId) => registerPlayerAttack(scene, id, attackId),
    resolveDamage: (enemy, context) => resolvePlayerDamage(scene, enemy, context),
    getEnemiesInRadius: () => enemies,
    spawnBullet(_x, _y, _vx, _vy, opts = {}) {
      const id = opts.weaponId || 'unknown'; registerPlayerAttack(scene, id); return {};
    },
  };
}

// Registered MAIN/B01 telemetry and canonical cadence: each real projectile counts once.
{
  const scene = sceneWith(); scene.playerCooldown = 0.5;
  const manager = weaponManager(scene);
  const main = new MainGun(scene, manager, 'MAIN'); manager.weapons.set('MAIN', main);
  assert.equal(main.getInterval(), 500);
  main.fire(0);
  assert.equal(scene.scoreManager.shotsFired, 2, 'MAIN has no duplicate raw shotsFired increment');
  const spread = new SpreadCannon(scene, manager, 'B01'); spread.setLevel(1); spread.fireSpread(0);
  assert.equal(scene.scoreManager.shotsFired, 5, 'B01 adds its three actual projectiles only');
}

// Actual legacy continuous/direct factories route regular damage through resolver.
for (const [Cls, id] of [[TwinLaser, 'P01'], [PhotonDevastator, 'R02']]) {
  const enemy = target(); const scene = sceneWith([enemy]); const manager = weaponManager(scene, [enemy]);
  const weapon = new Cls(scene, manager, id); weapon.setLevel(1); weapon.fire(1000);
  assert.ok(enemy.getData('hp') < 500, `${id} damages through real factory`);
  assert.equal(scene.scoreManager.shotsFired, 1); assert.equal(scene.scoreManager.shotsHit, 1);
  assert.equal(scene.scoreManager.hitsByWeapon[id], 1);
}

// Representative retired passive factories use the passive central adapter.
function passiveManager(scene) { return {
  beginAttack: (id, attackId) => registerPlayerAttack(scene, id, attackId),
  resolveDamage: (enemy, context) => resolvePlayerDamage(scene, enemy, context),
  getEnemiesInRadius: () => scene.enemies.getChildren(),
}; }
{
  const enemy = target(0, 0, 500); const scene = sceneWith([enemy]);
  const aura = new ProximityAura(scene, passiveManager(scene)); aura.id = 'PA01'; aura.setLevel(1); aura.update(1000, 1000);
  assert.ok(enemy.getData('hp') < 500); assert.equal(scene.scoreManager.hitsByWeapon.PA01, 1);
}
{
  const scene = sceneWith([]); const orb = new CrystalOrbiters(scene, passiveManager(scene)); orb.id = 'PA02'; orb.setLevel(1);
  const enemy = target(orb._cfg.orbitRadius, 0, 500); scene.enemies.getChildren = () => [enemy]; orb.update(1000, 0);
  assert.ok(enemy.getData('hp') < 500); assert.equal(scene.scoreManager.hitsByWeapon.PA02, 1);
}
{
  const enemy = target(10, 0, 500); const scene = sceneWith([enemy]);
  const well = new GravityWell(scene, passiveManager(scene)); well.id = 'PA06'; well.setLevel(1);
  well.update(10000, 16); well.update(10200, 200);
  assert.ok(enemy.getData('hp') < 500); assert.equal(scene.scoreManager.hitsByWeapon.PA06, 1);
}
{
  const enemy = target(0, -100, 500); const scene = sceneWith([enemy]);
  const arc = new ArcSentinels(scene, passiveManager(scene)); arc.id = 'PA08'; arc.setLevel(1);
  arc.update(10000, 16); arc.update(10400, 400);
  assert.ok(enemy.getData('hp') < 500); assert.equal(scene.scoreManager.hitsByWeapon.PA08, 1);
}

// Real allied bullet update methods attribute one attempt/hit each.
for (const [Manager, id, makeBullet, method] of [
  [CompanionManager, 'ALLY_COMPANION', () => ({ image: { active: true, x: 0, y: 0, destroy() { this.active = false; } }, vx: 0, vy: 0, spawnTime: 0, tint: 1, sourceCompanion: { bulletCount: 1 }, attackId: 'comp-1' }), '_updateBullets'],
  [DroneManager, 'ALLY_DRONE_grunt', () => ({ image: { active: true, x: 0, y: 0, destroy() { this.active = false; } }, vx: 0, vy: 0, spawnTime: 0, tint: 1, droneType: 'grunt', sourceDrone: { bulletCount: 1 }, attackId: 'drone-1' }), '_updateBullets'],
]) {
  const enemy = target(0, 0, 500); const scene = sceneWith([enemy]); registerPlayerAttack(scene, id, makeBullet().attackId);
  const manager = Object.create(Manager.prototype); manager.scene = scene; manager.bullets = [makeBullet()];
  manager[method](100, 0);
  assert.ok(enemy.getData('hp') < 500); assert.equal(scene.scoreManager.hitsByWeapon[id], 1);
}
{
  const enemy = target(0, 0, 500); const scene = sceneWith([enemy]); registerPlayerAttack(scene, 'ALLY_BEACON', 'beacon-1');
  const manager = Object.create(BeaconManager.prototype); manager.scene = scene; manager._territories = [];
  manager._turretBullets = [{ x: 0, y: 0, vx: 0, vy: 0, damage: 10, age: 0, attackId: 'beacon-1' }];
  manager._updateAutoTurrets(100, 0);
  assert.ok(enemy.getData('hp') < 500); assert.equal(scene.scoreManager.hitsByWeapon.ALLY_BEACON, 1);
}

// ShieldSurf actual ram is explicit player contact and cannot lifesteal.
{
  const enemy = target(0, 0, 500); const scene = sceneWith([enemy]); scene.playerLifeSteal = 1; scene.hp = 50;
  scene.playerSpeed = 300; scene.playerStats = { get: () => 10 }; scene.sound = { get: () => false };
  const surf = Object.create(ShieldSurfManager.prototype); Object.assign(surf, { scene, _frameSpeed: 300, ramChainCount: 0, _ramTotalDamage: 0, level: 4, _shockwaveThisFrame: false });
  surf._applyRamDamage(enemy);
  assert.ok(enemy.getData('hp') < 500); assert.equal(scene.hp, 50); assert.equal(scene.scoreManager.hitsByWeapon.PLAYER_SHIELD_RAM, 1);
}

// W23/W32 shield contacts are hits with attribution but zero health/lifesteal.
for (const id of ['W23', 'W32']) {
  const enemy = target(0, 0, 500, { shield: 2 }); const scene = sceneWith([enemy]); scene.playerLifeSteal = 1; scene.hp = 50;
  const manager = weaponManager(scene, [enemy]); let weapon;
  if (id === 'W23') { weapon = new W23_OrbitalDrones(scene, manager, id); weapon.setLevel(1); weapon._checkContactDamage(0, 0, 10, 1000); }
  else { weapon = new W32_FrostCross(scene, manager, id); weapon.setLevel(1); weapon.update(1000, 16); }
  assert.equal(enemy.getData('hp'), 500); assert.equal(enemy.getData('shield'), 1); assert.equal(scene.hp, 50);
  assert.equal(scene.scoreManager.hitsByWeapon[id], 1);
}

// BossManager collider is sole FiGGY projectile owner regardless callback/update order.
{
  const scene = sceneWith([]); const overlaps = [];
  scene.physics = { add: { overlap: (_a, _b, cb) => { overlaps.push(cb); return {}; } } };
  scene.playerBullets = {}; scene.weaponManager.weaponBullets = {};
  const sprite = target(0, 0, 999, { isBoss: true });
  const figgy = { sprite, hp: 100, maxHP: 100, _isDead: false, takeDamage(dmg) { this.hp -= dmg; } };
  const bossManager = Object.create(BossManager.prototype); bossManager.scene = scene; bossManager._activeAreaBoss = figgy; scene.boss = bossManager;
  bossManager._wireBossCollision(figgy);
  const data = new Map([['damage', 10], ['weaponId', 'mainGun'], ['shotId', 'figgy-shot'], ['isCrit', false], ['_hitBoss', false]]);
  const bullet = { active: true, x: 0, y: 0, body: { enable: true }, getData: (k) => data.get(k), setData: (k, v) => data.set(k, v), setActive(v) { this.active = v; return this; }, setVisible() { return this; } };
  overlaps[0](bullet, sprite); FiggyKunBoss.prototype._checkBulletProximity.call({}); overlaps[0](bullet, sprite);
  assert.equal(figgy.hp, 90); assert.equal(scene.scoreManager.shotsHit, 1);
}

// AAX keeps its non-physics rectangular scan as sole owner, but resolves the
// actual projectile through the same damage/accuracy contract.
{
  const scene = sceneWith([]);
  const sprite = target(0, 0, 999, { isBoss: true });
  const aax = Object.create(AAXBoss.prototype);
  Object.assign(aax, {
    scene, sprite, active: true, _isDead: false, hp: 100, maxHP: 100,
    _alexOrbitalFloorActive: false, hornModeActive: false, hudFill: null,
    painTimer: 0, painTint: false, _checkPhase() {},
  });
  sprite.setData('bossRef', aax);
  scene.boss = { aaxBoss: aax };
  registerPlayerAttack(scene, 'mainGun', 'aax-shot');
  const data = new Map([
    ['damage', 10], ['weaponId', 'mainGun'], ['shotId', 'aax-shot'],
    ['isCrit', false], ['_hitBoss', false],
  ]);
  const bullet = {
    active: true, body: { enable: true }, getData: (k) => data.get(k),
    setData: (k, v) => data.set(k, v),
    setActive(v) { this.active = v; return this; }, setVisible() { return this; },
  };
  aax.onBulletHit(bullet);
  aax.onBulletHit(bullet);
  assert.equal(aax.hp, 90);
  assert.equal(scene.scoreManager.shotsFired, 1);
  assert.equal(scene.scoreManager.shotsHit, 1);
}

// The actual projectile callback deduplicates by stable target identity. Moving
// the same target cannot consume another pierce; a distinct target still can.
{
  const first = target(0, 0, 100); const second = target(20, 0, 100);
  const scene = sceneWith([first, second]);
  registerPlayerAttack(scene, 'W10', 'w10-pierce');
  const data = new Map([
    ['damage', 10], ['weaponId', 'W10'], ['shotId', 'w10-pierce'], ['isCrit', false],
    ['pierce', 2], ['pierceCount', 0], ['_locked', false],
  ]);
  const bullet = {
    active: true, x: 0, y: 0, texture: { key: 'cp_missile2' }, body: { enable: true },
    getData: (k) => data.get(k), setData: (k, v) => data.set(k, v),
    setActive(v) { this.active = v; return this; }, setVisible() { return this; },
  };
  onBulletHitEnemy(scene, bullet, first);
  first.x = 400; first.y = -300;
  onBulletHitEnemy(scene, bullet, first);
  assert.equal(first.getData('hp'), 90);
  assert.equal(bullet.getData('pierceCount'), 1);
  assert.equal(scene.scoreManager.totalHitEvents, 1);
  onBulletHitEnemy(scene, bullet, second);
  assert.equal(second.getData('hp'), 90);
  assert.equal(bullet.getData('pierceCount'), 2);
  assert.equal(bullet.active, true);
  assert.equal(scene.scoreManager.shotsFired, 1);
  assert.equal(scene.scoreManager.shotsHit, 1);
  assert.equal(scene.scoreManager.totalHitEvents, 2);
}

// Slingshot metrics receive actual non-overkill damage from the real callback.
{
  const enemy = target(0, 0, 3); const scene = sceneWith([enemy]); let tracked = 0;
  scene.gravityWellManager = { trackSlingshotDamage(amount) { tracked += amount; } };
  registerPlayerAttack(scene, 'mainGun', 'slingshot-overkill');
  const data = new Map([
    ['damage', 50], ['weaponId', 'mainGun'], ['shotId', 'slingshot-overkill'],
    ['isCrit', false], ['pierce', 0], ['pierceCount', 0],
  ]);
  const bullet = {
    active: true, x: 0, y: 0, texture: { key: 'player_bullet' }, body: { enable: true },
    getData: (k) => data.get(k), setData: (k, v) => data.set(k, v),
    setActive(v) { this.active = v; return this; }, setVisible() { return this; },
  };
  onBulletHitEnemy(scene, bullet, enemy);
  assert.equal(tracked, 3);
}

// Actual power-up collection persists through later scoring and keeps manager,
// scene, event payload and results breakdown synchronized.
{
  const scene = sceneWith([]);
  scene.scoreManager.scoreMultiplier = 2;
  const scoreEvents = [];
  scene.events.on('scoreAwarded', (event) => scoreEvents.push(event));
  const manager = Object.create(PowerUpManager.prototype);
  manager.scene = scene; manager.active = new Map(); scene.powerups = manager;
  const powerup = {
    destroyed: 0, getData: () => 'shield', destroy() { this.destroyed++; },
  };
  manager.collect(powerup);
  const pickupPoints = Math.round(SCORING.POWERUP_COLLECT * 2);
  assert.equal(powerup.destroyed, 1);
  assert.equal(scene.score, pickupPoints);
  assert.equal(scene.scoreManager.score, pickupPoints);
  assert.equal(scene.scoreManager.powerupsCollected, 1);
  assert.equal(scene.scoreManager.getBreakdown().powerupsCollected, 1);
  assert.equal(scoreEvents.length, 1);
  assert.deepEqual(scoreEvents[0], {
    type: 'powerup', powerupType: 'shield', points: pickupPoints,
    permanentMultiplier: 2, temporaryMultiplier: 1, streakMultiplier: 1,
  });
  const enemy = target(0, 0, 1);
  resolvePlayerDamage(scene, enemy, { weaponId: 'W01', attackId: 'after-powerup', finalDamage: 1 });
  assert.equal(scene.score, pickupPoints + Math.round(SCORING.BASIC_KILL * 2));
  assert.equal(scene.scoreManager.score, scene.score);
  assert.equal(scene.scoreManager.getBreakdown().baseScore, scene.score);
  assert.equal(scoreEvents.length, 2, 'one pickup event plus the later kill event');
}

// Actual W01 projectile splash reuses the parent attempt and carries W01 into the splash kill.
{
  const primary = target(0, 0, 100); const splashVictim = target(5, 0, 5);
  const scene = sceneWith([primary, splashVictim]); scene.lightManager = { explosionFlash() {} };
  const manager = Object.create(WeaponManager.prototype); manager.scene = scene;
  manager.weapons = new Map(); manager.getEnemiesInRadius = () => [splashVictim]; scene.weaponManager = manager;
  const data = new Map([
    ['damage', 10], ['weaponId', 'W01'], ['shotId', 'w01-parent'], ['isCrit', false],
    ['pierce', 0], ['pierceCount', 0], ['splash', true], ['splashRadius', 50], ['splashDamage', 6],
  ]);
  const bullet = { active: true, x: 0, y: 0, texture: { key: 'cp_ufo_shot_1' }, body: { enable: true },
    getData: (k) => data.get(k), setData: (k, v) => data.set(k, v),
    setActive(v) { this.active = v; return this; }, setVisible() { return this; },
  };
  let w01Kill = null; scene.events.on('combatKill', (event) => { w01Kill = event; });
  onBulletHitEnemy(scene, bullet, primary);
  assert.equal(splashVictim.active, false); assert.equal(w01Kill.attribution.weaponId, 'W01');
  assert.equal(scene.scoreManager.shotsFired, 1); assert.equal(scene.scoreManager.shotsHit, 1);
  assert.equal(scene.scoreManager.totalHitEvents, 2, 'primary plus splash raw hits share one accuracy attempt');
}

console.log('PASS combat-active-paths: legacy, passive, allied, shields, player contact, FiGGY/AAX single owner');
