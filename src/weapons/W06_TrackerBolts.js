import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W06 TrackerBolts — homing darts that auto-aim at nearest enemy (Kunai-style).
 *
 * L1: 2 darts, 1500ms
 * L2: 3 darts, 1200ms
 * L3: 5 darts, 800ms
 * Darts are direct-aimed at fire time (no continuous homing).
 */
export class W06_TrackerBolts extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [1500, 1200, 800];
    this._counts = [2, 3, 5];
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 1800;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const count = this._counts[(this.level - 1)] ?? 1;
    const target = this.manager.getClosestEnemy();

    if (!target) return;

    const speed = 500;
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const vx = (dx / len) * speed;
    const vy = (dy / len) * speed;

    // Spread multiple bolts in a slight fan when count > 1
    for (let i = 0; i < count; i++) {
      let spreadAngle = 0;
      if (count > 1) {
        // Fan spread: -10deg to +10deg
        spreadAngle = ((i / (count - 1)) - 0.5) * (Math.PI / 9);
      }
      const cos = Math.cos(spreadAngle);
      const sin = Math.sin(spreadAngle);
      const fvx = vx * cos - vy * sin;
      const fvy = vx * sin + vy * cos;

      const bullet = this.spawnBullet(player.x, player.y, fvx, fvy, {
        textureKey: 'cp_prop_missile_1',
        scale: 0.14,
      });

      if (this.evolved && bullet) {
        bullet.setData('ricochet', true);
        bullet.setData('ricochetTarget', target);
      }
    }
  }

  onEvolution() {
    this.evolved = true;
    console.log('[W06_TrackerBolts] Evolved — ricochet on hit');
  }
}
