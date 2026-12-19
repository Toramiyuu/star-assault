// AAXBossHornMode coordinates use camera.worldView or screen-space (Phase 22).
import {
  triggerPhase2Transformation,
  stopCombatTaunts,
  cleanupPhaseTransformation,
} from "./AAXBossEffects.js";
import { awardBossKill } from "../systems/CombatResolver.js";

export function triggerHornModeTransition(boss) {
  cleanupHornTransition(boss);
  cleanupHornDialogue(boss);
  boss.cutsceneActive = true;
  boss.scene.cutscenePlaying = true;

  boss.activeLasers.forEach((l) => {
    l.done = true;
    if (l.graphics?.active !== false) l.graphics?.destroy();
  });
  boss.activeLasers = [];
  boss.scene.enemyBullets.getChildren().forEach((b) => {
    b.setActive(false).setVisible(false);
    if (b.body) b.body.enable = false;
  });

  // Dark Souls-esque transformation visual plays first, then existing cutscene
  const scene = boss.scene;
  triggerPhase2Transformation(boss, () => {
    if (boss._destroyed || boss.scene !== scene || scene._shutdownHandled) return;
    _continueHornModeTransition(boss, scene);
  });
}

function _continueHornModeTransition(boss, scene) {
  cleanupHornTransition(boss);
  const state = { scene, objects: new Set(), timers: new Set(), tweens: new Set() };
  boss._hornTransition = state;
  const isCurrent = () => (
    boss._hornTransition === state
    && !boss._destroyed
    && boss.scene === scene
    && !scene._shutdownHandled
  );
  const ownObject = (object) => {
    if (object) state.objects.add(object);
    return object;
  };
  const destroyObject = (object) => {
    state.objects.delete(object);
    object?.destroy?.();
  };
  const ownTimer = (delay, callback) => {
    let timer = null;
    timer = scene.time.delayedCall(delay, () => {
      state.timers.delete(timer);
      if (isCurrent()) callback();
    });
    if (timer) state.timers.add(timer);
    return timer;
  };
  const ownTween = (config) => {
    const complete = config.onComplete;
    let tween = null;
    tween = scene.tweens.add({
      ...config,
      onComplete: () => {
        state.tweens.delete(tween);
        if (isCurrent()) complete?.();
      },
    });
    if (tween) state.tweens.add(tween);
    return tween;
  };

  scene.cameras.main.shake(500, 0.025);
  scene.cameras.main.flash(400, 255, 60, 0);
  scene.audio.playBossLaughAngry();

  if (boss.sprite?.active && scene.textures.exists("aax-horn-entry")) {
    boss.sprite.setTexture("aax-horn-entry", 0);
    // Scale based on head size (top-of-head to chin), not full frame.
    // Horns extend beyond the head — roughly 30% of the 736px frame is horns.
    boss.sprite.setScale(280 / (736 * 0.70));
  }

  // Screen-space text — uses setScrollFactor(0), so use camera viewport dimensions
  const hmCam = scene.cameras.main;
  const txt = ownObject(scene.add
    .text(hmCam.width / 2, hmCam.height / 2 - 160, "YOU'LL BE LUCKY!", {
      fontFamily: "Arial",
      fontSize: "52px",
      color: "#ff2200",
      fontStyle: "bold",
      stroke: "#000000",
      strokeThickness: 7,
    })
    .setOrigin(0.5)
    .setDepth(300)
    .setScrollFactor(0)
    .setScale(0));

  ownTween({
    targets: txt,
    scaleX: 1,
    scaleY: 1,
    duration: 350,
    ease: "Back.easeOut",
    onComplete: () => {
      ownTimer(500, () => {
        _playHornEntryFrames(boss, state, isCurrent, () => {
          ownTimer(400, () => {
            ownTween({
              targets: txt,
              alpha: 0,
              duration: 300,
              onComplete: () => {
                destroyObject(txt);
                cleanupHornTransition(boss);
                _startHornMode(boss);
              },
            });
          });
        });
      });
    },
  });
}

function _playHornEntryFrames(boss, state, isCurrent, onComplete) {
  boss.sprite?.setFrame(0);
  let frame = 1;
  let completed = false;
  const finish = () => {
    if (completed) return;
    completed = true;
    state.timers.delete(timer);
    onComplete();
  };
  const timer = state.scene.time.addEvent({
    delay: 110,
    loop: true,
    callback: () => {
      if (!isCurrent() || boss._defeatCompletionHandled) {
        timer.destroy();
        state.timers.delete(timer);
        return;
      }
      if (!boss.sprite?.active) {
        cleanupHornTransition(boss);
        return;
      }
      boss.sprite.setFrame(frame);
      frame++;
      if (frame >= 9) {
        timer.destroy();
        finish();
      }
    },
  });
  if (timer) state.timers.add(timer);
  return timer;
}

export function cleanupHornTransition(boss) {
  const state = boss._hornTransition;
  if (!state) return;
  boss._hornTransition = null;
  for (const timer of state.timers) {
    timer?.remove?.(false);
    timer?.destroy?.();
  }
  for (const tween of state.tweens) {
    tween?.stop?.();
    tween?.remove?.();
  }
  for (const object of state.objects) object?.destroy?.();
  state.timers.clear();
  state.tweens.clear();
  state.objects.clear();
}

function _playDeathFrameSequence(boss, frameCount, frameDelay, onComplete) {
  boss._deathFrameTimer?.destroy?.();
  boss._deathFrameTimer = null;
  boss.sprite?.setFrame(0);
  let frame = 1;
  let completed = false;
  const finish = () => {
    if (completed) return;
    completed = true;
    if (boss._deathFrameTimer === timer) boss._deathFrameTimer = null;
    onComplete();
  };
  const timer = boss.scene.time.addEvent({
    delay: frameDelay,
    loop: true,
    callback: () => {
      if (boss._destroyed || boss._defeatCompletionHandled || !boss.scene) {
        timer.destroy();
        if (boss._deathFrameTimer === timer) boss._deathFrameTimer = null;
        return;
      }
      if (!boss.sprite?.active) {
        timer.destroy();
        finish();
        return;
      }
      boss.sprite.setFrame(frame);
      frame++;
      if (frame >= frameCount) {
        timer.destroy();
        finish();
      }
    },
  });
  boss._deathFrameTimer = timer;
  return timer;
}

function _startHornMode(boss) {
  cleanupHornDialogue(boss);
  const scene = boss.scene;
  boss.hornModeActive = true;
  boss._isPhase2 = true;
  // Keep cutsceneActive = true until DialogueOverlay is dismissed
  // (triggerHornModeTransition set it to true; we re-enter here for the overlay)
  boss.animFrame = 0;
  boss.phase = 4;
  boss.lastLaserTime = -10000;
  boss.lastMouthTime = -10000;
  boss.lastSpiralTime = -10000;
  boss.lastScreamTime = -10000;
  boss.lastDiveTime = -10000;
  boss.diveState = 'none';
  boss.diveTimer = 0;
  boss.movementPauseCount = 0;
  boss.pauseTimeAccumulator = 0;
  // Reset rhythm-cycle state for fresh Phase 2 start
  boss._rhythmTimer = 0;
  boss._laserFired = false;
  boss._mouthFired1 = false;
  boss._mouthFired2 = false;
  boss._diveTelegraphed = false;
  boss._diveStarted = false;
  boss._rhythmDiveRequested = false;
  boss._hornBeamFired = false;
  boss._p2SpiralTimer = 0;
  boss._p2ScreamTimer = 0;
  boss._p2CycleCount = 0;
  // Set Horn Mode HP pool (half of original maxHP)
  boss.hornModeMaxHP = boss.hornModeMaxHP || Math.floor(boss.maxHP * 0.5);

  if (boss.sprite?.active && scene.textures.exists("aax-expressions")) {
    boss.sprite.setTexture("aax-expressions", 0);
  }

  // Rename the HUD bar label to "DEVIL ALEX" for horn mode
  if (boss.hudLabel) {
    boss.hudLabel.setText('DEVIL ALEX');
    boss.hudLabel.setColor('#ff6600');
  }

  boss.announcePhase(4);

  // Phase 12: Layer DialogueOverlay AFTER the existing YOU'LL BE LUCKY! cutscene
  // cutsceneActive stays true until player dismisses the overlay
  boss.cutsceneActive = true;
  scene.cutscenePlaying = true;
  const ownerToken = {};
  const dialogueState = {
    scene,
    overlay: scene.dialogueOverlay ?? null,
    ownerToken,
    dismissed: false,
    upgradeTimer: null,
  };
  boss._hornDialogue = dialogueState;
  const ownsDialogue = () => (
    boss._hornDialogue === dialogueState
    && !boss._destroyed
    && boss.scene === scene
    && !scene._shutdownHandled
  );
  const finishDialogue = ({ delayUpgrade = true } = {}) => {
    if (!ownsDialogue() || dialogueState.dismissed) return;
    dialogueState.dismissed = true;
    // HP refill to Horn Mode pool (locked decision)
    boss.maxHP = boss.hornModeMaxHP;
    boss.hp = boss.maxHP;
    boss.cutsceneActive = false;
    scene.cutscenePlaying = false;
    boss._redrawHUDFill();
    // Fire any queued level-up now that cutscene is fully done.
    if (scene.upgradeManager?._queuedLevelUp) {
      scene.upgradeManager._queuedLevelUp = false;
      if (!delayUpgrade) {
        boss._hornDialogue = null;
        scene.upgradeManager.triggerCardSelection?.();
        return;
      }
      dialogueState.upgradeTimer = scene.time.delayedCall(800, () => {
        dialogueState.upgradeTimer = null;
        if (!ownsDialogue()) return;
        boss._hornDialogue = null;
        scene.upgradeManager?.triggerCardSelection?.();
      });
    } else {
      boss._hornDialogue = null;
    }
  };
  if (!scene.dialogueOverlay) {
    finishDialogue({ delayUpgrade: false });
    return;
  }
  scene.dialogueOverlay.show({
    portrait: 'boss01_flight_0',
    name: 'DEVIL ALEX',
    lines: ["You thought that was a fight? Now we begin."],
    ownerToken,
    onDismiss: finishDialogue,
  });
}

export function cleanupHornDialogue(boss) {
  const state = boss._hornDialogue;
  if (!state) return;
  boss._hornDialogue = null;
  state.upgradeTimer?.remove?.(false);
  state.upgradeTimer?.destroy?.();
  state.upgradeTimer = null;
  const releasedHornOverlay = state.overlay
    ? state.overlay.cancelIfOwned?.(state.ownerToken) === true
    : true;
  if (releasedHornOverlay && boss.scene === state.scene) {
    boss.cutsceneActive = false;
    state.scene.cutscenePlaying = false;
  }
}

export function cleanupAlexOrbitals(boss, { preserveSceneCutscene = false } = {}) {
  // Destroy Phase 1 face-drones
  if (boss._alexOrbitals) {
    for (const orb of boss._alexOrbitals) {
      if (orb.sprite?.active) orb.sprite.destroy();
    }
    boss._alexOrbitals = [];
  }
  if (boss._alexOrbitalGroup) {
    boss._alexOrbitalGroup.destroy(true);
    boss._alexOrbitalGroup = null;
  }
  boss._alexOrbitalsSpawned = false;
  boss._alexOrbitalFloorActive = false;

  // Destroy Horn Mode corrupted orbitals
  if (boss._alexHornOrbitals) {
    for (const orb of boss._alexHornOrbitals) {
      if (orb.sprite?.active) orb.sprite.destroy();
    }
    boss._alexHornOrbitals = [];
  }
  if (boss._alexHornOrbitalGroup) {
    boss._alexHornOrbitalGroup.destroy(true);
    boss._alexHornOrbitalGroup = null;
  }

  boss.cutsceneActive = false;
  if (!preserveSceneCutscene && boss.scene) boss.scene.cutscenePlaying = false;
}

export function scheduleAAXDefeatCleanup(boss, delay, callback) {
  boss._defeatQueueTimer?.remove?.(false);
  boss._defeatQueueTimer = null;
  if (boss._destroyed || !boss.scene) return null;
  const ownerScene = boss.scene;
  let timer = null;
  timer = ownerScene.time.delayedCall(delay, () => {
    if (boss._defeatQueueTimer === timer) boss._defeatQueueTimer = null;
    if (boss._destroyed || boss.scene !== ownerScene) return;
    callback();
  });
  boss._defeatQueueTimer = timer;
  return timer;
}

export function defeatBoss(boss) {
  if (boss._defeatSequenceStarted) return;
  boss._defeatSequenceStarted = true;
  boss._defeatCompletionHandled = false;
  console.warn("[BOSS] DEFEATED — hp:", boss.hp);
  stopCombatTaunts(boss);
  cleanupHornDialogue(boss);
  // Phase 12: clean up all orbital drones before defeat sequence
  cleanupAlexOrbitals(boss);
  boss.active = false;
  boss.scene.audio.playBossDeathScream();
  const pts = awardBossKill(boss.scene, boss, 'aax');
  boss.scene.cameras.main.shake(600, 0.025);
  // Phase 24: bloom flash + shockwave ring on AAX boss death
  boss.scene.cameraFX?.triggerBloom();
  boss.scene.cameraFX?.triggerShockwave(boss.sprite.x, boss.sprite.y);
  boss.scene.audio?.playBossDeathExplosion?.();
  [boss.hudBg, boss.hudFill, boss.hudLabel].forEach((o) => o?.destroy());
  boss.hudBg = boss.hudFill = boss.hudLabel = null;

  // Phase 38: Guaranteed blackbox drop from AAX boss kill (BBOX-01)
  if (boss.sprite) {
    boss.scene.blackboxManager?.spawnBlackbox(boss.sprite.x, boss.sprite.y);
  }

  boss.scene.showFloatingText(
    boss.sprite.x,
    boss.sprite.y - 100,
    `+${pts}`,
    "#ffcc00",
  );

  // Screen-space defeat text — uses setScrollFactor(0)
  const defCam = boss.scene.cameras.main;
  const name = boss.hornModeActive ? "DEVIL ALEX" : "ALEX";
  const defeatText = boss.scene.add
    .text(defCam.width / 2, defCam.height / 2, `${name} HAS BEEN\nDEFEATED`, {
      fontFamily: "Arial",
      fontSize: "80px",
      color: "#ffcc00",
      fontStyle: "bold",
      stroke: "#000000",
      strokeThickness: 8,
      align: "center",
    })
    .setOrigin(0.5)
    .setDepth(300)
    .setScrollFactor(0)
    .setScale(0.1);
  boss.scene.tweens.add({
    targets: defeatText,
    scaleX: 1,
    scaleY: 1,
    duration: 500,
    ease: "Back.easeOut",
  });

  for (const l of boss.activeLasers) {
    if (l.graphics?.active !== false) l.graphics?.destroy();
  }
  boss.activeLasers = [];

  const defeatScene = boss.scene;
  const defeatManager = boss.bossManager;
  const finalizeDefeat = () => {
    if (boss._defeatCompletionHandled) return;
    boss._defeatCompletionHandled = true;
    cleanupPhaseTransformation(boss);
    cleanupHornTransition(boss);
    cleanupHornDialogue(boss);
    boss._defeatFinalizeTimer?.remove?.(false);
    boss._defeatFallbackTimer?.remove?.(false);
    boss._defeatQueueTimer?.remove?.(false);
    boss._defeatFinalizeTimer = null;
    boss._defeatFallbackTimer = null;
    boss._defeatQueueTimer = null;
    boss._deathFrameTimer?.destroy?.();
    boss._deathFrameTimer = null;
    boss.sprite?.destroy?.();
    boss.sprite = null;
    boss.aura?.destroy?.();
    boss.aura = null;
    defeatText?.destroy?.();
    if (boss.scene !== defeatScene || defeatScene._shutdownHandled) return;
    if (defeatManager?._destroyed || defeatManager?.scene !== defeatScene) return;
    defeatManager?.onAAXBossDefeated?.();
    boss.destroy?.();
  };

  const queueFinalization = () => {
    if (boss._destroyed || boss._defeatCompletionHandled || boss._defeatFinalizeTimer) return;
    boss._defeatFinalizeTimer = defeatScene.time.delayedCall(1500, finalizeDefeat);
  };

  // Independent watchdog for interrupted/missing animation completion events.
  boss._defeatFallbackTimer = defeatScene.time.delayedCall(4000, finalizeDefeat);
  defeatManager?.queueAAXDefeatFinalizer?.(finalizeDefeat, 3500);

  const cleanup = () => {
    if (boss.sprite) {
      boss.sprite.destroy();
      boss.sprite = null;
    }
    if (boss.aura) {
      boss.aura.destroy();
      boss.aura = null;
    }
    queueFinalization();
  };

  if (boss.hornModeActive && boss.scene.textures.exists("aax-death")) {
    playDeathAnimation(boss, () => {
      scheduleAAXDefeatCleanup(boss, 300, () => {
        if (boss.sprite?.active) {
          boss.scene.explosions.play(
            boss.sprite.x,
            boss.sprite.y,
            "player_explosion",
            7,
            0.4,
          );
        }
        cleanup();
      });
    });
  } else {
    let cycleIdx = 0;
    const allFrames = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    boss.scene.time.addEvent({
      delay: 50,
      repeat: 39,
      callback: () => {
        if (boss.sprite?.active && boss.scene.textures.exists("boss-aax"))
          boss.sprite.setFrame(allFrames[cycleIdx % allFrames.length]);
        cycleIdx++;
      },
    });
    boss.scene.tweens.add({
      targets: boss.sprite,
      scaleX: boss.sprite.scaleX * 2,
      scaleY: boss.sprite.scaleY * 2,
      duration: 700,
    });
    boss.scene.time.addEvent({
      delay: 150,
      repeat: 8,
      callback: () => {
        if (!boss.sprite) return;
        const ox = (boss.random() - 0.5) * 180;
        const oy = (boss.random() - 0.5) * 180;
        boss.scene.explosions.play(
          boss.sprite.x + ox,
          boss.sprite.y + oy,
          "enemy_explosion",
          9,
          0.2,
        );
      },
    });
    scheduleAAXDefeatCleanup(boss, 2000, () => {
      if (boss.sprite?.active)
        boss.scene.explosions.play(
          boss.sprite.x,
          boss.sprite.y,
          "player_explosion",
          7,
          0.4,
        );
      cleanup();
    });
  }
}

export function playDeathAnimation(boss, onComplete) {
  if (!boss.sprite?.active || !boss.scene.textures.exists("aax-death")) {
    onComplete();
    return;
  }
  boss.sprite.setTexture("aax-death", 0);
  _playDeathFrameSequence(boss, 9, 150, onComplete);
}
