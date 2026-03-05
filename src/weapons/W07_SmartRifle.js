import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W07 SmartRifle — locks highest-HP enemy, fires burst of shots (DRG LOK-1-style).
 *
 * Scans all active enemies, locks on to the one with the most HP.
 * Fires 2/2/3/3/4 shots toward it in rapid succession (120ms spacing).
 * Evolution (L5 + PS07): each burst shot also marks the target — +25% damage from all weapons.
 */
export class W07_SmartRifle extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [2200, 1900, 1600, 1200, 900];
    this._burstCounts = [2, 2, 3, 3, 4];
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 2200;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    // Find highest-HP enemy
    const active = this.scene.enemies.getChildren().filter(e => e.active);
    if (active.length === 0) return;

    let target = active[0];
    let maxHp = target.getData('hp') ?? 0;
    for (let i = 1; i < active.length; i++) {
      const hp = active[i].getData('hp') ?? 0;
      if (hp > maxHp) {
        maxHp = hp;
        target = active[i];
      }
    }

    // Mark target for evolution
    if (this.evolved && target.active) {
      target.setData('smartRifleMark', true);
      this.scene.time.delayedCall(3000, () => {
        if (target.active) target.setData('smartRifleMark', false);
      });
    }

    const count = this._burstCounts[(this.level - 1)] ?? 2;
    const playerDamage = this.scene.playerDamage ?? 10;

    // Fire burst with 120ms spacing
    for (let i = 0; i < count; i++) {
      this.scene.time.delayedCall(i * 120, () => {
        if (!player.active || !target.active) return;
        const speed = 600;
        const dx = target.x - player.x;
        const dy = target.y - player.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const vx = (dx / len) * speed;
        const vy = (dy / len) * speed;
        this.spawnBullet(player.x, player.y, vx, vy, {
          textureKey: 'weapon_icon_W07',
          noRotation: true,
          scale: 0.12,
          damage: playerDamage * 1.5,
        });
      });
    }
  }

  onEvolution() {
    this.evolved = true;
    console.log('[W07_SmartRifle] Evolved — target marking +25% damage');
  }
}
