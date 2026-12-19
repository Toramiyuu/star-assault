import { WORLD, TOTEM, TIME_DILATION } from '../config/constants.js';
import { FEATURE_IDS } from '../config/featureCatalogue.js';
import { WaveState } from './WaveManager.js';
import { CameraFXManager } from './CameraFXManager.js';
import { LightningRenderer } from './LightningRenderer.js';

// ── Totem state machine ─────────────────────────────────────────────────────
// READY       -> player enters range  -> ACTIVATING
// ACTIVATING  -> timer complete       -> GRANTING
// ACTIVATING  -> player leaves range  -> ACTIVATING (decaying — gradual drain)
// ACTIVATING  -> decay reaches 0      -> READY (full reset)
// ACTIVATING  -> player re-enters     -> ACTIVATING (resume — tension moment)
// GRANTING    -> reward applied        -> DORMANT
// DORMANT     -> (terminal)
export const TotemState = {
  READY: 'READY',
  ACTIVATING: 'ACTIVATING',
  GRANTING: 'GRANTING',
  DORMANT: 'DORMANT',
};

// ── Reward definitions ──────────────────────────────────────────────────────
// Each reward has a type, display label, color for floating text, and an
// apply() function that uses existing game systems to grant the reward.
const TOTEM_REWARDS = [
  {
    type: 'weapon_upgrade',
    label: 'WEAPON UPGRADE',
    color: '#ff8800',
    apply(scene) {
      // Guard: if upgrade UI is already open, retry after a short delay
      if (scene.upgradePaused) {
        scene.time.delayedCall(500, () => scene.upgradeManager?.triggerWeaponOnlySelection());
      } else {
        scene.upgradeManager?.triggerWeaponOnlySelection();
      }
    },
  },
  {
    type: 'temp_shield',
    label: 'SHIELD BARRIER',
    color: '#44ffff',
    apply(scene) {
      // Refill shield + grant 100 bonus HP for 15 seconds
      scene.playerShieldCurrent = scene.playerShield + 100;
      scene.hud?.update?.();
      scene.time.delayedCall(15000, () => {
        // After 15s, clamp shield back to base value
        scene.playerShieldCurrent = Math.min(scene.playerShieldCurrent, scene.playerShield);
        scene.hud?.update?.();
      });
    },
  },
  {
    type: 'xp_multiplier',
    label: 'XP SURGE x1.5',
    color: '#66ff88',
    apply(scene) {
      // Reduced to stop totems from swamping the base XP curve.
      scene._totemXPMultiplier = 1.5;
      scene.time.delayedCall(20000, () => {
        scene._totemXPMultiplier = 1.0;
      });
    },
  },
  {
    type: 'speed_boost',
    label: 'HYPERDRIVE',
    color: '#ffff00',
    apply(scene) {
      // +50% speed for 20 seconds via PlayerStats flat modifier
      const boost = scene.playerSpeed * 0.5;
      scene.playerStats?.addFlat('playerSpeed', boost);
      scene.time.delayedCall(20000, () => {
        scene.playerStats?.removeFlat('playerSpeed', boost);
      });
    },
  },
  {
    type: 'screen_clear',
    label: 'SUPERNOVA BOMB',
    color: '#ff4444',
    apply(scene) {
      // Destroy all active enemies with visual feedback
      const children = scene.enemies?.getChildren() || [];
      for (let i = children.length - 1; i >= 0; i--) {
        const e = children[i];
        if (!e.active) continue;
        // Clean up exhaust sprite
        const exh = e.getData('exhaustSprite');
        if (exh) { exh.destroy(); e.setData('exhaustSprite', null); }
        // Explosion VFX at enemy position
        scene.explosions?.play(e.x, e.y, 'cp_enem_expl', 8, 0.15);
        e.destroy();
        scene.totalKills = (scene.totalKills || 0) + 1;
      }
      // Phase 26: centralized camera FX for screen clear — totem green flash + dramatic shake
      const tf = CameraFXManager.FLASH.TOTEM_ACTIVATION;
      scene.cameraFX?.flash(tf.duration, tf.r, tf.g, tf.b);
      scene.cameraFX?.shake(300, 0.035);
    },
  },
  {
    type: 'new_weapon',
    label: 'NEW WEAPON',
    color: '#cc66ff',
    apply(scene) {
      // Same as weapon_upgrade — triggerWeaponOnlySelection handles pool filtering
      if (scene.upgradePaused) {
        scene.time.delayedCall(500, () => scene.upgradeManager?.triggerWeaponOnlySelection());
      } else {
        scene.upgradeManager?.triggerWeaponOnlySelection();
      }
    },
  },
];

export class TotemManager {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.totems = [];
    this.activeTotemIndex = -1;   // only one totem can activate at a time
    this.spawnSurgeActive = false;
    this._firstTotemHintShown = false; // one-time discovery prompt

    // World-space graphics — depth 5: above background, below player
    this.gfx = scene.add.graphics();
    this.gfx.setDepth(5);
    this.gfx.setScrollFactor(1); // world-space (moves with camera)

    // Progress bar graphics — depth 15: above enemies, below HUD
    this.progressGfx = scene.add.graphics();
    this.progressGfx.setDepth(15);
    this.progressGfx.setScrollFactor(1); // world-space alongside the totem
  }

  // ── Initialization ──────────────────────────────────────────────────────
  init() {
    this._placeTotems();
  }

  // ── Per-frame update ────────────────────────────────────────────────────
  update(time, delta) {
    this._checkProximity(delta);
    this._drawVisuals(time);
  }

  // ── Placement ───────────────────────────────────────────────────────────

  /**
   * Generate 8-12 totems via seeded random + rejection sampling.
   * Each totem must be at least MIN_SPACING px from all others and
   * MARGIN px from world edges.
   */
  _placeTotems() {
    const count = TOTEM.COUNT_MIN +
      Math.floor(this.random() * (TOTEM.COUNT_MAX - TOTEM.COUNT_MIN + 1));

    for (let i = 0; i < count; i++) {
      let x, y;
      let placed = false;

      for (let attempt = 0; attempt < TOTEM.PLACEMENT_ATTEMPTS; attempt++) {
        x = TOTEM.MARGIN + this.random() * (WORLD.WIDTH - 2 * TOTEM.MARGIN);
        y = TOTEM.MARGIN + this.random() * (WORLD.HEIGHT - 2 * TOTEM.MARGIN);

        if (!this._tooCloseToExisting(x, y)) {
          placed = true;
          break;
        }
      }

      // If all attempts exhausted, use last sampled position anyway
      // (better than skipping — 19200x10800 is large enough that overlap is unlikely)
      const newTotem = {
        x, y,
        state: TotemState.READY,
        activationProgress: 0,
        pulsePhase: this.random() * Math.PI * 2, // stagger pulse animations
        rewardType: null,
        _ambientEmitter: null,
        _sprite: null,        // Phaser.GameObjects.Sprite — canvas-generated totem art
        _idleTween: null,     // idle bob/breathe tween (killed on DORMANT)
      };
      this.totems.push(newTotem);

      // Phase 28-02: Create sprite-based totem visual (replaces old Graphics circles)
      this._createTotemSprite(newTotem);

      // PART-06: Start ambient particles for READY totems immediately
      this._startAmbientParticles(newTotem);

      // PointLight glow at totem position — gold for normal, purple for time dilation
      const totemLight = this.scene.lightManager?.addLight(
        x, y, 0xffaa44, 250, 0.4,
      );
      if (totemLight) {
        newTotem._pointLight = totemLight;
        // Pulsing intensity tween
        this.scene.tweens.add({
          targets: totemLight,
          intensity: { from: 0.3, to: 0.6 },
          yoyo: true,
          repeat: -1,
          duration: 1500,
          ease: 'Sine.easeInOut',
        });
      }
    }

    // Phase 40: Designate TIME_DILATION.TOTEM_COUNT totems as time dilation subtype.
    // Uses seeded random to pick which indices become time dilation (deterministic per seed).
    this._designateTimeDilationTotems();
  }

  /**
   * Randomly designate N totems as time dilation subtype using seeded random.
   * Shuffles a copy of indices and picks the first TOTEM_COUNT entries.
   */
  _designateTimeDilationTotems() {
    // Feature-gated runs must not create an inert reward subtype. Scenes that
    // predate FeatureGateService retain the original full-game behaviour.
    if (this.scene.features && !this.scene.features.isEnabled(FEATURE_IDS.TIME_DILATION)) return;

    const count = Math.min(TIME_DILATION.TOTEM_COUNT, this.totems.length);
    if (count <= 0) return;

    // Fisher-Yates shuffle on indices using seeded random
    const indices = this.totems.map((_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }

    // Mark the first `count` shuffled indices as time dilation
    for (let k = 0; k < count; k++) {
      const totem = this.totems[indices[k]];
      totem._isTimeDilation = true;
    }
  }

  // LUDO ART REQUEST (trigger: user says "call Ludo now"):
  // Generate 3 totem sprite variants at 64x64:
  // 1. Ready: Glowing sci-fi obelisk/crystal, teal energy (0x00ffcc), dark space backdrop
  // 2. Activating: Same shape, orange/gold energy (0xffaa00), intensified glow
  // 3. Dormant: Same shape, greyed out, no glow, spent appearance
  // Style: Top-down space game, additive-blend friendly, dark background
  // After generation: replace canvas textures in PreloadScene.js with Ludo assets

  /**
   * Create the Phaser sprite for a totem and start its idle animation.
   * Uses Ludo animated spritesheet if available, otherwise static texture.
   */
  _createTotemSprite(totem) {
    // Prefer animated spritesheet over static texture for richer visuals
    const useAnim = this.scene.anims.exists('anim_totem_ready');
    const textureKey = useAnim ? 'ludo_totem_ready_anim' : 'totem_sprite_ready';
    const sprite = this.scene.add.sprite(totem.x, totem.y, textureKey, 0);
    sprite.setScale(TOTEM.SPRITE_SCALE);
    sprite.setDepth(TOTEM.SPRITE_DEPTH);
    sprite.setScrollFactor(1); // world-space
    totem._sprite = sprite;

    // Play looping ready animation if available
    if (useAnim) {
      sprite.play('anim_totem_ready');
    }

    // Start idle bob/breathe animation for READY totems
    this._startIdleAnimation(totem);
  }

  /**
   * Idle animation: gentle bob (+/-3px Y), slight rotation (+/-5deg),
   * and breathing alpha (0.85-1.0). Staggered by pulsePhase per totem.
   */
  _startIdleAnimation(totem) {
    if (!totem._sprite?.scene) return;

    const stagger = totem.pulsePhase * 300; // spread start times across totems

    totem._idleTween = this.scene.tweens.add({
      targets: totem._sprite,
      y: { from: totem.y - 3, to: totem.y + 3 },
      angle: { from: -5, to: 5 },
      alpha: { from: 0.85, to: 1.0 },
      duration: 2000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
      delay: stagger,
    });
  }

  /** Stop the idle tween and reset sprite to neutral position. */
  _stopIdleAnimation(totem) {
    if (totem._idleTween) {
      totem._idleTween.destroy();
      totem._idleTween = null;
    }
    // Reset sprite position to totem origin (tween may have left it offset)
    if (totem._sprite?.scene) {
      totem._sprite.y = totem.y;
      totem._sprite.angle = 0;
    }
  }

  /** Check if (x, y) is too close to any already-placed totem. */
  _tooCloseToExisting(x, y) {
    for (let i = 0; i < this.totems.length; i++) {
      const t = this.totems[i];
      if (Math.hypot(t.x - x, t.y - y) < TOTEM.MIN_SPACING) return true;
    }
    return false;
  }

  // ── Proximity & State Machine ───────────────────────────────────────────

  _checkProximity(delta) {
    const player = this.scene.player;
    if (!player?.active || this.scene.isGameOver) return;

    // Only allow activation during active wave states — prevents
    // spawn surge during boss fights, wave clear pauses, or idle
    const ws = this.scene.waveManager?.state;
    if (ws !== WaveState.ACTIVE && ws !== WaveState.ESCALATE) {
      if (this.activeTotemIndex >= 0) this._cancelActivation();
      return;
    }

    for (let i = 0; i < this.totems.length; i++) {
      const totem = this.totems[i];
      if (totem.state !== TotemState.READY && totem.state !== TotemState.ACTIVATING) continue;

      const dist = Math.hypot(player.x - totem.x, player.y - totem.y);

      // One-time discovery hint when player first approaches any totem (500px range)
      if (!this._firstTotemHintShown && dist <= 500) {
        this._firstTotemHintShown = true;
        this.scene.showFloatingText?.(
          player.x, player.y - 80,
          'TOTEM DETECTED - Approach to activate!', '#00ffff',
        );
      }

      if (dist <= TOTEM.ACTIVATION_RANGE) {
        // Player is within range
        if (totem.state === TotemState.READY && this.activeTotemIndex < 0) {
          // Start activation — only if no other totem is already activating
          totem.state = TotemState.ACTIVATING;
          totem._decaying = false;
          this.activeTotemIndex = i;
          this._onActivationStart(i);
          this.scene.audio?.playTotemActivation?.();
        }

        if (totem.state === TotemState.ACTIVATING && this.activeTotemIndex === i) {
          // Player re-entered range while decaying — resume accumulation (Megabonk tension moment)
          if (totem._decaying) {
            totem._decaying = false;
          }

          // Continue accumulating progress
          totem.activationProgress += delta;
          if (totem.activationProgress >= TOTEM.ACTIVATION_TIME_MS) {
            this._completeActivation(i);
          }
        }
      } else if (totem.state === TotemState.ACTIVATING && this.activeTotemIndex === i) {
        // Player left range — start gradual decay instead of instant reset
        totem._decaying = true;

        // Decay: progress drains at a rate that empties full bar in DECAY_DURATION_MS
        const decayAmount = delta * (TOTEM.ACTIVATION_TIME_MS / TOTEM.DECAY_DURATION_MS);
        totem.activationProgress -= decayAmount;

        if (totem.activationProgress <= 0) {
          // Decay reached zero — full reset to READY
          this._cancelActivation();
        }
      }
    }
  }

  /** Cancel the currently-activating totem: reset to READY, clear progress and decay flag. */
  _cancelActivation() {
    if (this.activeTotemIndex < 0) return;

    const totem = this.totems[this.activeTotemIndex];
    totem.state = TotemState.READY;
    totem.activationProgress = 0;
    totem._decaying = false;
    this.activeTotemIndex = -1;
    this._onActivationEnd();
  }

  /** Activation timer complete — transition through GRANTING to DORMANT. */
  _completeActivation(index) {
    const totem = this.totems[index];
    totem.state = TotemState.GRANTING;
    this.activeTotemIndex = -1;
    this._onActivationEnd();

    // Lightning discharge burst — radial bolts from totem center
    this._emitActivationLightning(totem);

    // Phase 40: Time dilation totems activate the field instead of granting a reward
    if (totem._isTimeDilation && this.scene.timeDilationManager) {
      this._grantTimeDilationReward(index);
    } else {
      this._grantReward(index);
    }
  }

  /**
   * Emit 6-8 radial lightning bolts from the totem center on activation.
   * Colour matches totem type. Bolts fade out after 300ms.
   */
  _emitActivationLightning(totem) {
    const scene = this.scene;
    const gfx = scene.add.graphics().setDepth(20).setScrollFactor(1);

    // Colour by reward type or purple default for time dilation
    const color = totem._isTimeDilation ? 0xaa44ff : 0xffcc44;
    const boltCount = 6 + Math.floor(Math.random() * 3); // 6-8 bolts
    const radius = TOTEM.ACTIVATION_RADIUS * 0.8;

    LightningRenderer.renderRadial(gfx, totem.x, totem.y, boltCount, radius, {
      color,
      alpha: 0.85,
      thickness: 2.5,
      subdivisions: 4,
      branchProb: 0.2,
    });

    // Fade out and destroy after 300ms
    scene.tweens.add({
      targets: gfx,
      alpha: 0,
      duration: 300,
      ease: 'Quad.easeOut',
      onComplete: () => { if (gfx?.scene) gfx.destroy(); },
    });
  }

  // ── Spawn surge coordination ────────────────────────────────────────────

  /** Start spawn surge — triple enemy spawn rate via WaveManager multiplier. */
  _onActivationStart(index) {
    const totem = this.totems[index];
    this.spawnSurgeActive = true;

    // Set WaveManager multiplier to 3x (read by _updateSpawning interval logic)
    if (this.scene.waveManager) {
      this.scene.waveManager._totemSpawnMultiplier = TOTEM.SPAWN_SURGE_MULTIPLIER;
    }

    window.debugLog?.log('GAME', 'TOTEM_ACTIVATE_START', {
      index, x: totem.x, y: totem.y,
    });
  }

  /** Stop spawn surge — reset WaveManager multiplier to 1x. */
  _onActivationEnd() {
    this.spawnSurgeActive = false;

    if (this.scene.waveManager) {
      this.scene.waveManager._totemSpawnMultiplier = 1.0;
    }

    window.debugLog?.log('GAME', 'TOTEM_ACTIVATE_END', {});
  }

  // ── Reward system ──────────────────────────────────────────────────────

  /** Select a random reward and apply it via existing game systems. */
  _grantReward(index) {
    const totem = this.totems[index];

    // Pick random reward from pool using seeded random
    const reward = TOTEM_REWARDS[Math.floor(this.random() * TOTEM_REWARDS.length)];
    totem.rewardType = reward.type;

    // Stop idle animation — totem is now in GRANTING state
    this._stopIdleAnimation(totem);

    // Apply the reward effect
    reward.apply(this.scene);

    // Phase 24: shockwave ring on totem activation — dramatic visual punctuation
    this.scene.cameraFX?.triggerShockwave(totem.x, totem.y);

    // Phase 26: green flash + hitStop on totem activation (FEEL-02 / FEEL-03)
    const tf = CameraFXManager.FLASH.TOTEM_ACTIVATION;
    this.scene.cameraFX?.flash(tf.duration, tf.r, tf.g, tf.b);
    this.scene.cameraFX?.hitStop(CameraFXManager.HITSTOP.TOTEM_ACTIVATION);

    // Phase 28-02: Particle burst in reward color — adds visual celebration
    const rewardColorInt = this._cssColorToInt(reward.color);
    this.scene.particles?.burst(totem.x, totem.y, {
      texture: 'particle_soft',
      count: 20,
      lifespan: 800,
      speed: { min: 80, max: 250 },
      scale: { start: 0.6, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [rewardColorInt, 0xffffff, rewardColorInt],
      depth: 20,
    });

    // Phase 28-02: Large bouncing reward text popup (replaces old showFloatingText)
    this._showRewardPopup(totem, reward);

    // Transition to DORMANT after a brief GRANTING flash (500ms)
    this.scene.time.delayedCall(500, () => {
      totem.state = TotemState.DORMANT;
      // PART-06: Stop ambient particles when totem becomes dormant
      this._stopAmbientParticles(totem);
    });

    window.debugLog?.log('GAME', 'TOTEM_REWARD', {
      index, type: reward.type, label: reward.label,
    });
  }

  /**
   * Phase 40: Activate time dilation field at the totem position.
   * Uses same celebration effects as normal reward but shows "TIME DILATION" label
   * and delegates to TimeDilationManager instead of granting a random reward.
   */
  _grantTimeDilationReward(index) {
    const totem = this.totems[index];

    // Stop idle animation
    this._stopIdleAnimation(totem);

    // Activate the time dilation field via manager
    this.scene.timeDilationManager?.activateField(totem.x, totem.y);

    // Celebration effects — same as normal reward for satisfying feedback
    this.scene.cameraFX?.triggerShockwave(totem.x, totem.y);
    const tf = CameraFXManager.FLASH.TOTEM_ACTIVATION;
    this.scene.cameraFX?.flash(tf.duration, tf.r, tf.g, tf.b);
    this.scene.cameraFX?.hitStop(CameraFXManager.HITSTOP.TOTEM_ACTIVATION);

    // Purple particle burst matching time dilation theme
    this.scene.particles?.burst(totem.x, totem.y, {
      texture: 'particle_soft',
      count: 20,
      lifespan: 800,
      speed: { min: 80, max: 250 },
      scale: { start: 0.6, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [TIME_DILATION.DOME_COLOR, 0x8866ff, 0xaaaaff],
      depth: 20,
    });

    // Show "TIME DILATION" reward popup in purple
    this._showRewardPopup(totem, {
      label: 'TIME DILATION',
      color: '#6644ff',
    });

    // Transition to DORMANT after brief flash
    this.scene.time.delayedCall(500, () => {
      totem.state = TotemState.DORMANT;
      this._stopAmbientParticles(totem);
    });

    window.debugLog?.log('GAME', 'TOTEM_REWARD', {
      index, type: 'time_dilation', label: 'TIME DILATION',
    });
  }

  // ── Phase 28-02: Celebration helpers ─────────────────────────────────

  /** Convert CSS color string like '#ff8800' to integer 0xff8800 for Phaser tint. */
  _cssColorToInt(cssColor) {
    return parseInt(cssColor.replace('#', ''), 16);
  }

  /**
   * Show a large, punchy reward text popup that scale-bounces in,
   * holds briefly, then floats up and fades out.
   * Replaces the old small showFloatingText call with something
   * proportional to 9 seconds of activation risk.
   */
  _showRewardPopup(totem, reward) {
    const text = this.scene.add.text(totem.x, totem.y - 100, reward.label, {
      fontSize: '28px',
      fontFamily: 'Arial Black, Arial',
      color: reward.color,
      stroke: '#000000',
      strokeThickness: 4,
      align: 'center',
    });
    text.setOrigin(0.5);
    text.setDepth(25);         // above particles (20), below HUD
    text.setScrollFactor(1);   // world-space like the totem
    text.setScale(0);          // start invisible for bounce-in

    // Scale bounce: 0 -> 1.3 (overshoot) -> 1.0 (settle)
    this.scene.tweens.add({
      targets: text,
      scale: 1.3,
      duration: 150,
      ease: 'Bounce.easeOut',
      onComplete: () => {
        this.scene.tweens.add({
          targets: text,
          scale: 1.0,
          duration: 100,
          ease: 'Sine.easeOut',
          onComplete: () => {
            // After 400ms hold, float up and fade out
            this.scene.time.delayedCall(400, () => {
              this.scene.tweens.add({
                targets: text,
                y: text.y - 60,
                alpha: 0,
                duration: 600,
                ease: 'Sine.easeIn',
                onComplete: () => text.destroy(),
              });
            });
          },
        });
      },
    });
  }

  // ── PART-06: Ambient particle effects ──────────────────────────────────

  /** Start slow drifting ambient particles for an active (READY/ACTIVATING) totem. */
  _startAmbientParticles(totem) {
    if (totem._ambientEmitter?.scene) return; // Already has one
    if (!this.scene.particles) return;

    // Phase 40: Time dilation totems use purple/blue ambient tint
    const ambientTint = totem._isTimeDilation
      ? [TIME_DILATION.DOME_COLOR, 0x8866ff, 0xaaaaff]
      : [TOTEM.READY_COLOR, 0x88ffdd, 0xffffff];

    // Slow upward-drifting particles — visible from a distance, low particle count
    const emitter = this.scene.particles.continuous(totem.x, totem.y, {
      texture: 'particle_soft',
      lifespan: 2000,
      speed: { min: 8, max: 25 },
      scale: { start: 0.2, end: 0.05 },
      alpha: { start: 0.5, end: 0 },
      tint: ambientTint,
      frequency: 200,  // 1 particle per 200ms — very low count, high visibility
      quantity: 1,
      angle: { min: 250, max: 290 },  // Mostly upward drift
    });

    if (emitter) {
      emitter.setDepth(11); // Visible but below gameplay objects
      totem._ambientEmitter = emitter;
    }
  }

  /** Stop and destroy ambient particles for a totem. */
  _stopAmbientParticles(totem) {
    if (totem._ambientEmitter?.scene) {
      totem._ambientEmitter.destroy();
      this.scene.particles?._untrack(totem._ambientEmitter);
    }
    totem._ambientEmitter = null;
  }

  // ── Visuals ─────────────────────────────────────────────────────────────

  /** Clear and redraw all totem visuals each frame. */
  _drawVisuals(time) {
    this.gfx.clear();
    this.progressGfx.clear();

    for (let i = 0; i < this.totems.length; i++) {
      const totem = this.totems[i];
      this._drawTotem(totem, time);
    }
  }

  /**
   * Render a single totem based on its current state.
   * Phase 28-02: Sprite replaces concentric Graphics circles.
   * Graphics still used for: radius circle (READY/ACTIVATING) and progress bar (ACTIVATING).
   */
  _drawTotem(totem, time) {
    const { x, y, state, pulsePhase } = totem;

    // ── Update sprite texture/animation based on state ──
    if (totem._sprite?.scene) {
      const hasAnimReady = this.scene.anims.exists('anim_totem_ready');
      const hasAnimActivating = this.scene.anims.exists('anim_totem_activating');

      if (state === TotemState.DORMANT) {
        // Stop any playing animation and switch to static dormant texture
        if (totem._sprite.anims?.isPlaying) totem._sprite.stop();
        totem._sprite.setTexture('totem_sprite_dormant');
        totem._sprite.setAlpha(0.5);
        // Remove glow FX — dormant totems have no activation indicator
        if (totem._glowFX) {
          totem._sprite.preFX?.remove(totem._glowFX);
          totem._glowFX = null;
        }
        return;
      }

      if (state === TotemState.GRANTING) {
        // Brief flash: activating texture/anim, white tint, scale burst
        if (hasAnimActivating && totem._sprite.anims?.currentAnim?.key !== 'anim_totem_activating') {
          totem._sprite.play('anim_totem_activating');
        } else if (!hasAnimActivating) {
          totem._sprite.setTexture('totem_sprite_activating');
        }
        totem._sprite.setTint(0xffffff);
        totem._sprite.setScale(TOTEM.SPRITE_SCALE * 1.3);
        // No radius circle during brief GRANTING flash
        return;
      }

      // READY or ACTIVATING — switch animation/texture only if not already playing
      if (state === TotemState.ACTIVATING) {
        if (hasAnimActivating) {
          if (totem._sprite.anims?.currentAnim?.key !== 'anim_totem_activating') {
            totem._sprite.play('anim_totem_activating');
          }
        } else {
          totem._sprite.setTexture('totem_sprite_activating');
        }
      } else {
        // READY state
        if (hasAnimReady) {
          if (totem._sprite.anims?.currentAnim?.key !== 'anim_totem_ready') {
            totem._sprite.play('anim_totem_ready');
          }
        } else {
          totem._sprite.setTexture('totem_sprite_ready');
        }
      }

      // Phase 40: Time dilation totems get purple/blue tint for visual distinction
      if (totem._isTimeDilation) {
        totem._sprite.setTint(TIME_DILATION.DOME_COLOR);
      } else {
        totem._sprite.clearTint();
      }
      totem._sprite.setScale(TOTEM.SPRITE_SCALE);
    }

    // ── Glow effect replaces the old Graphics strokeCircle radius ring ──
    // preFX glow on the totem sprite communicates "approach me" more naturally
    // than a thin geometric circle. Pulsing outerStrength conveys activation range.
    const pulse = 0.5 + 0.5 * Math.sin(time * 0.003 + pulsePhase);

    if (totem._sprite?.scene && totem._sprite.preFX) {
      if (state === TotemState.ACTIVATING) {
        // Bright pulsing glow during activation — orange/gold to match activating color
        if (!totem._glowFX) {
          totem._glowFX = totem._sprite.preFX.addGlow(0xffaa00, 4, 0, false, 0.1, 24);
        }
        totem._glowFX.color = 0xffaa00;
        totem._glowFX.outerStrength = 3 + pulse * 5; // pulse between 3-8
      } else {
        // READY state: subtle teal glow pulsing gently
        if (!totem._glowFX) {
          totem._glowFX = totem._sprite.preFX.addGlow(0x00ffcc, 4, 0, false, 0.1, 24);
        }
        totem._glowFX.color = totem._isTimeDilation ? TIME_DILATION.DOME_COLOR : 0x00ffcc;
        totem._glowFX.outerStrength = 2 + pulse * 2; // gentle pulse between 2-4
      }
    }

    // ── Progress bar during ACTIVATING state ──
    if (state === TotemState.ACTIVATING) {
      const barX = x - TOTEM.PROGRESS_BAR_WIDTH / 2;
      const barY = y + TOTEM.PROGRESS_BAR_OFFSET_Y;
      const progress = totem.activationProgress / TOTEM.ACTIVATION_TIME_MS;

      // Background
      this.progressGfx.fillStyle(0x000000, 0.5);
      this.progressGfx.fillRect(barX, barY, TOTEM.PROGRESS_BAR_WIDTH, TOTEM.PROGRESS_BAR_HEIGHT);

      // Border outline — subtle white frame for readability
      this.progressGfx.lineStyle(1, 0xffffff, 0.3);
      this.progressGfx.strokeRect(barX, barY, TOTEM.PROGRESS_BAR_WIDTH, TOTEM.PROGRESS_BAR_HEIGHT);

      // Fill color: red-orange during decay to signal "losing progress", else activating color
      const barColor = totem._decaying ? TOTEM.DECAY_COLOR : TOTEM.ACTIVATING_COLOR;
      this.progressGfx.fillStyle(barColor, 0.9);
      this.progressGfx.fillRect(barX, barY,
        TOTEM.PROGRESS_BAR_WIDTH * Math.min(progress, 1), TOTEM.PROGRESS_BAR_HEIGHT);
    }
  }

  // ── Cleanup ─────────────────────────────────────────────────────────────

  destroy() {
    // Clean up sprites, tweens, glow FX, and ambient particle emitters for all totems
    for (const totem of this.totems) {
      this._stopIdleAnimation(totem);
      // Remove glow FX before destroying sprite
      if (totem._glowFX && totem._sprite?.preFX) {
        totem._sprite.preFX.remove(totem._glowFX);
        totem._glowFX = null;
      }
      if (totem._sprite?.scene) {
        totem._sprite.destroy();
      }
      totem._sprite = null;
      this._stopAmbientParticles(totem);
    }

    if (this.gfx) {
      this.gfx.destroy();
      this.gfx = null;
    }
    if (this.progressGfx) {
      this.progressGfx.destroy();
      this.progressGfx = null;
    }
    this.totems = [];
    this.activeTotemIndex = -1;
  }
}
