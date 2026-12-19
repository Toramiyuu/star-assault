# Star Assault implementation baseline and delivery gates

Baseline recorded: 2026-07-11 (Asia/Shanghai)

## Canonical workspace

- Canonical project: `C:\Users\user\Documents\Development\star-assault`
- Baseline branch: `master`
- Baseline commit: `2dd18d685b6cb1a055e2ded8d6832d770be87f62`
- Runtime: Phaser 3.90 with Vite 7.3.
- `src/config/constants.js:2-3` defines the 1920x1080 (16:9) game viewport.
- `src/config/constants.js:12-13` defines the 19200x10800 game world.

This is the only project path covered by the implementation programme. The older Godot folders are reference material, not implementation targets.

## Dirty-worktree preservation rule

The baseline worktree already contains extensive tracked modifications and untracked game code, media, planning documents and verification artefacts. They are user-owned work.

Implementation must therefore obey all of the following:

1. Inspect `git status --short` before each stage.
2. Never reset, revert, clean, checkout over, commit, push, or delete pre-existing changes without explicit user direction.
3. Limit each stage to its declared files and review the resulting diff against the pre-stage status.
4. Preserve untracked files. Generated verification output must go to an ignored or explicitly documented location.
5. A green build is evidence of compatibility, not permission to overwrite unrelated work.

## Stage 0 baseline

### Source and packaging

- JavaScript source files under `src`: 141.
- JavaScript source lines under `src`: 47,860.
- Files under `tests`: 19.
- Existing `dist` baseline: 3,375 files, 1,761,241,163 bytes (approximately 1.64 GiB).
- Package scripts at baseline: `dev`, `build`, and `preview`; no unified test script exists yet.

Verification on 2026-07-11 established the following executable baseline:

- `node --check` passed for all 141 JavaScript files under `src`.
- `node --check .planning\phases\11-weapon-redesign\gen-sprites.cjs` passed after credential remediation.
- `npm run build` passed: Vite transformed 184 modules and completed in 1 minute 27 seconds.
- The build reported an existing large-chunk warning: the main minified JavaScript chunk is approximately 2.07 MB (approximately 570 KB gzip).
- Five node/static smoke tests were run. `audio-sfx.test.js` and `monkey-patch-removed.test.js` passed. `boss-phases.test.js`, `scoring.test.js`, and `wave-config.test.js` failed against stale boss, grade, and timed-wave expectations. These failures are recorded baseline debt; Stage 0 did not alter the affected runtime or tests.
- `tests/smoke/audio-sfx.test.js` previously rewrote production voice fixtures while exercising the radio-filter script. Five verification-created MP3 changes that were proven clean in the pre-Stage-0 status were restored exactly from the baseline HEAD. The test now passes a unique temporary voice directory and removes only that temporary location.
- Current Git status shows 39 modified tracked voice MP3s. No preserved pre-Stage-0 snapshot exists to establish their exact pre-run count or hashes, and the earlier mutating smoke run may have re-encoded files that were already modified. Their exact pre-test user content cannot be proven, so Stage 0 deliberately did not guess, restore, or otherwise alter those files. Gate 8 must keep all media-processing tests isolated from production assets.

### Credential handling

- Real credentials belong only in ignored local `.env` files or the process environment.
- `.env.example` contains placeholder variable names only: `LUDO_API_KEY`, `ELEVENLABS_API_KEY`, and `GEMINI_API_KEY`.
- `.env` and `.env.*` remain ignored, while `.env.example` is explicitly allowed for source control.
- Documentation and generation scripts must reference environment variables and must fail clearly when a required value is missing.
- No secret values may appear in documentation, scripts, test output, screenshots, commits, or build artefacts.
- The Stage 0 credential scan covered repository-shareable/version-controlled text, including tracked and untracked text files plus `.mcp.json` explicitly. It excluded ignored local `.env`/`.env.*` files, `node_modules`, `.git`, `dist`, and binary asset/media files. No credential literal remained in that scope after remediation; two script hits were verified as regex-capture assignments and the Swagger hit as placeholder documentation.
- Any provider credential that previously appeared in tracked or untracked project text must be treated as compromised and revoked/rotated at the provider. Provider-side rotation remains required external work and was not performed or verified by Stage 0. Stage 0 does not rewrite Git history or call external provider accounts without explicit authorization.

### Baseline verification commands

Run from `C:\Users\user\Documents\Development\star-assault`:

```powershell
git status --short
git check-ignore .env
node --check .planning\phases\11-weapon-redesign\gen-sprites.cjs
Get-ChildItem src -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
npm run build
```

The implementation handoff must record the actual outcome of every command. Browser or gameplay claims require the project smoke tests and visual verification, not only a production build.

## Eight delivery gates

### Gate 1 - Complete-run reliability

- Scene shutdown is registered and idempotent.
- A full run reaches the intended final boss, epilogue, and results screen exactly once.
- Repeated Game → Menu cycles leave no live timers, globals, intervals, listeners, or errors.

### Gate 2 - One authoritative gameplay truth

- One weapon catalogue drives runtime values, cards, ratings, starter selection, and evolutions.
- Every advertised weapon and synergy is selectable and reachable, or removed everywhere.
- Automated checks prove that displayed and runtime values agree.

### Gate 3 - Unified combat and scoring

- Every player damage source uses one combat resolver for enemies and bosses.
- Crit, life steal, score, XP, credits, drops, kill events, and attribution behave consistently.
- Accuracy, score multipliers, and fire-rate rewards are measured from real gameplay behavior.

### Gate 4 - Owned lifecycle, pause, and randomness

- Every timer, tween, listener, interval, RAF, and collider has a disposable owner.
- One pause authority coordinates physics, scene time, input, upgrades, cutscenes, and death.
- Seeded gameplay uses deterministic RNG; cosmetic randomness is explicitly separate.

### Gate 5 - Controlled scope and performance

- Optional exploration systems are feature-gated and do not update while disabled.
- Expensive queries are partitioned or throttled and frequent effects are pooled.
- The agreed reference machine sustains the late-wave frame target and meets the startup-time budget.

### Gate 6 - Runtime asset delivery

- Production copies an explicit runtime asset manifest, not the complete art-source tree.
- Source `.ai`, `.psd`, archives, unused originals, and generation intermediates do not ship.
- Initial transfer and total-package budgets are measured and enforced in CI.

### Gate 7 - Progression and game-flow quality

- Auto-fire, weapon slots, ship evolution, upgrade deltas, and daily-run rules are clear in play.
- Mechanics enter the run in a paced order and no reward is invisible or inert.
- Desktop, touch, reduced-motion, and scalable-interface paths are verified.

### Gate 8 - Reproducible verification

- One command runs syntax checks, unit tests, Playwright tests, and a production build.
- Tests cover data invariants, every weapon, boss lifecycle, seeded determinism, pause/resume, scene cleanup, and final victory.
- CI rejects correctness, lifecycle, determinism, performance, and package-size regressions.

No gate is complete based on intent or source inspection alone. Completion requires current command output and, for gameplay or visual behavior, runtime evidence.
