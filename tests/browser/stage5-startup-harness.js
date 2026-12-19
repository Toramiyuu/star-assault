import Phaser from 'phaser';
import { FEATURE_IDS } from '../../src/config/featureCatalogue.js';
import { FeatureGateService } from '../../src/systems/FeatureGateService.js';
import { DeferredStartupOrchestrator } from '../../src/systems/DeferredStartupOrchestrator.js';
import { SceneResourceRegistry } from '../../src/systems/SceneResourceRegistry.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const result = { pass: false, runs: [] };
let staleExecutions = 0;

class StartupProbe extends Phaser.Scene {
  constructor() { super('StartupProbe'); }

  create(data = {}) {
    this._cleaned = false;
    this.runNumber = data.runNumber || 1;
    this.order = [];
    this.disabledConstruction = 0;
    this.resources = new SceneResourceRegistry(this);
    this.features = new FeatureGateService({
      profile: 'focused',
      overrides: {
        [FEATURE_IDS.BEACONS]: true,
        [FEATURE_IDS.DEBRIS]: true,
        [FEATURE_IDS.DRONES]: true,
      },
    });
    this.startup = new DeferredStartupOrchestrator({ resources: this.resources, features: this.features });
    this.add.text(28, 28, 'PLAYER / HUD READY SYNCHRONOUSLY', { color: '#ffffff', fontSize: '24px' });
    this.add.rectangle(450, 250, 180, 80, 0x14365a).setStrokeStyle(3, 0x45ffd0);
    this.add.text(450, 250, `RUN ${this.runNumber}`, { color: '#45ffd0', fontSize: '34px' }).setOrigin(0.5);

    this.startup.register({ id: 'disabled-hazards', featureId: FEATURE_IDS.HAZARDS, run: () => this.disabledConstruction++ });
    this.startup.register({ id: 'beacons', featureId: FEATURE_IDS.BEACONS, priority: 10, run: () => {
      this.order.push('beacons');
      this._beaconKey = () => {};
      this.input.keyboard.on('keydown-V', this._beaconKey);
    } });
    this.startup.register({ id: 'debris', featureId: FEATURE_IDS.DEBRIS, priority: 20, run: () => {
      this.order.push('debris');
      this.add.rectangle(380, 360, 28, 28, 0xffcc55);
    } });
    this.startup.register({ id: 'drones', featureId: FEATURE_IDS.DRONES, priority: 30, dependsOn: ['debris'], run: () => {
      this.order.push('drones');
      this.add.circle(520, 360, 18, 0x55ccff);
    } });
    this.startup.register({ id: 'contained-failure', priority: 40, run: () => { throw new Error('browser-forced-optional-failure'); } });
    this.startup.register({ id: 'background-ready', tier: 'background', priority: 10, delayMs: 80, run: () => this.order.push('background-ready') });
    this.startup.register({
      id: 'cancel-on-restart', tier: 'background', priority: 20,
      delayMs: this.runNumber === 1 ? 700 : 3000,
      run: () => { staleExecutions++; this.order.push('STALE'); },
    });
    this.startup.start({ tiers: ['interactive'] });
    this.startup.releaseTier('background');
    this.events.once('shutdown', () => this.cleanupRun());
    this.events.once('destroy', () => this.cleanupRun());
    this.finishRun();
  }

  async finishRun() {
    await sleep(this.runNumber === 1 ? 250 : 950);
    const snapshot = {
      run: this.runNumber,
      order: [...this.order],
      disabledConstruction: this.disabledConstruction,
      featureProfile: this.features.report().profile,
      disabledHazards: !this.features.isEnabled(FEATURE_IDS.HAZARDS),
      beaconListeners: this.input.keyboard.listenerCount('keydown-V'),
      startup: this.startup.report(),
    };
    result.runs.push(snapshot);
    if (this.runNumber === 1) {
      this.scene.restart({ runNumber: 2 });
      return;
    }
    const [first, second] = result.runs;
    const expectedOrder = ['beacons', 'debris', 'drones', 'background-ready'];
    result.pass = JSON.stringify(first.order) === JSON.stringify(expectedOrder)
      && JSON.stringify(second.order) === JSON.stringify(expectedOrder)
      && first.disabledConstruction === 0 && second.disabledConstruction === 0
      && first.disabledHazards && second.disabledHazards
      && first.beaconListeners === 1 && second.beaconListeners === 1
      && first.startup.counts.failed === 1 && second.startup.counts.failed === 1
      && result.firstCancelledStatus === 'cancelled'
      && staleExecutions === 0;
    result.staleExecutions = staleExecutions;
    window.__STAGE5_RESULT__ = result;
    document.getElementById('report').textContent = `STAGE 5 REAL PHASER STARTUP: ${result.pass ? 'PASS' : 'FAIL'}\n\n${JSON.stringify(result, null, 2)}`;
  }

  cleanupRun() {
    if (this._cleaned) return;
    this._cleaned = true;
    if (this._beaconKey) this.input.keyboard.off('keydown-V', this._beaconKey);
    this.startup?.dispose();
    if (this.runNumber === 1) result.firstCancelledStatus = this.startup?.status('cancel-on-restart');
    this.resources?.dispose();
    this.features?.dispose();
  }
}

new Phaser.Game({
  type: Phaser.CANVAS, parent: 'game', width: 900, height: 500,
  backgroundColor: '#071120', scene: [StartupProbe], banner: false,
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 0 } } },
  audio: { noAudio: true },
});
