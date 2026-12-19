// GAME import removed — bullet cleanup now uses camera.worldView (Phase 18-02)
import { applyEnemyBulletGlow } from '../utils/CombatUtils.js';
import { getRunStream } from '../systems/RunRngService.js';

/**
 * Diver dive-bomb spread fire — fires 3 bullets in a fan toward the player.
 * Called when a diver lunges.
 */
export function fireDiveSpread(scene, enemy) {
  const random = getRunStream(scene, 'enemy-ai/projectiles/cosmetic');
  const player = scene.player;
  if (!player?.active) return;
  const bx = enemy.x,
    by = enemy.y;
  const baseAngle = Math.atan2(player.y - by, player.x - bx);
  // Faction-appropriate bullet texture for divers — random frame 1-5 per bullet
  const rawDiveFaction = enemy.getData('faction') || 'pirate';
  const diveFaction = rawDiveFaction === 'red' ? 'enemy' : rawDiveFaction === 'gold' ? 'pirate' : rawDiveFaction;
  const diveShotExists = scene.textures.exists(`cp_${diveFaction}_shot_1`);
  for (let i = -1; i <= 1; i++) {
    const b = scene.enemyBullets.get(bx, by);
    if (!b) continue;
    b.setActive(true).setVisible(true);
    const useLudoBulletD = scene.textures.exists('vfx_enemy_bullet');
    if (useLudoBulletD) {
      b.setTexture('vfx_enemy_bullet', 0).clearTint().setScale(0.08);
      b.setBlendMode(Phaser.BlendModes.ADD);
      b._ludoBullet = true;
      b._bulletFrame = Math.floor(random() * 36);
    } else if (diveShotExists) {
      const frame = 1 + Math.floor(random() * 5);
      b.setTexture(`cp_${diveFaction}_shot_${frame}`).clearTint().setScale(0.18);
    } else {
      b.setScale(0.15).setTintFill(0xFFAA00);
    }
    applyEnemyBulletGlow(b);
    b.body.enable = true;
    const angle = baseAngle + i * 0.3;
    b.setVelocity(Math.cos(angle) * 260, Math.sin(angle) * 260);
    b.setRotation(angle + Math.PI / 2);
    b.body.setSize(b.width * 0.5, b.height * 0.5);
    // Camera-relative cleanup — enemy bullets recycled when 200px beyond viewport
    const _cam = scene.cameras.main;
    b.update = function () {
      const wv = _cam.worldView;
      const pad = 200;
      if (this.x < wv.x - pad || this.x > wv.x + wv.width + pad ||
          this.y < wv.y - pad || this.y > wv.y + wv.height + pad) {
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
  const random = getRunStream(scene, 'enemy-ai/projectiles/cosmetic');
  const player = scene.player;
  if (!player?.active) return;
  const b = scene.enemyBullets.get(enemy.x, enemy.y);
  if (!b) return;
  b.setActive(true).setVisible(true);
  const useLudoBulletA = scene.textures.exists('vfx_enemy_bullet');
  if (useLudoBulletA) {
    b.setTexture('vfx_enemy_bullet', 0).clearTint().setScale(0.08);
    b.setBlendMode(Phaser.BlendModes.ADD);
    b._ludoBullet = true;
    b._bulletFrame = Math.floor(random() * 36);
  } else {
  // Faction-appropriate bullet texture for zigzaggers — random frame 1-5 (fallback)
  const rawAimFaction = enemy.getData('faction') || 'pirate';
  const aimFaction = rawAimFaction === 'red' ? 'enemy' : rawAimFaction === 'gold' ? 'pirate' : rawAimFaction;
  if (scene.textures.exists(`cp_${aimFaction}_shot_1`)) {
    const frame = 1 + Math.floor(random() * 5);
    b.setTexture(`cp_${aimFaction}_shot_${frame}`).clearTint().setScale(0.18);
  } else {
    b.setScale(0.15).setTintFill(0xFFAA00);
  }
  }
  applyEnemyBulletGlow(b);
  b.body.enable = true;
  const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
  b.setVelocity(Math.cos(angle) * 220, Math.sin(angle) * 220);
  b.setRotation(angle + Math.PI / 2);
  b.body.setSize(b.width * 0.5, b.height * 0.5);
  // Camera-relative cleanup — aimed bullets recycled when 200px beyond viewport
  const _aimCam = scene.cameras.main;
  b.update = function () {
    const wv = _aimCam.worldView;
    const pad = 200;
    if (this.x < wv.x - pad || this.x > wv.x + wv.width + pad ||
        this.y < wv.y - pad || this.y > wv.y + wv.height + pad) {
      this.setActive(false).setVisible(false);
      this.body.enable = false;
    }
  };
  scene.audio?.playEnemyBulletFire();
}

/**
 * Skirmisher AI: maintains pressure distance from player, backs away if charged.
 */
export function applySkirmisherAI(scene, enemy, delta, player, speed, slowFactor, tdFactor) {
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  const dist = Math.hypot(dx, dy) || 1;
  const targetDist = 200; // closer = more threatening

  let moveDir = 0; // 1 for forward, -1 for backward, 0 for stop
  if (dist > targetDist + 30) moveDir = 1;
  else if (dist < targetDist - 30) moveDir = -1;

  const angle = Math.atan2(dy, dx);
  enemy.body.setVelocity(
    Math.cos(angle) * speed * moveDir * slowFactor * tdFactor,
    Math.sin(angle) * speed * moveDir * slowFactor * tdFactor
  );
  return angle;
}

/**
 * Striker AI: performs high-speed passes through player position.
 */
export function applyStrikerAI(scene, enemy, delta, player, speed, slowFactor, tdFactor) {
  let state = enemy.getData('_strikerState') || 'aim'; // aim -> pass
  let angle = enemy.getData('_strikerAngle') || 0;

  if (state === 'aim') {
    angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
    enemy.setData('_strikerAngle', angle);
    enemy.setData('_strikerState', 'pass');
    // Strikers move at 2x speed during pass
    enemy.setData('_strikerTimer', scene.time.now + 2000); 
  }

  const passSpeed = speed * 2;
  enemy.body.setVelocity(
    Math.cos(angle) * passSpeed * slowFactor * tdFactor,
    Math.sin(angle) * passSpeed * slowFactor * tdFactor
  );

  if (scene.time.now > enemy.getData('_strikerTimer')) {
    enemy.setData('_strikerState', 'aim');
  }
  return angle;
}

/**
 * Orbiter AI: circles the player at a fixed radius.
 */
export function applyOrbiterAI(scene, enemy, delta, player, speed, slowFactor, tdFactor) {
  const orbitRadius = 250;
  const dx = enemy.x - player.x;
  const dy = enemy.y - player.y;
  const angleToPlayer = Math.atan2(dy, dx);
  
  // Tangential velocity for orbiting
  const orbitAngle = angleToPlayer + Math.PI / 2;
  const radialForce = (orbitRadius - Math.hypot(dx, dy)) * 0.5;

  enemy.body.setVelocity(
    (Math.cos(orbitAngle) * speed + Math.cos(angleToPlayer) * radialForce) * slowFactor * tdFactor,
    (Math.sin(orbitAngle) * speed + Math.sin(angleToPlayer) * radialForce) * slowFactor * tdFactor
  );
  
  return angleToPlayer + Math.PI; // Face the player while orbiting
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
