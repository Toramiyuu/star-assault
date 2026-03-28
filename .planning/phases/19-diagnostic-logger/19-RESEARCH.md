# Phase 19: Diagnostic Logger - Research

**Researched:** 2026-03-28
**Domain:** Browser-based game diagnostics, error capture, performance monitoring
**Confidence:** HIGH

## Summary

Phase 19 implements a DebugLogger singleton for the Star Assault Phaser 3 game that captures timestamped errors, warnings, and performance metrics throughout a play session. The system must be instantiated before all other managers (per STATE.md decision: "Diagnostic logging first"), intercept console.error/console.warn and uncaught exceptions, provide a game state snapshot with every error, expose `window.debugLog` for Claude Code self-diagnosis, dump logs via F9 key, write game-metrics.json on session end, and auto-warn when FPS drops below 30.

This phase is entirely custom code -- no external libraries needed. The project already has a `RunStatLogger` that tracks per-run balance stats (DPS, kills, healing, boss phases). The new DebugLogger is complementary: RunStatLogger captures gameplay balance data, while DebugLogger captures diagnostic/debugging data (errors, exceptions, performance). Both should coexist. The DebugLogger must integrate with Phaser 3.90.0's `game.loop.actualFps` for FPS monitoring and use standard browser APIs (`window.onerror`, `window.addEventListener('unhandledrejection')`, console monkey-patching) for error capture.

**Primary recommendation:** Build a zero-dependency DebugLogger singleton class in `src/systems/DebugLogger.js`, instantiate it in `main.js` before `new Phaser.Game()`, wire F9 in GameScene's existing `setupInput()` dev key handler, and trigger metrics export in `playerDeath()` and the existing `beforeunload` path.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| DIAG-01 | DebugLogger singleton with timestamped entries and categories (ERROR/WARN/PERF/GAME/SPAWN/PHYSICS/FX) | Singleton pattern with categorized log method; see Architecture Patterns |
| DIAG-02 | Auto-captures console.error, console.warn, and unhandled exceptions with stack traces | Browser APIs: monkey-patch console.error/warn, window.onerror, unhandledrejection event; see Code Examples |
| DIAG-03 | Game state snapshot included with every error entry | Snapshot function reads scene state (hp, wave, enemies, weapons, FPS); see Code Examples |
| DIAG-04 | game-metrics.json written on session end (death/quit/crash) | Blob + download link or localStorage approach; trigger in playerDeath, beforeunload, and crash handler; see Architecture Patterns |
| DIAG-05 | Performance monitor every 2s (FPS, entity count, particle count) | Phaser 3 `game.loop.actualFps` + group.getChildren().filter(active).length; see Code Examples |
| DIAG-06 | Auto-warns when FPS drops below 30 with full context | Threshold check in perf monitor loop with state snapshot; see Common Pitfalls |
| DIAG-07 | window.debugLog accessible + F9 keyboard dump + localStorage auto-save on crash | window.debugLog assignment, F9 in handleDevKey, beforeunload/onerror localStorage.setItem; see Architecture Patterns |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Phaser | 3.90.0 | Game framework, provides `game.loop.actualFps` for FPS monitoring | Already installed; FPS data comes from Phaser's TimeStep |
| Browser APIs | N/A | `window.onerror`, `unhandledrejection`, `console.error/warn` monkey-patching, `localStorage`, `Blob`, `URL.createObjectURL` | Zero-dependency approach; all modern browsers support these |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| None | - | - | This phase is 100% custom code using browser and Phaser built-in APIs |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Custom DebugLogger | Sentry/LogRocket | Overkill for a local browser game with no backend; adds bundle size and external dependency |
| console monkey-patching | Proxy on console object | Proxy is cleaner but has inconsistent browser support for built-in objects; direct property override is more reliable |
| Blob download for metrics | localStorage only | Blob download creates a real file; localStorage has 5MB limit but is simpler for crash recovery |

**Installation:**
```bash
# No new dependencies needed
```

## Architecture Patterns

### Recommended Project Structure
```
src/
├── systems/
│   ├── DebugLogger.js       # NEW - singleton diagnostic logger
│   ├── RunStatLogger.js     # EXISTING - balance stats (DPS, kills, healing)
│   └── ...
├── scenes/
│   ├── GameScene.js          # Wire F9 key, pass scene ref for state snapshots
│   └── GameSceneDevTools.js  # Add F9 handler
├── main.js                   # Instantiate DebugLogger BEFORE new Phaser.Game()
└── ...
```

### Pattern 1: Pre-Game Singleton Instantiation
**What:** DebugLogger must be created in main.js BEFORE `new Phaser.Game()` to capture startup errors.
**When to use:** Always -- the STATE.md decision explicitly says "Diagnostic logging first: DebugLogger instantiated before all other managers to capture startup errors."
**Example:**
```javascript
// main.js - BEFORE Phaser.Game creation
import { DebugLogger } from './systems/DebugLogger.js';

// Singleton created immediately -- captures import errors, Phaser init errors
const debugLogger = DebugLogger.init();

const config = { ... };
const game = new Phaser.Game(config);
window.__GAME__ = game;

// After game is ready, wire the Phaser reference for FPS monitoring
game.events.on('ready', () => {
  debugLogger.setGame(game);
});
```

### Pattern 2: Console Monkey-Patching with Original Preservation
**What:** Override console.error and console.warn to capture messages while preserving original behavior.
**When to use:** DIAG-02 requires auto-capture of console.error and console.warn.
**Example:**
```javascript
// Store original references BEFORE any override
const _originalError = console.error.bind(console);
const _originalWarn = console.warn.bind(console);

console.error = (...args) => {
  debugLogger.log('ERROR', args.join(' '), { stack: new Error().stack });
  _originalError(...args);
};

console.warn = (...args) => {
  debugLogger.log('WARN', args.join(' '));
  _originalWarn(...args);
};
```

### Pattern 3: Game State Snapshot
**What:** A function that captures the current game state at the moment of an error or performance warning.
**When to use:** DIAG-03 requires game state snapshot with every error; DIAG-06 requires full context with FPS warnings.
**Example:**
```javascript
_getGameStateSnapshot() {
  const game = this._game;
  if (!game) return { note: 'game not initialized' };

  const scene = game.scene.getScene('Game');
  if (!scene || !scene.sys.isActive()) return { note: 'Game scene not active' };

  return {
    fps: Math.round(game.loop.actualFps),
    hp: scene.hp,
    wave: scene.waveManager?.currentWave ?? 0,
    enemyCount: scene.enemies?.getChildren().filter(e => e.active).length ?? 0,
    playerBullets: scene.playerBullets?.getChildren().filter(b => b.active).length ?? 0,
    enemyBullets: scene.enemyBullets?.getChildren().filter(b => b.active).length ?? 0,
    playerPos: scene.player ? { x: Math.round(scene.player.x), y: Math.round(scene.player.y) } : null,
    runElapsed: Math.round(scene.runElapsed / 1000),
    isGameOver: scene.isGameOver,
    godMode: scene.godMode,
  };
}
```

### Pattern 4: Session End Metrics Export
**What:** Serialize the full debug log + summary metrics to JSON and either download as a file or save to localStorage.
**When to use:** DIAG-04 requires game-metrics.json on session end (death/quit/crash).
**Approach:** Use localStorage for crash recovery (auto-save on error and beforeunload). Use Blob+download link for intentional session-end export. The "game-metrics.json written" requirement is best met via Blob download since browser games cannot write to the filesystem directly.
**Example:**
```javascript
exportMetrics(trigger = 'unknown') {
  const metrics = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    trigger, // 'death' | 'quit' | 'crash' | 'f9'
    sessionDuration: Date.now() - this._startTime,
    summary: this._getSummary(),
    entries: this._entries,
  };

  // Save to localStorage for crash recovery
  try {
    localStorage.setItem('sa_debug_log', JSON.stringify(metrics));
  } catch (e) { /* quota exceeded -- silent */ }

  // Download as file on intentional session end
  if (trigger === 'death' || trigger === 'quit') {
    const blob = new Blob([JSON.stringify(metrics, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'game-metrics.json';
    a.click();
    URL.revokeObjectURL(url);
  }
}
```

### Pattern 5: Performance Monitor with setInterval (NOT scene.update)
**What:** A 2-second interval timer that checks FPS, entity counts, and logs performance metrics.
**When to use:** DIAG-05 requires monitoring every 2 seconds. Using setInterval instead of the scene update loop ensures monitoring continues even if the scene is frozen/crashed.
**Example:**
```javascript
_startPerfMonitor() {
  this._perfInterval = setInterval(() => {
    if (!this._game) return;
    const fps = Math.round(this._game.loop.actualFps);
    const snapshot = this._getGameStateSnapshot();

    this.log('PERF', `FPS:${fps} enemies:${snapshot.enemyCount} bullets:${snapshot.playerBullets}+${snapshot.enemyBullets}`, snapshot);

    // DIAG-06: Auto-warn when FPS < 30
    if (fps < 30 && fps > 0) {
      this.log('WARN', `FPS dropped below 30 (${fps})`, snapshot);
    }
  }, 2000);
}
```

### Anti-Patterns to Avoid
- **Logging in update() loop:** Never log diagnostic data every frame -- 60 logs/second will fill memory instantly. Use 2-second intervals.
- **Throwing from error handler:** If the error capture code itself throws, you get infinite recursion. Always wrap capture logic in try/catch.
- **Blocking console output:** Always call the original console.error/warn after capturing -- developers need to see errors in the console too.
- **Circular references in snapshots:** Game state snapshots must use primitive values only. Never include Phaser objects (Scene, Sprite, etc.) -- they create circular references that break JSON.stringify.
- **Auto-downloading on every error:** Only trigger file download on intentional session end (death/quit). Use localStorage for crash recovery.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Stack trace formatting | Custom stack parser | `new Error().stack` string as-is | Browser-native stack traces are already formatted; parsing them adds complexity with no benefit for diagnostics |
| FPS calculation | Manual frame counting | `game.loop.actualFps` | Phaser's TimeStep already computes a smoothed FPS value (0.25 * current + 0.75 * previous) |
| File download | Custom fetch/POST | `Blob` + `URL.createObjectURL` + `<a>` click | Standard browser pattern for client-side file creation; no server needed |
| Circular reference detection | Custom deep-clone | Snapshot with primitive values only | Preventing the problem is simpler than detecting it |

**Key insight:** The DebugLogger is custom code, but it should leverage browser-native APIs (console, onerror, localStorage, Blob) and Phaser built-ins (actualFps, scene state) rather than reimplementing any of them.

## Common Pitfalls

### Pitfall 1: Console Monkey-Patch Ordering
**What goes wrong:** If DebugLogger patches console.error AFTER other libraries (Phaser, plugins) have already cached a reference to the original console.error, those cached references bypass the patch.
**Why it happens:** JavaScript closures capture the function reference at import time.
**How to avoid:** Instantiate DebugLogger and patch console in main.js BEFORE importing Phaser and other modules. Since ES module imports are hoisted, the patch must happen in the DebugLogger constructor which runs at import time via a static init pattern.
**Warning signs:** Phaser internal errors appearing in the browser console but not in debugLog entries.

### Pitfall 2: Infinite Recursion in Error Handlers
**What goes wrong:** If the error handler calls console.error (which is now patched), or if `_getGameStateSnapshot()` throws, you get a stack overflow.
**Why it happens:** The monkey-patched console.error calls the logger, which errors, which calls console.error, etc.
**How to avoid:** Use a `_isCapturing` guard flag. Set it true before processing, false after. If already true, call original function directly without capturing.
**Warning signs:** Browser freezes or "Maximum call stack size exceeded" errors.

### Pitfall 3: localStorage Quota Exceeded on Crash Save
**What goes wrong:** The debug log grows throughout a long session. When auto-saving on crash via localStorage, it may exceed the 5MB limit.
**Why it happens:** Each PERF entry every 2 seconds accumulates. A 30-minute session = 900 PERF entries + errors + game events.
**How to avoid:** Cap the entries array at 500 entries (FIFO -- drop oldest). PERF entries are the most frequent, so consider keeping only the last 100 PERF entries while keeping all ERROR/WARN entries.
**Warning signs:** `QuotaExceededError` in the console during crash save.

### Pitfall 4: Performance Monitor Running After Scene Destroy
**What goes wrong:** The 2-second setInterval continues after the game scene is destroyed or restarted, reading stale/null references.
**Why it happens:** setInterval is global and doesn't know about Phaser scene lifecycle.
**How to avoid:** Clear the interval in a `destroy()` method called from `GameScene.shutdown()`. Also guard `_getGameStateSnapshot()` against null game/scene references.
**Warning signs:** Errors in the console after returning to the menu scene.

### Pitfall 5: FPS Warning Spam at Low Frame Rates
**What goes wrong:** When FPS drops below 30, every 2-second check logs a warning, flooding the log with duplicate warnings.
**Why it happens:** The threshold check runs unconditionally every 2 seconds.
**How to avoid:** Track `_lastFpsWarnTime` and only log a new FPS warning if at least 10 seconds have passed since the last one.
**Warning signs:** Debug log filled with hundreds of identical "FPS below 30" warnings.

### Pitfall 6: Blob Download Blocked by Browser
**What goes wrong:** The Blob download for game-metrics.json is silently blocked because it wasn't triggered by a user gesture.
**Why it happens:** Most browsers require `<a>.click()` to originate from a user gesture (click, tap) to allow downloads. Auto-triggering on death may be blocked.
**How to avoid:** Save to localStorage always. For intentional download, only trigger from a user-initiated action (e.g., a "Download Log" button on the Results screen, or F9 key press). On session end (death), save to localStorage and offer download on the Results screen.
**Warning signs:** No file download after player death despite no errors.

## Code Examples

### DebugLogger Singleton Structure
```javascript
// src/systems/DebugLogger.js

const CATEGORIES = ['ERROR', 'WARN', 'PERF', 'GAME', 'SPAWN', 'PHYSICS', 'FX'];
const MAX_ENTRIES = 500;
const FPS_WARN_COOLDOWN = 10000; // ms between FPS warnings

export class DebugLogger {
  static _instance = null;

  static init() {
    if (!DebugLogger._instance) {
      DebugLogger._instance = new DebugLogger();
    }
    return DebugLogger._instance;
  }

  static get instance() {
    return DebugLogger._instance;
  }

  constructor() {
    this._entries = [];
    this._startTime = Date.now();
    this._game = null;
    this._isCapturing = false;
    this._lastFpsWarnTime = 0;
    this._perfInterval = null;

    // Expose on window for Claude Code access (DIAG-07)
    window.debugLog = this;

    // Monkey-patch console (DIAG-02)
    this._patchConsole();

    // Global error handlers (DIAG-02)
    this._installErrorHandlers();

    // Auto-save to localStorage on crash/tab close (DIAG-07)
    window.addEventListener('beforeunload', () => {
      this._saveToLocalStorage('beforeunload');
    });
  }

  // Call after Phaser.Game is created
  setGame(game) {
    this._game = game;
    this._startPerfMonitor();
  }

  log(category, message, context = null) {
    const entry = {
      t: Date.now() - this._startTime,
      ts: new Date().toISOString(),
      cat: category,
      msg: message,
    };
    if (context) entry.ctx = context;

    this._entries.push(entry);

    // FIFO cap
    if (this._entries.length > MAX_ENTRIES) {
      this._entries.shift();
    }
  }

  // ... (methods per each DIAG requirement)
}
```

### Error Capture with Game State Snapshot (DIAG-02 + DIAG-03)
```javascript
_installErrorHandlers() {
  // Uncaught exceptions
  window.onerror = (msg, source, line, col, error) => {
    if (this._isCapturing) return;
    this._isCapturing = true;
    try {
      this.log('ERROR', `${msg} at ${source}:${line}:${col}`, {
        stack: error?.stack || 'no stack',
        gameState: this._getGameStateSnapshot(),
      });
      this._saveToLocalStorage('crash');
    } finally {
      this._isCapturing = false;
    }
  };

  // Unhandled promise rejections
  window.addEventListener('unhandledrejection', (event) => {
    if (this._isCapturing) return;
    this._isCapturing = true;
    try {
      this.log('ERROR', `Unhandled rejection: ${event.reason}`, {
        stack: event.reason?.stack || 'no stack',
        gameState: this._getGameStateSnapshot(),
      });
      this._saveToLocalStorage('crash');
    } finally {
      this._isCapturing = false;
    }
  });
}
```

### F9 Key Dump (DIAG-07)
```javascript
// In GameSceneDevTools.js, add to handleDevKey:
if (name === 'F9') {
  const logger = window.debugLog;
  if (logger) {
    console.log('%c=== DEBUG LOG DUMP ===', 'color: #ff8800; font-size: 16px; font-weight: bold');
    console.log(`Entries: ${logger._entries.length}`);
    console.table(logger._entries);
    console.log('%cFull object at window.debugLog', 'color: #888');
  }
}
```

### Performance Monitor with FPS Warning (DIAG-05 + DIAG-06)
```javascript
_startPerfMonitor() {
  this._perfInterval = setInterval(() => {
    if (!this._game) return;
    const fps = Math.round(this._game.loop.actualFps);
    const snapshot = this._getGameStateSnapshot();

    this.log('PERF', `FPS:${fps} enemies:${snapshot.enemyCount} pBullets:${snapshot.playerBullets} eBullets:${snapshot.enemyBullets}`, snapshot);

    // DIAG-06: FPS warning with cooldown
    const now = Date.now();
    if (fps < 30 && fps > 0 && (now - this._lastFpsWarnTime) > FPS_WARN_COOLDOWN) {
      this._lastFpsWarnTime = now;
      this.log('WARN', `Performance: FPS dropped to ${fps}`, snapshot);
    }
  }, 2000);
}
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| No error capture in browser games | window.onerror + unhandledrejection | Browser standard since 2015+ | All modern browsers support both; onerror for sync errors, unhandledrejection for async |
| Manual FPS counters | Phaser 3 `game.loop.actualFps` | Phaser 3.0 (2018) | Built-in smoothed FPS value, no need to count frames manually |
| Server-side logging | localStorage + Blob download | Browser games have no server | localStorage for persistence, Blob for file export |

**Deprecated/outdated:**
- `window.performance.memory` (Chrome-only, non-standard) -- do not rely on for cross-browser memory metrics

## Open Questions

1. **game-metrics.json download behavior**
   - What we know: Browser games cannot write files to disk. Blob + download link is the standard approach.
   - What's unclear: Should the download be automatic on death, or should the user click a button on the Results screen?
   - Recommendation: Save to localStorage always (automatic). Offer a "Download Debug Log" link on the Results screen for manual download. Auto-download on death may be blocked by browsers as a popup. For Claude Code diagnosis, `window.debugLog` is more practical than a downloaded file anyway.

2. **Particle count tracking**
   - What we know: DIAG-05 mentions "particle count" but the game currently has no Phaser particle emitters (particles were deferred to v2.1).
   - What's unclear: Should we track particle count now for future compatibility?
   - Recommendation: Include a placeholder `particleCount: 0` in the snapshot. When v2.1 adds particle emitters, the snapshot function can be updated to count active particles.

3. **Integration with RunStatLogger**
   - What we know: RunStatLogger already tracks balance stats. DebugLogger tracks diagnostic data. Both exist on the GameScene.
   - What's unclear: Should DebugLogger include RunStatLogger data in the metrics export?
   - Recommendation: Yes -- on session end, merge RunStatLogger's dump data into game-metrics.json for a complete picture. This makes the exported file useful for both debugging AND balance analysis.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Puppeteer smoke tests (Node.js scripts) |
| Config file | None -- tests are standalone scripts in `tests/smoke/` |
| Quick run command | `node tests/smoke/game-loads.test.js` |
| Full suite command | `for f in tests/smoke/*.test.js; do node "$f"; done` |
| Estimated runtime | ~10-15 seconds per test (includes browser launch + page load) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| DIAG-01 | window.debugLog exists with categorized entries | smoke | `node tests/smoke/debug-logger.test.js` | No -- Wave 0 gap |
| DIAG-02 | console.error captured in debugLog entries | smoke | `node tests/smoke/debug-logger.test.js` | No -- Wave 0 gap |
| DIAG-03 | Error entries contain gameState snapshot | smoke | `node tests/smoke/debug-logger.test.js` | No -- Wave 0 gap |
| DIAG-04 | localStorage contains metrics on session end | smoke | `node tests/smoke/debug-metrics.test.js` | No -- Wave 0 gap |
| DIAG-05 | PERF entries logged every ~2 seconds | smoke | `node tests/smoke/debug-logger.test.js` | No -- Wave 0 gap |
| DIAG-06 | FPS warning when below 30 | manual-only | Manual (requires inducing low FPS) | N/A |
| DIAG-07 | F9 key dumps log + localStorage auto-save | smoke (partial) | `node tests/smoke/debug-logger.test.js` | No -- Wave 0 gap |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task -> run: `node tests/smoke/game-loads.test.js` (ensures no regressions)
- **Full suite trigger:** Before merging final task of any plan wave
- **Phase-complete gate:** Full suite green + manual F9 verification before `/gsd:verify-work` runs
- **Estimated feedback latency per task:** ~12 seconds

### Wave 0 Gaps (must be created before implementation)
- [ ] `tests/smoke/debug-logger.test.js` -- covers DIAG-01, DIAG-02, DIAG-03, DIAG-05, DIAG-07 (checks window.debugLog exists, has entries, error capture works)
- [ ] `tests/smoke/debug-metrics.test.js` -- covers DIAG-04 (checks localStorage has sa_debug_log after brief play)
- [ ] DIAG-06 (FPS < 30 warning) -- manual verification only; CPU throttling in Puppeteer is unreliable for producing consistent FPS drops

## Sources

### Primary (HIGH confidence)
- Phaser 3.90.0 source code (`node_modules/phaser/src/core/TimeStep.js`) -- verified `game.loop.actualFps` property exists and is a smoothed FPS calculation
- Project codebase -- verified existing patterns: RunStatLogger, GameScene lifecycle, handleDevKey, playerDeath flow, localStorage usage in AudioManager/ArenaManager

### Secondary (MEDIUM confidence)
- Browser API specifications: `window.onerror`, `unhandledrejection`, `Blob`, `URL.createObjectURL` -- well-established browser standards with universal support in modern browsers
- Console monkey-patching pattern -- widely used in browser logging libraries (verified approach used in production by Sentry, LogRocket, etc.)

### Tertiary (LOW confidence)
- None -- all patterns in this phase are well-established browser/Phaser APIs with no ambiguity

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - no external dependencies, all browser-native APIs
- Architecture: HIGH - singleton pattern, monkey-patching, and Phaser lifecycle are well-understood; existing codebase patterns (RunStatLogger, handleDevKey) provide clear integration points
- Pitfalls: HIGH - common JavaScript error-handling pitfalls are well-documented; infinite recursion guard and localStorage quota are known concerns

**Research date:** 2026-03-28
**Valid until:** 2026-06-28 (stable -- browser APIs and Phaser 3.90 are not changing)
