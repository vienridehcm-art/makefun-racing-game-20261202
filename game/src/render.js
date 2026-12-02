// Drawing only: the race state and the current screen in, pixels out. The
// 1280x720 playfield scales to fit the window. Each circuit's scenery is
// painted once onto an offscreen canvas and reused, so a frame only draws
// what moves: pads, marks, cars, particles and the interface.
import { FIELD, FONT, PALETTE, RACE_LAPS } from './config.js';
import { PLAYER_CARS, TRACKS } from './tracks.js';
import { kmh } from './physics.js';
import { formatTime } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TITLE_PANEL = { x: 320, y: 92, width: 640, height: 536 };

function roundRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function ordinal(position) {
  if (position === 1) return '1st';
  if (position === 2) return '2nd';
  if (position === 3) return '3rd';
  return `${position}th`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  /** Offscreen scenery per track id, painted once. */
  const scenery = new Map();
  let sceneryFor = -1;
  let art = null;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? '700 ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function panel(x, y, width, height) {
    context.fillStyle = PALETTE.panel;
    roundRect(context, x, y, width, height, 10);
    context.fill();
  }

  /** Deterministic decoration: a seeded shuffle, no Math.random at paint. */
  function seeded(seed) {
    let a = seed | 0;
    return function random() {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function paintScenery(trackIndex) {
    const def = TRACKS[trackIndex];
    const track = def.track;
    const artCanvas = document.createElement('canvas');
    artCanvas.width = FIELD.width;
    artCanvas.height = FIELD.height;
    const c = artCanvas.getContext('2d');
    // Ground: two-tone checker, sand for the desert and harbour tracks.
    const groundA = def.ground === 'sand' ? PALETTE.sand : PALETTE.grassA;
    const groundB = def.ground === 'sand' ? '#bd9c5e' : PALETTE.grassB;
    c.fillStyle = groundA;
    c.fillRect(0, 0, FIELD.width, FIELD.height);
    c.fillStyle = groundB;
    const cell = 80;
    for (let y = 0; y < FIELD.height / cell; y += 1) {
      for (let x = 0; x < FIELD.width / cell; x += 1) {
        if ((x + y) % 2 === 0) c.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    // Harbour water: a corner lake, well clear of the tarmac.
    if (def.id === 'harbor') {
      c.fillStyle = PALETTE.water;
      c.beginPath();
      c.ellipse(1120, 90, 120, 62, 0.3, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,0.25)';
      c.beginPath();
      c.ellipse(1100, 78, 60, 14, 0.3, 0, Math.PI * 2);
      c.fill();
    }

    // Trees and tyre stacks, planted where the track is not.
    const random = seeded(1234 + trackIndex * 777);
    const centre = track.centre;
    function clearOfTrack(x, y, margin) {
      for (let i = 0; i < centre.length; i += 6) {
        const dx = centre[i].x - x;
        const dy = centre[i].y - y;
        if (dx * dx + dy * dy < margin * margin) return false;
      }
      return true;
    }
    for (let i = 0; i < 46; i += 1) {
      const x = 30 + random() * (FIELD.width - 60);
      const y = 30 + random() * (FIELD.height - 60);
      if (!clearOfTrack(x, y, 95)) continue;
      const r = 11 + random() * 9;
      c.fillStyle = '#2c5e26';
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#4c8a3d';
      c.beginPath();
      c.arc(x - r * 0.25, y - r * 0.25, r * 0.65, 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 10; i += 1) {
      const x = 40 + random() * (FIELD.width - 80);
      const y = 40 + random() * (FIELD.height - 80);
      if (!clearOfTrack(x, y, 80)) continue;
      c.fillStyle = PALETTE.tyre;
      c.beginPath();
      c.arc(x, y, 12, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#3a3d44';
      c.beginPath();
      c.arc(x, y, 6, 0, Math.PI * 2);
      c.fill();
    }

    // The road itself: asphalt, pale edges, a dashed centre line.
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.beginPath();
    centre.forEach((p, i) => {
      if (i === 0) c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    });
    c.closePath();
    c.strokeStyle = PALETTE.asphalt;
    c.lineWidth = track.halfWidth * 2;
    c.stroke();
    c.strokeStyle = PALETTE.asphaltEdge;
    c.lineWidth = 3;
    c.stroke();
    c.setLineDash([26, 30]);
    c.strokeStyle = 'rgba(232, 228, 216, 0.55)';
    c.lineWidth = 3;
    c.stroke();
    c.setLineDash([]);

    // Kerbs on the sharp bends: alternating red and white edge blocks.
    const half = track.halfWidth;
    for (let i = 0; i < track.count; i += 1) {
      if (track.curve[i] < 0.0042) continue;
      const p = centre[i];
      const h = track.heading[i];
      const nx = -Math.sin(h);
      const ny = Math.cos(h);
      const block = Math.floor(i / 3) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      c.fillStyle = block;
      c.fillRect(p.x + nx * half - 4, p.y + ny * half - 4, 8, 8);
      c.fillRect(p.x - nx * half - 4, p.y - ny * half - 4, 8, 8);
    }

    // Start/finish: a chequered band across the road at sample 0.
    const start = track.pointAt(0);
    c.save();
    c.translate(start.x, start.y);
    c.rotate(start.heading + Math.PI / 2);
    const rows = 2;
    const cols = 8;
    const cellW = (half * 2) / cols;
    const cellH = 11;
    for (let r = 0; r < rows; r += 1) {
      for (let col = 0; col < cols; col += 1) {
        c.fillStyle = (r + col) % 2 === 0 ? PALETTE.startLine : PALETTE.startDark;
        c.fillRect(-half + col * cellW, -cellH + r * cellH, cellW, cellH);
      }
    }
    c.restore();
    // Grandstand along the main straight, outside the road.
    c.fillStyle = '#5a5148';
    c.fillRect(430, 636, 320, 26);
    c.fillStyle = '#7a6f62';
    for (let i = 0; i < 8; i += 1) c.fillRect(440 + i * 38, 640, 28, 6);
    c.fillStyle = PALETTE.text;
    c.font = `700 15px ${FONT}`;
    c.textAlign = 'center';
    c.fillText('EMBER RUSH GP', 590, 657);
    return artCanvas;
  }

  function ensureScenery(trackIndex) {
    if (sceneryFor !== trackIndex) {
      if (!scenery.has(trackIndex)) scenery.set(trackIndex, paintScenery(trackIndex));
      art = scenery.get(trackIndex);
      sceneryFor = trackIndex;
    }
  }

  function drawPads(race) {
    for (const pad of race.state.pads) {
      context.save();
      context.translate(pad.x, pad.y);
      context.rotate(pad.heading);
      context.globalAlpha = pad.taken ? 0.25 : 0.9 + 0.1 * Math.sin(performance.now() / 240);
      context.fillStyle = PALETTE.boostPad;
      for (let i = -1; i <= 1; i += 1) {
        context.beginPath();
        context.moveTo(i * 14 - 4, -16);
        context.lineTo(i * 14 + 8, 0);
        context.lineTo(i * 14 - 4, 16);
        context.lineTo(i * 14 + 2, 0);
        context.closePath();
        context.fill();
      }
      context.restore();
    }
  }

  function drawSkids(race) {
    context.fillStyle = 'rgba(20, 20, 22, 0.5)';
    for (const skid of race.state.skids) {
      context.globalAlpha = Math.max(0, skid.life / 5) * 0.6;
      context.beginPath();
      context.arc(skid.x, skid.y, 3, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawDustAndSparks(race) {
    for (const mote of race.state.dust) {
      context.globalAlpha = Math.max(0, mote.life / 0.6) * 0.5;
      context.fillStyle = '#cbb98a';
      context.beginPath();
      context.arc(mote.x, mote.y, mote.size, 0, Math.PI * 2);
      context.fill();
    }
    for (const spark of race.state.sparks) {
      context.globalAlpha = Math.max(0, spark.life / 0.35);
      context.fillStyle = '#ffd76a';
      context.fillRect(spark.x - 2, spark.y - 2, 4, 4);
    }
    context.globalAlpha = 1;
  }

  function drawCar(car, spec, number, isPlayer, isBoosting) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.heading);
    // Shadow.
    context.fillStyle = 'rgba(0, 0, 0, 0.3)';
    roundRect(context, -20, -11 + 3, 40, 20, 6);
    context.fill();
    const length = 40 * (spec.nose || 1);
    const width = 20 * (spec.wide || 1);
    // Body.
    context.fillStyle = spec.trim;
    roundRect(context, -length / 2 - 1, -width / 2 - 1, length + 2, width + 2, 7);
    context.fill();
    context.fillStyle = spec.color;
    roundRect(context, -length / 2, -width / 2, length, width, 6);
    context.fill();
    // Nose and rear wing.
    context.fillStyle = spec.color;
    context.beginPath();
    context.moveTo(length / 2 - 2, -width / 2 + 3);
    context.lineTo(length / 2 + 7, 0);
    context.lineTo(length / 2 - 2, width / 2 - 3);
    context.closePath();
    context.fill();
    context.fillStyle = spec.trim;
    context.fillRect(-length / 2 - 3, -width / 2 - 2, 5, width + 4);
    // Cockpit and helmet.
    context.fillStyle = '#20242c';
    roundRect(context, -4, -width / 2 + 4, 12, width - 8, 4);
    context.fill();
    context.fillStyle = '#f5f1e6';
    context.beginPath();
    context.arc(2, 0, 3.4, 0, Math.PI * 2);
    context.fill();
    // Racing number on the roof.
    context.fillStyle = 'rgba(255,255,255,0.92)';
    context.beginPath();
    context.arc(-11, 0, 5.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#1c1e22';
    context.font = `700 8px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(number), -11, 0.5);
    context.textBaseline = 'alphabetic';
    // Boost flame.
    if (isBoosting) {
      context.fillStyle = '#ff9d2e';
      context.beginPath();
      context.moveTo(-length / 2 - 3, -5);
      context.lineTo(-length / 2 - 16 - Math.random() * 8, 0);
      context.lineTo(-length / 2 - 3, 5);
      context.closePath();
      context.fill();
    }
    context.restore();
    // The player's marker: a gold chevron floating over the car.
    if (isPlayer) {
      context.fillStyle = PALETTE.gold;
      context.beginPath();
      context.moveTo(car.x, car.y - 30);
      context.lineTo(car.x - 8, car.y - 40);
      context.lineTo(car.x + 8, car.y - 40);
      context.closePath();
      context.fill();
    }
  }

  function drawMinimap(race, x, y, width, height) {
    const def = TRACKS[race.state.trackIndex];
    const track = def.track;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of track.centre) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    const scale = Math.min(width / (maxX - minX), height / (maxY - minY));
    const ox = x + (width - (maxX - minX) * scale) / 2;
    const oy = y + (height - (maxY - minY) * scale) / 2;
    context.strokeStyle = 'rgba(245,241,230,0.85)';
    context.lineWidth = 4;
    context.lineJoin = 'round';
    context.beginPath();
    track.centre.forEach((p, i) => {
      const px = ox + (p.x - minX) * scale;
      const py = oy + (p.y - minY) * scale;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    });
    context.closePath();
    context.stroke();
    for (const entry of race.state.entries) {
      context.fillStyle = entry.isPlayer ? PALETTE.gold : entry.spec.color;
      context.beginPath();
      context.arc(ox + (entry.car.x - minX) * scale, oy + (entry.car.y - minY) * scale, entry.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawHud(race) {
    const state = race.state;
    const me = race.player();
    panel(16, 14, 216, 66);
    text(`LAP ${Math.min(me.lap, RACE_LAPS)}/${RACE_LAPS}`, 30, 46, 30, PALETTE.text, 'left', true);
    text(formatTime(state.raceTime), 30, 68, 17, PALETTE.muted, 'left');
    panel(532, 14, 216, 66);
    text(ordinal(me.position), 640, 48, 32, me.position === 1 ? PALETTE.gold : PALETTE.text, 'center', true);
    text(`of ${state.entries.length}`, 640, 68, 15, PALETTE.muted, 'center');
    panel(1048, 14, 216, 66);
    text(`${kmh(me.car)}`, 1252, 50, 36, PALETTE.text, 'right', true);
    text('km/h', 1252, 72, 13, PALETTE.muted, 'right');
    text('BOOST', 1062, 40, 13, PALETTE.boostPad, 'left', true);
    context.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(context, 1062, 48, 104, 10, 5);
    context.fill();
    context.fillStyle = PALETTE.boostPad;
    roundRect(context, 1062, 48, 104 * Math.max(0, me.car.boost), 10, 5);
    context.fill();
    if (me.car.boosting) text('BOOST!', 1180, 58, 14, PALETTE.boostPad, 'left', true);
    panel(16, 640, 250, 64);
    text(`LAST LAP  ${state.lastLap === null ? '--:--.---' : formatTime(state.lastLap)}`, 30, 666, 15, PALETTE.muted, 'left');
    text(`BEST LAP  ${state.bestLap === null ? '--:--.---' : formatTime(state.bestLap)}`, 30, 690, 15, PALETTE.gold, 'left');
    panel(1048, 576, 216, 128);
    text('TRACK', 1062, 596, 12, PALETTE.muted, 'left', true);
    drawMinimap(race, 1058, 602, 196, 92);
  }

  function drawCountdown(race) {
    const state = race.state;
    const lit = Math.floor(state.countdown) + 1;
    const go = state.phase === 'racing' && state.raceTime < 0.8;
    panel(560, 100, 160, 84);
    for (let i = 0; i < 3; i += 1) {
      context.fillStyle = i < lit && state.phase === 'countdown' ? '#e5484d' : 'rgba(255,255,255,0.16)';
      context.beginPath();
      context.arc(592 + i * 48, 142, 17, 0, Math.PI * 2);
      context.fill();
    }
    if (go) {
      context.fillStyle = PALETTE.gold;
      context.font = `700 64px ${FONT}`;
      context.textAlign = 'center';
      context.fillText('GO!', FIELD.width / 2, 330);
    }
  }

  function statBar(x, y, width, value, color) {
    context.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(context, x, y, width, 9, 4);
    context.fill();
    context.fillStyle = color;
    roundRect(context, x, y, width * Math.max(0.1, Math.min(1, value)), 9, 4);
    context.fill();
  }

  function drawTitle(race, view) {
    const def = TRACKS[view.trackIndex];
    const car = PLAYER_CARS[view.carIndex];
    const p = TITLE_PANEL;
    context.fillStyle = 'rgba(10, 14, 8, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(p.x, p.y, p.width, p.height);
    text('EMBER RUSH GP', 640, p.y + 62, 52, PALETTE.gold, 'center', true);
    text('Six cars. Three laps. One sunset.', 640, p.y + 94, 19, PALETTE.muted, 'center');
    // Track selector.
    text('TRACK', p.x + 36, p.y + 140, 14, PALETTE.muted, 'left', true);
    text('◀', p.x + 36, p.y + 178, 26, PALETTE.text, 'left', true);
    text(`${def.name} — ${def.place}`, 640, p.y + 178, 26, PALETTE.text, 'center', true);
    text('▶', p.x + p.width - 62, p.y + 178, 26, PALETTE.text, 'left', true);
    text(def.blurb, 640, p.y + 206, 16, PALETTE.muted, 'center');
    // Car selector.
    text('CAR', p.x + 36, p.y + 248, 14, PALETTE.muted, 'left', true);
    text('◀', p.x + 36, p.y + 286, 26, PALETTE.text, 'left', true);
    text(car.name, 640, p.y + 286, 26, car.color, 'center', true);
    text('▶', p.x + p.width - 62, p.y + 286, 26, PALETTE.text, 'left', true);
    text(car.blurb, 640, p.y + 314, 16, PALETTE.muted, 'center');
    const bx = p.x + 190;
    text('SPEED', bx, p.y + 348, 13, PALETTE.muted, 'left', true);
    statBar(bx + 80, p.y + 340, 180, car.top / 512, car.color);
    text('LAUNCH', bx, p.y + 374, 13, PALETTE.muted, 'left', true);
    statBar(bx + 80, p.y + 366, 180, (car.accel - 0.85) / 0.4, car.color);
    text('GRIP', bx, p.y + 400, 13, PALETTE.muted, 'left', true);
    statBar(bx + 80, p.y + 392, 180, (car.grip - 0.9) / 0.35, car.color);
    const best = view.bestTimes[def.id];
    text(best ? `Best on ${def.name}: ${formatTime(best)}` : `No race yet on ${def.name} — set the pace.`, 640, p.y + 440, 16, PALETTE.gold, 'center');
    context.fillStyle = PALETTE.gold;
    roundRect(context, p.x + 170, p.y + 460, 300, 44, 8);
    context.fill();
    text('START RACE', 640, p.y + 490, 22, '#1c1e22', 'center', true);
    text('↑↓ throttle & brake · ←→ steer · Space boost · P pause · M mute', 640, p.y + 524, 14, PALETTE.muted, 'center');
  }

  /** Hit zones of the title screen, in logical coordinates, for mouse taps. */
  function titleZones() {
    const p = TITLE_PANEL;
    return {
      trackPrev: { x: p.x + 30, y: p.y + 150, width: 40, height: 40 },
      trackNext: { x: p.x + p.width - 70, y: p.y + 150, width: 40, height: 40 },
      carPrev: { x: p.x + 30, y: p.y + 258, width: 40, height: 40 },
      carNext: { x: p.x + p.width - 70, y: p.y + 258, width: 40, height: 40 },
      start: { x: p.x + 170, y: p.y + 460, width: 300, height: 44 },
    };
  }

  function drawResults(race, view) {
    const state = race.state;
    const p = { x: 340, y: 84, width: 600, height: 552 };
    context.fillStyle = 'rgba(10, 14, 8, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(p.x, p.y, p.width, p.height);
    const me = race.player();
    text(me.position === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(me.position).toUpperCase()}`, 640, p.y + 58, 40, me.position === 1 ? PALETTE.gold : PALETTE.text, 'center', true);
    text(`${TRACKS[state.trackIndex].name}  ·  ${RACE_LAPS} laps  ·  ${formatTime(state.raceTime)}`, 640, p.y + 88, 17, PALETTE.muted, 'center');
    const rows = state.results || [];
    rows.forEach((row, i) => {
      const y = p.y + 118 + i * 52;
      if (row.isPlayer) {
        context.fillStyle = 'rgba(242, 201, 76, 0.16)';
        roundRect(context, p.x + 24, y - 26, p.width - 48, 44, 8);
        context.fill();
      }
      context.fillStyle = row.color;
      context.beginPath();
      context.arc(p.x + 52, y - 4, 11, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#1c1e22';
      context.font = `700 11px ${FONT}`;
      context.textAlign = 'center';
      context.fillText(String(row.number), p.x + 52, y);
      text(`${i + 1}.  ${row.name}`, p.x + 76, y, 20, row.isPlayer ? PALETTE.gold : PALETTE.text, 'left', true);
      text(row.time === null ? `Lap ${row.lapsDone || 1}/${RACE_LAPS}` : formatTime(row.time), p.x + p.width - 36, y, 20, PALETTE.text, 'right');
      text(row.bestLap === null ? '' : `best ${formatTime(row.bestLap)}`, p.x + p.width - 36, y + 20, 13, PALETTE.muted, 'right');
    });
    const isBest = view.isNewBest;
    text(isBest ? '★ New best time on this track! ★' : `Best on this track: ${view.bestTimes[TRACKS[state.trackIndex].id] ? formatTime(view.bestTimes[TRACKS[state.trackIndex].id]) : '—'}`, 640, p.y + 472, 17, PALETTE.gold, 'center');
    text('Enter — race again · Esc — change track or car', 640, p.y + 508, 16, PALETTE.muted, 'center');
  }

  function drawPaused() {
    context.fillStyle = 'rgba(10, 14, 8, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(440, 280, 400, 160);
    text('PAUSED', 640, 348, 40, PALETTE.text, 'center', true);
    text('P or Space to resume · R to restart', 640, 388, 17, PALETTE.muted, 'center');
  }

  /** Speed streaks at the frame edges when the player is flat out. */
  function drawSpeedLines(race, now) {
    const me = race.player();
    const speed = Math.abs(me.car.speed);
    if (speed < 380 || race.state.phase !== 'racing') return;
    const strength = Math.min(1, (speed - 380) / 120);
    context.strokeStyle = `rgba(255,255,255,${0.14 * strength})`;
    context.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      const seed = Math.sin(i * 127.1 + now * 0.002) * 0.5 + 0.5;
      const y = 40 + seed * 640;
      const len = 30 + strength * 60;
      context.beginPath();
      context.moveTo(6, y);
      context.lineTo(6 + len, y);
      context.moveTo(FIELD.width - 6, y);
      context.lineTo(FIELD.width - 6 - len, y);
      context.stroke();
    }
  }

  /** Paint one frame: scenery, moving pieces, then the screen's interface. */
  function draw(race, screen, view) {
    ensureScenery(race.state.trackIndex);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.drawImage(art, 0, 0);
    drawPads(race);
    drawSkids(race);
    drawDustAndSparks(race);
    // Cars furthest back first, so a leader never hides behind a chaser.
    const ordered = [...race.state.entries].sort((a, b) => b.position - a.position);
    for (const entry of ordered) {
      drawCar(entry.car, entry.spec, entry.number, entry.isPlayer, entry.car.boosting);
    }
    drawSpeedLines(race, performance.now());
    if (screen === SCREEN_TITLE) {
      drawTitle(race, view);
      return;
    }
    drawHud(race);
    if (screen === SCREEN_COUNTDOWN || (screen === SCREEN_PLAY && race.state.phase === 'racing' && race.state.raceTime < 0.8)) {
      drawCountdown(race);
    }
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawResults(race, view);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, titleZones };
}
