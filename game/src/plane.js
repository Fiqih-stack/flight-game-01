// The courier plane: one flight model, honest about speed, climb, stall,
// fuel and damage. The same numbers drive the HUD, the sound and the
// landing judgement, so what the player sees is what the plane does.
import { CONFIG } from './config.js';
import { clamp, wrapAngle, degToRad } from './random.js';
import { groundHeightAt } from './terrain.js';

export function makePlane(mission, runway) {
  // Start on the DEPARTURE runway itself, lined up, ready to roll:
  // 350 m back from its centre along the runway heading. (The old code
  // always started on the home runway, so sortie 2 — which departs the
  // far island — began at the wrong field, flying away from its rings.)
  const rad = degToRad(mission.startHeading);
  const x = runway.cx - Math.sin(rad) * 350;
  const z = runway.cz - Math.cos(rad) * 350;
  return {
    x,
    z,
    // Sit ON the runway, not above it or under it: the altitude comes
    // from the ground under the wheels. (The old fixed +62 ft put the
    // plane 15 ft UNDER the far runway's ground, and the ground
    // friction then zeroed its speed every frame — takeoff from the
    // far island was impossible.)
    alt: groundHeightAt(x, z) / 0.3048 + 2,
    heading: mission.startHeading,
    speed: 0,
    pitch: 0,
    bank: 0,
    throttle: 0,
    fuel: mission.fuel,
    damage: 0,
    verticalSpeed: 0,
    onGround: true,
    airborne: false,
    gearDown: true,
    flaps: 0,
    propAngle: 0,
    distanceFlown: 0,
  };
}

// Place the plane mid-air for a screenshot or a mission leg.
export function placePlane(plane, x, z, alt, heading, speed) {
  plane.x = x;
  plane.z = z;
  plane.alt = alt;
  plane.heading = heading;
  plane.speed = speed;
  plane.pitch = 0;
  plane.bank = 0;
  plane.throttle = 0.62;
  plane.onGround = false;
  plane.airborne = true;
}

export function updatePlane(plane, input, mission, dt) {
  const prevAlt = plane.alt;
  // Throttle: W / Up-throttle raises it, S lowers it. On the ground the
  // plane only rolls once the throttle is up. With empty tanks the
  // lever does nothing at all: the fuel cut bleeds the throttle at
  // 0.5/s, exactly the rate W adds it back, so without this gate a
  // player holding W flew forever on fumes.
  if (input.throttleUp && plane.fuel > 0) plane.throttle = clamp(plane.throttle + CONFIG.throttleStep * dt, 0, 1);
  if (input.throttleDown) plane.throttle = clamp(plane.throttle - CONFIG.throttleStep * dt, 0, 1);

  // Target speed follows the throttle; drag pulls back at high speed.
  const targetSpeed = CONFIG.minSpeed + plane.throttle * (CONFIG.maxSpeed - CONFIG.minSpeed);
  plane.speed += (targetSpeed - plane.speed) * clamp(dt * 0.55, 0, 1);
  if (!plane.airborne && plane.speed > 62) {
    plane.airborne = true;
    plane.onGround = false;
  }

  // Bank follows the stick; the heading follows the bank. A steep bank
  // turns fast and costs lift, so it needs speed to hold the turn.
  const bankTarget = input.roll * CONFIG.bankMax;
  plane.bank += (bankTarget - plane.bank) * clamp(dt * 3.2, 0, 1);
  const turnAuthority = clamp(plane.speed / 110, 0.25, 1);
  const turnRate = (plane.bank / CONFIG.bankMax) * CONFIG.turnRate * turnAuthority;
  plane.heading = wrapAngle(plane.heading + turnRate * dt);

  // Pitch follows the stick; climbing bleeds speed, diving gains it.
  const pitchTarget = input.pitch * CONFIG.pitchMax;
  plane.pitch += (pitchTarget - plane.pitch) * clamp(dt * 2.6, 0, 1);
  if (plane.pitch > 6) plane.speed -= plane.pitch * 0.35 * dt;
  if (plane.pitch < -6) plane.speed += -plane.pitch * 0.5 * dt;
  plane.speed = clamp(plane.speed, 0, CONFIG.maxSpeed + 12);

  // Stall: below stall speed with the nose up, the wing quits and she sinks.
  const stalled = plane.airborne && plane.speed < CONFIG.stallSpeed && plane.pitch > 2;
  let climb = 0;
  if (plane.airborne) {
    // Full stick is about 1,900 fpm: enough to climb, gentle enough to
    // flare. A stalled wing sinks hard instead. Pitch is positive nose-up,
    // so a positive pitch climbs.
    climb = plane.pitch * (plane.speed / 60) * 0.22;
    if (stalled) climb = -CONFIG.sinkRate * 1.9;
    if (plane.speed < CONFIG.stallSpeed) climb -= (CONFIG.stallSpeed - plane.speed) * 0.06;
    // Low power does not hold altitude: a low-throttle approach settles
    // gently onto the runway instead of floating level forever. It keys
    // off the throttle, not the speed, so a full-power takeoff never
    // sinks back onto the grass the moment she lifts off.
    if (plane.throttle < 0.45) climb -= (0.45 - plane.throttle) * 6;
    // Wind pushes the whole plane sideways; the crosswind sorties feel it.
    const windPush = mission.wind * dt * 0.9;
    plane.x += Math.sin(degToRad(plane.heading + 90)) * windPush * 0.12;
    plane.z += Math.cos(degToRad(plane.heading + 90)) * windPush * 0.12;
  }
  plane.alt += climb * dt * 3.28;
  plane.verticalSpeed = ((plane.alt - prevAlt) / Math.max(dt, 0.001)) * 60;

  // Move forward along the heading. Speed is knots: 1 kt = 0.514 m/s.
  const metres = plane.speed * 0.51444 * dt;
  plane.x += Math.sin(degToRad(plane.heading)) * metres;
  plane.z += Math.cos(degToRad(plane.heading)) * metres;
  plane.distanceFlown += metres;

  // Fuel: full throttle drinks, idle sips. Empty tanks mean a dead stick.
  const burn = plane.throttle > 0.85
    ? CONFIG.fuelBurnFull
    : plane.throttle > 0.3
      ? CONFIG.fuelBurnCruise
      : CONFIG.fuelBurnIdle;
  plane.fuel = Math.max(0, plane.fuel - burn * dt * 0.55);
  if (plane.fuel <= 0 && plane.throttle > 0) plane.throttle = Math.max(0, plane.throttle - dt * 0.5);

  // Ground: rolling, touchdown, or a strike.
  const groundM = groundHeightAt(plane.x, plane.z);
  const groundFt = groundM / 0.3048;
  plane.propAngle += dt * (4 + plane.throttle * 26);
  if (plane.alt <= groundFt + 2) {
    plane.alt = groundFt + 2;
    if (plane.airborne) {
      const sink = -plane.verticalSpeed;
      // A touchdown only counts if the plane is actually coming DOWN
      // (or too slow to fly). A fast, level plane at flying speed is
      // skimming the ground, not landing: without this the plane was
      // recaptured the same frame it lifted off, so holding W alone
      // rolled it along the runway at 138 kt forever instead of
      // taking off. A landing plane always sinks (throttle cut sinks
      // ~300 fpm on its own), so real touchdowns still count.
      if (sink > 30 || plane.speed < CONFIG.stallSpeed) {
        if (sink > 900 || plane.speed > CONFIG.landingMaxSpeed + 55) {
          plane.damage = 100;
        } else if (sink > CONFIG.landingMaxSink) {
          plane.damage = Math.min(100, plane.damage + CONFIG.damageHardLanding);
        }
        plane.airborne = false;
        plane.onGround = true;
        plane.pitch = 0;
        plane.bank *= 0.3;
      }
    }
    // Rolling friction only grips a plane that is ON the ground. A
    // skimming plane keeps its speed; below 8 kt the speed is only
    // zeroed with the throttle near idle, so a plane trying to take
    // off is never trapped by its own wheels.
    if (!plane.airborne) {
      if (plane.speed < 8 && plane.throttle < 0.1) plane.speed = 0;
      else plane.speed = Math.max(0, plane.speed - dt * 26);
    }
  }
  return { stalled, groundFt };
}
