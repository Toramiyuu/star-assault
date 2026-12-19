import Phaser from 'phaser';
import { RunRngService } from '../../src/systems/RunRngService.js';
import { SceneResourceRegistry } from '../../src/systems/SceneResourceRegistry.js';
import { PauseManager, PauseReason } from '../../src/systems/PauseManager.js';
import { resetGameSceneRunState } from '../../src/scenes/GameSceneLifecycle.js';
import { W23_OrbitalDrones } from '../../src/weapons/W23_OrbitalDrones.js';
import { W28_NovaBomb } from '../../src/weapons/W28_NovaBomb.js';
import { W34_InfernoTrail } from '../../src/weapons/W34_InfernoTrail.js';
import { DialogueBox } from '../../src/narrative/DialogueBox.js';
import { DialogueOverlay } from '../../src/ui/DialogueOverlay.js';
import { ShipEvolutionManager } from '../../src/systems/ShipEvolutionManager.js';
import { resetAAXPooledBullet, trackAAXBulletAnimation } from '../../src/entities/AAXBossAttacks.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const waitFor = async (predicate, timeout = 6000) => {
  const started = performance.now();
  while (!predicate()) {
    if (performance.now() - started > timeout) throw new Error('Stage 4 harness interaction timeout');
    await delay(20);
  }
};
const result = { pass: false, runs: [] };
let previousForcedCallback = null;
let previousLateCount = 0;

class LifecycleProbeScene extends Phaser.Scene {
  constructor() { super('Probe'); this.run = 0; }

  create(data = {}) {
    this.run = data.run || 1;
    resetGameSceneRunState(this);
    this.rng = new RunRngService('real-phaser-seed');
    this.resources = new SceneResourceRegistry(this);
    this.pauseManager = new PauseManager(this, this.resources);
    this.timerTicks = 0;
    this.updateTicks = 0;
    this.weaponTicks = { W23: 0, W28: 0, W34: 0 };

    if (!this.textures.exists('probe-box')) {
      const gfx = this.add.graphics().fillStyle(0x52e8ff).fillRect(0, 0, 32, 32);
      gfx.generateTexture('probe-box', 32, 32);
      gfx.generateTexture('cp_player_lv2', 32, 32);
      gfx.generateTexture('cp_player_lv3', 32, 32);
      gfx.destroy();
    }
    if (!this.textures.exists('w23_orbital_drone')) {
      const canvas = document.createElement('canvas');
      canvas.width = 36; canvas.height = 1;
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffcc44'; context.fillRect(0, 0, 36, 1);
      this.textures.addSpriteSheet('w23_orbital_drone', canvas, { frameWidth: 1, frameHeight: 1 });
    }
    this.box = this.physics.add.image(120, 180, 'probe-box').setVelocityX(90);
    this.player = this.box;
    this.playerMaxHP = 100; this.hp = 50; this.playerShield = 25;
    this.ui = this.add.text(30, 30, `REAL PHASER RUN ${this.run}`, { fontSize: '26px', color: '#ffffff' }).setInteractive();
    this.uiClicks = 0;
    this.ui.on('pointerdown', () => this.uiClicks++);

    this.timer = this.resources.addEvent({ delay: 25, loop: true, callback: () => this.timerTicks++ });
    this.resources.tween({ targets: this.box, y: 360, duration: 900, yoyo: true, repeat: -1 });
    const manager = { getCooldownMultiplier: () => 1 };
    this.weapons = [
      new W23_OrbitalDrones(this, manager, 'W23'),
      new W28_NovaBomb(this, manager, 'W28'),
      new W34_InfernoTrail(this, manager, 'W34'),
    ];
    this.weapons[0].onCreate();
    for (const weapon of this.weapons) {
      if (weapon.id === 'W23') continue;
      weapon._trackTimer(this.time.addEvent({ delay: 25, loop: true, callback: () => this.weaponTicks[weapon.id]++ }));
    }

    const beforeListeners = {
      event: this.events.listenerCount('blackboxDecoded'),
      input: this.input.listenerCount('pointerdown'),
      keyboard: this.input.keyboard.listenerCount('keydown-V'),
    };
    this._onBlackboxDecoded = () => {};
    this._onGamePointerDown = () => {};
    this._onBeaconKey = () => {};
    this.events.on('blackboxDecoded', this._onBlackboxDecoded);
    this.input.on('pointerdown', this._onGamePointerDown);
    this.input.keyboard.on('keydown-V', this._onBeaconKey);
    const afterListeners = {
      event: this.events.listenerCount('blackboxDecoded'),
      input: this.input.listenerCount('pointerdown'),
      keyboard: this.input.keyboard.listenerCount('keydown-V'),
    };
    const firstDraw = this.rng.stream('waves')();

    if (this.run === 1) this._runFirst({ beforeListeners, afterListeners, firstDraw });
    else this._runSecond({ beforeListeners, afterListeners, firstDraw, expectedDraw: data.expectedDraw });
  }

  update() { if (!this.pauseManager?.isPaused) this.updateTicks++; }

  async _runFirst(meta) {
    await delay(180);
    const before = this.snapshot();
    const user = this.pauseManager.acquire(PauseReason.USER, { userOwned: true });
    const upgrade = this.pauseManager.acquire(PauseReason.UPGRADE);
    this.ui.emit('pointerdown');
    await delay(240);
    const frozen = this.snapshot();
    user.release();
    await delay(120);
    const nested = this.snapshot();
    upgrade.release();
    await delay(220);
    const resumed = this.snapshot();

    const sandbox = this.pauseManager.acquire(PauseReason.SANDBOX_FREEZE);
    const sandboxBefore = this.snapshot();
    await delay(120);
    const sandboxFrozen = this.snapshot();
    sandbox.release();
    await delay(120);
    const sandboxResumed = this.snapshot();

    result.runs.push({ run: 1, meta, before, frozen, nested, resumed, sandboxBefore, sandboxFrozen, sandboxResumed });
    const frozenEqual = (a, b) => a.timerTicks === b.timerTicks && a.updateTicks === b.updateTicks
      && a.x === b.x && a.y === b.y && a.w23FrameSum === b.w23FrameSum
      && JSON.stringify(a.weaponTicks) === JSON.stringify(b.weaponTicks);
    result.realFreeze = frozenEqual(before, frozen) && frozenEqual(frozen, nested);
    result.userReleaseStayedPaused = nested.pause.paused && nested.pause.reasons.includes('upgrade');
    result.resumed = resumed.timerTicks > nested.timerTicks && resumed.updateTicks > nested.updateTicks
      && resumed.x !== nested.x && resumed.w23FrameSum !== nested.w23FrameSum;
    result.uiInteractive = frozen.uiClicks === 1;
    result.sandboxCoexists = sandboxFrozen.pause.reasons.includes('sandbox-freeze')
      && frozenEqual(sandboxBefore, sandboxFrozen)
      && sandboxResumed.timerTicks > sandboxFrozen.timerTicks;

    const overlayToken = this.pauseManager.acquire(PauseReason.NARRATIVE);
    const overlay = new DialogueOverlay(this);
    result.dialogueOverlay = false;
    overlay.show({ name: 'SYSTEM', lines: 'REAL POINTER INPUT', onDismiss: () => {
      result.dialogueOverlay = true;
      overlayToken.release();
    } });
    await delay(850);
    window.__STAGE4_PHASE__ = 'dialogue-overlay-input';
    await waitFor(() => result.dialogueOverlay);
    overlay.destroy();

    const boxToken = this.pauseManager.acquire(PauseReason.NARRATIVE);
    const dialogueBox = new DialogueBox(this);
    result.dialogueBox = false;
    dialogueBox.showSequence([{ char: 'SYSTEM', portrait: null, text: 'A' }], () => {
      result.dialogueBox = true;
      boxToken.release();
    });
    await delay(250);
    window.__STAGE4_PHASE__ = 'dialogue-box-input';
    await waitFor(() => result.dialogueBox);
    dialogueBox.destroy();

    const evolution = new ShipEvolutionManager(this);
    evolution.currentLevel = 2;
    evolution._pendingTargetLevel = 3;
    evolution._evolving = true;
    result.shipEvolution = false;
    evolution._onEvolutionComplete = () => { result.shipEvolution = !this.pauseManager.isPaused; };
    evolution._collectNanobots();
    await delay(450);
    window.__STAGE4_PHASE__ = 'ship-evolution-start';
    await delay(1000);
    window.__STAGE4_PHASE__ = 'ship-evolution-continue';
    await waitFor(() => result.shipEvolution);
    evolution.destroy();

    const baselineResources = this.resources.size;
    const bulletData = new Map();
    const pooledBullet = {
      active: true,
      getData: (key) => bulletData.get(key),
      setData(key, value) { bulletData.set(key, value); return this; },
    };
    let aaxBounded = true;
    for (let i = 0; i < 1000; i++) {
      resetAAXPooledBullet(pooledBullet);
      trackAAXBulletAnimation(this, pooledBullet, 16, () => {});
      if (this.resources.size !== baselineResources + 1) aaxBounded = false;
    }
    resetAAXPooledBullet(pooledBullet);
    result.aaxRegistryBounded = aaxBounded && this.resources.size === baselineResources;

    result.actualW23Loops = this.weapons[0]._orbTimers.size >= 2;

    previousLateCount = this.timerTicks;
    previousForcedCallback = this.timer.callback;
    for (const weapon of this.weapons) weapon.onDestroy();
    const teardownToken = this.pauseManager.acquire(PauseReason.UPGRADE);
    this.pauseManager.dispose();
    teardownToken.release();
    result.pausedTeardown = this.physics.world.isPaused && this.time.paused;
    this.pauseManager = null;
    this.resources.dispose();
    this.rng.dispose();
    this.scene.restart({ run: 2, expectedDraw: meta.firstDraw });
  }

  async _runSecond(meta) {
    const beforeForced = this.timerTicks;
    previousForcedCallback?.();
    const afterForced = this.timerTicks;
    await delay(100);
    const replay = this.snapshot();
    result.runs.push({ run: 2, meta, replay, previousLateCount });
    result.replayClean = Object.values(meta.beforeListeners).every((count) => count === 0)
      && Object.values(meta.afterListeners).every((count) => count === 1)
      && meta.firstDraw === meta.expectedDraw && beforeForced === afterForced
      && !replay.sceneClockPaused && !replay.physicsPaused
      && replay.timerTicks > 0 && replay.weaponTicks.W28 > 0 && replay.weaponTicks.W34 > 0;
    result.pass = result.realFreeze && result.userReleaseStayedPaused && result.resumed
      && result.uiInteractive && result.sandboxCoexists && result.dialogueOverlay
      && result.dialogueBox && result.shipEvolution && result.aaxRegistryBounded
      && result.actualW23Loops && result.pausedTeardown && result.replayClean;
    window.__STAGE4_RESULT__ = result;
    document.getElementById('report').textContent = `STAGE 4 REAL PHASER INTEGRATION: ${result.pass ? 'PASS' : 'FAIL'}\n\n${JSON.stringify(result, null, 2)}`;
  }

  snapshot() {
    return {
      timerTicks: this.timerTicks, updateTicks: this.updateTicks,
      weaponTicks: { ...this.weaponTicks }, x: Math.round(this.box.x), y: Math.round(this.box.y),
      w23FrameSum: this.weapons?.[0]?._orbs?.reduce?.((sum, orb) => sum + Number(orb.frame?.name || 0), 0) ?? 0,
      uiClicks: this.uiClicks, pause: this.pauseManager.snapshot(), resources: this.resources.report(),
      sceneClockPaused: this.time.paused, physicsPaused: this.physics.world.isPaused,
    };
  }
}

new Phaser.Game({
  type: Phaser.CANVAS, parent: 'game', width: 900, height: 520, backgroundColor: '#08192b',
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 }, debug: false } },
  scene: [LifecycleProbeScene], banner: false, audio: { noAudio: true },
});
