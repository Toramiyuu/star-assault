/**
 * W18 RicochetRound — VS Runetracer / Infinite-pierce wall-bouncing bullet
 *
 * Fires a bullet in a random direction with near-infinite pierce (pierce:999).
 * The bullet bounces off all 4 screen edges using manual velocity reflection
 * (same pattern as W16_PlasmaOrb — no Phaser restitution).
 *
 * Levels:
 *   L1: 1800ms, 3000ms lifetime, 1 bullet
 *   L2: 1600ms, 3200ms lifetime, 1 bullet
 *   L3: 1300ms, 3500ms lifetime, 1 bullet
 *   L4: 1000ms, 3800ms lifetime, 1 bullet
 *   L5: 750ms,  4200ms lifetime, 2 bullets (opposite directions)
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';
import { GAME } from '../config/constants.js';

const INTERVALS  = [1800, 1600, 1300, 1000, 750];
const LIFETIMES  = [3000, 3200, 3500, 3800, 4200];
const BULLET_SPEED = 550;
const WALL_MARGIN  = 20;

export class W18_RicochetRound extends WeaponSubsystem {
  getBaseInterval() {
    return INTERVALS[this.level - 1] ?? 1800;
  }

  fire() {
    const player = this.scene.player;
    if (!player?.active) return;

    const lifetime = LIFETIMES[this.level - 1] ?? 3000;
    const count    = this.level >= 5 ? 2 : 1;
    const baseAngle = Math.random() * Math.PI * 2;

    for (let n = 0; n < count; n++) {
      const angle = baseAngle + (n * Math.PI); // opposite direction for 2nd bullet
      this._fireRound(player, angle, lifetime);
    }
  }

  _fireRound(player, angle, lifetime) {
    const vx = Math.cos(angle) * BULLET_SPEED;
    const vy = Math.sin(angle) * BULLET_SPEED;

    const bullet = this.spawnBullet(player.x, player.y, vx, vy, {
      textureKey: 'weapon_icon_W18',
      noRotation: true,
      scale: 0.12,
      pierce: 999,
      angularVelocity: 360,
    });

    if (!bullet) return;

    // Bounce timer — velocity reflection on wall hit
    const bounceTimer = this.scene.time.addEvent({
      delay: 16,
      loop: true,
      callback: () => {
        if (!bullet.active) {
          bounceTimer.remove(false);
          return;
        }
        const body = bullet.body;
        if (!body) return;

        let bounced = false;
        if (bullet.x < WALL_MARGIN || bullet.x > GAME.WIDTH - WALL_MARGIN) {
          body.setVelocityX(-body.velocity.x);
          bullet.x = Phaser.Math.Clamp(bullet.x, WALL_MARGIN + 1, GAME.WIDTH - WALL_MARGIN - 1);
          bounced = true;
        }
        if (bullet.y < WALL_MARGIN || bullet.y > GAME.HEIGHT - WALL_MARGIN) {
          body.setVelocityY(-body.velocity.y);
          bullet.y = Phaser.Math.Clamp(bullet.y, WALL_MARGIN + 1, GAME.HEIGHT - WALL_MARGIN - 1);
          bounced = true;
        }
        if (bounced) {
          // Update rotation to match new velocity
          bullet.setRotation(Math.atan2(body.velocity.y, body.velocity.x) + Math.PI / 2);
          // Reset pierce count on bounce so it can hit the same enemies again
          bullet.setData('pierceCount', 0);
        }
      },
    });

    // Override out-of-bounds destroy
    bullet.update = function () {
      // Intentionally empty — bounce timer manages wall checks
    };

    // Auto-destroy after lifetime
    this.scene.time.delayedCall(lifetime, () => {
      bounceTimer.remove(false);
      if (bullet?.active) {
        bullet.setActive(false).setVisible(false);
        if (bullet.body) bullet.body.enable = false;
      }
    });
  }
}
