// Modul Parallax: rulează exact prima versiune publicată (v1: 12 niveluri, obstacole, scor, sunete v1)
import { LEVELS, R_MAX } from './levels.js';
import { createLevelState, stepPhysics, MAX_FRAME_DT } from './physics.js';
import { loadProgress, saveLevelResult, resetProgress, loadSettings, saveSettings } from './storage.js';
import { HypnoticAudio } from './audio.js';
import { MindControls } from './controls.js';
import { FunnelScene } from './scene.js';

export function mountParallaxMode({ canvas, onSelectMode }) {
  const $ = (id) => document.getElementById(id);
  const root = $('parallax-ui');
  root.hidden = false;
  document.body.classList.add('parallax-active');

  const ui = {
    hudLevel: $('p-hud-level'),
    hudScore: $('p-hud-score'),
    hudCombo: $('p-hud-combo'),
    hudTime: $('p-hud-time'),
    hudBalls: $('p-hud-balls'),
    toast: $('p-toast'),
    panel: $('p-panel'),
    btnPlay: $('p-btn-play'),
    btnLevels: $('p-btn-levels'),
    btnHow: $('p-btn-how'),
    btnSettings: $('p-btn-settings'),
    btnPause: $('p-btn-pause'),
    btnMute: $('p-btn-mute'),
    btnOpenSettings: $('p-btn-open-settings'),
    menuBest: $('p-menu-best'),
    dlgLevels: $('p-dlg-levels'),
    levelsGrid: $('p-levels-grid'),
    dlgHow: $('p-dlg-how'),
    dlgSettings: $('p-dlg-settings'),
    dlgPause: $('p-dlg-pause'),
    dlgResult: $('p-dlg-result'),
    resTitle: $('p-res-title'),
    resSubtitle: $('p-res-subtitle'),
    resStats: $('p-res-stats'),
    btnNext: $('p-btn-next'),
    btnRetry: $('p-btn-retry'),
    btnMenuFromRes: $('p-btn-menu-res'),
    setMute: $('p-set-mute'),
    setSens: $('p-set-sens'),
    setSensVal: $('p-set-sens-val'),
    setQuality: $('p-set-quality'),
    setTilt: $('p-set-tilt'),
    setCam: $('p-set-cam'),
    setNote: $('p-set-note'),
    btnResetProg: $('p-btn-reset-prog'),
    modeRadios: document.querySelectorAll('#parallax-mode-picker input[name="parallax-mode"]'),
  };

  const ac = new AbortController();
  const sig = ac.signal;

  let settings = loadSettings();
  let progress = loadProgress();
  let currentLevelIndex = Math.min(progress.unlockedLevel - 1, LEVELS.length - 1);
  let state = createLevelState(LEVELS[currentLevelIndex]);
  let mode = 'menu'; // menu | playing | paused | result
  let toastTimer = 0;
  let winTimeoutId = null;
  let tunnelActive = false;
  let tunnelT = 0;
  let pendingWin = null;
  const TUNNEL_DUR = 4.2;
  let totalTime = 0;
  let lastFrame = performance.now();
  let rafId = 0;
  let destroyed = false;

  const audio = new HypnoticAudio(settings.muted);
  const scene = new FunnelScene(canvas, settings.quality);
  const controls = new MindControls(canvas, scene.camera, (msg) => showToast(msg, 2.6));
  scene.loadLevel(state);

  const touchPrompt = $('p-touch-prompt');
  function hideTouchPrompt() {
    if (!touchPrompt) return;
    touchPrompt.classList.add('fade');
    touchPrompt.hidden = true;
  }
  function showTouchPrompt() {
    if (!touchPrompt) return;
    touchPrompt.hidden = false;
    touchPrompt.classList.remove('fade');
  }
  if (touchPrompt) {
    touchPrompt.addEventListener('click', () => startLevel(currentLevelIndex), { signal: sig });
  }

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
    ui.modeRadios.forEach((r) => { r.checked = r.value === 'parallax'; });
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
    tunnelActive = false;
    tunnelT = 0;
    pendingWin = null;
    scene.endTunnel();
    hideTouchPrompt();
    if (ui.dlgPause.open) ui.dlgPause.close();
    if (ui.dlgResult.open) ui.dlgResult.close();
    syncHud();
    showToast(`Nivelul ${state.level.id}: ${state.level.name} — ${state.level.subtitle}`, 3.2);
  }

  function openMenu() {
    if (winTimeoutId) { clearTimeout(winTimeoutId); winTimeoutId = null; }
    mode = 'menu';
    tunnelActive = false;
    pendingWin = null;
    scene.endTunnel();
    showTouchPrompt();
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

  ui.btnPlay.addEventListener('click', () => {
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (coarse && !controls.tiltEnabled) controls.setTiltEnabled(true);
    startLevel(currentLevelIndex);
  }, { signal: sig });
  ui.btnLevels.addEventListener('click', () => { renderLevelsGrid(); ui.dlgLevels.showModal(); }, { signal: sig });
  ui.btnHow.addEventListener('click', () => ui.dlgHow.showModal(), { signal: sig });
  ui.btnSettings.addEventListener('click', () => { syncSettingsDialog(); ui.dlgSettings.showModal(); }, { signal: sig });
  ui.btnOpenSettings.addEventListener('click', () => {
    if (mode === 'playing') mode = 'paused';
    syncSettingsDialog();
    ui.dlgSettings.showModal();
  }, { signal: sig });
  ui.dlgSettings.addEventListener('close', () => {
    if (mode === 'paused' && !ui.dlgPause.open && ui.panel.hidden) {
      mode = 'playing';
      lastFrame = performance.now();
    }
  }, { signal: sig });
  ui.btnPause.addEventListener('click', () => {
    if (mode === 'playing') pauseGame();
    else if (mode === 'paused') resumeGame();
  }, { signal: sig });
  ui.btnMute.addEventListener('click', toggleMute, { signal: sig });

  $('p-btn-resume').addEventListener('click', resumeGame, { signal: sig });
  $('p-btn-restart-pause').addEventListener('click', () => startLevel(currentLevelIndex), { signal: sig });
  $('p-btn-menu-pause').addEventListener('click', openMenu, { signal: sig });

  ui.btnNext.addEventListener('click', () => startLevel(currentLevelIndex + 1), { signal: sig });
  ui.btnRetry.addEventListener('click', () => startLevel(currentLevelIndex), { signal: sig });
  ui.btnMenuFromRes.addEventListener('click', openMenu, { signal: sig });

  root.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const dlg = btn.closest('dialog');
      if (dlg && dlg.open) dlg.close();
    }, { signal: sig });
  });

  ui.setMute.addEventListener('change', () => {
    audio.unlock();
    settings = saveSettings({ ...settings, muted: !ui.setMute.checked });
    audio.setMuted(settings.muted);
    syncMenuUI();
  }, { signal: sig });

  ui.setSens.addEventListener('input', () => {
    const val = parseFloat(ui.setSens.value);
    ui.setSensVal.textContent = `${Math.round(val * 100)}%`;
    settings = saveSettings({ ...settings, sensitivity: val });
  }, { signal: sig });

  ui.setQuality.addEventListener('change', () => {
    settings = saveSettings({ ...settings, quality: ui.setQuality.value });
    scene.setQuality(settings.quality);
  }, { signal: sig });

  ui.setTilt.addEventListener('change', async () => {
    const res = await controls.setTiltEnabled(ui.setTilt.checked);
    ui.setNote.textContent = res.message;
    if (!res.ok) ui.setTilt.checked = false;
    settings = saveSettings({ ...settings, tiltEnabled: ui.setTilt.checked });
  }, { signal: sig });

  ui.setCam.addEventListener('change', async () => {
    const res = await controls.setCameraEnabled(ui.setCam.checked);
    ui.setNote.textContent = res.message;
    if (!res.ok) ui.setCam.checked = false;
    settings = saveSettings({ ...settings, cameraEnabled: ui.setCam.checked });
  }, { signal: sig });

  ui.btnResetProg.addEventListener('click', () => {
    progress = resetProgress();
    currentLevelIndex = 0;
    syncMenuUI();
    ui.setNote.textContent = 'Progresul salvat a fost resetat.';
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
      if (mode === 'playing') pauseGame();
      else if (mode === 'paused' && ui.dlgPause.open) resumeGame();
    } else if (e.code === 'KeyR' && (mode === 'playing' || mode === 'result')) {
      startLevel(currentLevelIndex);
    }
  }, { signal: sig });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'playing') pauseGame();
  }, { signal: sig });

  window.addEventListener('resize', () => scene.resize(), { signal: sig });

  function frame(now) {
    if (destroyed) return;
    rafId = requestAnimationFrame(frame);
    const rawDt = (now - lastFrame) / 1000;
    lastFrame = now;
    const dt = Math.min(Math.max(rawDt, 0), MAX_FRAME_DT);
    totalTime += dt;

    if (toastTimer > 0) {
      toastTimer -= dt;
      if (toastTimer <= 0) ui.toast.classList.remove('show');
    }

    if (mode === 'playing' && tunnelActive) {
      tunnelT += dt;
      scene.tunnelT = tunnelT;
      if (tunnelT >= TUNNEL_DUR) {
        tunnelActive = false;
        scene.endTunnel();
        if (pendingWin) {
          const won = pendingWin;
          pendingWin = null;
          showResult(true, won);
        }
      }
    }
    if (mode === 'playing') {
      controls.update(dt);
      if (state && state.tilt) controls.setFunnelTilt(state.tilt.x, state.tilt.z);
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
          if (!tunnelActive) {
            tunnelActive = true;
            tunnelT = 0;
            scene.startTunnel();
          }
          if (ev.remaining > 0) {
            showToast(`Bilă capturată! +${ev.points} pct · Mai rămân ${ev.remaining}`, 1.8);
          }
        } else if (ev.type === 'levelWon') {
          audio.playWin();
          scene.spawnBurst(0, -3.2, 0, 0xff99f5, 48);
          pendingWin = ev;
        } else if (ev.type === 'levelLost') {
          audio.playLose();
          showResult(false, ev);
        }
      }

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

  ui.panel.hidden = false;
  syncMenuUI();
  syncHud();
  rafId = requestAnimationFrame(frame);

  return {
    getDebugState: () => ({
      gameMode: 'parallax',
      playPhase: mode,
      levelId: state.level.id,
      score: state.score,
      combo: state.combo,
      timeLeft: state.timeLeft,
      capturedCount: state.capturedCount,
      status: state.status,
      tunnelActive,
      tunnelT,
      tilt: { ...state.tilt },
      tiltDeg: Math.hypot(state.tilt.x, state.tilt.z) * 180 / Math.PI,
      balls: state.balls.map((b) => ({ x: b.x, z: b.z, r: b.r, state: b.state })),
    }),
    startLevel,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      if (winTimeoutId) { clearTimeout(winTimeoutId); winTimeoutId = null; }
      ac.abort();
      controls.setTiltEnabled(false);
      controls.setCameraEnabled(false);
      if (audio.ctx) audio.ctx.close().catch(() => {});
      scene.renderer.dispose();
      [ui.dlgLevels, ui.dlgHow, ui.dlgSettings, ui.dlgPause, ui.dlgResult].forEach((d) => { if (d && d.open) d.close(); });
      document.body.classList.remove('parallax-active');
      root.hidden = true;
    },
  };
}
