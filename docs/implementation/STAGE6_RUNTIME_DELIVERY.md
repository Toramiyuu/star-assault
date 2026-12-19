# Stage 6 — Runtime asset delivery and production packaging

## Contract

Production assets are an explicit generated allow-list, not a copy of the art-source tree. `scripts/generate-runtime-asset-manifest.mjs` captures the exact Phaser loader queues, scans direct runtime URLs, verifies every file exists, and writes `src/config/runtime-asset-manifest.json`. The initial, run, and late tiers are disjoint.

The manifest gate rejects forbidden source/intermediate formats, textures larger than 4096 pixels on either axis, transfer-budget regressions, and decoded RGBA-memory regressions. `scripts/verify-production-package.mjs` independently verifies exact `dist` allow-list membership, the initial static JavaScript graph, forbidden extensions, and the complete production package budget.

Generated WebP runtime derivatives replace oversized source sheets where safe. `scripts/generate-runtime-images.mjs` produces 48 upgrade icons, 10 weapon icons, and 33 grid-safe runtime sheets without modifying source art.

## Delivery phases

`RuntimeAssetDeliveryService` owns three observable state machines. Every phase reports `registered`, `queued`, `loading`, `loaded`, `failed`, or `cancelled`, including counts, timestamps, transition history, and structured failing key/URL/type diagnostics.

- Initial: 21 menu/prologue/starter-critical files, 10,244,704 transfer bytes.
- Run: 865 Phaser cache entries required for a new run. `RunLoadScene` visibly blocks between starter confirmation and Game until this phase succeeds.
- Late: 143 optional/heavy files streamed through the Stage 5 startup orchestrator after core play begins.

Initial failure remains in Preload with retry guidance and cannot enter Menu. Required run failure remains in RunLoad and cannot enter Game. Late delivery is a Promise-owned startup job: it remains `running` until loader completion and texture post-processing both settle. Loader errors or post-processing exceptions report `failed`; scene shutdown reports `cancelled`; all named loader listeners are removed on completion or shutdown.

`render_game_to_text()` includes the complete delivery report so automation never has to infer readiness from a progress bar.

## Route and bundle delivery

Ordinary entry registers only Boot, Preload, and Menu. Gameplay and Sandbox scenes are Promise-cached dynamic imports registered only when their route is chosen. The Game chunk is therefore absent before Play. Phaser and rex plugins are stable vendor chunks; Vite emits a manifest for inspection.

The production build copies exactly the runtime manifest. The current package contains 1,032 runtime files / 236,640,685 runtime bytes and is about 238.8 MB total, down from the 1.64 GiB baseline package. The initial static JavaScript graph is about 1.33 MB. Vite still warns that the Phaser vendor chunk and Game chunk exceed 500 kB; neither is part of an accidental whole-tree asset copy, and the enforced initial-graph budget passes.

## Renderer policy and degradation

Normal production uses Phaser AUTO and selects WebGL when a context can be created. `?renderer=canvas` is an explicit diagnostic override. When WebGL is unavailable, capability detection selects Canvas before Phaser initialization and omits WebGL-only rex pipeline plugins. Canvas also disables the two shader-only startup features while preserving core play and all delivery phases.

The WebGL acceptance uses the ordinary URL without a renderer query and a deterministic SwiftShader backend in headless Chromium. It requires renderer type 2, a live/non-lost context, representative `source[0].glTexture` uploads, a non-black gameplay capture, Game entry, and truthful late settlement. The separate AUTO fallback test removes WebGL context support without a query and requires renderer type 1 plus a rendered Menu.

## Verification

Current release gates:

- `npm run assets:verify`
- `npm run build`
- `npm run package:verify`
- `node tests/smoke/runtime-asset-delivery-stage6.test.js`
- Stage 1–5 focused regression suites
- `node tests/browser/stage6-production-flow-live.mjs`
- `node tests/browser/stage6-initial-failure-live.mjs`
- `node tests/browser/stage6-asset-failure-live.mjs`
- `node tests/browser/stage6-auto-canvas-fallback-live.mjs`

The exact-current WebGL production result passes with initial 21/21, run 865/865, late 143/143, Game/player active, deferred `late-assets` completed, no early Game chunk, a live context, three representative GPU textures, non-black mean channel luminance 30.71, and zero page/request/HTTP/console/missing-asset errors. Under headless software WebGL the complete late decode/post-processing phase is deliberately slow; correctness is bounded by the test timeout and reported separately from transfer budgets.

Evidence is stored in `C:\Users\user\Documents\Development\star-assault\output\web-game\stage6-delivery`.
