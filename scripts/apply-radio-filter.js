#!/usr/bin/env node
/**
 * apply-radio-filter.js
 *
 * Applies a radio crackle filter via ffmpeg to all chatter voice files in
 * assets/audio/voice/. Skips ship computer lines (computer_*.mp3) — those
 * should stay clean.
 *
 * Usage:
 *   node scripts/apply-radio-filter.js            # process assets/audio/voice/
 *   node scripts/apply-radio-filter.js --force    # re-process already-processed files
 *   node scripts/apply-radio-filter.js --voice-dir <path> # process an explicit directory
 *
 * Requires ffmpeg in PATH.
 * Install: https://ffmpeg.org/download.html
 *   Windows (winget): winget install Gyan.FFmpeg
 *   macOS (brew):     brew install ffmpeg
 *   Ubuntu/Debian:    sudo apt install ffmpeg
 *
 * Add to package.json scripts:
 *   "radio-filter": "node scripts/apply-radio-filter.js"
 *
 * Filter chain (bandpass + harmonic exciter + volume boost):
 *   highpass=f=300,lowpass=f=3400,aexciter=level_in=1:level_out=1:amount=3:drive=8.5:blend=0:freq=7500:ceil=20000,volume=2.5dB
 */

import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { readdirSync, renameSync, existsSync, unlinkSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const execAsync = promisify(exec);

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');

function getArgValue(flag) {
  const index = process.argv.indexOf(flag);
  if (index === -1) return null;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`${flag} requires a directory path`);
  }
  return value;
}

const configuredVoiceDir = getArgValue('--voice-dir') || process.env.STAR_ASSAULT_VOICE_DIR;
const VOICE_DIR = configuredVoiceDir
  ? resolve(configuredVoiceDir)
  : resolve(ROOT, 'assets/audio/voice');

// Radio filter chain (bandpass + harmonic exciter + volume)
const RADIO_FILTER =
  'highpass=f=300,lowpass=f=3400,aexciter=level_in=1:level_out=1:amount=3:drive=8.5:blend=0:freq=7500:ceil=20000,volume=2.5dB';

const FORCE = process.argv.includes('--force');

async function main() {
  console.log('Star Assault — Radio Filter Processor');
  console.log('======================================');

  // ── Check ffmpeg ──────────────────────────────────────────────────────────
  try {
    await execAsync('ffmpeg -version');
  } catch {
    console.error('\nERROR: ffmpeg not found in PATH.');
    console.error('Install ffmpeg first:');
    console.error('  Windows (winget): winget install Gyan.FFmpeg');
    console.error('  macOS (brew):     brew install ffmpeg');
    console.error('  Ubuntu/Debian:    sudo apt install ffmpeg');
    console.error('  Direct download:  https://ffmpeg.org/download.html');
    process.exit(1);
  }

  // ── Check voice directory ─────────────────────────────────────────────────
  if (!existsSync(VOICE_DIR)) {
    console.error(`\nERROR: Voice directory not found: ${VOICE_DIR}`);
    console.error('Run generate-sfx-phase5.js first to populate voice files.');
    process.exit(1);
  }

  // ── Discover files ────────────────────────────────────────────────────────
  let allFiles;
  try {
    allFiles = readdirSync(VOICE_DIR).filter((f) => f.endsWith('.mp3'));
  } catch (err) {
    console.error(`\nERROR: Could not read voice directory: ${err.message}`);
    process.exit(1);
  }

  if (allFiles.length === 0) {
    console.log('\nNo .mp3 files found in assets/audio/voice/ — nothing to process.');
    console.log('Run generate-sfx-phase5.js first.');
    process.exit(0);
  }

  // ── Filter: skip computer_*.mp3 (ship computer — no radio effect) ─────────
  const chatterFiles = allFiles.filter((f) => !f.startsWith('computer_'));
  const skippedComputer = allFiles.length - chatterFiles.length;

  console.log(`\nFound ${allFiles.length} .mp3 files:`);
  console.log(`  ${chatterFiles.length} chatter files to process`);
  console.log(`  ${skippedComputer} computer_*.mp3 files (skipped — no radio effect)`);
  if (FORCE) {
    console.log('  --force flag set: re-processing all chatter files\n');
  } else {
    console.log('');
  }

  // ── Process each chatter file ─────────────────────────────────────────────
  let successCount = 0;
  let failCount = 0;

  for (const filename of chatterFiles) {
    const inputPath = resolve(VOICE_DIR, filename);
    const tmpPath = resolve(VOICE_DIR, `${filename}.tmp.mp3`);

    // Clean up any stale tmp file from a previous failed run
    if (existsSync(tmpPath)) {
      try {
        unlinkSync(tmpPath);
      } catch { /* ignore */ }
    }

    try {
      // Write output to a temp file first, then rename to original on success.
      // This prevents partial overwrites if ffmpeg fails mid-stream.
      const cmd = `ffmpeg -y -i "${inputPath}" -af "${RADIO_FILTER}" "${tmpPath}"`;
      await execAsync(cmd);

      // Rename tmp -> original (atomic replace on most platforms)
      renameSync(tmpPath, inputPath);

      console.log(`  processed ${filename}`);
      successCount++;
    } catch (err) {
      // Clean up failed tmp file
      if (existsSync(tmpPath)) {
        try { unlinkSync(tmpPath); } catch { /* ignore */ }
      }
      console.error(`  ERROR ${filename}: ${err.stderr || err.message}`);
      failCount++;
    }
  }

  // ── Summary ───────────────────────────────────────────────────────────────
  console.log(`\nRadio filter applied to ${successCount}/${chatterFiles.length} voice files`);
  if (skippedComputer > 0) {
    console.log(`Skipped ${skippedComputer} ship computer file(s) (computer_*.mp3 — no radio effect)`);
  }
  if (failCount > 0) {
    console.error(`\n${failCount} file(s) failed — check errors above and rerun (--force to retry).`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('\nUnexpected error:', err.message);
  process.exit(1);
});
