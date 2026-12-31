
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const html = fs.readFileSync('/workspace/tiffunnel/index.html');
const screensDir = '/workspace/tiffunnel-screens';
const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + server.address().port + '/';
const errors = [];
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push('desktop: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('desktop pageerror: ' + e.message));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => window.__tifFunnel.switchMode('parallax'));
  await page.waitForTimeout(700);
  const prompt = await page.evaluate(() => {
    const el = document.getElementById('p-touch-prompt');
    return { text: el && el.textContent.trim(), hidden: el ? el.hidden : null, mode: window.__tifFunnel.getState().gameMode, phase: window.__tifFunnel.getState().playPhase };
  });
  await page.screenshot({ path: path.join(screensDir, 'v5-prompt.png') });
  await page.click('#p-btn-play');
  await page.waitForTimeout(900);
  const play = await page.evaluate(() => window.__tifFunnel.getState());
  await page.screenshot({ path: path.join(screensDir, 'v5-gameplay.png') });
  await page.screenshot({ path: path.join(screensDir, 'v5-outside.png') });

  // capture: drive ball to center by focusing
  await page.mouse.move(640, 430);
  await page.mouse.down();
  let captured = null;
  for (let i = 0; i < 80; i++) {
    await page.waitForTimeout(200);
    const st = await page.evaluate(() => window.__tifFunnel.getState());
    if (st.tunnelActive) { captured = st; break; }
  }
  await page.mouse.up();
  await page.waitForTimeout(2300);
  const inside = await page.evaluate(() => window.__tifFunnel.getState());
  await page.screenshot({ path: path.join(screensDir, 'v5-tunnel.png') });
  await page.waitForTimeout(3200);
  const after = await page.evaluate(() => window.__tifFunnel.getState());

  await page.evaluate(() => window.__tifFunnel.switchMode('zbor'));
  await page.waitForTimeout(400);
  const zbor = await page.evaluate(() => window.__tifFunnel.getState().gameMode);
  await page.evaluate(() => window.__tifFunnel.switchMode('ballroll'));
  await page.waitForTimeout(400);
  const ballroll = await page.evaluate(() => window.__tifFunnel.getState().gameMode);
  await page.evaluate(() => window.__tifFunnel.switchMode('parallax'));
  await page.waitForTimeout(500);
  const back = await page.evaluate(() => window.__tifFunnel.getState());

  const mobCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  });
  const mob = await mobCtx.newPage();
  mob.on('console', (m) => { if (m.type() === 'error') errors.push('mobile: ' + m.text()); });
  mob.on('pageerror', (e) => errors.push('mobile pageerror: ' + e.message));
  await mob.goto(url, { waitUntil: 'domcontentloaded' });
  await mob.evaluate(() => { localStorage.setItem('tifFunnel_mode', 'parallax'); });
  await mob.reload({ waitUntil: 'domcontentloaded' });
  await mob.waitForTimeout(600);
  const phonePrompt = await mob.evaluate(() => {
    const el = document.getElementById('p-touch-prompt');
    return { text: el && el.textContent.trim(), hidden: el ? el.hidden : null, mode: window.__tifFunnel.getState().gameMode };
  });
  await mob.screenshot({ path: path.join(screensDir, 'v5-phone.png') });
  await mob.tap('#p-btn-play');
  await mob.waitForTimeout(800);
  const phonePlay = await mob.evaluate(() => window.__tifFunnel.getState());

  console.log(JSON.stringify({ errors, prompt, play: { phase: play.playPhase, mode: play.gameMode }, captured, inside, after: { phase: after.playPhase, status: after.status, tunnel: after.tunnelActive, level: after.levelId }, zbor, ballroll, back: { mode: back.gameMode, phase: back.playPhase }, phonePrompt, phonePlay: { phase: phonePlay.playPhase, mode: phonePlay.gameMode } }, null, 2));
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
