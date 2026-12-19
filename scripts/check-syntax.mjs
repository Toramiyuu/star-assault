import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const roots = ['src', 'scripts', 'tests'];
const extensions = ['.js', '.mjs', '.cjs'];
const files = [];

function walk(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (extensions.some((extension) => entry.name.endsWith(extension))) files.push(path);
  }
}

for (const directory of roots) walk(resolve(root, directory));
files.push(resolve(root, '.planning', 'phases', '11-weapon-redesign', 'gen-sprites.cjs'));
files.sort();

for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || `Syntax check failed: ${file}\n`);
    process.exit(1);
  }
}

console.log(`Syntax PASS: ${files.length} JavaScript modules (${roots.join(', ')} plus credential-sensitive generator).`);
