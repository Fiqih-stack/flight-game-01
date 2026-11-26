// verify-controls.mjs — checklist A, bagian kontrol (dev only, bukan entri).
// Membuktikan pause, mute, mouse-drag, stall + recovery, crash -> R,
// dan fuel habis benar-benar bekerja saat dimainkan. Input SELALU asli
// (keyboard/mouse Playwright); state dibaca lewat window.__harbour
// (mata pemain — HUD menampilkan angka yang sama). Exit 0 = semua lolos.
//   node verify-controls.mjs
import { chromium } from '/home/hatch/workspace/makefun/token-radar/shot/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DEADLINE_MS = 15 * 60 * 1000; // v7: shadows slow the render; v6 took 371 s.

const snap = (page) => page.evaluate(() => {
  const g = window.__harbour;
  if (!g) return null;
  const p = g.plane;
  return {
    state: g.state, stalled: g.stalled, total: g.totalScore,
    alt: p.alt, speed: p.speed, heading: p.heading, pitch: p.pitch,
    bank: p.bank, throttle: p.throttle, fuel: p.fuel, damage: p.damage,
    airborne: p.airborne, x: p.x, z: p.z, vs: p.verticalSpeed,
    sortie: g.mission.index, sortieScore: g.mission.score,
    muted: g.audio ? g.audio.isMuted() : null,
    levels: g.audio && g.audio.levels ? g.audio.levels() : null,
  };
});

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  const server = spawn('node', ['serve.ts', '--port', '8082'], { cwd: '/home/hatch/workspace/makefun/flight-game-01-v9', stdio: 'ignore', detached: true });
  server.unref();
  await sleep(1200);
  const browser = await chromium.launch({
    headless: true,
    executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const started = Date.now();
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
    page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
    await page.goto('http://localhost:8082/', { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => window.__harbour, null, { timeout: 15000 });
    console.log('game loaded, title screen');

    const held = new Set();
    const hold = async (k) => { if (!held.has(k)) { await page.keyboard.down(k); held.add(k); } };
    const release = async (k) => { if (held.has(k)) { await page.keyboard.up(k); held.delete(k); } };
    const releaseAll = async () => { for (const k of [...held]) await release(k); };
    const waitState = async (want, timeoutMs = 10000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const s = await snap(page);
        if (s && s.state === want) return s;
        await sleep(120);
      }
      return await snap(page);
    };

    // --- start + takeoff: click starts the game, like Enter ---
    await page.mouse.click(640, 360);
    let s = await waitState('flying', 5000);
    check('click starts the game', s.state === 'flying', `state=${s.state}`);
    await hold('w');
    s = null;
    for (let i = 0; i < 120; i++) {
      s = await snap(page);
      if (s.airborne && s.speed > 90) break;
      await sleep(200);
    }
    check('takeoff', s.airborne && s.speed > 90, `spd=${Math.round(s.speed)}kt alt=${Math.round(s.alt)}ft`);

    // --- climb to ~800 ft for the stall test ---
    await hold('ArrowDown');
    for (let i = 0; i < 100; i++) {
      s = await snap(page);
      if (s.alt > 800) break;
      await sleep(200);
    }
    await release('ArrowDown');
    console.log(`climbed to ${Math.round(s.alt)}ft spd=${Math.round(s.speed)}kt`);
    // Let go of everything: W stays down otherwise, and W adds exactly
    // as much throttle as the fuel cut bleeds — the stall test (and the
    // dead-stick test) would never see the throttle fall.
    await releaseAll();

    // --- 1. PAUSE: P freezes the game ---
    await page.keyboard.press('p');
    s = await waitState('paused', 3000);
    const frozen = s && s.state === 'paused';
    const a1 = await snap(page);
    await sleep(1500);
    const a2 = await snap(page);
    const still = Math.abs(a2.alt - a1.alt) < 1 && Math.abs(a2.fuel - a1.fuel) < 0.01 && Math.abs(a2.heading - a1.heading) < 0.01;
    check('pause freezes (P)', frozen && still, `state=${a1.state} alt ${Math.round(a1.alt)}->${Math.round(a2.alt)}ft fuel ${a1.fuel.toFixed(2)}->${a2.fuel.toFixed(2)}`);
    await page.keyboard.press('p');
    s = await waitState('flying', 3000);
    check('pause resumes (P)', s.state === 'flying', `state=${s.state}`);

    // --- 2. MUTE: M toggles sound AND silences the engine + wind ---
    await page.keyboard.press('m');
    await sleep(500);
    const m1 = await snap(page);
    const silent = m1.levels && m1.levels.engine < 0.005 && m1.levels.wind < 0.005;
    await page.keyboard.press('m');
    await sleep(500);
    const m2 = await snap(page);
    const back = m2.levels && m2.levels.engine > 0.02;
    check('mute toggles (M)', m1.muted === true && m2.muted === false, `muted ${m1.muted} -> ${m2.muted}`);
    check('mute silences engine + wind', silent && back,
      silent ? `engine ${m1.levels.engine.toFixed(3)} -> ${m2.levels.engine.toFixed(3)}` : `still audible: engine=${m1.levels.engine.toFixed(3)} wind=${m1.levels.wind.toFixed(3)}`);

    // --- 3. MOUSE DRAG: drag right banks the plane right ---
    const h0 = (await snap(page)).heading;
    await page.mouse.move(640, 360);
    await page.mouse.down();
    await page.mouse.move(840, 360, { steps: 10 });
    await sleep(2000);
    const dm = await snap(page);
    const dragTurned = dm.bank > 5 && ((dm.heading - h0 + 540) % 360) - 180 > 3;
    check('mouse drag steers', dragTurned, `bank=${dm.bank.toFixed(1)}deg hdg ${h0.toFixed(1)}->${dm.heading.toFixed(1)}`);
    await page.mouse.up();
    await sleep(500);

    // --- 4. STALL: slow + nose up -> stalled; nose down + power -> recovery ---
    // Hold S until the throttle ACTUALLY reads 0. A fixed 3 s wall
    // was enough in v4 but not in v5/v6: under the heavy scene the
    // game runs at ~0.5x wall time, so 3 s only drops the throttle
    // to ~0.10-0.25 — and at that throttle the plane asymptotes at
    // 59-80 kt, just above the 58 kt stall speed, so the stall never
    // triggers. Probe (/tmp/probe-stall.mjs): thr 0.10 after 3 s,
    // 0.00 after ~1 s more; the stall then fired in 4.3 s at 56 kt,
    // pitch 21.9. The game stalls fine — the test must wait for idle.
    await hold('s');
    for (let i = 0; i < 30; i++) {
      s = await snap(page);
      if (s.throttle <= 0.01) break;
      await sleep(500);
    }
    await release('s');
    await hold('ArrowDown'); // nose up
    let stalledAt = null;
    // v5 run 2: even 30 s wall was not enough (68 kt at 1248 ft, still
    // bleeding). Physics files are byte-identical to v4 (diff
    // verified), so the stall itself is unchanged — the heavy v5
    // scene just runs game time at ~0.5x wall time under SwiftShader.
    // 60 s wall gives the same ~18 game-seconds v4 needed.
    for (let i = 0; i < 500; i++) {
      s = await snap(page);
      if (s.stalled) { stalledAt = s; break; }
      await sleep(120);
    }
    check('stall warning triggers', !!stalledAt, stalledAt ? `spd=${Math.round(stalledAt.speed)}kt pitch=${stalledAt.pitch.toFixed(1)} vs=${Math.round(stalledAt.vs || 0)}fpm` : 'never stalled');
    // Recover: nose down + full power.
    await release('ArrowDown');
    await hold('ArrowUp');
    await hold('w');
    let recovered = false;
    for (let i = 0; i < 150; i++) {
      s = await snap(page);
      if (!s.stalled && s.speed > 65) { recovered = true; break; }
      await sleep(120);
    }
    await release('ArrowUp');
    check('stall recovery (nose down + power)', !!stalledAt && recovered, recovered ? `spd=${Math.round(s.speed)}kt alt=${Math.round(s.alt)}ft` : `stalled, spd=${Math.round(s.speed)}kt alt=${Math.round(s.alt)}ft`);
    await releaseAll();

    // --- 5. CRASH -> R restarts the same sortie ---
    await hold('ArrowUp'); // nose down, dive
    await hold('w');
    s = await waitState('crashed', 60000);
    const crashed = s.state === 'crashed';
    const crashSortie = s.sortie;
    await releaseAll();
    check('crash ends the sortie', crashed, `state=${s.state} damage=${Math.round(s.damage)}`);
    await page.keyboard.press('r');
    s = await waitState('briefing', 5000);
    check('R restarts the same sortie', s.state === 'briefing' && s.sortie === crashSortie && s.sortieScore === 0,
      `state=${s.state} sortie=${s.sortie} score=${s.sortieScore}`);
    await page.keyboard.press('Enter');
    s = await waitState('flying', 5000);
    check('restarts fly again', s.state === 'flying', `state=${s.state}`);

    // --- 6. FUEL EMPTY: full throttle until the tanks run dry ---
    // 1400 polls = 700 s wall: the drain is 0.74/s of GAME time and
    // v7's shadowed scene runs game time at ~0.26x wall under
    // SwiftShader, so 100 fuel needs ~520 s wall. The old 420-poll
    // budget (calibrated on v3's 2D renderer) ran out at fuel 59.4
    // in v7 — a test-budget miss, not a game bug: the fuel was
    // draining at the designed rate the whole time.
    await hold('w');
    let fuelEmpty = null;
    for (let i = 0; i < 1400; i++) {
      s = await snap(page);
      if (s.fuel <= 0) { fuelEmpty = s; break; }
      if (s.state !== 'flying') break;
      await sleep(500);
    }
    check('fuel reaches empty', !!fuelEmpty, fuelEmpty ? `fuel=${fuelEmpty.fuel.toFixed(1)} throttle=${fuelEmpty.throttle.toFixed(2)}` : `state=${s.state} fuel=${s.fuel.toFixed(1)}`);
    // Dead stick: throttle bleeds to ~0, plane glides and sinks, game keeps running.
    let deadStick = false;
    let endState = '';
    for (let i = 0; i < 240; i++) {
      s = await snap(page);
      if (s.throttle < 0.05 && s.state === 'flying') { deadStick = true; break; }
      if (s.state !== 'flying') { endState = s.state; break; }
      await sleep(500);
    }
    check('fuel empty = dead stick, game keeps running', deadStick || endState === 'crashed',
      deadStick ? `throttle=${s.throttle.toFixed(2)} spd=${Math.round(s.speed)}kt alt=${Math.round(s.alt)}ft` : `ended: ${endState}`);
    await releaseAll();
    // Let it settle to crashed/landed so the session ends cleanly.
    for (let i = 0; i < 120; i++) {
      s = await snap(page);
      if (s.state !== 'flying' && s.state !== 'paused') break;
      await sleep(500);
    }
    console.log(`final state: ${s.state}`);

    // --- 7. No console/page errors during the whole session ---
    check('zero console/page errors', errors.length === 0, errors.length ? errors.slice(0, 3).join(' | ') : 'none');
  } catch (e) {
    console.log('VERIFY SCRIPT ERROR:', String(e).slice(0, 300));
    results.push({ name: 'script', ok: false, detail: String(e).slice(0, 100) });
  } finally {
    await browser.close();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed in ${((Date.now() - started) / 1000).toFixed(0)}s`);
  process.exitCode = failed.length ? 1 : 0;
}

main().catch((e) => { console.error('VERIFY CRASH', e); process.exit(1); });
