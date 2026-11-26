// Harbour Run — Island Courier: the game loop and the states between
// sorties. Title, briefing, flying, landed, crashed, campaign done.
// One loop, one canvas, no network, no build step.
import { CONFIG } from './config.js';
import { buildTerrain, MOUNTAINS } from './terrain.js';
import { makePlane, updatePlane } from './plane.js';
import { makeInput } from './input.js';
import { makeMission, updateRings, judgeLanding, crashReason } from './missions.js';
import { makeAudio } from './audio.js';
import { drawWorld, initWorld } from './render.js';
import { drawHud, drawScreen } from './hud.js';
import { shotParams, applyShot } from './shots.js';

const canvas = document.getElementById('game');
const hudCanvas = document.getElementById('hud');
const hudCtx = hudCanvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = makeInput(canvas);
const audio = makeAudio();

const game = {
  terrain: buildTerrain(CONFIG.worldSeed),
  mountainList: MOUNTAINS,
  mission: makeMission(0),
  plane: null,
  // Exposed read-only for playtesting (like window.__harbour itself):
  // the controls test reads audio.isMuted() after pressing M.
  audio,
  state: 'title',
  totalScore: 0,
  time: 0,
  banner: '',
  bannerAt: -10,
  stalled: false,
  frames: 0,
  // Smoothed camera angles: the camera eases toward the plane's bank and
  // pitch instead of snapping with the stick, so direction flips never whip
  // the horizon. Smoothing is exponential (1 - exp(-rate * dt)), so it
  // feels the same at any frame rate.
  camBank: 0,
  camPitch: 0,
  // Screen-shake trauma: events add it, it decays in real time, and the
  // shake itself is trauma squared, so light hits barely move and heavy
  // hits punch. Visual only — it never touches the flight model.
  trauma: 0,
};
game.plane = makePlane(game.mission.def, game.mission.departure);
initWorld(canvas, game);

function resize() {
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  hudCanvas.width = Math.floor(window.innerWidth * ratio);
  hudCanvas.height = Math.floor(window.innerHeight * ratio);
  hudCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function showBanner(text) {
  game.banner = text;
  game.bannerAt = game.time;
}

function startSortie(index) {
  game.mission = makeMission(index);
  game.plane = makePlane(game.mission.def, game.mission.departure);
  game.state = 'briefing';
  // A fresh plane has never been airborne: without this, a restart
  // after a failed crash inherits the old plane's wasAirborne and the
  // first flying frame "touches down" on the departure runway — judged
  // against the DESTINATION runway, so it reads as a crash. (Masked
  // in v3, where the crash always happened before R.)
  wasAirborne = false;
  statusEl.textContent = `Sortie ${game.mission.def.id}: ${game.mission.def.name}. ${game.mission.def.brief}`;
}

function setState(state) {
  game.state = state;
}

// A touchdown is judged once: on the runway, slow and gentle, it is a
// landing; anywhere else, or too hard, it is a crash.
let wasAirborne = false;
function checkTouchdown() {
  const plane = game.plane;
  if (plane.airborne) {
    wasAirborne = true;
    return;
  }
  if (!wasAirborne) return;
  wasAirborne = false;
  if (plane.damage >= 100) {
    game.mission.crashed = true;
    game.mission.message = crashReason(plane);
    game.state = 'crashed';
    audio.crash();
    addTrauma(0.9);
    statusEl.textContent = 'Crashed. ' + game.mission.message;
    return;
  }
  const verdict = judgeLanding(game.mission, plane);
  if (verdict.landed) {
    game.mission.landed = true;
    game.mission.bestLanding = verdict;
    game.mission.score += verdict.points;
    game.totalScore += game.mission.score;
    game.state = 'landed';
    audio.land();
    addTrauma(0.45);
    statusEl.textContent = `${verdict.reason} Sortie score ${game.mission.score}. Total ${game.totalScore}.`;
  } else {
    game.mission.crashed = true;
    game.mission.message = `Touchdown ${verdict.reason} — down in the rough.`;
    game.state = 'crashed';
    audio.crash();
    addTrauma(0.9);
    statusEl.textContent = 'Crashed. ' + game.mission.message;
  }
}

function addTrauma(amount) {
  game.trauma = Math.min(1, game.trauma + amount);
}

function update(dt) {
  game.time += dt;
  const plane = game.plane;
  const mission = game.mission;
  // Camera easing and shake decay run in every state, on real time.
  const ease = 1 - Math.exp(-6 * dt);
  game.camBank += (plane.bank - game.camBank) * ease;
  game.camPitch += (plane.pitch - game.camPitch) * ease;
  if (game.trauma > 0) game.trauma = Math.max(0, game.trauma - 1.2 * dt);
  if (game.state === 'flying') {
    mission.elapsed += dt;
    // Airbrake: Space bleeds speed for the flare.
    if (input.state.brake) plane.speed = Math.max(0, plane.speed - 34 * dt);
    const result = updatePlane(plane, input.state, mission.def, dt);
    game.stalled = result.stalled;
    const ring = updateRings(mission, plane, game.time);
    if (ring) {
      showBanner(mission.message);
      audio.ring();
      addTrauma(0.3);
      statusEl.textContent = mission.message;
    }
    if (plane.fuel <= 0 && plane.airborne && plane.alt < 120) {
      showBanner('OUT OF FUEL — find somewhere flat, now');
    }
    checkTouchdown();
    if (plane.damage >= 100 && plane.alt <= 60 && !plane.airborne) {
      game.mission.crashed = true;
      game.mission.message = crashReason(plane);
      game.state = 'crashed';
    }
    audio.update(plane.throttle, plane.speed, plane.airborne);
  } else if (game.state === 'paused') {
    // Paused: the engine idles down instead of droning at full
    // throttle while the player reads the pause screen.
    audio.update(0, 0, false);
  }
  // One-shot keys.
  if (input.consume('Enter') || input.consume('enter') || input.consume('click')) {
    audio.ensure();
    if (game.state === 'title' || game.state === 'briefing') setState('flying');
    else if (game.state === 'paused') setState('flying');
    else if (game.state === 'landed') {
      const next = game.mission.index + 1;
      if (next >= 3) setState('done');
      else startSortie(next);
    } else if (game.state === 'done') {
      game.totalScore = 0;
      startSortie(0);
    } else if (game.state === 'crashed') {
      startSortie(game.mission.index);
    }
  }
  if (input.consume('r') || input.consume('R')) {
    if (game.state === 'crashed' || game.state === 'flying' || game.state === 'paused') startSortie(game.mission.index);
  }
  if (input.consume('m') || input.consume('M')) audio.toggleMute();
  if (input.consume('p') || input.consume('P')) {
    if (game.state === 'flying') setState('paused');
    else if (game.state === 'paused') setState('flying');
  }
}

function draw() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  // The world is 3D now: shake rides on the camera inside drawWorld,
  // the HUD stays still so the instruments stay readable.
  drawWorld(game, w, h);
  hudCtx.clearRect(0, 0, w, h);
  if (game.state === 'flying' || game.state === 'paused') {
    drawHud(hudCtx, game, w, h);
    if (game.state === 'paused') {
      hudCtx.fillStyle = 'rgba(6,16,28,0.5)';
      hudCtx.fillRect(0, 0, w, h);
      hudCtx.fillStyle = '#fff';
      hudCtx.font = '800 30px system-ui, sans-serif';
      hudCtx.textAlign = 'center';
      hudCtx.fillText('PAUSED — press P to fly on', w / 2, h / 2);
    }
  } else {
    drawHud(hudCtx, game, w, h);
    drawScreen(hudCtx, game, w, h, game.state === 'title' ? 'title' : game.state);
  }
}

// Read-only handle for playtesting and debugging in the browser console.
window.__harbour = game;

let last = performance.now();
function loop(now) {
  // The cap is 0.1 s, not 0.05: on a slow renderer (software WebGL in
  // a headless browser, a weak laptop) a frame takes ~0.11 s, and a
  // 0.05 cap would run game time at half real time — the stall, dive
  // and fuel checks all timed out on wall clocks that assumed real
  // time. The flight model's rates are small enough that a 0.1 s
  // step stays stable; on a fast machine the cap never engages.
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  update(dt);
  draw();
  game.frames += 1;
  if (game.frames === 3) window.__shotReady = true;
  requestAnimationFrame(loop);
}

// Screenshot staging: a fixed moment, then the loop runs it live.
const params = shotParams();
if (params.shot) {
  const staged = applyShot(game, params.shot);
  if (staged) game.state = staged;
}
requestAnimationFrame(loop);
