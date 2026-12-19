/**
 * vite-plugin-game-log.js
 *
 * Dev-server plugin that gives the game a POST /api/log-dump endpoint.
 * The game POSTs its DebugLogger metrics JSON here; we write it to disk
 * under logs/ so Claude can read session logs directly with the Read tool.
 *
 * Retention policy: keep only the 5 most recent session files.
 * Files are named: logs/session-YYYY-MM-DDTHH-MM-SS.json
 * Symlink-style alias: logs/latest.json (overwritten each save)
 */

import fs from 'node:fs';
import path from 'node:path';

const LOGS_DIR = 'logs';
const MAX_SESSIONS = 5;

/**
 * Ensure the logs directory exists.
 * @param {string} logsPath - Absolute path to the logs directory
 */
function ensureLogsDir(logsPath) {
  if (!fs.existsSync(logsPath)) {
    fs.mkdirSync(logsPath, { recursive: true });
  }
}

/**
 * Remove oldest session files, keeping only MAX_SESSIONS.
 * Ignores latest.json (it's overwritten, not rotated).
 * @param {string} logsPath - Absolute path to the logs directory
 */
function pruneOldLogs(logsPath) {
  const files = fs
    .readdirSync(logsPath)
    .filter(f => f.startsWith('session-') && f.endsWith('.json'))
    .map(f => ({ name: f, mtime: fs.statSync(path.join(logsPath, f)).mtimeMs }))
    .sort((a, b) => a.mtime - b.mtime); // oldest first

  const toDelete = files.slice(0, Math.max(0, files.length - MAX_SESSIONS));
  for (const f of toDelete) {
    fs.unlinkSync(path.join(logsPath, f.name));
    console.log(`[game-log] Pruned old session log: ${f.name}`);
  }
}

/**
 * Write metrics to a timestamped session file and overwrite latest.json.
 * @param {string} logsPath - Absolute path to the logs directory
 * @param {object} metrics  - Parsed metrics object from the game
 */
function writeSessionLog(logsPath, metrics) {
  // Build a filesystem-safe timestamp: 2024-06-15T14-32-07
  const ts = new Date().toISOString().replace(/:/g, '-').replace(/\..+/, '');
  const trigger = metrics.trigger ?? 'unknown';
  const filename = `session-${ts}-${trigger}.json`;
  const sessionPath = path.join(logsPath, filename);
  const latestPath = path.join(logsPath, 'latest.json');

  const payload = JSON.stringify(metrics, null, 2);
  fs.writeFileSync(sessionPath, payload, 'utf8');
  fs.writeFileSync(latestPath, payload, 'utf8');

  console.log(`[game-log] Saved → logs/${filename}  (trigger: ${trigger})`);

  pruneOldLogs(logsPath);
}

/**
 * Read raw body from an IncomingMessage as a string.
 * @param {import('http').IncomingMessage} req
 * @returns {Promise<string>}
 */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * Vite plugin factory.
 * Registers a middleware on the dev server that handles POST /api/log-dump.
 */
export function gameLogPlugin() {
  return {
    name: 'game-log',

    configureServer(server) {
      const logsPath = path.resolve(LOGS_DIR);
      ensureLogsDir(logsPath);

      // Add middleware BEFORE Vite's own handlers
      server.middlewares.use('/api/log-dump', async (req, res) => {
        if (req.method !== 'POST') {
          res.writeHead(405, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Method not allowed' }));
          return;
        }

        try {
          const body = await readBody(req);
          const metrics = JSON.parse(body);
          writeSessionLog(logsPath, metrics);

          res.writeHead(200, {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          });
          res.end(JSON.stringify({ ok: true }));
        } catch (err) {
          console.error('[game-log] Failed to save log:', err.message);
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: err.message }));
        }
      });

      // Handle CORS preflight for the endpoint
      server.middlewares.use('/api/log-dump', (req, res) => {
        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
          });
          res.end();
        }
      });

      console.log('[game-log] Log endpoint ready → POST http://localhost:5181/api/log-dump');
    },
  };
}
