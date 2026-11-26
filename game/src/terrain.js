// The island chain: where the land is, how high it is, where the runways
// sit, and the maths that turns world points into screen points.
// World: x east, z south, y up in metres. The plane flies over it and the
// camera looks forward along the plane's heading.
import { CONFIG } from './config.js';
import { makeRandom, clamp, degToRad } from './random.js';

// Islands are flat-topped blobs: a centre, a radius, and a wobble so the
// coastline reads as a coast, not a circle. Height is in metres.
export const ISLANDS = [
  // v6 jungle (reference B): farmland is mostly gone — a few small
  // clearings are left in the jungle (fields 16/12/6 -> 6/4/2).
  { name: 'Home Island', cx: 0, cz: 0, radius: 1500, height: 26, fields: 6 },
  { name: 'Far Island', cx: 3400, cz: -900, radius: 1200, height: 34, fields: 4 },
  { name: 'Palm Islet', cx: 1700, cz: 1400, radius: 620, height: 14, fields: 2 },
  { name: 'Rock Islet', cx: -1400, cz: -1500, radius: 480, height: 58, fields: 0 },
];

// Coast wobble, fixed at load from the world seed, so the raw island list
// (used by the ground-height check) and the built terrain (used to draw)
// agree on every coastline. buildTerrain draws from the same sequence.
{
  const wobbleRng = makeRandom(CONFIG.worldSeed);
  for (const isle of ISLANDS) {
    isle.wobble = [];
    for (let i = 0; i < 10; i++) isle.wobble.push(wobbleRng.range(0.82, 1.18));
  }
}

// Mountains stand on the islands and end a flight that meets them.
// v5: ~2x taller and wider than v4 — the old ones read as hills from
// the chase camera, and Fiqih asked for real mountains. They are
// physical too (groundHeightAt uses the same numbers), so the ring
// course was checked against the new cones: every ring, leg and
// approach stays outside every footprint with 150+ m to spare.
// M1 moved west (-700,-520) so its foot clears the sortie-2 final
// approach into Runway 09 by 160 m.
// M2 moved north (620 -> 770): its foothill skirt used to swallow
// the Home river — the river ran 85 m inside the skirt, so the
// volcano visibly blocked the flow (Fiqih spotted it on the cover).
export const MOUNTAINS = [
  { x: -700, z: -520, base: 420, height: 500 },
  { x: 420, z: 770, base: 350, height: 400 },
  { x: 2950, z: -1850, base: 370, height: 460 },
  { x: -1500, z: -1600, base: 320, height: 420 },
];

export const RUNWAYS = {
  home: {
    name: 'Runway 09',
    heading: 90,
    cx: 150, cz: 60,
    length: 900, width: 46,
    thresholdAlt: 26,
  },
  far: {
    name: 'Runway 27',
    heading: 270,
    cx: 3350, cz: -850,
    length: 820, width: 46,
    thresholdAlt: 34,
  },
};

export function buildTerrain(seed) {
  const rng = makeRandom(seed);
  // Coast wobble per island, field rectangles, tree clumps, clouds.
  const islands = ISLANDS.map((isle) => {
    // Reuse the wobble fixed at load (top of this file): the drawn
    // coastline and the ground-height coastline must be the SAME
    // coastline. Generating a second wobble here consumed the rng
    // differently, so islands 2-4 were drawn up to 200 m away from
    // where the ground check put them — a plane could clip invisible
    // land, or fly through drawn land. (Home island agreed by luck:
    // it drew the first 10 draws.)
    const wobble = isle.wobble;
    const fields = [];
    for (let i = 0; i < isle.fields; i++) {
      // Patchwork plots, smaller than v4 so the island reads as
      // farmland from the air (mockup). A plot must not sit under a
      // mountain cone or on a runway strip — retry the spot, keep the
      // last try if every draw fails (deterministic: same seed).
      let f = null;
      for (let attempt = 0; attempt < 8; attempt++) {
        const cand = {
          x: isle.cx + rng.range(-0.55, 0.55) * isle.radius,
          z: isle.cz + rng.range(-0.55, 0.55) * isle.radius,
          w: rng.range(90, 260),
          h: rng.range(70, 180),
          rot: rng.range(0, Math.PI),
          kind: i % 2,
        };
        f = cand;
        const underMountain = MOUNTAINS.some(
          (m) => Math.hypot(cand.x - m.x, cand.z - m.z) < m.base * 1.15,
        );
        const onRunway = Object.values(RUNWAYS).some(
          (rw) => Math.abs(cand.x - rw.cx) < rw.length / 2 + 70
            && Math.abs(cand.z - rw.cz) < rw.width / 2 + 70,
        );
        if (!underMountain && !onRunway) break;
      }
      fields.push(f);
    }
    const trees = [];
    for (let i = 0; i < 46; i++) {
      trees.push({
        x: isle.cx + rng.range(-0.8, 0.8) * isle.radius,
        z: isle.cz + rng.range(-0.8, 0.8) * isle.radius,
      });
    }
    return { ...isle, wobble, fields, trees };
  });
  const clouds = [];
  for (let i = 0; i < 18; i++) {
    clouds.push({
      x: rng.range(-2600, 4600),
      z: rng.range(-2600, 2600),
      y: rng.range(420, 620),
      r: rng.range(170, 380),
    });
  }
  // v7: clouds hugging the volcanoes (Fiqih: "gunung lebih bagus ada
  // awan di sekitar gunung") — orographic wisps wrapped around the
  // mid-slope, so each volcano wears a cloud ring and reads alive.
  // Pass 4 put them at 0.85–1.15x base radius — up to 200 m off the
  // slope, so they read as sky clouds, not mountain clouds. Now each
  // cloud sits just off the slope surface at its own height (the
  // ring u is the profile's own coordinate, so the cloud touches
  // the rock). They sit above the ring altitudes and are sprites,
  // never obstacles, so the course is untouched — only the look
  // changes.
  for (const m of MOUNTAINS) {
    const baseY = islandHeightAt(m.x, m.z);
    for (let i = 0; i < 4; i++) {
      const a = rng.range(0, Math.PI * 2);
      const u = rng.range(0.55, 0.78);
      const rr = m.base * (u + rng.range(0.05, 0.12));
      clouds.push({
        x: m.x + Math.cos(a) * rr,
        z: m.z + Math.sin(a) * rr,
        y: baseY + volcanoHeightAt(m, u * m.base),
        r: rng.range(100, 170),
      });
    }
  }
  const buoys = [];
  for (let i = 0; i < 8; i++) {
    buoys.push({
      x: rng.range(-1200, 4200),
      z: rng.range(-1800, 2000),
    });
  }
  return { islands, clouds, buoys };
}

// Coastline radius at a given bearing, with the island's wobble applied.
export function islandRadiusAt(isle, angle) {
  const slot = ((angle / (Math.PI * 2)) % 1 + 1) % 1;
  const i = Math.floor(slot * 10) % 10;
  const j = (i + 1) % 10;
  const t = slot * 10 - Math.floor(slot * 10);
  return isle.radius * (isle.wobble[i] * (1 - t) + isle.wobble[j] * t);
}

export function insideIsland(isle, x, z) {
  const dx = x - isle.cx;
  const dz = z - isle.cz;
  const dist = Math.hypot(dx, dz);
  if (dist > isle.radius * 1.2) return false;
  return dist < islandRadiusAt(isle, Math.atan2(dz, dx));
}

// Island-top height only (no mountain cones): the ground a mountain's
// base sits on, so its triangle starts at the island instead of floating.
export function islandHeightAt(x, z) {
  let h = 0;
  for (const isle of ISLANDS) {
    if (insideIsland(isle, x, z)) h = Math.max(h, isle.height);
  }
  return h;
}

// Ground height in metres at a world point: island tops, mountain cones,
// otherwise sea level (0). The plane's altimeter reads feet above sea level,
// so terrain height is what a crash check compares against.
// A volcano is NOT a cone — broad concave shoulders, a steep upper
// flank, and a flat crater rim with a bowl, not a sharp point. The
// profile is shared by the ground check (groundHeightAt) and the
// renderer, so the drawn rock and the flown-against rock agree.
// u = horizontal distance from the axis / base radius (0 centre,
// 1 foot). Flank: h = height * (1-u)^0.65 — steep near the top,
// gentle at the foot. Crater: inside the rim (u < 0.28) the surface
// dips into a bowl 10% of the height deep at the centre.
export const VOLCANO_RIM_U = 0.35; // v7: 0.28 -> 0.35 (Fiqih: kawah
// diperbesar dan diperlebar) — rim radius 35% of base, so the crater
// reads as a real mouth, not a dimple. The rim drops with it
// (0.81 -> 0.75 of height), so the course clearance can only grow.
export function volcanoHeightAt(m, d) {
  const u = d / m.base;
  if (u >= 1) return 0;
  const rimH = m.height * Math.pow(1 - VOLCANO_RIM_U, 0.65);
  if (u < VOLCANO_RIM_U) {
    const t = u / VOLCANO_RIM_U;
    return rimH - m.height * 0.13 * (1 - t * t); // deeper bowl: 0.10 -> 0.13
  }
  return m.height * Math.pow(1 - u, 0.65);
}

export function groundHeightAt(x, z) {
  let h = 0;
  for (const isle of ISLANDS) {
    if (insideIsland(isle, x, z)) h = Math.max(h, isle.height);
  }
  for (const m of MOUNTAINS) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d < m.base) {
      // v7 volcano profile (was a straight cone) + the island top it
      // stands on + 10 m safety, so the flown-against surface stays
      // just above the drawn rock everywhere.
      h = Math.max(h, islandHeightAt(m.x, m.z) + volcanoHeightAt(m, d) + 10);
    }
  }
  return h;
}

// A pinhole camera: position, heading, pitch and roll, one focal length.
// Returns null for points behind the camera.
export function makeCamera(px, pz, altFeet, headingDeg, pitchDeg, rollDeg, width, height) {
  const focal = (height / 2) / Math.tan(degToRad(CONFIG.fieldOfView / 2));
  const heading = degToRad(headingDeg);
  const pitch = degToRad(pitchDeg);
  const roll = degToRad(rollDeg);
  const altM = altFeet * 0.3048;
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  const sinP = Math.sin(pitch);
  const cosP = Math.cos(pitch);
  const sinR = Math.sin(roll);
  const cosR = Math.cos(roll);
  function project(x, y, z) {
    const dx = x - px;
    const dz = z - pz;
    const dy = y - altM;
    // Rotate into camera space: forward is +heading, right is heading+90.
    const fwd = dx * sinH + dz * cosH;
    const right = dx * cosH - dz * sinH;
    if (fwd < 8) return null;
    // Pitch rotates forward/up; roll rotates right/up.
    const up1 = dy * cosP - fwd * sinP;
    const fwd1 = dy * sinP + fwd * cosP;
    const up = up1 * cosR - right * sinR;
    const right1 = up1 * sinR + right * cosR;
    const scale = focal / fwd1;
    return {
      x: width / 2 + right1 * scale,
      y: height * CONFIG.horizonLift + -up * scale,
      scale,
      depth: fwd1,
    };
  }
  return { project, focal };
}

export function clampToView(p, width, height, margin) {
  if (!p) return false;
  return p.x > -margin && p.x < width + margin && p.y > -margin && p.y < height + margin;
}

export { clamp };
