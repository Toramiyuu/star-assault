import { Scene } from 'phaser';
import { GAME } from '../config/constants.js';
import { UPGRADES } from '../config/upgrades.js';

/**
 * StarterSelectScene — Phase 11 Plan 06
 *
 * Shows 3 RNG-drawn Kill weapon cards before each run.
 * Player taps one, then taps "START RUN" to begin GameScene with that Kill weapon.
 *
 * Key: 'StarterSelectScene'
 * Routes to: 'Game' via this.scene.start('Game', { starterKillId, seed, dev })
 */
export class StarterSelectScene extends Scene {
  constructor() {
    super('StarterSelectScene');
  }

  /**
   * Receives scene data from MenuScene: { seed, dev }
   */
  create(data) {
    this._seed = data?.seed || 'starassault-default';
    this._devMode = data?.dev || false;

    // Use daily seed for RNG so the 3 offered weapons change each day
    // (not per-run seed so it's stable within a session)
    const dailySeed = Math.floor(Date.now() / 86400000);
    this._rng = mulberry32(dailySeed);

    this._selectedId = null;
    this._cardObjects = []; // array of { container, cardBg, weaponId }

    this._buildUI();
  }

  _buildUI() {
    // Black background
    this.add.rectangle(GAME.WIDTH / 2, GAME.HEIGHT / 2, GAME.WIDTH, GAME.HEIGHT, 0x000000);

    // Subtle star field decorations
    for (let i = 0; i < 40; i++) {
      const sx = Phaser.Math.Between(0, GAME.WIDTH);
      const sy = Phaser.Math.Between(0, GAME.HEIGHT);
      const size = Phaser.Math.FloatBetween(0.5, 2.5);
      this.add.circle(sx, sy, size, 0xffffff, Phaser.Math.FloatBetween(0.2, 0.7));
    }

    // Title
    this.add.text(GAME.WIDTH / 2, 280, 'CHOOSE YOUR WEAPON', {
      fontFamily: 'Arial',
      fontSize: '52px',
      color: '#ffffff',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5);

    this.add.text(GAME.WIDTH / 2, 380, 'Select your Kill weapon — the core of your strategy', {
      fontFamily: 'Arial',
      fontSize: '28px',
      color: '#aaaaaa',
    }).setOrigin(0.5);

    // Draw 3 unique Kill weapon cards from the pool
    const killWeapons = UPGRADES.filter(u => u.category === 'kill');
    const shuffled = shuffleSeeded(killWeapons, this._rng);
    const chosen = shuffled.slice(0, 3);

    // Card layout — 3 cards side by side, centered
    const CARD_W = 280;
    const CARD_H = 420;
    const GAP = 20;
    const totalW = CARD_W * 3 + GAP * 2;
    const startX = (GAME.WIDTH - totalW) / 2;
    const cardCenterY = 900;

    chosen.forEach((weapon, idx) => {
      const cardX = startX + CARD_W / 2 + idx * (CARD_W + GAP);
      const cardContainer = this._buildCard(cardX, cardCenterY, CARD_W, CARD_H, weapon);
      this._cardObjects.push({ container: cardContainer, weaponId: weapon.id });
    });

    // "START RUN" button — hidden until a card is selected
    this._startBtn = this._buildStartButton();
    this._startBtn.setAlpha(0);
    this._startBtn.setInteractive({ useHandCursor: true });
    this._startBtn.on('pointerdown', () => this._onStartRun());

    // Dim hint
    this.add.text(GAME.WIDTH / 2, 1700, 'More weapons unlock as you level up during the run', {
      fontFamily: 'Arial',
      fontSize: '24px',
      color: '#555555',
    }).setOrigin(0.5);
  }

  /**
   * Build a single weapon card as a Phaser container.
   * @param {number} cx - center X
   * @param {number} cy - center Y
   * @param {number} w - card width
   * @param {number} h - card height
   * @param {object} weapon - UPGRADES entry
   * @returns {Phaser.GameObjects.Container}
   */
  _buildCard(cx, cy, w, h, weapon) {
    const container = this.add.container(cx, cy);

    // Background rounded rectangle
    const bg = this.add.graphics();
    bg.fillStyle(0x222222, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, 12);

    // Default border (neutral)
    const border = this.add.graphics();
    border.lineStyle(2, 0x555555, 1);
    border.strokeRoundedRect(-w / 2, -h / 2, w, h, 12);

    // Category badge [K] in red — top-left
    const badge = this.add.text(-w / 2 + 16, -h / 2 + 16, '[K]', {
      fontFamily: 'Arial',
      fontSize: '26px',
      color: '#ff4444',
      fontStyle: 'bold',
    }).setOrigin(0, 0);

    // Weapon name — centered
    const nameText = this.add.text(0, -h / 2 + 70, weapon.name, {
      fontFamily: 'Arial',
      fontSize: '30px',
      color: '#ffffff',
      fontStyle: 'bold',
      wordWrap: { width: w - 24 },
      align: 'center',
    }).setOrigin(0.5, 0);

    // Level indicator
    const levelText = this.add.text(0, -h / 2 + 140, 'LEVEL 1', {
      fontFamily: 'Arial',
      fontSize: '20px',
      color: '#888888',
    }).setOrigin(0.5, 0);

    // L1 description
    const l1Desc = weapon.levels?.[0]?.description || weapon.description || '';
    const descText = this.add.text(0, -h / 2 + 180, l1Desc, {
      fontFamily: 'Arial',
      fontSize: '17px',
      color: '#cccccc',
      wordWrap: { width: w - 32 },
      align: 'center',
    }).setOrigin(0.5, 0);

    // Synergy hint at bottom
    const synergyStr = weapon.synergy ? `Synergy: ${weapon.synergy}` : '';
    const synergyText = this.add.text(0, h / 2 - 24, synergyStr, {
      fontFamily: 'Arial',
      fontSize: '15px',
      color: '#446688',
      align: 'center',
    }).setOrigin(0.5, 1);

    container.add([bg, border, badge, nameText, levelText, descText, synergyText]);

    // Store references for selection highlighting
    container.setData('border', border);
    container.setData('weaponId', weapon.id);

    // Hit area — interactive on the background graphics rect area
    // Use an invisible rectangle to catch taps
    const hitArea = this.add.rectangle(0, 0, w, h, 0x000000, 0);
    hitArea.setInteractive({ useHandCursor: true });
    hitArea.on('pointerdown', () => this._selectCard(weapon.id));
    container.add(hitArea);

    return container;
  }

  /**
   * Build the green "START RUN" button.
   */
  _buildStartButton() {
    const btn = this.add.container(GAME.WIDTH / 2, 1600);

    const bg = this.add.graphics();
    bg.fillStyle(0x2a7a2a, 1);
    bg.fillRoundedRect(-200, -40, 400, 80, 12);

    const btnBorder = this.add.graphics();
    btnBorder.lineStyle(3, 0x44ff44, 1);
    btnBorder.strokeRoundedRect(-200, -40, 400, 80, 12);

    const label = this.add.text(0, 0, 'START RUN', {
      fontFamily: 'Arial',
      fontSize: '44px',
      color: '#ffffff',
      fontStyle: 'bold',
    }).setOrigin(0.5);

    btn.add([bg, btnBorder, label]);

    // Hit area for the button
    const hitArea = this.add.rectangle(0, 0, 400, 80, 0x000000, 0);
    hitArea.setInteractive({ useHandCursor: true });
    hitArea.on('pointerdown', () => this._onStartRun());
    btn.add(hitArea);

    // Pulse tween — starts after button appears
    this._startBtnPulse = this.tweens.add({
      targets: btn,
      scaleX: { from: 1.0, to: 1.04 },
      scaleY: { from: 1.0, to: 1.04 },
      duration: 600,
      yoyo: true,
      repeat: -1,
      paused: true,
    });

    return btn;
  }

  /**
   * Handle a card selection — highlight selected, dim others, show START RUN.
   */
  _selectCard(weaponId) {
    this._selectedId = weaponId;

    this._cardObjects.forEach(({ container, weaponId: wid }) => {
      const border = container.getData('border');
      border.clear();

      if (wid === weaponId) {
        // Bright white border, full alpha
        border.lineStyle(3, 0xffffff, 1);
        border.strokeRoundedRect(-140, -210, 280, 420, 12);
        container.setAlpha(1.0);
      } else {
        // Dim unselected cards
        border.lineStyle(2, 0x555555, 0.5);
        border.strokeRoundedRect(-140, -210, 280, 420, 12);
        container.setAlpha(0.4);
      }
    });

    // Show START RUN button
    if (this._startBtn.alpha === 0) {
      this.tweens.add({
        targets: this._startBtn,
        alpha: 1,
        duration: 250,
        onComplete: () => {
          this._startBtnPulse?.resume();
        },
      });
    }
  }

  /**
   * Start the game with the selected Kill weapon ID.
   */
  _onStartRun() {
    if (!this._selectedId) return;

    this.scene.start('Game', {
      seed: this._seed,
      dev: this._devMode,
      starterKillId: this._selectedId,
    });
  }
}

/**
 * Mulberry32 seeded RNG — returns a closure producing [0,1) floats.
 * @param {number} seed
 * @returns {function(): number}
 */
function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s |= 0;
    s = s + 0x6d2b79f5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/**
 * Fisher-Yates shuffle using a seeded RNG function.
 * @param {Array} arr - items to shuffle (not mutated)
 * @param {function(): number} rng - RNG that returns [0,1)
 * @returns {Array} new shuffled array
 */
function shuffleSeeded(arr, rng) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
