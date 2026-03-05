import { GAME, PLAYER } from "../config/constants.js";

const PLAYER_SCALE = 0.1;
const BULLET_SCALE = 0.08;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function createPlayer(scene) {
  scene.player = scene.physics.add.image(GAME.WIDTH / 2, 1600, 'cp_player');
  scene.player.setTint(0xdddddd);  // Silver-white hero tint (not 0xffffff — avoids fully white wash)
  scene.player.setScale(PLAYER_SCALE).setCollideWorldBounds(true).setDepth(10);
  scene.player.body.setSize(
    scene.player.width * 0.6,
    scene.player.height * 0.7,
  );
  scene.exhaustFrame = 0;
  scene.exhaustTimer = 0;
  scene.exhaust = scene.add.image(GAME.WIDTH / 2, 1645, 'cp_player_exh_0');
  scene.exhaust.setScale(PLAYER_SCALE * 0.8).setDepth(9);
}

export function updateExhaust(scene, delta) {
  scene.exhaustTimer += delta;
  if (scene.exhaustTimer > 50) {
    scene.exhaustTimer = 0;
    scene.exhaustFrame = (scene.exhaustFrame + 1) % 10;
    scene.exhaust.setTexture(`cp_player_exh_${scene.exhaustFrame}`);
  }
  // Exhaust always below the ship (ship stays upright)
  scene.exhaust.setPosition(scene.player.x, scene.player.y + 45);
  scene.exhaust.setRotation(0);
}

export function updatePlayerDamageState(scene) {
  const maxHP   = scene.playerMaxHP || 5;
  const hpRatio = (scene.hp || 0) / maxHP;

  if (hpRatio < 0.5) {
    // --- Flicker tween: alpha pulses 1.0 -> 0.4 -> 1.0 every ~300ms ---
    if (!scene._flickerTween) {
      scene._flickerTween = scene.tweens.add({
        targets:  scene.player,
        alpha:    0.4,
        duration: 150,
        yoyo:     true,
        repeat:   -1,
        ease:     'Linear',
      });
    }

    // --- Lazy-init smoke emitter below 50% HP ---
    if (!scene._smokeEmitter) {
      scene._smokeEmitter = scene.add.particles(
        scene.player.x, scene.player.y,
        'cp_player_exh_0',   // Use exhaust sprite as smoke particle texture
        {
          speed:     { min: 20, max: 60 },
          scale:     { start: 0.04, end: 0 },
          alpha:     { start: 0.55, end: 0 },
          tint:      0x888888,
          lifespan:  500,
          quantity:  2,
          frequency: 80,
        }
      ).setDepth(9);
    }
  } else {
    // HP recovered above 50% — stop flicker and destroy smoke
    if (scene._flickerTween) {
      scene._flickerTween.stop();
      scene._flickerTween = null;
      scene.player.setAlpha(1);
    }
    if (scene._smokeEmitter) {
      scene._smokeEmitter.destroy();
      scene._smokeEmitter = null;
    }
  }

  if (scene._smokeEmitter) {
    // Position smoke at engine rear (below player center)
    scene._smokeEmitter.setPosition(scene.player.x, scene.player.y + 45);
  }
}

export function handleInput(scene, delta) {
  if (scene.cutscenePlaying) {
    scene.player.setVelocity(0, 0);
    scene.touchTarget = null;
    return;
  }
  const speed = (scene.playerSpeed || 300) * delta / 1000;
  if (scene.touchTarget) {
    const dx = scene.touchTarget.x - scene.player.x;
    const dy = scene.touchTarget.y - 60 - scene.player.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 5) {
      const ms = Math.min(speed, dist);
      scene.player.x += (dx / dist) * ms;
      scene.player.y += (dy / dist) * ms;
    }
  }
  let kbX = 0,
    kbY = 0;
  if (scene.cursors.left.isDown || scene.wasd.left.isDown) kbX = -1;
  if (scene.cursors.right.isDown || scene.wasd.right.isDown) kbX = 1;
  if (scene.cursors.up.isDown || scene.wasd.up.isDown) kbY = -1;
  if (scene.cursors.down.isDown || scene.wasd.down.isDown) kbY = 1;
  if (kbX || kbY) {
    const len = Math.sqrt(kbX * kbX + kbY * kbY);
    scene.player.x += (kbX / len) * speed;
    scene.player.y += (kbY / len) * speed;
  }
  scene.player.x = clamp(scene.player.x, 40, GAME.WIDTH - 40);
  scene.player.y = clamp(scene.player.y, 40, GAME.HEIGHT - 40);

  // Phase 13-03: update facingAngle for directional weapons (W10-W15, etc.)
  // Keyboard input takes priority; fall back to touch direction; keep last-known when stationary
  let moveX = 0, moveY = 0;
  if (kbX !== 0 || kbY !== 0) {
    moveX = kbX;
    moveY = kbY;
  } else if (scene.touchTarget) {
    const tdx = scene.touchTarget.x - scene.player.x;
    const tdy = scene.touchTarget.y - 60 - scene.player.y;
    const tdist = Math.sqrt(tdx * tdx + tdy * tdy);
    if (tdist > 5) { moveX = tdx / tdist; moveY = tdy / tdist; }
  }
  if (Math.abs(moveX) > 0.01 || Math.abs(moveY) > 0.01) {
    scene.facingAngle = Math.atan2(moveY, moveX);
  }
  // When stationary: keep last facingAngle (initialised to -PI/2 = facing up)

  // --- Player tilt/bank ---
  const BANK_MAX   = 12 * (Math.PI / 180);   // 12 degrees max
  const BANK_SPEED = 6;                       // radians per second interpolation

  let targetBank = 0;
  if (kbX !== 0) {
    targetBank = BANK_MAX * Math.sign(kbX);
  } else if (scene.touchTarget) {
    const dxTouch = scene.touchTarget.x - scene.player.x;
    if (Math.abs(dxTouch) > 10) targetBank = BANK_MAX * Math.sign(dxTouch);
  }
  const currentBank = scene.player.rotation;
  const bankDelta   = (targetBank - currentBank) * Math.min(1, BANK_SPEED * delta / 1000);
  scene.player.setRotation(currentBank + bankDelta);
}

export function firePlayerBullet(scene) {
  // Always-on 3-shot fan spread + additional shots from playerSpread upgrade
  // playerSpread = 0 by default; upgrades add 1, 2, 3 additional shots beyond the 3-shot base
  const extraShots = Math.max(0, scene.playerSpread || 0);
  const totalShots = 3 + extraShots;

  scene.scoreManager.shotsFired++; // once per salvo, NOT per bullet

  for (let i = 0; i < totalShots; i++) {
    // Fan spread: evenly distribute shots across a fixed arc
    const spreadFraction = totalShots > 1 ? (i / (totalShots - 1) - 0.5) : 0;
    const ox = spreadFraction * 80;    // max ±40px horizontal offset at full spread
    const vx = spreadFraction * 200;   // max ±100px/s lateral velocity

    const b = scene.playerBullets.get(scene.player.x + ox, scene.player.y - 50);
    if (!b) continue;
    b.setActive(true).setVisible(true).setScale(BULLET_SCALE);
    b.body.enable = true;

    b.setVelocity(vx, PLAYER.BULLET_SPEED);
    b.setRotation(Math.atan2(vx, -PLAYER.BULLET_SPEED)); // rotate to face travel direction

    b.body.setSize(b.width * 0.4, b.height * 0.6);

    // Damage calculation — preserve crit/pierce logic
    const dmg = scene.playerDamage || 10;
    const critChance = scene.playerCrit || 0.05;
    const isCrit = Math.random() < critChance;
    const pierce = scene.playerPierce || 0;

    b.setData('damage', isCrit ? dmg * 2 : dmg);
    b.setData('isCrit', isCrit);
    b.setData('pierce', pierce);
    b.setData('pierceCount', 0);

    b.update = function () {
      if (this.y < -50) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }

  // Deprecated: spread_shot powerup is superseded by the always-on 3-shot base.
  // The powerup branch is intentionally removed; scene.powerups.has("spread_shot") is now a no-op.

  if (scene.powerups.has("missile")) {
    const target = getClosestEnemy(scene);
    if (target) {
      const m = scene.playerBullets.get(scene.player.x, scene.player.y - 40);
      if (m) {
        m.setActive(true)
          .setVisible(true)
          .setScale(BULLET_SCALE * 0.8)
          .setTint(0xff4444);
        m.body.enable = true;
        const angle = Math.atan2(
          target.y - scene.player.y,
          target.x - scene.player.x,
        );
        m.setVelocity(Math.cos(angle) * 600, Math.sin(angle) * 600);
        m.body.setSize(m.width * 0.4, m.height * 0.6);
        m.update = function () {
          if (
            this.y < -50 ||
            this.y > GAME.HEIGHT + 50 ||
            this.x < -50 ||
            this.x > GAME.WIDTH + 50
          ) {
            this.setActive(false).setVisible(false);
            this.body.enable = false;
          }
        };
      }
    }
  }
  scene.audio.playShoot();
}

export function getClosestEnemy(scene) {
  let closest = null,
    minDist = Infinity;
  scene.enemies.getChildren().forEach((e) => {
    if (!e.active) return;
    const d = Math.abs(e.x - scene.player.x) + Math.abs(e.y - scene.player.y);
    if (d < minDist) {
      minDist = d;
      closest = e;
    }
  });
  if (scene.boss?.active && scene.boss.sprite?.active) {
    const d =
      Math.abs(scene.boss.sprite.x - scene.player.x) +
      Math.abs(scene.boss.sprite.y - scene.player.y);
    if (d < minDist) closest = scene.boss.sprite;
  }
  return closest;
}

export function triggerVictory(scene) {
  scene.isGameOver = true;
  scene.audio.stopMusic();
  scene.scoreManager.waveReached = scene.waveManager.currentWave;
  scene.time.delayedCall(2000, () => {
    const breakdown = scene.scoreManager.getBreakdown();
    scene.scene.start("Results", {
      breakdown,
      seed: scene.registry.get("seed"),
      victory: true,
      loadout: scene.upgradeManager?.getLoadout?.() ?? null,
    });
  });
}

export function playerDeath(scene) {
  scene.isGameOver = true;
  scene.voice?.fireChatter('player_killed');
  scene.player.setVisible(false);
  scene.player.body.enable = false;
  scene.exhaust.setVisible(false);
  if (scene._flickerTween) {
    scene._flickerTween.stop();
    scene._flickerTween = null;
    scene.player.setAlpha(1);
  }
  if (scene._smokeEmitter) {
    scene._smokeEmitter.destroy();
    scene._smokeEmitter = null;
  }
  scene.audio.stopMusic();
  scene.scoreManager.waveReached = scene.waveManager.currentWave;
  scene.explosions.play(
    scene.player.x,
    scene.player.y,
    "player_explosion",
    7,
    0.15,
  );
  scene.cameras.main.shake(400, 0.015);
  scene.time.delayedCall(2000, () => {
    const breakdown = scene.scoreManager.getBreakdown();
    scene.scene.start("Results", {
      breakdown,
      seed: scene.registry.get("seed"),
      loadout: scene.upgradeManager?.getLoadout?.() ?? null,
    });
  });
}
