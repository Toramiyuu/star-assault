/**
 * DebugLogger — Singleton diagnostic logger for machine-readable diagnostics.
 *
 * Captures errors, warnings, performance metrics, and game state snapshots
 * automatically. Accessible at window.debugLog in browser devtools.
 *
 * Categories: ERROR, WARN, PERF, GAME, SPAWN, PHYSICS, FX
 *
 * Usage:
 *   DebugLogger.init()        — create instance (call BEFORE Phaser.Game)
 *   DebugLogger.instance      — access existing instance
 *   debugLogger.setGame(game) — wire Phaser reference (call on game ready)
 *   window.debugLog           — browser devtools access
 *   F9 key                    — dump log to console
 */

// ── Constants ─────────────────────────────────────────────────────────────────
const CATEGORIES = ['ERROR', 'WARN', 'PERF', 'GAME', 'SPAWN', 'PHYSICS', 'FX'];
const MAX_ENTRIES = 500;           // FIFO cap — oldest dropped when exceeded
const FPS_WARN_COOLDOWN = 10000;   // ms between FPS < 30 warnings
const PERF_INTERVAL = 2000;        // ms between performance samples
const HEARTBEAT_INTERVAL = 5000;   // ms between live disk updates during active runs

// Dev server log endpoint — only active when running under Vite (port 5181)
const LOG_ENDPOINT = '/api/log-dump';

class DebugLogger {
  static _instance = null;

  /**
   * Create singleton instance if it doesn't exist yet.
   * Must be called BEFORE new Phaser.Game() to capture startup errors.
   */
  static init() {
    if (!DebugLogger._instance) {
      DebugLogger._instance = new DebugLogger();
    }
    return DebugLogger._instance;
  }

  /** Access existing singleton (null if init() not called yet). */
  static get instance() {
    return DebugLogger._instance;
  }

  constructor() {
    this._entries = [];
    this._startTime = Date.now();
    this._game = null;
    this._isCapturing = false;       // recursion guard for console monkey-patching
    this._lastFpsWarnTime = 0;
    this._perfInterval = null;
    this._lastHeartbeatTime = 0;

    // Store originals BEFORE patching — used by dumpToConsole() and error handlers
    this._originalLog = console.log.bind(console);
    this._originalError = console.error.bind(console);
    this._originalWarn = console.warn.bind(console);

    // Expose globally for devtools access (DIAG-07)
    window.debugLog = this;

    // Install hooks
    this._patchConsole();
    this._installErrorHandlers();

    // Auto-save on tab close / crash (DIAG-07)
    // Use sendBeacon for page-unload so the POST survives navigation
    window.addEventListener('beforeunload', () => {
      this._saveToLocalStorage('beforeunload');
      this._postToDevServer('beforeunload', /* useBeacon */ true);
    });

    this.log('GAME', 'DebugLogger initialized');
  }

  // ── Console monkey-patching (DIAG-02) ─────────────────────────────────────

  _patchConsole() {
    const self = this;
    const origError = this._originalError;
    const origWarn = this._originalWarn;

    console.error = (...args) => {
      // Recursion guard — if we're already capturing, just call the original
      if (self._isCapturing) {
        origError(...args);
        return;
      }
      self._isCapturing = true;
      try {
        self.log('ERROR', args.join(' '), {
          stack: new Error().stack,
          gameState: self._getGameStateSnapshot(),
        });
      } finally {
        self._isCapturing = false;
      }
      origError(...args);
    };

    console.warn = (...args) => {
      if (self._isCapturing) {
        origWarn(...args);
        return;
      }
      self._isCapturing = true;
      try {
        self.log('WARN', args.join(' '));
      } finally {
        self._isCapturing = false;
      }
      origWarn(...args);
    };
  }

  // ── Global error handlers (DIAG-02) ───────────────────────────────────────

  _installErrorHandlers() {
    window.onerror = (msg, source, line, col, error) => {
      if (this._isCapturing) return;
      this._isCapturing = true;
      try {
        this.log('ERROR', `Uncaught: ${msg}`, {
          source,
          line,
          col,
          stack: error?.stack ?? null,
          gameState: this._getGameStateSnapshot(),
        });
        this._saveToLocalStorage('crash');
        this._postToDevServer('crash');
      } finally {
        this._isCapturing = false;
      }
    };

    window.addEventListener('unhandledrejection', (event) => {
      if (this._isCapturing) return;
      this._isCapturing = true;
      try {
        const reason = event.reason;
        this.log('ERROR', `Unhandled rejection: ${reason?.message ?? reason}`, {
          stack: reason?.stack ?? null,
          gameState: this._getGameStateSnapshot(),
        });
        this._saveToLocalStorage('crash');
        this._postToDevServer('crash');
      } finally {
        this._isCapturing = false;
      }
    });
  }

  // ── Core logging (DIAG-01) ────────────────────────────────────────────────

  /**
   * Log an entry under a specific category.
   * @param {string} category - One of CATEGORIES
   * @param {string} message  - Human-readable description
   * @param {object|null} context - Optional structured context (snapshot, stack, etc.)
   */
  log(category, message, context = null) {
    const entry = {
      t: Date.now() - this._startTime,        // ms since logger init
      ts: new Date().toISOString(),            // absolute ISO timestamp
      cat: category,
      msg: message,
    };
    if (context) entry.ctx = context;

    this._entries.push(entry);

    // FIFO cap — drop oldest entries when limit exceeded
    while (this._entries.length > MAX_ENTRIES) {
      this._entries.shift();
    }
  }

  // ── Phaser game reference ─────────────────────────────────────────────────

  /**
   * Wire the Phaser game instance. Starts the performance monitor.
   * Called from main.js on game 'ready' event.
   */
  setGame(game) {
    this._game = game;
    this._startPerfMonitor();
    this.log('GAME', 'DebugLogger connected to Phaser game');
  }

  // ── Game state snapshot (DIAG-03) ─────────────────────────────────────────

  /**
   * Capture a plain-object snapshot of current game state.
   * Returns ONLY primitive values — no Phaser objects to avoid circular refs.
   */
  _getGameStateSnapshot() {
    if (!this._game) return { note: 'game not initialized' };

    try {
      const scene = this._game.scene.getScene('Game');
      if (!scene || !scene.scene.isActive()) {
        return { note: 'Game scene not active' };
      }

      return {
        fps: Math.round(this._game.loop.actualFps),
        hp: scene.hp,
        wave: scene.waveManager?.currentWave ?? 0,
        enemyCount: scene.enemies?.getChildren().filter(e => e.active).length ?? 0,
        playerBullets: scene.playerBullets?.getChildren().filter(b => b.active).length ?? 0,
        enemyBullets: scene.enemyBullets?.getChildren().filter(b => b.active).length ?? 0,
        playerPos: scene.player
          ? { x: Math.round(scene.player.x), y: Math.round(scene.player.y) }
          : null,
        playerVelocity: scene.player?.body
          ? {
              x: Math.round(scene.player.body.velocity.x),
              y: Math.round(scene.player.body.velocity.y),
            }
          : null,
        runElapsed: Math.round((scene.runElapsed ?? 0) / 1000),
        isGameOver: scene.isGameOver,
        godMode: scene.godMode,
        particleCount: scene.particles?.getParticleCount() ?? 0,
        boostUnlocked: !!scene.boostUnlocked,
        driftUnlocked: !!scene.driftUnlocked,
        isDrifting: !!scene._debugMovementState?.isDrifting,
        isBoosting: !!scene._debugMovementState?.isBoosting,
        usingTouchTarget: !!scene._debugMovementState?.usingTouchTarget,
        moveSpeed: scene._debugMovementState?.speed ?? 0,
        heat: Math.round(scene.playerBoostHeat || 0),
        isRolling: !!scene._isRolling,
        gravityState: scene.gravityWellManager?._slingshotState ?? 'IDLE',
      };
    } catch (e) {
      return { note: 'snapshot failed', error: e.message };
    }
  }

  // ── Performance monitor (DIAG-05 + DIAG-06) ──────────────────────────────

  /**
   * Start periodic FPS + entity count sampling.
   * Logs PERF entries every PERF_INTERVAL ms.
   * Fires FPS < 30 warnings with cooldown to prevent spam.
   */
  _startPerfMonitor() {
    this._perfInterval = setInterval(() => {
      if (!this._game) return;

      const fps = Math.round(this._game.loop.actualFps);
      const snapshot = this._getGameStateSnapshot();

      this.log('PERF', `fps=${fps} enemies=${snapshot.enemyCount ?? '?'} pBullets=${snapshot.playerBullets ?? '?'} eBullets=${snapshot.enemyBullets ?? '?'}`, {
        fps,
        ...snapshot,
      });

      // FPS warning check (DIAG-06): fire WARN if FPS drops below 30
      if (fps < 30 && fps > 0) {
        const now = Date.now();
        if ((now - this._lastFpsWarnTime) > FPS_WARN_COOLDOWN) {
          this.log('WARN', `Low FPS detected: ${fps} (threshold: 30)`, { fps, snapshot });
          this._lastFpsWarnTime = now;
        }
      }

      try {
        const scene = this._game?.scene?.getScene('Game');
        const runActive = !!(scene && scene.scene?.isActive?.() && scene.gameStarted && !scene.isGameOver);
        const now = Date.now();
        if (runActive && (now - this._lastHeartbeatTime) > HEARTBEAT_INTERVAL) {
          this._lastHeartbeatTime = now;
          this._postToDevServer('heartbeat');
        }
      } catch (_) {
        // Heartbeat should never interfere with the game loop
      }
    }, PERF_INTERVAL);
  }

  /**
   * Stop the performance monitor interval.
   * Called from GameScene shutdown to prevent stale reads.
   */
  stopPerfMonitor() {
    if (this._perfInterval) {
      clearInterval(this._perfInterval);
      this._perfInterval = null;
    }
  }

  // ── Summary & export (DIAG-04) ────────────────────────────────────────────

  /**
   * Compute a summary of entries by category, including FPS statistics
   * derived from PERF entries (avgFps, minFps, maxFps, peakEnemyCount).
   *
   * The FPS fields are used by the performance audit (POLISH-04) to verify
   * the game maintains 55+ FPS with 100+ enemies on screen.
   */
  _getSummary() {
    const counts = {};
    for (const cat of CATEGORIES) {
      counts[cat.toLowerCase()] = 0;
    }

    // Collect FPS samples and peak enemy count from PERF entries
    const fpsSamples = [];
    let peakEnemyCount = 0;

    for (const entry of this._entries) {
      const key = entry.cat.toLowerCase();
      if (counts[key] !== undefined) counts[key]++;

      // Extract FPS and enemy count from PERF context
      if (entry.cat === 'PERF' && entry.ctx) {
        const fps = entry.ctx.fps;
        if (typeof fps === 'number' && fps > 0) {
          fpsSamples.push(fps);
        }
        const enemies = entry.ctx.enemyCount;
        if (typeof enemies === 'number' && enemies > peakEnemyCount) {
          peakEnemyCount = enemies;
        }
      }
    }

    // Compute FPS statistics (avgFps, minFps, maxFps)
    let avgFps = 0;
    let minFps = 0;
    let maxFps = 0;
    if (fpsSamples.length > 0) {
      const sum = fpsSamples.reduce((a, b) => a + b, 0);
      avgFps = Math.round(sum / fpsSamples.length);
      minFps = Math.min(...fpsSamples);
      maxFps = Math.max(...fpsSamples);
    }

    return {
      ...counts,
      totalEntries: this._entries.length,
      sessionDuration: Date.now() - this._startTime,
      avgFps,
      minFps,
      maxFps,
      peakEnemyCount,
      fpsSampleCount: fpsSamples.length,
    };
  }

  /**
   * Export full metrics (entries + summary + optional RunStatLogger data).
   * @param {string} trigger - What caused the export (e.g. 'death', 'victory')
   * @returns {object} The metrics object (for future download button)
   */
  exportMetrics(trigger = 'unknown') {
    const metrics = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      trigger,
      sessionDuration: Date.now() - this._startTime,
      summary: this._getSummary(),
      entries: this._entries,
    };

    // Merge RunStatLogger data if available
    try {
      const scene = this._game?.scene?.getScene('Game');
      if (scene?.statLogger) {
        const runStats = scene.statLogger.dump();
        if (runStats) metrics.runStats = runStats;
      }
      // Phase 39: include weapon fusion log in metrics
      if (scene?.weaponFusionManager) {
        const fusionLog = scene.weaponFusionManager.getFusionLog();
        if (fusionLog.length > 0) metrics.fusions = fusionLog;
      }
      // Phase 40: include time dilation session stats in metrics
      if (scene?.timeDilationManager) {
        const tdStats = scene.timeDilationManager.getSessionStats();
        if (tdStats.activations > 0) metrics.timeDilation = tdStats;
      }
    } catch (_) {
      // RunStatLogger integration is optional — silently ignore failures
    }

    this._saveToLocalStorage(trigger);
    // POST to Vite dev server — writes to logs/latest.json and logs/session-*.json
    // Claude reads these directly. Falls back silently in production builds.
    this._postToDevServer(trigger);
    this.log('GAME', `Metrics exported (trigger=${trigger})`);
    return metrics;
  }

  /**
   * POST metrics JSON to the Vite dev server so it's written to disk.
   * Claude reads logs/latest.json directly — no browser devtools needed.
   *
   * In production builds the server isn't running, so we silently no-op.
   *
   * @param {string}  trigger    - What caused the save ('death', 'victory', etc.)
   * @param {boolean} useBeacon  - Use sendBeacon (for beforeunload, non-blocking)
   */
  _postToDevServer(trigger = 'unknown', useBeacon = false) {
    try {
      // The endpoint exists only on the configured Vite development server.
      // Avoid a guaranteed network error in production previews/deployments.
      if (!['localhost', '127.0.0.1'].includes(window.location.hostname)
          || window.location.port !== '5181') return;
      const metrics = {
        version: '1.0',
        exportedAt: new Date().toISOString(),
        trigger,
        sessionDuration: Date.now() - this._startTime,
        summary: this._getSummary(),
        entries: this._entries,
      };

      // Merge RunStatLogger / fusions / time-dilation if available
      try {
        const scene = this._game?.scene?.getScene('Game');
        if (scene?.statLogger) {
          const runStats = scene.statLogger.dump();
          if (runStats) metrics.runStats = runStats;
        }
        if (scene?.weaponFusionManager) {
          const fusionLog = scene.weaponFusionManager.getFusionLog();
          if (fusionLog.length > 0) metrics.fusions = fusionLog;
        }
        if (scene?.timeDilationManager) {
          const tdStats = scene.timeDilationManager.getSessionStats();
          if (tdStats.activations > 0) metrics.timeDilation = tdStats;
        }
      } catch (_) { /* optional enrichment — ignore failures */ }

      const json = JSON.stringify(metrics);

      if (useBeacon && navigator.sendBeacon) {
        // sendBeacon is fire-and-forget — works reliably on page unload
        navigator.sendBeacon(LOG_ENDPOINT, new Blob([json], { type: 'application/json' }));
      } else {
        // Regular fetch for in-session exports (death, victory, F9)
        fetch(LOG_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: json,
        }).catch(() => { /* dev server not running (prod build) — silently ignore */ });
      }
    } catch (_) {
      // Never let logging break the game
    }
  }

  /**
   * Download metrics as a game-metrics.json file via Blob + anchor click.
   * Uses a hidden anchor element to avoid popup blockers (no window.open).
   * @param {object} metrics - The metrics object to download
   */
  _downloadAsFile(metrics) {
    try {
      const json = JSON.stringify(metrics, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'game-metrics.json';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      // Clean up after a short delay to ensure download starts
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 100);
    } catch (_) {
      // Download failed (sandbox, iframe, etc.) — localStorage still has the data
    }
  }

  // ── localStorage persistence (DIAG-07) ────────────────────────────────────

  /**
   * Save current metrics to localStorage for crash recovery / post-mortem.
   * Wrapped in try/catch to handle QuotaExceededError silently.
   */
  _saveToLocalStorage(trigger) {
    try {
      const metrics = {
        version: '1.0',
        exportedAt: new Date().toISOString(),
        trigger,
        sessionDuration: Date.now() - this._startTime,
        summary: this._getSummary(),
        entries: this._entries,
      };
      localStorage.setItem('sa_debug_log', JSON.stringify(metrics));
    } catch (_) {
      // QuotaExceededError or SecurityError — silently ignore
    }
  }

  // ── Query & dump (DIAG-07) ────────────────────────────────────────────────

  /**
   * Get entries, optionally filtered by category.
   * @param {string|null} category - Category to filter by, or null for all
   */
  getEntries(category = null) {
    if (category) {
      return this._entries.filter(e => e.cat === category);
    }
    return this._entries;
  }

  /**
   * Dump formatted debug log to console (called by F9 handler).
   * Uses ORIGINAL console.log to avoid being captured by our own monkey-patch.
   */
  dumpToConsole() {
    const log = this._originalLog;
    const errors = this._entries.filter(e => e.cat === 'ERROR').length;
    const duration = ((Date.now() - this._startTime) / 1000).toFixed(1);

    log('%c=== DEBUG LOG DUMP ===', 'color: #ff8800; font-size: 16px; font-weight: bold');
    log(`Entries: ${this._entries.length} | Errors: ${errors} | Session: ${duration}s`);

    // Show last 100 entries to avoid flooding the console
    console.table(this._entries.slice(-100));

    log('%cFull log: window.debugLog.getEntries()', 'color: #888');
  }
}

export { DebugLogger };
