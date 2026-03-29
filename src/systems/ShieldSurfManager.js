/**
 * ShieldSurfManager.js — Shield surfing / ramming build system (Phase 34).
 *
 * Turns the ship's shield into an offensive weapon with a 5-level upgrade path:
 *   L1: Passive shield block (visual arc only)
 *   L2: Contact damage to enemies within shield arc
 *   L3: Increased size (1.5x) + knockback on contact
 *   L4: Ram-through at speed (implemented in Plan 02)
 *   L5: Ram shockwave AoE (implemented in Plan 02)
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
import { killEnemy } from '../utils/CombatUtils.js';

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

    // ── Ram state (used by Plan 02, initialized here for completeness) ──
    this.ramActive = false;
    this.ramChainCount = 0;
    this.ramCooldownRemaining = 0;

    // Clean up on scene shutdown
    scene.events.on('shutdown', () => this.destroy());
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
   * Used by Plan 02 for ram detection zone.
   * @returns {number} radius in pixels
   */
  getShieldRadius() {
    if (this.level === 0) return 0;
    return SHIELD_SURF.BASE_RADIUS * (this.level >= 3 ? SHIELD_SURF.L3_RADIUS_MULT : 1.0);
  }

  /**
   * Check if ram mode is available (L4+ and cooldown expired).
   * Used by Plan 02.
   * @returns {boolean}
   */
  isRamReady() {
    return this.level >= 4 && this.ramCooldownRemaining <= 0;
  }

  // ── Per-frame update ────────────────────────────────────────────────────────

  /**
   * @param {number} time — Phaser scene time (ms)
   * @param {number} delta — ms since last frame
   */
  update(time, delta) {
    // Shield not acquired — skip everything
    if (this.level === 0) return;

    // Tick ram cooldown (for Plan 02)
    if (this.ramCooldownRemaining > 0) {
      this.ramCooldownRemaining = Math.max(0, this.ramCooldownRemaining - delta);
    }

    // Draw the shield arc visual
    this._drawShieldArc(time);

    // L2+: check for enemy contact within shield arc
    if (this.level >= 2) {
      this._checkContactDamage(time, delta);
    }

    // Periodic cleanup of stale cooldown entries
    if (time - this._lastCleanupTime > SHIELD_SURF.STALE_CLEANUP_INTERVAL) {
      this._cleanupCooldowns(time);
      this._lastCleanupTime = time;
    }
  }

  // ── Shield arc rendering ──────────────────────────────────────────────────

  /**
   * Draw a semi-transparent shield arc in front of the player using Graphics API.
   * Color and size scale with level; alpha pulses gently for a living feel.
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

    // Color from level (0-indexed array)
    const color = SHIELD_SURF.GLOW_COLORS[this.level - 1] || 0x44ccff;

    // Effective radius — L3+ gets 50% size increase
    const radius = this.getShieldRadius();

    // Pulsing alpha for a gentle breathing effect
    const baseAlpha = 0.3 + 0.1 * Math.sin(time * 0.003);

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
    if (this.level >= 4) {
      const innerRadius = radius * 0.6;
      this._gfx.lineStyle(1.5, 0xffffff, baseAlpha * 0.6);
      this._gfx.beginPath();
      this._gfx.arc(px, py, innerRadius, startAngle, endAngle, false);
      this._gfx.strokePath();
    }
  }

  // ── Contact damage logic (L2+) ────────────────────────────────────────────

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
      const hp = enemy.getData('hp') ?? 10;
      const newHp = hp - contactDmg;
      enemy.setData('hp', newHp);

      // Flash white on contact hit (80ms, same pattern as GameSceneCollisions)
      enemy.setTintFill(0xffffff);
      scene.time.delayedCall(80, () => { if (enemy.active) enemy.clearTint(); });

      // ── L3+ knockback: impulse away from player ──
      if (this.level >= 3 && enemy.body) {
        const pushAngle = Math.atan2(dy, dx);
        enemy.body.velocity.x += Math.cos(pushAngle) * SHIELD_SURF.KNOCKBACK_FORCE;
        enemy.body.velocity.y += Math.sin(pushAngle) * SHIELD_SURF.KNOCKBACK_FORCE;
      }

      // ── Check if enemy dies from contact ──
      if (newHp <= 0) {
        killEnemy(scene, enemy);

        DebugLogger.instance?.log('GAME', 'SHIELD_CONTACT_KILL', {
          enemyType: enemy.getData('enemyType') || 'unknown',
          damage: Math.round(contactDmg),
          level: this.level,
        });
      }
    }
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
  }
}
