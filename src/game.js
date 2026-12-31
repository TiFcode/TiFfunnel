// Punctul principal de intrare pentru TiFfunnel
import { LEVELS, R_MAX } from './levels.js';
import { createLevelState, stepPhysics, MAX_FRAME_DT } from './physics.js';
import { loadProgress, saveLevelResult, resetProgress, loadSettings, saveSettings } from './storage.js';
import { HypnoticAudio } from './audio.js';
import { MindControls } from './controls.js';
import { FunnelScene } from './scene.js';

const $ = (id) => document.getElementById(id);

const canvas = $('canvas');
const ui = {
  hudLevel: $('hud-level'),
  hudScore: $('hud-score'),
  hudCombo: $('hud-combo'),
  hudTime: $('hud-time'),
  hudBalls: $('hud-balls'),
  toast: $('toast'),
  panel: $('panel'),
  btnPlay: $('btn-play'),
  btnLevels: $('btn-levels'),
  btnHow: $('btn-how'),
  btnSettings: $('btn-settings'),
  btnPause: $('btn-pause'),
  btnMute: $('btn-mute'),
  btnOpenSettings: $('btn-open-settings'),
  menuBest: $('menu-best'),
  menuSubtitle: $('menu-subtitle'),
  dlgLevels: $('dlg-levels'),
  levelsGrid: $('levels-grid'),
  dlgHow: $('dlg-how'),
  dlgSettings: $('dlg-settings'),
  dlgPause: $('dlg-pause'),
  dlgResult: $('dlg-result'),
  resTitle: $('res-title'),
  resSubtitle: $('res-subtitle'),
  resStats: $('res-stats'),
  btnNext: $('btn-next'),
  btnRetry: $('btn-retry'),
  btnMenuFromRes: $('btn-menu-res'),
  setMute: $('set-mute'),
  setSens: $('set-sens'),
  setSensVal: $('set-sens-val'),
  setQuality: $('set-quality'),
  setTilt: $('set-tilt'),
  setCam: $('set-cam'),
  setNote: $('set-note'),
  btnResetProg: $('btn-reset-prog'),
};

let settings = loadSettings();
let progress = loadProgress();
let currentLevelIndex = Math.min(progress.unlockedLevel - 1, LEVELS.length - 1);
let state = createLevelState(LEVELS[currentLevelIndex]);
let mode = 'menu'; // 'menu' | 'playing' | 'paused' | 'result'
let toastTimer = 0;
let winTimeoutId = null;
let totalTime = 0;
let lastFrame = performance.now();

const audio = new HypnoticAudio(settings.muted);
const scene = new FunnelScene(canvas, settings.quality);
const controls = new MindControls(canvas, scene.camera, (msg) => showToast(msg, 2.6));

scene.loadLevel(state);

function showToast(text, duration = 2.0) {
  ui.toast.textContent = text;
  ui.toast.classList.add('show');
  toastTimer = duration;
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

function syncMenuUI() {
  ui.menuBest.textContent = `Record: ${progress.bestScore} pct · Nivel deblocat: ${progress.unlockedLevel}/${LEVELS.length}`;
  ui.btnPlay.textContent = progress.unlockedLevel > 1 ? `Continuă (Nivelul ${currentLevelIndex + 1})` : 'Începe jocul';
  ui.btnMute.textContent = settings.muted ? '🔇' : '🔊';
  ui.btnMute.setAttribute('aria-pressed', String(settings.muted));
}

function syncHud() {
  ui.hudLevel.textContent = `${state.level.id}/${LEVELS.length} · ${state.level.name}`;
  ui.hudScore.textContent = String(state.score);
  ui.hudCombo.textContent = `x${state.combo}`;
  ui.hudCombo.classList.toggle('hot', state.combo > 1);
  ui.hudTime.textContent = formatTime(state.timeLeft);
  ui.hudTime.classList.toggle('warn', state.timeLeft <= 15);
  const left = state.balls.length - state.capturedCount;
  ui.hudBalls.textContent = `${left}/${state.balls.length}`;
}

function syncSettingsDialog() {
  ui.setMute.checked = !settings.muted;
  ui.setSens.value = String(settings.sensitivity);
  ui.setSensVal.textContent = `${Math.round(settings.sensitivity * 100)}%`;
  ui.setQuality.value = settings.quality;
  ui.setTilt.checked = controls.tiltEnabled;
  ui.setCam.checked = controls.cameraEnabled;
}

function renderLevelsGrid() {
  ui.levelsGrid.innerHTML = '';
  LEVELS.forEach((lvl, idx) => {
    const unlocked = lvl.id <= progress.unlockedLevel;
    const best = progress.levelScores[lvl.id] || 0;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lvl-card' + (unlocked ? '' : ' locked') + (idx === currentLevelIndex ? ' current' : '');
    btn.disabled = !unlocked;
    btn.innerHTML = `
      <span class="lvl-num">${unlocked ? lvl.id : '🔒'}</span>
      <strong>${lvl.name}</strong>
      <small>${lvl.balls.length} ${lvl.balls.length === 1 ? 'bilă' : 'bile'} · ${lvl.timeLimit}s</small>
      <em>${best ? `Record: ${best}` : (unlocked ? 'Deblocat' : 'Blocat')}</em>
    `;
    if (unlocked) {
      btn.addEventListener('click', () => {
        ui.dlgLevels.close();
        startLevel(idx);
      });
    }
    ui.levelsGrid.appendChild(btn);
  });
}

function startLevel(index) {
  if (winTimeoutId) { clearTimeout(winTimeoutId); winTimeoutId = null; }
  audio.unlock();
  currentLevelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
  state = createLevelState(LEVELS[currentLevelIndex]);
  scene.loadLevel(state);
  mode = 'playing';
  ui.panel.hidden = true;
  if (ui.dlgPause.open) ui.dlgPause.close();
  if (ui.dlgResult.open) ui.dlgResult.close();
  syncHud();
  showToast(`Nivelul ${state.level.id}: ${state.level.name} — ${state.level.subtitle}`, 3.2);
}

function openMenu() {
  if (winTimeoutId) { clearTimeout(winTimeoutId); winTimeoutId = null; }
  mode = 'menu';
  if (ui.dlgPause.open) ui.dlgPause.close();
  if (ui.dlgResult.open) ui.dlgResult.close();
  ui.panel.hidden = false;
  syncMenuUI();
}

function pauseGame() {
  if (mode !== 'playing') return;
  mode = 'paused';
  ui.dlgPause.showModal();
}

function resumeGame() {
  if (mode !== 'paused') return;
  if (ui.dlgPause.open) ui.dlgPause.close();
  mode = 'playing';
  lastFrame = performance.now();
}

function showResult(won, extra = {}) {
  mode = 'result';
  if (won) {
    progress = saveLevelResult(state.level.id, state.score, LEVELS.length);
    syncMenuUI();
    const isFinal = state.level.id === LEVELS.length;
    ui.resTitle.textContent = isFinal ? '✨ Toți sunt salvați!' : `🌀 Nivelul ${state.level.id} complet!`;
    ui.resSubtitle.textContent = isFinal
      ? 'Ai stăpânit pâlnia psihedelică până la ultimul vortex. Armonia a fost restabilită!'
      : `Ai ghidat energia perfect în centrul vortexului „${state.level.name}”.`;
    ui.resStats.innerHTML = `
      <div><span>Scor total</span><strong>${state.score}</strong></div>
      <div><span>Bonus timp</span><strong>+${extra.timeBonus || 0}</strong></div>
      <div><span>Record personal</span><strong>${progress.bestScore}</strong></div>
    `;
    ui.btnNext.hidden = isFinal;
    ui.btnNext.textContent = `Nivelul ${state.level.id + 1} →`;
  } else {
    ui.resTitle.textContent = '⏳ Timpul a expirat';
    ui.resSubtitle.textContent = 'Vortexul s-a închis înainte ca toate bilele să ajungă în nucleu. Încearcă din nou!';
    ui.resStats.innerHTML = `
      <div><span>Scor acumulat</span><strong>${state.score}</strong></div>
      <div><span>Bile capturate</span><strong>${state.capturedCount}/${state.balls.length}</strong></div>
      <div><span>Nivel</span><strong>${state.level.id}</strong></div>
    `;
    ui.btnNext.hidden = true;
  }
  ui.dlgResult.showModal();
}

function toggleMute() {
  audio.unlock();
  settings = saveSettings({ ...settings, muted: !settings.muted });
  audio.setMuted(settings.muted);
  syncMenuUI();
  syncSettingsDialog();
  showToast(settings.muted ? 'Sunet oprit' : 'Sunet pornit', 1.3);
}

// Evenimente UI
ui.btnPlay.addEventListener('click', () => startLevel(currentLevelIndex));
ui.btnLevels.addEventListener('click', () => {
  renderLevelsGrid();
  ui.dlgLevels.showModal();
});
ui.btnHow.addEventListener('click', () => ui.dlgHow.showModal());
ui.btnSettings.addEventListener('click', () => {
  syncSettingsDialog();
  ui.dlgSettings.showModal();
});
ui.btnOpenSettings.addEventListener('click', () => {
  if (mode === 'playing') mode = 'paused';
  syncSettingsDialog();
  ui.dlgSettings.showModal();
});
ui.dlgSettings.addEventListener('close', () => {
  if (mode === 'paused' && !ui.dlgPause.open && ui.panel.hidden) {
    mode = 'playing';
    lastFrame = performance.now();
  }
});
ui.btnPause.addEventListener('click', () => {
  if (mode === 'playing') pauseGame();
  else if (mode === 'paused') resumeGame();
});
ui.btnMute.addEventListener('click', toggleMute);

$('btn-resume').addEventListener('click', resumeGame);
$('btn-restart-pause').addEventListener('click', () => startLevel(currentLevelIndex));
$('btn-menu-pause').addEventListener('click', openMenu);

ui.btnNext.addEventListener('click', () => startLevel(currentLevelIndex + 1));
ui.btnRetry.addEventListener('click', () => startLevel(currentLevelIndex));
ui.btnMenuFromRes.addEventListener('click', openMenu);

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const dlg = btn.closest('dialog');
    if (dlg && dlg.open) dlg.close();
  });
});

// Setări
ui.setMute.addEventListener('change', () => {
  audio.unlock();
  settings = saveSettings({ ...settings, muted: !ui.setMute.checked });
  audio.setMuted(settings.muted);
  syncMenuUI();
});

ui.setSens.addEventListener('input', () => {
  const val = parseFloat(ui.setSens.value);
  ui.setSensVal.textContent = `${Math.round(val * 100)}%`;
  settings = saveSettings({ ...settings, sensitivity: val });
});

ui.setQuality.addEventListener('change', () => {
  settings = saveSettings({ ...settings, quality: ui.setQuality.value });
  scene.setQuality(settings.quality);
});

ui.setTilt.addEventListener('change', async () => {
  const res = await controls.setTiltEnabled(ui.setTilt.checked);
  ui.setNote.textContent = res.message;
  if (!res.ok) ui.setTilt.checked = false;
  settings = saveSettings({ ...settings, tiltEnabled: ui.setTilt.checked });
});

ui.setCam.addEventListener('change', async () => {
  const res = await controls.setCameraEnabled(ui.setCam.checked);
  ui.setNote.textContent = res.message;
  if (!res.ok) ui.setCam.checked = false;
  settings = saveSettings({ ...settings, cameraEnabled: ui.setCam.checked });
});

ui.btnResetProg.addEventListener('click', () => {
  progress = resetProgress();
  currentLevelIndex = 0;
  syncMenuUI();
  ui.setNote.textContent = 'Progresul salvat a fost resetat.';
});

// Scurtături tastatură + pauză automată la schimbarea tab-ului
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    toggleMute();
  } else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (mode === 'playing') pauseGame();
    else if (mode === 'paused' && ui.dlgPause.open) resumeGame();
  } else if (e.code === 'KeyR' && (mode === 'playing' || mode === 'result')) {
    startLevel(currentLevelIndex);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'playing') {
    pauseGame();
  }
});

window.addEventListener('resize', () => scene.resize());

// API minim pe window pentru testare automată (Playwright)
window.__tifFunnel = {
  getState: () => ({
    mode,
    levelId: state.level.id,
    score: state.score,
    combo: state.combo,
    timeLeft: state.timeLeft,
    capturedCount: state.capturedCount,
    status: state.status,
    balls: state.balls.map((b) => ({ x: b.x, z: b.z, r: b.r, state: b.state })),
  }),
  startLevel,
  setFocus: (x, z, active = true) => {
    controls.focusX = x;
    controls.focusZ = z;
    controls.focusActive = active;
  },
  forceWinForPreview: () => {
    state.capturedCount = state.balls.length;
    state.balls.forEach((b) => { b.state = 'captured'; });
    const timeBonus = Math.round(state.timeLeft * 15);
    state.score += 500 + timeBonus;
    state.status = 'won';
    showResult(true, { timeBonus });
  },
};

// Bucla principală
function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - lastFrame) / 1000;
  lastFrame = now;
  const dt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);
  totalTime += dt;

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) ui.toast.classList.remove('show');
  }

  if (mode === 'playing') {
    controls.update(dt);
    const events = stepPhysics(state, dt, controls.getInput(settings.sensitivity));
    for (const ev of events) {
      if (ev.type === 'bumper') {
        audio.playBumper(ev.intensity);
        scene.spawnBurst(ev.x, ev.y, ev.z, 0xff5ce6, 14);
      } else if (ev.type === 'rim') {
        audio.playRim(ev.intensity);
        scene.spawnBurst(ev.x, ev.y, ev.z, 0xb84dff, 10);
      } else if (ev.type === 'ring') {
        audio.playRing(ev.combo);
        scene.spawnBurst(ev.x, ev.y, ev.z, 0xffe066, 22);
        showToast(`+${ev.points} pct · Combo x${ev.combo}!`, 1.4);
      } else if (ev.type === 'capture') {
        audio.playCapture();
        scene.spawnBurst(0, -3.5, 0, 0x6efbff, 34);
        if (ev.remaining > 0) {
          showToast(`Bilă capturată! +${ev.points} pct · Mai rămân ${ev.remaining}`, 1.8);
        }
      } else if (ev.type === 'levelWon') {
        audio.playWin();
        scene.spawnBurst(0, -3.2, 0, 0xff99f5, 48);
        winTimeoutId = setTimeout(() => { winTimeoutId = null; showResult(true, ev); }, 550);
      } else if (ev.type === 'levelLost') {
        audio.playLose();
        showResult(false, ev);
      }
    }

    // Actualizează drona audio hipnotică după viteza și apropierea bilei
    let maxSpeed = 0;
    let maxProx = 0;
    for (const b of state.balls) {
      if (b.state !== 'active') continue;
      if (b.speed > maxSpeed) maxSpeed = b.speed;
      const prox = Math.max(0, Math.min(1, 1 - (b.r - state.level.holeRadius) / (R_MAX - state.level.holeRadius)));
      if (prox > maxProx) maxProx = prox;
    }
    audio.updateGameplay(true, maxSpeed, maxProx);
    syncHud();
  } else {
    // În meniu, bila orbitează hipnotic în fundal ca demonstrație vizuală
    if (mode === 'menu' && state.balls[0]) {
      const demoR = 4.6 + Math.sin(totalTime * 0.7) * 0.85;
      const demoA = totalTime * 0.85;
      state.balls[0].x = Math.cos(demoA) * demoR;
      state.balls[0].z = Math.sin(demoA) * demoR;
      state.balls[0].r = demoR;
      state.balls[0].y = -6.8 / (demoR * 0.62 + 0.85) + 6.8 / (R_MAX * 0.62 + 0.85) + 0.34;
    }
    audio.updateGameplay(false, 0, 0);
  }

  scene.sync(state, dt, totalTime);
}

syncMenuUI();
syncHud();
requestAnimationFrame(frame);
