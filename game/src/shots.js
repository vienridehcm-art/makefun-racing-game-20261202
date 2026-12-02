// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh race, steered by an autopilot that follows the
// racing line and brakes for bends, so the frame is what a real race looks
// like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { driveRival } from './rivals.js';

const PLAY_SECONDS = 42;
const END_LIMIT_SECONDS = 420;

/** Steer the player's car like a careful driver: aim up the road, brake early. */
function autopilot(race) {
  const me = race.player();
  const track = race.trackDef().track;
  const near = track.nearest(me.car.x, me.car.y);
  const look = 130 + Math.abs(me.car.speed) * 0.35;
  const target = track.pointAt(near.distance + look);
  const want = Math.atan2(target.y - me.car.y, target.x - me.car.x);
  let turn = want - me.car.heading;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;
  const bend = track.maxCurveAhead(near.distance + Math.abs(me.car.speed) * 0.5, 260);
  const cornerSpeed = Math.max(190, Math.min(620, 620 - bend * 42000));
  const brake = Math.abs(me.car.speed) > cornerSpeed ? 1 : 0;
  return {
    throttle: brake ? 0 : 1,
    brake,
    steer: Math.max(-1, Math.min(1, turn * 2.4)),
    boost: bend < 0.0012 && Math.abs(me.car.speed) > 300 && me.car.boost > 0.4,
  };
}

/**
 * Set `race` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it and the view the renderer
 * needs for that screen.
 */
export function stageShot(name, race, view) {
  const harbor = name === 'end' || name === 'play2';
  race.state.trackIndex = harbor ? 1 : 0;
  race.state.carIndex = 0;
  race.reset();
  if (name !== 'play' && name !== 'play2' && name !== 'end') {
    // Title: rivals circulate behind the menu while the player waits on the grid.
    for (let i = 0; i < 14 / STEP; i += 1) race.demoStep(STEP);
    return { screen: SCREEN_TITLE, view: { ...view, trackIndex: 0, carIndex: 0 } };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  let finished = false;
  for (let i = 0; i < limit / STEP; i += 1) {
    if (race.step(STEP, autopilot(race)) & EVENT_FINISH) {
      finished = true;
      break;
    }
  }
  if (name === 'end' && !finished) {
    // The autopilot was too slow to finish in the limit: fall back to the
    // play scene rather than staging a results screen nobody earned.
    return { screen: SCREEN_PLAY, view: { ...view, trackIndex: 1, carIndex: 0 } };
  }
  if (name === 'end') {
    return { screen: SCREEN_OVER, view: { ...view, trackIndex: 1, carIndex: 0, isNewBest: true } };
  }
  return { screen: SCREEN_PLAY, view: { ...view, trackIndex: harbor ? 1 : 0, carIndex: 0 } };
}

export { driveRival };
