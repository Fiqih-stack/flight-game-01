// Harbour Run v4 — the world in real 3D (Three.js, vendored).
// Same flight model, same missions, same state — only the renderer
// changed. Everything is built from the seeded terrain, so the drawn
// world and the ground-height check are the same world by construction:
// an island is a flat-topped wobbling fan, a mountain is a cone, and
// both come from the same numbers the plane flies against.
import { COLOURS } from './config.js';
import { islandHeightAt, islandRadiusAt, insideIsland, groundHeightAt, volcanoHeightAt, VOLCANO_RIM_U, RUNWAYS } from './terrain.js';
import { clamp, lerp, degToRad, makeRandom } from './random.js';

// Three.js arrives as a classic script (game/vendor/three.min.js),
// so it lives on window, not in an import.
const THREE = window.THREE;

function rgbOf(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

// Mix two hex colours into an [r, g, b] triplet. (Never feed an
// 'rgb(...)' string back into rgbOf — it slices it as hex and the
// channels come out NaN.)
function mixRgb(a, b, t) {
  const pa = rgbOf(a);
  const pb = rgbOf(b);
  return pa.map((v, i) => Math.round(lerp(v, pb[i], t)));
}

function mixColour(a, b, t) {
  const out = mixRgb(a, b, t);
  return `rgb(${out[0]},${out[1]},${out[2]})`;
}

// The clock: the mission hour, ticking slowly — one clock-minute per ten
// flown seconds, so a sortie ages about half an hour and the light
// shifts with it.
export function currentHour(game) {
  return game.mission.def.hour + game.time / 600;
}

// The sun, by the clock: azimuth travels east to west through the day,
// elevation peaks at noon, and the light warms as the sun drops.
export function sunFor(hour) {
  const dayFrac = clamp((hour - 6) / 12, 0, 1); // 06:00 -> 0, 18:00 -> 1
  const azimuth = 90 + dayFrac * 180; // east -> west
  const elevation = 55 * Math.sin(dayFrac * Math.PI); // 0 at dawn/dusk, 55 at noon
  const warmth = clamp(1 - elevation / 28, 0, 1); // 1 when the sun is low
  return { azimuth, elevation, warmth };
}

export function sunColour(warmth) {
  return mixColour('#fff3c4', '#ff7a18', warmth); // v9: deeper golden-orange dusk (was #ff8c2e)
}

function skyColours(warmth) {
  return {
    top: mixColour(COLOURS.skyTop, COLOURS.duskTop, warmth),
    mid: mixColour(COLOURS.skyMid, COLOURS.duskMid, warmth),
    low: mixColour(COLOURS.skyLow, COLOURS.duskLow, warmth),
  };
}

// Sun direction in world space: azimuth 90 is east (+X), 270 west (-X).
function sunDir(sun) {
  const az = degToRad(sun.azimuth);
  const el = degToRad(Math.max(sun.elevation, 4));
  return new THREE.Vector3(
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    Math.cos(az) * Math.cos(el),
  );
}

// A mottled ground texture: a base colour with seeded speckles, so an
// island top is not one flat paint. Tiled by the fan's planar UVs.
// The blotches are BIG on purpose (few tiles across the island):
// fine speckle washes out to one flat colour from altitude, which is
// exactly what made the land read as blurry from the chase camera.
function groundTexture(base, speckles) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  const rng = makeRandom(20261126);
  // v7 jungle canopy: the ground is not a lawn with blobs — from the
  // air it is a roof of tree crowns. ~600 overlapping crowns, each a
  // small radial gradient (lit top, dark underside) with a dark rim
  // at the bottom, so the canopy reads as individual 3D crowns
  // instead of flat paint. Seeded, so the texture is deterministic.
  // Pass 2: the first crowns were too big (20-56 m) and too
  // contrasty — they read as green balloons. Smaller, finer,
  // softer: 3-7 px, gentler light/shade.
  for (let i = 0; i < 750; i++) { // v9: denser canopy (was 600)
    const x = rng.range(0, 256);
    const y = rng.range(0, 256);
    const r = rng.range(3, 7);
    const col = speckles[Math.floor(rng.range(0, speckles.length))];
    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
    g.addColorStop(0, lighten(col, 0.2));
    g.addColorStop(0.6, col);
    g.addColorStop(1, darken(col, 0.25));
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 200; i++) {
    ctx.fillStyle = speckles[Math.floor(rng.range(0, speckles.length))];
    const r = rng.range(1, 3);
    ctx.beginPath();
    ctx.arc(rng.range(0, 256), rng.range(0, 256), r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// A hex colour (#rrggbb) lightened/darkened by a 0..1 amount — the
// canopy crowns need a lit top and a shaded underside.
// v7 pass 3 fix: skyColours returns 'rgb(r,g,b)', not hex — the
// first version fed that to parseInt and got NaN, so Chromium
// painted the horizon ridges BLACK. Parse both forms.
function parseColour(col) {
  if (col[0] === '#') {
    const n = parseInt(col.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = col.match(/\d+/g).map(Number);
  return [m[0], m[1], m[2]];
}
function lighten(col, amt) {
  const [r0, g0, b0] = parseColour(col);
  const r = Math.min(255, r0 + 255 * amt);
  const g = Math.min(255, g0 + 255 * amt);
  const b = Math.min(255, b0 + 255 * amt);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
function darken(col, amt) {
  const [r0, g0, b0] = parseColour(col);
  const r = r0 * (1 - amt);
  const g = g0 * (1 - amt);
  const b = b0 * (1 - amt);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// A soft radial blob, drawn once on a canvas and reused as a sprite
// texture (cloud puffs, sun glow, ring halo).
function blobTexture(inner, outer) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, inner);
  g.addColorStop(0.7, outer);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

// Wing stripes: diagonal red-white bands with yellow tips, painted in
// shape space (u along the span, v along the chord) so the extruded wing
// wears them exactly where the mockup does.
function stripeTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = COLOURS.planeCream;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = COLOURS.planeRed;
  for (let x = -128; x < 640; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 128);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 64, 0);
    ctx.lineTo(x + 32, 128);
    ctx.closePath();
    ctx.fill();
  }
  // Yellow tips, both ends.
  ctx.fillStyle = '#f2c230';
  ctx.fillRect(0, 0, 40, 128);
  ctx.fillRect(472, 0, 40, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// A blue wing with a white star on each half (Fiqih: seaplane B, blue,
// star logo on the wings). UVs run 0..1 across the span, so the stars
// sit at u 0.25 and 0.75, mid-chord.
// v8 (bedah RORTOS): the fuselage wears a painted cheatline —
// the reference plane's teal swoosh sweeping along the side,
// with a thin white pinstripe above it. Sphere UVs: canvas centre
// is the fuselage's mid-height ring all the way around, so one
// wavy band reads as a cheatline from any side. One sine period
// across u, so the wrap seam matches.
function fuselageTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2f7fe0';
  ctx.fillRect(0, 0, 1024, 512);
  const wave = (x) => 268 + 36 * Math.sin((x / 1024) * Math.PI * 2);
  // Teal swoosh, ~46 px tall, sweeping up and down around the body.
  ctx.fillStyle = '#17b8a4';
  ctx.beginPath();
  ctx.moveTo(0, wave(0) - 23);
  for (let x = 0; x <= 1024; x += 16) ctx.lineTo(x, wave(x) - 23);
  for (let x = 1024; x >= 0; x -= 16) ctx.lineTo(x, wave(x) + 23);
  ctx.closePath();
  ctx.fill();
  // White pinstripe above the swoosh, same wave.
  ctx.fillStyle = '#f2f5f7';
  ctx.beginPath();
  ctx.moveTo(0, wave(0) - 34);
  for (let x = 0; x <= 1024; x += 16) ctx.lineTo(x, wave(x) - 34);
  for (let x = 1024; x >= 0; x -= 16) ctx.lineTo(x, wave(x) - 28);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function wingStarTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2f7fe0';
  ctx.fillRect(0, 0, 1024, 256);
  // White wingtip bands.
  ctx.fillStyle = '#f2f5f7';
  ctx.fillRect(0, 0, 48, 256);
  ctx.fillRect(976, 0, 48, 256);
  // Five-point stars, one per wing half.
  const star = (cx, cy, r) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 === 0 ? r : r * 0.45;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#f2f5f7';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1d5cb8';
    ctx.stroke();
  };
  star(256, 128, 62);
  star(768, 128, 62);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Runway paint: asphalt, centreline dashes, threshold bars, the big
// number — one texture for the whole strip.
function runwayTexture(label) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4a4f58';
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = COLOURS.runwayLine;
  // Threshold bars at both ends.
  ctx.fillRect(14, 8, 10, 112);
  ctx.fillRect(488, 8, 10, 112);
  // Centreline dashes.
  for (let x = 48; x < 470; x += 48) ctx.fillRect(x, 60, 24, 8);
  // The number, near the near threshold, reading from the approach.
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 96, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let renderer = null;
let worldGame = null;
let scene = null;
let camera = null;
let hemi = null;
let sunLight = null;
let sunSprite = null;
let skyMesh = null;
let skyCanvas = null;
let skyCtx = null;
let skyTex = null;
let lastSkyWarmth = -1;
let planeGroup = null;
let propBlades = null;
let tailLight = null;
let ringsGroup = null;
let builtMission = null;
let cloudSprites = [];
let cloudShadows = [];
let smokeSprites = [];
let buoyMeshes = [];
let lastW = 0;
let lastH = 0;

export function initWorld(canvas, game) {
  worldGame = game;
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  scene = new THREE.Scene();
  // Fog: starts far out so distant islands stay readable instead of
  // washing into the sky — the land has to read from the chase view.
  // v7: tightened (2500-14000) so the far islands carry a light
  // atmospheric haze like the reference — depth, not a flat backdrop.
  scene.fog = new THREE.Fog(0xcfe8f2, 2200, 12000); // v8: haze starts closer, so distant islands melt into the horizon like the reference
  camera = new THREE.PerspectiveCamera(62, 1, 1, 20000);

  hemi = new THREE.HemisphereLight(0xbfe0f2, 0x4a6b3a, 0.95);
  scene.add(hemi);
  sunLight = new THREE.DirectionalLight(0xfff3c4, 1.15);
  // v7 shadows: the single biggest missing depth cue. The sun casts
  // real shadows — mountains shade the ground, trees shade the
  // jungle, the plane shades the runway below her. The shadow camera
  // rides with the light (drawWorld already moves the light with the
  // plane), so a tight ±700 m box stays crisp where the camera is.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -700;
  sunLight.shadow.camera.right = 700;
  sunLight.shadow.camera.top = 700;
  sunLight.shadow.camera.bottom = -700;
  sunLight.shadow.camera.near = 100;
  sunLight.shadow.camera.far = 4000;
  sunLight.shadow.bias = -0.0006;
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Sky dome: a big inside-out sphere wearing a vertical gradient.
  // The gradient is repainted only when the warmth moves, so the sky
  // follows the clock without a per-frame canvas redraw.
  skyCanvas = document.createElement('canvas');
  skyCanvas.width = 1024; // v7: a panorama, not a 4 px strip — the
  // horizon carries painted ridge silhouettes (see paintSky).
  skyCanvas.height = 256;
  skyCtx = skyCanvas.getContext('2d');
  skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  skyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(9000, 24, 12),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }),
  );
  scene.add(skyMesh);

  // Sun disc: a glowing sprite far away in the clock's direction.
  sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: blobTexture('rgba(255,243,196,1)', 'rgba(255,180,80,0.55)'),
    transparent: true, depthWrite: false, fog: false,
  }));
  sunSprite.scale.set(800, 800, 1);
  scene.add(sunSprite);

  // Sea: one big plane, shiny enough for the sun to glitter on — but
  // not so shiny it draws a searchlight beam down the water.
  // v7: a subtle wave texture (light streaks on the blue), so the sea
  // is not one flat teal sheet from the air.
  // v8 (bedah RORTOS): deeper, more saturated blue like the
  // reference lake, with a stronger glitter — the old teal was pale.
  // v9 (bedah golden hour): glitter stronger still, so the sun
  // draws a bright path on the water like the reference panel.
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(16000, 16000),
    new THREE.MeshPhongMaterial({
      color: 0x1d6ea6, shininess: 70, specular: 0xbbddff,
      map: seaTexture(),
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(1300, 0, 0);
  scene.add(sea);

  buildIslands();
  buildMountains();
  buildWaterfall();
  buildRivers();
  buildRunways();
  buildBuoys();
  buildClouds();
  planeGroup = buildPlane();
  // v7: the plane casts a real shadow — on the runway at takeoff,
  // on the jungle below in flight. Transparent parts (prop disc,
  // canopy) are skipped, or the shadow would be a solid blob.
  planeGroup.traverse((o) => {
    if (o.isMesh && o.material && !o.material.transparent) o.castShadow = true;
  });
  // She reads bigger than life: the chase camera sits close and she
  // is scaled up, so the plane fills the frame like the mockup.
  planeGroup.scale.setScalar(1.3);
  scene.add(planeGroup);
  ringsGroup = new THREE.Group();
  scene.add(ringsGroup);
}

// One island: a sand fan just under a grass fan (the grass is smaller
// and higher, so the sand reads as a beach ring), fields as flat quads
// on top, trees as instanced trunks and canopies.
function buildIslands() {
  // v6 jungle (reference B): the grass is a deeper jungle green —
  // the tan/brown speckles of the farmland version are mostly gone.
  const grassMat = new THREE.MeshLambertMaterial({
    map: groundTexture('#4a8a3f', ['#2f6b2f', '#3a7d33', '#4d8a3f', '#6aa84f', '#2a5a28', '#7a9a4a', '#5a7a3a', '#8ab84a', '#1f4d24', '#a8b84a']), // v9: wider canopy range — lime highlights + deep shade, so the jungle reads as a bumpy multi-tone roof like the reference
  });
  const sandMat = new THREE.MeshLambertMaterial({
    map: groundTexture('#e8d9a0', ['#ddc98d', '#f2e2b0', '#d9c48a']),
  });
  // Patchwork palette (mockup): two greens, straw, tan, rust, deep
  // green — the fields read as farmland plots from the air.
  const fieldPalette = [
    new THREE.MeshLambertMaterial({ color: 0x74a94b }),
    new THREE.MeshLambertMaterial({ color: 0x6aa84f }),
    new THREE.MeshLambertMaterial({ color: 0xb59a58 }),
    new THREE.MeshLambertMaterial({ color: 0xc2a86b }),
    new THREE.MeshLambertMaterial({ color: 0xa86b3f }),
    new THREE.MeshLambertMaterial({ color: 0x4a7a35 }),
  ];
  const trunks = [];
  const canopies = [];
  // A tree must stand on grass: not on a runway strip, not inside a
  // mountain cone (the cone would swallow it). Both runways run
  // east-west, so the strip check is axis-aligned.
  const clearOfRunway = (x, z) => !Object.values(RUNWAYS).some(
    (rw) => Math.abs(x - rw.cx) < rw.length / 2 + 40
      && Math.abs(z - rw.cz) < rw.width / 2 + 40,
  );
  const clearOfMountain = (x, z) => !worldGame.mountainList.some(
    (m) => Math.hypot(x - m.x, z - m.z) < m.base * 1.05,
  );
  const plantable = (x, z) => clearOfRunway(x, z) && clearOfMountain(x, z);
  for (const isle of worldGame.terrain.islands) {
    // Sand fan, slightly wider and 1 m lower than the grass.
    // v7: the fans receive shadows — without them the ground stays a
    // flat lit floor no matter what stands on it.
    const sand = fanMesh(isle, 1.07, isle.height - 1, sandMat);
    sand.receiveShadow = true;
    scene.add(sand);
    const grass = fanMesh(isle, 0.97, isle.height, grassMat);
    grass.receiveShadow = true;
    scene.add(grass);
    // v7 shallows (reference B): a turquoise ring hugging the coast —
    // the sea is shallow and bright near the sand, deep blue out.
    // Same wobble as the coast, so it follows the beach exactly.
    scene.add(shallowRing(isle, 1.0, 1.45, 0.3));
    isle.fields.forEach((f, fi) => {
      const mat = fieldPalette[(fi + (f.kind ? 3 : 0)) % fieldPalette.length];
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.h), mat);
      quad.rotation.x = -Math.PI / 2;
      quad.rotation.z = -f.rot;
      quad.position.set(f.x, isle.height + 0.6, f.z);
      quad.receiveShadow = true;
      scene.add(quad);
    });
    for (const t of isle.trees) {
      if (!plantable(t.x, t.z)) continue;
      trunks.push([t.x, isle.height, t.z]);
      canopies.push([t.x, isle.height, t.z]);
    }
    // A denser forest than the terrain's own 46: extra trees seeded
    // from the island, so the woods read as woods from the air.
    // (Renderer-only detail — the flight model never sees them.)
    // v6 jungle: 180 extras (was 120).
    const extra = makeRandom(Math.round(isle.cx * 3 + isle.cz * 7) + 11);
    for (let i = 0; i < 180; i++) {
      const x = isle.cx + extra.range(-0.8, 0.8) * isle.radius;
      const z = isle.cz + extra.range(-0.8, 0.8) * isle.radius;
      if (!insideIsland(isle, x, z) || !plantable(x, z)) continue;
      trunks.push([x, isle.height, z]);
      canopies.push([x, isle.height, z]);
    }
    // Tree CLUMPS (mockup): the woods grow in clusters, not as a
    // uniform sprinkle. v6 jungle: 14 seeded clump centres per
    // island, ~22 trees each inside a 90-240 m ring around the centre.
    const clump = makeRandom(Math.round(isle.cx * 5 + isle.cz * 11) + 101);
    for (let c = 0; c < 14; c++) {
      const ccx = isle.cx + clump.range(-0.7, 0.7) * isle.radius;
      const ccz = isle.cz + clump.range(-0.7, 0.7) * isle.radius;
      if (!insideIsland(isle, ccx, ccz) || !plantable(ccx, ccz)) continue;
      for (let i = 0; i < 22; i++) {
        const a = clump.range(0, Math.PI * 2);
        const r = clump.range(20, 240);
        const x = ccx + Math.cos(a) * r;
        const z = ccz + Math.sin(a) * r;
        if (!insideIsland(isle, x, z) || !plantable(x, z)) continue;
        trunks.push([x, isle.height, z]);
        canopies.push([x, isle.height, z]);
      }
    }
  }
  // Trees: one instanced trunk mesh, one instanced canopy mesh, colours
  // varied per instance so the forest is not one flat green.
  // v7: canopies 4.6 -> 6.0 m — at chase altitude the old ones read
  // as black specks; the reference canopy is big visible crowns.
  // Both meshes cast and receive shadows: a forest without shadows
  // is a carpet.
  const trunkGeo = new THREE.CylinderGeometry(0.26, 0.4, 3.2, 6);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a4028 });
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, trunks.length);
  const canopyGeo = new THREE.IcosahedronGeometry(6.0, 1);
  const canopyMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, canopies.length);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  canopyMesh.castShadow = true;
  canopyMesh.receiveShadow = true;
  const m4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const sv = new THREE.Vector3();
  // v6 jungle greens: deeper, darker canopy colours than the
  // farmland version — the forest reads as jungle from the air.
  const greens = [
    new THREE.Color(0x1d4a22), new THREE.Color(0x256b2a),
    new THREE.Color(0x2f7a33), new THREE.Color(0x2f6b34),
    new THREE.Color(0x3a7d3a), new THREE.Color(0x1e5a26),
  ];
  trunks.forEach(([x, y, z], i) => {
    m4.makeTranslation(x, y + 1.6, z);
    trunkMesh.setMatrixAt(i, m4);
    // Canopy size varies per tree (0.7-1.3x) so the forest is not a
    // row of identical lollipops.
    const s = 0.7 + ((i * 13 + 5) % 7) / 10;
    m4.compose(
      new THREE.Vector3(canopies[i][0], canopies[i][1] + 5.2, canopies[i][2]),
      quat, sv.set(s, s, s),
    );
    canopyMesh.setMatrixAt(i, m4);
    canopyMesh.setColorAt(i, greens[(i * 7 + 3) % greens.length]);
  });
  trunkMesh.instanceMatrix.needsUpdate = true;
  canopyMesh.instanceMatrix.needsUpdate = true;
  if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
  scene.add(trunkMesh);
  scene.add(canopyMesh);
}

// A shallow-water ring around an island: inner edge at the coast,
// outer edge further out, turquoise and semi-transparent so the sea
// reads shallow near the sand and deep blue beyond it. Same wobble
// as the island fan, so it hugs the beach instead of cutting a
// perfect circle through it.
function shallowRing(isle, inner, outer, y) {
  const positions = [];
  const indices = [];
  const uvs = [];
  const N = 28;
  for (let i = 0; i < N; i++) {
    const ang = (i / N) * Math.PI * 2;
    const rIn = islandRadiusAt(isle, ang) * inner;
    const rOut = islandRadiusAt(isle, ang) * outer;
    positions.push(
      isle.cx + Math.cos(ang) * rIn, y, isle.cz + Math.sin(ang) * rIn,
      isle.cx + Math.cos(ang) * rOut, y, isle.cz + Math.sin(ang) * rOut,
    );
    uvs.push(0, 0, 1, 0);
    if (i > 0) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const a = (N - 1) * 2;
  indices.push(a, a + 1, 0, a + 1, 1, 0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
    color: 0x4fc3d9, transparent: true, opacity: 0.5,
  }));
}

// A flat fan: centre + 28 rim points following the island's wobble, so
// the drawn coast is the same coast the ground-height check uses.
// Planar UVs across the island, so a ground texture tiles over it.
function fanMesh(isle, scale, y, mat) {
  const positions = [isle.cx, y, isle.cz];
  const uvs = [0.5, 0.5];
  const indices = [];
  const N = 28;
  for (let i = 0; i < N; i++) {
    const ang = (i / N) * Math.PI * 2;
    const r = islandRadiusAt(isle, ang) * scale;
    positions.push(isle.cx + Math.cos(ang) * r, y, isle.cz + Math.sin(ang) * r);
    uvs.push(0.5 + (Math.cos(ang) * r) / (isle.radius * 2), 0.5 + (Math.sin(ang) * r) / (isle.radius * 2));
  }
  // Winding: (0, next, i) so the face normal points UP (+y) — the
  // fan is seen from above. (0, i, next) faces DOWN and the island
  // top is backface-culled from the chase camera: fields, runway and
  // trees float over open sea. Found by reading the cover shot.
  for (let i = 1; i <= N; i++) indices.push(0, (i % N) + 1, i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

// Mountains: true cones from the same numbers as the ground check,
// vertex-coloured — dark rock ribs running down the slope, pale
// strata bands across it, green vegetation low and along the ridge
// v6 volcanoes (reference B — Tropical Volcanoes): steep jungle
// cones, dark basalt ribs showing through deep green, NO snow, and
// the tallest peak carries a crater with a lava glow and a smoke
// column. The silhouette is displaced INWARD only, so the drawn rock
// never sticks out past the physical cone the plane flies against.
// The crater dips BELOW the physical peak, so the visual stays
// conservative (safe) against the collision height.
// v7 (Fiqih: "kenapa belum 3D seperti referensi?"): the v6 cone was
// a smooth green pyramid — 32x8 segments, weak displacement, and
// 90% uniform green up to f=0.65, with NO shadows anywhere. Now:
// 48x14 segments, three ridge harmonics carving up to 35% inward
// (craggy silhouette), rock dominating above f~0.5 with dark gullies
// (green only low, like reference B), a foothill skirt so the volcano
// sits IN the landscape, and real cast shadows.
function buildMountains() {
  for (const m of worldGame.mountainList) {
    const baseY = islandHeightAt(m.x, m.z);
    buildCone(m, baseY, 1.0, 1.0, true);
    // Foothill skirt: a wide, low cone at the base — the volcano's
    // apron spreading over the island. Visual only, and it hugs the
    // ground where the course never flies low. 1.3 -> 1.2 (v7): the
    // wider apron swallowed the Home river at M2, so the volcano
    // visibly blocked the flow.
    buildCone(m, baseY, 1.2, 0.35, false);
    // v7: every mountain is a volcano (the physics in terrain.js
    // already treats all four with the crater profile). The old
    // >= 450 gate left M2 (400 m, the NEAREST volcano on the cover)
    // and M4 (420 m) on the old pointy flat-top cone — no crater,
    // no lava, no smoke — while the physics had a crater. That is
    // why Fiqih's close-up still showed a sharp peak after the
    // crater was widened: the widening never applied to this one.
    if (m.height >= 350) buildSmoke(m, baseY);
  }
}

function buildCone(m, baseY, baseScale, heightScale, isMain) {
  const base = m.base * baseScale;
  const height = m.height * heightScale;
  const isVolcano = isMain && m.height >= 350; // v7: all four mountains (see above)
  const h0 = Math.abs(Math.sin(m.x * 12.9898 + m.z * 78.233) * 43758.5453) % 1;
  // Height profile: the volcano uses the shared concave profile with
  // its crater bowl (terrain.js volcanoHeightAt — the ground check
  // flies against the same numbers, plus 10 m safety). Other cones
  // and the skirt use the plain concave flank with a flat summit
  // (no needle point): the top is a small plateau, not a spike.
  const profH = (u) => {
    if (isVolcano) return volcanoHeightAt({ base, height }, u * base);
    return height * Math.pow(1 - Math.max(u, 0.07), 0.65);
  };
  // Rings from the summit (u=0.07) to the foot (u=1), denser near
  // the rim so the crater lip reads. The centre vertex is the bowl
  // floor (volcano) or the flat summit.
  const ringU = [0.07, 0.14, 0.21, VOLCANO_RIM_U, 0.34, 0.42, 0.5, 0.58, 0.66, 0.74, 0.82, 0.9, 0.96, 1.0];
  const SEG = 64;
  const positions = [m.x, baseY + profH(0), m.z];
  const vertU = [0]; // ring u per vertex — the crater test must use
  // the UNDISPLACED ring, not the displaced radius (the ridge
  // displacement pulls rim vertices inward, past the crater line).
  const ringStart = [0];
  for (const u of ringU) {
    ringStart.push(positions.length / 3);
    const y = baseY + profH(u);
    const f = (y - baseY) / height;
    for (let j = 0; j < SEG; j++) {
      const ang = (j / SEG) * Math.PI * 2;
      // Three ridge harmonics: broad ribs, mid crags, fine teeth.
      // Inward only (k <= 1): the drawn rock never leaves the
      // physical surface. Damped inside the crater bowl — a bowl is
      // smooth rock, not a wavy one.
      const ridge = 0.5 + 0.5 * Math.sin(ang * 6 + h0 * 40 + f * 4);
      const crag = 0.5 + 0.5 * Math.sin(ang * 13 + h0 * 17 + f * 9);
      const teeth = 0.5 + 0.5 * Math.sin(ang * 27 + h0 * 61 + f * 14);
      const damp = isVolcano && u < VOLCANO_RIM_U ? u / VOLCANO_RIM_U : 1;
      const k = 1 - (0.22 * ridge + 0.10 * crag + 0.05 * teeth) * (0.55 + 0.45 * f) * damp;
      const r = u * base * k;
      positions.push(m.x + Math.cos(ang) * r, y, m.z + Math.sin(ang) * r);
      vertU.push(u);
    }
  }
  const indices = [];
  // Centre fan (faces up — into the bowl, or the flat summit).
  for (let j = 0; j < SEG; j++) {
    indices.push(0, ringStart[1] + ((j + 1) % SEG), ringStart[1] + j);
  }
  // Flank quads, rings ordered top -> foot.
  for (let i = 1; i < ringU.length; i++) {
    const a = ringStart[i];
    const b = ringStart[i + 1];
    for (let j = 0; j < SEG; j++) {
      const j1 = (j + 1) % SEG;
      indices.push(a + j, a + j1, b + j1, a + j, b + j1, b + j);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const dark = [0.34, 0.35, 0.38]; // v8: blue-grey, not warm grey
  const light = [0.62, 0.55, 0.45]; // v8: warmer sunlit rock
  const leaf = [0.20, 0.40, 0.15];
  const craterDark = [0.12, 0.10, 0.09];
  const lava = [0.85, 0.32, 0.08];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const f = (y - baseY) / height; // 0 base -> ~0.75 rim (v7: wider crater)
    const ang = Math.atan2(z - m.z, x - m.x);
    // u of this vertex, from its ring (see vertU above).
    const u = vertU[i];
    // Dark basalt ribs (shadowed gullies) + faint horizontal strata.
    // v7 pass 2: the first pass made the rock too dark — the far
    // volcano read as a black triangle. Shade floor 0.55 -> 0.72
    // and brighter rock, so the shadow side stays rock, not ink.
    const rib = 0.5 + 0.5 * Math.sin(ang * 7 + h0 * 31);
    const band = 0.92 + 0.08 * Math.sin(f * 22 + h0 * 5);
    const shade = (0.72 + 0.28 * rib) * band;
    let c = dark.map((v, k) => lerp(v, light[k], f) * shade);
    // v8 (bedah RORTOS): gully shadows go COOL BLUE like the snow
    // shadows in the reference — warm rock in the light, blue steel
    // in the shade. The blend follows the rib shadow (deep gully =
    // more blue), so the volcano reads in two temperatures.
    const cool = [0.30, 0.38, 0.48];
    const coolW = (1 - rib) * 0.45;
    c = c.map((v, k) => lerp(v, cool[k], coolW));
    // Jungle vegetation: the first pass pulled the green too low
    // and the volcano came out bare grey rock — reference B is a
    // LUSH green volcano with rock ribs showing through, not a grey
    // pyramid. Green strong below f=0.45, fading out by f=0.75,
    // and along the ridge crests up to f=0.65. The skirt cone is
    // almost all green (it is the jungle apron).
    const ridge = 0.5 + 0.5 * Math.sin(ang * 6 + h0 * 40 + f * 4);
    let veg = isMain
      ? Math.max((0.75 - f) / 0.75, 0) * 0.9 + (ridge > 0.7 && f < 0.65 ? 0.35 : 0)
      : 0.95;
    const vw = Math.min(veg, 0.95);
    c = c.map((v, k) => lerp(v, leaf[k], vw));
    // Crater interior: the bowl shades dark, with a lava POOL at
    // its bottom (centre vertex + first rings, not a single point —
    // Fiqih: kawah berapi diperbesar) and a hotter core at the very
    // centre.
    if (isVolcano && u < VOLCANO_RIM_U) {
      c = craterDark;
      if (u < 0.15) c = lava;
      if (i === 0) c = [1.0, 0.55, 0.18];
    }
    // v9 (bedah golden hour): lava FLOWS down the flanks — the
    // reference volcano's lava is visible from the chase view as
    // glowing rivers cutting through the green, not hidden in the
    // bowl. Three flows per volcano, seated in the gullies (where
    // the rib shadow is deepest: sin(ang*7 + h0*31) = -1), from
    // just below the rim (f=0.72) to the foot (f=0.12). Hotter
    // near the crater, cooler toward the foot. Applied AFTER the
    // vegetation blend, so the lava cuts through the jungle like
    // the reference. Visual only — the ground check never sees it.
    if (isVolcano && f > 0.12 && f < 0.72) {
      let dFlow = Infinity;
      for (let k = 0; k < 3; k++) {
        const fa = (3 * Math.PI / 2 - h0 * 31 + k * Math.PI * 2) / 7;
        let d = Math.abs(ang - fa) % (Math.PI * 2);
        if (d > Math.PI) d = Math.PI * 2 - d;
        if (d < dFlow) dFlow = d;
      }
      if (dFlow < 0.09) {
        const t = (f - 0.12) / 0.6; // 0 foot -> 1 rim
        c = [lerp(1.0, 0.95, t), lerp(0.5, 0.28, t), lerp(0.12, 0.05, t)];
      }
    }
    colours[i * 3] = c[0];
    colours[i * 3 + 1] = c[1];
    colours[i * 3 + 2] = c[2];
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
    vertexColors: true, flatShading: true,
  }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

// A waterfall on the far volcano's north face (v9, bedah golden
// hour): the reference's cliffs pour white water into mist. One
// ribbon of white water down the cone from just under the crater
// lip to the foot, plus a mist puff at its base. Visual only —
// the flight model never sees it, and it stands on M3's flank
// ~1 km south of the final approach, clear of every ring and
// runway. The ribbon rides 6 m outside the undisplaced cone, so
// the inward ridge displacement can never swallow it.
function buildWaterfall() {
  const m = worldGame.mountainList.find((mm) => mm.x > 2000);
  if (!m) return;
  const baseY = islandHeightAt(m.x, m.z);
  const ang = Math.PI / 2; // NORTH face, toward the course — v9
  // probe fix: -PI/2 put it on the south face, hidden behind the
  // volcano from every camera; +Z is north (heading 180 = -Z = south)
  const halfW = 0.035;
  const pos = [];
  const idx = [];
  const steps = [];
  for (let u = 0.38; u <= 0.951; u += 0.05) {
    const r = u * m.base + 6;
    const y = baseY + volcanoHeightAt(m, u * m.base) + 1;
    steps.push([u, r, y]);
  }
  for (const [u, r, y] of steps) {
    for (const da of [-halfW, halfW]) {
      const a = ang + da;
      pos.push(m.x + Math.cos(a) * r, y, m.z + Math.sin(a) * r);
    }
  }
  for (let i = 0; i < steps.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
    color: 0xe8f4f8, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
  }));
  scene.add(mesh);
  // Mist at the base: a static soft puff (drift 0, so the cloud
  // loop holds it in place and warms it gold at dusk).
  const tex = cloudTexture();
  const mat = new THREE.SpriteMaterial({
    map: tex, transparent: true, opacity: 0.5, depthWrite: false,
  });
  const mist = new THREE.Sprite(mat);
  const foot = steps[steps.length - 1];
  mist.scale.set(90, 45, 1);
  mist.position.set(m.x + Math.cos(ang) * foot[1], baseY + 18, m.z + Math.sin(ang) * foot[1]);
  mist.userData.baseX = mist.position.x;
  mist.userData.drift = 0;
  scene.add(mist);
  cloudSprites.push(mist);
}

function buildRunways() {
  for (const [key, rw] of Object.entries(RUNWAYS)) {
    const tex = runwayTexture(key === 'home' ? '09' : '27');
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(rw.length, rw.width),
      new THREE.MeshLambertMaterial({ map: tex }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = degToRad(rw.heading - 90);
    mesh.position.set(rw.cx, rw.thresholdAlt + 0.8, rw.cz);
    mesh.receiveShadow = true; // v7: the plane's shadow lands here
    scene.add(mesh);
  }
}

function buildBuoys() {
  const geo = new THREE.SphereGeometry(2.2, 10, 8);
  const mat = new THREE.MeshLambertMaterial({ color: 0xff5d3a });
  for (const b of worldGame.terrain.buoys) {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x, 0.5, b.z);
    scene.add(mesh);
    buoyMeshes.push(mesh);
  }
}

// A cumulus puff texture with REAL shading (Fiqih's reference: the
// golden-hour clouds): warm sunlit tops, bright white lobes, cool
// grey-lavender undersides and dark crevices between the lobes —
// not one flat white disc. Drawn as overlapping radial puffs, then
// a vertical light overlay (source-atop, so it only touches paint):
// gold on top fading out, lavender-grey rising from the bottom.
function cloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Back puffs first, darker and lower-alpha, so the front lobes sit
  // proud of them and the gaps read as shadowed crevices.
  const puffs = [
    [66, 160, 54, 0.55], [194, 156, 58, 0.45],
    [128, 152, 76, 0.2], [98, 102, 40, 0.05], [164, 96, 44, 0.1],
    [128, 72, 36, 0.0],
  ];
  for (const [x, y, r, sh] of puffs) {
    const g = ctx.createRadialGradient(x, y - r * 0.3, 2, x, y, r);
    g.addColorStop(0, `rgba(255,242,214,${0.95 - sh * 0.3})`);
    g.addColorStop(0.55, `rgba(255,255,255,${0.7 - sh * 0.25})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crevice shade: soft lavender-grey blobs low between the lobes.
  for (const [x, y, r] of [[100, 168, 26], [158, 170, 28], [128, 120, 22]]) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, 'rgba(140,132,170,0.35)');
    g.addColorStop(1, 'rgba(140,132,170,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Sunlight from above: warm gold on top, cool lavender underneath.
  ctx.globalCompositeOperation = 'source-atop';
  const light = ctx.createLinearGradient(0, 20, 0, 236);
  light.addColorStop(0, 'rgba(255,214,150,0.5)');
  light.addColorStop(0.45, 'rgba(255,255,255,0)');
  light.addColorStop(1, 'rgba(120,115,160,0.45)');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 256, 256);
  ctx.globalCompositeOperation = 'source-over';
  return new THREE.CanvasTexture(c);
}

function buildClouds() {
  const tex = cloudTexture();
  const shadowGeo = new THREE.CircleGeometry(1, 20);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x14283c, transparent: true, opacity: 0.10, depthWrite: false,
  });
  for (const c of worldGame.terrain.clouds) {
    // One shared material per cloud, so the per-frame warm tint
    // touches it once per puff (same value, harmless).
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0.9, depthWrite: false,
    });
    // Four puffs per cloud: a wide main body, two shoulders, and a
    // top lobe, so the cloud towers like the reference instead of
    // lying flat.
    const puffs = [
      { dx: 0, dy: 0, w: 2.2, h: 0.95 },
      { dx: -0.55, dy: 0.1, w: 1.3, h: 0.7 },
      { dx: 0.55, dy: 0.08, w: 1.4, h: 0.75 },
      { dx: 0, dy: 0.38, w: 1.1, h: 0.7 },
    ];
    for (const p of puffs) {
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(c.r * p.w, c.r * p.h, 1);
      sprite.position.set(c.x + p.dx * c.r, c.y + p.dy * c.r, c.z);
      sprite.userData.baseX = c.x + p.dx * c.r;
      sprite.userData.drift = 8;
      scene.add(sprite);
      cloudSprites.push(sprite);
    }
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(c.r * 1.15, c.r * 0.6, 1);
    shadow.position.set(c.x, 1, c.z);
    shadow.userData.baseX = c.x;
    scene.add(shadow);
    cloudShadows.push(shadow);
  }
  // Distant cloud bank (mockup): a few very wide, faint masses near
  // the horizon that drift slowly and never get in the way.
  const bank = makeRandom(20261126);
  for (let i = 0; i < 5; i++) {
    const bx = bank.range(-3500, 5200);
    const bz = bank.range(-3200, 3200);
    const br = bank.range(500, 750);
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0.4, depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(br * 2.6, br * 0.5, 1);
    sprite.position.set(bx, bank.range(480, 560), bz);
    sprite.userData.baseX = bx;
    sprite.userData.drift = 2;
    scene.add(sprite);
    cloudSprites.push(sprite);
  }
  // v9 (bedah golden hour): valley mist — low, soft, slow sprites
  // drifting over the sea channels and against the volcano feet,
  // NOT in the sky. The reference's depth comes from mist IN the
  // valleys; our clouds all lived above the hills. Mist joins
  // cloudSprites, so it drifts slowly and warms gold at dusk for
  // free. Positions are seeded water/valley spots, clear of the
  // runways and the ring legs (the course flies at 100+ ft over
  // the islands; the mist sits at 45-85 m over open water).
  const mistSpots = [
    // South sea, wide open water below the home island.
    [-800, -2000, 420], [400, -2300, 500], [1600, -2100, 380],
    [2600, -2400, 460], [-1600, -1700, 360],
    // North channel between Home and Palm Islet.
    [900, 500, 340], [1400, 900, 300],
    // East sea beyond the far island.
    [4800, -1400, 480], [4400, -300, 400],
    // Against M3's foot (far island volcano), like the reference.
    [2750, -1550, 260], [3200, -1650, 300],
  ];
  const mistRng = makeRandom(20261126);
  for (const [mx, mz, mr] of mistSpots) {
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0.5, depthWrite: false, // v9 fix: 0.32 terlalu tipis, tak terbaca di cover
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(mr * 3.0, mr * 0.5, 1);
    sprite.position.set(mx, mistRng.range(50, 90), mz);
    sprite.userData.baseX = mx;
    sprite.userData.drift = 2.5;
    scene.add(sprite);
    cloudSprites.push(sprite);
  }
}

// Volcano smoke (v6, reference B): a column of grey puffs rising from
// the crater, drifting with the wind and fading as it climbs — five
// puffs at staggered heights, so the column never breaks. The smoke
// reuses the cloud puff texture with a grey tint.
function buildSmoke(m, baseY) {
  const tex = cloudTexture();
  // v7: the smoke rises from the crater RIM, not from 92% of a
  // cone that no longer exists — the rim is at the shared profile's
  // crater radius. Fiqih: asap diperbesar agar gunung terlihat
  // hidup — 8 puffs (was 5), bigger, taller column (200 m, was
  // 140), thicker, so the column reads from the chase view.
  const craterY = baseY + volcanoHeightAt(m, VOLCANO_RIM_U * m.base);
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0.6, depthWrite: false,
      color: 0x82828a,
    });
    const sprite = new THREE.Sprite(mat);
    const r = 30 + i * 9;
    sprite.scale.set(r * 1.8, r * 1.1, 1);
    sprite.position.set(m.x, craterY + i * 32, m.z);
    sprite.userData.baseX = m.x;
    sprite.userData.baseY = craterY;
    sprite.userData.offset = i * 25;
    sprite.userData.rise = 5 + i * 0.7;
    scene.add(sprite);
    smokeSprites.push(sprite);
  }
}

// Rivers (v6, reference B — Dense Jungle & River): a flat ribbon
// laid 0.4 m above the ground along a fixed winding path, one per
// big island. Both paths are routed clear of the runways (nearest
// approach 58 m) and of every mountain cone; the ribbon follows the
// real ground height, so it never floats or sinks. Visual only —
// the flight model never sees water.
// v7: the v6 river was a thin flat blue line — a painted stripe, not
// water. Now it has sandy banks (a wider pale ribbon under the
// water) and a darker centre channel, so it reads as a river with
// depth instead of a blue crayon line.
function buildRivers() {
  const waterMat = new THREE.MeshLambertMaterial({ color: 0x3a90d9, transparent: true, opacity: 0.92 });
  const bankMat = new THREE.MeshLambertMaterial({ color: 0xd9c48a, transparent: true, opacity: 0.9 });
  const deepMat = new THREE.MeshLambertMaterial({ color: 0x1e6fb8, transparent: true, opacity: 0.95 });
  const paths = [
    // Home island: west coast -> south of the runway -> east coast.
    [[-1400, 500], [-900, 300], [-400, 450], [100, 350], [600, 150], [1000, -100], [1350, -350]],
    // Far island: north-west -> south of Runway 27 -> east coast.
    [[2450, -350], [2750, -480], [3100, -600], [3450, -720], [3850, -820], [4200, -920], [4500, -1000]],
  ];
  const ribbon = (pts, halfW, lift, mat) => {
    const pos = [];
    const idx = [];
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      const [px, pz] = pts[Math.max(0, i - 1)];
      const [nx, nz] = pts[Math.min(pts.length - 1, i + 1)];
      let dx = nx - px;
      let dz = nz - pz;
      const dl = Math.hypot(dx, dz) || 1;
      dx /= dl;
      dz /= dl;
      const y = groundHeightAt(x, z) + lift;
      pos.push(x - dz * halfW, y, z + dx * halfW, x + dz * halfW, y, z - dx * halfW);
      if (i > 0) {
        const a = (i - 1) * 2;
        // Winding faces UP (the first pass faced down and the river
        // was backface-culled from the chase camera — invisible).
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  for (const path of paths) {
    // Sample the polyline every ~40 m.
    const pts = [];
    for (let i = 0; i < path.length - 1; i++) {
      const [x1, z1] = path[i];
      const [x2, z2] = path[i + 1];
      const len = Math.hypot(x2 - x1, z2 - z1);
      const n = Math.max(1, Math.round(len / 40));
      for (let j = 0; j < n; j++) {
        const t = j / n;
        pts.push([x1 + (x2 - x1) * t, z1 + (z2 - z1) * t]);
      }
    }
    pts.push(path[path.length - 1]);
    // Banks first (widest, lowest), water over them, deep channel last.
    ribbon(pts, 22, 0.4, bankMat);
    ribbon(pts, 16, 0.8, waterMat);
    ribbon(pts, 8, 1.0, deepMat);
  }
}

// The courier plane, built from primitives: a striped ellipsoid body,
// extruded wings with rounded tips, a glossy canopy, a spinning prop
// and gear. Forward is +Z, so heading maps straight onto rotation.y.
function buildPlane() {
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  // v6 seaplane (Fiqih: reference B, BLUE, star on the wings): solid
  // courier blue, white nose, star-spangled high wing, floats instead
  // of wheels. The old red/cream striped HR-01 is retired.
  // v8 (bedah RORTOS): glossy clearcoat paint, not flat matte —
  // a specular highlight on the roof and nose, like the reference
  // plane's sunlit crown. The fuselage carries the painted swoosh
  // (fuselageTexture); tail and fin keep the plain glossy blue.
  const bodyMat = new THREE.MeshPhongMaterial({
    map: fuselageTexture(), shininess: 60, specular: 0x88bbff,
  });
  const blueMat = new THREE.MeshPhongMaterial({
    color: 0x2f7fe0, shininess: 60, specular: 0x88bbff,
  });
  const whiteMat = new THREE.MeshPhongMaterial({
    color: 0xf2f5f7, shininess: 50, specular: 0xffffff,
  });
  const floatMat = new THREE.MeshPhongMaterial({
    color: 0x2c4a6b, shininess: 40, specular: 0x557799,
  });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x26313d });

  // Fuselage: a blue ellipsoid, wearing the swoosh.
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), bodyMat);
  body.scale.set(0.62, 0.62, 2.4);
  group.add(body);
  // Nose cap, white.
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 12), whiteMat);
  nose.scale.set(1, 1, 0.5);
  nose.position.set(0, 0, 2.15);
  group.add(nose);

  // Main wings: extruded planform with rounded tips, blue with a
  // white star on each half — mounted HIGH, seaplane style, above
  // the cabin roof.
  const wingGeo = wingGeometry(3.85, 0.78, 0.30);
  const wing = new THREE.Mesh(wingGeo, new THREE.MeshLambertMaterial({ map: wingStarTexture() }));
  wing.position.set(0, 0.52, 0.15);
  group.add(wing);
  // Tailplane and fin, solid blue.
  const tailGeo = wingGeometry(1.35, 0.45, 0.16);
  const tail = new THREE.Mesh(tailGeo, blueMat);
  tail.position.set(0, 0.12, -2.0);
  group.add(tail);
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.85, 0);
  finShape.quadraticCurveTo(-0.7, 0.9, -0.15, 1.25);
  finShape.quadraticCurveTo(0.1, 1.35, 0.3, 1.1);
  finShape.lineTo(0.85, 0);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.14, bevelEnabled: false });
  finGeo.rotateY(Math.PI / 2);
  finGeo.translate(0.07, 0, 0);
  const fin = new THREE.Mesh(finGeo, blueMat);
  fin.position.set(0, 0.25, -2.15);
  group.add(fin);

  // Canopy: dark tinted glass (v8 — the reference windows are
  // near-black with a hard specular highlight, not pale blue).
  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.55, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhongMaterial({
      color: 0x22384a, shininess: 160, specular: 0xffffff,
      transparent: true, opacity: 0.9,
    }),
  );
  canopy.scale.set(0.85, 0.75, 1.7);
  canopy.position.set(0, 0.32, 0.85);
  group.add(canopy);

  // Prop: a blur disc plus two blades that spin with the engine.
  // v8: the disc is stronger and the blades semi-transparent, so
  // the blur reads like the reference's spinning prop, not a
  // pair of stiff paddles.
  const prop = new THREE.Group();
  prop.position.set(0, 0, 2.5);
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.15, 24),
    new THREE.MeshBasicMaterial({
      color: 0x26313d, transparent: true, opacity: 0.24, side: THREE.DoubleSide,
    }),
  );
  prop.add(disc);
  propBlades = new THREE.Group();
  const bladeMat = new THREE.MeshLambertMaterial({
    color: 0x26313d, transparent: true, opacity: 0.55,
  });
  const bladeGeo = new THREE.BoxGeometry(0.16, 2.2, 0.05);
  const blade1 = new THREE.Mesh(bladeGeo, bladeMat);
  const blade2 = new THREE.Mesh(bladeGeo, bladeMat);
  blade2.rotation.z = Math.PI / 2;
  propBlades.add(blade1, blade2);
  prop.add(propBlades);
  group.add(prop);

  // Floats: two pontoons under the fuselage on short struts, plus a
  // small tail float — she is a seaplane now, so the wheels are gone.
  const floatGeo = new THREE.SphereGeometry(1, 16, 12);
  for (const side of [-1, 1]) {
    const pontoon = new THREE.Mesh(floatGeo, floatMat);
    pontoon.scale.set(0.30, 0.30, 1.8);
    pontoon.position.set(side * 0.55, -1.05, 0.5);
    group.add(pontoon);
    const strutGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.6, 6);
    for (const sz of [1.1, -0.1]) {
      const strut = new THREE.Mesh(strutGeo, darkMat);
      strut.position.set(side * 0.55, -0.72, sz);
      group.add(strut);
    }
  }
  const tailFloat = new THREE.Mesh(floatGeo, floatMat);
  tailFloat.scale.set(0.14, 0.14, 0.55);
  tailFloat.position.set(0, -0.5, -2.0);
  group.add(tailFloat);

  // Nav lights: red port, green starboard, blinking white tail —
  // up on the high wingtips now.
  const lightGeo = new THREE.SphereGeometry(0.09, 8, 6);
  const port = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xff4d4d }));
  port.position.set(-3.7, 0.55, 0.1);
  group.add(port);
  const starboard = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0x39ff88 }));
  starboard.position.set(3.7, 0.55, 0.1);
  group.add(starboard);
  tailLight = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  tailLight.position.set(0, 0.25, -2.45);
  group.add(tailLight);
  return group;
}

// A wing planform: rounded tips, extruded thin, chord along Z after the
// rotation. UVs are remapped into 0..1 across the span and chord so the
// stripe texture lands exactly on it.
function wingGeometry(halfSpan, halfChord, thick) {
  const s = new THREE.Shape();
  s.moveTo(-0.5, -halfChord);
  s.quadraticCurveTo(-halfSpan * 0.68, -halfChord, -halfSpan + 0.3, -halfChord * 0.45);
  s.quadraticCurveTo(-halfSpan - 0.15, -0.1, -halfSpan + 0.3, halfChord * 0.32);
  s.quadraticCurveTo(-halfSpan * 0.68, halfChord, -0.5, halfChord);
  s.lineTo(0.5, halfChord);
  s.quadraticCurveTo(halfSpan * 0.68, halfChord, halfSpan - 0.3, halfChord * 0.32);
  s.quadraticCurveTo(halfSpan + 0.15, -0.1, halfSpan - 0.3, -halfChord * 0.45);
  s.quadraticCurveTo(halfSpan * 0.68, -halfChord, 0.5, -halfChord);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thick / 2, 0);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + halfSpan + 0.15) / (2 * halfSpan + 0.3),
      (pos.getZ(i) + halfChord) / (2 * halfChord));
  }
  uv.needsUpdate = true;
  return geo;
}

function buildRings(game) {
  while (ringsGroup.children.length) ringsGroup.remove(ringsGroup.children[0]);
  const rings = game.mission.rings;
  rings.forEach((ring, i) => {
    const g = new THREE.Group();
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(ring.radius, 3.4, 12, 40),
      new THREE.MeshBasicMaterial({ color: 0xffb02e }),
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(ring.radius, 7, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.25 }),
    );
    g.add(torus, halo);
    g.userData.torus = torus;
    g.userData.halo = halo;
    g.userData.ring = ring;
    g.position.set(ring.x, ring.alt * 0.3048, ring.z);
    // Face the next ring (or the runway for the last one): the hoop
    // stands across the line of flight, not flat to the camera.
    const next = rings[i + 1] || null;
    const tx = next ? next.x : game.mission.destination.cx;
    const tz = next ? next.z : game.mission.destination.cz;
    const ta = next ? next.alt * 0.3048 : game.mission.destination.thresholdAlt;
    g.lookAt(tx, ta, tz);
    ringsGroup.add(g);
  });
  builtMission = game.mission;
}

function paintSky(warmth) {
  const sky = skyColours(warmth);
  const g = skyCtx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, sky.top);
  g.addColorStop(0.45, sky.mid);
  g.addColorStop(0.62, sky.low);
  g.addColorStop(1, sky.low);
  skyCtx.fillStyle = g;
  skyCtx.fillRect(0, 0, 1024, 256);
  // v7: distant ridge silhouettes on the horizon (reference C's
  // misty ridges) — painted into the sky panorama, not geometry, so
  // they can never collide with the plane. Two hazy layers, periodic
  // sines so the wrap around the sphere is seamless. Their colour
  // follows the warmth, so dawn ridges glow warm like the sky.
  const ridge = (baseY, amp, col, seed) => {
    skyCtx.fillStyle = col;
    skyCtx.beginPath();
    skyCtx.moveTo(0, 256);
    for (let x = 0; x <= 1024; x += 16) {
      const t = x / 1024;
      const y = baseY
        - amp * (0.55 + 0.45 * Math.sin(t * Math.PI * 2 * 3 + seed))
        - amp * 0.5 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 7 + seed * 2.7))
        - amp * 0.3 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 13 + seed * 5.1));
      skyCtx.lineTo(x, y);
    }
    skyCtx.lineTo(1024, 256);
    skyCtx.closePath();
    skyCtx.fill();
  };
  // Pass 3: the first ridges were far too tall (up to 43 px of a
  // 159 px sky) and, with the NaN colour bug, solid black — a black
  // mesa on the horizon. Now gentle (8/14 px) and barely darker
  // than the horizon haze, so they read as distant ridges.
  ridge(159, 8, darken(sky.low, 0.08), 1.3); // far layer, hazier
  ridge(159, 14, darken(sky.low, 0.16), 4.1); // near layer, darker
  skyTex.needsUpdate = true;
  lastSkyWarmth = warmth;
}

// A subtle wave texture for the sea: short light streaks on white
// (the material colour multiplies it, so the sea stays blue with a
// faint moving-water grain instead of one flat sheet).
function seaTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  const rng = makeRandom(20261126);
  for (let i = 0; i < 260; i++) {
    const x = rng.range(0, 256);
    const y = rng.range(0, 256);
    const len = rng.range(8, 34);
    const a = rng.range(0.04, 0.12);
    ctx.strokeStyle = rng.range(0, 1) > 0.5
      ? `rgba(255,255,255,${a})`
      : `rgba(120,170,200,${a})`;
    ctx.lineWidth = rng.range(1, 2.5);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + rng.range(-3, 3));
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function drawWorld(game, w, h) {
  if (!renderer) return;
  if (w !== lastW || h !== lastH) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    lastW = w;
    lastH = h;
  }
  const plane = game.plane;
  const hour = currentHour(game);
  const sun = sunFor(hour);
  const sunRgb = mixRgb('#fff3c4', '#ff8c2e', sun.warmth);
  if (Math.abs(sun.warmth - lastSkyWarmth) > 0.02) {
    paintSky(sun.warmth);
    const sky = skyColours(sun.warmth);
    scene.fog.color.set(sky.low);
    hemi.color.set(sky.mid);
    hemi.groundColor.set(sun.warmth > 0.4 ? 0x8a6a4a : 0x4a6b3a);
    // At dawn/dusk the low sun lights one side only — the sky itself
    // is the fill light, so the hemisphere gets stronger with warmth.
    // At midday it stays 0.95 and the cover keeps its contrast.
    hemi.intensity = 0.95 + sun.warmth * 0.55;
    sunLight.color.set(`rgb(${sunRgb[0]},${sunRgb[1]},${sunRgb[2]})`);
    sunLight.intensity = 1.25 - sun.warmth * 0.35;
  }
  const dir = sunDir(sun);
  const planePos = new THREE.Vector3(plane.x, plane.alt * 0.3048, plane.z);
  sunSprite.position.copy(planePos).addScaledVector(dir, 8000);
  sunSprite.material.color.set(`rgb(${sunRgb[0]},${sunRgb[1]},${sunRgb[2]})`);
  sunLight.position.copy(planePos).addScaledVector(dir, 1500);
  sunLight.target.position.copy(planePos);
  skyMesh.position.copy(camera.position);

  // Chase camera: 20 m behind, 6.5 m up, looking 60 m ahead, rolled
  // with the smoothed bank like the old 2D camera. Shake rides on the
  // camera, never on the flight model.
  const fwd = new THREE.Vector3(Math.sin(degToRad(plane.heading)), 0, Math.cos(degToRad(plane.heading)));
  const shake = game.trauma * game.trauma;
  camera.position.copy(planePos).addScaledVector(fwd, -20);
  camera.position.y += 6.5;
  camera.position.x += 0.6 * shake * Math.sin(game.time * 31);
  camera.position.y += 0.4 * shake * Math.sin(game.time * 47);
  const look = planePos.clone().addScaledVector(fwd, 60);
  look.y += 2 + game.camPitch * 1.4;
  camera.lookAt(look);
  camera.rotateZ(-degToRad(game.camBank * 0.55));

  // The plane herself.
  planeGroup.position.copy(planePos);
  planeGroup.rotation.y = degToRad(plane.heading);
  planeGroup.rotation.x = -degToRad(plane.pitch);
  planeGroup.rotation.z = degToRad(plane.bank);
  propBlades.rotation.z = plane.propAngle;
  tailLight.visible = Math.sin(game.time * 4) > 0;

  // Rings: rebuild when the mission changes, pulse, dim the passed ones.
  if (game.mission !== builtMission) buildRings(game);
  for (const g of ringsGroup.children) {
    const ring = g.userData.ring;
    const pulse = 1 + Math.sin(game.time * 3 + ring.x * 0.01) * 0.05;
    g.scale.setScalar(pulse);
    if (ring.passed && !g.userData.done) {
      g.userData.done = true;
      g.userData.torus.material.color.set(0x7dff9a);
      g.userData.torus.material.transparent = true;
      g.userData.torus.material.opacity = 0.3;
      g.userData.halo.material.opacity = 0.06;
    }
  }

  // Clouds drift with the wind (8 m/s) and warm with the low sun; their
  // shadows slide across the sea below them.
  const tint = sun.warmth > 0.4 ? 'rgb(255,214,170)' : 'rgb(255,255,255)';
  for (const sprite of cloudSprites) {
    sprite.position.x = sprite.userData.baseX + game.time * (sprite.userData.drift ?? 8);
    sprite.material.color.set(tint);
  }
  for (const shadow of cloudShadows) {
    shadow.position.x = shadow.userData.baseX + game.time * 8;
  }
  // Volcano smoke rises from the crater, drifts with the wind, and
  // fades as it climbs; each puff loops back to the crater so the
  // column never breaks. Column height 200 m (was 140), matching
  // the 8-puff buildSmoke.
  for (const sprite of smokeSprites) {
    const h = (game.time * sprite.userData.rise + sprite.userData.offset) % 200;
    sprite.position.y = sprite.userData.baseY + h;
    sprite.position.x = sprite.userData.baseX + game.time * 8 + Math.sin(game.time * 0.4 + sprite.userData.offset) * 6;
    sprite.material.opacity = 0.6 * (1 - h / 220);
  }
  for (const buoy of buoyMeshes) {
    buoy.position.y = 0.5 + Math.sin(game.time * 1.5 + buoy.position.x * 0.05) * 1.5;
  }

  renderer.render(scene, camera);
}
