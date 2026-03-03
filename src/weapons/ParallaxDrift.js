/**
 * ParallaxDrift.js - C02 Control Weapon
 *
 * Every 5 seconds, displaces ALL enemies 300px perpendicular to the player's
 * current movement direction. Ghostly afterimages spawn at the pre-displacement
 * positions; shooting or player-bullet hitting a ghost kills the real enemy.
 *
 * Level 1: 300px displacement; ghosts last 4s
 * Level 2: 400px displacement; ghosts last 6s; bullets through ghost gain +20% dmg for 1s
 * Level 3: PARALLAX COLLAPSE — when ghosts expire, snap-back deals 1 dmg per 10px
 *          displaced (30 dmg at 300px, 40 at 400px) with 80px splash
 *
 * Ghost→enemy mapping stored in a Map. Clicking or bullet-overlapping a ghost
 * triggers killEnemy() on the real enemy.
 */

import { ControlWeaponBase } from './ControlWeaponBase.js';
import { killEnemy } from '../utils/CombatUtils.js';

const DRIFT_INTERVAL = 5000;        // ms between displacement pulses
const DISPLACE_L1 = 300;            // L1 displacement (px)
const DISPLACE_L2 = 400;            // L2 displacement (px)
const GHOST_DURATION_L1 = 4000;    // ms ghost lasts at L1
const GHOST_DURATION_L2 = 6000;    // ms ghost lasts at L2
const GHOST_ALPHA = 0.4;
const TWEEN_DURATION = 300;         // ms for enemy glide to new position
const SNAP_DMG_PER_10PX = 1;        // L3: damage per 10px displaced
const SNAP_SPLASH_RADIUS = 80;      // L3: AoE radius on snap-back
const GHOST_INTERACT_RADIUS = 40;   // px for bullet-ghost proximity check

export class ParallaxDrift extends ControlWeaponBase {
  constructor(scene) {
    super(scene);
    this._timer = 0;
    this._ghosts = [];              // array of { ghost, realEnemy, displacement, expireTime }
    this._ghostMap = new Map();     // ghost object -> real enemy
    this._lastMoveDir = { x: 0, y: -1 }; // default: up
    this._lastPlayerX = 0;
    this._lastPlayerY = 0;
  }

  onActivate() {
    this._timer = DRIFT_INTERVAL; // fire immediately after first interval
    const player = this.scene.player;
    if (player) {
      this._lastPlayerX = player.x;
      this._lastPlayerY = player.y;
    }
  }

  onDeactivate() {
    this._clearGhosts();
  }

  onUpdate(delta) {
    const player = this.scene.player;
    if (!player?.active) return;

    // Track movement direction
    const dx = player.x - this._lastPlayerX;
    const dy = player.y - this._lastPlayerY;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > 2) {
      this._lastMoveDir = { x: dx / len, y: dy / len };
    }
    this._lastPlayerX = player.x;
    this._lastPlayerY = player.y;

    // Countdown to next drift pulse
    this._timer -= delta;
    if (this._timer <= 0) {
      this._timer = DRIFT_INTERVAL;
      this._driftPulse();
    }

    // Update ghost lifetimes + bullet proximity checks
    const now = this.scene.time.now;
    const expired = [];
    for (let i = this._ghosts.length - 1; i >= 0; i--) {
      const g = this._ghosts[i];
      if (now >= g.expireTime) {
        expired.push(g);
        this._ghosts.splice(i, 1);
      }
    }

    // Handle expired ghosts (L3 snap-back damage)
    for (const g of expired) {
      this._expireGhost(g);
    }

    // Bullet-ghost interaction check each frame
    this._checkBulletGhostOverlap();
  }

  // ---- Private helpers ----

  _driftPulse() {
    const displacement = this.level >= 2 ? DISPLACE_L2 : DISPLACE_L1;
    const ghostDuration = this.level >= 2 ? GHOST_DURATION_L2 : GHOST_DURATION_L1;
    const now = this.scene.time.now;

    // Perpendicular to movement direction (90 degrees rotated)
    // Alternate direction each pulse to avoid all enemies piling to one side
    const perpSign = (Math.floor(now / DRIFT_INTERVAL) % 2 === 0) ? 1 : -1;
    const px = -this._lastMoveDir.y * perpSign;
    const py = this._lastMoveDir.x * perpSign;

    const enemies = this.scene.enemies?.getChildren() ?? [];
    for (const enemy of enemies) {
      if (!enemy.active) continue;
      if (enemy.getData('tidalLocked')) continue; // skip tethered enemies

      const startX = enemy.x;
      const startY = enemy.y;
      const endX = startX + px * displacement;
      const endY = startY + py * displacement;

      // Spawn ghost at pre-displacement position
      const ghost = this._spawnGhost(enemy, startX, startY);
      if (ghost) {
        this._ghosts.push({
          ghost,
          realEnemy: enemy,
          displacement,
          startX,
          startY,
          expireTime: now + ghostDuration,
        });
        this._ghostMap.set(ghost, enemy);
      }

      // Tween enemy to new position
      this.scene.tweens.add({
        targets: enemy,
        x: endX, y: endY,
        duration: TWEEN_DURATION,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (enemy.body) {
            enemy.body.reset(endX, endY);
          }
        },
      });
    }

    // Flash screen edge briefly to signal drift
    const cam = this.scene.cameras.main;
    cam.flash(150, 0, 220, 220, false);
  }

  _spawnGhost(enemy, x, y) {
    const textureKey = enemy.texture?.key;
    if (!textureKey) return null;

    let ghost;
    try {
      ghost = this.scene.add.image(x, y, textureKey)
        .setAlpha(GHOST_ALPHA)
        .setDepth(12)
        .setScale(enemy.scaleX ?? 1, enemy.scaleY ?? 1)
        .setTint(0xaaccff); // blue-ish ghost tint
    } catch (e) {
      return null;
    }

    // Pulse the ghost opacity
    this.scene.tweens.add({
      targets: ghost,
      alpha: { from: GHOST_ALPHA, to: GHOST_ALPHA * 0.5 },
      duration: 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Make ghost interactive (tap to kill)
    ghost.setInteractive({ useHandCursor: true });
    ghost.on('pointerdown', () => {
      this._killThroughGhost(ghost);
    });

    return ghost;
  }

  _killThroughGhost(ghost) {
    const realEnemy = this._ghostMap.get(ghost);
    if (!realEnemy?.active) {
      this._destroyGhost(ghost);
      return;
    }
    killEnemy(this.scene, realEnemy);
    this._destroyGhost(ghost);
  }

  _destroyGhost(ghost) {
    if (!ghost) return;
    this._ghostMap.delete(ghost);
    const idx = this._ghosts.findIndex(g => g.ghost === ghost);
    if (idx !== -1) this._ghosts.splice(idx, 1);
    this.scene.tweens.killTweensOf(ghost);
    ghost.destroy();
  }

  _expireGhost(g) {
    // L3: snap-back damage
    if (this.level >= 3 && g.realEnemy?.active) {
      const snapDmg = (g.displacement / 10) * SNAP_DMG_PER_10PX;

      // Damage real enemy
      let hp = (g.realEnemy.getData('hp') ?? 0) - snapDmg;
      g.realEnemy.setData('hp', hp);
      if (hp <= 0) {
        if (g.ghost && !g.ghost.destroyed) this._ghostMap.delete(g.ghost);
        killEnemy(this.scene, g.realEnemy);
      }

      // Splash nearby enemies at snap-back position
      const enemies = this.scene.enemies?.getChildren() ?? [];
      for (const e of enemies) {
        if (!e.active || e === g.realEnemy) continue;
        const dx = e.x - g.startX;
        const dy = e.y - g.startY;
        if (Math.sqrt(dx * dx + dy * dy) < SNAP_SPLASH_RADIUS) {
          let ehp = (e.getData('hp') ?? 0) - snapDmg;
          e.setData('hp', ehp);
          if (ehp <= 0) killEnemy(this.scene, e);
        }
      }
    }

    // Destroy ghost graphic
    if (g.ghost) {
      this._ghostMap.delete(g.ghost);
      this.scene.tweens.killTweensOf(g.ghost);
      this.scene.tweens.add({
        targets: g.ghost,
        alpha: 0,
        duration: 400,
        onComplete: () => {
          if (g.ghost) g.ghost.destroy();
        },
      });
    }
  }

  _checkBulletGhostOverlap() {
    if (!this._ghosts.length) return;

    const bullets = [
      ...(this.scene.playerBullets?.getChildren() ?? []),
      ...(this.scene.weaponManager?.weaponBullets?.getChildren() ?? []),
    ].filter(b => b.active);

    for (const g of [...this._ghosts]) {
      if (!g.ghost || !g.realEnemy?.active) continue;
      const gx = g.ghost.x;
      const gy = g.ghost.y;

      for (const bullet of bullets) {
        const dx = bullet.x - gx;
        const dy = bullet.y - gy;
        if (Math.sqrt(dx * dx + dy * dy) < GHOST_INTERACT_RADIUS) {
          // L2: boost bullet damage briefly
          if (this.level >= 2) {
            const curDmg = bullet.getData('damage') ?? 10;
            bullet.setData('damage', curDmg * 1.2);
            bullet.setData('_parallaxBoosted', true);
          }
          this._killThroughGhost(g.ghost);
          break;
        }
      }
    }
  }

  _clearGhosts() {
    for (const g of this._ghosts) {
      if (g.ghost) {
        this.scene.tweens.killTweensOf(g.ghost);
        g.ghost.destroy();
      }
    }
    this._ghosts = [];
    this._ghostMap.clear();
  }
}
