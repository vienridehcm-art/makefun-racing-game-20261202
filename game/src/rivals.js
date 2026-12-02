// Rival drivers: each one steers at a point up the road, brakes for the
// bend it can see coming, and lifts off when a car is right in front of it.
// A rubber band keeps the field close: a rival falling behind the player
// finds a little extra pace, one pulling away loses a little.
import { progressDelta } from './track.js';

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * One step of driving for a rival. `me` is the rival's race entry
 * ({car, distance, finished}), `cars` all entries, `track` the circuit,
 * `playerDistance` the player's race distance for the rubber band.
 * Returns the drive input { throttle, brake, steer, boost }.
 */
export function driveRival(me, cars, track, playerDistance, dt) {
  const car = me.car;
  const spec = car.spec;
  const near = track.nearest(car.x, car.y);
  const look = spec.lookahead * (0.7 + Math.min(1, Math.abs(car.speed) / 420) * 0.6);
  const target = track.pointAt(near.distance + look);
  // Each driver has its own line: a fixed offset from the centre, wobbling
  // a little, so the field spreads across the road instead of single file.
  const lane = Math.sin(me.distance * 0.004 + me.lanePhase) * 10 + me.laneBias;
  const tx = target.x - Math.sin(target.heading) * lane;
  const ty = target.y + Math.cos(target.heading) * lane;
  const wantHeading = Math.atan2(ty - car.y, tx - car.x);
  const turn = wrapAngle(wantHeading - car.heading);
  const steer = clamp(turn * 2.4, -1, 1);

  // Brake for the bend ahead: the sharper the bend, the slower it allows.
  const bend = track.maxCurveAhead(near.distance + Math.abs(car.speed) * 0.45, 260);
  const cornerSpeed = clamp(620 - bend * 42000, 190, 620);
  let brake = 0;
  let throttle = 1;
  if (Math.abs(car.speed) > cornerSpeed * spec.skill) {
    brake = 1;
    throttle = 0;
  }
  // Lift off for the car directly ahead, instead of ramming it.
  for (const other of cars) {
    if (other === me || other.finished) continue;
    const dx = other.car.x - car.x;
    const dy = other.car.y - car.y;
    const ahead = dx * Math.cos(car.heading) + dy * Math.sin(car.heading);
    const side = Math.abs(-dx * Math.sin(car.heading) + dy * Math.cos(car.heading));
    if (ahead > 0 && ahead < 48 && side < 22 && other.car.speed < car.speed - 20) {
      throttle = 0.5;
      brake = 0;
    }
  }
  // Rubber band: a rival the player has dropped finds extra pace to catch
  // up; one pulling away loses some, so the field stays close all race.
  const gap = progressDelta(me.distance, playerDistance, track.length);
  const band = clamp(gap / (track.length * 0.5), -1, 1);
  me.pace = clamp(0.96 + 0.12 * band, 0.88, 1.08);
  car.topScale = me.pace;

  // Boost on the straights when the meter allows, like the player can.
  const boost = bend < 0.0012 && Math.abs(car.speed) > 300 && car.boost > 0.4;
  return { throttle: Math.min(1, throttle), brake, steer, boost };
}
