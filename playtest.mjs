// Harbour Run playtest (dev only, not part of the entry): drives the real
// game with real keys — takeoff, climb, bank, ring, landing — and prints
// what the flight model actually did.
import { chromium } from '/home/hatch/workspace/makefun/token-radar/shot/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const state = (page) => page.evaluate(() => {
  const g = window.__harbour;
  if (!g) return { error: 'no __harbour' };
  const p = g.plane;
  return {
    state: g.state,
    x: Math.round(p.x), z: Math.round(p.z),
    alt: Math.round(p.alt), speed: Math.round(p.speed),
    heading: Math.round(p.heading), pitch: Math.round(p.pitch),
    bank: Math.round(p.bank), throttle: +p.throttle.toFixed(2),
    fuel: Math.round(p.fuel), damage: Math.round(p.damage),
    airborne: p.airborne, rings: g.mission.ringsPassed,
    score: g.mission.score, total: g.totalScore,
    msg: g.mission.message,
    landing: g.mission.bestLanding,
  };
});

async function main() {
  const server = spawn('node', ['serve.ts'], { cwd: '/home/hatch/workspace/makefun/flight-game-01', stdio: 'ignore', detached: true });
  server.unref();
  await sleep(1200);
  const browser = await chromium.launch({
    headless: true,
    executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    args: ['--no-sandbox', '--disable-gpu'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => console.log('PAGE ERROR:', String(e).slice(0, 200)));
    await page.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => window.__shotReady, null, { timeout: 15000 });
    console.log('start:', JSON.stringify(await state(page)));
    await page.keyboard.press('Enter');
    await sleep(300);
    await page.keyboard.press('Enter');
    await sleep(300);
    console.log('after Enter x2:', JSON.stringify(await state(page)));
    await page.keyboard.down('w');
    await sleep(5000);
    console.log('throttle 5s:', JSON.stringify(await state(page)));
    await page.keyboard.down('ArrowDown');
    await sleep(1500);
    await page.keyboard.up('ArrowDown');
    await sleep(2000);
    console.log('climb:', JSON.stringify(await state(page)));
    await page.keyboard.down('ArrowLeft');
    await sleep(800);
    console.log('bank left:', JSON.stringify(await state(page)));
    await page.keyboard.up('ArrowLeft');
    await page.keyboard.up('w');
    // Ring: put the plane on ring one and let the game score it.
    await page.evaluate(() => {
      const g = window.__harbour;
      const r = g.mission.rings[0];
      g.plane.x = r.x; g.plane.z = r.z; g.plane.alt = r.alt;
    });
    await sleep(600);
    console.log('ring 1:', JSON.stringify(await state(page)));
    // Landing: final approach to Runway 27, gentle descent.
    await page.goto('http://localhost:8080/?shot=landing&seed=1', { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => window.__shotReady, null, { timeout: 15000 });
    await page.evaluate(() => {
      const g = window.__harbour;
      g.plane.x = 3950; g.plane.z = -850; g.plane.alt = 150;
      g.plane.heading = 270; g.plane.speed = 80; g.plane.throttle = 0.25;
    });
    await page.keyboard.down('ArrowUp');
    await sleep(700);
    await page.keyboard.up('ArrowUp');
    await sleep(9000);
    console.log('landing:', JSON.stringify(await state(page)));
  } finally {
    await browser.close();
    try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone */ }
  }
}
main().catch((e) => { console.error('PLAYTEST CRASH', e); process.exit(1); });
