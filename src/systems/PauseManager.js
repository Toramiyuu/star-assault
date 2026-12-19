export const PauseReason = Object.freeze({
  USER: 'user',
  UPGRADE: 'upgrade',
  MODAL: 'modal',
  NARRATIVE: 'narrative',
  GAME_OVER: 'game-over',
  VICTORY: 'victory',
  SCENE_HIDDEN: 'scene-hidden',
  SANDBOX_FREEZE: 'sandbox-freeze',
  HIT_STOP: 'hit-stop',
});

const LABELS = Object.freeze({
  [PauseReason.USER]: 'Player pause',
  [PauseReason.UPGRADE]: 'Choosing an upgrade',
  [PauseReason.MODAL]: 'Modal open',
  [PauseReason.NARRATIVE]: 'Story sequence',
  [PauseReason.GAME_OVER]: 'Run ended',
  [PauseReason.VICTORY]: 'Victory sequence',
  [PauseReason.SCENE_HIDDEN]: 'Game hidden',
  [PauseReason.SANDBOX_FREEZE]: 'Sandbox freeze',
  [PauseReason.HIT_STOP]: 'Impact freeze',
});

export class PauseManager {
  constructor(scene, resources) {
    const replacesDisposedRun = scene?._pauseRunNeedsNormalization === true;
    if (scene) scene._pauseRunNeedsNormalization = false;
    this.scene = scene;
    this.resources = resources;
    this._tokens = new Map();
    this._nextId = 1;
    this.disposed = false;
    if (replacesDisposedRun) this._normalizeRestartedScene();
  }

  _normalizeRestartedScene() {
    const scene = this.scene;
    if (scene?.time?.paused) scene.time.paused = false;
    if (scene?.physics?.world?.isPaused) scene.physics.resume?.();
    scene.upgradePaused = false;
    this.resources?.resume?.('gameplay');
  }

  acquire(reason, options = {}) {
    if (this.disposed) return Object.freeze({ id: 0, reason, release: () => false });
    const token = {
      id: this._nextId++, reason: String(reason || PauseReason.MODAL),
      userOwned: options.userOwned ?? reason === PauseReason.USER,
      freezeClock: options.freezeClock ?? ![PauseReason.VICTORY, PauseReason.GAME_OVER].includes(reason),
      released: false,
    };
    token.release = () => this.release(token);
    this._tokens.set(token.id, token);
    this._sync();
    return token;
  }

  ensure(reason, options = {}) {
    return this.find(reason) || this.acquire(reason, options);
  }

  release(tokenOrId) {
    const id = typeof tokenOrId === 'object' ? tokenOrId?.id : tokenOrId;
    const token = this._tokens.get(id);
    if (!token || token.released) return false;
    token.released = true;
    this._tokens.delete(id);
    this._sync();
    return true;
  }

  releaseReason(reason, { all = false, userOwned } = {}) {
    let released = 0;
    for (const token of [...this._tokens.values()]) {
      if (token.reason !== reason || (userOwned !== undefined && token.userOwned !== userOwned)) continue;
      if (this.release(token)) released++;
      if (!all) break;
    }
    return released;
  }

  find(reason) { return [...this._tokens.values()].find((token) => token.reason === reason); }
  has(reason) { return !!this.find(reason); }
  get isPaused() { return this._tokens.size > 0; }
  get canUserResume() { return this._tokens.size > 0 && [...this._tokens.values()].every((token) => token.userOwned); }
  get reasons() { return [...new Set([...this._tokens.values()].map((token) => token.reason))]; }
  get reasonText() { return this.reasons.map((reason) => LABELS[reason] || reason).join(' + ') || 'Running'; }

  _sync() {
    const scene = this.scene;
    if (!scene || this.disposed) return;
    const paused = this.isPaused;
    const freezeClock = [...this._tokens.values()].some((token) => token.freezeClock);
    scene.upgradePaused = paused;
    if (paused) {
      if (!this._pauseOwnership) {
        this._pauseOwnership = {
          physicsWasPaused: !!scene.physics?.world?.isPaused,
          audio: this._pauseOwnedAudio(scene),
        };
        if (!this._pauseOwnership.physicsWasPaused) scene.physics?.pause?.();
      }
      this.resources?.pause?.('gameplay');
      if (freezeClock && !this._clockOwnership) {
        this._clockOwnership = {
          timeWasPaused: !!scene.time?.paused,
          tweens: this._pauseOwnedTweens(scene),
        };
        if (scene.time && !this._clockOwnership.timeWasPaused) scene.time.paused = true;
      } else if (!freezeClock) {
        this._releaseClockOwnership(scene);
      }
    } else {
      this._releaseClockOwnership(scene);
      if (this._pauseOwnership && !this._pauseOwnership.physicsWasPaused) scene.physics?.resume?.();
      this._resumeOwnedAudio(this._pauseOwnership?.audio);
      this._pauseOwnership = null;
      this.resources?.resume?.('gameplay');
    }
    scene.events?.emit?.('pause-state-changed', this.snapshot());
  }

  _releaseClockOwnership(scene) {
    if (!this._clockOwnership) return;
    if (!this._clockOwnership.timeWasPaused && scene.time) scene.time.paused = false;
    for (const tween of this._clockOwnership.tweens || []) {
      if (!tween || tween.isDestroyed?.()) continue;
      const paused = tween.isPaused?.() ?? tween.paused;
      if (paused) tween.resume?.();
    }
    this._clockOwnership = null;
  }

  _pauseOwnedTweens(scene) {
    if (scene.tweens?.paused) return [];
    const active = scene.tweens?.getTweens?.() || [];
    const owned = [];
    for (const tween of active) {
      const paused = tween?.isPaused?.() ?? tween?.paused;
      if (!tween || paused || tween.isDestroyed?.()) continue;
      tween.pause?.();
      owned.push(tween);
    }
    return owned;
  }

  _pauseOwnedAudio(scene) {
    const sounds = (scene.sound?.sounds || []).filter((sound) => sound?.isPlaying);
    for (const sound of sounds) sound.pause?.();
    return sounds;
  }

  _resumeOwnedAudio(sounds = []) {
    for (const sound of sounds) {
      if (sound?.isPaused && sound.manager) sound.resume?.();
    }
  }

  _stopOwnedAudio(sounds = []) {
    for (const sound of sounds) {
      if (!sound?.manager) continue;
      sound.stop?.();
    }
  }

  snapshot() {
    return Object.freeze({ paused: this.isPaused, freezeClock: [...this._tokens.values()].some((token) => token.freezeClock), reasons: this.reasons, reasonText: this.reasonText, canUserResume: this.canUserResume, tokenCount: this._tokens.size });
  }

  dispose() {
    if (this.disposed) return false;
    // Scene shutdown owns subsystem teardown; never resume anything here.
    this.disposed = true;
    if (this.scene) this.scene._pauseRunNeedsNormalization = true;
    this._stopOwnedAudio(this._pauseOwnership?.audio);
    for (const token of this._tokens.values()) token.released = true;
    this._tokens.clear();
    this._pauseOwnership = null;
    this._clockOwnership = null;
    this.scene = null;
    this.resources = null;
    return true;
  }
}
