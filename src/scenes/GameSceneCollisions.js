import { killEnemy, flashEnemy, playVFX } from '../utils/CombatUtils.js';
import { CameraFXManager } from '../systems/CameraFXManager.js';

function spawnImpactSpark(scene, x, y, isCrit, bulletTexKey = '') {
  // Animated missile impacts (W06 Tracker Bolts, W10 Railgun)
  if (bulletTexKey.startsWith('cp_missile1')) {
    scene.explosions.play(x, y, 'cp_missile1_expl', 9, isCrit ? 0.34 : 0.28);
    return;
  }
  if (bulletTexKey.startsWith('cp_missile2')) {
    scene.explosions.play(x, y, 'cp_missile2_expl', 9, isCrit ? 0.34 : 0.28);
    return;
  }
  if (bulletTexKey.startsWith('cp_missile3') || bulletTexKey === 'cp_prop_missile_3') {
    scene.explosions.play(x, y, 'cp_missile3_expl', 9, isCrit ? 0.34 : 0.28);
    return;
  }
  // W01 Pulse Ring — ufo shot impacts use boss shot flare (orange energy burst)
  if (bulletTexKey.startsWith('cp_ufo_shot')) {
    scene.explosions.play(x, y, 'boss01_shot', 8, isCrit ? 0.10 : 0.07, 1);
    return;
  }
  // W18 Ricochet Round — enemy/pirate shot impacts use boss explosion (kinetic burst)
  if (bulletTexKey.startsWith('cp_enemy_shot') || bulletTexKey.startsWith('cp_pirate_shot')) {
    scene.explosions.play(x, y, 'boss01_expl', 8, isCrit ? 0.09 : 0.06, 1);
    return;
  }
  // Default fallback (player main gun, etc.)
  const scale = isCrit ? 0.07 : 0.045;
  scene.explosions.play(x, y, 'cp_ufo_expl', 8, scale);
}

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

  // Read damage data from bullet, amplified by slingshot multiplier (Phase 32)
  // and beacon zone damage boost (Phase 36)
  const baseDamage = bullet.getData('damage') || scene.playerDamage || 10;
  let damage = Math.round(baseDamage * (scene.slingshotDamageMultiplier || 1.0));
  // Phase 36: beacon zone +15% damage boost (zero coupling via scene property)
  if (scene.beaconDamageBoost > 0) damage = Math.round(damage * (1 + scene.beaconDamageBoost));
    const isCrit = bullet.getData('isCrit') || false;
    const critMult = scene.playerCritMult || 1.5;
    const pierce = bullet.getData('pierce') || 0;
    const pierceCount = bullet.getData('pierceCount') || 0;
    const bulletTexKey = bullet.texture?.key ?? '';

    // ... (rest of method)
    const bossEnemy = enemy.getData('isBoss') || enemy.getData('bossRef');
    if (bossEnemy && scene.boss && typeof scene.boss.takeDamage === 'function') {
      // Determine which boss instance to target (main boss or area boss)
      const targetBoss = scene.boss.aaxBoss?.sprite === enemy ? scene.boss.aaxBoss : scene.boss._activeAreaBoss;
      if (targetBoss) {
        targetBoss.takeDamage(damage);
        scene.gravityWellManager?.trackSlingshotDamage(damage);
        if (scene.floatingText) {
          scene.floatingText.spawnHit(enemy.x, enemy.y - 20, damage);
        }
        // Boss hits do not deactivate the bullet by default
        return;
      }
    }

    // Pierce: don't deactivate if can still pierce
    if (pierceCount < pierce) {
      bullet.setData('pierceCount', pierceCount + 1);
      // W10 Railgun: Lock vector on first hit
      if (bullet.getData('weaponId') === 'W10') {
        bullet.setData('_locked', true);
      }
    } else {
    bullet.setActive(false).setVisible(false);
    bullet.body.enable = false;
  }

  scene.scoreManager.shotsHit++;

  // Weapon-specific hit sound based on bullet element tag
  const hitElement = bullet.getData('hitElement');
  if (hitElement && scene.audio) {
    const hitMap = {
      electric: 'playHitElectric',
      ice:      'playHitIce',
      fire:     'playHitFire',
      melee:    'playHitMelee',
    };
    const method = hitMap[hitElement] ?? 'playHitEnergy';
    scene.audio[method]?.();
  } else if (scene.audio) {
    scene.audio.playSFX('enemy_hit_generic');
  }

  // Impact visual at hit point
  spawnImpactSpark(scene, bullet.x, bullet.y, isCrit, bulletTexKey);

  // Check enemy shields first
  let shield = enemy.getData('shield') || 0;
  if (shield > 0) {
    shield--;
    enemy.setData('shield', shield);
    // Cyan flash for shield hit (gated — won't stack at high fire rate)
    flashEnemy(scene, enemy, 0x44ffff, 60);
    // Shield pip break effect
    scene.showFloatingText(enemy.x, enemy.y - 50, 'SHIELD!', '#44ffff');
    scene.audio.playSFX('enemy_shield_hit');
    return; // Shield absorbed the hit
  }

  // Frost slow: reduce enemy speed for 2s (W32 Frost Cross)
  const slowAmount = bullet.getData('slow');
  if (slowAmount > 0 && !enemy.getData('_frozen')) {
    scene.audio.playSFX('enemy_slow');
    const prevSlow = enemy.getData('slowFactor') ?? 1.0;
    const newSlow = Math.max(prevSlow * (1 - slowAmount), 0.2); // floor at 20% speed
    enemy.setData('slowFactor', newSlow);
    enemy.setTint(0x88ddff); // ice tint
    // Clear slow after 2s
    scene.time.delayedCall(2000, () => {
      if (enemy?.active) {
        enemy.setData('slowFactor', 1.0);
        if (!enemy.getData('_frozen')) {
          if (enemy.getData('isElite')) enemy.setTint(0xffd700);
          else {
            const bt = enemy.getData('baseTint');
            bt ? enemy.setTint(bt) : enemy.clearTint();
          }
        }
      }
    });
  }

  // W31 CryoBolt / W32 FrostCross freeze: immobilize enemy for the specified duration
  const freezeDuration = bullet.getData('freeze');
  if (freezeDuration > 0 && !enemy.getData('_frozen')) {
    scene.audio.playSFX('enemy_freeze');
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

  // Phase 32: Track damage dealt during active slingshot for metrics logging
  scene.gravityWellManager?.trackSlingshotDamage(damage);

  // Notify weapon listeners (DebtCollector stacks, EchoChamber, SignalScramble, etc.) that this enemy was hit
  const weaponId = bullet.getData('weaponId');
  scene.events.emit('weaponHit', { enemy, damage, weaponId });

  // Track damage for life steal — heals lifesteal% of accumulated damage per 100 dmg threshold (1.5s cooldown)
  if (scene.playerLifeSteal > 0) {
    scene.lifeStealDmgAccum = (scene.lifeStealDmgAccum || 0) + damage;
    const now = scene.time.now;
    const lastLifeStealTime = scene._lastLifeStealTime || 0;
    if (scene.lifeStealDmgAccum >= 100 && (now - lastLifeStealTime) >= 1500) {
      const healAmt = Math.max(1, Math.round(scene.lifeStealDmgAccum * scene.playerLifeSteal));
      scene.lifeStealDmgAccum = 0;
      scene._lastLifeStealTime = now;
      if (scene.hp < scene.playerMaxHP) {
        scene.hp = Math.min(scene.hp + healAmt, scene.playerMaxHP);
        scene.statLogger?.logHealing(healAmt, 'lifeSteal');
        scene.showFloatingText(scene.player.x, scene.player.y - 60, `+${healAmt}`, '#00ff88');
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
      scene.floatingText.spawn(enemy.x, enemy.y, damage, type);
    }

    // L4 W06 split-on-kill: spawn 2 new homing darts from kill position
    if (bullet.getData('splitOnKill') && scene.weaponManager) {
      const w06 = scene.weaponManager.weapons.get('W06');
      if (w06) {
        const killX = enemy.x;
        const killY = enemy.y;
        const splitDmg = Math.round(damage * 0.6);
        for (let si = 0; si < 2; si++) {
          const newTarget = w06.getClosestEnemy();
          if (!newTarget) break;
          const sdx = newTarget.x - killX;
          const sdy = newTarget.y - killY;
          const slen = Math.sqrt(sdx * sdx + sdy * sdy) || 1;
          const svx = (sdx / slen) * 320;
          const svy = (sdy / slen) * 320;
          const ox = (si === 0 ? -15 : 15);
          const sb = w06.spawnBullet(killX + ox, killY, svx, svy, {
            textureKey: 'cp_missile2_fly_0',
            scale: 0.10,
            blendMode: Phaser.BlendModes.ADD,
            damage: splitDmg,
          });
          if (sb) {
            sb.setTint(0x44ffaa);
            // Homing on split dart
            const sTarget = newTarget;
            const sTimer = scene.time.addEvent({
              delay: 50, loop: true,
              callback: () => {
                if (!sb.active) { sTimer.remove(); return; }
                if (!sTarget.active) return;
                const ex = sTarget.x - sb.x;
                const ey = sTarget.y - sb.y;
                const el = Math.sqrt(ex * ex + ey * ey) || 1;
                sb.setVelocity((ex / el) * 320, (ey / el) * 320);
                sb.setRotation(Math.atan2(ey, ex) + Math.PI / 2);
              },
            });
          }
        }
      }
    }

    killEnemy(scene, enemy);
  } else {
    // Hit flash: white for normal, red for elite (signals tankier); crit gets orange follow-up
    if (enemy.getData('isElite')) {
      flashEnemy(scene, enemy, 0xff2222, 50);
    } else {
      flashEnemy(scene, enemy, 0xffffff, 50);
    }
    // Crit impact VFX — golden starburst
    if (isCrit) {
      playVFX(scene, enemy.x, enemy.y, 'vfx_crit_impact', 9, 0.2, 35, 0xffd700);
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
      scene.floatingText.spawn(enemy.x, enemy.y, damage, 'crit', newRapidHits);
    } else if (scene.floatingText) {
      scene.floatingText.spawnHit(enemy.x, enemy.y - 20, damage);
    }
    // Re-apply ice tint after hit flash if enemy is slowed or frozen
    if (enemy.getData('_frozen') || (enemy.getData('slowFactor') ?? 1.0) < 1.0) {
      scene.time.delayedCall(180, () => {
        if (enemy?.active && (enemy.getData('_frozen') || (enemy.getData('slowFactor') ?? 1.0) < 1.0)) {
          enemy.setTint(0x88ddff);
        }
      });
    }

    // Phase 26: subtle bullet-hit shake (FEEL-01) — feedback on every non-kill hit
    scene.cameraFX?.shake(
      CameraFXManager.SHAKE.BULLET_HIT.duration,
      CameraFXManager.SHAKE.BULLET_HIT.intensity,
    );

    // FEEL-05: Velocity-based knockback proportional to damage dealt.
    // Additive impulse — enemy AI re-asserts movement direction on next tick,
    // naturally overcoming the knockback within 100-200ms.
    if (enemy.body) {
      const kbAngle = Math.atan2(enemy.y - bullet.y, enemy.x - bullet.x);
      const baseForceMult = 0.8;
      const isBossEnemy = enemy.getData('isBoss') || enemy.getData('bossRef');
      const isHeavy = enemy.getData('isElite') || isBossEnemy;
      // Heavy/boss enemies: 0.2x knockback so they feel tanky (FEEL-05 spec)
      const weightMult = isHeavy ? 0.2 : 1.0;
      const knockbackForce = damage * baseForceMult * weightMult;
      // Cap at 300 to prevent enemies from flying off-screen on massive crits
      const cappedForce = Math.min(knockbackForce, 300);

      enemy.body.velocity.x += Math.cos(kbAngle) * cappedForce;
      enemy.body.velocity.y += Math.sin(kbAngle) * cappedForce;
    }
  }

  // L4 splash damage — bullet explodes on hit, damaging nearby enemies
  if (bullet.getData('splash') && scene.weaponManager) {
    const splashR = bullet.getData('splashRadius') || 60;
    const splashD = bullet.getData('splashDamage') || 10;
    const hx = enemy.x || bullet.x;
    const hy = enemy.y || bullet.y;
    scene.weaponManager.damageEnemiesInRadius(hx, hy, splashR, splashD);
    // Visual: small orange burst at hit point
    const sg = scene.add.graphics().setDepth(18);
    sg.fillStyle(0xff8800, 0.3);
    sg.fillCircle(hx, hy, splashR);
    sg.lineStyle(2, 0xffaa44, 0.6);
    sg.strokeCircle(hx, hy, splashR);
    scene.tweens.add({ targets: sg, alpha: 0, duration: 200, onComplete: () => sg.destroy() });
  }
}

function onEnemyBulletHitPlayer(scene, bullet) {
  if (!bullet.active) return;
  // Impact visual for boss missiles hitting player
  const bulletTexKey = bullet.texture?.key ?? '';
  if (bulletTexKey.startsWith('cp_missile')) {
    spawnImpactSpark(scene, bullet.x, bullet.y, false, bulletTexKey);
  }
  bullet.setActive(false).setVisible(false);
  bullet.body.enable = false;
  const dmg = bullet.getData('damage') || 10;
  scene.damagePlayer(dmg, 'enemyBullet');
}

function onEnemyHitPlayer(scene, enemy) {
  if (!enemy.active) return;

  // Shield surf ram: player plows through enemies instead of taking damage
  if (scene.shieldSurfManager?.ramActive) {
    scene.shieldSurfManager.handleRamCollision(enemy);
    return; // ram handles the collision, player takes no damage
  }

  // Guard: never destroy boss sprites via enemy contact handler
  const areaBoss = scene.boss?._activeAreaBoss;
  if (areaBoss && areaBoss.sprite === enemy) {
    scene.damagePlayer(20, 'bossContact');
    return;
  }
  if (scene.boss?.aaxBoss?.sprite === enemy) {
    scene.damagePlayer(20, 'bossContact');
    return;
  }

  // Deal 10 contact damage to the enemy (not instant-kill)
  const CONTACT_DMG = 10;
  let hp = (enemy.getData('hp') || 0) - CONTACT_DMG;
  enemy.setData('hp', hp);

  // Show damage number
  if (scene.floatingText) {
    scene.floatingText.spawn(enemy.x, enemy.y, CONTACT_DMG, 'normal');
  }

  if (hp <= 0) {
    // Enemy dies from the ram
    killEnemy(scene, enemy);
  } else {
    // Enemy survives — flash white to show it took damage
    enemy.setTintFill(0xffffff);
    scene.time.delayedCall(80, () => { if (enemy.active) enemy.clearTint(); });
    scene.audio.playSFX('enemy_contact_damage');
  }

  scene.damagePlayer(15, 'contact'); // player takes contact damage too
}

// Inline faction explosion config to avoid circular import with CombatUtils
function _getFactionExplMap() {
  return {
    FACTION_EXPL_MAP: {
      ufo:    { prefix: 'cp_ufo_expl',  frames: 8 },
      pirate: { prefix: 'cp_pir_expl',  frames: 7 },
      enemy:  { prefix: 'cp_enem_expl', frames: 8 },
      red:    { prefix: 'cp_enem_expl', frames: 8 },
      gold:   { prefix: 'cp_pir_expl',  frames: 7 },
    },
  };
}
