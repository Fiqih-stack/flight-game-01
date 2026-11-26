// Harbour Run FULL-CAMPAIGN autopilot (dev only, not part of the entry).
// Proves the game is actually playable: it flies all three sorties from
// the title screen to the DONE screen using ONLY real keyboard input
// (Playwright key events, the same keys a player presses). It reads the
// game state through window.__harbour — the player's eyes, since the HUD
// shows the same numbers — but it NEVER writes state: no teleports, no
// altitude/speed/score edits. If the autopilot cannot finish the campaign,
// the GAME is broken, not the test. Exit 0 = campaign completed.
//   node playtest-full.mjs
import { chromium } from '/home/hatch/workspace/makefun/token-radar/shot/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TICK = 120;
const DEADLINE_MS = 14 * 60 * 1000;

const snap = (page) => page.evaluate(() => {
  const g = window.__harbour;
  if (!g) return null;
  const p = g.plane;
  const m = g.mission;
  const ring = m.rings.find((r) => !r.passed) || null;
  return {
    state: g.state,
    x: p.x, z: p.z, alt: p.alt, speed: p.speed, heading: p.heading,
    pitch: p.pitch, bank: p.bank, throttle: p.throttle, vs: p.verticalSpeed,
    fuel: p.fuel, damage: p.damage, airborne: p.airborne,
    ringsPassed: m.ringsPassed, ringsTotal: m.rings.length,
    score: m.score, total: g.totalScore,
    msg: m.message, sortie: m.def.id, sortieName: m.def.name,
    ring: ring ? { x: ring.x, z: ring.z, alt: ring.alt } : null,
    dest: { x: m.destination.cx, z: m.destination.cz, heading: m.destination.heading, length: m.destination.length, alt: m.destination.thresholdAlt },
    landing: m.bestLanding,
    // Lateral offset from the destination centreline (m) and distance
    // along it (m): the two numbers that decide a landing.
    across: (() => {
      const h = (m.destination.heading * Math.PI) / 180;
      const dx = p.x - m.destination.cx;
      const dz = p.z - m.destination.cz;
      return dx * Math.cos(h) - dz * Math.sin(h);
    })(),
    along: (() => {
      const h = (m.destination.heading * Math.PI) / 180;
      const dx = p.x - m.destination.cx;
      const dz = p.z - m.destination.cz;
      return dx * Math.sin(h) + dz * Math.cos(h);
    })(),
  };
});

function wrapAngle(d) {
  let v = d % 360;
  if (v < 0) v += 360;
  return v;
}
function angleDelta(from, to) {
  let d = (to - from) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

async function main() {
  const server = spawn('node', ['serve.ts'], { cwd: '/home/hatch/workspace/makefun/flight-game-01', stdio: 'ignore', detached: true });
  server.unref();
  await sleep(1200);
  const browser = await chromium.launch({
    headless: true,
    executablePath: '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
    args: ['--no-sandbox', '--disable-gpu'],
  });
  const started = Date.now();
  const held = new Set();
  let lastProgress = Date.now();
  let lastRings = -1;
  let lastState = '';
  let enteredAt = 0;
  let tick = 0;
  // Approach state, reset per sortie. landingDir is the runway-axis
  // direction the plane actually lands in (nominal heading or its
  // reverse, whichever the plane's travel matches) — the approach fix
  // must sit on the side the plane comes FROM, not the nominal side.
  let landingDir = null;
  let fixDone = false;
  let approachSortie = null;
  // The ring intercept point is FIXED the first time a ring is targeted
  // (computed from the plane's position at that moment). Recomputing it
  // every tick made the target orbit the ring as the plane orbited, and
  // the plane chased a moving point forever.
  let ringTarget = null;
  function pickAxis(nominal, current) {
    const a = angleDelta(current, nominal);
    const b = angleDelta(current, (nominal + 180) % 360);
    return Math.abs(a) <= Math.abs(b) ? nominal : (nominal + 180) % 360;
  }
  async function setKeys(page, want) {
    for (const k of [...held]) {
      if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
    }
    for (const k of [...want]) {
      if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
    }
  }
  function log(s, extra) {
    const t = ((Date.now() - started) / 1000).toFixed(0);
    console.log(`[${t}s] ${s}`, extra || '');
  }
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (e) => console.log('PAGE ERROR:', String(e).slice(0, 200)));
    // Console errors count too: a campaign with red in the console is
    // not a clean campaign, even if the plane lands.
    let consoleErrors = 0;
    page.on('console', (m) => { if (m.type() === 'error') { consoleErrors += 1; console.log('CONSOLE ERROR:', m.text().slice(0, 200)); } });
    await page.goto('http://localhost:8080/', { waitUntil: 'load', timeout: 30000 });
    await page.waitForFunction(() => window.__harbour, null, { timeout: 15000 });
    log('game loaded, title screen');

    while (Date.now() - started < DEADLINE_MS) {
      const s = await snap(page);
      if (!s) { log('FATAL: no __harbour'); process.exitCode = 1; break; }
      if (s.state !== lastState) { log(`state: ${lastState || '(start)'} -> ${s.state}`, s.msg ? `(${s.msg})` : ''); lastState = s.state; }

      if (s.state === 'done') {
        if (consoleErrors > 0) {
          log(`FAIL: campaign complete but with ${consoleErrors} console error(s)`);
          process.exitCode = 1;
        } else {
          log(`PASS: campaign complete, zero console errors. total score ${s.total}`);
          process.exitCode = 0;
        }
        break;
      }
      if (s.state === 'crashed') {
        log(`FAIL: crashed on sortie ${s.sortie} (${s.sortieName}). ${s.msg} fuel=${Math.round(s.fuel)} damage=${Math.round(s.damage)} alt=${Math.round(s.alt)}ft vs=${Math.round(s.vs)}fpm spd=${Math.round(s.speed)}kt along=${Math.round(s.along)}m across=${Math.round(s.across)}m`);
        process.exitCode = 1;
        break;
      }
      if (s.state === 'title' || s.state === 'briefing') {
        if (Date.now() - enteredAt > 600) {
          await page.keyboard.press('Enter');
          enteredAt = Date.now();
        }
        await sleep(TICK);
        continue;
      }
      if (s.state === 'landed') {
        log(`sortie ${s.sortie} landed: ${s.landing ? s.landing.reason : '?'} +${s.landing ? s.landing.points : 0} (total ${s.total})`);
        if (Date.now() - enteredAt > 800) {
          await page.keyboard.press('Enter');
          enteredAt = Date.now();
        }
        await sleep(TICK);
        continue;
      }
      if (s.state !== 'flying') { await sleep(TICK); continue; }

      // --- flying: pick a target, steer, climb/descend, manage speed ---
      let tx; let tz; let targetAlt; let targetSpeed = 110;
      let phase = 'ring';
      let distCentre = Infinity;
      if (s.ring) {
        // Fly THROUGH the ring: aim at a point 350 m beyond it on the
        // line from the plane, so the bearing stays stable and the plane
        // never orbits the hoop. Slow down inside 400 m — a tighter
        // turn radius and more time to correct.
        if (!ringTarget || ringTarget.idx !== s.ringsPassed || ringTarget.sortie !== s.sortie) {
          const dxr = s.ring.x - s.x;
          const dzr = s.ring.z - s.z;
          const dr = Math.hypot(dxr, dzr) || 1;
          ringTarget = {
            idx: s.ringsPassed, sortie: s.sortie,
            x: s.ring.x + (dxr / dr) * 350,
            z: s.ring.z + (dzr / dr) * 350,
          };
        }
        tx = ringTarget.x;
        tz = ringTarget.z;
        targetAlt = s.ring.alt;
        if (Math.hypot(s.ring.x - s.x, s.ring.z - s.z) < 400) targetSpeed = 85;
      } else {
        phase = 'runway';
        const d = s.dest;
        if (approachSortie !== s.sortie) {
          approachSortie = s.sortie;
          landingDir = pickAxis(d.heading, s.heading);
          fixDone = false;
          log(`approach sortie ${s.sortie}: landing dir ${landingDir} (runway nominal ${d.heading})`);
        }
        distCentre = Math.hypot(d.x - s.x, d.z - s.z);
        const dirX = Math.sin((landingDir * Math.PI) / 180);
        const dirZ = Math.cos((landingDir * Math.PI) / 180);
        // Fix 700 m before the threshold, on the side the plane comes from.
        const fixX = d.x - dirX * (d.length / 2 + 700);
        const fixZ = d.z - dirZ * (d.length / 2 + 700);
        if (!fixDone && distCentre > 1000) {
          tx = fixX; tz = fixZ;
          targetAlt = 420;
          if (Math.hypot(fixX - s.x, fixZ - s.z) < 250) fixDone = true;
        } else {
          fixDone = true;
          // Final: aim at a point on the centreline 300 m ahead of the
          // plane's own along-position. The bearing to that point grows
          // with the lateral offset, so a crosswind drift gets corrected
          // instead of ridden at the edge of the deadband (a fixed far
          // point lets the plane sit 50 m off the strip: 3 deg at
          // 1,000 m is 52 m). The glide and the flare still key off
          // distCentre.
          const alongLand = (s.x - d.x) * dirX + (s.z - d.z) * dirZ;
          tx = d.x + dirX * (alongLand + 300);
          tz = d.z + dirZ * (alongLand + 300);
          // 3° glide slope: 172 ft per 1,000 m out. Fly the slope, don't
          // dive at a fixed low target — a dive slams the plane (sink >
          // 900 fpm = airframe gone). Flare inside 200 m using the V/S
          // the HUD shows: pitch up to arrest the sink, never below it.
          const glide = d.alt + Math.max(8, distCentre * 0.172);
          targetAlt = distCentre > 150 ? glide : d.alt + 8;
          targetSpeed = 85;
        }
      }
      const dx = tx - s.x;
      const dz = tz - s.z;
      const dist = Math.hypot(dx, dz);
      const bearing = wrapAngle((Math.atan2(dx, dz) * 180) / Math.PI);
      const err = angleDelta(s.heading, bearing);

      const want = new Set();
      // On the runway final the strip is only 46 m wide: a coarse
      // deadband lets the crosswind push the plane off the centreline
      // uncorrected (6 deg at 500 m out is already 50 m off). Tighten
      // it to 3 deg on final.
      const deadband = (phase === 'runway' && distCentre < 1200) ? 3 : 8;
      if (err > deadband) want.add('ArrowRight');
      else if (err < -deadband) want.add('ArrowLeft');
      // Pitch: ArrowDown = nose up = climb, ArrowUp = nose down = descend.
      // Keys are binary, full stick dives at ~1,900 fpm — so PULSE the key:
      // 1 tick in 3 gives ~8° pitch, ~530 fpm, a sane descent. Full stick
      // only when the error is huge (>150 ft). On the runway final, flare:
      // arrest the sink instead of chasing altitude.
      tick++;
      const pulse = (e) => Math.abs(e) > 150 || tick % 3 === 0;
      if (phase === 'runway' && distCentre < 200) {
        if (s.vs < -700) want.add('ArrowDown');
        else if (s.vs < -450 && tick % 3 !== 2) want.add('ArrowDown');
        else if (s.alt < targetAlt - 20 && tick % 3 === 0) want.add('ArrowDown');
        if (s.throttle > 0.22) want.add('s');
      } else {
        const altErr = s.alt - targetAlt;
        if (altErr > 25 && pulse(altErr)) want.add('ArrowUp');
        else if (altErr < -25 && pulse(altErr)) want.add('ArrowDown');
      }
      // Throttle: hold W to speed up, S to slow down (not on flare final).
      if (!(phase === 'runway' && distCentre < 200)) {
        if (s.speed < targetSpeed - 8) want.add('w');
        else if (s.speed > targetSpeed + 8) want.add('s');
      }
      await setKeys(page, want);

      if (s.ringsPassed !== lastRings) {
        lastRings = s.ringsPassed;
        if (s.ringsPassed > 0) log(`ring ${s.ringsPassed}/${s.ringsTotal} (sortie ${s.sortie}) score=${s.score} fuel=${Math.round(s.fuel)}%`);
      }
      if (Date.now() - lastProgress > 10000) {
        lastProgress = Date.now();
        log(`flying sortie ${s.sortie} ${phase} dist=${Math.round(dist)}m alt=${Math.round(s.alt)}ft vs=${Math.round(s.vs)}fpm spd=${Math.round(s.speed)}kt hdg=${Math.round(s.heading)} along=${Math.round(s.along)}m across=${Math.round(s.across)}m fuel=${Math.round(s.fuel)}%`);
      }
      await sleep(TICK);
    }
    if (Date.now() - started >= DEADLINE_MS) {
      const s = await snap(page);
      log(`FAIL: deadline 14 min hit in state=${s ? s.state : '?'} sortie=${s ? s.sortie : '?'} rings=${s ? s.ringsPassed : '?'}/${s ? s.ringsTotal : '?'}`);
      process.exitCode = 1;
    }
    for (const k of [...held]) { try { await page.keyboard.up(k); } catch { /* gone */ } }
  } finally {
    await browser.close();
    try { process.kill(-server.pid, 'SIGTERM'); } catch { /* gone */ }
  }
}
main().catch((e) => { console.error('AUTOPILOT CRASH', e); process.exit(1); });
