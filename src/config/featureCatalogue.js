/**
 * Authoritative run feature catalogue.
 *
 * Core systems are declared here too so profiles/overrides cannot accidentally
 * turn off the minimum playable loop. Optional systems may depend on another
 * optional feature; FeatureGateService resolves those dependencies before any
 * manager is constructed.
 */
export const FEATURE_IDS = Object.freeze({
  CORE_COMBAT: 'core.combat',
  CORE_WAVES: 'core.waves',
  CORE_BOSSES: 'core.bosses',
  CORE_SCORE: 'core.score',
  NARRATIVE: 'story.narrative',
  AMBIENT_AUDIO: 'audio.ambient',
  HAZARDS: 'world.hazards',
  TOTEMS: 'world.totems',
  SHRINES: 'world.shrines',
  GRAVITY_WELLS: 'world.gravity-wells',
  DEBRIS: 'world.debris',
  DRONES: 'allies.drones',
  SHIELD_SURF: 'combat.shield-surf',
  DISTRESS: 'events.distress',
  COMPANIONS: 'allies.companions',
  BEACONS: 'world.beacons',
  WARP_RIFTS: 'events.warp-rifts',
  BLACKBOXES: 'rewards.blackboxes',
  WEAPON_FUSION: 'progression.weapon-fusion',
  TIME_DILATION: 'world.time-dilation',
  SPACE_STRUCTURES: 'world.space-structures',
  GRAVITY_LENS: 'visual.gravity-lens',
  SHIELD_BUBBLE: 'visual.shield-bubble',
  RUNTIME_WARMUP: 'delivery.runtime-warmup',
  LATE_ASSETS: 'delivery.late-assets',
});

const required = (description) => Object.freeze({ required: true, defaultEnabled: true, dependencies: [], description });
const optional = (description, dependencies = []) => Object.freeze({
  required: false,
  defaultEnabled: true,
  dependencies: Object.freeze([...dependencies]),
  description,
});

export const FEATURE_CATALOGUE = Object.freeze({
  [FEATURE_IDS.CORE_COMBAT]: required('Player, weapon, damage and XP loop.'),
  [FEATURE_IDS.CORE_WAVES]: required('Wave spawning and enemy lifecycle.'),
  [FEATURE_IDS.CORE_BOSSES]: required('Boss progression and final victory path.'),
  [FEATURE_IDS.CORE_SCORE]: required('Score and run-stat ownership.'),
  [FEATURE_IDS.NARRATIVE]: optional('Dialogue, taunts and story surfaces.'),
  [FEATURE_IDS.AMBIENT_AUDIO]: optional('Engine and space ambient loops.'),
  [FEATURE_IDS.HAZARDS]: optional('Environmental hazard scheduler.'),
  [FEATURE_IDS.TOTEMS]: optional('Risk/reward world totems.'),
  [FEATURE_IDS.SHRINES]: optional('World encounter shrines.', [FEATURE_IDS.TOTEMS]),
  [FEATURE_IDS.GRAVITY_WELLS]: optional('Gravity landmarks and slingshot play.', [FEATURE_IDS.TOTEMS]),
  [FEATURE_IDS.DEBRIS]: optional('Collectible debris and crafting inventory.'),
  [FEATURE_IDS.DRONES]: optional('Debris-built drone allies.', [FEATURE_IDS.DEBRIS]),
  [FEATURE_IDS.SHIELD_SURF]: optional('Shield surf and ram upgrade path.'),
  [FEATURE_IDS.DISTRESS]: optional('Distress escort event scheduler.'),
  [FEATURE_IDS.COMPANIONS]: optional('Rescued formation companions.', [FEATURE_IDS.DISTRESS]),
  [FEATURE_IDS.BEACONS]: optional('Placeable beacon territory network.'),
  [FEATURE_IDS.WARP_RIFTS]: optional('In-world warp rift encounters.'),
  [FEATURE_IDS.BLACKBOXES]: optional('Blackbox drops, carry and decode rewards.'),
  [FEATURE_IDS.WEAPON_FUSION]: optional('Max-level weapon fusion prompts.'),
  [FEATURE_IDS.TIME_DILATION]: optional('Totem-triggered time dilation fields.', [FEATURE_IDS.TOTEMS]),
  [FEATURE_IDS.SPACE_STRUCTURES]: optional('Stations, turrets and flyover shadows.'),
  [FEATURE_IDS.GRAVITY_LENS]: optional('Gravity-well lens shader.', [FEATURE_IDS.GRAVITY_WELLS]),
  [FEATURE_IDS.SHIELD_BUBBLE]: optional('Shield-surf bubble shader.', [FEATURE_IDS.SHIELD_SURF]),
  [FEATURE_IDS.RUNTIME_WARMUP]: optional('Background runtime texture warmup.'),
  [FEATURE_IDS.LATE_ASSETS]: optional('Late-run optional asset queue.'),
});

const allEnabled = Object.freeze(Object.fromEntries(Object.keys(FEATURE_CATALOGUE).map((id) => [id, true])));
const coreOnly = Object.freeze(Object.fromEntries(Object.entries(FEATURE_CATALOGUE).map(([id, entry]) => [id, !!entry.required])));
const sandboxFeatures = Object.freeze({ ...coreOnly, [FEATURE_IDS.RUNTIME_WARMUP]: true });

export const FEATURE_PROFILES = Object.freeze({
  full: Object.freeze({ description: 'Complete production experience.', features: allEnabled }),
  focused: Object.freeze({ description: 'Core loop only; opt into individual systems.', features: coreOnly }),
  test: Object.freeze({ description: 'Deterministic core-only test baseline.', features: coreOnly }),
  sandbox: Object.freeze({ description: 'Weapon sandbox core with UI texture warmup and no world orchestration.', features: sandboxFeatures }),
});

export const DEFAULT_FEATURE_PROFILE = 'full';

export function validateFeatureCatalogue(catalogue = FEATURE_CATALOGUE, profiles = FEATURE_PROFILES) {
  const errors = [];
  const ids = new Set(Object.keys(catalogue));
  for (const [id, entry] of Object.entries(catalogue)) {
    for (const dependency of entry.dependencies || []) {
      if (!ids.has(dependency)) errors.push(`Feature "${id}" has unknown dependency "${dependency}".`);
      if (dependency === id) errors.push(`Feature "${id}" depends on itself.`);
    }
  }
  const visiting = new Set();
  const visited = new Set();
  const visit = (id) => {
    if (visiting.has(id)) {
      errors.push(`Feature dependency cycle includes "${id}".`);
      return;
    }
    if (visited.has(id) || !catalogue[id]) return;
    visiting.add(id);
    for (const dependency of catalogue[id].dependencies || []) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of ids) visit(id);
  for (const [name, profile] of Object.entries(profiles)) {
    for (const id of Object.keys(profile.features || {})) {
      if (!ids.has(id)) errors.push(`Profile "${name}" references unknown feature "${id}".`);
    }
    for (const [id, entry] of Object.entries(catalogue)) {
      if (entry.required && profile.features?.[id] === false) {
        errors.push(`Profile "${name}" disables required feature "${id}".`);
      }
    }
  }
  return Object.freeze({ valid: errors.length === 0, errors: Object.freeze(errors) });
}
