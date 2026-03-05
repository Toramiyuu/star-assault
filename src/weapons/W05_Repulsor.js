import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W05 Repulsor — pure knockback burst (Seismic Repulsor-style).
 *
 * L1: 200px radius, 2000ms, force 300 — small defensive bubble
 * L2: 230px radius, 1800ms, force 350
 * L3: 265px radius, 1500ms, force 400 — clearly wider
 * L4: 305px radius, 1200ms, force 450
 * L5: 350px radius,  900ms, force 550 — massive clear zone
 * Evolution: adds minor damage (10) to each push.
 */
export class W05_Repulsor extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [2000, 1800, 1500, 1200, 900];
    this._forces    = [300, 350, 400, 450, 550];
    this._radii     = [200, 230, 265, 305, 350]; // scales per level (was always 200)
    // Visual ring animation state
    this._ringActive = false;
    this._ringRadius = 0;
    this._ringStartTime = 0;
    this._ringMaxRadius = 200;
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 2000;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const force  = this._forces[(this.level - 1)] ?? 300;
    const radius = this._radii[(this.level - 1)] ?? 200;
    const evoDmg = this.evolved ? 10 : 0;

    const enemies = this.manager.getEnemiesInRadius(player.x, player.y, radius);
    for (const e of enemies) {
      if (!e.active || !e.body) continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      e.body.setVelocity(
        (e.body.velocity.x ?? 0) + (dx / len) * force,
        (e.body.velocity.y ?? 0) + (dy / len) * force
      );
    }

    // Evolution: add small damage
    if (this.evolved && evoDmg > 0) {
      this.manager.damageEnemiesInRadius(player.x, player.y, radius, evoDmg);
    }

    // Start visual ring
    this._ringActive = true;
    this._ringRadius = 0;
    this._ringStartTime = time;
    this._ringMaxRadius = radius;
  }

  drawEffects(graphics, time) {
    if (!this._ringActive) return;
    const player = this.scene.player;
    if (!player?.active) return;

    const elapsed = time - this._ringStartTime;
    const duration = 300;
    const progress = Math.min(elapsed / duration, 1);
    const r = this._ringMaxRadius * progress;
    const alpha = 0.8 * (1 - progress);

    graphics.lineStyle(3, 0x88ddff, alpha);
    graphics.strokeCircle(player.x, player.y, r);

    if (progress >= 1) this._ringActive = false;
  }

  onEvolution() {
    this.evolved = true;
    console.log('[W05_Repulsor] Evolved — 350px range + minor damage');
  }
}
