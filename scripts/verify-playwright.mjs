import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';

const root = resolve(import.meta.dirname, '..');
const outputDir = resolve(root, 'output', 'verification');
mkdirSync(outputDir, { recursive: true });
const records = [];
const servers = [];

function assertPortAvailable(port) {
  return new Promise((resolvePort, rejectPort) => {
    const probe = createServer();
    probe.unref();
    probe.once('error', (error) => rejectPort(new Error(`Port ${port} is unavailable before verification: ${error.message}`)));
    probe.listen({ host: '127.0.0.1', port, exclusive: true }, () => {
      probe.close((error) => error ? rejectPort(error) : resolvePort());
    });
  });
}

function startServer(kind, port) {
  const viteEntry = resolve(root, 'node_modules', 'vite', 'bin', 'vite.js');
  const args = kind === 'preview'
    ? [viteEntry, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort']
    : [viteEntry, '--host', '127.0.0.1', '--port', String(port), '--strictPort'];
  const child = spawn(process.execPath, args, {
    cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.verificationPort = port;
  child.verificationOutput = '';
  child.serverReady = false;
  const capture = (chunk) => {
    const plain = String(chunk).replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '');
    child.verificationOutput = `${child.verificationOutput}${plain}`.slice(-8_000);
    if (/Local:\s+http:\/\/127\.0\.0\.1:/i.test(child.verificationOutput)) child.serverReady = true;
  };
  child.stdout.on('data', capture);
  child.stderr.on('data', capture);
  servers.push(child);
  return child;
}

async function waitForServer(url, child, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early (${child.exitCode}): ${url}\n${child.verificationOutput}`);
    }
    if (child.serverReady) {
      try {
        const response = await fetch(url);
        if (response.ok && child.exitCode === null) return;
      } catch (_) { /* Vite announced readiness before the socket accepted. */ }
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 200));
  }
  throw new Error(`Timed out waiting for ${url}\n${child.verificationOutput}`);
}

async function run(label, file, env = {}) {
  const started = Date.now();
  console.log(`\n[playwright] ${label}`);
  const child = spawn(process.execPath, [file], {
    cwd: root, env: { ...process.env, ...env }, stdio: 'inherit',
  });
  const exitCode = await new Promise((resolveExit) => child.once('exit', (code) => resolveExit(code ?? 1)));
  const record = { label, file, durationMs: Date.now() - started, exitCode, pass: exitCode === 0 };
  records.push(record);
  if (!record.pass) throw new Error(`${label} failed with exit code ${exitCode}`);
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === 'win32') {
    const killed = spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { encoding: 'utf8' });
    if (killed.status !== 0 && child.exitCode === null) {
      throw new Error(`Failed to stop server PID ${child.pid}: ${killed.stderr || killed.stdout}`);
    }
  } else child.kill('SIGTERM');
  const deadline = Date.now() + 10_000;
  while (child.exitCode === null && Date.now() < deadline) {
    await new Promise((resolveWait) => setTimeout(resolveWait, 50));
  }
  if (child.exitCode === null) throw new Error(`Server PID ${child.pid} did not exit.`);
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      await assertPortAvailable(child.verificationPort);
      return;
    } catch (error) {
      if (attempt === 19) throw error;
      await new Promise((resolveWait) => setTimeout(resolveWait, 100));
    }
  }
}

let signalCleanup = false;
async function handleSignal(signal) {
  if (signalCleanup) return;
  signalCleanup = true;
  try {
    for (const server of servers) await stopServer(server);
  } finally {
    process.exit(signal === 'SIGINT' ? 130 : 143);
  }
}
process.once('SIGINT', () => { void handleSignal('SIGINT'); });
process.once('SIGTERM', () => { void handleSignal('SIGTERM'); });

let fatal = null;
try {
  await Promise.all([assertPortAvailable(5230), assertPortAvailable(5231)]);
  const preview = startServer('preview', 5230);
  const dev = startServer('dev', 5231);
  await Promise.all([
    waitForServer('http://127.0.0.1:5230/', preview),
    waitForServer('http://127.0.0.1:5231/', dev),
  ]);
  await run('Stage 4 lifecycle/pause/replay', 'tests/browser/stage4-phaser-live.mjs', {
    STAR_ASSAULT_URL: 'http://127.0.0.1:5231/tests/browser/stage4-phaser-harness.html',
  });
  await run('Stage 5 feature/startup', 'tests/browser/stage5-startup-live.mjs', {
    STAR_ASSAULT_URL: 'http://127.0.0.1:5231/tests/browser/stage5-startup-harness.html',
  });
  await run('Stage 6 initial failure', 'tests/browser/stage6-initial-failure-live.mjs', {
    STAGE6_URL: 'http://127.0.0.1:5230/?renderer=canvas',
  });
  await run('Stage 6 run failure', 'tests/browser/stage6-asset-failure-live.mjs', {
    STAGE6_URL: 'http://127.0.0.1:5230/?renderer=canvas',
  });
  await run('Stage 6 automatic Canvas fallback', 'tests/browser/stage6-auto-canvas-fallback-live.mjs', {
    STAGE6_AUTO_URL: 'http://127.0.0.1:5230/',
  });
  await run('Stage 7 complete mobile flow', 'tests/browser/stage7-gameflow-live.mjs', {
    STAGE7_URL: 'http://127.0.0.1:5230/?renderer=canvas',
  });
  await run('Stage 6 production WebGL delivery', 'tests/browser/stage6-production-flow-live.mjs', {
    STAGE6_URL: 'http://127.0.0.1:5230/', STAGE6_PRODUCTION_TIMEOUT: '600000',
  });
} catch (error) {
  fatal = error.stack || String(error);
  process.exitCode = 1;
} finally {
  const cleanupErrors = [];
  for (const server of servers) {
    try { await stopServer(server); } catch (error) { cleanupErrors.push(error.message); }
  }
  if (cleanupErrors.length) {
    fatal = `${fatal ? `${fatal}\n` : ''}Server cleanup failed:\n${cleanupErrors.join('\n')}`;
    process.exitCode = 1;
  }
  const report = {
    pass: !fatal && records.every((record) => record.pass),
    finishedAt: new Date().toISOString(), records, fatal,
  };
  writeFileSync(resolve(outputDir, 'playwright-result.json'), `${JSON.stringify(report, null, 2)}\n`);
  if (fatal) console.error(fatal);
  console.log(`\n[playwright] ${report.pass ? 'PASS' : 'FAIL'} — ${records.length} browser gates`);
}
