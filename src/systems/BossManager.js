import { GAME, WORLD, BOSS_ENCOUNTER } from "../config/constants.js";
import { AAXBoss } from "../entities/AAXBoss.js";
import { AreaBoss } from "../entities/Boss.js";
import { FiggyKunBoss } from "../entities/FiggyKunBoss.js";
import { VoidWalkerBoss } from "../entities/VoidWalkerBoss.js";
import { triggerVictory } from "../scenes/GameScenePlayer.js";
import { applyEnemyBulletGlow } from "../utils/CombatUtils.js";
import { CameraFXManager } from "./CameraFXManager.js";
import { awardBossKill, resolvePlayerDamage } from "./CombatResolver.js";
import { getRunStream } from './RunRngService.js';

const BOSS_SCALE = 0.5;
const BOSS_02_SCALE = 0.65;
const ENEMY_BULLET_SCALE = 0.15;

export class BossManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.cosmeticRandom = getRunStream(scene, 'boss/manager/cosmetic');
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
    this._figgyGate = null;
    this._arenaCameraLocked = false;
  }

  // ── FiGGY arena teardown (boss audit F2, F6, F7) ──────────────────────────
  // Centralises the teardown logic that previously lived inside FiggyKunBoss.js.
  // Callable from: (a) FiGGY's _die resumeAfterDefeat path (normal defeat),
  //                (b) player-death handler when player dies inside the arena.
  // skipPlayerTeleport=true skips the teleport (player is dying, not returning).
  _teardownFiggyArena({ skipPlayerTeleport = false, animateCamera = true } = {}) {
    const scene = this.scene;
    // Clean up arena background, fill, border, and debris
    if (this._arenaFill) { this._arenaFill.destroy(); this._arenaFill = null; }
    if (this._arenaBgTile) { this._arenaBgTile.destroy(); this._arenaBgTile = null; }
    if (this._arenaBg) { this._arenaBg.destroy(); this._arenaBg = null; }
    if (this._arenaBorder) { this._arenaBorder.destroy(); this._arenaBorder = null; }
    if (this._arenaDebris) {
      this._arenaDebris.forEach(d => {
        try { scene.tweens.killTweensOf(d); } catch (_e) {}
        d.destroy?.();
      });
      this._arenaDebris = null;
    }

    // Teleport player back to pre-boss position (skipped on player death)
    if (!skipPlayerTeleport) {
      const player = scene.player;
      if (player?.active && this._preBossPlayerX != null) {
        scene.cameras.main.flash(400, 255, 255, 255);
        player.setPosition(this._preBossPlayerX, this._preBossPlayerY);
      }
    }

    // Restore world background, unfreeze enemies, restore hidden objects
    scene.bg?.setVisible?.(true);
    scene._freezeEnemies = false;
    if (this._hiddenWorldObjects) {
      this._hiddenWorldObjects.forEach(obj => {
        if (obj._wasVisible !== false) obj.setVisible?.(true);
        if (obj.body) obj.body.enable = true;
      });
      this._hiddenWorldObjects = null;
    }
    if (this._hiddenEnemies) {
      this._hiddenEnemies.forEach(e => {
        if (e?.scene) {
          e.setActive(true).setVisible(true);
          if (e.body) e.body.enable = true;
        }
      });
      this._hiddenEnemies = null;
    }

    this._activeAreaBoss = null;
    this.active = false;
    scene.areaBoss = null;

    // Camera / HUD restore
    if (animateCamera) {
      this._zoomRestore?.();
      this._restoreWorldCamera?.();
    } else {
      scene.cameras?.main?.setZoom?.(1.0);
      this._arenaCameraLocked = false;
    }
    this._cleanupWarning?.();

    // LAST: release world suspension — shouldSuspendWorldSystems() reads _figgyArena.
    // All zoom/camera/bg/freeze restore has completed above; safe to resume.
    this._figgyArena = null;
  }

  // Called from GameScenePlayer.playerDeath when player dies mid-arena.
  abortArenaOnPlayerDeath() {
    if (!this._figgyArena) return; // not in arena, nothing to do
    this._teardownFiggyArena({ skipPlayerTeleport: true });
  }

  // ── Unified boss-bullet collision (boss audit F4) ─────────────────────────
  // Single rule for all modern bosses: on overlap with either playerBullets or
  // weaponBullets, do damage once (guarded by _hitBoss flag), then ALWAYS
  // consume the bullet. Pierce is for multi-enemy, never boss re-hits.
  // Respects _entering and _bossImmune guards if present on the boss.
  _wireBossCollision(bossInstance) {
    const scene = this.scene;
    if (!bossInstance?.sprite) return;
    const onHit = (bullet, bossSprite) => {
      if (!bullet.active || bullet.getData('_hitBoss')) return;
      if (bossInstance._entering) return;
      if (bossInstance._bossImmune) return;
      bullet.setData('_hitBoss', true);
      const dmg = bullet.getData('damage') || scene.playerDamage || 10;
      const weaponId = bullet.getData('weaponId') || 'mainGun';
      const shotId = bullet.getData('shotId') || `${weaponId}:boss:${scene.time.now}`;
      const result = resolvePlayerDamage(scene, bossSprite, {
        weaponId, source: 'projectile', attackId: shotId, hitId: `${shotId}:boss`,
        finalDamage: dmg, isCrit: !!bullet.getData('isCrit'),
      });
      _playBossHitSpark(scene, bullet.x, bullet.y);
      if (scene.floatingText) {
        scene.floatingText.spawnHit(bossSprite.x, bossSprite.y - 20, result.appliedDamage);
      }
      // Uniform rule: boss hits always consume bullet, never decrement pierce.
      bullet.setActive(false).setVisible(false);
      if (bullet.body) bullet.body.enable = false;
    };
    scene.physics.add.overlap(scene.playerBullets, bossInstance.sprite, onHit, null, this);
    if (scene.weaponManager?.weaponBullets) {
      scene.physics.add.overlap(
        scene.weaponManager.weaponBullets, bossInstance.sprite, onHit, null, this,
      );
    }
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
  _zoomForBoss(level = BOSS_ENCOUNTER.ZOOM_LEVEL) {
    this.scene.cameras.main.zoomTo(
      level,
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

  _lockArenaCamera(centerX, centerY) {
    // Keep camera following the player — arena boundary clamps player position,
    // and boss uses camera.worldView-relative coords so it stays in view.
    // Stopping follow caused the player to drift off-screen from the boss.
    this._arenaCenterX = centerX;
    this._arenaCenterY = centerY;
    this._arenaCameraLocked = true;
  }

  _restoreWorldCamera() {
    if (!this._arenaCameraLocked) return;
    const player = this.scene.player;
    if (player?.active) {
      this.scene.cameras.main.startFollow(player, true, 0.08, 0.08);
    }
    this._arenaCameraLocked = false;
  }

  _clearFiggyGate() {
    if (!this._figgyGate) return;
    this._figgyGate.sprite?.destroy();
    this._figgyGate.text?.destroy();
    this._figgyGate = null;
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

  spawnBoss(bossType, direction, hpOverride = null) {
    console.log('[DEBUG] BossManager.spawnBoss called with:', bossType, direction, 'hp=', hpOverride);

    this._logBossSpawn(bossType);
    const scene = this.scene;
    const arenaX = scene.player?.x ?? WORLD.CENTER_X;
    const arenaY = scene.player?.y ?? WORLD.CENTER_Y;

    // FiGGY-KUN — dedicated portal-transport boss fight (no red arena, no zoom)
    if (bossType === 'boss_01') {

      const player = scene.player;
      scene.controlsLocked = true;
      scene.touchTarget = null;
      if (player?.body) {
        player.body.setVelocity(0, 0);
        player.body.setAcceleration(0, 0);
      }

      // Save player's world position for return after boss defeat
      this._preBossPlayerX = player?.x ?? WORLD.CENTER_X;
      this._preBossPlayerY = player?.y ?? WORLD.CENTER_Y;

      const startGate = () => {
        this._spawnFiggyGate(this._preBossPlayerX, this._preBossPlayerY);
        scene.controlsLocked = false;
        this.active = true;
      };
      if (this.scene.narrative) {
        this.scene.narrative.onBossGateIntro('boss_01', startGate);
      } else {
        startGate();
      }
      return;
    }

    if (bossType === 'void_walker') {
      this._activeAreaBoss = new VoidWalkerBoss(this.scene, hpOverride);
      this.scene.areaBoss = this._activeAreaBoss;
      this._wireBossCollision(this._activeAreaBoss);
      this.active = true;
      return;
    }

    if (bossType === 'boss_02' || bossType === 'boss_03') {
      this._activeAreaBoss = new AreaBoss(this.scene, bossType, hpOverride);
      this.scene.areaBoss = this._activeAreaBoss;
      this._wireBossCollision(this._activeAreaBoss);
      this.active = true;
      return;
    }
    // Fall through to legacy spawn for boss_aax and others
    this.spawn(bossType, 0, false, direction);
  }

  // Called every frame from BossManager.update()
  updateAreaBoss(time, delta) {
    // Always update the boss if it exists and isn't dead — the boss update()
    // contains the visibility watchdog that reactivates the sprite if needed.
    // Previously gated on sprite.active which created a deadlock: sprite gets
    // deactivated → update never runs → watchdog never fires → boss vanishes.
    if (this._activeAreaBoss && !this._activeAreaBoss._isDead) {
      this._activeAreaBoss.update(time, delta);
    }
  }

  shouldSuspendWorldSystems() {
    // Suspend while arena exists — covers the full lifecycle including
    // death sequence, dialogue, and cleanup (not just while boss is alive)
    return !!this._figgyArena;
  }

  _spawnFiggyGate(arenaX, arenaY) {
    const gateY = arenaY - 220;
    const useAnim = this.scene.textures.exists('ludo_figgy_duel_gate_anim') &&
      this.scene.anims.exists('anim_figgy_duel_gate');
    const key = useAnim
      ? 'ludo_figgy_duel_gate_anim'
      : (this.scene.textures.exists('ludo_figgy_duel_gate')
          ? 'ludo_figgy_duel_gate'
          : (this.scene.textures.exists('warprift_portal') ? 'warprift_portal' : null));

    let sprite = null;
    if (key) {
      sprite = (useAnim ? this.scene.add.sprite(arenaX, gateY, key, 0) : this.scene.add.image(arenaX, gateY, key))
        .setDepth(14)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setAlpha(0.95);
      if (useAnim) sprite.play('anim_figgy_duel_gate');
      const baseScale = useAnim || key === 'ludo_figgy_duel_gate' ? 0.42 : 0.9;
      sprite.setScale(baseScale);
      this.scene.tweens.add({
        targets: sprite,
        scaleX: { from: baseScale * 0.94, to: baseScale * 1.04 },
        scaleY: { from: baseScale * 0.94, to: baseScale * 1.04 },
        alpha: { from: 0.8, to: 1.0 },
        yoyo: true,
        repeat: -1,
        duration: 700,
        ease: 'Sine.easeInOut',
      });
    }

    const text = this.scene.add.text(arenaX, gateY + 120, 'ENTER THE DUEL GATE', {
      fontFamily: 'Arial Black, Arial',
      fontSize: '26px',
      color: '#FFD700',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(15);

    this._figgyGate = {
      x: arenaX,
      y: gateY,
      radius: 120,
      sprite,
      text,
    };
  }

  _startFiggyFightFromGate() {
    const gate = this._figgyGate;
    if (!gate) return;
    gate.sprite?.destroy();
    gate.text?.destroy();
    this._figgyGate = null;

    const scene = this.scene;
    const player = scene.player;
    scene.controlsLocked = true;
    scene.touchTarget = null;
    if (player?.body) {
      player.body.setVelocity(0, 0);
      player.body.setAcceleration(0, 0);
    }

    // Freeze all non-boss enemies so they don't chase the player into the arena
    scene._freezeEnemies = true;

    // ── Portal transport: warp flash → teleport → new background ──
    // Dedicated arena zone in far corner of world (away from regular gameplay)
    const ARENA_CENTER_X = 2000;
    const ARENA_CENTER_Y = 2000;
    const ARENA_HALF_W = 3000;  // 6000px wide — massive arena, feels endless
    const ARENA_HALF_H = 2000;  // 4000px tall — ~3.7x viewport height

    // White warp flash
    scene.cameras.main.flash(500, 255, 255, 255);

    // Teleport player to lower third of arena — boss will be in upper portion
    if (player?.active) {
      player.setPosition(ARENA_CENTER_X, ARENA_CENTER_Y + 350);
    }

    // Hide world objects that could overlap with the arena zone
    this._hiddenWorldObjects = [];
    const hideRadius = Math.max(ARENA_HALF_W, ARENA_HALF_H) + 500;
    const hideNear = (obj) => {
      if (!obj?.active && !obj?.visible) return;
      const dx = (obj.x || 0) - ARENA_CENTER_X;
      const dy = (obj.y || 0) - ARENA_CENTER_Y;
      if (dx * dx + dy * dy < hideRadius * hideRadius) {
        obj._wasVisible = obj.visible;
        obj.setVisible(false);
        if (obj.body) obj.body.enable = false;
        this._hiddenWorldObjects.push(obj);
      }
    };
    // Hide space structures, totems, shrines, gravity wells near arena
    scene.spaceStructureManager?.structures?.forEach(hideNear);
    scene.totemManager?._totems?.forEach(t => { if (t.sprite) hideNear(t.sprite); });
    scene.shrineManager?._shrines?.forEach(s => { if (s.sprite) hideNear(s.sprite); });
    scene.gravityWellManager?.wells?.forEach(w => { if (w.sprite) hideNear(w.sprite); });
    // Deactivate enemies near the arena zone and track them for restoration
    this._hiddenEnemies = [];
    scene.enemies?.getChildren().forEach(e => {
      if (e.active) {
        const dx = e.x - ARENA_CENTER_X;
        const dy = e.y - ARENA_CENTER_Y;
        if (dx * dx + dy * dy < hideRadius * hideRadius) {
          e.setActive(false).setVisible(false);
          if (e.body) e.body.enable = false;
          this._hiddenEnemies.push(e);
        }
      }
    });

    // Solid dark fill behind everything so no bare scene color bleeds through
    this._arenaFill = scene.add.rectangle(
      ARENA_CENTER_X, ARENA_CENTER_Y,
      ARENA_HALF_W * 4, ARENA_HALF_H * 4,
      0x050510, 1,
    ).setDepth(-1).setScrollFactor(1);

    // Seamless tiled nebula background — single TileSprite for efficiency
    if (scene.textures.exists('boss_arena_figgykun_bg')) {
      const coverW = (ARENA_HALF_W + 960) * 2;
      const coverH = (ARENA_HALF_H + 540) * 2;
      this._arenaBgTile = scene.add.tileSprite(
        ARENA_CENTER_X, ARENA_CENTER_Y,
        coverW, coverH,
        'boss_arena_figgykun_bg',
      ).setDepth(0).setScrollFactor(1);
    }

    // Floating debris for visual depth
    this._arenaDebris = [];
    const debrisKeys = ['boss_debris_1', 'boss_debris_2'];
    for (let i = 0; i < 6; i++) {
      const key = debrisKeys[i % 2];
      if (!scene.textures.exists(key)) continue;
      const dx = (this.cosmeticRandom() - 0.5) * ARENA_HALF_W * 1.8;
      const dy = (this.cosmeticRandom() - 0.5) * ARENA_HALF_H * 1.8;
      const debris = scene.add.image(ARENA_CENTER_X + dx, ARENA_CENTER_Y + dy, key)
        .setScale(0.15 + this.cosmeticRandom() * 0.1)
        .setAlpha(0.4 + this.cosmeticRandom() * 0.3)
        .setAngle(this.cosmeticRandom() * 360)
        .setDepth(1);
      this._arenaDebris.push(debris);
      // Slow drift
      scene.tweens.add({
        targets: debris,
        x: debris.x + (this.cosmeticRandom() - 0.5) * 100,
        y: debris.y + (this.cosmeticRandom() - 0.5) * 60,
        angle: debris.angle + (this.cosmeticRandom() - 0.5) * 30,
        duration: 8000 + this.cosmeticRandom() * 4000,
        yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
      });
    }

    // Arena boundary with visible border line
    this._figgyArena = {
      cx: ARENA_CENTER_X, cy: ARENA_CENTER_Y,
      halfW: ARENA_HALF_W, halfH: ARENA_HALF_H,
    };
    // Draw visible boundary rectangle — placeholder, swap for fancier art later
    this._arenaBorder = scene.add.graphics().setDepth(2).setScrollFactor(1);
    this._arenaBorder.lineStyle(3, 0x4466aa, 0.5);
    this._arenaBorder.strokeRect(
      ARENA_CENTER_X - ARENA_HALF_W, ARENA_CENTER_Y - ARENA_HALF_H,
      ARENA_HALF_W * 2, ARENA_HALF_H * 2,
    );
    // Corner markers for extra clarity
    const cornerSize = 60;
    const corners = [
      [ARENA_CENTER_X - ARENA_HALF_W, ARENA_CENTER_Y - ARENA_HALF_H],
      [ARENA_CENTER_X + ARENA_HALF_W, ARENA_CENTER_Y - ARENA_HALF_H],
      [ARENA_CENTER_X - ARENA_HALF_W, ARENA_CENTER_Y + ARENA_HALF_H],
      [ARENA_CENTER_X + ARENA_HALF_W, ARENA_CENTER_Y + ARENA_HALF_H],
    ];
    this._arenaBorder.lineStyle(4, 0x6688cc, 0.7);
    for (const [cx, cy] of corners) {
      const sx = cx === ARENA_CENTER_X - ARENA_HALF_W ? 1 : -1;
      const sy = cy === ARENA_CENTER_Y - ARENA_HALF_H ? 1 : -1;
      this._arenaBorder.beginPath();
      this._arenaBorder.moveTo(cx + sx * cornerSize, cy);
      this._arenaBorder.lineTo(cx, cy);
      this._arenaBorder.lineTo(cx, cy + sy * cornerSize);
      this._arenaBorder.strokePath();
    }

    // Hide world background elements during boss fight
    scene.bg?.setVisible?.(false);

    this._activeAreaBoss = new FiggyKunBoss(this.scene, ARENA_CENTER_X, ARENA_CENTER_Y);
    this.scene.areaBoss = this._activeAreaBoss;
    this._wireBossCollision(this._activeAreaBoss);
    this.active = true;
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
      this._aaxDefeatHandled = false;
      this.aaxBoss = new AAXBoss(this.scene, this.random, this);
      this.aaxBoss.spawn(hp, instant);
      this.active = true;

      // AAX uses its manual rectangular scan because its animated sprite is not
      // an Arcade Physics object. AAXBoss.onBulletHit still uses CombatResolver,
      // so this remains one collision owner with the same damage contract.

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
    this.sprite.setData('isBoss', true);
    this.sprite.setData('bossRef', this);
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
    if (this._pendingAAXDefeatFinalizer) {
      this._pendingAAXDefeatFinalizer.remainingMs -= Math.max(0, delta || 0);
      if (this._pendingAAXDefeatFinalizer.remainingMs <= 0) {
        const { finalize } = this._pendingAAXDefeatFinalizer;
        this._pendingAAXDefeatFinalizer = null;
        finalize();
      }
    }
    // FiggyKun arena boundary — soft push-back at edges, hard stop at limit
    if (this._figgyArena && this.scene.player?.active) {
      const a = this._figgyArena;
      const p = this.scene.player;
      const softMargin = 200; // start pushing back this far before the edge
      const minX = a.cx - a.halfW, maxX = a.cx + a.halfW;
      const minY = a.cy - a.halfH, maxY = a.cy + a.halfH;
      // Soft push toward center when near edges
      const pushStrength = 0.15;
      if (p.x < minX + softMargin) p.x += (minX + softMargin - p.x) * pushStrength;
      if (p.x > maxX - softMargin) p.x -= (p.x - (maxX - softMargin)) * pushStrength;
      if (p.y < minY + softMargin) p.y += (minY + softMargin - p.y) * pushStrength;
      if (p.y > maxY - softMargin) p.y -= (p.y - (maxY - softMargin)) * pushStrength;
      // Hard stop at absolute edge (safety net)
      p.x = Phaser.Math.Clamp(p.x, minX, maxX);
      p.y = Phaser.Math.Clamp(p.y, minY, maxY);
    }

    if (this._figgyGate) {
      const player = this.scene.player;
      if (player?.active) {
        const dx = player.x - this._figgyGate.x;
        const dy = player.y - this._figgyGate.y;
        if (dx * dx + dy * dy <= this._figgyGate.radius * this._figgyGate.radius) {
          this._startFiggyFightFromGate();
        }
      }
    }

    if (this.aaxBoss?.active) {
      this.aaxBoss.update(time, delta);
      this.sprite = this.aaxBoss.sprite;
    }
    // Area boss update (boss_01 / boss_02)
    this.updateAreaBoss(time, delta);
  }

  onAAXBossDefeated() {
    if (this._destroyed || !this.scene || this._aaxDefeatHandled) return;
    this._aaxDefeatHandled = true;
    this._pendingAAXDefeatFinalizer = null;
    const scene = this.scene;
    this.active = false;
    this.aaxBoss = null;
    this.sprite = null;
    this._clearFiggyGate();

    // Phase 29: dissolve arena BEFORE zoom restore for simultaneous collapse + zoom-out
    this.scene.bossArena?.dissolve();
    // Phase 22: restore camera zoom, log defeat, cleanup warning
    this._zoomRestore();
    this._restoreWorldCamera();
    this._logBossDefeat('boss_aax');
    this._cleanupWarning();

    this.scene.scoreManager?.addWaveClear?.(this.scene.waveManager?.currentWave);

    // Narrative: AAX defeat dialogue + ending sequence, then victory
    const completeNarrative = () => {
      if (this._pendingAAXNarrativeCompletion !== completeNarrative) return;
      this._pendingAAXNarrativeCompletion = null;
      if (this._destroyed || this.scene !== scene || scene._shutdownHandled) return;
      scene.waveManager?._enterVictory?.() ?? triggerVictory(scene);
    };
    this._pendingAAXNarrativeCompletion = completeNarrative;
    if (scene.narrative) {
      scene.narrative.onAAXDefeat(completeNarrative);
    } else {
      completeNarrative();
    }
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    this._pendingAAXNarrativeCompletion = null;
    this._pendingAAXDefeatFinalizer = null;
    const areaBoss = this._activeAreaBoss;
    this.fireTimer?.remove?.(false);
    this.fireTimer?.destroy?.();
    this.fireTimer = null;
    this._cleanupWarning?.();
    this._clearFiggyGate?.();
    if (this._figgyArena) {
      try {
        this._teardownFiggyArena({ skipPlayerTeleport: true, animateCamera: false });
      } catch (_e) {}
    }

    const aax = this.aaxBoss;
    if (aax) {
      aax.destroy?.();
    }
    this.aaxBoss = null;

    areaBoss?._looseTimers?.forEach((timer) => clearInterval(timer));
    areaBoss?._looseGfx?.forEach((object) => object?.destroy?.());
    if (areaBoss?.destroy) areaBoss.destroy();
    else areaBoss?.sprite?.destroy?.();
    this._activeAreaBoss = null;
    this.sprite?.destroy?.();
    this.sprite = null;
    this.active = false;
    this.scene = null;
  }

  queueAAXDefeatFinalizer(finalize, delayMs = 3500) {
    if (this._destroyed || typeof finalize !== 'function') return;
    this._pendingAAXDefeatFinalizer = {
      finalize,
      remainingMs: Math.max(0, delayMs),
    };
  }

  startAttack() {
    if (!this.active || this.scene.isGameOver || !this.sprite?.active) return;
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
      if (!scene.player?.active) return;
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
    if (!this.active || !bullet?.active || !this.sprite?.active) return;
    const scene = this.scene;
    bullet.setActive(false).setVisible(false);
    bullet.body.enable = false;
    const weaponId = bullet.getData?.('weaponId') || 'mainGun';
    const attackId = bullet.getData?.('shotId') || `${weaponId}:legacy-boss:${scene.time.now}`;
    resolvePlayerDamage(scene, this.sprite, {
      weaponId, source: 'projectile', attackId,
      finalDamage: bullet.getData?.('damage') || scene.playerDamage || 10,
      isCrit: !!bullet.getData?.('isCrit'),
    });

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

  takeDamage(amount) {
    if (!this.active || this.hp <= 0) return;
    this.hp = Math.max(0, this.hp - Math.max(0, Number(amount) || 0));
  }

  defeat() {
    const scene = this.scene;
    if (!this.sprite?.active) {
      this.active = false;
      this.sprite = null;
      scene.hud?.hideBossHP?.();
      return;
    }
    this.active = false;
    if (this.fireTimer) this.fireTimer.destroy();

    // Phase 29: dissolve arena BEFORE zoom restore for simultaneous collapse + zoom-out
    this.scene.bossArena?.dissolve();
    // Phase 22: restore camera zoom, log defeat, cleanup warning
    this._zoomRestore();
    this._restoreWorldCamera();
    this._logBossDefeat('legacy');
    this._cleanupWarning();

    const pts = awardBossKill(scene, this, 'legacy-boss');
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
