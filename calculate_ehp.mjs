import { WAVE_CONFIGS, ENEMY_TYPES } from './src/config/waves.js';

const ehp = {};

for (const waveConfig of WAVE_CONFIGS) {
  let totalEhp = 0;
  for (const enemy of waveConfig.enemies) {
    const enemyData = ENEMY_TYPES[enemy.type];
    totalEhp += enemyData.hp * enemy.count * waveConfig.hpMultiplier;
  }
  ehp[waveConfig.waveNum] = totalEhp;
}

console.log(JSON.stringify(ehp, null, 2));
