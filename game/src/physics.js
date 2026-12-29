// Pure curling physics in metres. No DOM, no clock, no Math.random:
// the same stones and the same throw always settle in the same place,
// which is what makes the seed + replay-hash badges on screen honest.
// The Node test suite imports this file directly.

// The sheet is compressed along its length (17 m hack-to-tee instead of
// the real 34 m) so the whole rink, house and both teams read at a glance
// on a desktop screen; widths, rings and scoring stay true to the sport.
export const SHEET = {
  hackX: 2,            // delivery point
  houseX: 19,          // tee / button
  houseR: 1.83,        // 12-foot ring
  hogX: 13.2,          // a delivered stone must cross this to stay
  backX: 21.05,        // past the back line a stone is out
  halfWidth: 2.375,    // side lines
  stoneR: 0.26,        // slightly heroic granite, readable from above
};

export const ICE = {
  friction: 0.85,      // m/s^2 of sliding deceleration on unswept ice
  sweepFriction: 0.47, // sweeping cuts friction by ~45%
  sweepCurl: 0.18,     // ...and holds the line: curl falls to 18%
  curl: 0.095,         // lateral accel scale; grows as the stone slows
  restitution: 0.92,   // stone-on-stone bounce
  stopSpeed: 0.045,    // below this a stone is at rest
};

export const TEAMS = ["ember", "glacier"];

export function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, spin: 0, angle: 0, moving: false, delivered: false, out: false };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function speedOf(s) {
  return Math.hypot(s.vx, s.vy);
}

export function anyMoving(stones) {
  return stones.some((s) => !s.out && speedOf(s) > ICE.stopSpeed);
}

// Weight control 0..100 maps to release speed. Draw weight to the button
// lands near 50; a firm takeout lives at 78+.
export function weightToSpeed(weight) {
  return 2.2 + (weight / 100) * 6.4;
}
export function speedToWeight(speed) {
  return ((speed - 2.2) / 6.4) * 100;
}
export function weightLabel(weight) {
  if (weight < 40) return "guard weight";
  if (weight < 62) return "draw weight";
  if (weight < 76) return "hit-and-roll weight";
  return "takeout weight";
}

// One fixed physics step. `sweeping` polishes the ice in front of the
// delivered stone only, exactly where the brushes are.
export function stepPhysics(stones, dt, sweeping = false) {
  const events = [];
  for (const s of stones) {
    if (s.out) continue;
    const speed = speedOf(s);
    if (speed <= ICE.stopSpeed) {
      s.vx = 0; s.vy = 0; s.moving = false;
      continue;
    }
    s.moving = true;
    const swept = sweeping && s.delivered;
    const decel = swept ? ICE.sweepFriction : ICE.friction;
    // Curl: a turning stone bends sideways, most as it slows down.
    const curlScale = Math.max(0.14, 1.18 - speed / 8);
    const curlAccel = s.spin * ICE.curl * curlScale * (swept ? ICE.sweepCurl : 1);
    const ux = s.vx / speed, uy = s.vy / speed;
    s.vx += (-ux * decel - uy * curlAccel) * dt;
    s.vy += (-uy * decel + ux * curlAccel) * dt;
    if (speedOf(s) <= ICE.stopSpeed) { s.vx = 0; s.vy = 0; s.moving = false; }
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.angle += s.spin * speed * dt * 1.6;
  }
  // Equal-mass collisions with restitution; spin bleeds into the struck stone.
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i], b = stones[j];
      if (a.out || b.out) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = SHEET.stoneR * 2;
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist, ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = (-(1 + ICE.restitution) * rel) / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        const spinShare = (a.spin + b.spin) / 2;
        a.spin = a.spin * 0.55 + spinShare * 0.2;
        b.spin = b.spin * 0.55 + spinShare * 0.2;
        events.push({ type: "hit", x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, power: Math.abs(rel) });
      }
    }
  }
  return events;
}

// Stones that leave the sheet are removed; a delivered stone that never
// crosses the hog line (and hit nothing) is removed too.
export function applyOutOfPlay(stones, deliveredTouched) {
  for (const s of stones) {
    if (s.out) continue;
    if (Math.abs(s.y) > SHEET.halfWidth || s.x > SHEET.backX || s.x < -1) s.out = true;
    else if (s.delivered && !deliveredTouched && s.x < SHEET.hogX && speedOf(s) <= ICE.stopSpeed) s.out = true;
  }
}

// Simulate a whole throw on a clone. Used by the aim preview, the AI's
// shot search, the screenshot presets and the determinism tests.
export function simulateThrow(stones, shot, options = {}) {
  const dt = options.dt ?? 1 / 240;
  const sim = cloneStones(stones).map((s) => ({ ...s, delivered: false }));
  const stone = makeStone(shot.team, SHEET.hackX, 0);
  const speed = weightToSpeed(shot.weight);
  stone.vx = Math.cos(shot.angle) * speed;
  stone.vy = Math.sin(shot.angle) * speed;
  stone.spin = shot.spin;
  stone.delivered = true;
  sim.push(stone);
  const path = options.recordPath ? [{ x: stone.x, y: stone.y }] : null;
  let touched = false;
  let steps = 0;
  const sweepUntil = shot.sweepUntil ?? -1; // seconds of sweeping from release
  while (anyMoving(sim) && steps < 240 * 30) {
    const events = stepPhysics(sim, dt, steps * dt < sweepUntil);
    if (events.length) touched = true;
    steps++;
    if (path && steps % 12 === 0) path.push({ x: stone.x, y: stone.y });
  }
  applyOutOfPlay(sim, touched);
  return { stones: sim, delivered: stone, touched, steps, path };
}

// House scoring: the team with the closest stone scores one point for
// every stone nearer the button than the opponent's best.
export function scoreEnd(stones) {
  const inHouse = stones
    .filter((s) => !s.out)
    .map((s) => ({ stone: s, dist: Math.hypot(s.x - SHEET.houseX, s.y) }))
    .filter((e) => e.dist <= SHEET.houseR + SHEET.stoneR)
    .sort((a, b) => a.dist - b.dist);
  if (inHouse.length === 0) return { team: null, points: 0, ranked: [] };
  const winner = inHouse[0].stone.team;
  const oppBest = inHouse.find((e) => e.stone.team !== winner);
  const limit = oppBest ? oppBest.dist : Infinity;
  const points = inHouse.filter((e) => e.stone.team === winner && e.dist < limit).length;
  return { team: winner, points, ranked: inHouse };
}

// Canonical one-line summary of a settled sheet, for replay hashing.
export function sheetFingerprint(stones) {
  return stones
    .filter((s) => !s.out)
    .map((s) => `${s.team[0]}${s.x.toFixed(3)},${s.y.toFixed(3)}`)
    .sort()
    .join(";");
}
