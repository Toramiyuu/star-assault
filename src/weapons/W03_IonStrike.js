import { WeaponSubsystem } from './WeaponSubsystem.js';

/**
 * W03 IonStrike — lightning strike on a random enemy (Lightning Ring-style).
 *
 * Every 4-2 seconds, picks a random active enemy and deals high damage.
 * Draws a lightning bolt line from player to target; clears after 150ms.
 * Evolution (L5 + PS03): chain lightning — hits up to 3 enemies per strike.
 */
export class W03_IonStrike extends WeaponSubsystem {
  constructor(scene, manager, id) {
    super(scene, manager, id);
    this.evolved = false;
    this._intervals = [4000, 3500, 3000, 2500, 2000];
    this._damages = [25, 35, 45, 60, 80];
  }

  getBaseInterval() {
    return this._intervals[(this.level - 1)] ?? 4000;
  }

  fire(time) {
    const player = this.scene.player;
    if (!player?.active) return;

    const activeEnemies = this.scene.enemies.getChildren().filter(e => e.active);
    if (activeEnemies.length === 0) return;

    // Pick random enemy
    const targets = [];
    const firstIdx = Math.floor(Math.random() * activeEnemies.length);
    targets.push(activeEnemies[firstIdx]);

    // Evolution: chain to 2 more nearby enemies
    if (this.evolved && activeEnemies.length > 1) {
      const primary = targets[0];
      const nearby = activeEnemies
        .filter(e => e !== primary)
        .map(e => ({
          e,
          d: Math.hypot(e.x - primary.x, e.y - primary.y),
        }))
        .sort((a, b) => a.d - b.d)
        .slice(0, 2)
        .map(o => o.e);
      targets.push(...nearby);
    }

    const dmg = this._damages[(this.level - 1)] ?? 25;
    const scene = this.scene;

    for (let i = 0; i < targets.length; i++) {
      const enemy = targets[i];
      const prevTarget = i === 0 ? player : targets[i - 1];

      this._strikeEnemy(enemy, prevTarget, dmg);
    }
  }

  _strikeEnemy(enemy, origin, dmg) {
    const scene = this.scene;

    // Deal damage
    let hp = enemy.getData('hp') ?? 0;
    hp -= dmg;
    enemy.setData('hp', hp);

    // Flash tint
    enemy.setTint(0xffffff);
    scene.time.delayedCall(80, () => {
      if (enemy.active) enemy.clearTint();
    });

    // Draw lightning bolt
    if (this.manager.aoeGraphics) {
      const g = this.manager.aoeGraphics;
      g.lineStyle(2, 0xffff00, 1);
      g.lineBetween(origin.x, origin.y, enemy.x, enemy.y);

      // Clear line after 150ms by storing a flag — aoeGraphics.clear() in update handles it
      // We use a delayed approach: spawn a temp overlay that auto-destroys
      this._drawTempLightning(scene, origin.x, origin.y, enemy.x, enemy.y);
    }

    // Kill if dead
    if (hp <= 0) {
      const exh = enemy.getData?.('exhaustSprite');
      if (exh) exh.destroy();
      scene.explosions?.play(enemy.x, enemy.y, 'enemy_explosion', 9, 0.12);
      scene.audio?.playEnemyExplosion();
      const enemyType = enemy.getData('enemyType') || 'grunt';
      if (scene.xpManager) {
        scene.xpManager.spawnOrb(enemy.x, enemy.y, scene.xpManager.getXPForEnemy(enemyType));
      }
      if (scene.groundDropManager) {
        scene.groundDropManager.onEnemyKilled(enemy);
      }
      enemy.destroy();
      scene.waveManager?.onEnemyRemoved();
    }
  }

  _drawTempLightning(scene, x1, y1, x2, y2) {
    const g = scene.add.graphics().setDepth(20);
    g.lineStyle(2, 0xffff00, 0.9);
    // Jitter points for lightning effect
    const segments = 4;
    let pts = [{ x: x1, y: y1 }];
    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const jx = (x1 + (x2 - x1) * t) + (Math.random() - 0.5) * 20;
      const jy = (y1 + (y2 - y1) * t) + (Math.random() - 0.5) * 20;
      pts.push({ x: jx, y: jy });
    }
    pts.push({ x: x2, y: y2 });
    for (let i = 0; i < pts.length - 1; i++) {
      g.lineBetween(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
    }
    scene.time.delayedCall(150, () => {
      if (g && g.scene) g.destroy();
    });
  }

  onEvolution() {
    this.evolved = true;
    console.log('[W03_IonStrike] Evolved — chain lightning (3 targets)');
  }
}
