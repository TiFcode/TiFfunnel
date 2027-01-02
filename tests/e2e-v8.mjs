import http from 'node:http';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const html = fs.readFileSync('/workspace/tiffunnel/index.html');
const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = 'http://127.0.0.1:' + server.address().port + '/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const errors = [];
const result = {};
const deg = (v) => v * 180 / Math.PI;

async function open(mobile, mode = 'ballroll') {
  const ctx = await browser.newContext(mobile
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' }
    : { viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await p.addInitScript((mode) => localStorage.setItem('tifFunnel_mode', mode), mode);
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  if (mobile) await p.tap('#btn-start'); else await p.click('#btn-start');
  await p.waitForTimeout(250);
  return { ctx, p };
}
const get = (p) => p.evaluate(() => window.__tifFunnel.getState());
const orient = (p, beta, gamma) => p.evaluate(([beta, gamma]) => window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta, gamma })), [beta, gamma]);

try {
  {
    const { ctx, p } = await open(false);
    assert.equal((await get(p)).gameMode, 'ballroll');
    await p.keyboard.down('ArrowRight');
    const early = await get(p);
    assert.ok(early.tiltDeg < 5);
    await p.waitForTimeout(3200);
    const right = await get(p);
    await p.keyboard.up('ArrowRight');
    result.desktopRight = right.tiltDeg;
    assert.ok(right.tiltDeg > 14 && right.tiltDeg <= 15.00001, 'desktop right ' + right.tiltDeg);

    await p.keyboard.down('KeyA');
    await p.keyboard.down('KeyS');
    await p.waitForTimeout(3200);
    const diag = await get(p);
    await p.keyboard.up('KeyA');
    await p.keyboard.up('KeyS');
    result.desktopDiagonal = diag.tiltDeg;
    assert.ok(diag.tiltDeg > 13 && diag.tiltDeg <= 15.00001);

    await p.mouse.move(960, 400);
    await p.waitForTimeout(3000);
    const mouse = await get(p);
    result.desktopMouse = mouse.tiltDeg;
    assert.ok(Math.abs(deg(mouse.tilt.x) - 7.5) < 0.8, 'mouse ' + deg(mouse.tilt.x));
    await ctx.close();
  }
  {
    const { ctx, p } = await open(true);
    await orient(p, 45, 0);
    await p.waitForTimeout(300);
    assert.equal((await get(p)).tiltEnabled, true);

    await p.evaluate(() => {
      window.__samples = [];
      const tick = () => { const s = window.__tifFunnel.getState(); window.__samples.push(s.tilt); window.__raf = requestAnimationFrame(tick); };
      tick();
    });
    for (let i = 0; i < 30; i++) { await orient(p, 45, 10); await p.waitForTimeout(100); }
    const small = await get(p);
    result.phone10 = deg(small.tilt.x);
    assert.ok(Math.abs(result.phone10 - 5) < 0.6, 'phone 10 -> ' + result.phone10);

    for (let i = 0; i < 32; i++) { await orient(p, 45, 35); await p.waitForTimeout(100); }
    const max = await get(p);
    result.phoneMax = max.tiltDeg;
    assert.ok(max.tiltDeg > 14 && max.tiltDeg <= 15.00001, 'phone max ' + max.tiltDeg);
    await p.screenshot({ path: '/workspace/tiffunnel-screens/v8-ballroll-15.png' });

    for (const [b, g] of [[45, -45], [90, 0], [0, 0], [90, 45]]) {
      await orient(p, b, g);
      await p.waitForTimeout(1500);
      const s = await get(p);
      assert.ok(s.tiltDeg <= 15.00001);
    }
    await orient(p, 90, 45);
    await p.waitForTimeout(2500);
    const diag = await get(p);
    result.phoneDiagonal = diag.tiltDeg;
    assert.ok(diag.tiltDeg > 13 && diag.tiltDeg <= 15.00001);
    const samples = await p.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__samples; });
    result.maxSampled = Math.max(...samples.map((s) => Math.hypot(deg(s.x), deg(s.z))));
    assert.ok(result.maxSampled <= 15.00001);

    await p.evaluate(() => window.__tifFunnel.switchMode('zbor'));
    await p.waitForTimeout(250);
    await p.tap('#btn-start');
    await p.waitForTimeout(200);
    await orient(p, 45, 0);
    await p.waitForTimeout(150);
    await orient(p, 45, 28);
    await p.waitForTimeout(1000);
    const z = await get(p);
    result.zbor = { mode: z.gameMode, tiltDeg: z.tiltDeg, inputDeg: deg(z.flightInput.x) };
    assert.equal(z.gameMode, 'zbor');
    assert.ok(z.tiltDeg < 0.001);
    assert.ok(result.zbor.inputDeg > 35, 'zbor input ' + result.zbor.inputDeg);

    await p.evaluate(() => window.__tifFunnel.switchMode('parallax'));
    await p.waitForTimeout(300);
    assert.equal((await get(p)).gameMode, 'parallax');
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ errors, ...result }, null, 2));
} catch (e) {
  console.error(e);
  console.error(JSON.stringify({ errors, ...result }));
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
}
