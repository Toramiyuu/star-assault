// Run with: node tests/smoke/monkey-patch-removed.test.js
// No dev server required — reads source files directly.
// Exits 0 on pass, 1 on failure (CI-compatible)
//
// Verifies that all Phaser 4 monkey-patches have been removed from
// main.js and PreloadScene.js as part of the Phaser 3.90 migration.

import { readFileSync } from 'fs';

const CHECKS = [
  {
    file: 'src/main.js',
    forbidden: [
      { pattern: 'ScenePlugin.prototype.start', label: 'ScenePlugin.start monkey-patch' },
      { pattern: 'Clock.prototype.delayedCall', label: 'Clock.delayedCall monkey-patch' },
    ],
  },
  {
    file: 'src/scenes/PreloadScene.js',
    forbidden: [
      { pattern: '_patchedNextFile', label: 'Loader stall workaround (_patchedNextFile)' },
    ],
  },
];

let failures = 0;

for (const check of CHECKS) {
  const content = readFileSync(check.file, 'utf8');
  for (const { pattern, label } of check.forbidden) {
    if (content.includes(pattern)) {
      console.error(`FAIL: ${check.file} still contains "${pattern}" (${label})`);
      failures++;
    }
  }
}

if (failures > 0) {
  console.error(`\n${failures} monkey-patch(es) still present — migration incomplete`);
  process.exit(1);
}

console.log('PASS: No Phaser 4 monkey-patches found in main.js or PreloadScene.js');
process.exit(0);
