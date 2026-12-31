// Orchestratorul de moduri TiFfunnel: Zbor (implicit), BallRoll și Parallax (v1)
import { loadMode, saveMode } from './storage.js';
import { mountCalmMode } from './calm.js';
import { mountParallaxMode } from './parallax/mount.js';

const stageHost = document.getElementById('stage-host');
let currentMode = loadMode();
let activeInstance = null;

function createFreshCanvas(isParallax) {
  stageHost.innerHTML = '';
  const canvas = document.createElement('canvas');
  canvas.id = 'canvas';
  canvas.className = isParallax ? 'parallax-canvas' : 'calm-canvas';
  canvas.setAttribute('aria-label', 'Pâlnie psihedelică TiFfunnel 3D');
  stageHost.appendChild(canvas);
  return canvas;
}

function switchMode(nextMode) {
  const target = saveMode(nextMode);
  if (activeInstance) {
    activeInstance.destroy();
    activeInstance = null;
  }
  currentMode = target;
  const isParallax = target === 'parallax';
  const canvas = createFreshCanvas(isParallax);
  if (isParallax) {
    activeInstance = mountParallaxMode({
      canvas,
      onSelectMode: (m) => switchMode(m),
    });
  } else {
    activeInstance = mountCalmMode({
      initialSubmode: target,
      canvas,
      onSelectMode: (m) => switchMode(m),
    });
  }
}

window.__tifFunnel = {
  getState: () => (activeInstance ? activeInstance.getDebugState() : { gameMode: currentMode }),
  switchMode: (m) => switchMode(m),
  startCurrent: () => {
    if (!activeInstance) return;
    if (currentMode === 'parallax') activeInstance.startLevel(0);
    else activeInstance.begin();
  },
  openSettings: () => {
    if (activeInstance && activeInstance.openSettings) activeInstance.openSettings();
  },
};

switchMode(currentMode);
