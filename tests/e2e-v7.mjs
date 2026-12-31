
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
const html = fs.readFileSync('/workspace/tiffunnel/index.html');
const dir = '/workspace/tiffunnel-screens';
const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + server.address().port + '/';
const errors = [];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist','--enable-unsafe-swiftshader'] });
const watch = (page, tag) => {
  page.on('console', (m) => { if (m.type() === 'error') errors.push(tag + ': ' + m.text()); });
  page.on('pageerror', (e) => errors.push(tag + ' pageerror: ' + e.message));
};
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  watch(page, 'desktop');
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.click('#btn-start');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(dir, 'v7-marble-big.png') });
  await page.waitForTimeout(7000);
  const zbor = await page.evaluate(() => window.__tifFunnel.getState());
  await page.screenshot({ path: path.join(dir, 'v7-zbor-slow.png') });
  await page.screenshot({ path: path.join(dir, 'v7-marble-small.png') });

  await page.evaluate(() => window.__tifFunnel.switchMode('parallax'));
  await page.waitForTimeout(500);
  await page.click('#p-btn-play');
  await page.waitForTimeout(400);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(1400);
  const tilted = await page.evaluate(() => window.__tifFunnel.getState());
  await page.screenshot({ path: path.join(dir, 'v7-parallax-desktop.png') });
  await page.keyboard.up('ArrowRight');

  await page.keyboard.up('ArrowRight');
  await page.mouse.move(640, 400);
  await page.mouse.down();
  let cap = null;
  for (let i = 0; i < 120; i++) {
    await page.waitForTimeout(200);
    const st = await page.evaluate(() => window.__tifFunnel.getState());
    if (st.tunnelActive) { cap = st; break; }
  }
  const t1 = await page.evaluate(() => window.__tifFunnel.getState());
  await page.waitForTimeout(900);
  const t2 = await page.evaluate(() => window.__tifFunnel.getState());
  const pip = await page.evaluate(() => { const f = document.getElementById('p-pip'); return { hidden: f.hidden, opacity: f.style.opacity }; });
  await page.screenshot({ path: path.join(dir, 'v7-parallax-pip.png') });

  async function phone(w, h, name) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' });
    const p = await ctx.newPage();
    watch(p, name);
    await p.goto(url, { waitUntil: 'domcontentloaded' });
    await p.evaluate(() => localStorage.setItem('tifFunnel_mode', 'parallax'));
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForTimeout(400);
    await p.tap('#p-btn-play');
    await p.waitForTimeout(300);
    for (let i = 0; i < 12; i++) {
      await p.evaluate((i) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 48 + i * 3.2, gamma: i * 3.4 })), i);
      await p.waitForTimeout(50);
    }
    await p.waitForTimeout(900);
    const st = await p.evaluate(() => window.__tifFunnel.getState());
    await p.screenshot({ path: path.join(dir, name + '.png') });
    await ctx.close();
    return { tiltDeg: st.tiltDeg, mode: st.gameMode, phase: st.playPhase };
  }
  const portrait = await phone(390, 844, 'v7-parallax-portrait');
  const landscape = await phone(844, 390, 'v7-parallax-landscape');

  await page.evaluate(() => window.__tifFunnel.switchMode('zbor'));
  await page.waitForTimeout(250);
  await page.evaluate(() => window.__tifFunnel.switchMode('ballroll'));
  await page.waitForTimeout(250);
  await page.evaluate(() => window.__tifFunnel.switchMode('parallax'));
  await page.waitForTimeout(300);
  const back = await page.evaluate(() => window.__tifFunnel.getState().gameMode);

  console.log(JSON.stringify({ errors, zbor: { mode: zbor.gameMode, flightT: zbor.ball && zbor.ball.flightT, phase: zbor.ball && zbor.ball.phase }, tilted: { tiltDeg: tilted.tiltDeg, phase: tilted.playPhase }, cap: cap && { tunnel: cap.tunnelActive, timeLeft: cap.timeLeft, status: cap.status }, t1: { timeLeft: t1.timeLeft, tunnel: t1.tunnelActive, balls: t1.balls }, t2: { timeLeft: t2.timeLeft, tunnel: t2.tunnelActive, balls: t2.balls, phase: t2.playPhase }, pip, portrait, landscape, back }, null, 2));
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
