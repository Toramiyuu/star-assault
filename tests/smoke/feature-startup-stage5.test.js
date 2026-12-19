import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';

import {
  FEATURE_CATALOGUE,
  FEATURE_IDS,
  FEATURE_PROFILES,
  validateFeatureCatalogue,
} from '../../src/config/featureCatalogue.js';
import { FeatureGateService } from '../../src/systems/FeatureGateService.js';
import {
  DeferredStartupOrchestrator,
  installDeferredManager,
} from '../../src/systems/DeferredStartupOrchestrator.js';
import { configureGameSceneOptionalStartup } from '../../src/scenes/GameSceneOptionalStartup.js';
import { TotemManager } from '../../src/systems/TotemManager.js';
import { BlackboxManager } from '../../src/systems/BlackboxManager.js';
import { DistressManager } from '../../src/systems/DistressManager.js';

class FakeResources {
  constructor() { this.queue = []; this.cancelled = new Set(); }
  _add(kind, callback, delay = 0) {
    const handle = { kind, callback, delay };
    this.queue.push(handle);
    return handle;
  }
  raf(callback) { return this._add('raf', callback); }
  timeout(callback, delay) { return this._add('timeout', callback, delay); }
  cancel(handle) { this.cancelled.add(handle); return true; }
  runNext({ force = false } = {}) {
    const handle = this.queue.shift();
    if (!handle) return null;
    if (force || !this.cancelled.has(handle)) handle.callback();
    return handle;
  }
  runAll(limit = 100) {
    let count = 0;
    while (this.queue.length && count++ < limit) this.runNext();
    assert.ok(count < limit, 'scheduler must settle without an infinite queue');
  }
}

// Optional gameplay content cannot surface rewards whose provider is gated or
// unavailable. Legacy ungated scenes retain the original full-game catalogue.
{
  const disabledTimeScene = {
    features: new FeatureGateService({ overrides: { [FEATURE_IDS.TIME_DILATION]: false } }),
  };
  const totems = [{}, {}, {}];
  TotemManager.prototype._designateTimeDilationTotems.call({
    scene: disabledTimeScene,
    totems,
    random: () => 0.5,
  });
  assert.ok(totems.every((totem) => !totem._isTimeDilation));

  const disabledDroneScene = {
    features: new FeatureGateService({ profile: 'focused', overrides: { [FEATURE_IDS.BLACKBOXES]: true } }),
    droneManager: null,
  };
  const rewardContext = {
    scene: disabledDroneScene,
    randomShuffle: (items) => [...items].sort((a, b) => (b.type === 'drone') - (a.type === 'drone')),
    randomPick: (items) => items.find((item) => item.type === 'drone') ?? items[0],
  };
  const gatedRewards = BlackboxManager.prototype._generateRewardOptions.call(rewardContext, 3);
  assert.equal(gatedRewards.length, 7);
  assert.ok(gatedRewards.every((reward) => reward.type !== 'drone'));

  rewardContext.scene = {};
  const legacyRewards = BlackboxManager.prototype._generateRewardOptions.call(rewardContext, 3);
  assert.ok(legacyRewards.some((reward) => reward.type === 'drone'));
}

// Distress remains a complete reward loop when companions are independently
// disabled: grant a fallback payout and remove the rescued NPC.
{
  let emitted = 0, destroyed = 0, xp = 0, hudCredits = 0;
  const scene = {
    features: new FeatureGateService({
      profile: 'focused',
      overrides: { [FEATURE_IDS.DISTRESS]: true },
    }),
    companionManager: null,
    events: { emit: () => emitted++ },
    xpManager: { addXP: (amount, source) => { xp += amount; assert.equal(source, 'distressRescueFallback'); } },
    credits: 5,
    hud: { updateCredits: (credits) => { hudCredits = credits; } },
  };
  const result = DistressManager.prototype._completeRescueReward.call({ scene }, {
    weaponType: 'pulse', x: 1, y: 2,
    npcSprite: { active: true, destroy: () => destroyed++ },
  });
  assert.equal(result, 'fallback');
  assert.deepEqual({ emitted, destroyed, xp, credits: scene.credits, hudCredits }, {
    emitted: 0, destroyed: 1, xp: 250, credits: 30, hudCredits: 30,
  });

  scene.features = new FeatureGateService({
    profile: 'focused',
    overrides: { [FEATURE_IDS.DISTRESS]: true, [FEATURE_IDS.COMPANIONS]: true },
  });
  scene.companionManager = {};
  const companionResult = DistressManager.prototype._completeRescueReward.call({ scene }, {
    weaponType: 'pulse', x: 1, y: 2, npcSprite: null,
  });
  assert.equal(companionResult, 'companion');
  assert.equal(emitted, 1);
}

// Catalogue/profile contract and default parity.
{
  const validation = validateFeatureCatalogue();
  assert.equal(validation.valid, true, validation.errors.join('\n'));
  const full = new FeatureGateService();
  assert.equal(full.profile, 'full');
  assert.deepEqual(new Set(full.report().enabled), new Set(Object.keys(FEATURE_CATALOGUE)));
  assert.equal(full.report().disabled.length, 0);
  assert.deepEqual(Object.keys(FEATURE_PROFILES).sort(), ['focused', 'full', 'sandbox', 'test']);
  assert.throws(() => new FeatureGateService({ profile: 'mystery' }), /Unknown profile.*full, focused, test, sandbox/);
  assert.throws(() => new FeatureGateService({ overrides: { 'world.typo': false } }), /Unknown feature.*featureCatalogue/);
  assert.throws(() => new FeatureGateService({ overrides: { [FEATURE_IDS.CORE_COMBAT]: false } }), /Required feature.*cannot be disabled/);
  assert.throws(() => full.isEnabled('missing.feature'), /Unknown feature/);
}

// Dependency resolution is safe and explains why the child is unavailable.
{
  const gates = new FeatureGateService({ overrides: {
    [FEATURE_IDS.TOTEMS]: false,
    [FEATURE_IDS.TIME_DILATION]: true,
    [FEATURE_IDS.SHRINES]: true,
  } });
  assert.equal(gates.isEnabled(FEATURE_IDS.TOTEMS), false);
  assert.equal(gates.isEnabled(FEATURE_IDS.TIME_DILATION), false);
  assert.equal(gates.reason(FEATURE_IDS.TIME_DILATION), `dependency-disabled:${FEATURE_IDS.TOTEMS}`);
  assert.equal(gates.isEnabled(FEATURE_IDS.SHRINES), false);

  const cycleCatalogue = {
    a: { required: false, defaultEnabled: true, dependencies: ['b'] },
    b: { required: false, defaultEnabled: true, dependencies: ['a'] },
  };
  const cycleProfiles = { full: { features: { a: true, b: true } } };
  const validation = validateFeatureCatalogue(cycleCatalogue, cycleProfiles);
  assert.equal(validation.valid, false);
  assert.match(validation.errors.join(' '), /dependency cycle/);
}

// Disabled means no constructor, listener, update or scheduling side effect.
{
  const resources = new FakeResources();
  const features = new FeatureGateService({ profile: 'test' });
  const startup = new DeferredStartupOrchestrator({ resources, features, mode: 'manual' });
  let constructed = 0, listeners = 0, updates = 0;
  startup.register({ id: 'hazards', featureId: FEATURE_IDS.HAZARDS, run: () => {
    constructed++; listeners++; updates++;
  } });
  startup.start();
  startup.flush();
  assert.deepEqual({ constructed, listeners, updates }, { constructed: 0, listeners: 0, updates: 0 });
  assert.equal(startup.status('hazards'), 'disabled');
}

// Exercise the exact production GameScene wiring table. A focused run publishes
// no optional manager/listener and every gated job remains a zero-attempt skip.
{
  const optionalRefs = [
    'narrative', 'totemManager', 'shrineManager', 'gravityWellManager',
    'hazardManager', 'debrisManager', 'droneManager', 'shieldSurfManager',
    'distressManager', 'companionManager', 'beaconManager', 'warpRiftManager',
    'blackboxManager', 'weaponFusionManager', 'timeDilationManager',
    'spaceStructureManager', '_gravityLensShader', '_shieldBubbleShader',
  ];
  const events = new EventEmitter();
  const scene = {
    events,
    features: new FeatureGateService({ profile: 'focused' }),
    rng: { stream: () => { throw new Error('disabled wiring must not request RNG'); } },
    _warmDialoguePortrait: () => { throw new Error('disabled wiring must not warm portraits'); },
    _startDeferredLoads: () => { throw new Error('disabled wiring must not queue assets'); },
  };
  for (const key of optionalRefs) scene[key] = null;
  scene.startup = new DeferredStartupOrchestrator({ resources: new FakeResources(), features: scene.features, mode: 'manual' });
  configureGameSceneOptionalStartup(scene);
  scene.startup.start();
  scene.startup.flush();
  assert.ok(optionalRefs.every((key) => scene[key] === null));
  assert.equal(events.listenerCount('blackboxDecoded'), 0);
  assert.ok(scene.startup.report().jobs.every((job) => job.status === 'disabled' && job.attempts === 0));
}

// Full registration covers every optional feature except ambient loops (which
// are runtime-gated at GO) and contains each stable job ID exactly once.
{
  const features = new FeatureGateService();
  const scene = { features, events: new EventEmitter() };
  scene.startup = new DeferredStartupOrchestrator({ resources: new FakeResources(), features, mode: 'manual' });
  configureGameSceneOptionalStartup(scene);
  const jobs = scene.startup.report().jobs;
  const ids = jobs.map((job) => job.id);
  assert.equal(new Set(ids).size, ids.length);
  const registeredFeatures = new Set(jobs.map((job) => job.featureId).filter(Boolean));
  const expectedFeatures = new Set(Object.entries(FEATURE_CATALOGUE)
    .filter(([id, entry]) => !entry.required && id !== FEATURE_IDS.AMBIENT_AUDIO)
    .map(([id]) => id));
  assert.deepEqual(registeredFeatures, expectedFeatures);

  const gameSource = readFileSync(new URL('../../src/scenes/GameScene.js', import.meta.url), 'utf8');
  assert.match(gameSource, /configureGameSceneOptionalStartup\(this\)/);
  for (const className of [
    'NarrativeManager', 'TotemManager', 'ShrineManager', 'GravityWellManager',
    'HazardManager', 'DebrisManager', 'DroneManager', 'ShieldSurfManager',
    'DistressManager', 'CompanionManager', 'BeaconManager', 'WarpRiftManager',
    'BlackboxManager', 'WeaponFusionManager', 'TimeDilationManager', 'SpaceStructureManager',
  ]) {
    assert.doesNotMatch(gameSource, new RegExp(`new\\s+${className}\\s*\\(`), `${className} must stay behind production startup wiring`);
  }
}

// Exact-once dependency/priority order plus explicit incremental delays.
{
  const resources = new FakeResources();
  const features = new FeatureGateService();
  const startup = new DeferredStartupOrchestrator({ resources, features });
  const order = [];
  startup.register({ id: 'second', priority: 20, dependsOn: ['first'], run: () => order.push('second') });
  startup.register({ id: 'first', priority: 10, run: () => order.push('first') });
  startup.register({ id: 'bg-150', tier: 'background', priority: 10, delayMs: 150, run: () => order.push('bg-150') });
  startup.register({ id: 'bg-now', tier: 'background', priority: 20, run: () => order.push('bg-now') });
  startup.register({ id: 'bg-350', tier: 'background', priority: 30, delayMs: 350, run: () => order.push('bg-350') });
  assert.equal(startup.start(), true);
  assert.equal(startup.start(), false);
  resources.runAll();
  assert.deepEqual(order, ['first', 'second']);
  startup.releaseTier('background');
  assert.equal(resources.queue[0].delay, 150);
  resources.runNext();
  assert.equal(resources.queue[0].kind, 'raf');
  resources.runNext();
  assert.equal(resources.queue[0].delay, 350);
  resources.runAll();
  assert.deepEqual(order, ['first', 'second', 'bg-150', 'bg-now', 'bg-350']);
  for (const job of startup.report().jobs) assert.equal(job.attempts, 1);
  assert.equal(startup.report().ready, true);
  assert.equal(startup.report().settled, true);
}

// A failed optional manager is destroyed, never published/updated, and does not
// prevent an unrelated core-ready job from completing.
{
  const scene = { optionalManager: null };
  let destroyed = 0, updates = 0, coreReady = 0;
  const resources = new FakeResources();
  const features = new FeatureGateService();
  const startup = new DeferredStartupOrchestrator({ resources, features, mode: 'manual' });
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  startup.register({ id: 'optional-failure', run: () => installDeferredManager(
    scene,
    'optionalManager',
    () => ({ destroy: () => destroyed++, update: () => updates++ }),
    () => { throw new Error('forced init failure'); },
  ) });
  startup.register({ id: 'core-ready', priority: 200, run: () => coreReady++ });
  try { startup.flush(); } finally { console.warn = originalWarn; }
  scene.optionalManager?.update?.();
  assert.equal(scene.optionalManager, null);
  assert.equal(destroyed, 1);
  assert.equal(updates, 0);
  assert.equal(coreReady, 1);
  assert.equal(startup.status('optional-failure'), 'failed');
  assert.equal(startup.status('core-ready'), 'completed');
  assert.equal(startup.report().ready, false);
  assert.equal(startup.report().settled, true);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /optional-failure.*forced init failure/);
}

// Shutdown cancels ownership and a forcibly delivered stale callback is inert.
{
  const resources = new FakeResources();
  const features = new FeatureGateService();
  const startup = new DeferredStartupOrchestrator({ resources, features });
  let constructed = 0;
  startup.register({ id: 'late', run: () => constructed++ });
  startup.start();
  const stale = resources.queue[0];
  startup.dispose();
  assert.equal(resources.cancelled.has(stale), true);
  resources.runNext({ force: true });
  assert.equal(constructed, 0);
  assert.equal(startup.status('late'), 'cancelled');
}

// Manual flushing cannot race the scheduled callback owner.
{
  const startup = new DeferredStartupOrchestrator({
    resources: new FakeResources(),
    features: new FeatureGateService(),
  });
  startup.register({ id: 'scheduled-only', run: () => {} });
  assert.throws(() => startup.flush(), /only available in manual mode/);
  startup.dispose();
}

// Production warmup batches are individually owned. Dispose after particles,
// then force the queued icon-batch callback: no additional texture work occurs.
{
  const resources = new FakeResources();
  const features = new FeatureGateService({
    profile: 'focused',
    overrides: { [FEATURE_IDS.RUNTIME_WARMUP]: true },
  });
  let textureChecks = 0;
  const scene = {
    features,
    events: new EventEmitter(),
    rng: { stream: () => { throw new Error('disabled world job requested RNG'); } },
    textures: { exists: () => { textureChecks++; return true; } },
    _warmDialoguePortrait() {},
    _startDeferredLoads() {},
  };
  scene.startup = new DeferredStartupOrchestrator({ resources, features });
  configureGameSceneOptionalStartup(scene);
  scene.startup.start({ tiers: ['background'] });
  const first = resources.runNext();
  assert.equal(first.delay, 5500);
  assert.equal(scene.startup.status('runtime-warmup-particles'), 'completed');
  const checksAfterFirstBatch = textureChecks;
  const forcedStale = resources.queue[0];
  scene.startup.dispose();
  assert.equal(resources.cancelled.has(forcedStale), true);
  resources.runNext({ force: true });
  assert.equal(textureChecks, checksAfterFirstBatch);
  assert.equal(scene.startup.status('runtime-warmup-icons-01'), 'cancelled');

  const warmupSource = readFileSync(new URL('../../src/utils/runtimeAssetWarmup.js', import.meta.url), 'utf8');
  assert.doesNotMatch(warmupSource, /requestAnimationFrame|setTimeout|delayedCall/);
}

// Invalid tier input is rejected before any startup state changes, so callers
// can correct the request and safely retry.
{
  const resources = new FakeResources();
  const scheduled = new DeferredStartupOrchestrator({
    resources,
    features: new FeatureGateService(),
  });
  let runs = 0;
  scheduled.register({ id: 'recoverable', run: () => runs++ });
  assert.throws(() => scheduled.start({ tiers: ['unknown'] }), /Unknown tier/);
  assert.equal(scheduled.started, false);
  assert.equal(scheduled.status('recoverable'), 'registered');
  assert.equal(resources.queue.length, 0);
  assert.equal(scheduled.start(), true);
  resources.runAll();
  assert.equal(runs, 1);

  const manual = new DeferredStartupOrchestrator({
    resources: new FakeResources(),
    features: new FeatureGateService(),
    mode: 'manual',
  });
  manual.register({ id: 'manual-recoverable', run: () => runs++ });
  assert.throws(() => manual.flush({ tiers: 42 }), /iterable of tier names/);
  assert.equal(manual.started, false);
  manual.flush();
  assert.equal(manual.status('manual-recoverable'), 'completed');
}

// Cleanup failures cannot mask the original initialization error or leave a
// partially initialized manager published on the scene.
{
  const scene = { fragileManager: null };
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  try {
    assert.throws(() => installDeferredManager(
      scene,
      'fragileManager',
      () => ({ destroy: () => { throw new Error('cleanup-failure'); } }),
      () => { throw new Error('init-root-cause'); },
    ), /init-root-cause/);
  } finally {
    console.warn = originalWarn;
  }
  assert.equal(scene.fragileManager, null);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /cleanup-failure/);
}

// Same-run restart profile and override parity: the GameScene persists these
// validated inputs before lifecycle cleanup nulls the old per-run services.
{
  const persisted = {
    featureProfile: 'focused',
    featureOverrides: { [FEATURE_IDS.BEACONS]: true },
  };
  const first = new FeatureGateService({ profile: persisted.featureProfile, overrides: persisted.featureOverrides });
  const before = first.report();
  first.dispose();
  const restarted = new FeatureGateService({ profile: persisted.featureProfile, overrides: persisted.featureOverrides });
  assert.equal(restarted.profile, before.profile);
  assert.deepEqual(restarted.report().enabled, before.enabled);
  assert.deepEqual(restarted.report().disabled, before.disabled);
  const gameSource = readFileSync(new URL('../../src/scenes/GameScene.js', import.meta.url), 'utf8');
  assert.match(gameSource, /registry\.set\('featureProfile', this\.features\.profile\)/);
  assert.match(gameSource, /registry\.set\('featureOverrides', featureOverrides\)/);
  const starterSource = readFileSync(new URL('../../src/scenes/StarterSelectScene.js', import.meta.url), 'utf8');
  assert.match(starterSource, /featureProfile:\s*'full'/);
  assert.match(starterSource, /featureOverrides:\s*\{\}/);
}

// Reports are stable diagnostics, not live mutable job objects.
{
  const startup = new DeferredStartupOrchestrator({
    resources: new FakeResources(),
    features: new FeatureGateService(),
    mode: 'manual',
  });
  startup.register({ id: 'serial', run: () => {} }).flush();
  const parsed = JSON.parse(JSON.stringify(startup.report()));
  assert.equal(parsed.jobs[0].id, 'serial');
  assert.equal(parsed.jobs[0].status, 'completed');
  assert.equal(parsed.jobs[0].ready, true);
  assert.equal(parsed.counts.completed, 1);
}

console.log('Stage 5 feature-gate/deferred-startup smoke checks passed.');
