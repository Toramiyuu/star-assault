import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';

import { RunRngService } from '../../src/systems/RunRngService.js';
import { SceneResourceRegistry } from '../../src/systems/SceneResourceRegistry.js';
import { PauseManager, PauseReason } from '../../src/systems/PauseManager.js';
import { WeaponSubsystem } from '../../src/weapons/WeaponSubsystem.js';
import { W23_OrbitalDrones } from '../../src/weapons/W23_OrbitalDrones.js';
import { W28_NovaBomb } from '../../src/weapons/W28_NovaBomb.js';
import { W34_InfernoTrail } from '../../src/weapons/W34_InfernoTrail.js';
import { resetPooledWeaponBullet } from '../../src/utils/WeaponBulletPool.js';
import { resetAAXPooledBullet, trackAAXBulletAnimation } from '../../src/entities/AAXBossAttacks.js';
import { UpgradeManager } from '../../src/systems/UpgradeManager.js';
import { ScrapyardPanel } from '../../src/ui/ScrapyardPanel.js';
import { CameraFXManager } from '../../src/systems/CameraFXManager.js';
import { DialogueBox, DIALOGUE_BOX_UI_DELAYS } from '../../src/narrative/DialogueBox.js';
import { DialogueOverlay, DIALOGUE_OVERLAY_UI_DELAYS } from '../../src/ui/DialogueOverlay.js';
import { ShipEvolutionManager, SHIP_EVOLUTION_UI_DELAYS } from '../../src/systems/ShipEvolutionManager.js';
import { cleanupGameSceneResources } from '../../src/scenes/GameSceneLifecycle.js';

globalThis.Phaser = globalThis.Phaser || { BlendModes: { ADD: 'ADD' } };

function mockDisplay() {
  const object = {
    active: true, scene: {}, alpha: 1, y: 0,
    frame: { width: 100, height: 100 },
    anims: { currentAnim: null, stop() {} },
  };
  for (const method of [
    'setDepth', 'setScrollFactor', 'setAlpha', 'setDisplaySize', 'setOrigin',
    'setPosition', 'setText', 'setStrokeStyle', 'setInteractive', 'setFrame',
    'setScale', 'setTexture', 'fillStyle', 'fillRoundedRect', 'play', 'once',
  ]) object[method] = (...args) => { if (method === 'setAlpha') object.alpha = args[0]; return object; };
  object.destroy = () => { object.active = false; object.scene = null; };
  return object;
}

function deterministicSample(seed) {
  const rng = new RunRngService(seed);
  return {
    waveSpawns: Array.from({ length: 8 }, () => rng.stream('waves').int(0, 6)),
    upgradeDraw: Array.from({ length: 3 }, () => rng.stream('upgrades').int(0, 39)),
    drops: Array.from({ length: 8 }, () => rng.stream('drops/ground').chance(0.3)),
    spread: Array.from({ length: 6 }, () => rng.stream('weapons/W18').float(-Math.PI, Math.PI)),
    bossDecisions: Array.from({ length: 8 }, () => rng.stream('boss/void-walker').int(0, 2)),
  };
}

assert.deepEqual(deterministicSample('same-run'), deterministicSample('same-run'));
assert.notDeepEqual(deterministicSample('same-run'), deterministicSample('other-run'));

// Named streams are independent: cosmetic work cannot perturb gameplay.
{
  const control = new RunRngService('stream-isolation');
  const expected = [control.stream('waves')(), control.stream('waves')()];
  const candidate = new RunRngService('stream-isolation');
  const actual = [candidate.stream('waves')()];
  for (let i = 0; i < 1000; i++) candidate.stream('cosmetic/stars')();
  actual.push(candidate.stream('waves')());
  assert.deepEqual(actual, expected);
}

function makePauseScene() {
  const calls = { physicsPause: 0, physicsResume: 0, resourcePause: 0, resourceResume: 0, events: [] };
  const scene = {
    isGameOver: false,
    physics: { pause: () => calls.physicsPause++, resume: () => calls.physicsResume++ },
    events: { emit: (name, value) => calls.events.push({ name, value }) },
  };
  const resources = { pause: () => calls.resourcePause++, resume: () => calls.resourceResume++ };
  return { scene, resources, calls };
}

// Nested pause releases never resume behind a modal. Only a sole user token is resumable.
{
  const { scene, resources, calls } = makePauseScene();
  const pause = new PauseManager(scene, resources);
  const user = pause.acquire(PauseReason.USER, { userOwned: true });
  assert.equal(pause.canUserResume, true);
  const upgrade = pause.acquire(PauseReason.UPGRADE);
  assert.equal(pause.canUserResume, false);
  user.release();
  assert.equal(pause.isPaused, true);
  assert.equal(scene.upgradePaused, true);
  upgrade.release();
  assert.equal(pause.isPaused, false);
  assert.equal(scene.upgradePaused, false);
  assert.equal(calls.physicsResume, 1);
  assert.equal(upgrade.release(), false, 'release is idempotent');
}

function fakeTimedScene() {
  const timers = [];
  const tweens = [];
  const scene = {
    time: {
      delayedCall(delay, callback, args) {
        const timer = { delay, callback, args, paused: false, removed: false, remove() { this.removed = true; } };
        timers.push(timer);
        return timer;
      },
      addEvent(config) {
        const timer = { ...config, paused: false, removed: false, repeatCount: config.repeat ?? 0, remove() { this.removed = true; } };
        timers.push(timer);
        return timer;
      },
    },
    tweens: {
      add(config) {
        const listeners = {};
        const tween = { config, paused: false, removed: false, once(name, fn) { listeners[name] = fn; }, pause() { this.paused = true; }, resume() { this.paused = false; }, stop() { listeners.stop?.(); }, remove() { this.removed = true; }, finish() { listeners.complete?.(); config.onComplete?.(); } };
        tweens.push(tween);
        return tween;
      },
    },
  };
  return { scene, timers, tweens };
}

// Natural completion removes owned handles; pause/resume and dispose are idempotent.
{
  const env = fakeTimedScene();
  const resources = new SceneResourceRegistry(env.scene);
  let fired = 0;
  const timer = resources.delayedCall(10, () => fired++);
  const tween = resources.tween({ targets: {}, duration: 10 });
  assert.equal(resources.size, 2);
  resources.pause();
  assert.equal(timer.paused, true);
  assert.equal(tween.paused, true);
  resources.resume();
  timer.callback(...(timer.args || []));
  tween.finish();
  assert.equal(fired, 1);
  assert.equal(resources.size, 0);
  assert.equal(resources.dispose(), true);
  assert.equal(resources.dispose(), false);
}

// Long-burst fake-clock regression: completed handles do not grow the registry.
{
  const env = fakeTimedScene();
  const resources = new SceneResourceRegistry(env.scene);
  for (let i = 0; i < 5000; i++) resources.delayedCall(i % 50, () => {});
  assert.equal(resources.size, 5000);
  for (const timer of env.timers) timer.callback(...(timer.args || []));
  assert.equal(resources.size, 0);
}

// Forced post-shutdown callbacks are inert.
{
  const env = fakeTimedScene();
  const resources = new SceneResourceRegistry(env.scene);
  let fired = 0;
  const timer = resources.delayedCall(5, () => fired++);
  resources.dispose();
  timer.callback();
  assert.equal(fired, 0);
  assert.equal(timer.removed, true);
}

// Weapon resource tracking shrinks on natural completion/removal and teardown.
{
  const env = fakeTimedScene();
  const weapon = new WeaponSubsystem({ random: () => 0.5 }, {}, 'TEST');
  const timer = weapon._trackTimer(env.scene.time.delayedCall(1, () => {}));
  const tween = weapon._trackTween(env.scene.tweens.add({ targets: {} }));
  assert.equal(weapon._ownedTimers.size, 1);
  assert.equal(weapon._ownedTweens.size, 1);
  timer.callback();
  tween.finish();
  assert.equal(weapon._ownedTimers.size, 0);
  assert.equal(weapon._ownedTweens.size, 0);
  assert.equal(weapon._disposeOwnedResources(), true);
  assert.equal(weapon._disposeOwnedResources(), false);
}

// W23 rebuild removes every permanent per-orb loop; teardown leaves no handles.
{
  const timers = [];
  const display = () => ({
    scene: {}, active: true,
    setDepth() { return this; }, setScale() { return this; }, setBlendMode() { return this; },
    setFrame() { return this; }, destroy() { this.active = false; this.scene = null; },
  });
  const scene = {
    random: () => 0.5,
    textures: { exists: () => true },
    add: { sprite: () => display(), graphics: () => display() },
    time: { addEvent(config) { const t = { ...config, repeatCount: 0, removed: false, remove() { this.removed = true; } }; timers.push(t); return t; } },
  };
  const weapon = new W23_OrbitalDrones(scene, { getCooldownMultiplier: () => 1 }, 'W23');
  weapon.level = 1;
  weapon.getEffectiveMechanics = () => ({ count: 3 });
  weapon._buildOrbs();
  assert.equal(weapon._ownedTimers.size, 3);
  weapon._buildOrbs();
  assert.equal(weapon._ownedTimers.size, 3, 'rebuild replaces rather than accumulates loops');
  weapon.onDestroy();
  assert.equal(weapon._ownedTimers.size, 0);
  assert.ok(timers.every((timer) => timer.removed));
}

// W28/W34 completed effect handles stay bounded under repeated effects.
for (const WeaponType of [W28_NovaBomb, W34_InfernoTrail]) {
  const weapon = new WeaponType({ random: () => 0.5 }, {}, WeaponType === W28_NovaBomb ? 'W28' : 'W34');
  for (let i = 0; i < 500; i++) {
    const timer = {
      callback() {}, callbackScope: null, loop: false, repeatCount: 0,
      remove() { this.removed = true; },
    };
    weapon._trackTimer(timer);
    timer.callback();
  }
  assert.equal(weapon._ownedTimers.size, 0, `${weapon.id} completed timers stay bounded`);
  weapon.onDestroy();
}

// Pooled bullets cancel every prior checkout callback before reuse.
{
  const removed = [];
  const data = new Map();
  const bullet = {
    body: { enable: true, setVelocity() {}, setAngularVelocity() {} },
    getData: (key) => data.get(key),
    setData(key, value) { data.set(key, value); return this; },
    clearTint() { return this; }, setAlpha() { return this; }, setActive() { return this; }, setVisible() { return this; },
  };
  for (const key of ['_w01AnimTimer', '_w06AnimTimer', '_w06HomingTimer', '_w10HomingTimer', '_w10AnimTimer', '_w18AnimTimer', '_w18BounceTimer', '_w18LifetimeTimer', '_w32LifetimeTimer']) {
    data.set(key, { remove: () => removed.push(key) });
  }
  resetPooledWeaponBullet(null, bullet);
  assert.equal(removed.length, 9);
  assert.ok(removed.every((key) => data.get(key) === null));
}

// Same-instance run reset has no stream state or token contamination.
{
  const first = new RunRngService('replay');
  const firstDraws = [first.stream('waves')(), first.stream('waves')()];
  first.dispose();
  const second = new RunRngService('replay');
  assert.deepEqual([second.stream('waves')(), second.stream('waves')()], firstDraws);
}

// Gameplay-critical files must route decisions through run/weapon RNG.
for (const path of [
  'src/systems/WaveManager.js',
  'src/systems/DebrisManager.js',
  'src/systems/BlackboxManager.js',
  'src/weapons/W18_RicochetRound.js',
  'src/weapons/W28_NovaBomb.js',
  'src/entities/AAXBossAttacks.js',
]) {
  const source = readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
  assert.doesNotMatch(source, /Math\.random\(|Phaser\.Math\.(?:Between|FloatBetween)\(/, path);
}

// Escape can only open user pause when no non-user reason is active.
{
  const source = readFileSync(new URL('../../src/scenes/GameScene.js', import.meta.url), 'utf8');
  assert.match(source, /if \(this\.pauseManager\?\.isPaused\) return;/);
  assert.match(source, /PauseReason\.NARRATIVE/);
}

// Heavy cosmetic, legacy, and combat draws cannot perturb outcome streams.
{
  const expected = new RunRngService('order-isolation');
  const expectedOutcomes = {
    upgrades: Array.from({ length: 20 }, () => expected.stream('upgrades')()),
    waves: Array.from({ length: 20 }, () => expected.stream('waves')()),
    weapon: Array.from({ length: 20 }, () => expected.stream('weapons/W28')()),
    boss: Array.from({ length: 20 }, () => expected.stream('boss/figgy-kun/gameplay')()),
  };
  const noisy = new RunRngService('order-isolation');
  for (let i = 0; i < 10_000; i++) {
    noisy.stream('combat/crit')();
    noisy.stream('legacy')();
    noisy.stream('waves/cosmetic')();
    noisy.stream('weapons/W28/cosmetic')();
    noisy.stream('boss/figgy-kun/cosmetic')();
  }
  assert.deepEqual({
    upgrades: Array.from({ length: 20 }, () => noisy.stream('upgrades')()),
    waves: Array.from({ length: 20 }, () => noisy.stream('waves')()),
    weapon: Array.from({ length: 20 }, () => noisy.stream('weapons/W28')()),
    boss: Array.from({ length: 20 }, () => noisy.stream('boss/figgy-kun/gameplay')()),
  }, expectedOutcomes);
}

// UpgradeManager crit chains consume combat/crit, never upgrade offer entropy.
{
  const make = () => {
    const rng = new RunRngService('crit-upgrade-isolation');
    const scene = { rng, playerCrit: 0.5, add: {}, physics: {} };
    return { rng, manager: new UpgradeManager(scene, rng.stream('upgrades')) };
  };
  const control = make();
  const expected = Array.from({ length: 12 }, () => control.rng.stream('upgrades')());
  const noisy = make();
  for (let i = 0; i < 5000; i++) noisy.manager.rollCrit();
  assert.deepEqual(Array.from({ length: 12 }, () => noisy.rng.stream('upgrades')()), expected);
}

// Death Nova proc checks have their own combat stream and cannot perturb upgrade offers.
{
  const control = new RunRngService('death-nova-isolation');
  const expected = Array.from({ length: 12 }, () => control.stream('upgrades')());
  const rng = new RunRngService('death-nova-isolation');
  const scene = {
    rng, playerCrit: 0, playerBlastArea: 1, add: {}, physics: {},
    explosions: { play() {} },
    weaponManager: { beginAttack: () => 'nova', damageEnemiesInRadius() {} },
  };
  const manager = new UpgradeManager(scene, rng.stream('upgrades'));
  manager.deathNovaChance = 0.5;
  manager.deathNovaDamage = 10;
  for (let i = 0; i < 5000; i++) manager.checkDeathNova(0, 0);
  assert.deepEqual(Array.from({ length: 12 }, () => rng.stream('upgrades')()), expected);
}

// Actual Scrapyard offer selection is deterministic and isolated from legacy draws.
{
  const offer = (noise = false) => {
    const rng = new RunRngService('scrapyard-offers');
    if (noise) for (let i = 0; i < 2000; i++) rng.stream('legacy')();
    const scene = { rng, hp: 50, playerMaxHP: 100, input: null };
    const panel = new ScrapyardPanel(scene);
    panel._cards = [];
    panel.container = { add() {} };
    const display = () => ({
      clear() { return this; }, fillStyle() { return this; }, fillRoundedRect() { return this; },
      lineStyle() { return this; }, strokeRoundedRect() { return this; }, setOrigin() { return this; },
      setInteractive() { return this; }, setScrollFactor() { return this; }, setDepth() { return this; },
      on() { return this; }, setText() { return this; },
    });
    scene.add = { graphics: display, text: display, zone: display, rectangle: display };
    panel._drawItems(scene, 'M1', 10_000);
    return panel._lastOfferIds;
  };
  assert.deepEqual(offer(false), offer(true));
}

// Freeze-clock ownership preserves prior state and pauses only sounds it owns.
{
  const sounds = [{ isPlaying: true, isPaused: false, manager: {}, pause() { this.isPlaying = false; this.isPaused = true; }, resume() { this.isPaused = false; this.resumed = true; }, stop() { this.stopped = true; this.isPaused = false; } }];
  const activeTween = { paused: false, pause() { this.paused = true; this.pauseCalls = (this.pauseCalls || 0) + 1; }, resume() { this.paused = false; this.resumeCalls = (this.resumeCalls || 0) + 1; } };
  const prePausedTween = { paused: true, pause() { this.pauseCalls = (this.pauseCalls || 0) + 1; }, resume() { this.resumeCalls = (this.resumeCalls || 0) + 1; } };
  const calls = { pp: 0, pr: 0, rp: 0, rr: 0 };
  const scene = {
    isGameOver: false, time: { paused: false },
    physics: { world: { isPaused: false }, pause: () => calls.pp++, resume: () => calls.pr++ },
    tweens: { paused: false, getTweens: () => [activeTween, prePausedTween] },
    sound: { sounds }, events: { emit() {} },
  };
  const pause = new PauseManager(scene, { pause: () => calls.rp++, resume: () => calls.rr++ });
  const user = pause.acquire(PauseReason.USER, { userOwned: true });
  const upgrade = pause.acquire(PauseReason.UPGRADE);
  assert.equal(scene.time.paused, true);
  assert.equal(activeTween.pauseCalls, 1);
  assert.equal(prePausedTween.pauseCalls, undefined);
  user.release();
  assert.equal(scene.time.paused, true);
  upgrade.release();
  assert.equal(scene.time.paused, false);
  assert.equal(calls.pr, 1);
  assert.equal(activeTween.resumeCalls, 1);
  assert.equal(prePausedTween.resumeCalls, undefined, 'pre-paused tween remains paused');
  assert.equal(sounds[0].resumed, true);

  const victory = pause.acquire(PauseReason.VICTORY);
  assert.equal(pause.snapshot().freezeClock, false);
  assert.equal(scene.time.paused, false, 'victory UI clock remains live');
  victory.release();

  sounds[0].isPlaying = true;
  const shutdownPause = new PauseManager(scene, null);
  shutdownPause.acquire(PauseReason.USER);
  shutdownPause.dispose();
  assert.equal(sounds[0].stopped, true, 'paused one-shot is stopped rather than resumed on shutdown');
}

// A new manager on the same restarted Scene normalizes pause state left intentionally frozen by teardown.
{
  let resumes = 0;
  const scene = {
    time: { paused: false }, tweens: { paused: false, getTweens: () => [] },
    physics: {
      world: { isPaused: false },
      pause() { this.world.isPaused = true; },
      resume() { this.world.isPaused = false; resumes++; },
    },
    sound: { sounds: [] }, events: { emit() {} },
  };
  const resources = new SceneResourceRegistry(scene);
  scene.pauseManager = new PauseManager(scene, resources);
  scene.pauseManager.acquire(PauseReason.UPGRADE);
  scene.pauseManager.dispose();
  assert.equal(scene.time.paused, true);
  assert.equal(scene.physics.world.isPaused, true);
  scene.pauseManager = null;
  scene.pauseManager = new PauseManager(scene, resources);
  assert.equal(scene.time.paused, false);
  assert.equal(scene.physics.world.isPaused, false);
  assert.equal(resumes, 1);
  scene.pauseManager.dispose(); resources.dispose();
}

// Hit-stop releases only its own token and cannot resume behind an end-state owner.
{
  const calls = { pause: 0, resume: 0 };
  const scene = {
    time: { paused: false }, tweens: { paused: false, getTweens: () => [] },
    physics: { world: { isPaused: false }, pause: () => calls.pause++, resume: () => calls.resume++ },
    sound: { sounds: [] }, events: { emit() {} }, cameras: { main: {} },
  };
  scene.resources = new SceneResourceRegistry(scene);
  scene.pauseManager = new PauseManager(scene, scene.resources);
  const fx = Object.create(CameraFXManager.prototype);
  fx.scene = scene; fx._hitStopping = false;
  fx.hitStop(2);
  const gameOver = scene.pauseManager.acquire(PauseReason.GAME_OVER);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(scene.pauseManager.has(PauseReason.HIT_STOP), false);
  assert.equal(scene.pauseManager.has(PauseReason.GAME_OVER), true);
  assert.equal(calls.resume, 0);
  gameOver.release();
  assert.equal(calls.resume, 1);
  scene.pauseManager.dispose(); scene.resources.dispose();
}

// Registry hardening: already-paused additions, throw cleanup, self-cancel, and forced tween callbacks.
{
  const env = fakeTimedScene();
  const resources = new SceneResourceRegistry(env.scene);
  resources.pause();
  const pausedTimer = resources.delayedCall(1, () => {});
  assert.equal(pausedTimer.paused, true);
  resources.resume();
  const throwing = resources.delayedCall(1, () => { throw new Error('expected'); });
  assert.throws(() => throwing.callback(), /expected/);
  assert.equal(resources.size, 1, 'only the original paused timer remains');
  resources.cancel(pausedTimer);

  let complete = 0, stopped = 0;
  const tween = resources.tween({ targets: {}, onComplete: () => complete++, onStop: () => stopped++ });
  resources.dispose();
  tween.config.onComplete();
  tween.config.onStop();
  assert.equal(complete, 0);
  assert.equal(stopped, 0);
}

// Native intervals may cancel themselves without being rescheduled by callback cleanup.
{
  const resources = new SceneResourceRegistry({});
  let calls = 0;
  let handle;
  await new Promise((resolve) => {
    handle = resources.interval(() => {
      calls++;
      resources.cancel(handle);
      resolve();
    }, 1);
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(calls, 1);
  assert.equal(resources.size, 0);
  resources.dispose();
}

// UI addEvent uses the native clock, treats repeat:-1 as infinite, and cleans thrown callbacks.
{
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const callbacks = [];
  globalThis.setTimeout = (callback) => { callbacks.push(callback); return callbacks.length; };
  globalThis.clearTimeout = () => {};
  try {
    const resources = new SceneResourceRegistry({ time: { paused: true } });
    const infinite = resources.addEvent({ delay: 1, repeat: -1, callback() {} }, 'ui');
    callbacks.shift()();
    assert.equal(resources.size, 1, 'repeat:-1 remains owned after a tick');
    resources.cancel(infinite);
    callbacks.length = 0;
    const throwing = resources.addEvent({ delay: 1, callback() { throw new Error('ui expected'); } }, 'ui');
    assert.ok(throwing);
    assert.throws(() => callbacks.shift()(), /ui expected/);
    assert.equal(resources.size, 0, 'throwing finite UI event cleans ownership');
    resources.dispose();
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
}

// Gameplay RAF ownership cancels on pause, schedules once on resume, and rejects stale callbacks.
{
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancelRaf = globalThis.cancelAnimationFrame;
  const scheduled = new Map();
  let nextId = 1;
  globalThis.requestAnimationFrame = (callback) => {
    const id = nextId++;
    scheduled.set(id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = (id) => scheduled.delete(id);
  try {
    const resources = new SceneResourceRegistry({});
    let calls = 0;
    resources.raf(() => calls++);
    const stale = scheduled.get(1);
    resources.pause();
    assert.equal(scheduled.size, 0);
    resources.resume();
    assert.equal(scheduled.size, 1);
    const current = scheduled.get(2);
    stale(1);
    assert.equal(calls, 0);
    assert.equal(scheduled.size, 1, 'stale callback cannot clear the resumed frame');
    current(2);
    assert.equal(calls, 1);
    assert.equal(resources.size, 0);
    resources.dispose();
  } finally {
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCancelRaf;
  }
}

// AAX pooled animation keeps one registry-owned timer across 1,000 checkouts.
{
  const data = new Map();
  let frames = 0;
  const bullet = {
    active: true,
    getData: (key) => data.get(key),
    setData(key, value) { data.set(key, value); return this; },
  };
  const env = fakeTimedScene();
  const scene = env.scene;
  scene.resources = new SceneResourceRegistry(scene);
  for (let i = 0; i < 1000; i++) {
    resetAAXPooledBullet(bullet);
    trackAAXBulletAnimation(scene, bullet, 16, () => frames++);
    assert.equal(scene.resources.size, 1);
  }
  const stale = env.timers[0];
  stale.callback();
  assert.equal(frames, 0, 'forced stale generation cannot mutate the pooled bullet');
  const current = bullet.getData('_aaxAnimTimer');
  current.callback();
  assert.equal(frames, 1);
  bullet.active = false;
  current.callback();
  assert.equal(current.removed, true);
  assert.equal(bullet.getData('_aaxAnimTimer'), null);
  assert.equal(scene.resources.size, 0);
  scene.resources.dispose();
}

assert.deepEqual(DIALOGUE_BOX_UI_DELAYS, {
  INPUT_GRACE: 200, BLINK_FIRST: 3000, BLINK_NEXT: 5000,
  JOSE_BLINK_NEXT: 3000, UPGRADE_CONTINUATION: 300,
});
assert.deepEqual(DIALOGUE_OVERLAY_UI_DELAYS, { INPUT_GRACE: 800, AUTO_DISMISS: 60000 });
assert.deepEqual(SHIP_EVOLUTION_UI_DELAYS, {
  OVERLAY_REVEAL: 400, COLLECT_EMITTER_CLEANUP: 800,
  WEAPON_CONTINUATION: 500, PLAYER_EMITTER_CLEANUP: 1000,
});

function makeModalFlowScene() {
  const input = new EventEmitter();
  input.keyboard = new EventEmitter();
  const scene = {
    input, time: { paused: false }, sys: { isDestroyed: () => false },
    physics: {
      world: { isPaused: false },
      pause() { this.world.isPaused = true; },
      resume() { this.world.isPaused = false; },
    },
    tweens: { paused: false, getTweens: () => [] },
    sound: { sounds: [] }, events: { emit() {} },
    textures: { exists: () => false },
    anims: { exists: () => false, create() {}, generateFrameNumbers: () => [] },
    add: {
      graphics: mockDisplay, rectangle: mockDisplay, image: mockDisplay,
      text: mockDisplay, sprite: mockDisplay,
    },
  };
  scene.resources = new SceneResourceRegistry(scene);
  scene.pauseManager = new PauseManager(scene, scene.resources);
  return scene;
}

function makeControlledUiScene() {
  const scene = makeModalFlowScene();
  scene.pauseManager.dispose();
  scene.resources.dispose();
  const handles = [];
  const active = new Set();
  const resources = {
    get size() { return active.size; },
    timeout(callback, delay, scope) {
      const handle = {
        callback, delay, scope, removed: false,
        remove: () => { handle.removed = true; active.delete(handle); },
      };
      handles.push(handle); active.add(handle); return handle;
    },
    interval(callback, delay, scope) {
      const handle = {
        callback, delay, scope, removed: false,
        remove: () => { handle.removed = true; active.delete(handle); },
      };
      handles.push(handle); active.add(handle); return handle;
    },
    raf(callback, scope) {
      const handle = {
        callback, delay: 'raf', scope, removed: false,
        remove: () => { handle.removed = true; active.delete(handle); },
      };
      handles.push(handle); active.add(handle); return handle;
    },
    cancel(handle) {
      if (!active.delete(handle)) return false;
      handle.removed = true;
      return true;
    },
    pause() {}, resume() {}, dispose() { active.clear(); },
  };
  scene.resources = resources;
  scene.pauseManager = new PauseManager(scene, resources);
  return { scene, resources, handles, forceAll: () => handles.forEach((handle) => handle.callback()) };
}

// Pause ownership never overwrites domain controls such as countdown, boss gate, or transport locks.
{
  const scene = makeModalFlowScene();
  scene.controlsLocked = true;
  const countdownPause = scene.pauseManager.acquire(PauseReason.USER);
  countdownPause.release();
  assert.equal(scene.controlsLocked, true, 'prelocked countdown remains locked');

  scene.controlsLocked = false;
  const activePause = scene.pauseManager.acquire(PauseReason.USER);
  scene.controlsLocked = true;
  activePause.release();
  assert.equal(scene.controlsLocked, true, 'domain lock acquired during pause is preserved');

  const narrativePause = scene.pauseManager.acquire(PauseReason.NARRATIVE);
  scene.controlsLocked = false;
  narrativePause.release();
  assert.equal(scene.controlsLocked, false, 'latest boss/narrative domain decision is preserved');
  scene.pauseManager.dispose(); scene.resources.dispose();
}

// Production DialogueBox typewriter and pointer continuation run while narrative freezes Phaser time.
{
  const originalWindow = globalThis.window;
  const windowEvents = new EventEmitter();
  globalThis.window = {
    addEventListener: (name, fn) => windowEvents.on(name, fn),
    removeEventListener: (name, fn) => windowEvents.off(name, fn),
  };
  try {
    const scene = makeModalFlowScene();
    const token = scene.pauseManager.acquire(PauseReason.NARRATIVE);
    let completed = 0;
    const box = new DialogueBox(scene);
    box.showSequence([{ char: 'SYSTEM', portrait: null, text: 'A' }], () => {
      completed++;
      token.release();
    });
    await new Promise((resolve) => setTimeout(resolve, 240));
    assert.equal(box._tapReady, true);
    assert.equal(box._typingDone, true);
    assert.equal(box._uiContinuations.size, 0, 'normal type/grace completion shrinks owned handles');
    scene.input.emit('pointerdown');
    assert.equal(completed, 1);
    assert.equal(scene.pauseManager.isPaused, false);
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(completed, 1, 'typewriter completion is single-fire');
    box.destroy();
    assert.equal(scene.resources.size, 0);
    scene.pauseManager.dispose(); scene.resources.dispose();
  } finally {
    globalThis.window = originalWindow;
  }
}

// Dialogue normal skip, blink stop, and cleanup shrink both manager and registry ownership immediately.
{
  const controlled = makeControlledUiScene();
  const box = new DialogueBox(controlled.scene);
  box._tapReady = true;
  box._typingDone = false;
  box._fullText = 'SKIP';
  box._textObj = mockDisplay();
  box._tapHint = mockDisplay();
  box._typeTimer = box._setUiInterval(() => {}, 30);
  assert.equal(box._uiContinuations.size, 1);
  box._onTap();
  assert.equal(box._uiContinuations.size, 0, 'skip cancels typewriter ownership');
  assert.equal(controlled.resources.size, 0);

  box._idleBlinkTimer = box._setUiTimeout(() => {}, 3000);
  box._stopIdleBlink();
  assert.equal(box._uiContinuations.size, 0, 'blink stop cancels ownership');
  assert.equal(controlled.resources.size, 0);

  box._inputGraceTimer = box._setUiTimeout(() => {}, 200);
  box._cleanup();
  assert.equal(box._uiContinuations.size, 0, 'cleanup cancels grace ownership');
  assert.equal(controlled.resources.size, 0);
  box.destroy(); controlled.scene.pauseManager.dispose(); controlled.resources.dispose();
}

// Production DialogueOverlay arms real input and dismisses while Phaser time is frozen.
{
  const scene = makeModalFlowScene();
  const token = scene.pauseManager.acquire(PauseReason.NARRATIVE);
  let dismissed = 0;
  const overlay = new DialogueOverlay(scene);
  overlay.show({ name: 'SYSTEM', lines: 'Continue', onDismiss: () => {
    dismissed++;
    token.release();
  } });
  await new Promise((resolve) => setTimeout(resolve, 830));
  assert.equal(scene.input.listenerCount('pointerdown'), 1);
  scene.input.emit('pointerdown');
  assert.equal(dismissed, 1);
  assert.equal(scene.pauseManager.isPaused, false);
  overlay.destroy();
  assert.equal(scene.resources.size, 0);
  scene.pauseManager.dispose(); scene.resources.dispose();
}

// Early narrative destruction cannot attach input after its grace period.
{
  const originalWindow = globalThis.window;
  const windowEvents = new EventEmitter();
  globalThis.window = {
    addEventListener: (name, fn) => windowEvents.on(name, fn),
    removeEventListener: (name, fn) => windowEvents.off(name, fn),
  };
  try {
    const scene = makeModalFlowScene();
    const narrativeToken = scene.pauseManager.acquire(PauseReason.NARRATIVE);
    const box = new DialogueBox(scene);
    box.showSequence([{ char: 'SYSTEM', portrait: null, text: 'A' }]);
    box.destroy();
    assert.equal(scene.cutscenePlaying, false);
    if (!scene.cutscenePlaying) narrativeToken.release();
    assert.equal(scene.pauseManager.isPaused, false);
    await new Promise((resolve) => setTimeout(resolve, 230));
    assert.equal(scene.input.listenerCount('pointerdown'), 0);
    assert.equal(windowEvents.listenerCount('keydown'), 0);
    assert.equal(scene.resources.size, 0);
    scene.pauseManager.dispose(); scene.resources.dispose();
  } finally {
    globalThis.window = originalWindow;
  }
}

// Dialogue destruction invalidates queued upgrade continuations and cannot open cards late.
{
  const controlled = makeControlledUiScene();
  let cardOpens = 0;
  controlled.scene.upgradeManager = {
    _queuedWeaponSelection: false,
    _queuedLevelUp: true,
    triggerCardSelection: () => cardOpens++,
  };
  const box = new DialogueBox(controlled.scene);
  controlled.scene.cutscenePlaying = true;
  box._fireQueuedUpgrades();
  assert.equal(controlled.resources.size, 1);
  box.destroy();
  assert.equal(controlled.resources.size, 0);
  controlled.forceAll();
  assert.equal(cardOpens, 0);
  assert.equal(controlled.scene.cutscenePlaying, false);
  controlled.scene.pauseManager.dispose(); controlled.resources.dispose();
}

// Production ShipEvolution collection reveals and dismisses through the UI clock.
{
  const scene = makeModalFlowScene();
  const manager = new ShipEvolutionManager(scene);
  manager._pendingTargetLevel = 2;
  manager._evolving = true;
  let revealed = 0, completed = 0;
  manager._showEvolutionOverlay = () => { revealed++; };
  manager._spawnPlayerBurst = () => {};
  manager._onEvolutionComplete = () => { completed++; };
  manager._collectNanobots();
  assert.equal(scene.pauseManager.has(PauseReason.MODAL), true);
  await new Promise((resolve) => setTimeout(resolve, 430));
  assert.equal(revealed, 1);
  manager._dismissOverlay();
  assert.equal(completed, 1);
  assert.equal(scene.pauseManager.isPaused, false);
  manager.destroy(); scene.pauseManager.dispose(); scene.resources.dispose();
}

// Active upgrade teardown invalidates pause ownership before child destroy and never resumes.
{
  let resumes = 0;
  const scene = makeModalFlowScene();
  scene.physics.resume = () => { resumes++; scene.physics.world.isPaused = false; };
  scene.rng = new RunRngService('upgrade-shutdown');
  scene.upgradeManager = new UpgradeManager(scene, scene.rng.stream('upgrades'));
  scene.upgradeManager._acquireUpgradePause();
  assert.equal(scene.pauseManager.has(PauseReason.UPGRADE), true);
  cleanupGameSceneResources(scene);
  assert.equal(resumes, 0);
  assert.equal(scene.upgradeManager, null);
  assert.equal(scene.pauseManager, null);

  const sandboxSource = readFileSync(new URL('../../src/scenes/SandboxScene.js', import.meta.url), 'utf8');
  const shutdownSource = sandboxSource.slice(sandboxSource.indexOf('shutdown()'));
  assert.ok(shutdownSource.indexOf('this.pauseManager?.dispose?.()') < shutdownSource.indexOf('this.sandboxPanel.destroy()'));
}

// Early evolution destruction cancels its reveal and cannot resurrect the modal.
{
  const scene = makeModalFlowScene();
  const manager = new ShipEvolutionManager(scene);
  manager._pendingTargetLevel = 2;
  manager._evolving = true;
  let revealed = 0;
  manager._showEvolutionOverlay = () => { revealed++; };
  manager._collectNanobots();
  manager.destroy();
  await new Promise((resolve) => setTimeout(resolve, 430));
  assert.equal(revealed, 0);
  assert.equal(scene.resources.size, 0);
  scene.pauseManager.dispose(); scene.resources.dispose();
}

// ShipEvolution owns and invalidates every later UI continuation phase.
{
  const originalDocument = globalThis.document;
  globalThis.document = { getElementById: () => null };
  try {
    // Overlay entrance RAF is canceled and generation-inert after destruction.
    const entrance = makeControlledUiScene();
    let entranceAdds = 0, entranceRemoves = 0;
    const entranceOverlay = {
      style: { opacity: 'initial' },
      classList: { add: () => entranceAdds++ },
      remove: () => entranceRemoves++,
    };
    const entranceManager = new ShipEvolutionManager(entrance.scene);
    entranceManager._overlay = entranceOverlay;
    entranceManager._scheduleOverlayEntrance(entranceOverlay);
    assert.equal(entranceManager._uiRafs.size, 1);
    assert.equal(entrance.resources.size, 1);
    entranceManager.destroy();
    assert.equal(entrance.resources.size, 0);
    entrance.forceAll();
    assert.equal(entranceAdds, 0);
    assert.equal(entranceOverlay.style.opacity, 'initial');
    assert.equal(entranceRemoves, 1);

    // Missing-transition completion cannot mutate the ship after destruction.
    const missing = makeControlledUiScene();
    missing.scene.audio = {};
    missing.scene.hp = 77;
    const missingManager = new ShipEvolutionManager(missing.scene);
    missingManager.currentLevel = 1;
    missingManager._playTransition({}, {}, 2);
    assert.equal(missing.handles.at(-1).delay, 900);
    missingManager.destroy();
    assert.equal(missing.resources.size, 0);
    missing.forceAll();
    assert.equal(missingManager.currentLevel, 1);
    assert.equal(missing.scene.hp, 77);

    // Post-completion 450ms weapon handoff cannot run after destruction.
    const postComplete = makeControlledUiScene();
    postComplete.scene.audio = {};
    postComplete.scene.playerMaxHP = 100;
    let postHandoffs = 0;
    const postManager = new ShipEvolutionManager(postComplete.scene);
    postManager._dismissOverlayAndShowWeapons = () => postHandoffs++;
    postManager._completeEvolution(2, 1);
    assert.equal(postComplete.handles.at(-1).delay, 450);
    postManager.destroy();
    postComplete.forceAll();
    assert.equal(postHandoffs, 0);
    assert.equal(postComplete.resources.size, 0);

    // Fade and 500ms card handoff cannot remove twice, override, open, or complete late.
    const handoff = makeControlledUiScene();
    let overlayRemoves = 0, cardOpens = 0, completions = 0;
    const originalOnCardSelected = () => {};
    handoff.scene.upgradeManager = {
      onCardSelected: originalOnCardSelected,
      triggerWeaponOnlySelection: () => cardOpens++,
      cardUI: { active: true },
    };
    const handoffManager = new ShipEvolutionManager(handoff.scene);
    handoffManager.currentLevel = 2;
    handoffManager._pendingTargetLevel = 2;
    handoffManager._transitionContext = { fromLevel: 1, toLevel: 2 };
    handoffManager._evolving = true;
    handoffManager._spawnPlayerBurst = () => {};
    handoffManager._onEvolutionComplete = () => completions++;
    handoffManager._overlay = {
      classList: { remove() {}, add() {} },
      remove: () => overlayRemoves++,
    };
    handoffManager._dismissOverlayAndShowWeapons();
    assert.deepEqual(handoff.handles.slice(-2).map((handle) => handle.delay), [400, 500]);
    handoffManager.destroy();
    assert.equal(overlayRemoves, 1);
    handoff.forceAll();
    assert.equal(overlayRemoves, 1);
    assert.equal(cardOpens, 0);
    assert.equal(completions, 0);
    assert.equal(handoff.scene.upgradeManager.onCardSelected, originalOnCardSelected);
    assert.equal(handoff.resources.size, 0);
  } finally {
    globalThis.document = originalDocument;
  }
}

console.log('Stage 4 lifecycle/RNG smoke checks passed.');
