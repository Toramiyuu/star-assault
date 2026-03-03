/**
 * EchoChamber.js - C03 Control Weapon (Active Button)
 *
 * Active weapon: pressing the action button places a pulsing cyan circular zone
 * (radius 100px) at the player's current position. Any damage dealt to an enemy
 * inside the zone echoes at 110% of original damage. Echo cascades up to 4 times.
 *
 * Level 1: Zone radius 100px; zone lasts 12s; echo at 110%
 * Level 2: Zone radius 140px; zone lasts 16s; echo at 115%
 * Level 3: FEEDBACK LOOP — 6+ echoes within 3s triggers 200 dmg AoE centered on
 *          zone; zone radius doubles for 5s
 *
 * Synergy with K05 (Ripcord):
 *   Ripcord detonation inside echo zone triggers 2 echo cascades at 150% detonation
 *   damage. Zone gets zone.setData('echoBoostActive', true) during detonation.
 *
 * Max 1 zone at a time (L1/L2). Placing new zone removes old one.
 *
 * Implementation:
 *   - Zone rendered as scene.add.graphics (fill + border, pulse tween)
 *   - Damage echo via scene events 'weaponHit' — checks if enemy is inside zone,
 *     schedules echo hit after 100ms delay
 *   - echoCount tracked on zone for cascade and L3 Feedback Loop check
 */

import { ControlWeaponBase } from './ControlWeaponBase.js';
import { killEnemy } from '../utils/CombatUtils.js';

const ZONE_RADIUS_L1 = 100;
const ZONE_RADIUS_L2 = 140;
const ZONE_DURATION_L1 = 12000;   // ms
const ZONE_DURATION_L2 = 16000;   // ms
const ECHO_MULT_L1 = 1.10;        // 110%
const ECHO_MULT_L2 = 1.15;        // 115%
const MAX_CASCADE = 4;            // max echo chain depth
const ECHO_DELAY = 100;           // ms between echo hits
const FEEDBACK_LOOP_COUNT = 6;    // echoes within window to trigger L3
const FEEDBACK_LOOP_WINDOW = 3000;// ms window for L3 trigger
const FEEDBACK_DMG = 200;         // L3 AoE damage
const FEEDBACK_DURATION = 5000;   // ms zone radius doubles after feedback

export class EchoChamber extends ControlWeaponBase {
  constructor(scene) {
    super(scene);
    this._zoneGraphics = null;
    this._zoneX = 0;
    this._zoneY = 0;
    this._zoneActive = false;
    this._zoneRadius = ZONE_RADIUS_L1;
    this._zoneExpireTime = 0;
    this._echoMult = ECHO_MULT_L1;
    this._pulseTween = null;

    // L3 Feedback Loop tracking
    this._recentEchoTimes = [];   // timestamps of recent echoes
    this._feedbackCooldown = 0;   // ms until next feedback can trigger

    // Event listener handle
    this._weaponHitListener = null;
  }

  onActivate() {
    // Listen for weaponHit events to apply echo
    this._weaponHitListener = (data) => this._onWeaponHit(data);
    this.scene.events.on('weaponHit', this._weaponHitListener);
  }

  onDeactivate() {
    if (this._weaponHitListener) {
      this.scene.events.off('weaponHit', this._weaponHitListener);
      this._weaponHitListener = null;
    }
    this._clearZone();
  }

  onLevelUp(n) {
    this._zoneRadius = n >= 2 ? ZONE_RADIUS_L2 : ZONE_RADIUS_L1;
    this._echoMult = n >= 2 ? ECHO_MULT_L2 : ECHO_MULT_L1;
  }

  /**
   * Called when the player presses the active button.
   * Places (or replaces) the echo zone at player position.
   */
  triggerActive() {
    const player = this.scene.player;
    if (!player?.active) return;

    // Remove old zone
    this._clearZone();

    // Place new zone
    this._zoneX = player.x;
    this._zoneY = player.y;
    this._zoneActive = true;
    this._zoneExpireTime = this.scene.time.now + (this.level >= 2 ? ZONE_DURATION_L2 : ZONE_DURATION_L1);
    this._recentEchoTimes = [];
    this._feedbackCooldown = 0;

    this._drawZone();
  }

  onUpdate(delta) {
    if (!this._zoneActive) return;

    const now = this.scene.time.now;

    // Zone expiry
    if (now >= this._zoneExpireTime) {
      this._clearZone();
      return;
    }

    // Feedback cooldown countdown
    if (this._feedbackCooldown > 0) {
      this._feedbackCooldown -= delta;
    }

    // Pulse tween handles animation — just keep zone visible
  }

  // ---- Private helpers ----

  _drawZone() {
    this._zoneGraphics = this.scene.add.graphics().setDepth(14);

    const drawZoneCircle = (alpha) => {
      if (!this._zoneGraphics) return;
      this._zoneGraphics.clear();
      // Fill
      this._zoneGraphics.fillStyle(0x00ffff, alpha);
      this._zoneGraphics.fillCircle(this._zoneX, this._zoneY, this._zoneRadius);
      // Border
      this._zoneGraphics.lineStyle(2, 0x00ffff, Math.min(alpha * 2.5, 1.0));
      this._zoneGraphics.strokeCircle(this._zoneX, this._zoneY, this._zoneRadius);
    };

    // Initial draw
    drawZoneCircle(0.2);

    // Pulse tween using alpha proxy object
    const proxy = { alpha: 0.2 };
    this._pulseTween = this.scene.tweens.add({
      targets: proxy,
      alpha: { from: 0.15, to: 0.35 },
      duration: 1000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        if (this._zoneGraphics) drawZoneCircle(proxy.alpha);
      },
    });
  }

  _clearZone() {
    this._zoneActive = false;
    if (this._pulseTween) {
      this._pulseTween.stop();
      this._pulseTween = null;
    }
    if (this._zoneGraphics) {
      this._zoneGraphics.destroy();
      this._zoneGraphics = null;
    }
  }

  _isInsideZone(x, y) {
    if (!this._zoneActive) return false;
    const dx = x - this._zoneX;
    const dy = y - this._zoneY;
    return Math.sqrt(dx * dx + dy * dy) < this._zoneRadius;
  }

  /**
   * Called when any weapon deals damage ('weaponHit' event).
   * data: { enemy, damage, source, cascadeDepth }
   */
  _onWeaponHit(data) {
    if (!this._zoneActive) return;
    if (!data?.enemy?.active) return;
    if (!this._isInsideZone(data.enemy.x, data.enemy.y)) return;

    const depth = data.cascadeDepth ?? 0;
    if (depth >= MAX_CASCADE) return;

    // Check if echo boost active (K05 Ripcord synergy)
    const echoMult = this._zoneGraphics?.getData?.('echoBoostActive')
      ? 1.5
      : this._echoMult;

    const echoDmg = Math.round(data.damage * echoMult);

    // Schedule echo hit after 100ms
    this.scene.time.delayedCall(ECHO_DELAY * (depth + 1), () => {
      if (!data.enemy?.active) return;

      let hp = (data.enemy.getData('hp') ?? 0) - echoDmg;
      data.enemy.setData('hp', hp);

      // Visual flash on echo
      if (data.enemy.active) {
        data.enemy.setTintFill(0x00ffff);
        this.scene.time.delayedCall(60, () => {
          if (data.enemy.active) data.enemy.clearTint();
        });
      }

      if (hp <= 0) {
        killEnemy(this.scene, data.enemy);
        return;
      }

      // Track echo for L3
      if (this.level >= 3) {
        const now = this.scene.time.now;
        this._recentEchoTimes.push(now);
        // Prune old timestamps outside window
        this._recentEchoTimes = this._recentEchoTimes.filter(t => now - t < FEEDBACK_LOOP_WINDOW);

        if (this._recentEchoTimes.length >= FEEDBACK_LOOP_COUNT && this._feedbackCooldown <= 0) {
          this._triggerFeedbackLoop();
        }
      }

      // Emit echo event for next cascade iteration
      this.scene.events.emit('weaponHit', {
        enemy: data.enemy,
        damage: echoDmg,
        source: 'echoChamber',
        cascadeDepth: depth + 1,
      });
    });
  }

  _triggerFeedbackLoop() {
    this._feedbackCooldown = FEEDBACK_LOOP_WINDOW;
    this._recentEchoTimes = [];

    const cx = this._zoneX;
    const cy = this._zoneY;

    // 200 dmg AoE centered on zone
    const enemies = this.scene.enemies?.getChildren() ?? [];
    for (const e of enemies) {
      if (!e.active) continue;
      const dx = e.x - cx;
      const dy = e.y - cy;
      if (Math.sqrt(dx * dx + dy * dy) < this._zoneRadius * 2) {
        const hp = (e.getData('hp') ?? 0) - FEEDBACK_DMG;
        e.setData('hp', hp);
        if (hp <= 0) {
          killEnemy(this.scene, e);
        }
      }
    }

    // Double zone radius for 5s
    const origRadius = this._zoneRadius;
    this._zoneRadius = origRadius * 2;

    // Visual pulse: bright flash
    this.scene.cameras.main.flash(200, 0, 255, 255, false);

    this.scene.time.delayedCall(FEEDBACK_DURATION, () => {
      if (this._zoneActive) {
        this._zoneRadius = origRadius;
      }
    });
  }
}
