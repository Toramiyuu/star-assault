// AAXBossHornMode coordinates use camera.worldView or screen-space (Phase 22).
import { triggerPhase2Transformation, stopCombatTaunts } from "./AAXBossEffects.js";

export function triggerHornModeTransition(boss) {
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
  triggerPhase2Transformation(boss, () => {
    _continueHornModeTransition(boss);
  });
}

function _continueHornModeTransition(boss) {
  boss.scene.cameras.main.shake(500, 0.025);
  boss.scene.cameras.main.flash(400, 255, 60, 0);
  boss.scene.audio.playBossLaughAngry();

  if (boss.sprite?.active && boss.scene.textures.exists("aax-horn-entry")) {
    boss.sprite.setTexture("aax-horn-entry", 0);
    // Scale based on head size (top-of-head to chin), not full frame.
    // Horns extend beyond the head — roughly 30% of the 736px frame is horns.
    boss.sprite.setScale(280 / (736 * 0.70));
  }

  // Screen-space text — uses setScrollFactor(0), so use camera viewport dimensions
  const hmCam = boss.scene.cameras.main;
  const txt = boss.scene.add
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
    .setScale(0);

  boss.scene.tweens.add({
    targets: txt,
    scaleX: 1,
    scaleY: 1,
    duration: 350,
    ease: "Back.easeOut",
    onComplete: () => {
      boss.scene.time.delayedCall(500, () => {
        _playFrameSequence(boss, 9, 110, () => {
          boss.scene.time.delayedCall(400, () => {
            boss.scene.tweens.add({
              targets: txt,
              alpha: 0,
              duration: 300,
              onComplete: () => {
                txt.destroy();
                _startHornMode(boss);
              },
            });
          });
        });
      });
    },
  });
}

function _playFrameSequence(boss, frameCount, frameDelay, onComplete) {
  boss.sprite?.setFrame(0);
  let frame = 1;
  const timer = boss.scene.time.addEvent({
    delay: frameDelay,
    loop: true,
    callback: () => {
      if (!boss.sprite?.active) {
        timer.destroy();
        return;
      }
      boss.sprite.setFrame(frame);
      frame++;
      if (frame >= frameCount) {
        timer.destroy();
        onComplete();
      }
    },
  });
}

function _startHornMode(boss) {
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

  if (boss.sprite?.active && boss.scene.textures.exists("aax-expressions")) {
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
  boss.scene.cutscenePlaying = true;
  boss.scene.dialogueOverlay?.show({
    portrait: 'boss01_flight_0',
    name: 'DEVIL ALEX',
    lines: ["You thought that was a fight? Now we begin."],
    onDismiss: () => {
      // HP refill to Horn Mode pool (locked decision)
      boss.maxHP = boss.hornModeMaxHP;
      boss.hp = boss.maxHP;
      boss.cutsceneActive = false;
      boss.scene.cutscenePlaying = false;
      boss._redrawHUDFill();
      // Fire any queued level-up now that cutscene is fully done
      if (boss.scene.upgradeManager?._queuedLevelUp) {
        boss.scene.upgradeManager._queuedLevelUp = false;
        boss.scene.time.delayedCall(800, () => {
          boss.scene.upgradeManager.triggerCardSelection();
        });
      }
    }
  });
}

export function cleanupAlexOrbitals(boss) {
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
  boss.scene.cutscenePlaying = false;
}

export function defeatBoss(boss) {
  console.warn("[BOSS] DEFEATED — hp:", boss.hp);
  stopCombatTaunts(boss);
  // Phase 12: clean up all orbital drones before defeat sequence
  cleanupAlexOrbitals(boss);
  boss.active = false;
  boss.scene.audio.playBossDeathScream();
  const pts = boss.scene.scoreManager.addBossKill(
    boss.scene.waveManager.currentWave,
  );
  boss.scene.score = boss.scene.scoreManager.score;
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

  const cleanup = () => {
    if (boss.sprite) {
      boss.sprite.destroy();
      boss.sprite = null;
    }
    if (boss.aura) {
      boss.aura.destroy();
      boss.aura = null;
    }
    boss.scene.time.delayedCall(1500, () => {
      defeatText.destroy();
      boss.bossManager.onAAXBossDefeated();
    });
  };

  if (boss.hornModeActive && boss.scene.textures.exists("aax-death")) {
    playDeathAnimation(boss, () => {
      boss.scene.time.delayedCall(300, () => {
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
    boss.scene.time.delayedCall(2000, () => {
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
  _playFrameSequence(boss, 9, 150, onComplete);
}
