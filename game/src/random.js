// Seeded random numbers, so the island chain is the same on every load.
// Nothing in the game uses Math.random for world layout; the terrain, the
// rings and the screenshots all come from this one generator.
export function makeRandom(seed) {
  let state = seed >>> 0;
  if (state === 0) state = 0x9e3779b9;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function range(min, max) {
    return min + next() * (max - min);
  }
  function pick(list) {
    return list[Math.floor(next() * list.length)];
  }
  function int(min, max) {
    return Math.floor(range(min, max + 1));
  }
  return { next, range, pick, int };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function wrapAngle(deg) {
  let v = deg % 360;
  if (v < 0) v += 360;
  return v;
}

// Smallest signed turn from one heading to another, in degrees.
export function angleDelta(from, to) {
  let d = (to - from) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

export function degToRad(deg) {
  return (deg * Math.PI) / 180;
}
