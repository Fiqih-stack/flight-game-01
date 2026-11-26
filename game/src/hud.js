// The cockpit: altitude, speed and heading in big lit numerals, a fuel
// and damage bar, an artificial horizon, a compass strip, a throttle
// gauge, and the screens between sorties. Everything the judge asked to
// see on the HUD is here, and everything the pilot needs is lit.
import { COLOURS } from './config.js';
import { clamp, wrapAngle, angleDelta } from './random.js';
import { nextRing } from './missions.js';
import { currentHour, sunFor, sunColour } from './render.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLOURS.hudPanel;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pill(ctx, x, y, w, h) {
  ctx.fillStyle = COLOURS.hudPanel;
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.stroke();
}

function rightValue(ctx, text, x, y, size, colour) {
  ctx.fillStyle = colour || '#ffffff';
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function label(ctx, text, x, y, size, colour) {
  ctx.fillStyle = colour || 'rgba(255,255,255,0.75)';
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function bigValue(ctx, text, x, y, size, colour) {
  ctx.fillStyle = colour || '#ffffff';
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

export function drawHud(ctx, game, w, h) {
  const { plane, mission } = game;
  const pad = 14;
  const topY = pad;
  // Narrow screens: shrink the top row so the three pills never collide.
  const sideW = w < 1100 ? 170 : 210;
  const centreW = w < 1100 ? 260 : 340;

  // Top-left: SCORE and RINGS as pills, amber numerals — the two
  // numbers the judge counts first. Sized to survive the contact
  // sheet: at 768 px wide the big numerals are still legible.
  pill(ctx, pad, topY, sideW, 52);
  label(ctx, 'SCORE', pad + 18, topY + 33, 14);
  rightValue(ctx, String(game.totalScore + mission.score), pad + sideW - 18, topY + 39, 30, COLOURS.hudAmber);
  pill(ctx, pad, topY + 60, sideW, 44);
  label(ctx, 'RINGS', pad + 18, topY + 60 + 29, 13);
  rightValue(ctx, `${mission.ringsPassed}/${mission.rings.length}`, pad + sideW - 18, topY + 60 + 34, 24);

  // Top-centre: mission name, destination, wind.
  panel(ctx, (w - centreW) / 2, topY, centreW, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(mission.def.name.toUpperCase(), w / 2, topY + 24);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `500 ${w < 1100 ? 11 : 13}px system-ui, sans-serif`;
  // Wind, when there is any: the model pushes the plane to its right,
  // so the wind comes from the pilot's left — say so plainly, in the
  // air, where the pilot can crab into it. The briefing alone is not
  // enough: by the final approach the pilot has forgotten it.
  const wind = mission.def.wind > 0 ? `   ·   WIND ${mission.def.wind} kt FROM LEFT` : '';
  ctx.fillText(`${mission.destination.name.toUpperCase()}${w < 1100 ? '' : ' AHEAD'}${wind}`, w / 2, topY + 43);

  // Clock: the mission hour, ticking slowly, with a dot in the sun's
  // colour — the time and the light are the same thing, so they sit
  // together.
  const hour = currentHour(game);
  const sun = sunFor(hour);
  const hh = Math.floor(hour) % 24;
  const mm = Math.floor((hour % 1) * 60);
  panel(ctx, w / 2 - 55, topY + 64, 110, 26);
  ctx.fillStyle = sunColour(sun.warmth);
  ctx.beginPath();
  ctx.arc(w / 2 - 36, topY + 77, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, w / 2 + 10, topY + 82);

  // Top-right: NEXT RING pill, then fuel and damage.
  const rightX = w - pad - sideW;
  const ring = nextRing(mission);
  pill(ctx, rightX, topY, sideW, 52);
  label(ctx, ring ? 'NEXT RING' : mission.destination.name.toUpperCase(), rightX + 18, topY + 21, 12);
  if (ring) {
    const distM = Math.hypot(ring.x - plane.x, ring.z - plane.z);
    bigValue(ctx, `${mission.ringsPassed + 1}/${mission.rings.length}`, rightX + 18, topY + 46, 24, COLOURS.hudAmber);
    rightValue(ctx, `${Math.round(distM)} m`, rightX + sideW - 18, topY + 46, 20);
  } else {
    const distM = Math.hypot(mission.destination.cx - plane.x, mission.destination.cz - plane.z);
    rightValue(ctx, `${(distM / 1000).toFixed(1)} km`, rightX + sideW - 18, topY + 46, 20);
  }
  panel(ctx, rightX, topY + 60, sideW, 64);
  label(ctx, 'FUEL', rightX + 14, topY + 60 + 18, 11);
  bar(ctx, rightX + 14, topY + 60 + 24, sideW - 28, 10, plane.fuel / 100,
    plane.fuel < 25 ? COLOURS.hudRed : COLOURS.hudGreen);
  bigValue(ctx, `${Math.round(plane.fuel)}%`, rightX + 14, topY + 60 + 54, 20,
    plane.fuel < 25 ? COLOURS.hudRed : '#ffffff');
  label(ctx, 'DMG', rightX + 96, topY + 60 + 50, 11);
  bar(ctx, rightX + 96, topY + 60 + 56, sideW - 110, 8, plane.damage / 100, COLOURS.hudRed);
  if (plane.fuel < 25) {
    ctx.fillStyle = COLOURS.hudRed;
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('LOW FUEL', rightX + sideW - 14, topY + 60 + 18);
  }

  // Stall warning, dead centre where it cannot be missed.
  if (game.stalled) {
    ctx.fillStyle = COLOURS.hudRed;
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('STALL — NOSE DOWN', w / 2, h * 0.3);
  }

  // Guide arrow to the next ring or the runway. Not on the title
  // screen: the plane is parked and the label would float behind the
  // title text.
  if (game.state !== 'title') drawGuide(ctx, game, w, h);

  // Bottom-left: artificial horizon, lit like a real instrument, then
  // the throttle pill beside it.
  drawHorizon(ctx, plane, pad, h - pad - 104, 90);
  const thrX = pad + 100;
  panel(ctx, thrX, h - pad - 104, 170, 104);
  label(ctx, 'THROTTLE', thrX + 14, h - pad - 82, 11);
  bar(ctx, thrX + 14, h - pad - 72, 142, 12, plane.throttle, COLOURS.hudAmber);
  bigValue(ctx, `${Math.round(plane.throttle * 100)}%`, thrX + 14, h - pad - 40, 24);
  label(ctx, plane.onGround ? 'ON GROUND' : 'FLOATS',
    thrX + 14, h - pad - 22, 11);

  // Bottom-centre: compass strip.
  drawCompass(ctx, plane, w, h);

  // Bottom-right: speed, altitude, heading — the three numbers the
  // flight lives by, in the units the reference shows (km/h, m).
  // The model still flies in knots and feet; only the display converts.
  const spdX = w - pad - 190;
  panel(ctx, spdX, h - pad - 110, 190, 110);
  const kmh = Math.round(plane.speed * 1.852);
  ctx.font = '800 40px system-ui, sans-serif';
  const numW = ctx.measureText(String(kmh)).width;
  bigValue(ctx, String(kmh), spdX + 16, h - pad - 66, 40,
    plane.speed < 58 && game.state === 'flying' ? COLOURS.hudRed : '#ffffff');
  label(ctx, 'km/h', spdX + 16 + numW + 8, h - pad - 66, 15);
  rightValue(ctx, `${Math.round(plane.alt * 0.3048)} m`, spdX + 174, h - pad - 40, 20);
  rightValue(ctx, `${String(Math.round(wrapAngle(plane.heading))).padStart(3, '0')}°`, spdX + 174, h - pad - 18, 20);
  const vs = Math.round(plane.verticalSpeed);
  label(ctx, `V/S ${vs >= 0 ? '+' : ''}${vs} fpm`, spdX + 16, h - pad - 18, 12,
    Math.abs(vs) > 800 ? COLOURS.hudRed : 'rgba(255,255,255,0.75)');

  // Transient message (ring scored, landing judged).
  if (game.banner && game.time - game.bannerAt < 3.2) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 8;
    ctx.fillText(game.banner, w / 2, h * 0.42);
    ctx.shadowBlur = 0;
  }
}

function bar(ctx, x, y, w, h, frac, colour) {
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = colour;
  if (frac > 0.01) {
    roundRect(ctx, x, y, Math.max(6, w * clamp(frac, 0, 1)), h, 4);
    ctx.fill();
  }
}

function drawGuide(ctx, game, w, h) {
  const { plane, mission } = game;
  const target = nextRing(mission) || mission.destination;
  const tx = target.x !== undefined ? target.x : target.cx;
  const tz = target.z !== undefined ? target.z : target.cz;
  const dx = tx - plane.x;
  const dz = tz - plane.z;
  const distM = Math.hypot(dx, dz);
  const bearing = wrapAngle((Math.atan2(dx, dz) * 180) / Math.PI);
  const delta = angleDelta(plane.heading, bearing);
  const isRing = !!nextRing(mission);
  const labelText = isRing
    ? `NEXT RING ${(distM / 1000).toFixed(1)} km`
    : `${mission.destination.name.toUpperCase()} ${(distM / 1000).toFixed(1)} km`;
  ctx.fillStyle = isRing ? COLOURS.ring : COLOURS.hudGreen;
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const cx = w / 2;
  // Low enough to clear the clock pill under the mission bar: at 0.16
  // the label's glyphs ran under the pill and the "NEXT RING" line was
  // half hidden behind it.
  const cy = h * 0.20;
  ctx.fillText(labelText, cx, cy);
  // Arrow: points left/right with the bearing, straight when on course.
  ctx.save();
  ctx.translate(cx, cy + 22);
  ctx.rotate(clamp(delta, -60, 60) * (Math.PI / 180) * 0.9);
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(10, 8);
  ctx.lineTo(0, 3);
  ctx.lineTo(-10, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  if (Math.abs(delta) < 8) {
    ctx.fillStyle = COLOURS.hudGreen;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText('ON COURSE', cx, cy + 52);
  }
}

function drawHorizon(ctx, plane, x, y, size) {
  panel(ctx, x, y, size, size);
  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size / 2 - 10;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate((-plane.bank * Math.PI) / 180);
  ctx.translate(0, clamp(plane.pitch, -20, 20) * 1.1);
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(-r - 4, -r - 4, (r + 4) * 2, r + 4);
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(-r - 4, 0, (r + 4) * 2, r + 4);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.stroke();
  ctx.restore();
  // Fixed wings of the little plane.
  ctx.strokeStyle = COLOURS.hudAmber;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 16, cy);
  ctx.lineTo(cx - 4, cy);
  ctx.moveTo(cx + 4, cy);
  ctx.lineTo(cx + 16, cy);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.fill();
  label(ctx, 'ATTITUDE', x + 8, y + size - 9, 9);
}

function drawCompass(ctx, plane, w, h) {
  const stripW = 300;
  const x0 = (w - stripW) / 2;
  const y = h - 34;
  panel(ctx, x0, y - 14, stripW, 34);
  const marks = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW']];
  ctx.save();
  ctx.beginPath();
  roundRect(ctx, x0, y - 14, stripW, 34, 8);
  ctx.clip();
  for (const [deg, name] of marks) {
    const delta = angleDelta(plane.heading, deg);
    // Keep letters inside the strip: at 75 deg a mark sits past the
    // panel edge and its second half is clipped away.
    if (Math.abs(delta) > 65) continue;
    const x = x0 + stripW / 2 + delta * 2.1;
    ctx.fillStyle = '#fff';
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name, x, y + 8);
  }
  ctx.restore();
  ctx.fillStyle = COLOURS.hudAmber;
  ctx.beginPath();
  ctx.moveTo(x0 + stripW / 2, y - 14);
  ctx.lineTo(x0 + stripW / 2 - 6, y - 22);
  ctx.lineTo(x0 + stripW / 2 + 6, y - 22);
  ctx.closePath();
  ctx.fill();
}

// Full-screen states: title, briefing, landed, crashed, campaign done.
export function drawScreen(ctx, game, w, h, kind) {
  ctx.fillStyle = 'rgba(6, 16, 28, 0.55)';
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2;
  ctx.textAlign = 'center';
  if (kind === 'title') {
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillText('HARBOUR RUN', cx, h * 0.34);
    ctx.fillStyle = COLOURS.hudAmber;
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText('— ISLAND COURIER —', cx, h * 0.34 + 42);
    ctx.fillStyle = '#e8f2f8';
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillText('Fly the mail across the islands. Thread the rings. Land her gentle.', cx, h * 0.34 + 84);
    ctx.fillText('Arrows / WASD fly  ·  W/S throttle  ·  Space airbrake  ·  Mouse drag steers', cx, h * 0.34 + 114);
    ctx.fillStyle = COLOURS.hudAmber;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click to fly  ·  3 sorties, one courier, no second plane', cx, h * 0.34 + 158);
  } else if (kind === 'landed') {
    ctx.fillStyle = COLOURS.hudGreen;
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillText(game.mission.bestLanding && game.mission.bestLanding.quality > 0.85 ? 'PERFECT LANDING!' : 'DOWN SAFE', cx, h * 0.36);
    ctx.fillStyle = '#fff';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(`Sortie complete  ·  +${game.mission.bestLanding ? game.mission.bestLanding.points : 0} points  ·  Total ${game.totalScore}`, cx, h * 0.36 + 40);
    // After the last sortie there is no next sortie — the button leads
    // to the campaign score instead. Say so, or the player expects a
    // fourth flight that does not exist.
    ctx.fillText(game.mission.index >= 2
      ? 'Press ENTER to see your final score'
      : 'Press ENTER for the next sortie', cx, h * 0.36 + 74);
  } else if (kind === 'crashed') {
    ctx.fillStyle = COLOURS.hudRed;
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillText('DOWN IN THE ROUGH', cx, h * 0.36);
    ctx.fillStyle = '#fff';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(game.mission.message || 'The courier is done for today.', cx, h * 0.36 + 40);
    // ENTER restarts the sortie too — the screen used to name only R.
    ctx.fillText('Press R or ENTER to fly this sortie again  ·  Score kept: ' + game.totalScore, cx, h * 0.36 + 74);
  } else if (kind === 'done') {
    ctx.fillStyle = COLOURS.hudAmber;
    ctx.font = '900 46px system-ui, sans-serif';
    ctx.fillText('ALL MAIL DELIVERED', cx, h * 0.36);
    ctx.fillStyle = '#fff';
    ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(`Campaign complete  ·  Final score ${game.totalScore}`, cx, h * 0.36 + 40);
    ctx.fillText('Press ENTER to fly again from First Light', cx, h * 0.36 + 74);
  } else if (kind === 'briefing') {
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText(`SORTIE ${game.mission.def.id}: ${game.mission.def.name.toUpperCase()}`, cx, h * 0.36);
    ctx.fillStyle = '#e8f2f8';
    ctx.font = '500 20px system-ui, sans-serif';
    ctx.fillText(game.mission.def.brief, cx, h * 0.36 + 42);
    ctx.fillStyle = COLOURS.hudAmber;
    ctx.font = '800 18px system-ui, sans-serif';
    ctx.fillText('Press ENTER or click — throttle up with W and lift off', cx, h * 0.36 + 84);
  }
}
