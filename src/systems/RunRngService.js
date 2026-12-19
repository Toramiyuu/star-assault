import { hashString, mulberry32 } from './SeededRandom.js';

const UINT32_RANGE = 0x100000000;

function normalizeSeed(seed) {
  if (seed === undefined || seed === null || seed === '') return 'starassault-default';
  return String(seed);
}

function makeCallableStream(service, name) {
  const initialSeed = hashString(`${service.seed}\u0000${name}`) >>> 0;
  let random = mulberry32(initialSeed);
  let draws = 0;

  const stream = () => {
    if (service.disposed) return 0;
    draws++;
    return random();
  };
  stream.float = (min = 0, max = 1) => min + stream() * (max - min);
  stream.int = (min, max) => {
    const low = Math.ceil(Math.min(min, max));
    const high = Math.floor(Math.max(min, max));
    return low + Math.floor(stream() * (high - low + 1));
  };
  stream.chance = (probability) => stream() < Math.max(0, Math.min(1, probability));
  stream.pick = (items) => items?.length ? items[Math.floor(stream() * items.length)] : undefined;
  stream.shuffle = (items) => {
    const result = [...(items || [])];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(stream() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  stream.fork = (childName) => service.stream(`${name}/${childName}`);
  stream.snapshot = () => Object.freeze({ name, seed: initialSeed, draws });
  stream.reset = () => {
    random = mulberry32(initialSeed);
    draws = 0;
  };
  return stream;
}

/**
 * One deterministic RNG authority per run. Streams are independent, so adding a
 * cosmetic draw cannot perturb wave, upgrade, drop, weapon, or boss outcomes.
 * Returned streams are callable for compatibility with the original random fn.
 */
export class RunRngService {
  constructor(seed) {
    this.seed = normalizeSeed(seed);
    this.disposed = false;
    this._streams = new Map();
  }

  stream(name = 'legacy') {
    const key = String(name || 'legacy');
    if (!this._streams.has(key)) this._streams.set(key, makeCallableStream(this, key));
    return this._streams.get(key);
  }

  fork(name) { return this.stream(name); }
  random(name = 'legacy') { return this.stream(name)(); }
  int(name, min, max) { return this.stream(name).int(min, max); }
  float(name, min, max) { return this.stream(name).float(min, max); }
  chance(name, probability) { return this.stream(name).chance(probability); }
  pick(name, items) { return this.stream(name).pick(items); }

  snapshot() {
    return Object.freeze({
      seed: this.seed,
      streams: Object.fromEntries([...this._streams].map(([name, stream]) => [name, stream.snapshot()])),
    });
  }

  reset() {
    this.disposed = false;
    for (const stream of this._streams.values()) stream.reset();
  }

  dispose() {
    if (this.disposed) return false;
    this.disposed = true;
    this._streams.clear();
    return true;
  }
}

export function createRunRng(seed) {
  return new RunRngService(seed);
}

const fallbackServices = new WeakMap();

/** Resolve a named deterministic stream without silently using global randomness. */
export function getRunStream(scene, name, fallbackSeed = 'starassault-component-test') {
  if (scene?.rng?.stream) return scene.rng.stream(name);
  if (scene && (typeof scene === 'object' || typeof scene === 'function')) {
    let service = fallbackServices.get(scene);
    if (!service) {
      const seed = scene.runSeed ?? scene.registry?.get?.('seed') ?? fallbackSeed;
      service = new RunRngService(seed);
      fallbackServices.set(scene, service);
    }
    return service.stream(name);
  }
  return new RunRngService(fallbackSeed).stream(name);
}

export const RNG_UINT32_RANGE = UINT32_RANGE;
