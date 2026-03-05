import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W10 Railgun — facing-direction piercing shot (Survivor.io Revolver-style).
 *
 * L1: 1 beam, 2000ms, 45 dmg,  speed 1200
 * L2: 1 beam, 1500ms, 75 dmg,  speed 1350
 * L3: 2 beams, 1000ms, 120 dmg, speed 1500 — twin parallel railguns!
 */
export class W10_Railgun extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals  = [2000, 1500, 1000];
    this._damages    = [45, 75, 120];
    this._speeds     = [1200, 1350, 1500];
    this._beamCounts = [1, 1, 2]; // twin railgun at L3
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 2500;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const angle  = this.scene.facingAngle ?? -Math.PI / 2;
    const speed  = this.evolved ? 1600 : (this._speeds[(this.level - 1)] ?? 1200);
    const dmg    = this._damages[(this.level - 1)] ?? 40;
    const effectiveDmg = this.evolved ? dmg * 2 : dmg;
    const beams  = this._beamCounts[(this.level - 1)] ?? 1;

    // Perpendicular offset for twin beams at L5
    const perpAngle = angle + Math.PI / 2;

    for (let b = 0; b < beams; b++) {
      const offset = beams > 1 ? (b === 0 ? -20 : 20) : 0;
      const ox = Math.cos(perpAngle) * offset;
      const oy = Math.sin(perpAngle) * offset;

      const vx = Math.cos(angle) * speed;
      const vy = Math.sin(angle) * speed;
      this.spawnBullet(player.x + ox, player.y + oy, vx, vy, {
        textureKey: 'cp_prop_missile_3',
        scale: 0.18,
        pierce: 99,
        damage: effectiveDmg,
      });
    }
  }

  onEvolution() {
    this._damages = [80, 104, 136, 170, 210];
    this.evolved = true;
    console.log('[W10_Railgun] Evolved — doubled damage, twin beams at L5');
  }
}
