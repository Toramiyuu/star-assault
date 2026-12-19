import assert from 'node:assert/strict';
import { W28_NovaBomb } from '../../src/weapons/W28_NovaBomb.js';
import { W34_InfernoTrail } from '../../src/weapons/W34_InfernoTrail.js';
import { W06_TrackerBolts } from '../../src/weapons/W06_TrackerBolts.js';
import { W14_PlasmaWhip } from '../../src/weapons/W14_PlasmaWhip.js';
import { W32_FrostCross } from '../../src/weapons/W32_FrostCross.js';
import { UpgradeManager } from '../../src/systems/UpgradeManager.js';
import { WeaponManager } from '../../src/systems/WeaponManager.js';
import { onBulletHitEnemy } from '../../src/scenes/GameSceneCollisions.js';
import { firePlayerBullet } from '../../src/scenes/GameScenePlayer.js';

globalThis.Phaser = { BlendModes: { ADD: 'ADD', NORMAL: 'NORMAL' } };

function display(type = 'Graphics') {
  return {
    type, scene: {}, active: true, x: 0, y: 0, alpha: 1, scaleX: 0.27,
    setScale() { return this; }, setDepth() { return this; }, setBlendMode() { return this; },
    setAlpha() { return this; }, setFrame() { return this; }, setAngle() { return this; },
    setTexture() { return this; }, setTint() { return this; }, clearTint() { return this; },
    clear() { return this; }, lineStyle() { return this; }, strokeCircle(x, y, radius) { this.lastRadius = radius; return this; },
    beginPath() { return this; }, moveTo() { return this; }, lineTo() { return this; }, strokePath() { return this; },
    fillStyle() { return this; }, fillCircle() { return this; }, setPosition() { return this; },
    destroy() { this.destroyed = true; this.active = false; this.scene = null; },
  };
}

// W14 consumes catalogue tip and shield multipliers in actual hit behavior.
{
  const env = makeTimedScene();
  const target = entity(140, 50);
  target.data.set('shield', 200);
  const manager = {
    getCooldownMultiplier: () => 1,
    getClosestEnemy: () => target,
    getEnemiesInRadius: () => [target],
    damageEnemiesInRadius() {},
  };
  env.scene.player.x = 0;
  env.scene.player.y = 0;
  env.scene.time.delayedCall = (delay, callback) => timer({ delay, callback });
  env.scene.audio.playHitMelee = () => {};
  env.scene.showFloatingText = () => {};
  const weapon = new W14_PlasmaWhip(env.scene, manager, 'W14');
  weapon.setLevel(1);
  weapon.fire();
  assert.equal(target.data.get('shield'), 68, 'tip hit deals 22 * 2 * 3 shield damage');
  assert.equal(target.data.get('hp'), 100, 'an unbroken shield absorbs the whip hit');
  target.data.set('shield', 0);
  weapon.fire();
  assert.equal(target.data.get('hp'), 56, 'outer arc consumes the catalogue 2x tip multiplier');
}

// W14 L4 kill splash uses the catalogue radius and damage multiplier.
{
  const env = makeTimedScene();
  const target = entity(100, 50);
  target.data.set('hp', 1);
  target.data.set('isBoss', true); // keep killEnemy side effects outside this focused assertion
  let radiusCalls = 0;
  let splash = null;
  const manager = {
    getCooldownMultiplier: () => 1,
    getClosestEnemy: () => target,
    getEnemiesInRadius: () => (radiusCalls++ === 0 ? [target] : []),
    damageEnemiesInRadius: (x, y, radius, damage) => { splash = { x, y, radius, damage }; },
  };
  env.scene.player.x = 0;
  env.scene.player.y = 0;
  env.scene.time.delayedCall = (delay, callback) => timer({ delay, callback });
  env.scene.audio.playHitMelee = () => {};
  const weapon = new W14_PlasmaWhip(env.scene, manager, 'W14');
  weapon.setLevel(4);
  weapon.fire();
  assert.deepEqual(splash, { x: 100, y: 50, radius: 50, damage: 36 });
}

// Existing runtime upgrades roll back if setLevel fails after partial mutation.
{
  const manager = new WeaponManager({ shipEvolution: { getWeaponSlots: () => 4 } });
  const existing = {
    level: 1,
    setLevel(level) {
      this.level = level;
      if (level === 2) throw new Error('synthetic setLevel failure');
    },
  };
  manager.weapons.set('W01', existing);
  const originalError = console.error;
  console.error = () => {};
  try {
    assert.equal(manager.addWeapon('W01', 2), null);
  } finally {
    console.error = originalError;
  }
  assert.equal(existing.level, 1, 'failed level transaction restores prior runtime level');
}

function timer(config) {
  return { ...config, removed: false, remove() { this.removed = true; } };
}

function makeTimedScene() {
  const timers = [], tweens = [], objects = [];
  const scene = {
    player: { active: true, x: 100, y: 100 },
    playerDamage: 10,
    textures: { exists: () => false },
    add: {
      circle: (...args) => { const o = display('Circle'); o.x = args[0]; o.y = args[1]; objects.push(o); return o; },
      image: () => { const o = display('Image'); objects.push(o); return o; },
      sprite: () => { const o = display('Sprite'); objects.push(o); return o; },
      graphics: () => { const o = display('Graphics'); objects.push(o); return o; },
    },
    time: {
      now: 1000,
      addEvent: (config) => { const t = timer(config); timers.push(t); return t; },
      delayedCall: (delay, callback) => { const t = timer({ delay, callback }); timers.push(t); return t; },
    },
    tweens: {
      add: (config) => { const t = { config, stopped: false, stop() { this.stopped = true; }, remove() { this.removed = true; } }; tweens.push(t); return t; },
      killTweensOf: () => {},
    },
    enemies: { getChildren: () => [] },
    events: { on: () => {}, off: () => {}, emit: () => {} },
    audio: {}, boss: null, floatingText: null,
  };
  return { scene, timers, tweens, objects };
}

// W28 snapshot travels through flight -> landing -> zone ticks and tears down.
{
  const env = makeTimedScene();
  const enemyData = new Map([['hp', 100]]);
  const enemy = { active: true, x: 150, y: 150, getData: (k) => enemyData.get(k), setData: (k, v) => enemyData.set(k, v), setTint() {}, clearTint() {} };
  const manager = { getCooldownMultiplier: () => 1, getEnemiesInRadius: () => [enemy] };
  const weapon = new W28_NovaBomb(env.scene, manager, 'W28');
  weapon.setLevel(1);
  weapon.fire();
  const flight = env.tweens.find((entry) => entry.config.ease === 'Quad.easeIn');
  assert.ok(flight, 'W28 creates a flight tween');
  assert.equal(flight.config.duration, 600, 'flight uses L1 snapshot throw duration');
  weapon.setLevel(4);
  weapon.onEvolution();
  assert.doesNotThrow(() => flight.config.onComplete(), 'landing callback keeps immutable mechanics in scope');
  const zoneTick = env.timers.find((entry) => entry.repeat != null && entry.delay === 350);
  assert.ok(zoneTick, 'landing creates snapshot tick timer');
  assert.equal(env.objects.find((object) => object.type === 'Graphics')?.lastRadius, 90, 'zone keeps L1 snapshot radius after weapon changes');
  zoneTick.callback();
  assert.equal(enemyData.get('hp'), 90, 'zone tick keeps L1 snapshot damage');
  const expiry = env.timers.find((entry) => entry.delay === 2500);
  expiry.callback();
  assert.equal(weapon._activeZones, 0, 'zone expiry releases capacity');
  const hpBeforeDestroyTick = enemyData.get('hp');
  weapon.onDestroy();
  assert.ok(env.timers.every((entry) => entry.removed), 'W28 destroy cancels every owned timer');
  assert.ok(env.objects.every((object) => object.destroyed), 'W28 destroy removes every owned object');
  zoneTick.callback();
  assert.equal(enemyData.get('hp'), hpBeforeDestroyTick, 'W28 cannot tick after destroy');
}

// W34 existing zones are also owned and cannot tick after removal.
{
  const env = makeTimedScene();
  let damageTicks = 0;
  const weapon = new W34_InfernoTrail(env.scene, { getCooldownMultiplier: () => 1, damageEnemiesInRadius: () => { damageTicks++; } }, 'W34');
  weapon.setLevel(1);
  weapon.onCreate();
  weapon._onKill({ x: 20, y: 30 });
  const ticker = env.timers.find((entry) => entry.loop && entry.delay === 300);
  ticker.callback();
  assert.equal(damageTicks, 1);
  weapon.onDestroy();
  ticker.callback();
  assert.equal(damageTicks, 1, 'W34 cannot tick after destroy');
  assert.ok(env.timers.every((entry) => entry.removed), 'W34 destroy cancels owned timers');
}

function entity(x, y, hp = 100) {
  const data = new Map([['hp', hp], ['shield', 0]]);
  return {
    active: true, x, y, data,
    body: { enable: true, velocity: { x: 0, y: 0 }, setVelocity(vx, vy) { this.velocity = { x: vx, y: vy }; } },
    getData: (key) => data.get(key), setData: (key, value) => data.set(key, value),
    setTint() {}, setTintFill() {}, clearTint() {},
    setActive(value) { this.active = value; return this; }, setVisible(value) { this.visible = value; return this; },
    destroy() { this.destroyed = true; this.active = false; },
  };
}

function bullet(x, y, damage = 10) {
  const data = new Map([['damage', damage], ['weaponId', 'W06'], ['pierce', 0], ['pierceCount', 0], ['isCrit', false]]);
  return {
    active: true, visible: true, x, y, width: 16, height: 24, displayWidth: 16, displayHeight: 24,
    scaleX: 0.27, texture: { key: 'w06_tracker_bolt' }, data,
    preFX: { clears: 0, clear() { this.clears++; }, addGlow() {} },
    body: {
      enable: true, velocity: { x: 0, y: 0 },
      setVelocity(vx, vy) { this.velocity = { x: vx, y: vy }; },
      setAngularVelocity(value) { this.angularVelocity = value; }, setSize() {},
    },
    getData: (key) => data.get(key), setData(key, value) { data.set(key, value); return this; },
    setActive(value) { this.active = value; return this; }, setVisible(value) { this.visible = value; return this; },
    setVelocity(vx, vy) { this.vx = vx; this.vy = vy; this.body.setVelocity(vx, vy); return this; },
    setRotation(value) { this.rotation = value; return this; },
    setTint(value) { this.tint = value; return this; }, clearTint() { this.tint = null; return this; },
    setTexture(key) { this.texture = { key }; return this; }, setBlendMode(value) { this.blendMode = value; return this; },
    setScale(value) { this.scaleX = value; this.scaleY = value; this.displayWidth = this.width * value; this.displayHeight = this.height * value; return this; },
    setDepth(value) { this.depth = value; return this; }, setAlpha(value) { this.alpha = value; return this; }, setFrame() { return this; },
  };
}

function playerFireScene(reused, missileActive = false) {
  const target = entity(200, 0, 100);
  return {
    player: { active: true, x: 0, y: 0 },
    playerBullets: { get: () => reused },
    playerSpread: 0, playerDamage: 15, playerCrit: 0, playerPierce: 2,
    scoreManager: { shotsFired: 0 },
    powerups: { has: (id) => missileActive && id === 'missile' },
    enemies: { getChildren: () => [target] }, boss: null,
    textures: { exists: () => false }, particles: null,
    time: { delayedCall: (delay, callback) => timer({ delay, callback }) },
    cameras: { main: { worldView: { x: -500, y: -500, width: 1000, height: 1000 } } },
    audio: { playWeaponFrostCross() {}, playShoot() {} },
  };
}

function seedAsW32Bolt(scene, reused) {
  scene.playerBullets.get = () => reused;
  const frost = new W32_FrostCross(scene, { getCooldownMultiplier: () => 1 }, 'W32');
  frost.level = 1;
  frost._fireFrostBolt(scene.player);
  reused.setData('splitOnKill', true);
  reused.setData('ricochet', true);
  reused.setData('_locked', true);
  return reused.getData('_w32LifetimeTimer');
}

// Actual collision spawns one distinct W06 hop, which re-enters normal damage handling.
{
  const first = entity(0, 0), second = entity(100, 0);
  const source = bullet(0, 0, 10);
  const spawned = [];
  const scene = {
    enemies: { getChildren: () => [first, second] }, playerDamage: 10, playerCritMult: 1.5,
    slingshotDamageMultiplier: 1, beaconDamageBoost: 0, playerLifeSteal: 0,
    scoreManager: { shotsHit: 0 }, audio: { playSFX() {} }, events: { emit() {} },
    explosions: { play() {} },
    textures: { exists: () => false },
    time: { now: 1000, delayedCall: () => timer({}) }, showFloatingText() {},
    gravityWellManager: null, floatingText: null, cameraFX: null,
    add: { sprite: () => display('Sprite'), graphics: () => display('Graphics') }, tweens: { add: () => ({}) },
  };
  const w06 = new W06_TrackerBolts(scene, { getCooldownMultiplier: () => 1 }, 'W06');
  w06.setLevel(4);
  w06.onEvolution();
  w06.spawnBullet = (x, y, vx, vy) => { const child = bullet(x, y, 1); child.vx = vx; child.vy = vy; spawned.push(child); return child; };
  scene.weaponManager = { weapons: new Map([['W06', w06]]) };
  onBulletHitEnemy(scene, source, first);
  assert.equal(first.data.get('hp'), 90);
  assert.equal(spawned.length, 1, 'evolved collision creates one ricochet');
  assert.equal(spawned[0].getData('_w06RicochetTarget'), second, 'ricochet binds a distinct target');
  onBulletHitEnemy(scene, spawned[0], second);
  assert.equal(second.data.get('hp'), 90, 'ricochet uses normal damage path');
  assert.equal(spawned.length, 1, 'one-hop guard prevents loops');
  const plain = new W06_TrackerBolts(scene, { getCooldownMultiplier: () => 1 }, 'W06');
  plain.setLevel(4);
  plain.spawnBullet = () => { throw new Error('non-evolved should not spawn'); };
  assert.equal(plain.tryRicochet(bullet(0, 0), first), null);
  scene.enemies.getChildren = () => [first];
  assert.equal(w06.tryRicochet(bullet(0, 0), first), null, 'same target is excluded');
}

// Lethal evolved W06 collision creates one ricochet and two safe, distinct split darts.
{
  const victim = entity(0, 0, 5);
  const survivorA = entity(100, 0, 100);
  const survivorB = entity(0, 120, 100);
  survivorA.data.set('enemyId', 'survivor-a');
  survivorB.data.set('enemyId', 'survivor-b');
  const source = bullet(0, 0, 10);
  source.setData('isCrit', true);
  source.setData('hitElement', 'energy');
  source.setData('splitOnKill', true);
  source.setData('splitWeaponId', 'W06');
  const spawned = [];
  const homingTimers = [];
  let killEvents = 0;
  let removals = 0;
  const scene = {
    player: { active: true, x: -200, y: 0 },
    enemies: { getChildren: () => [victim, survivorA, survivorB] },
    playerDamage: 10, playerCritMult: 1.5, slingshotDamageMultiplier: 1, beaconDamageBoost: 0, playerLifeSteal: 0,
    scoreManager: { shotsHit: 0, score: 0, getStreakMultiplier: () => 1, addKill() { this.score += 100; return 100; } },
    powerups: { getScoreMultiplier: () => 1 },
    audio: { playSFX() {}, playEnemyDeath() {} },
    events: { emit(name) { if (name === 'enemyKilled') killEvents++; } },
    explosions: { play() {} }, textures: { exists: () => false },
    time: {
      now: 1000,
      delayedCall: () => timer({}),
      addEvent(config) { const entry = timer(config); homingTimers.push(entry); return entry; },
    },
    showFloatingText() {}, gravityWellManager: null, floatingText: null, cameraFX: null,
    add: { image: () => display('Image'), sprite: () => display('Sprite'), graphics: () => display('Graphics') },
    tweens: { add: () => ({}) },
    waveManager: { currentWave: 1, onEnemyRemoved() { removals++; } },
  };
  const w06 = new W06_TrackerBolts(scene, { getCooldownMultiplier: () => 1 }, 'W06');
  w06.setLevel(4);
  w06.onEvolution();
  assert.equal(w06.getClosestEnemy(victim, [victim], ['survivor-a']), survivorB, 'target helper supports origin plus object/ID exclusions');
  let spawnCount = 0;
  w06.spawnBullet = (x, y, vx, vy, opts = {}) => {
    // First child deliberately reuses the deactivated source, matching pooled projectile behavior.
    const child = spawnCount++ === 0 ? source : bullet(x, y, opts.damage || 1);
    child.x = x;
    child.y = y;
    child.setActive(true).setVisible(true);
    child.body.enable = true;
    for (const [key, value] of Object.entries(opts)) child.setData(key, value);
    child.setVelocity(vx, vy);
    spawned.push(child);
    return child;
  };
  scene.weaponManager = { weapons: new Map([['W06', w06]]) };

  onBulletHitEnemy(scene, source, victim);

  const ricochets = spawned.filter((child) => child.getData('_w06RicochetTarget'));
  const splits = spawned.filter((child) => child.getData('_w06SplitTarget'));
  assert.equal(ricochets.length, 1, 'lethal evolved hit creates exactly one normal ricochet');
  assert.equal(ricochets[0].getData('damage'), 10, 'pooled ricochet preserves source damage snapshot');
  assert.equal(ricochets[0].getData('isCrit'), true, 'pooled ricochet preserves source crit snapshot');
  assert.equal(splits.length, 2, 'lethal L4 hit creates two split darts when two survivors exist');
  assert.equal(new Set(splits.map((child) => child.getData('_w06SplitTarget'))).size, 2, 'split targets are distinct');
  assert.ok(splits.every((child) => child.getData('_w06SplitTarget') !== victim));
  assert.ok(splits.every((child) => Math.hypot(child.vx, child.vy) > 0), 'split headings are nonzero');
  assert.ok(splits.every((child) => child.getData('weaponId') === 'W06' && child.getData('damage') === 6 && child.getData('isCrit') === true));
  assert.ok(splits.every((child) => child.getData('splitOnKill') === false && child.getData('ricochet') === false && child.getData('_w06RicochetUsed') === true));
  assert.equal(killEvents, 1, 'kill attribution emits exactly once');
  assert.equal(removals, 1, 'enemy removal is recorded exactly once');
  assert.equal(victim.active, false);

  const firstSplit = splits.find((child) => child.getData('_w06SplitTarget') === survivorA);
  const firstTimer = firstSplit.getData('_w06HomingTimer');
  survivorA.setActive(false);
  firstTimer.callback();
  assert.equal(firstSplit.getData('_w06HomingTarget'), survivorB, 'homing retargets when its survivor dies');
  assert.ok(Math.hypot(firstSplit.vx, firstSplit.vy) > 0);
  survivorB.setActive(false);
  firstTimer.callback();
  assert.equal(firstTimer.removed, true, 'homing timer terminates when no valid target remains');
  assert.equal(firstSplit.active, false, 'orphaned split projectile is returned to lifecycle cleanup');
}

// Real WeaponManager checkout scrubs stale per-shot state before W06 config and same-object ricochet reuse.
{
  const reused = bullet(0, 0, 1);
  const staleTarget = entity(-50, 0, 100);
  const primaryTarget = entity(100, 0, 100);
  const ricochetTarget = entity(220, 0, 100);
  const staleTimer = timer({});
  reused.setData('_w06HomingTimer', staleTimer);
  reused.setData('_w06HomingTarget', staleTarget);
  reused.setData('_w06SplitTarget', staleTarget);
  reused.setData('_w06RicochetUsed', true);
  reused.setData('splitOnKill', false);
  reused.setData('ricochet', false);
  reused.setData('splash', true);
  reused.setData('splashRadius', 99);
  reused.setData('splashDamage', 77);
  reused.setData('_locked', true);
  reused.setData('hitElement', 'fire');
  reused.setData('weaponId', 'W01');
  const createdTimers = [];
  const scene = {
    player: { active: true, x: 0, y: 0 },
    enemies: { getChildren: () => [primaryTarget, ricochetTarget] },
    boss: null, playerDamage: 10, playerPierce: 0, playerCrit: 0,
    random: () => 1, textures: { exists: () => false }, particles: null,
    add: { graphics: () => display('Graphics') }, tweens: { add: () => ({}) },
    time: {
      now: 1000,
      addEvent(config) { const entry = timer(config); createdTimers.push(entry); return entry; },
      delayedCall(delay, callback) { const entry = timer({ delay, callback }); createdTimers.push(entry); return entry; },
    },
    cameras: { main: { worldView: { x: -500, y: -500, width: 1000, height: 1000 } } },
    audio: { playWeaponTrackerBolts() {} },
  };
  const manager = new WeaponManager(scene);
  manager.weaponBullets = { get: () => reused };
  const w06 = new W06_TrackerBolts(scene, manager, 'W06');
  w06.setLevel(4);
  w06.onEvolution();
  manager.weapons.set('W06', w06);

  w06.fire();
  const primaryHomingTimer = reused.getData('_w06HomingTimer');
  const primaryAnimTimer = reused.getData('_w06AnimTimer');
  assert.equal(staleTimer.removed, true, 'checkout removes stale split-child homing timer');
  assert.notEqual(primaryHomingTimer, staleTimer);
  assert.equal(reused.getData('_w06HomingTarget'), primaryTarget);
  assert.equal(reused.getData('_w06SplitTarget'), null);
  assert.equal(reused.getData('_w06RicochetUsed'), false, 'fresh primary can ricochet once');
  assert.equal(reused.getData('weaponId'), 'W06');
  assert.equal(reused.getData('hitElement'), 'energy');
  assert.equal(reused.getData('splitOnKill'), true);
  assert.equal(reused.getData('splitWeaponId'), 'W06');
  assert.equal(reused.getData('ricochet'), true);
  assert.equal(reused.getData('ricochetTarget'), primaryTarget);
  assert.equal(reused.getData('splash'), false);
  assert.equal(reused.getData('_locked'), false);

  const ricochet = w06.tryRicochet(reused, primaryTarget);
  assert.equal(ricochet, reused, 'pool may immediately reuse the same source object');
  assert.equal(primaryHomingTimer.removed, true, 'same-object ricochet checkout removes primary homing timer');
  assert.equal(primaryAnimTimer.removed, true, 'same-object ricochet checkout removes primary animation timer');
  assert.equal(reused.getData('_w06HomingTimer'), null, 'ricochet has no competing steering timer');
  assert.equal(reused.getData('_w06RicochetUsed'), true);
  assert.equal(reused.getData('splitOnKill'), false);
  assert.equal(reused.getData('ricochet'), false);
  assert.ok(Math.hypot(reused.vx, reused.vy) > 0, 'ricochet receives a fresh nonzero heading');
  assert.equal(w06.tryRicochet(reused, ricochetTarget), null, 'one-hop guard survives same-object checkout');

  reused.setData('splash', true);
  reused.setData('splashRadius', 60);
  reused.setData('splashDamage', 12);
  reused.setData('_locked', true);
  reused.setData('homing', true);
  reused.setData('_frostBolt', true);
  reused.setData('hitElement', 'ice');
  reused.setData('weaponId', 'W10');
  const generic = manager.spawnBullet(0, 0, 80, 0, { damage: 7, isCrit: false });
  assert.equal(generic, reused);
  assert.equal(generic.getData('splash'), false, 'W01 splash cannot leak across checkout');
  assert.equal(generic.getData('splashRadius'), 0);
  assert.equal(generic.getData('splashDamage'), 0);
  assert.equal(generic.getData('_locked'), false, 'W10 lock cannot leak across checkout');
  assert.equal(generic.getData('homing'), false);
  assert.equal(generic.getData('_frostBolt'), false);
  assert.equal(generic.getData('hitElement'), null, 'omitted element is cleared');
  assert.equal(generic.getData('weaponId'), null, 'omitted weaponId is cleared');
  assert.equal(generic.getData('damage'), 7);
  assert.equal(generic.getData('isCrit'), false);
  const defensiveOldTimer = timer({});
  generic.setData('_w06HomingTimer', defensiveOldTimer);
  const defensiveNewTimer = w06._attachHoming(generic, primaryTarget, 320);
  assert.equal(defensiveOldTimer.removed, true, '_attachHoming independently removes a pre-existing timer');
  assert.notEqual(defensiveNewTimer, defensiveOldTimer);
  defensiveNewTimer.remove(false);
}

// Actual ordinary main-shot checkout neutralizes a recycled W32 bolt and its lifetime callback.
{
  const reused = bullet(0, 0, 1);
  const scene = playerFireScene(reused, false);
  const oldLifetime = seedAsW32Bolt(scene, reused);
  assert.equal(reused.getData('_frostBolt'), true);
  assert.equal(reused.tint, 0x88ddff);
  firePlayerBullet(scene);
  assert.equal(oldLifetime.removed, true);
  assert.equal(reused.texture.key, 'cp_ufo_shot_1');
  assert.equal(reused.tint, null);
  assert.equal(reused.getData('damage'), 15);
  assert.equal(reused.getData('isCrit'), false);
  assert.equal(reused.getData('pierce'), 2);
  assert.equal(reused.getData('pierceCount'), 0);
  assert.equal(reused.getData('weaponId'), 'mainGun');
  assert.equal(reused.getData('hitElement'), null);
  assert.equal(reused.getData('_hitBoss'), false);
  assert.equal(reused.getData('_frostBolt'), false);
  assert.equal(reused.getData('splitOnKill'), false);
  assert.equal(reused.getData('ricochet'), false);
  oldLifetime.callback();
  assert.equal(reused.active, true, 'removed W32 lifetime callback is generation-inert after main reuse');
}

// Actual missile checkout receives complete metadata after three ordinary shots use other objects.
{
  const missile = bullet(0, 0, 1);
  const scene = playerFireScene(missile, true);
  const oldLifetime = seedAsW32Bolt(scene, missile);
  const mains = [bullet(0, 0), bullet(0, 0), bullet(0, 0)];
  let checkout = 0;
  scene.playerBullets.get = () => (checkout < 3 ? mains[checkout++] : missile);
  firePlayerBullet(scene);
  assert.equal(oldLifetime.removed, true);
  assert.equal(missile.texture.key, 'cp_ufo_shot_1');
  assert.equal(missile.tint, 0xff4444);
  assert.equal(missile.getData('damage'), 15);
  assert.equal(missile.getData('isCrit'), false);
  assert.equal(missile.getData('pierce'), 0);
  assert.equal(missile.getData('pierceCount'), 0);
  assert.equal(missile.getData('weaponId'), 'POWERUP_MISSILE');
  assert.equal(missile.getData('hitElement'), null);
  assert.equal(missile.getData('splash'), false);
  assert.equal(missile.getData('splashRadius'), 0);
  assert.equal(missile.getData('splashDamage'), 0);
  assert.equal(missile.getData('_hitBoss'), false);
  assert.equal(missile.getData('_frostBolt'), false);
  assert.equal(missile.getData('splitOnKill'), false);
  assert.equal(missile.getData('ricochet'), false);
  oldLifetime.callback();
  assert.equal(missile.active, true, 'removed W32 lifetime callback is generation-inert after missile reuse');
}

// Acquisition rejects before ownership/logging mutations.
{
  const logs = [];
  const scene = {
    waveManager: { currentWave: 1 }, shipEvolution: { getWeaponSlots: () => 4, getWeaponMaxLevel: () => 4 },
    weaponManager: { weapons: new Map(), addWeapon: () => null }, events: { emit() {} }, time: { now: 0 }, audio: { playSFX() {} },
    statLogger: { logUpgradePick: (...args) => logs.push(args) },
  };
  const manager = new UpgradeManager(scene, () => 0);
  assert.equal(manager.applyUpgrade('W01'), false);
  assert.equal(manager.weaponSlots.size, 0);
  assert.equal(manager.ownedUpgrades.size, 0);
  assert.equal(logs.length, 0);
  scene.weaponManager.addWeapon = () => ({ level: 2 });
  assert.equal(manager.applyUpgrade('W01'), false, 'wrong runtime level rejects transaction');
  assert.equal(manager.ownedUpgrades.size, 0);
  scene.weaponManager = undefined;
  assert.equal(manager.applyUpgrade('W01'), false, 'missing runtime manager rejects transaction');
  assert.equal(manager.weaponSlots.size, 0);
  assert.equal(manager.ownedUpgrades.size, 0);
  assert.equal(logs.length, 0);
}

// Runtime slot-cap rejection also leaves UpgradeManager ownership untouched.
{
  const scene = {
    waveManager: { currentWave: 1 }, shipEvolution: { getWeaponSlots: () => 0, getWeaponMaxLevel: () => 4 },
    events: { emit() {} }, time: { now: 0 }, audio: { playSFX() {} }, statLogger: { logUpgradePick() { throw new Error('must not log'); } },
  };
  scene.weaponManager = new WeaponManager(scene);
  const manager = new UpgradeManager(scene, () => 0);
  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    assert.equal(manager.applyUpgrade('W01'), false);
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(manager.weaponSlots.size, 0);
  assert.equal(manager.ownedUpgrades.size, 0);
}

// Reconciliation removes stale effects and reapplies after ingredient returns.
{
  const scene = { weaponManager: { weapons: new Map() }, add: null };
  const manager = new UpgradeManager(scene, () => 0);
  const makeWeapon = (id) => {
    const Class = id === 'W34' ? W34_InfernoTrail : W28_NovaBomb;
    const weapon = new Class({ events: { on() {}, off() {} } }, { getCooldownMultiplier: () => 1 }, id);
    weapon.onLevelChanged = () => {};
    weapon.setLevel(4);
    return weapon;
  };
  const w34 = makeWeapon('W34'), w28 = makeWeapon('W28');
  scene.weaponManager.weapons.set('W34', w34); scene.weaponManager.weapons.set('W28', w28);
  manager.ownedUpgrades.set('W34', 4); manager.ownedUpgrades.set('W28', 4);
  manager.checkSynergies({ silent: true });
  assert.ok(manager.activeSynergies.has('Heat Death'));
  assert.equal(w28.hasSynergy('HEAT_DEATH'), true);
  scene.weaponManager.weapons.delete('W34'); manager.ownedUpgrades.delete('W34');
  manager.reconcileSynergies({ silent: true });
  assert.equal(w28.hasSynergy('HEAT_DEATH'), false);
  assert.equal(w28.getEffectiveMechanics().durationMs, 4000);
  assert.equal(manager.activeSynergies.size, 0);
  const returned = makeWeapon('W34'); scene.weaponManager.weapons.set('W34', returned); manager.ownedUpgrades.set('W34', 4);
  manager.reconcileSynergies({ silent: true });
  assert.ok(manager.activeSynergies.has('Heat Death'));
  assert.equal(w28.hasSynergy('HEAT_DEATH'), true);
  assert.equal(returned.hasSynergy('HEAT_DEATH'), true);
  // Same reconciliation is called by WeaponFusionManager after parent deletion.
  scene.weaponManager.weapons.delete('W34'); manager.ownedUpgrades.delete('W34');
  manager.reconcileSynergies({ silent: true });
  assert.equal(w28.hasSynergy('HEAT_DEATH'), false, 'fusion-style parent removal clears surviving modifier');
}

// W32 rebuild cancels its prior animation loop.
{
  const env = makeTimedScene();
  env.scene.textures.exists = () => true;
  const weapon = new W32_FrostCross(env.scene, { getCooldownMultiplier: () => 1 }, 'W32');
  weapon.setLevel(1);
  const firstTimer = weapon._animTimer;
  weapon.setLevel(2);
  assert.equal(firstTimer.removed, true, 'W32 rebuild removes previous animation timer');
}

console.log('weapon-runtime-behavior: pooled main/missile/W checkout reset, W28/W34 cleanup, W06 ricochet/split lifecycle, W14 catalogue hits, acquisition, reconciliation, timer rebuild PASS');
