/**
 * W12 LaserCross — Survivor.io Laser Launcher (X-shaped cross beam)
 *
 * Fires 4 piercing bullets in an X-cross pattern (0°, 90°, 180°, 270°
 * relative to scene.facingAngle). Visual laser lines are drawn via aoeGraphics
 * and fade after 300ms. Actual damage is delivered by the high-speed
 * pierce:99 bullets.
 *
 * Levels:
 *   L1: 2500ms, 1.5× damage
 *   L2: 2200ms, 1.8× damage
 *   L3: 1900ms, 2.0× damage
 *   L4: 1500ms, 2.3× damage
 *   L5: 1100ms, 2.8× damage
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const INTERVALS    = [2500, 2200, 1900, 1500, 1100];
const DMG_FACTORS  = [1.5, 1.8, 2.0, 2.3, 2.8];
const BEAM_LENGTH  = 700;

export class W12_LaserCross extends WeaponSubsystem {
  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 2500;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const base   = this.scene.facingAngle ?? -Math.PI / 2;
    const dmg    = (this.scene.playerDamage || 10) * (DMG_FACTORS[this.level - 1] ?? 1.5);
    const speed  = 900;

    // 4 directions: base, base+90°, base+180°, base+270°
    // Use tinted default bullet (no textureKey) — avoids grey PNG background on icon
    for (let i = 0; i < 4; i++) {
      const a  = base + (Math.PI / 2) * i;
      const vx = Math.cos(a) * speed;
      const vy = Math.sin(a) * speed;
      this.spawnBullet(player.x, player.y, vx, vy, {
        tint: 0x00ffaa,
        scale: 0.10,
        pierce: 99,
        damage: dmg,
      });
    }

    // Draw visual laser cross — fade after 300ms
    const g = this.scene.add.graphics().setDepth(14);
    for (let i = 0; i < 4; i++) {
      const a  = base + (Math.PI / 2) * i;
      const ex = player.x + Math.cos(a) * BEAM_LENGTH;
      const ey = player.y + Math.sin(a) * BEAM_LENGTH;
      g.lineStyle(4, 0x00ff88, 0.7);
      g.lineBetween(player.x, player.y, ex, ey);
      g.lineStyle(10, 0x00ff88, 0.2);
      g.lineBetween(player.x, player.y, ex, ey);
    }
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: 300,
      ease: 'Quad.easeOut',
      onComplete: () => g.destroy(),
    });
  }
}
