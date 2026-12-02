// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// countdown, race, paused and results.
//
// ?seed=N fixes the race. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, COUNTDOWN_SECONDS, RACE_LAPS, STEP } from './config.js';
import { createRandom } from './random.js';
import { PLAYER_CARS, TRACKS } from './tracks.js';
import { createRace, EVENT_BEST_LAP, EVENT_FINISH, EVENT_LAP, EVENT_PAD, EVENT_SCRAPE, formatTime } from './world.js';
import { ACTION_CONFIRM, ACTION_DOWN, ACTION_LEFT, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_RIGHT, ACTION_UP, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}') || {};
  } catch {
    return {};
  }
}

function saveBest(best) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage can be off (private windows): best times then last this visit only.
  }
}

/** The view the renderer needs: the current picks, best times, mute state. */
function makeView(best, isNewBest) {
  return {
    trackIndex: race.state.trackIndex,
    carIndex: race.state.carIndex,
    bestTimes: best,
    isNewBest: !!isNewBest,
  };
}

function runShot(name) {
  const best = readBest();
  const scene = stageShot(name, race, makeView(best, false));
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, scene.view);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let isNewBest = false;
  let accumulator = 0;
  let last = performance.now();
  let lastCountLight = 0;
  let demoTime = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    race.reset();
    accumulator = 0;
    lastCountLight = 1;
    isNewBest = false;
    screen = SCREEN_COUNTDOWN;
    audio.unlock();
    audio.count(false);
    announce(`${TRACKS[race.state.trackIndex].name}. ${RACE_LAPS} laps. Get ready.`);
  }

  function finishRace() {
    screen = SCREEN_OVER;
    const me = race.player();
    const trackId = TRACKS[race.state.trackIndex].id;
    if (me.finishTime !== null && (best[trackId] === undefined || me.finishTime < best[trackId])) {
      best[trackId] = me.finishTime;
      saveBest(best);
      isNewBest = true;
    }
    audio.finish();
    announce(`Finished ${me.position === 1 ? 'first' : `in position ${me.position}`}. Time ${formatTime(me.finishTime)}.`);
  }

  function backToTitle() {
    race.reset();
    screen = SCREEN_TITLE;
    demoTime = 0;
    announce('Ember Rush GP. Choose a track and a car, then start the race.');
  }

  function inRect(tap, rect) {
    return tap.x >= rect.x && tap.x <= rect.x + rect.width && tap.y >= rect.y && tap.y <= rect.y + rect.height;
  }

  function handleTitleTap(tap) {
    const zones = renderer.titleZones();
    if (inRect(tap, zones.trackPrev)) race.state.trackIndex = (race.state.trackIndex + TRACKS.length - 1) % TRACKS.length;
    else if (inRect(tap, zones.trackNext)) race.state.trackIndex = (race.state.trackIndex + 1) % TRACKS.length;
    else if (inRect(tap, zones.carPrev)) race.state.carIndex = (race.state.carIndex + PLAYER_CARS.length - 1) % PLAYER_CARS.length;
    else if (inRect(tap, zones.carNext)) race.state.carIndex = (race.state.carIndex + 1) % PLAYER_CARS.length;
    else if (inRect(tap, zones.start)) startRace();
    else return;
    race.reset();
    demoTime = 0;
  }

  function handleActions() {
    const actions = input.takeActions();
    const taps = input.takeTaps();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      for (const tap of taps) handleTitleTap(tap);
      if (actions & ACTION_CONFIRM && taps.length === 0) startRace();
      // Arrow keys cycle the picks, one step per press.
      if (actions & (ACTION_LEFT | ACTION_RIGHT | ACTION_UP | ACTION_DOWN)) {
        if (actions & ACTION_LEFT) race.state.carIndex = (race.state.carIndex + PLAYER_CARS.length - 1) % PLAYER_CARS.length;
        if (actions & ACTION_RIGHT) race.state.carIndex = (race.state.carIndex + 1) % PLAYER_CARS.length;
        if (actions & ACTION_UP) race.state.trackIndex = (race.state.trackIndex + TRACKS.length - 1) % TRACKS.length;
        if (actions & ACTION_DOWN) race.state.trackIndex = (race.state.trackIndex + 1) % TRACKS.length;
        race.reset();
        demoTime = 0;
      }
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startRace();
      else if (actions & ACTION_PAUSE) backToTitle();
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = race.state.phase === 'countdown' ? SCREEN_COUNTDOWN : SCREEN_PLAY;
        announce('Racing.');
      }
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & ACTION_CONFIRM) {
        screen = race.state.phase === 'countdown' ? SCREEN_COUNTDOWN : SCREEN_PLAY;
        announce('Racing.');
      } else if (actions & ACTION_RESTART) startRace();
    } else if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      startRace();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      demoTime += STEP;
      race.demoStep(STEP);
      return;
    }
    if (screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      const light = Math.floor(race.state.countdown) + 1;
      if (race.state.phase === 'countdown' && light !== lastCountLight && light <= COUNTDOWN_SECONDS) {
        lastCountLight = light;
        audio.count(false);
      }
      const wasRacing = race.state.phase === 'racing';
      const events = race.step(STEP, input.drive());
      if (race.state.phase === 'racing' && !wasRacing) {
        screen = SCREEN_PLAY;
        audio.count(true);
        announce('Go!');
      }
      if (events & EVENT_LAP) audio.lap();
      if (events & EVENT_PAD) audio.pad();
      if (events & EVENT_SCRAPE) audio.race(race.player().car.speed, false, true, true);
      if (events & EVENT_BEST_LAP) announce(`Best lap ${formatTime(race.state.bestLap)}.`);
      if (events & EVENT_FINISH) finishRace();
      const me = race.player();
      audio.race(me.car.speed, me.car.drifting, me.car.scraped, race.state.phase === 'racing');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(race, screen, makeView(best, isNewBest));
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Test and screenshot hook: the screen and the race, for play-testing.
  window.__ember = { race, get screen() { return screen; } };

  announce('Ember Rush GP. Choose a track and a car, then start the race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
