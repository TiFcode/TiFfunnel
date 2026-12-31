// localStorage: doar setări și etapa curentă, prefix tifFunnel
const KEYS = {
  settings: 'tifFunnel_settings',
  stage: 'tifFunnel_stage',
};

export const DEFAULT_SETTINGS = {
  muted: false,
  volume: 0.55,
  sensitivity: 1.0,
  quality: 'auto',
};

function getStore(customStorage) {
  if (customStorage) return customStorage;
  try { return globalThis.localStorage; } catch { return null; }
}

export function loadSettings(customStorage) {
  const store = getStore(customStorage);
  if (!store) return { ...DEFAULT_SETTINGS };
  try {
    const raw = store.getItem(KEYS.settings);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_SETTINGS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
    merged.volume = Math.min(1, Math.max(0, Number(merged.volume) || 0));
    merged.sensitivity = Math.min(1.6, Math.max(0.5, Number(merged.sensitivity) || 1));
    merged.muted = Boolean(merged.muted);
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings, customStorage) {
  const merged = { ...DEFAULT_SETTINGS, ...settings };
  const store = getStore(customStorage);
  if (store) {
    try { store.setItem(KEYS.settings, JSON.stringify(merged)); } catch {}
  }
  return merged;
}

export function loadStage(customStorage) {
  const store = getStore(customStorage);
  if (!store) return 0;
  try {
    const n = parseInt(store.getItem(KEYS.stage) || '0', 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveStage(index, customStorage) {
  const store = getStore(customStorage);
  if (store) {
    try { store.setItem(KEYS.stage, String(index)); } catch {}
  }
}
