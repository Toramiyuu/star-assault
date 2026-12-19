import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const manifest = JSON.parse(readFileSync(join(root, 'src/config/runtime-asset-manifest.json'), 'utf8'));
const viteManifestPath = join(dist, '.vite', 'manifest.json');
if (!existsSync(viteManifestPath)) throw new Error('[package] Missing Vite build manifest; run npm run build first.');

function walk(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(path)); else files.push(path);
  }
  return files;
}

const distAssetRoot = join(dist, 'assets');
const producedAssets = walk(distAssetRoot).map((path) => relative(dist, path).split(sep).join('/')).sort();
const expectedAssets = [...manifest.files].sort();
const missing = expectedAssets.filter((file) => !producedAssets.includes(file));
const extras = producedAssets.filter((file) => !expectedAssets.includes(file));
if (missing.length || extras.length) {
  throw new Error(`[package] Runtime allow-list mismatch. Missing=${missing.slice(0, 5)} Extras=${extras.slice(0, 5)}`);
}

const allFiles = walk(dist);
const totalBytes = allFiles.reduce((sum, path) => sum + statSync(path).size, 0);
if (totalBytes > manifest.budgets.totalPackageBytes) {
  throw new Error(`[package] ${totalBytes} bytes exceeds ${manifest.budgets.totalPackageBytes}.`);
}
for (const path of allFiles) {
  if (/\.(?:ai|psd|zip|rar|7z|gif|b64|scml)$/i.test(path)) throw new Error(`[package] Forbidden file: ${path}`);
}

const viteManifest = JSON.parse(readFileSync(viteManifestPath, 'utf8'));
const entry = Object.values(viteManifest).find((item) => item.isEntry && item.src === 'index.html');
if (!entry) throw new Error('[package] Cannot find index.html entry in Vite manifest.');
const initialFiles = new Set();
const visit = (item) => {
  if (!item || initialFiles.has(item.file)) return;
  initialFiles.add(item.file);
  for (const imported of item.imports || []) visit(viteManifest[imported]);
};
visit(entry);
const initialJsBytes = [...initialFiles]
  .filter((file) => file.endsWith('.js'))
  .reduce((sum, file) => sum + statSync(join(dist, file)).size, 0);
const INITIAL_JS_BUDGET = 1_400_000;
if (initialJsBytes > INITIAL_JS_BUDGET) {
  throw new Error(`[package] Initial JS ${initialJsBytes} exceeds ${INITIAL_JS_BUDGET}.`);
}

console.log(JSON.stringify({
  pass: true,
  runtimeAssetFiles: producedAssets.length,
  runtimeAssetBytes: manifest.bytes.total,
  initialAssetBytes: manifest.bytes.initial,
  initialJsBytes,
  totalPackageBytes: totalBytes,
}, null, 2));

