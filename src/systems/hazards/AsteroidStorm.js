/**
 * AsteroidStorm.js — Asteroid storm hazard (stub for Task 1 build).
 * Full implementation in Task 3.
 */

export class AsteroidStorm {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.type = 'asteroid_storm';
    this._complete = false;
  }

  update(time, delta) {}
  isComplete() { return this._complete; }
  destroy() {}
}
