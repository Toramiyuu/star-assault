// AAXBossEffects uses camera dimensions for screen-space overlays (Phase 22).

const PHASE_NAMES = [
  "A WILD ALEX APPEARS!",
  "OH HELL NO!",
  "DENIED!",
  "NEVER GONNA HAPPEN!",
];

// Combat taunts — said periodically during the fight (~15s intervals)
const COMBAT_TAUNTS = [
  "Is that all you've got?",
  "You're slower than a cargo barge.",
  "My shields are holding. Yours?",
  "I've faced asteroids scarier than you.",
  "Give up. Save us both the time.",
  "You call those weapons?",
  "I was built to end pilots like you.",
  "Dodge this.",
  "Still alive? Impressive.",
  "Your ship is falling apart.",
  "I can do this all day.",
  "Running low on tricks, pilot?",
];

function isBossSceneAlive(boss, scene) {
  return !boss._destroyed && boss.scene === scene && !scene._shutdownHandled;
}

// Dark Souls-esque Phase 2 transformation sequence:
// Dark overlay -> camera shake -> white flash -> TRANSFORMATION text -> aura shift
export function triggerPhase2Transformation(boss, onComplete) {
  cleanupPhaseTransformation(boss);
  const scene = boss.scene;
  const state = { scene, objects: new Set(), timers: new Set(), tweens: new Set() };
  boss._phaseTransformation = state;
  const ownsSequence = () => boss._phaseTransformation === state && isBossSceneAlive(boss, scene);
  const ownObject = (object) => { if (object) state.objects.add(object); return object; };
  const destroyObject = (object) => { state.objects.delete(object); object?.destroy?.(); };
  const ownTimer = (delay, callback) => {
    let timer = null;
    timer = scene.time.delayedCall(delay, () => {
      state.timers.delete(timer);
      if (ownsSequence()) callback();
    });
    state.timers.add(timer);
    return timer;
  };
  const ownTween = (config) => {
    const complete = config.onComplete;
    let tween = null;
    tween = scene.tweens.add({
      ...config,
      onComplete: () => {
        state.tweens.delete(tween);
        if (ownsSequence()) complete?.();
      },
    });
    if (tween) state.tweens.add(tween);
    return tween;
  };

  // Step 1: Screen goes dark (500ms fade in) — screen-space overlay
  const cam = scene.cameras.main;
  const overlay = ownObject(scene.add.rectangle(
    cam.width / 2, cam.height / 2, cam.width, cam.height, 0x000000, 0,
  ).setDepth(200).setScrollFactor(0));
  ownTween({ targets: overlay, alpha: 0.75, duration: 500 });

  // Step 2: Camera shake immediately
  cam.shake(600, 0.025);

  // Step 3: White flash at 700ms
  ownTimer(700, () => {
    const flash = ownObject(scene.add.rectangle(
      cam.width / 2, cam.height / 2, cam.width, cam.height, 0xffffff, 0,
    ).setDepth(201).setScrollFactor(0));
    ownTween({
      targets: flash, alpha: 0.9, duration: 100,
      onComplete: () => {
        ownTween({
          targets: flash, alpha: 0, duration: 200,
          onComplete: () => destroyObject(flash),
        });
      },
    });
  });

  // Step 4: "TRANSFORMATION" text at 900ms
  ownTimer(900, () => {
    const txt = ownObject(scene.add.text(cam.width / 2, cam.height * 0.42, 'TRANSFORMATION', {
      fontFamily: 'Arial',
      fontSize: '72px',
      color: '#FF0000',
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 6,
    }).setOrigin(0.5).setDepth(202).setScrollFactor(0).setAlpha(0));

    ownTween({
      targets: txt, alpha: 1, y: cam.height * 0.38, duration: 400, ease: 'Back.easeOut',
    });
    ownTimer(2000, () => {
      ownTween({
        targets: txt, alpha: 0, duration: 300,
        onComplete: () => destroyObject(txt),
      });
    });
  });

  // Step 5: Aura color shift to red/purple at 700ms
  ownTimer(700, () => {
    boss._auraColor = 0xff0066;
    boss._auraIntensity = 1.5;
  });

  // Step 6: Fade overlay out at 1000ms, then call onComplete
  ownTimer(1000, () => {
    ownTween({
      targets: overlay, alpha: 0, duration: 800,
      onComplete: () => {
        destroyObject(overlay);
        if (onComplete) onComplete();
      },
    });
  });
}

export function cleanupPhaseTransformation(boss) {
  const state = boss._phaseTransformation;
  if (!state) return;
  boss._phaseTransformation = null;
  for (const timer of state.timers) timer?.remove?.(false);
  for (const tween of state.tweens) {
    tween?.stop?.();
    tween?.remove?.();
  }
  for (const object of state.objects) object?.destroy?.();
  state.timers.clear();
  state.tweens.clear();
  state.objects.clear();
}

export function updateAura(boss, time) {
  if (!boss.aura || !boss.sprite?.active) return;
  const colors = [0x0044ff, 0x00ffaa, 0xff8800, 0xff0000];
  let color;
  if (boss._auraColor) {
    // Phase 2 transformation override — red/purple pulsing aura
    color = Math.floor(time / 120) % 2 === 0 ? boss._auraColor : 0xff0000;
  } else if (boss.cutsceneActive) {
    color = Math.floor(time / 100) % 2 === 0 ? 0xff0000 : 0xff6600;
  } else if (boss.hornModeActive) {
    color = Math.floor(time / 150) % 2 === 0 ? 0xff6600 : 0xff0000;
  } else {
    color = colors[boss.phase - 1];
  }
  const intensity = boss._auraIntensity || 1.0;
  boss.aura.clear();
  boss.aura.fillStyle(color, Math.min(0.25 * intensity, 0.6));
  boss.aura.fillCircle(
    boss.sprite.x,
    boss.sprite.y,
    boss.sprite.displayWidth * 0.65,
  );
  boss.aura.fillStyle(color, Math.min(0.12 * intensity, 0.35));
  boss.aura.fillCircle(
    boss.sprite.x,
    boss.sprite.y,
    boss.sprite.displayWidth * 0.85,
  );
}

export function updateLaserCollisions(boss) {
  boss.activeLasers = boss.activeLasers.filter((l) => !l.done);
  const player = boss.scene.player;
  if (!player?.active || boss.scene.isInvulnerable || boss.cutsceneActive)
    return;
  const px = player.x,
    py = player.y,
    pw = 35;
  for (const laser of boss.activeLasers) {
    const hitL =
      Math.abs(px - laser.eyeL.x) < pw &&
      py >= laser.eyeL.y &&
      py <= laser.eyeL.y + laser.length;
    const hitR =
      Math.abs(px - laser.eyeR.x) < pw &&
      py >= laser.eyeR.y &&
      py <= laser.eyeR.y + laser.length;
    if (hitL || hitR) {
      boss.scene.damagePlayer(25, 'bossLaser'); // boss laser damage
      return;
    }
  }
}

export function announcePhase(boss, n) {
  cleanupPhaseAnnouncement(boss);
  const scene = boss.scene;
  // Screen-space text — uses setScrollFactor(0)
  const apCam = scene.cameras.main;
  const t = scene.add
    .text(apCam.width / 2, apCam.height / 2 - 80, PHASE_NAMES[n - 1], {
      fontFamily: "Arial",
      fontSize: "60px",
      color: "#ff4444",
      fontStyle: "bold",
      stroke: "#000000",
      strokeThickness: 7,
    })
    .setOrigin(0.5)
    .setDepth(200)
    .setScrollFactor(0)
    .setScale(0);
  boss._phaseAnnouncementText = t;
  boss._phaseAnnouncementTween = scene.tweens.add({
    targets: t,
    scaleX: 1,
    scaleY: 1,
    duration: 400,
    ease: "Back.easeOut",
    onComplete: () => {
      boss._phaseAnnouncementTween = null;
      if (!isBossSceneAlive(boss, scene)) return;
      boss._phaseAnnouncementTimer = scene.time.delayedCall(1200, () => {
        boss._phaseAnnouncementTimer = null;
        if (!isBossSceneAlive(boss, scene)) return;
        boss._phaseAnnouncementFadeTween = scene.tweens.add({
          targets: t,
          alpha: 0,
          duration: 300,
          onComplete: () => {
            boss._phaseAnnouncementFadeTween = null;
            if (boss._phaseAnnouncementText === t) boss._phaseAnnouncementText = null;
            t.destroy();
          },
        });
      });
    },
  });
}

export function cleanupPhaseAnnouncement(boss) {
  boss._phaseAnnouncementTween?.stop?.();
  boss._phaseAnnouncementTween?.remove?.();
  boss._phaseAnnouncementFadeTween?.stop?.();
  boss._phaseAnnouncementFadeTween?.remove?.();
  boss._phaseAnnouncementTimer?.remove?.(false);
  boss._phaseAnnouncementTween = null;
  boss._phaseAnnouncementFadeTween = null;
  boss._phaseAnnouncementTimer = null;
  boss._phaseAnnouncementText?.destroy?.();
  boss._phaseAnnouncementText = null;
}

/**
 * Start periodic combat taunts (~15s interval).
 * Call once after boss entry completes.
 */
export function startCombatTaunts(boss) {
  if (boss._combatTauntTimer) return;
  let tauntIdx = 0;
  boss._combatTauntTimer = boss.scene.time.addEvent({
    delay: 15000,
    loop: true,
    callback: () => {
      if (!boss.sprite?.active || boss.scene.isGameOver || boss.cutsceneActive) return;
      const line = COMBAT_TAUNTS[tauntIdx % COMBAT_TAUNTS.length];
      tauntIdx++;
      boss.scene.showFloatingText?.(boss.sprite.x, boss.sprite.y - 80, `"${line}"`, '#ff6666');
    },
  });
}

/**
 * Stop combat taunts (call on boss death).
 */
export function stopCombatTaunts(boss) {
  if (boss._combatTauntTimer) {
    boss._combatTauntTimer.destroy();
    boss._combatTauntTimer = null;
  }
}
