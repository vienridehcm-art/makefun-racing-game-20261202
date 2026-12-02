// The race itself: the grid, the laps, the timing, the standings and the
// pickups. No drawing and no browser in here — step() advances one fixed
// step and reports what happened as bit flags.
import { BOOST, CAR, RACE_LAPS, RIVAL_COUNT, STEP } from './config.js';
import { BOOST_PADS, PLAYER_CARS, RIVALS, TRACKS } from './tracks.js';
import { collideCars, collideWithWall, createCar, stepCar } from './physics.js';
import { driveRival } from './rivals.js';
import { progressDelta } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_SCRAPE = 4;
export const EVENT_PAD = 8;
export const EVENT_BEST_LAP = 16;

/** Skid marks and sparks kept for the renderer; capped so it never grows. */
const MAX_SKIDS = 320;
const MAX_SPARKS = 120;

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

export { formatTime };

export function createRace(random) {
  const state = {
    trackIndex: 0,
    carIndex: 0,
    /** 'countdown' | 'racing' | 'finished' */
    phase: 'countdown',
    countdown: 0,
    raceTime: 0,
    entries: [],
    skids: [],
    sparks: [],
    dust: [],
    /** Boost pads, with their lap positions and whether each is lit. */
    pads: [],
    /** Last-lap and best-lap times for the player, in seconds. */
    lastLap: null,
    bestLap: null,
    /** Final standings once the player finishes, best first. */
    results: null,
    playerFinished: false,
    /** Seconds since the player finished; the field settles before results. */
    settleTimer: 0,
  };

  function trackDef() {
    return TRACKS[state.trackIndex];
  }

  function makeEntry(spec, isPlayer, gridSlot, laneBias, lanePhase, name, number) {
    const track = trackDef().track;
    // Grid slots sit behind the line, two abreast, staggered.
    const back = 46 + Math.floor(gridSlot / 2) * 52;
    const side = gridSlot % 2 === 0 ? -24 : 24;
    const spot = track.pointAt(track.length - back);
    const px = spot.x + Math.cos(spot.heading + Math.PI / 2) * side;
    const py = spot.y + Math.sin(spot.heading + Math.PI / 2) * side;
    const car = createCar(spec, px, py, spot.heading);
    return {
      spec, isPlayer, name, number, car,
      distance: -back,
      lap: 1,
      lapStart: 0,
      lapTimes: [],
      finished: false,
      finishTime: null,
      position: gridSlot + 1,
      laneBias,
      lanePhase,
      pace: 1,
    };
  }

  function reset() {
    const def = trackDef();
    const track = def.track;
    state.entries = [];
    state.skids = [];
    state.sparks = [];
    state.dust = [];
    state.pads = BOOST_PADS.map((fraction) => {
      const spot = track.pointAt(track.length * fraction);
      return { x: spot.x, y: spot.y, heading: spot.heading, taken: false, timer: 0 };
    });
    state.phase = 'countdown';
    state.countdown = 0;
    state.raceTime = 0;
    state.lastLap = null;
    state.bestLap = null;
    state.results = null;
    state.playerFinished = false;
    state.settleTimer = 0;
    const playerSpec = { ...PLAYER_CARS[state.carIndex], number: 1 };
    // The player starts mid-grid (4th of 6) and has to fight through the field.
    state.entries.push(makeEntry(playerSpec, true, 3, 0, 0, 'You', 1));
    const slots = [0, 1, 2, 4, 5];
    for (let i = 0; i < RIVAL_COUNT; i += 1) {
      const rival = RIVALS[i];
      const spec = {
        id: rival.name, name: rival.name, color: rival.color, trim: rival.trim,
        top: rival.top, accel: rival.accel, grip: rival.grip,
        nose: 1, wide: 1, lookahead: rival.lookahead, error: rival.error, skill: rival.skill,
      };
      state.entries.push(makeEntry(
        spec, false, slots[i],
        (random() - 0.5) * 24, random() * Math.PI * 2,
        rival.name, rival.number,
      ));
    }
    updatePositions();
  }

  function player() {
    return state.entries[0];
  }

  function updatePositions() {
    const ordered = [...state.entries].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.distance - a.distance;
    });
    ordered.forEach((entry, index) => {
      entry.position = index + 1;
    });
  }

  function addSkid(car, dt) {
    const last = state.skids[state.skids.length - 1];
    const tailX = car.x - Math.cos(car.heading) * (CAR.length / 2);
    const tailY = car.y - Math.sin(car.heading) * (CAR.length / 2);
    if (last && Math.hypot(tailX - last.x, tailY - last.y) < 6) return;
    state.skids.push({ x: tailX, y: tailY, life: 5 });
    if (state.skids.length > MAX_SKIDS) state.skids.shift();
  }

  function addSpark(x, y) {
    state.sparks.push({
      x, y,
      vx: (random() - 0.5) * 260,
      vy: (random() - 0.5) * 260,
      life: 0.35,
    });
    if (state.sparks.length > MAX_SPARKS) state.sparks.shift();
  }

  function addDust(car) {
    state.dust.push({
      x: car.x - Math.cos(car.heading) * 14,
      y: car.y - Math.sin(car.heading) * 14,
      life: 0.6,
      size: 5 + random() * 6,
    });
    if (state.dust.length > 90) state.dust.shift();
  }

  /**
   * One fixed step. `drive` is the player's input; rivals drive themselves.
   * During the countdown every car holds still. Returns event flags.
   */
  function step(dt, drive) {
    let events = 0;
    const track = trackDef().track;
    if (state.phase === 'countdown') {
      state.countdown += dt;
      if (state.countdown >= 3) {
        state.phase = 'racing';
        state.raceTime = 0;
        for (const entry of state.entries) entry.lapStart = 0;
      }
      return events;
    }
    if (state.phase === 'finished') return events;
    state.raceTime += dt;

    // Pads re-light a few seconds after being taken.
    for (const pad of state.pads) {
      if (pad.taken) {
        pad.timer -= dt;
        if (pad.timer <= 0) pad.taken = false;
      }
    }

    const entries = state.entries;
    for (const entry of entries) {
      // A finished car keeps cruising the circuit; it just stops scoring.
      const car = entry.car;
      const input = entry.isPlayer
        ? drive
        : driveRival(entry, entries, track, player().distance, dt);
      const near = track.nearest(car.x, car.y);
      const onTrack = near.off <= track.halfWidth;
      stepCar(car, dt, input, { onTrack });
      const after = track.nearest(car.x, car.y);
      collideWithWall(car, after, track.halfWidth);
      if (car.scraped) {
        events |= EVENT_SCRAPE;
        addSpark(car.x, car.y);
      }
      if (car.offTrack && Math.abs(car.speed) > 120 && random() < 0.5) addDust(car);
      if (car.drifting) addSkid(car, dt);

      // Boost pads: drive over one and the meter refills.
      for (const pad of state.pads) {
        if (!pad.taken && car.padCooldown <= 0 && Math.hypot(car.x - pad.x, car.y - pad.y) < 34) {
          pad.taken = true;
          pad.timer = 6;
          car.padCooldown = 1;
          car.boost = Math.min(1, car.boost + BOOST.padRefill);
          if (entry.isPlayer) events |= EVENT_PAD;
        }
      }

      // Lap progress: the signed change along the lap, so cutting a corner
      // backwards can never add distance.
      const now = track.nearest(car.x, car.y);
      const delta = progressDelta(entry.lastDistance ?? now.distance, now.distance, track.length);
      entry.lastDistance = now.distance;
      entry.distance += delta;
      const lap = Math.floor(entry.distance / track.length) + 1;
      if (lap > entry.lap) {
        entry.lap = lap;
        const lapTime = state.raceTime - entry.lapStart;
        entry.lapStart = state.raceTime;
        entry.lapTimes.push(lapTime);
        if (entry.isPlayer) {
          state.lastLap = lapTime;
          events |= EVENT_LAP;
          if (state.bestLap === null || lapTime < state.bestLap) {
            state.bestLap = lapTime;
            events |= EVENT_BEST_LAP;
          }
        }
      }
      if (entry.distance >= RACE_LAPS * track.length && !entry.finished) {
        entry.finished = true;
        entry.finishTime = state.raceTime;
        if (entry.isPlayer) state.playerFinished = true;
      }
    }

    // Car-to-car nudges, each pair once.
    for (let i = 0; i < entries.length; i += 1) {
      for (let j = i + 1; j < entries.length; j += 1) {
        collideCars(entries[i].car, entries[j].car);
      }
    }

    // Fade the marks and motes.
    for (const skid of state.skids) skid.life -= dt;
    while (state.skids.length > 0 && state.skids[0].life <= 0) state.skids.shift();
    for (const spark of state.sparks) {
      spark.life -= dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
    }
    state.sparks = state.sparks.filter((s) => s.life > 0);
    for (const mote of state.dust) mote.life -= dt;
    state.dust = state.dust.filter((m) => m.life > 0);

    updatePositions();

    // Once the player is home, the rest of the field gets time to finish
    // too, so the results screen shows a real race, not five DNFs.
    if (state.playerFinished) {
      state.settleTimer += dt;
      const allDone = state.entries.every((entry) => entry.finished);
      if (allDone || state.settleTimer > 30) {
        state.phase = 'finished';
        events |= EVENT_FINISH;
        const ordered = [...entries].sort((a, b) => {
          if (a.finished !== b.finished) return a.finished ? -1 : 1;
          if (a.finished && b.finished) return a.finishTime - b.finishTime;
          return b.distance - a.distance;
        });
        state.results = ordered.map((entry) => ({
          name: entry.name,
          number: entry.number,
          color: entry.spec.color,
          isPlayer: entry.isPlayer,
          position: entry.position,
          time: entry.finished ? entry.finishTime : null,
          lapsDone: Math.min(RACE_LAPS, Math.max(1, Math.floor(entry.distance / track.length) + 1)),
          bestLap: entry.lapTimes.length > 0 ? Math.min(...entry.lapTimes) : null,
        }));
      }
    }
    return events;
  }

  /** Demo laps behind the title screen: rivals circulate, nothing scores. */
  function demoStep(dt) {
    const track = trackDef().track;
    if (state.entries.length === 0) reset();
    for (const entry of state.entries) {
      if (entry.isPlayer) continue;
      const input = driveRival(entry, state.entries, track, entry.distance, dt);
      const near = track.nearest(entry.car.x, entry.car.y);
      stepCar(entry.car, dt, input, { onTrack: near.off <= track.halfWidth });
      const after = track.nearest(entry.car.x, entry.car.y);
      collideWithWall(entry.car, after, track.halfWidth);
      const delta = progressDelta(entry.lastDistance ?? after.distance, after.distance, track.length);
      entry.lastDistance = after.distance;
      entry.distance += delta;
    }
  }

  reset();
  return { state, reset, step, demoStep, player, trackDef, formatTime };
}

export { STEP };
