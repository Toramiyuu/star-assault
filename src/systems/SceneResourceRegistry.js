const now = () => globalThis.performance?.now?.() ?? Date.now();

function safeCall(fn) {
  try { fn?.(); } catch (error) { console.warn('[resources] cleanup failed', error); }
}

/** Owns non-display run resources and makes teardown idempotent. */
export class SceneResourceRegistry {
  constructor(scene) {
    this.scene = scene;
    this.disposed = false;
    this.paused = false;
    this._entries = new Set();
  }

  get size() { return this._entries.size; }

  _add(entry) {
    if (!entry) return entry;
    if (this.disposed) {
      entry.done = true;
      safeCall(entry.dispose);
      return entry.handle ?? null;
    }
    this._entries.add(entry);
    if (this.paused && entry.scope === 'gameplay') safeCall(entry.pause);
    return entry.handle ?? entry;
  }

  _finish(entry) {
    if (!entry || !this._entries.delete(entry)) return false;
    entry.done = true;
    return true;
  }

  own(handle, dispose, options = {}) {
    if (!handle) return handle;
    const entry = {
      handle, scope: options.scope || 'gameplay', done: false,
      pause: options.pause,
      resume: options.resume,
      dispose: () => dispose?.(handle),
    };
    this._add(entry);
    return handle;
  }

  disposer(dispose, options = {}) {
    const entry = { handle: dispose, scope: options.scope || 'gameplay', dispose };
    this._add(entry);
    return () => {
      if (this._finish(entry)) safeCall(dispose);
    };
  }

  delayedCall(delay, callback, args = [], scope = 'gameplay') {
    if (this.disposed) return null;
    // UI/narrative clocks must continue while Phaser scene time is frozen.
    if (scope !== 'gameplay') return this.timeout(() => callback?.(...args), delay, scope);
    if (!this.scene?.time) return null;
    let entry;
    const timer = this.scene.time.delayedCall(delay, (...values) => {
      if (this.disposed || entry?.done) return;
      try { callback?.(...values); }
      finally { this._finish(entry); }
    }, args);
    entry = {
      handle: timer, scope,
      pause: () => { timer.paused = true; },
      resume: () => { timer.paused = false; },
      dispose: () => timer.remove?.(false),
    };
    this._add(entry);
    return timer;
  }

  addEvent(config = {}, scope = 'gameplay') {
    if (this.disposed) return null;
    const original = config.callback;
    const infinite = config.loop || config.repeat === -1;
    if (scope !== 'gameplay') {
      let handle;
      let remaining = infinite ? Infinity : Math.max(1, (Number.isFinite(config.repeat) ? config.repeat : 0) + 1);
      const invoke = () => {
        try { original?.apply(config.callbackScope, config.args || []); }
        finally {
          if (remaining !== Infinity && --remaining <= 0) this.cancel(handle);
        }
      };
      handle = infinite || remaining > 1
        ? this.interval(invoke, config.delay ?? 0, scope)
        : this.timeout(invoke, config.delay ?? 0, scope);
      return handle;
    }
    if (!this.scene?.time) return null;
    let entry;
    let remaining = infinite ? Infinity : (Number.isFinite(config.repeat) ? config.repeat + 1 : 1);
    const timer = this.scene.time.addEvent({
      ...config,
      callback: (...args) => {
        if (this.disposed || entry?.done) return;
        try { original?.apply(config.callbackScope, args); }
        finally {
          remaining--;
          if (remaining <= 0) this._finish(entry);
        }
      },
    });
    entry = {
      handle: timer, scope,
      pause: () => { timer.paused = true; },
      resume: () => { timer.paused = false; },
      dispose: () => timer.remove?.(false),
    };
    this._add(entry);
    return timer;
  }

  tween(config = {}, scope = 'gameplay') {
    if (this.disposed || !this.scene?.tweens) return null;
    const originalComplete = config.onComplete;
    const originalStop = config.onStop;
    let entry;
    const tween = this.scene.tweens.add({
      ...config,
      onComplete: (...args) => {
        if (this.disposed || entry?.done || !this._entries.has(entry)) return;
        this._finish(entry);
        originalComplete?.apply(config.callbackScope, args);
      },
      onStop: (...args) => {
        if (this.disposed || entry?.done || !this._entries.has(entry)) return;
        this._finish(entry);
        originalStop?.apply(config.callbackScope, args);
      },
    });
    entry = {
      handle: tween, scope,
      pause: () => tween.pause?.(),
      resume: () => tween.resume?.(),
      dispose: () => { tween.stop?.(); tween.remove?.(); },
    };
    this._add(entry);
    return tween;
  }

  timeout(callback, delay, scope = 'gameplay') {
    if (this.disposed) return null;
    let entry;
    const start = () => {
      entry.startedAt = now();
      entry.id = globalThis.setTimeout(() => {
        entry.id = null;
        if (this.disposed || entry.done) return;
        try { callback?.(); }
        finally { this._finish(entry); }
      }, entry.remaining);
    };
    entry = {
      handle: null, scope, remaining: Math.max(0, delay), id: null,
      pause: () => {
        if (entry.id == null) return;
        globalThis.clearTimeout(entry.id);
        entry.id = null;
        entry.remaining = Math.max(0, entry.remaining - (now() - entry.startedAt));
      },
      resume: () => { if (entry.id == null && !entry.done) start(); },
      dispose: () => { if (entry.id != null) globalThis.clearTimeout(entry.id); entry.id = null; },
    };
    this._add(entry);
    entry.handle = entry;
    entry.remove = entry.destroy = () => this.cancel(entry);
    if (!(this.paused && scope === 'gameplay')) start();
    return entry;
  }

  interval(callback, delay, scope = 'gameplay') {
    if (this.disposed) return null;
    const interval = Math.max(1, delay);
    let entry;
    const schedule = (wait = interval) => {
      entry.startedAt = now();
      entry.remaining = wait;
      entry.id = globalThis.setTimeout(() => {
        entry.id = null;
        if (this.disposed || entry.done) return;
        try { callback?.(); }
        finally {
          if (!this.disposed && !entry.done && (!this.paused || scope !== 'gameplay')) schedule(interval);
        }
      }, wait);
    };
    entry = {
      handle: null, scope, remaining: interval, id: null,
      pause: () => {
        if (entry.id == null) return;
        globalThis.clearTimeout(entry.id);
        entry.id = null;
        entry.remaining = Math.max(0, entry.remaining - (now() - entry.startedAt));
      },
      resume: () => { if (entry.id == null && !entry.done) schedule(entry.remaining || interval); },
      dispose: () => { if (entry.id != null) globalThis.clearTimeout(entry.id); entry.id = null; },
    };
    this._add(entry);
    entry.handle = entry;
    entry.remove = entry.destroy = () => this.cancel(entry);
    if (!(this.paused && scope === 'gameplay')) schedule();
    return entry;
  }

  raf(callback, scope = 'gameplay') {
    if (this.disposed || typeof requestAnimationFrame !== 'function') return null;
    const entry = { handle: null, id: null, scope, done: false, generation: 0 };
    const schedule = () => {
      if (this.disposed || entry.done || entry.id != null) return;
      const generation = ++entry.generation;
      entry.id = requestAnimationFrame((time) => {
        if (generation !== entry.generation) return;
        entry.id = null;
        if (this.disposed || entry.done || (this.paused && scope === 'gameplay')) return;
        try { callback?.(time); }
        finally { this._finish(entry); }
      });
    };
    entry.pause = () => {
      if (entry.id != null) cancelAnimationFrame(entry.id);
      entry.id = null;
      entry.generation++;
    };
    entry.resume = schedule;
    entry.dispose = entry.pause;
    entry.handle = entry;
    this._add(entry);
    if (!(this.paused && scope === 'gameplay')) schedule();
    return entry;
  }

  pause(scope = 'gameplay') {
    if (this.disposed) return false;
    if (scope === 'gameplay') this.paused = true;
    for (const entry of this._entries) if (entry.scope === scope) safeCall(entry.pause);
    return true;
  }

  resume(scope = 'gameplay') {
    if (this.disposed) return false;
    if (scope === 'gameplay') this.paused = false;
    for (const entry of this._entries) if (entry.scope === scope) safeCall(entry.resume);
    return true;
  }

  cancel(handle) {
    const entry = [...this._entries].find((candidate) => candidate === handle || candidate.handle === handle);
    if (!entry) return false;
    this._finish(entry);
    safeCall(entry.dispose);
    return true;
  }

  dispose() {
    if (this.disposed) return false;
    this.disposed = true;
    for (const entry of [...this._entries]) {
      this._entries.delete(entry);
      entry.done = true;
      safeCall(entry.dispose);
    }
    this.scene = null;
    return true;
  }

  report() {
    const byScope = {};
    for (const entry of this._entries) byScope[entry.scope] = (byScope[entry.scope] || 0) + 1;
    return Object.freeze({ disposed: this.disposed, paused: this.paused, total: this.size, byScope });
  }
}
