import fs from 'fs';

const combinedDps = JSON.parse(fs.readFileSync('combined_dps.json', 'utf8'));
const waveEhp = JSON.parse(fs.readFileSync('wave_ehp.json', 'utf8'));
import { EVOLUTION_TRIGGERS } from './src/config/shipEvolution.js';

let table = '| Wave | Total EHP | Ship Level | Min TTC | Avg TTC | Max TTC |\n';
table += '|---|---|---|---|---|---|\n';

for (const waveNum in waveEhp) {
  const ehp = waveEhp[waveNum];
  if (ehp === 0) continue;

  let shipLevel = 1;
  const evoWaves = Object.keys(EVOLUTION_TRIGGERS).map(Number).sort((a, b) => a - b);
  for (const evoWave of evoWaves) {
    if (waveNum >= evoWave) {
      shipLevel = EVOLUTION_TRIGGERS[evoWave];
    }
  }

  const dps = combinedDps[shipLevel];
  if (!dps) continue;

  const minTtc = (ehp / dps.maxDps).toFixed(2);
  const avgTtc = (ehp / dps.avgDps).toFixed(2);
  const maxTtc = (ehp / dps.minDps).toFixed(2);

  table += `| ${waveNum} | ${ehp.toFixed(2)} | ${shipLevel} | ${minTtc}s | ${avgTtc}s | ${maxTtc}s |\n`;
}

console.log(table);
