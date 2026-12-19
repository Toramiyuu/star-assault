import { Scene } from 'phaser';
import { GAME } from '../config/constants.js';
import { announceGameStatus } from '../systems/AccessibilitySettings.js';

/** Visible, measured run-asset gate between starter selection and gameplay. */
export class RunLoadScene extends Scene {
  constructor() {
    super('RunLoad');
  }

  init(data = {}) {
    this._targetScene = data.targetScene || 'Game';
    this._targetData = { ...(data.targetData || {}) };
    this._loadErrors = [];
    this._retryData = { targetScene: this._targetScene, targetData: this._targetData };
  }

  preload() {
    const delivery = this.registry.get('runtimeAssetDelivery');
    if (!delivery) throw new Error('[assets] RuntimeAssetDeliveryService was not initialized by PreloadScene.');
    this._delivery = delivery;
    this.load.maxParallelDownloads = 12;

    const barW = 720;
    const barH = 34;
    const barX = (GAME.WIDTH - barW) / 2;
    const barY = GAME.HEIGHT / 2;
    const box = this.add.graphics().fillStyle(0x10182a, 0.95)
      .fillRoundedRect(barX, barY, barW, barH, 12);
    const bar = this.add.graphics();
    const title = this.add.text(GAME.WIDTH / 2, barY - 72, 'PREPARING YOUR RUN', {
      fontFamily: 'Arial Black, Arial', fontSize: '34px', color: '#ffffff',
    }).setOrigin(0.5);
    const detail = this.add.text(GAME.WIDTH / 2, barY + 68, 'Loading combat systems…', {
      fontFamily: 'Arial', fontSize: '20px', color: '#9fd8ff',
    }).setOrigin(0.5);

    this._onRunProgress = (value) => {
      this._delivery.markRunProgress(value);
      bar.clear().fillStyle(0x26b8ff, 1)
        .fillRoundedRect(barX + 4, barY + 4, (barW - 8) * value, barH - 8, 9);
      detail.setText(`Loading combat systems… ${Math.round(value * 100)}%`);
    };
    this._onRunError = (file) => {
      this._loadErrors.push(file);
      this._delivery.markRunFailed(file);
    };
    this._onRunComplete = () => {
      this._delivery.markRunLoaded();
      this._unbindLoaderEvents();
      if (this._delivery.run.status === 'failed') {
        detail.setText(`${this._loadErrors.length} required asset(s) failed — tap to retry`).setColor('#ff7777');
        bar.clear().fillStyle(0xff5555, 1).fillRoundedRect(barX + 4, barY + 4, barW - 8, barH - 8, 9);
        announceGameStatus(`${this._loadErrors.length} required assets failed to load. Tap or press Enter to retry.`);
      } else {
        box.destroy(); bar.destroy(); title.destroy(); detail.destroy();
      }
    };
    this.load.on('progress', this._onRunProgress);
    this.load.on('loaderror', this._onRunError);
    this.load.once('complete', this._onRunComplete);
    this.events.once('shutdown', () => this._unbindLoaderEvents());

    this._delivery.queueRun(this);
  }

  create() {
    if (this._delivery.run.status === 'failed') {
      const retry = () => {
        if (this._retrying) return;
        this._retrying = true;
        this.scene.restart(this._retryData);
      };
      this.input.once('pointerdown', retry);
      this._onRetryKey = (event) => {
        if (event.code === 'Enter' || event.code === 'Space') retry();
      };
      this.input.keyboard.on('keydown', this._onRetryKey);
      this.events.once('shutdown', () => this.input.keyboard?.off?.('keydown', this._onRetryKey));
      return;
    }
    this.scene.start(this._targetScene, this._targetData);
  }

  _unbindLoaderEvents() {
    if (!this.load) return;
    if (this._onRunProgress) this.load.off('progress', this._onRunProgress);
    if (this._onRunError) this.load.off('loaderror', this._onRunError);
    if (this._onRunComplete) this.load.off('complete', this._onRunComplete);
  }
}
