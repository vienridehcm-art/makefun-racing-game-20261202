// Car physics: one car, one step. A velocity vector that trails the nose
// (so a hard turn at speed becomes a visible drift), walls that scrape
// instead of stopping the car dead, and dirt that saps speed and grip.
import { BOOST, CAR } from './config.js';

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** A fresh car state, sitting on the grid. */
export function createCar(spec, x, y, heading) {
  return {
    spec,
    x,
    y,
    heading,
    vx: 0,
    vy: 0,
    /** Forward speed along the nose, px/s; negative is reversing. */
    speed: 0,
    /** 0..1, filled by pads, spent by boosting. */
    boost: 0.6,
    /** Pace multiplier on top speed: the rubber band writes it for rivals. */
    topScale: 1,
    boosting: false,
    /** True while the tail is sliding. */
    drifting: false,
    /** True while off the tarmac. */
    offTrack: false,
    /** True this step if the wall was scraped. */
    scraped: false,
    /** Seconds since this car last took a pad. */
    padCooldown: 0,
  };
}

/**
 * Advance `car` one step. `drive` is { throttle 0..1, brake 0..1,
 * steer -1..1, boost } and `surface` says whether the car is on tarmac.
 * Returns nothing; the car is updated in place.
 */
export function stepCar(car, dt, drive, surface) {
  const spec = car.spec;
  const topSpeed = spec.top * (car.topScale || 1) * (drive.boost && car.boost > 0 ? 1 + BOOST.extraTop / spec.top : 1);
  const boosting = drive.boost && car.boost > 0 && car.speed > 60;
  car.boosting = boosting;
  if (boosting) car.boost = Math.max(0, car.boost - dt / BOOST.meterSeconds);

  const forwardX = Math.cos(car.heading);
  const forwardY = Math.sin(car.heading);
  // Split velocity into forward and sideways parts; the sideways part is
  // what a drift is made of.
  const forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  let sideX = car.vx - forwardX * forwardSpeed;
  let sideY = car.vy - forwardY * forwardSpeed;

  let nextSpeed = forwardSpeed;
  if (drive.throttle > 0) {
    const pull = CAR.engineAccel * spec.accel * drive.throttle * (surface.onTrack ? 1 : 0.45);
    nextSpeed += pull * dt * (boosting ? 1 + BOOST.extraAccel / CAR.engineAccel : 1);
  }
  if (drive.brake > 0) {
    nextSpeed -= CAR.brake * drive.brake * dt * (nextSpeed > 0 ? 1 : 0.4);
  }
  // Rolling drag, plus a hard cap at top speed (lower off the tarmac).
  nextSpeed -= nextSpeed * CAR.drag * dt;
  const cap = surface.onTrack ? topSpeed : Math.min(topSpeed, 205);
  nextSpeed = clamp(nextSpeed, -CAR.reverseMax, cap);
  car.speed = nextSpeed;

  // Steering bites harder the faster the car goes, up to a point; reversing
  // steers the other way, as a real car does.
  const steerAuthority = clamp(Math.abs(nextSpeed) / 180, 0, 1);
  const steerSign = nextSpeed >= 0 ? 1 : -1;
  car.heading += drive.steer * CAR.steerRate * steerAuthority * steerSign * dt;

  // A hard turn at speed loosens the grip, so the tail steps out.
  const hardTurn = Math.abs(drive.steer) > 0.72 && Math.abs(nextSpeed) > 240;
  car.drifting = hardTurn && surface.onTrack;
  const grip = surface.onTrack ? (car.drifting ? CAR.gripDrift * spec.grip : CAR.gripOn * spec.grip) : CAR.gripOff;
  const hold = Math.exp(-grip * dt);
  sideX *= hold;
  sideY *= hold;

  const nx = Math.cos(car.heading);
  const ny = Math.sin(car.heading);
  car.vx = nx * nextSpeed + sideX;
  car.vy = ny * nextSpeed + sideY;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.offTrack = !surface.onTrack;
  if (car.padCooldown > 0) car.padCooldown -= dt;
}

/**
 * Keep `car` inside the track walls. `near` is track.nearest(car.x, car.y).
 * A scrape shaves speed and flags the event for sparks and sound.
 */
export function collideWithWall(car, near, halfWidth) {
  car.scraped = false;
  if (near.off <= halfWidth - 9) return;
  const push = near.off - (halfWidth - 9);
  const dx = car.x - near.x;
  const dy = car.y - near.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;
  car.x -= nx * push;
  car.y -= ny * push;
  // Kill the outward part of the velocity and keep the along-track part, so
  // the car slides along the wall instead of sticking to it. Only a hard
  // hit costs forward speed; grinding along the wall does not, step by step.
  const outward = car.vx * nx + car.vy * ny;
  if (outward > 0) {
    car.vx -= nx * outward;
    car.vy -= ny * outward;
    if (outward > 120) car.speed *= 0.94;
    car.scraped = true;
  }
}

/** Push two cars apart when their bodies overlap; the lighter touch wins. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = 30;
  if (dist === 0 || dist >= min) return false;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  // Trade a little speed along the push direction, like a nudge.
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    a.vx += nx * rel * 0.5;
    a.vy += ny * rel * 0.5;
    b.vx -= nx * rel * 0.5;
    b.vy -= ny * rel * 0.5;
  }
  return true;
}

/** Speed in km/h for the readout: 470 px/s reads as about 235 km/h. */
export function kmh(car) {
  return Math.round(Math.abs(car.speed) * 0.5);
}
