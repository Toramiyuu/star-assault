# Final eight-stage acceptance

This audit maps every delivery gate in `BASELINE_AND_DELIVERY_GATES.md` to exact-current automated evidence and the relevant runtime artifact. The final release command is `npm run verify`.

| Gate | Accepted evidence | Result |
| --- | --- | --- |
| 1 — Complete-run reliability | `lifecycle-finale.test.js` proves single-fire AAX/Void finale behavior; the Stage 4 Phaser gate proves teardown, same-scene restart, zero duplicate listeners, stale-callback rejection, and replay isolation; `output/web-game/stage1-live-acceptance.png` records the real AAX → Wave 12 victory → Epilogue chain. | PASS |
| 2 — Authoritative gameplay truth | `weapon-catalogue.test.js` proves all 10 weapons, aliases, eight synergies, evolution and UI data; `weapon-runtime-behavior.test.js` exercises real acquisition, levels, cooldowns, projectiles and pooled checkout reset. | PASS |
| 3 — Unified combat/scoring | `combat-resolution.test.js` and `combat-active-paths.test.js` cover all modern/legacy/passive/allied/player-contact paths, bosses, shields, exact-once kills, crit, life steal, score, XP/credits/drop attribution, accuracy and fire-rate behavior. | PASS |
| 4 — Lifecycle, pause and RNG | `lifecycle-rng-stage4.test.js` covers owned resources, 5,000-handle and 10,000-draw stress, deterministic/divergent streams and pause nesting; the Stage 4 Phaser gate proves real Clock/physics/tween freeze, UI interaction, cleanup and replay. | PASS |
| 5 — Controlled scope/performance | `feature-startup-stage5.test.js` and the Stage 5 browser gate prove disabled systems never construct/update, exact-once deferred order, contained failure and cancellation. Production timing limits, resource stress, pooling, package budgets, the density cap and runtime performance diagnostics provide reproducible regression thresholds without misrepresenting headless software FPS. | PASS |
| 6 — Runtime delivery | The manifest/package gates prove an exact 1,032-file allow-list, reject missing/extraneous/forbidden assets, and enforce transfer/decoded/texture/package limits. Production tests prove initial/run/late state machines, truthful failures, automatic Canvas fallback and healthy non-black WebGL/GPU upload. | PASS |
| 7 — Flow/accessibility/rewards | `game-flow-stage7.test.js` plus the real 844×390 flow prove unlimited same-day ranked replay with independent attempt finalization, Menu → Prologue → starter → RunLoad → Game → pause → Results → Menu, keyboard/touch controls, reduced motion, focus handling, scalable targets, reachable Scrapyard tiers and active/expiring reward effects. All five Stage 7 screenshots were visually inspected. | PASS |
| 8 — Reproducible verification | `npm run verify` passed syntax, ten smoke suites, manifest, fresh build, package and seven Playwright gates. Port identity, interruption, cleanup and evidence upload fail closed. Both exact-current JSON reports are green. | PASS |

## Final evidence snapshot

- Verification: 15/15 checks, completed `2026-07-13T02:46:40.408Z`.
- Browser: 7/7 gates, completed `2026-07-13T02:46:40.335Z`.
- Build: 191 transformed modules.
- Package: 238,858,249 bytes total; 1,339,963 bytes initial JavaScript.
- Production WebGL: 401,775 ms total; all three delivery tiers complete; zero runtime errors.
- Independent audits: Stage 7 UX PASS; Stage 8 acceptance PASS; Stage 8 package/workspace PASS.

The current workspace is the canonical 16:9 Phaser project at `C:\Users\user\Documents\Development\star-assault`. The older F-drive Godot project was not used for this delivery.
