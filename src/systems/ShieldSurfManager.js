/**
 * ShieldSurfManager.js — Shield surfing / ramming build system (Phase 34).
 *
 * Turns the ship's shield into an offensive weapon with a 5-level upgrade path:
 *   L1: Passive shield block (visual arc only)
 *   L2: Contact damage to enemies within shield arc
 *   L3: Increased size (1.5x) + knockback on contact
 *   L4: Ram-through at speed (chain-kills up to 20 enemies, 3x speed-scaled dmg)
 *   L5: Ram shockwave AoE (rex shockwave + 50% splash on each kill)
 *
 * Ram mode activates when the player moves above 80% of max speed with L4+.
 * Each kill chains (no collision stop) until the 20-enemy cap, after which a
 * 3-second cooldown prevents further activation.
 *
 * Slingshot synergy (SHIELD-04): exiting a gravitational slingshot at 2x speed
 * auto-triggers ram mode via triggerRamFromSlingshot().
 *
 * The shield arc is drawn via Phaser Graphics API, centered on the player
 * and oriented toward scene.facingAngle. Contact damage uses distance +
 * arc angle checks (no physics bodies) for performance.
 *
 * NOT a WeaponSubsystem — standalone manager like GravityWellManager.
 * Integrates with STAT_SHIELD passive for HP shielding, but surf/ram is
 * its own independent system.
 *
 * Phase 34 — System 5 from phase-c-prompt.md.
 */

import { SHIELD_SURF } from '../config/constants.js';
import { DebugLogger } from './DebugLogger.js';
import { registerPlayerAttack, resolvePlayerDamage } from './CombatResolver.js';
import { CameraFXManager } from './CameraFXManager.js';
import { LightningRenderer } from './LightningRenderer.js';

export class ShieldSurfManager {
  /**
   * @param {Phaser.Scene} scene — the GameScene instance
   */
  constructor(scene) {
    this.scene = scene;

    /** Current shield surf level (0 = not acquired, 1-5 = active) */
    this.level = 0;

    // Graphics object for shield arc rendering (world-space, above player)
    this._gfx = scene.add.graphics();
    this._gfx.setDepth(SHIELD_SURF.DEPTH);
    this._gfx.setScrollFactor(1); // world-space

    /**
     * Contact cooldown map — tracks last hit time per enemy reference
     * to prevent rapid-fire damage ticks on the same enemy.
     * @type {Map<Phaser.GameObjects.Sprite, number>}
     */
    this._contactCooldowns = new Map();

    /** Timer for periodic cleanup of stale cooldown entries */
    this._lastCleanupTime = 0;

    // ── Ram state (L4+ mechanics) ────────────────────────────────────────
    /** Whether ram mode is currently active */
    this.ramActive = false;
    /** Number of enemies hit this charge (0-20) */
    this.ramChainCount = 0;
    /** Remaining cooldown in ms (0 = ready) */
    this.ramCooldownRemaining = 0;
    /** Player speed magnitude when ram was activated (for damage scaling) */
    this._ramStartSpeed = 0;
    /** Accumulated damage during this ram chain (for logging) */
    this._ramTotalDamage = 0;
    /** Previous frame player position — for frame-to-frame speed calc */
    this._prevPlayerX = 0;
    this._prevPlayerY = 0;
    /** Computed per-frame speed in px/s */
    this._frameSpeed = 0;
    /** How long the player has been below deactivation threshold (ms) */
    this._ramSlowTimer = 0;
    /** Throttle timer for ram trail particle emission (ms) */
    this._lastRamTrailTime = 0;
    /** Shockwave cascade guard — one shockwave wave per frame max */
    this._shockwaveThisFrame = false;

  }

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Set the shield surf level (1-5). Called by upgrade system.
   * @param {number} level — new level (1-5)
   */
  setLevel(level) {
    const clamped = Math.max(0, Math.min(SHIELD_SURF.LEVELS, level));
    const prevLevel = this.level;
    this.level = clamped;

    // Build abilities list for logging
    const abilities = [];
    if (clamped >= 1) abilities.push('block');
    if (clamped >= 2) abilities.push('contactDamage');
    if (clamped >= 3) abilities.push('knockback', 'sizeUp');
    if (clamped >= 4) abilities.push('ramThrough');
    if (clamped >= 5) abilities.push('shockwave');

    DebugLogger.instance?.log('GAME', 'SHIELD_SURF_UPGRADE', {
      level: clamped,
      prevLevel,
      abilities,
    });
  }

  /**
   * Returns the current effective shield arc radius.
   * @returns {number} radius in pixels
   */
  getShieldRadius() {
    if (this.level === 0) return 0;
    return SHIELD_SURF.BASE_RADIUS * (this.level >= 3 ? SHIELD_SURF.L3_RADIUS_MULT : 1.0);
  }

  /**
   * Check if ram mode is available (L4+ and cooldown expired and not active).
   * Called by GravityWellManager for slingshot synergy.
   * @returns {boolean}
   */
  isRamReady() {
    return this.level >= 4 && this.ramCooldownRemaining <= 0 && !this.ramActive;
  }

  /**
   * Force-activate ram mode from a slingshot exit (SHIELD-04 synergy).
   * Slingshot exit speed is above threshold by definition (2x base), so we
   * skip the normal speed check.
   *
   * @param {number} exitSpeed — magnitude of slingshot exit velocity
   */
  triggerRamFromSlingshot(exitSpeed) {
    if (this.level < 4 || this.ramCooldownRemaining > 0) return;

    this.ramActive = true;
    this.ramChainCount = 0;
    this._ramStartSpeed = exitSpeed;
    this._ramTotalDamage = 0;
    this._ramSlowTimer = 0;

    // SFX: shield charge on slingshot-triggered ram
    if (this.scene.sound?.get('shield_charge')) {
      this.scene.sound.play('shield_charge', { volume: 0.4 });
    }

    DebugLogger.instance?.log('GAME', 'SLINGSHOT_RAM_COMBO', {
      slingshotExitSpeed: Math.round(exitSpeed),
      shieldLevel: this.level,
    });
  }

  // ── Per-frame update ────────────────────────────────────────────────────────

  /**
   * @param {number} time — Phaser scene time (ms)
   * @param {number} delta — ms since last frame
   */
  update(time, delta) {
    // Shield not acquired — skip everything
    if (this.level === 0) return;

    // Reset per-frame shockwave guard
    this._shockwaveThisFrame = false;

    // Tick ram cooldown
    if (this.ramCooldownRemaining > 0) {
      this.ramCooldownRemaining = Math.max(0, this.ramCooldownRemaining - delta);
    }

    // Calculate per-frame speed (px/s) for ram activation check
    this._updateFrameSpeed(delta);

    // L4+: ram activation / deactivation logic
    if (this.level >= 4) {
      this._updateRamState(time, delta);
    }

    // Draw the shield arc visual — skip Graphics rendering when the
    // GPU shader bubble is handling visuals (set by GameScene)
    if (!this.scene._shieldBubbleShader) {
      this._drawShieldArc(time);
    } else {
      this._gfx.clear(); // clear stale Graphics from previous frame
    }

    // L2+: check for enemy contact within shield arc (non-ram path)
    // During ram, collision is handled by _checkRamCollisions instead
    if (this.level >= 2 && !this.ramActive) {
      this._checkContactDamage(time, delta);
    }

    // Ram active: check for enemies in path and chain through them
    if (this.ramActive) {
      this._checkRamCollisions(time);

      // Emit ram trail particles (throttled to every 30ms)
      if (time - this._lastRamTrailTime >= 30) {
        this._lastRamTrailTime = time;
        const player = this.scene.player;
        if (player?.active) {
          this.scene.particles?.emitRamTrail(
            player.x, player.y, this.scene.facingAngle ?? -Math.PI / 2
          );
        }
      }
    }

    // Periodic cleanup of stale cooldown entries
    if (time - this._lastCleanupTime > SHIELD_SURF.STALE_CLEANUP_INTERVAL) {
      this._cleanupCooldowns(time);
      this._lastCleanupTime = time;
    }
  }

  // ── Frame speed calculation ─────────────────────────────────────────────────

  /**
   * Compute player speed from frame-to-frame position delta.
   * More accurate than velocity magnitude for detecting actual movement
   * (accounts for collisions, world bounds, etc.).
   *
   * @param {number} delta — ms since last frame
   */
  _updateFrameSpeed(delta) {
    const player = this.scene.player;
    if (!player?.active) {
      this._frameSpeed = 0;
      return;
    }

    const dx = player.x - this._prevPlayerX;
    const dy = player.y - this._prevPlayerY;
    const dtSec = delta / 1000;

    // Avoid division by zero on first frame
    this._frameSpeed = dtSec > 0 ? Math.sqrt(dx * dx + dy * dy) / dtSec : 0;

    this._prevPlayerX = player.x;
    this._prevPlayerY = player.y;
  }

  // ── Ram state machine ──────────────────────────────────────────────────────

  /**
   * Check ram activation / deactivation conditions each frame.
   * Activation: moving above 80% max speed, L4+, cooldown expired, not active.
   * Deactivation: speed drops below 50% of threshold for >200ms.
   *
   * @param {number} time — Phaser scene time (ms)
   * @param {number} delta — ms since last frame
   */
  _updateRamState(time, delta) {
    const playerMaxSpeed = this.scene.playerSpeed || 300;
    const activationThreshold = playerMaxSpeed * SHIELD_SURF.RAM_SPEED_THRESHOLD;

    if (!this.ramActive) {
      // ── Activation check ──
      if (this._frameSpeed > activationThreshold &&
          this.ramCooldownRemaining <= 0) {
        this.ramActive = true;
        this.ramChainCount = 0;
        this._ramStartSpeed = this._frameSpeed;
        this._ramTotalDamage = 0;
        this._ramSlowTimer = 0;

        // SFX: shield charge on ram mode activation
        if (this.scene.sound?.get('shield_charge')) {
          this.scene.sound.play('shield_charge', { volume: 0.4 });
        }

        DebugLogger.instance?.log('GAME', 'RAM_ACTIVATED', {
          speed: Math.round(this._frameSpeed),
          level: this.level,
        });
      }
    } else {
      // ── Deactivation check: speed below 50% of threshold for >200ms ──
      const deactivationThreshold = activationThreshold * 0.5;
      if (this._frameSpeed < deactivationThreshold) {
        this._ramSlowTimer += delta;
        if (this._ramSlowTimer > 200) {
          this._endRam('speed_drop');
        }
      } else {
        this._ramSlowTimer = 0;
      }
    }
  }

  /**
   * End the current ram chain — deactivate ram and log results.
   * @param {string} reason — 'chain_max' | 'speed_drop'
   */
  _endRam(reason) {
    const wasChainMax = reason === 'chain_max';

    DebugLogger.instance?.log('GAME', 'RAM_CHAIN_COMPLETE', {
      enemiesHit: this.ramChainCount,
      totalDamage: Math.round(this._ramTotalDamage),
      speed: Math.round(this._frameSpeed),
      reason,
      cooldownMs: wasChainMax ? SHIELD_SURF.RAM_COOLDOWN : 0,
    });

    this.ramActive = false;
    this._ramSlowTimer = 0;

    // Only apply cooldown when chain max is reached
    if (wasChainMax) {
      this.ramCooldownRemaining = SHIELD_SURF.RAM_COOLDOWN;

      // Show floating text once on cooldown start
      const player = this.scene.player;
      if (player?.active) {
        this.scene.showFloatingText?.(
          player.x, player.y - 80, 'SHIELD RECHARGING', '#6666aa'
        );
      }
    }
  }

  // ── Ram collision detection ────────────────────────────────────────────────

  /**
   * While ram is active, iterate all enemies and apply ram damage to those
   * within the shield arc radius in the forward direction.
   *
   * Uses the same distance + arc angle check as contact damage but with
   * higher damage scaling and no per-enemy cooldown (chain through).
   *
   * @param {number} time — Phaser scene time (ms)
   */
  _checkRamCollisions(time) {
    const scene = this.scene;
    const player = scene.player;
    if (!player?.active || scene.isGameOver) return;

    const enemies = scene.enemies?.getChildren();
    if (!enemies) return;

    const px = player.x;
    const py = player.y;
    const facing = scene.facingAngle ?? -Math.PI / 2;
    const radius = this.getShieldRadius();
    const halfArc = SHIELD_SURF.SHIELD_ARC_ANGLE / 2;

    for (let i = enemies.length - 1; i >= 0; i--) {
      // Stop if chain maxed
      if (this.ramChainCount >= SHIELD_SURF.RAM_CHAIN_MAX) {
        this._endRam('chain_max');
        return;
      }

      const enemy = enemies[i];
      if (!enemy?.active) continue;
      if (enemy.getData('isBoss')) continue;

      // Distance check
      const dx = enemy.x - px;
      const dy = enemy.y - py;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > radius || dist < 1) continue;

      // Arc angle check — enemy must be within the forward-facing shield arc
      const angleToEnemy = Math.atan2(dy, dx);
      let angleDiff = angleToEnemy - facing;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      if (Math.abs(angleDiff) > halfArc) continue;

      // Apply ram damage to this enemy
      this._applyRamDamage(enemy);
    }
  }

  /**
   * Apply ram damage to a single enemy. Shared by both the per-frame
   * collision scan and the onEnemyHitPlayer override (handleRamCollision).
   *
   * Damage = baseDamage * RAM_DAMAGE_MULT * speedScaling
   * speedScaling = clamp(frameSpeed / playerMaxSpeed, 1.0, 2.5)
   *
   * @param {Phaser.GameObjects.Sprite} enemy — the enemy to damage
   */
  _applyRamDamage(enemy) {
    const scene = this.scene;
    if (!enemy?.active) return;

    const playerMaxSpeed = scene.playerSpeed || 300;
    const baseDamage = scene.playerStats?.get?.('playerDamage') ||
                       scene.playerDamage || 10;

    // Speed scaling: faster = more damage, capped at 2.5x
    const speedScaling = Math.min(
      Math.max(this._frameSpeed / playerMaxSpeed, 1.0),
      2.5
    );
    const ramDamage = Math.round(baseDamage * SHIELD_SURF.RAM_DAMAGE_MULT * speedScaling);

    // Apply damage
    const attackId = registerPlayerAttack(scene, 'PLAYER_SHIELD_RAM');
    const result = resolvePlayerDamage(scene, enemy, {
      weaponId: 'PLAYER_SHIELD_RAM', source: 'player-ram', attackId,
      finalDamage: ramDamage, critEligible: false, allowLifeSteal: false,
    });

    // Track chain
    this.ramChainCount++;
    this._ramTotalDamage += result.appliedDamage;

    // SFX: shield ram hit
    if (scene.sound?.get('shield_ram_hit')) {
      scene.sound.play('shield_ram_hit', { volume: 0.3 });
    }

    // White flash on hit (80ms)
    enemy.setTintFill(0xffffff);
    scene.time.delayedCall(80, () => { if (enemy.active) enemy.clearTint(); });

    // Camera shake per ram hit
    scene.cameraFX?.shake(80, 0.008);

    // Knockback in movement direction (strong push)
    if (enemy.body) {
      const facing = scene.facingAngle ?? -Math.PI / 2;
      enemy.body.velocity.x += Math.cos(facing) * SHIELD_SURF.KNOCKBACK_FORCE * 1.5;
      enemy.body.velocity.y += Math.sin(facing) * SHIELD_SURF.KNOCKBACK_FORCE * 1.5;
    }

    // Ram impact particles
    scene.particles?.emitRamImpact?.(enemy.x, enemy.y);

    if (result.killed) {
      // Enemy dies — use full kill pipeline (debris, XP, score)

      // L5 shockwave on kill
      if (this.level >= 5 && !this._shockwaveThisFrame) {
        this._triggerL5Shockwave(enemy.x, enemy.y, ramDamage);
        this._shockwaveThisFrame = true; // prevent infinite cascade this frame
      }
    }

    // Floating damage number
    if (scene.floatingText) {
      scene.floatingText.spawn(enemy.x, enemy.y, result.appliedDamage, 'normal');
    }
  }

  /**
   * Called from onEnemyHitPlayer when ram is active — the physics-overlap
   * collision path. Uses the same damage/chain logic as the update() scan.
   *
   * @param {Phaser.GameObjects.Sprite} enemy — the enemy that hit the player
   */
  handleRamCollision(enemy) {
    if (!this.ramActive) return;
    if (this.ramChainCount >= SHIELD_SURF.RAM_CHAIN_MAX) {
      this._endRam('chain_max');
      return;
    }
    if (enemy.getData('isBoss')) return;
    this._applyRamDamage(enemy);
  }

  // ── L5 shockwave AoE ──────────────────────────────────────────────────────

  /**
   * Trigger an AoE shockwave at the death position of a ram-killed enemy (L5).
   * Uses CameraFXManager.triggerShockwave() for the visual effect and deals
   * 50% of ram damage to nearby enemies within L5_SHOCKWAVE_RADIUS.
   *
   * Cascade capped by _shockwaveThisFrame flag to prevent infinite loops.
   *
   * @param {number} x — death position X
   * @param {number} y — death position Y
   * @param {number} ramDamage — the ram damage that killed the triggering enemy
   */
  _triggerL5Shockwave(x, y, ramDamage) {
    const scene = this.scene;

    // Visual shockwave via rex pipeline
    scene.cameraFX?.triggerShockwave(x, y);

    // AoE damage: 50% of ram damage to enemies in radius
    const aoeDamage = Math.round(ramDamage * 0.5);
    const radius = SHIELD_SURF.L5_SHOCKWAVE_RADIUS;
    const enemies = scene.enemies?.getChildren();
    if (!enemies) return;

    let aoeCount = 0;
    const attackId = registerPlayerAttack(scene, 'PLAYER_SHIELD_SHOCKWAVE');
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (!e?.active) continue;
      if (e.getData('isBoss')) continue;

      const dx = e.x - x;
      const dy = e.y - y;
      if (dx * dx + dy * dy > radius * radius) continue;

      // Deal AoE damage
      const result = resolvePlayerDamage(scene, e, {
        weaponId: 'PLAYER_SHIELD_SHOCKWAVE', source: 'player-ram-shockwave',
        attackId, finalDamage: aoeDamage, critEligible: false, allowLifeSteal: false,
      });
      aoeCount++;

      // Flash orange for shockwave hit
      e.setTintFill(0xff8800);
      scene.time.delayedCall(100, () => { if (e.active) e.clearTint(); });

      if (result.killed) {
        // No recursive shockwave — cascade capped by _shockwaveThisFrame
      }
    }

    if (aoeCount > 0) {
      DebugLogger.instance?.log('GAME', 'RAM_SHOCKWAVE', {
        x: Math.round(x),
        y: Math.round(y),
        enemiesHit: aoeCount,
        aoeDamage,
      });
    }
  }

  // ── Shield arc rendering ──────────────────────────────────────────────────

  /**
   * Draw a semi-transparent shield arc in front of the player using Graphics API.
   * Color and size scale with level; alpha pulses gently for a living feel.
   * Ram mode: bright white-orange with energy funnel lines.
   * Cooldown: dimmed and greyed out.
   *
   * @param {number} time — Phaser scene time (ms)
   */
  _drawShieldArc(time) {
    this._gfx.clear();

    const player = this.scene.player;
    if (!player?.active) return;

    const px = player.x;
    const py = player.y;
    const facing = this.scene.facingAngle ?? -Math.PI / 2;

    // ── Determine arc color, alpha, and pulse rate based on state ──
    let color, baseAlpha, pulseRate;

    if (this.ramActive) {
      // Ram active: bright white-orange, faster pulse
      color = 0xffcc44;
      baseAlpha = 0.6 + 0.2 * Math.sin(time * 0.008);
      pulseRate = 0.008;
    } else if (this.ramCooldownRemaining > 0) {
      // Cooldown: dimmed grey, slow flicker
      color = 0x666688;
      baseAlpha = 0.15 + 0.05 * Math.sin(time * 0.004);
      pulseRate = 0.004;
    } else {
      // Normal: level-based color, gentle pulse
      color = SHIELD_SURF.GLOW_COLORS[this.level - 1] || 0x44ccff;
      baseAlpha = 0.3 + 0.1 * Math.sin(time * 0.003);
      pulseRate = 0.003;
    }

    const radius = this.getShieldRadius();
    const halfArc = SHIELD_SURF.SHIELD_ARC_ANGLE / 2;
    const startAngle = facing - halfArc;
    const endAngle = facing + halfArc;

    // ── Outer filled arc (semi-transparent) ──
    this._gfx.fillStyle(color, baseAlpha * 0.5);
    this._gfx.beginPath();
    this._gfx.moveTo(px, py);
    this._gfx.arc(px, py, radius, startAngle, endAngle, false);
    this._gfx.closePath();
    this._gfx.fillPath();

    // ── Arc stroke (brighter edge) ──
    this._gfx.lineStyle(2, color, baseAlpha);
    this._gfx.beginPath();
    this._gfx.arc(px, py, radius, startAngle, endAngle, false);
    this._gfx.strokePath();

    // ── L4+: brighter inner glow line for ram-ready visual ──
    if (this.level >= 4 && !this.ramActive) {
      const innerRadius = radius * 0.6;
      this._gfx.lineStyle(1.5, 0xffffff, baseAlpha * 0.6);
      this._gfx.beginPath();
      this._gfx.arc(px, py, innerRadius, startAngle, endAngle, false);
      this._gfx.strokePath();
    }

    // ── Ram active: V-shaped energy funnel lines converging toward center ──
    if (this.ramActive) {
      const funnelAlpha = 0.4 + 0.3 * Math.sin(time * 0.01);
      this._gfx.lineStyle(1.5, 0xffffff, funnelAlpha);

      // 4 converging lines from arc edges toward a point in front of the ship
      const tipDist = radius * 1.2; // convergence point ahead of arc
      const tipX = px + Math.cos(facing) * tipDist;
      const tipY = py + Math.sin(facing) * tipDist;

      for (let li = 0; li < 4; li++) {
        // Spread lines along the arc edge
        const t = (li / 3) - 0.5; // -0.5 to 0.5
        const lineAngle = facing + t * SHIELD_SURF.SHIELD_ARC_ANGLE * 0.8;
        const fromX = px + Math.cos(lineAngle) * radius;
        const fromY = py + Math.sin(lineAngle) * radius;

        this._gfx.beginPath();
        this._gfx.moveTo(fromX, fromY);
        this._gfx.lineTo(tipX, tipY);
        this._gfx.strokePath();
      }
    }
  }

  // ── Contact damage logic (L2+, non-ram path) ─────────────────────────────

  /**
   * Check all active enemies for proximity within the shield arc.
   * Deals contact damage and applies knockback (L3+) to enemies inside.
   *
   * Uses simple distance + arc angle check instead of physics bodies
   * for performance (avoids creating additional physics bodies per enemy).
   *
   * @param {number} time — Phaser scene time (ms)
   * @param {number} _delta — ms since last frame (unused)
   */
  _checkContactDamage(time, _delta) {
    const scene = this.scene;
    const player = scene.player;
    if (!player?.active || scene.isGameOver) return;

    const px = player.x;
    const py = player.y;
    const facing = scene.facingAngle ?? -Math.PI / 2;
    const radius = this.getShieldRadius();
    const halfArc = SHIELD_SURF.SHIELD_ARC_ANGLE / 2;

    // Contact damage = base weapon damage * multiplier
    const baseDamage = scene.playerStats?.get?.('playerDamage') ||
                       scene.playerDamage || 10;
    const contactDmg = baseDamage * SHIELD_SURF.CONTACT_DAMAGE_MULT;

    const enemies = scene.enemies?.getChildren();
    if (!enemies) return;

    for (let i = enemies.length - 1; i >= 0; i--) {
      const enemy = enemies[i];
      if (!enemy?.active) continue;

      // Skip bosses — they have their own damage pipeline
      if (enemy.getData('isBoss')) continue;

      // Distance check
      const dx = enemy.x - px;
      const dy = enemy.y - py;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > radius || dist < 1) continue;

      // Arc angle check — is the enemy within the forward-facing arc?
      const angleToEnemy = Math.atan2(dy, dx);
      let angleDiff = angleToEnemy - facing;
      // Normalize to [-PI, PI]
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      if (Math.abs(angleDiff) > halfArc) continue;

      // Contact cooldown check — prevent rapid ticks on same enemy
      const lastHit = this._contactCooldowns.get(enemy) || 0;
      if (time - lastHit < SHIELD_SURF.CONTACT_COOLDOWN) continue;
      this._contactCooldowns.set(enemy, time);

      // ── Deal contact damage ──
      const attackId = registerPlayerAttack(scene, 'PLAYER_SHIELD_CONTACT');
      const result = resolvePlayerDamage(scene, enemy, {
        weaponId: 'PLAYER_SHIELD_CONTACT', source: 'player-shield-contact',
        attackId, finalDamage: contactDmg, critEligible: false, allowLifeSteal: false,
      });

      // Flash white on contact hit (80ms, same pattern as GameSceneCollisions)
      enemy.setTintFill(0xffffff);
      scene.time.delayedCall(80, () => { if (enemy.active) enemy.clearTint(); });

      // Lightning crackle at shield impact point (3-4 small bolts)
      this._emitShieldLightning(enemy.x, enemy.y, px, py);

      // ── L3+ knockback: impulse away from player ──
      if (this.level >= 3 && enemy.body) {
        const pushAngle = Math.atan2(dy, dx);
        enemy.body.velocity.x += Math.cos(pushAngle) * SHIELD_SURF.KNOCKBACK_FORCE;
        enemy.body.velocity.y += Math.sin(pushAngle) * SHIELD_SURF.KNOCKBACK_FORCE;
      }

      // ── Check if enemy dies from contact ──
      if (result.killed) {

        DebugLogger.instance?.log('GAME', 'SHIELD_CONTACT_KILL', {
          enemyType: enemy.getData('enemyType') || 'unknown',
          damage: Math.round(contactDmg),
          level: this.level,
        });
      }
    }
  }

  // ── Shield impact lightning ────────────────────────────────────────────────

  /**
   * Spawn 3-4 small lightning bolts at a shield impact point.
   * Short lifespan (150ms), white-cyan colour.
   *
   * @param {number} impactX — enemy X position
   * @param {number} impactY — enemy Y position
   * @param {number} playerX — player X position
   * @param {number} playerY — player Y position
   */
  _emitShieldLightning(impactX, impactY, playerX, playerY) {
    const scene = this.scene;
    const gfx = scene.add.graphics().setDepth(15).setScrollFactor(1);

    const boltCount = 3 + Math.floor(Math.random() * 2);
    const boltLen = 25 + Math.random() * 15;

    for (let i = 0; i < boltCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const ex = impactX + Math.cos(angle) * boltLen;
      const ey = impactY + Math.sin(angle) * boltLen;
      LightningRenderer.renderBolt(gfx, impactX, impactY, ex, ey, {
        color: 0x88ccff,
        alpha: 0.8,
        thickness: 1.5,
        subdivisions: 3,
        displacement: 0.5,
        branchProb: 0.1,
      });
    }

    // Quick fade and destroy
    scene.tweens.add({
      targets: gfx,
      alpha: 0,
      duration: 150,
      ease: 'Quad.easeOut',
      onComplete: () => { if (gfx?.scene) gfx.destroy(); },
    });
  }

  // ── Cooldown map cleanup ──────────────────────────────────────────────────

  /**
   * Remove stale entries from the contact cooldown map.
   * Entries for inactive/destroyed enemies or entries older than 2x cooldown
   * are purged to prevent memory leaks during long runs.
   *
   * @param {number} time — current Phaser time (ms)
   */
  _cleanupCooldowns(time) {
    const expiry = SHIELD_SURF.CONTACT_COOLDOWN * 2;
    for (const [enemy, lastHit] of this._contactCooldowns) {
      if (!enemy?.active || time - lastHit > expiry) {
        this._contactCooldowns.delete(enemy);
      }
    }
  }

  // ── Cleanup ────────────────────────────────────────────────────────────────

  /**
   * Destroy all graphics objects and clear state.
   */
  destroy() {
    if (this._gfx) {
      this._gfx.destroy();
      this._gfx = null;
    }
    this._contactCooldowns.clear();
    this.ramActive = false;
    this.ramChainCount = 0;
    this.ramCooldownRemaining = 0;
  }
}
