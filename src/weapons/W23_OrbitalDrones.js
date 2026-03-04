/**
 * W23 OrbitalDrones — Survivor.io Type-A/B Drone style
 *
 * 2 drones orbit the player and fire homing shots at the nearest enemy.
 * Uses the same angle+trig orbit pattern as OrbitalCannon.js.
 *
 * Levels:
 *   L1: 2 drones, orbitSpeed 1.5 rad/s, fire 2000ms
 *   L2: 2 drones, orbitSpeed 1.7 rad/s, fire 1800ms
 *   L3: 2 drones, orbitSpeed 2.0 rad/s, fire 1500ms
 *   L4: 2 drones, orbitSpeed 2.2 rad/s, fire 1200ms
 *   L5: 2 drones, orbitSpeed 2.5 rad/s, fire 900ms
 */

import { WeaponSubsystem } from './WeaponSubsystem.js';

const ORBIT_SPEEDS  = [1.5, 1.7, 2.0, 2.2, 2.5]; // rad/s
const FIRE_INTERVALS = [2000, 1800, 1500, 1200, 900]; // ms
const ORBIT_RADIUS  = 100;
const DRONE_COUNT   = 2;
const BULLET_SPEED  = 650;

export class W23_OrbitalDrones extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this._drones     = [];
    this._orbitAngle = 0;
    this._lastFire   = [0, 0]; // per-drone fire timestamps
  }

  getBaseInterval() {
    return 99999; // update() drives behavior
  }

  onCreate() {
    this._buildDrones();
  }

  onLevelChanged(level) {
    // No rebuild needed — orbit speed updates via update()
  }

  _buildDrones() {
    this._destroyDrones();
    for (let i = 0; i < DRONE_COUNT; i++) {
      const drone = this.scene.add.circle(0, 0, 12, 0x00ccff).setDepth(20);
      // Inner bright core
      const core = this.scene.add.circle(0, 0, 5, 0xffffff, 0.9).setDepth(21);
      drone._core = core;
      this._drones.push(drone);
    }
    this._lastFire = new Array(DRONE_COUNT).fill(0);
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

    this._orbitAngle += orbitSpeed * dt;

    for (let i = 0; i < this._drones.length; i++) {
      const drone = this._drones[i];
      if (!drone?.scene) continue;

      const angleI = this._orbitAngle + (i / DRONE_COUNT) * Math.PI * 2;
      const dx = Math.cos(angleI) * ORBIT_RADIUS;
      const dy = Math.sin(angleI) * ORBIT_RADIUS;

      drone.setPosition(player.x + dx, player.y + dy);
      drone.setVisible(true);

      if (drone._core?.scene) {
        drone._core.setPosition(drone.x, drone.y);
        drone._core.setVisible(true);
      }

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

    this.spawnBullet(drone.x, drone.y, vx, vy, {
      tint: 0x00ccff,
      scale: 0.08,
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
      if (drone?._core?.scene) drone._core.setVisible(false);
    }
  }

  _destroyDrones() {
    for (const drone of this._drones) {
      if (drone?._core?.scene) drone._core.destroy();
      if (drone?.scene) drone.destroy();
    }
    this._drones = [];
  }

  onDestroy() {
    this._destroyDrones();
  }
}
