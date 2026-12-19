import { GAME } from "../config/constants.js";
import { SceneTransitionManager } from "../systems/SceneTransitionManager.js";
import { FEATURE_IDS } from "../config/featureCatalogue.js";

function _featureReady(scene, featureId, jobId, label) {
  const camera = scene.cameras?.main;
  const x = scene.player?.x ?? camera?.midPoint?.x ?? ((camera?.worldView?.x || 0) + (camera?.worldView?.width || GAME.WIDTH) / 2);
  const y = scene.player?.y ?? camera?.midPoint?.y ?? ((camera?.worldView?.y || 0) + (camera?.worldView?.height || GAME.HEIGHT) / 2);
  if (!scene.features?.isEnabled(featureId)) {
    scene.showFloatingText?.(x, y, `${label} DISABLED (${scene.features?.reason(featureId) || 'profile'})`, '#888888');
    return false;
  }
  if (scene.startup?.isReady(jobId)) return true;
  const status = scene.startup?.status(jobId) || 'unavailable';
  scene.showFloatingText?.(x, y, `${label} NOT READY (${status})`, '#ffaa44');
  return false;
}

function _cancelCountdown(scene) {
  if (scene._countdownTimer) {
    scene._countdownTimer.destroy();
    scene._countdownTimer = null;
  }
  if (scene._countdownText) {
    scene._countdownText.destroy();
    scene._countdownText = null;
  }
  // Ensure music is started if countdown was cancelled early
  scene.audio?.resume?.();
  scene.audio?.startMusic?.();
}

export function handleDevKey(scene, name, event) {
  if (name === "I") {
    scene.godMode = !scene.godMode;
    scene.showFloatingText(
      GAME.WIDTH / 2,
      GAME.HEIGHT / 2,
      scene.godMode ? "GOD MODE ON" : "GOD MODE OFF",
      scene.godMode ? "#00ff00" : "#ff4444",
    );
  }
  // B key: skip-to-boss (plain), Shift+B: beacon status dump, Ctrl+B: force-earn beacon
  if (name === "B" && !scene.isGameOver) {
    if (event?.shiftKey && scene.devMode) {
      if (!_featureReady(scene, FEATURE_IDS.BEACONS, 'beacons', 'BEACONS')) return;
      // Shift+B: dump beacon debug info to console (includes territory, turret, repair)
      const bm = scene.beaconManager;
      if (bm) {
        const beacons = bm.getBeacons();
        const inZone = bm.isPlayerInAnyZone();
        const territories = bm.getTerritories();
        const turretBullets = bm.getTurretBulletCount();
        const inTerritory = bm.isPlayerInTerritory();
        console.log('[Beacon Status]', {
          totalPlaced: bm.getTotalPlaced(),
          available: bm.getAvailableCount(),
          max: 9,
          inZone,
          inTerritory,
          territories: territories.length,
          territoryBeacons: territories.map(t =>
            t.beacons.map(b => `(${Math.round(b.x)},${Math.round(b.y)})`).join('-')),
          turretBullets,
          beacons: bm._beacons.map(b =>
            `(${Math.round(b.x)},${Math.round(b.y)}) HP:${b.hp}/${b.maxHP}${b.isDestroyed ? ' DESTROYED' : ''}`),
        });
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          `BEACONS: ${bm.getTotalPlaced()} placed | T:${territories.length} terr | zone=${inZone} terr=${inTerritory} | bullets:${turretBullets}`,
          "#00ccff");
      }
    } else if (event?.ctrlKey && scene.devMode) {
      if (!_featureReady(scene, FEATURE_IDS.BEACONS, 'beacons', 'BEACONS')) return;
      // Ctrl+B: force-damage nearest beacon by 100 HP (for testing destruction/repair)
      const bm = scene.beaconManager;
      const player = scene.player;
      if (bm && player?.active) {
        const nearest = bm.getNearestBeacon(player.x, player.y);
        if (nearest) {
          bm.damageBeacon(nearest, 100);
          scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
            `BEACON DAMAGED -100HP (now ${nearest.hp}/${nearest.maxHP})`, "#ff4444");
        } else {
          // Fallback: force-earn a beacon if no beacons placed yet
          bm._availableCount++;
          scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
            `FORCE BEACON EARNED (${bm.getAvailableCount()} avail)`, "#00ccff");
        }
      }
    } else {
      skipToBoss(scene);
    }
  }
  if (name === "N" && !scene.isGameOver) skipToNextWave(scene);
  if (name === "K") killAllEnemies(scene);
  if (name === "L") {
    // L = trigger next narrative taunt (dev), Shift handled via statLogger
    if (scene.narrative?._activeTaunts) {
      scene.narrative.triggerTaunt();
    } else {
      scene.statLogger?.dump();
    }
  }
  if (name === "U" && !scene.isGameOver) {
    // Force level-up
    if (scene.upgradeManager) {
      scene.upgradeManager.triggerCardSelection();
      scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2, "FORCE LEVEL UP", "#00ff88");
    }
  }
  if (name === "X" && !scene.isGameOver) {
    // Grant 50 XP
    if (scene.xpManager) {
      scene.xpManager.addXP(50);
      scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2, "+50 XP", "#00ff88");
    }
  }
  if (name === "M" && !scene.isGameOver) {
    // Force ship evolution to next level
    const evo = scene.shipEvolution;
    if (evo && evo.currentLevel < 6 && !evo._evolving) {
      const nextLevel = evo.currentLevel + 1;
      evo._evolving = true;
      evo._showEvolutionOverlay(nextLevel);
      scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2, `FORCE EVOLVE → LV${nextLevel}`, "#ffaa00");
    }
  }
  // ── Phase 31: Hazard dev tools ──────────────────────────────────────────────
  if (name === "H" && scene.devMode && !scene.isGameOver) {
    if (!_featureReady(scene, FEATURE_IDS.HAZARDS, 'hazards', 'HAZARDS')) return;
    if (event?.shiftKey) {
      // Shift+H: dump hazard status to console
      const hm = scene.hazardManager;
      if (hm) {
        const status = hm.getStatus();
        console.log('[Hazard Status]', status);
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          `HAZARDS: ${status.activeCount} active [${status.activeTypes.join(', ') || 'none'}]`, "#ff8800");
      }
    } else {
      // H: cycle through hazard types and force-spawn the next one
      const types = ['asteroid_storm', 'solar_flare', 'emp_pulse', 'black_hole'];
      const hm = scene.hazardManager;
      if (hm) {
        const idx = (hm._devCycleIndex || 0) % types.length;
        const type = types[idx];
        hm.forceSpawn(type);
        hm._devCycleIndex = idx + 1;
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2, `HAZARD: ${type}`, "#44ccff");
      }
    }
  }
  // ── Phase 32: Gravity well dev tools ─────────────────────────────────────────
  if (name === "G" && scene.devMode && !scene.isGameOver) {
    if (!_featureReady(scene, FEATURE_IDS.GRAVITY_WELLS, 'gravity-wells', 'GRAVITY WELLS')) return;
    if (event?.shiftKey) {
      // Shift+G: dump gravity well status to console
      const gwm = scene.gravityWellManager;
      if (gwm) {
        const wells = gwm.wells;
        console.log('[GravityWell Status]', {
          count: wells.length,
          positions: wells.map(w => `(${Math.round(w.x)},${Math.round(w.y)})`),
        });
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          `GRAVITY WELLS: ${wells.length} placed`, "#4488ff");
      }
    } else {
      // G: teleport player to nearest gravity well (500px away for approach testing)
      const gwm = scene.gravityWellManager;
      const player = scene.player;
      if (gwm && player?.active) {
        // Find closest well to player
        let closest = null;
        let closestDist = Infinity;
        for (const w of gwm.wells) {
          const d = Math.hypot(w.x - player.x, w.y - player.y);
          if (d < closestDist) {
            closestDist = d;
            closest = w;
          }
        }
        if (closest) {
          // Teleport 500px away from the well center (toward current player direction)
          const angle = Math.atan2(player.y - closest.y, player.x - closest.x);
          player.x = closest.x + Math.cos(angle) * 500;
          player.y = closest.y + Math.sin(angle) * 500;
          scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
            `TELEPORT -> WELL (${Math.round(closest.x)},${Math.round(closest.y)})`, "#4488ff");
        }
      }
    }
  }
  // ── Phase 33: Debris dev tools ───────────────────────────────────────────────
  if (name === "D" && scene.devMode && !scene.isGameOver) {
    if (!_featureReady(scene, FEATURE_IDS.DEBRIS, 'debris', 'DEBRIS')) return;
    if (event?.shiftKey) {
      // Shift+D: dump debris + drone status to console
      const dm = scene.debrisManager;
      const drm = scene.droneManager;
      if (dm) {
        const inv = dm.getInventory();
        const count = dm.getDebrisCount();
        const droneCount = drm?.getDroneCount() ?? 0;
        const droneInfo = drm?.getActiveDrones().map(d => {
          const remaining = Math.max(0, 60000 - (scene.time.now - d.spawnTime));
          return `${d.type}(${Math.round(remaining / 1000)}s)`;
        }).join(', ') || 'none';
        // Phase 35: include distress status in Shift+D dump
        const distMgr = scene.distressManager;
        const distStatus = distMgr?.getStatus();
        // Phase 35 Plan 02: include companion info in debug dump
        const compMgr = scene.companionManager;
        const compCount = compMgr?.getCompanionCount() ?? 0;
        const compInfo = compMgr?.companions.map(c => {
          return `${c.weaponType}(HP:${c.hp}/${c.maxHP})`;
        }).join(', ') || 'none';
        console.log('[Debris Status]', { count, inventory: inv, drones: droneCount, droneInfo });
        if (distStatus) console.log('[Distress Status]', distStatus);
        if (compCount > 0) console.log('[Companion Status]', { count: compCount, companions: compInfo });
        const invStr = Object.entries(inv).map(([k, v]) => `${k}:${v}`).join(' ') || 'empty';
        const distStr = distStatus ? ` | DIST: ${distStatus.state} #${distStatus.eventCount}` : '';
        const compStr = compCount > 0 ? ` | COMP: ${compCount}` : '';
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          `DEBRIS: ${count} | inv: ${invStr} | DRONES: ${droneCount}${distStr}${compStr}`, "#44ffcc");
      }
    } else {
      // D: spawn 5 debris fragments of random types around the player
      const dm = scene.debrisManager;
      const player = scene.player;
      if (dm && player?.active) {
        const types = ['grunt', 'zigzagger', 'diver', 'formation_leader', 'bomber', 'asteroid'];
        for (let i = 0; i < 5; i++) {
          const type = types[Math.floor(Math.random() * types.length)];
          const ox = player.x + (Math.random() - 0.5) * 400;
          const oy = player.y + (Math.random() - 0.5) * 400;
          dm.forceSpawnDebris(ox, oy, type);
        }
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2, "SPAWN 5 DEBRIS", "#44ffcc");
      }
    }
  }
  // ── Phase 33 Plan 02: Drone dev tools ─────────────────────────────────────────
  if (name === "J" && scene.devMode && !scene.isGameOver) {
    if (!_featureReady(scene, FEATURE_IDS.DRONES, 'drones', 'DRONES')) return;
    // J: force-assemble a drone (cycles through enemy types)
    const drm = scene.droneManager;
    if (drm) {
      const types = ['grunt', 'zigzagger', 'diver', 'formation_leader', 'bomber', 'asteroid'];
      const idx = (drm._devCycleIndex || 0) % types.length;
      const type = types[idx];
      drm.assembleDrone(type);
      drm._devCycleIndex = idx + 1;
      scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
        `FORCE DRONE: ${type} (${drm.getDroneCount()}/${3})`, "#ff88ff");
    }
  }
  // ── Phase 35 Plan 02: Companion dev tools ──────────────────────────────────
  if (name === "C" && scene.devMode && !scene.isGameOver) {
    if (!_featureReady(scene, FEATURE_IDS.COMPANIONS, 'companions', 'COMPANIONS')) return;
    // C: force-add a companion with random weapon type
    const cm = scene.companionManager;
    if (cm && scene.player?.active) {
      const types = ['pulse', 'spread', 'laser', 'seeker', 'plasma'];
      const weaponType = types[Math.floor(Math.random() * types.length)];
      cm.addCompanion({
        weaponType,
        x: scene.player.x + 100,
        y: scene.player.y + 100,
      });
      scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
        `FORCE COMPANION: ${weaponType} (${cm.getCompanionCount()}/${3})`, "#44ccff");
    }
  }
  // ── Phase 35: Distress signal dev tools ────────────────────────────────────
  if (name === "Y" && scene.devMode && !scene.isGameOver) {
    if (!_featureReady(scene, FEATURE_IDS.DISTRESS, 'distress', 'DISTRESS')) return;
    // Y: force-trigger a distress event immediately
    const dm = scene.distressManager;
    if (dm) {
      dm._announceEvent();
      scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
        `DISTRESS EVENT TRIGGERED (#${dm._eventCount + 1})`, "#ffcc00");
    }
  }
  // ── Phase 37: Warp rift dev tools (R key — W conflicts with WASD movement) ─
  if (name === "R" && scene.devMode && !scene.isGameOver) {
    if (!_featureReady(scene, FEATURE_IDS.WARP_RIFTS, 'warp-rifts', 'WARP RIFTS')) return;
    if (event?.ctrlKey) {
      // Ctrl+R: force-enter a pocket dimension directly (skip needing a rift)
      // Sets runElapsed to 1000000 to test mini-boss variant
      const player = scene.player;
      if (player?.active) {
        const transitionData = {
          returnX: player.x,
          returnY: player.y,
          runElapsed: 1000000, // >15min to trigger mini-boss
          score: scene.score,
          totalKills: scene.totalKills,
          credits: scene.credits || 0,
          playerHP: scene.hp,
          playerMaxHP: scene.playerMaxHP,
          playerShield: scene.playerShieldCurrent,
          playerMaxShield: scene.playerShield,
          seed: scene.rng?.seed || scene.runSeed || 'starassault-default',
          starterWeaponId: scene.weaponManager?._starterWeaponId,
          devMode: scene.devMode,
          currentWave: scene.waveManager?.currentWave ?? 1,
        };
        // PocketDimensionScene removed — rift encounters now happen in-world
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          'FORCE RIFT ENCOUNTER (Void Walker)', "#8844ff");
        scene.warpRiftManager?.forceEncounter?.();
      }
    } else if (event?.shiftKey) {
      // Shift+R: dump warp rift status to console
      const wrm = scene.warpRiftManager;
      if (wrm) {
        const status = wrm.getStatus();
        console.log('[WarpRift Status]', status);
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          `RIFTS: ${status.activeCount} active | remaining: ${status.remaining.join('s, ')}s | run: ${status.runElapsed}s`,
          "#8844ff");
      }
    } else {
      // R: force-spawn a warp rift 500px from player
      const wrm = scene.warpRiftManager;
      if (wrm) {
        wrm.forceSpawn();
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          `WARP RIFT SPAWNED (${wrm.getRifts().length} active)`, "#8844ff");
      }
    }
  }
  // ── Phase 40: Time dilation dev tools (T key) ────────────────────────────
  if (name === "T" && scene.devMode && !scene.isGameOver) {
    if (!_featureReady(scene, FEATURE_IDS.TIME_DILATION, 'time-dilation', 'TIME DILATION')) return;
    if (event?.shiftKey) {
      // Shift+T: dump time dilation status to console (includes session stats)
      const tdm = scene.timeDilationManager;
      if (tdm) {
        const active = tdm.isActive();
        const affected = tdm._affectedEnemies?.size ?? 0;
        const kills = tdm._totalKillsInField;
        const xp = tdm._totalXPInField;
        const field = tdm._activeField;
        const remaining = field ? Math.max(0, field.duration - (scene.time.now - field.startTime)) : 0;
        const sessionStats = tdm.getSessionStats();
        console.log('[TimeDilation Status]', {
          active, affected, kills, xp,
          position: field ? `(${Math.round(field.x)},${Math.round(field.y)})` : 'none',
          remaining: `${Math.round(remaining / 1000)}s`,
          session: sessionStats,
        });
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          `TDIL: ${active ? 'ACTIVE' : 'inactive'} | ${affected} enemies | ${kills} kills | ${Math.round(remaining / 1000)}s left | sess:${sessionStats.activations}`,
          "#6644ff");
      }
    } else {
      // T: force-activate time dilation field at player position
      const tdm = scene.timeDilationManager;
      const player = scene.player;
      if (tdm && player?.active) {
        tdm.activateField(player.x, player.y);
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          'TIME DILATION ACTIVATED', "#6644ff");
      }
    }
  }
  // ── Phase 39: Weapon fusion dev tools (F key) ────────────────────────────
  if (name === "F" && scene.devMode && !scene.isGameOver) {
    if (!_featureReady(scene, FEATURE_IDS.WEAPON_FUSION, 'weapon-fusion', 'WEAPON FUSION')) return;
    if (event?.shiftKey) {
      // Shift+F: dump fusion status to console with active weapon details and log
      const wfm = scene.weaponFusionManager;
      if (wfm) {
        const status = wfm.getStatus();
        console.log('[Fusion Status]', status);
        // Active fused weapons summary: names + levels
        const activeStr = status.activeFusedWeapons.length
          ? status.activeFusedWeapons.map(w => `${w.name} L${w.level}`).join(', ')
          : 'none';
        const logStr = status.fusionLog.length
          ? status.fusionLog.join(' | ')
          : 'no fusions yet';
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          `FUSION: ${status.fusionCount}/${status.maxFusions} | ${activeStr}`,
          "#FFD700");
        console.log(`[Fusion Log] ${logStr}`);
      }
    } else {
      // F: force 2 random owned weapons to max level for testing fusion
      const wfm = scene.weaponFusionManager;
      if (wfm) {
        const count = wfm.forceMaxLevel();
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          `FORCE MAX LEVEL (${count} weapons maxed)`, "#FFD700");
      }
    }
  }
  // ── Phase 38: Blackbox bounty dev tools (X key) ──────────────────────────
  if (name === "X" && scene.devMode && !scene.isGameOver) {
    if (!_featureReady(scene, FEATURE_IDS.BLACKBOXES, 'blackboxes', 'BLACKBOXES')) return;
    if (event?.shiftKey) {
      // Shift+X: dump blackbox status to console
      const bbm = scene.blackboxManager;
      if (bbm) {
        const status = bbm.getStatus();
        console.log('[Blackbox Status]', status);
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          `BBOX: carry=${status.carried} world=${status.worldCount} death=${status.deathDropCount} | ${status.penalties.spawnBonus} spawn, ${status.penalties.speedPenalty} speed`,
          "#44ccff");
      }
    } else {
      // X: spawn blackbox at player position
      const bbm = scene.blackboxManager;
      const player = scene.player;
      if (bbm && player?.active) {
        bbm.spawnBlackbox(player.x, player.y);
        scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2,
          `BLACKBOX SPAWNED (${bbm._worldBlackboxes.length} in world)`, "#44ccff");
      }
    }
  }
  if (name === "F9") {
    // Dump full debug log to console (DIAG-07) — no import needed, reads window global
    const logger = window.debugLog;
    if (logger) {
      logger.dumpToConsole();
      scene.showFloatingText(GAME.WIDTH / 2, GAME.HEIGHT / 2, "DEBUG LOG DUMPED", "#ff8800");
    }
  }
}

export function skipToBoss(scene) {
  // Cancel initial countdown if still running — prevents onComplete from
  // calling startNextWave() again and overriding the boss entry state
  _cancelCountdown(scene);

  // Clear any active cutscene/dialogue state
  scene.cutscenePlaying = false;

  // Clear all enemies and bullets — snapshot array to avoid index-shift during destroy
  [...scene.enemies.getChildren()].forEach((e) => {
    const exh = e.getData?.('exhaustSprite');
    if (exh) exh.destroy();
    e.destroy();
  });
  [...scene.enemyBullets.getChildren()].forEach((b) => {
    b.setActive(false).setVisible(false);
    b.body.enable = false;
  });
  if (scene.boss.active) {
    if (scene.boss.aaxBoss) {
      scene.boss.aaxBoss.cleanup?.();
      scene.boss.aaxBoss.active = false;
    }
    if (scene.boss._activeAreaBoss) {
      scene.boss._activeAreaBoss._isDead = true;
      scene.boss._activeAreaBoss.sprite?.destroy();
      scene.boss._activeAreaBoss = null;
      scene.areaBoss = null;
    }
    scene.boss.active = false;
    scene.boss.sprite?.destroy();
    scene.boss.sprite = null;
    scene.hud.hideBossHP();
  }
  // Skip to the next boss wave from current position
  const cur = scene.waveManager.currentWave;
  const bossWaves = [4, 8, 12];
  const nextBoss = bossWaves.find(w => w > cur) ?? bossWaves[bossWaves.length - 1];
  scene.waveManager.currentWave = nextBoss - 1; // startNextWave increments by 1
  scene.waveManager.waveActive = false;
  scene.waveManager.startNextWave();
}

export function skipToNextWave(scene) {
  _cancelCountdown(scene);
  // Clear all enemies and bullets — snapshot array to avoid index-shift during destroy
  [...scene.enemies.getChildren()].forEach((e) => {
    const exh = e.getData?.('exhaustSprite');
    if (exh) exh.destroy();
    e.destroy();
  });
  [...scene.enemyBullets.getChildren()].forEach((b) => {
    b.setActive(false).setVisible(false);
    b.body.enable = false;
  });
  scene.waveManager.waveActive = false;
  scene.waveManager.startNextWave();
}

export function killAllEnemies(scene) {
  [...scene.enemies.getChildren()].forEach((e) => {
    if (e.active) {
      const exh = e.getData?.('exhaustSprite');
      if (exh) exh.destroy();
      scene.explosions.play(e.x, e.y, "enemy_explosion", 9, 0.12);
      e.destroy();
    }
  });
  if (scene.boss.active) {
    if (scene.boss.aaxBoss?.active) {
      scene.boss.aaxBoss.hp = 0;
      scene.boss.aaxBoss.defeat();
    } else if (scene.boss._activeAreaBoss && !scene.boss._activeAreaBoss._isDead) {
      scene.boss._activeAreaBoss.hp = 0;
      scene.boss._activeAreaBoss._die();
    } else if (scene.boss.sprite?.active) {
      scene.boss.hp = 0;
      scene.boss.defeat();
    }
  }
}
