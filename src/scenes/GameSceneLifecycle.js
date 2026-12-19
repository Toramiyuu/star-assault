import { DebugLogger } from '../systems/DebugLogger.js';

function unbindGameSceneRunListeners(scene) {
  if (typeof window !== 'undefined' && window.__touchGameAction === scene._touchGameActionHandler) {
    window.__touchGameAction = null;
    window.__setTouchActionState?.(null);
  }
  if (typeof document !== 'undefined' && scene._onVisibilityChange) document.removeEventListener('visibilitychange', scene._onVisibilityChange);
  if (scene._onSceneSleep) scene.events?.off?.('sleep', scene._onSceneSleep);
  if (scene._onSceneWake) scene.events?.off?.('wake', scene._onSceneWake);
  if (scene._onBlackboxDecoded) scene.events?.off?.('blackboxDecoded', scene._onBlackboxDecoded);
  if (scene._onAbilityUnlocked) scene.events?.off?.('ability_unlocked', scene._onAbilityUnlocked);
  if (scene._onJoystickPointerDown) scene.input?.off?.('pointerdown', scene._onJoystickPointerDown);
  if (scene._onJoystickPointerUp) scene.input?.off?.('pointerup', scene._onJoystickPointerUp);
  if (scene._onGamePointerDown) scene.input?.off?.('pointerdown', scene._onGamePointerDown);
  if (scene._onGamePointerMove) scene.input?.off?.('pointermove', scene._onGamePointerMove);
  if (scene._onGamePointerUp) scene.input?.off?.('pointerup', scene._onGamePointerUp);
  if (scene._onBeaconKey) scene.input?.keyboard?.off?.('keydown-V', scene._onBeaconKey);
  scene._visibilityPauseToken = scene._sleepPauseToken = null;
  scene._onVisibilityChange = scene._onSceneSleep = scene._onSceneWake = null;
  scene._onBlackboxDecoded = scene._onAbilityUnlocked = null;
  scene._onJoystickPointerDown = scene._onJoystickPointerUp = null;
  scene._onGamePointerDown = scene._onGamePointerMove = scene._onGamePointerUp = null;
  scene._onBeaconKey = null;
  scene._touchGameActionHandler = null;
  scene.touchBoostHeld = false;
  scene.touchDriftHeld = false;
  scene._touchActionStateKey = null;
}

export function resetGameSceneRunState(scene) {
  scene._victoryTransitionTimer?.remove?.(false);
  scene._victoryTransitionTimer = null;

  unbindGameSceneRunListeners(scene);
  scene._narrativePauseToken?.release?.();
  scene._narrativePauseToken = null;
  scene._victoryTransitionStarted = false;
  scene._backgroundStartupReleased = false;
  scene._deferredLoadsStarted = false;
  scene._shutdownHandled = false;
}

export function bindSceneLifecycle(scene, cleanup) {
  const events = scene.events;
  if (!events) return;

  if (scene._sceneShutdownHandler) events.off('shutdown', scene._sceneShutdownHandler);
  if (scene._sceneDestroyHandler) events.off('destroy', scene._sceneDestroyHandler);

  const onShutdown = () => {
    events.off('destroy', onDestroy);
    scene._sceneShutdownHandler = null;
    scene._sceneDestroyHandler = null;
    cleanup.call(scene);
  };
  const onDestroy = () => {
    events.off('shutdown', onShutdown);
    scene._sceneShutdownHandler = null;
    scene._sceneDestroyHandler = null;
    cleanup.call(scene);
  };
  scene._sceneShutdownHandler = onShutdown;
  scene._sceneDestroyHandler = onDestroy;
  events.once('shutdown', onShutdown);
  events.once('destroy', onDestroy);
}

/**
 * Dispose resources that Phaser's display-list shutdown does not own.
 * Returns false when this run was already cleaned up.
 */
export function cleanupGameSceneResources(scene) {
  if (!scene || scene._shutdownHandled) return false;
  scene._shutdownHandled = true;

  scene._countdownTimer?.remove?.(false);
  scene._countdownTimer = null;
  scene._victoryTransitionTimer?.remove?.(false);
  scene._victoryTransitionTimer = null;
  unbindGameSceneRunListeners(scene);

  // Invalidate deferred callbacks before any manager teardown. A forced stale
  // RAF/timeout callback observes the generation change and cannot construct.
  scene.startup?.dispose?.();

  // Invalidate pause tokens before child teardown. Their destroy methods may
  // release a token, which must never resume physics during scene shutdown.
  scene.pauseManager?.dispose?.();

  scene.pauseMenu?.destroy?.();
  scene.sandboxPanel?.destroy?.();
  scene.boss?.destroy?.();
  scene.waveManager?.destroy?.();
  scene.weaponManager?.destroy?.();
  scene.upgradeManager?.destroy?.();
  scene.shipEvolution?.destroy?.();
  scene.statLogger?.destroy?.();
  scene.scrapyard?.destroy?.();
  scene.groundDrops?.destroy?.();
  scene.xpManager?.destroy?.();
  scene.dialogueOverlay?.destroy?.();
  scene.audio?.stopAllMusic?.();
  DebugLogger.instance?.stopPerfMonitor?.();

  const ownedManagers = [
    'minimapManager', 'edgeIndicators', 'comboCounter', 'cameraFX', 'particles',
    'bossArena', 'hazardManager', 'debrisManager', 'droneManager',
    'shieldSurfManager', 'distressManager', 'companionManager', 'beaconManager',
    'warpRiftManager', 'blackboxManager', 'weaponFusionManager',
    'timeDilationManager', 'shrineManager', 'gravityWellManager', 'lightManager',
    'raycastManager', 'perfMonitor', 'spaceStructureManager',
  ];
  for (const key of ownedManagers) {
    scene[key]?.destroy?.();
    scene[key] = null;
  }
  scene._gravityLensShader?.destroy?.();
  scene._gravityLensShader = null;
  scene._shieldBubbleShader?.destroy?.();
  scene._shieldBubbleShader = null;

  // Dispose after managers so any manager-owned handles can unregister
  // naturally first. Both services are intentionally per-run, never global.
  scene.resources?.dispose?.();
  scene.rng?.dispose?.();
  scene.features?.dispose?.();

  scene.pauseMenu = null;
  scene.sandboxPanel = null;
  scene.boss = null;
  scene.waveManager = null;
  scene.weaponManager = null;
  scene.upgradeManager = null;
  scene.shipEvolution = null;
  scene.statLogger = null;
  scene.scrapyard = null;
  scene.groundDrops = null;
  scene.xpManager = null;
  scene.dialogueOverlay = null;
  scene.pauseManager = null;
  scene.resources = null;
  scene.rng = null;
  scene.random = null;
  scene.startup = null;
  scene.features = null;

  if (typeof window !== 'undefined') {
    if (window.__SA_ACTIVE_GAME_SCENE === scene) {
      window.__SA_ACTIVE_GAME_SCENE = null;
      window.__setGameHudVisible?.(false);
    }
    if (window.__pauseGame === scene._pauseGameHook) window.__pauseGame = null;
    if (window.__runStats?.scene === scene) window.__runStats = null;
    window.__setTouchActionState?.(null);
  }
  scene._pauseGameHook = null;
  return true;
}
