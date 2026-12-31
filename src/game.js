// TiFfunnel — experiență calmă: înclini pâlnia, bila alunecă în lumină
import { STAGES } from './levels.js';
import { createState, stepWorld, setTiltTarget, MAX_FRAME_DT, tiltAngle } from './physics.js';
import { loadSettings, saveSettings, loadStage, saveStage } from './storage.js';
import { HarmonyAudio } from './audio.js';
import { TiltControls } from './controls.js';
import { FunnelScene } from './scene.js';

const $ = (id) => document.getElementById(id);

const canvas = $('canvas');
const ui = {
  panel: $('panel'),
  stageName: $('stage-name'),
  stageLine: $('stage-line'),
  btnStart: $('btn-start'),
  btnHow: $('btn-how'),
  btnSettings: $('btn-settings'),
  btnPause: $('btn-pause'),
  btnMute: $('btn-mute'),
  dlgHow: $('dlg-how'),
  dlgSettings: $('dlg-settings'),
  dlgPause: $('dlg-pause'),
  setMute: $('set-mute'),
  setVol: $('set-vol'),
  setSens: $('set-sens'),
  setNote: $('set-note'),
  btnRecal: $('btn-recal'),
  hint: $('hint'),
};

let settings = loadSettings();
let stageIndex = loadStage() % STAGES.length;
let state = createState();
let mode = 'menu'; // menu | playing | paused
let totalTime = 0;
let lastFrame = performance.now();
let hintTimer = 0;
let arrivalsInStage = 0;

const audio = new HarmonyAudio(settings);
const scene = new FunnelScene(canvas, settings.quality);
const controls = new TiltControls();
controls.sensitivity = settings.sensitivity;

function showHint(text, seconds = 4) {
  ui.hint.textContent = text;
  ui.hint.classList.add('show');
  hintTimer = seconds;
}

function syncStageText() {
  const s = STAGES[stageIndex];
  ui.stageName.textContent = s.name;
  ui.stageLine.textContent = s.line;
}

function syncMuteButton() {
  ui.btnMute.textContent = settings.muted ? 'Sunet oprit' : 'Sunet';
  ui.btnMute.setAttribute('aria-pressed', String(settings.muted));
}

function syncSettings() {
  ui.setMute.checked = !settings.muted;
  ui.setVol.value = String(settings.volume);
  ui.setSens.value = String(settings.sensitivity);
}

async function begin() {
  audio.unlock();
  const touchLike = matchMedia('(pointer: coarse)').matches;
  if (touchLike) {
    const res = await controls.enableDeviceTilt();
    if (res.ok) controls.recalibrate();
    else showHint('Senzorul de înclinare nu este disponibil. Pe calculator poți folosi mouse-ul.', 5);
  }
  mode = 'playing';
  ui.panel.hidden = true;
  document.body.classList.add('playing');
  syncStageText();
  showHint('Înclină telefonul ușor. Pâlnia se apleacă, iar bila alunecă spre lumină.', 5.5);
}

function pauseGame() {
  if (mode !== 'playing') return;
  mode = 'paused';
  if (!ui.dlgPause.open) ui.dlgPause.showModal();
}

function resumeGame() {
  if (mode !== 'paused') return;
  if (ui.dlgPause.open) ui.dlgPause.close();
  mode = 'playing';
  lastFrame = performance.now();
}

function toggleMute() {
  audio.unlock();
  settings = saveSettings({ ...settings, muted: !settings.muted });
  audio.setMuted(settings.muted);
  syncMuteButton();
  syncSettings();
}

ui.btnStart.addEventListener('click', () => { begin(); });
ui.btnHow.addEventListener('click', () => ui.dlgHow.showModal());
ui.btnSettings.addEventListener('click', () => { syncSettings(); ui.dlgSettings.showModal(); });
ui.btnPause.addEventListener('click', () => { if (mode === 'playing') pauseGame(); else if (mode === 'paused') resumeGame(); });
ui.btnMute.addEventListener('click', toggleMute);
$('btn-resume').addEventListener('click', resumeGame);
$('btn-menu-pause').addEventListener('click', () => {
  if (ui.dlgPause.open) ui.dlgPause.close();
  mode = 'menu';
  ui.panel.hidden = false;
  document.body.classList.remove('playing');
});

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const dlg = btn.closest('dialog');
    if (dlg && dlg.open) dlg.close();
  });
});

ui.setMute.addEventListener('change', () => {
  settings = saveSettings({ ...settings, muted: !ui.setMute.checked });
  audio.setMuted(settings.muted);
  syncMuteButton();
});
ui.setVol.addEventListener('input', () => {
  settings = saveSettings({ ...settings, volume: parseFloat(ui.setVol.value) });
  audio.setVolume(settings.volume);
});
ui.setSens.addEventListener('input', () => {
  settings = saveSettings({ ...settings, sensitivity: parseFloat(ui.setSens.value) });
  controls.sensitivity = settings.sensitivity;
});
ui.btnRecal.addEventListener('click', () => {
  const res = controls.recalibrate();
  ui.setNote.textContent = res.message;
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') toggleMute();
  else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (mode === 'playing') pauseGame();
    else if (mode === 'paused' && ui.dlgPause.open) resumeGame();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'playing') pauseGame();
});
window.addEventListener('resize', () => scene.resize());

window.__tifFunnel = {
  getState: () => ({
    mode,
    stage: STAGES[stageIndex].name,
    stageIndex,
    arrivals: state.arrivals,
    tiltDeg: tiltAngle(state.tilt) * 180 / Math.PI,
    tilt: { ...state.tilt },
    target: { ...state.target },
    ball: { x: state.ball.x, z: state.ball.z, r: state.ball.r, phase: state.ball.phase },
    source: controls.source,
    tiltEnabled: controls.tiltEnabled,
  }),
};

function frame(now) {
  requestAnimationFrame(frame);
  const rawDt = (now - lastFrame) / 1000;
  lastFrame = now;
  const dt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);
  totalTime += dt;

  if (hintTimer > 0) {
    hintTimer -= dt;
    if (hintTimer <= 0) ui.hint.classList.remove('show');
  }

  if (mode === 'playing') {
    const target = controls.update(dt);
    setTiltTarget(state, target.x, target.z);
    const events = stepWorld(state, dt);
    for (const ev of events) {
      if (ev.type === 'arrive') {
        audio.playArrival();
        arrivalsInStage += 1;
        if (arrivalsInStage >= 2) {
          arrivalsInStage = 0;
          stageIndex = (stageIndex + 1) % STAGES.length;
          saveStage(stageIndex);
          syncStageText();
        }
      }
    }
    audio.updateRolling(state.ball.speed, state.ball.phase === 'sinking');
  } else if (mode === 'menu') {
    // Respirație lentă a pâlniei în meniu, mult sub 20°
    const sway = 0.045;
    setTiltTarget(state, Math.sin(totalTime * 0.23) * sway, Math.cos(totalTime * 0.17) * sway);
    stepWorld(state, dt);
    audio.updateRolling(0, false);
  }

  scene.sync(state, dt, totalTime, stageIndex);
}

syncStageText();
syncMuteButton();
requestAnimationFrame(frame);
