/**
 * WarpRiftManager.js -- Warp rift portal lifecycle + in-world Void Walker encounter.
 *
 * Phase 41 redesign: NO scene transition. When player enters a rift, the encounter
 * happens fully in GameScene:
 *   1. Red zone border (circle, 350px radius) drawn around rift centre
 *   2. World dims with a viewport-pinned red overlay
 *   3. Void Walker mini-boss spawns — electric blue/white energy being
 *   4. Player kills Void Walker → XP burst + 50 credits + 60s Weapon Amplifier buff
 *   5. Rift closes 5s after kill, minimap re-enables
 *
 * Rift lifecycle (pre-encounter) unchanged:
 *   - First rift at 2:30, every 2-3 minutes thereafter
 *   - Purple swirling portal, 30s lifetime, minimap blip, edge indicator
 */

import { WORLD, GAME } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';
import { createWarpVortex } from '../shaders/WarpVortexShader.js';
import { resolvePlayerDamage } from './CombatResolver.js';
import { activateTimedAmplifier } from './RunBuffService.js';

// ── Pacing constants ────────────────────────────────────────────────────────
const FIRST_RIFT_TIME = 150000;          // 2:30 into run
const RIFT_INTERVAL = [120000, 180000];  // every 2-3 minutes
const RIFT_ACTIVE_DURATION = 30000;      // 30 seconds before closing
const LATE_GAME_THRESHOLD = 900000;      // 15 minutes — 2 concurrent rifts allowed
const MAX_CONCURRENT_EARLY = 1;
const MAX_CONCURRENT_LATE = 2;
const SPAWN_CHECK_INTERVAL = 500;
const SPAWN_CHANCE = 0.6;

// ── Portal visual constants ─────────────────────────────────────────────────
const PORTAL_SIZE = 64;
const ENTRY_RADIUS = 80;
const ENTRY_HOLD_MS = 900;
const SPAWN_MIN_DIST = 1500;
const SPAWN_MAX_DIST = 3000;
const SHRINK_START = 5000;
const FLICKER_START = 3000;

// ── Edge indicator constants ────────────────────────────────────────────────
const EDGE_MARGIN = 35;
const EDGE_ARROW_SIZE = 14;
const EDGE_COLOR = 0x8844ff;
const EDGE_ALPHA = 0.85;

// ── Encounter constants ─────────────────────────────────────────────────────
const ENCOUNTER_RADIUS = 350;           // red zone circle radius (px)
const ENCOUNTER_BOUNDARY_WARN = 380;    // warn when player > this from centre
const RETREAT_WINDOW_MS = 6000;
const RETREAT_RADIUS = 90;
const VOID_WALKER = {
  HP: 800,
  SPEED: 60,
  FIRE_INTERVAL: 1800,   // ms between arc bursts
  BULLET_SPEED: 220,
  BULLET_COUNT: 6,
  BULLET_SPREAD_DEG: 120,
  DAMAGE_CONTACT: 15,
  DAMAGE_BULLET: 8,
  CREDIT_REWARD: 40,
  XP_ORBS: 10,
  XP_VALUE: 50,
};

export class WarpRiftManager {
  /**
   * @param {Phaser.Scene} scene -- the GameScene instance
   * @param {Function} random -- seeded random function (0-1)
   */
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;

    /** @type {Array<Object>} Active rift portals (pre-encounter) */
    this._rifts = [];

    this._lastSpawnTime = 0;
    this._spawnCheckTimer = 0;
    this._nextInterval = null;

    // Screen-edge indicators (camera-pinned)
    this._edgeGfx = scene.add.graphics().setScrollFactor(0).setDepth(99);

    // ── Encounter state ─────────────────────────────────────────────────────
    /** @type {Object|null} Active encounter: { x, y, voidWalker, border, overlay, ... } */
    this._encounter = null;
    this._pendingEncounter = null;

    // Graphics for encounter visuals (world space for border, viewport for overlay)
    this._encounterBorderGfx = scene.add.graphics().setDepth(12);
    this._encounterOverlay = scene.add.rectangle(
      GAME.WIDTH / 2, GAME.HEIGHT / 2,
      GAME.WIDTH, GAME.HEIGHT,
      0x550000, 0
    ).setScrollFactor(0).setDepth(11).setVisible(false);

    // Void Walker bullets pool (manual array)
    this._voidBullets = [];
    this._lastBoundaryWarnTime = 0;

    WarpRiftManager.createTextures(scene);
    DebugLogger.instance?.log('GAME', '[WarpRift] Manager initialized — first rift at 2:30');
  }

  // ── Procedural texture generation ───────────────────────────────────────────

  static createTextures(scene) {
    if (scene.textures.exists('warprift_portal')) return;

    if (scene.textures.exists('ludo_warp_portal')) {
      scene.textures.addImage(
        'warprift_portal',
        scene.textures.get('ludo_warp_portal').source[0].image,
      );
    } else {
      const portalGfx = scene.add.graphics();
      const cx = PORTAL_SIZE / 2;
      const cy = PORTAL_SIZE / 2;
      portalGfx.fillStyle(0x4400aa, 0.3);
      portalGfx.fillCircle(cx, cy, 30);
      const ringColors = [0x8844ff, 0x4466ff, 0xaa44ff, 0x6644cc, 0xcc66ff];
      for (let i = 0; i < ringColors.length; i++) {
        const radius = 26 - i * 5;
        if (radius <= 0) continue;
        portalGfx.lineStyle(2, ringColors[i], 0.7 - i * 0.1);
        portalGfx.strokeCircle(cx, cy, radius);
      }
      portalGfx.fillStyle(0xcc88ff, 0.9);
      portalGfx.fillCircle(cx, cy, 5);
      portalGfx.generateTexture('warprift_portal', PORTAL_SIZE, PORTAL_SIZE);
      portalGfx.destroy();
    }

    const particleGfx = scene.add.graphics();
    particleGfx.fillStyle(0xaa66ff, 1);
    particleGfx.fillCircle(4, 4, 3);
    particleGfx.generateTexture('warprift_particle', 8, 8);
    particleGfx.destroy();

    // Void Walker bullet texture (small cyan dot)
    if (!scene.textures.exists('void_bullet')) {
      const vbGfx = scene.add.graphics();
      vbGfx.fillStyle(0x44ccff, 1);
      vbGfx.fillCircle(4, 4, 4);
      vbGfx.generateTexture('void_bullet', 8, 8);
      vbGfx.destroy();
    }
  }

  // ── Update loop ─────────────────────────────────────────────────────────────

  update(time, delta) {
    if (!this.scene.gameStarted) return;

    const runElapsed = this.scene.runElapsed || 0;

    // Spawn check (throttled)
    this._spawnCheckTimer += delta;
    if (this._spawnCheckTimer >= SPAWN_CHECK_INTERVAL) {
      this._spawnCheckTimer -= SPAWN_CHECK_INTERVAL;
      this._checkSpawn(time, runElapsed);
    }

    // Update portal rifts (only when no encounter active)
    if (!this._encounter) {
      for (let i = this._rifts.length - 1; i >= 0; i--) {
        this._updateRift(this._rifts[i], time, delta);
        if (!this._rifts[i].isActive) {
          this._rifts.splice(i, 1);
        }
      }
      this._updatePendingEncounter(time);
      this._drawEdgeIndicators();
    }

    // Update active encounter
    if (this._encounter) {
      this._updateEncounter(time, delta);
    }

  }

  // ── Spawn eligibility ───────────────────────────────────────────────────────

  _checkSpawn(time, runElapsed) {
    if (this._encounter) return; // no new rifts during active encounter
    if (runElapsed < FIRST_RIFT_TIME) return;

    const maxConcurrent = runElapsed >= LATE_GAME_THRESHOLD
      ? MAX_CONCURRENT_LATE : MAX_CONCURRENT_EARLY;
    if (this._rifts.length >= maxConcurrent) return;

    if (this._nextInterval === null) this._nextInterval = 0;
    if (time - this._lastSpawnTime < this._nextInterval) return;

    if (this.random() < SPAWN_CHANCE) {
      this._spawnRift(time);
    }
  }

  // ── Rift spawning ───────────────────────────────────────────────────────────

  _spawnRift(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const angle = this.random() * Math.PI * 2;
    const dist = SPAWN_MIN_DIST + this.random() * (SPAWN_MAX_DIST - SPAWN_MIN_DIST);
    let x = player.x + Math.cos(angle) * dist;
    let y = player.y + Math.sin(angle) * dist;

    const margin = 200;
    x = Math.max(margin, Math.min(WORLD.WIDTH - margin, x));
    y = Math.max(margin, Math.min(WORLD.HEIGHT - margin, y));

    const structBounds = this.scene.spaceStructureManager?.getStructureBounds();
    if (structBounds) {
      for (const b of structBounds) {
        if (x > b.x - b.w / 2 && x < b.x + b.w / 2 &&
            y > b.y - b.h / 2 && y < b.y + b.h / 2) return;
      }
    }

    const useAnim = this.scene.anims.exists('anim_warp_portal');
    const portalKey = useAnim ? 'ludo_warp_portal_anim' : 'warprift_portal';
    const sprite = this.scene.add.sprite(x, y, portalKey, 0);
    sprite.setBlendMode(Phaser.BlendModes.ADD).setDepth(10);

    const texW = useAnim ? 128 : (sprite.texture.source[0]?.width || PORTAL_SIZE);
    const portalBase = 96 / texW;
    sprite.setScale(portalBase);
    if (useAnim) sprite.play('anim_warp_portal');

    this.scene.tweens.add({
      targets: sprite,
      scaleX: { from: portalBase * 0.9, to: portalBase * 1.1 },
      scaleY: { from: portalBase * 0.9, to: portalBase * 1.1 },
      yoyo: true, repeat: -1, duration: 800, ease: 'Sine.easeInOut',
    });
    this.scene.tweens.add({
      targets: sprite, angle: 360, repeat: -1, duration: 3000, ease: 'Linear',
    });

    let particles = null;
    try {
      particles = this.scene.add.particles(x, y, 'warprift_particle', {
        speed: { min: 10, max: 40 }, scale: { start: 0.8, end: 0 },
        alpha: { start: 0.7, end: 0 }, lifespan: 1500, frequency: 100,
        blendMode: Phaser.BlendModes.ADD,
        tint: [0x8844ff, 0xaa66ff, 0x6644cc],
        emitZone: { type: 'random', source: new Phaser.Geom.Circle(0, 0, 50) },
      });
      particles.setDepth(9);
    } catch (_e) {}

    let vortexShader = null;
    try { vortexShader = createWarpVortex(this.scene, x, y); } catch (_e) {}

    const rift = { x, y, sprite, particles, vortexShader,
      spawnTime: time, duration: RIFT_ACTIVE_DURATION, isActive: true, _baseScale: portalBase };

    this._rifts.push(rift);
    this._lastSpawnTime = time;
    this._nextInterval = RIFT_INTERVAL[0] + this.random() * (RIFT_INTERVAL[1] - RIFT_INTERVAL[0]);

    if (this.scene.sound?.get('warp_open')) {
      this.scene.sound.play('warp_open', { volume: 0.4 });
    }

    DebugLogger.instance?.log('GAME', `[WarpRift] Rift opened at (${Math.round(x)}, ${Math.round(y)})`);
  }

  // ── Per-rift update ─────────────────────────────────────────────────────────

  _updateRift(rift, time, _delta) {
    if (!rift.isActive) return;

    const elapsed = time - rift.spawnTime;
    const remaining = rift.duration - elapsed;

    if (remaining <= 0) { this._closeRift(rift); return; }

    if (remaining <= SHRINK_START) {
      const shrinkRatio = remaining / SHRINK_START;
      if (rift.sprite?.active) rift.sprite.setScale(rift._baseScale * shrinkRatio);
      rift.vortexShader?.setIntensity?.(shrinkRatio);
    }

    if (remaining <= FLICKER_START) {
      const flicker = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.015));
      if (rift.sprite?.active) rift.sprite.setAlpha(flicker);
    }

    rift.vortexShader?.update?.();
  }

  _closeRift(rift) {
    if (!rift.isActive) return;
    rift.isActive = false;
    if (rift.sprite) { this.scene.tweens.killTweensOf(rift.sprite); rift.sprite.destroy(); rift.sprite = null; }
    if (rift.particles) { rift.particles.destroy(); rift.particles = null; }
    if (rift.vortexShader) { rift.vortexShader.destroy(); rift.vortexShader = null; }
    DebugLogger.instance?.log('GAME', '[WarpRift] Rift closed (no entry)');
  }

  // ── Player entry detection ──────────────────────────────────────────────────

  checkPlayerEntry(playerX, playerY) {
    if (this._encounter) return false; // already in an encounter
    for (let i = 0; i < this._rifts.length; i++) {
      const rift = this._rifts[i];
      if (!rift.isActive) continue;
      const dx = playerX - rift.x;
      const dy = playerY - rift.y;
      if (dx * dx + dy * dy < ENTRY_RADIUS * ENTRY_RADIUS) {
        if (!this._pendingEncounter || this._pendingEncounter.rift !== rift) {
          this._pendingEncounter = {
            rift,
            startedAt: this.scene.time.now,
          };
          this.scene.hud?.showRiftMessage?.('VOID SIGNATURE DETECTED - HOLD POSITION TO ENTER');
          this.scene.statLogger?.logRiftEvent('warning_start', {
            x: Math.round(rift.x),
            y: Math.round(rift.y),
          });
        }
        return false;
      }
    }
    return false;
  }

  _updatePendingEncounter(time) {
    const pending = this._pendingEncounter;
    const player = this.scene.player;
    if (!pending || !player?.active) return;

    const rift = pending.rift;
    if (!rift?.isActive) {
      this._pendingEncounter = null;
      return;
    }

    const dx = player.x - rift.x;
    const dy = player.y - rift.y;
    const inside = dx * dx + dy * dy < ENTRY_RADIUS * ENTRY_RADIUS;
    if (!inside) {
      this._pendingEncounter = null;
      this.scene.hud?.hideRiftMessage?.();
      this.scene.statLogger?.logRiftEvent('warning_cancel');
      return;
    }

    const remaining = Math.max(0, ENTRY_HOLD_MS - (time - pending.startedAt));
    this.scene.hud?.showRiftMessage?.(`VOID WALKER AHEAD - COMMIT IN ${(remaining / 1000).toFixed(1)}s`);
    if (time - pending.startedAt >= ENTRY_HOLD_MS) {
      this._pendingEncounter = null;
      this._startRiftEncounter(rift);
    }
  }

  // ── In-world Encounter ──────────────────────────────────────────────────────

  /**
   * Replace the old dissolve-to-scene logic with a fully in-world red zone encounter.
   * Closes all portal rifts, draws the red zone border, spawns the Void Walker.
   */
  _startRiftEncounter(rift) {
    const scene = this.scene;

    scene.audio?.playWarpEnter?.();
    scene.statLogger?.logRiftEvent('entered', {
      x: Math.round(rift.x),
      y: Math.round(rift.y),
    });

    // Close all portal rifts
    for (let i = this._rifts.length - 1; i >= 0; i--) {
      this._closeRift(this._rifts[i]);
    }
    this._rifts = [];
    this._edgeGfx.clear();

    // Draw red zone border ring in world space
    this._encounterBorderGfx.clear();
    this._encounterBorderGfx.lineStyle(6, 0xff2200, 0.9);
    this._encounterBorderGfx.strokeCircle(rift.x, rift.y, ENCOUNTER_RADIUS);
    // Second inner ring for visual weight
    this._encounterBorderGfx.lineStyle(2, 0xff6600, 0.5);
    this._encounterBorderGfx.strokeCircle(rift.x, rift.y, ENCOUNTER_RADIUS - 10);

    // Fade in red world overlay
    this._encounterOverlay.setAlpha(0).setVisible(true);
    scene.tweens.add({
      targets: this._encounterOverlay,
      alpha: 0.35,
      duration: 600,
      ease: 'Quad.easeOut',
    });

    // Hide minimap
    scene.minimapManager?.setVisible(false);

    // Show HUD message
    scene.hud?.showRiftMessage?.('VOID RIFT ACTIVE - RETREAT WINDOW OPEN');

    // Spawn Void Walker at rift centre
    const voidWalker = this._spawnVoidWalker(rift.x, rift.y);

    this._encounter = {
      x: rift.x,
      y: rift.y,
      voidWalker,
      voidWalkerLastFire: 0,
      voidWalkerBaseY: rift.y,
      retreatUntil: scene.time.now + RETREAT_WINDOW_MS,
      retreatPortal: this._createRetreatPortal(rift.x, rift.y),
      retreatArmed: false,
    };

    DebugLogger.instance?.log('GAME',
      `[WarpRift] Encounter started at (${Math.round(rift.x)}, ${Math.round(rift.y)})`);
  }

  /**
   * Spawn the Void Walker — electric blue/white energy being at (x, y).
   */
  _spawnVoidWalker(x, y) {
    const scene = this.scene;

    // Pick best available sprite key
    const key = ['ludo_enemy_elite', 'ludo_enemy_1', 'enemy_basic', 'warprift_portal']
      .find(k => scene.textures.exists(k)) || 'warprift_portal';

    const vw = scene.physics.add.image(x, y, key);
    vw.setScale(2.2).setTint(0xffffff).setDepth(15);
    vw.body.setCollideWorldBounds(true);
    vw.setData('hp', VOID_WALKER.HP);
    vw.setData('maxHP', VOID_WALKER.HP);
    vw.setData('type', 'voidwalker');

    // Electric blue + white glow chain
    if (vw.preFX) {
      vw.preFX.addGlow(0x44ccff, 6, 0, false, 0.1, 16);
      vw.preFX.addGlow(0xffffff, 2, 0, false, 0.1, 8);
    }

    // Pulse scale tween
    scene.tweens.add({
      targets: vw,
      scaleX: { from: 2.0, to: 2.4 },
      scaleY: { from: 2.0, to: 2.4 },
      yoyo: true, repeat: -1, duration: 700, ease: 'Sine.easeInOut',
    });

    // Hit by player bullets
    if (scene.bullets) {
      scene.physics.add.overlap(scene.bullets, vw, (bullet, walker) => {
        this._onBulletHitVoidWalker(bullet, walker);
      });
    }

    // Contact damage to player
    if (scene.player) {
      scene.physics.add.overlap(scene.player, vw, () => {
        this._onVoidWalkerContact();
      });
    }

    // HP bar label
    vw._hpLabel = scene.add.text(x, y - 60, 'VOID WALKER', {
      fontFamily: 'Arial Black, Arial', fontSize: '20px',
      color: '#44ccff', stroke: '#000000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(16).setScrollFactor(1);

    return vw;
  }

  _createRetreatPortal(x, y) {
    const key = this.scene.textures.exists('warprift_portal') ? 'warprift_portal' : null;
    if (!key) return null;

    const spr = this.scene.add.sprite(x, y, key)
      .setDepth(14)
      .setScale(0.8)
      .setAlpha(0.9)
      .setBlendMode(Phaser.BlendModes.ADD);
    spr._retreatTween = this.scene.tweens.add({
      targets: spr,
      scaleX: { from: 0.7, to: 0.95 },
      scaleY: { from: 0.7, to: 0.95 },
      alpha: { from: 0.7, to: 1.0 },
      yoyo: true,
      repeat: -1,
      duration: 450,
      ease: 'Sine.easeInOut',
    });
    return spr;
  }

  _destroyRetreatPortal(enc = this._encounter) {
    const portal = enc?.retreatPortal;
    if (!portal) return;
    this.scene?.tweens?.killTweensOf?.(portal);
    portal._retreatTween?.stop?.();
    portal._retreatTween?.remove?.();
    portal._retreatTween = null;
    portal.destroy?.();
    enc.retreatPortal = null;
  }

  _onBulletHitVoidWalker(bullet, walker) {
    if (!bullet.active || !walker.active) return;
    bullet.setActive(false).setVisible(false);
    if (bullet.body) bullet.body.enable = false;

    const damage = bullet.getData?.('damage') || this.scene.playerDamage || 10;
    const weaponId = bullet.getData?.('weaponId') || 'mainGun';
    const attackId = bullet.getData?.('shotId');
    const result = resolvePlayerDamage(this.scene, walker, {
      weaponId, source: 'rift-void-walker-projectile', attackId,
      finalDamage: damage, isCrit: !!bullet.getData?.('isCrit'),
      killHandler: (target) => this._onVoidWalkerDeath(target),
    });

    // Damage flash
    walker.setTint(0xff4444);
    this.scene.time.delayedCall(80, () => {
      if (walker.active) walker.setTint(0xffffff);
    });

    // Floating damage number
    this.scene.showFloatingText?.(walker.x, walker.y - 20, `-${result.appliedDamage}`, '#ff4444');
  }

  _onVoidWalkerContact() {
    if (!this._encounter) return;
    // Throttle: once per 500ms
    const now = this.scene.time.now;
    if ((this._lastContactTime || 0) + 500 > now) return;
    this._lastContactTime = now;
    this.scene.damagePlayer?.(VOID_WALKER.DAMAGE_CONTACT, 'voidwalker');
  }

  _onVoidWalkerDeath(walker) {
    if (!this._encounter || this._encounter.defeated) return;
    this._encounter.defeated = true;

    const scene = this.scene;
    const { x, y } = this._encounter;

    // Destroy the walker
    scene.tweens.killTweensOf(walker);
    if (walker._hpLabel) { walker._hpLabel.destroy(); walker._hpLabel = null; }
    scene.explosions?.play(x, y, 'cp_ufo_expl', 8, 0.15);
    walker.destroy();

    // Kill remaining void bullets
    for (const b of this._voidBullets) {
      if (b.active) { b.setActive(false).setVisible(false); }
    }
    this._voidBullets = [];

    // ── Rewards ────────────────────────────────────────────────────────────

    // XP burst: 15 orbs in a circle
    if (scene.xpManager) {
      for (let i = 0; i < VOID_WALKER.XP_ORBS; i++) {
        const angle = (i / VOID_WALKER.XP_ORBS) * Math.PI * 2;
        const ox = x + Math.cos(angle) * 120;
        const oy = y + Math.sin(angle) * 120;
        scene.xpManager.spawnOrb(ox, oy, VOID_WALKER.XP_VALUE);
      }
    }

    // Credits
    scene.credits = (scene.credits || 0) + VOID_WALKER.CREDIT_REWARD;
    scene.hud?.updateCredits?.(scene.credits);

    // Weapon Amplifier (+40% damage, +20% fire rate for 45s)
    activateTimedAmplifier(scene, {
      damageBonus: 0.4,
      fireRateBonus: 0.2,
      durationMs: 45000,
      source: 'warp-rift',
    });
    scene.statLogger?.logCredits(VOID_WALKER.CREDIT_REWARD, 'voidWalker');
    scene.statLogger?.logRiftEvent('defeated');

    scene.showFloatingText?.(x, y - 80, `+${VOID_WALKER.CREDIT_REWARD} CR`, '#FFD700');
    scene.showFloatingText?.(x, y - 110, 'WEAPON AMPLIFIER — 45s!', '#44ccff');

    DebugLogger.instance?.log('GAME',
      `[WarpRift] Void Walker defeated — +${VOID_WALKER.CREDIT_REWARD}cr, amplifier active`);

    // Close encounter 5s after death
    scene.time.delayedCall(5000, () => this._closeEncounter());
  }

  _closeEncounter() {
    const scene = this.scene;
    this._destroyRetreatPortal(this._encounter);

    // Fade out overlay and border
    scene.tweens.add({
      targets: this._encounterOverlay,
      alpha: 0,
      duration: 800,
      onComplete: () => this._encounterOverlay.setVisible(false),
    });
    scene.tweens.add({
      targets: this._encounterBorderGfx,
      alpha: 0,
      duration: 800,
      onComplete: () => { this._encounterBorderGfx.clear(); this._encounterBorderGfx.setAlpha(1); },
    });

    scene.hud?.hideRiftMessage?.();
    scene.minimapManager?.setVisible(true);

    this._encounter = null;
    DebugLogger.instance?.log('GAME', '[WarpRift] Encounter closed');
  }

  _escapeEncounter() {
    const enc = this._encounter;
    if (!enc || enc.defeated) return;

    this._destroyRetreatPortal(enc);
    if (enc.voidWalker?._hpLabel) {
      enc.voidWalker._hpLabel.destroy();
      enc.voidWalker._hpLabel = null;
    }
    if (enc.voidWalker?.active) {
      this.scene.tweens.killTweensOf(enc.voidWalker);
      enc.voidWalker.destroy();
    }

    for (const b of this._voidBullets) {
      if (b.active) b.destroy();
    }
    this._voidBullets = [];

    this.scene.showFloatingText?.(enc.x, enc.y - 70, 'RETREATED', '#ffaa44');
    this.scene.statLogger?.logRiftEvent('escaped');
    this._closeEncounter();
  }

  // ── Encounter update (per-frame) ────────────────────────────────────────────

  _updateEncounter(time, delta) {
    const enc = this._encounter;
    if (!enc || enc.defeated) return;

    const vw = enc.voidWalker;
    if (!vw?.active) return;

    const scene = this.scene;
    const player = scene.player;
    if (!player?.active) return;

    // Sine wave float
    vw.y = enc.voidWalkerBaseY + Math.sin(time * 0.002) * 18;

    // Slow pursuit of player, clamped to encounter circle
    const dx = player.x - vw.x;
    const dy = player.y - vw.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 5) {
      const nx = dx / dist;
      const ny = dy / dist;
      vw.x += nx * VOID_WALKER.SPEED * (delta / 1000);
      vw.y += ny * VOID_WALKER.SPEED * (delta / 1000);
    }

    // Keep Void Walker inside encounter circle
    const ex = vw.x - enc.x;
    const ey = vw.y - enc.y;
    const ewDist = Math.sqrt(ex * ex + ey * ey);
    if (ewDist > ENCOUNTER_RADIUS - 30) {
      const ratio = (ENCOUNTER_RADIUS - 30) / ewDist;
      vw.x = enc.x + ex * ratio;
      vw.y = enc.y + ey * ratio;
    }

    // Update HP label position
    if (vw._hpLabel?.active) {
      vw._hpLabel.setPosition(vw.x, vw.y - 60);
      const hpRatio = vw.getData('hp') / VOID_WALKER.HP;
      vw._hpLabel.setText(`VOID WALKER ${Math.round(hpRatio * 100)}%`);
    }

    if (enc.retreatPortal?.active) {
      const retreatDist = Phaser.Math.Distance.Between(player.x, player.y, enc.x, enc.y);
      if (time <= enc.retreatUntil) {
        if (!enc.retreatArmed && retreatDist > RETREAT_RADIUS) {
          enc.retreatArmed = true;
        }
        scene.hud?.showRiftMessage?.(enc.retreatArmed
          ? 'VOID RIFT ACTIVE - RETURN TO PORTAL TO RETREAT'
          : 'VOID RIFT ACTIVE - CLEAR THE PORTAL TO ARM RETREAT');
        if (enc.retreatArmed && retreatDist <= RETREAT_RADIUS) {
          this._escapeEncounter();
          return;
        }
      } else {
        this._destroyRetreatPortal(enc);
        scene.hud?.showRiftMessage?.('VOID RIFT ACTIVE');
      }
    }

    // Arc-burst fire
    if (time - enc.voidWalkerLastFire >= VOID_WALKER.FIRE_INTERVAL) {
      enc.voidWalkerLastFire = time;
      this._fireVoidWalkerBurst(vw, player);
    }

    // Update void bullets
    this._updateVoidBullets(delta);

    // Boundary warning: player left the zone
    if (player.active) {
      const pdx = player.x - enc.x;
      const pdy = player.y - enc.y;
      const pDist = Math.sqrt(pdx * pdx + pdy * pdy);
      if (pDist > ENCOUNTER_BOUNDARY_WARN) {
        if (time - this._lastBoundaryWarnTime > 2000) {
          this._lastBoundaryWarnTime = time;
          scene.hud?.showRiftMessage?.('RETURN TO RIFT ZONE');
        }
      } else {
        // Restore normal message when back inside
        if (time - this._lastBoundaryWarnTime > 500) {
          scene.hud?.showRiftMessage?.(enc.retreatPortal
            ? (enc.retreatArmed
              ? 'VOID RIFT ACTIVE - RETURN TO PORTAL TO RETREAT'
              : 'VOID RIFT ACTIVE - CLEAR THE PORTAL TO ARM RETREAT')
            : 'VOID RIFT ACTIVE');
        }
      }
    }
  }

  /**
   * Fire 6 arc-burst bullets spread 120° around the player direction.
   */
  _fireVoidWalkerBurst(vw, player) {
    const scene = this.scene;
    const baseAngle = Math.atan2(player.y - vw.y, player.x - vw.x);
    const spreadRad = (VOID_WALKER.BULLET_SPREAD_DEG * Math.PI) / 180;
    const count = VOID_WALKER.BULLET_COUNT;

    for (let i = 0; i < count; i++) {
      const angle = baseAngle - spreadRad / 2 + (i / (count - 1)) * spreadRad;
      const b = scene.physics.add.image(vw.x, vw.y, 'void_bullet');
      b.setScale(1.2).setTint(0x44ccff).setDepth(13).setBlendMode(Phaser.BlendModes.ADD);
      b.setData('damage', VOID_WALKER.DAMAGE_BULLET);
      b.setData('isVoidBullet', true);
      if (b.preFX) b.preFX.addGlow(0x44ccff, 3, 0, false, 0.1, 8);
      b.setVelocity(
        Math.cos(angle) * VOID_WALKER.BULLET_SPEED,
        Math.sin(angle) * VOID_WALKER.BULLET_SPEED,
      );

      // Bullet-player overlap
      if (scene.player) {
        scene.physics.add.overlap(b, scene.player, () => {
          if (!b.active) return;
          b.setActive(false).setVisible(false);
          scene.damagePlayer?.(VOID_WALKER.DAMAGE_BULLET, 'voidbullet');
        });
      }

      this._voidBullets.push(b);
    }
  }

  _updateVoidBullets(delta) {
    const scene = this.scene;
    const cam = scene.cameras.main;
    const margin = 200;

    for (let i = this._voidBullets.length - 1; i >= 0; i--) {
      const b = this._voidBullets[i];
      if (!b.active) {
        b.destroy();
        this._voidBullets.splice(i, 1);
        continue;
      }
      // Destroy bullets that fly far off screen
      const sx = b.x - cam.scrollX;
      const sy = b.y - cam.scrollY;
      if (sx < -margin || sx > GAME.WIDTH + margin ||
          sy < -margin || sy > GAME.HEIGHT + margin) {
        b.destroy();
        this._voidBullets.splice(i, 1);
      }
    }
  }

  // ── Edge indicators ─────────────────────────────────────────────────────────

  _drawEdgeIndicators() {
    this._edgeGfx.clear();
    if (this._rifts.length === 0) return;

    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    const cx = view.width / 2;
    const cy = view.height / 2;

    for (let i = 0; i < this._rifts.length; i++) {
      const rift = this._rifts[i];
      if (!rift.isActive) continue;

      if (rift.x >= view.x && rift.x <= view.x + view.width &&
          rift.y >= view.y && rift.y <= view.y + view.height) continue;

      const screenX = rift.x - view.x;
      const screenY = rift.y - view.y;
      const angle = Math.atan2(screenY - cy, screenX - cx);
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      let t = Infinity;

      if (dx !== 0) {
        const tRight = (view.width - EDGE_MARGIN - cx) / dx;
        const tLeft = (EDGE_MARGIN - cx) / dx;
        if (tRight > 0) t = Math.min(t, tRight);
        if (tLeft > 0) t = Math.min(t, tLeft);
      }
      if (dy !== 0) {
        const tBottom = (view.height - EDGE_MARGIN - cy) / dy;
        const tTop = (EDGE_MARGIN - cy) / dy;
        if (tBottom > 0) t = Math.min(t, tBottom);
        if (tTop > 0) t = Math.min(t, tTop);
      }

      const ix = cx + dx * t;
      const iy = cy + dy * t;
      this._edgeGfx.fillStyle(EDGE_COLOR, EDGE_ALPHA);
      const tipX = ix + Math.cos(angle) * EDGE_ARROW_SIZE;
      const tipY = iy + Math.sin(angle) * EDGE_ARROW_SIZE;
      const ba1 = angle + Math.PI * 0.75;
      const ba2 = angle - Math.PI * 0.75;
      this._edgeGfx.fillTriangle(
        tipX, tipY,
        ix + Math.cos(ba1) * EDGE_ARROW_SIZE * 0.6, iy + Math.sin(ba1) * EDGE_ARROW_SIZE * 0.6,
        ix + Math.cos(ba2) * EDGE_ARROW_SIZE * 0.6, iy + Math.sin(ba2) * EDGE_ARROW_SIZE * 0.6,
      );
    }
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  getRifts() { return this._rifts; }

  /**
   * Force-start an encounter near the player (dev tools).
   */
  forceEncounter() {
    const player = this.scene.player;
    if (!player?.active) return;
    if (this._encounter) return;

    const angle = Math.random() * Math.PI * 2;
    const x = Math.max(400, Math.min(WORLD.WIDTH - 400, player.x + Math.cos(angle) * 300));
    const y = Math.max(400, Math.min(WORLD.HEIGHT - 400, player.y + Math.sin(angle) * 300));
    this._startRiftEncounter({ x, y });
    DebugLogger.instance?.log('GAME', '[WarpRift] DEV: Force encounter triggered');
  }

  /**
   * Force-spawn a portal rift 500px from player (dev tools — W key).
   */
  forceSpawn() {
    const player = this.scene.player;
    if (!player?.active) return;

    const angle = Math.random() * Math.PI * 2;
    const x = Math.max(200, Math.min(WORLD.WIDTH - 200, player.x + Math.cos(angle) * 500));
    const y = Math.max(200, Math.min(WORLD.HEIGHT - 200, player.y + Math.sin(angle) * 500));

    const useAnim = this.scene.anims.exists('anim_warp_portal');
    const portalKey = useAnim ? 'ludo_warp_portal_anim' : 'warprift_portal';
    const sprite = this.scene.add.sprite(x, y, portalKey, 0);
    sprite.setBlendMode(Phaser.BlendModes.ADD).setDepth(10);
    const devTexW = useAnim ? 128 : (sprite.texture.source[0]?.width || PORTAL_SIZE);
    const devBase = 96 / devTexW;
    sprite.setScale(devBase);
    if (useAnim) sprite.play('anim_warp_portal');

    this.scene.tweens.add({
      targets: sprite,
      scaleX: { from: devBase * 0.9, to: devBase * 1.1 },
      scaleY: { from: devBase * 0.9, to: devBase * 1.1 },
      yoyo: true, repeat: -1, duration: 800, ease: 'Sine.easeInOut',
    });
    this.scene.tweens.add({
      targets: sprite, angle: 360, repeat: -1, duration: 3000, ease: 'Linear',
    });

    let particles = null;
    try {
      particles = this.scene.add.particles(x, y, 'warprift_particle', {
        speed: { min: 10, max: 40 }, scale: { start: 0.8, end: 0 },
        alpha: { start: 0.7, end: 0 }, lifespan: 1500, frequency: 100,
        blendMode: Phaser.BlendModes.ADD, tint: [0x8844ff, 0xaa66ff, 0x6644cc],
        emitZone: { type: 'random', source: new Phaser.Geom.Circle(0, 0, 50) },
      });
      particles.setDepth(9);
    } catch (_e) {}

    let vortexShader = null;
    try { vortexShader = createWarpVortex(this.scene, x, y); } catch (_e) {}

    this._rifts.push({
      x, y, sprite, particles, vortexShader,
      spawnTime: this.scene.time.now, duration: RIFT_ACTIVE_DURATION,
      isActive: true, _baseScale: devBase,
    });

    DebugLogger.instance?.log('GAME', `[WarpRift] DEV: Force-spawned rift at (${Math.round(x)}, ${Math.round(y)})`);
  }

  getStatus() {
    const now = this.scene.time.now;
    return {
      activeCount: this._rifts.length,
      encounterActive: !!this._encounter,
      encounterDefeated: this._encounter?.defeated ?? false,
      amplifierActive: this.scene._amplifierActive ?? false,
      positions: this._rifts.map(r => `(${Math.round(r.x)},${Math.round(r.y)})`),
      remaining: this._rifts.map(r => Math.max(0, Math.round((r.duration - (now - r.spawnTime)) / 1000))),
      runElapsed: Math.round((this.scene.runElapsed || 0) / 1000),
    };
  }

  // ── Cleanup ─────────────────────────────────────────────────────────────────

  shutdown() {
    for (let i = this._rifts.length - 1; i >= 0; i--) this._closeRift(this._rifts[i]);
    this._rifts = [];

    for (const b of this._voidBullets) { if (b?.active) b.destroy(); }
    this._voidBullets = [];

    this._destroyRetreatPortal(this._encounter);
    if (this._encounter?.voidWalker?.active) {
      this._encounter.voidWalker.destroy();
    }
    this._encounter = null;

    if (this._edgeGfx) { this._edgeGfx.destroy(); this._edgeGfx = null; }
    if (this._encounterBorderGfx) { this._encounterBorderGfx.destroy(); this._encounterBorderGfx = null; }
  }

  destroy() { this.shutdown(); }
}
