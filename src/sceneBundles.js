let gameplayPromise = null;
let sandboxPromise = null;

function register(scenePlugin, key, SceneClass) {
  if (!scenePlugin?.manager?.keys?.[key]) scenePlugin.add(key, SceneClass, false);
}

/** Promise-cached route bundle; all synchronous downstream scene keys exist before transition. */
export function ensureGameplayScenes(scenePlugin) {
  if (!gameplayPromise) {
    gameplayPromise = Promise.all([
      import('./narrative/PrologueScene.js'),
      import('./scenes/StarterSelectScene.js'),
      import('./scenes/RunLoadScene.js'),
      import('./scenes/GameScene.js'),
      import('./narrative/EpilogueScene.js'),
      import('./scenes/ResultsScene.js'),
    ]).then(([prologue, starter, runLoad, game, epilogue, results]) => {
      register(scenePlugin, 'Prologue', prologue.PrologueScene);
      register(scenePlugin, 'StarterSelectScene', starter.StarterSelectScene);
      register(scenePlugin, 'RunLoad', runLoad.RunLoadScene);
      register(scenePlugin, 'Game', game.GameScene);
      register(scenePlugin, 'Epilogue', epilogue.EpilogueScene);
      register(scenePlugin, 'Results', results.ResultsScene);
      return true;
    }).catch((error) => {
      gameplayPromise = null;
      throw error;
    });
  }
  return gameplayPromise;
}

/** Development-only Sandbox route stays out of ordinary initial/gameplay bundles. */
export function ensureSandboxScenes(scenePlugin) {
  if (!sandboxPromise) {
    sandboxPromise = Promise.all([
      import('./scenes/RunLoadScene.js'),
      import('./scenes/SandboxScene.js'),
    ]).then(([runLoad, sandbox]) => {
      register(scenePlugin, 'RunLoad', runLoad.RunLoadScene);
      register(scenePlugin, 'Sandbox', sandbox.SandboxScene);
      return true;
    }).catch((error) => {
      sandboxPromise = null;
      throw error;
    });
  }
  return sandboxPromise;
}

