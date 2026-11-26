// Missions: the rings to thread, the runway to land on, and the score.
// A ring counts when the plane flies through its hoop; a landing counts
// when the wheels touch inside the runway strip, slow and gentle.
import { CONFIG, MISSIONS } from './config.js';
import { makeRandom, clamp, angleDelta, degToRad } from './random.js';
import { groundHeightAt, RUNWAYS } from './terrain.js';

export function makeMission(index) {
  const def = MISSIONS[index % MISSIONS.length];
  const rng = makeRandom(1000 + def.id * 77);
  const rings = [];
  // Rings march from the departure field toward the destination field,
  // weaving left and right so the pilot has to bank, not just hold the
  // stick. Two rules the old layout broke, found by the autopilot:
  // (1) the weave must move smoothly with t — the old per-ring jumps
  // put sortie 2's rings 1 and 2 only 143 m apart with a 135-degree
  // reversal between them, which no plane at 110 kt can turn;
  // (2) no leg may demand more than a full-stick climb or descent
  // (~1,900 fpm), so altitude follows a flat-topped arc — low at both
  // ends, high in the middle — and the last ring is the final-approach
  // gate: on the extended centreline, 700 m before the threshold, low
  // enough to join a normal 3-degree glide instead of a dive.
  const from = def.id === 2 ? RUNWAYS.far : RUNWAYS.home;
  const to = def.id === 2 ? RUNWAYS.home : RUNWAYS.far;
  const legDx = to.cx - from.cx;
  const legDz = to.cz - from.cz;
  const legLen = Math.hypot(legDx, legDz);
  const legBrg = (Math.atan2(legDx, legDz) * 180) / Math.PI;
  const landAxis = Math.abs(angleDelta(legBrg, to.heading))
    <= Math.abs(angleDelta(legBrg, to.heading + 180))
    ? to.heading : (to.heading + 180) % 360;
  const gateDist = to.length / 2 + 700;
  const gateX = to.cx - Math.sin(degToRad(landAxis)) * gateDist;
  const gateZ = to.cz - Math.cos(degToRad(landAxis)) * gateDist;
  const gateAlt = to.thresholdAlt + 350;
  const tGate = 1 - gateDist / legLen;
  const t0 = 0.08;
  for (let i = 0; i < def.rings; i++) {
    const u = i / (def.rings - 1);
    const t = t0 + (tGate - t0) * u;
    const weaveX = Math.sin(t * Math.PI) * 200;
    const weaveZ = Math.sin(t * Math.PI * 2) * 140;
    // Altitude: a triangle arc — rises steadily to mid-leg, falls steadily
    // to the gate — so no single leg demands more than a full-stick
    // climb or descent. (A flat-topped arc concentrated the whole rise
    // into the first leg: 2,700+ fpm, unflyable.)
    const f = u <= 0.5 ? u / 0.5 : (1 - u) / 0.5;
    rings.push({
      x: from.cx + legDx * t + weaveX,
      z: from.cz + legDz * t + weaveZ,
      alt: gateAlt + (800 - gateAlt) * f + rng.range(-20, 20),
      radius: 46,
      passed: false,
      passedAt: 0,
    });
  }
  const last = rings[rings.length - 1];
  last.x = gateX;
  last.z = gateZ;
  last.alt = gateAlt;
  return {
    def,
    index,
    rings,
    ringsPassed: 0,
    destination: def.id === 2 ? RUNWAYS.home : RUNWAYS.far,
    departure: from,
    score: 0,
    landed: false,
    crashed: false,
    finished: false,
    message: '',
    elapsed: 0,
    bestLanding: null,
  };
}

export function ringDistance(plane, ring) {
  const dx = plane.x - ring.x;
  const dz = plane.z - ring.z;
  const dy = plane.alt - ring.alt;
  return Math.hypot(dx, dz, dy * 0.3048);
}

// A ring is passed when the plane crosses its hoop: close in the plane of
// the ring and near its altitude. The hoop is 46 m across, so the margin
// is small on purpose: +26 let the plane score 26 m OUTSIDE the hoop
// without threading it. +12 still forgives an altitude error but the
// plane has to be at the hoop.
export function updateRings(mission, plane, now) {
  for (const ring of mission.rings) {
    if (ring.passed) continue;
    if (ringDistance(plane, ring) < ring.radius + 12) {
      ring.passed = true;
      ring.passedAt = now;
      mission.ringsPassed += 1;
      const fast = mission.elapsed < 90 ? CONFIG.ringTimeBonus : 0;
      mission.score += CONFIG.ringPoints + fast;
      mission.message = `Ring ${mission.ringsPassed}/${mission.rings.length} — +${CONFIG.ringPoints + fast}`;
      return ring;
    }
  }
  return null;
}

export function nextRing(mission) {
  return mission.rings.find((r) => !r.passed) || null;
}

// How far off the runway centreline the plane is, in metres, and how far
// along the strip. The runway runs east-west, so this is simple geometry.
export function runwayOffset(runway, x, z) {
  const along = x - runway.cx;
  const across = z - runway.cz;
  return { along, across };
}

export function judgeLanding(mission, plane) {
  const runway = mission.destination;
  const { along, across } = runwayOffset(runway, plane.x, plane.z);
  const onStrip = Math.abs(along) < runway.length / 2 && Math.abs(across) < runway.width / 2 + 8;
  if (!onStrip) return { landed: false, reason: 'off the runway' };
  const sink = -plane.verticalSpeed;
  const aligned = Math.abs(angleDelta(plane.heading, runway.heading)) < 28
    || Math.abs(angleDelta(plane.heading, runway.heading + 180)) < 28;
  if (plane.speed > CONFIG.landingMaxSpeed) return { landed: false, reason: 'too fast to land' };
  if (!aligned) return { landed: false, reason: 'not lined up with the runway' };
  if (sink > CONFIG.landingMaxSink + 500) return { landed: false, reason: 'came down too hard' };
  const centre = 1 - clamp(Math.abs(across) / (runway.width / 2), 0, 1);
  const gentle = 1 - clamp(sink / CONFIG.landingMaxSink, 0, 1);
  const slow = plane.speed < CONFIG.flareBonusSpeed ? 1 : 0.6;
  const quality = clamp(centre * 0.4 + gentle * 0.4 + slow * 0.2, 0, 1);
  const points = Math.round(CONFIG.landingPoints * (0.5 + quality * 0.5))
    + (quality > 0.85 ? CONFIG.perfectLandingBonus : 0);
  return { landed: true, quality, points, reason: quality > 0.85 ? 'Perfect landing!' : 'Down safe.' };
}

export function crashReason(plane) {
  const groundFt = groundHeightAt(plane.x, plane.z) / 0.3048;
  if (plane.damage >= 100 && plane.alt <= groundFt + 4) return 'The airframe gave out on impact.';
  if (plane.fuel <= 0 && plane.alt <= groundFt + 4) return 'Out of fuel — a dead-stick landing in the rough.';
  return 'Down in the rough.';
}
