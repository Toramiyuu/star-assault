import { GAME } from "../config/constants.js";

/**
 * Diver dive-bomb spread fire — fires 3 bullets in a fan toward the player.
 * Called when a diver lunges.
 */
export function fireDiveSpread(scene, enemy) {
  const player = scene.player;
  if (!player?.active) return;
  const bx = enemy.x,
    by = enemy.y;
  const baseAngle = Math.atan2(player.y - by, player.x - bx);
  // Faction-appropriate bullet texture for divers — random frame 1-5 per bullet
  const diveFaction = enemy.getData('faction') || 'pirate';
  const diveShotExists = scene.textures.exists(`cp_${diveFaction}_shot_1`);
  for (let i = -1; i <= 1; i++) {
    const b = scene.enemyBullets.get(bx, by);
    if (!b) continue;
    b.setActive(true).setVisible(true);
    if (diveShotExists) {
      const frame = 1 + Math.floor(Math.random() * 5);
      b.setTexture(`cp_${diveFaction}_shot_${frame}`).clearTint().setScale(0.08);
    } else {
      b.setScale(0.15).setTintFill(0xFFAA00);
    }
    b.body.enable = true;
    const angle = baseAngle + i * 0.3;
    b.setVelocity(Math.cos(angle) * 260, Math.sin(angle) * 260);
    b.setRotation(angle - Math.PI / 2);
    b.body.setSize(b.width * 0.5, b.height * 0.5);
    b.update = function () {
      if (
        this.y > GAME.HEIGHT + 50 ||
        this.y < -50 ||
        this.x < -50 ||
        this.x > GAME.WIDTH + 50
      ) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }
  scene.audio?.playEnemyBulletFire();
}

/**
 * Zigzagger aimed bullet — fires a single bullet toward the player.
 */
export function fireAimedBullet(scene, enemy) {
  const player = scene.player;
  if (!player?.active) return;
  const b = scene.enemyBullets.get(enemy.x, enemy.y);
  if (!b) return;
  b.setActive(true).setVisible(true);
  // Faction-appropriate bullet texture for zigzaggers — random frame 1-5
  const aimFaction = enemy.getData('faction') || 'pirate';
  if (scene.textures.exists(`cp_${aimFaction}_shot_1`)) {
    const frame = 1 + Math.floor(Math.random() * 5);
    b.setTexture(`cp_${aimFaction}_shot_${frame}`).clearTint().setScale(0.08);
  } else {
    b.setScale(0.15).setTintFill(0xFFAA00);
  }
  b.body.enable = true;
  const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
  b.setVelocity(Math.cos(angle) * 220, Math.sin(angle) * 220);
  b.setRotation(angle - Math.PI / 2);
  b.body.setSize(b.width * 0.5, b.height * 0.5);
  b.update = function () {
    if (
      this.y > GAME.HEIGHT + 50 ||
      this.y < -50 ||
      this.x < -50 ||
      this.x > GAME.WIDTH + 50
    ) {
      this.setActive(false).setVisible(false);
      this.body.enable = false;
    }
  };
  scene.audio?.playEnemyBulletFire();
}

/**
 * Formation Leader burst — fires from this leader and at most 1 nearby leader.
 */
export function fireFormationLeaderBurst(scene, enemy, time) {
  const leaders = scene.enemies
    .getChildren()
    .filter(
      (e) =>
        e.active &&
        e !== enemy &&
        e.getData("enemyType") === "formation_leader" &&
        Math.hypot(e.x - enemy.x, e.y - enemy.y) < 150,
    );
  scene.fireEnemyBullet(enemy);
  scene.audio?.playEnemyBulletFire();
  // Cap at 1 extra leader firing in sync
  const maxExtra = 1;
  for (let i = 0; i < Math.min(leaders.length, maxExtra); i++) {
    leaders[i].setData("lastFireTime", time);
    scene.fireEnemyBullet(leaders[i]);
  }
}
