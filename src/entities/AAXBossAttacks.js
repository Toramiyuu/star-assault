import { GAME } from "../config/constants.js";

function spawnBullet(boss, x, y, angle, speed, scale, tint) {
  const b = boss.scene.enemyBullets.get(x, y);
  if (!b) return;
  b.setActive(true).setVisible(true).setScale(scale).setTintFill(tint);
  b.body.enable = true;
  b.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
  b.body.setSize(b.width * 0.5, b.height * 0.5);
  b.update = function () {
    if (
      this.y > GAME.HEIGHT + 60 ||
      this.y < -60 ||
      this.x < -60 ||
      this.x > GAME.WIDTH + 60
    ) {
      this.setActive(false).setVisible(false);
      this.body.enable = false;
    }
  };
}

// ---------------------------------------------------------------------------
// Phase 1 rhythm cycle — 8-second repeating sequence:
//   0-2500ms  : Laser Cross
//   2500-3000 : gap
//   3000-3800 : Mouth Spread x2 (400ms apart)
//   3800-5000 : gap
//   5000-5800 : Dive telegraph requested
//   5800-8000 : Dive execution (managed by _updateDive in AAXBoss.js)
//   8000ms    : reset
// ---------------------------------------------------------------------------
export function updateAttackCycleP1(boss, delta) {
  if (boss._isPhase2 || boss.hornModeActive) return;
  boss._rhythmTimer = (boss._rhythmTimer || 0) + delta;
  const t = boss._rhythmTimer;

  if (t < 2500) {
    if (!boss._laserFired) {
      boss._laserFired = true;
      fireLasers(boss);
    }
  } else if (t < 3000) {
    boss._laserFired = false;
  } else if (t < 3800) {
    if (!boss._mouthFired1) {
      boss._mouthFired1 = true;
      fireMouthSpread(boss);
    }
    if (t > 3400 && !boss._mouthFired2) {
      boss._mouthFired2 = true;
      fireMouthSpread(boss);
    }
  } else if (t < 5000) {
    boss._mouthFired1 = false;
    boss._mouthFired2 = false;
  } else if (t < 5800) {
    if (!boss._diveTelegraphed) {
      boss._diveTelegraphed = true;
      boss._rhythmDiveRequested = true;
    }
  } else if (t < 8000) {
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
// Phase 2 rhythm cycle — 6-second cycle (Phase 12: tightened from 8200ms to 6000ms):
//   Dual Laser Cross at 1750ms, Mouth x2 + Horn Beam at 2000-2800ms,
//   Dive telegraph at 3600ms, reset at 6000ms.
//   Spiral Burst every 5000ms independently, Scream Blast every 3 cycles.
// ---------------------------------------------------------------------------
export function updateAttackCycleP2(boss, delta) {
  if (!boss._isPhase2) return;
  boss._rhythmTimer = (boss._rhythmTimer || 0) + delta;
  boss._p2SpiralTimer = (boss._p2SpiralTimer || 0) + delta;
  boss._p2ScreamTimer = (boss._p2ScreamTimer || 0) + delta;
  const t = boss._rhythmTimer;

  // Phase 12: Dual Laser Cross fires faster
  if (t < 1750) {
    if (!boss._laserFired) {
      boss._laserFired = true;
      fireDualLaserCross(boss);
    }
  } else if (t < 2000) {
    boss._laserFired = false;
  } else if (t < 2800) {
    // Mouth Spread x2
    if (!boss._mouthFired1) {
      boss._mouthFired1 = true;
      fireMouthSpread(boss);
    }
    if (t > 2400 && !boss._mouthFired2) {
      boss._mouthFired2 = true;
      fireMouthSpread(boss);
    }
    // Horn Beam fires at start of mouth window
    if (!boss._hornBeamFired) {
      boss._hornBeamFired = true;
      fireHornBeam(boss);
    }
  } else if (t < 3600) {
    boss._mouthFired1 = false;
    boss._mouthFired2 = false;
    boss._hornBeamFired = false;
  } else if (t < 4400) {
    // Dive telegraph
    if (!boss._diveTelegraphed) {
      boss._diveTelegraphed = true;
      boss._rhythmDiveRequested = true;
    }
  } else if (t < 6000) {
    // dive executing
  } else {
    // reset cycle — 6-second cycle
    boss._rhythmTimer = 0;
    boss._laserFired = false;
    boss._mouthFired1 = false;
    boss._mouthFired2 = false;
    boss._diveTelegraphed = false;
    boss._diveStarted = false;
    boss._hornBeamFired = false;
    boss._p2CycleCount = (boss._p2CycleCount || 0) + 1;
  }

  // Spiral Burst every 5000ms independently
  if (boss._p2SpiralTimer > 5000) {
    boss._p2SpiralTimer = 0;
    fireSpiralBurst(boss);
  }

  // Scream Blast every 3 cycles
  if (boss._p2ScreamTimer > 15000) {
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
  const speed = 300;
  for (let i = 0; i < 3; i++) {
    const vx = (i - 1) * 200; // -200, 0, +200 — angled spread
    const b = boss.scene.enemyBullets.get(cx + vx * 0.1, cy);
    if (!b) continue;
    b.setActive(true).setVisible(true).setScale(0.35).setTintFill(0xff2200);
    b.body.enable = true;
    b.setVelocity(vx, speed);
    b.body.setSize(b.width * 0.5, b.height * 0.5);
    b.update = function () {
      if (this.y > GAME.HEIGHT + 60 || this.x < -60 || this.x > GAME.WIDTH + 60) {
        this.setActive(false).setVisible(false);
        this.body.enable = false;
      }
    };
  }
}

export function fireLasers(boss) {
  if (!boss.sprite?.active) return;
  boss.pauseMovement();
  const hw = boss.sprite.displayWidth * 0.5;
  const hh = boss.sprite.displayHeight * 0.5;
  const eyeL = { x: boss.sprite.x - hw * 0.30, y: boss.sprite.y + hh * 0.04 };
  const eyeR = { x: boss.sprite.x + hw * 0.30, y: boss.sprite.y + hh * 0.04 };

  const g = boss.scene.add.graphics().setDepth(15);
  const laser = { graphics: g, eyeL, eyeR, length: 0, done: false };
  boss.activeLasers.push(laser);

  boss.scene.tweens.add({
    targets: laser,
    length: GAME.HEIGHT + 100,
    duration: boss.phase >= 4 ? 280 : 400,
    ease: "Quad.easeIn",
    onUpdate: () => {
      g.clear();
      const maxLen = GAME.HEIGHT + 100;
      const progress = laser.length / maxLen;

      for (const eye of [eyeL, eyeR]) {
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
  const mx = boss.sprite.x;
  const my = boss.sprite.y + boss.sprite.displayHeight * 0.25;
  const speed = boss.phase >= 4 ? 420 : 300;
  for (let i = 0; i < 5; i++) {
    const deg = -30 + i * 15;
    spawnBullet(
      boss,
      mx,
      my,
      Math.PI / 2 + (deg * Math.PI) / 180,
      speed,
      0.35,
      0xff4400,
    );
  }
}

export function fireSpiralBurst(boss) {
  if (!boss.sprite?.active) return;
  const cx = boss.sprite.x,
    cy = boss.sprite.y;
  const speed = boss.phase >= 4 ? 350 : 250;
  for (let i = 0; i < 8; i++) {
    spawnBullet(
      boss,
      cx,
      cy,
      boss.spiralAngle + (i / 8) * Math.PI * 2,
      speed,
      0.3,
      0xffaa00,
    );
  }
  boss.spiralAngle += Math.PI / 12;
}

export function fireScreamBlast(boss) {
  if (!boss.sprite?.active) return;
  const cx = boss.sprite.x,
    cy = boss.sprite.y;
  for (let i = 0; i < 16; i++) {
    spawnBullet(boss, cx, cy, (i / 16) * Math.PI * 2, 350, 0.4, 0xff0000);
  }
  boss.scene.cameras.main.shake(150, 0.008);
}

// Phase 2 only — two converging slow bullet streams from horn tips
export function fireHornBeam(boss) {
  if (!boss.sprite?.active) return;
  const scene = boss.scene;
  const hornL = { x: boss.sprite.x - 80, y: boss.sprite.y + 60 };
  const hornR = { x: boss.sprite.x + 80, y: boss.sprite.y + 60 };

  for (let i = 0; i < 5; i++) {
    scene.time.delayedCall(i * 150, () => {
      if (!boss.sprite?.active) return;
      // Left horn converges slightly right of center
      const angleL = Math.atan2(GAME.HEIGHT * 0.85 - hornL.y, 540 + 80 - hornL.x);
      spawnBullet(boss, hornL.x, hornL.y, angleL, 280, 0.35, 0xaa00ff);
      // Right horn converges slightly left of center
      const angleR = Math.atan2(GAME.HEIGHT * 0.85 - hornR.y, 540 - 80 - hornR.x);
      spawnBullet(boss, hornR.x, hornR.y, angleR, 280, 0.35, 0xaa00ff);
    });
  }
}
