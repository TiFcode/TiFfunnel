// Persistență localStorage cu prefix tifFunnel
const KEYS = {
  bestScore: 'tifFunnel_bestScore',
  unlockedLevel: 'tifFunnel_unlockedLevel',
  levelScores: 'tifFunnel_levelScores',
  settings: 'tifFunnel_parallax_settings',
};

export const DEFAULT_SETTINGS = {
  muted: false,
  sensitivity: 1.0,
  quality: 'auto', // 'auto' | 'high' | 'mobile'
  tiltEnabled: false,
  cameraEnabled: false,
};

function getStore(customStorage) {
  if (customStorage) return customStorage;
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

export function loadProgress(customStorage) {
  const store = getStore(customStorage);
  if (!store) {
    return { bestScore: 0, unlockedLevel: 1, levelScores: {} };
  }
  try {
    const bestScore = Math.max(0, parseInt(store.getItem(KEYS.bestScore) || '0', 10) || 0);
    const unlockedLevel = Math.max(1, parseInt(store.getItem(KEYS.unlockedLevel) || '1', 10) || 1);
    let levelScores = {};
    const raw = store.getItem(KEYS.levelScores);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') levelScores = parsed;
    }
    return { bestScore, unlockedLevel, levelScores };
  } catch {
    return { bestScore: 0, unlockedLevel: 1, levelScores: {} };
  }
}

export function saveLevelResult(levelId, score, totalLevels, customStorage) {
  const store = getStore(customStorage);
  const progress = loadProgress(customStorage);
  const prevBest = progress.levelScores[levelId] || 0;
  if (score > prevBest) progress.levelScores[levelId] = score;
  if (score > progress.bestScore) progress.bestScore = score;
  const nextUnlock = Math.min(totalLevels, levelId + 1);
  if (nextUnlock > progress.unlockedLevel) progress.unlockedLevel = nextUnlock;

  if (store) {
    try {
      store.setItem(KEYS.bestScore, String(progress.bestScore));
      store.setItem(KEYS.unlockedLevel, String(progress.unlockedLevel));
      store.setItem(KEYS.levelScores, JSON.stringify(progress.levelScores));
    } catch {
      // Ignoră erorile de cotă/private mode
    }
  }
  return progress;
}

export function resetProgress(customStorage) {
  const store = getStore(customStorage);
  if (store) {
    try {
      store.removeItem(KEYS.bestScore);
      store.removeItem(KEYS.unlockedLevel);
      store.removeItem(KEYS.levelScores);
    } catch {
      // Ignoră
    }
  }
  return { bestScore: 0, unlockedLevel: 1, levelScores: {} };
}

export function loadSettings(customStorage) {
  const store = getStore(customStorage);
  if (!store) return { ...DEFAULT_SETTINGS };
  try {
    const raw = store.getItem(KEYS.settings);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...(parsed && typeof parsed === 'object' ? parsed : {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings, customStorage) {
  const merged = { ...DEFAULT_SETTINGS, ...settings };
  const store = getStore(customStorage);
  if (store) {
    try {
      store.setItem(KEYS.settings, JSON.stringify(merged));
    } catch {
      // Ignoră
    }
  }
  return merged;
}
