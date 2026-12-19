import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RuntimeAssetDeliveryService, isInitialAssetKey } from '../../src/systems/RuntimeAssetDeliveryService.js';
import { DeferredStartupOrchestrator } from '../../src/systems/DeferredStartupOrchestrator.js';
import { FeatureGateService } from '../../src/systems/FeatureGateService.js';
import manifest from '../../src/config/runtime-asset-manifest.json' with { type: 'json' };

class FakeResources {
  constructor() { this.queue = []; }
  raf(callback) { const handle = { callback }; this.queue.push(handle); return handle; }
  timeout(callback) { const handle = { callback }; this.queue.push(handle); return handle; }
  cancel(handle) { this.queue = this.queue.filter((entry) => entry !== handle); }
  runNext() { this.queue.shift()?.callback(); }
}

// Initial capture sends only menu/starter-critical keys to Phaser and restores
// the exact loader methods afterward.
{
  const calls = [];
  const loader = {
    image(key, url) { calls.push(['image', key, url]); return this; },
    audio(key, url) { calls.push(['audio', key, url]); return this; },
    spritesheet(key, url, config) { calls.push(['spritesheet', key, url, config]); return this; },
  };
  const originals = { image: loader.image, audio: loader.audio, spritesheet: loader.spritesheet };
  const service = new RuntimeAssetDeliveryService();
  const restore = service.captureInitial(loader);
  loader.image('cp_player_lv1', 'assets/ship.webp');
  loader.audio('music_menu', 'assets/menu.mp3');
  loader.image('world_hazard', 'assets/hazard.webp');
  restore();
  assert.equal(calls.length, 2);
  assert.equal(service.report().deferredDefinitions, 1);
  assert.equal(service.initial.queued, 2);
  assert.equal(loader.image, originals.image);
  assert.equal(loader.audio, originals.audio);
  assert.equal(loader.spritesheet, originals.spritesheet);

  const queued = [];
  const scene = {
    load: {
      image: (...args) => queued.push(['image', ...args]),
      audio: (...args) => queued.push(['audio', ...args]),
      spritesheet: (...args) => queued.push(['spritesheet', ...args]),
    },
    textures: { exists: () => false },
    cache: { audio: { exists: () => false } },
  };
  assert.equal(service.queueRun(scene), 1);
  assert.equal(service.run.status, 'loading');
  service.markRunProgress(0.5);
  service.markRunFailed({ key: 'world_hazard', src: 'assets/hazard.webp', type: 'image' });
  service.markRunLoaded();
  assert.equal(service.run.status, 'failed');
  assert.equal(service.run.failed[0].key, 'world_hazard');
  assert.equal(service.report().run.failed[0].url, 'assets/hazard.webp');
}

// The generated manifest is an explicit, disjoint, source-only allow-list.
{
  assert.equal(manifest.version, 1);
  const seen = new Set();
  for (const [tier, files] of Object.entries(manifest.tiers)) {
    for (const file of files) {
      assert.ok(!seen.has(file), `${file} appears in more than one tier (latest ${tier})`);
      seen.add(file);
      assert.doesNotMatch(file, /\.(?:ai|psd|zip|rar|7z|gif|b64|scml)$/i);
    }
  }
  assert.equal(seen.size, manifest.files.length);
  assert.deepEqual([...seen].sort(), [...manifest.files].sort());
  assert.ok(manifest.bytes.initial <= manifest.budgets.initialTransferBytes);
  assert.ok(manifest.bytes.total <= manifest.budgets.totalPackageBytes);
  for (const tier of Object.keys(manifest.tiers)) {
    assert.ok(manifest.decodedImageBytes[tier] <= manifest.budgets.decodedImageBytes[tier]);
    assert.ok(manifest.maxTextureDimension[tier] <= manifest.budgets.maxTextureDimension);
  }
  assert.equal(isInitialAssetKey('cp_player_lv1'), true);
  assert.equal(isInitialAssetKey('figgykun_normal'), false);
  assert.equal(isInitialAssetKey('wicon_W01'), false);
  assert.ok(manifest.tiers.initial.includes('assets/audio/music/menu.mp3'));
  assert.ok(manifest.tiers.run.some((file) => file.startsWith('assets/runtime/upgrade-icons/')));
  assert.ok(!manifest.files.some((file) => file.startsWith('assets/upgrade-icons/')));
}

// Initial entry stays route-lazy: production gameplay/Sandbox scene classes are
// reachable only through dynamic imports.
{
  const main = readFileSync(new URL('../../src/main.js', import.meta.url), 'utf8');
  const bundles = readFileSync(new URL('../../src/sceneBundles.js', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /from ['"].*(GameScene|SandboxScene|StarterSelectScene|PrologueScene)/);
  assert.match(main, /scene:\s*\[BootScene, PreloadScene, MenuScene\]/);
  assert.match(bundles, /import\('\.\/scenes\/GameScene\.js'\)/);
  assert.match(bundles, /import\('\.\/scenes\/SandboxScene\.js'\)/);
}

// Promise-returning delivery jobs remain running until settlement and preserve
// the scheduler's serial ordering for dependent/subsequent work.
{
  const resources = new FakeResources();
  const startup = new DeferredStartupOrchestrator({
    resources,
    features: new FeatureGateService(),
  });
  let resolveDelivery;
  let afterRuns = 0;
  startup.register({ id: 'async-delivery', priority: 1, run: () => new Promise((resolve) => { resolveDelivery = resolve; }) });
  startup.register({ id: 'after-delivery', priority: 2, dependsOn: ['async-delivery'], run: () => afterRuns++ });
  startup.start();
  resources.runNext();
  assert.equal(startup.status('async-delivery'), 'running');
  assert.equal(resources.queue.length, 0);
  assert.equal(afterRuns, 0);
  resolveDelivery();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(startup.status('async-delivery'), 'completed');
  assert.equal(resources.queue.length, 1);
  resources.runNext();
  assert.equal(startup.status('after-delivery'), 'completed');
  assert.equal(afterRuns, 1);

  const manual = new DeferredStartupOrchestrator({
    resources: new FakeResources(),
    features: new FeatureGateService(),
    mode: 'manual',
  });
  let resolveManual;
  let manualDependentRuns = 0;
  manual.register({ id: 'manual-async', run: () => new Promise((resolve) => { resolveManual = resolve; }) });
  manual.register({ id: 'manual-dependent', dependsOn: ['manual-async'], run: () => manualDependentRuns++ });
  manual.flush();
  assert.equal(manual.status('manual-async'), 'running');
  assert.equal(manual.status('manual-dependent'), 'pending');
  resolveManual();
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(manual.status('manual-async'), 'completed');
  assert.equal(manual.status('manual-dependent'), 'completed');
  assert.equal(manualDependentRuns, 1);
}

console.log('Stage 6 runtime asset delivery and manifest checks passed.');
