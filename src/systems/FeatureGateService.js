import {
  DEFAULT_FEATURE_PROFILE,
  FEATURE_CATALOGUE,
  FEATURE_PROFILES,
  validateFeatureCatalogue,
} from '../config/featureCatalogue.js';

/** Resolves one immutable feature decision set for one scene run. */
export class FeatureGateService {
  constructor({ profile = DEFAULT_FEATURE_PROFILE, overrides = {} } = {}) {
    const validation = validateFeatureCatalogue();
    if (!validation.valid) throw new Error(`[features] Invalid catalogue: ${validation.errors.join(' ')}`);
    if (!Object.hasOwn(FEATURE_PROFILES, profile)) {
      throw new RangeError(`[features] Unknown profile "${profile}". Expected one of: ${Object.keys(FEATURE_PROFILES).join(', ')}.`);
    }
    if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
      throw new TypeError('[features] overrides must be an object keyed by stable feature ID.');
    }
    for (const [id, value] of Object.entries(overrides)) {
      if (!Object.hasOwn(FEATURE_CATALOGUE, id)) {
        throw new RangeError(`[features] Unknown feature "${id}" in overrides. Check src/config/featureCatalogue.js.`);
      }
      if (typeof value !== 'boolean') throw new TypeError(`[features] Override for "${id}" must be boolean.`);
      if (FEATURE_CATALOGUE[id].required && value === false) {
        throw new Error(`[features] Required feature "${id}" cannot be disabled; core combat/waves/boss/score are always available.`);
      }
    }

    this.profile = profile;
    this.disposed = false;
    this._decisions = new Map();
    const profileFeatures = FEATURE_PROFILES[profile].features;
    for (const [id, entry] of Object.entries(FEATURE_CATALOGUE)) {
      const overridden = Object.hasOwn(overrides, id);
      const enabled = entry.required || (overridden ? overrides[id] : (profileFeatures[id] ?? entry.defaultEnabled));
      this._decisions.set(id, {
        id,
        enabled: !!enabled,
        required: !!entry.required,
        reason: entry.required ? 'required core feature' : overridden ? `override:${enabled ? 'enabled' : 'disabled'}` : `profile:${profile}`,
        dependencies: [...(entry.dependencies || [])],
      });
    }

    // Dependency resolution is deliberately a fixed point so chains remain safe.
    let changed = true;
    while (changed) {
      changed = false;
      for (const decision of this._decisions.values()) {
        if (!decision.enabled || decision.required) continue;
        const missing = decision.dependencies.find((id) => !this._decisions.get(id)?.enabled);
        if (missing) {
          decision.enabled = false;
          decision.reason = `dependency-disabled:${missing}`;
          changed = true;
        }
      }
    }
  }

  _known(id) {
    if (!this._decisions.has(id)) {
      throw new RangeError(`[features] Unknown feature "${id}". Check src/config/featureCatalogue.js.`);
    }
    return this._decisions.get(id);
  }

  isEnabled(id) {
    const decision = this._known(id);
    return !this.disposed && decision.enabled;
  }
  reason(id) { return this._known(id).reason; }

  report() {
    const features = [...this._decisions.values()].map((entry) => Object.freeze({ ...entry, dependencies: Object.freeze([...entry.dependencies]) }));
    return Object.freeze({
      profile: this.profile,
      disposed: this.disposed,
      enabled: Object.freeze(features.filter((entry) => entry.enabled).map((entry) => entry.id)),
      disabled: Object.freeze(features.filter((entry) => !entry.enabled).map((entry) => Object.freeze({ id: entry.id, reason: entry.reason }))),
      features: Object.freeze(features),
    });
  }

  dispose() {
    if (this.disposed) return false;
    this.disposed = true;
    return true;
  }
}
