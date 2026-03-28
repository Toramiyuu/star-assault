# Phase 14: Phaser 3 Migration + Landscape Foundation - Research

**Researched:** 2026-03-28
**Domain:** Phaser game engine migration (v4 RC6 -> v3.90), resolution/orientation change (portrait 1080x1920 -> landscape 1920x1080)
**Confidence:** HIGH

## Summary

This phase migrates Star Assault from Phaser 4.0.0-rc.6 to Phaser 3.90.0, the latest stable release. The core migration is a **downgrade** to stable -- Phaser 4 RC broke several subsystems (scene transitions, timed callbacks, asset loading) requiring 6+ monkey-patches scattered across the codebase. Phaser 3.90 has native working implementations of all these features, so the migration primarily consists of: (1) swapping the npm dependency, (2) removing all Phaser 4 workarounds, (3) changing the game resolution from 1080x1920 portrait to 1920x1080 landscape, and (4) adding a mobile orientation-lock overlay.

The secondary concern is the 305 references to `GAME.WIDTH` (1080) and `GAME.HEIGHT` (1920) across 37 files. Phase 14 only changes the constants themselves and updates `main.js` + the PreloadScene loading bar coordinates. Downstream phases (15-18) handle the subsystem-by-subsystem cascade. The rexrainbow plugin ecosystem (`phaser3-rex-plugins@1.80.19`) is explicitly designed for Phaser 3 and should work out of the box -- but a smoke test of VirtualJoystick instantiation is required before any other work, per STATE.md.

**Primary recommendation:** Install `phaser@3.90.0` and `phaser3-rex-plugins@1.80.19`, remove all 6 Phaser 4 workarounds, update game config to 1920x1080, add CSS orientation overlay, smoke-test VirtualJoystick first.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|-----------------|
| MIG-01 | Game runs on Phaser 3.90+ with zero console errors | Phaser 3.90.0 is latest stable; import patterns (`import { Scene } from 'phaser'`, `import Phaser from 'phaser'`) work identically via Vite bundler. Scale.FIT, Scale.CENTER_BOTH, Phaser.AUTO all exist at same namespace paths. |
| MIG-02 | Phaser 4 monkey-patches removed (ScenePlugin.start, Clock.delayedCall) | In Phaser 3, `scene.start()` auto-stops calling scene natively; `delayedCall` works correctly with scene Clock lifecycle. Both patches in main.js are unnecessary and harmful (double-stop bug). Also remove PreloadScene loader stall patch and setTimeout workarounds in CutscenePlayer, FiggyKunBoss, DialogueOverlay. |
| MIG-03 | phaser3-rex-plugins installed and VirtualJoystick verified working | `phaser3-rex-plugins@1.80.19` (published 19 days ago) is current. Import as global plugin or standalone class. Smoke test: instantiate VirtualJoystick in BootScene, verify no throw. |
| LAND-01 | Game runs at 1920x1080 base resolution in 16:9 landscape | Change `config.width` to 1920, `config.height` to 1080. Update `GAME.WIDTH`/`GAME.HEIGHT` constants. Scale.FIT + CENTER_BOTH handles responsive scaling automatically. |
| LAND-02 | Mobile orientation lock shows "rotate device" in portrait | Use `scene.scale.on('orientationchange')` event + CSS overlay div. `scene.scale.lockOrientation('landscape')` as best-effort API call. Fallback: always-present CSS overlay hidden via media query `@media (orientation: landscape)`. |
</phase_requirements>

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| phaser | 3.90.0 | Game engine | Latest stable release (May 2025). Last Phaser 3 version -- all future dev is Phaser 4. Battle-tested, complete API docs. |
| phaser3-rex-plugins | 1.80.19 | Plugin ecosystem (VirtualJoystick, UI, shaders) | De facto standard Phaser 3 plugin collection by rexrainbow. 17+ npm dependents. Explicitly targets Phaser 3 -- NOT Phaser 4. |
| vite | 7.3.1 (existing) | Build tool / dev server | Already in project. Handles CJS/ESM interop for Phaser imports. |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| puppeteer | 24.37.5 (existing) | Headless smoke tests | Existing smoke test infrastructure in `tests/smoke/`. |
| playwright | 1.58.2 (existing) | E2E browser testing | Available for orientation overlay testing on mobile viewport simulation. |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| phaser3-rex-plugins (global plugin) | Direct class import | Global plugin adds to Phaser game config but enables `scene.plugins.get()` access. Direct import is simpler for one-off use. Use global plugin since Phase 22 needs VirtualJoystick in GameScene. |
| CSS media query orientation overlay | Phaser Scale.lockOrientation() API | lockOrientation works ~80% of the time per community reports. CSS overlay is 100% reliable as visual fallback. Use both: attempt API lock + CSS overlay as safety net. |

**Installation:**
```bash
npm install phaser@3.90.0 phaser3-rex-plugins@1.80.19
```

This replaces the existing `"phaser": "^4.0.0-rc.6"` dependency. The `^4.0.0-rc.6` semver range will NOT resolve to 3.90.0 -- the dependency must be explicitly changed to `"phaser": "3.90.0"` in package.json.

## Architecture Patterns

### Phaser 4 Workaround Removal Map

Six workaround sites must be addressed. The removal strategy differs by type:

| File | Workaround | Lines | Action |
|------|-----------|-------|--------|
| `src/main.js` | ScenePlugin.start monkey-patch | 31-39 | **DELETE** -- Phaser 3 auto-stops calling scene natively |
| `src/main.js` | Clock.delayedCall monkey-patch | 41-53 | **DELETE** -- Phaser 3 Clock works correctly with scene lifecycle |
| `src/scenes/PreloadScene.js` | Loader stall nextFile patch | 10-21 | **DELETE** -- Phaser 3 loader works correctly |
| `src/narrative/CutscenePlayer.js` | `_delay()` using setTimeout | 106-112 | **REVERT** to `scene.time.delayedCall()` |
| `src/entities/FiggyKunBoss.js` | `_delay()` using setTimeout | 126-135 | **REVERT** to `scene.time.delayedCall()` |
| `src/ui/DialogueOverlay.js` | setTimeout instead of delayedCall | 183-192 | **REVERT** to `scene.time.delayedCall()` |

**Critical note on `_manualTween()` in CutscenePlayer and FiggyKunBoss:** These use `requestAnimationFrame` to bypass broken Phaser 4 tweens. In Phaser 3, `scene.tweens.add()` works correctly. However, reverting `_manualTween()` to Phaser tweens is a separate refactor with risk. For Phase 14 scope, keep `_manualTween()` as-is -- it works fine with native rAF and doesn't depend on Phaser version. Revert only the `_delay()` functions.

### Resolution Constant Update Strategy

The `GAME.WIDTH` and `GAME.HEIGHT` constants appear 305 times across 37 files. Phase 14 changes the constants themselves:

```javascript
// src/config/constants.js -- BEFORE
export const GAME = {
    WIDTH: 1080,
    HEIGHT: 1920,
    BACKGROUND_SCROLL_SPEED: 1,
};

// src/config/constants.js -- AFTER
export const GAME = {
    WIDTH: 1920,
    HEIGHT: 1080,
    BACKGROUND_SCROLL_SPEED: 1,
};
```

**Phase 14 updates only:**
- `src/config/constants.js` -- the constants
- `src/main.js` -- game config `width`/`height`
- `src/scenes/PreloadScene.js` -- loading bar center coordinates (currently hardcoded to 540, 960)
- `index.html` -- any portrait-specific HUD positioning

**All other 37 files** that reference `GAME.WIDTH`/`GAME.HEIGHT` will automatically pick up the new values via import. Files that use hardcoded pixel values (e.g., `540` for center-x, `960` for center-y) will look wrong but are deferred to Phases 15-18 per the roadmap. Phase 14's success criteria only requires "a visible player on a 1920x1080 canvas" -- not correct positioning of all UI elements.

### Orientation Lock Pattern

```
src/main.js or index.html
├── CSS overlay: <div id="rotate-overlay">Rotate your device</div>
├── CSS rule: @media (orientation: landscape) { #rotate-overlay { display: none; } }
├── CSS rule: @media (orientation: portrait) { #rotate-overlay { display: flex; /* centered */ } }
└── JS attempt: game.scale.lockOrientation('landscape') in game 'ready' event
```

### VirtualJoystick Smoke Test Pattern

```javascript
// In BootScene.create() or a dedicated test -- run BEFORE any game logic
import VirtualJoystickPlugin from 'phaser3-rex-plugins/plugins/virtualjoystick-plugin.js';

// Option A: Global plugin registration in game config
plugins: {
    global: [{
        key: 'rexVirtualJoystick',
        plugin: VirtualJoystickPlugin,
        start: true
    }]
}

// Option B: Standalone instantiation for smoke test
import VirtualJoystick from 'phaser3-rex-plugins/plugins/virtualjoystick.js';
const joystick = new VirtualJoystick(scene, { x: 200, y: 200, radius: 100 });
console.log('VirtualJoystick OK:', joystick.force); // Should log 0
joystick.destroy(); // Clean up after test
```

### Anti-Patterns to Avoid
- **Updating all 305 GAME.WIDTH/HEIGHT references in one batch:** This is the cascade the STATE.md warns about. Only update files directly touched in Phase 14. Other phases handle their subsystems.
- **Keeping the Phaser 4 monkey-patches "just in case":** The ScenePlugin.start patch causes a double-stop bug in Phaser 3 (scene auto-stops THEN the patch also calls stop). The delayedCall patch replaces the Clock with native setTimeout, losing time-scale and pause support.
- **Using Phaser's lockOrientation API alone for orientation lock:** It fails ~20% of the time per community reports. Always pair with a CSS media query overlay.
- **Reverting `_manualTween()` in Phase 14:** These are working rAF-based tweens. Reverting to `scene.tweens.add()` is a separate, lower-priority task that touches boss animations.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Virtual joystick | Custom touch input tracker | `phaser3-rex-plugins` VirtualJoystick | Handles dead zone, multi-touch, 8-direction normalization, scrollFactor camera fix |
| Orientation detection | `window.matchMedia('(orientation: portrait)')` polling | Phaser Scale Manager `orientationchange` event + CSS media query | Phaser event integrates with scale manager; CSS is the 100% reliable fallback |
| Responsive canvas scaling | Manual CSS transform calculations | Phaser `Scale.FIT` + `Scale.CENTER_BOTH` | Built-in, handles letterboxing, resize events, DPI scaling |
| Scene transition management | Custom scene stop/start logic | Phaser 3 native `scene.start()` (auto-stops calling scene) | The monkey-patch was a Phaser 4 bug workaround; Phaser 3 does this correctly |
| Delayed callbacks | `setTimeout` wrappers | `scene.time.delayedCall()` | Integrates with scene lifecycle (auto-cleanup on shutdown), respects timeScale, pauses with scene |

**Key insight:** Most of the complexity in this phase comes from REMOVING workarounds, not adding new code. Phaser 3 has working implementations of everything the Phaser 4 RC broke.

## Common Pitfalls

### Pitfall 1: Double-Stop on Scene Transitions
**What goes wrong:** After removing the Phaser 4 ScenePlugin.start patch, if any custom scene-stop logic was added elsewhere (e.g., manual `this.scene.stop()` before `this.scene.start()`), the scene gets stopped twice.
**Why it happens:** Phaser 3 `scene.start('key')` automatically shuts down the calling scene. Code that was written to work WITH the monkey-patch may have added explicit stop calls.
**How to avoid:** After removing the patch, grep for `this.scene.stop` immediately before `this.scene.start` in the same method. Remove redundant stops.
**Warning signs:** Scene `create()` called twice, scene data lost, "Scene not found" errors.

### Pitfall 2: Hardcoded Portrait Coordinates Still in Use
**What goes wrong:** After changing GAME constants to 1920x1080, code that uses hardcoded pixel values like `540` (old center-x of 1080/2) or `960` (old center-y of 1920/2) renders at wrong positions.
**Why it happens:** Not all code uses `GAME.WIDTH / 2` -- some files have literal `540`, `960`, `1080`, `1920` values.
**How to avoid:** Phase 14 only needs "visible player on 1920x1080 canvas". Accept that some elements will be mispositioned. Document which files have hardcoded coordinates for Phases 15-18.
**Warning signs:** UI elements clustered in the upper-left quadrant of the landscape canvas.

### Pitfall 3: PreloadScene Loading Bar Position
**What goes wrong:** The PreloadScene loading bar is hardcoded at `barX = 540 - barW/2, barY = 960` (portrait center). After landscape change, the bar appears in the upper portion of the screen, not centered.
**Why it happens:** `540` and `960` are portrait-mode center coordinates, not derived from GAME constants.
**How to avoid:** Update to `GAME.WIDTH / 2` and `GAME.HEIGHT / 2` when removing the loader patch.
**Warning signs:** Loading bar off-center or partially off-screen.

### Pitfall 4: rexrainbow Plugin Version Incompatibility
**What goes wrong:** VirtualJoystick throws at instantiation because of internal API mismatch with Phaser 3.90.
**Why it happens:** phaser3-rex-plugins is tested against specific Phaser 3 versions. v1.80.x targets 3.80+ but 3.90 may have subtle changes.
**How to avoid:** Smoke test VirtualJoystick instantiation FIRST, before any other migration work. If it fails, check rexrainbow's GitHub issues for 3.90 compatibility notes.
**Warning signs:** `TypeError: Cannot read properties of undefined` during plugin initialization.

### Pitfall 5: Vite HMR Cache After Dependency Swap
**What goes wrong:** After `npm install phaser@3.90.0`, running `npm run dev` still loads Phaser 4 from Vite's dependency pre-bundling cache.
**Why it happens:** Vite caches pre-bundled dependencies in `node_modules/.vite`. Swapping a major dependency version doesn't always invalidate the cache.
**How to avoid:** Delete `node_modules/.vite` after installing Phaser 3, or run `npx vite --force` to rebuild the cache.
**Warning signs:** Console shows Phaser 4 version string despite package.json showing 3.90.0.

### Pitfall 6: setTimeout Timers Not Cleaned Up on Scene Shutdown
**What goes wrong:** The CutscenePlayer and FiggyKunBoss `_delay()` methods use setTimeout with manual cleanup arrays. If a scene shuts down before timeouts fire, callbacks execute on destroyed objects.
**Why it happens:** setTimeout runs outside Phaser's scene lifecycle. The classes track timer IDs manually but may miss edge cases.
**How to avoid:** Revert to `scene.time.delayedCall()` which auto-cleans on scene shutdown. Phaser 3's Clock destroys all TimerEvents when the scene shuts down.
**Warning signs:** "Cannot read property of null" errors during scene transitions, especially during boss fights or cutscenes.

## Code Examples

### Game Config Migration (main.js)

```javascript
// Source: Phaser 3.90 docs - Scale Manager
import Phaser from 'phaser';
// ... scene imports ...

const config = {
    type: Phaser.AUTO,
    width: 1920,   // was: 1080
    height: 1080,  // was: 1920
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 0 },
            debug: false,
        },
    },
    backgroundColor: '#000000',
    plugins: {
        global: [{
            key: 'rexVirtualJoystick',
            plugin: VirtualJoystickPlugin,
            start: true,
        }],
    },
    scene: [BootScene, PreloadScene, MenuScene, StarterSelectScene, SandboxScene,
            PrologueScene, GameScene, EpilogueScene, ResultsScene],
};

// NO monkey-patches -- Phaser 3 handles scene transitions and delayedCall correctly

const game = new Phaser.Game(config);
```

### Orientation Lock Overlay (index.html + CSS)

```html
<!-- Add to index.html body, before the script tag -->
<div id="rotate-overlay">
    <div class="rotate-content">
        <div class="rotate-icon">&#x1F504;</div>
        <p>Please rotate your device to landscape</p>
    </div>
</div>
```

```css
/* Orientation overlay styles */
#rotate-overlay {
    position: fixed;
    top: 0; left: 0; right: 0; bottom: 0;
    z-index: 10000;
    background: #000;
    display: none; /* Hidden by default (desktop) */
    align-items: center;
    justify-content: center;
    color: #fff;
    font-family: Arial, sans-serif;
    text-align: center;
}

/* Show overlay only in portrait on mobile */
@media (orientation: portrait) and (max-width: 1024px) {
    #rotate-overlay { display: flex; }
}
@media (orientation: landscape) {
    #rotate-overlay { display: none !important; }
}

.rotate-content { padding: 20px; }
.rotate-icon { font-size: 60px; margin-bottom: 20px; }
```

```javascript
// In main.js, after game creation -- attempt API lock as best-effort
game.events.on('ready', () => {
    game.scale.lockOrientation('landscape');
});
```

### VirtualJoystick Smoke Test

```javascript
// Source: rexrainbow phaser3-rex-notes VirtualJoystick docs
// Run this in BootScene.create() BEFORE scene.start('Preload')
import VirtualJoystick from 'phaser3-rex-plugins/plugins/virtualjoystick.js';

// Standalone smoke test -- does not require global plugin registration
try {
    const testJoystick = new VirtualJoystick(this, {
        x: 100, y: 100, radius: 50,
        enable: false, // Don't capture input during test
    });
    console.log('[Phase14] VirtualJoystick smoke test PASSED. force:', testJoystick.force);
    testJoystick.destroy();
} catch (err) {
    console.error('[Phase14] VirtualJoystick smoke test FAILED:', err);
    // Block game startup -- this must be fixed before proceeding
}
```

### Reverting _delay() to scene.time.delayedCall()

```javascript
// BEFORE (Phaser 4 workaround in CutscenePlayer.js / FiggyKunBoss.js)
_delay(ms, fn) {
    const id = setTimeout(() => fn(), ms);
    this._timers.push(id);
    return id;
}

// AFTER (Phaser 3 native -- auto-cleanup on scene shutdown)
_delay(ms, fn) {
    return this.scene.time.delayedCall(ms, fn);
}
// Remove this._timers array and any manual clearTimeout cleanup in destroy()
```

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Phaser 4.0.0-rc.6 | Phaser 3.90.0 "Tsugumi" | May 2025 | Last Phaser 3 release. Stable, no more breaking changes. |
| Monkey-patching ScenePlugin.start | Native scene.start() auto-stop | Phaser 3.0.0 (always worked) | Phaser 4 removed auto-stop; this was always correct in v3 |
| setTimeout wrappers for delayedCall | Native scene.time.delayedCall() | Phaser 3.0.0 (always worked) | Phaser 4 broke Clock lifecycle; v3 Clock auto-cleans on shutdown |
| phaser3-rex-plugins 1.60.x | phaser3-rex-plugins 1.80.19 | March 2026 | Continued active development targeting Phaser 3 |
| Portrait 1080x1920 | Landscape 1920x1080 | Phase 14 (now) | Matches VS-style open world design, standard 16:9 aspect |

**Deprecated/outdated:**
- Phaser 4 RC6: Missing preFX/postFX, broken rexrainbow ecosystem, unstable scene transitions and timers
- Manual loader stall patches: Phaser 3 loader works correctly out of the box
- setTimeout-based delay wrappers: Lose scene lifecycle integration; use native delayedCall

## Open Questions

1. **VoiceManager Phaser 4 Audio Graph Comment**
   - What we know: VoiceManager line 209 comments "Phaser 4 graph: source -> muteNode -> volumeNode -> [panners] -> destination". Research confirms Phaser 3 has the SAME audio graph structure (muteNode, volumeNode, pannerNode, spatialNode).
   - What's unclear: Whether the specific node connection order differs between v3 and v4.
   - Recommendation: Test audio playback and radio effect after migration. The graph structure is identical per docs, so this should be safe. Flag for manual verification.

2. **Dev Server Port 5181 vs Default 5173**
   - What we know: Success criteria specifies `localhost:5181`. Current vite.config.js has no port configured (default 5173). Existing smoke test targets port 5173.
   - What's unclear: Whether 5181 is a hard requirement or approximate.
   - Recommendation: Add `server: { port: 5181 }` to vite.config.js. Update smoke test URL to match.

3. **Phaser 3.90 + phaser3-rex-plugins 1.80.19 Runtime Compatibility**
   - What we know: STATE.md flags this as MEDIUM confidence. rex plugins target Phaser 3 generically but v1.80.x was developed alongside Phaser 3.80.
   - What's unclear: Whether any internal API in 3.90 broke rex plugin assumptions.
   - Recommendation: VirtualJoystick smoke test is the gate. If it fails, try pinning `phaser@3.80.1` as fallback. But this is LOW risk -- 3.90 is a minor update from 3.80.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | Puppeteer-based smoke tests (custom scripts, no test runner) |
| Config file | none -- standalone scripts in `tests/smoke/` |
| Quick run command | `node tests/smoke/game-loads.test.js` (requires dev server running) |
| Full suite command | `for f in tests/smoke/*.test.js; do node "$f"; done` |
| Estimated runtime | ~10 seconds per test (2s Puppeteer launch + 2s page load + 2s wait + 2s checks) |

### Phase Requirements -> Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| MIG-01 | Game loads on Phaser 3.90+ with zero console errors | smoke/e2e | `node tests/smoke/game-loads.test.js` (update URL to 5181) | Yes -- needs URL update |
| MIG-02 | No monkey-patches in main.js | unit (grep) | `grep -c "ScenePlugin\|delayedCall" src/main.js` returns 0 | No -- Wave 0 gap |
| MIG-03 | VirtualJoystick instantiates without error | smoke | `node tests/smoke/rex-joystick.test.js` | No -- Wave 0 gap |
| LAND-01 | Canvas is 1920x1080 | smoke/e2e | `node tests/smoke/game-loads.test.js` (add canvas size assertion) | Partial -- needs assertion added |
| LAND-02 | Portrait overlay shows on portrait viewport | e2e | `node tests/smoke/orientation-lock.test.js` (Puppeteer mobile emulation) | No -- Wave 0 gap |

### Nyquist Sampling Rate
- **Minimum sample interval:** After every committed task -> run: `node tests/smoke/game-loads.test.js`
- **Full suite trigger:** Before merging final task of any plan wave
- **Phase-complete gate:** Full suite green (all smoke tests pass) before `/gsd:verify-work` runs
- **Estimated feedback latency per task:** ~12 seconds

### Wave 0 Gaps (must be created before implementation)
- [ ] `tests/smoke/game-loads.test.js` -- update DEV_URL to `http://localhost:5181`, add canvas 1920x1080 assertion
- [ ] `tests/smoke/rex-joystick.test.js` -- new: Puppeteer test that loads game, checks console for "[Phase14] VirtualJoystick smoke test PASSED"
- [ ] `tests/smoke/orientation-lock.test.js` -- new: Puppeteer with mobile viewport in portrait, checks for `#rotate-overlay` visible
- [ ] `tests/smoke/monkey-patch-removed.test.js` -- new: grep-based test that asserts main.js does NOT contain ScenePlugin.start or Clock.prototype.delayedCall patches

## Sources

### Primary (HIGH confidence)
- [Phaser 3.90.0 on npm](https://www.npmjs.com/package/phaser) - Latest stable version confirmed as 3.90.0 "Tsugumi" (May 2025)
- [Phaser 3 ScenePlugin docs](https://docs.phaser.io/api-documentation/class/scenes-sceneplugin) - Confirmed scene.start() auto-stops calling scene
- [Phaser 3 Clock/TimerEvent docs](https://docs.phaser.io/api-documentation/class/time-clock) - Confirmed delayedCall works with scene lifecycle, auto-cleans on shutdown
- [Phaser 3 Scale Manager docs](https://docs.phaser.io/phaser/concepts/scale-manager) - Confirmed Scale.FIT and CENTER_BOTH API
- [rexrainbow VirtualJoystick docs](https://rexrainbow.github.io/phaser3-rex-notes/docs/site/virtualjoystick/) - Full API reference, installation methods, config options
- [phaser3-rex-plugins on npm](https://www.npmjs.com/package/phaser3-rex-plugins) - v1.80.19 confirmed current (published 19 days ago)

### Secondary (MEDIUM confidence)
- [Phaser ESM Support changelog](https://github.com/phaserjs/phaser/blob/master/changelog/3.60/ESMSupport.md) - Confirmed import patterns work with Vite bundler
- [Phaser Scale Manager orientation API](https://newdocs.phaser.io/docs/3.52.0/focus/Phaser.Scale.ScaleManager-lockOrientation) - lockOrientation available since 3.16.0
- [Phaser WebAudioSound docs](https://docs.phaser.io/api-documentation/class/sound-webaudiosound) - Confirmed muteNode/volumeNode structure same in v3

### Tertiary (LOW confidence)
- Community reports on lockOrientation reliability (~80%) - justifies CSS fallback approach
- phaser3-rex-plugins 1.80.x + Phaser 3.90 compatibility - no explicit confirmation found, relies on smoke test

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH - Phaser 3.90.0 is confirmed latest stable on npm; rex plugins 1.80.19 explicitly targets Phaser 3
- Architecture: HIGH - Migration is a downgrade; all Phaser 3 APIs verified to exist at expected namespace paths; workaround removal logic confirmed by understanding both v3 and v4 behaviors
- Pitfalls: HIGH - Double-stop bug, hardcoded coordinates, Vite cache invalidation are well-documented issues in the Phaser community

**Research date:** 2026-03-28
**Valid until:** 2026-04-28 (30 days -- Phaser 3.90 is the final v3 release, stable and unchanging)
