// Modul calm pentru Zbor (implicit) și BallRoll — ecran curat + buton discret de setări la click/tap
import { STAGES } from './levels.js';
import { createState, stepWorld, setTiltTarget, MAX_FRAME_DT, tiltAngle } from './physics.js';
import { loadSettings, saveSettings, loadStage, saveStage } from './storage.js';
import { HarmonyAudio } from './audio.js';
import { TiltControls } from './controls.js';
import { FunnelScene } from './scene.js';

export function mountCalmMode({ initialSubmode, canvas, onSelectMode }) {
  const $ = (id) => document.getElementById(id);
  const root = $('calm-ui');
  root.hidden = false;

  const ui = {
    panel: $('panel'),
    panelDesc: $('panel-desc'),
    stageName: $('stage-name'),
    stageLine: $('stage-line'),
    btnStart: $('btn-start'),
    btnHow: $('btn-how'),
    btnSettings: $('btn-settings'),
    btnGear: $('btn-gear'),
    dlgHow: $('dlg-how'),
    dlgSettings: $('dlg-settings'),
    dlgPause: $('dlg-pause'),
    setMute: $('set-mute'),
    setVol: $('set-vol'),
    setSens: $('set-sens'),
    setNote: $('set-note'),
    btnRecal: $('btn-recal'),
    btnPauseFromSet: $('btn-pause-from-set'),
    hint: $('hint'),
    modeRadios: document.querySelectorAll('#calm-mode-picker input[name="calm-mode"]'),
  };

  const ac = new AbortController();
  const sig = ac.signal;

  let settings = loadSettings();
  let stageIndex = loadStage() % STAGES.length;
  let submode = initialSubmode === 'ballroll' ? 'ballroll' : 'zbor';
  let state = createState(submode);
  let playPhase = 'menu'; // menu | playing | paused
  let totalTime = 0;
  let lastFrame = performance.now();
  let hintTimer = 0;
  let gearTimer = 0;
  let arrivalsInStage = 0;
  let rafId = 0;
  let destroyed = false;

  const audio = new HarmonyAudio(settings);
  const scene = new FunnelScene(canvas, settings.quality);
  const controls = new TiltControls(submode);
  controls.sensitivity = settings.sensitivity;

  function showHint(text, seconds = 4.2) {
    ui.hint.textContent = text;
    ui.hint.classList.add('show');
    hintTimer = seconds;
  }

  function revealGear(seconds = 4.5) {
    ui.btnGear.classList.add('visible');
    gearTimer = seconds;
  }

  function hideGear() {
    ui.btnGear.classList.remove('visible');
    gearTimer = 0;
  }

  function syncModeUI() {
    ui.modeRadios.forEach((r) => { r.checked = r.value === submode; });
    ui.panelDesc.textContent = submode === 'zbor'
      ? 'Bila pornește dinspre tine spre pâlnia care se leagănă blând. Înclină ușor și las-o să alunece în lumină.'
      : 'O pâlnie care se leagănă blând. Înclin-o ușor și lasă bila să alunece în lumină.';
  }

  function syncStageText() {
    const s = STAGES[stageIndex];
    ui.stageName.textContent = s.name;
    ui.stageLine.textContent = s.line;
  }

  function syncSettings() {
    ui.setMute.checked = !settings.muted;
    ui.setVol.value = String(settings.volume);
    ui.setSens.value = String(settings.sensitivity);
    ui.modeRadios.forEach((r) => { r.checked = r.value === submode; });
  }

  async function begin() {
    audio.unlock();
    const touchLike = matchMedia('(pointer: coarse)').matches;
    if (touchLike) {
      const res = await controls.enableDeviceTilt();
      if (res.ok) controls.recalibrate();
      else showHint('Senzorul de înclinare nu este disponibil. Pe calculator poți folosi mouse-ul.', 5);
    }
    state = createState(submode);
    playPhase = 'playing';
    ui.panel.hidden = true;
    document.body.classList.add('playing');
    hideGear();
    syncStageText();
    showHint(
      submode === 'zbor'
        ? 'Bila vine dinspre tine. Înclină ușor și atinge ecranul oricând pentru setări.'
        : 'Înclină telefonul ușor. Atinge ecranul oricând pentru butonul de setări.',
      5.0
    );
  }

  function pauseGame() {
    if (playPhase !== 'playing') return;
    playPhase = 'paused';
    if (!ui.dlgPause.open) ui.dlgPause.showModal();
  }

  function resumeGame() {
    if (playPhase !== 'paused') return;
    if (ui.dlgPause.open) ui.dlgPause.close();
    playPhase = 'playing';
    lastFrame = performance.now();
  }

  function openSettings() {
    syncSettings();
    ui.setNote.textContent = '';
    if (!ui.dlgSettings.open) ui.dlgSettings.showModal();
  }

  function toggleMute() {
    audio.unlock();
    settings = saveSettings({ ...settings, muted: !settings.muted });
    audio.setMuted(settings.muted);
    syncSettings();
  }

  // Click / tap pe ecran în timpul jocului dezvăluie discret butonul de setări fără să afecteze controlul
  canvas.addEventListener('pointerdown', () => {
    if (playPhase === 'playing') {
      revealGear(4.5);
    }
  }, { signal: sig });

  ui.btnGear.addEventListener('click', (e) => {
    e.stopPropagation();
    openSettings();
  }, { signal: sig });

  ui.btnStart.addEventListener('click', () => { begin(); }, { signal: sig });
  ui.btnHow.addEventListener('click', () => ui.dlgHow.showModal(), { signal: sig });
  ui.btnSettings.addEventListener('click', openSettings, { signal: sig });

  ui.btnPauseFromSet.addEventListener('click', () => {
    if (ui.dlgSettings.open) ui.dlgSettings.close();
    if (playPhase === 'playing') pauseGame();
    else {
      playPhase = 'menu';
      ui.panel.hidden = false;
      document.body.classList.remove('playing');
    }
  }, { signal: sig });

  $('btn-resume').addEventListener('click', resumeGame, { signal: sig });
  $('btn-menu-pause').addEventListener('click', () => {
    if (ui.dlgPause.open) ui.dlgPause.close();
    playPhase = 'menu';
    ui.panel.hidden = false;
    document.body.classList.remove('playing');
    hideGear();
  }, { signal: sig });

  root.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dlg = btn.closest('dialog');
      if (dlg && dlg.open) dlg.close();
    }, { signal: sig });
  });

  ui.setMute.addEventListener('change', () => {
    settings = saveSettings({ ...settings, muted: !ui.setMute.checked });
    audio.setMuted(settings.muted);
  }, { signal: sig });

  ui.setVol.addEventListener('input', () => {
    settings = saveSettings({ ...settings, volume: parseFloat(ui.setVol.value) });
    audio.setVolume(settings.volume);
  }, { signal: sig });

  ui.setSens.addEventListener('input', () => {
    settings = saveSettings({ ...settings, sensitivity: parseFloat(ui.setSens.value) });
    controls.sensitivity = settings.sensitivity;
  }, { signal: sig });

  ui.btnRecal.addEventListener('click', () => {
    const res = controls.recalibrate();
    ui.setNote.textContent = res.message;
  }, { signal: sig });

  ui.modeRadios.forEach((radio) => {
    radio.addEventListener('change', () => {
      if (!radio.checked) return;
      const chosen = radio.value;
      if (ui.dlgSettings.open) ui.dlgSettings.close();
      onSelectMode(chosen);
    }, { signal: sig });
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM') toggleMute();
    else if (e.code === 'KeyP' || e.code === 'Escape') {
      if (playPhase === 'playing') pauseGame();
      else if (playPhase === 'paused' && ui.dlgPause.open) resumeGame();
    }
  }, { signal: sig });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playPhase === 'playing') pauseGame();
  }, { signal: sig });

  window.addEventListener('resize', () => scene.resize(), { signal: sig });

  function getDebugState() {
    return {
      gameMode: submode,
      playPhase,
      stage: STAGES[stageIndex].name,
      stageIndex,
      arrivals: state.arrivals,
      gearVisible: ui.btnGear.classList.contains('visible'),
      tiltDeg: tiltAngle(state.tilt) * 180 / Math.PI,
      tilt: { ...state.tilt },
      target: { ...state.target },
      ball: {
        x: state.ball.x,
        y: state.ball.y,
        z: state.ball.z,
        r: state.ball.r,
        phase: state.ball.phase,
        flightT: state.ball.flightT,
        wx: state.ball.wx,
        wy: state.ball.wy,
        wz: state.ball.wz,
        visualScale: state.ball.visualScale,
        attract: state.ball.attract,
      },
      flightInput: state.flightInput ? { ...state.flightInput } : null,
      source: controls.source,
      tiltEnabled: controls.tiltEnabled,
    };
  }

  function frame(now) {
    if (destroyed) return;
    rafId = requestAnimationFrame(frame);
    const rawDt = (now - lastFrame) / 1000;
    lastFrame = now;
    const dt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);
    totalTime += dt;

    if (hintTimer > 0) {
      hintTimer -= dt;
      if (hintTimer <= 0) ui.hint.classList.remove('show');
    }

    if (gearTimer > 0) {
      gearTimer -= dt;
      if (gearTimer <= 0 && !ui.dlgSettings.open) hideGear();
    }

    if (playPhase === 'playing') {
      const target = controls.update(dt);
      setTiltTarget(state, target.x, target.z);
      const events = stepWorld(state, dt);
      for (const ev of events) {
        if (ev.type === 'land') {
          audio.playLand();
        } else if (ev.type === 'arrive') {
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
      audio.updateRolling(state.ball.speed, state.ball.phase === 'sinking' || state.ball.phase === 'waiting');
      if (submode === 'zbor' && audio.updateFlight) {
        const ft = state.ball.phase === 'flying' ? Math.min(1, state.ball.flightT / 18) : (state.ball.phase === 'sinking' ? 1 : 0);
        audio.updateFlight(state.ball.phase === 'flying', ft);
      }
    } else if (playPhase === 'menu') {
      const sway = submode === 'zbor' ? 0 : 0.045;
      setTiltTarget(state, Math.sin(totalTime * 0.23) * sway, Math.cos(totalTime * 0.17) * sway);
      stepWorld(state, dt);
      audio.updateRolling(0, false);
    }

    scene.sync(state, dt, totalTime, stageIndex);
  }

  ui.panel.hidden = false;
  document.body.classList.remove('playing');
  hideGear();
  syncModeUI();
  syncStageText();
  rafId = requestAnimationFrame(frame);

  return {
    getDebugState,
    begin,
    openSettings,
    revealGear,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      ac.abort();
      controls.destroy();
      audio.destroy();
      scene.dispose();
      [ui.dlgHow, ui.dlgSettings, ui.dlgPause].forEach((d) => { if (d && d.open) d.close(); });
      document.body.classList.remove('playing');
      root.hidden = true;
    },
  };
}
