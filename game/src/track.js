// Track geometry: a closed centreline smoothed from control points, with the
// lookups a race needs — nearest point, distance along the lap, curvature —
// and nothing about cars or drawing in it.
import { TRACK_HALF_WIDTH } from './config.js';

/** Samples per spline segment: 240 points round a lap is plenty for lookups. */
const SAMPLES_PER_SEGMENT = 20;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Build a track from control points. Returns the sampled centreline, the lap
 * length, and helpers. Sample 0 is the start/finish line.
 */
export function buildTrack(points) {
  const n = points.length;
  const centre = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      centre.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const count = centre.length;
  // Cumulative distance along the lap, plus the heading of each sample.
  const cum = new Float64Array(count + 1);
  const heading = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = centre[i];
    const b = centre[(i + 1) % count];
    cum[i + 1] = cum[i] + Math.hypot(b.x - a.x, b.y - a.y);
    heading[i] = Math.atan2(b.y - a.y, b.x - a.x);
  }
  const length = cum[count];
  // Curvature at each sample: heading change per pixel, smoothed over neighbours.
  const curve = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const before = heading[(i - 2 + count) % count];
    const after = heading[(i + 2) % count];
    curve[i] = Math.abs(wrapAngle(after - before)) / Math.max(1, cum[Math.min(i + 3, count)] - cum[Math.max(0, i - 2)]);
  }

  function pointAt(distance) {
    let d = distance % length;
    if (d < 0) d += length;
    // Binary search the cumulative table.
    let lo = 0;
    let hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid + 1] < d) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.min(lo, count - 1);
    const segLen = cum[i + 1] - cum[i] || 1;
    const t = (d - cum[i]) / segLen;
    const a = centre[i];
    const b = centre[(i + 1) % count];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, heading: heading[i], index: i, curve: curve[i] };
  }

  /**
   * Nearest centreline sample to (x, y). Returns the point, the distance
   * along the lap, how far off the centreline, and the sample index.
   * A full scan is cheap: 240 samples, a handful of cars, 60 steps a second.
   */
  function nearest(x, y) {
    let best = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < count; i += 1) {
      const dx = centre[i].x - x;
      const dy = centre[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    // Refine with the neighbouring segment: project onto segment best -> best+1.
    const a = centre[best];
    const b = centre[(best + 1) % count];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const segLen2 = abx * abx + aby * aby || 1;
    let t = ((x - a.x) * abx + (y - a.y) * aby) / segLen2;
    t = Math.max(0, Math.min(1, t));
    const px = a.x + abx * t;
    const py = a.y + aby * t;
    const off = Math.hypot(x - px, y - py);
    const distance = cum[best] + t * Math.sqrt(segLen2);
    return { x: px, y: py, distance, off, index: best, heading: heading[best], curve: curve[best] };
  }

  /** Sharpest bend within `ahead` pixels of lap distance `distance`. */
  function maxCurveAhead(distance, ahead) {
    const start = pointAt(distance);
    let worst = start.curve;
    const steps = Math.max(1, Math.floor(ahead / 40));
    for (let s = 1; s <= steps; s += 1) {
      worst = Math.max(worst, pointAt(distance + (ahead * s) / steps).curve);
    }
    return worst;
  }

  return {
    centre,
    count,
    length,
    cum,
    heading,
    curve,
    halfWidth: TRACK_HALF_WIDTH,
    pointAt,
    nearest,
    maxCurveAhead,
  };
}

/** Signed progress change between two lap distances, handling the wrap. */
export function progressDelta(from, to, length) {
  let d = to - from;
  if (d > length / 2) d -= length;
  else if (d < -length / 2) d += length;
  return d;
}
