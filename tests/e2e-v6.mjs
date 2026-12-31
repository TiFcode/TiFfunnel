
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
  await page.waitForTimeout(300);
  await page.click('#btn-start');
  await page.waitForTimeout(250);
  const z0 = await page.evaluate(() => window.__tifFunnel.getState());
  await page.screenshot({ path: path.join(screensDir, 'v6-zbor-start.png') });
  await page.waitForTimeout(2800);
  await page.screenshot({ path: path.join(screensDir, 'v6-zbor-mid.png') });
  await page.screenshot({ path: path.join(screensDir, 'v6-marble.png') });

  await page.evaluate(() => window.__tifFunnel.switchMode('ballroll'));
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__tifFunnel.startCurrent());
  await page.mouse.move(1240, 760);
  await page.waitForTimeout(1800);
  const br = await page.evaluate(() => window.__tifFunnel.getState());
  await page.screenshot({ path: path.join(screensDir, 'v6-ballroll-40.png') });

  await page.evaluate(() => window.__tifFunnel.switchMode('parallax'));
  await page.waitForTimeout(500);
  await page.click('#p-btn-play');
  await page.waitForTimeout(700);
  await page.mouse.move(640, 430);
  await page.mouse.down();
  let cap = null;
  for (let i = 0; i < 90; i++) {
    await page.waitForTimeout(200);
    const st = await page.evaluate(() => window.__tifFunnel.getState());
    if (st.tunnelActive) { cap = st; break; }
  }
  await page.mouse.up();
  await page.waitForTimeout(1800);
  const pip = await page.evaluate(() => {
    const f = document.getElementById('p-pip');
    const st = window.__tifFunnel.getState();
    return { hidden: f ? f.hidden : null, opacity: f ? f.style.opacity : null, tunnel: st.tunnelActive, tunnelT: st.tunnelT };
  });
  await page.screenshot({ path: path.join(screensDir, 'v6-parallax-pip.png') });
  await page.waitForTimeout(3200);
  const pipAfter = await page.evaluate(() => {
    const f = document.getElementById('p-pip');
    const st = window.__tifFunnel.getState();
    return { hidden: f ? f.hidden : null, tunnel: st.tunnelActive, phase: st.playPhase };
  });

  const mob = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
  const mp = await mob.newPage();
  mp.on('console', (m) => { if (m.type() === 'error') errors.push('mobile: ' + m.text()); });
  mp.on('pageerror', (e) => errors.push('mobile pageerror: ' + e.message));
  await mp.goto(url, { waitUntil: 'domcontentloaded' });
  await mp.evaluate(() => localStorage.setItem('tifFunnel_mode', 'zbor'));
  await mp.reload({ waitUntil: 'domcontentloaded' });
  await mp.waitForTimeout(300);
  await mp.tap('#btn-start');
  await mp.waitForTimeout(250);
  await mp.screenshot({ path: path.join(screensDir, 'v6-phone.png') });
  await mp.evaluate(() => window.__tifFunnel.switchMode('ballroll'));
  await mp.waitForTimeout(300);
  await mp.evaluate(() => window.__tifFunnel.switchMode('parallax'));
  await mp.waitForTimeout(400);
  const phoneMode = await mp.evaluate(() => window.__tifFunnel.getState().gameMode);

  console.log(JSON.stringify({ errors, z0: { mode: z0.gameMode, phase: z0.ball && z0.ball.phase, scale: z0.ball && z0.ball.visualScale }, br: { mode: br.gameMode, tiltDeg: br.tiltDeg }, cap: cap && { tunnel: cap.tunnelActive }, pip, pipAfter, phoneMode }, null, 2));
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
