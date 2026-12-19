# Stage 7 — game flow, accessibility, and reward integrity

## Player flow

The default route is a UTC daily ranked arena: Menu → Prologue → starter weapon → visible RunLoad gate → Game → Results → Menu. Each run receives its own attempt record and may be replayed without a same-day limit. The date-specific seed remains shared for that UTC day, while weekly best-score history remains a separate aggregate.

Menu, starter selection, upgrade cards, load failure, results, Scrapyard, and pause have keyboard routes. Weapons explicitly advertise automatic fire. Mobile play exposes the movement joystick plus Boost, Drift, Blink, and Beacon actions, with 64px-minimum physical targets.

## Scalable and reduced-motion UI

The canvas remains 1920×1080 and scales at 16:9. Dense starter and upgrade cards now publish their focused choice through a physical-pixel DOM companion panel on viewports up to 1000px wide, keeping the full description readable at 14px even when the canvas is heavily reduced. Screen-reader status announcements cover route instructions and selection changes.

Reduced motion is persisted and follows the operating-system preference until explicitly overridden. It removes background loops, card/ship bobs, portrait/typewriter/blink animation, camera shake/flash/hit-stop, particle density, celebration pulses, and cutscene transitions while retaining static state feedback. Dialogue displays complete text immediately and advances through an app-level capture route installed before Phaser, with a semantic Continue control over the dialogue region.

The mobile pause layout widens its logical panel and critical typography, supports four L4 weapon pips, keeps a near-full loadout inside the viewport, and hides gameplay HUD/touch controls while the modal is open.

## Reward integrity

Scrapyard tiers M1–M5 are reachable within the twelve-wave campaign. Ammo Dump survives panel closure and expires after exactly the next cleared wave. Regeneration and maximum-HP rewards use PlayerStats, while all temporary amplifiers use one timed service and the exact damage/fire-rate multipliers advertised by their cards. Expiry removes temporary state without leaking permanent modifiers. Wave-scoped cleanup and timed expiry are owned by Game/Wave systems rather than the panel.

## Verification

`tests/smoke/game-flow-stage7.test.js` verifies unlimited same-day reservations, independent finalization, next-day seed rollover, all five merchant tiers, reward effects and expiry, runtime amplifier consumption, Blink routing, reduced-motion behavior, and static keyboard/touch wiring.

`tests/browser/stage7-gameflow-live.mjs` runs a real 844×390 touch viewport with reduced motion. It proves same-day replay remains available after reload and Results, plus real touch dialogue progression, three starter choices, the 14px detail panel, joystick and four action buttons, Boost/Blink/Beacon behavior, exact HUD bounds, and a four-L4 max pause loadout with zero browser/request/missing-asset errors.

Evidence is stored in `C:\Users\user\Documents\Development\star-assault\output\web-game\stage7-flow`.
