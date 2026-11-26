// check-geo-v9.mjs — dev-only geometry checks for the v7 repo (NOT part
// of the game; lives at the repo root so a VM restart cannot eat it
// the way /tmp/clearance-v9.mjs was eaten):
//   1. river vs mountain: min distance from each river polyline to
//      each mountain cone (radius = base) and skirt (radius = 1.3x
//      base). A river inside a skirt reads as "the mountain blocks
//      the river" — the v7 bug Fiqih spotted on the cover.
//   2. river vs runway: min distance from each river to each runway
//      strip (must stay clear; v6 rule: 58 m from the strip).
//   3. course clearance: the flown path (climb-out, legs, final
//      glide) sampled against groundHeightAt, same as the old
//      clearance-v5b.mjs.
// River paths are copied from buildRivers() in game/src/render.js —
// if a path changes there, update the copy here.
//   node check-geo-v9.mjs
import { makeMission } from './game/src/missions.js';
import { groundHeightAt, RUNWAYS, MOUNTAINS } from './game/src/terrain.js';

const RIVERS = [
  // Home island: west coast -> south of the runway -> east coast.
  [[-1400, 500], [-900, 300], [-400, 450], [100, 350], [600, 150], [1000, -100], [1350, -350]],
  // Far island: north-west -> south of Runway 27 -> east coast.
  [[2450, -350], [2750, -480], [3100, -600], [3450, -720], [3850, -820], [4200, -920], [4500, -1000]],
];

function distPtSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}
function distPtPolyline(px, pz, path) {
  let d = Infinity;
  for (let i = 0; i < path.length - 1; i++) {
    d = Math.min(d, distPtSeg(px, pz, path[i][0], path[i][1], path[i + 1][0], path[i + 1][1]));
  }
  return d;
}
function distPtRect(px, pz, cx, cz, hw, hh) {
  const dx = Math.max(Math.abs(px - cx) - hw, 0);
  const dz = Math.max(Math.abs(pz - cz) - hh, 0);
  return Math.hypot(dx, dz);
}

// --- 1. river vs mountain cone + skirt ---
console.log('--- river vs mountain ---');
for (let r = 0; r < RIVERS.length; r++) {
  for (let m = 0; m < MOUNTAINS.length; m++) {
    const mt = MOUNTAINS[m];
    const d = distPtPolyline(mt.x, mt.z, RIVERS[r]);
    const coneClear = Math.round(d - mt.base);
    const skirtClear = Math.round(d - mt.base * 1.2); // skirt scale in buildMountains()
    const flag = skirtClear < 0 ? '  <-- RIVER INSIDE SKIRT (blocked)' : skirtClear < 60 ? '  <-- tight (<60 m)' : '';
    console.log(`river ${r + 1} vs M${m + 1} (${mt.x},${mt.z} base ${mt.base}): dist ${Math.round(d)} m, cone clears by ${coneClear} m, skirt clears by ${skirtClear} m${flag}`);
  }
}

// --- 2. river vs runway strip ---
console.log('--- river vs runway ---');
for (let r = 0; r < RIVERS.length; r++) {
  for (const [name, rw] of Object.entries(RUNWAYS)) {
    let d = Infinity;
    for (const [x, z] of RIVERS[r]) d = Math.min(d, distPtRect(x, z, rw.cx, rw.cz, rw.length / 2, rw.width / 2));
    // Also sample along segments, not just vertices.
    for (let i = 0; i < RIVERS[r].length - 1; i++) {
      const [ax, az] = RIVERS[r][i];
      const [bx, bz] = RIVERS[r][i + 1];
      for (let t = 0; t <= 1; t += 0.1) {
        d = Math.min(d, distPtRect(ax + (bx - ax) * t, az + (bz - az) * t, rw.cx, rw.cz, rw.length / 2, rw.width / 2));
      }
    }
    console.log(`river ${r + 1} vs ${name} (${rw.name}): nearest ${Math.round(d)} m from the strip`);
  }
}

// --- 3. course clearance (climb-out, legs, final glide) ---
console.log('--- course clearance ---');
let worst = { clearanceFt: Infinity, where: '' };
let worstLegs = { clearanceFt: Infinity, where: '' };
function sample(x1, z1, alt1Ft, x2, z2, alt2Ft, label) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const n = Math.max(2, Math.ceil(len / 25));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x1 + (x2 - x1) * t;
    const z = z1 + (z2 - z1) * t;
    const altFt = alt1Ft + (alt2Ft - alt1Ft) * t;
    const groundFt = groundHeightAt(x, z) / 0.3048;
    const clearance = altFt - groundFt;
    if (clearance < worst.clearanceFt) {
      worst = { clearanceFt: clearance, where: `${label} at (${Math.round(x)}, ${Math.round(z)}) alt ${Math.round(altFt)} ft over ground ${Math.round(groundFt)} ft` };
    }
    if (!label.includes('final') && clearance < worstLegs.clearanceFt) {
      worstLegs = { clearanceFt: clearance, where: `${label} at (${Math.round(x)}, ${Math.round(z)}) alt ${Math.round(altFt)} ft over ground ${Math.round(groundFt)} ft` };
    }
  }
}
for (let s = 0; s < 3; s++) {
  const mission = makeMission(s);
  const rings = mission.rings;
  const last = rings[rings.length - 1];
  console.log(`sortie ${s + 1}: ${rings.length} rings, gate (${last.x}, ${last.z}) alt ${last.alt} ft`);
  const dep = mission.departure;
  const d0 = Math.hypot(rings[0].x - dep.cx, rings[0].z - dep.cz);
  const cx0 = dep.cx + ((rings[0].x - dep.cx) / d0) * 100;
  const cz0 = dep.cz + ((rings[0].z - dep.cz) / d0) * 100;
  const ca0 = dep.thresholdAlt / 0.3048 + ((rings[0].alt - dep.thresholdAlt / 0.3048) / d0) * 100;
  sample(cx0, cz0, ca0, rings[0].x, rings[0].z, rings[0].alt, `sortie ${s + 1} climb-out`);
  for (let i = 0; i < rings.length - 1; i++) {
    sample(rings[i].x, rings[i].z, rings[i].alt, rings[i + 1].x, rings[i + 1].z, rings[i + 1].alt, `sortie ${s + 1} leg ${i + 1}`);
  }
  const dest = mission.destination;
  const gd = Math.hypot(dest.cx - last.x, dest.cz - last.z);
  const gx = dest.cx - ((dest.cx - last.x) / gd) * 200;
  const gz = dest.cz - ((dest.cz - last.z) / gd) * 200;
  const destAlt = dest.thresholdAlt / 0.3048;
  sample(last.x, last.z, last.alt, gx, gz, destAlt + ((last.alt - destAlt) / gd) * 200, `sortie ${s + 1} final`);
}
console.log(`\nWORST clearance (all): ${Math.round(worst.clearanceFt)} ft — ${worst.where}`);
console.log(`WORST clearance (legs + climb-out, no final): ${Math.round(worstLegs.clearanceFt)} ft — ${worstLegs.where}`);
if (worstLegs.clearanceFt < 150) console.log('WARNING: a leg comes within 150 ft of terrain');
