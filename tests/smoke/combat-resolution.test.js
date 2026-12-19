import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { awardBossKill, resolvePlayerDamage, registerPlayerAttack } from '../../src/systems/CombatResolver.js';
import { ScoreManager, TELEMETRY_DEDUP_LIMIT } from '../../src/systems/ScoreManager.js';
import { PlayerStats } from '../../src/systems/PlayerStats.js';
import { WeaponManager } from '../../src/systems/WeaponManager.js';
import { BoundedIdSet } from '../../src/utils/BoundedIdSet.js';

globalThis.Phaser = {
  Math: { Between: (min) => min },
  BlendModes: { ADD: 1, NORMAL: 0 },
};

class Target {
  constructor(hp = 100, extra = {}) {
    this.active = true; this.visible = true; this.x = 100; this.y = 200; this.name = `target-${hp}`;
    this.data = new Map(Object.entries({ hp, enemyType: 'grunt', faction: 'ufo', ...extra }));
    this.body = { enable: true, velocity: { x: 0, y: 0 } };
  }
  getData(k) { return this.data.get(k); }
  setData(k, v) { this.data.set(k, v); return this; }
  setActive(v) { this.active = v; return this; }
  setVisible(v) { this.visible = v; return this; }
  destroy() { this.active = false; this.destroyCalls = (this.destroyCalls || 0) + 1; }
}

function displayObject() {
  const o = { scene: true, active: true };
  for (const method of ['setScale', 'setDepth', 'setAlpha', 'setBlendMode', 'setTint', 'setTintFill', 'clearTint']) {
    o[method] = () => o;
  }
  o.destroy = () => { o.scene = null; o.active = false; };
  return o;
}

function makeScene() {
  const events = new EventEmitter();
  const emitted = [];
  const emit = events.emit.bind(events);
  events.emit = (name, payload, ...rest) => { emitted.push({ name, payload }); return emit(name, payload, ...rest); };
  const scene = {
    events, emitted, scoreManager: new ScoreManager(), score: 0, killStreak: 0,
    textures: { exists: () => false },
    powerups: { getScoreMultiplier: () => 2 },
    player: { x: 10, y: 20 }, hp: 80, playerMaxHP: 100, playerLifeSteal: 0,
    playerCrit: 0.5, playerCritMult: 2, random: () => 0.25,
    waveManager: { currentWave: 1, removed: 0, onEnemyRemoved() { this.removed++; } },
    explosions: { play() {} }, audio: { playEnemyDeath() {}, playEnemyExplosion() {} },
    lightManager: { explosionFlash() {} }, voice: { fireChatter() {} },
    cameraFX: { shake() {}, recordKill() {}, _recentKillTimestamps: [] },
    add: { image: () => displayObject() }, tweens: { add: ({ onComplete }) => { onComplete?.(); return {}; } },
    xpManager: null, groundDrops: null, upgradeManager: null, debrisManager: null,
    blackboxManager: null, timeDilationManager: null, particles: null,
    statLogger: { healing: 0, logHealing(n) { this.healing += n; }, logKill() {}, logCredits() {}, logAttack() {} },
    showFloatingText() {}, credits: 0,
  };
  return scene;
}

// Base/W projectile semantics: crit is already rolled once at spawn and final damage is not crit again.
{
  const scene = makeScene();
  const target = new Target(50);
  registerPlayerAttack(scene, 'W06', 'shot-1');
  const first = resolvePlayerDamage(scene, target, {
    weaponId: 'W06', source: 'projectile', attackId: 'shot-1', hitId: 'shot-1:target',
    finalDamage: 30, isCrit: true,
  });
  assert.equal(first.appliedDamage, 30);
  assert.equal(first.crit, true);
  assert.equal(target.getData('hp'), 20);
  assert.equal(scene.scoreManager.shotsFired, 1);
  assert.equal(scene.scoreManager.shotsHit, 1);
  assert.equal(resolvePlayerDamage(scene, target, {
    weaponId: 'W06', attackId: 'shot-1', hitId: 'shot-1:target', finalDamage: 30, isCrit: true,
  }).appliedDamage, 0, 'same physical hit resolves once');
}

// Direct/AOE crit is once per target, lifesteal uses actual non-overkill damage and clamps.
{
  const scene = makeScene();
  scene.playerLifeSteal = 0.5;
  scene.hp = 95;
  let rolls = 0;
  scene.rng = {
    stream(name) {
      assert.equal(name, 'combat/crit');
      return () => { rolls++; return 0; };
    },
  };
  const target = new Target(8);
  registerPlayerAttack(scene, 'W20', 'cast-1');
  const result = resolvePlayerDamage(scene, target, {
    weaponId: 'W20', source: 'chain', attackId: 'cast-1', hitId: 'cast-1:t0',
    baseDamage: 20, critEligible: true,
  });
  assert.equal(rolls, 1);
  assert.equal(result.appliedDamage, 8, 'overkill is excluded');
  assert.equal(result.healed, 4);
  assert.equal(scene.hp, 99);
  assert.equal(scene.statLogger.healing, 4);
  const survivor = new Target(100);
  resolvePlayerDamage(scene, survivor, {
    weaponId: 'W20', source: 'zone-tick', attackId: 'cast-2', hitId: 'cast-2:t0', baseDamage: 5, critEligible: true,
  });
  resolvePlayerDamage(scene, survivor, {
    weaponId: 'W20', source: 'zone-tick', attackId: 'cast-2', hitId: 'cast-2:t1', baseDamage: 5, critEligible: true,
  });
  assert.equal(rolls, 2, 'multi-tick cast rolls crit once for that target');
}

// Canonical kill is exactly once and temporary/permanent/streak multipliers enter score once.
{
  const scene = makeScene();
  scene.scoreManager.scoreMultiplier = 1.5;
  scene.killStreak = 5;
  const target = new Target(5);
  registerPlayerAttack(scene, 'W34', 'zone-1');
  const result = resolvePlayerDamage(scene, target, {
    weaponId: 'W34', source: 'persistent-zone', attackId: 'zone-1', hitId: 'zone-1:tick-1', finalDamage: 10,
  });
  assert.equal(result.killed, true);
  assert.equal(target.destroyCalls, 1);
  assert.equal(scene.waveManager.removed, 1);
  assert.equal(scene.scoreManager.kills.basic, 1);
  assert.equal(scene.scoreManager.score, 450, '100 base × 1.5 permanent × 2 temporary × 1.5 streak');
  resolvePlayerDamage(scene, target, {
    weaponId: 'W34', source: 'persistent-zone', attackId: 'zone-1', hitId: 'zone-1:tick-2', finalDamage: 10,
  });
  assert.equal(scene.waveManager.removed, 1);
  assert.equal(scene.scoreManager.score, 450);
  const award = scene.emitted.find((e) => e.name === 'scoreAwarded')?.payload;
  assert.equal(award.weaponId, 'W34');
}

// Radius helper converges on the same resolver and deduplicates accuracy by cast ID.
{
  const scene = makeScene();
  const a = new Target(15); const b = new Target(15);
  const manager = Object.create(WeaponManager.prototype);
  manager.scene = scene;
  manager.getEnemiesInRadius = () => [a, b];
  const results = manager.damageEnemiesInRadius(0, 0, 100, 10, {
    weaponId: 'W28', source: 'persistent-zone', attackId: 'nova-1', tickId: 'nova-1:tick-1', trackAttempt: true,
  });
  assert.deepEqual(results.map((r) => r.appliedDamage), [10, 10]);
  assert.equal(scene.scoreManager.shotsFired, 1);
  assert.equal(scene.scoreManager.shotsHit, 1, 'multi-target AOE does not inflate accuracy');
}

// Boss damage uses takeDamage, returns actual damage, and duplicate lethal dispatch is guarded.
{
  const scene = makeScene();
  const sprite = new Target(999, { isBoss: true });
  const boss = {
    hp: 12, maxHP: 12, _isDead: false, sprite,
    takeDamage(amount) { this.hp = Math.max(0, this.hp - amount); if (this.hp === 0) this._isDead = true; },
  };
  scene.boss = { aaxBoss: boss };
  registerPlayerAttack(scene, 'mainGun', 'boss-shot');
  const result = resolvePlayerDamage(scene, sprite, {
    weaponId: 'mainGun', source: 'projectile', attackId: 'boss-shot', hitId: 'boss-shot:aax', finalDamage: 30,
  });
  assert.equal(result.appliedDamage, 12);
  assert.equal(result.killed, true);
  assert.equal(sprite.destroyCalls, undefined, 'boss sprite is owned by boss lifecycle');
  assert.equal(scene.emitted.filter((e) => e.name === 'combatKill').length, 1);
}

// Fire-rate rewards alter the one canonical cooldown and its derived legacy alias in the right direction.
{
  const scene = {};
  const stats = new PlayerStats(scene);
  const baseCooldown = scene.playerCooldown;
  stats.addPercent('playerCooldown', 0.10);
  assert.ok(scene.playerCooldown > baseCooldown);
  const cooldownAfterModern = scene.playerCooldown;
  stats.addPercent('playerFireRate', 0.50);
  assert.ok(scene.playerCooldown > cooldownAfterModern);
  assert.ok(scene.playerFireRate > 1);
  const observedInterval = 1000 * Math.max(0.1, 1 - scene.playerCooldown);
  assert.ok(observedInterval < 900, 'reward reduces observed weapon interval');
}

// Accuracy remains finite/meaningful with zero attempts and cannot exceed 100%.
{
  const score = new ScoreManager();
  assert.equal(score.getAccuracyRatio(), 1);
  score.recordShot('one', 'W01');
  score.recordHit('one', 'W01');
  score.recordHit('one', 'W01');
  assert.equal(score.getAccuracyRatio(), 1);
  assert.equal(score.totalHitEvents, 2);
}

// Stable target identity prevents a moving/piercing target from resolving twice.
{
  const scene = makeScene();
  const target = new Target(100);
  const context = { weaponId: 'W10', source: 'projectile', attackId: 'moving-shot', finalDamage: 10 };
  assert.equal(resolvePlayerDamage(scene, target, context).appliedDamage, 10);
  target.x += 500; target.y -= 250;
  assert.equal(resolvePlayerDamage(scene, target, context).appliedDamage, 0);
  assert.equal(target.getData('hp'), 90);
}

// Invalid targets return before attack registration, events or WeakMap access.
for (const missingTarget of [null, undefined]) {
  const scene = makeScene();
  const result = resolvePlayerDamage(scene, missingTarget, {
    weaponId: 'W10', source: 'projectile', attackId: 'missing-target', finalDamage: 10,
  });
  assert.equal(result.targetState, 'invalid');
  assert.equal(result.appliedDamage, 0);
  assert.equal(result.attribution.attackId, 'missing-target');
  assert.equal(scene.scoreManager.shotsFired, 0);
  assert.equal(scene.scoreManager.shotsHit, 0);
  assert.equal(scene.scoreManager.totalHitEvents, 0);
  assert.equal(scene.emitted.length, 0);
}

// Context-free radius calls are rejected instead of producing ghost `aoe` telemetry.
{
  const scene = makeScene();
  const manager = Object.create(WeaponManager.prototype);
  manager.scene = scene; manager.getEnemiesInRadius = () => [new Target(100)];
  assert.throws(() => manager.damageEnemiesInRadius(0, 0, 10, 5), /requires context/);
}

// Lifesteal is disabled for dead/inactive/game-over/invulnerable players.
for (const mutate of [
  (scene) => { scene.hp = 0; },
  (scene) => { scene.player.active = false; },
  (scene) => { scene.isGameOver = true; },
  (scene) => { scene.isInvulnerable = true; },
]) {
  const scene = makeScene(); scene.player.active = true; scene.playerLifeSteal = 0.5; scene.hp = 50; mutate(scene);
  const before = scene.hp;
  const result = resolvePlayerDamage(scene, new Target(100), { weaponId: 'W01', finalDamage: 10 });
  assert.equal(result.healed, 0); assert.equal(scene.hp, before);
}

// One canonical boss score award: wave 12 base 3400 × 1.5 × 2 × 1.5 = 15300.
{
  const scene = makeScene(); scene.waveManager.currentWave = 12; scene.killStreak = 5;
  scene.scoreManager.scoreMultiplier = 1.5;
  const boss = {};
  assert.equal(awardBossKill(scene, boss, 'aax'), 15300);
  assert.equal(awardBossKill(scene, boss, 'aax'), 0, 'same boss cannot score twice');
  assert.equal(scene.scoreManager.score, 15300);
  assert.equal(scene.scoreManager.kills.boss, 1);
  assert.equal(scene.emitted.filter((e) => e.name === 'scoreAwarded').length, 1);
}

// Recent-ID caches remain bounded while exact totals continue beyond capacity.
{
  const score = new ScoreManager();
  for (let i = 0; i < TELEMETRY_DEDUP_LIMIT + 200; i++) {
    score.recordShot(`shot-${i}`, 'W01'); score.recordHit(`shot-${i}`, 'W01');
  }
  assert.equal(score.shotsFired, TELEMETRY_DEDUP_LIMIT + 200);
  assert.equal(score.shotsHit, TELEMETRY_DEDUP_LIMIT + 200);
  assert.ok(score._shotIds.size <= TELEMETRY_DEDUP_LIMIT);
  assert.ok(score._hitShotIds.size <= TELEMETRY_DEDUP_LIMIT);
  const recent = `shot-${TELEMETRY_DEDUP_LIMIT + 199}`;
  assert.equal(score.recordShot(recent, 'W01'), false);
  assert.equal(score.recordHit(recent, 'W01'), false);
}

// Bounded membership evicts the oldest ID without Array.shift behavior and
// preserves recent-duplicate semantics.
{
  const ids = new BoundedIdSet(16);
  for (let i = 0; i < 17; i++) assert.equal(ids.add(`id-${i}`), true);
  assert.equal(ids.size, 16);
  assert.equal(ids.has('id-0'), false);
  assert.equal(ids.has('id-16'), true);
  assert.equal(ids.add('id-16'), false);
  assert.equal(ids.add('id-0'), true, 'evicted IDs may become new recent IDs');
  assert.equal(ids.size, 16);
  ids.clear();
  assert.equal(ids.size, 0);
}

console.log('PASS combat-resolution: central damage, kill, crit, lifesteal, score, accuracy, boss, radius, fire-rate');
