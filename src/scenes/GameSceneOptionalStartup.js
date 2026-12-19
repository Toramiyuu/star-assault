import { FEATURE_IDS } from '../config/featureCatalogue.js';
import { installDeferredManager } from '../systems/DeferredStartupOrchestrator.js';
import { NarrativeManager } from '../narrative/NarrativeManager.js';
import { HazardManager } from '../systems/HazardManager.js';
import { GravityWellManager } from '../systems/GravityWellManager.js';
import { DebrisManager } from '../systems/DebrisManager.js';
import { DroneManager } from '../systems/DroneManager.js';
import { ShieldSurfManager } from '../systems/ShieldSurfManager.js';
import { DistressManager } from '../systems/DistressManager.js';
import { CompanionManager } from '../systems/CompanionManager.js';
import { BeaconManager } from '../systems/BeaconManager.js';
import { WarpRiftManager } from '../systems/WarpRiftManager.js';
import { BlackboxManager } from '../systems/BlackboxManager.js';
import { WeaponFusionManager } from '../systems/WeaponFusionManager.js';
import { TimeDilationManager } from '../systems/TimeDilationManager.js';
import { ShrineManager } from '../systems/ShrineManager.js';
import { TotemManager } from '../systems/TotemManager.js';
import { SpaceStructureManager } from '../systems/SpaceStructureManager.js';
import { DebugLogger } from '../systems/DebugLogger.js';
import { createGravityLensShader } from '../shaders/GravityLensShader.js';
import { createShieldBubble } from '../shaders/ShieldBubbleShader.js';
import { createRuntimeAssetWarmupTasks } from '../utils/runtimeAssetWarmup.js';

/** The one production wiring table for GameScene optional startup jobs. */
export function configureGameSceneOptionalStartup(scene) {
  const add = (job) => scene.startup.register(job);
  const install = (key, factory, initialize) => installDeferredManager(scene, key, factory, initialize);
  add({ id: 'narrative', featureId: FEATURE_IDS.NARRATIVE, priority: 10,
    run: () => install('narrative', () => new NarrativeManager(scene)) });
  add({ id: 'totems', featureId: FEATURE_IDS.TOTEMS, priority: 20,
    run: () => install('totemManager', () => new TotemManager(scene, scene.rng.stream('world/totems')), (manager) => manager.init()) });
  add({ id: 'shrines', featureId: FEATURE_IDS.SHRINES, priority: 30, dependsOn: ['totems'],
    run: () => install('shrineManager', () => new ShrineManager(scene, scene.rng.stream('world/shrines')), (manager) => manager.init()) });
  add({ id: 'gravity-wells', featureId: FEATURE_IDS.GRAVITY_WELLS, priority: 40, dependsOn: ['totems'],
    run: () => install('gravityWellManager', () => new GravityWellManager(scene, scene.rng.stream('world/gravity')), (manager) => manager.init()) });
  add({ id: 'hazards', featureId: FEATURE_IDS.HAZARDS, priority: 50,
    run: () => { HazardManager.createTextures(scene); install('hazardManager', () => new HazardManager(scene, scene.rng.stream('hazards'))); } });
  add({ id: 'debris', featureId: FEATURE_IDS.DEBRIS, priority: 60,
    run: () => { DebrisManager.createTextures(scene); install('debrisManager', () => new DebrisManager(scene)); } });
  add({ id: 'drones', featureId: FEATURE_IDS.DRONES, priority: 70, dependsOn: ['debris'],
    run: () => { DroneManager.createTextures(scene); install('droneManager', () => new DroneManager(scene)); } });
  add({ id: 'shield-surf', featureId: FEATURE_IDS.SHIELD_SURF, priority: 80,
    run: () => install('shieldSurfManager', () => new ShieldSurfManager(scene)) });
  add({ id: 'distress', featureId: FEATURE_IDS.DISTRESS, priority: 90,
    run: () => { DistressManager.createTextures(scene); install('distressManager', () => new DistressManager(scene, scene.rng.stream('events/distress'))); } });
  add({ id: 'companions', featureId: FEATURE_IDS.COMPANIONS, priority: 100, dependsOn: ['distress'],
    run: () => { CompanionManager.createTextures(scene); install('companionManager', () => new CompanionManager(scene)); } });
  add({ id: 'beacons', featureId: FEATURE_IDS.BEACONS, priority: 110,
    run: () => { BeaconManager.createTextures(scene); install('beaconManager', () => new BeaconManager(scene, scene.rng.stream('world/beacons'))); } });
  add({ id: 'warp-rifts', featureId: FEATURE_IDS.WARP_RIFTS, priority: 120,
    run: () => install('warpRiftManager', () => new WarpRiftManager(scene, scene.rng.stream('events/rifts'))) });
  add({ id: 'blackboxes', featureId: FEATURE_IDS.BLACKBOXES, priority: 130,
    run: () => {
      install('blackboxManager', () => new BlackboxManager(scene));
      try {
        scene._onBlackboxDecoded = (data) => {
          if (!scene.blackboxManager) return;
          DebugLogger.instance?.log('BBOX', `[Blackbox] Decoded event received: ${data.count} box(es) at station ${data.stationIndex}`);
          const options = scene.blackboxManager._generateRewardOptions(data.count);
          scene.blackboxManager._showRewardUI(options, data.count);
        };
        scene.events.on('blackboxDecoded', scene._onBlackboxDecoded);
      } catch (error) {
        if (scene._onBlackboxDecoded) scene.events?.off?.('blackboxDecoded', scene._onBlackboxDecoded);
        scene.blackboxManager?.destroy?.();
        scene.blackboxManager = null;
        scene._onBlackboxDecoded = null;
        throw error;
      }
    } });
  add({ id: 'weapon-fusion', featureId: FEATURE_IDS.WEAPON_FUSION, priority: 140,
    run: () => install('weaponFusionManager', () => new WeaponFusionManager(scene)) });
  add({ id: 'time-dilation', featureId: FEATURE_IDS.TIME_DILATION, priority: 150, dependsOn: ['totems'],
    run: () => install('timeDilationManager', () => new TimeDilationManager(scene)) });
  for (const [index, key] of ['figgykun_normal', 'figgykun_normal2', 'figgykun_blink'].entries()) {
    add({ id: `portrait-warmup-${index + 1}`, featureId: FEATURE_IDS.NARRATIVE, priority: 200 + index,
      dependsOn: ['narrative'], run: () => scene._warmDialoguePortrait(key) });
  }
  add({ id: 'gravity-lens', featureId: FEATURE_IDS.GRAVITY_LENS, tier: 'background', priority: 10, delayMs: 150,
    dependsOn: ['gravity-wells'], run: () => { scene._gravityLensShader = createGravityLensShader(scene); } });
  add({ id: 'shield-bubble', featureId: FEATURE_IDS.SHIELD_BUBBLE, tier: 'background', priority: 20,
    dependsOn: ['shield-surf'], run: () => { scene._shieldBubbleShader = createShieldBubble(scene); } });
  add({ id: 'space-structures', featureId: FEATURE_IDS.SPACE_STRUCTURES, tier: 'background', priority: 30, delayMs: 350,
    run: () => {
      SpaceStructureManager.createTextures(scene);
      install('spaceStructureManager', () => new SpaceStructureManager(scene, scene.rng.stream('world/structures')), (manager) => manager.init());
    } });
  let priorWarmupJob = null;
  for (const [index, task] of createRuntimeAssetWarmupTasks(scene).entries()) {
    const id = `runtime-warmup-${task.id}`;
    add({
      id,
      featureId: FEATURE_IDS.RUNTIME_WARMUP,
      tier: 'background',
      priority: 40 + index,
      delayMs: index === 0 ? 5500 : 0,
      dependsOn: priorWarmupJob ? [priorWarmupJob] : [],
      run: task.run,
    });
    priorWarmupJob = id;
  }
  add({ id: 'late-assets', featureId: FEATURE_IDS.LATE_ASSETS, tier: 'background', priority: 1000, delayMs: 6000,
    run: () => scene._startDeferredLoads() });
  return scene.startup;
}
