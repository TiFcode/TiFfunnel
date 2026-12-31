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
  await page.waitForTimeout(400);
  await page.click('#btn-start');
  await page.mouse.move(900, 520, { steps: 4 });
  await page.waitForTimeout(180);
  const launch = await page.evaluate(() => window.__tifFunnel.getState());
  await page.screenshot({ path: path.join(screensDir, 'v4-launch.png') });
  await page.waitForTimeout(2600);
  const mid = await page.evaluate(() => window.__tifFunnel.getState());
  await page.screenshot({ path: path.join(screensDir, 'v4-midflight.png') });
  await page.waitForTimeout(1450);
  const near = await page.evaluate(() => window.__tifFunnel.getState());
  await page.screenshot({ path: path.join(screensDir, 'v4-attract.png') });

  // switch modes
  await page.evaluate(() => window.__tifFunnel.switchMode('ballroll'));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__tifFunnel.startCurrent());
  await page.waitForTimeout(700);
  const br = await page.evaluate(() => window.__tifFunnel.getState());
  await page.screenshot({ path: path.join(screensDir, 'v4-ballroll.png') });
  await page.evaluate(() => window.__tifFunnel.switchMode('parallax'));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__tifFunnel.startCurrent());
  await page.waitForTimeout(700);
  const px = await page.evaluate(() => window.__tifFunnel.getState());
  await page.evaluate(() => window.__tifFunnel.switchMode('zbor'));
  await page.waitForTimeout(400);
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
  await mob.addInitScript(() => { window.DeviceOrientationEvent.requestPermission = async () => 'granted'; });
  await mob.goto(url, { waitUntil: 'domcontentloaded' });
  await mob.evaluate(() => { localStorage.setItem('tifFunnel_mode', 'zbor'); });
  await mob.reload({ waitUntil: 'domcontentloaded' });
  await mob.waitForTimeout(300);
  await mob.tap('#btn-start');
  await mob.evaluate(() => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 50, gamma: 0 })));
  await mob.waitForTimeout(200);
  for (let i = 1; i <= 8; i++) {
    await mob.evaluate((i) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 50 + i, gamma: i * 1.6 })), i);
    await mob.waitForTimeout(60);
  }
  await mob.waitForTimeout(80);
  const phone = await mob.evaluate(() => window.__tifFunnel.getState());
  await mob.screenshot({ path: path.join(screensDir, 'v4-phone.png') });

  const slim = (s) => ({ mode: s.gameMode, phase: s.ball && s.ball.phase, flightT: s.ball && s.ball.flightT, scale: s.ball && s.ball.visualScale, tiltDeg: s.tiltDeg, z: s.ball && (s.ball.wz ?? s.ball.z), input: s.flightInput });
  console.log(JSON.stringify({ errors, launch: slim(launch), mid: slim(mid), near: slim(near), ballroll: br.gameMode, parallax: px.gameMode, back: back.gameMode, phone: slim(phone) }, null, 2));
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
