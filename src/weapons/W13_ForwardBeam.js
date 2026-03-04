/**
 * W13 ForwardBeam — VS Vento Sacro / Continuous narrow beam
 *
 * A sustained beam that fires continuously in scene.facingAngle direction.
 * Overrides update() instead of using the standard fire() timer pattern.
 *
 * Damage is applied to the nearest enemy in a 60px-wide corridor every 200ms.
 * Visual beam is drawn via the scene's shared aoeGraphics each frame.
 *
 * Levels:
 *   L1: 8 dmg/tick, 200ms tick, narrow beam
 *   L2: 12 dmg/tick
 *   L3: 16 dmg/tick
 *   L4: 22 dmg/tick
 *   L5: 30 dmg/tick, wide beam
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { killEnemy, flashEnemy } from '../utils/CombatUtils.js';

const TICK_DAMAGE  = [8, 12, 16, 22, 30];
const BEAM_RANGE   = 600;
const TICK_RATE    = 200; // ms between damage ticks

export class W13_ForwardBeam extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._damageAccum = 0;
  }

  getBaseInterval() {
    return TICK_RATE; // convenience — authoritative logic is in update()
  }

  /**
   * Override update() — beam is continuous, not a one-shot fire().
   */
  update(time, delta) {
    if (!this.active) return;
    this._drawBeam();
    this._damageAccum += delta;
    if (this._damageAccum >= TICK_RATE) {
      this._damageAccum -= TICK_RATE;
      this._applyBeamDamage();
    }
  }

  /** Draw beam into the shared aoeGraphics each frame. */
  _drawBeam() {
    const player = this.scene.player;
    if (!player?.active) return;

    const angle  = this.scene.facingAngle ?? -Math.PI / 2;
    const cos    = Math.cos(angle);
    const sin    = Math.sin(angle);
    const ex     = player.x + cos * BEAM_RANGE;
    const ey     = player.y + sin * BEAM_RANGE;
    const g      = this.manager.aoeGraphics;
    const pulse  = 0.5 + 0.3 * Math.sin(this.scene.time.now * 0.012);
    const halfW  = this.level >= 5 ? 12 : 6;

    // Outer glow
    g.lineStyle(halfW * 4, 0xffcc00, pulse * 0.2);
    g.lineBetween(player.x, player.y, ex, ey);
    // Inner beam
    g.lineStyle(halfW, 0xffee44, pulse * 0.8);
    g.lineBetween(player.x, player.y, ex, ey);
    // Core
    g.lineStyle(2, 0xffffff, pulse * 0.6);
    g.lineBetween(player.x, player.y, ex, ey);
  }

  /** Deal damage to first enemy in the beam corridor. */
  _applyBeamDamage() {
    const player = this.scene.player;
    if (!player?.active) return;

    const angle  = this.scene.facingAngle ?? -Math.PI / 2;
    const cos    = Math.cos(angle);
    const sin    = Math.sin(angle);

    // Corridor half-width for hit detection
    const halfW  = 60;
    const dmg    = TICK_DAMAGE[this.level - 1] ?? 8;

    // Scan enemies in the corridor
    const enemies = this.scene.enemies.getChildren();
    for (const e of enemies) {
      if (!e.active) continue;
      const dx   = e.x - player.x;
      const dy   = e.y - player.y;
      const dot  = dx * cos + dy * sin;
      if (dot < 0) continue; // behind player
      const perp = Math.abs(-dx * sin + dy * cos);
      if (perp > halfW) continue;

      // Hit!
      flashEnemy(this.scene, e, 0xffee44, 40);
      let hp = (e.getData('hp') || 0) - dmg;
      e.setData('hp', hp);
      if (hp <= 0) {
        killEnemy(this.scene, e);
      }
      break; // beam hits first enemy in path only
    }
  }

  fire() {
    // Intentionally empty — logic is in update()
  }
}
