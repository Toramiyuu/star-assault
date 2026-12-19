import { WORLD, PLAYER } from "../config/constants.js";
import { DebugLogger } from "../systems/DebugLogger.js";
import { SceneTransitionManager } from "../systems/SceneTransitionManager.js";
import { CameraFXManager } from "../systems/CameraFXManager.js";
import { resetPooledWeaponBullet } from "../utils/WeaponBulletPool.js";
import { createCombatId, registerPlayerAttack, resolvePlayerDamage } from "../systems/CombatResolver.js";
import { getRunStream } from "../systems/RunRngService.js";

const BULLET_SCALE = 0.08;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function createPlayer(scene) {
  // Read initial texture/scale from ship evolution config (defaults to LV1)
  const shipCfg = scene.shipEvolution?.getConfig();
  const playerTexture = shipCfg?.textureKey || 'cp_player';
  const playerScale = shipCfg?.scale || 0.1;

  // Spawn at world center with +200 Y offset for fly-in tween — Phase 15 WORLD-02
  scene.player = scene.physics.add.image(WORLD.CENTER_X, WORLD.CENTER_Y + 200, playerTexture);
  scene.player.setTint(0xdddddd);  // Silver-white hero tint (not 0xffffff — avoids fully white wash)
  scene.player.setScale(playerScale).setCollideWorldBounds(true).setDepth(10);

  // Subtle blue ambient glow — player pops against dark starfield (VFX-02)
  // preFX is WebGL-only; guard prevents crash on Canvas renderer fallback
  if (scene.player.preFX) {
    scene._playerGlowFx = scene.player.preFX.addGlow(0x4488ff, 2, 0, false, 0.1, 12);
  }

  // Phase 24: Persistent 2px cyan outline via rexOutlinePipeline (VFX-09)
  // Keeps the player ship readable even in heavy particle/explosion chaos.
  // Pipeline-level effect stacks with preFX glow — no conflict.
  const outlinePlugin = scene.plugins.get('rexOutlinePipeline');
  if (outlinePlugin) {
    outlinePlugin.add(scene.player, {
      thickness: 2,
      outlineColor: 0x44ccff,
      quality: 0.1,
    });
  }

  scene.lastShiftPress = 0;
  scene.blinkOnCooldown = false;
  scene._wasBoosting = false;
  scene._wasDrifting = false;
  scene.player.body.setSize(
    scene.player.width * 0.6,
    scene.player.height * 0.7,
  );
  scene.player.body.setDrag(300);
  scene.player.body.setMaxVelocity(280);
  scene.exhaustFrame = 0;
  scene.exhaustTimer = 0;
  const initialExhOffset = 60 * (playerScale / 0.1); // Calculate initial offset
  scene.exhaust = scene.add.image(
    scene.player.x - Math.sin(scene.player.rotation) * initialExhOffset,
    scene.player.y + Math.cos(scene.player.rotation) * initialExhOffset,
    'cp_player_exh_0'
  );
  scene.exhaust.setScale(playerScale * 0.8).setDepth(9).setBlendMode(Phaser.BlendModes.ADD);

  // PART-03: Thrust trail — continuous blue-to-white particles behind ship.
  // Complements the existing exhaust sprite with physics-based particles.
  // Frequency scales with movement speed (updated per-frame in updateExhaust).
  if (scene.particles) {
    scene._thrustEmitter = scene.particles.continuous(
      scene.player.x, scene.player.y,
      {
        texture: 'particle_soft',
        lifespan: { min: 200, max: 400 },
        speed: { min: 30, max: 80 },
        scale: { start: 0.15, end: 0 },
        alpha: { start: 0.7, end: 0 },
        tint: [0x4488ff, 0x88ccff, 0xffffff],
        frequency: 100,   // Idle frequency; updated per-frame in updateExhaust()
        quantity: 1,
        angle: { min: 80, max: 100 },  // Default: pointing down (ship faces up)
      }
    );
    if (scene._thrustEmitter) {
      scene._thrustEmitter.setDepth(8); // Behind player (depth 10) and smoke (depth 9)
    }
  }

  // HP/Shield bars below player (canvas-drawn, not DOM)
  scene._playerBarGfx = scene.add.graphics().setDepth(11);

  // Aim direction indicator (green chevron)
  scene._aimGfx = scene.add.graphics().setDepth(11);

  // Motion trail: spawn afterimage every 30ms for smooth ghosting effect
  scene._trailTimer = scene.time.addEvent({
    delay: 30,
    loop: true,
    callback: () => {
      if (!scene.player?.active || scene.isGameOver) return;
      if (!scene.gameStarted) return;
      // Only spawn trail when moving (velocity magnitude > 10)
      const vx = scene.player.body?.velocity?.x ?? 0;
      const vy = scene.player.body?.velocity?.y ?? 0;
      // Touch-drag movement uses direct position updates, not physics velocity.
      // Fall back to checking whether the player moved since last trail tick.
      const movedByTouch = scene._trailLastX !== undefined &&
        Math.abs(scene.player.x - scene._trailLastX) + Math.abs(scene.player.y - scene._trailLastY) > 2;
      const movedByKeys = Math.sqrt(vx * vx + vy * vy) > 10;
      scene._trailLastX = scene.player.x;
      scene._trailLastY = scene.player.y;
      if (!movedByKeys && !movedByTouch) return;

      const trail = scene.add.image(scene.player.x, scene.player.y, scene.player.texture.key)
        .setScale(scene.player.scale)
        .setRotation(scene.player.rotation)
        .setDepth(scene.player.depth - 1)
        .setAlpha(0.35)
        .setTint(0x44aaff)
        .setBlendMode(Phaser.BlendModes.ADD);
      scene.tweens.add({
        targets: trail,
        alpha: 0,
        duration: 350,
        onComplete: () => { if (trail?.scene) trail.destroy(); },
      });
    },
  });
}

export function updateExhaust(scene, delta) {
  scene.exhaustTimer += delta;
  if (scene.exhaustTimer > 50) {
    scene.exhaustTimer = 0;
    scene.exhaustFrame = (scene.exhaustFrame + 1) % 10;
    scene.exhaust.setTexture(`cp_player_exh_${scene.exhaustFrame}`);
  }
  // Exhaust trails behind the ship — rotates with the ship
  // Ship faces UP at rotation=0. "Behind" is the opposite direction.
  // Behind vector: (-sin(rot), cos(rot)) places exhaust below ship when rot=0,
  // left of ship when rot=PI/2, etc.
  const exhOffset = 60 * (scene.player.scale / 0.1); // extended so exhaust clears the shield glow
  const rot = scene.player.rotation;
  scene.exhaust.setPosition(
    scene.player.x - Math.sin(rot) * exhOffset,
    scene.player.y + Math.cos(rot) * exhOffset,
  );
  scene.exhaust.setScale(scene.player.scale * 0.8);
  scene.exhaust.setRotation(rot);

  if (!scene.gameStarted) {
    scene._thrustPrevX = scene.player.x;
    scene._thrustPrevY = scene.player.y;
    if (scene._thrustEmitter?.scene) {
      scene._thrustEmitter.setPosition(
        scene.player.x - Math.sin(rot) * exhOffset,
        scene.player.y + Math.cos(rot) * exhOffset,
      );
      scene._thrustEmitter.setAngle({ min: 80, max: 100 });
      scene._thrustEmitter.setFrequency(250);
      scene._thrustEmitter.setQuantity(1);
    }
    return;
  }

  // PART-03: Update thrust trail position and intensity per frame.
  // Placed here (not handleInput) because updateExhaust already has
  // the exhaust offset and runs every frame regardless of input method.
  if (scene._thrustEmitter?.scene) {
    // Detect movement via position delta (works for keyboard AND touch/joystick)
    const prevX = scene._thrustPrevX ?? scene.player.x;
    const prevY = scene._thrustPrevY ?? scene.player.y;
    const dx = scene.player.x - prevX;
    const dy = scene.player.y - prevY;
    const speed = Math.sqrt(dx * dx + dy * dy);
    scene._thrustPrevX = scene.player.x;
    scene._thrustPrevY = scene.player.y;

    if (speed > 1) {
      // Moving: particles exhaust opposite to movement, more frequent
      const moveAngle = Math.atan2(dy, dx) * (180 / Math.PI);
      const exhaustAngle = moveAngle + 180; // Opposite to movement
      // Phaser 3.90: setAngle() sets particle emission angle (not setParticleAngle)
      scene._thrustEmitter.setAngle({ min: exhaustAngle - 15, max: exhaustAngle + 15 });
      scene._thrustEmitter.setPosition(
        scene.player.x - (dx / speed) * exhOffset,
        scene.player.y - (dy / speed) * exhOffset,
      );
      // Only set frequency if NOT boosting (boost logic in handleInput overrides this)
      if (!scene.spaceKey?.isDown || (scene.playerBoostHeat || 0) >= (scene.playerBoostMax || 100)) {
        scene._thrustEmitter.setFrequency(20);
        scene._thrustEmitter.setQuantity(2);
      }
    } else {
      // Idle: minimal particles, default behind ship (uses rotation-based offset)
      scene._thrustEmitter.setPosition(
        scene.player.x - Math.sin(rot) * exhOffset,
        scene.player.y + Math.cos(rot) * exhOffset,
      );
      scene._thrustEmitter.setAngle({ min: 80, max: 100 });
      if (!scene.spaceKey?.isDown || (scene.playerBoostHeat || 0) >= (scene.playerBoostMax || 100)) {
        scene._thrustEmitter.setFrequency(100);
        scene._thrustEmitter.setQuantity(1);
      }
    }
  }
}

export function updateAimIndicator(scene) {
  if (!scene._aimGfx || !scene.player?.active) return;
  const gfx = scene._aimGfx;
  gfx.clear();

  // Hide when no enemies on screen
  const hasEnemies = scene.enemies?.getChildren().some(e => e.active);
  if (!hasEnemies) return;

  const px = scene.player.x;
  const py = scene.player.y;
  const angle = scene.aimAngle ?? scene.facingAngle ?? -Math.PI / 2;

  // Outer chevron at 50px
  const d1 = 50;
  const cx1 = px + Math.cos(angle) * d1;
  const cy1 = py + Math.sin(angle) * d1;
  const chevSize = 10;
  const chevAngle = 0.5; // half-angle of chevron spread

  gfx.lineStyle(3, 0x44ff44, 0.7);
  gfx.beginPath();
  gfx.moveTo(
    cx1 + Math.cos(angle + Math.PI - chevAngle) * chevSize,
    cy1 + Math.sin(angle + Math.PI - chevAngle) * chevSize
  );
  gfx.lineTo(cx1, cy1);
  gfx.lineTo(
    cx1 + Math.cos(angle + Math.PI + chevAngle) * chevSize,
    cy1 + Math.sin(angle + Math.PI + chevAngle) * chevSize
  );
  gfx.strokePath();

  // Inner chevron at 38px (smaller, dimmer)
  const d2 = 38;
  const cx2 = px + Math.cos(angle) * d2;
  const cy2 = py + Math.sin(angle) * d2;
  const chevSize2 = 7;

  gfx.lineStyle(2, 0x44ff44, 0.4);
  gfx.beginPath();
  gfx.moveTo(
    cx2 + Math.cos(angle + Math.PI - chevAngle) * chevSize2,
    cy2 + Math.sin(angle + Math.PI - chevAngle) * chevSize2
  );
  gfx.lineTo(cx2, cy2);
  gfx.lineTo(
    cx2 + Math.cos(angle + Math.PI + chevAngle) * chevSize2,
    cy2 + Math.sin(angle + Math.PI + chevAngle) * chevSize2
  );
  gfx.strokePath();
}

// ── Bar width scales with max stat — grows from BASE_BAR_W to MAX_BAR_W ──
// Base values match PlayerStats DEFAULTS; cap matches PlayerStats CAPS.
const BASE_BAR_W  = 80;
const MAX_BAR_W   = 160;
const BASE_HP     = 100;
const BASE_SHIELD = 50;
const STAT_CAP    = 500;

function dynamicBarW(currentMax, baseMax) {
  if (currentMax <= baseMax) return BASE_BAR_W;
  const t = Math.min((currentMax - baseMax) / (STAT_CAP - baseMax), 1);
  return Math.round(BASE_BAR_W + (MAX_BAR_W - BASE_BAR_W) * t);
}

export function updatePlayerBars(scene) {
  if (!scene._playerBarGfx || !scene.player?.active) return;
  const gfx = scene._playerBarGfx;
  gfx.clear();

  const px = scene.player.x;
  const py = scene.player.y + 55 * (scene.player.scale / 0.1);
  const barH  = 6;
  const radius = 3;
  const gap   = 3;

  // Shield bar (blue) — only draw if player has shield
  const shieldMax = scene.playerShield || 0;
  if (shieldMax > 0) {
    const shieldCur = Math.max(0, Math.min(scene.playerShieldCurrent || 0, shieldMax));
    const sRatio  = shieldCur / shieldMax;
    const sBarW   = dynamicBarW(shieldMax, BASE_SHIELD);
    const sx      = px - sBarW / 2;

    gfx.fillStyle(0x000000, 0.6);
    gfx.fillRoundedRect(sx - 1, py - 1, sBarW + 2, barH + 2, radius);
    gfx.fillStyle(0x4499ff, 0.9);
    if (sRatio > 0.02) gfx.fillRoundedRect(sx, py, sBarW * sRatio, barH, radius);
  }

  // HP bar (green→yellow→red)
  const hpMax  = scene.playerMaxHP || 100;
  const hpCur  = Math.max(0, Math.min(scene.hp || 0, hpMax));
  const hRatio = hpMax > 0 ? hpCur / hpMax : 0;
  const hBarW  = dynamicBarW(hpMax, BASE_HP);
  const hx     = px - hBarW / 2;
  const hpY    = py + (shieldMax > 0 ? barH + gap : 0);

  // Background
  gfx.fillStyle(0x000000, 0.6);
  gfx.fillRoundedRect(hx - 1, hpY - 1, hBarW + 2, barH + 2, radius);

  // ── Ghost bar (UIPOL-03): red trail showing previous HP, fades over 500ms ──
  if (scene._prevHpRatio === undefined) {
    scene._prevHpRatio  = hRatio;
    scene._ghostHpRatio = hRatio;
    scene._ghostFadeStart = 0;
  }
  if (hRatio < scene._prevHpRatio) {
    scene._ghostHpRatio   = scene._prevHpRatio;
    scene._ghostFadeStart = scene.time.now;
  }
  scene._prevHpRatio = hRatio;
  if (scene._ghostFadeStart > 0 && scene._ghostHpRatio > hRatio) {
    const elapsed    = scene.time.now - scene._ghostFadeStart;
    const fadeT      = Math.min(elapsed / 500, 1);
    const ghostAlpha = 0.7 * (1 - fadeT);
    gfx.fillStyle(0xff2222, ghostAlpha);
    if (scene._ghostHpRatio > 0.02) {
      gfx.fillRoundedRect(hx, hpY, hBarW * scene._ghostHpRatio, barH, radius);
    }
    if (fadeT >= 1) {
      scene._ghostFadeStart = 0;
      scene._ghostHpRatio   = hRatio;
    }
  }

  // Fill — color based on ratio
  let hpColor;
  if (hRatio > 0.5)       hpColor = 0x44cc44;
  else if (hRatio > 0.2)  hpColor = 0xcccc44;
  else                    hpColor = 0xff4444;
  gfx.fillStyle(hpColor, 0.9);
  if (hRatio > 0.02) gfx.fillRoundedRect(hx, hpY, hBarW * hRatio, barH, radius);

  // ── Low-HP pulse (UIPOL-03): red pulsing overlay below 25% HP ──
  if (hRatio < 0.25 && hRatio > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(scene.time.now * 0.008);
    gfx.fillStyle(0xff0000, pulse * 0.4);
    gfx.fillRoundedRect(hx, hpY, hBarW * hRatio, barH, radius);
  }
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
    // Position smoke at engine rear — offset scales with ship size
    const smokeOff = 45 * (scene.player.scale / 0.1);
    scene._smokeEmitter.setPosition(scene.player.x, scene.player.y + smokeOff);
  }
}

export function updateBoostHeat(scene, isBoosting, delta) {
  const boostMax = Math.max(1, scene.playerBoostMax || 100);
  const boostCooling = Math.max(0, scene.playerBoostCooling ?? 0.4);
  const frameScale = Math.max(0, Number(delta) || 0) / (1000 / 60);
  if (isBoosting) {
    scene.playerBoostHeat = Math.min(boostMax, (scene.playerBoostHeat || 0) + 0.8 * frameScale);
    if (scene.playerBoostHeat >= boostMax) scene.playerOverheated = true;
  } else {
    scene.playerBoostHeat = Math.max(0, (scene.playerBoostHeat || 0) - boostCooling * frameScale);
    if (scene.playerOverheated && scene.playerBoostHeat === 0) scene.playerOverheated = false;
  }
  return { heat: scene.playerBoostHeat, overheated: !!scene.playerOverheated, boostMax, boostCooling };
}

export function handleInput(scene, delta) {
  if (scene.cutscenePlaying || scene.controlsLocked) {
    scene.player.setAcceleration(0, 0);
    scene.player.setVelocity(0, 0);
    scene.touchTarget = null;
    scene._debugMovementState = {
      boostUnlocked: !!scene.boostUnlocked,
      driftUnlocked: !!scene.driftUnlocked,
      isBoosting: false,
      isDrifting: false,
      usingTouchTarget: false,
      inputMagnitude: 0,
      speed: 0,
    };
    return;
  }
  
  const now = scene.time.now;
  if (Phaser.Input.Keyboard.JustDown(scene.shiftKey)) {
    const lastPress = scene.lastShiftPress || 0;
    if (now - lastPress < 300) { // 300ms for double-tap
      triggerBlink(scene);
    }
    scene.lastShiftPress = now;
  }
  
  // --- Drift & Boost State ---
  const boostMax = Math.max(1, scene.playerBoostMax || 100);
  const isBoosting = scene.boostUnlocked && (scene.spaceKey.isDown || scene.touchBoostHeld)
    && (scene.playerBoostHeat || 0) < boostMax && !scene.playerOverheated;
  const isDrifting = scene.driftUnlocked && (scene.shiftKey.isDown || scene.touchDriftHeld);

  // --- Barrel Roll (Contextual) ---
  // REMOVED
  
  // Boost Heat Management
  updateBoostHeat(scene, isBoosting, delta);
  if (isBoosting) {
    if (scene.playerOverheated) {
      scene.playerOverheated = true;
      scene.cameraFX?.shake(200, 0.005);
      scene.audio?.playOverheat?.();
    }
  }

  // --- Movement Vector Calculation ---
  let kbX = 0, kbY = 0;
  if (scene.cursors.left.isDown || scene.wasd.left.isDown) kbX = -1;
  if (scene.cursors.right.isDown || scene.wasd.right.isDown) kbX = 1;
  if (scene.cursors.up.isDown || scene.wasd.up.isDown) kbY = -1;
  if (scene.cursors.down.isDown || scene.wasd.down.isDown) kbY = 1;

  let moveX = kbX;
  let moveY = kbY;
  let usingTouchTarget = false;
  const baseSpeed = scene.playerSpeed * (1.0 - (scene.blackboxSpeedPenalty || 0));

  if (scene.isMobile && scene.joystick) {
    const forceX = scene.joystick.forceX || 0;
    const forceY = scene.joystick.forceY || 0;
    const force = scene.joystick.force || 0;
    if (force > 0) {
      moveX = forceX / force;
      moveY = forceY / force;
    }
  } else if (scene.touchTarget) {
    const dx = scene.touchTarget.x - scene.player.x;
    const dy = scene.touchTarget.y - scene.player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 8) {
      moveX = dx / dist;
      moveY = dy / dist;
      usingTouchTarget = true;
    } else {
      scene.touchTarget = null;
    }
  }

  const inputMagnitude = Math.hypot(moveX, moveY);
  const hasMovementInput = inputMagnitude > 0.01;
  const moveDirX = hasMovementInput ? moveX / inputMagnitude : 0;
  const moveDirY = hasMovementInput ? moveY / inputMagnitude : 0;
  const boostMult = isBoosting ? (scene.playerBoostSpeed || 1.8) : 1.0;
  const moveSpeed = baseSpeed * boostMult;

  if (isDrifting) {
    scene.player.body.setDrag(0);
    scene.player.setAcceleration(0, 0);
    if (!hasMovementInput) {
      scene.player.body.velocity.scale(0.985);
    }
  } else {
    scene.player.body.setDrag(0);
    scene.player.setAcceleration(0, 0);

    if (!hasMovementInput) {
      scene.player.setAcceleration(0, 0);
      const vx = scene.player.body.velocity.x;
      const vy = scene.player.body.velocity.y;
      const speed = Math.hypot(vx, vy);
      if (speed < 10) {
        scene.player.setVelocity(0, 0);
      } else {
        // Gentler deceleration for smoother feel
        scene.player.setVelocity(vx * 0.88, vy * 0.88);
      }
    } else {
      // Smooth acceleration ramp (lerp 20% per frame) instead of instant snap
      const curVX = scene.player.body.velocity.x;
      const curVY = scene.player.body.velocity.y;
      const targetVX = moveDirX * moveSpeed;
      const targetVY = moveDirY * moveSpeed;
      scene.player.setVelocity(
        curVX + (targetVX - curVX) * 0.2,
        curVY + (targetVY - curVY) * 0.2,
      );
    }
  }

  // Gravity well orbit caps at baseSpeed * 1.15 (~345), slingshot briefly at ~450.
  // 400 gives those systems enough headroom without making input-driven flight
  // feel floaty — playtest feedback 2026-04-24: "ship feels super slow, jerky"
  // at 650. When slingshot triggers we lift temporarily via slingshotDamageMultiplier.
  const slingshotActive = scene.slingshotDamageMultiplier > 1.0;
  scene.player.body.setMaxVelocity(Math.max(slingshotActive ? 650 : 400, moveSpeed));

  // --- Visual & Gameplay Effects ---
  const px = scene.player.x;
  const py = scene.player.y;

  if (isBoosting) {
    // Plasma Wake: minor damage to small enemies you fly past
    const wakeRadius = 60 * (scene.player.scale / 0.1);
    const enemies = scene.weaponManager?.getEnemiesInRadius(px, py, wakeRadius) || [];
    enemies.forEach(e => {
      if (e.active && !e.getData('isElite') && !e.getData('isBoss')) {
        const attackId = registerPlayerAttack(scene, 'PLAYER_PLASMA_WAKE');
        const result = resolvePlayerDamage(scene, e, {
          weaponId: 'PLAYER_PLASMA_WAKE', source: 'player-boost-wake', attackId,
          finalDamage: 0.5, critEligible: false, allowLifeSteal: false,
        });
        if (!result.killed) e.setTint(0x44ffff);
      }
    });

    // Particle intensity
    if (scene._thrustEmitter?.scene) {
      scene._thrustEmitter.particleTint = [0xffffff, 0x44ffff];
      scene._thrustEmitter.setFrequency(10);
    }
  } else {
    // Restore normal thrust visuals when not boosting
    if (scene._thrustEmitter?.scene) {
      scene._thrustEmitter.particleTint = [0x4488ff, 0x88ccff, 0xffffff];
      scene._thrustEmitter.setFrequency(100);
    }
  }

  // --- Draw Heat Meter ---
  if ((scene.playerBoostHeat || 0) > 0) {
    const gfx = scene._playerBarGfx;
    const boostMax = scene.playerBoostMax || 100;

    // Vertical bar on the right side of the player
    const barH = scene.player.displayHeight * 0.8; // 80% of player height
    const barW = 8;
    const bx = px + scene.player.displayWidth / 2 + 15; // Position to the right
    const by = py - barH / 2;
    
    // Background
    gfx.fillStyle(0x000000, 0.6);
    gfx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    
    // Fill
    const heatColor = scene.playerOverheated ? 0xff4400 : 0x00ffff;
    gfx.fillStyle(heatColor, 0.8);
    const heatRatio = (scene.playerBoostHeat || 0) / boostMax;
    const fillHeight = barH * (1 - heatRatio);
    gfx.fillRect(bx, by + (barH - fillHeight), barW, fillHeight);
  }

  // Clamp to world bounds
  scene.player.x = clamp(scene.player.x, 40, WORLD.WIDTH - 40);
  scene.player.y = clamp(scene.player.y, 40, WORLD.HEIGHT - 40);

  // --- Rotation Logic ---
  // Rotation: immediate for normal flight, deliberately heavier during drift.
  const ROTATION_SPEED = isDrifting ? 4 : 18;

  if (hasMovementInput) {
    const targetAngle = Math.atan2(moveDirY, moveDirX) + Math.PI / 2;
    const currentAngle = scene.player.rotation;
    let angleDiff = targetAngle - currentAngle;
    while (angleDiff > Math.PI) angleDiff -= 2 * Math.PI;
    while (angleDiff < -Math.PI) angleDiff += 2 * Math.PI;

    const turnFactor = Math.min(1, ROTATION_SPEED * delta / 1000);
    scene.player.setRotation(currentAngle + angleDiff * turnFactor);
    scene.facingAngle = Math.atan2(moveDirY, moveDirX);
  }

  // --- Camera Zoom ---
  let targetZoom = 1.0;
  if (isDrifting) {
    targetZoom = 1.1;
  } else if (isBoosting) {
    targetZoom = 0.95;
  }

  if (scene.cameras.main.zoom !== targetZoom) {
    if (scene.reducedMotion) scene.cameras.main.setZoom(targetZoom);
    else scene.cameras.main.zoomTo(targetZoom, 300); // 300ms tween
  }

  // --- Audio ---
  if (isBoosting && !scene._wasBoosting) {
    scene.audio.playSFX('boost_sound');
  }
  if (isDrifting && !scene._wasDrifting) {
    scene.audio.playSFX('drift_sound');
  }
  scene._wasBoosting = isBoosting;
  scene._wasDrifting = isDrifting;
  scene._debugMovementState = {
    boostUnlocked: !!scene.boostUnlocked,
    driftUnlocked: !!scene.driftUnlocked,
    isBoosting,
    isDrifting,
    usingTouchTarget,
    inputMagnitude: hasMovementInput ? 1 : 0,
    speed: Math.round(Math.hypot(scene.player.body.velocity.x, scene.player.body.velocity.y)),
  };
}

export function triggerBlink(scene) {
  if (!scene?.blinkUnlocked || scene.blinkOnCooldown || scene.controlsLocked || scene.cutscenePlaying) return false;
  scene.blinkOnCooldown = true;
  scene.time.delayedCall(5000, () => { scene.blinkOnCooldown = false; });
  const angle = scene.player.rotation - Math.PI / 2;
  scene.player.x += Math.cos(angle) * 200;
  scene.player.y += Math.sin(angle) * 200;
  return true;
}

export function firePlayerBullet(scene) {
  // Always-on 3-shot fan spread + additional shots from playerSpread upgrade
  // playerSpread = 0 by default; upgrades add 1, 2, 3 additional shots beyond the 3-shot base
  const extraShots = Math.max(0, scene.playerSpread || 0);
  const totalShots = 3 + extraShots;

  for (let i = 0; i < totalShots; i++) {
    // Fan spread: evenly distribute shots across a fixed arc
    const spreadFraction = totalShots > 1 ? (i / (totalShots - 1) - 0.5) : 0;
    const ox = spreadFraction * 80;    // max ±40px horizontal offset at full spread
    const vx = spreadFraction * 200;   // max ±100px/s lateral velocity

    const b = scene.playerBullets.get(scene.player.x + ox, scene.player.y - 50);
    if (!b) continue;
    resetPooledWeaponBullet(scene, b);
    b.setTexture('cp_ufo_shot_1').setScale(BULLET_SCALE);
    b.body.enable = true;

    b.setVelocity(vx, PLAYER.BULLET_SPEED);
    b.setRotation(Math.atan2(vx, -PLAYER.BULLET_SPEED)); // rotate to face travel direction

    b.body.setSize(b.width * 0.4, b.height * 0.6);

    // Light blue glow on legacy player bullets (VFX-03)
    // preFX is WebGL-only; guard prevents crash on Canvas renderer fallback
    if (b.preFX) {
      b.preFX.clear(); // Clear previous glow from recycled bullet
      b.preFX.addGlow(0x88ccff, 3, 0, false, 0.1, 12);
    }

    // Damage calculation — preserve crit/pierce logic
    const dmg = scene.playerDamage || 10;
    const critChance = scene.playerCrit || 0.05;
    const isCrit = getRunStream(scene, 'combat/crit')() < critChance;
    const pierce = scene.playerPierce || 0;

    b.setData('damage', isCrit ? Math.round(dmg * (scene.playerCritMult || 1.5)) : dmg);
    b.setData('isCrit', isCrit);
    b.setData('pierce', pierce);
    b.setData('pierceCount', 0);
    b.setData('weaponId', 'mainGun');
    const shotId = createCombatId(scene, 'mainGun');
    b.setData('shotId', shotId);
    registerPlayerAttack(scene, 'mainGun', shotId);
    b.setData('hitElement', null); // Main gun intentionally uses the generic impact SFX path.
    b.setData('_hitBoss', false);

    // Camera-relative cleanup — player bullets recycled when 200px beyond visible viewport
    const _sceneCam = scene.cameras.main;
    b.update = function () {
      const wv = _sceneCam.worldView;
      const pad = 200;
      if (this.x < wv.x - pad || this.x > wv.x + wv.width + pad ||
          this.y < wv.y - pad || this.y > wv.y + wv.height + pad) {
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
        resetPooledWeaponBullet(scene, m);
        m.setTexture('cp_ufo_shot_1')
          .setScale(BULLET_SCALE * 0.8)
          .setTint(0xff4444);
        m.body.enable = true;
        const angle = Math.atan2(
          target.y - scene.player.y,
          target.x - scene.player.x,
        );
        m.setVelocity(Math.cos(angle) * 600, Math.sin(angle) * 600);
        m.setRotation(angle + Math.PI / 2);
        m.body.setSize(m.width * 0.4, m.height * 0.6);
        // Stable attribution for Stage 3 run statistics; missile damage remains the current non-crit player damage.
        m.setData('damage', scene.playerDamage || 10);
        m.setData('isCrit', false);
        m.setData('pierce', 0);
        m.setData('pierceCount', 0);
        m.setData('weaponId', 'POWERUP_MISSILE');
        const missileId = createCombatId(scene, 'POWERUP_MISSILE');
        m.setData('shotId', missileId);
        registerPlayerAttack(scene, 'POWERUP_MISSILE', missileId);
        m.setData('hitElement', null);
        m.setData('splash', false);
        m.setData('splashRadius', 0);
        m.setData('splashDamage', 0);
        m.setData('_hitBoss', false);
        // Camera-relative cleanup — homing missiles recycled when 200px beyond viewport
        const _missileCam = scene.cameras.main;
        m.update = function () {
          const wv = _missileCam.worldView;
          const pad = 200;
          if (this.x < wv.x - pad || this.x > wv.x + wv.width + pad ||
              this.y < wv.y - pad || this.y > wv.y + wv.height + pad) {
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
  if (!scene.player?.active) return null;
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
    if (d < minDist) { minDist = d; closest = scene.boss.sprite; }
  }
  // AAX boss
  if (scene.boss?.active && scene.boss.aaxBoss?.sprite?.active) {
    const d =
      Math.abs(scene.boss.aaxBoss.sprite.x - scene.player.x) +
      Math.abs(scene.boss.aaxBoss.sprite.y - scene.player.y);
    if (d < minDist) { minDist = d; closest = scene.boss.aaxBoss.sprite; }
  }
  // Area bosses (boss_01, boss_02, boss_03)
  const areaBoss = scene.boss?._activeAreaBoss;
  if (areaBoss && !areaBoss._isDead && areaBoss.sprite?.active) {
    const d =
      Math.abs(areaBoss.sprite.x - scene.player.x) +
      Math.abs(areaBoss.sprite.y - scene.player.y);
    if (d < minDist) { minDist = d; closest = areaBoss.sprite; }
  }
  return closest;
}

export function triggerVictory(scene) {
  if (!scene || scene._victoryTransitionStarted) return false;
  scene._victoryTransitionStarted = true;
  scene.isGameOver = true;
  scene.pauseManager?.ensure?.('victory');
  scene.audio?.playVictoryStinger?.();
  scene.audio.stopMusic();
  scene.scoreManager.waveReached = scene.waveManager.currentWave;

  // Export debug metrics before scene transition (DIAG-04)
  DebugLogger.instance?.exportMetrics('victory');

  // A short, non-blocking confirmation bridges the boss death/narrative into
  // the epilogue. Phaser owns the tween and timer, so scene teardown cancels
  // both automatically.
  const cam = scene.cameras?.main;
  const finaleText = scene.add?.text?.(
    (cam?.width ?? GAME.WIDTH) / 2,
    (cam?.height ?? GAME.HEIGHT) * 0.72,
    'SECTOR SECURED',
    {
      fontFamily: 'Arial', fontSize: '42px', color: '#88eeff',
      fontStyle: 'bold', stroke: '#001828', strokeThickness: 6,
    },
  )?.setOrigin?.(0.5)?.setDepth?.(450)?.setScrollFactor?.(0)?.setAlpha?.(0);
  if (finaleText) {
    scene.tweens?.add?.({
      targets: finaleText, alpha: 1, y: finaleText.y - 20,
      duration: 450, ease: 'Sine.easeOut',
    });
  }

  scene._victoryTransitionTimer = scene.time.delayedCall(2000, () => {
    if (scene._shutdownHandled) return;
    const resultsData = {
      breakdown: scene.scoreManager.getBreakdown(),
      seed: scene.registry.get("seed"),
      victory: true,
      ranked: scene.rankedRun,
      rankedAttemptId: scene.rankedAttemptId,
      loadout: scene.upgradeManager?.getLoadout?.() ?? null,
    };
    // Victory: dissolve to Epilogue scene before Results
    SceneTransitionManager.dissolveToScene(scene, "Epilogue", resultsData);
  });
  return true;
}

export function playerDeath(scene) {
  // ═══════════════════════════════════════════════════════════════════════════
  //  POLISH-02: Cinematic death sequence — 6-stage dramatic chain
  //
  //  Stage 1: HitStop 120ms           (existing — FEEL-03)
  //  Stage 2: Large particle burst    (35+ particles, fiery explosion)
  //  Stage 3: Heavy screen shake      (existing — BOSS_DEATH preset)
  //  Stage 4: Shockwave ring          (expanding distortion from death pos)
  //  Stage 5: Slow-motion 1s          (0.3x timescale, dramatic pause)
  //  Stage 6: Fade to black → Results (800ms fade, then dissolve transition)
  // ═══════════════════════════════════════════════════════════════════════════

  // Stage 1: Lethal hitStop freeze — dramatic pause before death FX
  scene.cameraFX?.hitStop(CameraFXManager.HITSTOP.PLAYER_LETHAL);

  scene.isGameOver = true;
  scene.pauseManager?.ensure?.('game-over');
  scene.statLogger?.dump();

  // Boss audit F2: if player died inside the FiGGY arena, tear it down now
  // so the world state (suspension flag, hidden enemies/objects, freeze,
  // camera zoom) is restored before the retry / results flow runs. Without
  // this, a retry inherits frozen enemies and permanently-suspended systems.
  try { scene.boss?.abortArenaOnPlayerDeath?.(); } catch (_e) { /* swallow — death flow must not fail */ }

  // Export debug metrics before scene transition (DIAG-04)
  DebugLogger.instance?.exportMetrics('death');

  scene.audio?.playPlayerDeath?.();
  scene.voice?.fireChatter('player_killed');

  // Phase 38: Drop carried blackboxes at death position with 30s recollect timer
  scene.blackboxManager?.dropOnDeath(scene.player.x, scene.player.y);

  // ── Cleanup: hide player, disable physics, stop damage-state effects ───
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
  if (scene._thrustEmitter) {
    scene._thrustEmitter.destroy();
    scene._thrustEmitter = null;
  }
  if (scene._trailTimer) {
    scene._trailTimer.remove(false);
    scene._trailTimer = null;
  }
  scene.audio.stopMusic();
  scene.scoreManager.waveReached = scene.waveManager.currentWave;

  // Cache death position — player sprite is hidden but coords still valid
  const deathX = scene.player.x;
  const deathY = scene.player.y;

  // Stage 2: Large particle explosion — 35-particle fiery death burst
  scene.particles?.burst(deathX, deathY, {
    count: 35,
    speed: { min: 80, max: 300 },
    lifespan: { min: 400, max: 800 },
    scale: { start: 0.5, end: 0 },
    tint: [0xff4400, 0xff8800, 0xffcc00, 0xffffff],
  });

  // Existing spritesheet explosion — keep both for layered visual richness
  scene.explosions.play(deathX, deathY, "cp_player_expl", 9, 0.20);

  // Stage 3: Heavy screen shake — strongest preset (FEEL-01)
  scene.cameraFX?.shake(
    CameraFXManager.SHAKE.BOSS_DEATH.duration,
    CameraFXManager.SHAKE.BOSS_DEATH.intensity,
  );

  // Stage 4: Shockwave ring distortion from death position
  scene.cameraFX?.triggerShockwave(deathX, deathY);

  // Stage 5 & 6: Slow-mo + fade — delayed to let hitStop finish at normal speed.
  // HitStop is 120ms; wait 150ms to ensure it completes before altering timeScale.
  scene.time.delayedCall(150, () => {
    // Enter slow-motion: 0.5x game speed (not too slow — user felt 0.3x was stuck)
    scene.time.timeScale = 0.5;
    scene.physics.world.timeScale = 1 / 0.5;

    // After 600ms game-time (~1.2s real), restore and fade
    scene.time.delayedCall(600, () => {
      // Restore normal time
      scene.time.timeScale = 1;
      scene.physics.world.timeScale = 1;

      // Stage 6: Fade to black, then transition to Results
      scene.cameras.main.fadeOut(800, 0, 0, 0);
      scene.cameras.main.once('camerafadeoutcomplete', () => {
        const breakdown = scene.scoreManager.getBreakdown();
        SceneTransitionManager.dissolveToScene(scene, "Results", {
          breakdown,
          seed: scene.registry.get("seed"),
          ranked: scene.rankedRun,
          rankedAttemptId: scene.rankedAttemptId,
          loadout: scene.upgradeManager?.getLoadout?.() ?? null,
        });
      });
    });
  });
}
