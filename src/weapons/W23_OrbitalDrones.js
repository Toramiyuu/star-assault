/**
 * W23 OrbitalDrones — Survivor.io Type-A/B Drone style
 *
 * Drones orbit the player and fire homing shots at the nearest enemy.
 * Uses the same angle+trig orbit pattern as OrbitalCannon.js.
 *
 * Levels:
 *   L1: 2 drones, orbitSpeed 1.5 rad/s, fire 2000ms, 35 dmg
 *   L2: 2 drones, orbitSpeed 2.0 rad/s, fire 1400ms, 55 dmg
 *   L3: 3 drones, orbitSpeed 2.5 rad/s, fire 1000ms, 75 dmg
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const ORBIT_SPEEDS   = [1.5, 2.0, 2.5]; // rad/s
const FIRE_INTERVALS = [2000, 1400, 1000]; // ms
const DRONE_DAMAGES  = [35, 55, 75];
const DRONE_COUNTS   = [2, 2, 3]; // L3 gets 3 drones
const ORBIT_RADIUS   = 100;
const BULLET_SPEED   = 650;

export class W23_OrbitalDrones extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._drones     = [];
    this._orbitAngle = 0;
    this._lastFire   = []; // per-drone fire timestamps
  }

  getBaseInterval() {
    return 99999; // update() drives behavior
  }

  onCreate() {
    this._buildDrones();
  }

  onLevelChanged(level) {
    // Rebuild drones when level changes (L3 adds a 3rd drone)
    this._buildDrones();
  }

  _buildDrones() {
    this._destroyDrones();
    const droneCount = DRONE_COUNTS[this.level - 1] ?? 2;
    for (let i = 0; i < droneCount; i++) {
      // Draw drone as a small glowing triangle (no PNG background issues)
      const gfx = this.scene.add.graphics().setDepth(20);
      const size = 10;
      gfx.fillStyle(0x00ccff, 1.0);
      gfx.fillTriangle(0, -size, -size * 0.7, size * 0.6, size * 0.7, size * 0.6);
      gfx.lineStyle(1.5, 0xaaeeff, 0.7);
      gfx.strokeTriangle(0, -size, -size * 0.7, size * 0.6, size * 0.7, size * 0.6);
      // Soft glow ring
      gfx.lineStyle(6, 0x00ccff, 0.18);
      gfx.strokeCircle(0, 0, size * 1.1);
      this._drones.push(gfx);
    }
    this._lastFire = new Array(droneCount).fill(0);
  }

  update(time, delta) {
    if (!this.active) return;

    const player = this.scene.player;
    if (!player?.active) {
      this._hideDrones();
      return;
    }

    const dt           = delta / 1000;
    const orbitSpeed   = ORBIT_SPEEDS[this.level - 1] ?? 1.5;
    const fireInterval = FIRE_INTERVALS[this.level - 1] ?? 2000;
    const droneCount   = this._drones.length;

    this._orbitAngle += orbitSpeed * dt;

    for (let i = 0; i < this._drones.length; i++) {
      const drone = this._drones[i];
      if (!drone?.scene) continue;

      const angleI = this._orbitAngle + (i / droneCount) * Math.PI * 2;
      const dx = Math.cos(angleI) * ORBIT_RADIUS;
      const dy = Math.sin(angleI) * ORBIT_RADIUS;

      drone.setPosition(player.x + dx, player.y + dy);
      drone.setRotation(angleI + Math.PI / 2); // point outward from orbit center
      drone.setVisible(true);

      // Per-drone fire timer
      if (time - this._lastFire[i] >= fireInterval) {
        this._lastFire[i] = time;
        this._fireDrone(drone);
      }
    }
  }

  _fireDrone(drone) {
    const target = this.getClosestEnemy();
    if (!target?.active) return;

    const dx   = target.x - drone.x;
    const dy   = target.y - drone.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 1) return;

    const vx = (dx / dist) * BULLET_SPEED;
    const vy = (dy / dist) * BULLET_SPEED;
    const dmg = DRONE_DAMAGES[this.level - 1] ?? 35;

    this.spawnBullet(drone.x, drone.y, vx, vy, {
      textureKey: 'cp_prop_missile_1',
      scale: 0.12,
      damage: dmg,
    });

    // Small fire flash at drone position
    const flash = this.scene.add.graphics().setDepth(22);
    flash.fillStyle(0x00ccff, 0.7);
    flash.fillCircle(drone.x, drone.y, 10);
    this.scene.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 120,
      onComplete: () => { if (flash && flash.scene) flash.destroy(); },
    });
  }

  _hideDrones() {
    for (const drone of this._drones) {
      if (drone?.scene) drone.setVisible(false);
    }
  }

  _destroyDrones() {
    for (const drone of this._drones) {
      if (drone?.scene) drone.destroy();
    }
    this._drones = [];
  }

  onDestroy() {
    this._destroyDrones();
  }
}
