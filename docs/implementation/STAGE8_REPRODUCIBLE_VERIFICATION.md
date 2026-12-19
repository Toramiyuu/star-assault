# Stage 8 — Reproducible verification

## Outcome

Stage 8 provides one fail-closed release command:

```powershell
npm run verify
```

The exact-current Windows run completed on 2026-07-13 with 15/15 checks and 7/7 browser gates passing. The authoritative reports are:

- `C:\Users\user\Documents\Development\star-assault\output\verification\verification-result.json`
- `C:\Users\user\Documents\Development\star-assault\output\verification\playwright-result.json`

## What the command proves

The release gate executes, in order:

1. Syntax checking for 226 JavaScript modules under `src`, `scripts`, and `tests`, including the credential-sensitive generator.
2. Ten authoritative smoke suites covering the combat contract, active damage paths, the complete weapon catalogue/runtime, finale lifecycle, seeded lifecycle/pause/replay, feature gates/deferred startup, runtime asset delivery, game flow/accessibility/rewards, and monkey-patch removal.
3. Runtime asset-manifest freshness and budgets.
4. A fresh production build, including deterministic runtime-image preparation and manifest generation.
5. Exact production-package verification.
6. Seven Playwright gates: real Phaser lifecycle/pause/replay, feature startup/restart, initial-load failure, run-load failure, automatic Canvas fallback, the complete mobile Stage 7 flow, and production WebGL delivery.

`npm run verify:quick` runs the ten deterministic smoke suites for local iteration. It is intentionally not release acceptance.

## Enforced budgets

- Initial asset transfer: at most 50 MB.
- Runtime assets and total package: at most 300 MB.
- Initial JavaScript: at most 1.4 MB.
- Runtime textures: at most 4096 px on either axis, with per-tier decoded-image budgets.
- Menu: at most 30 seconds.
- RunLoad: at most 30 seconds.
- Interactive gameplay: at most 90 seconds.
- Complete production WebGL flow, including late delivery: at most 600 seconds end to end.

The accepted package contains 1,032 runtime assets / 236,640,685 bytes. Initial assets are 10,244,704 bytes, initial JavaScript is 1,339,963 bytes, and the total package is 238,858,249 bytes. The accepted production WebGL timings were 3,457 ms to Menu, 15,790 ms through RunLoad, 28,353 ms to interactive gameplay, and 401,775 ms through complete late delivery.

Frame-rate diagnostics remain hardware-dependent. The release gate therefore enforces reproducible startup/delivery limits, bounded entity/resource tests, feature-disable behavior, pooling, package budgets, and a hard 150-enemy density ceiling rather than inventing a low software-renderer FPS threshold. `PerfMonitor` retains 50 FPS warning and 30 FPS critical diagnostics for reference-hardware play sessions.

## Browser-runner integrity

The browser verifier fails closed:

- Ports 5230 and 5231 must be free before launch.
- Vite is launched directly through Node, without a shell.
- Readiness requires the newly spawned Vite process to announce its own URL and answer HTTP successfully.
- An occupied-port negative test exits nonzero with an actionable error.
- SIGINT/SIGTERM and ordinary completion stop the exact server process trees.
- Cleanup waits for process exit, verifies port release, and converts cleanup errors into a failed report.
- Initial/run failure scenarios must show truthful failed delivery states; Canvas degradation and WebGL GPU upload are independently checked.

## CI

`.github/workflows/verify.yml` runs on `windows-latest` with Node 22, `npm ci`, Chromium installation, and `npm run verify`. It uploads both verification reports and Stage 4–7 browser evidence even on failure. The job has a 30-minute ceiling.

The workflow and required runtime assets are present in the current verified workspace. This task intentionally did not commit or push the user's dirty working tree; a remote CI run begins after the owner captures the intended workspace files in version control.

## Accepted exact-current result

- Verification report: `pass: true`, `fatal: null`, 15 checks.
- Browser report: `pass: true`, `fatal: null`, 7 gates.
- Production WebGL: 21/21 initial, 865/865 run, 143/143 late assets; live context; GPU player/background textures; non-black frame; zero errors or missing warnings.
- Verification ports 5230 and 5231 were released after completion.

