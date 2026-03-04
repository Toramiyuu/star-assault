import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W05 Repulsor — pure knockback burst (Seismic Repulsor-style).
 *
 * Every 2-0.9 seconds, pushes all enemies within 200px outward from player.
 * No damage — utility only. Works best combined with other weapons.
 * Visual: expanding ring on aoeGraphics that grows 0->200px over 300ms.
 * Evolution (L5 + PS05): range increases to 350px and adds minor damage.
 */
export class W05_Repulsor extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [2000, 1800, 1500, 1200, 900];
    this._forces = [300, 350, 400, 450, 550];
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

    const force = this._forces[(this.level - 1)] ?? 300;
    const radius = this.evolved ? 350 : 200;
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
