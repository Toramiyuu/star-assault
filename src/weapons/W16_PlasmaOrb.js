/**
 * W16 PlasmaOrb — Survivor.io Soccer Ball / Bouncing ball
 *
 * Spawns a large bouncing projectile that reflects off all 4 screen edges
 * using manual velocity reflection (NOT Phaser physics restitution).
 * The orb has 3 pierce and survives multiple enemy hits.
 *
 * Levels:
 *   L1: 3500ms, 1 orb
 *   L2: 3000ms, 1 orb
 *   L3: 2500ms, 1 orb
 *   L4: 2000ms, 2 orbs
 *   L5: 1500ms, 2 orbs
 *
 * Bounce: per RESEARCH.md anti-patterns, velocity is reflected manually
 * each frame — no Phaser physics restitution which causes tunneling.
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { GAME } from '../config/constants.js';

const INTERVALS    = [3500, 3000, 2500, 2000, 1500];
const ORB_LIFETIME = 4000; // ms before auto-destroy
const ORB_SPEED    = 400;
const WALL_MARGIN  = 20;

export class W16_PlasmaOrb extends WeaponSubsystem {
  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 3500;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const count = this.level >= 4 ? 2 : 1;

    for (let n = 0; n < count; n++) {
      // Random outward direction
      const angle = Math.random() * Math.PI * 2;
      const vx = Math.cos(angle) * ORB_SPEED;
      const vy = Math.sin(angle) * ORB_SPEED;

      const orb = this.spawnBullet(player.x, player.y, vx, vy, {
        textureKey: 'weapon_icon_W16',
        noRotation: true,
        scale: 0.22,
        pierce: 3,
        angularVelocity: 180,
      });

      if (!orb) continue;

      // Bounce via repeating timer — check wall collisions every ~16ms
      const bounceTimer = this.scene.time.addEvent({
        delay: 16,
        loop: true,
        callback: () => {
          if (!orb.active) {
            bounceTimer.remove(false);
            return;
          }
          const body = orb.body;
          if (!body) return;

          if (orb.x < WALL_MARGIN || orb.x > GAME.WIDTH - WALL_MARGIN) {
            body.setVelocityX(-body.velocity.x);
            // Clamp position to prevent sticking at wall
            orb.x = Phaser.Math.Clamp(orb.x, WALL_MARGIN + 1, GAME.WIDTH - WALL_MARGIN - 1);
          }
          if (orb.y < WALL_MARGIN || orb.y > GAME.HEIGHT - WALL_MARGIN) {
            body.setVelocityY(-body.velocity.y);
            orb.y = Phaser.Math.Clamp(orb.y, WALL_MARGIN + 1, GAME.HEIGHT - WALL_MARGIN - 1);
          }
        },
      });

      // Override the default out-of-bounds destroy so it doesn't vanish at edges
      orb.update = function () {
        // Intentionally empty — bounce timer handles boundary checks
      };

      // Auto-destroy after lifetime
      this.scene.time.delayedCall(ORB_LIFETIME, () => {
        bounceTimer.remove(false);
        if (orb?.active) {
          orb.setActive(false).setVisible(false);
          if (orb.body) orb.body.enable = false;
        }
      });
    }
  }
}
