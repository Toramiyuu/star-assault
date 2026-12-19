import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';

import {
  bindSceneLifecycle,
  cleanupGameSceneResources,
  resetGameSceneRunState,
} from '../../src/scenes/GameSceneLifecycle.js';
import { triggerVictory } from '../../src/scenes/GameScenePlayer.js';
import { WaveManager, WaveState } from '../../src/systems/WaveManager.js';
import { BossManager } from '../../src/systems/BossManager.js';
import { WAVE_CONFIGS } from '../../src/config/waves.js';
import { SandboxPanel } from '../../src/ui/SandboxPanel.js';
import { VoidWalkerBoss } from '../../src/entities/VoidWalkerBoss.js';
import { AAXBoss } from '../../src/entities/AAXBoss.js';
import {
  scheduleAAXDefeatCleanup,
  triggerHornModeTransition,
} from '../../src/entities/AAXBossHornMode.js';
import { WarpRiftManager } from '../../src/systems/WarpRiftManager.js';
import { AudioManager } from '../../src/systems/AudioManager.js';
import { announcePhase, triggerPhase2Transformation } from '../../src/entities/AAXBossEffects.js';
import { DialogueOverlay } from '../../src/ui/DialogueOverlay.js';

function makeVictoryScene() {
  let delayedCalls = 0;
  const delayedTimers = [];
  const scene = {
    isGameOver: false,
    _shutdownHandled: false,
    audio: {
      playVictoryStinger() {},
      stopMusic() {},
    },
    scoreManager: {
      waveReached: 0,
      getBreakdown: () => ({}),
      addWaveClear() {},
    },
    registry: { get: () => 'test-seed' },
    upgradeManager: { getLoadout: () => ({}) },
    cameras: { main: { width: 1920, height: 1080 } },
    add: { text: () => null },
    tweens: { add() {} },
    time: {
      delayedCall() {
        delayedCalls++;
        const timer = {
          removed: false,
          remove() { this.removed = true; },
        };
        delayedTimers.push(timer);
        return timer;
      },
    },
  };
  return {
    scene,
    getDelayedCalls: () => delayedCalls,
    getRemovedCalls: () => delayedTimers.filter((timer) => timer.removed).length,
  };
}

// Campaign identity: AAX is the sole final-wave boss; Void Walker remains
// referenced by the rift implementation rather than the campaign finale.
const wave12 = WAVE_CONFIGS.find((wave) => wave.waveNum === 12);
assert.equal(wave12?.boss, 'boss_aax');
assert.ok(wave12?.bossHP > 0);

// Unified boss collision wiring includes both the base gun pool and the
// modular weapon pool used by every loadout.
{
  const playerBullets = { id: 'base-gun' };
  const weaponBullets = { id: 'weapon-manager' };
  const wiredPools = [];
  const scene = {
    playerBullets,
    weaponManager: { weaponBullets },
    physics: { add: { overlap: (pool) => wiredPools.push(pool) } },
  };
  const boss = new BossManager(scene, () => 0.5);
  boss._wireBossCollision({ sprite: { id: 'aax' }, takeDamage() {} });
  assert.deepEqual(wiredPools, [playerBullets, weaponBullets]);
}

// Two complete same-instance runs prove create-time reset, paired listener
// removal, pending-transition cancellation, and replay victory dispatch.
{
  const { scene, getDelayedCalls, getRemovedCalls } = makeVictoryScene();
  scene.events = new EventEmitter();
  globalThis.window = { __setGameHudVisible() {} };

  const startRun = () => {
    resetGameSceneRunState(scene);
    scene.isGameOver = false;
    bindSceneLifecycle(scene, function onLifecycleExit() {
      cleanupGameSceneResources(this);
    });
    scene.waveManager = new WaveManager(scene, () => 0.5);
    scene.waveManager.currentWave = 12;
    scene.narrative = { onAAXDefeat: (callback) => callback() };
    scene.bossArena = { dissolve() {}, destroy() {} };
    scene.boss = new BossManager(scene, () => 0.5);
    scene.boss._zoomRestore = () => {};
    scene.boss._restoreWorldCamera = () => {};
    scene.boss._logBossDefeat = () => {};
    scene.boss._cleanupWarning = () => {};
    scene.boss._clearFiggyGate = () => {};
    assert.equal(scene.events.listenerCount('shutdown'), 1);
    assert.equal(scene.events.listenerCount('destroy'), 1);
    scene.boss.onAAXBossDefeated();
    assert.equal(scene.waveManager.state, WaveState.VICTORY);
  };

  startRun();
  scene.events.emit('shutdown');
  assert.equal(scene.events.listenerCount('shutdown'), 0);
  assert.equal(scene.events.listenerCount('destroy'), 0);
  assert.equal(getDelayedCalls(), 1);
  assert.equal(getRemovedCalls(), 1);

  startRun();
  scene.events.emit('destroy');
  assert.equal(scene.events.listenerCount('shutdown'), 0);
  assert.equal(scene.events.listenerCount('destroy'), 0);
  assert.equal(getDelayedCalls(), 2);
  assert.equal(getRemovedCalls(), 2);
}

// The same paired binding works for Sandbox-style restart cycles and never
// leaves the unused lifecycle listener behind.
{
  const scene = { events: new EventEmitter(), _shutdownHandled: false };
  let cleanups = 0;
  const cleanup = function cleanup() {
    if (this._shutdownHandled) return;
    this._shutdownHandled = true;
    cleanups++;
  };
  for (const eventName of ['shutdown', 'destroy']) {
    scene._shutdownHandled = false;
    bindSceneLifecycle(scene, cleanup);
    scene.events.emit(eventName);
    assert.equal(scene.events.listenerCount('shutdown'), 0);
    assert.equal(scene.events.listenerCount('destroy'), 0);
  }
  assert.equal(cleanups, 2);
}

// WaveManager dispatches the real victory transition once, even if completion
// is reported twice by overlapping boss/death callbacks.
{
  const { scene, getDelayedCalls } = makeVictoryScene();
  const waves = new WaveManager(scene, () => 0.5);
  scene.waveManager = waves;
  waves.currentWave = 12;
  assert.equal(waves._enterVictory(), true);
  assert.equal(waves._enterVictory(), false);
  assert.equal(waves.state, WaveState.VICTORY);
  assert.equal(scene.isGameOver, true);
  assert.equal(getDelayedCalls(), 1);
  assert.equal(triggerVictory(scene), false);
  assert.equal(getDelayedCalls(), 1);
}

// The AAX-specific narrative callback converges on that same WaveManager path.
{
  const { scene, getDelayedCalls } = makeVictoryScene();
  const waves = new WaveManager(scene, () => 0.5);
  scene.waveManager = waves;
  waves.currentWave = 12;
  let endingCallback = null;
  scene.narrative = { onAAXDefeat: (callback) => { endingCallback = callback; } };
  scene.bossArena = { dissolve() {} };
  const boss = new BossManager(scene, () => 0.5);
  boss._zoomRestore = () => {};
  boss._restoreWorldCamera = () => {};
  boss._logBossDefeat = () => {};
  boss._cleanupWarning = () => {};
  boss._clearFiggyGate = () => {};
  boss.onAAXBossDefeated();
  boss.onAAXBossDefeated();
  assert.equal(typeof endingCallback, 'function');
  endingCallback();
  endingCallback();
  assert.equal(waves.state, WaveState.VICTORY);
  assert.equal(getDelayedCalls(), 1);
}

// The real AAX damage/death path has an independent scheduler watchdog. This
// deliberately never advances the death frame event, reproducing the live
// stalled-animation condition; the fallback still completes BossManager once.
{
  const { scene } = makeVictoryScene();
  const delayed = [];
  const frameEvents = [];
  scene.time = {
    now: 0,
    delayedCall(delay, callback) {
      const timer = { delay, callback, removed: false, remove() { this.removed = true; } };
      delayed.push(timer);
      return timer;
    },
    addEvent(config) {
      const timer = { ...config, destroyed: false, destroy() { this.destroyed = true; } };
      frameEvents.push(timer);
      return timer;
    },
  };
  scene.textures = { exists: (key) => key === 'aax-death' };
  scene.cameraFX = { triggerBloom() {}, triggerShockwave() {} };
  scene.blackboxManager = { spawnBlackbox() {} };
  scene.explosions = { play() {} };
  scene.showFloatingText = () => {};
  scene.audio = {
    playBossHit() {}, playBossDeathScream() {}, playBossDeathExplosion() {},
    playVictoryStinger() {}, stopMusic() {},
  };
  scene.scoreManager.addBossKill = () => 100;
  scene.scoreManager.score = 100;
  scene.add = {
    text: () => {
      const text = {
        y: 0, setOrigin() { return this; }, setDepth() { return this; },
        setScrollFactor() { return this; }, setScale() { return this; }, destroy() {},
      };
      return text;
    },
  };
  scene.cameras.main.shake = () => {};
  scene.cutscenePlaying = false;
  scene.narrative = {
    onAAXDefeat: (callback) => {
      scene.cutscenePlaying = true;
      callback();
    },
  };
  scene.bossArena = { dissolve() {} };
  scene.waveManager = new WaveManager(scene, () => 0.5);
  scene.waveManager.currentWave = 12;
  const manager = new BossManager(scene, () => 0.5);
  manager._zoomRestore = () => {};
  manager._restoreWorldCamera = () => {};
  manager._logBossDefeat = () => {};
  manager._cleanupWarning = () => {};
  manager._clearFiggyGate = () => {};
  scene.boss = manager;

  const sprite = {
    active: true, x: 100, y: 100, scaleX: 1, scaleY: 1,
    setTint() {}, clearTint() {}, setTexture() {}, setFrame() {}, destroy() { this.active = false; },
  };
  const aax = Object.create(AAXBoss.prototype);
  Object.assign(aax, {
    scene, bossManager: manager, random: () => 0.5, sprite,
    active: true, _isDead: false, hp: 10, maxHP: 100,
    hornModeActive: true, _furyStarted: true, activeLasers: [],
    hudBg: null, hudFill: null, hudLabel: null, aura: null,
    _alexOrbitals: [], _alexHornOrbitals: [],
    _checkPhase() {},
  });
  manager.aaxBoss = aax;
  aax.takeDamage(20);
  assert.equal(aax.active, false);
  assert.equal(frameEvents.length, 1, 'death frames scheduled but intentionally not advanced');
  assert.equal(scene.waveManager.state, WaveState.IDLE);
  const watchdog = delayed.find((timer) => timer.delay === 4000);
  assert.ok(watchdog, 'AAX Phaser watchdog scheduled but intentionally not advanced');
  // GameScene calls BossManager.update every frame even though AAX is inactive.
  manager.update(1000, 1000);
  manager.update(2000, 1000);
  manager.update(3000, 1000);
  assert.equal(scene.waveManager.state, WaveState.IDLE);
  manager.update(4000, 1000);
  assert.equal(scene.waveManager.state, WaveState.VICTORY);
  assert.equal(manager._aaxDefeatHandled, true);
  assert.equal(scene.cutscenePlaying, true, 'AAX teardown preserves finale narrative cutscene');
  const delayedBeforeLateCallbacks = delayed.length;
  assert.doesNotThrow(() => frameEvents[0].callback());
  watchdog.callback();
  assert.equal(delayed.length, delayedBeforeLateCallbacks);
  assert.equal(scene.waveManager.state, WaveState.VICTORY);
}

// Both post-animation branches own their delayed callback. Destroying AAX
// after the frame sequence but before 300ms/2000ms expiry cancels the handle;
// forcing the captured callback cannot touch the scene or queue finalization.
for (const delay of [300, 2000]) {
  const scheduled = [];
  let callbackTouches = 0;
  const scene = {
    cutscenePlaying: true,
    time: {
      delayedCall(actualDelay, callback) {
        const timer = {
          actualDelay, callback, removed: false,
          remove() { this.removed = true; },
        };
        scheduled.push(timer);
        return timer;
      },
    },
  };
  const aax = Object.create(AAXBoss.prototype);
  Object.assign(aax, {
    scene, bossManager: {}, active: false, _destroyed: false,
    activeLasers: [], _alexOrbitals: [], _alexHornOrbitals: [],
    hudBg: null, hudFill: null, hudLabel: null, aura: null, sprite: null,
  });
  scheduleAAXDefeatCleanup(aax, delay, () => { callbackTouches++; });
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0].actualDelay, delay);
  aax.destroy();
  assert.equal(scheduled[0].removed, true);
  assert.equal(scene.cutscenePlaying, true);
  const scheduledBeforeLateCallback = scheduled.length;
  scheduled[0].callback();
  assert.equal(callbackTouches, 0);
  assert.equal(scheduled.length, scheduledBeforeLateCallback);
}

// Phase announcement callbacks are AAX-owned. A tween completion captured
// before destroy cannot dereference the released scene or queue its 1200ms task.
{
  const tweenConfigs = [];
  const tweenHandles = [];
  let delayedCalls = 0;
  let textDestroyed = 0;
  const text = {
    setOrigin() { return this; }, setDepth() { return this; },
    setScrollFactor() { return this; }, setScale() { return this; },
    destroy() { textDestroyed++; },
  };
  const scene = {
    cutscenePlaying: true,
    cameras: { main: { width: 1920, height: 1080 } },
    add: { text: () => text },
    time: { delayedCall() { delayedCalls++; return { remove() {} }; } },
    tweens: {
      add(config) {
        tweenConfigs.push(config);
        const handle = {
          stopped: false, removed: false,
          stop() { this.stopped = true; }, remove() { this.removed = true; },
        };
        tweenHandles.push(handle);
        return handle;
      },
    },
  };
  const aax = Object.create(AAXBoss.prototype);
  Object.assign(aax, {
    scene, bossManager: {}, active: true, _destroyed: false,
    activeLasers: [], _alexOrbitals: [], _alexHornOrbitals: [],
    hudBg: null, hudFill: null, hudLabel: null, aura: null, sprite: null,
  });
  announcePhase(aax, 2);
  const capturedOnComplete = tweenConfigs[0].onComplete;
  aax.destroy();
  assert.equal(tweenHandles[0].stopped, true);
  assert.equal(tweenHandles[0].removed, true);
  assert.equal(textDestroyed, 1);
  assert.doesNotThrow(() => capturedOnComplete());
  assert.equal(delayedCalls, 0);
}

// The full horn transformation owns overlay/flash/text, timers, and tweens.
// Destroy before the 1000ms continuation or after flash/text creation removes
// everything; forced late callbacks cannot recreate work.
for (const advanceCreationTimers of [false, true]) {
  const objects = [];
  const timers = [];
  const tweens = [];
  let continuationCalls = 0;
  const makeObject = (kind) => {
    const object = {
      kind, destroyed: false,
      setDepth() { return this; }, setScrollFactor() { return this; },
      setOrigin() { return this; }, setAlpha() { return this; },
      destroy() { this.destroyed = true; },
    };
    objects.push(object);
    return object;
  };
  const scene = {
    cutscenePlaying: true,
    cameras: { main: { width: 1920, height: 1080, shake() {} } },
    add: {
      rectangle: () => makeObject('rectangle'),
      text: () => makeObject('text'),
    },
    time: {
      delayedCall(delay, callback) {
        const timer = {
          delay, callback, removed: false,
          remove() { this.removed = true; },
        };
        timers.push(timer);
        return timer;
      },
    },
    tweens: {
      add(config) {
        const tween = {
          config, stopped: false, removed: false,
          stop() { this.stopped = true; }, remove() { this.removed = true; },
        };
        tweens.push(tween);
        return tween;
      },
    },
  };
  const aax = Object.create(AAXBoss.prototype);
  Object.assign(aax, {
    scene, bossManager: {}, active: true, _destroyed: false,
    activeLasers: [], _alexOrbitals: [], _alexHornOrbitals: [],
    hudBg: null, hudFill: null, hudLabel: null, aura: null, sprite: null,
  });
  triggerPhase2Transformation(aax, () => { continuationCalls++; });
  if (advanceCreationTimers) {
    for (const timer of [...timers].filter((item) => item.delay === 700 || item.delay === 900)) {
      timer.callback();
    }
    assert.ok(objects.some((object) => object.kind === 'text'));
    assert.ok(objects.length >= 3, 'overlay, flash, and text created');
  }
  const timerCallbacks = timers.map((timer) => timer.callback);
  const tweenCallbacks = tweens.map((tween) => tween.config.onComplete).filter(Boolean);
  const pendingTimers = [...aax._phaseTransformation.timers];
  const pendingTweens = [...aax._phaseTransformation.tweens];
  aax.destroy();
  assert.ok(objects.every((object) => object.destroyed));
  assert.ok(pendingTimers.every((timer) => timer.removed));
  assert.ok(pendingTweens.every((tween) => tween.stopped && tween.removed));
  const objectCountAfterDestroy = objects.length;
  const timerCountAfterDestroy = timers.length;
  const tweenCountAfterDestroy = tweens.length;
  for (const callback of timerCallbacks) assert.doesNotThrow(() => callback());
  for (const callback of tweenCallbacks) assert.doesNotThrow(() => callback());
  assert.equal(objects.length, objectCountAfterDestroy);
  assert.equal(timers.length, timerCountAfterDestroy);
  assert.equal(tweens.length, tweenCountAfterDestroy);
  assert.equal(continuationCalls, 0);
}

// Real DialogueOverlay owns every infinite/slide tween and removes those
// handles before destroying targets. Replacement tokens isolate stale work.
{
  const log = [];
  const objects = [];
  const tweens = [];
  const timers = [];
  const pointerHandlers = new Set();
  const keyHandlers = new Set();
  let objectId = 0;
  const makeDisplayObject = () => {
    const id = ++objectId;
    const object = {
      id, y: 0, destroyed: 0, frame: { width: 100, height: 100 },
      setDepth() { return this; }, setScrollFactor() { return this; },
      setStrokeStyle() { return this; }, setDisplaySize() { return this; },
      setOrigin() { return this; },
      destroy() { this.destroyed++; log.push(`destroy:${id}`); },
    };
    objects.push(object);
    return object;
  };
  const scene = {
    add: {
      rectangle: makeDisplayObject,
      image: makeDisplayObject,
      text: makeDisplayObject,
    },
    textures: { exists() { return false; } },
    resources: {
      timeout(callback, delay, scope) {
        const timer = {
          delay, callback, scope, removes: 0,
          remove() { this.removes++; },
        };
        timers.push(timer);
        return timer;
      },
    },
    tweens: {
      add(config) {
        const id = tweens.length + 1;
        const tween = {
          id, config, stops: 0, removes: 0,
          stop() { this.stops++; log.push(`stop-tween:${id}`); },
          remove() { this.removes++; log.push(`remove-tween:${id}`); },
        };
        tweens.push(tween);
        return tween;
      },
    },
    time: {
      delayedCall(delay, callback) {
        const timer = {
          delay, callback, removes: 0,
          remove() { this.removes++; },
        };
        timers.push(timer);
        return timer;
      },
    },
    input: {
      once(_event, handler) { pointerHandlers.add(handler); },
      off(_event, handler) { pointerHandlers.delete(handler); },
      keyboard: {
        once(_event, handler) { keyHandlers.add(handler); },
        off(_event, handler) { keyHandlers.delete(handler); },
      },
    },
  };
  const overlay = new DialogueOverlay(scene);
  const hornOwner = {};
  overlay.show({ portrait: '', name: 'HORN', lines: ['old'], ownerToken: hornOwner });
  const oldObjects = [...objects];
  const oldTweens = [...tweens];
  const oldTimers = [...timers];
  assert.equal(oldTweens.length, 0, 'paused overlay creates no Phaser tweens');
  oldTimers.find((timer) => timer.delay === 800).callback();
  assert.equal(pointerHandlers.size, 1);
  assert.equal(keyHandlers.size, 1);
  const lateTweenCompletions = oldTweens.map((tween) => tween.config.onComplete);
  const lateTimerCallbacks = oldTimers.map((timer) => timer.callback);
  const finaleOwner = {};
  overlay.show({ portrait: '', name: 'FINALE', lines: ['new'], ownerToken: finaleOwner });
  assert.ok(oldObjects.every((object) => object.destroyed === 1));
  assert.ok(oldTimers.every((timer) => timer.removes === 1));
  assert.equal(pointerHandlers.size, 0);
  assert.equal(keyHandlers.size, 0);
  assert.equal(overlay.cancelIfOwned(hornOwner), false);
  assert.equal(overlay.isVisible(), true);
  for (const callback of lateTweenCompletions) assert.doesNotThrow(() => callback());
  for (const callback of lateTimerCallbacks) assert.doesNotThrow(() => callback());
  assert.equal(overlay.isVisible(), true);
  assert.equal(overlay._ownerToken, finaleOwner);
  const finaleTweens = tweens.slice(oldTweens.length);
  const finaleObjects = objects.slice(oldObjects.length);
  assert.equal(overlay.cancelIfOwned(finaleOwner), true);
  assert.ok(finaleTweens.every((tween) => tween.stops === 1 && tween.removes === 1));
  assert.ok(finaleObjects.every((object) => object.destroyed === 1));
  assert.equal(tweens.length, 0);
  assert.equal(overlay._objects.length, 0);
  assert.equal(overlay._graceTimer, null);
  assert.equal(overlay._autoDismissTimer, null);

  const dismissOwner = {};
  overlay.show({ portrait: '', name: 'DISMISS', lines: ['third'], ownerToken: dismissOwner });
  const dismissTweens = tweens.slice(oldTweens.length + finaleTweens.length);
  overlay.dismiss();
  assert.ok(dismissTweens.every((tween) => tween.stops === 1 && tween.removes === 1));
  const destroyOwner = {};
  overlay.show({ portrait: '', name: 'DESTROY', lines: ['fourth'], ownerToken: destroyOwner });
  const destroyTweens = tweens.slice(
    oldTweens.length + finaleTweens.length + dismissTweens.length,
  );
  overlay.destroy();
  overlay.destroy();
  assert.ok(destroyTweens.every((tween) => tween.stops === 1 && tween.removes === 1));
  assert.equal(tweens.length, 0);
  assert.equal(overlay._objects.length, 0);
  assert.equal(pointerHandlers.size, 0);
  assert.equal(keyHandlers.size, 0);
}

function makeHornTransitionHarness() {
  const objects = [];
  const timers = [];
  const tweens = [];
  let announcePhaseCalls = 0;
  let dialogueShowCalls = 0;
  let dialogueOnDismiss = null;
  let dialogueOwnerToken = null;
  let dialogueVisible = false;
  let dialogueCancelCalls = 0;
  let upgradeSelectionCalls = 0;
  const makeObject = (kind, label = '') => {
    const object = {
      kind, label, destroyed: false,
      setDepth() { return this; }, setScrollFactor() { return this; },
      setOrigin() { return this; }, setAlpha() { return this; },
      setScale() { return this; }, destroy() { this.destroyed = true; },
    };
    objects.push(object);
    return object;
  };
  const scene = {
    _shutdownHandled: false,
    cutscenePlaying: false,
    cameras: { main: { width: 1920, height: 1080, shake() {}, flash() {} } },
    audio: { playBossLaughAngry() {} },
    textures: { exists() { return true; } },
    enemyBullets: { getChildren() { return []; } },
    add: {
      rectangle: () => makeObject('rectangle'),
      text: (_x, _y, label) => makeObject('text', label),
    },
    time: {
      delayedCall(delay, callback) {
        const timer = {
          kind: 'delayed', delay, callback, fired: false, removed: false, destroyed: false,
          remove() { this.removed = true; }, destroy() { this.destroyed = true; },
        };
        timers.push(timer);
        return timer;
      },
      addEvent(config) {
        const timer = {
          kind: 'event', delay: config.delay, callback: config.callback,
          fired: false, removed: false, destroyed: false,
          remove() { this.removed = true; }, destroy() { this.destroyed = true; },
        };
        timers.push(timer);
        return timer;
      },
    },
    tweens: {
      add(config) {
        const tween = {
          config, completed: false, stopped: false, removed: false,
          stop() { this.stopped = true; }, remove() { this.removed = true; },
        };
        tweens.push(tween);
        return tween;
      },
    },
    dialogueOverlay: {
      show(options) {
        dialogueShowCalls++;
        dialogueOwnerToken = options.ownerToken ?? Symbol('test-dialogue');
        dialogueOnDismiss = options.onDismiss;
        dialogueVisible = true;
        const identity = dialogueOwnerToken;
        return {
          ownerToken: identity,
          cancel: () => this.cancelIfOwned(identity),
          isActive: () => dialogueVisible && dialogueOwnerToken === identity,
        };
      },
      cancelIfOwned(ownerToken) {
        if (!dialogueVisible || dialogueOwnerToken !== ownerToken) return false;
        dialogueCancelCalls++;
        dialogueVisible = false;
        dialogueOwnerToken = null;
        dialogueOnDismiss = null;
        return true;
      },
    },
    upgradeManager: {
      _queuedLevelUp: false,
      triggerCardSelection() { upgradeSelectionCalls++; },
    },
  };
  const sprite = {
    active: true, destroyed: false,
    setTexture() { return this; }, setScale() { return this; }, setFrame() { return this; },
    destroy() { this.destroyed = true; this.active = false; },
  };
  const aax = Object.create(AAXBoss.prototype);
  Object.assign(aax, {
    scene, bossManager: {}, sprite, active: true, _destroyed: false,
    activeLasers: [], _alexOrbitals: [], _alexHornOrbitals: [],
    hudBg: null, hudFill: null, hudLabel: null, aura: null,
    maxHP: 1000, announcePhase() { announcePhaseCalls++; }, _redrawHUDFill() {},
  });
  const fireTimer = (timer) => {
    timer.fired = true;
    timer.callback();
  };
  const completeTween = (tween) => {
    tween.completed = true;
    tween.config.onComplete?.();
  };
  const findTimer = (delay, kind = 'delayed') => timers.find(
    (timer) => timer.kind === kind && timer.delay === delay && !timer.fired,
  );
  const findTween = (predicate) => tweens.find((tween) => !tween.completed && predicate(tween.config));
  const enterContinuation = () => {
    triggerHornModeTransition(aax);
    fireTimer(findTimer(1000));
    completeTween(findTween((config) => config.duration === 800 && config.alpha === 0));
    assert.ok(aax._hornTransition);
    assert.ok(objects.some((object) => object.label === "YOU'LL BE LUCKY!"));
  };
  const completeScale = () => completeTween(findTween(
    (config) => config.duration === 350 && config.scaleX === 1,
  ));
  const startFrames = () => {
    fireTimer(findTimer(500));
    return findTimer(110, 'event');
  };
  const completeFrames = (frameTimer) => {
    for (let i = 0; i < 8; i++) frameTimer.callback();
  };
  const completeHornStart = () => {
    enterContinuation();
    completeScale();
    const frameTimer = startFrames();
    completeFrames(frameTimer);
    fireTimer(findTimer(400));
    completeTween(findTween((config) => config.duration === 300 && config.alpha === 0));
  };
  const dismissDialogue = () => {
    const onDismiss = dialogueOnDismiss;
    dialogueVisible = false;
    dialogueOwnerToken = null;
    onDismiss?.();
  };
  return {
    aax, scene, objects, timers, tweens, fireTimer, completeTween, findTimer, findTween,
    enterContinuation, completeScale, startFrames, completeFrames, completeHornStart,
    dismissDialogue,
    get announcePhaseCalls() { return announcePhaseCalls; },
    get dialogueShowCalls() { return dialogueShowCalls; },
    get dialogueOnDismiss() { return dialogueOnDismiss; },
    get dialogueOwnerToken() { return dialogueOwnerToken; },
    get dialogueVisible() { return dialogueVisible; },
    get dialogueCancelCalls() { return dialogueCancelCalls; },
    get upgradeSelectionCalls() { return upgradeSelectionCalls; },
  };
}

// The real transformation completion enters a separately owned horn transition.
// Teardown at every continuation boundary cancels its text/timers/tweens/frames,
// and captured callbacks cannot reach _startHornMode or recreate work.
for (const interruption of ['before-500', 'during-frames', 'before-400', 'during-fade']) {
  const harness = makeHornTransitionHarness();
  harness.enterContinuation();
  harness.completeScale();
  if (interruption !== 'before-500') {
    const frameTimer = harness.startFrames();
    if (interruption === 'during-frames') {
      frameTimer.callback();
      frameTimer.callback();
    } else {
      harness.completeFrames(frameTimer);
      if (interruption === 'during-fade') harness.fireTimer(harness.findTimer(400));
    }
  }
  const phaseState = harness.aax._phaseTransformation;
  const hornState = harness.aax._hornTransition;
  const pendingTimers = [...phaseState.timers, ...hornState.timers];
  const pendingTweens = [...phaseState.tweens, ...hornState.tweens];
  const callbacks = harness.timers.map((timer) => timer.callback);
  const onCompletes = harness.tweens.map((tween) => tween.config.onComplete).filter(Boolean);
  harness.aax.destroy();
  assert.ok(harness.objects.every((object) => object.destroyed));
  assert.ok(pendingTimers.every((timer) => timer.removed || timer.destroyed));
  assert.ok(pendingTweens.every((tween) => tween.stopped && tween.removed));
  const counts = [harness.objects.length, harness.timers.length, harness.tweens.length];
  for (const callback of callbacks) assert.doesNotThrow(() => callback());
  for (const onComplete of onCompletes) assert.doesNotThrow(() => onComplete());
  assert.deepEqual([harness.objects.length, harness.timers.length, harness.tweens.length], counts);
  assert.equal(harness.announcePhaseCalls, 0);
  assert.equal(harness.dialogueShowCalls, 0);
}

// Normal completion starts Horn Mode exactly once and releases transition state.
{
  const harness = makeHornTransitionHarness();
  harness.completeHornStart();
  const fade = harness.tweens.find(
    (tween) => tween.config.duration === 300 && tween.config.alpha === 0,
  );
  assert.equal(harness.aax.hornModeActive, true);
  assert.equal(harness.announcePhaseCalls, 1);
  assert.equal(harness.dialogueShowCalls, 1);
  assert.equal(harness.aax._hornTransition, null);
  assert.doesNotThrow(() => fade.config.onComplete());
  assert.equal(harness.announcePhaseCalls, 1);
  assert.equal(harness.dialogueShowCalls, 1);
  harness.aax.scene.upgradeManager._queuedLevelUp = true;
  harness.dismissDialogue();
  const upgradeTimer = harness.findTimer(800);
  assert.ok(upgradeTimer);
  harness.fireTimer(upgradeTimer);
  assert.equal(harness.upgradeSelectionCalls, 1);
  assert.doesNotThrow(() => upgradeTimer.callback());
  assert.equal(harness.upgradeSelectionCalls, 1);
  harness.aax.destroy();
}

// Destroying while the horn dialogue owns the shared overlay cancels only that
// content, releases its cutscene freeze, and leaves the late callback inert.
{
  const harness = makeHornTransitionHarness();
  harness.completeHornStart();
  const lateHornDismiss = harness.dialogueOnDismiss;
  const timerCount = harness.timers.length;
  assert.equal(harness.dialogueVisible, true);
  assert.equal(harness.scene.cutscenePlaying, true);
  harness.aax.destroy();
  assert.equal(harness.dialogueVisible, false);
  assert.equal(harness.dialogueCancelCalls, 1);
  assert.equal(harness.scene.cutscenePlaying, false);
  assert.doesNotThrow(() => lateHornDismiss());
  assert.equal(harness.timers.length, timerCount);
  assert.equal(harness.upgradeSelectionCalls, 0);
}

// Missing optional DialogueOverlay cannot softlock Horn Mode. Queued upgrades
// continue immediately once, with no dialogue-owned 800ms delay.
{
  const harness = makeHornTransitionHarness();
  delete harness.scene.dialogueOverlay;
  harness.scene.upgradeManager._queuedLevelUp = true;
  harness.completeHornStart();
  assert.equal(harness.aax.hornModeActive, true);
  assert.equal(harness.announcePhaseCalls, 1);
  assert.equal(harness.dialogueShowCalls, 0);
  assert.equal(harness.scene.cutscenePlaying, false);
  assert.equal(harness.aax.cutsceneActive, false);
  assert.equal(harness.aax._hornDialogue, null);
  assert.equal(harness.upgradeSelectionCalls, 1);
  assert.equal(harness.findTimer(800), undefined);
  const hornFade = harness.tweens.find(
    (tween) => tween.config.duration === 300 && tween.config.alpha === 0,
  );
  assert.doesNotThrow(() => hornFade.config.onComplete());
  assert.equal(harness.announcePhaseCalls, 1);
  assert.equal(harness.upgradeSelectionCalls, 1);
  harness.aax.destroy();
}

// A newer finale dialogue can replace the horn content before AAX cleanup.
// The stale horn token cannot dismiss it or release the newer cutscene freeze.
{
  const harness = makeHornTransitionHarness();
  harness.completeHornStart();
  const lateHornDismiss = harness.dialogueOnDismiss;
  const finaleOwner = {};
  harness.scene.dialogueOverlay.show({ ownerToken: finaleOwner, onDismiss() {} });
  harness.scene.cutscenePlaying = true;
  harness.aax.destroy();
  assert.equal(harness.dialogueVisible, true);
  assert.equal(harness.dialogueOwnerToken, finaleOwner);
  assert.equal(harness.dialogueCancelCalls, 0);
  assert.equal(harness.scene.cutscenePlaying, true);
  assert.doesNotThrow(() => lateHornDismiss());
  assert.equal(harness.dialogueVisible, true);
}

// A defeat inside the 800ms queued-upgrade window cancels the timer immediately,
// rather than waiting for defeat finalization.
{
  const harness = makeHornTransitionHarness();
  harness.completeHornStart();
  harness.scene.upgradeManager._queuedLevelUp = true;
  harness.dismissDialogue();
  const upgradeTimer = harness.findTimer(800);
  harness.scene.audio.playBossDeathScream = () => {};
  harness.scene.audio.playBossDeathExplosion = () => {};
  harness.scene.scoreManager = { addBossKill() { return 0; } };
  harness.scene.waveManager = { currentWave: 12 };
  harness.scene.cameraFX = { triggerBloom() {}, triggerShockwave() {} };
  harness.scene.showFloatingText = () => {};
  harness.scene.textures.exists = () => false;
  harness.aax.hp = 0;
  harness.aax.sprite.x = 100;
  harness.aax.sprite.y = 100;
  harness.aax.bossManager = { queueAAXDefeatFinalizer() {} };
  harness.aax.defeat();
  assert.ok(upgradeTimer.removed || upgradeTimer.destroyed);
  assert.doesNotThrow(() => upgradeTimer.callback());
  assert.equal(harness.upgradeSelectionCalls, 0);
}

// A captured narrative completion becomes inert after manager destruction.
{
  const { scene } = makeVictoryScene();
  let captured = null;
  scene.narrative = { onAAXDefeat: (callback) => { captured = callback; } };
  scene.bossArena = { dissolve() {} };
  scene.waveManager = new WaveManager(scene, () => 0.5);
  scene.waveManager.currentWave = 12;
  const manager = new BossManager(scene, () => 0.5);
  manager._zoomRestore = () => {};
  manager._restoreWorldCamera = () => {};
  manager._logBossDefeat = () => {};
  manager._cleanupWarning = () => {};
  manager._clearFiggyGate = () => {};
  manager.onAAXBossDefeated();
  assert.equal(typeof captured, 'function');
  manager.destroy();
  assert.doesNotThrow(() => captured());
  assert.equal(scene.waveManager.state, WaveState.IDLE);
}

// A Game -> Menu shutdown disposes run-owned resources exactly once and an
// already-stopped scene cannot erase globals installed by a later Game run.
{
  const calls = new Map();
  const disposable = (name) => ({
    destroy() { calls.set(name, (calls.get(name) ?? 0) + 1); },
  });
  globalThis.window = {
    __setGameHudVisible() {},
  };
  const scene = {
    _shutdownHandled: false,
    pauseMenu: disposable('pause'),
    sandboxPanel: disposable('sandbox'),
    boss: disposable('boss'),
    waveManager: disposable('wave'),
    weaponManager: disposable('weapons'),
    shipEvolution: disposable('evolution'),
    statLogger: disposable('stats'),
    time: { timeScale: 0.25 },
    physics: { world: { timeScale: 0.25 } },
    cameras: { main: { setZoom() {} } },
  };
  const ownedManagerKeys = [
    'minimapManager', 'edgeIndicators', 'comboCounter', 'cameraFX', 'particles',
    'bossArena', 'hazardManager', 'debrisManager', 'droneManager',
    'shieldSurfManager', 'distressManager', 'companionManager', 'beaconManager',
    'warpRiftManager', 'blackboxManager', 'weaponFusionManager',
    'timeDilationManager', 'shrineManager', 'gravityWellManager', 'lightManager',
    'raycastManager', 'perfMonitor', 'spaceStructureManager',
  ];
  for (const key of ownedManagerKeys) scene[key] = disposable(key);
  scene._pauseGameHook = () => {};
  window.__SA_ACTIVE_GAME_SCENE = scene;
  window.__pauseGame = scene._pauseGameHook;
  window.__runStats = { scene };

  assert.equal(cleanupGameSceneResources(scene), true);
  for (const key of ['pause', 'sandbox', 'boss', 'wave', 'weapons', 'evolution', 'stats']) {
    assert.equal(calls.get(key), 1, `${key} should be disposed once`);
  }
  for (const key of ownedManagerKeys) assert.equal(calls.get(key), 1, `${key} disposed once`);
  assert.equal(window.__SA_ACTIVE_GAME_SCENE, null);
  assert.equal(window.__pauseGame, null);
  assert.equal(window.__runStats, null);

  const laterScene = { id: 'later-run' };
  const laterPause = () => {};
  window.__SA_ACTIVE_GAME_SCENE = laterScene;
  window.__pauseGame = laterPause;
  assert.equal(cleanupGameSceneResources(scene), false);
  assert.equal(window.__SA_ACTIVE_GAME_SCENE, laterScene);
  assert.equal(window.__pauseGame, laterPause);
  for (const count of calls.values()) assert.equal(count, 1);
}

// Managers explicitly owned by GameScene must not also subscribe themselves
// to persistent shutdown events (the former source of double-destroy calls).
{
  const managerFiles = [
    'BlackboxManager', 'GravityWellManager', 'HazardManager', 'LightManager',
    'PerfMonitor', 'RadarManager', 'RaycastManager', 'ShieldSurfManager',
    'SpaceStructureManager', 'WarpRiftManager',
  ];
  for (const name of managerFiles) {
    const source = readFileSync(new URL(`../../src/systems/${name}.js`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /events\.(?:on|once)\(['"]shutdown['"]/, `${name} duplicates owner cleanup`);
  }
}

// Void Walker tracks every native death callback. Destroy cancels all five,
// and even forcibly invoking the captured callbacks cannot touch the dead scene.
{
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const scheduled = [];
  const cleared = new Set();
  globalThis.setTimeout = (callback, delay) => {
    const id = { callback, delay };
    scheduled.push(id);
    return id;
  };
  globalThis.clearTimeout = (id) => { cleared.add(id); };
  try {
    let sceneTouches = 0;
    const boss = Object.create(VoidWalkerBoss.prototype);
    Object.assign(boss, {
      _isDead: false,
      _destroyed: false,
      _looseTimers: [],
      sprite: {
        active: true, x: 100, y: 100, body: { enable: true },
        clearTint() {}, play() {}, removeAllListeners() {}, destroy() { this.active = false; },
      },
      scene: {
        bossArena: { dissolve() {} }, voice: { fireChatter() {} },
        scoreManager: { addBossKill: () => 0 }, waveManager: { currentWave: 12 },
        cameras: { main: { shake() { sceneTouches++; } } },
        cameraFX: { triggerBloom() {}, triggerShockwave() { sceneTouches++; } },
        audio: { playBossDeathExplosion() {} },
        explosions: { play() { sceneTouches++; } }, hud: { hideBossHP() { sceneTouches++; } },
        boss: {},
      },
    });
    boss._die();
    assert.equal(scheduled.length, 5);
    boss.destroy();
    assert.equal(cleared.size, 5);
    const touchesAfterDestroy = sceneTouches;
    for (const timer of scheduled) timer.callback();
    assert.equal(sceneTouches, touchesAfterDestroy);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
  }
}

// A queued Void Walker attack callback is also inert after destroy.
{
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const previousPhaser = globalThis.Phaser;
  let queued = null;
  globalThis.setTimeout = (callback) => { queued = callback; return 1; };
  globalThis.clearTimeout = () => {};
  globalThis.Phaser = { Animations: { Events: { ANIMATION_COMPLETE: 'complete' } } };
  try {
    let sceneTouches = 0;
    const boss = Object.create(VoidWalkerBoss.prototype);
    Object.assign(boss, {
      _isDead: false, _destroyed: false, _looseTimers: [], _isAttacking: false,
      sprite: {
        play() {}, once() {}, removeAllListeners() {}, destroy() {},
      },
      scene: { audio: { playBossAttack() { sceneTouches++; } } },
      _getPlayerPos: () => ({ x: 10, y: 10 }),
      _spawnBullet: () => { sceneTouches++; },
    });
    boss._doAttack1();
    boss.destroy();
    assert.equal(boss._isDead, true);
    assert.doesNotThrow(() => queued());
    assert.equal(sceneTouches, 0);
  } finally {
    globalThis.setTimeout = originalSetTimeout;
    globalThis.clearTimeout = originalClearTimeout;
    globalThis.Phaser = previousPhaser;
  }
}

// Rift retreat is disarmed at the shared entry/retreat centre. Leaving the
// radius arms it, and only a subsequent return can retreat.
{
  const previousPhaser = globalThis.Phaser;
  globalThis.Phaser = {
    Math: { Distance: { Between: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1) } },
    BlendModes: { ADD: 'ADD' },
  };
  try {
    let retreats = 0;
    let lastMessage = '';
    let killedTweens = 0;
    let stoppedTweens = 0;
    let removedTweens = 0;
    const player = { active: true, x: 0, y: 0 };
    const manager = Object.create(WarpRiftManager.prototype);
    manager.scene = {
      player,
      hud: { showRiftMessage(message) { lastMessage = message; } },
      textures: { exists: () => true },
      add: {
        sprite: () => ({
          active: true,
          setDepth() { return this; }, setScale() { return this; },
          setAlpha() { return this; }, setBlendMode() { return this; },
          destroy() { this.active = false; },
        }),
      },
      tweens: {
        add: () => ({ stop() { stoppedTweens++; }, remove() { removedTweens++; } }),
        killTweensOf: () => { killedTweens++; },
      },
    };
    manager._voidBullets = [];
    manager._fireVoidWalkerBurst = () => {};
    manager._updateVoidBullets = () => {};
    manager._escapeEncounter = () => { retreats++; };
    manager._encounter = {
      x: 0, y: 0, defeated: false, voidWalkerBaseY: 0, voidWalkerLastFire: 1000,
      retreatUntil: 10_000, retreatArmed: false,
      retreatPortal: { active: true, destroy() { this.active = false; } },
      voidWalker: { active: true, x: 0, y: 0, _hpLabel: null, getData: () => 800 },
    };
    manager._updateEncounter(1000, 16);
    assert.equal(retreats, 0);
    assert.equal(manager._encounter.retreatArmed, false);
    assert.match(lastMessage, /CLEAR THE PORTAL/);
    player.x = 200;
    manager._updateEncounter(1016, 16);
    assert.equal(manager._encounter.retreatArmed, true);
    assert.equal(retreats, 0);
    player.x = 0;
    manager._updateEncounter(1032, 16);
    assert.equal(retreats, 1);

    const portal = manager._createRetreatPortal(0, 0);
    assert.ok(portal._retreatTween, 'infinite retreat tween is owned by portal');
    const portalEncounter = { retreatPortal: portal };
    manager._destroyRetreatPortal(portalEncounter);
    assert.equal(portalEncounter.retreatPortal, null);
    assert.equal(killedTweens, 1);
    assert.equal(stoppedTweens, 1);
    assert.equal(removedTweens, 1);
    assert.equal(portal.active, false);
  } finally {
    globalThis.Phaser = previousPhaser;
  }
}

// Boss teardown is synchronous: no zoomTo/tween/timer work is created, even
// when an active Figgy arena must be released during scene shutdown.
{
  let zoomToCalls = 0;
  let setZoomCalls = 0;
  const scene = {
    cameras: { main: {
      zoomTo() { zoomToCalls++; },
      setZoom(value) { setZoomCalls++; assert.equal(value, 1); },
    } },
    bg: { setVisible() {} },
  };
  const manager = new BossManager(scene, () => 0.5);
  manager._figgyArena = {};
  manager.destroy();
  assert.equal(zoomToCalls, 0);
  assert.equal(setZoomCalls, 1);
}

// SandboxPanel's native polling interval is cleared on destroy.
{
  const panel = Object.create(SandboxPanel.prototype);
  panel._statsInterval = setInterval(() => {}, 60_000);
  panel._el = null;
  panel._resizeFn = null;
  panel.destroy();
  assert.equal(panel._statsInterval._destroyed, true);
}

// Music tweens are owned by AudioManager. Valid current sounds receive volume
// updates; callbacks captured before replacement/shutdown become inert.
{
  const tweenConfigs = [];
  const tweenHandles = [];
  const tracks = [];
  const makeTrack = (key) => ({
    key, volume: 0, source: null, manager: {}, mutations: 0,
    play() {}, stop() {},
    setVolume(value) { this.volume = value; this.mutations++; },
    destroy() { this.source = null; this.manager = null; this.disposed = true; },
  });
  const scene = {
    cache: { audio: { exists: () => true } },
    sound: {
      add(key) {
        const track = makeTrack(key);
        tracks.push(track);
        return track;
      },
    },
    tweens: {
      add(config) {
        tweenConfigs.push(config);
        const handle = {
          stopped: false, removed: false,
          stop() { this.stopped = true; }, remove() { this.removed = true; },
        };
        tweenHandles.push(handle);
        return handle;
      },
    },
  };
  const audio = new AudioManager();
  audio._scene = scene;
  audio.playMusic('track-one', 100);
  const staleFadeIn = tweenConfigs[0];
  staleFadeIn.targets.vol = 0.4;
  staleFadeIn.onUpdate();
  assert.equal(tracks[0].mutations, 1, 'live owned source-null track accepts volume update');

  audio.playMusic('track-two', 100);
  const mutationsBeforeStale = tracks[0].mutations;
  staleFadeIn.targets.vol = 0.8;
  assert.doesNotThrow(() => staleFadeIn.onUpdate());
  assert.equal(tracks[0].mutations, mutationsBeforeStale, 'replaced fade-in is inert');
  assert.equal(tweenHandles[0].stopped, true);
  assert.equal(tweenHandles[0].removed, true);

  const liveFadeIn = tweenConfigs.at(-1);
  liveFadeIn.targets.vol = 0.6;
  liveFadeIn.onUpdate();
  assert.equal(tracks[1].mutations, 1, 'replacement current track remains live');
  audio.stopAllMusic();
  assert.equal(tracks[1].disposed, true, 'valid source-null sound is disposed');
  const mutationsBeforeShutdown = tracks[1].mutations;
  assert.doesNotThrow(() => liveFadeIn.onUpdate());
  assert.equal(tracks[1].mutations, mutationsBeforeShutdown, 'destroyed sound callback is inert');
  assert.equal(audio._musicTweens.size, 0);
  assert.equal(audio._outgoingTracks.size, 0);
}

// Singleton loop sounds use dispose-and-recreate ownership. Repeated target
// acquisition and scene shutdown never leave stopped Phaser sounds registered.
{
  const events = new EventEmitter();
  const created = [];
  const liveByKey = new Map();
  const maxLiveByKey = new Map();
  const scene = {
    events,
    cache: { audio: { exists: () => true } },
    sound: {
      add(key, config) {
        liveByKey.set(key, (liveByKey.get(key) ?? 0) + 1);
        maxLiveByKey.set(key, Math.max(maxLiveByKey.get(key) ?? 0, liveByKey.get(key)));
        const sound = {
          key, config, source: null, manager: {}, isPlaying: false, disposed: false,
          play() { this.isPlaying = true; },
          stop() { this.isPlaying = false; },
          destroy() {
            if (this.disposed) return;
            this.disposed = true;
            this.manager = null;
            liveByKey.set(key, liveByKey.get(key) - 1);
          },
          setVolume() {},
        };
        created.push(sound);
        return sound;
      },
    },
  };
  const audio = new AudioManager();
  audio.init(scene);
  audio.setSFXVolume(0.5);

  audio.startTwinLaserHum();
  audio.startTwinLaserHum();
  assert.equal(created.filter((sound) => sound.key === 'weapon_twin_laser').length, 1);
  assert.equal(created[0].config.volume, 0.175);
  audio.stopTwinLaserHum();
  assert.equal(audio._twinLaserHum, null);
  assert.equal(liveByKey.get('weapon_twin_laser'), 0);
  assert.equal(created[0].disposed, true, 'stopped source-null hum is destroyed');

  audio.startTwinLaserHum();
  audio.playEngineHum();
  audio.playEngineHum();
  assert.equal(maxLiveByKey.get('weapon_twin_laser'), 1);
  assert.equal(maxLiveByKey.get('engine_hum'), 1);
  assert.equal(liveByKey.get('weapon_twin_laser'), 1);
  assert.equal(liveByKey.get('engine_hum'), 1);

  events.emit('shutdown');
  assert.equal(audio._twinLaserHum, null);
  assert.equal(audio._engineHum, null);
  assert.equal(audio._scene, null);
  assert.equal(liveByKey.get('weapon_twin_laser'), 0);
  assert.equal(liveByKey.get('engine_hum'), 0);
  assert.ok(created.every((sound) => sound.disposed));
}

console.log('PASS lifecycle-finale: teardown/re-entry and AAX victory are single-fire');
