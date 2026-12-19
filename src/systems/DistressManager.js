/**
 * DistressManager.js -- Distress Signal / Escort event lifecycle manager.
 *
 * Implements the first half of System 6 (phase-c-prompt.md):
 *   1. Schedule: first event at ~90s, subsequent every 3-4min, max 6 per run
 *   2. Announce: NPC spawns 2000-4000px from player with "DISTRESS SIGNAL DETECTED"
 *   3. Travel: 45s arrival window — player must reach NPC within ARRIVAL_RADIUS
 *   4. Protect: 30s repair timer, 3x spawn surge, NPC takes enemy damage, radius-gated
 *   5. Resolve: success emits 'distressRescueComplete', failure logs and schedules next
 *
 * State machine: IDLE -> ANNOUNCED -> PROTECTING -> RESOLVED
 *
 * Phase 35 Plan 01 — foundation for Plan 02's companion system.
 */

import { DISTRESS, WORLD, GAME } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';
import { getRunStream } from './RunRngService.js';
import { FEATURE_IDS } from '../config/featureCatalogue.js';

// NPC enemy damage check radius — enemies within this distance hurt the NPC
const NPC_DAMAGE_RADIUS = 50;
// NPC damage per enemy contact per frame (scaled by delta to be per-second)
const NPC_DAMAGE_PER_ENEMY = 30; // HP/s per enemy in contact range

// Smoke particle interval for damaged NPC
const SMOKE_INTERVAL = 500;

// Weapon type pool for companion reward
const WEAPON_TYPES = ['pulse', 'spread', 'laser', 'seeker', 'plasma'];

// State constants
const STATE = {
  IDLE: 'IDLE',
  ANNOUNCED: 'ANNOUNCED',
  PROTECTING: 'PROTECTING',
  RESOLVED: 'RESOLVED',
};

export class DistressManager {
  /**
   * @param {Phaser.Scene} scene -- the GameScene instance
   * @param {Function} random -- seeded random function (0-1)
   */
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.cosmeticRandom = getRunStream(scene, 'events/distress/cosmetic');

    /** @type {Object[]} Event history for logging */
    this._events = [];

    /** @type {Object|null} Currently active distress event data */
    this._activeEvent = null;

    /** @type {number} Total events spawned this run */
    this._eventCount = 0;

    /** @type {number} Run elapsed time (ms) when next event should trigger */
    this._nextEventTime = DISTRESS.FIRST_EVENT_TIME;

    /** @type {string} Current state machine state */
    this._state = STATE.IDLE;

    // Graphics object for NPC health bar + edge indicator (pinned to world space)
    this._healthBarGfx = scene.add.graphics().setDepth(50);

    // Graphics object for screen-edge indicator (pinned to camera)
    this._edgeGfx = scene.add.graphics().setScrollFactor(0).setDepth(99);

    // Announce text reference (HUD-layer, scrollFactor 0)
    this._announceText = null;

    // Warning text when player is outside protection radius
    this._warningText = null;

    // Smoke timer for NPC damage particles
    this._smokeTimer = 0;
  }

  // ── Procedural texture generation (call once in GameScene.create) ──────────

  /**
   * Generate a 32x32 procedural NPC ship texture and an 8x8 distress beacon.
   * Uses Graphics API — no external assets needed.
   *
   * @param {Phaser.Scene} scene
   */
  static createTextures(scene) {
    if (scene.textures.exists('npc_ship')) return;

    const size = DISTRESS.NPC_SPRITE_SIZE;

    // Use Ludo NPC cargo ship art if available, otherwise procedural fallback.
    // The actual NPC type (cargo/fighter/science) is randomized at spawn time.
    // We alias the default 'npc_ship' to ludo_npc_cargo as the base texture.
    if (scene.textures.exists('ludo_npc_cargo')) {
      scene.textures.addImage(
        'npc_ship',
        scene.textures.get('ludo_npc_cargo').source[0].image,
      );
    } else {
      // NPC ship — wider cargo-like hull, distinct from player's fighter shape
      const shipGfx = scene.add.graphics();
      shipGfx.fillStyle(0xffffff, 1);

      // Hull body — wide rectangle
      shipGfx.fillRect(4, 10, 24, 14);
      // Cockpit — small triangle at top center
      shipGfx.fillTriangle(16, 2, 10, 10, 22, 10);
      // Engine pods — left and right side
      shipGfx.fillRect(0, 18, 6, 10);
      shipGfx.fillRect(26, 18, 6, 10);
      // Cargo bay accent lines
      shipGfx.lineStyle(1, 0xaaaaaa, 0.8);
      shipGfx.lineBetween(8, 14, 24, 14);
      shipGfx.lineBetween(8, 18, 24, 18);
      // Engine glow
      shipGfx.fillStyle(0x44aaff, 0.8);
      shipGfx.fillRect(1, 28, 4, 3);
      shipGfx.fillRect(27, 28, 4, 3);

      shipGfx.generateTexture('npc_ship', size, size);
      shipGfx.destroy();
    }

    // Distress beacon — 8x8 red pulsing dot
    const beaconGfx = scene.add.graphics();
    beaconGfx.fillStyle(0xff0000, 1);
    beaconGfx.fillCircle(4, 4, 3);
    beaconGfx.fillStyle(0xff4444, 0.6);
    beaconGfx.fillCircle(4, 4, 4);
    beaconGfx.generateTexture('distress_beacon', 8, 8);
    beaconGfx.destroy();
  }

  // ── Main update loop ──────────────────────────────────────────────────────

  /**
   * Called every frame from GameScene.update().
   * Routes to state-specific handlers.
   *
   * @param {number} time -- scene time in ms
   * @param {number} delta -- frame delta in ms
   */
  update(time, delta) {
    // Don't run during countdown or game over
    if (!this.scene.gameStarted || this.scene.isGameOver) return;

    const runElapsed = this.scene.runElapsed;

    switch (this._state) {
      case STATE.IDLE:
        this._updateIdle(runElapsed);
        break;
      case STATE.ANNOUNCED:
        this._updateAnnounced(time, delta, runElapsed);
        break;
      case STATE.PROTECTING:
        this._updateProtecting(time, delta);
        break;
      case STATE.RESOLVED:
        this._resolveEvent();
        break;
    }

    // Draw edge indicator when NPC is active and off-screen
    this._drawEdgeIndicator();
  }

  // ── State: IDLE ───────────────────────────────────────────────────────────

  /**
   * Check if it's time to announce a new distress event.
   */
  _updateIdle(runElapsed) {
    if (this._eventCount >= DISTRESS.MAX_EVENTS_PER_RUN) return;
    if (runElapsed < this._nextEventTime) return;

    this._announceEvent();
  }

  // ── State: ANNOUNCED ──────────────────────────────────────────────────────

  /**
   * 45-second arrival window. Player must reach NPC within ARRIVAL_RADIUS.
   * Countdown expires -> NPC destroyed, event failed.
   */
  _updateAnnounced(time, delta, runElapsed) {
    const evt = this._activeEvent;
    if (!evt) return;

    // Check if NPC sprite was destroyed externally
    if (!evt.npcSprite?.active) {
      this._failEvent('DISTRESS_NPC_LOST');
      return;
    }

    // Check arrival window expiry
    const elapsed = runElapsed - evt.announceTime;
    if (elapsed >= DISTRESS.ARRIVAL_WINDOW) {
      this._failEvent('DISTRESS_IGNORED');
      return;
    }

    // Check player proximity — has player arrived?
    const player = this.scene.player;
    if (!player?.active) return;

    const dist = Math.hypot(player.x - evt.x, player.y - evt.y);
    if (dist <= DISTRESS.ARRIVAL_RADIUS) {
      this._enterProtecting();
    }

    // Update smoke particles
    this._updateSmoke(delta, evt);
  }

  // ── State: PROTECTING ─────────────────────────────────────────────────────

  /**
   * 30-second protection phase. Player must stay within 500px.
   * NPC takes damage from nearby enemies. 3x spawn surge active.
   */
  _updateProtecting(time, delta) {
    const evt = this._activeEvent;
    if (!evt) return;

    // Check if NPC sprite was destroyed externally
    if (!evt.npcSprite?.active) {
      this._failEvent('DISTRESS_NPC_DESTROYED');
      return;
    }

    const player = this.scene.player;
    if (!player?.active) return;

    // Check player distance from NPC
    const dist = Math.hypot(player.x - evt.x, player.y - evt.y);
    const withinRadius = dist <= DISTRESS.PROTECTION_RADIUS;

    // Repair timer: only progresses when player is within protection radius
    if (withinRadius) {
      evt.repairProgress += delta;
      // Hide "RETURN TO SHIP" warning if visible
      if (this._warningText) {
        this._warningText.destroy();
        this._warningText = null;
      }
    } else {
      // Show warning text when outside radius
      if (!this._warningText) {
        this._warningText = this.scene.add.text(
          GAME.WIDTH / 2, GAME.HEIGHT / 2 + 100,
          'RETURN TO SHIP',
          {
            fontFamily: 'Arial Black, Arial',
            fontSize: '36px',
            color: '#ff4444',
            fontStyle: 'bold',
            stroke: '#000000',
            strokeThickness: 5,
          }
        ).setOrigin(0.5).setDepth(200).setScrollFactor(0);
      }
    }

    // Check repair completion (30 seconds of in-radius time)
    if (evt.repairProgress >= DISTRESS.PROTECTION_DURATION) {
      this._state = STATE.RESOLVED;
      return;
    }

    // NPC takes damage from nearby enemies — distance check against all active enemies
    this._applyNPCDamage(delta, evt);

    // NPC HP check — destroyed by enemies
    if (evt.npcHP <= 0) {
      this._destroyNPCWithExplosion(evt);
      this._failEvent('DISTRESS_NPC_DESTROYED');
      return;
    }

    // Draw NPC health bar
    this._drawNPCHealthBar(evt);

    // Update smoke particles
    this._updateSmoke(delta, evt);
  }

  // ── Event lifecycle ───────────────────────────────────────────────────────

  /**
   * Spawn an NPC ship at random position 2000-4000px from player,
   * show announcement text, and transition to ANNOUNCED state.
   */
  _announceEvent() {
    const scene = this.scene;
    const player = scene.player;
    if (!player?.active) return;

    // Pick random position 2000-4000px from player, clamped to world bounds
    const angle = this.random() * Math.PI * 2;
    const dist = DISTRESS.NPC_DISTANCE_MIN +
      this.random() * (DISTRESS.NPC_DISTANCE_MAX - DISTRESS.NPC_DISTANCE_MIN);
    const margin = 800;
    const rawX = player.x + Math.cos(angle) * dist;
    const rawY = player.y + Math.sin(angle) * dist;
    const x = Phaser.Math.Clamp(rawX, margin, WORLD.WIDTH - margin);
    const y = Phaser.Math.Clamp(rawY, margin, WORLD.HEIGHT - margin);

    // Use animated NPC ship spritesheet if available, else static Ludo, else procedural
    const hasAnimNpc = scene.textures.exists('ludo_npc_ship_anim') && scene.anims.exists('anim_npc_ship');
    const ludoNpcKeys = ['ludo_npc_cargo', 'ludo_npc_fighter', 'ludo_npc_science'];
    const availableLudoNpcs = ludoNpcKeys.filter(k => scene.textures.exists(k));

    let npcSprite;
    if (hasAnimNpc) {
      // Animated damage smoke NPC — best visual
      npcSprite = scene.add.sprite(x, y, 'ludo_npc_ship_anim', 0)
        .setDepth(12)
        .setTint(0xccff44)
        .setDisplaySize(48, 48);
      npcSprite.play('anim_npc_ship');
    } else if (availableLudoNpcs.length > 0) {
      // Static Ludo NPC texture (random type)
      const npcTextureKey = availableLudoNpcs[Math.floor(this.cosmeticRandom() * availableLudoNpcs.length)];
      npcSprite = scene.add.image(x, y, npcTextureKey)
        .setDepth(12)
        .setTint(0xccff44)
        .setDisplaySize(48, 48);
    } else {
      // Procedural fallback
      npcSprite = scene.add.image(x, y, 'npc_ship')
        .setDepth(12)
        .setTint(0xccff44)
        .setScale(1.5);           // 32px * 1.5 = 48px display
    }

    // Random weapon type from pool
    const weaponType = WEAPON_TYPES[Math.floor(this.random() * WEAPON_TYPES.length)];

    // Store event data
    this._activeEvent = {
      npcSprite,
      npcHP: DISTRESS.NPC_MAX_HP,
      npcMaxHP: DISTRESS.NPC_MAX_HP,
      x, y,
      announceTime: this.scene.runElapsed,
      repairProgress: 0,
      weaponType,
    };

    this._state = STATE.ANNOUNCED;

    // Show "DISTRESS SIGNAL DETECTED" text at top of screen
    this._announceText = scene.add.text(
      GAME.WIDTH / 2, 120,
      'DISTRESS SIGNAL DETECTED',
      {
        fontFamily: 'Arial Black, Arial',
        fontSize: '42px',
        color: '#ffcc00',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 6,
      }
    ).setOrigin(0.5).setDepth(200).setScrollFactor(0).setAlpha(0);

    // Fade in, hold, fade out after 3 seconds
    scene.tweens.add({
      targets: this._announceText,
      alpha: 1,
      duration: 300,
      hold: 2400,
      yoyo: true,
      onComplete: () => {
        if (this._announceText?.scene) this._announceText.destroy();
        this._announceText = null;
      },
    });

    // SFX: looping distress signal beacon sound
    if (scene.sound?.get('distress_signal')) {
      scene.sound.play('distress_signal', { volume: 0.4 }); // one-shot, not looping
    }

    // Log to DebugLogger
    const actualDist = Math.round(Math.hypot(x - player.x, y - player.y));
    DebugLogger.instance?.log('GAME',
      `DISTRESS_ANNOUNCED: pos=(${Math.round(x)},${Math.round(y)}) dist=${actualDist} weapon=${weaponType} event#${this._eventCount + 1}`);
  }

  /**
   * Transition from ANNOUNCED to PROTECTING state.
   * Enable 3x spawn surge via WaveManager._totemSpawnMultiplier.
   */
  _enterProtecting() {
    this._state = STATE.PROTECTING;

    // Show "PROTECT WHILE REPAIRING" text
    const scene = this.scene;
    const txt = scene.add.text(
      GAME.WIDTH / 2, 120,
      'PROTECT WHILE REPAIRING',
      {
        fontFamily: 'Arial Black, Arial',
        fontSize: '36px',
        color: '#00ff88',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 5,
      }
    ).setOrigin(0.5).setDepth(200).setScrollFactor(0);

    scene.tweens.add({
      targets: txt,
      alpha: 0,
      delay: 2500,
      duration: 500,
      onComplete: () => txt.destroy(),
    });

    // Activate 3x spawn surge using existing totem spawn multiplier mechanism
    if (scene.waveManager) {
      scene.waveManager._totemSpawnMultiplier = DISTRESS.SPAWN_MULTIPLIER;
    }

    DebugLogger.instance?.log('GAME',
      `DISTRESS_PROTECTING: player arrived, 3x spawn surge active`);
  }

  /**
   * Handle event resolution on success.
   * Reset spawn multiplier, emit event, schedule next.
   */
  _resolveEvent() {
    const evt = this._activeEvent;
    if (!evt) return;

    // Stop distress signal SFX loop and play rescue sound
    const distressSfx = this.scene.sound?.get('distress_signal');
    if (distressSfx) distressSfx.stop();
    if (this.scene.sound?.get('npc_rescued')) {
      this.scene.sound.play('npc_rescued', { volume: 0.5 });
    }

    // Reset spawn multiplier
    this._resetSpawnMultiplier();

    // Clean up warning text
    if (this._warningText) {
      this._warningText.destroy();
      this._warningText = null;
    }

    // Repair-complete animation: white flash on NPC + "REPAIRS COMPLETE!" text
    if (evt.npcSprite?.active) {
      // Brief white flash
      evt.npcSprite.setTint(0xffffff);
      this.scene.time.delayedCall(200, () => {
        if (evt.npcSprite?.active) evt.npcSprite.setTint(0x00ff88);
      });

      // "REPAIRS COMPLETE!" floating text in green
      const repairTxt = this.scene.add.text(evt.x, evt.y - 40, 'REPAIRS COMPLETE!', {
        fontSize: '18px',
        fontFamily: 'Arial Black, Arial',
        color: '#00ff88',
        fontStyle: 'bold',
        stroke: '#000000',
        strokeThickness: 4,
      }).setOrigin(0.5).setDepth(60);

      this.scene.tweens.add({
        targets: repairTxt,
        y: repairTxt.y - 50,
        alpha: 0,
        duration: 1200,
        ease: 'Power2',
        onComplete: () => repairTxt.destroy(),
      });
    }

    // Short delay (500ms) before emitting rescue event so animation plays first
    this.scene.time.delayedCall(500, () => {
      this._completeRescueReward({
        weaponType: evt.weaponType,
        x: evt.x,
        y: evt.y,
        npcSprite: evt.npcSprite,
      });
    });

    // Log success
    DebugLogger.instance?.log('GAME',
      `DISTRESS_RESCUE_SUCCESS: weapon=${evt.weaponType} event#${this._eventCount + 1}`);

    // Record event history
    this._events.push({
      outcome: 'success',
      weaponType: evt.weaponType,
      eventNumber: this._eventCount + 1,
    });

    // Schedule next event
    this._scheduleNextEvent();

    // Clear health bar
    this._healthBarGfx.clear();

    // Transition to IDLE (NPC sprite will be managed by companion system or destroyed)
    this._activeEvent = null;
    this._state = STATE.IDLE;
  }

  /**
   * Convert a completed rescue into a companion when that provider is ready.
   * A distress-only profile (or contained CompanionManager startup failure)
   * instead receives a useful payout and owns cleanup of the rescued NPC.
   */
  _completeRescueReward(data) {
    const scene = this.scene;
    const companionsAvailable = !scene.features || (
      scene.features.isEnabled(FEATURE_IDS.COMPANIONS) && !!scene.companionManager
    );
    if (companionsAvailable) {
      scene.events.emit('distressRescueComplete', data);
      return 'companion';
    }

    if (data.npcSprite?.active) data.npcSprite.destroy();
    scene.xpManager?.addXP?.(250, 'distressRescueFallback');
    scene.credits = (scene.credits || 0) + 25;
    scene.hud?.updateCredits?.(scene.credits);
    DebugLogger.instance?.log('GAME',
      'DISTRESS_RESCUE_FALLBACK: companion unavailable, granted 250 XP + 25 credits');
    return 'fallback';
  }

  /**
   * Handle event failure (NPC destroyed or player didn't arrive).
   * @param {string} reason -- DebugLogger reason code
   */
  _failEvent(reason) {
    const evt = this._activeEvent;

    // Stop distress signal SFX loop on failure
    const distressSfx = this.scene.sound?.get('distress_signal');
    if (distressSfx) distressSfx.stop();

    // Reset spawn multiplier if we were in protection phase
    this._resetSpawnMultiplier();

    // Clean up NPC sprite
    if (evt?.npcSprite?.active) {
      evt.npcSprite.destroy();
    }

    // Clean up warning text
    if (this._warningText) {
      this._warningText.destroy();
      this._warningText = null;
    }

    // Clean up announce text
    if (this._announceText?.scene) {
      this._announceText.destroy();
      this._announceText = null;
    }

    // Log failure
    DebugLogger.instance?.log('GAME',
      `${reason}: event#${this._eventCount + 1}`);

    // Record event history
    this._events.push({
      outcome: 'failed',
      reason,
      eventNumber: this._eventCount + 1,
    });

    // Schedule next event
    this._scheduleNextEvent();

    // Clear graphics
    this._healthBarGfx.clear();

    // Transition to IDLE
    this._activeEvent = null;
    this._state = STATE.IDLE;
  }

  // ── NPC damage + health bar ───────────────────────────────────────────────

  /**
   * Check all active enemies near NPC and apply damage.
   * Uses distance check (no physics bodies on NPC for perf).
   */
  _applyNPCDamage(delta, evt) {
    const enemies = this.scene.enemies?.getChildren();
    if (!enemies) return;

    const dt = delta / 1000;
    let totalDamage = 0;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;

      const dist = Math.hypot(e.x - evt.x, e.y - evt.y);
      if (dist < NPC_DAMAGE_RADIUS) {
        totalDamage += NPC_DAMAGE_PER_ENEMY * dt;
      }
    }

    if (totalDamage > 0) {
      evt.npcHP = Math.max(0, evt.npcHP - totalDamage);

      // Flash NPC sprite red on damage
      if (evt.npcSprite?.active) {
        evt.npcSprite.setTint(0xff4444);
        this.scene.time.delayedCall(100, () => {
          if (evt.npcSprite?.active) evt.npcSprite.setTint(0xccff44);
        });
      }
    }
  }

  /**
   * Draw a health bar above the NPC sprite during PROTECTING state.
   * Red background, green fill proportional to HP/maxHP.
   */
  _drawNPCHealthBar(evt) {
    this._healthBarGfx.clear();

    if (!evt.npcSprite?.active) return;

    const x = evt.x - DISTRESS.HEALTH_BAR_WIDTH / 2;
    const y = evt.y + DISTRESS.HEALTH_BAR_OFFSET_Y;
    const ratio = Math.max(0, evt.npcHP / evt.npcMaxHP);

    // Background (dark)
    this._healthBarGfx.fillStyle(0x000000, 0.6);
    this._healthBarGfx.fillRoundedRect(
      x - 1, y - 1,
      DISTRESS.HEALTH_BAR_WIDTH + 2, DISTRESS.HEALTH_BAR_HEIGHT + 2,
      2
    );

    // Fill (green -> yellow -> red based on ratio)
    const color = ratio > 0.5 ? 0x44cc44 : ratio > 0.25 ? 0xcccc44 : 0xff4444;
    this._healthBarGfx.fillStyle(color, 0.9);
    if (ratio > 0.02) {
      this._healthBarGfx.fillRoundedRect(
        x, y,
        DISTRESS.HEALTH_BAR_WIDTH * ratio, DISTRESS.HEALTH_BAR_HEIGHT,
        2
      );
    }

    // Repair progress indicator (thin blue bar below health bar)
    const repairRatio = Math.min(1, evt.repairProgress / DISTRESS.PROTECTION_DURATION);
    const repairY = y + DISTRESS.HEALTH_BAR_HEIGHT + 4;
    this._healthBarGfx.fillStyle(0x000000, 0.4);
    this._healthBarGfx.fillRoundedRect(
      x - 1, repairY - 1,
      DISTRESS.HEALTH_BAR_WIDTH + 2, 4,
      1
    );
    this._healthBarGfx.fillStyle(0x44aaff, 0.9);
    if (repairRatio > 0.01) {
      this._healthBarGfx.fillRoundedRect(
        x, repairY,
        DISTRESS.HEALTH_BAR_WIDTH * repairRatio, 2,
        1
      );
    }
  }

  // ── Screen-edge indicator ─────────────────────────────────────────────────

  /**
   * Draw a yellow triangle at screen edge pointing toward NPC when off-screen.
   * Uses its own Graphics object pinned to camera (scrollFactor 0).
   */
  _drawEdgeIndicator() {
    this._edgeGfx.clear();

    const evt = this._activeEvent;
    if (!evt?.npcSprite?.active) return;
    if (this._state !== STATE.ANNOUNCED && this._state !== STATE.PROTECTING) return;

    const cam = this.scene.cameras.main;
    const view = cam.worldView;

    // Check if NPC is on-screen
    if (evt.x >= view.x && evt.x <= view.x + view.width &&
        evt.y >= view.y && evt.y <= view.y + view.height) {
      return; // On-screen, no indicator needed
    }

    // Screen-space center
    const cx = view.width / 2;
    const cy = view.height / 2;

    // NPC position in screen space
    const npcScreenX = evt.x - view.x;
    const npcScreenY = evt.y - view.y;
    const angle = Math.atan2(npcScreenY - cy, npcScreenX - cx);

    // Ray cast to find edge intersection
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const margin = 35;
    let t = Infinity;

    if (dx !== 0) {
      const tRight = (view.width - margin - cx) / dx;
      const tLeft = (margin - cx) / dx;
      if (tRight > 0) t = Math.min(t, tRight);
      if (tLeft > 0) t = Math.min(t, tLeft);
    }
    if (dy !== 0) {
      const tBottom = (view.height - margin - cy) / dy;
      const tTop = (margin - cy) / dy;
      if (tBottom > 0) t = Math.min(t, tBottom);
      if (tTop > 0) t = Math.min(t, tTop);
    }

    const ix = cx + dx * t;
    const iy = cy + dy * t;

    // Check distance — if player is flying away (>5000px), hide indicator
    const player = this.scene.player;
    const distToNPC = player?.active
      ? Math.hypot(player.x - evt.x, player.y - evt.y) : Infinity;
    if (distToNPC > 5000) {
      if (this._distText) this._distText.setVisible(false);
      return; // too far — indicator disappears
    }

    // Yellow triangle pointing toward NPC — large and visible
    const size = 28;
    const color = 0xffcc00;
    const alpha = 0.9;

    this._edgeGfx.fillStyle(color, alpha);
    const tipX = ix + Math.cos(angle) * size;
    const tipY = iy + Math.sin(angle) * size;
    const baseAngle1 = angle + Math.PI * 0.75;
    const baseAngle2 = angle - Math.PI * 0.75;
    const b1x = ix + Math.cos(baseAngle1) * size * 0.6;
    const b1y = iy + Math.sin(baseAngle1) * size * 0.6;
    const b2x = ix + Math.cos(baseAngle2) * size * 0.6;
    const b2y = iy + Math.sin(baseAngle2) * size * 0.6;
    this._edgeGfx.fillTriangle(tipX, tipY, b1x, b1y, b2x, b2y);

    // Distance text in metres (1px ≈ 0.1m for game feel)
    if (player?.active) {
      const distMetres = Math.round(distToNPC * 0.1);
      if (!this._distText) {
        this._distText = this.scene.add.text(0, 0, '', {
          fontFamily: 'Arial Black, Arial',
          fontSize: '20px',
          color: '#ffcc00',
          stroke: '#000000',
          strokeThickness: 4,
        }).setOrigin(0.5).setDepth(100).setScrollFactor(0);
      }
      this._distText.setText(`${distMetres}m`);
      this._distText.setPosition(ix - Math.cos(angle) * 30, iy - Math.sin(angle) * 30);
      this._distText.setVisible(true);
    }
  }

  // ── Smoke / particle effects ──────────────────────────────────────────────

  /**
   * Emit small grey smoke particles from NPC to show damage.
   */
  _updateSmoke(delta, evt) {
    if (!evt.npcSprite?.active) return;

    this._smokeTimer += delta;
    if (this._smokeTimer < SMOKE_INTERVAL) return;
    this._smokeTimer -= SMOKE_INTERVAL;

    // Small grey smoke particles using the scene's particle system
    const particles = this.scene.particles;
    if (particles?.burst) {
      const ox = evt.x + (this.cosmeticRandom() - 0.5) * 16;
      const oy = evt.y + (this.cosmeticRandom() - 0.5) * 16;
      particles.burst(ox, oy, {
        tint: 0x888888,
        count: 3,
        alpha: { start: 0.5, end: 0 },
        scale: { start: 0.3, end: 0.1 },
        lifespan: 600,
        speed: { min: 10, max: 30 },
      });
    }
  }

  // ── NPC destruction with explosion ────────────────────────────────────────

  /**
   * Play explosion VFX at NPC position and destroy the sprite.
   */
  _destroyNPCWithExplosion(evt) {
    if (!evt.npcSprite) return;

    const scene = this.scene;
    const x = evt.x;
    const y = evt.y;

    // Explosion VFX
    scene.explosions?.play(x, y, 'cp_ufo_expl', 8, 0.15);
    scene.cameras.main.shake(300, 0.008);

    // Destroy NPC sprite
    if (evt.npcSprite.active) {
      evt.npcSprite.destroy();
    }
  }

  // ── Scheduling ────────────────────────────────────────────────────────────

  /**
   * Schedule the next distress event based on random interval.
   * Increments event counter.
   */
  _scheduleNextEvent() {
    const interval = DISTRESS.INTERVAL_MIN +
      this.random() * (DISTRESS.INTERVAL_MAX - DISTRESS.INTERVAL_MIN);
    this._nextEventTime = this.scene.runElapsed + interval;
    this._eventCount++;
  }

  // ── Spawn multiplier reset ────────────────────────────────────────────────

  /**
   * Reset WaveManager spawn multiplier back to 1.0 (or totem value).
   * Only reset if we set it — don't override an active totem surge.
   */
  _resetSpawnMultiplier() {
    if (this.scene.waveManager &&
        this.scene.waveManager._totemSpawnMultiplier === DISTRESS.SPAWN_MULTIPLIER) {
      this.scene.waveManager._totemSpawnMultiplier = 1.0;
    }
  }

  // ── Public API for dev tools ──────────────────────────────────────────────

  /**
   * Get current distress status for debug dump.
   * @returns {Object}
   */
  getStatus() {
    return {
      state: this._state,
      eventCount: this._eventCount,
      maxEvents: DISTRESS.MAX_EVENTS_PER_RUN,
      activeEvent: this._activeEvent ? {
        npcHP: Math.round(this._activeEvent.npcHP),
        npcMaxHP: this._activeEvent.npcMaxHP,
        repairProgress: Math.round(this._activeEvent.repairProgress),
        repairTarget: DISTRESS.PROTECTION_DURATION,
        weaponType: this._activeEvent.weaponType,
        position: `(${Math.round(this._activeEvent.x)},${Math.round(this._activeEvent.y)})`,
      } : null,
      history: this._events,
    };
  }

  // ── Cleanup ───────────────────────────────────────────────────────────────

  /**
   * Clean up all resources on scene shutdown.
   */
  destroy() {
    // Stop distress signal SFX loop on cleanup
    const distressSfx = this.scene?.sound?.get('distress_signal');
    if (distressSfx) distressSfx.stop();

    // Reset spawn multiplier
    this._resetSpawnMultiplier();

    // Destroy NPC sprite
    if (this._activeEvent?.npcSprite?.active) {
      this._activeEvent.npcSprite.destroy();
    }

    // Destroy graphics objects
    if (this._healthBarGfx) {
      this._healthBarGfx.destroy();
      this._healthBarGfx = null;
    }
    if (this._edgeGfx) {
      this._edgeGfx.destroy();
      this._edgeGfx = null;
    }

    // Destroy text objects
    if (this._announceText?.scene) {
      this._announceText.destroy();
      this._announceText = null;
    }
    if (this._warningText?.scene) {
      this._warningText.destroy();
      this._warningText = null;
    }
    if (this._distText?.scene) {
      this._distText.destroy();
      this._distText = null;
    }

    this._activeEvent = null;
  }
}
