// AAXBossAttacks coordinates are camera.worldView-relative (Phase 22).
// GAME import removed — all positioning uses camera.worldView read fresh each frame.
import { applyEnemyBulletGlow } from '../utils/CombatUtils.js';

export function resetAAXPooledBullet(bullet) {
  const oldTimer = bullet?.getData?.('_aaxAnimTimer');
  const oldRegistry = bullet?.getData?.('_aaxAnimRegistry');
  if (oldTimer && !oldRegistry?.cancel?.(oldTimer)) oldTimer.remove?.(false);
  bullet?.setData?.('_aaxAnimTimer', null);
  bullet?.setData?.('_aaxAnimRegistry', null);
  const generation = (bullet?.getData?.('_aaxGeneration') || 0) + 1;
  bullet?.setData?.('_aaxGeneration', generation);
  return generation;
}

export function trackAAXBulletAnimation(scene, bullet, delay, step) {
  const generation = bullet.getData?.('_aaxGeneration') || resetAAXPooledBullet(bullet);
  let timer;
  const callback = () => {
    if (!bullet.active || bullet.getData?.('_aaxGeneration') !== generation || bullet.getData?.('_aaxAnimTimer') !== timer) {
      cancelAAXBulletAnimation(bullet, timer);
      return;
    }
    step();
  };
  timer = scene.resources?.addEvent?.({ delay, loop: true, callback }, 'gameplay')
    ?? scene.time.addEvent({ delay, loop: true, callback });
  bullet.setData?.('_aaxAnimTimer', timer);
  bullet.setData?.('_aaxAnimRegistry', scene.resources ?? null);
  return timer;
}

export function cancelAAXBulletAnimation(bullet, expectedTimer = null) {
  const timer = bullet?.getData?.('_aaxAnimTimer');
  if (!timer || (expectedTimer && timer !== expectedTimer)) return false;
  const registry = bullet.getData?.('_aaxAnimRegistry');
  if (!registry?.cancel?.(timer)) timer.remove?.(false);
  bullet.setData?.('_aaxAnimTimer', null);
  bullet.setData?.('_aaxAnimRegistry', null);
  return true;
}

function spawnBullet(boss, x, y, angle, speed, scale, tint, animCfg) {
  const b = boss.scene.enemyBullets.get(x, y);
  if (!b) return;
  resetAAXPooledBullet(b);
  b.setActive(true).setVisible(true).setScale(scale);
  // Ludo animated boss projectiles — prefer over CraftPix
  const useLudoMissile = boss.scene.textures.exists('vfx_boss_missile');
  const useLudoLaser = boss.scene.textures.exists('vfx_boss_laser');
  if (animCfg && useLudoMissile) {
    // Use missile sprite for all boss animated projectiles
    b.setTexture('vfx_boss_missile', 0).clearTint().setScale(0.12);
    b.setRotation(angle + Math.PI / 2);
    let mf = 0;
    trackAAXBulletAnimation(boss.scene, b, 70, () => {
      mf = (mf + 1) % 36;
      b.setFrame(mf);
    });
  } else if (!animCfg && useLudoLaser) {
    // Use laser sprite for non-animated (simple) boss bullets
    b.setTexture('vfx_boss_laser', 0).clearTint().setScale(0.10);
    b.setBlendMode(Phaser.BlendModes.ADD);
    b.setRotation(angle + Math.PI / 2);
    let lf = 0;
    trackAAXBulletAnimation(boss.scene, b, 70, () => {
      lf = (lf + 1) % 36;
      b.setFrame(lf);
    });
  } else if (animCfg && boss.scene.textures.exists(`${animCfg.prefix}_0`)) {
    // CraftPix animated missile sprite fallback — cycle through frames
    b.setTexture(`${animCfg.prefix}_0`).clearTint();
    if (animCfg.tint) b.setTint(animCfg.tint);
    b.setRotation(angle + Math.PI / 2);
    let af = 0;
    trackAAXBulletAnimation(boss.scene, b, 60, () => {
      af = (af + 1) % animCfg.frames;
      b.setTexture(`${animCfg.prefix}_${af}`);
    });
  } else {
    b.setTintFill(tint);
  }
  applyEnemyBulletGlow(b);
  b.body.enable = true;
  b.setData('damage', 25); // boss bullet damage
  b.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
  b.body.setSize(b.width * 0.5, b.height * 0.5);
  const bScene = boss.scene;
  b.update = function () {
    // Cleanup bullets that leave camera viewport + 300px padding
    const bwv = bScene.cameras.main.worldView;
    if (
      this.y > bwv.y + bwv.height + 300 ||
      this.y < bwv.y - 300 ||
      this.x < bwv.x - 300 ||
      this.x > bwv.x + bwv.width + 300
    ) {
      this.setActive(false).setVisible(false);
      this.body.enable = false;
      cancelAAXBulletAnimation(this);
    }
  };
}

// ---------------------------------------------------------------------------
// Phase 1 rhythm cycle — 5-second repeating sequence (tightened from 6s):
//   0-1200ms  : Laser Cross
//   1200-2000 : Mouth Spread x2 (350ms apart)
//   2000-2800 : brief gap
//   2800-3400 : Dive telegraph requested
//   3400-5000 : Dive execution (managed by _updateDive in AAXBoss.js)
//   5000ms    : reset
// ---------------------------------------------------------------------------
export function updateAttackCycleP1(boss, delta) {
  if (boss._isPhase2 || boss.hornModeActive) return;
  boss._rhythmTimer = (boss._rhythmTimer || 0) + delta;
  const t = boss._rhythmTimer;

  if (t < 1200) {
    if (!boss._laserFired) {
      boss._laserFired = true;
      fireLasers(boss);
    }
  } else if (t < 2000) {
    boss._laserFired = false;
    if (!boss._mouthFired1) {
      boss._mouthFired1 = true;
      fireMouthSpread(boss);
    }
    if (t > 1550 && !boss._mouthFired2) {
      boss._mouthFired2 = true;
      fireMouthSpread(boss);
    }
  } else if (t < 2800) {
    boss._mouthFired1 = false;
    boss._mouthFired2 = false;
  } else if (t < 3400) {
    if (!boss._diveTelegraphed) {
      boss._diveTelegraphed = true;
      boss._rhythmDiveRequested = true;
    }
  } else if (t < 5000) {
    // dive executing — driven by _updateDive
  } else {
    // reset cycle
    boss._rhythmTimer = 0;
    boss._laserFired = false;
    boss._mouthFired1 = false;
    boss._mouthFired2 = false;
    boss._diveTelegraphed = false;
    boss._diveStarted = false;
    // Phase 12: increment cycle counter; spawn orbitals after 2nd cycle
    boss._alexCycleCount = (boss._alexCycleCount || 0) + 1;
    if (boss._alexCycleCount === 2 && !boss._alexOrbitalsSpawned) {
      boss._spawnAlexOrbitals(4);
    }
  }
}

// ---------------------------------------------------------------------------
// Phase 2 rhythm cycle — 4-second cycle (tightened from 5s):
//   Dual Laser Cross at 800ms, Mouth x2 + Horn Beam at 1200-1800ms,
//   Dive telegraph at 2200ms, reset at 4000ms.
//   Spiral Burst every 2800ms independently, Scream Blast every 6s.
// ---------------------------------------------------------------------------
export function updateAttackCycleP2(boss, delta) {
  if (!boss._isPhase2) return;
  boss._rhythmTimer = (boss._rhythmTimer || 0) + delta;
  boss._p2SpiralTimer = (boss._p2SpiralTimer || 0) + delta;
  boss._p2ScreamTimer = (boss._p2ScreamTimer || 0) + delta;
  const t = boss._rhythmTimer;

  if (t < 800) {
    if (!boss._laserFired) {
      boss._laserFired = true;
      fireDualLaserCross(boss);
    }
  } else if (t < 1200) {
    boss._laserFired = false;
  } else if (t < 1800) {
    // Mouth Spread x2
    if (!boss._mouthFired1) {
      boss._mouthFired1 = true;
      fireMouthSpread(boss);
    }
    if (t > 1500 && !boss._mouthFired2) {
      boss._mouthFired2 = true;
      fireMouthSpread(boss);
    }
    // Horn Beam fires at start of mouth window
    if (!boss._hornBeamFired) {
      boss._hornBeamFired = true;
      fireHornBeam(boss);
    }
  } else if (t < 2200) {
    boss._mouthFired1 = false;
    boss._mouthFired2 = false;
    boss._hornBeamFired = false;
  } else if (t < 2800) {
    // Dive telegraph
    if (!boss._diveTelegraphed) {
      boss._diveTelegraphed = true;
      boss._rhythmDiveRequested = true;
    }
  } else if (t < 4000) {
    // dive executing
  } else {
    // reset cycle — 4-second cycle
    boss._rhythmTimer = 0;
    boss._laserFired = false;
    boss._mouthFired1 = false;
    boss._mouthFired2 = false;
    boss._diveTelegraphed = false;
    boss._diveStarted = false;
    boss._hornBeamFired = false;
    boss._p2CycleCount = (boss._p2CycleCount || 0) + 1;
  }

  // Spiral Burst every 2800ms independently
  if (boss._p2SpiralTimer > 2800) {
    boss._p2SpiralTimer = 0;
    fireSpiralBurst(boss);
  }

  // Scream Blast every 6s
  if (boss._p2ScreamTimer > 6000) {
    boss._p2ScreamTimer = 0;
    fireScreamBlast(boss);
  }
}

// ---------------------------------------------------------------------------
// Phase 12: Dual Laser Cross — fires left+right laser beams simultaneously
// plus a horizontal fan sweep for cross-pattern coverage.
// ---------------------------------------------------------------------------
export function fireDualLaserCross(boss) {
  if (!boss.sprite?.active) return;
  // First laser beam pair
  fireLasers(boss);
  // Second laser beam pair 50ms later (staggered visual, not double-same-frame cost)
  boss.scene.time.delayedCall(50, () => {
    if (boss.active) fireLasers(boss);
  });
  // Horizontal sweep: 3-bullet downward fan centered at boss
  const cx = boss.sprite.x;
  const cy = boss.sprite.y + 80;
  const speed = 400;
  for (let i = 0; i < 3; i++) {
    const vx = (i - 1) * 200; // -200, 0, +200 — angled spread
    const b = boss.scene.enemyBullets.get(cx + vx * 0.1, cy);
    if (!b) continue;
    b.setActive(true).setVisible(true).setScale(0.35).setTintFill(0xff2200);
    applyEnemyBulletGlow(b);
    b.body.enable = true;
    b.setData('damage', 25); // boss jaw cannon damage
    b.setVelocity(vx, speed);
    b.body.setSize(b.width * 0.5, b.height * 0.5);
    const mScene = boss.scene;
    b.update = function () {
      const mwv = mScene.cameras.main.worldView;
      if (this.y > mwv.y + mwv.height + 300 || this.x < mwv.x - 300 || this.x > mwv.x + mwv.width + 300) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }
}

export function fireLasers(boss) {
  if (!boss.sprite?.active) return;
  boss.scene.audio?.playBossLaser?.();
  boss.pauseMovement();
  const hw = boss.sprite.displayWidth * 0.5;
  const hh = boss.sprite.displayHeight * 0.5;
  const eyeL = { x: boss.sprite.x - hw * 0.30, y: boss.sprite.y + hh * 0.04 };
  const eyeR = { x: boss.sprite.x + hw * 0.30, y: boss.sprite.y + hh * 0.04 };

  // Laser sprite overlays at eye origins (boss01_laser_0-9, 10 frames)
  // These track the boss position each frame
  const laserSpriteKey = 'boss01_laser_0';
  if (boss.scene.textures.exists(laserSpriteKey)) {
    const eyeOffsets = [
      { xMul: -0.30, yMul: 0.04 },
      { xMul:  0.30, yMul: 0.04 },
    ];
    for (const offset of eyeOffsets) {
      const initX = boss.sprite.x + boss.sprite.displayWidth * 0.5 * offset.xMul;
      const initY = boss.sprite.y + boss.sprite.displayHeight * 0.5 * offset.yMul;
      const ls = boss.scene.add.image(initX, initY, laserSpriteKey)
        .setScale(0.15).setDepth(16).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.8);
      let lsFrame = 0;
      const lsTimer = boss.scene.time.addEvent({
        delay: 60, repeat: 9,
        callback: () => {
          lsFrame++;
          if (lsFrame >= 10 || !ls.active) { ls.destroy(); lsTimer.destroy(); return; }
          ls.setTexture(`boss01_laser_${lsFrame}`);
          // Track boss position
          ls.setPosition(
            boss.sprite.x + boss.sprite.displayWidth * 0.5 * offset.xMul,
            boss.sprite.y + boss.sprite.displayHeight * 0.5 * offset.yMul,
          );
        },
      });
    }
  }

  const g = boss.scene.add.graphics().setDepth(15);
  const laser = { graphics: g, eyeL, eyeR, length: 0, done: false };
  boss.activeLasers.push(laser);

  // Laser length covers full viewport height + margin
  const laserWv = boss.scene.cameras.main.worldView;
  boss.scene.tweens.add({
    targets: laser,
    length: laserWv.height + 100,
    duration: boss.phase >= 4 ? 280 : 400,
    ease: "Quad.easeIn",
    onUpdate: () => {
      g.clear();
      const maxLen = boss.scene.cameras.main.worldView.height + 100;
      const progress = laser.length / maxLen;

      // Recalculate eye positions each frame so beams follow boss movement
      const curHW = boss.sprite.displayWidth * 0.5;
      const curHH = boss.sprite.displayHeight * 0.5;
      const curEyeL = { x: boss.sprite.x - curHW * 0.30, y: boss.sprite.y + curHH * 0.04 };
      const curEyeR = { x: boss.sprite.x + curHW * 0.30, y: boss.sprite.y + curHH * 0.04 };

      for (const eye of [curEyeL, curEyeR]) {
        // Wide outer glow
        g.lineStyle(24, 0xff6600, 0.12);
        g.beginPath();
        g.moveTo(eye.x, eye.y);
        g.lineTo(eye.x, eye.y + laser.length);
        g.strokePath();

        // Medium glow
        g.lineStyle(14, 0xff3300, 0.3);
        g.beginPath();
        g.moveTo(eye.x, eye.y);
        g.lineTo(eye.x, eye.y + laser.length);
        g.strokePath();

        // Core beam
        g.lineStyle(6, 0xff2200, 0.9);
        g.beginPath();
        g.moveTo(eye.x, eye.y);
        g.lineTo(eye.x, eye.y + laser.length);
        g.strokePath();

        // Inner core
        g.lineStyle(2, 0xffcc00, 1.0);
        g.beginPath();
        g.moveTo(eye.x, eye.y);
        g.lineTo(eye.x, eye.y + laser.length);
        g.strokePath();

        // Eye flash (fades as laser extends)
        const flashAlpha = 0.6 * (1 - progress);
        if (flashAlpha > 0.01) {
          g.fillStyle(0xffff00, flashAlpha);
          g.fillCircle(eye.x, eye.y, 8 + 4 * (1 - progress));
        }
      }
    },
    onComplete: () => {
      boss.scene.time.delayedCall(80, () => {
        boss.scene.tweens.add({
          targets: g,
          alpha: 0,
          duration: 200,
          onComplete: () => {
            g.destroy();
            laser.done = true;
            boss.resumeMovement();
          },
        });
      });
    },
  });
}

export function fireMouthSpread(boss) {
  if (!boss.sprite?.active) return;
  boss.scene.audio?.playBossJawCannon?.();
  const mx = boss.sprite.x;
  const my = boss.sprite.y + boss.sprite.displayHeight * 0.25;
  const speed = boss.phase >= 4 ? 500 : 400;
  const missileAnim = { prefix: 'cp_missile1_fly', frames: 10, tint: 0xff6600 };
  for (let i = 0; i < 5; i++) {
    const deg = -30 + i * 15;
    spawnBullet(
      boss,
      mx,
      my,
      Math.PI / 2 + (deg * Math.PI) / 180,
      speed,
      0.22,
      0xff4400,
      missileAnim,
    );
  }
}

export function fireSpiralBurst(boss) {
  if (!boss.sprite?.active) return;
  boss.scene.audio?.playBossBombardment?.();
  const cx = boss.sprite.x,
    cy = boss.sprite.y;
  const speed = boss.phase >= 4 ? 440 : 340;
  const missileAnim = { prefix: 'cp_missile2_fly', frames: 10, tint: 0xffcc44 };
  for (let i = 0; i < 8; i++) {
    spawnBullet(
      boss,
      cx,
      cy,
      boss.spiralAngle + (i / 8) * Math.PI * 2,
      speed,
      0.18,
      0xffaa00,
      missileAnim,
    );
  }
  boss.spiralAngle += Math.PI / 12;
}

export function fireScreamBlast(boss) {
  if (!boss.sprite?.active) return;
  boss.scene.audio?.playBossScream?.();
  const cx = boss.sprite.x,
    cy = boss.sprite.y;
  for (let i = 0; i < 16; i++) {
    spawnBullet(boss, cx, cy, (i / 16) * Math.PI * 2, 420, 0.4, 0xff0000);
  }
  boss.scene.cameras.main.shake(150, 0.008);
}

// Bullet curtain — dense wall with safe gaps (forces precise dodging)
export function fireBulletCurtain(boss, rows = 2) {
  if (!boss.sprite?.active) return;
  boss.scene.audio?.playBossBombardment?.();
  const columns = 12;
  const speed = 280;

  for (let row = 0; row < rows; row++) {
    const safeCol1 = Math.floor(boss.random() * columns);
    const safeCol2 = (safeCol1 + 3 + Math.floor(boss.random() * 5)) % columns;

    boss.scene.time.delayedCall(row * 500, () => {
      if (!boss.sprite?.active) return;
      // Read camera fresh — it may have moved since fire
      const curtWv = boss.scene.cameras.main.worldView;
      const cw = curtWv.width / columns;
      for (let col = 0; col < columns; col++) {
        if (col === safeCol1 || col === safeCol2) continue;
        const bx = curtWv.x + cw * 0.5 + col * cw;
        const by = boss.sprite.y + 80;
        spawnBullet(boss, bx, by, Math.PI / 2, speed, 0.18, 0xff6600);
      }
    });
  }
}

// Laser sweep — horizontal beam that sweeps across the screen
export function fireLaserSweep(boss, direction = 1) {
  if (!boss.sprite?.active) return;
  boss.scene.audio?.playBossLaser?.();

  const beamY = boss.sprite.y + 60;
  const lsWv = boss.scene.cameras.main.worldView;
  const startX = direction > 0 ? lsWv.x - 40 : lsWv.x + lsWv.width + 40;
  const endX = direction > 0 ? lsWv.x + lsWv.width + 40 : lsWv.x - 40;

  // Telegraph — world-space, covers full viewport width
  const telegraph = boss.scene.add.graphics().setDepth(14);
  telegraph.fillStyle(0xff2200, 0.12);
  telegraph.fillRect(lsWv.x, beamY - 30, lsWv.width, 60);
  telegraph.lineStyle(2, 0xff2200, 0.6);
  telegraph.lineBetween(lsWv.x, beamY - 30, lsWv.x + lsWv.width, beamY - 30);
  telegraph.lineBetween(lsWv.x, beamY + 30, lsWv.x + lsWv.width, beamY + 30);

  boss.scene.time.delayedCall(350, () => {
    telegraph.destroy();
    if (!boss.sprite?.active) return;

    const beam = { x: startX, graphics: boss.scene.add.graphics().setDepth(15) };
    boss.scene.tweens.add({
      targets: beam,
      x: endX,
      duration: 1000,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        beam.graphics.clear();
        const by2 = boss.sprite?.active ? boss.sprite.y + 60 : beamY;
        const bxWv = boss.scene.cameras.main.worldView;
        const bossX = boss.sprite?.active ? boss.sprite.x : bxWv.x + bxWv.width / 2;

        beam.graphics.lineStyle(28, 0xff4400, 0.15);
        beam.graphics.beginPath(); beam.graphics.moveTo(bossX, by2); beam.graphics.lineTo(beam.x, by2); beam.graphics.strokePath();
        beam.graphics.lineStyle(14, 0xff2200, 0.35);
        beam.graphics.beginPath(); beam.graphics.moveTo(bossX, by2); beam.graphics.lineTo(beam.x, by2); beam.graphics.strokePath();
        beam.graphics.lineStyle(5, 0xffcc00, 0.9);
        beam.graphics.beginPath(); beam.graphics.moveTo(bossX, by2); beam.graphics.lineTo(beam.x, by2); beam.graphics.strokePath();

        // Damage check
        const player = boss.scene.player;
        if (player?.active && !boss.scene.godMode && !boss.scene.isInvulnerable) {
          const minBX = Math.min(bossX, beam.x);
          const maxBX = Math.max(bossX, beam.x);
          if (player.x >= minBX - 20 && player.x <= maxBX + 20 && Math.abs(player.y - by2) < 35) {
            boss.scene.damagePlayer(25, 'bossLaserSweep');
          }
        }
      },
      onComplete: () => {
        boss.scene.tweens.add({
          targets: beam.graphics, alpha: 0, duration: 150,
          onComplete: () => beam.graphics.destroy(),
        });
      },
    });
  });
}

// Phase 2 only — two converging slow bullet streams from horn tips
export function fireHornBeam(boss) {
  if (!boss.sprite?.active) return;
  boss.scene.audio?.playBossHornBeam?.();
  const scene = boss.scene;
  const hornL = { x: boss.sprite.x - 80, y: boss.sprite.y + 60 };
  const hornR = { x: boss.sprite.x + 80, y: boss.sprite.y + 60 };

  const missileAnim = { prefix: 'cp_missile3_fly', frames: 10, tint: 0xcc66ff };
  for (let i = 0; i < 5; i++) {
    scene.time.delayedCall(i * 150, () => {
      if (!boss.sprite?.active) return;
      // Recalculate horn positions from current boss position each salvo
      const curHornL = { x: boss.sprite.x - 80, y: boss.sprite.y + 60 };
      const curHornR = { x: boss.sprite.x + 80, y: boss.sprite.y + 60 };
      // Convergence point: 85% down the viewport, ±80px from viewport center
      const hbWv = boss.scene.cameras.main.worldView;
      const convY = hbWv.y + hbWv.height * 0.85;
      const convCX = hbWv.x + hbWv.width / 2;
      // Left horn converges slightly right of center
      const angleL = Math.atan2(convY - curHornL.y, convCX + 80 - curHornL.x);
      spawnBullet(boss, curHornL.x, curHornL.y, angleL, 380, 0.22, 0xaa00ff, missileAnim);
      // Right horn converges slightly left of center
      const angleR = Math.atan2(convY - curHornR.y, convCX - 80 - curHornR.x);
      spawnBullet(boss, curHornR.x, curHornR.y, angleR, 380, 0.22, 0xaa00ff, missileAnim);
    });
  }
}
