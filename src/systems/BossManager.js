import { GAME, WORLD, BOSS_ENCOUNTER } from "../config/constants.js";
import { AAXBoss } from "../entities/AAXBoss.js";
import { AreaBoss } from "../entities/Boss.js";
import { FiggyKunBoss } from "../entities/FiggyKunBoss.js";
import { VoidWalkerBoss } from "../entities/VoidWalkerBoss.js";
import { triggerVictory } from "../scenes/GameScenePlayer.js";
import { applyEnemyBulletGlow } from "../utils/CombatUtils.js";
import { CameraFXManager } from "./CameraFXManager.js";

const BOSS_SCALE = 0.5;
const BOSS_02_SCALE = 0.65;
const ENEMY_BULLET_SCALE = 0.15;

export class BossManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.sprite = null;
    this.hp = 0;
    this.maxHP = 0;
    this.phase = 1;
    this.active = false;
    this.fireTimer = null;
    this.aaxBoss = null;
    this._activeAreaBoss = null; // AreaBoss instance for boss_01 / boss_02
    this._bossSpawnTime = null;  // Phase 22: timestamp for time-to-kill tracking
    this._warningArrow = null;   // Phase 22: directional warning indicator
    this._warningText = null;    // Phase 22: "WARNING" text during pre-spawn
  }

  // ── Phase 22: World-space spawn + camera zoom + warning + debug logging ──

  /**
   * Calculate boss spawn position outside the camera viewport.
   * Uses BOSS_ENCOUNTER.SPAWN_OFFSET (400px) beyond the viewport edge,
   * clamped to WORLD bounds. Same pattern as WaveManager.getEdgeSpawnPosition()
   * but with a larger offset for dramatic boss entrances.
   */
  getBossSpawnPosition(direction) {
    const cam = this.scene.cameras.main;
    const wv = cam.worldView;
    const offset = BOSS_ENCOUNTER.SPAWN_OFFSET;
    let x, y;

    switch (direction) {
      case 'top':
        x = wv.x + wv.width / 2;
        y = wv.y - offset;
        break;
      case 'bottom':
        x = wv.x + wv.width / 2;
        y = wv.y + wv.height + offset;
        break;
      case 'left':
        x = wv.x - offset;
        y = wv.y + wv.height / 2;
        break;
      case 'right':
        x = wv.x + wv.width + offset;
        y = wv.y + wv.height / 2;
        break;
      default:
        x = wv.x + wv.width / 2;
        y = wv.y - offset;
    }

    // Clamp to world bounds so bosses never spawn outside the map
    x = Phaser.Math.Clamp(x, 0, WORLD.WIDTH);
    y = Phaser.Math.Clamp(y, 0, WORLD.HEIGHT);
    return { x, y };
  }

  /** Zoom camera to boss-fight level (0.85x over 1000ms). */
  _zoomForBoss() {
    this.scene.cameras.main.zoomTo(
      BOSS_ENCOUNTER.ZOOM_LEVEL,
      BOSS_ENCOUNTER.ZOOM_IN_DURATION,
      BOSS_ENCOUNTER.ZOOM_EASE_IN,
      true,
    );
  }

  /** Restore camera zoom to 1.0x after boss death (500ms). */
  _zoomRestore() {
    this.scene.cameras.main.zoomTo(
      1.0,
      BOSS_ENCOUNTER.ZOOM_OUT_DURATION,
      BOSS_ENCOUNTER.ZOOM_EASE_OUT,
      true,
    );
  }

  /**
   * Hard reset camera zoom to 1.0 — called from GameScene.create() to
   * prevent stale zoom state from leaking across scene restarts.
   */
  resetZoom() {
    this.scene.cameras.main.setZoom(1.0);
  }

  /**
   * Show a screen-edge arrow indicator and "WARNING" text pointing toward
   * the boss approach direction. Uses setScrollFactor(0) so it stays
   * fixed on the HUD layer regardless of camera position.
   */
  _showWarningIndicator(direction) {
    this._cleanupWarning();

    const scene = this.scene;
    const size = BOSS_ENCOUNTER.WARNING_ARROW_SIZE;
    const depth = BOSS_ENCOUNTER.WARNING_DEPTH;
    const color = BOSS_ENCOUNTER.WARNING_COLOR;

    // Arrow position and triangle points based on approach direction
    let ax, ay, points;
    switch (direction) {
      case 'top':
        ax = GAME.WIDTH / 2;
        ay = 60;
        points = [{ x: 0, y: -size }, { x: -size, y: size }, { x: size, y: size }];
        break;
      case 'bottom':
        ax = GAME.WIDTH / 2;
        ay = GAME.HEIGHT - 60;
        points = [{ x: 0, y: size }, { x: -size, y: -size }, { x: size, y: -size }];
        break;
      case 'left':
        ax = 60;
        ay = GAME.HEIGHT / 2;
        points = [{ x: -size, y: 0 }, { x: size, y: -size }, { x: size, y: size }];
        break;
      case 'right':
        ax = GAME.WIDTH - 60;
        ay = GAME.HEIGHT / 2;
        points = [{ x: size, y: 0 }, { x: -size, y: -size }, { x: -size, y: size }];
        break;
      default:
        ax = GAME.WIDTH / 2;
        ay = 60;
        points = [{ x: 0, y: -size }, { x: -size, y: size }, { x: size, y: size }];
    }

    // Draw filled triangle arrow
    const arrow = scene.add.triangle(
      ax, ay,
      points[0].x, points[0].y,
      points[1].x, points[1].y,
      points[2].x, points[2].y,
      color,
    ).setDepth(depth).setScrollFactor(0);

    // "WARNING" text adjacent to arrow
    const textOffset = 40;
    let tx = ax, ty = ay;
    if (direction === 'top') ty += textOffset;
    else if (direction === 'bottom') ty -= textOffset;
    else if (direction === 'left') tx += textOffset + 20;
    else if (direction === 'right') tx -= textOffset + 20;

    const warnText = scene.add.text(tx, ty, 'WARNING', {
      fontFamily: 'Arial Black, Arial',
      fontSize: BOSS_ENCOUNTER.WARNING_TEXT_SIZE,
      color: '#ff4444',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(depth).setScrollFactor(0);

    this._warningArrow = arrow;
    this._warningText = warnText;

    // Pulse tween: alpha from 1 to 0.3, yoyo, repeat N times
    scene.tweens.add({
      targets: [arrow, warnText],
      alpha: { from: 1, to: 0.3 },
      yoyo: true,
      repeat: BOSS_ENCOUNTER.WARNING_FLASH_COUNT,
      duration: BOSS_ENCOUNTER.WARNING_FLASH_DURATION,
      onComplete: () => {
        this._cleanupWarning();
      },
    });

    // PART-07: Fire expanding red particle rings at the boss spawn point
    const spawnPos = this.getBossSpawnPosition(direction);
    this._startWarningRings(spawnPos.x, spawnPos.y);
  }

  /** Log boss spawn event to DebugLogger with structured context. */
  _logBossSpawn(bossType) {
    this._bossSpawnTime = Date.now();
    window.debugLog?.log(BOSS_ENCOUNTER.DEBUG_CATEGORY, 'Boss spawned: ' + bossType, {
      bossType,
      spawnTime: this._bossSpawnTime,
      playerPos: { x: this.scene.player?.x, y: this.scene.player?.y },
      wave: this.scene.waveManager?.currentWave,
    });
  }

  /** Log boss defeat event with time-to-kill metric. */
  _logBossDefeat(bossType) {
    const timeToKill = Date.now() - (this._bossSpawnTime || Date.now());
    window.debugLog?.log(BOSS_ENCOUNTER.DEBUG_CATEGORY, 'Boss defeated: ' + bossType, {
      bossType,
      timeToKill,
      wave: this.scene.waveManager?.currentWave,
    });
  }

  // ── PART-07: Boss warning expanding particle rings ──────────────────────

  /**
   * Fire 4 expanding red particle rings over 2 seconds at the boss spawn
   * position in world space. Complements the HUD-layer arrow/text warning.
   * Each ring is a full 360-degree burst that expands outward and fades.
   */
  _startWarningRings(spawnX, spawnY) {
    if (!this.scene.particles) return;

    const RING_COUNT = 4;
    const RING_INTERVAL = 500; // 4 rings over 2 seconds = 500ms apart

    for (let i = 0; i < RING_COUNT; i++) {
      this.scene.time.delayedCall(i * RING_INTERVAL, () => {
        if (!this.scene?.particles) return;

        // Each ring: burst of particles in a full 360-degree circle
        this.scene.particles.burst(spawnX, spawnY, {
          texture: 'particle_ring',
          count: 24,          // Enough particles to form a visible ring
          lifespan: 600,
          speed: { min: 150, max: 250 },  // Expands outward
          scale: { start: 0.4, end: 0.1 },
          alpha: { start: 0.8, end: 0 },
          tint: [0xff2200, 0xff4400, 0xff0000],  // Red danger palette
          angle: { min: 0, max: 360 },
        });
      });
    }
  }

  /** Clean up warning arrow and text if they still exist. */
  _cleanupWarning() {
    if (this._warningArrow) { this._warningArrow.destroy(); this._warningArrow = null; }
    if (this._warningText) { this._warningText.destroy(); this._warningText = null; }
  }

  // ── Area Boss routing (boss_01 / boss_02) ─────────────────────────────────

  spawnBoss(bossType, direction) {
    console.log('[DEBUG] BossManager.spawnBoss called with:', bossType, direction);

    // Phase 22: camera zoom + debug logging for all boss types
    this._zoomForBoss();
    this._logBossSpawn(bossType);

    // Phase 29: activate containment arena centered on player position (ARENA-01)
    const scene = this.scene;
    scene.bossArena?.activate(scene.player.x, scene.player.y);

    // FiGGY-KUN — dedicated Dark Souls-style boss fight
    if (bossType === 'boss_01') {
      this._activeAreaBoss = new FiggyKunBoss(this.scene);
      this.scene.areaBoss = this._activeAreaBoss;

      // Wire collision: player bullets → boss sprite
      this.scene.physics.add.overlap(
        this.scene.playerBullets,
        this._activeAreaBoss.sprite,
        (bullet, bossSprite) => {
          if (!bullet.active || bullet.getData('_hitBoss')) return;
          // Phase 3 drone immunity: let bullets pass through boss to hit drones
          if (this._activeAreaBoss._bossImmune) return;
          bullet.setData('_hitBoss', true);
          const dmg = bullet.getData('damage') || this.scene.playerDamage || 10;
          this._activeAreaBoss.takeDamage(dmg);
          _playBossHitSpark(this.scene, bullet.x, bullet.y);
          if (this.scene.floatingText) {
            this.scene.floatingText.spawnHit(bossSprite.x, bossSprite.y - 20, dmg);
          }
          bullet.setActive(false).setVisible(false);
          if (bullet.body) bullet.body.enable = false;
        },
        null,
        this,
      );

      // Wire collision: weapon bullets → boss sprite
      if (this.scene.weaponManager?.weaponBullets) {
        this.scene.physics.add.overlap(
          this.scene.weaponManager.weaponBullets,
          this._activeAreaBoss.sprite,
          (bullet, bossSprite) => {
            if (!bullet.active || bullet.getData('_hitBoss')) return;
            // Phase 3 drone immunity: let bullets pass through boss to hit drones
            if (this._activeAreaBoss._bossImmune) return;
            bullet.setData('_hitBoss', true);
            const dmg = bullet.getData('damage') || this.scene.playerDamage || 10;
            const pierce = bullet.getData('pierce') || 0;
            const pierceCount = bullet.getData('pierceCount') || 0;
            this._activeAreaBoss.takeDamage(dmg);
            _playBossHitSpark(this.scene, bullet.x, bullet.y);
            if (this.scene.floatingText) {
              this.scene.floatingText.spawnHit(bossSprite.x, bossSprite.y - 20, dmg);
            }
            if (pierceCount < pierce) {
              bullet.setData('pierceCount', pierceCount + 1);
              // _hitBoss stays true — piercing bullets pass through but only damage boss once
            } else {
              bullet.setActive(false).setVisible(false);
              if (bullet.body) bullet.body.enable = false;
            }
          },
          null,
          this,
        );
      }

      this.active = true;
      return;
    }

    if (bossType === 'void_walker') {
      this._activeAreaBoss = new VoidWalkerBoss(this.scene);
      this.scene.areaBoss = this._activeAreaBoss;

      // Wire collision: player bullets → boss sprite
      this.scene.physics.add.overlap(
        this.scene.playerBullets,
        this._activeAreaBoss.sprite,
        (bullet, bossSprite) => {
          if (!bullet.active || bullet.getData('_hitBoss')) return;
          if (this._activeAreaBoss._entering) return;
          bullet.setData('_hitBoss', true);
          const dmg = bullet.getData('damage') || this.scene.playerDamage || 10;
          this._activeAreaBoss.takeDamage(dmg);
          _playBossHitSpark(this.scene, bullet.x, bullet.y);
          if (this.scene.floatingText) {
            this.scene.floatingText.spawnHit(bossSprite.x, bossSprite.y - 20, dmg);
          }
          bullet.setActive(false).setVisible(false);
          if (bullet.body) bullet.body.enable = false;
        },
        null,
        this,
      );

      // Wire collision: weapon bullets → boss sprite
      if (this.scene.weaponManager?.weaponBullets) {
        this.scene.physics.add.overlap(
          this.scene.weaponManager.weaponBullets,
          this._activeAreaBoss.sprite,
          (bullet, bossSprite) => {
            if (!bullet.active || bullet.getData('_hitBoss')) return;
            if (this._activeAreaBoss._entering) return;
            bullet.setData('_hitBoss', true);
            const dmg = bullet.getData('damage') || this.scene.playerDamage || 10;
            const pierce = bullet.getData('pierce') || 0;
            const pierceCount = bullet.getData('pierceCount') || 0;
            this._activeAreaBoss.takeDamage(dmg);
            _playBossHitSpark(this.scene, bullet.x, bullet.y);
            if (this.scene.floatingText) {
              this.scene.floatingText.spawnHit(bossSprite.x, bossSprite.y - 20, dmg);
            }
            if (pierceCount < pierce) {
              bullet.setData('pierceCount', pierceCount + 1);
            } else {
              bullet.setActive(false).setVisible(false);
              if (bullet.body) bullet.body.enable = false;
            }
          },
          null,
          this,
        );
      }

      this.active = true;
      return;
    }

    if (bossType === 'boss_02' || bossType === 'boss_03') {
      this._activeAreaBoss = new AreaBoss(this.scene, bossType);
      this.scene.areaBoss = this._activeAreaBoss;

      // Wire collision: player bullets → boss sprite
      this.scene.physics.add.overlap(
        this.scene.playerBullets,
        this._activeAreaBoss.sprite,
        (bullet, bossSprite) => {
          if (!bullet.active || bullet.getData('_hitBoss')) return;
          bullet.setData('_hitBoss', true);
          const dmg = bullet.getData('damage') || this.scene.playerDamage || 10;
          this._activeAreaBoss.takeDamage(dmg);
          _playBossHitSpark(this.scene, bullet.x, bullet.y);
          if (this.scene.floatingText) {
            this.scene.floatingText.spawnHit(bossSprite.x, bossSprite.y - 20, dmg);
          }
          bullet.setActive(false).setVisible(false);
          if (bullet.body) bullet.body.enable = false;
        },
        null,
        this,
      );

      // Wire collision: weapon bullets → boss sprite
      if (this.scene.weaponManager?.weaponBullets) {
        this.scene.physics.add.overlap(
          this.scene.weaponManager.weaponBullets,
          this._activeAreaBoss.sprite,
          (bullet, bossSprite) => {
            if (!bullet.active || bullet.getData('_hitBoss')) return;
            bullet.setData('_hitBoss', true);
            const dmg = bullet.getData('damage') || this.scene.playerDamage || 10;
            const pierce = bullet.getData('pierce') || 0;
            const pierceCount = bullet.getData('pierceCount') || 0;
            this._activeAreaBoss.takeDamage(dmg);
            _playBossHitSpark(this.scene, bullet.x, bullet.y);
            if (this.scene.floatingText) {
              this.scene.floatingText.spawnHit(bossSprite.x, bossSprite.y - 20, dmg);
            }
            if (pierceCount < pierce) {
              bullet.setData('pierceCount', pierceCount + 1);
              // _hitBoss stays true — piercing bullets pass through but only damage boss once
            } else {
              bullet.setActive(false).setVisible(false);
              if (bullet.body) bullet.body.enable = false;
            }
          },
          null,
          this,
        );
      }

      this.active = true;
      return;
    }
    // Fall through to legacy spawn for boss_aax and others
    this.spawn(bossType, 0, false, direction);
  }

  // Called every frame from BossManager.update()
  updateAreaBoss(time, delta) {
    if (this._activeAreaBoss && !this._activeAreaBoss._isDead) {
      this._activeAreaBoss.update(time, delta);
    }
  }

  spawn(bossKey, hp, instant, direction) {
    // Switch to epic boss music and fire entry voice chatter
    this.scene.audio.setMusicPhase('boss');
    this.scene.voice?.fireChatter('boss_entry');

    // Reset HP threshold voice flags
    this._voiced75 = false;
    this._voiced50 = false;
    this._voicedRegen = false;
    this._voicedP2Entry = false;
    this._voicedP2_25 = false;

    if (bossKey === "boss_aax") {
      this.aaxBoss = new AAXBoss(this.scene, this.random, this);
      this.aaxBoss.spawn(hp, instant);
      this.active = true;

      // Wire weapon bullets → AAX boss sprite (tracker bolts, railgun, etc.)
      if (this.scene.weaponManager?.weaponBullets && this.aaxBoss.sprite) {
        this.scene.physics.add.overlap(
          this.scene.weaponManager.weaponBullets,
          this.aaxBoss.sprite,
          (bullet, bossSprite) => {
            if (!bullet.active) return;
            if (!this.aaxBoss?.active) return;
            const dmg = bullet.getData('damage') || this.scene.playerDamage || 10;
            const pierce = bullet.getData('pierce') || 0;
            const pierceCount = bullet.getData('pierceCount') || 0;
            this.aaxBoss.takeDamage(dmg);
            _playBossHitSpark(this.scene, bullet.x, bullet.y);
            // Respect pierce: don't deactivate if bullet can still pierce
            if (pierceCount < pierce) {
              bullet.setData('pierceCount', pierceCount + 1);
            } else {
              bullet.setActive(false).setVisible(false);
              if (bullet.body) bullet.body.enable = false;
            }
          },
          null,
          this,
        );
      }

      return;
    }

    const scene = this.scene;
    this.active = true;
    this.hp = hp;
    this.maxHP = hp;
    this.phase = 1;

    // Phase 22: world-space spawn position — relative to camera viewport, not hardcoded
    const spawnDir = direction || 'top';
    const spawnPos = this.getBossSpawnPosition(spawnDir);
    const cam = scene.cameras.main;
    const wv = cam.worldView;

    this.sprite = scene.physics.add.image(spawnPos.x, spawnPos.y, bossKey);
    this.sprite.setScale(BOSS_SCALE).setDepth(12);
    this.sprite.body.setSize(this.sprite.width * 0.7, this.sprite.height * 0.7);

    // Fly-in target: center of current viewport
    const targetY = wv.y + 250;

    scene.tweens.add({
      targets: this.sprite,
      y: targetY,
      duration: 2000,
      ease: "Sine.easeOut",
      onComplete: () => {
        if (this.sprite) this.sprite.setVisible(true).setActive(true);
        this.startAttack();
      },
    });

    scene.hud.showBossHP(this.hp, this.maxHP);
    scene.physics.add.overlap(
      scene.playerBullets,
      this.sprite,
      null,
      (a, b) => {
        const bullet = a.texture?.key?.startsWith("boss_") ? b : a;
        this.onBulletHit(bullet);
        return false;
      },
      this,
    );
    scene.physics.add.overlap(
      this.sprite,
      scene.player,
      null,
      () => {
        scene.damagePlayer(20, 'bossContact'); // boss body contact damage
        return false;
      },
      this,
    );
  }

  update(time, delta) {
    if (this.aaxBoss?.active) {
      this.aaxBoss.update(time, delta);
      this.sprite = this.aaxBoss.sprite;
    }
    // Area boss update (boss_01 / boss_02)
    this.updateAreaBoss(time, delta);
  }

  onAAXBossDefeated() {
    this.active = false;
    this.aaxBoss = null;
    this.sprite = null;

    // Phase 29: dissolve arena BEFORE zoom restore for simultaneous collapse + zoom-out
    this.scene.bossArena?.dissolve();
    // Phase 22: restore camera zoom, log defeat, cleanup warning
    this._zoomRestore();
    this._logBossDefeat('boss_aax');
    this._cleanupWarning();

    this.scene.scoreManager?.addWaveClear?.(this.scene.waveManager?.currentWave);

    // Narrative: AAX defeat dialogue + ending sequence, then victory
    if (this.scene.narrative) {
      this.scene.narrative.onAAXDefeat(() => {
        triggerVictory(this.scene);
      });
    } else {
      triggerVictory(this.scene);
    }
  }

  startAttack() {
    if (!this.active || this.scene.isGameOver) return;
    const delay = this.phase === 3 ? 600 : this.phase === 2 ? 900 : 1200;
    this.fireTimer = this.scene.time.addEvent({
      delay,
      loop: true,
      callback: () => {
        if (!this.active || this.scene.isGameOver) return;
        this.fireBullets();
      },
    });

    // Phase 22: camera-relative strafe bounds instead of hardcoded GAME.WIDTH
    const strafeCam = this.scene.cameras.main.worldView;
    this.scene.tweens.add({
      targets: this.sprite,
      x: { from: strafeCam.x + 200, to: strafeCam.x + strafeCam.width - 200 },
      duration: 3000 / this.phase,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  fireBullets() {
    if (!this.sprite?.active) return;
    const scene = this.scene;
    const bx = this.sprite.x;
    const by = this.sprite.y + 80;

    if (this.phase >= 1) {
      scene.fireEnemyBullet({ x: bx, y: by });
    }
    if (this.phase >= 2) {
      scene.fireEnemyBullet({ x: bx - 60, y: by });
      scene.fireEnemyBullet({ x: bx + 60, y: by });
    }
    if (this.phase >= 3) {
      const angle = Math.atan2(scene.player.y - by, scene.player.x - bx);
      const b = scene.enemyBullets.get(bx, by);
      if (b) {
        b.setActive(true).setVisible(true);
        const useLudoLaser = scene.textures.exists('vfx_boss_laser');
        if (useLudoLaser) {
          b.setTexture('vfx_boss_laser', 0).clearTint().setScale(0.10);
          b.setBlendMode(Phaser.BlendModes.ADD);
          b._ludoBullet = true;
          b._bulletFrame = 0;
        } else {
          b.setScale(ENEMY_BULLET_SCALE * 1.3).setTintFill(0xFFAA00);
        }
        applyEnemyBulletGlow(b);
        b.body.enable = true;
        b.setData('damage', 20);
        b.setVelocity(Math.cos(angle) * 350, Math.sin(angle) * 350);
        b.setRotation(angle + Math.PI / 2);
        b.body.setSize(b.width * 0.5, b.height * 0.5);
        // Phase 22: camera-relative bullet cleanup instead of hardcoded GAME bounds
        const _bossCam = scene.cameras.main;
        b.update = function (_, delta) {
          const bwv = _bossCam.worldView;
          const pad = BOSS_ENCOUNTER.BULLET_CLEANUP_PAD;
          if (
            this.y > bwv.y + bwv.height + pad ||
            this.y < bwv.y - pad ||
            this.x < bwv.x - pad ||
            this.x > bwv.x + bwv.width + pad
          ) {
            this.setActive(false).setVisible(false);
            this.body.enable = false;
            return;
          }
          // Ludo frame animation
          if (this._ludoBullet) {
            this._bulletAnimTimer = (this._bulletAnimTimer || 0) + (delta || 16);
            if (this._bulletAnimTimer >= 70) {
              this._bulletAnimTimer -= 70;
              this._bulletFrame = (this._bulletFrame + 1) % 36;
              this.setFrame(this._bulletFrame);
            }
          }
        };
      }
      // Grunt harassment during boss fight is handled by WaveManager's
      // continuous spawning system (boss wave configs include minAlive grunts)
    }
  }

  onBulletHit(bullet) {
    if (!this.active || !bullet.active) return;
    const scene = this.scene;
    bullet.setActive(false).setVisible(false);
    bullet.body.enable = false;
    scene.scoreManager.shotsHit++;
    this.hp--;

    const ratio = this.hp / this.maxHP;

    // HP threshold voice chatter — one-shot flags prevent re-firing
    if (!this._voiced75 && ratio <= 0.75) {
      this._voiced75 = true;
      scene.voice?.fireChatter('boss_75');
    }
    if (!this._voiced50 && ratio <= 0.50) {
      this._voiced50 = true;
      scene.voice?.fireChatter('boss_50');
    }

    if (ratio <= 0.33 && this.phase < 3) {
      this.phase = 3;
      scene.cameras.main.shake(300, 0.01);
      // Phase 22: world-space floating text relative to boss position
      scene.showFloatingText(this.sprite.x, this.sprite.y + 60, "PHASE 3!", "#ff0000");
      if (this.fireTimer) this.fireTimer.destroy();
      this.startAttack();
    } else if (ratio <= 0.66 && this.phase < 2) {
      this.phase = 2;
      scene.cameras.main.shake(200, 0.008);
      scene.showFloatingText(this.sprite.x, this.sprite.y + 60, "PHASE 2!", "#ff8800");
      if (this.fireTimer) this.fireTimer.destroy();
      this.startAttack();
    }

    scene.hud.showBossHP(this.hp, this.maxHP);
    this.sprite.setTint(0xff0000);
    scene.time.delayedCall(50, () => {
      if (this.sprite?.active) this.sprite.clearTint();
    });

    if (this.hp <= 0) this.defeat();
  }

  defeat() {
    const scene = this.scene;
    this.active = false;
    if (this.fireTimer) this.fireTimer.destroy();

    // Phase 29: dissolve arena BEFORE zoom restore for simultaneous collapse + zoom-out
    this.scene.bossArena?.dissolve();
    // Phase 22: restore camera zoom, log defeat, cleanup warning
    this._zoomRestore();
    this._logBossDefeat('legacy');
    this._cleanupWarning();

    const pts = scene.scoreManager.addBossKill(scene.waveManager.currentWave);
    scene.score = scene.scoreManager.score;
    // Death chatter + victory music — fire before scene transitions
    scene.voice?.fireChatter('boss_death');
    scene.audio.playVictoryMusic();
    scene.explosions.play(
      this.sprite.x,
      this.sprite.y,
      "player_explosion",
      7,
      0.3,
    );
    // Phase 24: bloom flash on legacy boss death
    scene.cameraFX?.triggerBloom();
    // Phase 26: centralized boss death FX — dramatic shake, white flash, hitStop (FEEL-01/02/03)
    scene.cameraFX?.shake(
      CameraFXManager.SHAKE.BOSS_DEATH.duration,
      CameraFXManager.SHAKE.BOSS_DEATH.intensity,
    );
    const bf = CameraFXManager.FLASH.BOSS_DEATH;
    scene.cameraFX?.flash(bf.duration, bf.r, bf.g, bf.b);
    scene.cameraFX?.hitStop(CameraFXManager.HITSTOP.BOSS_KILL);
    scene.audio.playBossExplosion();
    // Phase 38: Guaranteed blackbox drop from boss kill (BBOX-01)
    scene.blackboxManager?.spawnBlackbox(this.sprite.x, this.sprite.y);
    scene.showFloatingText(
      this.sprite.x,
      this.sprite.y - 80,
      `+${pts}`,
      "#ffcc00",
    );
    this.sprite.destroy();
    this.sprite = null;
    scene.hud.hideBossHP();
    scene.waveManager.onBossDefeated();
  }
}

// ── Hit spark effect on boss ────────────────────────────────────────────────
function _playBossHitSpark(scene, x, y) {
  const spark = scene.add.circle(x, y, 12, 0xffffff, 0.9)
    .setDepth(15).setBlendMode(Phaser.BlendModes.ADD);
  scene.tweens.add({
    targets: spark,
    scaleX: 2.5, scaleY: 2.5, alpha: 0,
    duration: 150,
    onComplete: () => spark.destroy(),
  });
}
