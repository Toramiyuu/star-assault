const TIERS = Object.freeze({ interactive: 0, background: 1 });

function serializeError(error) {
  if (!error) return null;
  return { name: error.name || 'Error', message: String(error.message || error) };
}

/** Publish a manager only after its constructor and init path fully succeed. */
export function installDeferredManager(scene, key, factory, initialize) {
  let manager = null;
  try {
    manager = factory();
    initialize?.(manager);
    scene[key] = manager;
    return manager;
  } catch (error) {
    try {
      manager?.destroy?.();
    } catch (cleanupError) {
      // Preserve the constructor/init failure as the actionable root cause.
      console.warn(`[startup] Cleanup failed for deferred manager "${key}".`, cleanupError);
    } finally {
      scene[key] = null;
    }
    throw error;
  }
}

/**
 * One-run, lifecycle-owned scheduler for optional startup work.
 * Jobs are serial and may return a Promise. Async delivery remains `running`
 * until settlement, while ordinary manager construction stays synchronous.
 */
export class DeferredStartupOrchestrator {
  constructor({ resources, features, mode = 'scheduled' } = {}) {
    if (!resources) throw new TypeError('[startup] SceneResourceRegistry is required.');
    if (!features) throw new TypeError('[startup] FeatureGateService is required.');
    if (!['scheduled', 'manual'].includes(mode)) throw new RangeError(`[startup] Unknown mode "${mode}".`);
    this.resources = resources;
    this.features = features;
    this.mode = mode;
    this.disposed = false;
    this.started = false;
    this._jobs = new Map();
    this._sequence = 0;
    this._scheduledHandle = null;
    this._generation = 1;
    this._activeTiers = new Set();
  }

  register({ id, featureId = null, tier = 'interactive', priority = 100, delayMs = 0, dependsOn = [], run }) {
    if (this.disposed) throw new Error('[startup] Cannot register after disposal.');
    if (this.started) throw new Error(`[startup] Cannot register "${id}" after startup began.`);
    if (!id || typeof id !== 'string') throw new TypeError('[startup] Job id must be a non-empty string.');
    if (this._jobs.has(id)) throw new Error(`[startup] Duplicate job "${id}".`);
    if (!Object.hasOwn(TIERS, tier)) throw new RangeError(`[startup] Job "${id}" has unknown tier "${tier}".`);
    if (typeof run !== 'function') throw new TypeError(`[startup] Job "${id}" requires a run function.`);
    if (featureId) this.features.reason(featureId); // validates the stable ID now
    const job = {
      id, featureId, tier, priority: Number(priority) || 0, delayMs: Math.max(0, Number(delayMs) || 0), dependsOn: [...dependsOn], run,
      sequence: this._sequence++, status: 'registered', attempts: 0, error: null,
      startedAt: null, completedAt: null,
    };
    this._jobs.set(id, job);
    return this;
  }

  start({ tiers = ['interactive'] } = {}) {
    if (this.disposed || this.started) return false;
    const validatedTiers = this._validateTiers(tiers);
    this._validateGraph();
    this.started = true;
    for (const tier of validatedTiers) this._activeTiers.add(tier);
    for (const job of this._jobs.values()) {
      if (job.featureId && !this.features.isEnabled(job.featureId)) job.status = 'disabled';
      else job.status = 'pending';
    }
    if (this.mode === 'scheduled') this._scheduleNext();
    return true;
  }

  releaseTier(tier) {
    if (this.disposed) return false;
    this._enableTier(tier);
    if (!this.started) return this.start({ tiers: [...this._activeTiers] });
    if (this.mode === 'scheduled') this._scheduleNext();
    return true;
  }

  _enableTier(tier) {
    if (!Object.hasOwn(TIERS, tier)) throw new RangeError(`[startup] Unknown tier "${tier}".`);
    this._activeTiers.add(tier);
  }

  _validateTiers(tiers) {
    if (typeof tiers === 'string' || tiers == null || typeof tiers[Symbol.iterator] !== 'function') {
      throw new TypeError('[startup] tiers must be an iterable of tier names.');
    }
    const validated = [...tiers];
    for (const tier of validated) {
      if (!Object.hasOwn(TIERS, tier)) throw new RangeError(`[startup] Unknown tier "${tier}".`);
    }
    return validated;
  }

  flush({ tiers = ['interactive', 'background'] } = {}) {
    if (this.disposed) return this.report();
    if (this.mode !== 'manual') {
      throw new Error('[startup] flush() is only available in manual mode; scheduled mode owns its pending callback.');
    }
    const validatedTiers = this._validateTiers(tiers);
    if (!this.started) this.start({ tiers: validatedTiers });
    const allowed = new Set(validatedTiers);
    for (const tier of allowed) this._activeTiers.add(tier);
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const job of this._orderedJobs()) {
        if (job.status !== 'pending' || !allowed.has(job.tier)) continue;
        if (!this._dependenciesSettled(job)) continue;
        this._execute(job);
        progressed = true;
      }
    }
    return this.report();
  }

  isReady(id) {
    const job = this._jobs.get(id);
    if (!job) throw new RangeError(`[startup] Unknown job "${id}".`);
    return job.status === 'completed';
  }

  status(id) {
    const job = this._jobs.get(id);
    if (!job) throw new RangeError(`[startup] Unknown job "${id}".`);
    return job.status;
  }

  _validateGraph() {
    for (const job of this._jobs.values()) {
      for (const dependency of job.dependsOn) {
        if (!this._jobs.has(dependency)) throw new Error(`[startup] Job "${job.id}" has unknown dependency "${dependency}".`);
        if (dependency === job.id) throw new Error(`[startup] Job "${job.id}" depends on itself.`);
      }
    }
    const visiting = new Set();
    const visited = new Set();
    const visit = (id) => {
      if (visiting.has(id)) throw new Error(`[startup] Dependency cycle includes "${id}".`);
      if (visited.has(id)) return;
      visiting.add(id);
      for (const dependency of this._jobs.get(id).dependsOn) visit(dependency);
      visiting.delete(id);
      visited.add(id);
    };
    for (const id of this._jobs.keys()) visit(id);
  }

  _orderedJobs() {
    return [...this._jobs.values()].sort((a, b) =>
      TIERS[a.tier] - TIERS[b.tier] || a.priority - b.priority || a.sequence - b.sequence);
  }

  _dependenciesSettled(job) {
    for (const dependencyId of job.dependsOn) {
      const dependency = this._jobs.get(dependencyId);
      if (dependency.status === 'pending' || dependency.status === 'running' || dependency.status === 'registered') return false;
      if (dependency.status !== 'completed') {
        job.status = 'cancelled';
        job.error = { name: 'DependencyError', message: `Dependency "${dependencyId}" ended as ${dependency.status}.` };
        return false;
      }
    }
    return true;
  }

  _nextRunnable() {
    for (const job of this._orderedJobs()) {
      if (job.status !== 'pending' || !this._activeTiers.has(job.tier)) continue;
      if (this._dependenciesSettled(job)) return job;
    }
    return null;
  }

  _scheduleNext() {
    if (this.disposed || this._scheduledHandle) return;
    const next = this._nextRunnable();
    if (!next) return;
    const generation = this._generation;
    const callback = () => {
      this._scheduledHandle = null;
      if (this.disposed || generation !== this._generation) return;
      const execution = this._execute(next);
      if (execution !== 'async') this._scheduleNext();
    };
    this._scheduledHandle = next.delayMs > 0
      ? this.resources.timeout(callback, next.delayMs, 'gameplay')
      : (this.resources.raf(callback, 'gameplay') || this.resources.timeout(callback, 0, 'gameplay'));
  }

  _execute(job) {
    if (this.disposed || job.status !== 'pending') return false;
    job.status = 'running';
    job.attempts++;
    job.startedAt = Date.now();
    try {
      const result = job.run();
      if (result && typeof result.then === 'function') {
        Promise.resolve(result).then(() => {
          if (this.disposed) job.status = 'cancelled';
          else {
            job.status = 'completed';
            job.completedAt = Date.now();
          }
        }).catch((error) => {
          if (this.disposed) job.status = 'cancelled';
          else {
            job.status = 'failed';
            job.error = serializeError(error);
            job.completedAt = Date.now();
            console.warn(`[startup] Optional job "${job.id}" failed; core run continues.`, error);
          }
        }).finally(() => {
          if (this.mode === 'scheduled') this._scheduleNext();
          else if (!this.disposed) this.flush({ tiers: [...this._activeTiers] });
        });
        return 'async';
      }
      if (this.disposed) {
        job.status = 'cancelled';
      } else {
        job.status = 'completed';
        job.completedAt = Date.now();
      }
    } catch (error) {
      job.status = 'failed';
      job.error = serializeError(error);
      job.completedAt = Date.now();
      console.warn(`[startup] Optional job "${job.id}" failed; core run continues.`, error);
    }
    return job.status === 'completed' ? 'completed' : job.status;
  }

  dispose() {
    if (this.disposed) return false;
    this.disposed = true;
    this._generation++;
    if (this._scheduledHandle) this.resources?.cancel?.(this._scheduledHandle);
    this._scheduledHandle = null;
    for (const job of this._jobs.values()) {
      if (job.status === 'pending' || job.status === 'registered' || job.status === 'running') job.status = 'cancelled';
    }
    this.resources = null;
    this.features = null;
    return true;
  }

  report() {
    const jobs = this._orderedJobs().map((job) => Object.freeze({
      id: job.id, featureId: job.featureId, tier: job.tier, priority: job.priority, delayMs: job.delayMs,
      dependsOn: Object.freeze([...job.dependsOn]), status: job.status,
      attempts: job.attempts, ready: job.status === 'completed', error: job.error ? Object.freeze({ ...job.error }) : null,
    }));
    const counts = {};
    for (const job of jobs) counts[job.status] = (counts[job.status] || 0) + 1;
    return Object.freeze({
      mode: this.mode, started: this.started, disposed: this.disposed,
      activeTiers: Object.freeze([...this._activeTiers]),
      ready: jobs.every((job) => ['completed', 'disabled'].includes(job.status)),
      settled: jobs.every((job) => ['completed', 'disabled', 'failed', 'cancelled'].includes(job.status)),
      counts: Object.freeze(counts), jobs: Object.freeze(jobs),
    });
  }
}
