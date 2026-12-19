/**
 * SolarFlare.js — Solar flare wall sweep hazard.
 *
 * Lifecycle: WARNING (5s countdown) -> ACTIVE (4s sweep) -> COMPLETE
 *
 * A wall of fire sweeps across the entire map in one direction:
 *   - Instant-kills normal enemies on contact
 *   - Deals 70% max HP to player (once)
 *   - Deals 30% max HP to boss (once, never kills outright)
 *
 * Direction: random from 4 cardinal options using seeded random.
 *
 * Phase 31 — System 7a from phase-c-prompt.md.
 */

import { WORLD, GAME } from '../../config/constants.js';
import { HAZARDS } from '../../config/constants.js';
import { killEnemy } from '../../utils/CombatUtils.js';
import { DebugLogger } from '../DebugLogger.js';

// ── State machine phases ─────────────────────────────────────────────────────
const PHASE_WARNING  = 'WARNING';
const PHASE_ACTIVE   = 'ACTIVE';
const PHASE_COMPLETE = 'COMPLETE';

// ── Direction constants ──────────────────────────────────────────────────────
const DIRECTIONS = ['left_to_right', 'right_to_left', 'top_to_bottom', 'bottom_to_top'];

// ── Wall thickness in pixels ─────────────────────────────────────────────────
const WALL_THICKNESS = 80;

export class SolarFlare {
  /**
   * @param {Phaser.Scene} scene — the GameScene instance
   * @param {Function} random — seeded random function
   */
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.type = 'solar_flare';

    // State machine
    this._phase = PHASE_WARNING;
    this._elapsed = 0;

    // Pick a random direction from 4 cardinal options
    this._direction = DIRECTIONS[Math.floor(random() * DIRECTIONS.length)];
    this._isHorizontal = this._direction === 'left_to_right' || this._direction === 'right_to_left';

    // Damage tracking — each entity hit only once per flare
    this._playerHit = false;
    this._bossHit = false;
    this._enemiesKilled = 0;
    this._hitEnemies = new Set(); // track enemies already damaged by this flare

    // Visual elements (created during phases, cleaned up in destroy)
    this._warningOverlay = null;
    this._warningArrow = null;
    this._warningText = null;
    this._warningCountdown = null;
    this._flareWall = null;
    this._wallTween = null;
    this._pulseTimer = null;

    // Start the warning phase immediately
    this._createWarning();

    // SFX: play warning sound during WARNING phase
    if (scene.sound?.get('solar_flare_warning')) {
      scene.sound.play('solar_flare_warning', { volume: 0.4 });
    }
  }

  // ── WARNING PHASE — 5s countdown with visual indicators ────────────────────

  _createWarning() {
    const scene = this.scene;
    const cam = scene.cameras.main;

    // Semi-transparent orange tint overlay on the incoming side
    // Covers a narrow warning lane from the approach direction
    this._warningOverlay = scene.add.graphics().setScrollFactor(0).setDepth(199);
    this._updateWarningOverlay(0);

    // Pulsing alpha timer for overlay
    this._pulseTimer = 0;

    // Warning arrow at screen edge center
    this._warningArrow = scene.add.image(0, 0, 'hazard_warning_arrow')
      .setScrollFactor(0)
      .setDepth(200)
      .setAlpha(0.9);
    this._positionWarningArrow();

    // "SOLAR FLARE" text centered on screen with countdown
    this._warningText = scene.add.text(GAME.WIDTH / 2, GAME.HEIGHT / 2 - 40, 'SOLAR FLARE', {
      fontFamily: 'Arial',
      fontSize: '36px',
      color: '#ff8800',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(200);

    this._warningCountdown = scene.add.text(GAME.WIDTH / 2, GAME.HEIGHT / 2 + 10, '5', {
      fontFamily: 'Arial',
      fontSize: '48px',
      color: '#ffcc00',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setScrollFactor(0).setDepth(200);
  }

  /**
   * Position the warning arrow at the screen edge center on the incoming side.
   */
  _positionWarningArrow() {
    const arrow = this._warningArrow;
    if (!arrow) return;

    switch (this._direction) {
      case 'left_to_right':
        arrow.setPosition(40, GAME.HEIGHT / 2).setAngle(90);
        break;
      case 'right_to_left':
        arrow.setPosition(GAME.WIDTH - 40, GAME.HEIGHT / 2).setAngle(-90);
        break;
      case 'top_to_bottom':
        arrow.setPosition(GAME.WIDTH / 2, 40).setAngle(180);
        break;
      case 'bottom_to_top':
        arrow.setPosition(GAME.WIDTH / 2, GAME.HEIGHT - 40).setAngle(0);
        break;
    }
  }

  /**
   * Draw the semi-transparent orange warning overlay on the incoming side.
   * @param {number} alpha — pulsing alpha value (0.15 - 0.35)
   */
  _updateWarningOverlay(alpha) {
    const gfx = this._warningOverlay;
    if (!gfx) return;
    gfx.clear();
    gfx.fillStyle(0xff6600, alpha);

    const w = GAME.WIDTH;
    const h = GAME.HEIGHT;
    const quarter = 0.14;

    switch (this._direction) {
      case 'left_to_right':
        gfx.fillRect(0, 0, w * quarter, h);
        break;
      case 'right_to_left':
        gfx.fillRect(w * (1 - quarter), 0, w * quarter, h);
        break;
      case 'top_to_bottom':
        gfx.fillRect(0, 0, w, h * quarter);
        break;
      case 'bottom_to_top':
        gfx.fillRect(0, h * (1 - quarter), w, h * quarter);
        break;
    }
  }

  // ── ACTIVE PHASE — wall sweep across the map ──────────────────────────────

  _startSweep() {
    const scene = this.scene;

    // Clean up warning visuals
    this._destroyWarningVisuals();

    // Determine flare wall start/end positions based on direction
    const wallWidth = this._isHorizontal ? WALL_THICKNESS : WORLD.WIDTH;
    const wallHeight = this._isHorizontal ? WORLD.HEIGHT : WALL_THICKNESS;

    // Create the flare wall as a TileSprite
    let startX, startY, endX, endY;

    switch (this._direction) {
      case 'left_to_right':
        startX = -WALL_THICKNESS;
        startY = WORLD.HEIGHT / 2;
        endX = WORLD.WIDTH + WALL_THICKNESS;
        endY = startY;
        break;
      case 'right_to_left':
        startX = WORLD.WIDTH + WALL_THICKNESS;
        startY = WORLD.HEIGHT / 2;
        endX = -WALL_THICKNESS;
        endY = startY;
        break;
      case 'top_to_bottom':
        startX = WORLD.WIDTH / 2;
        startY = -WALL_THICKNESS;
        endX = startX;
        endY = WORLD.HEIGHT + WALL_THICKNESS;
        break;
      case 'bottom_to_top':
        startX = WORLD.WIDTH / 2;
        startY = WORLD.HEIGHT + WALL_THICKNESS;
        endX = startX;
        endY = -WALL_THICKNESS;
        break;
    }

    // Use a TileSprite for the flare wall texture
    this._flareWall = scene.add.tileSprite(startX, startY, wallWidth, wallHeight, 'hazard_flare_wall')
      .setOrigin(0.5)
      .setDepth(15)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.85);

    // SFX: active sweep sound
    if (scene.sound?.get('solar_flare_sweep')) {
      scene.sound.play('solar_flare_sweep', { volume: 0.5 });
    }

    // Bloom flash at sweep start
    scene.cameraFX?.triggerBloom();

    // Tween the wall across the map over SWEEP_DURATION
    this._wallTween = scene.tweens.add({
      targets: this._flareWall,
      x: endX,
      y: endY,
      duration: HAZARDS.SOLAR_FLARE.SWEEP_DURATION,
      ease: 'Linear',
      onComplete: () => {
        this._phase = PHASE_COMPLETE;
        this._logCompletion();
      },
    });
  }

  // ── DAMAGE APPLICATION — checked every frame during ACTIVE ─────────────────

  /**
   * Check overlap between the flare wall and all entities.
   * Simple AABB check against the wall's current position.
   */
  _checkDamage() {
    if (!this._flareWall || !this._flareWall.active) return;

    const scene = this.scene;
    const wall = this._flareWall;

    // Compute wall AABB (world coordinates)
    const wallLeft = wall.x - wall.displayWidth / 2;
    const wallRight = wall.x + wall.displayWidth / 2;
    const wallTop = wall.y - wall.displayHeight / 2;
    const wallBottom = wall.y + wall.displayHeight / 2;

    // ── Player damage (once per flare) ──
    if (!this._playerHit && scene.player?.active) {
      const px = scene.player.x;
      const py = scene.player.y;
      if (px >= wallLeft && px <= wallRight && py >= wallTop && py <= wallBottom) {
        const dmg = Math.ceil((scene.playerMaxHP || 5) * HAZARDS.SOLAR_FLARE.PLAYER_DAMAGE_PCT);
        scene.damagePlayer(dmg, 'solar_flare');
        this._playerHit = true;

        // Camera shake building as flare crosses player
        scene.cameraFX?.shake(200, 0.02);
      }
    }

    // ── Normal enemy damage (instant kill) ──
    const enemies = scene.enemies?.getChildren();
    if (enemies) {
      for (let i = enemies.length - 1; i >= 0; i--) {
        const enemy = enemies[i];
        if (!enemy.active) continue;
        if (this._hitEnemies.has(enemy)) continue;

        const ex = enemy.x;
        const ey = enemy.y;
        if (ex >= wallLeft && ex <= wallRight && ey >= wallTop && ey <= wallBottom) {
          this._hitEnemies.add(enemy);
          killEnemy(scene, enemy);
          this._enemiesKilled++;
        }
      }
    }

    // ── Boss damage (30% max HP, once, never kills) ──
    if (!this._bossHit) {
      const boss = scene.boss?.aaxBoss;
      if (boss?.sprite?.active) {
        const bx = boss.sprite.x;
        const by = boss.sprite.y;
        if (bx >= wallLeft && bx <= wallRight && by >= wallTop && by <= wallBottom) {
          const bossDmg = Math.ceil(boss.maxHP * HAZARDS.SOLAR_FLARE.BOSS_DAMAGE_PCT);
          boss.hp -= bossDmg;
          boss.hp = Math.max(1, boss.hp); // never kill boss outright
          this._bossHit = true;
          scene.cameraFX?.shake(300, 0.025);
        }
      }

      // Also check area boss
      const areaBoss = scene.boss?._activeAreaBoss;
      if (!this._bossHit && areaBoss?.sprite?.active) {
        const bx = areaBoss.sprite.x;
        const by = areaBoss.sprite.y;
        if (bx >= wallLeft && bx <= wallRight && by >= wallTop && by <= wallBottom) {
          const bossDmg = Math.ceil(areaBoss.maxHP * HAZARDS.SOLAR_FLARE.BOSS_DAMAGE_PCT);
          areaBoss.hp -= bossDmg;
          areaBoss.hp = Math.max(1, areaBoss.hp);
          this._bossHit = true;
          scene.cameraFX?.shake(300, 0.025);
        }
      }
    }
  }

  // ── COMPLETION LOGGING ─────────────────────────────────────────────────────

  _logCompletion() {
    DebugLogger.instance?.log('GAME',
      `HAZARD_COMPLETE: solar_flare — direction: ${this._direction}, ` +
      `enemies_killed: ${this._enemiesKilled}, player_hit: ${this._playerHit}, ` +
      `boss_hit: ${this._bossHit}`
    );
  }

  // ── UPDATE (called by HazardManager each frame) ────────────────────────────

  /**
   * Drive the state machine — transitions between WARNING, ACTIVE, COMPLETE.
   * @param {number} time — Phaser scene time
   * @param {number} delta — ms since last frame
   */
  update(time, delta) {
    if (this._phase === PHASE_COMPLETE) return;

    this._elapsed += delta;

    if (this._phase === PHASE_WARNING) {
      // Pulse the warning overlay alpha (0.15 - 0.35 over 1s cycle)
      this._pulseTimer += delta;
      const pulse = 0.25 + 0.10 * Math.sin(this._pulseTimer * 0.006);
      this._updateWarningOverlay(pulse);

      // Pulse warning arrow scale
      if (this._warningArrow) {
        const arrowScale = 1.0 + 0.3 * Math.sin(this._pulseTimer * 0.008);
        this._warningArrow.setScale(arrowScale);
      }

      // Update countdown text each second
      if (this._warningCountdown) {
        const remaining = Math.ceil((HAZARDS.SOLAR_FLARE.WARNING_DURATION - this._elapsed) / 1000);
        this._warningCountdown.setText(String(Math.max(0, remaining)));
      }

      // Transition to ACTIVE after warning duration
      if (this._elapsed >= HAZARDS.SOLAR_FLARE.WARNING_DURATION) {
        this._phase = PHASE_ACTIVE;
        this._elapsed = 0;
        this._startSweep();
      }
    } else if (this._phase === PHASE_ACTIVE) {
      // Check damage every frame while wall is sweeping
      this._checkDamage();

      // Subtle camera shake building as flare is active
      if (this._elapsed % 500 < delta) {
        this.scene.cameraFX?.shake(80, 0.004);
      }
    }
  }

  // ── COMPLETION CHECK ───────────────────────────────────────────────────────

  /**
   * Returns true when the flare sweep has finished.
   * @returns {boolean}
   */
  isComplete() {
    return this._phase === PHASE_COMPLETE;
  }

  // ── CLEANUP ────────────────────────────────────────────────────────────────

  /**
   * Remove all warning-phase visual elements.
   */
  _destroyWarningVisuals() {
    if (this._warningOverlay) { this._warningOverlay.destroy(); this._warningOverlay = null; }
    if (this._warningArrow) { this._warningArrow.destroy(); this._warningArrow = null; }
    if (this._warningText) { this._warningText.destroy(); this._warningText = null; }
    if (this._warningCountdown) { this._warningCountdown.destroy(); this._warningCountdown = null; }
  }

  /**
   * Full cleanup — removes all sprites, graphics, tweens, text.
   */
  destroy() {
    this._destroyWarningVisuals();

    if (this._wallTween) {
      this._wallTween.stop();
      this._wallTween = null;
    }
    if (this._flareWall) {
      this._flareWall.destroy();
      this._flareWall = null;
    }

    this._hitEnemies.clear();
    this._phase = PHASE_COMPLETE;
  }
}
