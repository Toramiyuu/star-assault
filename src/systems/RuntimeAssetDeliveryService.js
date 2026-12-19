const INITIAL_KEYS = new Set([
  'music_menu',
  'ui_click', 'ui_button_hover', 'card_select',
  'ludo_bg_far', 'ludo_bg_mid',
  'cp_player_lv1',
  'gui_card_panel', 'gui_star_gold', 'gui_star_empty', 'gui_btn_table',
  'w01_pulse_ring', 'w06_tracker_bolt', 'w10_railgun',
  'w14_plasma_whip', 'w18_ricochet', 'w20_arc_node',
  'w23_orbital_drone', 'w28_nova_bomb', 'w32_frost_cross', 'w34_inferno',
]);

const TYPES = Object.freeze(['image', 'audio', 'spritesheet']);

export function isInitialAssetKey(key) {
  return INITIAL_KEYS.has(key);
}

function serializeFailure(file) {
  return {
    key: String(file?.key ?? file?.config?.key ?? 'unknown'),
    url: String(file?.src ?? file?.url ?? file?.config?.url ?? 'unknown'),
    type: String(file?.type ?? file?.config?.type ?? 'unknown'),
  };
}

/**
 * Owns the two production delivery phases that happen before GameScene:
 * a small menu/prologue surface, then the complete run-ready catalogue.
 */
export class RuntimeAssetDeliveryService {
  constructor() {
    this._deferred = new Map();
    this.initial = this._state('registered');
    this.run = this._state('registered');
    this.late = this._state('registered');
  }

  _state(status) {
    return { status, queued: 0, loaded: 0, failed: [], startedAt: null, completedAt: null,
      history: [{ status, at: Date.now() }] };
  }

  _transition(state, status) {
    if (state.status === status) return;
    state.status = status;
    state.history.push({ status, at: Date.now() });
  }

  isInitialAsset(key) {
    return isInitialAssetKey(key);
  }

  /**
   * Scope loader interception to PreloadScene.preload(). Calls required by the
   * menu/prologue go straight to Phaser; the rest become immutable descriptors
   * consumed by RunLoadScene after the player chooses a starter.
   */
  captureInitial(loader) {
    if (!loader) throw new TypeError('[assets] Phaser LoaderPlugin is required.');
    const originals = new Map();
    for (const type of TYPES) {
      const original = loader[type];
      if (typeof original !== 'function') throw new TypeError(`[assets] Loader has no ${type}() method.`);
      originals.set(type, original);
      loader[type] = (key, url, ...args) => {
        if (this.isInitialAsset(key)) {
          this.initial.queued++;
          return original.call(loader, key, url, ...args);
        }
        const id = `${type}:${key}`;
        if (!this._deferred.has(id)) {
          this._deferred.set(id, Object.freeze({ type, key, url, args: Object.freeze([...args]) }));
        }
        return loader;
      };
    }
    this._transition(this.initial, 'loading');
    this.initial.startedAt = Date.now();
    return () => {
      for (const [type, original] of originals) loader[type] = original;
    };
  }

  initialAssetCount() {
    // Deferred count is known exactly; initial count is filled by the scoped
    // capture wrapper's direct-call counter in markInitialLoaded diagnostics.
    return this.initial.queued;
  }

  markInitialLoaded(total = this.initial.queued) {
    if (this.initial.failed.length === 0) this._transition(this.initial, 'loaded');
    this.initial.queued = total;
    this.initial.loaded = Math.max(0, total - this.initial.failed.length);
    this.initial.completedAt = Date.now();
  }

  markInitialFailed(file) {
    this.initial.failed.push(serializeFailure(file));
    this._transition(this.initial, 'failed');
  }

  queueRun(scene) {
    if (!scene?.load) throw new TypeError('[assets] RunLoadScene with a LoaderPlugin is required.');
    this.run = this._state('queued');
    this._transition(this.run, 'loading');
    this.run.startedAt = Date.now();
    for (const descriptor of this._deferred.values()) {
      if (this._isCached(scene, descriptor)) continue;
      scene.load[descriptor.type](descriptor.key, descriptor.url, ...descriptor.args);
      this.run.queued++;
    }
    if (this.run.queued === 0) this.markRunLoaded();
    return this.run.queued;
  }

  markRunProgress(value) {
    this.run.loaded = Math.min(this.run.queued, Math.round(this.run.queued * Number(value || 0)));
  }

  markRunFailed(file) {
    this.run.failed.push(serializeFailure(file));
    this._transition(this.run, 'failed');
  }

  markRunLoaded() {
    if (this.run.failed.length === 0) this._transition(this.run, 'loaded');
    this.run.loaded = Math.max(0, this.run.queued - this.run.failed.length);
    this.run.completedAt = Date.now();
  }

  beginLate() {
    this.late = this._state('queued');
    this._transition(this.late, 'loading');
    this.late.startedAt = Date.now();
  }

  markLateQueued(count) {
    this.late.queued = Math.max(0, Number(count) || 0);
  }

  markLateProgress(value) {
    this.late.loaded = Math.min(this.late.queued, Math.round(this.late.queued * Number(value || 0)));
  }

  markLateFailed(file) {
    this.late.failed.push(serializeFailure(file));
    this._transition(this.late, 'failed');
  }

  markLateLoaded() {
    if (this.late.failed.length === 0) this._transition(this.late, 'loaded');
    this.late.loaded = Math.max(0, this.late.queued - this.late.failed.length);
    this.late.completedAt = Date.now();
  }

  markLateCancelled() {
    if (this.late.status !== 'loading') return;
    this._transition(this.late, 'cancelled');
    this.late.completedAt = Date.now();
  }

  _isCached(scene, descriptor) {
    if (descriptor.type === 'audio') return !!scene.cache?.audio?.exists?.(descriptor.key);
    return !!scene.textures?.exists?.(descriptor.key);
  }

  report() {
    const clone = (state) => ({ ...state,
      failed: state.failed.map((failure) => ({ ...failure })),
      history: state.history.map((entry) => ({ ...entry })),
    });
    return {
      initial: clone(this.initial),
      run: clone(this.run),
      late: clone(this.late),
      deferredDefinitions: this._deferred.size,
    };
  }
}
