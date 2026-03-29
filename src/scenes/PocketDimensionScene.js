/**
 * PocketDimensionScene.js -- Pocket dimension arena for warp rift encounters.
 *
 * A fixed 1920x1080 arena with a unique nebula background where the player
 * faces elite enemies for 15 seconds. Survive to return with rewards; die
 * and the run ends (no lives system in Star Assault).
 *
 * Plan 01 establishes the scene skeleton with:
 *   - Unique procedural nebula background (dark purple/blue, star dots)
 *   - Arena boundary (purple border) and survival timer placeholder
 *   - Dissolve transition back to GameScene with state preservation
 *   - Temporary 3-second auto-exit for round-trip testing
 *
 * Plan 02 will fill this with elite combat, spawn waves, and real rewards.
 *
 * Phase 37 Plan 01.
 */

import { Scene } from 'phaser';
import { GAME } from '../config/constants.js';
import { SceneTransitionManager } from '../systems/SceneTransitionManager.js';
import { DebugLogger } from '../systems/DebugLogger.js';

// Arena dimensions — single screen, no scrolling
const ARENA_W = 1920;
const ARENA_H = 1080;

export class PocketDimensionScene extends Scene {
  constructor() {
    super('PocketDimension');
  }

  /**
   * Create the pocket dimension arena.
   * Data payload from WarpRiftManager._enterRift() contains return position
   * and player state for round-trip preservation.
   *
   * @param {Object} data -- transition data from GameScene
   */
  create(data) {
    // Store return data for exit transition
    this._returnX = data?.returnX ?? 9600;
    this._returnY = data?.returnY ?? 5400;
    this._runElapsed = data?.runElapsed ?? 0;
    this._score = data?.score ?? 0;
    this._totalKills = data?.totalKills ?? 0;
    this._credits = data?.credits ?? 0;
    this._playerHP = data?.playerHP ?? 100;
    this._playerMaxHP = data?.playerMaxHP ?? 100;
    this._playerShield = data?.playerShield ?? 0;
    this._playerMaxShield = data?.playerMaxShield ?? 0;
    this._seed = data?.seed ?? 'starassault-default';
    this._starterWeaponId = data?.starterWeaponId;
    this._devMode = data?.devMode ?? false;

    // Fixed camera — no scrolling, no follow
    this.cameras.main.setBounds(0, 0, ARENA_W, ARENA_H);
    this.cameras.main.setScroll(0, 0);
    this.physics.world.setBounds(0, 0, ARENA_W, ARENA_H);

    // ── Procedural nebula background ──────────────────────────────────────────
    this._drawNebulaBackground();

    // ── Arena boundary ────────────────────────────────────────────────────────
    this._drawArenaBorder();

    // ── Survival timer placeholder (Plan 02 will drive this) ──────────────────
    this._timerText = this.add.text(ARENA_W / 2, 60, '15', {
      fontFamily: 'Arial',
      fontSize: '64px',
      color: '#ffffff',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5)
      .setDepth(200);

    // ── "POCKET DIMENSION" entrance text ──────────────────────────────────────
    const titleText = this.add.text(ARENA_W / 2, ARENA_H / 2 - 40, 'POCKET DIMENSION', {
      fontFamily: 'Arial',
      fontSize: '48px',
      color: '#cc88ff',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 5,
    })
      .setOrigin(0.5)
      .setDepth(200)
      .setAlpha(0);

    // Fade in title, then fade out
    this.tweens.add({
      targets: titleText,
      alpha: 1,
      duration: 500,
      yoyo: true,
      hold: 1000,
      onComplete: () => titleText.destroy(),
    });

    DebugLogger.instance?.log('GAME',
      `[WarpRift] Entered pocket dimension (returnPos: ${Math.round(this._returnX)},${Math.round(this._returnY)})`);

    // ── Temporary auto-exit after 3 seconds (Plan 02 will replace with combat) ─
    this.time.delayedCall(3000, () => {
      this._exitToPocketResult(true, { xp: 500 });
    });
  }

  // ── Procedural nebula background ──────────────────────────────────────────

  /**
   * Create a unique "otherworldly" nebula background using Graphics API.
   * Dark purple/blue base with semi-transparent nebula ellipses and star dots.
   */
  _drawNebulaBackground() {
    const gfx = this.add.graphics();
    gfx.setDepth(-10);

    // Dark purple/blue base fill
    gfx.fillStyle(0x0a0015, 1);
    gfx.fillRect(0, 0, ARENA_W, ARENA_H);

    // Nebula ellipses — semi-transparent purple/magenta/blue clouds
    const nebulaColors = [
      { color: 0x220044, alpha: 0.3 },
      { color: 0x440066, alpha: 0.2 },
      { color: 0x110033, alpha: 0.25 },
      { color: 0x330055, alpha: 0.15 },
      { color: 0x1a0044, alpha: 0.2 },
      { color: 0x550088, alpha: 0.1 },
    ];

    for (let i = 0; i < nebulaColors.length; i++) {
      const n = nebulaColors[i];
      gfx.fillStyle(n.color, n.alpha);
      // Pseudo-random positions based on index (deterministic for consistency)
      const cx = 200 + (i * 317) % ARENA_W;
      const cy = 150 + (i * 251) % ARENA_H;
      const rx = 200 + (i * 89) % 300;
      const ry = 150 + (i * 67) % 200;
      gfx.fillEllipse(cx, cy, rx * 2, ry * 2);
    }

    // Star dots scattered across — white with varying alpha and size
    gfx.fillStyle(0xffffff, 0.5);
    for (let i = 0; i < 120; i++) {
      // Deterministic positions via simple hash
      const x = (i * 163 + 47) % ARENA_W;
      const y = (i * 131 + 29) % ARENA_H;
      const alpha = 0.3 + (i % 5) * 0.1;
      const size = 1 + (i % 3);
      gfx.fillStyle(0xffffff, alpha);
      gfx.fillCircle(x, y, size);
    }

    // A few brighter accent stars
    const accents = [
      { x: 400, y: 300, color: 0xcc88ff },
      { x: 1200, y: 200, color: 0x88ccff },
      { x: 800, y: 800, color: 0xff88cc },
      { x: 1600, y: 600, color: 0xaa88ff },
    ];
    for (const a of accents) {
      gfx.fillStyle(a.color, 0.6);
      gfx.fillCircle(a.x, a.y, 3);
      gfx.fillStyle(a.color, 0.2);
      gfx.fillCircle(a.x, a.y, 8);
    }
  }

  // ── Arena border ────────────────────────────────────────────────────────────

  /**
   * Draw a subtle purple border around the arena edges for containment cue.
   */
  _drawArenaBorder() {
    const borderGfx = this.add.graphics();
    borderGfx.setDepth(-5);
    borderGfx.lineStyle(2, 0x8844ff, 0.4);
    borderGfx.strokeRect(2, 2, ARENA_W - 4, ARENA_H - 4);

    // Inner glow line for depth
    borderGfx.lineStyle(1, 0xaa66ff, 0.2);
    borderGfx.strokeRect(6, 6, ARENA_W - 12, ARENA_H - 12);
  }

  // ── Exit logic ──────────────────────────────────────────────────────────────

  /**
   * Exit the pocket dimension — dissolve back to GameScene or ResultsScene.
   * Plan 02 will call this with real combat results; for now it's auto-triggered.
   *
   * @param {boolean} survived -- true if player survived the pocket dimension
   * @param {Object} rewards -- reward data { xp, weaponUpgrade, etc. }
   */
  _exitToPocketResult(survived, rewards = {}) {
    if (this._exiting) return; // Prevent double-exit
    this._exiting = true;

    if (survived) {
      // Dissolve back to GameScene with return data for state restoration
      const returnData = {
        returnFromRift: true,
        returnX: this._returnX,
        returnY: this._returnY,
        survived: true,
        rewards,
        // Preserved run state — GameScene.create() restores these on returnFromRift
        runElapsed: this._runElapsed,
        score: this._score,
        totalKills: this._totalKills,
        credits: this._credits,
        playerHP: this._playerHP,
        playerMaxHP: this._playerMaxHP,
        playerShield: this._playerShield,
        playerMaxShield: this._playerMaxShield,
        seed: this._seed,
        starterWeaponId: this._starterWeaponId,
        dev: this._devMode,
      };

      DebugLogger.instance?.log('GAME',
        '[WarpRift] Player survived pocket dimension — returning to GameScene');

      SceneTransitionManager.dissolveToScene(this, 'Game', returnData);
    } else {
      // Death in pocket dimension — go directly to results (no lives system)
      DebugLogger.instance?.log('GAME',
        '[WarpRift] Player died in pocket dimension — game over');

      SceneTransitionManager.dissolveToScene(this, 'Results', {
        score: this._score,
        totalKills: this._totalKills,
        runElapsed: this._runElapsed,
        diedInRift: true,
      });
    }
  }

  /**
   * Scene update loop — placeholder for Plan 02's combat tick.
   */
  update(_time, _delta) {
    // Plan 02 will add combat logic, survival timer countdown, enemy spawning
  }
}
