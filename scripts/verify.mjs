import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const outputDir = resolve(root, 'output', 'verification');
const quick = process.argv.includes('--quick');
const checks = [];
const startedAt = new Date().toISOString();

function run(label, command, args) {
  const started = Date.now();
  console.log(`\n[verify] ${label}`);
  const result = spawnSync(command, args, {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
    shell: process.platform === 'win32' && command.endsWith('.cmd'),
  });
  const record = {
    label,
    command: [command, ...args].join(' '),
    durationMs: Date.now() - started,
    exitCode: result.status ?? 1,
    pass: result.status === 0,
  };
  checks.push(record);
  if (!record.pass) throw new Error(`${label} failed with exit code ${record.exitCode}`);
}

const smokeFiles = [
  'tests/smoke/combat-resolution.test.js',
  'tests/smoke/combat-active-paths.test.js',
  'tests/smoke/weapon-catalogue.test.js',
  'tests/smoke/weapon-runtime-behavior.test.js',
  'tests/smoke/lifecycle-finale.test.js',
  'tests/smoke/lifecycle-rng-stage4.test.js',
  'tests/smoke/feature-startup-stage5.test.js',
  'tests/smoke/runtime-asset-delivery-stage6.test.js',
  'tests/smoke/game-flow-stage7.test.js',
  'tests/smoke/monkey-patch-removed.test.js',
];

let fatal = null;
try {
  if (!quick) run('JavaScript syntax', process.execPath, ['scripts/check-syntax.mjs']);
  for (const file of smokeFiles) run(file, process.execPath, [file]);
  if (!quick) {
    const npmCli = process.env.npm_execpath;
    if (!npmCli) throw new Error('npm_execpath is unavailable; run the release gate with `npm run verify`.');
    run('runtime asset manifest', process.execPath, [npmCli, 'run', 'assets:verify']);
    run('production build', process.execPath, [npmCli, 'run', 'build']);
    run('production package', process.execPath, [npmCli, 'run', 'package:verify']);
    run('Playwright release gates', process.execPath, ['scripts/verify-playwright.mjs']);
  }
} catch (error) {
  fatal = error.stack || String(error);
  process.exitCode = 1;
} finally {
  mkdirSync(outputDir, { recursive: true });
  const report = {
    pass: !fatal && checks.every((check) => check.pass),
    mode: quick ? 'quick' : 'release-core',
    startedAt,
    finishedAt: new Date().toISOString(),
    checks,
    fatal,
  };
  writeFileSync(resolve(outputDir, 'verification-result.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`\n[verify] ${report.pass ? 'PASS' : 'FAIL'} — ${checks.length} checks`);
  console.log(`[verify] report: ${resolve(outputDir, 'verification-result.json')}`);
}
