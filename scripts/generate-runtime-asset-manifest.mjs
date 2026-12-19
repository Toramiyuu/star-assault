import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative, resolve, sep } from 'node:path';
import sharp from 'sharp';
import { GAME } from '../src/config/constants.js';
import { UPGRADES } from '../src/config/upgrades.js';
import { isInitialAssetKey } from '../src/systems/RuntimeAssetDeliveryService.js';

const ROOT = resolve(import.meta.dirname, '..');
const OUTPUT = join(ROOT, 'src', 'config', 'runtime-asset-manifest.json');
const MEDIA_RE = /assets\/[A-Za-z0-9_./@+() ×-]+\.(?:png|jpe?g|webp|mp3|wav|ogg|m4a|mp4|webm|json)/gi;
const FORBIDDEN_RE = /\.(?:ai|psd|zip|rar|7z|gif|b64|scml)$/i;
const BUDGETS = Object.freeze({
  initialTransferBytes: 50_000_000,
  totalPackageBytes: 300_000_000,
  maxTextureDimension: 4096,
  decodedImageBytes: Object.freeze({
    initial: 100_000_000,
    run: 1_300_000_000,
    late: 650_000_000,
    streamed: 10_000_000,
  }),
});

function methodBody(source, signature) {
  const start = source.indexOf(signature);
  if (start < 0) throw new Error(`[manifest] Missing method ${signature}.`);
  const open = source.indexOf('{', start);
  let depth = 0;
  for (let index = open; index < source.length; index++) {
    if (source[index] === '{') depth++;
    else if (source[index] === '}' && --depth === 0) return source.slice(open + 1, index);
  }
  throw new Error(`[manifest] Unclosed method ${signature}.`);
}

function collector() {
  const entries = [];
  const add = (type, key, url, args = []) => {
    for (const item of (Array.isArray(url) ? url : [url])) {
      if (typeof item === 'string' && item.startsWith('assets/')) entries.push({ type, key, url: item, args });
    }
  };
  return {
    entries,
    load: {
      maxParallelDownloads: 0,
      on() {}, once() {}, start() {},
      image(key, url, ...args) { add('image', key, url, args); },
      audio(key, url, ...args) { add('audio', key, url, args); },
      spritesheet(key, url, ...args) { add('spritesheet', key, url, args); },
    },
  };
}

function capturePreload() {
  const { entries, load } = collector();
  const source = readFileSync(join(ROOT, 'src', 'scenes', 'PreloadScene.js'), 'utf8');
  const graphics = { fillStyle() { return this; }, fillRoundedRect() { return this; }, clear() { return this; }, destroy() {} };
  const text = { setOrigin() { return this; }, destroy() {} };
  const delivery = {
    captureInitial() { return () => {}; },
    markInitialLoaded() {}, markInitialFailed() {},
  };
  const context = {
    load,
    add: { graphics: () => Object.create(graphics), text: () => Object.create(text) },
    registry: { set() {} },
  };
  new Function('GAME', 'UPGRADES', 'RuntimeAssetDeliveryService', methodBody(source, 'preload()'))
    .call(context, GAME, UPGRADES, class { constructor() { return delivery; } });
  return entries;
}

function captureLate() {
  const { entries, load } = collector();
  const source = readFileSync(join(ROOT, 'src', 'scenes', 'GameScene.js'), 'utf8');
  new Function(methodBody(source, '_startDeferredLoads()')).call({
    _lateLoadStarted: false,
    load,
    textures: { exists: () => false },
    cache: { audio: { exists: () => false } },
    registry: { get: () => null },
    events: { once() {}, off() {} },
  });
  return entries;
}

function walk(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(path));
    else files.push(path);
  }
  return files;
}

function staticAssetPaths() {
  const sources = [...walk(join(ROOT, 'src')), join(ROOT, 'index.html')];
  const paths = new Set();
  for (const source of sources) {
    if (!/\.(?:js|html)$/.test(source)) continue;
    for (const match of readFileSync(source, 'utf8').matchAll(MEDIA_RE)) {
      const path = match[0].replaceAll('\\', '/');
      if (!path.includes('${')) paths.add(path);
    }
  }
  return paths;
}

async function makeManifest() {
  const tiers = { initial: new Set(), run: new Set(), late: new Set(), streamed: new Set() };
  for (const entry of capturePreload()) {
    tiers[isInitialAssetKey(entry.key) ? 'initial' : 'run'].add(entry.url);
  }
  for (const entry of captureLate()) tiers.late.add(entry.url);
  // One physical file has one earliest delivery owner even when multiple cache
  // aliases or a defensive late queue reference it.
  for (const path of tiers.initial) tiers.run.delete(path);
  for (const path of [...tiers.initial, ...tiers.run]) tiers.late.delete(path);
  const assigned = new Set([...tiers.initial, ...tiers.run, ...tiers.late]);
  for (const path of staticAssetPaths()) if (!assigned.has(path)) tiers.streamed.add(path);

  const normalizedTiers = {};
  for (const [tier, paths] of Object.entries(tiers)) normalizedTiers[tier] = [...paths].sort();
  const files = [...new Set(Object.values(normalizedTiers).flat())].sort();
  const errors = [];
  for (const file of files) {
    if (FORBIDDEN_RE.test(file)) errors.push(`Forbidden runtime extension: ${file}`);
    if (!existsSync(join(ROOT, file))) errors.push(`Missing runtime file: ${file}`);
  }
  if (errors.length) throw new Error(errors.join('\n'));

  const bytes = Object.fromEntries(Object.entries(normalizedTiers).map(([tier, paths]) => [
    tier,
    paths.reduce((sum, path) => sum + statSync(join(ROOT, path)).size, 0),
  ]));
  bytes.total = files.reduce((sum, path) => sum + statSync(join(ROOT, path)).size, 0);
  if (bytes.initial > BUDGETS.initialTransferBytes) throw new Error(`[manifest] Initial assets exceed budget: ${bytes.initial}.`);
  if (bytes.total > BUDGETS.totalPackageBytes) throw new Error(`[manifest] Runtime assets exceed budget: ${bytes.total}.`);

  const decodedImageBytes = {};
  const maxTextureDimension = {};
  for (const [tier, paths] of Object.entries(normalizedTiers)) {
    let decoded = 0;
    let maximum = 0;
    for (const path of paths) {
      if (!['.png', '.webp', '.jpg', '.jpeg'].includes(extname(path).toLowerCase())) continue;
      const metadata = await sharp(join(ROOT, path)).metadata();
      decoded += metadata.width * metadata.height * 4;
      maximum = Math.max(maximum, metadata.width, metadata.height);
      if (metadata.width > BUDGETS.maxTextureDimension || metadata.height > BUDGETS.maxTextureDimension) {
        throw new Error(`[manifest] Texture exceeds ${BUDGETS.maxTextureDimension}px: ${path} (${metadata.width}x${metadata.height}).`);
      }
    }
    decodedImageBytes[tier] = decoded;
    maxTextureDimension[tier] = maximum;
    if (decoded > BUDGETS.decodedImageBytes[tier]) {
      throw new Error(`[manifest] ${tier} decoded images exceed budget: ${decoded}.`);
    }
  }

  return { version: 1, budgets: BUDGETS, bytes, decodedImageBytes, maxTextureDimension, tiers: normalizedTiers, files };
}

const manifest = await makeManifest();
const serialized = `${JSON.stringify(manifest, null, 2)}\n`;
if (process.argv.includes('--check')) {
  if (!existsSync(OUTPUT) || readFileSync(OUTPUT, 'utf8') !== serialized) {
    throw new Error('[manifest] src/config/runtime-asset-manifest.json is stale. Run npm run assets:manifest.');
  }
  console.log(`[manifest] PASS ${manifest.files.length} files / ${manifest.bytes.total} bytes.`);
} else {
  writeFileSync(OUTPUT, serialized);
  console.log(`[manifest] wrote ${relative(ROOT, OUTPUT).split(sep).join('/')} (${manifest.files.length} files / ${manifest.bytes.total} bytes).`);
}
