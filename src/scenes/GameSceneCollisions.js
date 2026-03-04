import { killEnemy, flashEnemy } from '../utils/CombatUtils.js';

export function setupCollisions(scene) {
  scene.physics.add.overlap(
    scene.playerBullets,
    scene.enemies,
    (bullet, enemy) => onBulletHitEnemy(scene, bullet, enemy),
    null,
    null,
  );

  // Weapon bullets also hit enemies
  if (scene.weaponManager?.weaponBullets) {
    scene.physics.add.overlap(
      scene.weaponManager.weaponBullets,
      scene.enemies,
      (bullet, enemy) => onBulletHitEnemy(scene, bullet, enemy),
      null,
      null,
    );
  }

  scene.physics.add.overlap(
    scene.enemyBullets,
    scene.player,
    (_player, bullet) => onEnemyBulletHitPlayer(scene, bullet),
    null,
    null,
  );
  scene.physics.add.overlap(
    scene.enemies,
    scene.player,
    (_player, enemy) => onEnemyHitPlayer(scene, enemy),
    null,
    null,
  );
}

export function setupWeaponBulletCollisions(scene) {
  if (!scene.weaponManager?.weaponBullets) return;
  scene.physics.add.overlap(
    scene.weaponManager.weaponBullets,
    scene.enemies,
    (bullet, enemy) => onBulletHitEnemy(scene, bullet, enemy),
    null,
    null,
  );
}

function onBulletHitEnemy(scene, bullet, enemy) {
  if (!bullet.active || !enemy.active) return;

  // Read damage data from bullet
  const damage = bullet.getData('damage') || scene.playerDamage || 10;
  const isCrit = bullet.getData('isCrit') || false;
  const pierce = bullet.getData('pierce') || 0;
  const pierceCount = bullet.getData('pierceCount') || 0;

  // Pierce: don't deactivate if can still pierce
  if (pierceCount < pierce) {
    bullet.setData('pierceCount', pierceCount + 1);
  } else {
    bullet.setActive(false).setVisible(false);
    bullet.body.enable = false;
  }

  scene.scoreManager.shotsHit++;

  // Check enemy shields first
  let shield = enemy.getData('shield') || 0;
  if (shield > 0) {
    shield--;
    enemy.setData('shield', shield);
    // Cyan flash for shield hit (gated — won't stack at high fire rate)
    flashEnemy(scene, enemy, 0x44ffff, 60);
    // Shield pip break effect
    scene.showFloatingText(enemy.x, enemy.y - 50, 'SHIELD!', '#44ffff');
    return; // Shield absorbed the hit
  }

  // W31 CryoBolt freeze: immobilize enemy for the specified duration
  const freezeDuration = bullet.getData('freeze');
  if (freezeDuration > 0 && !enemy.getData('_frozen')) {
    enemy.setData('_frozen', true);
    enemy.setTint(0x88ddff);
    // Stop movement — store original velocity so AI doesn't fight it
    if (enemy.body) {
      enemy.setData('_frozenVx', enemy.body.velocity.x);
      enemy.setData('_frozenVy', enemy.body.velocity.y);
      enemy.body.setVelocity(0, 0);
    }
    scene.time.delayedCall(freezeDuration, () => {
      if (enemy?.active) {
        enemy.setData('_frozen', false);
        // Restore correct tint (elite gold, baseTint, or clear)
        if (enemy.getData('isElite')) {
          enemy.setTint(0xffd700);
        } else {
          const bt = enemy.getData('baseTint');
          bt ? enemy.setTint(bt) : enemy.clearTint();
        }
        // Re-enable movement — AI will update velocity on next tick
      }
    });
  }

  // Apply damage to HP
  let hp = enemy.getData("hp") - damage;
  enemy.setData("hp", hp);

  // Notify weapon listeners (DebtCollector stacks, EchoChamber, SignalScramble, etc.) that this enemy was hit
  scene.events.emit('weaponHit', { enemy, damage });

  // Track damage for life steal
  if (scene.playerLifeSteal > 0) {
    scene.lifeStealDmgAccum = (scene.lifeStealDmgAccum || 0) + damage;
    if (scene.lifeStealDmgAccum >= 100) {
      scene.lifeStealDmgAccum -= 100;
      const healAmt = Math.max(1, Math.floor(scene.playerLifeSteal));
      if (scene.hp < scene.playerMaxHP) {
        scene.hp = Math.min(scene.hp + healAmt, scene.playerMaxHP);
        scene.showFloatingText(scene.player.x, scene.player.y - 60, '+\u2665', '#00ff88');
      }
    }
  }

  // Track rapid-fire hits for damage number scaling (500ms decay window)
  const now = scene.time.now;
  const lastHitTime = enemy.getData('lastHitTime') || 0;
  const prevRapidHits = enemy.getData('rapidHits') || 0;
  const newRapidHits = (now - lastHitTime < 500) ? prevRapidHits + 1 : 0;
  enemy.setData('rapidHits', newRapidHits);
  enemy.setData('lastHitTime', now);

  if (hp <= 0) {
    // Kill: always show a damage number (white, yellow crit, or gold elite)
    if (scene.floatingText) {
      const isElite = enemy.getData('isElite');
      const type = isElite ? 'elite' : (isCrit ? 'crit' : 'kill');
      scene.floatingText.spawn(enemy.x, enemy.y, `-${Math.round(damage)}`, type);
    }
    killEnemy(scene, enemy);
  } else {
    // Hit flash: white for normal, red for elite (signals tankier); crit gets orange follow-up
    if (enemy.getData('isElite')) {
      flashEnemy(scene, enemy, 0xff2222, 50);
    } else {
      flashEnemy(scene, enemy, 0xffffff, 50);
    }
    // Crit: after flash resolves, briefly show orange/gold rim
    if (isCrit && !enemy.getData('isElite')) {
      scene.time.delayedCall(55, () => {
        if (enemy.active) {
          enemy.setTint(0xff8800);
          scene.time.delayedCall(120, () => {
            if (enemy.active) enemy.clearTint();
          });
        }
      });
    }
    // Non-kill crit: show yellow crit number; non-crit hits show soft green hit number
    if (scene.floatingText && isCrit) {
      scene.floatingText.spawn(enemy.x, enemy.y, `-${Math.round(damage)}`, 'crit', newRapidHits);
    } else if (scene.floatingText) {
      scene.floatingText.spawnHit(enemy.x, enemy.y - 20, damage);
    }
    // Knockback — push enemy 10px away from bullet
    const kbAngle = Math.atan2(enemy.y - bullet.y, enemy.x - bullet.x);
    enemy.x += Math.cos(kbAngle) * 10;
    enemy.y += Math.sin(kbAngle) * 10;
  }
}

function onEnemyBulletHitPlayer(scene, bullet) {
  if (!bullet.active) return;
  bullet.setActive(false).setVisible(false);
  bullet.body.enable = false;
  scene.damagePlayer();
}

function onEnemyHitPlayer(scene, enemy) {
  if (!enemy.active) return;
  // Exhaust cleanup before destruction
  const exh = enemy.getData('exhaustSprite');
  if (exh) exh.destroy();
  const faction = enemy.getData('faction') || 'ufo';
  const { FACTION_EXPL_MAP } = _getFactionExplMap();
  const explCfg = FACTION_EXPL_MAP[faction] || FACTION_EXPL_MAP.ufo;
  scene.explosions.play(enemy.x, enemy.y, explCfg.prefix, explCfg.frames, 0.12);
  enemy.destroy();
  scene.waveManager.onEnemyRemoved();
  scene.damagePlayer();
}

// Inline faction explosion config to avoid circular import with CombatUtils
function _getFactionExplMap() {
  return {
    FACTION_EXPL_MAP: {
      ufo:    { prefix: 'cp_ufo_expl',  frames: 8 },
      pirate: { prefix: 'cp_pir_expl',  frames: 7 },
      enemy:  { prefix: 'cp_enem_expl', frames: 8 },
    },
  };
}
