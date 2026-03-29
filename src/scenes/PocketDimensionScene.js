/**
 * PocketDimensionScene.js -- Pocket dimension arena for warp rift encounters.
 *
 * A fixed 1920x1080 arena with a unique nebula background where the player
 * faces elite enemies for 15 seconds. Survive to return with rewards; die
 * and the run ends (no lives system in Star Assault).
 *
 * Features:
 *   - Elite enemies (2x HP, 1.5x speed, purple tint) spawning every 800ms
 *   - 15-second survival countdown with color transitions (white>yellow>red)
 *   - Simplified auto-fire weapon toward nearest enemy
 *   - WASD/arrow movement with world bounds
 *   - Contact damage with 500ms invulnerability cooldown
 *   - Survival rewards: 5x XP + guaranteed weapon upgrade
 *   - Death = game over (dissolve to ResultsScene)
 *   - Mini-boss variant for runs >= 15 minutes
 *
 * Phase 37 Plan 02.
 */

import { Scene } from 'phaser';
import { GAME, POCKET_DIMENSION } from '../config/constants.js';
import { ENEMY_TYPES } from '../config/waves.js';
import { SceneTransitionManager } from '../systems/SceneTransitionManager.js';
import { DebugLogger } from '../systems/DebugLogger.js';

// Arena dimensions — single screen, no scrolling
const ARENA_W = POCKET_DIMENSION.WIDTH;
const ARENA_H = POCKET_DIMENSION.HEIGHT;

// Enemy types available in the pocket dimension (only types with sprite keys)
const POCKET_ENEMY_TYPES = Object.keys(ENEMY_TYPES);

export class PocketDimensionScene extends Scene {
  constructor() {
    super('PocketDimension');
  }

  /**
   * Create the pocket dimension arena with full combat.
   * Data payload from WarpRiftManager._enterRift() contains return position
   * and player state for round-trip preservation.
   *
   * @param {Object} data -- transition data from GameScene
   */
  create(data) {
    // ── Store return data for exit transition ──────────────────────────────
    this._returnX = data?.returnX ?? 9600;
    this._returnY = data?.returnY ?? 5400;
    this._runElapsed = data?.runElapsed ?? 0;
    this._score = data?.score ?? 0;
    this._totalKills = data?.totalKills ?? 0;
    this._credits = data?.credits ?? 0;
    this._playerHP = data?.playerHP ?? 5;
    this._playerMaxHP = data?.playerMaxHP ?? 5;
    this._playerShield = data?.playerShield ?? 0;
    this._playerMaxShield = data?.playerMaxShield ?? 0;
    this._seed = data?.seed ?? 'starassault-default';
    this._starterWeaponId = data?.starterWeaponId;
    this._devMode = data?.devMode ?? false;
    this._currentWave = data?.currentWave ?? 1; // preserve wave for GameScene resume

    // ── Combat state ──────────────────────────────────────────────────────
    this._survivalTimer = POCKET_DIMENSION.SURVIVAL_TIME;
    this._enemiesKilled = 0;
    this._isComplete = false;
    this._playerDead = false;
    this._exiting = false;

    // Player combat HP — pocket dimension uses its own HP counter
    this._pocketHP = data?.playerHP ?? 5;
    this._lastContactTime = 0;  // contact damage cooldown tracking
    this._weaponDamage = data?.weaponDamage ?? POCKET_DIMENSION.WEAPON_DAMAGE;
    this._lastFireTime = 0;

    // Mini-boss state (WARP-05) — appears when run is 15+ minutes
    this._hasMiniboss = (this._runElapsed >= POCKET_DIMENSION.MINIBOSS_RUN_TIME);
    this._minibossSpawned = false;
    this._miniboss = null;
    this._minibossBullets = [];
    this._minibossLastFire = 0;

    // ── Fixed camera — no scrolling, no follow ────────────────────────────
    this.cameras.main.setBounds(0, 0, ARENA_W, ARENA_H);
    this.cameras.main.setScroll(0, 0);
    this.physics.world.setBounds(0, 0, ARENA_W, ARENA_H);

    // ── Procedural nebula background ──────────────────────────────────────
    this._drawNebulaBackground();

    // ── Arena boundary ────────────────────────────────────────────────────
    this._drawArenaBorder();

    // ── Player sprite at center ───────────────────────────────────────────
    this._createPlayer();

    // ── Input setup (WASD/arrows) ─────────────────────────────────────────
    this._setupInput();

    // ── Enemy group (arcade physics) ──────────────────────────────────────
    this.enemies = this.physics.add.group({ runChildUpdate: false });

    // ── Bullet group (player projectiles) ─────────────────────────────────
    this.bullets = this.physics.add.group({ runChildUpdate: false });

    // ── Collision setup ───────────────────────────────────────────────────
    this.physics.add.overlap(this.bullets, this.enemies, this._onBulletHitEnemy, null, this);
    this.physics.add.overlap(this.player, this.enemies, this._onEnemyHitPlayer, null, this);

    // ── Survival timer text ───────────────────────────────────────────────
    this._timerText = this.add.text(ARENA_W / 2, 60, '15.0', {
      fontFamily: 'Arial',
      fontSize: '64px',
      color: '#ffffff',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5)
      .setDepth(200);

    // ── HP display text (top-left) ────────────────────────────────────────
    this._hpText = this.add.text(30, 30, `HP: ${this._pocketHP}`, {
      fontFamily: 'Arial',
      fontSize: '28px',
      color: '#44ff44',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 3,
    })
      .setOrigin(0, 0)
      .setDepth(200);

    // ── Kills display text (top-right) ────────────────────────────────────
    this._killsText = this.add.text(ARENA_W - 30, 30, `Kills: 0`, {
      fontFamily: 'Arial',
      fontSize: '28px',
      color: '#ff88ff',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 3,
    })
      .setOrigin(1, 0)
      .setDepth(200);

    // ── "POCKET DIMENSION" entrance text (fades in/out) ───────────────────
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

    this.tweens.add({
      targets: titleText,
      alpha: 1,
      duration: 500,
      yoyo: true,
      hold: 1000,
      onComplete: () => titleText.destroy(),
    });

    // ── Enemy spawn timer (rapid pulses every SPAWN_INTERVAL) ─────────────
    this._spawnTimer = this.time.addEvent({
      delay: POCKET_DIMENSION.SPAWN_INTERVAL,
      callback: this._spawnWave,
      callbackScope: this,
      loop: true,
    });

    // ── Graphics for bullets and effects ──────────────────────────────────
    this._bulletGfx = this.add.graphics().setDepth(50);
    this._enemyGfx = this.add.graphics().setDepth(15);

    // SFX: warp enter sound on pocket dimension arrival
    if (this.sound?.get('warp_enter')) {
      this.sound.play('warp_enter', { volume: 0.5 });
    }

    DebugLogger.instance?.log('GAME',
      `[WarpRift] Entered pocket dimension (returnPos: ${Math.round(this._returnX)},${Math.round(this._returnY)}, miniboss: ${this._hasMiniboss})`);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // PLAYER SETUP
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Create a simple player sprite at arena center using available textures.
   * Uses physics body with world bounds collision.
   */
  _createPlayer() {
    const texKey = this.textures.exists('cp_player') ? 'cp_player' : null;
    if (texKey) {
      this.player = this.physics.add.image(ARENA_W / 2, ARENA_H / 2, texKey);
      this.player.setScale(0.1).setTint(0xdddddd);
    } else {
      // Fallback: Graphics-based placeholder triangle
      const gfx = this.add.graphics();
      gfx.fillStyle(0xdddddd, 1);
      gfx.fillTriangle(0, -15, -10, 10, 10, 10);
      gfx.generateTexture('_pocketPlayer', 20, 25);
      gfx.destroy();
      this.player = this.physics.add.image(ARENA_W / 2, ARENA_H / 2, '_pocketPlayer');
    }

    this.player.setCollideWorldBounds(true).setDepth(10);
    // Subtle glow for visibility
    if (this.player.preFX) {
      this.player.preFX.addGlow(0x4488ff, 2, 0, false, 0.1, 12);
    }
  }

  /**
   * Set up WASD + arrow key input for player movement.
   */
  _setupInput() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys({
      up: 'W', down: 'S', left: 'A', right: 'D',
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ENEMY SPAWNING
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Spawn a wave of elite enemies from random arena edges.
   * Called by the repeating spawn timer every SPAWN_INTERVAL ms.
   */
  _spawnWave() {
    if (this._isComplete || this._playerDead) return;

    const activeCount = this.enemies.countActive(true);
    const toSpawn = Math.min(
      POCKET_DIMENSION.ENEMIES_PER_WAVE,
      POCKET_DIMENSION.MAX_ENEMIES - activeCount,
    );

    for (let i = 0; i < toSpawn; i++) {
      this._spawnEliteEnemy();
    }

    // Performance logging when near cap
    if (activeCount + toSpawn >= 20) {
      DebugLogger.instance?.log('PERF',
        `[WarpRift] Pocket dimension entities: ${activeCount + toSpawn} enemies`);
    }
  }

  /**
   * Spawn a single elite enemy at a random arena edge with 2x HP, 1.5x speed,
   * purple tint, and 1.2x scale.
   */
  _spawnEliteEnemy() {
    // Pick random enemy type definition
    const typeKey = POCKET_ENEMY_TYPES[Math.floor(Math.random() * POCKET_ENEMY_TYPES.length)];
    const typeDef = ENEMY_TYPES[typeKey];

    // Determine spawn position along a random edge
    const { x, y } = this._randomEdgePosition();

    // Pick a sprite texture — use first available sprite for this type
    const spriteKey = typeDef.sprites?.[0];
    let enemy;

    if (spriteKey && this.textures.exists(spriteKey)) {
      enemy = this.enemies.create(x, y, spriteKey);
      enemy.setScale(0.12 * 1.2); // 1.2x larger than normal 0.1 scale
    } else {
      // Fallback: generate a simple colored circle texture
      const fallbackKey = `_pocketEnemy_${typeKey}`;
      if (!this.textures.exists(fallbackKey)) {
        const gfx = this.add.graphics();
        gfx.fillStyle(typeDef.tint || 0xff4444, 1);
        gfx.fillCircle(12, 12, 12);
        gfx.generateTexture(fallbackKey, 24, 24);
        gfx.destroy();
      }
      enemy = this.enemies.create(x, y, fallbackKey);
      enemy.setScale(1.2);
    }

    // Elite modifiers: purple tint, 2x HP, 1.5x speed
    enemy.setTint(0xaa44ff);
    enemy.setDepth(8);
    enemy.body.setCollideWorldBounds(true);

    // Store enemy combat data
    const hp = Math.round(typeDef.hp * POCKET_DIMENSION.ELITE_HP_MULT);
    enemy.setData('hp', hp);
    enemy.setData('maxHP', hp);
    enemy.setData('speed', typeDef.speed * POCKET_DIMENSION.ELITE_SPEED_MULT);
    enemy.setData('type', typeKey);
  }

  /**
   * Return a random position along one of the four arena edges.
   */
  _randomEdgePosition() {
    const edge = Math.floor(Math.random() * 4);
    const margin = 20;
    switch (edge) {
      case 0: return { x: Math.random() * ARENA_W, y: margin }; // top
      case 1: return { x: Math.random() * ARENA_W, y: ARENA_H - margin }; // bottom
      case 2: return { x: margin, y: Math.random() * ARENA_H }; // left
      default: return { x: ARENA_W - margin, y: Math.random() * ARENA_H }; // right
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // WEAPON / AUTO-FIRE
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Fire a bullet toward the nearest enemy. Called from update() on a timer.
   * Simplified auto-fire — no WeaponManager, just arcade physics bullets.
   */
  _autoFire(time) {
    if (time - this._lastFireTime < POCKET_DIMENSION.WEAPON_FIRE_RATE) return;
    this._lastFireTime = time;

    // Find nearest active enemy
    const target = this._findNearestEnemy();
    if (!target) return;

    // Calculate angle to target
    const angle = Math.atan2(target.y - this.player.y, target.x - this.player.x);

    // Create bullet
    const bx = this.player.x + Math.cos(angle) * 20;
    const by = this.player.y + Math.sin(angle) * 20;

    const bulletKey = '_pocketBullet';
    if (!this.textures.exists(bulletKey)) {
      const gfx = this.add.graphics();
      gfx.fillStyle(0x44ffcc, 1);
      gfx.fillCircle(4, 4, 4);
      gfx.generateTexture(bulletKey, 8, 8);
      gfx.destroy();
    }

    const bullet = this.bullets.create(bx, by, bulletKey);
    if (!bullet) return;

    bullet.setDepth(50);
    bullet.setData('damage', this._weaponDamage);
    bullet.body.setVelocity(
      Math.cos(angle) * POCKET_DIMENSION.BULLET_SPEED,
      Math.sin(angle) * POCKET_DIMENSION.BULLET_SPEED,
    );

    // Destroy bullet when it leaves arena bounds
    bullet.body.setCollideWorldBounds(false);
    // Clean up off-screen bullets in update loop
  }

  /**
   * Find the nearest active enemy to the player.
   * @returns {Phaser.GameObjects.Sprite|null}
   */
  _findNearestEnemy() {
    let nearest = null;
    let nearestDist = Infinity;

    const children = this.enemies.getChildren();
    for (let i = 0; i < children.length; i++) {
      const e = children[i];
      if (!e.active) continue;
      const dx = e.x - this.player.x;
      const dy = e.y - this.player.y;
      const dist = dx * dx + dy * dy;
      if (dist < nearestDist) {
        nearestDist = dist;
        nearest = e;
      }
    }

    // Also check mini-boss
    if (this._miniboss?.active) {
      const dx = this._miniboss.x - this.player.x;
      const dy = this._miniboss.y - this.player.y;
      const dist = dx * dx + dy * dy;
      if (dist < nearestDist) {
        nearest = this._miniboss;
      }
    }

    return nearest;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // COLLISION HANDLERS
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Bullet-enemy overlap callback.
   * Reduces enemy HP, destroys on 0, increments kill count.
   */
  _onBulletHitEnemy(bullet, enemy) {
    if (!bullet.active || !enemy.active) return;

    const damage = bullet.getData('damage') || this._weaponDamage;
    let hp = enemy.getData('hp') - damage;
    enemy.setData('hp', hp);

    // Destroy the bullet
    bullet.destroy();

    // Flash white on hit for visual feedback
    enemy.setTint(0xffffff);
    this.time.delayedCall(80, () => {
      if (enemy.active) enemy.setTint(0xaa44ff);
    });

    if (hp <= 0) {
      this._killEnemy(enemy);
    }
  }

  /**
   * Enemy-player overlap callback.
   * Deals 1 contact damage with a cooldown between hits.
   */
  _onEnemyHitPlayer(_player, enemy) {
    if (this._isComplete || this._playerDead) return;
    if (!enemy.active) return;

    const now = this.time.now;
    if (now - this._lastContactTime < POCKET_DIMENSION.PLAYER_CONTACT_COOLDOWN) return;
    this._lastContactTime = now;

    // Player takes 1 damage
    this._pocketHP -= 1;
    this._hpText.setText(`HP: ${this._pocketHP}`);

    // Damage flash on player
    this.player.setTint(0xff4444);
    this.time.delayedCall(150, () => {
      if (this.player?.active) this.player.setTint(0xdddddd);
    });

    // Camera shake for impact feel
    this.cameras.main.shake(100, 0.005);

    // Destroy the contacting enemy
    enemy.destroy();

    // Check for death
    if (this._pocketHP <= 0) {
      this._onPlayerDeath();
    }
  }

  /**
   * Kill an enemy — particle burst, increment kills, log when near cap.
   */
  _killEnemy(enemy) {
    if (!enemy.active) return;

    // Simple particle burst at death position (Graphics flash)
    this._flashCircle(enemy.x, enemy.y, 0xaa44ff, 20);

    this._enemiesKilled++;
    this._killsText.setText(`Kills: ${this._enemiesKilled}`);

    enemy.destroy();
  }

  /**
   * Quick visual flash circle at a position (replaces particle emitter for perf).
   */
  _flashCircle(x, y, color, radius) {
    const gfx = this.add.graphics();
    gfx.fillStyle(color, 0.6);
    gfx.fillCircle(x, y, radius);
    gfx.setDepth(20);
    this.tweens.add({
      targets: gfx,
      alpha: 0,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 200,
      onComplete: () => gfx.destroy(),
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // MINI-BOSS (WARP-05)
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Spawn the mini-boss at 5 seconds remaining (10s into the pocket dimension).
   * Large, golden-purple enemy that fires projectiles at the player.
   */
  _spawnMiniboss() {
    if (this._minibossSpawned) return;
    this._minibossSpawned = true;

    const mbKey = '_pocketMiniboss';
    if (!this.textures.exists(mbKey)) {
      const gfx = this.add.graphics();
      gfx.fillStyle(0xffaa44, 1);
      gfx.fillCircle(20, 20, 20);
      gfx.lineStyle(3, 0xaa44ff, 1);
      gfx.strokeCircle(20, 20, 20);
      gfx.generateTexture(mbKey, 40, 40);
      gfx.destroy();
    }

    // Spawn from top-center of arena
    this._miniboss = this.physics.add.image(ARENA_W / 2, 40, mbKey);
    this._miniboss.setScale(2.0); // 2x scale for visibility
    this._miniboss.setTint(0xffaa44);
    this._miniboss.setDepth(12);
    this._miniboss.body.setCollideWorldBounds(true);

    // Mini-boss data
    this._miniboss.setData('hp', POCKET_DIMENSION.MINIBOSS_HP);
    this._miniboss.setData('maxHP', POCKET_DIMENSION.MINIBOSS_HP);
    this._miniboss.setData('speed', POCKET_DIMENSION.MINIBOSS_SPEED);
    this._miniboss.setData('type', 'miniboss');

    // Pulsing glow effect
    if (this._miniboss.preFX) {
      this._miniboss.preFX.addGlow(0xffaa44, 4, 0, false, 0.1, 12);
    }
    this.tweens.add({
      targets: this._miniboss,
      scaleX: 2.2,
      scaleY: 2.2,
      yoyo: true,
      repeat: -1,
      duration: 800,
      ease: 'Sine.easeInOut',
    });

    // "MINI-BOSS" label above the boss
    this._minibossLabel = this.add.text(0, 0, 'MINI-BOSS', {
      fontFamily: 'Arial',
      fontSize: '20px',
      color: '#ffaa44',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 3,
    })
      .setOrigin(0.5)
      .setDepth(200);

    // Overlap: player bullets can hit the mini-boss
    this.physics.add.overlap(this.bullets, this._miniboss, this._onBulletHitMiniboss, null, this);
    // Overlap: mini-boss contact with player
    this.physics.add.overlap(this.player, this._miniboss, this._onEnemyHitPlayer, null, this);

    // Camera flash to announce
    this.cameras.main.flash(300, 255, 170, 68);

    DebugLogger.instance?.log('GAME', '[WarpRift] Mini-boss spawned in pocket dimension');
  }

  /**
   * Bullet-miniboss overlap callback.
   */
  _onBulletHitMiniboss(bullet, miniboss) {
    if (!bullet.active || !miniboss.active) return;

    const damage = bullet.getData('damage') || this._weaponDamage;
    let hp = miniboss.getData('hp') - damage;
    miniboss.setData('hp', hp);
    bullet.destroy();

    // White flash on hit
    miniboss.setTint(0xffffff);
    this.time.delayedCall(80, () => {
      if (miniboss.active) miniboss.setTint(0xffaa44);
    });

    if (hp <= 0) {
      this._flashCircle(miniboss.x, miniboss.y, 0xffaa44, 40);
      this._enemiesKilled += 5; // bonus kills for mini-boss
      this._killsText.setText(`Kills: ${this._enemiesKilled}`);
      miniboss.destroy();
      this._miniboss = null;
      if (this._minibossLabel) {
        this._minibossLabel.destroy();
        this._minibossLabel = null;
      }
      DebugLogger.instance?.log('GAME', '[WarpRift] Mini-boss destroyed!');
    }
  }

  /**
   * Fire a projectile from the mini-boss toward the player.
   * Called from update() based on fire interval.
   */
  _minibossFire(time) {
    if (!this._miniboss?.active || !this.player?.active) return;
    if (time - this._minibossLastFire < POCKET_DIMENSION.MINIBOSS_FIRE_INTERVAL) return;
    if (this._minibossBullets.length >= POCKET_DIMENSION.MINIBOSS_BULLET_CAP) return;
    this._minibossLastFire = time;

    const angle = Math.atan2(
      this.player.y - this._miniboss.y,
      this.player.x - this._miniboss.x,
    );

    const mbBulletKey = '_pocketMBBullet';
    if (!this.textures.exists(mbBulletKey)) {
      const gfx = this.add.graphics();
      gfx.fillStyle(0xff6644, 1);
      gfx.fillCircle(5, 5, 5);
      gfx.generateTexture(mbBulletKey, 10, 10);
      gfx.destroy();
    }

    const bx = this._miniboss.x + Math.cos(angle) * 30;
    const by = this._miniboss.y + Math.sin(angle) * 30;
    const bullet = this.physics.add.image(bx, by, mbBulletKey);
    bullet.setDepth(50);
    bullet.body.setVelocity(
      Math.cos(angle) * 350,
      Math.sin(angle) * 350,
    );

    this._minibossBullets.push(bullet);

    // Overlap: mini-boss bullet hits player
    this.physics.add.overlap(this.player, bullet, (_p, b) => {
      if (this._isComplete || this._playerDead) return;
      const now = this.time.now;
      if (now - this._lastContactTime < POCKET_DIMENSION.PLAYER_CONTACT_COOLDOWN) return;
      this._lastContactTime = now;
      this._pocketHP -= 1;
      this._hpText.setText(`HP: ${this._pocketHP}`);
      this.player.setTint(0xff4444);
      this.time.delayedCall(150, () => {
        if (this.player?.active) this.player.setTint(0xdddddd);
      });
      this.cameras.main.shake(100, 0.005);
      b.destroy();
      const idx = this._minibossBullets.indexOf(b);
      if (idx !== -1) this._minibossBullets.splice(idx, 1);
      if (this._pocketHP <= 0) this._onPlayerDeath();
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // SURVIVAL / DEATH OUTCOMES
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Called when the 15-second timer reaches 0 — player survived!
   * Kill all enemies, show rewards, dissolve back to GameScene.
   */
  _onSurvival() {
    if (this._isComplete) return;
    this._isComplete = true;

    // Stop enemy spawning
    this._spawnTimer?.remove(false);

    // Kill all remaining enemies with flash bursts
    const enemies = this.enemies.getChildren().slice();
    for (const e of enemies) {
      if (e.active) {
        this._flashCircle(e.x, e.y, 0xaa44ff, 15);
        e.destroy();
      }
    }

    // Kill mini-boss if alive
    if (this._miniboss?.active) {
      this._flashCircle(this._miniboss.x, this._miniboss.y, 0xffaa44, 30);
      this._miniboss.destroy();
      this._miniboss = null;
    }
    if (this._minibossLabel) {
      this._minibossLabel.destroy();
      this._minibossLabel = null;
    }

    // Clean up mini-boss bullets
    for (const b of this._minibossBullets) {
      if (b?.active) b.destroy();
    }
    this._minibossBullets = [];

    // Camera flash (white)
    this.cameras.main.flash(300, 255, 255, 255);

    // "SURVIVED!" text
    this.add.text(ARENA_W / 2, ARENA_H / 2 - 60, 'SURVIVED!', {
      fontFamily: 'Arial',
      fontSize: '80px',
      color: '#44ff44',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 6,
    })
      .setOrigin(0.5)
      .setDepth(300);

    // "+5x XP" text
    const xpReward = this._enemiesKilled * POCKET_DIMENSION.REWARD_XP_MULT;
    this.add.text(ARENA_W / 2, ARENA_H / 2 + 20, `+${xpReward} XP (5x)`, {
      fontFamily: 'Arial',
      fontSize: '40px',
      color: '#88ff88',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5)
      .setDepth(300);

    // "WEAPON UPGRADE" text
    this.add.text(ARENA_W / 2, ARENA_H / 2 + 70, 'WEAPON UPGRADE!', {
      fontFamily: 'Arial',
      fontSize: '36px',
      color: '#ffcc00',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5)
      .setDepth(300);

    DebugLogger.instance?.log('GAME',
      `[WarpRift] Pocket dimension survived: ${this._enemiesKilled} kills, XP reward: ${xpReward}`);

    // After 2-second delay, exit to GameScene with reward data
    this.time.delayedCall(2000, () => {
      this._exitToPocketResult(true, {
        xpReward,
        weaponUpgrade: true,
        enemiesKilled: this._enemiesKilled,
        survived: true,
      });
    });
  }

  /**
   * Called when player HP reaches 0 — dramatic death, then game over.
   */
  _onPlayerDeath() {
    if (this._playerDead) return;
    this._playerDead = true;

    // Stop enemy spawning
    this._spawnTimer?.remove(false);

    // Explosion effect at player position
    this._flashCircle(this.player.x, this.player.y, 0xff4444, 40);
    this.cameras.main.shake(300, 0.01);

    // Hide player
    if (this.player?.active) {
      this.player.setAlpha(0);
      this.player.body.enable = false;
    }

    // "ELIMINATED" text
    this.add.text(ARENA_W / 2, ARENA_H / 2, 'ELIMINATED', {
      fontFamily: 'Arial',
      fontSize: '72px',
      color: '#ff4444',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 6,
    })
      .setOrigin(0.5)
      .setDepth(300);

    const elapsedInPocket = (POCKET_DIMENSION.SURVIVAL_TIME - this._survivalTimer) / 1000;
    DebugLogger.instance?.log('GAME',
      `[WarpRift] Player died in pocket dimension at ${elapsedInPocket.toFixed(1)}s`);

    // After 1.5s, dissolve to Results scene (game over)
    this.time.delayedCall(1500, () => {
      this._exitToPocketResult(false);
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // EXIT LOGIC
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Exit the pocket dimension — dissolve back to GameScene (survived) or
   * ResultsScene (died). Passes full round-trip state data.
   *
   * @param {boolean} survived -- true if player survived the pocket dimension
   * @param {Object} rewards -- reward data { xpReward, weaponUpgrade, enemiesKilled, survived }
   */
  _exitToPocketResult(survived, rewards = {}) {
    if (this._exiting) return;
    this._exiting = true;

    // SFX: warp exit sound when leaving pocket dimension
    if (this.sound?.get('warp_exit')) {
      this.sound.play('warp_exit', { volume: 0.5 });
    }

    if (survived) {
      const returnData = {
        returnFromRift: true,
        returnX: this._returnX,
        returnY: this._returnY,
        survived: true,
        rewards,
        // Preserved run state — GameScene.create() restores these on returnFromRift
        runElapsed: this._runElapsed,
        score: this._score,
        totalKills: this._totalKills + this._enemiesKilled,
        credits: this._credits,
        playerHP: this._pocketHP,
        playerMaxHP: this._playerMaxHP,
        playerShield: this._playerShield,
        playerMaxShield: this._playerMaxShield,
        seed: this._seed,
        starterWeaponId: this._starterWeaponId,
        dev: this._devMode,
        currentWave: this._currentWave, // preserve wave number for WaveManager resume
      };

      DebugLogger.instance?.log('GAME',
        '[WarpRift] Player survived pocket dimension — returning to GameScene');

      SceneTransitionManager.dissolveToScene(this, 'Game', returnData);
    } else {
      DebugLogger.instance?.log('GAME',
        '[WarpRift] Player died in pocket dimension — game over');

      SceneTransitionManager.dissolveToScene(this, 'Results', {
        score: this._score,
        totalKills: this._totalKills + this._enemiesKilled,
        runElapsed: this._runElapsed,
        diedInRift: true,
      });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // UPDATE LOOP
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Main game loop — handles timer, movement, firing, enemy AI, mini-boss.
   */
  update(time, delta) {
    if (this._isComplete || this._playerDead) return;

    // ── Survival timer countdown ──────────────────────────────────────────
    this._survivalTimer -= delta;
    const seconds = Math.max(0, this._survivalTimer / 1000);
    this._timerText.setText(seconds.toFixed(1));

    // Color shift: white > 10s, yellow 5-10s, red < 5s
    if (seconds > 10) {
      this._timerText.setColor('#ffffff');
    } else if (seconds > 5) {
      this._timerText.setColor('#ffcc00');
    } else {
      this._timerText.setColor('#ff4444');
      // Pulse scale when below 5s for tension
      const pulse = 1.0 + 0.1 * Math.sin(time * 0.01);
      this._timerText.setScale(pulse);
    }

    // Timer reached 0 — survival!
    if (this._survivalTimer <= 0) {
      this._onSurvival();
      return;
    }

    // ── Mini-boss spawn check (5s remaining = 10s elapsed) ────────────────
    if (this._hasMiniboss && !this._minibossSpawned && seconds <= 5) {
      this._spawnMiniboss();
    }

    // ── Player movement (WASD / arrows) ───────────────────────────────────
    this._handleMovement();

    // ── Auto-fire weapon ──────────────────────────────────────────────────
    this._autoFire(time);

    // ── Move enemies toward player ────────────────────────────────────────
    this._updateEnemies();

    // ── Update mini-boss ──────────────────────────────────────────────────
    this._updateMiniboss(time);

    // ── Clean up off-screen bullets ───────────────────────────────────────
    this._cleanupBullets();
  }

  /**
   * Handle player WASD/arrow movement with speed matching GameScene.
   */
  _handleMovement() {
    if (!this.player?.active) return;

    const speed = 240; // px/s — matches base player speed in GameScene
    let vx = 0;
    let vy = 0;

    if (this.cursors.left.isDown || this.wasd.left.isDown) vx -= speed;
    if (this.cursors.right.isDown || this.wasd.right.isDown) vx += speed;
    if (this.cursors.up.isDown || this.wasd.up.isDown) vy -= speed;
    if (this.cursors.down.isDown || this.wasd.down.isDown) vy += speed;

    // Diagonal normalization
    if (vx !== 0 && vy !== 0) {
      const inv = 1 / Math.SQRT2;
      vx *= inv;
      vy *= inv;
    }

    this.player.body.setVelocity(vx, vy);
  }

  /**
   * Move all active enemies toward the player each frame.
   */
  _updateEnemies() {
    if (!this.player?.active) return;

    const children = this.enemies.getChildren();
    for (let i = 0; i < children.length; i++) {
      const e = children[i];
      if (!e.active) continue;

      const speed = e.getData('speed') || 150;
      const dx = this.player.x - e.x;
      const dy = this.player.y - e.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 0) {
        e.body.setVelocity(
          (dx / dist) * speed,
          (dy / dist) * speed,
        );
      }
    }
  }

  /**
   * Update mini-boss: movement toward player, firing, label position, bullets cleanup.
   */
  _updateMiniboss(time) {
    if (!this._miniboss?.active) return;

    // Move toward player
    const speed = this._miniboss.getData('speed') || POCKET_DIMENSION.MINIBOSS_SPEED;
    const dx = this.player.x - this._miniboss.x;
    const dy = this.player.y - this._miniboss.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 0) {
      this._miniboss.body.setVelocity(
        (dx / dist) * speed,
        (dy / dist) * speed,
      );
    }

    // Update label position
    if (this._minibossLabel?.active) {
      this._minibossLabel.setPosition(this._miniboss.x, this._miniboss.y - 50);
    }

    // Fire projectiles at player
    this._minibossFire(time);

    // Clean up off-screen mini-boss bullets
    for (let i = this._minibossBullets.length - 1; i >= 0; i--) {
      const b = this._minibossBullets[i];
      if (!b?.active || b.x < -20 || b.x > ARENA_W + 20 || b.y < -20 || b.y > ARENA_H + 20) {
        if (b?.active) b.destroy();
        this._minibossBullets.splice(i, 1);
      }
    }
  }

  /**
   * Destroy player bullets that have left the arena bounds.
   */
  _cleanupBullets() {
    const children = this.bullets.getChildren();
    for (let i = children.length - 1; i >= 0; i--) {
      const b = children[i];
      if (b.active && (b.x < -20 || b.x > ARENA_W + 20 || b.y < -20 || b.y > ARENA_H + 20)) {
        b.destroy();
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VISUAL SETUP (RETAINED FROM PLAN 01)
  // ═══════════════════════════════════════════════════════════════════════════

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
      const cx = 200 + (i * 317) % ARENA_W;
      const cy = 150 + (i * 251) % ARENA_H;
      const rx = 200 + (i * 89) % 300;
      const ry = 150 + (i * 67) % 200;
      gfx.fillEllipse(cx, cy, rx * 2, ry * 2);
    }

    // Star dots
    gfx.fillStyle(0xffffff, 0.5);
    for (let i = 0; i < 120; i++) {
      const x = (i * 163 + 47) % ARENA_W;
      const y = (i * 131 + 29) % ARENA_H;
      const alpha = 0.3 + (i % 5) * 0.1;
      const size = 1 + (i % 3);
      gfx.fillStyle(0xffffff, alpha);
      gfx.fillCircle(x, y, size);
    }

    // Bright accent stars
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
}
