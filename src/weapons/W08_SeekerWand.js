import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W08 SeekerWand — aimed homing shots toward nearest enemy (VS Magic Wand-style).
 *
 * L1: 1 shot, 1200ms, 14 dmg  — deliberate aimed shots
 * L2: 1 shot,  950ms, 18 dmg
 * L3: 1 shot,  700ms, 24 dmg  — clearly faster cadence
 * L4: 2 shots,  500ms, 30 dmg — fires a 2-bullet fan
 * L5: 3 shots,  350ms, 38 dmg — triple fan, rapid fire
 * Evolution: bullets pierce once on top of per-level pierce.
 */
export class W08_SeekerWand extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [1200, 950, 700, 500, 350];
    this._counts    = [1, 1, 1, 2, 3];  // bullets per fire
    this._damages   = [14, 18, 24, 30, 38];
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 1200;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const target = this.manager.getClosestEnemy();
    if (!target) return;

    const count  = this._counts[(this.level - 1)] ?? 1;
    const dmg    = this._damages[(this.level - 1)] ?? 14;
    const speed  = 580;
    const pierce = this.evolved ? 1 : 0;

    const baseAngle = Math.atan2(target.y - player.y, target.x - player.x);
    const spread    = count > 1 ? 0.18 : 0; // radians between bullets in fan

    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spread;
      const a  = baseAngle + offset;
      const vx = Math.cos(a) * speed;
      const vy = Math.sin(a) * speed;
      this.spawnBullet(player.x, player.y, vx, vy, {
        textureKey: 'weapon_icon_W08',
        scale: 0.12,
        damage: dmg,
        pierce,
      });
    }
  }

  onEvolution() {
    this.evolved = true;
    console.log('[W08_SeekerWand] Evolved — piercing bullets');
  }
}
