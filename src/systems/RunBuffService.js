import { DebugLogger } from './DebugLogger.js';

export function activateTimedAmplifier(scene, {
  damageBonus = 0,
  fireRateBonus = 0,
  durationMs,
  source = 'unknown',
} = {}) {
  const duration = Math.max(0, Number(durationMs) || 0);
  if (!scene || duration <= 0) throw new TypeError('[buffs] Timed amplifier requires a scene and positive duration.');
  scene._amplifierActive = true;
  scene._amplifierDamageMultiplier = 1 + Math.max(0, Number(damageBonus) || 0);
  scene._amplifierFireRateMultiplier = 1 + Math.max(0, Number(fireRateBonus) || 0);
  scene._amplifierSource = String(source);
  scene._amplifierExpiry = (scene.time?.now || 0) + duration;
  scene.hud?.showAmplifierTimer?.(duration / 1000);
  return Object.freeze({
    damageMultiplier: scene._amplifierDamageMultiplier,
    fireRateMultiplier: scene._amplifierFireRateMultiplier,
    expiresAt: scene._amplifierExpiry,
    source: scene._amplifierSource,
  });
}

export function activateDropFireRateBoost(scene, {
  durationMs = 10000,
  multiplier = 1.3,
} = {}) {
  const duration = Math.max(0, Number(durationMs) || 0);
  if (!scene || duration <= 0) throw new TypeError('[buffs] Drop boost requires a scene and positive duration.');
  scene._dropFireRateBoostActive = true;
  scene._dropFireRateMultiplier = Math.max(1, Number(multiplier) || 1);
  scene._dropFireRateBoostExpiry = (scene.time?.now || 0) + duration;
  return Object.freeze({ multiplier: scene._dropFireRateMultiplier, expiresAt: scene._dropFireRateBoostExpiry });
}

export function updateTimedRunBuffs(scene, time) {
  if (!scene) return false;
  let expired = false;
  if (scene._amplifierActive) {
    if (time < scene._amplifierExpiry) {
      scene.hud?.updateAmplifierTimer?.(scene._amplifierExpiry - time);
    } else {
      scene._amplifierActive = false;
      scene._amplifierDamageMultiplier = 1;
      scene._amplifierFireRateMultiplier = 1;
      scene._amplifierSource = null;
      scene.hud?.hideAmplifierTimer?.();
      DebugLogger.instance?.log('GAME', '[RunBuffs] Timed amplifier expired');
      expired = true;
    }
  }
  if (scene._dropFireRateBoostActive && time >= scene._dropFireRateBoostExpiry) {
    scene._dropFireRateBoostActive = false;
    scene._dropFireRateMultiplier = 1;
    scene._dropFireRateBoostExpiry = 0;
    scene.showFloatingText?.(scene.player?.x || 0, (scene.player?.y || 0) - 80,
      'FIRE-RATE BOOST EXPIRED', '#88aacc');
    expired = true;
  }
  return expired;
}

export function activateAmmoDump(scene) {
  if (!scene || scene._ammoDumpActive) return false;
  scene._ammoDumpActive = true;
  scene._ammoDumpExpiresAfterWave = (scene.waveManager?.currentWave || 0) + 1;
  scene.playerStats?.addPercent?.('playerFireRate', 0.5);
  return true;
}

export function expireWaveScopedBuffs(scene, clearedWave) {
  if (!scene?._ammoDumpActive || scene._ammoDumpExpiresAfterWave !== clearedWave) return false;
  scene.playerStats?.removePercent?.('playerFireRate', 0.5);
  scene._ammoDumpActive = false;
  scene._ammoDumpExpiresAfterWave = null;
  scene.showFloatingText?.(scene.player?.x || 0, (scene.player?.y || 0) - 80,
    'AMMO DUMP EXPIRED', '#88aacc');
  return true;
}
