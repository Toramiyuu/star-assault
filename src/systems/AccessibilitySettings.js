export const REDUCED_MOTION_STORAGE_KEY = 'sa_reduced_motion';

function safeStorage() {
  try { return globalThis.localStorage ?? null; } catch (_) { return null; }
}

export function getReducedMotion({ storage = safeStorage(), matchMedia = globalThis.matchMedia } = {}) {
  try {
    const stored = storage?.getItem?.(REDUCED_MOTION_STORAGE_KEY);
    if (stored === '1') return true;
    if (stored === '0') return false;
  } catch (_) { /* fall through to the operating-system preference */ }
  try {
    return !!matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  } catch (_) {
    return false;
  }
}

export function applyReducedMotion(value = getReducedMotion()) {
  const reduced = !!value;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full';
  }
  if (typeof window !== 'undefined') window.__SA_REDUCED_MOTION = reduced;
  return reduced;
}

export function setReducedMotion(value, { storage = safeStorage() } = {}) {
  const reduced = !!value;
  try { storage?.setItem?.(REDUCED_MOTION_STORAGE_KEY, reduced ? '1' : '0'); } catch (_) { /* non-fatal */ }
  return applyReducedMotion(reduced);
}

export function isReducedMotion(scene = null) {
  if (typeof scene?.reducedMotion === 'boolean') return scene.reducedMotion;
  const registered = scene?.registry?.get?.('reducedMotion');
  if (typeof registered === 'boolean') return registered;
  if (typeof window !== 'undefined' && typeof window.__SA_REDUCED_MOTION === 'boolean') {
    return window.__SA_REDUCED_MOTION;
  }
  return getReducedMotion();
}

export function motionDuration(scene, durationMs) {
  return isReducedMotion(scene) ? 0 : Math.max(0, Number(durationMs) || 0);
}

export function announceGameStatus(message) {
  if (typeof document === 'undefined') return;
  const region = document.getElementById('game-live-region');
  if (!region) return;
  region.textContent = '';
  queueMicrotask(() => { region.textContent = String(message ?? ''); });
}

/**
 * Provides legible, physical-pixel choice details on small landscape screens.
 * Phaser's fixed 1920x1080 canvas can make dense card copy too small after
 * scaling; this companion panel preserves the complete choice information.
 */
export function showChoiceDetail(title, detail = '') {
  if (typeof document === 'undefined') return;
  const panel = document.getElementById('choice-detail-panel');
  if (!panel) return;
  panel.replaceChildren();
  const heading = document.createElement('strong');
  heading.textContent = String(title ?? '');
  const detailText = String(detail ?? '').trim();
  panel.append(heading, document.createTextNode(detailText ? ` — ${detailText}` : ''));
  panel.hidden = false;
}

export function hideChoiceDetail() {
  if (typeof document === 'undefined') return;
  const panel = document.getElementById('choice-detail-panel');
  if (!panel) return;
  panel.hidden = true;
  panel.replaceChildren();
}
