/**
 * SolarFlare.js — Solar flare wall sweep hazard (stub for Task 1 build).
 * Full implementation in Task 2.
 */

export class SolarFlare {
  constructor(scene, random) {
    this.scene = scene;
    this.random = random;
    this.type = 'solar_flare';
    this._complete = false;
  }

  update(time, delta) {}
  isComplete() { return this._complete; }
  destroy() {}
}
